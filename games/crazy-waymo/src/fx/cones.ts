import type { RigidBody } from "#rapier";
import * as THREE from "three";

import type { ModelCache } from "../assets/loader.ts";
import { modelUrl, PROP_CONE } from "../assets/manifest.ts";
import type { PhysicsWorld } from "../physics/physics-world.ts";
import { ROAD_TILE } from "../shared/constants.ts";
import type { Rng } from "../shared/rng.ts";
import type { CityModel } from "../world/city.ts";
import { toFloat32Attributes } from "../world/conform.ts";
import { isMesh } from "../shared/three-guards.ts";

const COUNT = 64;
const HIT_RADIUS = 1.7;
const REST_SPEED = 0.7;
const REST_TIME = 0.7;
const MAX_FLIGHT_S = 8;

interface ConeState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  quat: THREE.Quaternion;
  body: RigidBody | null;
  restTimer: number;
  flightTime: number;
  mode: "resting" | "physical" | "fading" | "dead";
  fade: number;
}

export class SmashCones {
  readonly mesh: THREE.InstancedMesh;
  private readonly city: CityModel;
  private readonly physics: PhysicsWorld | null;
  private readonly cones: ConeState[] = [];
  private readonly homes: { x: number; y: number; z: number; yaw: number; live: boolean }[] = [];
  private readonly mat4 = new THREE.Matrix4();
  private readonly quat = new THREE.Quaternion();
  private readonly eul = new THREE.Euler();
  private readonly scl = new THREE.Vector3();
  private readonly posV = new THREE.Vector3();

  constructor(cache: ModelCache, city: CityModel, rng: Rng, physics: PhysicsWorld | null = null) {
    this.city = city;
    this.physics = physics;
    const url = modelUrl("props", PROP_CONE);
    const template = cache.instance(url);
    template.updateMatrixWorld(true);
    let geo: THREE.BufferGeometry = new THREE.ConeGeometry(0.3, 0.7, 8);
    let mat: THREE.Material = new THREE.MeshStandardMaterial({ color: 0xe0_64_28 });
    let nodeMatrix = new THREE.Matrix4();
    template.traverse((c) => {
      if (isMesh(c) && c.geometry instanceof THREE.BufferGeometry && !Array.isArray(c.material)) {
        geo = c.geometry;
        mat = c.material;
        nodeMatrix = c.matrixWorld.clone();
      }
    });
    const b = cache.bounds(url);
    const scale = 0.85 / Math.max(b.size.y, 0.001);
    const scaled = geo.clone();
    toFloat32Attributes(scaled);
    scaled.applyMatrix4(nodeMatrix);
    scaled.scale(scale, scale, scale);
    this.mesh = new THREE.InstancedMesh(scaled, mat, COUNT);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;

    const cells = city.roadCells.filter((c) => {
      const cx = (city.plan.sizeX - 1) / 2;
      const cz = (city.plan.sizeZ - 1) / 2;

      return Math.abs(c.gx - cx) + Math.abs(c.gz - cz) > 5;
    });

    let placed = 0;

    while (placed < COUNT && cells.length > 0) {
      const cell = rng.pick(cells);
      const n = Math.min(COUNT - placed, 1 + rng.int(3));
      const side = rng.chance(0.5) ? 1 : -1;
      const hit = city.network.nearest(city.worldX(cell.gx), city.worldZ(cell.gz), ROAD_TILE * 1.2);

      if (!hit) {
        continue;
      }

      const shoulder = hit.edge.half - 1.1;

      for (let i = 0; i < n; i += 1) {
        const along = (i - 1) * 1.3;
        const x = hit.x + hit.tx * along - hit.tz * shoulder * side + rng.range(-0.4, 0.4);
        const z = hit.z + hit.tz * along + hit.tx * shoulder * side + rng.range(-0.4, 0.4);
        this.cones.push({
          body: null,
          fade: 1,
          flightTime: 0,
          mode: "resting",
          quat: new THREE.Quaternion(),
          restTimer: 0,
          x,
          y: city.heightAt(x, z),
          yaw: rng.range(0, Math.PI * 2),
          z,
        });
        placed += 1;
      }
    }

    while (this.cones.length < COUNT) {
      this.cones.push({
        body: null,
        fade: 0,
        flightTime: 0,
        mode: "dead",
        quat: new THREE.Quaternion(),
        restTimer: 0,
        x: 0,
        y: -50,
        yaw: 0,
        z: 0,
      });
    }

    this.homes = this.cones.map((c) => ({
      live: c.mode === "resting",
      x: c.x,
      y: c.y,
      yaw: c.yaw,
      z: c.z,
    }));
    this.writeAll();
  }

  reset() {
    for (let i = 0; i < this.cones.length; i += 1) {
      const c = this.cones[i];
      const h = this.homes[i];

      if (!c || !h) {
        continue;
      }

      this.releaseBody(c);
      c.x = h.x;
      c.y = h.y;
      c.z = h.z;
      c.yaw = h.yaw;
      c.quat.identity();
      c.restTimer = 0;
      c.flightTime = 0;
      c.fade = 1;
      c.mode = h.live ? "resting" : "dead";
    }

    this.writeAll();
  }

