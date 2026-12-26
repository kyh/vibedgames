# Movement recipes

How to build the moves `SKILL.md` gives numbers for, plus the input rules a
genre owes its players. Times in ms or seconds hold at any frame rate; frames
are at 60 fps.

## The jump, from height and time

Choose the jump you want, then derive the physics. Expose height and time to
the tuning panel, never gravity.

```ts
// height in px or m, timeToApex in s
const gravity = (2 * height) / timeToApex ** 2;
const launchSpeed = (2 * height) / timeToApex;
// flat-ground airtime, no apex hang; fallMultiplier = fall gravity / rise gravity
const airtime = timeToApex * (1 + 1 / Math.sqrt(fallMultiplier));
const maxGap = runSpeed * airtime;
```

- **Start**: height 2.5–4 body heights, 0.30–0.45 s to the top.
- **Integrate with the average of the old and new velocity**
  (`y += ((v + vNext) / 2) * dt`). The usual `v += g * dt; y += v * dt` falls
  short of the height by `launchSpeed * dt / 2`: 4% of a 0.4 s jump at 60 Hz,
  8% at 30 Hz.
- **Apex hang and air control change the reach.** Measure `maxGap` by running
  the real controller, then size gaps from it (`design-levels` → Movement
  metrics).
- **A tap still hops.** Guarantee a minimum height under the early-release cut.
- **Same press, same arc.** No randomness in the player's own movement.

## Walls, ledges and platforms

- **Wall reach**: on the press, probe 2–5 px to each side (at 16 px tiles),
  and keep a wall coyote time of ~80 ms after leaving. Between two walls, use
  the one the player faces away from.
- **Corner correction runs only while rising**, tests offsets up to ~25% of
  body width, keeps the upward speed, and is skipped when the player steers
  into the block.
- **Ledge pop-up is off on walls meant for clinging.**
- **Platform velocity is remembered 5–8 frames** after the platform stops, so
  a slightly late jump still gets it. Cap the total, or stacked platforms
  launch the player out of the level.
- **Stick to slopes going down**: grounded last frame and not jumping → probe
  down and snap. Step up ledges up to ~25% of body height. Release the snap on
  a jump and on ramps meant to launch. In 3D: `make-3d-action` →
  `references/world.md`.

## Speed and bursts

- **Earned speed decays, it isn't clamped.** Above the run cap (dash, slope,
  platform), ease back to it over 0.5–1.5 s, and turn descent into speed. Test
  every level at the fastest a skilled player can go.
- **Dash, roll or slide**: a fixed speed (3–4× run) for a fixed 0.12–0.2 s,
  gravity off, at most 40–60 ms of freeze first. Hand back control with some
  speed left. Refill on landing rather than on a long cooldown.
- **Surfaces change everything at once**: acceleration, friction, sound and
  particles together. Change friction by at least 2×, or nobody notices. Use
  slippery ground sparingly.

## Keys and repeats

- **Newest direction wins**: with left and right both held, follow the latest
  press, and return to the first when it is released. Never cancel to zero.
- **Hold to repeat** (grid moves, falling pieces, menus): move on the press,
  wait ~170 ms, then repeat every ~50 ms. Let players tune both.

## By genre

- **Maze and grid movers**: hold the wanted turn and test it at each cell
  centre; accept it within a third of a cell and let the body cut the corner
  by a few pixels. A new direction replaces the held one.
- **Falling blocks**: **lock delay** of ~500 ms once a piece lands, reset by a
  move or rotation at most ~15 times. Without the limit a player can stall
  forever.
- **Fighting-game motions**: accept the key directions in order with 8–12
  frames between them, ignoring extra inputs and missed diagonals. When two
  moves match, the harder one wins.
- **Melee attacks reach the target you meant** (attack magnetism): when the
  attack starts, pick a target in a 30–60° cone around the stick or facing,
  then turn and slide toward it during the wind-up, up to 1.5 body lengths.
  Never across a ledge or into a hazard. Off in PvP unless everyone has it.
- **Timing actions** (parry, active reload, perfect dodge): a wide window
  succeeds (~200 ms) and a narrow one inside it (~50 ms) pays extra. Finishing
  the game never needs the narrow one.
