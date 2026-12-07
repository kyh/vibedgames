# Game feel terms

Frame counts assume 60 fps (1 frame ≈ 16.7 ms). In a variable-step loop,
convert to milliseconds and integrate with `dt`. Owner is `game-feel` unless
another skill is named.

## Input forgiveness

- **Input buffering**: remember a press for a short window and fire it on
  the first frame it becomes legal. Target 80–150 ms (5–9 frames). Store
  `pressedAt` per action and consume it once.
- **Jump buffering**: input buffering for jump. A jump pressed up to ~100 ms
  before landing fires on touchdown.
- **Coyote time**: jump still works for a moment after walking off a ledge.
  Target 80–130 ms (5–8 frames). Track `lastGroundedAt`, and clear it when
  the jump fires so it can't fire twice.
- **Corner correction**: a jump that clips a ceiling corner by a few pixels
  is nudged around it instead of stopped. Target up to ~4 px at 320×180
  (about an eighth of a tile); scale with resolution.
- **Ledge forgiveness**: a jump or dash that arrives just short of a ledge top
  pops onto it instead of bonking off. Target: snap up when the feet are
  within ~25% of body height below the edge and moving toward it.
- **Hurtbox / hitbox fudge**: the player's damage box is 70–85% of the visible
  body; attack and pickup boxes are larger than they look.
- **Animation cancelling**: a new input interrupts the current action's
  startup or recovery. Write cancel windows per move as data (which inputs,
  from which frame). Dodge and movement always cancel recovery. Owner:
  `animation` (cancel windows).

## Movement

- **Acceleration curve**: time from rest to top speed. Target ~100 ms
  (6 frames) for tight, 250–350 ms for heavy. Write velocity yourself; engine
  drag alone can't make it asymmetric.
- **Deceleration / friction curve**: time from top speed to rest after
  release. Target: faster than acceleration (~50 ms for tight). Reversing
  input uses 2–3× deceleration (a skid), never the plain stop curve.
- **Air control**: share of ground acceleration available in the air. Target
  50–90%: high for platformers, ~30–50% when committing to a jump is the
  design. Zero only on purpose.
- **Variable jump height**: releasing jump while rising cuts upward speed.
  Target: multiply `vy` by 0.4–0.5 on release; shortest hop ≈ a third of the
  full jump.
- **Apex hang / gravity modulation**: lower gravity near the top of the arc
  while jump is held. Target: gravity ×0.5 while `|vy|` is under ~10% of
  jump speed.
- **Fast fall**: fall faster than you rise. Target: falling gravity 1.5–2× of
  rising, with a fall-speed cap. Holding down adds another ×1.5 and raises the
  cap ~30%.
- **Momentum preservation**: speed carries through transitions (off a moving
  platform, out of a dash, into a jump from a slide). Target: inherit the
  platform's velocity on leaving it; keep horizontal speed for 4–6 frames
  after landing before ground friction applies.
- **Step-up / step offset**: the controller climbs small ledges without a
  jump. Target 0.3–0.45 m for a 1.8 m body (3D); a quarter tile (2D). Owner:
  `action-3d` → `references/world.md`, `threejs` → kinematic resolver
  `autostep`.
- **Slope handling**: walk up to a slope limit and stay glued going down.
  Target: limit 45–50°, snap-to-ground about the step offset, so running over
  a crest never launches the player. Owner: `threejs`
  (`maxSlopeClimbAngle`, `snapToGround`).

## Impact and weight

- **Hitstop**: freeze attacker and victim for a beat on contact so the blow
  lands. Target 30–80 ms (2–5 frames) on light hits, 80–200 ms on heavy hits
  and kills, hard cap ~400 ms. Freeze only the parties; effects and UI keep
  running.
- **Impact frame**: one or two frames at the moment of contact drawn
  louder than the rest: a white or inverted silhouette, a smear, a burst
  sprite, held during hitstop. Target 1–3 frames.
- **Screen shake / trauma**: events add trauma (0.2–0.5) to a 0–1 value that
  decays over 0.5–1 s; offset = max × trauma², from smooth noise, with a few
  degrees of roll. Max offset 5–10% of the screen. Never fixed-amplitude
  shakes that fight each other.
- **Knockback**: the victim is shoved away from the source and its AI
  steering is suspended ~150 ms so the shove reads; the shooter kicks back
  1–2 px.
- **Feedback layering**: every important event answers on the same frame in
  at least three channels: sound, a visual (flash, particles, impact frame)
  and motion (shake, knockback, squash), plus haptics where the device has
  them. One channel alone reads as broken.
