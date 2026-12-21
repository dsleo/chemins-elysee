# Exploratory two-round ensemble

The scenarios page uses 2,000 complete 2027 model draws and a separate 1,000-draw seed range to check Monte Carlo stability. The output is **not an election forecast**. It is an exploratory combination of a first-round event generator, an explicit zero-persuasion scenario, and an illustrative second-round transfer model. Neither the event rates nor the voter responses or runoff assumptions are validated for electoral prediction. `releaseReady` remains false.

## Reproduce

The run requires the frozen baseline and impact library described in [the configured 2027 run guide](configured-run.md). Use a new work directory; a matching manifest and an uncompressed checkpoint permit resumption after an interruption. A completed run writes the compact browser artifact, plus a gzip file containing every full path and runoff draw.

```sh
npm run scenario:two-round -- --paths 2000 --validation-paths 1000 \
  --seed 310000 --validation-seed 410000 --workers 6 \
  --work-dir /tmp/fr-2027-two-round \
  --output /tmp/scenario-ensemble-2027.json
```

The checked run is [`scenario-ensemble-2027.json`](../../src/data/scenario-ensemble-2027.json); its full path records and manifest are in [`fr-2027-two-round-exploratory-v2`](../../data/trajectories/runs/fr-2027-two-round-exploratory-v2/). Each record contains its seed, full weekly shares, event types and participants, three runoff shocks, finalists, winner, simulated runoff shares, and the original engine record hash. The compact artifact retains all group counts and one example of each duel/winner/withdrawal combination, with additional uniformly sampled examples up to 100. These display examples are not a proportional sample; use the full counts for frequencies.

## First round

Each draw runs the current `fr-2027-conditional-v4` policy with a posterior parameter draw and the frozen 12-person working roster, starting 21 December 2026 for 17 weeks. The working baseline combines dated poll inputs and assumptions about participation; it is not a directly measured distribution of registered voters. Actor selection uses fixed baseline weights. Withdrawals use the engine's structural transfer rules. Ordinary event persuasion is **set to zero as an explicit scenario assumption**. Missing impact responses do not demonstrate that actual effects are zero; this is the zero-persuasion comparator, not an imputed voter-response path. The two highest positive shares among the working candidates qualify. The model omits possible future candidates and does not resolve eligibility or ballot access.

## Runoff

The frozen, subjective assumptions are in [`runoff-2027-illustrative.json`](../../configs/trajectories/runoff-2027-illustrative.json). For each pair:

- 90% of each finalist's first-round support remains with that finalist, 5% switches to the other, and 5% does not vote.
- 70% of each eliminated candidate's support participates. Its allocation is a logistic function of relative distances on the **assumed** one-dimensional candidate-position scale. Independent seeded normal shocks for endorsements, debate, and the final campaign week shift the log odds. These shocks are invented model variables, not claims about real events.
- First-round abstention and the residual other/nonexpressed group are excluded from the runoff calculation. The residual also contains expressed votes for candidates outside the working roster. It is not a forecast of runoff participation or a complete electorate.
- Runoff shares are normalized only over modelled valid votes. The simulated winner is the finalist with the larger share. Exact ties are broken by the seeded random stream.

All transfer rates, candidate positions, shock standard deviations, and the distance scale are illustrative, editable assumptions—not measured transfer behaviour or probabilities of real-world developments. They are applied identically to the primary and validation draws.

## Frequencies and checks

Every full draw has equal Monte Carlo weight. A duel's frequency is the number of draws with that finalist pair divided by the number of complete draws. A winner's overall frequency uses all draws; a conditional winner frequency uses only draws in the selected duel. A path-family frequency groups draws by finalist pair, winner, and presence of at least one withdrawal. It is **not** the probability of one exact sequence of events. The graphic shows a bounded set of examples, while all denominators and counts use the entire ensemble. A family with zero observed draws is not proven impossible.

The independent seed range in the checked run produced a largest absolute duel-frequency difference of 1.05 percentage points and a largest winner-frequency difference of 0.90 points. These are sample-to-sample diagnostics for the chosen assumptions, not calibration, confidence intervals, or evidence that the underlying assumptions are accurate. Small or rare duel groups can have much larger conditional uncertainty; counts are shown beside percentages. Exact event-path probabilities are not calculated.

Historical 2017 and 2022 election results and archived poll-model duels are separate from this 2027 ensemble. Their event timelines and source attribution remain in the page.
