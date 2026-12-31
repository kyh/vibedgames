# Kapow!

A comic-book bomb battle royale in Three.js: 64 kids drop onto one big tiled
board, one life each, and the last one standing wins. Bombs blow in a cross,
crates drop pick-ups, knocked-out kids spill theirs, and after a while rings
of soft pink blocks fall from the edge inwards until only the middle is left.
Online through `@vibedgames/multiplayer`; bots fill every seat nobody holds,
and offline it plays the same against 63 bots. Deployed at
`kapow.vibedgames.com`.

The look (ink outlines, toon light, sound words, starbursts, scorch marks) is
written down in [`art/LOOK.md`](./art/LOOK.md); every texture and mesh is
made in code.

## Develop

```bash
pnpm dev:kapow                        # http://localhost:5180
pnpm --filter @repo/kapow test        # headless sim tests
pnpm --filter @repo/kapow typecheck
pnpm --filter @repo/kapow build
node games/kapow/tools/match.mts 3    # three bots-only rounds: how the field thins
```

## Routes

| URL          | What                                            |
| ------------ | ----------------------------------------------- |
| `/`          | title, then the game                            |
| `?play=1`    | skip the title                                  |
| `?room=name` | play in a named room                            |
| `?offline=1` | never dial the party server (a room of one)     |
| `?auto=1`    | the bot brain drives your kid (captures, demos) |

## Controls

| Input                                          | Action      |
| ---------------------------------------------- | ----------- |
| WASD / arrows (pad stick or d-pad, touch drag) | move        |
| Space (pad A, touch 💣)                        | drop a bomb |
| 🔊 button (title screen, pause)                | mute        |
| Escape (touch: the page's Pause)               | pause       |

The newest direction held wins, and a turn pressed a little early or late
slides round the corner.

## Rules

- **Bombs**: one at a time to start, a blast two cells each way. A blast stops
  at walls and at the first crate (which it opens), sets off any bomb it
  touches, and knocks out anyone it touches, you included. Red dotted tiles
  show where set bombs will reach; they flash in the last 0.6 s.
- **Pick-ups** (a third of crates leave one; a knocked-out kid scatters up to
  four): bomb (+1 at once, up to 7), flame (+1 reach, up to 8), bolt (faster).
  A blast burns any pick-up lying in it.
- **The pink**: from 38 s after the go, a ring falls every 4.2 s, speeding up
  to 2.4 s, each one sweeping round in 1.6 s; cells glow pink for 3 s before
  their block lands. It holds at a 5 by 5 square in the middle for 20 s, then
  sudden death drops the last rings every 8 s down to the middle cell, so every
  round ends (about 145 s at most).
- **Winning**: last kid standing. If the last ones go out together, the one with
  the most knockouts wins; level on knockouts is a draw.
- **Alone in the room**: once you're out, NEW ROUND starts the next one at once.

Tuning lives in `src/shared/constants.ts`.

## Netcode

- **The host runs the world**: bots, fuses, blasts, crates, drops and the round.
  It writes the board to shared state as keyed maps (`bombs`, `fires`,
  `picks`, `open`, `graves`, `dead`, `seats`, `round`), so the SDK sends only
  the entries that change, and the bots as one packed string (5 characters a
  bot) twelve times a second (`src/net/wire.ts`). Times are server-clock ms,
  so every client reads a fuse the same.
- **The zone needs no wire**: its schedule follows from the round's go time
  (`src/sim/zone.ts`), so every client drops the same block at the same moment.
- **Your own body never waits**: each client moves its own kid, publishes it
  20 times a second, and judges its own knockout (it sees its blasts first).
  The host still takes a guest who is crushed by the pink, leaves, or goes
  quiet for 3 s (a hidden or frozen tab can't judge itself).
  A guest's bomb shows at once as a prediction and hands over to the host's
  copy when it lands, or drops after 0.9 s. Pick-ups are taken locally and
  reported.
- **Others are drawn through the SDK's `Interpolator`**: people on their own
  clocks, bots on one shared host clock that relearns on a host change.
- **Host change**: every guest keeps a full mirror of the world (bot and
  people positions included), so the new host carries on from it and from the
  shared maps, with fresh bot brains. A host that arrives to an abandoned
  round starts a new one.
- **Joining late**: within 25 s of the go a newcomer takes over a live bot;
  after that they watch and drop into the next round.

A room seats 48 people (`MAX_PEOPLE`); the rest of the 64 are bots, and the
SDK sends overflow to a sibling room.
