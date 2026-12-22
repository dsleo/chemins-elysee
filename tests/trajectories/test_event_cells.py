import json
from pathlib import Path
import tempfile
import unittest

from scripts.trajectories.event_cells import BANDS, EventCells, band_of
from scripts.trajectories.persona_panel import PanelResponseUnavailable


def library(cells: dict) -> Path:
    state = {"a": 0.4, "b": 0.3, "abstention": 0.2, "other": 0.1}
    personas = {f"p{age}": {"age": age, "sex": "Femme", "weight": 0.2, "state": state} for _, age in BANDS}
    path = Path(tempfile.mkdtemp()) / "cells.json"
    path.write_text(json.dumps({"personas": personas, "cells": {
        key: {"stimulus": "s", "transfers": {p: transfer for p in personas}} for key, transfer in cells.items()}}))
    return path


class EventCellsTests(unittest.TestCase):
    def test_controls_are_subtracted_and_absent_candidates_get_nothing(self):
        cells = EventCells(library({"proposal|a": ["b", "a", 0.3], "placebo|1": ["b", "a", 0.1]}))
        band = band_of(18)
        after = cells.respond(["proposal|a"], {band: cells.states[band]})[band]
        self.assertAlmostEqual(after["a"], 0.4 + 0.2 * 0.3)
        self.assertAlmostEqual(after["b"], 0.3 - 0.2 * 0.3)
        self.assertAlmostEqual(after["other"], 0.1)
        self.assertAlmostEqual(sum(after.values()), 1)
        without_a = {"a": 0.0, "b": 0.7, "abstention": 0.2, "other": 0.1}
        self.assertEqual(cells.respond(["proposal|a"], {band: without_a})[band]["a"], 0)
        with self.assertRaises(PanelResponseUnavailable):
            cells.respond(["proposal|b"], {band: without_a})

    def test_panel_matches_the_lineup_shares(self):
        cells = EventCells(library({"placebo|1": ["b", "a", 0.0]}))
        shares = {"a": 0.55, "b": 0.05, "abstention": 0.3, "other": 0.1}
        for choice, value in cells.panel(shares).aggregate().items():
            self.assertAlmostEqual(value, shares[choice])


if __name__ == "__main__":
    unittest.main()
