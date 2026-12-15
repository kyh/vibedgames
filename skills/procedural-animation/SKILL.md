---
name: procedural-animation
description: Animate Phaser rigs with time-based poses, blinking, gaze, squash, spring motion and interruptible reactions without sprite sheets.
---

# Animate from gameplay state

Choose the readable pose for each state first. For a jump, compress before
takeoff, lengthen on ascent, settle on contact. Use game events for takeoff
and landing. Let pose timing follow those events.

Use one writer per transform. Combine rest, idle and reaction values in
update, or tween a separate child. Here elapsed and hitAge are seconds
advanced by scene delta. Reset hitAge on impact and initialize it past 0.35.

```ts
const phase = Math.min(1, hitAge / 0.35);
const impulse = Math.sin(phase * Math.PI * 2) * (1 - phase);
const breath = Math.sin(elapsed * 2.5) * 0.016;
const stretch = 1 + breath - impulse * 0.18;
body.setScale(1 / stretch, stretch);
ear.rotation = restAngle + Math.sin(elapsed * 2.5 - 0.4) * 0.04;
```

- Blink on a scene timer with some variation. Compress lids quickly and
  reopen more slowly. Keep a catchlight attached to the moving eye.
- For responsive tracking use `1 - Math.exp(-12 * deltaMs / 1000)` as the
  lerp fraction. Clamp gaze and joint angles. Avoid accumulating offsets.
- Interrupt a reaction by replacing its timer or sampling from the current
  pose. Clear pending callbacks on restart. Honor pause and reduced motion.
- Playtest rapid hits, a long idle, a slow frame and a mid-reaction restart.
  Verify the pose returns to rest and the collider stays fixed.

## One timeline per action

Lock the attempted target at input. Use elapsed scene time for anticipation,
contact, return and recovery. Resolve once when time crosses contact
(`previous < contact && elapsed >= contact`). Sync the sound and object
transfer to that event. Hold mutually exclusive poses apart until their
shared joint is free. Give misses a visible escape and reaction.

For timing games, wait through the input lock and inspect the first enabled
frame. A replacement target that appears inside the success zone lets the
player repeat the action without aiming. Start the next approach outside
that zone. Test repeated input, the slowest and fastest rounds and a late
frame that crosses contact. With reduced motion, keep the gameplay signal
and drop looping celebration, camera movement and decorative trails.

### Worked example for a timing game

A frog tries to catch a moving firefly. Use these times as a starting point
and tune them against a recorded run.

| Elapsed    | Visible action                                                | Game and audio cues                                                    |
| ---------- | ------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Input      | Eyes track the target and legs compress.                      | Snapshot the displayed position and lock repeat input.                 |
| 0–210 ms   | Leap and extend the tongue toward the aim point.              | Play a rising swoop.                                                   |
| 210 ms     | The tongue reaches the target or passes through empty space.  | Resolve the saved attempt once. Play a chime or a descending miss cue. |
| 210–490 ms | Carry the insect along the returning tip or let it escape.    | Keep the mouth open on both paths.                                     |
| 490–960 ms | Swallow and send a glint to the counter, or recoil and frown. | Show the updated count or lost heart.                                  |
| 960 ms     | Introduce a fresh target or reveal the result.                | Enable the next attempt or switch input to replay.                     |

Reuse the sequence of decisions for the requested theme. A cooking game
might use a ladle, a pour and a splash. Choose the timings from that action.
