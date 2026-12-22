# Exploratory two-round ensemble

The scenarios page uses 2,000 2027 model draws and a separate 1,000-draw seed range to check Monte Carlo stability. It is **not an election forecast**; `releaseReady` is false. The only outside check is a [backtest on 2017 and 2022](ensemble-backtest.md).

## Reproduce

```sh
npm run data:collect                                  # refresh data/incoming/sondax.csv
python3 -m scripts.trajectories.poll_inputs_2027      # poll averages, line-ups, duel drift, transfer fit
python3 -m scripts.trajectories.first_round_noise     # only to refit the first-round noise
npm run scenario:two-round                            # a few minutes, no model calls
```

The deploy workflow runs the second and fourth steps on every build and keeps the committed files if they fail. Each run writes a summary to `data/trajectories/snapshots/<polls as of>.json`. CI keeps its copy as a 90-day artifact only; a permanent archive means committing the file.

## What is simulated

- **Start:** the Monday after the latest poll, up to the first round.
- **Line-ups:** polls disagree on who stands among Attal, Philippe, Retailleau and Lisnard. Each combination tested in at least 4 configurations by 2 pollsters is a line-up, with its own poll averages. Line-ups get equal weight (a judgment) and the page shows each one. Other candidacies, including a left alliance, are not varied: polls do not test them enough.
- **Events:** the controlled generator (`coupled_demo` with the `policy_2027` rules) draws dated visits, proposals, statements, interviews, endorsements, agreements, legal steps, debates and context events, with an intensity each. Withdrawals and Jordan Bardella taking Marine Le Pen's ballot slot come from a judgment table (`ExitAssumptions`) scaled to the weeks left.
- **Event effects:** precomputed, see below.
- **First round:** weekly drift plus one final polling error, Student-t tails ([method](first-round-uncertainty.md)).

The two highest candidates qualify.

## Event effects

[`generate-event-cells.ts`](../../scripts/trajectories/generate-event-cells.ts) asks each of the 200 personas of the frozen panel how they react to each event **naming the candidate**, as one bounded vote transfer (`simplex-transfer`): 13 event kinds × 12 candidates plus Bardella, badly received versions of proposals and statements, and five context events, each at **three intensities with their own wording**, and three neutral controls. The result is [`event-cells-2027-v1.json`](../../configs/trajectories/event-cells-2027-v1.json). The ensemble reads it and makes no model calls.

[`event_cells.py`](../../scripts/trajectories/event_cells.py) applies it through the persona panel of the coupled simulation:

- personas are grouped into five **age bands**, raked so that together they match the line-up's starting shares;
- a cell becomes, per band, the fraction of each choice's voters who move to each other choice, **minus the average of the neutral controls**;
- the three levels of one event are held **monotone** (a stronger one never moves less, by the bounded isotonic fit of [`monotonic_response.py`](../../scripts/trajectories/monotonic_response.py), per age band). Before the fit, 151 of 174 events (87%) were already monotone in national terms, above the 80% gate of the [rank-signal rules](../rank-signal-rules.md); the number of adjusted band cells is in the output provenance;
- nothing moves to or from a candidate who is not standing;
- a proposal or statement has a badly received version of its cell; each occurrence draws which one applies, with **even odds** (an assumption, see the [sensitivity](ensemble-backtest.md#events-on-past-campaigns));
- the effect is multiplied by **0.42**, fitted on [past campaign events](ensemble-backtest.md#events-on-past-campaigns); zero-intensity events move nothing.

### Not counting movement twice

- **Turnout:** the starting abstention is an election-day assumption, so the average mobilisation of a simulated campaign is removed week by week. Only departures from it remain.
- **Drift:** first-round noise was fitted on past polls that moved with their campaigns' events, so it is shrunk by the variance the events add.

Both are measured on 400 separate seeds (each simulated with and without events) before the draws, and recorded in the provenance.

### Open issues

- **Announcements:** nothing generates their content, so which ones land badly is a seeded draw.
- **Debates:** the participant judged most convincing and the one in difficulty are drawn at random, whatever their size or past form. Who wins a debate is not modelled.
- **Accuracy:** not demonstrated; see the backtest.
- **Appeals** have no consistent direction: for 9 of 13 candidates the sign changes between intensity levels.
- **Small candidates** gain nearly as many points from a favourable event as large ones, while losses grow with size. With even odds, an average announcement therefore costs the largest candidates a little and helps the smallest.
- A **court decision** moves slightly less than a charge for some candidates at the ordinary level, whose wording says the candidate appeals and stays in the race.

Regenerate with (resumable, one checkpoint per cell; run a second time with `OBSV_ROSTER_JSON` naming the `le-pen` slot "Jordan Bardella" for the replacement cells):

```sh
OBSV_PROVIDER_ATTEMPT_LIMIT=30000 OBSV_PROVIDER_AUDIT_PATH=<run>/provider-attempts.jsonl \
node --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx scripts/trajectories/generate-event-cells.ts
```

The committed cells took about 30,550 requests to `gpt-6-luna` (87M input and 6.2M output tokens).

The older type-keyed impact library (`data/trajectories/impact-library/`) is not used here: its cells are anonymous and have no event context, so the simulation never matched them to a generated event.

## Runoff

- **Polled duels:** the duel poll average is the level; the model supplies only movement from the starting point.
- **Unpolled duels** (including every Bardella duel): the spatial model, whose distance scale and eliminated-voter turnout are fitted to the polled duels. Candidate positions, finalist retention (90%) and cross-vote (5%) remain judgments.
- **Error:** the election-eve miss in 2017 and 2022, plus drift for the weeks left, estimated from how 2027 duel polls have moved so far. That history is under a year and pre-campaign, so it probably understates campaign movement. Unpolled duels add the model's misfit on polled ones.
- First-round abstainers and the "other" group are excluded.

A duel's win rates are conditional on both qualifying, so they can differ from today's duel poll.

## Reading the numbers

Each draw has equal weight. A duel's frequency is its share of all draws. A path family groups finalist pair, winner and presence of a withdrawal. A family never drawn is not proven impossible. The second seed range measures sampling noise only.

`data/trajectories/runs/fr-2027-two-round-exploratory-v2` and `-v3` record earlier generators.

## 2017 and 2022

```sh
python3 -m scripts.trajectories.historical_ensemble
```

The same experiment run from about 17 weeks before each past first round, writing `src/data/scenario-ensemble-2017.json` and `-2022.json` (2,000 draws and a 1,000-draw check each, no model calls). Differences from 2027:

- The 2027 event cells name 2027 candidates, so events move votes through the name-free rule that `backtest_events.py` derives from them (event type and left-right distance), at the same three intensities. One electorate, no age bands.
- One ballot (the candidates polled at the starting date) with their poll average; noise fitted on the other election; no duel polls.
- Debates and withdrawal odds sit at the same distance from the first round as in 2027. No replacement candidate.

The ballot and candidate positions are set knowing what happened, and the event size (gain) was calibrated on these two elections. This is not an out-of-sample test; that is what the [backtest](ensemble-backtest.md) is for, and it runs without events.