- **Haptics / rumble**: a short vibration on hits and landings. Gamepad:
  `gamepad.vibrationActuator?.playEffect("dual-rumble", { duration: 60–120,
  strongMagnitude, weakMagnitude })`, Chromium only and not Baseline, so
  feature-detect. Phone: `navigator.vibrate(10–30)` on Android; iOS Safari
  has none. Always optional, behind a setting, never the only channel.
- **Weight / heft**: the sum of slower acceleration, anticipation, hitstop,
  a lower-pitched sound, camera kick and recovery time. A heavy thing is
  tuned on all of these together, never by mass alone.
- **Juice**: the layer of feedback that amplifies what the simulation does
  without changing it. If the screen shakes, something must have hit.
- **Readability / telegraphing**: a dangerous action announces itself before
  it lands, by pose, sound and colour. Target windup ≥ 300–500 ms for an
  attack the player is meant to dodge (human reaction ≈ 250 ms), shorter only
  for attacks meant to be blocked on reflex. Owners: `level-design`,
  `action-3d` → `references/enemies.md`.

## Animation

- **Animation principles (anticipation, follow-through, overshoot)**:
  anticipation is a 2–6 frame wind-up on big actions only (never on core
  movement, where it is input lag); follow-through holds the end pose and
  lets loose parts keep moving 2–4 frames; overshoot passes the target and
  settles (`Back.easeOut`). Owner: `animation`.
- **Squash and stretch**: scale along the motion with volume kept. Jump
  stretch 1.1–1.25, land squash 1.2–1.4 (X up as Y goes down), recover over
  100–200 ms ease-out.
- **Easing curves**: every tween eases (`Sine`, `Quad`, `Cubic`, `Back`);
  linear only for constant mechanical motion. Ease-out for things arriving,
  ease-in for things leaving.
- **Root motion**: movement baked into an animation's root bone. Our rule: the
  controller moves the root and animation never does; strip root motion or
  read it as a speed hint. Owner: `action-3d` → `references/characters.md`.
- **Inverse kinematics (IK) / foot planting**: solve limbs to a target so feet
  meet uneven ground and hands meet grips. Target: IK only closes the last few
  centimetres; feet never slide (stride phase follows ground covered).
- **Procedural animation**: motion computed at runtime (lean into turns, head
  look-at, tail springs, breathing). Layer it on authored clips as small
  corrections, never as the whole pose.
- **Ragdoll / active ragdoll**: physics takes over the skeleton on death or a
  big hit. Ragdolls fall with weight and come to rest on real geometry within
  a couple of seconds; active ragdoll (physics driven toward an animated pose)
  is for floppy-character games only. Owner: `action-3d` →
  `references/world.md`.

## Camera

- **Camera lead / look-ahead**: offset the camera toward where the player is
  going or aiming. Target 10–25% of the screen width in the facing or
  velocity direction, eased in over ~0.5 s.
- **Camera damping / smoothing**: the camera chases its target with
  frame-rate-independent smoothing, `x += (target − x) × (1 − exp(−k·dt))` or
  a critically damped spring. Never `× 0.1` per frame. The camera is never
  smoothed in mouse look: the view is the mouse. Owner: `game-feel`, `threejs`
  → `references/controllers-and-camera.md`.

## Controls

- **Input dead zones**: stick input below a radius is zero. Target inner dead
  zone 0.1–0.2 radial (scaled, so output starts at 0 at the edge and reaches
  1 at the rim), outer dead zone ~0.95 so full tilt is reachable.
  `@vibedgames/gamepad` defaults to 0.15. Owner: `gamepad`.
- **Response curves**: map stick magnitude to output non-linearly for fine
  aim. Target exponent 1.5–2.5 for aim, linear for movement.
- **Turn rate / sensitivity curves**: stick look speed. Target 180–360 °/s at
  full tilt, with an optional ramp to ~1.5× after 0.3–0.5 s held. Mouse look is
  `movementX × sensitivity`, never scaled by `dt`, never accelerated by
  default.
- **Aim assist / magnetism**: help for stick and touch aim, never mouse.
  Slowdown: cut sensitivity 30–50% while the reticle is over a target.
  Magnetism: pull toward a target inside a ~3–5° cone, only while the player
  is already moving the stick. Disable in PvP unless every player has it.

## Not in the browser

- **Adaptive triggers** (DualSense trigger resistance): no web API sets
  trigger force. Skip. Use rumble where available, plus sound and visuals.
- **Motion matching** (picking the next pose from a large mocap database each
  frame): too heavy in data and CPU for a web download. Use a 1D/2D blend of
  idle, walk and run clips with eased weights (`action-3d`).
