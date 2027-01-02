---
name: threejs
description: "Build and debug 3D browser apps and games with Three.js or React Three Fiber: scene, materials, lighting, GLTF, physics, character controllers, cameras, post-processing, performance. Use when building, fixing or speeding up anything 3D in the browser."
---

# Use Three.js

For a whole game that should look and play like a studio made it, read `game-playbook` → `references/aaa-techniques.md` first: eleven techniques, the file with tested code for each, and how to tell that it works.

Use the `animation-lab` skill to inspect character clips, test movement and compare revisions in the game.

Use the `blender` skill to author and visually verify custom models. Load the GLB from `blender_export` after inspecting and optimizing it.

Build performant 3D browser apps and games with Three.js using modern ES module patterns (r187). This file covers scene setup inline; physics, controllers, gameplay architecture, and deep topics live in `references/`.

**Core principles:**

1. **Scene Graph First**: everything added to `scene` renders. Use `Group` for hierarchical transforms (parent transforms affect children).
2. **Primitives as building blocks**: built-in geometries (Box, Sphere, Torus) cover most simple cases.
3. **Animation as transformation**: change position/rotation/scale over time in `renderer.setAnimationLoop`.
4. **Performance through simplicity**: fewer objects, fewer draw calls, reusable geometries/materials.
5. **Match the camera and controls to the interaction.** Use a fixed step for physics and a follow camera when tracking a moving player. A tabletop scene can use a fixed camera with picking.

## Staging a small interactive world

Frame the subject from the player's view
before detailing it. Check projected silhouettes on phone and desktop.
Stagger actors in depth and adjust elevation so roofs, counters and props
leave faces and hands visible. Frame the sides and base as carefully
as the top. Inspect paths, decals and seams from both cameras for
intersecting geometry or flickering coplanar surfaces. Give each station
a recognizable silhouette and an action visible from the camera. Reserve
the strongest local light for the active area and show spill on adjacent
materials. Compare the opening and completed world with labels hidden.
A change in activity or pose should remain legible after particles disperse.

- Compose the camera for each aspect ratio. Check the projected bounds
  of the entire action, including moving parts at full extension. On a
  phone, adjust the angle or stagger the layout to keep faces and props
  readable. On a wide screen, inspect the top and bottom edges for cropping.
- Set a clear top plane for paths, floors and water. When scattering rocks
  or supports beneath it, bound the **top of each transformed mesh**,
  including its largest random scale and rotation. For an upright object
  extending a height `h` above its origin use `y <= deckY - h - clearance`.
  For rotated or nested objects, check `new THREE.Box3().setFromObject(mesh, true).max.y`
  in world space after placement against the world-space deck height.
  Lower intrusions or reserve a clear footprint around the path. Inspect
  grazing angles as well as the default view. Keep intentional landmarks
  and edge dressing outside that footprint.
- Ground feet, wheels and props with local contact shadows. Use bevels,
  trim, joints and a few material changes where the player looks. Keep
  distant scenery quieter than the next target. Reuse geometry and batch
  static details so the action can respond on the next frame.
- For HTML over transparent WebGL, put a solid fallback color and the sky
  on a full-size stage (`position: fixed; inset: 0`). Keep the canvas and
  HUD in that same coordinate system. Use UTF-8 and a device-width viewport.
  Give the longest result and replay text a bounded, high-contrast box
  with room to wrap inside the safe area. Check `game-ui` before capture.

  For a full-window standalone document, size the actual backdrop as well
  as the canvas. Replace the colors to match the art direction.

  ```css
  html,
  body {
    width: 100%;
    height: 100%;
    margin: 0;
  }
  body {
    background-color: #18213a;
    background-image: linear-gradient(#18213a, #617696);
  }
  canvas {
    position: fixed;
    inset: 0;
    display: block;
  }
  ```

  Check `document.body.getBoundingClientRect().height` after load if the
  sky lives on the body. It should cover `innerHeight`. For an opaque WebGL
  scene, paint the sky in the scene instead.

- Make progress visible on the affected object. Animate a joint, a carried
  object or a local mechanism through contact and recovery. Check that
  each completed action remains readable when you cover the HUD. On
  replay restore the original actors, lighting and camera together.

