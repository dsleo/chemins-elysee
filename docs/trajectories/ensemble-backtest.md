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
| Correlation, predicted and observed | 0.16 | 0.14 | 0.21 |
| Fitted gain | 0.42 | 0.42 | 0.41 |
| Mean squared error, no event effect | 0.632 | 0.930 | 0.387 |
| Mean squared error, fitted gain, leave one event out | 0.618 | 0.921 | 0.376 |
| Mean squared error, gain fitted on the other election | | 0.913 | 0.370 |

**The events do slightly better than assuming no effect**, by 2% over both elections. The 90% interval of the pooled gain is 0.21 to 0.67, and the ensemble uses 0.42.

By type, on the candidate the event is about: visits (8 of 12 right sign), endorsements (7 of 9), proposals (6 of 7), statements (4 of 6) and the two legal events (2 of 2) have the sign the polls showed. Interviews showed no average movement.

### This is not an independent test

The first version treated every proposal and statement as good news, got 1 of 13 right, and barely beat no effect (0.630 against 0.632). Badly received versions were added **after** seeing that, so the improvement is partly fitted to these events. The share of announcements received badly is an assumption:

| Share received badly | 0 | 0.25 | 0.5 | 0.75 | 1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fitted gain | 0.26 | 0.44 | 0.42 | 0.31 | 0.23 |
| Error, leave one event out | 0.630 | 0.623 | 0.618 | 0.619 | 0.621 |

The data rule out "never" more than they choose among the other values.

With an earlier generator, adding events or the [offline effect table](event-effect-table.md) changed CRPS by less than 0.03 points.

## Limits

- Two elections catch gross failures only.
- The drift uncertainty does most of the work.
- Lassalle and Asselineau have no poll average at the 2017 start and are not scored.
