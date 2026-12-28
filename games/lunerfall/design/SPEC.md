# Lunerfall — SPEC

> Compass, not a plan. One page. Deploys to `lunerfall.vibedgames.com`.

## Hook

A TowerFall-fast platform survival game on one wide neon shrine-land. Pick one
Little warrior; **dash, stomp, slash and dive** through whatever steps out of
the dark, and stay alive **until the moon sets**. Then do it again, worse. One
life per run. Solo, **online co-op** for two, or a first-to-three duel.

## References

- **TowerFall Ascension** — movement feel, dash, head-stomp, one-hit snap.
- **Vampire Survivors / Risk of Rain** — pressure that climbs with the clock.
- **Hades / Dead Cells** — in-run boons, meta unlocks.

## Perspective & engine

Side-on 2D pixel platformer. **Phaser** plus a hand-rolled fixed-step platformer
controller.

## The loop

**Night:** the moon crosses the sky and is the clock. Rifts open around you in
surges; enemies climb after you; pieces of the moon fall with a relic, a heart or
shards inside and burn out if nobody comes. **Omens** make nights differ: a blood
moon, a vigil at a far beacon, the Fallen hunting you, thunder, a moon shower.
**Dawn** burns off what is left and banks what the run has earned.
**Calm:** twenty-eight seconds at the shrine: one drink from the spring, up to
three relics at prices that rise with the night and with what you own, taken by
holding down in front of one (so nobody buys by running past). Hold down anywhere
else to call the night early. The first calm is ten seconds with nothing for sale. **Every fifth night** a boss holds the moon up until it dies, and the map
turns to the next biome in place.

## The map

One continuous world, 174 × 48 tiles, no doors and no fades: a central shrine
with two districts either side, drawn from nine (bridges, canopy, chasm, cliffs,
hollow, pagoda, shaft, undercroft, ziggurat), shuffled and mirrored by seed. Spring pads throw you up;
spikes hurt you once, throw you clear, and kill anything you lure into them. Every ledge can be
reached and left.

## Combat model

- **Universal:** run, jump, **double jump** (back on landing, on a stomp and on a
  wall jump), wall-slide, **dash** (i-frames), **head-stomp**,
  **dive slam** (down + attack in the air; wider the further you fall).
- **Lethality:** a small **heart pool** (4); enemies die in **1–2 hits** early on. From
  the second world (night 6) an elite takes 2 hearts a blow, from the third
  (night 11) a boss does too, and every world after that all blows cost one more.
  The game says so as the world turns.
- **Fair crowds:** a few may attack at once, the rest close in and wait; nothing
  attacks from off screen; every blow is announced by a glint.
- **Per-hero verb:** Axion's smash, Reaper's leap, Riven's blink, Mooni's heal,
  Salamander's flame wave.

## Enemies

Each asks for a different answer, and says so in one line the first night it
steps out. **Warrior** (1). **Spearman** (2): charges, and turns its point up at
anyone hanging overhead. **Moth** (3): flies and swoops. **Archer** (4): holds
high ground. **Bomber** (4): left to its fuse it hurts you; cut down, it flies off
lit and only hurts the crowd. **Warden** (6): a shield you go behind or dive on.
**Stormcaller** (6): marks the ground for lightning. **The Fallen** hunts alone on
its own night. Elites from night 4. One boss per biome (Pyrelord, Ember
Colossus, Rimewarden, Rotcaller, Void Sovereign), each with its own body, its own moves
and a life that answers most of what your build can do.

## Lose / session

Hearts reach 0. No win: the score is kills times the chain, plus the nights
survived. 5–15 minutes a run.

## Progression

- **Persistent:** unlock heroes and permanent upgrades with moondust, banked at
  every dawn.
- **In-run:** relics from the shrine and the falling moon, lost on death. About half
  change what a verb does (dives that quake, dashes that cut, blows that arc).

## Multiplayer

Two players, host-authoritative via `@vibedgames/multiplayer`. Shared map, night,
hearts and boss; revive a downed partner. Both players see, hear and read the same
moments: one-off effects go through one table (`src/render/bursts.ts`) that the
host plays and sends. Your own hero
wears an arrow, and two of the same hero wear different cloth. The versus duel keeps its own small
arena.

## Art / audio direction

- **Art:** the Luneblade pack: chibi neon warriors, near-black stone with
  teal/magenta neon edges, torii gates, shrines, lanterns. The characters
  are the reference: they stay as drawn, with no outline. New minions are cut
  from them (`tools/foe-sheets.py`). Bosses are never a bigger hero, and never drawn
  by script: each is a creature from Penusbmic's DARK Series in the heroes' flat greys
  and its night's one accent (`tools/boss-sheets.py`), standing in a soft light of that
  colour. Everyone reads because the night behind them is lighter than they are, never
  because a line runs round them.
- **Audio:** taiko/synth hybrid, off until asked for.
