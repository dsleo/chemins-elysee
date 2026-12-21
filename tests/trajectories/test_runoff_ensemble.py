import json
from pathlib import Path
import unittest
from scripts.trajectories.runoff_ensemble import BASELINE, CONFIG, LIBRARY, path_events, runoff, summarize, validate_runoff_config
from scripts.trajectories.coupled_demo import run_coupled_demo


class RunoffEnsembleTests(unittest.TestCase):
    def setUp(self):
        self.config = json.loads(CONFIG.read_text())
        self.shares = {candidate: 0.0 for candidate in self.config["candidatePositions"]}
        self.shares.update({"le-pen": .35, "melenchon": .30, "glucksmann": .15, "abstention": .1, "other": .1})

    def test_runoff_conserves_votes_and_excludes_non_candidates(self):
        outcome = runoff(self.shares, self.config, 11)
        self.assertEqual(outcome["finalists"], ["le-pen", "melenchon"])
        self.assertIn(outcome["winner"], outcome["finalists"])
        self.assertAlmostEqual(sum(outcome["shares"].values()), 1)
        self.assertAlmostEqual(sum(outcome["registeredVotes"].values()), .65 * .95 + .15 * .70)
        self.assertEqual(outcome, runoff(self.shares, self.config, 11))

    def test_model_changes_with_config_and_rejects_invalid_input(self):
        config = dict(self.config, eliminatedTurnout=0)
        result = runoff(self.shares, config, 11)
        self.assertAlmostEqual(sum(result["registeredVotes"].values()), .65 * .95)
        with self.assertRaises(ValueError):
            validate_runoff_config(dict(config, ownRetention=.9, ownCrossVote=.2), set(config["candidatePositions"]))
        with self.assertRaises(ValueError):
            runoff(dict(self.shares, **{"le-pen": -1}), self.config, 11)

    def test_standalone_zero_persuasion_matches_paired_comparator(self):
        options = dict(seed=5010, weeks=3, parameter_mode="posterior", baseline_path=BASELINE,
                       policy_2027=True, impact_library_path=LIBRARY, calendar_start="2026-12-21",
                       fixed_selection_shares=True, impact_gain=.5)
        standalone = run_coupled_demo(**options, persuasion_enabled=False)
        paired = run_coupled_demo(**options, compare_zero=True)["zeroPersuasion"]
        self.assertFalse(standalone["persuasionEnabled"])
        self.assertEqual(standalone["recordHash"], paired["recordHash"])
        self.assertEqual(standalone["weekly"], paired["weekly"])

    def test_replacement_renames_the_slot_from_its_week_on(self):
        def event(kind, week, actors, details=None):
            return {"eventType": kind, "weekIndex": week, "actors": actors, "targets": [],
                    "impactIntensity": "zero", "details": details}
        events, aliases = path_events([
            event("statement", 1, ["le-pen"]),
            event("statement", 2, ["le-pen"], {"claim_id": "ticket-replacement-le-pen-bardella", "position": "bardella"}),
            event("proposal", 3, ["le-pen"])])
        self.assertEqual(aliases, {"le-pen": "bardella"})
        self.assertEqual([e["actors"] for e in events], [["le-pen"], ["bardella"], ["bardella"]])
        self.assertEqual(events[1]["type"], "ticket_replacement")
        outcome = runoff(self.shares, self.config, 11, aliases=aliases)
        self.assertEqual(outcome["finalists"], ["bardella", "melenchon"])
        self.assertIn(outcome["winner"], outcome["finalists"])

    def test_summary_reconciles_duels_winners_and_groups_and_reserves_examples(self):
        def path(seed, winner, withdraw):
            events = [{"type": "withdrawal", "week": 1}] if withdraw else []
            return {"seed": seed, "events": events, "runoff": {"finalists": ["le-pen", "melenchon"], "winner": winner}}
        paths = [path(10, "le-pen", True), path(11, "melenchon", False), path(12, "le-pen", True)]
        summary = summarize(paths, self.config, 8, validation=paths, sample_size=1)
        self.assertEqual(summary["provenance"]["paths"], 3)
        self.assertEqual(summary["duels"][0]["count"], 3)
        self.assertEqual(summary["duels"][0]["wins"], {"le-pen": 2, "melenchon": 1})
        self.assertEqual(sum(row["count"] for row in summary["winners"]), 3)
        self.assertEqual(sum(row["count"] for row in summary["pathGroups"]), 3)
        self.assertEqual({row["seed"] for row in summary["paths"]}, {10, 11})
        self.assertEqual(summary["validation"]["maxDuelFrequencyDifference"], 0)
        self.assertEqual(summary["validation"]["maxWinnerFrequencyDifference"], 0)


if __name__ == "__main__":
    unittest.main()
