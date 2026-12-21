# Exploratory two-round ensemble

The scenarios page uses 2,000 complete 2027 model draws and a separate 1,000-draw seed range to check Monte Carlo stability. The output is **not an election forecast**. It combines a fictional event generator, first-round drift and poll error fitted on 2017 and 2022, and a second-round model anchored to published duel polls. `releaseReady` remains false. A [backtest on 2017 and 2022](ensemble-backtest.md) is the only outside check.

## Reproduce

The run needs the frozen inputs in `configs/trajectories/` and the impact library described in [the configured 2027 run guide](configured-run.md). Use a new work directory; a matching manifest and checkpoint permit resumption after an interruption.

```sh
python3 -m scripts.trajectories.poll_inputs_2027     # only to refresh polls; needs data/incoming/sondax.csv
python3 -m scripts.trajectories.first_round_noise    # only to refit the noise
npm run scenario:two-round -- --paths 2000 --validation-paths 1000 \
  --seed 310000 --validation-seed 410000 --workers 6 \
  --work-dir /tmp/fr-2027-two-round
```

The checked run is [`scenario-ensemble-2027.json`](../../src/data/scenario-ensemble-2027.json); its full path records and manifest are in [`fr-2027-two-round-exploratory-v3`](../../data/trajectories/runs/fr-2027-two-round-exploratory-v3/). The compact artifact retains all group counts, one example of each duel/winner/withdrawal combination and further uniformly sampled examples up to 100. Use the full counts, not the examples, for frequencies.

## First round

Each draw starts from a pollster-balanced average of recent first-round polls ([`poll-inputs-2027.json`](../../configs/trajectories/poll-inputs-2027.json), baseline [`registered-baseline-2027-v2.json`](../../configs/trajectories/registered-baseline-2027-v2.json)) and runs the `fr-2027-conditional-v5` policy for 17 weeks.

- **Events** are narrative. Ordinary persuasion is set to zero by assumption; the [effect table](event-effect-table.md) is not applied because it improves nothing in the backtest.
- **Debates** happen in weeks 5, 9, 13 and 16.
- **Withdrawals** come from a judgment table (`ExitAssumptions` in `policy_2027.py`), not from data: near zero for leading candidates, at most two per campaign. Voters transfer proportionally.
- **Replacement:** in about 3% of draws Jordan Bardella takes over Marine Le Pen's ballot slot and whole share. An assumption, not an estimate.
- **Uncertainty:** weekly drift plus one final polling error ([method and coverage](first-round-uncertainty.md)). Historical drift already contains campaign events, so simulated withdrawals add some movement twice.

The two highest candidates on election day qualify. Unmodelled and future candidates are not on the ballot.

## Runoff

[`runoff-2027-illustrative.json`](../../configs/trajectories/runoff-2027-illustrative.json) holds the subjective transfer model: 90% of each finalist's support stays, 5% switches, 5% abstains; 70% of eliminated support participates and splits by distance on an assumed one-dimensional scale; three fictional seeded shocks shift it.

- **Polled duels:** the published duel average is the level. The model only supplies the movement away from the starting point, then one polling error is added.
- **Unpolled duels** (including every Bardella duel): spatial model plus a larger error.
- The two error sizes rest on two elections and one assumption; see `poll_inputs_2027.py`.
- First-round abstainers and the "other" group are excluded from the runoff.

A duel's win rates are conditional on both candidates qualifying, so they can differ from today's duel poll: a candidate who qualifies has usually gained ground in that draw.

## Frequencies and checks

Every full draw has equal Monte Carlo weight. A duel's frequency is the number of draws with that pair divided by all draws; a conditional winner frequency uses only the draws in that duel. A path family groups draws by finalist pair, winner and presence of a withdrawal; it is not the probability of one sequence of events. A family never drawn is not proven impossible.

The independent seed range differs by at most 1.65 points on any duel frequency and 1.15 points on any winner frequency. That measures sampling noise for these assumptions only, not their accuracy.

Historical 2017 and 2022 results and archived poll-model duels are separate from this ensemble. The recorded detailed path at the bottom of the page predates this generator.
