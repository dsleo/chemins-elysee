# Exploratory two-round ensemble

The scenarios page uses 2,000 2027 model draws and a separate 1,000-draw seed range to check Monte Carlo stability. It is **not an election forecast**; `releaseReady` is false. The only outside check is a [backtest on 2017 and 2022](ensemble-backtest.md).

## Reproduce

```sh
npm run data:collect                                  # refresh data/incoming/sondax.csv
python3 -m scripts.trajectories.poll_inputs_2027      # poll averages, line-ups, duel drift, transfer fit
python3 -m scripts.trajectories.first_round_noise     # only to refit the first-round noise
npm run scenario:two-round                            # a few seconds
```

The deploy workflow runs the second and fourth steps on every build and keeps the committed files if they fail. Each run writes a summary to `data/trajectories/snapshots/<polls as of>.json`. CI keeps its copy as a 90-day artifact only; a permanent archive means committing the file.

## What is simulated

- **Start:** the Monday after the latest poll, up to the first round.
- **Line-ups:** polls disagree on who stands among Attal, Philippe, Retailleau and Lisnard. Each combination tested in at least 4 configurations by 2 pollsters is a line-up, with its own poll averages. Line-ups get equal weight (a judgment) and the page shows each one. Other candidacies, including a left alliance, are not varied: polls do not test them enough.
- **Events:** only withdrawals (voters transfer proportionally) and Jordan Bardella taking Marine Le Pen's ballot slot, both from a judgment table (`ExitAssumptions` in `policy_2027.py`) scaled to the weeks left. Debates are listed at assumed dates and move nothing.
- **No OBSV or other event persuasion.** The subpopulation persona panel is not used here.
- **First round:** weekly drift plus one final polling error, Student-t tails ([method](first-round-uncertainty.md)).

The two highest candidates qualify.

## Runoff

- **Polled duels:** the duel poll average is the level; the model supplies only movement from the starting point.
- **Unpolled duels** (including every Bardella duel): the spatial model, whose distance scale and eliminated-voter turnout are fitted to the polled duels. Candidate positions, finalist retention (90%) and cross-vote (5%) remain judgments.
- **Error:** the election-eve miss in 2017 and 2022, plus drift for the weeks left, estimated from how 2027 duel polls have moved so far. That history is under a year and pre-campaign, so it probably understates campaign movement. Unpolled duels add the model's misfit on polled ones.
- First-round abstainers and the "other" group are excluded.

A duel's win rates are conditional on both qualifying, so they can differ from today's duel poll.

## Reading the numbers

Each draw has equal weight. A duel's frequency is its share of all draws. A path family groups finalist pair, winner and presence of a withdrawal. A family never drawn is not proven impossible. The second seed range measures sampling noise only.

`data/trajectories/runs/fr-2027-two-round-exploratory-v2` and `-v3` record earlier generators.
