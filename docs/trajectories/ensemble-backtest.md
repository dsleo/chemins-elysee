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

## Events are not scored here

With an earlier generator, adding simulated events or the [offline effect table](event-effect-table.md) changed CRPS by less than 0.03 points against noise alone (2017: 1.740 noise only, 1.757 events, 1.755 with effects; 2022: 2.950, 2.933, 2.935).

## Limits

- Two elections catch gross failures only.
- The drift uncertainty does most of the work.
- Lassalle and Asselineau have no poll average at the 2017 start and are not scored.
