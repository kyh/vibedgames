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
shards inside and burn out if nobody comes. **Dawn** burns off what is left.
**Calm:** sixteen seconds at the shrine: one drink from the spring, up to three
relics at prices that rise each night, taken by holding down in front of one (so
nobody buys by running past). The first calm is ten seconds with nothing for
sale. **Every fifth night** a boss holds the moon up until it dies, and the map
turns to the next biome in place.

## The map

One continuous world, 174 × 48 tiles, no doors and no fades: a central shrine
with two districts either side, drawn from six (canopy, chasm, pagoda, shaft,
undercroft, ziggurat), shuffled and mirrored by seed. Spring pads throw you up;
spikes hurt you once and kill anything you lure into them. Every ledge can be
reached and left.

## Combat model

- **Universal:** run, jump, wall-slide, **dash** (i-frames), **head-stomp**,
  **dive slam** (down + attack in the air; wider the further you fall).
- **Lethality:** a small **heart pool** (4); enemies die in **1–2 hits** early on.
- **Fair crowds:** a few may attack at once, the rest close in and wait; nothing
  attacks from off screen; every blow is announced by a glint and a red edge.
- **Per-hero verb:** Axion's smash, Reaper's leap, Riven's blink, Mooni's heal,
  Salamander's flame wave.

## Enemies

Warrior, Spearman (charge), Archer, Bomber, one debut a night. A bomber left to
its fuse hurts you; one you cut down flies off lit and only hurts the crowd. Elites from night 4. One boss per biome.

## Lose / session

Hearts reach 0. No win: the score is kills times the chain, plus the nights
survived. 5–15 minutes a run.

## Progression

- **Persistent:** unlock heroes and permanent upgrades with banked shards.
- **In-run:** relics from the shrine and the falling moon, lost on death.

## Multiplayer

Two players, host-authoritative via `@vibedgames/multiplayer`. Shared map, night,
hearts and boss; revive a downed partner. The versus duel keeps its own small
arena.

## Art / audio direction

- **Art:** the Luneblade pack: chibi neon warriors, near-black stone with
  teal/magenta neon edges, torii gates, shrines, lanterns. A dark sprite always
  wears a one-pixel edge: the hero's own colour, or danger red-magenta.
- **Audio:** taiko/synth hybrid, off until asked for.
