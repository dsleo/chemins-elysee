import json
from pathlib import Path
import unittest

from scripts.trajectories.scheduled_sequences import MIN_WEEKS


class LegalTimingTest(unittest.TestCase):
    def test_campaign_affairs_are_single_and_slow(self):
        for year in ("2017", "2022", "2027"):
            record = json.loads(Path(f"src/data/scenario-ensemble-{year}.json").read_text())
            for path in record["paths"]:
                matters: dict[str, dict[str, int]] = {}
                for event in path["events"]:
                    if event["type"] not in ("judicial_matter_opened", *MIN_WEEKS):
                        continue
                    seen = matters.setdefault(event["actors"][0], {})
                    self.assertNotIn(event["type"], seen, f"{year} seed {path['seed']}: repeated stage")
                    seen[event["type"]] = event["week"]
                for stages in matters.values():
                    if "decision_issued" in stages:
                        self.assertGreaterEqual(stages["decision_issued"] - stages["judicial_matter_opened"],
                                                MIN_WEEKS["decision_issued"])
                    if "charge_issued" in stages:
                        self.assertGreaterEqual(stages["charge_issued"] - stages["investigation_opened"],
                                                MIN_WEEKS["charge_issued"])


if __name__ == "__main__":
    unittest.main()
