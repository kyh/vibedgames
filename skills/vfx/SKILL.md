---
name: vfx
description: "Build real-time effects in-engine, 2D (Phaser) or 3D (three.js) — explosions, hit sparks, trails, smoke, pickups, shockwaves, spells, shields, lightning, weather — with timing, readability rules and mobile budgets. Use when hits, pickups or places feel flat, or an effect is hard to read or slow."
---

# Make visual effects

Effects spell out the mechanics first: before pretty, decide what the player
must learn (hit confirmed? danger radius?). Then the timing model:
**anticipation → overload → processing** — brief windup, violent fast core,
slow lingering decay. Fast in, slow out: peak size in the first ~20% of an
effect's life, the rest is decay.

Three more laws: **scale of importance** — a basic attack must never outshine
an ultimate; **if it feels long, it's way too long**: effects live in a busy
scene, default shorter than feels right alone; and **replace, don't layer** —
a weak effect gets removed or replaced, never a new one stacked beside it.
Stacking compounds draw calls, noise and maintenance, and reads muddier, not
richer.

## Before adding an effect

- **Fix the bodies first.** An effect dresses a hit, it does not make one: the
  wind-up, the freeze and what the target's body does come before particles.
  Open a capture of the same moment (`vg references search "…" --kind capture`),
  match those, then add effects around the contact point without hiding it.
- **Look in the references library before writing one.**
  `vg references search "heavy sword hit" --kind prefab --engine three` (or `phaser`) finds finished
  effects for three.js and Phaser. A prefab here is source code, not a Unity
  object: `vg references get <id>` copies it into `src/prefabs/` (over MCP: `references_search`,
  `references_get`). Look at its frames first. Then fit its colour, size and
  duration to this game: shipped at its defaults it reads as borrowed. Build
  from the recipes below when nothing there is close.
- **Audit the fx dir first** and ask "what does this replace?" — the answer
  is rarely "nothing".
- **Style every surface**, not just the headline one: if streets get a
  treatment, grass, sand and water get theirs.
- **Generated spell/ability boards**: `pixel-art` Recipe 6 — 12-frame 4×3
  board → 128px strip; energy on black, matter on chroma.
- **3D (three.js)**: [references/threejs.md](references/threejs.md) — five
  beats, a shape family per effect instead of spinning rings, soft particles
  from a depth prepass, NaN-safe shaders under bloom, camera-facing strips
  and lightning, one screen-space shockwave pass, budgets and tiers. Helpers
  in `threejs/modules/vfx.md`; weapon trails in
  `threejs/references/game-patterns.md` → "Weapon trails". The recipe book
  below is Phaser-flavoured; its numbers carry over.

## Anatomy of an explosion (layered)

Build as independent layers — flash → blast → fire → smoke — each with its
own timing. Medium explosion ≈ 600–900ms total:

1. **Contrast dip** (~1 frame, optional): a dark flicker right before the
   flash multiplies perceived brightness.
2. **White flash** (50–80ms): near-white core at almost-max radius
   immediately. Hitstop and screen shake land here (see `game-feel`).
3. **Sharp blast** (100–200ms): hot angular core — sharp shapes for energy,
   no noise. Debris and sparks launch at max speed now.
4. **Fire fade** (~25% of total): shrink and cool white→yellow→orange→red.
5. **Smoke + afterglow** (~40%): smoke rises and fades slowly — it must
   outlive the fire ~2×. Leave a scorch mark (permanence — Vlambeer).

Minimum 4 frames for a readable sprite explosion. For barrages, chain small
explosions offset in time/position, never one long one.

## Recipe book

Base textures: a soft white dot, a 4–6px spark streak, a blurry smoke blob —
tint does the rest. Parameter ranges are tuned conventions; adjust to scale.
Phaser: create emitters once, fire with `explode(n, x, y)`.

- **Hit spark**: 6–12 particles, life 150–300ms, speed 150–400 radial (cone
  away from the surface), scale 1→0, ADD. Plus a 1-frame white flash sprite
  and the victim's tint flash.
- **Explosion**: 4 layers — flash sprite (scale 0.5→2 in 60ms, ADD); fire
  10–20 particles (life 300–500ms, speed 50–200, scale 0.8→0.1, tint
  white→orange→dark red, ADD); debris 5–10 chunky sprites (life 600–1000ms,
  speed 200–500, gravityY 600–900, rotation, NORMAL, leave a few on the
  ground); smoke 5–8 (life 800–1500ms, drift up 20–60, scale 0.5→1.5, alpha
  0.6→0, NORMAL, dark grey).
- **Dust puff** (land/dash): 4–8 particles, life 300–600ms, speed 30–100 out
  - up, scale 0.4→1, NORMAL, grey. Few coherent particles beat a noisy
    swarm — don't break the smoke's shape.