  /** TRAILER (src/trailer/): rebase the first `count` cones into a staggered
   *  barricade centred at (cx, cz) spanning along (lineX, lineZ), stagger rows
   *  along (travelX, travelZ). Cones become "resting", so the normal
   *  tryHit → physics-launch path smashes them; reset() restores the seeded
   *  street homes. Normal play never calls this. */
  stageBarricade(
    cx: number,
    cz: number,
    lineX: number,
    lineZ: number,
    travelX: number,
    travelZ: number,
    count = 12,
    gap = 1.15,
  ) {
    const n = Math.min(count, this.cones.length);

    for (let i = 0; i < n; i += 1) {
      const c = this.cones[i];

      if (!c) {
        continue;
      }

      this.releaseBody(c);
      const off = (i - (n - 1) / 2) * gap;
      const stagger = (i % 2) * 1.4;
      const x = cx + lineX * off + travelX * stagger;
      const z = cz + lineZ * off + travelZ * stagger;
      c.x = x;
      c.y = this.city.heightAt(x, z);
      c.z = z;
      c.yaw = (i * 2.4) % (Math.PI * 2);
      c.quat.identity();
      c.restTimer = 0;
      c.flightTime = 0;
      c.fade = 1;
      c.mode = "resting";
    }

    this.writeAll();
  }

  restingPositions() {
    return this.cones.filter((c) => c.mode === "resting").map((c) => ({ x: c.x, z: c.z }));
  }

  tryHit(x: number, z: number, vx: number, vz: number) {
    let hits = 0;

    for (const c of this.cones) {
      if (c.mode !== "resting") {
        continue;
      }

      const dx = c.x - x;
      const dz = c.z - z;

      if (dx * dx + dz * dz > HIT_RADIUS * HIT_RADIUS) {
        continue;
      }

      const sp = Math.hypot(vx, vz);
      const dir = sp > 1 ? { x: vx / sp, z: vz / sp } : { x: dx, z: dz };

      if (this.physics) {
        c.mode = "physical";
        c.restTimer = 0;
        c.flightTime = 0;
        c.body = this.physics.createConeBody(
          c.x,
          c.y + 0.5,
          c.z,
          dir.x * sp * 0.55 + dx * 2,
          5.5 + Math.min(6, sp * 0.12),
          dir.z * sp * 0.55 + dz * 2,
        );
      } else {
        c.mode = "fading";
        c.fade = 1;
      }

      hits += 1;
    }

    return hits;
  }

  update(dt: number) {
    let lo = this.cones.length;
    let hi = -1;

    for (let i = 0; i < this.cones.length; i += 1) {
      const c = this.cones[i];

      if (!c || c.mode === "resting" || c.mode === "dead") {
        continue;
      }

      lo = Math.min(lo, i);
      hi = i;

      if (c.mode === "physical" && c.body) {
        const t = c.body.translation();
        const r = c.body.rotation();
        c.x = t.x;
        c.y = t.y - 0.42;
        c.z = t.z;
        c.quat.set(r.x, r.y, r.z, r.w);
        c.flightTime += dt;
        const v = c.body.linvel();
        const speedSq = v.x * v.x + v.y * v.y + v.z * v.z;
        c.restTimer = speedSq < REST_SPEED * REST_SPEED ? c.restTimer + dt : 0;

        if (c.restTimer > REST_TIME || c.flightTime > MAX_FLIGHT_S || c.y < -12) {
          this.releaseBody(c);
          c.mode = "fading";
          c.fade = 1;
        }
      } else {
        c.fade -= dt / 2.5;

        if (c.fade <= 0) {
          c.mode = "dead";
          c.y = -50;
        }
      }

      this.write(i);
    }

    if (hi >= lo) {
      this.mesh.instanceMatrix.addUpdateRange(lo * 16, (hi - lo + 1) * 16);
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private write(i: number) {
    const c = this.cones[i];

    if (!c) {
      return;
    }

    if (c.mode === "resting") {
      this.eul.set(0, c.yaw, 0);
      this.quat.setFromEuler(this.eul);
    } else {
      this.quat.copy(c.quat);
    }

    const s = c.mode === "fading" ? Math.max(0.001, c.fade) : 1;
    this.scl.set(s, s, s);
    this.posV.set(c.x, c.y, c.z);
    this.mat4.compose(this.posV, this.quat, this.scl);
    this.mesh.setMatrixAt(i, this.mat4);
  }

  private releaseBody(c: ConeState) {
    if (c.body && this.physics) {
      this.physics.remove(c.body);
    }

    c.body = null;
  }

  private writeAll() {
    for (let i = 0; i < this.cones.length; i += 1) {
      this.write(i);
    }

    this.mesh.instanceMatrix.clearUpdateRanges();
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
