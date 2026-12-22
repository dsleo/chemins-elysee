"""Apply precomputed, candidate-named event responses to age sub-populations.

The library (``generate-event-cells.ts``) holds, per cell, the one vote transfer
each of 200 synthetic personas makes when it learns of an event. Personas are
grouped by age band; a cell becomes, per band, the fraction of each choice's
voters who move to each other choice, minus the same fraction for neutral control
events (model drift). Fractions apply to any line-up: nothing moves from or to a
candidate who is not standing.

The groups are the "personas" of the coupled simulation's panel, so each
generated event is applied to each age band by the existing pipeline. Reach by
intensity is an assumption; so is every response here.
"""
from __future__ import annotations

from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path

from scripts.trajectories.persona_panel import PanelResponseUnavailable, PersonaPanel
from scripts.trajectories.policy_2027 import REPLACEMENT_CLAIM_PREFIX

ROOT = Path(__file__).resolve().parents[2]
LIBRARY = ROOT / "configs/trajectories/event-cells-2027-v1.json"
BANDS = (("18-24", 24), ("25-34", 34), ("35-49", 49), ("50-64", 64), ("65+", 200))
# Share of each band that learns of the event. Assumption: "half" was the central case of the explorer.
REACH = {"ordinary": 0.5, "high": 0.75, "extreme": 1.0}
GAIN = 0.5  # size calibration from the 2022 event backtest (docs/trajectories/gain-calibration-2026-12-18.md)
PLACEBO = "placebo"
# Directed support (actor -> target): the event is about whoever receives it.
BENEFICIARY_EVENTS = ("endorsement", "agreement_ratified")


def band_of(age: float) -> str:
    return next(name for name, top in BANDS if age <= top)


class EventCells:
    """The library, reduced to one net transfer matrix per cell and age band."""

    def __init__(self, path: Path = LIBRARY) -> None:
        raw = path.read_bytes()
        library = json.loads(raw)
        self.sha256 = sha256(raw).hexdigest()
        personas = library["personas"]
        members: dict[str, list[str]] = defaultdict(list)
        for persona_id, persona in personas.items():
            members[band_of(persona["age"])].append(persona_id)
        self.bands = tuple(name for name, _ in BANDS if name in members)
        self.weights = {b: sum(personas[p]["weight"] for p in members[b]) for b in self.bands}
        self.choices = tuple(next(iter(personas.values()))["state"])
        # Persona-weighted starting shares of each band.
        self.states = {b: {c: sum(personas[p]["weight"] * personas[p]["state"][c] for p in members[b]) / self.weights[b]
                           for c in self.choices} for b in self.bands}
        mass = {b: {c: self.states[b][c] * self.weights[b] for c in self.choices} for b in self.bands}

        def matrix(transfers: dict) -> dict[str, dict[tuple[str, str], float]]:
            result: dict[str, dict] = {b: defaultdict(float) for b in self.bands}
            for b in self.bands:
                for persona_id in members[b]:
                    if persona_id not in transfers:
                        continue
                    source, destination, fraction = transfers[persona_id]
                    moved = personas[persona_id]["weight"] * personas[persona_id]["state"][source] * fraction
                    if source != destination and mass[b][source] > 0:
                        result[b][source, destination] += moved / mass[b][source]
            return result

        cells = {key: matrix(value["transfers"]) for key, value in library["cells"].items()}
        placebos = [cells.pop(key) for key in list(cells) if key.startswith(f"{PLACEBO}|")]
        if not placebos:
            raise ValueError("The event library needs neutral control cells")
        for cell in cells.values():
            for b in self.bands:
                for placebo in placebos:
                    for pair, value in placebo[b].items():
                        cell[b][pair] -= value / len(placebos)
        self.cells = cells

    def respond(self, cell_ids: list[str], states: dict[str, dict[str, float]]) -> dict[str, dict[str, float]]:
        """Each band's shares once everyone in it knows of the event."""
        missing = [key for key in cell_ids if key not in self.cells]
        if missing:
            raise PanelResponseUnavailable(f"no precomputed cell for {missing}")
        result = {}
        for band, state in states.items():
            after = dict(state)
            for key in cell_ids:
                for (source, destination), fraction in self.cells[key][band].items():
                    # A candidate who is not standing neither gains nor loses.
                    if state.get(source, 0) > 0 and state.get(destination, 0) > 0:
                        moved = fraction * state[source]
                        after[source] -= moved
                        after[destination] += moved
            clipped = {c: max(0.0, v) for c, v in after.items()}
            scale = (1 - state["other"]) / (sum(clipped.values()) - clipped["other"])
            result[band] = {c: v if c == "other" else v * scale for c, v in clipped.items()}
        return result

    def panel(self, shares: dict[str, float]) -> PersonaPanel:
        """Age bands raked so that together they equal the line-up's starting shares."""
        choices = tuple(shares)
        table = {b: {c: self.weights[b] * self.states[b].get(c, 0.0) for c in choices} for b in self.bands}
        for _ in range(500):
            for c in choices:
                total = sum(table[b][c] for b in self.bands)
                if shares[c] > 0 and total <= 0:
                    raise ValueError(f"No persona support for {c}")
                for b in self.bands:
                    table[b][c] *= shares[c] / total if total > 0 else 0.0
            error = 0.0
            for b in self.bands:
                total = sum(table[b].values())
                error = max(error, abs(total - self.weights[b]))
                table[b] = {c: v * self.weights[b] / total for c, v in table[b].items()}
            if error < 1e-12:
                break
        states = {b: {c: table[b][c] / self.weights[b] for c in choices} for b in self.bands}
        return PersonaPanel.create(states, self.weights, choices, expected_shares=shares,
                                   weight_basis="200 synthetic personas, age x sex x region weights, grouped by age band")


class Responder:
    """The response and exposure callbacks of one simulated path."""

    precomputed = True  # self-contained: the simulation needs no other impact library
    response_source = "precomputed_event_cell"

    def __init__(self, cells: EventCells, seed: int, replacements: dict[str, tuple[str, int]]) -> None:
        self.cells, self.seed, self.replacements = cells, seed, replacements

    def performers(self, actors, occurrence_id: str) -> tuple[str, str]:
        """Who is judged to have done best and worst in a debate (a seeded draw, not a model)."""
        order = sorted(actors, key=lambda c: sha256(f"{self.seed}:{occurrence_id}:{c}".encode()).digest())
        return order[0], order[-1]

    def cell_ids(self, event) -> list[str]:
        def named(slot: str) -> str:
            successor, week = self.replacements.get(slot, (slot, 0))
            return successor if event.week_index >= week else slot

        kind = event.event_type
        if kind.startswith("context:"):
            return [f"{kind}|"]
        if kind == "debate":
            best, worst = self.performers(event.actors, event.occurrence_id)
            return [f"debate_strong|{named(best)}", f"debate_weak|{named(worst)}"]
        return [f"{kind}|{named((event.targets if kind in BENEFICIARY_EVENTS else event.actors)[0])}"]

    def exposure(self, event, panel: PersonaPanel) -> dict[str, float]:
        return dict.fromkeys(panel.persona_ids, REACH[event.impact_intensity])

    def __call__(self, event, states):
        if str((event.details or {}).get("claim_id", "")).startswith(REPLACEMENT_CLAIM_PREFIX):
            return {key: dict(value) for key, value in states.items()}
        return self.cells.respond(self.cell_ids(event), states)
