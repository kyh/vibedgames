# Advanced Three.js Topics

Topics beyond simple scenes.

**Related guides:**

- [`gltf-loading-guide.md`](gltf-loading-guide.md) — loading 3D models (GLTF/GLB): basic/promise/fallback/batch loading, caching, cloning, normalization, troubleshooting
- [`game-patterns.md`](game-patterns.md) — game loops, screen effects, animation states, parallax
- [`graphics-recipes.md`](graphics-recipes.md) — PBR material values, onBeforeCompile shader injection, cheap visual tricks, sky dome
- [`debugging-and-profiling.md`](debugging-and-profiling.md) — black-screen triage, draw-call/FPS profiling, mobile, memory leaks

---

## Color Management & Tone Mapping

Modern Three.js (r152+) is color-managed by default, but a few settings decide whether a scene looks washed-out/blown-out or correct. Set these once on the renderer:

```javascript
const renderer = new THREE.WebGLRenderer({ antialias: true });

// r152+: output is sRGB by default, but be explicit in code that may meet an older three
renderer.outputColorSpace = THREE.SRGBColorSpace;

// Tone mapping maps HDR lighting into displayable range. ACESFilmic suits
// realistic scenes. It greys pastels and flat colours: use NeutralToneMapping for those.
// With no curve at all, bright/PBR scenes blow out to white.
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0; // raise/lower overall brightness
```

**Texture color space matters too.** Color/albedo textures must be tagged sRGB; data textures (normal, roughness, metalness, AO) must stay linear — mis-tagging is the usual cause of "my model looks too dark/too bright":

```javascript
albedoTexture.colorSpace = THREE.SRGBColorSpace; // base color / emissive maps
normalTexture.colorSpace = THREE.NoColorSpace; // normal / roughness / metalness / AO
```

GLTF loaders set these correctly automatically — only set them by hand for textures you load yourself (`TextureLoader`).

---

## Post-Processing (Bloom, Vignette)

Use the EffectComposer, and **always end the chain with `OutputPass`** — since r152 it performs tone mapping + sRGB conversion. Without it the composer outputs linear un-tonemapped color (washed-out or blown-out); keep `renderer.toneMapping` set so `OutputPass` reads it.

```javascript
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

renderer.toneMapping = THREE.ACESFilmicToneMapping; // OutputPass applies this

// The default target is already HalfFloatType (HDR survives to bloom). Pass your own
// only to add MSAA: new EffectComposer(renderer, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }))
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));

// UnrealBloomPass(resolution, strength, radius, threshold)
const bloom = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.35, // strength: 0.25–0.5
  0.28, // radius: 0.2–0.35, tight so graphic edges stay crisp
  1.0, // threshold: linear HDR, so only emissive > 1 blooms, never a lit wall
);
composer.addPass(bloom);
composer.addPass(new OutputPass()); // ALWAYS last: tone mapping + sRGB

renderer.setAnimationLoop(() => {
  composer.render(); // instead of renderer.render()
});
// resize: composer.setSize(w, h) alongside renderer.setSize(w, h)
```

**Bloom discipline:** bloom runs on the linear HDR buffer before `OutputPass`, so a threshold of `1.0` or a little above keeps every lit surface out and lets only authored emissives (`emissiveIntensity > 1`) and effect cores bloom; below ~0.9 a sunlit white wall starts to glow. Bloom sells a glow you designed; it must never be the main source of detail — if a shape only reads because it glows, the geometry is missing.

Custom shaders feeding bloom must be NaN-safe: one NaN or Inf fragment spreads through the blur into a black (or white) screen, often at one camera angle only — guard `pow`, `normalize` and divides (`vfx` skill → `references/threejs.md` §6). Two more gates. The composer's HalfFloat targets clip at 65,504: a `Sky` sun disc is ~322,000 linear, which lands as +Inf, and bloom smears a half-degree disc over a third of the frame — bound the disc radiance at the source (or draw the sun as a bounded quad) before touching `threshold`. For particle FX, steady-state emitter gain must sit **under** the day threshold; only one-frame moments (ignition, promotion) cross it. Gain must be a per-emit attribute, not a material uniform — a held drift or trail piles seconds of additive emission into a few m², and a shared gain fuses the pile into one fireball. Grep for a legacy emitter before tuning the new one, and A/B by hiding meshes bucketed by `material.blending` one bucket at a time with a screenshot each.

