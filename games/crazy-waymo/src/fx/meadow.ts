import * as THREE from "three";

import { liveQuality } from "../render/quality.ts";
import { trailDistance } from "../render/park-trail.ts";
import { GRID_X, GRID_Z, ROAD_TILE } from "../shared/constants.ts";
import { Rng } from "../shared/rng.ts";
import type { CityModel } from "../world/city.ts";
import { parklandAt } from "../world/land-class.ts";
import { parkPathMaskAt } from "../world/sf-streets.ts";
import { applyWheelBend } from "./wheel-bend.ts";

const tuft = (mobile: boolean) => {
  const points: number[] = [];
  const colors: number[] = [];
  const root = new THREE.Color(0x70_9d_33);
  const tip = new THREE.Color(0xb7_d8_4c);
  const rim = new THREE.Color(0xff_f9_dc);
  const leaf = new THREE.Color(0x76_b9_43);

  for (let i = 0; i < 3; i += 1) {
    const a = (i * Math.PI * 2) / 3;
    const x = Math.sin(a);
    const z = Math.cos(a);
    const left = [x * 0.13 - z * 0.053, 0.092, z * 0.13 + x * 0.053];
    const right = [x * 0.13 + z * 0.053, 0.092, z * 0.13 - x * 0.053];
    points.push(0, -0.035, 0, ...left, ...right, ...left, x * 0.172, 0.184, z * 0.172, ...right);
    colors.push(...root, ...leaf, ...leaf, ...leaf, ...tip, ...leaf);
  }

  for (const side of [-1, 1]) {
    points.push(-0.027, 0, side * 0.022, 0.027, 0, -side * 0.022, 0, 0.361, 0);
    colors.push(...root, ...root, ...leaf);
  }

  const petals = mobile ? 4 : 10;

  const edge = (i: number) => {
    const a = (i * 2 * Math.PI) / petals;
    const r = mobile || i % 2 ? 0.156 : 0.111;

    return [Math.cos(a) * r, 0.347 + Math.sin(a) * r * 0.54, Math.sin(a) * r];
  };

  for (let i = 0; i < petals; i += 1) {
    points.push(0, 0.306, 0, ...edge(i + 1), ...edge(i));
    colors.push(...rim, ...rim, ...rim);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  return geo;
};

const RADIUS = 2;
const WIDTH = 2 * RADIUS + 1;
const CLUSTERS = 4;

interface PatchCell {
  id: number;
  count: number;
  matrices: Float32Array;
  colors: Float32Array;
}

const BLOOMS = [0xff_af_26, 0xff_e9_80, 0xff_77_5b, 0xff_f7_fb, 0xce_9b_ff] as const;

const PACK_STEP = ROAD_TILE / 3;
const PACK_MARGIN = PACK_STEP / Math.SQRT2;

export class Meadow {
  readonly mesh: THREE.InstancedMesh;
  private readonly reach = { value: 25 };
  private readonly time = { value: 0 };
  private readonly rng = new Rng(0);
  private readonly scale = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private readonly color = new THREE.Color();
  private lastX = Infinity;
  private lastZ = Infinity;

  private readonly density: number;
  private readonly cells: PatchCell[];
  private network?: CityModel["network"];

  constructor(mobile: boolean) {
    this.density = mobile ? 5 : 9;
    const capacity = CLUSTERS * this.density;
    this.cells = Array.from({ length: WIDTH * WIDTH }, () => ({
      colors: new Float32Array(capacity * 3),
      count: 0,
      id: -1,
      matrices: new Float32Array(capacity * 16),
    }));

    const mat = new THREE.MeshStandardMaterial({
      roughness: 1,
      side: THREE.DoubleSide,
      vertexColors: true,
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uMeadowReach = this.reach;
      shader.uniforms.uMeadowTime = this.time;

      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vPetal;")
        .replace(
          "#include <color_fragment>",
          `
#include <color_fragment>
if (vPetal.z > 0.5) {
  float disk = dot(vPetal.xy,vPetal.xy);
  float pollen = 1.0-smoothstep(0.0011,0.0021,disk);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(1.0,0.56,0.057),pollen);
}
`,
        )
        .replace(
          "#include <opaque_fragment>",
          `
outgoingLight += diffuseColor.rgb * mix(0.21,0.35,vPetal.z);
#include <opaque_fragment>
`,
        );
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <color_vertex>",
          `
#include <color_vertex>
if (color.r < 0.9) vColor.rgb = color.rgb;
vPetal = vec3(position.xz,step(0.9,color.r)*step(0.31,instanceColor.r));
`,
        )
        .replace(
          "#include <common>",
          "#include <common>\nuniform float uMeadowTime;\nuniform float uMeadowReach;\nvarying vec3 vPetal;",
        )
        .replace(
          "#include <begin_vertex>",
          `
#include <begin_vertex>
vec3 anchor = instanceMatrix[3].xyz;
vec2 habit = fract(anchor.xz * vec2(0.391,0.719) + anchor.zx * 0.17);
transformed.y *= 0.7 + habit.x * 0.86;
transformed.xz *= 0.79 + habit.y * 0.43;
float gust = sin(dot(anchor.xz,vec2(0.54,0.31)) + uMeadowTime * 2.3);
transformed.x += max(0.0,position.y) * (0.14 + 0.13 * gust);
transformed *= 1.0 - smoothstep(uMeadowReach * 0.64,uMeadowReach,distance(cameraPosition,anchor));
`,
        );
      applyWheelBend(shader);
    };

    this.mesh = new THREE.InstancedMesh(tuft(mobile), mat, WIDTH * WIDTH * capacity);
    this.mesh.name = "park-wildflowers";
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(this.mesh.count * 3),
      3,
    ).setUsage(THREE.DynamicDrawUsage);
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    this.mesh.count = 0;
  }

  private sample(city: CityModel, gx: number, gz: number, cell: PatchCell) {
    const { rng, matrix, color } = this;
    cell.id = gx * GRID_Z + gz;
    cell.count = 0;

    if (parklandAt(gx, gz).kind === "none" || parkPathMaskAt(gx, gz)) {
      return;
    }

    const lawn = city.parkLawnAt(gx, gz);

    for (let patch = 0; patch < CLUSTERS; patch += 1) {
      rng.reseed((gx * GRID_Z + gz) * CLUSTERS + patch);
      const span = ROAD_TILE / 2 - 1.7;
      const px = city.worldX(gx) + rng.range(-span, span);
      const centerZ = city.worldZ(gz);
      let pz = centerZ + rng.range(-span, span);
      const distance = trailDistance(px, pz);
      const verge = distance < 4.2;

      if (verge) {
        const side = trailDistance(px, pz + 0.01) > distance ? 1 : -1;
        pz = THREE.MathUtils.clamp(pz + side * (2.82 - distance), centerZ - span, centerZ + span);
      }

      const edge = city.network.nearest(px, pz, 18);

      if (edge && edge.dist < edge.edge.half + 4) {
        continue;
      }

      const tint = rng.pick(BLOOMS);

      const bed = distance < 5 || patch % 2 === 0;
      const radius = bed ? 1.35 : 0.95;

      for (let i = 0; i < this.density; i += 1) {
        const t = rng.range(-1, 1);
        const wx = px + radius * t;
        const wz = pz + (verge ? rng.range(-0.28, 0.42) : 0.5 * t * t + rng.range(-0.65, 0.6));

        if (trailDistance(wx, wz) < 2.45) {
          continue;
        }

        const y = lawn ?? city.heightAt(wx, wz);

        if (
          lawn === undefined &&
          (city.waterHeightAt(wx, wz) !== null || city.surfaceKindAt(wx, wz, y) !== "grass")
        ) {
          continue;
        }

        matrix
          .makeRotationY(rng.range(0, Math.PI * 2))
          .scale(this.scale.setScalar(bed ? rng.range(0.92, 1.49) : rng.range(0.6, 1.12)));
        matrix.setPosition(wx, y, wz);
        matrix.toArray(cell.matrices, cell.count * 16);
        color.setHex(bed && i % 4 !== 3 ? tint : 0x75_ab_3c).toArray(cell.colors, cell.count * 3);
        cell.count += 1;
      }
    }
  }

  update(city: CityModel, x: number, z: number, dt: number) {
    this.time.value += dt;
    const cx = city.gridX(x);
    const cz = city.gridZ(z);

    if (this.network !== city.network) {
      this.network = city.network;
      this.lastX = Infinity;

      for (const cell of this.cells) {
        cell.id = -1;
      }
    }

    const reach = 12 + 13 * liveQuality().detailScale;
    const px = city.worldX(cx) + Math.round((x - city.worldX(cx)) / PACK_STEP) * PACK_STEP;
    const pz = city.worldZ(cz) + Math.round((z - city.worldZ(cz)) / PACK_STEP) * PACK_STEP;

    if (px === this.lastX && pz === this.lastZ && this.reach.value === reach) {
      return;
    }

    this.lastX = px;
    this.lastZ = pz;
    this.reach.value = reach;
    const radiusSquared = (reach + PACK_MARGIN) ** 2;
    const { mesh, matrix, color } = this;
    mesh.count = 0;

    for (let gx = Math.max(0, cx - RADIUS); gx <= Math.min(GRID_X - 1, cx + RADIUS); gx += 1) {
      for (let gz = Math.max(0, cz - RADIUS); gz <= Math.min(GRID_Z - 1, cz + RADIUS); gz += 1) {
        const cell = this.cells[(gx % WIDTH) * WIDTH + (gz % WIDTH)];

        if (!cell) {
          continue;
        }

        if (cell.id !== gx * GRID_Z + gz) {
          this.sample(city, gx, gz, cell);
        }

        for (let i = 0; i < cell.count; i += 1) {
          const dx = (cell.matrices[i * 16 + 12] ?? 0) - px;
          const dz = (cell.matrices[i * 16 + 14] ?? 0) - pz;

          if (dx * dx + dz * dz > radiusSquared) {
            continue;
          }

          matrix.fromArray(cell.matrices, i * 16);
          color.fromArray(cell.colors, i * 3);
          mesh.setMatrixAt(mesh.count, matrix);
          mesh.setColorAt(mesh.count, color);
          mesh.count += 1;
        }
      }
    }

    mesh.visible = mesh.count > 0;

    if (mesh.visible) {
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
      mesh.instanceMatrix.needsUpdate = true;

      if (mesh.instanceColor) {
        mesh.instanceColor.clearUpdateRanges();
        mesh.instanceColor.addUpdateRange(0, mesh.count * 3);
        mesh.instanceColor.needsUpdate = true;
      }

      mesh.computeBoundingSphere();
    }
  }
}
