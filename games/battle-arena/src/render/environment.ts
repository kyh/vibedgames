import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { buildDecor } from "../data/decor.ts";
import type { Decor } from "../data/decor.ts";
import { hash2 } from "../data/hash.ts";
import { ARENA, BOSS_HEIGHT, OBSTACLES, SPAWNS, THRONE_TORCHES } from "../data/map.ts";
import { smoothstep, surfaceHeight, terrainHeight } from "../data/terrain.ts";
import { GRID_HALF, HILL_H } from "../data/tiles.ts";
import { FOREST_TIME, HERO_AT, HERO_SHOWN } from "./forest/clay.ts";
import { buildGround, groundMaterials } from "./forest/ground.ts";
import { buildLandmarks, crown } from "./forest/landmarks.ts";
import { Planter } from "./forest/planter.ts";
import { riverGeometry, riverMaterial } from "./forest/water.ts";
import { forestPieces, plantForest } from "./forest/wildwood.ts";
import { isMesh } from "./mesh.ts";
import type { ModelLibrary } from "./models.ts";
import { slotColor } from "./palette.ts";
import { softLightMaterial } from "./soft-light.ts";

/** Standing-tall models scale-to-height (target × decor scale); everything else
 *  keeps native size × scale. (Exported for the map editor, which replicates
 *  this planting math for pickable props.) */
export const TALL_TARGET = new Map<string, number>([
  ["vampire_throne", 2.6],
  ["paladin_statue", 2.6],
]);

const TAU = Math.PI * 2;
const WARN_R = 7;
const WARN_SEE = 14;
const HERO_CHEST = 1.1;

const V_POS = new THREE.Vector3();
const V_SCL = new THREE.Vector3();
const V_ZERO = new THREE.Vector3(0, 0, 0);
const E_ROT = new THREE.Euler(0, 0, 0, "YXZ");
const Q_ROT = new THREE.Quaternion();
const M_SCRATCH = new THREE.Matrix4();
const M_OUT = new THREE.Matrix4();
const BOX_SCRATCH = new THREE.Box3();
const C_SCRATCH = new THREE.Color();

let dotTex: THREE.Texture | null = null;

const softDot = () => {
  if (dotTex) {
    return dotTex;
  }

  const c = document.createElement("canvas");
  c.height = 64;
  c.width = 64;
  const g = c.getContext("2d");

  if (!g) {
    dotTex = new THREE.Texture();

    return dotTex;
  }

  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.7)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  dotTex = new THREE.CanvasTexture(c);

  return dotTex;
};