**Vignette** — a compact ShaderPass, added before `OutputPass`:

```javascript
const VignetteShader = {
  uniforms: { tDiffuse: { value: null }, uStrength: { value: 0.85 }, uSize: { value: 0.72 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uStrength, uSize; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float d = distance(vUv, vec2(0.5));
      c.rgb *= mix(1.0, smoothstep(uSize, uSize - 0.45, d), uStrength);
      gl_FragColor = c;
    }`,
};
composer.addPass(new ShaderPass(VignetteShader)); // before OutputPass
```

Keep `uStrength` subtle and never darken the play path.

**Mobile:** the composer allocates full-resolution HDR render targets, so cost scales with **DPR²**. Cap DPR before adding passes (`composer.setPixelRatio(Math.min(devicePixelRatio, 1.25))`), and on low-end devices skip the composer entirely (plain `renderer.render()`). Budget ≤ 2 passes desktop, 0–1 mobile beyond render+output.

---

## Custom Shaders (ShaderMaterial)

For fully custom **unlit** effects, write GLSL from scratch with `ShaderMaterial`. To add effects to a **lit PBR surface** (rim glow, dissolve, wind sway) don't rewrite the lighting — inject into `MeshStandardMaterial` with `onBeforeCompile` instead; see [`graphics-recipes.md`](graphics-recipes.md).

```javascript
const vertexShader = `
    varying vec2 vUv;
    void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`;

const fragmentShader = `
    uniform float time;
    varying vec2 vUv;
    void main() {
        vec3 color = 0.5 + 0.5 * cos(time + vUv.xyx + vec3(0, 2, 4));
        gl_FragColor = vec4(color, 1.0);
    }
`;

const material = new THREE.ShaderMaterial({
  vertexShader,
  fragmentShader,
  uniforms: {
    time: { value: 0 },
  },
});

renderer.setAnimationLoop((time) => {
  material.uniforms.time.value = time * 0.001;
  renderer.render(scene, camera);
});
```

---

## Text and Sprites

For 2D text or labels in 3D space:

```javascript
// Canvas-based text sprite
function createTextSprite(message, scale = 1) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  canvas.width = 256;
  canvas.height = 64;

  context.fillStyle = "rgba(0, 0, 0, 0)";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.font = "Bold 24px Arial";
  context.fillStyle = "white";
  context.textAlign = "center";
  context.fillText(message, canvas.width / 2, canvas.height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.SpriteMaterial({ map: texture });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(scale * 4, scale, 1);
  return sprite;
}

const label = createTextSprite("Hello Three.js!", 1);
label.position.set(0, 2, 0);
scene.add(label);
```

---

## Raycasting (Mouse Picking)

For clicking/touching 3D objects:

```javascript
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

window.addEventListener("click", (event) => {
  mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

  raycaster.setFromCamera(mouse, camera);
  const intersects = raycaster.intersectObjects(scene.children);

  if (intersects.length > 0) {
    const object = intersects[0].object;
    // Do something with clicked object
    object.material.color.setHex(Math.random() * 0xffffff);
  }
});
```

---

## Environment Maps (Reflections)

**Metals and glossy surfaces render flat gray without an environment map** — there's nothing to reflect. This is the usual cause of "my metal doesn't look metallic."

To start with: `RoomEnvironment`, a neutral studio with **zero external assets**, so metal reads from the first run. Before the look is done, replace it with the game's own place: pass `fromScene` a small scene of a box in the room's wall, floor and ceiling colours with a bright panel where each window or lamp is (raise the blur, its second argument, until no panel shows as a hard square), or the sky.

```javascript
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
pmrem.dispose(); // one bake at startup, near-zero cost per frame

