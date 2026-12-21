"""Freeze 2027 poll inputs from Sondax and anchor runoff shares to polled duels.

Averages are pollster-balanced: each candidate (or duel) is averaged within a
pollster first, then across pollsters. Shares are of expressed intentions.
"""
from __future__ import annotations

import argparse
from collections import defaultdict
import csv
from datetime import date, timedelta
from hashlib import sha256
import json
import math
from pathlib import Path
import random
from statistics import fmean, pstdev
from typing import Any, Mapping

from scripts.trajectories.opinion_baseline import from_registered_shares


ROOT = Path(__file__).resolve().parents[2]
CSV_PATH = ROOT / "data/incoming/sondax.csv"
BASELINE_V1 = ROOT / "data/trajectories/impact-library/registered-baseline-2027-v1.json"
ELECTIONS = ROOT / "src/data/scenario-election-results.json"
POLL_INPUTS = ROOT / "configs/trajectories/poll-inputs-2027.json"
BASELINE_V2 = ROOT / "configs/trajectories/registered-baseline-2027-v2.json"

# Assumption: an unpolled pair can be as wrong as the worst polled pair was on
# 2026-12-16 (Le Pen-Melenchon, |logit(poll) - logit(spatial model)| = 0.28; the
# RMS over the seven polled roster pairs was 0.12), on top of polling error.
UNPOLLED_MODEL_GAP = 0.28


def _logit(share: float) -> float:
    if not math.isfinite(share) or not 0 <= share <= 1:
        raise ValueError("shares must be finite and between 0 and 1")
    share = min(1 - 1e-6, max(1e-6, share))
    return math.log(share / (1 - share))


def anchored_share(a: str, b: str, model_share_now: float, model_share_at_baseline: float,
                   poll_inputs: Mapping[str, Any], rng: random.Random) -> float:
    """Return finalist ``a``'s runoff share against ``b``, with one error draw.

    Model shares are ``a``'s two-way share. For a polled pair the model only
    supplies movement since the baseline, applied to the poll level in logits.
    """
    if a == b:
        raise ValueError("A runoff needs two different finalists")
    first, second = sorted((a, b))
    sign = 1 if a == first else -1
    value = sign * _logit(model_share_now)
    duel = poll_inputs["duels"]["pairs"].get(f"{first}|{second}")
    error = poll_inputs["error"]
    if duel is None:
        value += rng.gauss(0, error["unpolledLogitSd"])
    else:
        value += _logit(duel["mean"]) - sign * _logit(model_share_at_baseline)
        value += rng.gauss(0, error["duelLogitSd"])
    return 1 / (1 + math.exp(-sign * max(-50.0, min(50.0, value))))


def duel_error(elections: Mapping[str, Any]) -> dict[str, object]:
    """RMS logit miss of the poll-based duel estimate in past runoffs."""
    basis = []
    for year, election in sorted(elections.items()):
        actual = election["results"]["second_tour"]
        duel = next(d for d in election["duels"] if {d["a"], d["b"]} == set(actual) and d["sonde"])
        estimate, result = duel["a_moyenne"] / 100, actual[duel["a"]] / 100
        basis.append({"year": int(year), "candidate": duel["a"], "estimate": round(estimate, 6),
                      "result": round(result, 6), "logitError": round(_logit(result) - _logit(estimate), 6)})
    sd = math.sqrt(fmean(row["logitError"] ** 2 for row in basis))
    return {"duelLogitSd": round(sd, 6),
            "unpolledLogitSd": round(math.hypot(sd, UNPOLLED_MODEL_GAP), 6),
            "duelBasis": basis,
            "note": ("duelLogitSd is weakly estimated: RMS over two elections of the D'après les sondages "
                     "poll-based duel estimate dated the day before the first round. It omits drift from "
                     "today's polls to 2027, which must come from the simulated path and runoff shocks. "
                     f"unpolledLogitSd adds an assumed model error of {UNPOLLED_MODEL_GAP} in quadrature.")}


def _read_polls(rows: list[dict[str, str]], since: str, tour: str) -> list[tuple[str, str, dict[str, float]]]:
    """Return (pollster, field end, shares summing to one) for each poll configuration."""
    polls: dict[tuple[str, str], list[dict[str, str]]] = defaultdict(list)
    for row in rows:
        if row["tour"] == tour and row["terrain_fin"] >= since and (tour == "2" or row["configuration_principale"] == "1"):
            polls[row["sondage_id"], row["configuration"]].append(row)
    result = []
    for key, group in sorted(polls.items()):
        scores = {row["candidat_id"]: float(row["score"]) for row in group}
        total = sum(scores.values())
        if len(scores) != len(group) or total <= 0 or min(scores.values()) < 0 or (tour == "2" and len(scores) != 2):
            raise ValueError(f"Invalid poll configuration: {key}")
        result.append((group[0]["institut"], group[0]["terrain_fin"], {c: v / total for c, v in scores.items()}))
    return result


def _average(observations: list[tuple[str, float]]) -> dict[str, object]:
    houses: dict[str, list[float]] = defaultdict(list)
    for pollster, share in observations:
        houses[pollster].append(share)
    values = [share for _, share in observations]
    return {"mean": round(fmean(fmean(v) for v in houses.values()), 6), "n": len(values),
            "pollsters": len(houses), "sd": round(pstdev(values), 6),
            "min": round(min(values), 6), "max": round(max(values), 6)}


