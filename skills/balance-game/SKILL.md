---
name: balance-game
description: "Design and tune game systems and economies: core loops, sources and sinks, cost and power curves, loot tables, progression, fair fights (attack tokens, adaptive pressure, rubber banding), dominant-strategy and soft-lock audits. Use when a game is too easy, too hard, grindy, or one option always wins."
---

# Balance the game

Games are loops, not arcs: model → action → rules → feedback, nested at every
timescale. Fun is acquiring skills before old ones burn out; balance is mostly
figuring out what numbers to use. What the player can't perceive doesn't exist
— surface the math.

## Core loop construction

- **Write the loop sentence first**: "player does A, system responds B,
  player gets C, which lets them do A better/differently." Can't write it =
  no game yet.
- **Nest 3 timescales**: moment loop (~1s: dodge/shoot; the **core loop**),
  session loop (2–5 min: a run/wave/level), **meta loop** (across sessions:
  upgrades, unlocks, best score). Each loop's output feeds the next one up.
- **Close every skill atom**: each verb needs action + rule + feedback
  (<100ms) + perceived reward. A reward with no feedback is invisible.
- **Core loop cycle in the first 10–30s.** Lore and intros come after the
  hook, or never. Cut content that neither repeats nor teaches the loop.
- **Schedule against burnout** (the **mastery curve**): list skill atoms,
  estimate when each is mastered, introduce a new one (mechanic, enemy, modifier) before the old
  one dies — every 30–60s in a 5-minute game.

## Economy: sources & sinks (Machinations vocabulary)

- **Table every resource × (sources, sinks, converters, caps).** Sources with
  no sink → inflation; sinks with no source → soft-lock; a converter strictly
  better than another in all states → dead option.
- **Decisions live at converters** (gold→tower, scrap→upgrade), not at raw
  sources. Want more decisions? Add competing conversions, not more income.
- **Cap or decay hoardables** when hoarding is degenerate (ammo, energy).
- **Faucet-of-last-resort**: every spendable resource needs an income path
  from zero (trickle, sell-back, free reroll) — fix soft-locks structurally,
  not with warnings.
- **Purchase is a deliberate, separate key.** A fused unlock+play — a confirm
  key that spends currency as a side effect — turns mashing restart into a
  spend.

## Cost & power curves

- **Transitive balance rule** (Schreiber): sum(costs) = sum(benefits) on one
  resource scale. Pick a numéraire (gold, DPS-seconds) and price everything
  in it. Conditional/limited benefits get a discount, never a refund — a
  limitation is never worth more than the benefit it limits.
- **Price choice at its best option**: an ability offering a choice costs as
  much as its strongest branch.
- **Derive unknowns pairwise**: find two items differing in exactly one
  attribute, solve for it; bootstrap the curve from 3–4 hand-tuned anchors.
- **Err weak**: a too-weak option is ignored; a too-strong one deletes every
  other option from the game.
- **Upgrade price curve**: `cost(n) = base × growth^n`. Real-world growth
  constants: 1.07 (AdVenture Capitalist, gentle) to ~1.15 (Cookie Clicker,
  steep). Production stays linear in `owned` with milestone multipliers (×2
  at 25/50/100) — exponential cost vs polynomial income guarantees the
  slow-down wall that makes progression feel earned.
- **XP curves**: increasing cost-to-next-level — fast early levels (hook),
  but time-per-level never exceeds one session without a payoff.
- **Perceived difficulty** = (skill + power demanded) − (skill + power held)
  (Schreiber). Player skill rises on its own across sessions — a fixed
  challenge curve drifts easier.
- **Upgrades should change decisions, not just numbers**: ≤3 pure stat bumps
  between mechanic-changing purchases. Want build variety? Make tradeoffs
  intransitive (rock-paper-scissors), which no single cost curve can solve.
- **Show cost, current effect, next effect** on every upgrade.

## Reward scheduling & loot

- **Default to variable-ratio** (**variable reward**) for drops/crits/bonuses
  (Hopson): steadiest
  engagement, no post-reward pause. Rewards must feel earned.
- **Weight tables, not percentages** (Cook): integer weights per item
  including a `null` entry; roll against the sum. Compose hierarchically —
  a parent table whose entries are sub-tables lets you cap a sub-pool
  without touching the rest.
- **Sample without replacement to control streaks** (the Tetris bag):
  remove/decrement on drop, refill when empty.
- **Pity timers**: each miss, shrink non-target weights by
  `100 / max_rolls_before_guarantee` percent — certain by roll N, still feels
  random. Add one when the max dry streak exceeds ~2× the expected.
- **Extrinsic rewards amplify, never replace.** Points, unlocks and streaks
  (extrinsic) make an already-fun verb (intrinsic) last longer; on a dull verb
  they read as a chore. Check the verb with the score hidden first
  (`critique-design` → the Toy).
- **Never silently nerf an established reward rate** — extinction produces
  persistence, then frustration, then quitting (Hopson). Replace, don't
  reduce.

- **Three sizes of celebration**: small under 0.3 s, medium ~1 s, large 3–5 s
  with its own music, pose and pause. A dependable core reward plus a small
  random extra 5–15% of the time beats a random core reward.
