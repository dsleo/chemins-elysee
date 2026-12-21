"""Reproducible, exploratory two-round paths.

This is not a forecast. Ordinary event persuasion is explicitly set to zero as a
scenario assumption; missing event responses do not constitute evidence of zero.
First-round uncertainty is drift and poll error fitted on 2017 and 2022. Runoff
transfers are subjective, anchored to published duel polls where they exist.
Modelled finalists are selected from the working roster, not the eventual ballot.
"""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from datetime import date
import gzip
from functools import lru_cache
from hashlib import sha256
import json
import math
from pathlib import Path
import random

from scripts.trajectories.coupled_demo import run_coupled_demo
from scripts.trajectories.first_round_noise import apply_noise
from scripts.trajectories.poll_inputs_2027 import BASELINE_V2 as BASELINE, POLL_INPUTS, anchored_share
from scripts.trajectories.policy_2027 import POLICY_VERSION, REPLACEMENT_CLAIM_PREFIX, WEEKS, START_DATE

ROOT = Path(__file__).resolve().parents[2]
LIBRARY = ROOT / "data/trajectories/impact-library/precomputed-impact-matched-monotonic-v2.json"
NOISE = ROOT / "configs/trajectories/first-round-noise.json"
CONFIG = ROOT / "configs/trajectories/runoff-2027-illustrative.json"
OUTPUT = ROOT / "src/data/scenario-ensemble-2027.json"


def file_sha(path: Path) -> str:
    return sha256(path.read_bytes()).hexdigest()


def validate_runoff_config(config: dict, candidates: set[str]) -> None:
    if config.get("schemaVersion") != 1 or set(config["candidatePositions"]) != candidates:
        raise ValueError("Runoff positions must cover exactly the working roster")
    if any(not math.isfinite(float(x)) for x in config["candidatePositions"].values()):
        raise ValueError("Candidate positions must be finite")
    for key in ("ownRetention", "ownCrossVote", "eliminatedTurnout"):
        if not 0 <= float(config[key]) <= 1:
            raise ValueError(f"{key} must be a probability")
    if config["ownRetention"] + config["ownCrossVote"] > 1:
        raise ValueError("Finalist retention and cross-vote cannot exceed one")
    if not math.isfinite(float(config["distanceScale"])) or config["distanceScale"] <= 0:
        raise ValueError("distanceScale must be positive")
    shocks = config["eventShocks"]
    if len({s["id"] for s in shocks}) != len(shocks) or any(not math.isfinite(float(s["standardDeviation"])) or s["standardDeviation"] < 0 for s in shocks):
        raise ValueError("Runoff shocks must be finite, non-negative and uniquely identified")


def transfer(shares: dict[str, float], config: dict, a: str, b: str, shift: float) -> dict[str, float]:
    """Spatial-model runoff votes for ``a`` and ``b``; a positive shift favours ``a``."""
    positions = config["candidatePositions"]
    own, cross, scale = config["ownRetention"], config["ownCrossVote"], config["distanceScale"]
    votes = {a: own * shares[a] + cross * shares[b], b: own * shares[b] + cross * shares[a]}
    for candidate in positions:
        if candidate in (a, b):
            continue
        log_odds = (abs(positions[candidate] - positions[b]) - abs(positions[candidate] - positions[a])) / scale + shift
        fraction = 1 / (1 + math.exp(-max(-50, min(50, log_odds))))
        participating = shares[candidate] * config["eliminatedTurnout"]
        votes[a] += participating * fraction
        votes[b] += participating * (1 - fraction)
    return votes


