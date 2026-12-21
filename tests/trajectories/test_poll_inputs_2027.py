import json
import math
import random
import unittest

from scripts.trajectories.opinion_baseline import from_registered_shares
from scripts.trajectories.poll_inputs_2027 import (
    BASELINE_V2, ELECTIONS, POLL_INPUTS, anchored_share, build_baseline_v2, build_poll_inputs,
)


def rows(poll, pollster, end, tour, scores):
    return [{"sondage_id": poll, "institut": pollster, "terrain_fin": end, "tour": tour, "configuration": "1",
             "configuration_principale": "1" if tour == "1" else "", "candidat_id": c, "score": str(s)}
            for c, s in scores.items()]


class PollInputsTests(unittest.TestCase):
    def setUp(self):
        data = (rows("a1", "A", "2026-12-01", "1", {"x": 60, "y": 40})
                + rows("a2", "A", "2026-12-02", "1", {"x": 60, "y": 40})
                + rows("b1", "B", "2026-12-03", "1", {"x": 30, "y": 70})
                + rows("old", "B", "2026-01-01", "1", {"x": 1, "y": 99})
                + rows("a3", "A", "2026-12-03", "2", {"y": 30, "x": 70}))
        self.elections = json.loads(ELECTIONS.read_text(encoding="utf-8"))
        self.inputs = build_poll_inputs(data, self.elections, source_sha256="s")

    def test_averages_balance_pollsters_and_respect_window(self):
        first = self.inputs["firstRound"]["candidates"]
        self.assertAlmostEqual(first["x"]["mean"], 0.45)
        self.assertEqual((first["x"]["n"], first["x"]["pollsters"]), (3, 2))
        self.assertEqual(self.inputs["duels"]["pairs"]["x|y"]["mean"], 0.7)

    def test_baseline_keeps_abstention_and_other(self):
        v1 = {"shares": {"x": 0.3, "y": 0.3, "z": 0.0, "other": 0.1, "abstention": 0.3},
              "activeCandidates": ["x", "y"], "inactiveCandidates": ["z"],
              "choiceUniverseVersion": "v", "metadata": {}}
        v2 = build_baseline_v2(v1, self.inputs)
        self.assertAlmostEqual(v2["shares"]["x"], 0.6 * 0.45)
        self.assertEqual((v2["shares"]["z"], v2["shares"]["other"], v2["shares"]["abstention"]), (0.0, 0.1, 0.3))
        self.assertAlmostEqual(sum(v2["shares"].values()), 1)

    def test_anchor_applies_poll_correction_and_is_symmetric(self):
        quiet = dict(self.inputs, error={"duelLogitSd": 0, "unpolledLogitSd": 0})
        self.assertAlmostEqual(anchored_share("x", "y", 0.6, 0.6, quiet, random.Random(1)), 0.7)
        moved = anchored_share("x", "y", 0.65, 0.6, quiet, random.Random(1))
        self.assertGreater(moved, 0.7)
        self.assertAlmostEqual(anchored_share("x", "z", 0.65, 0.6, quiet, random.Random(1)), 0.65)
        for pair in (("x", "y"), ("x", "z")):
            a, b = pair
            forward = anchored_share(a, b, 0.65, 0.6, self.inputs, random.Random(3))
            backward = anchored_share(b, a, 0.35, 0.4, self.inputs, random.Random(3))
            self.assertAlmostEqual(forward + backward, 1)

    def test_error_sizes(self):
        error = self.inputs["error"]
        self.assertTrue(0.1 < error["duelLogitSd"] < 0.3)
        self.assertGreater(error["unpolledLogitSd"], error["duelLogitSd"])
        self.assertEqual(len(error["duelBasis"]), 2)

    def test_frozen_files_are_consistent(self):
        inputs = json.loads(POLL_INPUTS.read_text(encoding="utf-8"))
        record = json.loads(BASELINE_V2.read_text(encoding="utf-8"))
        self.assertEqual((record["schemaVersion"], record["shareBasis"]), (2, "registered_voters"))
        self.assertEqual(record["metadata"]["asOf"], inputs["asOf"])
        self.assertEqual(record["metadata"]["provenance"]["sondaxSha256"], inputs["source"]["sha256"])
        from_registered_shares(record["shares"], active_candidates=record["activeCandidates"],
                               inactive_candidates=record["inactiveCandidates"],
                               choice_universe_version=record["choiceUniverseVersion"], as_of=inputs["asOf"])
        means = inputs["firstRound"]["candidates"]
        ratios = [record["shares"][c] / means[c]["mean"] for c in record["activeCandidates"]]
        self.assertTrue(all(math.isclose(r, ratios[0]) for r in ratios))


if __name__ == "__main__":
    unittest.main()
