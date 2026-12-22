"""Run the two-round ensemble from before the 2017 and 2022 first rounds and score it.

It runs withdrawals, drift and poll error. Campaign event effects are not part of
it: their cells name 2027 candidates. Noise is fitted on the other election.

Hindsight that remains: the ballot roster and the candidate
positions used by the runoff model are all set knowing what happened.
"""
from __future__ import annotations

import argparse
from datetime import date, timedelta
import json
from pathlib import Path
import unicodedata

from scripts.trajectories.first_round_noise import CONFIG as NOISE, RESULTS, apply_noise, weekly_polls
from scripts.trajectories.policy_2027 import CampaignCalendar, draw_exits
from scripts.trajectories.poll_inputs_2027 import POLL_INPUTS
from scripts.trajectories.opinion_transition import apply_withdrawal
from scripts.trajectories.runoff_ensemble import CONFIG, runoff

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "data/trajectories/historical/ensemble-backtest.json"
ABSTENTION = 0.25  # assumption; scores use shares among candidates, so it barely matters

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


def setup(year: str, horizon: int = 17) -> dict:
    """Starting shares, calendar, runoff config and scoring truth for one election."""
    polls, actual = weekly_polls(year)
    weeks = min(polls, key=lambda w: (abs(w - horizon), -w))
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
    return {"year": year, "weeks": weeks, "startDate": start_date.isoformat(), "firstRoundDate": first_round.isoformat(),
            "shares": shares, "config": config, "truth": {k: v / total for k, v in truth.items()},
            "finalists": sorted(second), "winner": max(second, key=second.get)}


def withdrawals_path(seed: int, shares: dict, active: list, calendar: CampaignCalendar, positions: dict) -> list[dict]:
    """Weekly shares with withdrawals only: the event cells name 2027 candidates, so they cannot be replayed."""
    from scripts.trajectories.withdrawal_transfer import row  # it reads POSITIONS from here

    withdrawals, _ = draw_exits(seed, shares, active, calendar)
    current, standing, weekly = dict(shares), set(active) | {"abstention", "other"}, []
    for week in range(calendar.weeks):
        for candidate, when in sorted(withdrawals.items()):
            if when == week:
                outcome = apply_withdrawal(current, candidate, standing,
                                           row=row(current, candidate, standing, positions), choices=tuple(shares))
                current, standing = dict(outcome.shares), set(outcome.active_choices)
        weekly.append(dict(current))
    return weekly


def one_draw(args: tuple) -> dict:
    """First-round shares among candidates and the runoff outcome."""
    seed, election, noise, polls = args
    calendar = CampaignCalendar(
        start_date=election["startDate"], first_round_date=election["firstRoundDate"], weeks=election["weeks"],
        debate_weeks=frozenset(), contest_id=f"fr-presidential-{election['year']}",
        path_prefix=f"fr-{election['year']}")
    weekly = withdrawals_path(seed, election["shares"], sorted(election["truth"]), calendar, election["config"]["candidatePositions"])
    _, day = apply_noise(weekly, noise, seed)
    second = runoff(day, election["config"], seed, election["shares"], polls, weeks=election["weeks"])
    total = sum(v for k, v in day.items() if k not in ("abstention", "other"))
    return {"first": {k: day[k] / total for k in election["truth"]},
            "finalists": sorted(second["finalists"]), "winner": second["winner"]}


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
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    noise = json.loads(NOISE.read_text())["elections"]
    polls = {"duels": {"pairs": {}}, "error": json.loads(POLL_INPUTS.read_text())["error"]}
    report = {"schemaVersion": 2, "draws": args.draws, "elections": {}}
    for year in ("2017", "2022"):
        election = setup(year)
        other = next(y for y in noise if y != year)
        draws = [one_draw((seed, election, noise[other], polls)) for seed in range(args.draws)]
        report["elections"][year] = {
            "startDate": election["startDate"], "weeks": election["weeks"], "noiseFittedOn": other,
            "actualFinalists": election["finalists"], "actualWinner": election["winner"],
            **score(draws, election)}
        print(year, json.dumps(report["elections"][year], indent=2, ensure_ascii=False), flush=True)
    args.output.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n")
    print(f"Wrote {args.output}")


if __name__ == "__main__":
    main()