// Now this actually reads as metal:
const material = new THREE.MeshStandardMaterial({
  color: 0xaeb4bd,
  metalness: 1,
  roughness: 0.1,
});
```

### HDRI lighting

A photographed sky or room, for a realistic place whose sun stays put. Poly Haven's are CC0: search with `blender_search_assets` (`asset_type: "hdris"`), read `hdri["1k"].hdr.url` from `https://api.polyhaven.com/files/<id>`, and ship the file with the game. 1K is enough to light with and about 1.5 MB; a backdrop you can see needs 2K or more, or `scene.backgroundBlurriness`.

An HDRI lights from everywhere and casts no shadow, so the sun has to be a `DirectionalLight` too. Take it out of the picture first, or it counts twice: in one clear sky it was 60% of all the light.

```javascript
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";

/** Returns the direction of the picture's sun, and dims it there for a DirectionalLight to replace. */
function takeSun(hdri, cap = 20) {
  const { data, height, width } = hdri.image;
  const { fromHalfFloat, toHalfFloat } = THREE.DataUtils;
  const most = toHalfFloat(cap);
  let brightest = 0;
  let sun = 0;
  for (let i = 0; i < data.length; i += 4) {
    const light = fromHalfFloat(data[i]) + fromHalfFloat(data[i + 1]) + fromHalfFloat(data[i + 2]);
    if (light > brightest) {
      brightest = light;
      sun = i / 4;
    }
    for (let c = i; c < i + 3; c++) data[c] = Math.min(data[c], most);
  }
  const around = (((sun % width) + 0.5) / width) * Math.PI * 2 - Math.PI;
  const up = (0.5 - (Math.floor(sun / width) + 0.5) / height) * Math.PI;
  return new THREE.Vector3().setFromSphericalCoords(1, Math.PI / 2 - up, Math.PI / 2 - around);
}

const hdri = await new HDRLoader().loadAsync("sky_1k.hdr");
hdri.mapping = THREE.EquirectangularReflectionMapping;

const sun = new THREE.DirectionalLight("#ffe2c0", 3);
sun.position.copy(takeSun(hdri)); // before the first render, which uploads the picture
sun.castShadow = true;
scene.add(sun);
scene.environment = hdri;
scene.background = hdri;
```

- To turn the sky, set `scene.environmentRotation` and `scene.backgroundRotation` to the same angles, and call `sun.position.applyEuler(scene.environmentRotation)`.
- `scene.environmentIntensity` sets how bright the shadows are against the sun. Remove any ambient or hemisphere light: the picture does that job.
- An overcast sky or a room without a sun in view needs no `takeSun`. Place the key light at its brightest window by eye.

**Never PMREM-bake a sky with an unbounded sun.** A `Sky` disc at ~322,000 linear overflows the HalfFloat mip chain (65,504) to NaN, `scene.environment` carries the NaN, and **every `MeshStandardMaterial` renders pure black** on GLES/SwiftShader/Android while unlit and additive materials still draw. For stylised skies use a bounded LDR gradient `CubeTexture` (six 16 px canvases, horizon→zenith) as `scene.environment`, and bound the disc radiance at the source. Diagnostic when only unlit things are visible: set `scene.environment = null` **first**.

Concrete per-surface material values (`metalness`/`roughness`/`envMapIntensity`) are in [`graphics-recipes.md`](graphics-recipes.md).

---

## InstancedMesh (Many Similar Objects)

For rendering thousands of identical objects efficiently:

```javascript
const count = 1000;
const geometry = new THREE.BoxGeometry(0.2, 0.2, 0.2);
const material = new THREE.MeshStandardMaterial({ color: 0x44aa88 });
const mesh = new THREE.InstancedMesh(geometry, material, count);

const dummy = new THREE.Object3D();
for (let i = 0; i < count; i++) {
  dummy.position.set(
    (Math.random() - 0.5) * 20,
    (Math.random() - 0.5) * 20,
    (Math.random() - 0.5) * 20,
  );
  dummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
  dummy.updateMatrix();
  mesh.setMatrixAt(i, dummy.matrix);
}

scene.add(mesh);
```

### BatchedMesh (many different geometries, one material)

