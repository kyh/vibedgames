/** What the page needs to know: the factory's import path from the harness folder and the look. */
export interface HarnessConfig {
  factoryImport: string;
  exportName: string;
  size: number;
  mapStripped: boolean;
  transparent: boolean;
}

export const INDEX_HTML = `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>vg render-model</title>
    <style>html,body{margin:0;height:100%;background:#b8b8b8}canvas{display:block}</style>
  </head>
  <body><script type="module" src="./main.ts"></script></body>
</html>
`;

/**
 * The page that mounts a generated factory and exposes `window.__render`: a fixed light rig and
 * a camera ring framed by the model's own bounds, so two renders of one spec differ only where
 * the model changed.
 */
export const mainTs = (config: HarnessConfig) => `import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const SIZE = ${config.size};
const MAP_STRIPPED = ${config.mapStripped};
const TRANSPARENT = ${config.transparent};

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
renderer.setPixelRatio(1);
renderer.setSize(SIZE, SIZE);
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
// Turntable frames need an alpha channel: the masker gives up on any opaque frame where the
// subject covers < 3.5% of the image (an edge-on flat prop always does) but trusts alpha.
if (TRANSPARENT) renderer.setClearColor(0x000000, 0);
else scene.background = new THREE.Color(0xb8b8b8);

// Reference maps load through TextureLoader; shoot only once they have arrived (or 15 s pass).
let loadsStarted = false;
let loadsDone = false;
const manager = THREE.DefaultLoadingManager;
manager.onStart = () => {
  loadsStarted = true;
};
let giveUp = () => {};
const loaded = new Promise<void>((resolve) => {
  manager.onLoad = () => {
    loadsDone = true;
    resolve();
  };
  giveUp = resolve;
});

const factory = (await import(${JSON.stringify(config.factoryImport)}))[${JSON.stringify(config.exportName)}];
const model = factory({ castShadow: false, receiveShadow: false });
scene.add(model);
setTimeout(giveUp, 15000);

// The pass gate wants map-stripped evidence: procedural maps can flatter a wrong shape, so
// geometry gets reviewed on its own. Neutral matte keeps the light rig that makes form readable.
if (MAP_STRIPPED) {
  const matte = new THREE.MeshStandardMaterial({ color: 0xc9c9c9, roughness: 1, metalness: 0 });
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) mesh.material = matte;
  });
} else {
  // Metal renders pure black with nothing to reflect, so always light it with an environment.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
}

scene.add(new THREE.AmbientLight(0xffffff, 1.5));
const key = new THREE.DirectionalLight(0xffffff, 2.2);
key.position.set(3, 5, 4);
scene.add(key);
const fill = new THREE.DirectionalLight(0xffffff, 0.8);
fill.position.set(-4, 2, -3);
scene.add(fill);

const box = new THREE.Box3().setFromObject(model);
const size = box.getSize(new THREE.Vector3());
const center = box.getCenter(new THREE.Vector3());
const radius = Math.max(size.x, size.y, size.z) * 1.25 || 1;

const camera = new THREE.PerspectiveCamera(40, 1, radius / 100, radius * 100);

function shoot(azimuthDeg: number, elevationDeg: number) {
  const az = (azimuthDeg * Math.PI) / 180;
  const el = (elevationDeg * Math.PI) / 180;
  const dist = radius / Math.tan((camera.fov * Math.PI) / 360);
  camera.position.set(
    center.x + dist * Math.cos(el) * Math.sin(az),
    center.y + dist * Math.sin(el),
    center.z + dist * Math.cos(el) * Math.cos(az),
  );
  camera.lookAt(center);
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL("image/png");
}

const meshes: string[] = [];
const materials = new Set<string>();
const geometries = new Set<string>();
const parts: { name: string; kind: string; module: string; triangles: number }[] = [];
let unnamedMeshes = 0;
model.traverse((o) => {
  const mesh = o as THREE.Mesh;
  if (!mesh.isMesh) return;
  meshes.push(mesh.name || "(unnamed)");
  const index = mesh.geometry.getIndex();
  const triangles = Math.floor((index ? index.count : mesh.geometry.getAttribute("position").count) / 3);
  if (mesh.name) parts.push({ name: mesh.name, kind: "part", module: mesh.name, triangles });
  else unnamedMeshes++;
  geometries.add(mesh.geometry.uuid);
  for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
    materials.add(m.uuid);
  }
});

const sockets: string[] = [];
const pivots: string[] = [];
model.traverse((o) => {
  if (o.name.includes("socket")) sockets.push(o.name);
  if (o.name.endsWith("__pivot")) pivots.push(o.name);
});

// World-space geometry in the shape the executed-geometry gates read (self-intersection,
// swept-arc-gate). World space on purpose: a parent transform can fold a mesh clean in local space.
function exportMeshes() {
  model.updateMatrixWorld(true);
  const out: { name: string; vertices: number[][]; indices: number[] }[] = [];
  const v = new THREE.Vector3();
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.getAttribute("position");
    const vertices: number[][] = [];
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      vertices.push([v.x, v.y, v.z]);
    }
    const index = mesh.geometry.getIndex();
    const indices = index ? Array.from(index.array) : Array.from({ length: pos.count }, (_, i) => i);
    out.push({ name: mesh.name || "(unnamed)", vertices, indices });
  });
  return out;
}

if (loadsStarted) await loaded;

Object.assign(window, {
  __render: {
    shoot,
    exportMeshes,
    parts: { model: model.name || "model", parts, unnamedMeshes, integralMeshes: meshes.length },
    contact: {
      meshCount: meshes.length,
      meshNames: meshes,
      materialCount: materials.size,
      geometryCount: geometries.size,
      sockets,
      pivots,
      boundsSize: [size.x, size.y, size.z],
      texturesLoaded: !loadsStarted || loadsDone,
    },
  },
});
`;