def runoff(shares: dict[str, float], config: dict, seed: int,
           baseline_shares: dict[str, float] | None = None, polls: dict | None = None,
           aliases: dict[str, str] | None = None) -> dict:
    """Draw finalists, transfers and runoff shocks once, on a registered-voter basis.

    With ``polls``, the two-way result is anchored to published duels and gets a polling error.
    ``aliases`` names whoever now holds a ballot slot (slot id -> successor) in the result.
    """
    positions = config["candidatePositions"]
    validate_runoff_config(config, set(positions))
    if set(shares) != set(positions) | {"other", "abstention"}:
        raise ValueError("Candidate shares do not match runoff configuration")
    if any(not math.isfinite(float(v)) or v < 0 for v in shares.values()) or abs(sum(shares.values()) - 1) > 1e-8:
        raise ValueError("First-round shares must form a probability simplex")
    rng = random.Random(seed ^ 0x6A09E667)
    # Stable random tiebreaker avoids alphabetically preferring a candidate.
    tie_order = {candidate: rng.random() for candidate in positions}
    finalists = sorted(positions, key=lambda c: (-shares[c], tie_order[c]))[:2]
    a, b = finalists
    if shares[b] <= 0:
        raise ValueError("At least two modelled candidates must have positive shares")
    shocks = [{"id": s["id"], "title": s["title"], "logOddsShift": rng.gauss(0, s["standardDeviation"])} for s in config["eventShocks"]]
    votes = transfer(shares, config, a, b, sum(item["logOddsShift"] for item in shocks))
    total = votes[a] + votes[b]
    if total <= 0:
        raise ValueError("Runoff has no modelled votes")
    named = lambda slot: (aliases or {}).get(slot, slot)
    if polls is not None:
        base = transfer(baseline_shares, config, a, b, 0.0)
        share = anchored_share(named(a), named(b), votes[a] / total, base[a] / (base[a] + base[b]), polls,
                               random.Random(seed ^ 0x3C6EF372))
        votes = {a: share * total, b: (1 - share) * total}
    winner = a if votes[a] > votes[b] else b if votes[b] > votes[a] else rng.choice(finalists)
    return {"finalists": [named(c) for c in finalists], "winner": named(winner),
            "shares": {named(c): votes[c] / total for c in (a, b)},
            "registeredVotes": {named(c): votes[c] for c in (a, b)},
            "shocks": shocks, "modelledValidVotes": total}


def prepare_worker() -> None:
    # The validated artifact is immutable during a run (its hash is bound in the
    # manifest). Avoid parsing and re-validating 37 MB for every individual path.
    import scripts.trajectories.coupled_simulation as coupled
    coupled.load_precompute_artifact = lru_cache(maxsize=1)(coupled.load_precompute_artifact)


def path_events(event_path: list[dict]) -> tuple[list[dict], dict[str, str]]:
    """Compact events, plus who took over each ballot slot (slot id -> successor).

    Weekly shares stay keyed by slot; later events are renamed to the successor.
    """
    events, aliases = [], {}
    for e in event_path:
        kind = e["eventType"]
        claim = str((e.get("details") or {}).get("claim_id", ""))
        if claim.startswith(REPLACEMENT_CLAIM_PREFIX):
            kind = "ticket_replacement"
            slot = e["actors"][0]
            aliases[slot] = e["details"]["position"]
        events.append({"week": e["weekIndex"], "type": kind, "intensity": e["impactIntensity"],
                       "actors": [aliases.get(c, c) for c in e["actors"]],
                       "targets": [aliases.get(c, c) for c in e["targets"]]})
    return events, aliases


def compute_path(args: tuple[int, dict]) -> dict:
    seed, inputs = args
    record = run_coupled_demo(seed=seed, weeks=WEEKS, parameter_mode="posterior", compare_zero=False,
                              baseline_path=BASELINE, policy_2027=True, impact_library_path=LIBRARY,
                              calendar_start=START_DATE, fixed_selection_shares=True, impact_gain=0.5,
                              persuasion_enabled=False)
    if record["persuasionEnabled"] or len(record["weekly"]) != WEEKS:
        raise ValueError("Expected a complete zero-persuasion first-round path")
    weekly, election_day = apply_noise([w["sharesAfter"] for w in record["weekly"]], inputs["noise"], seed)
    events, aliases = path_events(record["eventPath"])
    second = runoff(election_day, inputs["config"], seed, inputs["baselineShares"], inputs["polls"], aliases)
    election_day = {aliases.get(k, k): v for k, v in election_day.items()}
    return {"seed": seed, "weeks": [{"week": w["weekIndex"], "shares": shares} for w, shares in zip(record["weekly"], weekly)],
            "firstRound": election_day, "events": events, "runoff": second,
            "unavailableOrdinaryResponses": record["impactCoverage"]["unavailableImpactCount"],
            "recordHash": record["recordHash"]}