`BatchedMesh` draws many geometries under one material in one call, with per-instance frustum culling for free. Rules r187 enforces with a throw or a silent misfill:

- **Bucket on the full attribute layout + indexness.** Every geometry in a batch must share attribute names, item sizes and whether it is indexed; key buckets on a layout string, not on the material. `mergeGeometries` has the same rule — it refuses mixed attribute sets, and one geometry missing an attribute the others carry silently kills the merge (a per-vertex GPU life-ramp attribute is the classic casualty).
- **Distance culling is yours.** Frustum culling won't stop an instance in the view direction drawing from kilometres away; sweep `setVisibleAt` by distance, amortised across frames.
- **Tint via `setColorAt`, never material clones** — every clone is another batch.

---

## Physics Integration (Cannon.js)

For physics-based interactions:

```ts
import * as THREE from "three";
import * as CANNON from "cannon-es"; // npm install cannon-es

// Three.js setup
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer();
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

// Cannon.js world
const world = new CANNON.World();
world.gravity.set(0, -9.82, 0);

// Sync mesh with physics body
const geometry = new THREE.SphereGeometry(0.5);
const material = new THREE.MeshStandardMaterial({ color: 0xff6600 });
const mesh = new THREE.Mesh(geometry, material);
scene.add(mesh);

const body = new CANNON.Body({
  mass: 1,
  shape: new CANNON.Sphere(0.5),
  position: new CANNON.Vec3(0, 5, 0),
});
world.addBody(body);

// Ground
const groundBody = new CANNON.Body({
  type: CANNON.Body.STATIC,
  shape: new CANNON.Plane(),
});
groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
world.addBody(groundBody);

const timer = new THREE.Timer();
renderer.setAnimationLoop((time) => {
  timer.update(time);
  world.step(1 / 60, timer.getDelta(), 3); // fixed step, remaining dt, max substeps
  mesh.position.copy(body.position);
  mesh.quaternion.copy(body.quaternion);
  renderer.render(scene, camera);
});
```

---

## Installation with npm

Always install Three.js from npm and let Vite bundle it — a game should never load `three` from a CDN at runtime:

```bash
npm install three@0.187
```

```javascript
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
```

---

## TypeScript Support

Three.js includes TypeScript definitions:

```typescript
import * as THREE from "three";

const scene: THREE.Scene = new THREE.Scene();
const geometry: THREE.BoxGeometry = new THREE.BoxGeometry(1, 1, 1);
const material: THREE.MeshStandardMaterial = new THREE.MeshStandardMaterial({
  color: 0x44aa88,
});
const cube: THREE.Mesh = new THREE.Mesh(geometry, material);
scene.add(cube);
```

---

## Key Module Import Paths (r160+)

```javascript
// Core
import * as THREE from "three";

// Addons (three/addons/ maps to examples/jsm/)
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
```

---

## Performance Tips

1. **Reuse geometries and materials**: Create once, use many times
2. **Use InstancedMesh**: For 100+ identical objects
3. **Limit shadow map resolution**: 1024-2048 is usually sufficient
4. **Disable antialiasing**: For pixel art or performance-critical apps
5. **Use frustum culling**: Objects outside view are skipped (automatic)
6. **Merge geometries**: Combine static objects into one mesh
7. **Use LOD (Level of Detail)**: Switch to simpler geometries at distance

```javascript
// Geometry merging
const geometries = [];
for (let i = 0; i < 10; i++) {
  geometries.push(new THREE.BoxGeometry(1, 1, 1));
}
const mergedGeometry = BufferGeometryUtils.mergeGeometries(geometries);
```

---

## Debug Helpers

```javascript
// Grid helper
const gridHelper = new THREE.GridHelper(10, 10);
scene.add(gridHelper);

// Axes helper (RGB = XYZ)
const axesHelper = new THREE.AxesHelper(5);
scene.add(axesHelper);

// Stats.js for performance monitoring
import Stats from "three/addons/libs/stats.module.js";
const stats = new Stats();
document.body.appendChild(stats.dom);

renderer.setAnimationLoop(() => {
  stats.begin();
  // render...
  stats.end();
});
```