## Prebuilt modules — copy the hard parts, generate the rest

`modules/` holds a small set of TypeScript files, one per `.md` (copy the code block into `src/modules/`), for the parts of a 3D game that are hard to get right and the same across games: framerate-independent smoothing + a deterministic PRNG (`math.ts`), Y-up orientation-frame helpers + a grounded character controller (`character-movement.ts`), a Rapier kinematic character-collision resolver (`kinematic-resolver.ts`), and effect plumbing — beat envelope, timeline cues, depth prepass for soft particles, camera-facing strips, lightning, a shockwave pass (`vfx.ts`). Two more keep a big world fast: `scatter.ts` draws thousands of rocks or trees in a few calls with LOD and culling, and `asset-loader.ts` loads meshopt and KTX2 models in order, streams them in and out and frees their memory. Copy these into the project rather than re-deriving them — inverted axes, framerate-dependent smoothing, and mis-wired Rapier controllers are the classic ways this goes wrong.

Finished effects (hits, shockwaves, meteors, portals, shields, trails, dissolves) are in the references library instead: `vg references search "…" --engine three`, then `vg references get <id>`. It also holds rigged, animated characters (`--kind model`): start with one to get movement, combat and cameras right before you make the game's own.

Everything else — camera rigs, enemy waves, pathfinding, steering, minimaps, input schemes — is **not** prebuilt on purpose: it differs per game and is cheap to write, so generate it live against the references below. Read `modules/summary.md` before pulling anything in.

## References

Scene setup is inline below. Read the relevant reference before working on that area:

| When you're working on...                                                                                             | Read first                              |
| --------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Character locomotion / Rapier character collision / smoothing / seeded RNG                                            | `modules/summary.md`                    |
| Turning a scene into a playable game (fixed-timestep loop, structure)                                                 | `references/gameplay-systems.md`        |
| Physics or collision (Rapier / cannon-es / arcade overlap)                                                            | `references/physics.md`                 |
| Movement controllers, vehicles + follow/third-person camera                                                           | `references/controllers-and-camera.md`  |
| Loading/caching/normalizing GLTF/GLB models                                                                           | `references/gltf-loading-guide.md`      |
| Compressed textures (KTX2), loading order, streaming a big world                                                      | `modules/asset-loader.md`               |
| Many trees, rocks, grass clumps or crates: instancing, LOD and culling in one                                         | `modules/scatter.md`                    |
| Game loop, state machine, object pooling, screen effects, attack timing, weapon trails                                | `references/game-patterns.md`           |
| Dropping generated GLB models / SFX into a running scene                                                              | `references/generated-assets.md`        |
| Building props, hazards, pickups and world kits from code (silhouette, factories, material roles, layers)             | `references/procedural-art.md`          |
| Spells, explosions, shields, beams, lightning, soft particles, shockwaves                                             | `vfx` skill → `references/threejs.md`   |
| Post-processing, shaders, instancing, env maps, color management                                                      | `references/advanced-topics.md`         |
| Material values, shader injection (onBeforeCompile), sky, cheap tricks, pixel-art-direction post, z-fighting, shadows | `references/graphics-recipes.md`        |
| Black screen, low FPS, mobile issues, memory leaks, physics debugging                                                 | `references/debugging-and-profiling.md` |
| Auditing a scene you didn't write, visual-defect sweeps, React Three Fiber (R3F)                                      | `references/debugging-and-profiling.md` |

**Verify it actually renders.** `vg playtest canvas` loads a build in headless Chromium and fails on a blank canvas or uncaught page error — run it in CI / before `vg deploy` (details in `references/debugging-and-profiling.md`).

### Physics: pick the lightest tool (decide early)

| Approach        | Use when                                                                 |
| --------------- | ------------------------------------------------------------------------ |
| Arcade / custom | Pickups, triggers, hand-tuned jumps — overlap checks, no dependency      |
| cannon-es       | A few dozen dynamic rigid bodies, pure-JS simplicity                     |
| **Rapier**      | Serious games: stable stacking, many bodies, a real character controller |
| None            | Puzzle, card and turn-based games with no rigid bodies                   |

