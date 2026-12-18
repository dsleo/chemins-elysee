# Reviewer start here

Status as of 16 December 2026. This page is the short route through the trajectory work in this branch. The current goal is to inspect and tune an exploratory event-path pipeline. The branch does not claim a forecast or measured opinion effects.

## Read in this order

1. [Architecture and scientific roadmap relationship](architecture.md) for the model boundary and the role of the original [`spec-overview.html`](spec-overview.html).
2. [Implementation plan](opinion-engine-implementation-plan.md) and [technical specification](technical-spec.md) for runtime and data contracts.
3. [Current handoff](external-review-handoff.md) for the exact 2027 runtime behavior, impact coverage, and current evidence limits.
4. [Historical path experiment guide](historical-path-experiment.md) for commands, files, and interpretation of the 2017 runs.
5. [Agent-assisted tuning workpack](reviewer-workpack-2026-12-16.md) for the historical annotation, actor-state, source-frame, and hypothetical scenario proposals.
6. [Scientific validation readiness](scientific-validation-readiness-2026-12-15.md) for the separate gates that apply to analytical or forecast claims.

Run-output index: [`data/trajectories/runs/README.md`](../../data/trajectories/runs/README.md) identifies current examples and older iterations.

The [review remediation and evidence plan](review-remediation-and-evidence-plan.md) records the current freeze gate, weekly-trace correction and remaining external evidence requirements.

## What runs today

| Workflow | Current evidence | Interpretation |
|---|---|---|
| Historical event-rule replay | 49 of 49 selected France 2017 occurrences passed the state-rule replay in the 20-week window. See `data/trajectories/historical/events/benchmark/historical-2017-20-week-rule-replay.json`. | Checks typed events and state transitions on the supplied chronology. It is not a probabilistic backtest. |
| France 2017 generated paths | [20 canonical-profile paths](../../data/trajectories/runs/france-2017-path-experiment-2026-12-16-v3/summary.json), compared with the same 49 annotations used for fitting. | In-sample event-count and type tuning with fictional demo actors. The simulated event-count median is 47.5. |
| Agent-proposal sensitivity | [20 paths from 47 agent-eligible rows](../../data/trajectories/runs/france-2017-agent-path-sensitivity-2026-12-16-v2/summary.json). Two Bayrou joint-announcement rows are excluded in this sensitivity. | Separate in-sample alternative. The simulated event-count median is 43.5. It does not modify canonical annotations or fitted parameters. |
| 2027 generated path | [One-path diagnostic](../../data/trajectories/runs/fr-2027-incomplete-diagnostic-2026-12-16/summary.json), with 44 events. Dated note, 18 December 2026: the current seed-2027 explorer path has 37 events (untargeted-context cap 0.55); the 44-event run is the 16 December diagnostic. | Generator and structural transitions run. Thirty-eight ordinary impacts are unavailable, three rows are constructed zero controls, and three are structural. No nonzero ordinary effect was applied. |
| Hypothetical 2027 scenario design | [25 scenario cores and 75 intensity bands](../../data/trajectories/impact-library/agent-tuning-2026-12-16/hypothetical-scenario-tuning-v1.json). | Agent-assisted event-role and public-awareness design. It contains no opinion-change vectors and is not a runtime impact precompute. |

## Reproduce the path runs

Each command requires a new output directory. The scripts refuse to overwrite existing runs.

```sh
npm run data:simulate-france-2017-paths -- \
  --paths 20 --seed 2027 --parameter-mode posterior \
  --parameter-source canonical \
  --output /tmp/france-2017-review-canonical
```

```sh
npm run data:simulate-france-2017-paths -- \
  --paths 20 --seed 4200 --parameter-mode posterior \
  --parameter-source agent-proposals \
  --output /tmp/france-2017-review-agent-sensitivity
```

```sh
npm run scenario:run-2027 -- --paths 1 --seed 2027 \
  --impact-library data/trajectories/impact-library/precomputed-impact-matched-raw-v2.json \
  --allow-unavailable --output /tmp/fr-2027-review-run
```

The 2027 command produces an explicitly incomplete impact-coverage diagnostic. `impact_unavailable` means that no compatible response cell was applied. It does not mean that the event has zero real-world effect.

## Focused code map

- Event state and type rules: `scripts/trajectories/ontology.py`
- Historical event selection and annotation-proxy fitting: `scripts/trajectories/historical_selection.py`, `scripts/trajectories/historical_parameter_fit.py`
- Historical path simulation: `scripts/trajectories/historical_path_experiment.py`, `scripts/trajectories/event_demo.py`
- 2027 scenario policy and runner: `scripts/trajectories/policy_2027.py`, `scripts/trajectories/coupled_simulation.py`, `scripts/trajectories/run_2027.py`
- Context matching: `scripts/trajectories/impact_context.py`, `scripts/trajectories/obsv_runtime.py`
- Agent occurrence and actor proposals: `data/trajectories/historical/events/completion/agent-tuning-2026-12-16/`
- Agent hypothetical scenario design: `data/trajectories/impact-library/agent-tuning-2026-12-16/`

## Current boundaries

- The 2017 path generator uses provisional parameters fitted to incomplete annotations. Its comparison is in-sample.
- Generated historical demo paths use fictional actors. They do not model candidate-specific opinion changes.
- There is no registered-voter opinion baseline for 2017 in the repository.
- The 2027 matched synthetic response artifacts do not have exact actor, target, detail, week, date, and subject bindings for generated events. The strict runner therefore has no applicable nonzero response for the checked path.
- The 2027 hypothetical scenario file tunes event descriptions and intensity bands. It does not assert future events or supply response deltas.
- Historical source-frame coverage and full-campaign actor exposure remain incomplete. Exploratory event simulation can proceed from the available lower-bound annotations. Analytical incidence and forecast claims remain blocked.

## Other branch changes to include in a full repository review

The branch also changes the Radar prompt/response pipeline, scenario UI, shared project contracts, and release workflow. These documents provide that surrounding context:

- [Project README](../../README.md), [overall architecture](../architecture.md), [data contracts](../data-contracts.md), [event decisions](../event-decisions.md), and [poll panel protocol](../panel-protocol.md).
- Radar behavior: [pipeline](../radar/pipeline.md), [method](../radar/method.md), [prior validation](../radar/prior-validation.md), [tag audit](../radar/tag-audit.md), and [trust history](../radar-trust.md).
- Scenario interface: [design summary](../design/mood-board-summary.md) and [26 November review findings](../gilles-review-2026-11-26/review.md).
- Release and legal context, if reviewing deployment scope: [production checklist](../production-checklist.md), [prelaunch fixes](../prelaunch-fixes.md), and [legal review](../legal-review.md).

Historical screenshots, audit outputs, and generated data files are supporting evidence. The review should begin with the relevant report or manifest instead of opening every file in those directories.

## Checks to run on the review checkout

These are useful repository checks. They were not rerun after the latest path-documentation and run-output additions.

```sh
npm run test:trajectories
npm run data:check-historical-benchmark
npm run data:check-historical-calibration
python3 -m scripts.trajectories.verify_gdelt_2017
```

The checked-in path summaries are immutable local experiment outputs. The branch currently contains uncommitted changes, including trajectory work and changes elsewhere in the application. An external reviewer needs this working tree shared or committed before inspecting the complete branch state.
