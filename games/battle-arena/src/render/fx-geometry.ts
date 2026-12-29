import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

const TAU = Math.PI * 2;

const hash11 = (p: number) => {
  let x = (p * 0.1031) % 1;

  if (x < 0) {
    x += 1;
  }

  x *= x + 33.33;
  x *= x + x;

  return x % 1;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);

  return t * t * (3 - 2 * t);
};

const RING_HEIGHTS = [0, 0.22, 0.5, 0.75, 0.92] as const;

export interface CrystalOpts {
  seed?: number;
  sides?: number;
  taper?: number;
  roughness?: number;
  bend?: number;
}

/**
 * One crystal: a tapered, faceted, slightly bent prism.
 *
 * Unit space — base ring on y=0 with a circumscribed radius of 0.5, apex at
 * y=1. An instance scales footprint and height independently, and `local.y`
 * reads straight off as "how far up this crystal am I", which is what the rime
 * banding in the ice material keys off.
 */
export const createCrystalGeometry = ({
  seed = 1,
  sides = 6,
  taper = 0.13,
  roughness = 0.28,
  bend = 0.22,
}: CrystalOpts = {}) => {
  const facets = Math.max(3, Math.round(sides));
  const tipRadius = clamp(taper, 0.01, 0.9);

  const bendAngle = hash11(seed * 1.77) * TAU;
  const bendX = Math.cos(bendAngle);
  const bendZ = Math.sin(bendAngle);
  const axisOffset = (t: number) => bend * 0.5 * t ** 1.6;

  const angles: number[] = [];

  for (let i = 0; i < facets; i += 1) {
    const jitter = (hash11(seed * 3.13 + i * 7.7) - 0.5) * (TAU / facets) * 0.55 * roughness * 3;
    angles.push((i / facets) * TAU + jitter);
  }

  type Pt = readonly [number, number, number];

  const rings: Pt[][] = RING_HEIGHTS.map((t, ringIndex) => {
    const profile = tipRadius + (1 - tipRadius) * (1 - t) ** 1.15;
    const baseR = profile * 0.5;
    const drift = axisOffset(t);
    const y = t + (hash11(seed * 5.9 + ringIndex * 2.3) - 0.5) * 0.06 * roughness * (t > 0 ? 1 : 0);

    return angles.map((angle, i) => {
      const wobble =
        1 +
        (hash11(seed * 11.1 + ringIndex * 13.7 + i * 3.9) - 0.5) *
          roughness *
          1.3 *
          (0.35 + 0.65 * t);

      const r = Math.max(0.002, baseR * wobble);

      return [Math.cos(angle) * r + bendX * drift, y, Math.sin(angle) * r + bendZ * drift] as const;
    });
  });

  const apexDrift = axisOffset(1);

  const apex: Pt = [
    bendX * apexDrift + (hash11(seed * 17.3) - 0.5) * 0.09 * roughness,
    1,
    bendZ * apexDrift + (hash11(seed * 19.7) - 0.5) * 0.09 * roughness,
  ];

  const floorCentre: Pt = [0, 0, 0];

  const positions: number[] = [];

  const push = (p: Pt | undefined) => {
    if (p) {
      positions.push(p[0], p[1], p[2]);
    }
  };

  for (let ring = 0; ring < rings.length - 1; ring += 1) {
    const lower = rings[ring];
    const upper = rings[ring + 1];

    if (!lower || !upper) {
      continue;
    }

    for (let i = 0; i < facets; i += 1) {
      const j = (i + 1) % facets;
      push(lower[i]);
      push(lower[j]);
      push(upper[i]);
      push(lower[j]);
      push(upper[j]);
      push(upper[i]);
    }
  }

  const top = rings.at(-1);
  const [base] = rings;

  if (top && base) {
    for (let i = 0; i < facets; i += 1) {
      const j = (i + 1) % facets;
      push(top[i]);
      push(top[j]);
      push(apex);
      push(floorCentre);
      push(base[j]);
      push(base[i]);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();

  return geometry;
};

/**
 * A short, wide shard — the ankle-height rubble that fills in around the main
 * spikes. Same unit space, so it instances through the identical path.
 */
export const createShardGeometry = (seed = 5, sides = 5) =>
  createCrystalGeometry({
    bend: 0.35,
    roughness: 0.55,
    seed: seed * 2.7 + 41,
    sides,
    taper: 0.22,
  });

const lattice = (ix: number, iy: number, iz: number, seed: number) =>
  hash11(ix * 127.1 + iy * 311.7 + iz * 74.7 + seed * 19.19);

const valueNoise3 = (x: number, y: number, z: number, seed: number) => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;

  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const c000 = lattice(ix, iy, iz, seed);
  const c100 = lattice(ix + 1, iy, iz, seed);
  const c010 = lattice(ix, iy + 1, iz, seed);
  const c110 = lattice(ix + 1, iy + 1, iz, seed);
  const c001 = lattice(ix, iy, iz + 1, seed);
  const c101 = lattice(ix + 1, iy, iz + 1, seed);
  const c011 = lattice(ix, iy + 1, iz + 1, seed);
  const c111 = lattice(ix + 1, iy + 1, iz + 1, seed);

  const x00 = c000 + (c100 - c000) * ux;
  const x10 = c010 + (c110 - c010) * ux;
  const x01 = c001 + (c101 - c001) * ux;
  const x11 = c011 + (c111 - c011) * ux;

  const y0 = x00 + (x10 - x00) * uy;
  const y1 = x01 + (x11 - x01) * uy;

  return y0 + (y1 - y0) * uz;
};

const fbmValue = (x: number, y: number, z: number, seed: number, octaves: number) => {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1;

  for (let i = 0; i < octaves; i += 1) {
    value +=
      amplitude *
      (valueNoise3(x * frequency, y * frequency, z * frequency, seed + i * 7.7) * 2 - 1);
    frequency *= 2.03;
    amplitude *= 0.5;
  }

  return value;
};

export interface RockOpts {
  seed?: number;
  detail?: number;
  lumpiness?: number;
  noiseScale?: number;
  roughness?: number;
  cuts?: number;
  cutDepth?: number;
  craters?: number;
  craterDepth?: number;
  craterSize?: number;
  /** Weld the ball into one soft skin instead of cut facets. */
  smooth?: boolean;
}

const sphereDirection = (a: number, b: number) => {
  const phi = Math.acos(2 * hash11(a) - 1);
  const theta = hash11(b) * TAU;
  const sinPhi = Math.sin(phi);

  return { x: sinPhi * Math.cos(theta), y: Math.cos(phi), z: sinPhi * Math.sin(theta) };
};

const rockBall = (detail: number, smooth: boolean) => {
  const base = new THREE.IcosahedronGeometry(1, clamp(Math.round(detail), 0, 6));

  if (!smooth) {
    return base.index ? base.toNonIndexed() : base;
  }

  base.deleteAttribute("normal");
  base.deleteAttribute("uv");

  return mergeVertices(base, 1e-3);
};

/**
 * A meteor: a fractured, cratered ball of rock. Unit space — an icosphere of
 * radius 1 pushed in and out along its own vertex directions, so `local` reads
 * as a direction on the rock and the lava-seam shader can weld its cracks to
 * the surface instead of letting them swim as it tumbles.
 *
 * The planar cuts are the part that matters: slicing the ball with random
 * half-spaces leaves genuinely flat faces meeting at hard edges, which is what
 * separates this from a displaced sphere. Craters are punched first so a cut
 * can shear one in half.
 */
export const createRockGeometry = ({
  seed = 1,
  detail = 2,
  lumpiness = 0.26,
  noiseScale = 1.5,
  roughness = 0.16,
  cuts = 7,
  cutDepth = 0.2,
  craters = 5,
  craterDepth = 0.18,
  craterSize = 0.5,
  smooth = false,
}: RockOpts = {}) => {
  const geometry = rockBall(detail, smooth);
  const posAttr = geometry.getAttribute("position");

  const planes: { x: number; y: number; z: number; offset: number }[] = [];

  for (let i = 0; i < Math.max(0, Math.round(cuts)); i += 1) {
    const n = sphereDirection(seed * 2.3 + i * 9.1, seed * 5.7 + i * 4.3);
    planes.push({
      ...n,
      offset: 1 - cutDepth * (0.35 + 0.9 * hash11(seed * 13.1 + i * 6.7)),
    });
  }

  const bowls: { x: number; y: number; z: number; radius: number; depth: number }[] = [];

  for (let i = 0; i < Math.max(0, Math.round(craters)); i += 1) {
    const c = sphereDirection(seed * 3.1 + i * 12.9, seed * 7.7 + i * 5.3);
    bowls.push({
      ...c,
      depth: craterDepth * (0.5 + hash11(seed * 17.9 + i * 2.1)),
      radius: Math.max(0.08, craterSize * (0.45 + 0.8 * hash11(seed * 11.3 + i * 3.7))),
    });
  }

  for (let v = 0; v < posAttr.count; v += 1) {
    const x = posAttr.getX(v);
    const y = posAttr.getY(v);
    const z = posAttr.getZ(v);

    let radius = 1;
    radius += fbmValue(x * noiseScale, y * noiseScale, z * noiseScale, seed, 3) * lumpiness;
    radius +=
      fbmValue(x * noiseScale * 4.3, y * noiseScale * 4.3, z * noiseScale * 4.3, seed + 31.7, 2) *
      roughness *
      0.5;

    for (const bowl of bowls) {
      const angle = Math.acos(clamp(x * bowl.x + y * bowl.y + z * bowl.z, -1, 1));
      const q = angle / bowl.radius;

      if (q >= 1.4) {
        continue;
      }

      radius -= bowl.depth * Math.max(0, 1 - q * q);
      radius += bowl.depth * 0.5 * smoothstep(0.72, 1, q) * (1 - smoothstep(1, 1.4, q));
    }

    radius = Math.max(0.35, radius);
    let px = x * radius;
    let py = y * radius;
    let pz = z * radius;

    for (const plane of planes) {
      const over = px * plane.x + py * plane.y + pz * plane.z - plane.offset;

      if (over <= 0) {
        continue;
      }

      px -= plane.x * over;
      py -= plane.y * over;
      pz -= plane.z * over;
    }

    posAttr.setXYZ(v, px, py, pz);
  }

  posAttr.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  return geometry;
};
