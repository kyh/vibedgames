---
name: sprite-animation
description: "Make 2D sprite animation read well: frame budgets per clip, timing and spacing, weight, cancel windows, smears, secondary motion, wiring clips in Phaser. Generating frames is pixel-art / spritesheets. Use when sprite motion looks stiff, light, floaty, late or unreadable, or before choosing frame counts."
---

# Animate sprites

Use the `animation-lab` skill to inspect character clips, test movement and compare revisions in the game.

Timing and spacing ARE the animation: per-frame durations carry more weight
than frame counts. With 4–8 frame budgets, every frame is a key pose — if it
doesn't read from keys alone, more inbetweens won't save it. Fewer, stronger
frames beat smooth; even inbetweening reads as mush.

## Timing & spacing

- **Logic at 60fps, sprites at 8–12fps (runs and strikes up to 15).** 12 is
  the pixel-art sweet spot; 18+ reads rushed, ≤6 reads idle. Never tie
  hitboxes to render framerate.
- **Vary rate per clip**: idle 4–8fps, walk 8–10, run/attacks up to 15.
- **Uneven timing for attacks**: enemy and heavy attacks get slow anticipation
  (~120–200ms/frame); player light attacks keep the hit within ~100ms
  (`game-feel`) and carry weight in recovery. Near-instant strike (1–2
  frames at ~30–60ms, one may be a smear), moderate recovery (~80–150ms).
  Even timing for cycles (walk ~80–150ms/frame, run ~50–80ms). In Phaser use per-frame `duration` overrides, not one global
  `frameRate`, for non-cycles. Aseprite-authored sheets: keep the exported
  per-frame durations verbatim and set no `frameRate` — hand-guessed fps ran
  40–120% fast. Per-frame durations and retiming: `phaser` →
  `references/spritesheets-and-textures.md`.
- **Slow in, slow out**: cluster spacing at a pose's start/end, big jump
  mid-motion. Five frames = small, small, HUGE, small, small.
- **Hold the follow-through pose** a beat longer; overshoot past rest on fast
  moves, then settle.
- **Loops must not double the contact pose at the seam.** Watch every loop
  for 10 straight seconds before calling it done.

## Frame budgets (small sprites)

| Clip             | Frames                           | Notes                                                                                     |
| ---------------- | -------------------------------- | ----------------------------------------------------------------------------------------- |
| Idle             | 2–4                              | 1px breathing bob; move interior pixels/hair, not the silhouette                          |
| Walk             | 4–8                              | 4 = two contacts + two passing; cut "up/recoil" frames first                              |
| Run              | 6 (4 tiny, 3 with extreme poses) | not a fast walk: airborne moments, lean, arm swing                                        |
| Jump             | 3–5 phases                       | crouch → stretch ascent → apex → fall → land squash; select by velocity, not a timed clip |
| Attack           | 3–8                              | 1–3 anticipation, 1–2 strike, 1–3 recovery                                                |
| Hit react        | 1–3                              | one strong recoil pose + white flash beats three soft poses                               |
| Death            | 4–6                              | one-shot, ends on a settled pose                                                          |
| FX (slash/smoke) | 3–6                              | expand → disperse → fade; can run 15–24fps                                                |

(Shipped reference points: Celeste runs on 4 frames, Shovel Knight walks on
6.) **Generated sheets use these budgets**: `spritesheets` passes
the count as `--frames` when it makes the board. If a sheet still holds
near-duplicates, delete them; redundancy reads as floatiness.

## The gameplay/animation contract

Responsiveness vs weight is a contract, not a contest: put the weight in
follow-through and recovery, which don't delay input.

- **Player attacks: short startup** (~2–5 logic frames for light moves),
  compensating with exaggerated poses and smears. Long windups are a
  deliberate cost for heavies only.
- **Enemy attacks invert it**: long, silhouette-distinct telegraphs that show
  an attack is coming AND where it lands. The anticipation pose is gameplay
  information.
- **Fast transition into the strike reads as MORE powerful** — power is
  contrast in spacing, not duration. Slow windups convey weakness.
- **Cancel windows** (animation cancelling): dodge/move/next-attack may
  interrupt startup and recovery; only active frames are committed (the Dead
  Cells trick). Write each move's windows as data: which inputs, from which
  frame.
- **Never look idle before you can act**: hold the recovery pose, then pop
  to idle — the sprite is the UI for vulnerability state.
- **Movement animation never gates movement.** Velocity changes instantly;
  the run cycle starts mid-stride.
- **Drive animation FROM state**: pick jump/fall frames by velocity, trigger
  land-squash from the collision event. Never `setTimeout` gameplay to clip
  length. On interrupt (hit mid-attack), cut instantly to the hit reaction —
  never finish the old clip.
- Give control back during follow-through: the player moves while cloth/hair
  finish their arcs.
- **Damage lands on the contact frame, measured per clip.** For authored
  sheets, find the strike frame in each attack clip (bone track / the frame
  the blade crosses the target line) and time the hit to it; retimed
  variants keep windup → `[0, a0]`, strike = `[a0, a1]`, held recovery after.
  A uniform tempo-stretch of an attack clip is never the answer — it lands
  damage 300–700 ms before the blade shows. When a boss shares an atlas with
  variants, keep its authored telegraph timings; only the variants retime.

## Weight in few frames

Weight is the order in which the body moves. The five causes of a light-looking
move, with numbers, are in `game-feel` → `references/body-weight.md`. In frames:

- **Kinetic chain**: one pose of every swing shows the hips and chest already
  turned toward the target with the weapon still behind. Without it the arm
  swings alone, like a puppet's.