- **Muzzle flash**: star/cross sprite 1–2 frames (~30–60ms, ADD) + 3–5
  forward-cone sparks (life 100–200ms, speed 200–400) + a small smoke wisp.
  Camera kicks 1–2px opposite the shot.
- **Trail** (projectile/dash): emitter follows the object, frequency
  10–20ms, life 200–400ms, speed 0–20 (the object's motion spreads them),
  scale 0.6→0, tint white→orange→grey, ADD; add NORMAL smoke for heavy
  rockets. Each puff starts brightest and dims as it falls behind.
- **Pickup sparkle**: ambient 1 particle per 200–400ms, life 400–700ms,
  drift up 10–30, ADD, gold — or better, a 2–4 frame cross-glint sliding
  across the sprite every 1–2s. On collect: `explode(12)` + scale-pop tween
  (1→1.3→0) + rising "+1" text.
- **Heal/buff**: 8–12 soft motes over 600ms, life 700–1000ms, speedY −40 to
  −100, fade in-then-out, ADD, green/gold (rising = positive, falling/inward
  = negative — color conventions are free information). Expanding soft ring
  at the feet anchors it.
- **Level-up / big payoff**: the full arc — 300ms of particles converging
  inward (anticipation) → flash + ring + `explode(25)` (overload) → 800ms
  rising motes (processing). Pair with hitstop and a bass sting. The one
  effect allowed to run long.
- **Shockwave ring**: ring sprite, scale 0.2→2.5 over 300–400ms, alpha
  0.8→0, ADD, `Cubic.Out`. Reserve for big hits — on every hit it's noise.
- **Damage flash**: sprite solid white/red (frames: `game-feel` → Hit
  flash); screen-level = a full-screen rect fading to 0 (peak alpha and
  duration: `game-feel` → Screen flash). One flash per event, never a strobe.
- **Rain/snow**: emit along a line above the camera (`emitZone` edge). Rain:
  life ~1200ms, speedY 400–700, thin streaks, alpha 0.3–0.5, NORMAL. Snow:
  speedY 30–80, sinusoidal drift, life 4–8s, far fewer particles than
  instinct says. Keep weather mid-value so gameplay FX still pop over it.
- **UI flourish**: same grammar smaller — scale 1→1.15→1 (`Back.Out`,
  200ms), 4–6 corner sparkles, brief tint-up.

## Hits that differ by surface

The same grey puff on metal, wood and dirt makes a world feel like one painted wall.
What flies off tells the player what they hit, so change the **shape and motion**, not
only the tint: with the colours removed you should still tell two surfaces apart.

| Surface       | What flies                                             | How it moves                                                                        | What stays                           |
| ------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------- | ------------------------------------ |
| Metal         | 8–14 thin sparks, white to orange, ADD                 | 7–12 m/s, along their flight: streaks that fall, bounce once, gone in 200–400 ms    | Bright scratch or dent               |
| Stone, brick  | 4–8 chips and a dust puff in the stone's colour        | 2–5 m/s: chips tumble and bounce, the dust hangs 500–900 ms                         | Pale chipped hole                    |
| Wood          | 5–9 long splinters, two or three big ones, little dust | 3–5 m/s, pointing every way from the first frame, spinning end over end, 500–800 ms | Dark hole with pale torn edges       |
| Dirt, sand    | A fountain of clods and grains, no sparks              | Up rather than back at the shooter, falls straight down in 400–700 ms               | A small crater, darker than round it |
| Water         | A thin column, a crown of drops, a ring                | Column up and back in 400–600 ms, the ring spreads for a second                     | Nothing                              |
| Glass, ice    | 8–16 flat shards that glint as they turn               | Under 1.5 m/s: they drop almost straight down                                       | Cracks, then a hole                  |
| Cloth, leaves | 3–6 scraps                                             | Flutter down for 1–2 s                                                              | A tear, or nothing                   |
| A character   | The game's own hit mark (`game-feel` → "Impact")       | Along the blow                                                                      | The flinch                           |

- **One table in code**: `surface → { burst, mark, sound }`. Tag each collider or
  material with its surface once, and let every weapon, footstep and falling body read
  the same table. Three to five surfaces are enough for most games.
- **Anything untagged gets a dust puff in its own colour**, never sparks.
- **Throw it off the surface**: a cone round the normal, leaning towards the mirrored
  direction of the shot. A glancing hit throws long and low, a straight one wide.
- **Size follows the blow, kind follows the surface.** A bigger gun throws more and
  further, never something else.
- **Draw it in the game's style.** In a paper world everything tears into scraps, in a
  toy world into bricks: keep the differences in shape, speed and weight.
- **A hit on a wall never looks like a hit on an enemy.** Keep the brightest colour and
  the hit marker for the one that scores.
- **The sound comes from the same row**: `audio` → "The mix". Marks are pooled
  and the oldest goes first. `vg references get gunshot` (or `references_get`) is a finished
  hit on stone to start from.

## Ambience — does it feel like a place?

Combat FX make actions land; ambience makes the world exist (studios call it
**ambient life**: things that move without the player). Audit any
static-feeling scene against these, all cheap:

- **Air has substance**: a handful of drifting motes/leaves/embers at low
  alpha (0.1–0.25), slow drift, long lives (4–10s), NORMAL blend, mid
  values — like weather, ambience must never out-contrast gameplay FX.
- **Reactive foliage**: grass/plants as bottom-anchored sprites with a small
  rotation sway tween; give each blade a phase offset plus a little
  randomness so they never sync. On player proximity, rotate away from the
  player and spring back — walking through a field suddenly reads as
  touching it. Trivial in Phaser (per-sprite `rotation` tweens, origin at
  the base).
- **Re-theme with a grade, not a tileset**: one tileset × a different
  tint/fog/vignette/light pass = a new biome for free. Adjust value +
  saturation, add fog or darkness, then place light sources; vary the grade
  per zone before authoring new art.

## Color & readability

- **Hot core, cool edge**: map particle life to white→yellow→orange→red→grey.
  Inverted ramps read as magic — use deliberately.
- **Reserve value extremes**: build in mid values; near-white/near-black
  spend only on focal moments (Riot).
- **One dominant hue per effect**; desaturate the secondary. Two saturated
  complements = noise. Moderate saturation overall — saturate the focal
  element, mute the support.
- **Color conventions are free**: green heal, blue frost/mana, orange-red
  gunpowder, purple dark magic. Give factions/classes a hue family so
  attribution is instant (Diablo).
- **ADD for energy, NORMAL for matter**: fire/sparks/magic additive;
  smoke/dust/debris/blood alpha. Stacked additive whites out.
- **`setTint` multiplies** — a yellow starburst can't become blue. Pick
  natively coloured sequences or generate a board per colour.
- **Survive busy backgrounds with value contrast**: a bright ADD core backed
  by a darker alpha rim/smoke reads everywhere; pure additive vanishes over
  bright tiles.
- **Sharp shapes = energy, soft shapes = residue.** One focal point per
  effect; everything else smaller and dimmer.
- **Stretch particles along velocity** — blurred movement reads as power.

## Wiring FX to sim events

Target-anchored art needs a sim event: cast art placed at the target only
plays if the sim emits an ability/fx event for that effect; caster-anchored
art rides the generic cast event. The gap is invisible in code review — ship
an abilities smoke test that casts every kit and asserts the fx event fired.

## Performance (mobile browsers)

- **You are fillrate-bound**: cost ≈ pixels × overdraw. Cap particle _size_
  before count; many small beat few huge transparent ones.
- **Limit additive stacking to ~3–4 layers deep** at any pixel; fewer, more
  opaque smoke particles beat many faint ones.
- **Pool everything**: emitters created once at scene start, reused via
  `explode()`/`emitParticleAt()`; pooled flash/ring sprites. Never
  create/destroy emitters per hit.
- **One FX atlas**, and group ADD vs NORMAL effects on separate layers —
  both texture swaps and blend-mode changes break batches.
- **Filters cost a render-to-texture pass** (Phaser 4 internal/external
  filters): one camera bloom fine, per-sprite filters deadly. Prefer the
  ring-sprite fake over a displacement shader on low-end; gate post-FX
  behind a quality flag.
- **Kill invisible work**: stop off-screen ambient emitters; shorten
  lifespans before cutting counts — lifetime is overdraw-time.

## Verify

For games using Animation Lab, open `?viewer=1&ui=0` with `vg playtest open` and wait for `window.__ANIMATION_LAB__`. Discover IDs with `vg animation describe --json`. Record a fresh cast with `vg animation record mage cast-R --seconds 3 --out meteor.webm` (Battle Arena). Compare telegraph, contact and decay at gameplay scale against the same background. For seekable replays, use `vg animation frame <character> <clip> --at 0.22 --out impact.png`. See the animation-lab skill for matched baseline sheets.

For a custom Phaser harness, a showcase scene behind `?viewer=1` can expose
`window.__game`; `select(i)` + `demoCast('Q')`, then
`game.renderer.snapshotArea(x, y, w, h, cb)` at +60/220/450/900 ms → one
contact sheet per kit. Half-res sheets lose thin beams — check full-res
before calling an effect invisible.

## Related skills

- `game-feel`: hitstop/shake/flash that pair with these.
- `sprite-animation`: sprite-frame FX timing.
- `pixel-art`: generating FX sprites on black for ADD.
- `phaser`: particle/filter APIs.