def build_poll_inputs(rows: list[dict[str, str]], elections: Mapping[str, Any], *, source_sha256: str,
                      first_days: int = 45, duel_days: int = 106) -> dict[str, object]:
    if not rows:
        raise ValueError("No poll rows")
    as_of = max(row["terrain_fin"] for row in rows)

    def window(days: int, tour: str):
        since = (date.fromisoformat(as_of) - timedelta(days=days)).isoformat()
        polls = _read_polls(rows, since, tour)
        if not polls:
            raise ValueError(f"No tour {tour} polls since {since}")
        meta = {"since": since, "until": as_of, "pollCount": len(polls),
                "pollsters": sorted({p[0] for p in polls}), "fieldDates": sorted({p[1] for p in polls})}
        return polls, meta

    first, first_meta = window(first_days, "1")
    candidates: dict[str, list] = defaultdict(list)
    for pollster, _, shares in first:
        for candidate, share in shares.items():
            candidates[candidate].append((pollster, share))
    second, duel_meta = window(duel_days, "2")
    duels: dict[tuple[str, str], list] = defaultdict(list)
    for pollster, _, shares in second:
        a, b = sorted(shares)
        duels[a, b].append((pollster, shares[a]))
    return {"schemaVersion": 1, "asOf": as_of,
            "source": {"file": "data/incoming/sondax.csv", "sha256": source_sha256},
            "method": "Each poll normalised to 1; mean within pollster, then across pollsters. A candidate absent from a configuration is not counted as zero.",
            "firstRound": {**first_meta, "candidates": {c: _average(v) for c, v in sorted(candidates.items())}},
            "duels": {**duel_meta, "meanOf": "share of the first candidate in the key",
                      "pairs": {f"{a}|{b}": _average(v) for (a, b), v in sorted(duels.items())}},
            "error": duel_error(elections)}


def build_baseline_v2(v1: Mapping[str, Any], inputs: Mapping[str, Any]) -> dict[str, object]:
    """Redistribute v1's candidate mass by poll average; keep abstention and other."""
    active, inactive = v1["activeCandidates"], v1["inactiveCandidates"]
    averages = inputs["firstRound"]["candidates"]
    missing = [c for c in active if c not in averages]
    if missing:
        raise ValueError(f"No first-round polls for active candidates: {missing}")
    mass = sum(v1["shares"][c] for c in active)
    total = sum(averages[c]["mean"] for c in active)
    shares = dict(v1["shares"])
    shares.update({c: mass * averages[c]["mean"] / total for c in active})
    shares.update({c: 0.0 for c in inactive})
    previous = v1["metadata"]
    kept = ("validOtherMeaning", "registeredValidIntention", "registeredAbstention", "otherComponents")
    metadata = {
        **{key: previous[key] for key in kept if key in previous},
        "asOf": inputs["asOf"],
        "sourceDates": [inputs["asOf"]],
        "fieldDates": inputs["firstRound"]["fieldDates"],
        "fieldDatesStatus": "provided",
        "shareBasisInput": "valid_vote_intentions",
        "provenance": {
            "kind": "pollster_balanced_average_with_v1_turnout_scenario",
            "description": "Candidate mass of the v1 baseline redistributed in proportion to pollster-balanced first-round averages. Abstention, other and their components are unchanged v1 assumptions.",
            "pollWindow": {key: inputs["firstRound"][key] for key in ("since", "until", "pollCount", "pollsters")},
            "sondaxSha256": inputs["source"]["sha256"],
        },
    }
    checked = from_registered_shares(
        shares, active_candidates=active, inactive_candidates=inactive,
        choice_universe_version=v1["choiceUniverseVersion"], as_of=inputs["asOf"],
    )
    return {"schemaVersion": 2, "shares": dict(checked.shares), "activeCandidates": list(active),
            "inactiveCandidates": list(inactive), "choiceUniverseVersion": v1["choiceUniverseVersion"],
            "shareBasis": "registered_voters", "metadata": metadata}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--csv", type=Path, default=CSV_PATH)
    parser.add_argument("--baseline", type=Path, default=BASELINE_V1)
    parser.add_argument("--elections", type=Path, default=ELECTIONS)
    parser.add_argument("--output", type=Path, default=POLL_INPUTS)
    parser.add_argument("--baseline-output", type=Path, default=BASELINE_V2)
    parser.add_argument("--first-days", type=int, default=45, help="first-round window before the latest poll")
    parser.add_argument("--duel-days", type=int, default=106, help="runoff window before the latest poll")
    args = parser.parse_args()
    raw = args.csv.read_bytes()
    inputs = build_poll_inputs(
        list(csv.DictReader(raw.decode("utf-8-sig").splitlines())),
        json.loads(args.elections.read_text(encoding="utf-8")),
        source_sha256=sha256(raw).hexdigest(), first_days=args.first_days, duel_days=args.duel_days,
    )
    baseline = build_baseline_v2(json.loads(args.baseline.read_text(encoding="utf-8")), inputs)
    for path, value in ((args.output, inputs), (args.baseline_output, baseline)):
        path.write_text(json.dumps(value, indent=2, ensure_ascii=False, allow_nan=False) + "\n", encoding="utf-8")
        print(f"Wrote {path}")


if __name__ == "__main__":
    main()
