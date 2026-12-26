# Generated Assets in a Running Game

Custom geometry follows the `use-blender` skill. Pass the GLB from `blender_export` through the same loading and validation steps below.

Generation and integration are separate concerns. **Generate to disk, then load like any other asset.** This reference closes the loop the generate skills stop at: a GLB or a sound effect that's actually loaded, placed, collidable, and triggered by gameplay.

Making the model, rig and clips is the `pick-model` skill's `references/3d.md`. For a hero prop that must **hinge, open, detach, or break** — or that you want as tweakable source code rather than a mesh file — use the `make-threejs-prop` skill instead: it rebuilds a reference image as a procedural factory with a pivot/socket rig, and its decision table covers procedural vs Meshy vs kit GLBs. This file is only about getting the output _into the scene_.

---

## Generated GLB → playable entity

### 1. Generate to disk

The rig-and-animate step for characters is in the `pick-model` skill's `references/3d.md`; async runs and polling are the `generate` skill. This is the prop case:

```bash
vg generate 3d --prompt "a treasure chest, game asset" --target_polycount 8000 \
  --download ./public/models/chest/ --json
```

### 2. Load + normalize + collide

A generated mesh arrives at an arbitrary scale and origin. Normalize it to a target world height and recenter before placing — otherwise it's a kilometer wide or buried in the floor. (Full loader/cache patterns: [`gltf-loading-guide.md`](gltf-loading-guide.md).)

> `loadNormalized` is for static props: `setFromObject(model)` without `precise` measures a `SkinnedMesh` once, in whatever pose it had, and caches that box. For a rigged model, pose it first and pass `true` to each of the three `setFromObject` calls below; the posing step is Pattern 6 in [`gltf-loading-guide.md`](gltf-loading-guide.md).

```javascript
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const loader = new GLTFLoader();

function loadNormalized(url, targetHeight = 2) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        const model = gltf.scene;

        // measure, then scale to target height
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        // guard a flat/degenerate mesh (size.y === 0) → no Infinity/NaN scale
        const scale = size.y > 1e-6 ? targetHeight / size.y : 1;
        model.scale.setScalar(scale);

        // recenter so the model sits on y=0 at its own origin
        box.setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        model.position.x -= center.x;
        model.position.z -= center.z;
        model.position.y -= box.min.y;

        // re-measure AFTER the offsets so the returned box reflects final bounds
        box.setFromObject(model);
        resolve({ model, animations: gltf.animations, box });
      },
      undefined,
      reject,
    );
  });
}
```

### 3. Attach a collider sized to the model — not the model mesh

Use the measured bounds to build a _primitive_ collider. A capsule/box collider is far cheaper and more stable than colliding against the GLB's triangle mesh, and players can't feel the difference.

```javascript
const { model } = await loadNormalized("/models/chest.glb", 1.2);
// keep loadNormalized's y (it grounds the mesh bottom on y=0); only pick x/z
model.position.x = spawnX;
model.position.z = spawnZ;
scene.add(model);

// Re-measure the WORLD AABB at the final position, then place the collider at
// its center. Don't reuse model.position — loadNormalized offsets it to recenter
// the mesh, so it isn't the model's visible center.
const worldBox = new THREE.Box3().setFromObject(model);
const half = worldBox.getSize(new THREE.Vector3()).multiplyScalar(0.5);
const center = worldBox.getCenter(new THREE.Vector3());
// Rapier static collider sized to bounds (see physics.md)
world.createCollider(
  RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z).setTranslation(center.x, center.y, center.z),
);
```

For animated characters, measure the posed mesh as in `gltf-loading-guide.md` (Pattern 6), then drive the clips with the mixer/crossfade patterns in `game-patterns.md`.

### 3b. One character, many clips

Meshy's rig-and-animate step returns `rigged_character_glb` plus one `animation_glb` per clip, every one on the same skeleton. Load the character once and take only the `AnimationClip`s from the clip files: tracks bind by bone name, so they play on the one mixer.

```javascript
const character = await loader.loadAsync("/models/knight/rigged.glb");
const mixer = new THREE.AnimationMixer(character.scene);

const clipFiles = { idle: "idle.glb", attack: "attack.glb", death: "death.glb" };
const actions = {};
for (const [name, file] of Object.entries(clipFiles)) {
  const { animations } = await loader.loadAsync(`/models/knight/${file}`);
  actions[name] = mixer.clipAction(animations[0]);
}
actions.idle.play();
```

Better, bake every clip into the rigged GLB once so the page loads one file and one mesh (free for clips of the same rig; a clip from another skeleton is retargeted):

```bash
vg blender add-animations --model_url ./knight/rigged.glb \
  --animation_urls ./knight/idle.glb,./knight/attack.glb,./knight/death.glb \
  --names idle,attack,death --no-keep_animations --out public/models/knight.glb
```

Then `gltf.animations` holds `idle`, `attack` and `death`. To keep separate clip files instead, ship them for their animation only: `vg asset optimize --model_url ./knight/attack.glb --strip_meshes --out public/models/knight/attack.glb` drops their meshes and textures.

### 4. Validate rigged GLBs before wiring them in

Auto-rigged models come back **silently degenerate** more often than broken: the file loads, the mesh renders, but the rig has one arm and no legs, or a clip has 3 tracks and holds the bind pose forever. Check before spending an hour debugging "the animation doesn't play":

