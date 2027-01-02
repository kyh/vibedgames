---
name: game-feel
description: "Tune how a game feels — input forgiveness (coyote time, input buffering), movement curves, hitstop, screen shake, squash and stretch, body weight (anticipation, kinetic chain, weight shift, overlapping action, spacing), camera, stick curves and aim assist, audio feel — with concrete numbers. Use for a jump, dash or hit, when a character moves light, floaty, stiff or like a puppet, or to find what an existing game that feels off is missing."
---

# Tune game feel

Game feel = real-time control + simulated space + polish (Swink). The polish
(studios call it **juice**) amplifies the simulation but never lies about it: if the screen shakes,
something must have hit. Small tweaks compound — Vlambeer's flat shooter
becomes Nuclear Throne via ~30 individually-invisible tricks. Apply them in
passes, then **play it**: feel is tuned in motion, never designed on paper.

The bold names below are the terms a studio uses. Use them, with their
numbers, in code, tuning panels and punch items: "coyote time 100 ms", not
"a bit of leeway".

All frame counts assume 60fps — which means **physics must be
delta-time-based**. Per-frame integration (`x += vx`) runs 2× fast on a 120Hz
display; this is the single most common feel bug in browser games. Multiply
all motion by `dt`, and convert the frame windows below to ms when your loop
isn't fixed-step.

- **Never derive a bounce/return angle from penetration depth** at the
  detection frame (`atan2(ball.y − paddle.y, …)`): depth ∈ (band − v·dt, band]
  is integration noise, so the same hit returns steep at 144 Hz and shallow at
  30 Hz. Use the tangential offset only (x-offset across the face → linear
  angle curve), or back-project to the band-entry point first.

Building a jump, dash, wall move, grid mover, falling-block, fighting or melee
control? Read [references/movement-recipes.md](references/movement-recipes.md)
first: jump physics derived from height and time, and each genre's input rules.

Animating a body, or fixing one that looks light, floaty or like a puppet? Read
[references/body-weight.md](references/body-weight.md): the five causes, their
numbers, and code that writes a swing and measures one.

**Compare with a real moment, not a memory of one.**
`vg references search "boss slam" --kind capture` finds recordings of games, and
`vg references get <id>` opens one with its key moment cut into frames
labelled in milliseconds (over MCP: `references_search`, `references_get`).
Read off how long the freeze holds, when the flash ends and when dust starts,
set yours to match, then record your game and put its frames beside the capture's.

## Input forgiveness (the invisible half of "tight controls")

Fudge everything slightly in the player's favor — players read forgiveness as
their own skill (Celeste).

- **Input buffering 4–10 frames** (**jump buffering** when it's the jump): a
  jump/attack pressed slightly early fires on the first legal frame. Celeste ~4, Smash 10. Start at 5 for precise games,
  8–10 for forgiving ones, up to 250 ms for slow weapons. Keep one slot with
  a `bufferedAt` timestamp: the newest press replaces the old, and it fires once,
  on the first legal frame inside its window: landing for a jump, the current
  move's cancel window for an attack or dash. Clear it on death, pause and cutscenes, or the
  character acts by itself afterwards. A jump whose button is already up when
  it fires gets the short-hop cut at once.
- **Coyote time 5–8 frames**: jump still works after walking off a ledge
  (Celeste ~5–6). Track `lastGroundedAt`; only the floor refills it, never a
  wall or ceiling. Cancel it the instant a jump starts, or players get a free
  double jump.
- **Corner correction**: a jump that clips a ceiling corner by a few px gets
  nudged sideways; a dash that clips a ledge pops up onto it. Celeste's
  wall-jump reaches ~2px off the wall at 320×180 — scale to your resolution.
- **Ledge forgiveness**: a jump that arrives just short of a ledge top pops
  onto it instead of bonking — snap up when the feet are within ~25% of body
  height below the edge and moving toward it.
- **Never demand frame-perfection.** Any 1-frame window gets widened.
- **Player hurtbox smaller than the sprite** (Silksong, bullet hells): damage
  collision ~70–85% of the visual body. Near-misses that look like grazes
  should be grazes. Attack/interaction hitboxes go the other way — generous;
  pickups 130–200% of the sprite. Weak points and enemy attacks match what is
  drawn, or hits look false.
- **Invincibility after a hit** (mercy frames): 0.5–1.5 s, shown by a blink or
  tint, with movement still free. Decide whether players may use it to run
  through hazards; if not, keep it short.
- **Every press gets an answer**: an action that isn't possible (empty gun,
  cooldown, no mana) plays a quiet refusal within 100 ms, a click or a shake
  of its icon, limited so mashing isn't noise.
