# Ensemble backtest on 2017 and 2022

`python3 -m scripts.trajectories.backtest_ensemble` runs the two-round generator from about 17 weeks before each past first round and scores it against the results. Output: [`ensemble-backtest.json`](../../data/trajectories/historical/ensemble-backtest.json).

Each election uses first-round noise fitted on the **other** election. Still set with hindsight: the ballot roster, the debate weeks and the left-right positions used by the runoff model. No duel polls are available at the starting date, so every runoff uses the spatial model with the larger unpolled error.

## Results (2,000 draws each)

| | 2017 (from 8 Jan) | 2022 (from 12 Dec 2021) |
| --- | ---: | ---: |
| Candidates scored | 9 | 12 |
| Results inside the 50% range | 7 | 5 |
| Results inside the 90% range | 9 | 10 |
| Probability given to the actual finalists | 23% | 23% |
| Probability given to the actual winner | 28% | 52% |
| Mean CRPS, points (lower is better) | 1.76 | 2.93 |
| Error if the starting polls are taken as fact, points | 2.68 | 4.10 |

The table shows the published generator (`events`).

## Do events or event effects help?

No measurable difference in either election:

| Variant | 2017 CRPS | 2022 CRPS |
| --- | ---: | ---: |
| `noise_only`: poll average, drift and poll error | 1.740 | 2.950 |
| `events`: the published generator | 1.757 | 2.933 |
| `events_effects`: plus the [offline effect table](event-effect-table.md) | 1.755 | 2.935 |

The probabilities of the actual finalists and winner differ by less than one point between variants. The effect table therefore stays **off**, and simulated events on the page are narrative: they are not why the percentages are what they are.

## Limits

- Two elections cannot calibrate a model. This catches gross failures only.
- The drift uncertainty does most of the work. It was fitted on the other election, so these scores are out of sample for the noise, but not for the runoff positions or roster.
- Lassalle and Asselineau have no poll average at the 2017 start and are not scored.
