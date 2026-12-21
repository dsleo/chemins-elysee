# First-round opinion uncertainty

`scripts/trajectories/first_round_noise.py` adds two things to a weekly
first-round path: drift that accumulates from week to week, and one final
polling error on election day. It is a rough empirical spread fitted on two
elections, not a validated forecast error.

```bash
python3 -m scripts.trajectories.first_round_noise        # refit, rewrite config, print checks
python3 -m unittest tests.trajectories.test_first_round_noise
```

```python
config = json.loads(Path("configs/trajectories/first-round-noise.json").read_text())
path, election_day = apply_noise(weekly, config["pooled"], seed)
# 2022 backtest without look-ahead: config["elections"]["2017"] (and the reverse)
```

## Method

- Each candidate's share **among candidates** gets an independent Gaussian shock
  on the log scale, then shares are renormalised. Abstention, `other` and the
  candidates' total are unchanged; a candidate at 0 stays at 0.
- The log standard deviation is `scale × share^-exponent`, so small candidates
  move more in relative terms. Shares are floored at 0.5% in this formula.
- Drift is a random walk. The first input week already carries one week of it.
- Both pairs of parameters are Gaussian maximum likelihood, correcting to first
  order for the effect of renormalisation.

Data preparation:

- Polls are averaged per pollster, then across pollsters, by week before the
  first round, over final-ballot candidates only.
- Rows naming Hollande, Juppé, Sarkozy, Valls or Bertrand are dropped, as are
  rows missing a main nominee (the lists are in the module). This leaves 2017
  with week 20, then weeks 15 to 0; 2022 with weeks 33 to 0, with a few gaps.
- Drift is fitted on 4-week changes, because one-week changes are inflated by
  sampling noise.
- Final error is the actual result against the last week's poll average.

## Fitted values

| Fitted on | Drift scale / exponent (per week) | Final error scale / exponent | Observations (drift, final) |
|---|---|---|---|
| Pooled | 0.048 / 0.35 | 0.133 / 0.17 | 445, 23 |
| 2017 | 0.058 / 0.36 | 0.026 / 0.55 | 112, 11 |
| 2022 | 0.046 / 0.33 | 0.229 / 0.00 | 333, 12 |

With pooled values, the log standard deviation before renormalisation is:

| Share among candidates | 1 week of drift | 17 weeks of drift | Final error |
|---|---|---|---|
| 25% | 0.08 | 0.32 | 0.17 |
| 2% | 0.19 | 0.78 | 0.26 |

The random walk is a judgement call. Variance per week of lag falls from lag 1
to lag 4 (sampling noise), then stays roughly level or falls somewhat up to lag
16. That does not clearly call for mean reversion, but if there is some, the
17-week spread here is too wide.

## Check against actual results

Number of candidates whose actual share (among the candidates compared) falls
inside the simulated central range. Nothing was tuned to these counts.

**17 weeks of drift plus final error**, from the poll average about 17 weeks out:

| Election | Parameters | 50% range | 90% range |
|---|---|---|---|
| 2017 (from week 15) | own, 2022 only, or pooled | 7/9 | 9/9 |
| 2022 (from week 17) | own, 2017 only, or pooled | 5/12 | 10/12 |

**Final error only**, from the last week of polls:

| Election | Parameters | 50% range | 90% range |
|---|---|---|---|
| 2017 | own | 4/11 | 10/11 |
| 2017 | 2022 only | 5/11 | 10/11 |
| 2017 | pooled | 5/11 | 10/11 |
| 2022 | own | 5/12 | 11/12 |
| 2022 | 2017 only | 5/12 | 9/12 |
| 2022 | pooled | 7/12 | 10/12 |

- Own and cross-election counts are identical at 17 weeks because drift dominates
  and the two drift fits are similar. This says little about the final error,
  which differs widely between the two elections.
- In 2022, Mélenchon (9.7% at week 17, 22.0% actual) and Pécresse (17.3%, 4.8%)
  fall outside the pooled 90% range.
- The ranges are wide: a candidate polling 27% at the 2017 starting week gets a
  pooled 90% range of about 15% to 40%.
- 2017 has no week-15 poll average for Lassalle or Asselineau, so they are left
  out of the 17-week check.
- Refitting drift on 1-week or 8-week changes moves these 17-week counts by at
  most one candidate.

## Limits

- Two elections. Candidates within one election move against each other, so the
  observations are far from independent and the counts above are weak evidence.
- Pooled drift is weighted by observation, so 2022 counts about three times as
  much as 2017.
- A heavy-tailed campaign (collapse, late surge) is more likely than a Gaussian
  random walk allows, and there is no momentum or correlation between
  candidates of the same political family.
- Historical poll movement already contains the effects of campaign events,
  including Bayrou's 2017 withdrawal. A simulation that also applies event
  persuasion or withdrawals would count some movement twice.
- The final error is measured from the last week of polls, so it includes a few
  days of late movement. It is house-average error, not one pollster's.
- There is no separate error on the starting point, and none on abstention.
- Applying 2027 drift from a registered baseline that is not a current poll
  average is outside what was fitted here.