Recipes for all three are in `references/physics.md`; don't simulate things that want authored feel.

## Quick start: essential setup

### Minimal setup (Vite + npm)

Scaffold with `vg new <slug> --engine threejs` (Vite + TypeScript, `three` from npm), or `npm install three@0.187 @types/three@0.187` in any Vite project. These skills are written and tested for r187. **0.188 removed the WebGL passes for occlusion and reflections** (`GTAOPass`, `SSRPass`), so a plain `npm install three` breaks the realistic look. Import Three.js and its addons (`three/addons/...`) from the package — never from a CDN URL or an import map: a deployed game would then depend on a third-party origin at runtime, and the URL pins a version that silently drifts from the one your types and tools assume.

```html
<!-- index.html -->
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Three.js App</title>
    <style>
      * {
        margin: 0;
        padding: 0;
        box-sizing: border-box;
      }
      body {
        overflow: hidden;
        background: #000;
      }
      canvas {
        display: block;
      }
    </style>
  </head>
  <body>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

```ts
// src/main.ts
import * as THREE from "three";

// Scene setup
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: true });

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

// Your 3D content here
// ...

camera.position.z = 5;

// Animation loop
renderer.setAnimationLoop((time) => {
  renderer.render(scene, camera);
});

// Handle resize
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
```

## Geometries

Built-in primitives cover most simple app needs. Use `BufferGeometry` only for custom shapes.

**Common primitives**:

- `BoxGeometry(width, height, depth)` - cubes, boxes
- `SphereGeometry(radius, widthSegments, heightSegments)` - balls, planets
- `CylinderGeometry(radiusTop, radiusBottom, height)` - tubes, cylinders
- `TorusGeometry(radius, tube)` - donuts, rings
- `PlaneGeometry(width, height)` - floors, walls, backgrounds
- `ConeGeometry(radius, height)` - spikes, cones
- `IcosahedronGeometry(radius, detail)` - low-poly spheres (detail=0)

**Usage**:

```javascript
const geometry = new THREE.BoxGeometry(1, 1, 1);
const material = new THREE.MeshStandardMaterial({ color: 0x44aa88 });
const mesh = new THREE.Mesh(geometry, material);
scene.add(mesh);
```

## Materials

Choose material based on lighting needs and visual style.

**Material selection guide**:

- `MeshBasicMaterial` - No lighting, flat colors. Use for: UI, wireframes, unlit effects
- `MeshStandardMaterial` - PBR lighting. Default for realistic surfaces
- `MeshPhysicalMaterial` - Advanced PBR with clearcoat, transmission. Glass, water
- `MeshNormalMaterial` - Debug, rainbow colors based on normals
- `MeshPhongMaterial` - Legacy, shininess control. Faster than Standard

**Common material properties**:

```javascript
{
    color: 0x44aa88,           // Hex color
    roughness: 0.5,            // 0=glossy, 1=matte (Standard/Physical)
    metalness: 0.0,            // 0=non-metal, 1=metal (Standard/Physical)
    emissive: 0x000000,        // Self-illumination color
    wireframe: false,          // Show edges only
    transparent: false,        // Enable transparency
    opacity: 1.0,              // 0=invisible, 1=opaque (needs transparent:true)
    side: THREE.FrontSide      // FrontSide, BackSide, DoubleSide
}
```

Concrete per-surface values (painted metal, rubber, ceramic, glass, cloth, emissive) are in `references/graphics-recipes.md`. Two rules that matter more than the numbers: metals/glossy surfaces need an environment map or they render flat gray (see `references/advanced-topics.md`), and objects should differ by roughness/metalness contrast, not hue alone.

## Lighting

No light = black screen (except BasicMaterial/NormalMaterial).

**Light types**:

- `AmbientLight(color, intensity)` - Base illumination everywhere. Use 0.3-0.5
- `DirectionalLight(color, intensity)` - Sun-like, parallel rays. Cast shadows
- `PointLight(color, intensity, distance, decay)` - Light bulb, emits in all directions
- `SpotLight(color, intensity, distance, angle, penumbra, decay)` - Flashlight, cone of light. The angle is fourth: an angle passed third becomes a reach of half a metre, and the light is gone

**Point and spot lights fade with the square of the distance**, like real ones, and their intensity is in candela, so it is not on the sun's scale. At intensity 1 a lamp 3 m up gives the floor a ninth of what a `DirectionalLight` of 1 gives it, and 5 m up a twenty-fifth. To light something `d` metres away as brightly as a sun of intensity `S`, use **`S × d²`**: 27 for a lamp 3 m up beside a sun of 3, 75 at 5 m. That assumes one unit is one metre.

- Leave `decay` at 2. Setting it to 0 or 1 to "fix" a dark lamp lights the whole room evenly, and it stops looking like a lamp.
- `distance` cuts the light to nothing there, and saves no time by itself. Set it to 3 × the distance you sized it for or more (3% darker at 3×, 12% at 2×), so the cut can't be seen.
- Right next to the bulb the light blows out. Keep the light 0.3 m or more off its lamp, wall or ceiling, and let the lamp's own surface be emissive.

**A quick setup for a first test.** It is not a look: `art-style` and `art-direction` replace the ambient and fill light with a sky and bounced light.

```javascript
const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
scene.add(ambientLight);