const driftMaterial = (color: number, size: number, opacity: number, box: number, rise: number) => {
  const mat = new THREE.PointsMaterial({
    blending: THREE.AdditiveBlending,
    color,
    depthWrite: false,
    map: softDot(),
    opacity,
    size,
    transparent: true,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = FOREST_TIME;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace(
        "#include <begin_vertex>",
        `vec3 seed = position;
         vec3 transformed = seed * ${box.toFixed(1)};
         transformed.x += uTime * 0.35 + sin(uTime * 0.6 + seed.y * 40.0) * 0.8;
         transformed.z += uTime * 0.18 + cos(uTime * 0.5 + seed.x * 40.0) * 0.8;
         transformed.xz = mod(transformed.xz - cameraPosition.xz, ${box.toFixed(1)}) + cameraPosition.xz - ${(box / 2).toFixed(1)};
         transformed.y = mod(seed.y * 7.0 + uTime * ${rise.toFixed(2)}, 7.0);`,
      );
  };

  mat.customProgramCacheKey = () => `drift-${box}-${rise}`;

  return mat;
};

const decorMatrix = (d: Decor, box: THREE.Box3) => {
  const tall = d.lie === true ? undefined : TALL_TARGET.get(d.model);
  const bh = Math.max(0.01, box.max.y - box.min.y);
  const s = tall === undefined ? d.scale : (tall * d.scale) / bh;
  E_ROT.set(0, d.rot, d.lie === true ? Math.PI / 2 : 0);
  Q_ROT.setFromEuler(E_ROT);
  V_SCL.set(s, s, s);
  M_SCRATCH.compose(V_ZERO, Q_ROT, V_SCL);
  BOX_SCRATCH.copy(box).applyMatrix4(M_SCRATCH);
  const y = terrainHeight(d.x, d.y) - BOX_SCRATCH.min.y + (d.h ?? 0) - 0.02;
  V_POS.set(d.x, y, d.y);

  return M_OUT.compose(V_POS, Q_ROT, V_SCL);
};

const SHAFTS = [
  { x: 24, y: 24 },
  { x: -16, y: 38 },
  { x: -34, y: 27 },
  { x: 8, y: 48 },
  { x: 27, y: 45 },
] as const;

const WATER_ORDER = -0.75;
const CROWN_UP = 8;
const CROWN_SIZE = 1.15;
const CROWN_GONE = 6.5;
const CROWN_FULL = 13;

export class Environment {
  private crownMesh: THREE.Mesh | null = null;
  private readonly reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)") ?? null;
  private readonly coarse = "matchMedia" in window && window.matchMedia("(pointer:coarse)").matches;
  private readonly flames: THREE.PointLight[] = [];
  private land: THREE.Group | null = null;
  private plants: Planter | null = null;
  private readonly pieces: ReturnType<typeof forestPieces>;
  private readonly soil = groundMaterials();
  private readonly river = riverMaterial();
  private warnRims: THREE.InstancedMesh | null = null;
  private warnLevels: Float32Array = new Float32Array(0);
  private localX = 0;
  private localY = 0;
  private hasLocal = false;
  private homeSlot = -1;
  private lastT = -1;
  private disposed = false;
  private readonly added: THREE.Object3D[] = [];
  private readonly ownedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMats: THREE.Material[] = [];
  private landGeos: THREE.BufferGeometry[] = [];
  private landMats: THREE.Material[] = [];

  private readonly scene: THREE.Scene;
  private readonly lib: ModelLibrary;
  private readonly opts: { decor?: boolean; obstacles?: boolean };

  constructor(
    scene: THREE.Scene,
    lib: ModelLibrary,
    opts: { decor?: boolean; obstacles?: boolean } = {},
  ) {
    this.scene = scene;
    this.lib = lib;
    this.opts = opts;
    this.pieces = forestPieces(this.coarse);
  }

  setup() {
    this.buildLand();

    if (this.opts.obstacles !== false) {
      for (const [i, o] of OBSTACLES.entries()) {
        if (o.model === undefined || o.model === "post" || o.model === "stone") {
          continue;
        }

        const rot = o.model === "paladin_statue" ? Math.atan2(-o.x, -o.y) : i * 0.7;
        this.add(this.place(o.model, o.x, o.y, o.height, rot));
      }
    }

    if (this.opts.decor !== false) {
      this.buildDecorInstanced();
    }

    this.buildBrazier();
    this.buildCrown();
    this.buildBackdrop();
    this.buildShafts();
    this.buildTeamRings();
    this.buildWarnRims();
    this.buildAir();
  }

  private add(o: THREE.Object3D) {
    this.scene.add(o);
    this.added.push(o);
  }

  private buildLand() {
    const land = new THREE.Group();
    const plants = new Planter(this.pieces);
    const ground = buildGround(plants);
    plantForest(plants);
    const marks = buildLandmarks(plants, this.opts.obstacles !== false);
    plants.grow(land);

    for (const { geo, kind } of ground.geometries) {
      const mesh = new THREE.Mesh(geo, this.soil[kind]);
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      land.add(mesh);
    }

    for (const mesh of marks.meshes) {
      land.add(mesh);
    }

    const river = new THREE.Mesh(riverGeometry(), this.river);
    river.receiveShadow = true;
    river.renderOrder = WATER_ORDER;
    land.add(river);

    this.landGeos = [...ground.geometries.map((g) => g.geo), ...marks.geometries, river.geometry];
    this.landMats = marks.materials;
    this.land = land;
    this.plants = plants;
    this.scene.add(land);
  }

  private clearLand() {
    this.plants?.dispose();
    this.land?.removeFromParent();

    for (const g of this.landGeos) {
      g.dispose();
    }

    for (const m of this.landMats) {
      m.dispose();
    }

    this.landGeos = [];
    this.landMats = [];
  }

  /** Regrow the land from TILES — the editor calls this while painting. */
  rebuildFloor() {
    this.clearLand();
    this.buildLand();
  }

  private geoOf(name: string) {
    const tpl = this.lib.instance(name);
    tpl.updateMatrixWorld(true);
    const meshes: THREE.Mesh[] = [];
    tpl.traverse((o) => {
      if (isMesh(o)) {
        meshes.push(o);
      }
    });
    const [mesh] = meshes;

    if (!mesh) {
      return null;
    }

    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    geo.computeBoundingBox();
    const box = geo.boundingBox?.clone() ?? new THREE.Box3();
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;

    if (!mat) {
      return null;
    }

    this.ownedGeos.push(geo);

    return { box, geo, mat, meshCount: meshes.length };
  }

  private buildDecorInstanced() {
    const groups = new Map<string, Decor[]>();

    for (const d of buildDecor()) {
      const g = groups.get(d.model);

      if (g) {
        g.push(d);
      } else {
        groups.set(d.model, [d]);
      }
    }

    for (const [model, items] of groups) {
      const info = this.geoOf(model);

      if (!info) {
        continue;
      }

      if (info.meshCount > 1) {
        for (const d of items) {
          this.add(this.placeScaled(d));
        }

        continue;
      }

      const inst = new THREE.InstancedMesh(info.geo, info.mat, items.length);
      inst.castShadow = true;
      inst.receiveShadow = true;

      for (const [i, d] of items.entries()) {
        inst.setMatrixAt(i, decorMatrix(d, info.box));
      }

      inst.instanceMatrix.needsUpdate = true;
      this.add(inst);
    }
  }

  private buildCrown() {
    const geo = crown();

    const mat = new THREE.MeshStandardMaterial({
      emissive: 0xff_a0_10,
      emissiveIntensity: 0.22,
      roughness: 0.42,
      side: THREE.DoubleSide,
      vertexColors: true,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.scale.setScalar(CROWN_SIZE);
    this.ownedGeos.push(geo);
    this.ownedMats.push(mat);
    this.add(mesh);
    this.crownMesh = mesh;
  }

  private buildBrazier() {
    for (const p of THRONE_TORCHES) {
      this.add(this.place("torch_lit", p.x, p.y, 2, Math.atan2(p.y, p.x)));
    }

    const glow = new THREE.PointLight(0xff_b4_54, 14, 13, 1.7);
    glow.position.set(0, HILL_H + BOSS_HEIGHT + 2.4, 0);
    this.add(glow);
    this.flames.push(glow);
  }

  private buildBackdrop() {
    const parts: THREE.BufferGeometry[] = [];

    for (let k = 0; k < 40; k += 1) {
      const a = (k / 40) * TAU + hash2(k, 5) * 0.12;
      const near = k % 2 === 0;
      const r = near ? 88 + hash2(k, 6) * 10 : 122 + hash2(k, 7) * 26;
      const g = new THREE.SphereGeometry(1, 14, 7, 0, TAU, 0, Math.PI / 2);
      const wide = near ? 15 + hash2(k, 8) * 7 : 26 + hash2(k, 8) * 16;
      g.scale(wide, near ? 7 + hash2(k, 9) * 5 : 17 + hash2(k, 9) * 14, wide);
      g.translate(Math.cos(a) * r, -1.5, Math.sin(a) * r);
      parts.push(g);
    }

    const floor = new THREE.RingGeometry(GRID_HALF - 2, 260, 48, 1);
    floor.rotateX(-Math.PI / 2);
    floor.translate(0, -0.6, 0);
    parts.push(floor);

    const merged: THREE.BufferGeometry | null = mergeGeometries(parts.map((p) => p.toNonIndexed()));

    if (merged === null) {
      return;
    }

    const mat = new THREE.MeshLambertMaterial({ color: 0x2f_7a_46 });
    this.ownedGeos.push(merged);
    this.ownedMats.push(mat);
    this.add(new THREE.Mesh(merged, mat));
  }

  private buildShafts() {
    Q_ROT.setFromAxisAngle(V_POS.set(0.55, 0, -0.83), 0.5);
    const beams: THREE.BufferGeometry[] = [];

    for (const s of SHAFTS) {
      for (const side of [1, -1]) {
        const g = new THREE.CylinderGeometry(1, 2.3, 15, 12, 1, true);
        g.applyQuaternion(Q_ROT);
        g.translate(s.x * side, 6, s.y * side);
        beams.push(g);
      }
    }

    const merged: THREE.BufferGeometry | null = mergeGeometries(beams);

    if (merged === null) {
      return;
    }

    const mat = softLightMaterial(0xff_f0_b8, 0.075);
    this.ownedGeos.push(merged);
    this.ownedMats.push(mat);
    this.add(new THREE.Mesh(merged, mat));
  }

  private buildTeamRings() {
    const geo = new THREE.RingGeometry(3.7, 4.1, 56);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.MeshBasicMaterial({
      depthWrite: false,
      opacity: 0.85,
      transparent: true,
    });

    const inst = new THREE.InstancedMesh(geo, mat, SPAWNS.length);

    for (const [i, sp] of SPAWNS.entries()) {
      M_OUT.makeTranslation(sp.x, terrainHeight(sp.x, sp.y) + 0.22, sp.y);
      inst.setMatrixAt(i, M_OUT);
      inst.setColorAt(i, C_SCRATCH.set(slotColor(sp.slot)));
    }

    this.ownedGeos.push(geo);
    this.ownedMats.push(mat);
    this.add(inst);
  }

  private buildWarnRims() {
    const geo = new THREE.RingGeometry(WARN_R - 0.45, WARN_R, 48);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.MeshBasicMaterial({
      blending: THREE.AdditiveBlending,
      color: 0xff_24_18,
      depthWrite: false,
      transparent: true,
    });

    const inst = new THREE.InstancedMesh(geo, mat, SPAWNS.length);
    this.warnLevels = new Float32Array(SPAWNS.length);

    for (const [i, sp] of SPAWNS.entries()) {
      M_OUT.makeTranslation(sp.x, 0.2, sp.y);
      inst.setMatrixAt(i, M_OUT);
      inst.setColorAt(i, C_SCRATCH.setRGB(0, 0, 0));
    }

    inst.instanceMatrix.needsUpdate = true;

    if (inst.instanceColor) {
      inst.instanceColor.needsUpdate = true;
    }

    this.ownedGeos.push(geo);
    this.ownedMats.push(mat);
    this.warnRims = inst;
    this.add(inst);
  }

  private buildAir() {
    const drift = (n: number, mat: THREE.PointsMaterial) => {
      const seeds = new Float32Array(n * 3);

      for (let i = 0; i < seeds.length; i += 1) {
        seeds[i] = hash2(i, 401);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(seeds, 3));
      const points = new THREE.Points(geo, mat);
      points.frustumCulled = false;
      this.ownedGeos.push(geo);
      this.ownedMats.push(mat);
      this.add(points);
    };

    drift(this.coarse ? 60 : 170, driftMaterial(0xff_f2_b0, 0.13, 0.75, 44, 0.16));
  }

  /** Advance the wind, the river and the drifting air; flicker the fire; pulse
   *  the fountain warning rims. No per-frame allocations, no buffer uploads. */
  update(t: number, camera?: THREE.Camera) {
    const reduced = this.reducedMotion?.matches ?? false;

    for (const f of this.flames) {
      f.intensity = 14 * (reduced ? 0.9 : 0.9 + Math.sin(t * 9) * 0.07 + Math.sin(t * 23) * 0.04);
    }

    const dt = this.lastT < 0 ? 0 : Math.min(0.05, Math.max(0, t - this.lastT));
    this.lastT = t;
    FOREST_TIME.value += reduced ? dt * 0.25 : dt;

    if (camera) {
      this.plants?.cull(camera.position);
    }

    if (this.crownMesh) {
      const bob = reduced ? 0 : Math.sin(t * 1.3) * 0.25;
      this.crownMesh.position.y = HILL_H + BOSS_HEIGHT + CROWN_UP + bob;
      this.crownMesh.rotation.y = reduced ? 0 : t * 0.35;
      const away = camera ? camera.position.distanceTo(this.crownMesh.position) : CROWN_FULL;
      this.crownMesh.scale.setScalar(CROWN_SIZE * smoothstep(CROWN_GONE, CROWN_FULL, away));
      this.crownMesh.visible = away > CROWN_GONE;
    }

    this.pulseWarnRims(t, reduced);
  }

  private warnLevelFor(i: number, sp: { x: number; y: number }) {
    if (i === this.homeSlot) {
      return 0;
    }

    if (this.hasLocal) {
      const d = Math.hypot(this.localX - sp.x, this.localY - sp.y);

      return 0.7 * Math.max(0, 1 - d / WARN_SEE);
    }

    return 0.25;
  }

  private pulseWarnRims(t: number, reduced: boolean) {
    if (!this.warnRims) {
      return;
    }

    let dirty = false;

    for (let i = 0; i < SPAWNS.length; i += 1) {
      const sp = SPAWNS[i];

      if (!sp) {
        continue;
      }

      const level = this.warnLevelFor(i, sp);
      const v = level * (reduced ? 1 : 0.72 + 0.28 * Math.sin(t * 4 + i * 1.1));

      if (Math.abs(v - (this.warnLevels[i] ?? 0)) < 0.005) {
        continue;
      }

      this.warnLevels[i] = v;
      this.warnRims.setColorAt(i, C_SCRATCH.setRGB(v, v, v));
      dirty = true;
    }

    if (dirty && this.warnRims.instanceColor) {
      this.warnRims.instanceColor.needsUpdate = true;
    }
  }

  /** Feed the local player's sim position: drives the fountain warning rims and
   *  what fades out of the camera's way. */
  setLocalPos(x: number, y: number) {
    this.localX = x;
    this.localY = y;
    this.hasLocal = true;
    HERO_AT.value.set(x, surfaceHeight(x, y) + HERO_CHEST, y);
    HERO_SHOWN.value = 1;
  }

  /** The local player's spawn slot — that pad's warning rim stays dark. */
  setHomeSlot(slot: number) {
    this.homeSlot = slot;
  }

  private place(name: string, x: number, y: number, targetHeight: number, rotY: number) {
    const obj = this.lib.instance(name);
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(V_SCL);
    const h = size.y > 0.01 ? size.y : 1;
    obj.scale.setScalar(targetHeight / h);
    const box2 = new THREE.Box3().setFromObject(obj);
    obj.position.set(x, terrainHeight(x, y) - box2.min.y, y);
    obj.rotation.y = rotY;
    obj.traverse((c) => {
      if (isMesh(c)) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });

    return obj;
  }

  private placeScaled(d: Decor) {
    const tall = d.lie === true ? undefined : TALL_TARGET.get(d.model);

    if (tall !== undefined) {
      const obj = this.place(d.model, d.x, d.y, tall * d.scale, d.rot);
      obj.position.y += d.h ?? 0;

      return obj;
    }

    const obj = this.lib.instance(d.model);
    obj.scale.setScalar(d.scale);
    obj.rotation.order = "YXZ";
    obj.rotation.y = d.rot;

    if (d.lie === true) {
      obj.rotation.z = Math.PI / 2;
    }

    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    obj.position.set(d.x, terrainHeight(d.x, d.y) - box.min.y + (d.h ?? 0) - 0.02, d.y);
    obj.traverse((c) => {
      if (isMesh(c)) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });

    return obj;
  }

  /** Tear down everything this environment added: scene objects removed, owned
   *  geometries/materials disposed (library templates are shared — untouched). */
  dispose() {
    if (this.disposed) {
      return;
    }

    this.disposed = true;
    this.clearLand();

    for (const o of this.added) {
      this.scene.remove(o);

      if (o instanceof THREE.InstancedMesh) {
        o.dispose();
      }
    }

    this.added.length = 0;

    for (const p of Object.values(this.pieces)) {
      p.geo.dispose();
      p.mat.dispose();
    }

    for (const g of this.ownedGeos) {
      g.dispose();
    }

    for (const m of [...this.ownedMats, this.soil.earth, this.soil.grass, this.river]) {
      m.dispose();
    }

    this.flames.length = 0;
    this.warnRims = null;
    this.hasLocal = false;
    HERO_SHOWN.value = 0;
    this.lastT = -1;
  }

  static get throneCenter() {
    return { r: ARENA.throne.radius, x: 0, y: 0 };
  }
}