```javascript
// Log clip names + track counts — a walk cycle on a humanoid has dozens of
// tracks; a clip with a handful of tracks is frozen at bind pose. Reject it.
console.log(
  gltf.animations.map((c) => `${c.name}: ${c.tracks.length} tracks, ${c.duration.toFixed(2)}s`),
);

// Log the skeleton — a humanoid rig missing leg/arm bones animates as a lump.
gltf.scene.traverse((o) => {
  if (o.isSkinnedMesh)
    console.log(
      o.name,
      o.skeleton.bones.map((b) => b.name),
    );
});
```

Resolve clips by name once, at startup, and fail loudly: `THREE.AnimationClip.findByName(gltf.animations, "attack")` for every clip the game plays, throwing with the missing name and the names that do exist. Keep the clip names in one table the game reads (an id like `attack` → the file's clip name and its loop mode), never as strings scattered through input handlers or UI, so a regenerated model with renamed clips breaks at load, not mid-game.

If a clip is degenerate, regenerate the asset — don't try to fix the rig in code. And don't trust vendor "in-place" flags: if a walk clip slides the root across the world, strip/ignore the root bone's translation track in-engine rather than re-generating with a different flag.

### Hero vs procedural: don't generate 40 GLBs

Generate **one hero-fidelity asset per key entity** (player, boss, signature prop) and build high-volume repeated detail — crates, rocks, debris, background silhouettes — from primitives and `InstancedMesh` (see `advanced-topics.md`). Forty unique generated GLBs blow the download size, the texture budget, and the draw-call budget at once, and background props read fine as instanced primitives with good materials.

Two more routes at this decision point:

- A signature prop that must **articulate** (open, swing, break apart) is often
  better as a procedural factory than a mesh: the `make-threejs-prop` skill
  builds one from a reference image with named pivots
  (`"<Component>__pivot"`) and sockets. Animate those pivots; never re-centre
  or uniform-scale the returned group — that moves the hinges.
- Free **asset-kit GLBs** (e.g. Kenney kits) are the fastest fill for generic
  set dressing. Traps:
  - Kit GLBs often reference an external per-kit colormap — use the kit's
    `.glb` export (texture embedded), not its `.gltf` + PNG pair, or the
    colors break on load.
  - Colour lives in that shared colormap, so runtime `material.color`
    **multiplies** — it can only darken. Recolours are baked variants: edit
    a copy of the atlas image and swap it onto the material's `map` at load.
  - Measure before placement: `vg asset inspect --model_url model.glb` reports
    the size in metres, triangles, textures and clips. Kenney streetlight
    arms run local −Z; Meshy vehicles/props face ±X — fix it once in the file
    with `vg asset optimize --model_url car.glb --yaw_degrees -90 --size 4.5
    --origin feet --out public/models/car.glb` for a model facing +X (`90`
    for one facing −X; scale by the length axis, ground at y=0) instead of
    per spawn.
  - Kits are authored at different scales (Kenney Car Kit ≈ 1.5×2.75 u, City
    Kit 1 u tiles, Mini Characters 0.67 u). Pick one kit as native and scale
    the others to it — never rescale the world per kit.

---

## Generated SFX → Web Audio triggers

Three.js's `PositionalAudio` is fine for spatial ambience, but for gameplay SFX (jump, hit, pickup) a small Web Audio pool gives lower latency and lets you overlap the same sound. The mix itself (the master chain and buses, take pools, rate variation, voice limits, loops) is the `make-audio` skill; this section only loads, unlocks and triggers.

### 1. Generate

```bash
vg generate sound --text "short metallic coin pickup chime, retro game" \
  --download ./public/sfx/pickup.mp3 --json
```

### 2. Load + decode once, trigger many

```javascript
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
const buffers = new Map();
// `master` is the input of the make-audio skill's master chain; nothing connects to audioCtx.destination directly

async function loadSfx(name, url) {
  const data = await fetch(url).then((r) => r.arrayBuffer());
  buffers.set(name, await audioCtx.decodeAudioData(data));
}

function playSfx(name, { volume = 1, rate = 1 } = {}) {
  const buffer = buffers.get(name);
  if (!buffer) return;
  const src = audioCtx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  const gain = audioCtx.createGain();
  gain.gain.value = volume;
  src.connect(gain).connect(master);
  src.start(); // AudioBufferSourceNodes are one-shot; create a new one each call
}

// wire to gameplay (in fixedUpdate / collision handler):
if (collected) playSfx("pickup");
```

### 3. The mobile gesture-unlock dance (required)

Browsers start the `AudioContext` **suspended** until a user gesture. Resume on the first input or nothing plays on mobile and you'll waste an hour debugging silence:

```javascript
function unlockAudio() {
  if (audioCtx.state === "suspended") audioCtx.resume();
  window.removeEventListener("pointerdown", unlockAudio);
  window.removeEventListener("keydown", unlockAudio);
}
window.addEventListener("pointerdown", unlockAudio);
window.addEventListener("keydown", unlockAudio);
```

---

## Checklist

- [ ] Models generated and downloaded to `public/` (not generated at runtime).
- [ ] Every loaded model normalized to a target height and recentered onto y=0.
- [ ] Rigged GLBs validated before wiring: clip track counts logged, degenerate clips rejected.
- [ ] One hero GLB per key entity; repeated props are primitives/instances, not more GLBs.
- [ ] Colliders are primitives sized to bounds, not the GLB triangle mesh.
- [ ] SFX decoded once, played via fresh `BufferSource` per trigger, through the `make-audio` skill's master chain.
- [ ] `AudioContext` resumed on first gesture (mobile silence guard).