- **Touch: enlarge hitboxes, not visuals** — tappable region > sprite.
- Respond to core verbs within ~100ms total (Swink's correction cycle);
  never add startup delay to movement inputs.
- **Continuous/tracking inputs** (pointer, analog stick, webcam/hand): the
  forgiveness knob is smoothing-vs-latency. Lerp the controlled object toward
  the input (factor ~0.1–0.3 per 60fps frame) to kill jitter, but keep total
  lag under the ~100ms cycle; add a small dead zone, and fudge the
  _interaction_ hitboxes (paddle/catch zones) larger than the visuals.

## Movement curves

- **Acceleration and deceleration curves**: reach max run speed in ~6
  frames, stop in ~3 (Celeste). Stopping faster than starting reads
  "responsive"; the reverse reads "slippery". Reversing input skids at 2–3×
  the stop rate.
- **Air control**: 50–90% of ground acceleration in the air (high for
  platformers, ~30–50% when committing to a jump is the design).
- **Variable jump height**: releasing jump early cuts upward velocity
  (`vy *= 0.4–0.5` on release while rising).
- **Apex hang (gravity modulation)**: while jump is held, halve gravity near
  the arc's peak (Celeste) — gives air control where players need it.
- **Fast fall**: heavier gravity on descent (1.5–2× rising) + a fall-speed
  cap; holding down adds ×1.5 and raises the cap. Symmetric arcs feel floaty.
- **Momentum preservation**: inherit a moving platform's velocity on leaving
  it, and keep horizontal speed 4–6 frames through a landing before ground
  friction applies.
- Phaser: implement as manual velocity writes in `update()` — Arcade `drag`
  alone can't express asymmetric accel or apex gravity.
- **Personality is a palette, not one recipe**: the numbers above tune
  "responsive", but a kit reads best through contrast — a tight, heavy base
  moveset plus ONE deliberately loose, momentum-carrying ability (a fling, a
  grapple, a slide) produces more joy than uniform tightness. Tune the outlier
  for arc and carry, not control.

## Movement depth & expression

More depth never means more buttons. Three ways a move can be triggered:

- **Button moves** — few, foundational (jump, dash, attack).
- **Context moves** — the same button does something new given environment
  state: wall touch → wall jump, airborne over a bounce surface → bounce,
  moving on landing → slide. This is where depth is cheapest.
- **Sequence moves** — input chains: jump at the end of a grapple → fling,
  dash into a roll → extended roll. Reward timing, don't require it.

Working method:

- **Audit dead moments**: anywhere the player is locked out of decisions
  (mid-grapple, mid-dash, mid-knockback), ask "what context or sequence could
  give them an option here?" Each option multiplies expression.
- **Directional choices follow facing** — fling/bounce direction = the way
  you face. Doubles as leniency: no separate aim input to fumble.
- **Consistency beats physics**: the same fling should work off floor,
  wall, and ceiling. Cross-move consistency is what lets players compose
  moves you never planned.
- **Emergent chains appearing uninvited** (roll → corner-fling → wall-bounce
  you never designed) are the success signal — keep them, build levels
  around them.
- **Playtest-kill confusing moves** even if you love them; keep a powerful
  move balanced by shrinking its effective range/window, not by weakening
  its feel.

## Impact

- **Hitstop**: freeze attacker AND victim 2–5 frames on light hits, 6–12 on
  kills, hard cap ~20–30 (Smash ≈ `damage × 0.65 + 6` frames). Scale with
  importance; weapons that hit many times a second get 1–2 or none.
  Pause tweens/anims for the parties, not the whole world, when
  multiple fights overlap. In non-Phaser loops (rAF/`useFrame`), implement as
  a freeze timer that skips integration for the frozen entities while
  rendering continues.
- **Hit window ≠ animation length.** Keep the hit early (~100ms into the
  cycle) for responsiveness and let the swing _read_ slow; never tie the hit
  to a "make it look slower" multiplier. Pin the hit to the measured contact
  frame, compress windup, hold follow-through. Derive damage from duration
  (`dmg = round(dur × k)`) so slow kits hit harder and the DPS band stays
  level.
- **Knockback both ways**: victim recoils from hits; shooter kicks back 1–2px
  on fire. Suspend AI steering ~150ms so the shove reads. Recoil never pushes
  the player off a ledge unless that is the point.
- **Impact frame**: the contact frame drawn louder than the rest (white or
  inverted silhouette, smear, burst sprite) and held through the hitstop.
- **Hit flash**: solid white tint 1–3 frames.
- **Screen flash**: a full-screen colour overlay at peak alpha ≤ 0.3, fading
  out over 80–150 ms, for player damage, near-misses and milestones, not
  every hit. Never more than 3 per second (`ship-ready` →
  `references/accessibility.md` § Motion and flashes).
- **Particles at every contact** (muzzle, impact, dust on land), lifetimes
  0.2–0.5s.
- **Permanence**: corpses, craters, shell casings stay (Nijman's
  highest-leverage trick). Stamp into a texture or cheap static images, not
  live bodies.
- **Bigger projectiles, lower accuracy, higher fire rate** — perfect accuracy
  reads sterile. Enemy shots use a colour the player's never do.
- **Slow motion on the decisive moment** (final kill, perfect dodge, last
  goal): time scale 0.2–0.4 for 0.3–0.8 s, eased back, with the sound pitched
  down. Rare, or it wears out. Not in shared multiplayer time.
- **Feedback layering**: every important event answers on the same frame in
  ≥3 channels — sound, a visual (flash, particles, impact frame) and motion
  (shake, knockback, squash) — plus haptics where available. Rank the events
  first: minor ones get one channel. If everything is loud, nothing is.
- **Haptics / rumble**: `gamepad.vibrationActuator?.playEffect("dual-rumble",
  { duration: 60–120, strongMagnitude, weakMagnitude })` (Chromium, not
  Baseline: feature-detect) and `navigator.vibrate(10–30)` on Android (none on
  iOS). Behind a setting, never the only channel. DualSense adaptive triggers
  have no web API: don't promise them.
- **Weight / heft** is all of these at once: slower acceleration,
  anticipation, longer hitstop, a lower sound, a camera kick, a longer
  recovery. Tune them together, never mass alone. In the body itself it is the
  order of movement: `references/body-weight.md`.
- **Telegraphing**: an attack the player should dodge winds up ≥300–500 ms
  (reaction ≈250 ms) with pose, sound and colour (`level-design`,
  `3d-action`).

## Animation principles (Disney, applied)

- **Squash & stretch, volume conserved**: land squash Y 0.7–0.8 with X
  widened to match (X = 1/Y in 2D, about 1.25–1.4; X and Z = 1/√Y in 3D);
  jump stretch Y 1.1–1.25, narrowed the same way. Stretch along velocity at
  speed; squash on impact. Recover over 100–200 ms ease-out.
- **Anticipation on big actions only**: a wind-up before a boss leap or
  charged shot — ≥300–500 ms when the player must react to it
  (Telegraphing), 2–6 frames on the player's own charged moves. Never on
  core movement — that's input lag.
- **Overshoot and settle**: `Back.easeOut`/`Elastic.easeOut` on everything
  that appears or changes; stagger group entrances 20–50ms apart.
- **Nothing pops**: scale-in on spawn, shrink-and-fade on death.
- **Pickups fly to the player**: inside 1.5–3 body widths they accelerate in
  and arrive within 0.3 s with a small burst and a note (rising on a streak:
  `audio`). Leave out items the player might want to avoid.

## Camera

A follow camera that copies every tiny move (a step back and forth, a hop
in place, landing bounce) makes people dizzy. The camera moves for the
player's intent, not their jitter.

- **Camera window (dead zone)**: the camera holds still while the target is
  inside a box around the frame's centre, and when the target crosses an
  edge it moves only by the overshoot, damped, never snapping back to
  centre. Box ~10–20% of the view's width and ~15–25% of its height for a
  side-scroller; a circle ~5–10% of the view for top-down. Phaser:
  `cameras.main.setDeadzone(w, h)` with `startFollow(player, true, 0.1, 0.1)`.
- **Platform snapping (vertical)**: the camera's height ignores jumps. It
  re-targets only when the player lands on ground at a new height, easing
  there over 0.2–0.4 s. Exception: once the player falls below or climbs
  above the window, follow at once so a fall is never off-screen.
- **Camera damping + camera lead (look-ahead)**: damped follow, led 10–25% of
  the screen toward the facing/aim direction: shift the window itself toward
  the facing side, so the lead survives the dead zone. Ease the lead across
  ~0.5 s when facing flips, or a turnaround whips the view. Phaser: manual
  lead offset (`setFollowOffset`).
- **Frame the threat**: when an enemy matters, aim the camera at the weighted
  middle of player and enemies (player ≥ 60%) and zoom out to fit, with a
  limit so the player never gets tiny.
- **Camera zones**: areas in the level set bounds, zoom and offset, blended
  over 0.4–0.8 s and never during a hard jump.
- **Reveal shots**: on entering a space, ease to the point of interest, hold,
  return: 1.5–3 s, skippable, once and never on a retry. An entrance that
  frames the view by itself is better.
- **Check it on a recording**: tap left-right in place and hop in place for
  five seconds. A tuned camera doesn't move; a locked camera shakes with
  every input. Show it as a side-by-side A/B of locked against tuned.
- First-person and mouse-look cameras get none of this: there the view is the
  mouse (below).
- **Screen shake / trauma** (Eiserloh): events add 0.2–0.5 to a 0–1 trauma
  value; decay to 0 over 0.5–1s; offset = maxOffset × trauma², sampled from
  smooth noise per axis. Add rotational shake (max ~5–10°) — cheapest way to
  make 2D shake feel violent. Maxima ~5–10% of screen size. Trauma stacks
  naturally where fixed-magnitude `camera.shake()` calls fight each other.
- **Directional camera kick**: punch a few px opposite the shot / into the
  hit, ease back. Distinct from omni shake.
- **Keep shakes short** (<0.5s). Offer reduce-motion for sustained shakers.

## Audio feel

- **Every interaction sounds** — fire, hit, kill, land, pickup, UI. Audio is
  half of juice and the cheapest half.
- **Randomize pitch ±5–15%** per play: `sound.play({ rate: 0.9 + Math.random() * 0.2 })`.
- **Lower pitch = heavier.** Fatten kills/explosions with a bass layer; put a
  distinct confirm sound on kills above the routine hit sound.
- **Duck or sting music** on death/level-clear; silence after noise is itself
  an effect.
- Browser: unlock audio on first gesture; pool instances to avoid GC hitches.
- **Web Audio double-stop throws**: a source with `stop(t)` scheduled at
  creation throws on a second `stop()` — a forced release only `disconnect()`s.
- **Face/pose-only players never fire the unlock gesture.** Show a sound-hint
  pill while the context is locked; silence reads as a broken game.

## Sticks, sensitivity and aim assist

- **Input dead zones**: radial inner 0.1–0.2, rescaled so output starts at 0
  at the dead-zone edge; outer ~0.95 so full tilt is reachable
  (`PhysicalGamepad` inner `stickDeadZone` defaults to 0.15 and is rescaled;
  it has no outer zone — clamp `magnitude / 0.95` yourself if needed).
- **Response curves**: aim magnitude^1.5–2.5 for fine control near centre;
  movement stays linear.
- **Turn rate / sensitivity curves**: stick look 180–360 °/s at full tilt,
  optional ramp to ~1.5× after 0.3–0.5 s held. Mouse look is never
  accelerated by default.
- **Aim assist / magnetism** (stick and touch only, never mouse): slowdown
  cuts sensitivity 30–50% over a target; magnetism pulls within a ~3–5° cone
  only while the stick is already moving; a near miss may bend 1–3° onto the
  target. A setting turns it off. Off in PvP unless everyone has it.

## 3D cameras, held items and hits

For first- and third-person 3D games (with `3d-action` for weapons and
bodies):

- **The camera is the mouse.** The same mouse travel turns the same angle at
  any frame rate (apply `movementX × sensitivity`, never scaled by `dt`), and
  the picture is never more than one frame behind the input. Read pointer
  deltas right before render. Any lag or trail lives in the held item's
  sway, never in the camera.
- **A held item is still when the player is still**, and moves only for a
  cause the player made (sway on look, bob on walk, kick on fire).
- **Springs settle at any frame rate.** Use exponential smoothing
  (`x += (target - x) * (1 - Math.exp(-k * dt))`) or a critically damped
  spring, never `x += (target - x) * 0.1` per frame, and never a hard clamp.
  The same spring lands in the same place at 30, 60 and 144 Hz.
- **Recoil returns to where the player aimed**, not to where recoil left the
  view. The shot goes where the unshaken view points; shake and bob are
  visual only.
- **Hit feedback on the frame the hit resolves**, and only for scored damage:
  marker, confirm sound, enemy flinch and sparks together. Hits, criticals
  and kills each get their own marker; a stronger confirm replaces a weaker
  one.
- **Getting hit is readable on the next frame**: how hard and from where (a
  directional edge marker), with the screen centre kept clear.
- **One time scale.** Hitstop and slow motion are measured in game time and
  every timer reads that scale; effects keep moving through a hitstop;
  menus and input run on wall time.
- **Effects near the lens are capped.** No muzzle flash, explosion or
  particle covers more than a small share of the frame or whites it out,
  however close it happens.
- **Speed through the lens**: sprint and slide widen FOV by 5–10°, easing back
  faster than it widened. Head bob follows distance travelled, not time.
- **Killcams replay what happened**: the killer's real weapon, moves and
  sounds at normal speed, slowing only around the deciding shot of a final
  killcam.
- **Judge motion on video**, recorded frame by frame and watched at quarter
  speed, then at full speed. Stills cannot show jitter.

## Improving the feel of an existing game

1. Read the input, movement, camera and damage code. Write the feeling the
   game wants in one sentence; skip any pattern that fights it (shake and
   flash ruin a quiet or frightening game).
2. Go through every bold rule here, and in `references/movement-recipes.md`
   for the genre. Mark each **present**, **partial**, **missing** or **not
   suitable**, with file and line.
3. Count how often each action happens per minute. Pick the five changes that
   help the most frequent actions, in this order: response, forgiveness,
   movement, then effects. Effects never hide a slow response.
4. Build one at a time, each behind its own on/off switch, with every number
   in one tuning file and its unit in the name (`coyoteTimeMs`).
5. Test each window just inside, just outside, after death, after a pause and
   with the button already released, at 30, 60 and 144 fps.
6. Tell the person what to try with their hands, and which number to change if
   it feels wrong. Flip each switch in play and keep what they miss.

## Tuning session

Numbers above are starting points, not answers. Wire the 5–6 feel constants
(accel frames, buffer, coyote, hitstop, shake trauma) to a debug panel or
query params, play 2 minutes, adjust one, repeat. Double or halve a value
first; tiny changes teach nothing. Add 25% speed, single step, and an overlay
of hitboxes, input times and the grounded state, all behind the dev flag. If
you can't decide between two values, the larger forgiveness / smaller effect
is usually right. When a target feel exists (e.g. "like Celeste", "like
Downwell"), run the reference game side-by-side and A/B the same maneuver —
match cadence and stop distances by eye and SFX timing by ear; memory of feel
is unreliable.

## Related skills

- `game-playbook`: build order + basic craft pass.
- `phaser`: engine APIs.
- `onboarding`: difficulty feel.
- `game-design-review`: is it fun at all.