- **Pick 1 of 3** good options that suit different plans. One chosen 80% of
  the time is not a choice.

## Feedback loops & prestige

- **Mark every loop + or −.** Positive (kills → power → kills) snowballs and
  ends runs — give it a brake (caps, exponential costs, difficulty scaling)
  or make the snowball the point. Negative (rubber-banding, the difficulty kind) stabilizes —
  dampen the leader, never erase them; catch-up that cancels skill reads
  unfair (limits: [references/fair-fights.md](references/fair-fights.md)). Don't use catch-up mechanics to mask a broken cost curve.
- **Public-arena levelling**: keep the veteran↔newcomer power gap narrow — a
  bounded cap of 3–5 big visible steps, modest per-level deltas, scale regen
  not max HP, lose XP on death so leaders regress, and scale elite HP with
  the room's max level so TTK stays level-invariant.
- **Prestige = reset for a permanent multiplier.** Production formulas:
  Cookie Clicker `∛(lifetime/10¹²)`, AdVenture Capitalist
  `150·√(lifetime/10¹⁵)`, Egg Inc `(run/10⁶)^0.14`. Lifetime-based pushes
  longer runs each cycle; run-based encourages frequent resets — for
  minutes-long browser games, run-based usually fits. First prestige should
  arrive in the first session or two; place milestone bumps just past the
  natural wall so reset always has a visible goal.

## Reasons to come back (meta features)

Each one is optional; pick only those the game's loop can feed.

- **Collections / completionism**: finite sets with visible progress
  (`7/12`), every item reachable by playing, never only by paying.
- **Social presence**: other people visible even in a solo game (ghosts of
  others' runs, names on a board, a live player count).
- **Daily rhythm**: a daily seed or challenge, or world state keyed to time
  of day. A missed day costs nothing; never punish absence.
- **Visible growth**: the base, the character or the map changes a little
  every session, and the start stays there to look back on. Neglect never
  destroys it.
- **Replayability**: run two shows something run one did not (seeds,
  modifiers, routes, an unlock). Simulate it: if 20 seeded runs look alike,
  the variation is cosmetic.

## Combat fairness

Before building or tuning a game with enemies, rivals or hit chances, read
[references/fair-fights.md](references/fair-fights.md): enemy roles, attack
tokens, off-screen and first-shot rules, quiet health and luck help, adaptive
pressure, racing rubber band, and showing intent in tactics.

## Balance audit (scriptable — simulate the economy headlessly)

1. **Inventory**: resource table per above; flag inflation/soft-lock/dead
   options.
2. **Soft-lock sweep**: for each spendable, simulate worst-case spending to
   zero — is there an income path back?
3. **Dominant strategy check**: benefit/cost for every option at early/mid/
   late states. Anything >15–20% above the curve will be the only choice;
   anything nobody would buy gets buffed or cut.
4. **Difficulty-vs-power race**: plot challenge (enemy HP/DPS/speed per
   minute) against attainable player power. No unwinnable wall, no long
   boredom plateau, trivial only for the first ~30s.
5. **Reward cadence**: simulate a session; want feedback every few seconds,
   a meaningful choice every 30–90s, a session payoff at the end. Check max
   dry streaks on rares.
6. **Loop polarity review**: every + loop has a brake, every − loop dampens
   rather than erases.
7. **Prestige math** (if any): second run measurably faster; the wall arrives
   at ≈ intended session length.
8. **Watch one real first-timer** (or cold playtest): your numbers were
   calibrated by someone who's played 1,000 times.

## Proving depth with simulated players

- **Prove a natural win before tuning feel.** Seeded simulated players at
  several skill tiers (random, novice, competent, expert) run the whole game
  headlessly; every stage must be reachable and finishable with the gear the
  game gives. Then confirm with real-input runs (`vg playtest run`).
- **Simulated players act at human rates** first: reaction 200–300 ms, aim
  error that settles, finite APM. Numbers tuned on a perfect bot make a game
  too hard for people. And never soften the danger just so a test bot
  survives.
- **Random mashing loses to playing well** at every difficulty past the
  first; check it with a random-input tier.
- **Pace in the player's unit**: enemies met per minute, longest lull, blows
  to down, coins per minute. Write targets for each and measure them.
- **Tune the economy through prices.** The first purchase fits the first
  purse; a better item is never the worse buy; a run cannot end rich (cash
  with nothing worth buying is a design failure).
- **Size boss health from real damage**: the expected loadout's damage in each
  vulnerable window times the windows you want, in one documented number.
- **Every system earns its place** by changing a decision the player makes;
  write that decision down before building the system.
- **Rounds end**: a round ends shortly after the player clears what they can
  reach, and the last enemies are easy to find.
- **Honest cheats**: devs and test agents can jump to any round, phase or
  loadout, a run that used a cheat is marked from its first frame, and no
  cheat ships in the public build.

## Related skills

- `critique-design`: Meaningful Choices/Reward lenses find what this fixes.
- `design-levels`: wave scaling.
- `design-onboarding`: difficulty feel.
- `make-game`: build order.