- **Weight shift**: in a walk's passing pose the hips sit over the standing
  foot. Before a first step or a heavy swing, one frame leans onto the foot that
  stays down. The player's own first step skips it: there, draw the lean in the
  first running frame.
- **Overlapping action**: the body reaches its last pose one frame before the
  weapon arm, and the arm one frame before the cloth and hair.

## Readability at small sizes

- **Silhouette test**: idle, walk, anticipation, attack must be
  distinguishable as pure black shapes. If not, redraw the pose — don't add
  frames.
- **One smear frame** for any fast arc: stretch the weapon/limb into a blur
  covering the path, 1 frame at ~30–60ms. The smear can visually carry the
  hitbox.
- **Exaggerate past reality**: extend limbs on the strike, squash 1–2px on
  landings/hits. At 16–32px, realistic motion reads as nothing.
- **Keep arcs**: hands/feet/weapon tips trace curves across frames — overlay
  the frames and check; zigzags only as deliberate snap accents.
- **Pixel hygiene on AI frames**: consistent palette across frames, no
  swimming outline pixels, constant volumes (head mass shouldn't pulse),
  feet pinned to one baseline.

## Secondary motion & life

- **Hair/cape/scarf lag the body by 1 frame** and settle 1–2 frames after it
  stops — the cheapest way to make a 4-frame loop feel alive.
- **Sub-pixel animation** for motion under one pixel: animate the
  anti-aliasing shades inside the sprite instead of moving the silhouette.
  Best for idles, faces, small objects.
- **Idle personality**: blinks every few seconds, hair sway — secondary
  elements, not whole-body motion.
- **Eyes that notice**: turn the head or eyes toward the nearest item, enemy
  or exit within 3–6 body lengths, one target at a time, with a limited neck
  angle. It tells the player what matters.
- **Lean into speed**: rotate the body 3–10° toward its acceleration and ease
  back upright, never snap. At pixel scale draw the lean instead (below).
- **Transitions last**: idle↔walk snaps fine at 8–12fps; spend frames only
  on land-squash and attack-recovery-pop. Add dedicated transitions only
  where the snap visibly jars.
- **The one transition always worth it: the pivot.** A single 1-frame
  turn pose shown on direction change (and a lean/head-turn on wall-slide)
  is the highest life-per-frame purchase in the sheet — direction flips
  without it are where "stiff" reads come from.

## Pixel motion numbers

Motion that keeps a pixel picture clean (the look side is `pixel-art-direction` §9).
A **tick** here is one 60 Hz logic update (1/60 s, about 17 ms), the fixed
step these numbers were measured on; a sprite frame is held for several ticks.

- **Root rounded once, parts at integer offsets.** Interpolate only the
  root position, round it, and place every attached part (weapon, hair,
  shadow, held item) at a whole-pixel offset from it. Parts rounded on their
  own shimmer against each other.
- **Small numbers at small sizes.** On an 18 px figure a 1 px bob is a
  breath and 2 px is already a hop; scale with height (about 5 % of height
  per px). Tail or cape swing about ±10°.
- **No pops.** Per tick (so also between two drawn frames), silhouette width
  changes by 4 px or less, height by 3 px or less, and no more than 5 px of a
  prop appears at once. A turn takes about 7 ticks (about 120 ms) through a
  narrowed view: one pivot frame held that long. Urgent actions (strike,
  dash, hurt) may snap.
- **Never a statue.** A living thing goes at most about 12 ticks (200 ms)
  without a changed pixel. The idle cycle's own frames, blinks and a twitch of
  hair carry that; a 1 px breath every 2–3 s is one of them, not enough alone.
- **Secondary motion lags 80–120 ms with one overshoot**, then settles.
- **Soft motion in held steps.** Sway, cloth and water change 6–12 times a
  second, not every frame: pixels that change every frame with no tone
  travelling read as boil.
- **One wind.** Everything that sways reads one shared wind at its own
  position. A private sine per thing reads as machinery; one phase for all
  reads as a metronome.
- **Motion has a size floor**: a translating mover under 2 px reads as noise
  (bobs, breaths and sway of 1–2 px are the exception); a mover
  that crosses more than its own width in one tick strobes.
- **Feet move by distance, not time**: advance the walk cycle by pixels
  moved (stride = the cycle's no-slide length), or feet slide.
- **Rotate by inverse mapping or not at all** at pixel scale; or pre-render
  16–32 angles with 2 px outlines.

## Done means

Every answer is yes:

1. Silhouette test passes for idle/walk/anticipation/attack?
2. No player attack delays its hit >~100ms after input unless deliberately heavy?
3. Every enemy attack telegraphed by a distinct readable pose?
4. Strikes are 1–2 fast frames with a smear; anticipation/recovery hold longer?
5. Recovery cancelable; sprite never looks idle before control returns?
6. All loops seamless — no doubled seam frame, no baseline bob?
7. Hips lead the weapon in every swing, and arms, then hair and cloth, settle after the body?
8. Feet planted — stride matches move speed, no moonwalking?
9. Palette/outline/volume consistent across frames (no AI shimmer)?
10. Land/hit squash triggered by the game event, not the clip timeline?
11. Hitboxes on 60Hz timers, sprites at 8–15fps — decoupled?
12. Watched each clip 10s straight — idle still alive, run still energetic?

## Related skills

- `pixel-art` / `spritesheets`: generate the frames.
- `pixel-art-direction`: palette, planes, boil and the look the motion sits in.
- `vfx`: effects animation.
- `game-feel`: hitstop, squash from code.
- `phaser`: animation API.
