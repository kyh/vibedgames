import * as THREE from "three";

import { WORLD_H, WORLD_W } from "../shared/constants.ts";
import { Rng } from "../shared/rng.ts";
import type { Car } from "../vehicle/car.ts";
import type { CityModel } from "../world/city.ts";
import { GGP_LAKE, STOW_WATER_SEGMENTS, STOW_WATER_Y } from "../world/lake.ts";

const X = (GGP_LAKE.u - 0.5) * WORLD_W;
const Z = (GGP_LAKE.v - 0.5) * WORLD_H;
const WATER = STOW_WATER_Y;

const noOffset = () => 0;

const shoreline = (city: CityModel, angle: number) => {
  const x = GGP_LAKE.ru * Math.cos(angle);
  const z = GGP_LAKE.rv * Math.sin(angle);
  let lo = 0.18;
  let hi = 0.99;

  for (let i = 0; i < 8; i += 1) {
    const radius = (lo + hi) * 0.5;

    if (city.terrain.renderedHeightAt(X + x * radius, Z + z * radius, noOffset) < WATER) {
      lo = radius;
    } else {
      hi = radius;
    }
  }

  return lo;
};

const bankApron = (city: CityModel) => {
  const segments = 112;

  const radii = Array.from({ length: segments }, (_, i) =>
    shoreline(city, (2 * Math.PI * i) / segments),
  );

  const radiusAt = (i: number) => radii[(i + segments) % segments] ?? 0;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < segments; i += 1) {
    const a = (2 * Math.PI * i) / segments;
    const x = GGP_LAKE.ru * Math.cos(a);
    const z = GGP_LAKE.rv * Math.sin(a);

    const radius =
      (radiusAt(i - 2) +
        2 * radiusAt(i - 1) +
        3 * radiusAt(i) +
        2 * radiusAt(i + 1) +
        radiusAt(i + 2)) /
      9;

    const lip =
      Math.min(radius, radiusAt(i) + 0.01) -
      0.042 +
      0.011 * Math.sin(a * 13) +
      0.008 * Math.cos(a * 23);

    for (const [offset, lift] of [
      [-0.032, -0.043],
      [0, 0.045],
      [0.047, 0.102],
      [Math.max(0.105, 1.01 - lip), 0.044],
      [Math.max(0.142, 1.052 - lip), -0.061],
    ] as const) {
      const px = x * (lip + offset);
      const pz = z * (lip + offset);
      const h = city.terrain.renderedHeightAt(X + px, Z + pz, noOffset) - WATER;
      positions.push(px, Math.max(h, 0) + lift, pz);
    }

    for (let ring = 0; ring < 4; ring += 1) {
      const first = i * 5 + ring;
      const next = ((i + 1) % segments) * 5 + ring;
      indices.push(first, next, first + 1, next, next + 1, first + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  return geo;
};

const footingJoints = (city: CityModel) => {
  const caps = new Map<string, THREE.Vector3>();

  for (const solid of city.solids) {
    if (solid.maxY === undefined || Math.abs(solid.maxZ - solid.minZ - 0.8) > 0.001) {
      continue;
    }

    const x = (solid.minX + solid.maxX) / 2 - X;
    const z = (solid.minZ + solid.maxZ) / 2 - Z;

    if (Math.abs(x) > GGP_LAKE.ru + 1 || Math.abs(z) > GGP_LAKE.rv + 1) {
      continue;
    }

    const half = (solid.maxX - solid.minX - 0.8) / 2;
    const yaw = solid.yaw ?? 0;

    for (const side of [-1, 1]) {
      const px = x + side * Math.cos(yaw) * half;
      const pz = z - side * Math.sin(yaw) * half;
      const key = `${Math.round(px * 10)},${Math.round(pz * 10)}`;
      const top = solid.maxY - 1.28 - WATER;

      if ((caps.get(key)?.y ?? -Infinity) < top) {
        caps.set(key, new THREE.Vector3(px, top, pz));
      }
    }
  }

  return caps.values();
};

const garden = (city: CityModel) => {
  const vertices: number[] = [];
  const colors: number[] = [];
  const flow: number[] = [];
  const rng = new Rng(2174);
  const tone = new THREE.Color();

  const append = (part: THREE.BufferGeometry, tint: number, mode = 0) => {
    const pos = part.getAttribute("position");
    const uv = part.getAttribute("uv");
    const normal = part.getAttribute("normal");
    const count = part.index?.count ?? pos.count;
    tone.setHex(tint);

    for (let i = 0; i < count; i += 1) {
      const j = part.index?.getX(i) ?? i;
      vertices.push(pos.getX(j), pos.getY(j), pos.getZ(j));
      const light = mode === 0 ? 0.77 + 0.23 * normal.getY(j) : 1;
      colors.push(tone.r * light, tone.g * light, tone.b * light);
      flow.push(mode > 0 ? mode + uv.getX(j) : mode);
    }

    part.dispose();
  };

  for (let i = 0; i < 12; i += 1) {
    const high = i >= 9;
    const angle = (i * Math.PI * 2) / (high ? 3 : 9);
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const range = high ? 1.5 : 3.7;
    const rise = high ? 4.9 : 1.75;

    const path = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(dx * 0.24, -0.08, dz * 0.24),
      new THREE.Vector3(dx * (range + 0.24) * 0.5, rise * 2, dz * (range + 0.24) * 0.5),
      new THREE.Vector3(dx * range, -0.08, dz * range),
    );

    const jet = new THREE.TubeGeometry(path, 20, high ? 0.106 : 0.072, 4, false);
    const position = jet.getAttribute("position");

    for (let k = 0; k < position.count; k += 1) {
      const t = jet.getAttribute("uv").getX(k);
      const center = path.getPointAt(t);
      const point = new THREE.Vector3().fromBufferAttribute(position, k);
      point.lerp(center, 0.72 * t);
      position.setXYZ(k, point.x, point.y, point.z);
    }

    append(jet, high ? 0xbf_f5_ff : 0x93_df_ff, 1);

    for (let k = 0; k < 9; k += 1) {
      const drop = new THREE.OctahedronGeometry(0.035 + 0.016 * (k % 3));
      const a = k * 2.4 + angle;
      drop
        .scale(1, 1.55, 1)
        .translate(dx * range + 0.28 * Math.cos(a), 0.12, dz * range + 0.28 * Math.sin(a));
      append(drop, 0xe2_fb_ff, 3);
    }
  }

  const sheet = new THREE.CircleGeometry(1, STOW_WATER_SEGMENTS);
  sheet
    .scale(GGP_LAKE.ru, GGP_LAKE.rv, 1)
    .rotateX(-Math.PI / 2)
    .translate(0, 0.012, 0);
  append(sheet, 0xff_ff_ff, -1);
  append(bankApron(city), 0x9e_90_71);

  for (const { x, y, z } of footingJoints(city)) {
    const cap = new THREE.CylinderGeometry(0.48, 0.54, 0.73, 10);
    cap.translate(x, y - 0.301, z);
    append(cap, 0x9e_8c_70);
  }

  for (let j = 0; j < 16; j += 1) {
    const angle = ((j + 0.5) * Math.PI) / 8;

    for (let i = 0; i < 7; i += 1) {
      const a = angle + 0.05 * (i - 3) + rng.range(-0.018, 0.018);

      if (Math.abs(Math.sin(a)) < 0.155) {
        continue;
      }

      const radius = shoreline(city, a) + rng.range(-0.035, 0.02);
      const x = GGP_LAKE.ru * Math.cos(a) * radius;
      const z = GGP_LAKE.rv * Math.sin(a) * radius;
      const y = Math.min(0, city.terrain.renderedHeightAt(X + x, Z + z, noOffset) - WATER) - 0.04;
      const stone = new THREE.DodecahedronGeometry(1, 0);
      const r = rng.range(0.24, 0.69);
      stone
        .scale(r, r * 0.53 - y, r * 0.76)
        .rotateY(a * 3)
        .translate(x, y, z);
      append(stone, rng.pick([0x75_84_8b, 0x9a_95_80, 0xac_b5_ac]));

      for (let k = 0; k < (i % 3 === 0 ? 5 : 0); k += 1) {
        const reed = new THREE.ConeGeometry(0.065, 1, 3, 1, true);
        const h = rng.range(0.36, 1.1);
        reed
          .translate(0, 0.5, 0)
          .scale(1, h - y, 1)
          .rotateZ(rng.range(-0.43, 0.43))
          .rotateY(k * 1.6)
          .translate(x + r * 0.8, y, z);
        append(reed, k % 2 ? 0xad_c9_49 : 0x53_92_42);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute("flow", new THREE.Float32BufferAttribute(flow, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  return geo;
};

export class LakeGarden {
  private readonly hull = { value: new THREE.Vector4() };
  private readonly clock = { value: 0 };
  readonly mesh = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshStandardMaterial({
      roughness: 0.64,
      vertexColors: true,
    }),
  );

  constructor() {
    const { mesh } = this;
    mesh.name = "stow-fountain";
    mesh.visible = false;
    mesh.position.set(X, WATER, Z);
    mesh.material.onBeforeCompile = (shader) => {
      shader.uniforms.uHull = this.hull;
      shader.uniforms.uFountainTime = this.clock;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nattribute float flow;\nvarying float vFlow;\nvarying vec3 vPond;\nuniform float uFountainTime;\nuniform vec4 uHull;",
        )
        .replace(
          "#include <begin_vertex>",
          `
#include <begin_vertex>
vFlow = flow;
vPond = position;
if (flow > 2.5) {
  float phase = fract(uFountainTime*1.85 + dot(floor(position.xz*5.0),vec2(0.23,0.41)));
  transformed.y += 1.45*phase*(1.0-phase)-0.12;
} else if (flow > 0.5) {
  // Pulsing water pressure and wind vary the apex while both ends
  // stay seated in the same ripple. Let the sheltered arcs move less.
  float head = max(0.0, position.y);
  transformed.y += head * 0.055 * sin(2.7*uFountainTime + position.x);
  transformed.z += head * 0.042 * cos(2.6*uFountainTime+position.x*1.6+flow*9.0);
  transformed.x += head * 0.048 * sin(1.9*uFountainTime + position.z);
  transformed += normal * 0.023 * sin(flow*31.4159 - 11.0*uFountainTime);
}
`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying float vFlow;\nvarying vec3 vPond;\nuniform float uFountainTime;\nuniform vec4 uHull;",
        )
        .replace(
          "#include <color_fragment>",
          `
#include <color_fragment>
if (vFlow < -0.5) {
  vec2 p = vPond.xz;
  float wave = sin(dot(p,vec2(1.43,2.2))+uFountainTime*1.4) + sin(p.x*0.9-p.y*3.25-uFountainTime);
  float bank = length(p / vec2(${GGP_LAKE.ru},${GGP_LAKE.rv})) + wave*0.013;
  float shore = smoothstep(0.56,0.94,bank);
  float crest = sin(31.0*bank - 2.0*uFountainTime + wave);
  // Scatter brief narrow highlights independently of wave intersections.
  vec2 tile = p * vec2(0.59,1.55);
  vec2 seed = fract(sin(vec2(dot(floor(tile),vec2(17.3,61.7)),dot(floor(tile),vec2(81.7,23.4))))*1437.5);
  vec2 point = fract(tile) - (0.22 + 0.56*seed);
  float blink = smoothstep(0.74,1.0,sin(2.1*uFountainTime + 36.0*seed.x + wave));
  float glint = blink * (1.0-smoothstep(0.035,0.22,abs(point.x)+1.7*abs(point.y))) * seed.y;
  float foam = smoothstep(0.77,0.92,bank)*smoothstep(0.64,1.0,crest);
  float radius = length(p);
  float ripples = smoothstep(0.56,1.0,sin(7.0*radius-4.4*uFountainTime+wave*1.1));
  foam += ripples*(1.0-smoothstep(3.4,5.4,radius))*0.28;
  diffuseColor.rgb = mix(vec3(0.025,0.19,0.32),vec3(0.115,0.52,0.47),shore);
  diffuseColor.rgb *= 1.0+wave*0.058;
  vec2 boat = p - uHull.xy;
  if(dot(boat,boat)<14.0){
    vec2 axis = uHull.zw;
    vec2 local = vec2(dot(boat,axis.yx*vec2(1.0,-1.0)),dot(boat,axis));
    float distanceToHull = length(vec2(local.x,max(0.0,abs(local.y)-0.61))) + 0.07*wave;
    float foamRing = 1.0-smoothstep(0.045,0.166,abs(distanceToHull-0.97));
    float spread = fract(0.68*uFountainTime);
    float swell = (1.0-spread)*(1.0-smoothstep(0.018,0.083,abs(distanceToHull-1.04-spread*1.47)));
    diffuseColor.rgb += vec3(0.56,0.94,1.0)*(foamRing*(0.67+wave*.15)+swell);
  }
  diffuseColor.rgb += vec3(0.54,0.8,0.79)*(0.32*foam+glint)*(1.0-smoothstep(0.88,0.99,bank));
} else if (vFlow > 0.5) {
  if (vFlow > 1.6 && vFlow < 2.1 && sin(vFlow*87.0-uFountainTime*16.0) < -0.52) discard;
  float glint = smoothstep(0.22,0.96,sin(vFlow*31.4159 - 11.0*uFountainTime));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92,0.99,1.0), glint);
}
`,
        );
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
      if(vFlow>0.5){
        float sparkle=pow(max(0.0,sin(36.0*vFlow-13.0*uFountainTime)),4.0);
        outgoingLight += mix(vec3(0.18,0.43,0.6),vec3(0.89,1.1,1.22),sparkle);
      }
      #include <opaque_fragment>
      `,
      );
    };
  }

  prepare(city: CityModel) {
    this.mesh.geometry.dispose();
    this.mesh.geometry = garden(city);
  }

  update(city: CityModel, camera: THREE.Vector3, dt: number, car: Car) {
    const { mesh } = this;
    mesh.visible =
      mesh.position.distanceToSquared(camera) < 160 ** 2 && city.waterHeightAt(X, Z) === WATER;

    if (!mesh.visible) {
      return;
    }

    if (car.waterContact.kind === "floating") {
      this.hull.value.set(
        car.position.x - X,
        car.position.z - Z,
        Math.sin(car.heading),
        Math.cos(car.heading),
      );
    } else {
      this.hull.value.set(100, 100, 0, 1);
    }

    this.clock.value += dt;
  }
}