const mainLight = new THREE.DirectionalLight(0xffffff, 1);
mainLight.position.set(5, 10, 7);
scene.add(mainLight);

const fillLight = new THREE.DirectionalLight(0x88ccff, 0.5);
fillLight.position.set(-5, 0, -5);
scene.add(fillLight);
```

In a game, separate the character's silhouette from a busy background before you make the key light prettier: a rim in the character's material (`references/graphics-recipes.md` → "Fresnel rim glow"), or in menus and dark scenes a real light behind them (`art-direction` → `references/lighting.md`).

**Shadows** (advanced, use when needed):

```javascript
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // r184+ coerces PCFSoftShadowMap to this with a warning

mainLight.castShadow = true;
mainLight.shadow.mapSize.width = 2048;
mainLight.shadow.mapSize.height = 2048;

mesh.castShadow = true;
mesh.receiveShadow = true;
```

## Animation

Transform objects over time using the animation loop.

**Animation patterns**:

1. **Continuous rotation**:

```javascript
renderer.setAnimationLoop((time) => {
  mesh.rotation.x = time * 0.001;
  mesh.rotation.y = time * 0.0005;
  renderer.render(scene, camera);
});
```

2. **Wave/bobbing motion**:

```javascript
renderer.setAnimationLoop((time) => {
  mesh.position.y = Math.sin(time * 0.002) * 0.5;
  renderer.render(scene, camera);
});
```

For pickups and idle props. A hull on water rides the water's own waves instead: `references/graphics-recipes.md` → "Floating hulls".

3. **Mouse interaction**:

```javascript
const mouse = new THREE.Vector2();

window.addEventListener("mousemove", (event) => {
  mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
});

renderer.setAnimationLoop(() => {
  mesh.rotation.x = mouse.y * 0.5;
  mesh.rotation.y = mouse.x * 0.5;
  renderer.render(scene, camera);
});
```

## Camera controls

Import OrbitControls from examples for interactive camera movement:

```ts
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

// ... scene setup ...

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;

renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
});
```

Map mouse and touch on purpose, so phones (and native wrappers) don't get the
defaults by accident: `controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE,
MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }` and `controls.touches = {
ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }`. Constrain pan (say,
vertical only) after `controls.update()` each frame, never before.

## Common scene patterns

### Rotating cube (hello world)

```javascript
const geometry = new THREE.BoxGeometry(1, 1, 1);
const material = new THREE.MeshStandardMaterial({ color: 0x00ff88 });
const cube = new THREE.Mesh(geometry, material);
scene.add(cube);

renderer.setAnimationLoop((time) => {
  cube.rotation.x = time * 0.001;
  cube.rotation.y = time * 0.001;
  renderer.render(scene, camera);
});
```

### Floating particle field

```javascript
const particleCount = 1000;
const geometry = new THREE.BufferGeometry();
const positions = new Float32Array(particleCount * 3);

