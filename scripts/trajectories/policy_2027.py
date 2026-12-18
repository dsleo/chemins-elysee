"""Explicit assumptions for a conditional 2027 first-round scenario."""
from __future__ import annotations

from hashlib import sha256
import random
from typing import Mapping, Sequence

from scripts.trajectories.campaign_options import campaign_options
from scripts.trajectories.ontology import (
    CandidateStatus, CampaignState, build_event, generated_occurrence_id, generation_key_for_slot,
)

POLICY_VERSION = "fr-2027-conditional-v4"
START_DATE = "2026-12-21"
FIRST_ROUND_DATE = "2027-04-18"
WEEKS = 17
DEBATE_WEEKS = frozenset({4, 8, 12, 15})
INTENSITY_WEIGHTS = (("zero", 0.05), ("ordinary", 0.75), ("high", 0.17), ("extreme", 0.03))
# Cap on the share of untargeted context events (no actors or targets) among all applied events.
# Set just above the pooled 2017 share: 26 of 49 accepted annotations (0.53) were context:* types.
# The share drifts across the window (0.76 in weeks 0-9, 0.41 in weeks 10-19), and the 2022 file
# has no context categories, so this is a ceiling that rarely binds on average, not a calibration.
# Source: data/trajectories/historical/events/benchmark/france-2017-20-week-fitted-parameters.json
# Review: docs/trajectories/context-cap-review-2026-12-18.md (confidence about 55%)
UNTARGETED_CONTEXT_SHARE_CAP = 0.55
WITHDRAWAL_TYPES = frozenset({"withdrawal", "withdrawal_with_endorsement"})


def _fraction(seed: int, key: str) -> float:
    return int.from_bytes(sha256(f"{seed}:{key}".encode()).digest()[:8], "big") / 2**64


def make_options(path_id: str, weeks: int, seed: int, *, week_offset: int = 0):
    if type(week_offset) is not int or week_offset < 0:
        raise ValueError("week_offset must be a non-negative integer")
    def options(state: CampaignState, shares: Mapping[str, float], week: int):
        active = sorted(c for c in state.candidates if state.status(c) == CandidateStatus.ACTIVE)
        fixtures = []
        absolute_week = week + week_offset
        if absolute_week in DEBATE_WEEKS and len(active) >= 2:
            participants = sorted(active, key=lambda c: _fraction(seed, f"debate:{absolute_week}:{c}"))[:6]
            key = generation_key_for_slot(path_id=path_id, week_index=week, slot="scheduled-debate")
            fixtures.append(build_event(
                "debate", actors=participants, occurrence_id=generated_occurrence_id(key),
                generation_key=key, week_index=week,
                details={"debate_id": f"scenario-debate-{absolute_week}", "format": "multi-candidate debate"},
            ))

        def details(kind, actors, targets, index):
            if kind == "campaign_visit":
                cities = ("lyon", "lille", "marseille", "nantes", "toulouse", "bordeaux", "strasbourg")
                city = cities[int(_fraction(seed, f"city:{index}:{actors[0]}") * len(cities))]
                return {"visit_id": f"visit-{actors[0]}-{index}", "location_id": city}
            if kind == "proposal":
                areas = ("housing", "education", "health", "transport", "budget", "employment")
                area = areas[int(_fraction(seed, f"area:{index}:{actors[0]}") * len(areas))]
                return {"proposal_id": f"proposal-{actors[0]}-{index}",
                        "policy_area_id": area, "summary": f"Scenario proposal on {area}"}
            if kind == "statement":
                return {"claim_id": f"claim-{actors[0]}-{index}", "statement_kind": "policy_position",
                        "policy_area_id": "public-policy"}
            return None

        offered = campaign_options(
            state, week, path_id=path_id, contest_id="fr-presidential-2027",
            primary_contest_id="scenario-primary", opportunities=fixtures, details=details,
        )
        # Non-withdrawal events may only involve candidates still active this week: a withdrawn
        # or standby candidate cannot endorse, ratify agreements, or be endorsed. The ontology's
        # endorse() allows post-withdrawal endorsements in general; this scenario does not.
        return [event for event in offered
                if str(event.event_type) not in {"primary_candidacy", "primary_result", "candidacy", "non_candidacy"}
                and (str(event.event_type) not in WITHDRAWAL_TYPES
                     or (len(active) > 3 and week < weeks - 2))
                and (str(event.event_type) in WITHDRAWAL_TYPES or set(event.actors + event.targets) <= set(active))]
    return options


def make_selector(options):
    def select(_state, _kind, choices: Sequence, rng: random.Random):
        # The options callback supplies the current shares to the selector.
        shares = options.current_shares
        weights = [0.5 + 0.5 * len(choices) * max(0.0, shares.get(event.actors[0], 0.0))
                   if event.actors else 1.0 for event in choices]
        return rng.choices(choices, weights=weights, k=1)[0]
    return select


def with_selection_shares(options, fixed_shares=None):
    """fixed_shares: weight actor selection by these shares throughout, so the event path does not depend on persuasion."""
    def wrapped(state, shares, week):
        wrapped.current_shares = shares if fixed_shares is None else fixed_shares
        return options(state, shares, week)
    wrapped.current_shares = {}
    return wrapped


def make_intensity_policy(seed: int):
    def intensity(event):
        value = _fraction(seed, f"intensity:{event.occurrence_id}")
        cumulative = 0.0
        for level, weight in INTENSITY_WEIGHTS:
            cumulative += weight
            if value < cumulative:
                return level
        return "extreme"
    return intensity