def rounded(value):
    if isinstance(value, float):
        return round(value, 4)
    if isinstance(value, dict):
        return {k: rounded(v) for k, v in value.items()}
    return [rounded(v) for v in value] if isinstance(value, list) else value


def key_for(path: dict) -> str:
    return "|".join(sorted(path["runoff"]["finalists"]))


def summarize(paths: list[dict], config: dict, seed: int, validation: list[dict] | None = None, sample_size: int = 100) -> dict:
    if not paths:
        raise ValueError("Cannot summarize empty ensemble")
    duels: dict[str, dict] = {}
    groups: dict[str, dict] = {}
    winners: Counter = Counter()
    for path in paths:
        duel = key_for(path)
        finalists = sorted(path["runoff"]["finalists"])
        winner = path["runoff"]["winner"]
        withdrew = any(e["type"] in {"withdrawal", "withdrawal_with_endorsement"} for e in path["events"])
        d = duels.setdefault(duel, {"key": duel, "candidates": finalists, "count": 0, "wins": {c: 0 for c in finalists}})
        d["count"] += 1
        d["wins"][winner] += 1
        winners[winner] += 1
        group_key = f"{duel}|{winner}|{'withdrawal' if withdrew else 'no_withdrawal'}"
        g = groups.setdefault(group_key, {"key": group_key, "duel": duel, "winner": winner, "withdrawal": withdrew, "count": 0, "exampleSeed": path["seed"]})
        g["count"] += 1
    # Keep one representative for every (duel, winner, withdrawal) group, then
    # select the remaining display lines uniformly from the full ensemble.
    exemplar_seeds = {g["exampleSeed"] for g in groups.values()}
    examples = [p for p in paths if p["seed"] in exemplar_seeds]
    extras = [p for p in paths if p["seed"] not in exemplar_seeds]
    sampled = random.Random(seed ^ 0xC0FFEE).sample(extras, min(len(extras), max(0, sample_size - len(examples))))
    # The browser ships these: 4 decimals is 0.01 point and keeps the page a third of the size.
    displayed = [rounded(p) for p in sorted(examples + sampled, key=lambda p: p["seed"])]
    validation_summary = None
    if validation:
        other = Counter(key_for(p) for p in validation)
        other_winners = Counter(p["runoff"]["winner"] for p in validation)
        keys = set(duels) | set(other)
        winner_keys = set(winners) | set(other_winners)
        validation_summary = {"paths": len(validation),
          "maxDuelFrequencyDifference": max(abs(duels.get(k, {}).get("count", 0) / len(paths) - other[k] / len(validation)) for k in keys),
          "maxWinnerFrequencyDifference": max(abs(winners[k] / len(paths) - other_winners[k] / len(validation)) for k in winner_keys),
          "duels": dict(sorted(other.items())), "winners": dict(sorted(other_winners.items()))}
    return {"schemaVersion": 1, "label": "Exploratory two-round model, not an election forecast", "releaseReady": False,
            "provenance": {"policy": POLICY_VERSION, "start": START_DATE, "primarySeed": seed, "paths": len(paths),
                "parameterMode": "posterior", "firstRoundResponse": "zero_persuasion_structural_withdrawals_historical_drift_and_poll_error", "fixedEventSelectionShares": True,
                "noiseSha256": file_sha(NOISE), "pollInputsSha256": file_sha(POLL_INPUTS),
                "baselineSha256": file_sha(BASELINE), "impactLibrarySha256": file_sha(LIBRARY), "runoffConfigSha256": file_sha(CONFIG),
                "generatorCodeSha256": file_sha(ROOT / "scripts/trajectories/policy_2027.py"),
                "runoffCodeSha256": file_sha(Path(__file__)), "ordinaryResponses": "Not applied by assumption; unavailable does not mean proven zero.",
                "excludedFromRunoff": config["baselineUncommitted"]},
            "runoffAssumptions": config, "paths": displayed,
            "duels": sorted(duels.values(), key=lambda d: (-d["count"], d["key"])),
            "winners": [{"candidate": k, "count": v} for k, v in winners.most_common()],
            "pathGroups": sorted(groups.values(), key=lambda g: (-g["count"], g["key"])),
            "validation": validation_summary}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--paths", type=int, default=2000)
    parser.add_argument("--validation-paths", type=int, default=1000)
    parser.add_argument("--seed", type=int, default=310000)
    parser.add_argument("--validation-seed", type=int, default=410000)
    parser.add_argument("--workers", type=int, default=6)
    parser.add_argument("--sample-size", type=int, default=100)
    parser.add_argument("--work-dir", type=Path, required=True, help="dedicated directory for resumable raw path records")
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    if args.paths <= 0 or args.validation_paths < 0 or args.workers <= 0 or args.sample_size <= 0:
        parser.error("path counts, worker count and sample size must be positive (validation may be zero)")
    seeds = list(range(args.seed, args.seed + args.paths)) + list(range(args.validation_seed, args.validation_seed + args.validation_paths))
    if len(set(seeds)) != len(seeds):
        parser.error("primary and validation seed ranges must not overlap")
    config = json.loads(CONFIG.read_text())
    baseline = json.loads(BASELINE.read_text())
    validate_runoff_config(config, set(baseline["activeCandidates"]))
    inputs = {"config": config, "baselineShares": baseline["shares"],
              "noise": json.loads(NOISE.read_text())["pooled"], "polls": json.loads(POLL_INPUTS.read_text())}
    args.work_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = args.work_dir / "manifest.json"
    raw_path = args.work_dir / "paths.partial.jsonl"
    manifest = {"paths": args.paths, "validationPaths": args.validation_paths, "seed": args.seed, "validationSeed": args.validation_seed,
                "baseline": file_sha(BASELINE), "impactLibrary": file_sha(LIBRARY), "runoffConfig": file_sha(CONFIG),
                "coupledDemo": file_sha(ROOT / "scripts/trajectories/coupled_demo.py"), "policy": file_sha(ROOT / "scripts/trajectories/policy_2027.py"),
                "coupledSimulation": file_sha(ROOT / "scripts/trajectories/coupled_simulation.py"),
                "noise": file_sha(NOISE), "noiseCode": file_sha(ROOT / "scripts/trajectories/first_round_noise.py"),
                "pollInputs": file_sha(POLL_INPUTS), "pollCode": file_sha(ROOT / "scripts/trajectories/poll_inputs_2027.py"),
                "runoffCode": file_sha(Path(__file__))}
    if manifest_path.exists() and json.loads(manifest_path.read_text()) != manifest:
        raise ValueError("Work directory manifest does not match this run; choose a new directory")
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n")
    saved = {}
    if raw_path.exists():
        with raw_path.open() as stream:
            for line in stream:
                item = json.loads(line)
                if item["seed"] not in seeds or item["seed"] in saved:
                    raise ValueError("Unexpected or duplicate seed in checkpoint")
                saved[item["seed"]] = item
    todo = [seed for seed in seeds if seed not in saved]
    print(f"Starting: {len(saved)} cached, {len(todo)} remaining; {args.workers} workers", flush=True)
    with raw_path.open("a") as stream, ProcessPoolExecutor(max_workers=args.workers, initializer=prepare_worker) as pool:
        for item in pool.map(compute_path, ((seed, inputs) for seed in todo), chunksize=1):
            saved[item["seed"]] = item
            stream.write(json.dumps(item, ensure_ascii=False, separators=(",", ":")) + "\n")
            if len(saved) % 25 == 0:
                stream.flush()
                print(f"Completed {len(saved)}/{len(seeds)}", flush=True)
    primary = [saved[s] for s in range(args.seed, args.seed + args.paths)]
    validation = [saved[s] for s in range(args.validation_seed, args.validation_seed + args.validation_paths)]
    result = summarize(primary, config, args.seed, validation, args.sample_size)
    result["provenance"]["validationSeed"] = args.validation_seed
    result["baselineShares"] = inputs["baselineShares"]
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n")
    with gzip.open(args.work_dir / "paths.jsonl.gz", "wt", encoding="utf-8") as out:
        for seed in seeds:
            out.write(json.dumps(saved[seed], ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"Wrote {args.output}; {len(result['paths'])} display paths; validation {result['validation']}", flush=True)


if __name__ == "__main__":
    main()