for (let i = 0; i < particleCount * 3; i += 3) {
  positions[i] = (Math.random() - 0.5) * 50;
  positions[i + 1] = (Math.random() - 0.5) * 50;
  positions[i + 2] = (Math.random() - 0.5) * 50;
}

geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
const material = new THREE.PointsMaterial({ color: 0xffffff, size: 0.1 });
const particles = new THREE.Points(geometry, material);
scene.add(particles);
```

### Animated background with foreground object

```javascript
// Background grid
const gridHelper = new THREE.GridHelper(50, 50, 0x444444, 0x222222);
scene.add(gridHelper);

// Foreground object
const mainGeometry = new THREE.IcosahedronGeometry(1, 0);
const mainMaterial = new THREE.MeshStandardMaterial({
  color: 0xff6600,
  flatShading: true,
});
const mainMesh = new THREE.Mesh(mainGeometry, mainMaterial);
scene.add(mainMesh);
```

## Colors

Three.js uses hexadecimal color format: `0xRRGGBB`

Common hex colors:

- Black: `0x000000`, White: `0xffffff`
- Red: `0xff0000`, Green: `0x00ff00`, Blue: `0x0000ff`
- Cyan: `0x00ffff`, Magenta: `0xff00ff`, Yellow: `0xffff00`
- Orange: `0xff8800`, Purple: `0x8800ff`, Pink: `0xff0088`

## Anti-patterns

- **Wrong OrbitControls path** → `THREE.OrbitControls` is undefined in modern Three.js. Import from `three/addons/controls/OrbitControls.js`.
- **A big world drawn far from the origin** → 32-bit GPU floats lose precision, so close-up geometry and the camera jitter a few kilometres out. Rebase the origin: when the player passes ~1–2 km from (0,0,0), shift the world (and every stored position) back so the camera stays near zero.
- **Loading three from a CDN (unpkg, jsDelivr, an import map)** → the game breaks when that origin does, and the pinned URL drifts from the `three` your types assume. Install from npm and let Vite bundle it.
- **Forgetting `scene.add(object)`** → object won't render, silent failure.
- **Old `requestAnimationFrame` instead of `setAnimationLoop`** → more verbose, doesn't handle WebXR. Use `renderer.setAnimationLoop((time) => { ... })`.
- **Creating geometries in the animation loop** → memory allocation, frame-rate collapse. Create once, reuse; transform only position/rotation/scale.
- **Too many segments on primitives** → wasted vertices. `SphereGeometry(1, 32, 16)`, not `(1, 128, 64)`.
- **No pixelRatio cap** → 4K/5K runs at full res. Use `Math.min(window.devicePixelRatio, 2)`.
- **Everything in one function / hardcoded values** → split into `createScene()`/`createLights()`/`createMeshes()`; hoist constants into a `CONFIG` object.
- **Unguarded `localStorage`** → throws in a sandboxed iframe (games run embedded in the web app) and the game boot-dies. Wrap every read/write in `try/catch`.

## Variation guidance

Each game should feel its own, not templated: bright colors, snappy controls, particle effects.

Vary geometry (not always a cube), material style, color palette, and animation style. Avoid converging on the default green cube at z=5 with a directional light at (1,1,1).

Use ES modules from the `three` npm package; CommonJS and the global `THREE` are legacy.

## Related skills

See the **References** table near the top for the full map of `references/` (gameplay systems, physics, controllers/camera, GLTF loading, game patterns, generated assets, advanced topics, debugging) and `vg playtest canvas`. For online play use `multiplayer`, for touch and controllers `gamepad`, for the hooks a playtest reads `playtest`, and to inspect a rig's clips `animation-lab`: each installs one npm package. For 2D games use the `phaser` skill; for engine-agnostic feel/balance/level/onboarding craft use the `game-feel`, `game-balance`, `level-design` and `onboarding` skills. When a brief names a rendering technique (SSR, CSM, GTAO, TAA, volumetric fog, ray tracing…), `art-direction` → `references/rendering-techniques.md` gives the r187 class that implements it, whether it is WebGPU-only, and the substitute when the browser has none; performance techniques (LOD, HLOD, impostors, culling, time slicing) are in `ship-ready` → `references/performance.md`.
