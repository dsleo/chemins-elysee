# Ensemble backtest on 2017 and 2022

`python3 -m scripts.trajectories.backtest_ensemble` runs withdrawals, drift and poll error from about 17 weeks before each past first round and scores them against the results. Campaign event effects are not included: their [cells](two-round-exploratory-ensemble.md#event-effects) name 2027 candidates. Output: [`ensemble-backtest.json`](../../data/trajectories/historical/ensemble-backtest.json).

Each election uses first-round noise fitted on the **other** election. The ballot roster and the left-right positions in the runoff model are set with hindsight. The transfer parameters come from the 2027 positions file, not from these elections, and no duel polls are used, so every runoff is the spatial model with the larger error.

## Results (2,000 draws each)

| | 2017 (from 8 Jan) | 2022 (from 12 Dec 2021) |
| --- | ---: | ---: |
| Candidates scored | 9 | 12 |
| Results inside the 50% range | 6 | 5 |
| Results inside the 90% range | 8 | 10 |
| Probability given to the actual finalists | 22% | 25% |
| Probability given to the actual winner | 28% | 55% |
| Mean CRPS, points (lower is better) | 1.76 | 2.98 |

The previous generator (Gaussian noise, narrative events) scored 1.76 and 2.93. The changes did not improve these two elections; two elections cannot tell such differences apart.

The table above excludes events: their cells name 2027 candidates. They are scored separately below.

## Events on past campaigns

`python3 -m scripts.trajectories.backtest_events` removes the names from the cells: for each event type, how much moves between the subject and abstention, or rivals near, mid or far on the left-right scale. It applies that rule to 55 dated events (27 from 2017, from the annotations; 28 from 2022, typed by hand from their titles) and compares with the same-pollster poll change across each. No model calls. Output: [`event-backtest.json`](../../data/trajectories/historical/event-backtest.json).

| | Both | 2017 | 2022 |
| --- | ---: | ---: | ---: |
| Events | 55 | 27 | 28 |
| Correlation, predicted and observed | 0.09 | 0.15 | 0.02 |
| Fitted gain | 0.26 | 0.48 | 0.06 |
| Mean squared error, no event effect | 0.632 | 0.930 | 0.387 |
| Mean squared error, fitted gain, leave one event out | 0.630 | 0.919 | 0.394 |

**The events barely beat assuming no effect.** The 90% interval of the pooled gain, −0.01 to 0.54, includes zero, and a gain fitted on one election does not help on the other in 2022.

By type, on the candidate the event is about: visits (8 of 12 right sign), endorsements (7 of 9), the two legal events (2 of 2) have the sign the polls showed. Proposals (0 of 7) and statements (1 of 6) do not: the cells treat every announcement as favourable, while several real ones were not. Interviews showed no average movement.

With an earlier generator, adding events or the [offline effect table](event-effect-table.md) changed CRPS by less than 0.03 points.

## Limits

- Two elections catch gross failures only.
- The drift uncertainty does most of the work.
- Lassalle and Asselineau have no poll average at the 2017 start and are not scored.
