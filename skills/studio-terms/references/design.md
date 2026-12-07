# Design terms: fun, motivation, levels

Owners: `game-balance` (loops, rewards), `design-lenses` (critique),
`level-design` (space, pacing), `onboarding` (first minute, difficulty).

## Loops and motivation

- **Core loop**: the moment-to-moment cycle the player repeats (~1–10 s):
  act → system responds → reward → act better. Write it as one sentence; if
  you can't, there is no game yet. Target: a full cycle in the first 10–30 s.
  Owner: `game-balance`.
- **Meta loop**: what carries across runs or sessions (unlocks, upgrades,
  best score, collection). Each loop's output feeds the next one up. Target:
  the first meta reward lands inside the first session.
- **Flow**: challenge tracks skill so the player is neither bored nor
  overwhelmed. Difficulty is a function of time, score or skill, never a
  constant. Owner: `onboarding`, `design-lenses`.
- **Mastery curve**: how long each skill takes to learn and when it is
  mastered. Introduce a new mechanic, enemy or modifier before the last one
  goes stale: every 30–60 s in a 5-minute game.
- **Difficulty curve / pacing**: the shape of challenge over a session.
  Sawtooth, not ramp: rise over 4–5 waves or levels, drop to a recovery
  valley, rise from a higher floor. Owner: `level-design`.
- **Rubber-banding (difficulty)**: dynamic adjustment that helps whoever is
  behind and slows whoever leads. Dampen the leader, never erase their lead,
  never announce it. Hidden mercy after 3–5 failures in one spot is the
  single-player form. (Network rubber-banding is a different thing:
  `netcode.md`.)
- **Risk vs reward**: a riskier choice pays more. Every room, wave or run has
  at least one optional risky route or bet with a visible payout.
- **Meaningful choice**: a choice whose options each win in some state and
  whose outcome the player can perceive. Test: no option strictly dominates
  in every state (simulate it, `game-balance`).
- **Variable reward**: rewards on a variable ratio (drops, crits, bonuses) for
  steady engagement. Use weight tables, shuffled bags to bound streaks, and a
  pity timer when the worst dry streak exceeds ~2× the expected one.
- **Intrinsic vs extrinsic motivation**: playing because the act is fun
  (intrinsic) versus for points, unlocks or streaks (extrinsic). Extrinsic
  rewards amplify an intrinsically fun verb; they never replace one. Test: is
  the core verb fun with the score hidden (the Toy lens)?
- **Player agency**: the player's choices visibly change what happens.
  Test: two players with different plans get different outcomes.
- **Player expression**: room to play in a personal style (routes, builds,
  move chains, cosmetics). Give each core verb at least one context or
  sequence variant (`game-feel` → movement depth).
- **Emergence**: outcomes the designer never scripted, from simple rules
  interacting. Keep emergent chains that appear in playtests and build levels
  around them.
- **Systemic design**: objects follow consistent rules that combine (fire
  burns anything wooden, any explosion pushes any body), instead of one-off
  scripted interactions. Test: a new object works with every existing system
  without special cases.
- **Sandbox / toybox**: a space whose fun needs no goal. Test: a player
  fiddles with it for 30 s without a score.
- **Affordance**: what an object lets you do (a ledge can be climbed). Its
  partner is the **signifier**: what tells you so (a painted edge, a handhold
  shape, a glint). Every interactable has a signifier the player can read from
  play distance; one accent colour is reserved for interactables.
- **Discoverability / secrets**: hidden content signalled by an anomaly (an
  off-pattern tile, a coin trail into a wall), never by pixel-hunting. Target:
  one signalled secret per level.
- **Replayability**: reasons to play again: variation (seeds, modifiers),
  mastery (scores, ghosts), unlocks, and stories the systems generate. Test:
  run two shows something run one did not.
- **Collections / completionism**: sets the player fills (cards, cosmetics,
  medals) with visible progress (`7/12`). Every item is reachable without
  paying, and the set is finite.
- **Social presence**: the feeling that other people are here: their ghosts,
  names, emotes, a live player count. Even a solo game can show others' runs.
- **Daily rhythm / day-night routines**: content or world state keyed to real
  or in-game time (daily seed, night spawns). A missed day costs nothing;
  never punish absence.
- **Photo mode**: pause, free camera within limits, hide the HUD, adjust
  exposure and depth of field, save a PNG. Cheap to add in three.js: a
  detached orbit camera plus `canvas.toBlob`. Optional, for games with a look
  worth sharing.

## Space and navigation

- **Golden path (critical path)**: the intended route through a level.
  Leading lines, light and pickups point along it; optional routes branch off
  it and return.
- **Breadcrumbing**: a trail of small pickups or lights along the golden path
  so the player never stops to wonder where to go.
- **Weenies / landmarks**: a big, distinctive thing visible from far away that
  pulls the player toward it and orients them. Target: from any point, a
  landmark or the goal is visible or one turn away. Place the weenie first,
  decorate second.
- **Points of interest density**: a stimulus (enemy, pickup, view, set piece)
  every few seconds of travel. Target: no dead stretch over 3–4 s of
  movement.
- **Environmental storytelling**: the space tells what happened (a barricade,
  scorch marks, an abandoned camp) with no text.
- **Ambient life**: things that move without the player (birds, flags,
  crowds, drifting dust) so the place feels alive. Owner: `vfx` → ambience.
- **Readability / telegraphing**: see `feel.md`.

## First minute

- **Onboarding / first-time user experience (FTUE)**: everything between the
  link and the player understanding the game. Targets: first input under 5 s,
  core verb performed for real under 30 s, a full win-or-lose loop in 60–90 s,
  under ~25 words of text in the first minute. Owner: `onboarding`.
- **Teach by doing**: a situation forces the player to discover a mechanic
  once (a gap that needs the jump) instead of text explaining it. Safe first
  exposure, then repeat with a twist, then combine.
- **Diegetic UI**: information shown inside the world (ammo on the gun, health
  as a glowing back, a holographic marker) instead of an overlay. Use it where
  it reads as fast as a HUD element; never at the cost of legibility. Owner:
  `game-ui`.
