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

[`generate-event-cells.ts`](../../scripts/trajectories/generate-event-cells.ts) asks each of the 200 personas of the frozen panel, once, how they react to each event **naming the candidate** (13 event kinds × 12 candidates, plus Bardella, five context events and three neutral controls), as one bounded vote transfer (`simplex-transfer`). The result is [`event-cells-2027-v1.json`](../../configs/trajectories/event-cells-2027-v1.json). The ensemble reads it and makes no model calls.

[`event_cells.py`](../../scripts/trajectories/event_cells.py) applies it through the persona panel of the coupled simulation:

- personas are grouped into five **age bands**, raked so that together they match the line-up's starting shares;
- a cell becomes, per band, the fraction of each choice's voters who move to each other choice, **minus the average of the neutral controls**;
- nothing moves to or from a candidate who is not standing;
- 50%, 75% or 100% of a band learns of an ordinary, high or extreme event, and the effect is multiplied by 0.5 (the [2022 calibration](gain-calibration-2026-12-18.md)); zero-intensity events move nothing. The reach values are assumptions.

A debate applies a "most convincing" cell to one participant and a "in difficulty" cell to another, drawn at random: who wins a debate is not modelled. Every response is synthetic. Their accuracy is **not demonstrated**: the backtest cannot replay these cells (they name 2027 candidates). The first-round noise was fitted on past poll movement, which already includes the effect of past events, so some movement is counted twice.

Regenerate with (resumable, one checkpoint per cell; run a second time with `OBSV_ROSTER_JSON` naming the `le-pen` slot "Jordan Bardella" for the replacement cells):

```sh
OBSV_PROVIDER_ATTEMPT_LIMIT=12000 OBSV_PROVIDER_AUDIT_PATH=<run>/provider-attempts.jsonl \
node --env-file-if-exists=.env --env-file-if-exists=.env.local --import tsx scripts/trajectories/generate-event-cells.ts
```

The committed cells took 8,853 requests to `gpt-6-luna` (25.2M input and 1.8M output tokens).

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
