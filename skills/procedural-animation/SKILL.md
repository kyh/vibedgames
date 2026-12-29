---
name: procedural-animation
description: "Animate 2D gameplay in Phaser. Use for simultaneous characters, item handoffs, steering, followers, timed actions and interruptible reactions."
---

# Animate gameplay

Use the `animation-lab` skill to inspect character clips, test movement and compare revisions in the game.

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

## Choose the pattern from the action

Use scene time. Give each moving part one owner. Pick timings from travel
distance, speed and the pose that must read. The examples below illustrate
different problems and can be combined.

### Concurrent work and handoffs

Consider a workshop with several makers sharing a kiln. Each maker can
shape a piece while another fires one. The kiln accepts one piece at a
time. Keep the queue, the kiln and each maker on separate timelines.

| Moment    | Visible performance                                                                                            | Rule to test                                                                                 |
| --------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Reserve   | The chosen maker looks toward the kiln and lifts the pot. Other hands keep working.                            | Reserve the slot and piece together. A second tap cannot claim either.                       |
| Transfer  | The pot follows the wrist, then the moving shelf. Bake its world pose into the shelf's local space at release. | Exactly one owner before and after contact. No teleport when a parent is scaled or mirrored. |
| Fire      | The door closes, light spills over the nearest surfaces and the maker steps back.                              | Advance the kiln independently. The player can still work elsewhere.                         |
| Collect   | The recipient takes the finished pot and inspects its glaze before leaving.                                    | Credit the order once at acceptance. Keep the same recipient visible through the reaction.   |
| Interrupt | A blocked delivery recoils. A cancelled reservation releases the piece.                                        | Define who owns it if the shift ends mid-transfer. Clear pending callbacks on restart.       |

Use a stable action ID and owner ID across callbacks. Resolve contact on
`previous < contact && elapsed >= contact` even if a slow frame crosses it.
Keep scoring in the model. Sound, hand pose and HUD consume the same event.
Try simultaneous requests, a stale callback after reset and the last order
arriving at the deadline.

### Continuous steering and following

For a glider convoy, separate the leading craft's collision body from its
visual bank. Let steering affect velocity, bank follow lateral acceleration
and ribbons lag behind the turn. Keep the camera on the body. When a new
craft joins, show it turn and merge before settling into formation.

For followers on a winding path, store recent world positions with cumulative
distance. Sample a point one spacing behind the leader per follower and
interpolate between adjacent samples. Trim history beyond the last follower.
Reset history on teleport. Check sudden reversal, stopping, restarting and
a turn near an obstacle. A follower should trace the bend without cutting
through the obstacle or stacking on the leader.

### Short timing windows

For a catch, snapshot the visible aim on input, show anticipation and
reach, then attach the object at contact or show its escape. Hold the
receiving pose until release is complete. If the mechanic requires fresh
timing, spawn the next target outside the success zone and verify that
mashing cannot score repeatedly. Keep the timing cue under reduced motion.
