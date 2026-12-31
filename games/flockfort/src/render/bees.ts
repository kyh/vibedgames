import * as THREE from "three";

import { lie } from "./lie.ts";
import { painted } from "./paint.ts";
import { ball, part, weld } from "./shapes.ts";

const MOST = 140;
const SWARM = 9;
const FLY = 0.45;
const STAY = 2;
const HOME = 4;
const TAU = Math.PI * 2;

const bee = () =>
  weld([
    part(ball(0.15, 8), "#ffc93c", { scale: [1, 0.9, 1.25], wash: 0.3 }),
    part(ball(0.153, 8), "#4a2f3f", { at: [0, 0, -0.03], scale: [1, 0.92, 0.3], wash: 0 }),
    part(ball(0.12, 8), "#4a2f3f", { at: [0, 0.01, 0.17], wash: 0 }),
    ...[-1, 1].map((x) =>
      part(ball(0.12, 6), "#ffffff", {
        at: [x * 0.13, 0.15, -0.02],
        scale: [1.2, 0.25, 0.75],
        turn: [0, 0, x * 0.5],
        wash: 0,
      }),
    ),
  ]);

/** A hive as the bees see it: its middle, and how high it hangs. */
interface Nest {
  x: number;
  z: number;
  high: number;
}

interface Swarm {
  born: number;
  from: Nest;
  to: () => { x: number; z: number } | undefined;
  last: { x: number; z: number };
}

/** The bees round every hive, and the swarms that chase wolves. */
export class Bees {
  readonly mesh = new THREE.InstancedMesh(bee(), painted(), MOST);
  private readonly swarms: Swarm[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();

  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  reset() {
    this.swarms.length = 0;
  }

  /** Send a swarm out of a hive after whoever `to` follows. */
  send(from: Nest, to: Swarm["to"], now: number) {
    this.swarms.push({ born: now, from, last: { x: from.x, z: from.z }, to });
  }

  update(now: number, nests: Nest[]) {
    this.mesh.count = 0;

    for (const nest of nests) {
      for (let i = 0; i < HOME; i += 1) {
        const a = now * (1.5 + i * 0.23) + i * 1.9 + nest.x;
        const r = 0.95 + Math.sin(now * 1.3 + i * 2.3) * 0.25;
        this.put(
          nest.x + Math.cos(a) * r,
          nest.high + 1 + Math.sin(now * 2.1 + i * 1.7) * 0.4,
          nest.z + Math.sin(a) * r,
          -a,
          0.85,
        );
      }
    }

    for (let i = this.swarms.length - 1; i >= 0; i -= 1) {
      const s = this.swarms[i];

      if (!s || now > s.born + FLY + STAY || now < s.born) {
        this.swarms.splice(i, 1);
      } else {
        this.chase(s, now);
      }
    }

    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private chase(s: Swarm, now: number) {
    const to = s.to();
    s.last = to ? { x: to.x, z: to.z } : s.last;
    const { last } = s;
    const age = now - s.born;
    const gone = THREE.MathUtils.smoothstep(age, FLY + STAY - 0.35, FLY + STAY);

    for (let i = 0; i < SWARM; i += 1) {
      const k = Math.min(1, Math.max(0, (age - i * 0.025) / FLY));
      const near = k * k * (3 - 2 * k);
      const a = now * (6 + (i % 3)) + (i / SWARM) * TAU;
      const r = (0.35 + near * 0.95) * (1 + gone * 1.4);
      const x = s.from.x + (last.x - s.from.x) * near + Math.cos(a) * r;
      const z = s.from.z + (last.z - s.from.z) * near + Math.sin(a) * r * 0.8;
      const wave = Math.sin(now * 9 + i * 2.4) * 0.35;
      const low = s.from.high + 1.2 + (lie(last.x, last.z) + 1.7 - s.from.high - 1.2) * near;

      const face =
        k < 1
          ? Math.atan2(last.x - s.from.x, last.z - s.from.z)
          : Math.atan2(-Math.sin(a), Math.cos(a));

      this.put(x, low + wave + Math.sin(k * Math.PI) * 0.9 + gone, z, face, (1 - gone) * 1.35);
    }
  }

  private put(x: number, y: number, z: number, face: number, size: number) {
    if (this.mesh.count >= MOST) {
      return;
    }

    this.m.compose(
      this.at.set(x, y, z),
      this.turn.setFromAxisAngle(this.up, face),
      this.size.setScalar(size),
    );
    this.mesh.setMatrixAt(this.mesh.count, this.m);
    this.mesh.count += 1;
  }
}
