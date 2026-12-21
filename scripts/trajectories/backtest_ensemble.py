"""Run the two-round ensemble from before the 2017 and 2022 first rounds and score it.

Three variants share the same seeds: ``noise_only`` (poll average, drift and poll
error; no events), ``events`` (the published generator) and ``events_effects``
(plus the offline event-effect table). Noise is fitted on the other election.

Hindsight that remains: the ballot roster, the debate weeks and the candidate
positions used by the runoff model are all set knowing what happened.
"""
from __future__ import annotations

import argparse
from concurrent.futures import ProcessPoolExecutor
from datetime import date, timedelta
import json
from pathlib import Path
import random
import tempfile
import unicodedata

from scripts.trajectories.coupled_demo import run_coupled_demo
from scripts.trajectories.effect_table import apply_effects
from scripts.trajectories.first_round_noise import CONFIG as NOISE, RESULTS, apply_noise, weekly_polls
from scripts.trajectories.policy_2027 import CampaignCalendar
from scripts.trajectories.poll_inputs_2027 import POLL_INPUTS
from scripts.trajectories.runoff_ensemble import CONFIG, path_events, prepare_worker, runoff

ROOT = Path(__file__).resolve().parents[2]
EFFECTS = ROOT / "configs/trajectories/event-effect-table-v1.json"
OUTPUT = ROOT / "data/trajectories/historical/ensemble-backtest.json"
VARIANTS = ("noise_only", "events", "events_effects")
ABSTENTION = 0.25  # assumption; scores use shares among candidates, so it barely matters

# First-round multi-candidate television debates. 2022 had none.
DEBATES = {"2017": ("2017-03-20", "2017-04-04", "2017-04-20"), "2022": ()}
# Left-right positions for the runoff model, same scale as the 2027 config. Set with hindsight.
POSITIONS = {
    "2017": {"Nathalie Arthaud": -2.0, "Philippe Poutou": -1.9, "Jean-Luc Mélenchon": -1.5, "Benoît Hamon": -0.9,
             "Emmanuel Macron": 0.0, "Jean Lassalle": 0.3, "Jacques Cheminade": 0.3, "François Fillon": 0.9,
             "Nicolas Dupont-Aignan": 1.35, "François Asselineau": 1.4, "Marine Le Pen": 1.65},
    "2022": {"Nathalie Arthaud": -2.0, "Philippe Poutou": -1.9, "Jean-Luc Mélenchon": -1.5, "Fabien Roussel": -1.1,
             "Yannick Jadot": -0.9, "Anne Hidalgo": -0.6, "Emmanuel Macron": 0.0, "Jean Lassalle": 0.3,
             "Valérie Pécresse": 0.8, "Nicolas Dupont-Aignan": 1.35, "Marine Le Pen": 1.65, "Éric Zemmour": 1.85},
}


def slug(name: str) -> str:
    plain = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return plain.lower().replace(" ", "-")


