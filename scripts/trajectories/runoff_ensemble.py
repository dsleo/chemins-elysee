"""Reproducible, exploratory two-round paths using the v4 zero-persuasion comparator.

This is not a forecast. Ordinary event persuasion is explicitly set to zero as a
scenario assumption; missing event responses do not constitute evidence of zero.
Runoff transfers, candidate positions and shocks are subjective. Modelled
finalists are selected from the fixed working roster, not the eventual ballot.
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
from scripts.trajectories.policy_2027 import POLICY_VERSION, WEEKS, START_DATE

ROOT = Path(__file__).resolve().parents[2]
BASELINE = ROOT / "data/trajectories/impact-library/registered-baseline-2027-v1.json"
LIBRARY = ROOT / "data/trajectories/impact-library/precomputed-impact-matched-raw-v2.json"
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


def runoff(shares: dict[str, float], config: dict, seed: int) -> dict:
    """Draw finalists, transfers and runoff shocks once, on a registered-voter basis."""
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
    overall_shift = sum(item["logOddsShift"] for item in shocks)
    own = config["ownRetention"]
    cross = config["ownCrossVote"]
    votes = {a: own * shares[a] + cross * shares[b], b: own * shares[b] + cross * shares[a]}
    scale = config["distanceScale"]
    for candidate in positions:
        if candidate in finalists:
            continue
        # Positive shift favours the first finalist; logistic stays in [0,1].
        log_odds = (abs(positions[candidate] - positions[b]) - abs(positions[candidate] - positions[a])) / scale + overall_shift
        fraction = 1 / (1 + math.exp(-max(-50, min(50, log_odds))))
        participating = shares[candidate] * config["eliminatedTurnout"]
        votes[a] += participating * fraction
        votes[b] += participating * (1 - fraction)
    total = votes[a] + votes[b]
    if total <= 0:
        raise ValueError("Runoff has no modelled votes")
    winner = a if votes[a] > votes[b] else b if votes[b] > votes[a] else rng.choice(finalists)
    return {"finalists": finalists, "winner": winner,
            "shares": {a: votes[a] / total, b: votes[b] / total}, "registeredVotes": votes,
            "shocks": shocks, "modelledValidVotes": total}


def prepare_worker() -> None:
    # The validated artifact is immutable during a run (its hash is bound in the
    # manifest). Avoid parsing and re-validating 37 MB for every individual path.
    import scripts.trajectories.coupled_simulation as coupled
    coupled.load_precompute_artifact = lru_cache(maxsize=1)(coupled.load_precompute_artifact)


def compute_path(args: tuple[int, dict]) -> dict:
    seed, config = args
    record = run_coupled_demo(seed=seed, weeks=WEEKS, parameter_mode="posterior", compare_zero=False,
                              baseline_path=BASELINE, policy_2027=True, impact_library_path=LIBRARY,
                              calendar_start=START_DATE, fixed_selection_shares=True, impact_gain=0.5,
                              persuasion_enabled=False)
    if record["persuasionEnabled"] or len(record["weekly"]) != WEEKS:
        raise ValueError("Expected a complete zero-persuasion first-round path")
    shares = record["weekly"][-1]["sharesAfter"]
    second = runoff(shares, config, seed)
    events = [{"week": e["weekIndex"], "type": e["eventType"], "actors": e["actors"], "targets": e["targets"]} for e in record["eventPath"]]
    return {"seed": seed, "weeks": [{"week": w["weekIndex"], "shares": w["sharesAfter"]} for w in record["weekly"]],
            "events": events, "runoff": second,
            "unavailableOrdinaryResponses": record["impactCoverage"]["unavailableImpactCount"],
            "recordHash": record["recordHash"]}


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
    displayed = sorted(examples + sampled, key=lambda p: p["seed"])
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
                "parameterMode": "posterior", "firstRoundResponse": "zero_persuasion_assumption_with_structural_withdrawals", "fixedEventSelectionShares": True,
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
    args.work_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = args.work_dir / "manifest.json"
    raw_path = args.work_dir / "paths.partial.jsonl"
    manifest = {"paths": args.paths, "validationPaths": args.validation_paths, "seed": args.seed, "validationSeed": args.validation_seed,
                "baseline": file_sha(BASELINE), "impactLibrary": file_sha(LIBRARY), "runoffConfig": file_sha(CONFIG),
                "coupledDemo": file_sha(ROOT / "scripts/trajectories/coupled_demo.py"), "policy": file_sha(ROOT / "scripts/trajectories/policy_2027.py"),
                "coupledSimulation": file_sha(ROOT / "scripts/trajectories/coupled_simulation.py"),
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
        for item in pool.map(compute_path, ((seed, config) for seed in todo), chunksize=1):
            saved[item["seed"]] = item
            stream.write(json.dumps(item, ensure_ascii=False, separators=(",", ":")) + "\n")
            if len(saved) % 25 == 0:
                stream.flush()
                print(f"Completed {len(saved)}/{len(seeds)}", flush=True)
    primary = [saved[s] for s in range(args.seed, args.seed + args.paths)]
    validation = [saved[s] for s in range(args.validation_seed, args.validation_seed + args.validation_paths)]
    result = summarize(primary, config, args.seed, validation, args.sample_size)
    result["provenance"]["validationSeed"] = args.validation_seed
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n")
    with gzip.open(args.work_dir / "paths.jsonl.gz", "wt", encoding="utf-8") as out:
        for seed in seeds:
            out.write(json.dumps(saved[seed], ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"Wrote {args.output}; {len(result['paths'])} display paths; validation {result['validation']}", flush=True)


if __name__ == "__main__":
    main()
