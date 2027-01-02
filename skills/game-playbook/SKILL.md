---
name: game-playbook
description: "Build a game end to end from a one-line idea, plus the craft checklist that separates a tech demo from something fun. Use when starting a game, or when a build runs but still feels like a demo."
---

# Make a great game

For custom 3D game assets, follow the `blender` skill from a private scene through visual checks and GLB export.

The platform promise is "studio-grade games from a prompt." The gap between a
tech demo and that is two things: **the right build order** and **craft**. This
skill is the playbook. The engine/asset/deploy skills own the pieces; this owns
how they fit together and how to make the result _fun_.

## The recipe (a complete game from "make a <genre> game")

0. **Choose the tools available here.** Use connected Vibedgames tools for
   generation, asset processing, hosted checks and authorized publishing.
   CLI examples below show shell equivalents. See `vg-setup` for connection
   or local setup. Sign in when a task requires it. Local play and hand-made
   art can proceed without an account.
1. **Start with one playable interaction.** If the project has a
   `design/GDD.md`, build its milestones in order and open the skills each one
   names; this recipe fills what it leaves open. Keep an existing project's engine
   and conventions. In a new local project use `vg new <slug> --engine phaser`
   for 2D or `--engine threejs` for 3D. With only hosted tools, build a
   self-contained web game with a root `index.html` and relative asset paths.
   Test the loop early with temporary shapes if needed: moving should be fun
   in one empty room before any level or art exists. Replace the starter
   rectangle or cube and demo controls as you finish the first interaction.
   For standalone HTML, put `<meta charset="utf-8">` first in the head,
   declare a device-width viewport and size the game root explicitly.
   For full-screen games start with `html, body { margin: 0; width: 100%; height: 100%; }`.
   Fixed canvases do not give the body height. A sky gradient painted on
   a zero-height body disappears, even when the canvas fills the window.
   Check the longest prompt and its symbols against the actual rendered
   backdrop on both devices. See `game-ui` for overlay checks.

   **Set the quality target by default.** For finished games, lock 4–8
   gameplay screenshots from leading shipped games in the target genre and
   medium before art starts. Use `game-review` → `references/visual-bar.md`.
   Prove one complete interaction before expanding to more modes. Make no
   final art until the core action holds up in plain shapes: art for an idea
   that changes is thrown away. An explicit rough prototype can defer review
   until the production pass.

   **Pull references for the core moments.** Name the two or three moments
   the game lives on (the hit, the landing, the boss's big attack) and run
   `vg references search "…"` for each: prefabs are code to copy in and
   restyle, models are characters to load, captures show the look and timing
   to match. `vfx` and `game-feel` say how to
   use each.

   **Wire the test seam with the first interaction, not at the end.**
   Publish `__GAME_DIAGNOSTICS__` and `__GAME_TEST_HOOKS__`, and give every
   place that takes more than a few seconds to reach a named `setState`
   (the boss, the landing, the last wave), so you can reproduce a report,
   inspect state beside a screenshot, change code and rerun the same check
   without the person replaying it for you. Contract: `playtest` →
   `references/diagnostics-contract.md`.

   **For a 3D game, plan the big picture first.** Read
   [`references/aaa-techniques.md`](references/aaa-techniques.md): what the
   strongest shots share, eleven techniques and the skill that has each.

2. **Choose the art workflow per layer.** Respect the requested style and
   supplied assets. Use the visual bar for build order.

   **Plan three views before detailing the scene.** Sketch the opening,
   first action and completed world side by side for both aspect ratios.
   Identify the landmark that frames the action, what occupies the extra
   space on each device, and which physical change shows progress with
   every label covered. Reserve clear space around the subject and touch
   targets. Check these views again after drawing the HUD.
   - **Wide screens.** Give the newly visible sides a purpose. Reveal a
     second depth plane, local activity or a view through the setting.
     Vary repeated structures by use, wear, light and silhouette. Keep
     the highest contrast at the next interaction.
   - **Tall screens.** Recompose in depth. Bring a near surface into
     view, tier related objects or adjust the camera pitch. Keep faces,
     contact points and prompts readable at phone size.
   - **Payoff.** Make the last success visibly different from another
     incremental step. Change the subject's pose or the arrangement of
     the scene and let that change persist after effects fade. Test text
     contrast against the brightest frame behind it.

   **2D (Phaser)**

   Keep the chosen engine even for a one-file build. Use a Phaser Scene
   for input, time and rendering. Canvas paths can supply textures inside
   it. Respect a requested engine or an existing project's renderer.

   Before drawing, name the player's verb, what changes in the world and
   what can interrupt it. Pick the relevant animation pattern below. Show
   the action at the object before changing its label or removing it.

   - **Simultaneous actors or stations.** Use `gameplay-animation` for
     independent timelines and for handoffs. Let the
     recipient react before replacing it. Other actors keep moving.
   - **Continuous movement.** Use `gameplay-animation` for steering,
     banking and delayed follow-through. Show a lasting world change when
     an objective is completed, such as an opened route or a new follower.
   - **Controls and results.** Use `game-ui`. Compose
     a phone and a wide layout. Avoid centering a shrunken board in empty
     gutters. Extend the setting and reposition controls around play.

   Choose art independently of those behaviors.

   - **Vector or illustrated characters.** Start with `vector-art`. Separate
     moving parts, rig them and time anticipation, contact,
     recovery and misses with `gameplay-animation`. Use `game-ui`
     for controls, rewards and replay. Finished code-drawn art can ship.
   - **Hybrid scenes.** Pair a painted setting from `generate` with an
     articulated hero. Match the scene's light, contact shadows and palette.
     Frame the play area for phone and desktop. Keep the hero, targets and
     controls independent of the backdrop.
   - **Opening and payoff.** Inspect the first phone and desktop frames
     with `vector-art`. Keep the first intended subject in view. A guide
     should never cover it. Stage the result in the world before displaying
     replay. For example, let companions gather around the player or let a
     once-empty room show the work completed. A changed label alone fails.
   - **Sprite animation.** Use `spritesheets` for frame animation.
     For pixel art, set the internal resolution and palette in `pixel-art-direction`
     first, then work in this order:

     - hero character still (`pixel-art` Recipe 1) → its animations as pose
       boards (`spritesheets`: one board per action, sliced and packed
       into `spritesheet.png` + JSON with the exact frame size).
     - enemies / pickups / projectiles, the same way.
     - **impact + ability VFX on PURE BLACK** (slash arcs, explosions, muzzle
       flashes) — render them with `BlendModes.ADD` so black is free transparency,
       no alpha pass needed. A generated video, sliced into a frame strip, makes
       great fire/explosion (see `pixel-art` Recipe 5).
     - ground/tiles or a parallax/arena backdrop.
       Replace temporary art before shipping.

   **3D (`--engine threejs`).** Start with the staging checks in `threejs`.
   For a code-drawn world, build a recognizable silhouette, then add local
   material detail and contact shadows. Compose the camera and overlays
   together. Reserve the largest clear area for the action and keep the
   changing parts visible at phone size. Give every interaction a distinct
   physical response that persists when the prompt changes.

   For imported assets, choose the workflow by what needs to move.
   - hero characters and organic shapes, rigged and animated or not →
     `ai-models`'s `references/3d.md` (one path: mesh, then rig + clips).
   - hero props that must **hinge, open, detach, or break** (chests, doors,
     levers) → `image-to-threejs`: a procedural factory with a pivot/socket
     rig, built from one generated reference image.
   - loading, normalizing, and placing any of it → the `threejs` skill's
     `references/generated-assets.md`.
   - repeated set dressing → primitives/instances or a kit GLB, never a
     fresh generation per copy.

   **Sound (both engines)** — `vg generate sound|music|speech`, then
   `vg asset audio-master` on every take so each family plays at one level
   (see `audio`).

   **The chain.** Each step's output URL feeds the next; chaining and polling:
   `generate`. `vg asset` recipes run here when they can, else hosted; a
   hosted run that returns a `job_id` is followed with `job status`. The
   routes:
   - 2D still sprite or prop: `generate image --background transparent` (or
     `generate remove-background`).
   - Articulated 2D character: draw the layered rig with `vector-art` and
     `gameplay-animation`. Use the sheet workflow only for frame-based parts.
   - Frame-animated 2D character: `asset sprite-prompt anchor` → `generate image`
     (the anchor) → `asset sprite-prompt pose-board` → `generate image` with
     the anchor as reference → `asset slice-spritesheet` → `load.spritesheet`
     with the frame size its JSON reports (`spritesheets`).
   - Emitted-light FX: `generate video` on black → `asset video-to-sheet`
     (`pixel-art` Recipe 5).
   - 3D character: `generate 3d` → `blender decimate` → `blender rig` (skeleton
     and clips, one file) → `asset optimize`.
   - 3D prop: `generate 3d` → `asset optimize` (`asset texture-compress` first
     when `asset inspect-model` shows heavy textures; `blender render` to look at it).
   - Sound: `generate sound|music|speech` → `asset audio-master`.

3. **Core loop.** For fixed boards and single-screen games, fit the stage
   to the viewport, keep tap targets stable and drive the rig from game
   state. For scrolling sprite games use the `phaser` shell with full-screen
   `Scale.RESIZE`, a **zoom-aware follow camera** (clamp the centre yourself —
   Phaser's `setBounds` reveals void), directional `applyAnim(dir, moving)`,
   Arcade physics for movement + `overlap` hit detection, `load.spritesheet`
   with the EXACT frame dims you normalized to.
4. **Craft pass** — the checklist below. This is what makes it great.
5. **Verify it's actually fun.** Run it (see `playtest`), play it —
   try the main action and each applicable outcome. For open-ended games,
   reach a milestone and check what the next interaction changes.
   Test the last required action and one extra input. If a goal ends the
   round, stop scoring exactly there. If it is a quota in an ongoing run,
   show that it was met and what further progress earns. For timed rounds,
   test expiry during an action. Test restart if available. For procedural scenes, test multiple
   seeds and check for page errors before judging the artwork.
   Verify the settled state after each input, including on a slow device.
   If a transition takes longer than intended, check for per-frame texture
   redraws and compare simulation time with elapsed time. Confirm that the
   next input reaches the intended state before declaring replay working.
   Tune the pace until the first interaction feels responsive.
   **Check the build against its plan once before the review.** Someone who
   built none of it measures each number, promise and Proof of the design
   document in the running game: load time, time to react, whether the
   recorded inputs of a win still win on a retry and on other levels,
   minutes until nothing is new, what skill earns. Most of what reviewers
   turn down was right in the plan and missed in the build.
   For finished games, use `game-review` for one review cycle including the
   visual critic. Fix blockers and major findings, then verify the new build.
6. **Ship when requested.** Follow `ship-ready` and `deploy` for the reviewed
   build. In a Zero run, hand off to the assigned shipper. For local work
   report what was played and any outstanding hosted checks. Check phone
   controls before sharing a game players will open on mobile.

## Libraries a game installs

Install one when the game needs it, not before. Each works with any engine, and its skill has the setup code.

| Need                                          | Install                                 | Skill           |
| --------------------------------------------- | --------------------------------------- | --------------- |
| People play together online                   | `npm install @vibedgames/multiplayer`   | `multiplayer`   |
| Touch controls or a controller                | `npm install @vibedgames/gamepad`       | `gamepad`       |
| Playtests that read real state                | `npm install @vibedgames/playtest`      | `playtest`      |
| A page to inspect characters' animation clips | `npm install @vibedgames/animation-lab` | `animation-lab` |

They expect a bundler such as Vite. Without one, set the playtest globals by hand and write touch input directly.

## The craft checklist

Match feedback to the action. For a sorting puzzle, show the piece travel,
settle and change the board. For a pet, stage anticipation and a reaction
that depends on the choice. For action games, select from these techniques.

- **Screen shake** from one trauma value, not stacked `camera.shake()` calls;
  the offset is `maxOffset × trauma²` from smooth noise (numbers: `game-feel`
  → Camera).
- **Hitstop** on meaningful hits — freeze attacker and victim so blows land.
  Rendering keeps running; only the frozen bodies stop (numbers: `game-feel`
  → Impact).
- **What is hit answers as much as what hits it**: it recoils, rocks or
  breaks, whatever is tied to it or stands on it moves too, and how well the
  player aimed or timed it shows in how far.
- **Knockback**: shove the target away from the source on hit
  (`body.setVelocity(cos*K, sin*K)`), and suspend AI steering briefly so the
  knockback reads (numbers: `game-feel` → Impact).
- **Particles** on hit/kill/pickup — a soft additive burst:
  ```ts
  const e = this.add.particles(x, y, "spark", {
    speed: { min: 50, max: 220 },
    lifespan: { min: 240, max: 520 },
    scale: { start: 1, end: 0 },
    alpha: { start: 1, end: 0 },
    tint,
    blendMode: Phaser.BlendModes.ADD,
    emitting: false,
  });
  e.explode(14);
  this.time.delayedCall(650, () => e.destroy());
  ```
  (Generate a soft white dot texture procedurally in the preloader.)
- **Hit flash**: `sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL)`
  (Phaser 4 — `setTintFill` is gone; numbers: `game-feel` → Impact).
- **Squash & stretch / pop-in**: spawn enemies/pickups with a `Back.Out` scale
  tween from ~0.4; a brief non-uniform scale on attack/land sells weight.
- **Ability VFX**: the additive-on-black slash/explosion sprite, swung via a
  `scale↑ + alpha→0` tween in the facing direction.
- **Screen flash** on player damage: set
  `this.cameras.main.flashEffect.alpha = 0.3` before each
  `this.cameras.main.flash(duration, r, g, b)` (the flash starts at that alpha
  and fades it to 0, so set it every time; numbers: `game-feel` → Impact →
  Screen flash).
- **Camera**: follow the player (zoom-aware clamp) and zoom in enough that the
  hero and enemies read BIG — a too-wide camera makes everything feel small and
  floaty. Show ~9–12 character-heights tall.
- **Easing everywhere**: tween with `Sine/Quad/Back/Cubic`, never linear pops.
- **Feedback layering**: each of these events answers on the same frame in
  visuals, motion and sound where applicable; one channel alone reads as broken.
- **Sound** (unless intentionally silent): use authored or generated SFX/music — a hit thwack, a death pop, a loop — and play on the same events,
  through one master chain with buses (`audio`). Sound is most of the
  distance between a prototype and a game.
- **Readable HUD**: monospace/tabular numbers, hearts for HP, a clear
  win/lose banner. Surface connection state for multiplayer.

## Anti-patterns

What makes a game feel cheap:

- Shipping demo controls, text or temporary shapes.
- Movement with **no feedback** — no shake, no particles, no knockback, no
  flash. Functionally correct, feels dead.
- A **fixed tiny canvas** or a too-wide camera — the action feels small. Go
  full-screen with a tight follow camera.
- Loading AI sprite sheets **without exact frame dims** (jitter/garbage frames)
  — load the frame size `asset slice-spritesheet` reports
  (`spritesheets`, `asset-pipeline`).
- Linear tweens and instant state changes — no anticipation or follow-through.
- Judging "done" from a static screenshot. **Play it in motion** before shipping.
- Grading your own art. The builder can't judge its own frames — "close
  enough" and "fine for a browser game" are tells. Use a fresh critic against
  real refs (`game-review` → `references/critic-loop.md`).
- Putting a franchise name or "in the style of <game>" in a generation prompt,
  or feeding a reference screenshot in as an image input. Describe the look;
  refs are for review only.

## Watch a first-time player

Have someone new attempt a round or milestone without hints from
the builder. Record where they hesitated, how they recognized the result
and whether they could start again. Report any missing playtest evidence.

## Related skills

This playbook is the index; when a step needs real depth, load the module:

- `ask-me` — the idea is fuzzy; interview the user into a build-ready spec.
- `game-design-doc` — the person wants the whole game on paper first: a design
  document with milestones, each naming the skills it needs.
- `game-feel` — tuning numbers for input forgiveness, movement, hitstop,
  trauma shake, audio feel, and the steps for improving an existing game. The craft checklist above is the summary; that's
  the reference.
- `sprite-animation` — sprite animation craft: frame budgets, attack timing, cancel
  windows, smears, silhouette readability.
- `vfx` — particle recipes (explosions, sparks, trails, weather), color
  rules, mobile performance budgets.
- `level-design` — level/wave/arena structure: kishōtenketsu beats, weenies,
  experiential density, wave grammar, difficulty sawtooth.
- `onboarding` — the first 30 seconds, teaching without tutorials, difficulty
  curves, failure/retry loops, assist modes.
- `game-balance` — loops, economies, cost curves, loot tables, prestige math,
  dominant-strategy audits, fair fights.
- `game-design-review` — structured critique when the game exists but isn't fun;
  severity-ranked findings mapped to the modules above.
- `finish-it` — the project is sprawling or stalled; cut to a shippable core
  and ship it.
- `audio` — the mix: one master chain, buses, voice limits, take pools,
  loudness per family, generated banks, QA without ears.
- `art-direction` — 3D art direction: reference as pass/fail statements, tone curve,
  fog and horizon, grade, honest materials, lighting characters can read in, and the
  steps for improving an existing game's graphics in its own style.
- `art-style` — which visual styles there are and how to make a game look like
  each: realistic, cel, low-poly, comic, woodblock print, pixelated, neon, 1-bit, PS1. One
  file per style, with code for three.js and Phaser. Choose before the first asset.
- `pixel-art-direction` — pixel-art direction: internal resolution, clusters,
  value planes, one shared palette, parallax depth, light that stays on its
  layer, measured bars.
- `3d-action` — enemies and bosses, first-person weapons, collision that
  matches the picture, rigs and locomotion, the scene audit.
- `ship-ready` — frame-time tails, cold loads, real phones, zero crashes,
  accessibility. The release gate.
- `production` — long builds and many agents: the ask register, rounds that
  end in a deployed build, streams that own their paths.
- `game-review` — the adversarial gate before shipping: fresh reviewer
  agents break it, play it cold and judge feel, look, sound and release.
- `trailers` — make the game filmable, then plan, capture, cut and gate a
  trailer or montage.

The bar, the captures and the critic loop live in `game-review`'s
references (`visual-bar.md`, `critic-loop.md`, `quality-bar.md`).