def setup(year: str) -> dict:
    """Starting shares, calendar, runoff config and scoring truth for one election."""
    polls, actual = weekly_polls(year)
    weeks = min(polls, key=lambda w: (abs(w - 17), -w))
    start = polls[weeks]
    first_round = date.fromisoformat(json.loads(RESULTS.read_text())[year]["results"]["date_premier_tour"])
    start_date = first_round - timedelta(weeks=weeks)
    shares = {slug(name): (1 - ABSTENTION) * value for name, value in start.items()}
    shares.update({"abstention": ABSTENTION, "other": 0.0})
    shares["abstention"] += 1 - sum(shares.values())
    config = json.loads(CONFIG.read_text())
    config["candidatePositions"] = {slug(name): POSITIONS[year][name] for name in start}
    truth = {slug(name): actual[name] for name in start}
    total = sum(truth.values())
    results = json.loads(RESULTS.read_text())[year]["results"]
    second = {slug(name): value for name, value in results["second_tour"].items()}
    debate_weeks = sorted({(date.fromisoformat(d) - start_date).days // 7 for d in DEBATES[year]})
    return {"year": year, "weeks": weeks, "startDate": start_date.isoformat(), "firstRoundDate": first_round.isoformat(),
            "shares": shares, "config": config, "truth": {k: v / total for k, v in truth.items()},
            "finalists": sorted(second), "winner": max(second, key=second.get),
            "debateWeeks": [w for w in debate_weeks if 0 <= w < weeks]}


def one_draw(args: tuple) -> dict:
    """First-round shares among candidates and the runoff outcome, for every variant."""
    seed, election, baseline_path, noise, polls, table = args
    calendar = CampaignCalendar(
        start_date=election["startDate"], first_round_date=election["firstRoundDate"], weeks=election["weeks"],
        debate_weeks=frozenset(election["debateWeeks"]),
        contest_id=f"fr-presidential-{election['year']}", path_prefix=f"fr-{election['year']}",
    )
    record = run_coupled_demo(seed=seed, weeks=election["weeks"], parameter_mode="posterior", policy_2027=True,
                              calendar=calendar, baseline_path=Path(baseline_path), fixed_selection_shares=True,
                              persuasion_enabled=False)
    weekly = [w["sharesAfter"] for w in record["weekly"]]
    events, _ = path_events(record["eventPath"])
    final = {
        "noise_only": [election["shares"]] * election["weeks"],
        "events": weekly,
        "events_effects": weekly[:-1] + [apply_effects(weekly[-1], events, table, random.Random(seed ^ 0x51F1))],
    }
    out = {}
    for variant, vectors in final.items():
        _, day = apply_noise(vectors, noise, seed)
        second = runoff(day, election["config"], seed, election["shares"], polls)
        total = sum(v for k, v in day.items() if k not in ("abstention", "other"))
        out[variant] = {"first": {k: day[k] / total for k in election["truth"]},
                        "finalists": sorted(second["finalists"]), "winner": second["winner"]}
    return out


def crps(samples: list[float], truth: float) -> float:
    """Continuous ranked probability score of an empirical distribution (lower is better)."""
    ordered = sorted(samples)
    n = len(ordered)
    spread = sum((2 * i - n + 1) * value for i, value in enumerate(ordered)) / (n * n)
    return sum(abs(value - truth) for value in ordered) / n - spread


def score(draws: list[dict], election: dict) -> dict:
    n = len(draws)
    inside = {50: 0, 90: 0}
    scores = []
    for candidate, truth in election["truth"].items():
        values = sorted(d["first"][candidate] for d in draws)
        for level in inside:
            tail = (1 - level / 100) / 2
            inside[level] += values[int(tail * (n - 1))] <= truth <= values[int((1 - tail) * (n - 1))]
        scores.append(crps(values, truth))
    return {"candidates": len(scores), "inside50": inside[50], "inside90": inside[90],
            "meanCrpsPoints": round(100 * sum(scores) / len(scores), 3),
            "probabilityActualFinalists": sum(d["finalists"] == election["finalists"] for d in draws) / n,
            "probabilityActualWinner": sum(d["winner"] == election["winner"] for d in draws) / n}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--draws", type=int, default=2000)
    parser.add_argument("--workers", type=int, default=6)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    noise = json.loads(NOISE.read_text())["elections"]
    table = json.loads(EFFECTS.read_text())
    polls = {"duels": {"pairs": {}}, "error": json.loads(POLL_INPUTS.read_text())["error"]}
    report = {"schemaVersion": 1, "draws": args.draws, "elections": {}}
    for year in ("2017", "2022"):
        election = setup(year)
        other = next(y for y in noise if y != year)
        with tempfile.TemporaryDirectory() as directory:
            baseline = Path(directory) / "baseline.json"
            candidates = sorted(election["truth"])
            baseline.write_text(json.dumps({
                "schemaVersion": 2, "shareBasis": "registered_voters", "shares": election["shares"],
                "activeCandidates": candidates, "inactiveCandidates": [],
                "choiceUniverseVersion": f"backtest-{year}", "metadata": {"asOf": election["startDate"]}}))
            jobs = ((seed, election, str(baseline), noise[other], polls, table) for seed in range(args.draws))
            with ProcessPoolExecutor(max_workers=args.workers, initializer=prepare_worker) as pool:
                draws = list(pool.map(one_draw, jobs, chunksize=4))
        report["elections"][year] = {
            "startDate": election["startDate"], "weeks": election["weeks"], "noiseFittedOn": other,
            "actualFinalists": election["finalists"], "actualWinner": election["winner"],
            "variants": {v: score([d[v] for d in draws], election) for v in VARIANTS},
        }
        print(year, json.dumps(report["elections"][year], indent=2, ensure_ascii=False), flush=True)
    args.output.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n")
    print(f"Wrote {args.output}")


if __name__ == "__main__":
    main()
