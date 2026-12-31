import * as THREE from "three";

import { World } from "../sim/world.ts";
import type { Unit } from "../sim/world.ts";
import { lie } from "./lie.ts";
import { FIELD, painted } from "./paint.ts";
import { crag, drum, part, weld } from "./shapes.ts";

const ROOM = 12;
const CLODS = ["#8a6a4c", "#a07c58", "#75573f", "#b18e6a"] as const;
const PAVING = ["#b9b3a4", "#cfc8b6", "#a59f94"] as const;
const STRAY = 1.1;

const FILL = 1.6;

interface Hole {
  x: number;
  z: number;
  grown: number;
  aim: number;
  since: number;
}

const pit = () => {
  const parts = [part(drum(1.06, 1.12, 0.03, 18), "#8f6e50", { at: [0, 0.03, 0], wobble: 0.08 })];

  for (let i = 0; i < 17; i += 1) {
    const a = i * 0.37 * Math.PI + 0.3;
    const far = 0.92 + (i % 3) * 0.13;
    const size = 0.17 + (i % 4) * 0.045;
    parts.push(
      part(crag(size, i * 2.7), CLODS[i % CLODS.length] ?? CLODS[0], {
        at: [Math.cos(a) * far, size * 0.35, Math.sin(a) * far],
        scale: [1.15, 0.8, 1],
      }),
    );
  }

  for (let i = 0; i < 5; i += 1) {
    const a = i * 1.31 + 0.8;
    parts.push(
      part(crag(0.25, i * 5.1 + 3), PAVING[i % PAVING.length] ?? PAVING[0], {
        at: [Math.cos(a) * 1.16, 0.1, Math.sin(a) * 1.16],
        scale: [1.2, 0.45, 0.9],
        turn: [0.4, a, 0.2],
      }),
    );
  }

  return weld(parts);
};

const SHADE = [
  { color: "#6d4a3a", long: 0.82, z: 0 },
  { color: "#452b30", long: 0.72, z: 0.09 },
  { color: "#24141f", long: 0.58, z: 0.2 },
] as const;

const throat = () =>
  weld(
    SHADE.map(({ color, long, z }, i) =>
      part(new THREE.CircleGeometry(0.9 - i * 0.08, 20), color, {
        at: [0, 0.06 + i * 0.02, z],
        scale: [1, long / 0.9, 1],
        turn: [-Math.PI / 2, 0, 0],
        wash: 0,
      }),
    ),
  );

/** The hole each caught sheep digs: it opens under it and grows with the work done. */
export class Holes {
  readonly group = new THREE.Group();
  private readonly mesh = new THREE.InstancedMesh(pit(), painted(FIELD), ROOM);
  private readonly deep = new THREE.InstancedMesh(
    throat(),
    new THREE.MeshBasicMaterial({ vertexColors: true }),
    ROOM,
  );
  private readonly open = new Map<string, Hole>();
  private old: Hole[] = [];
  private readonly m = new THREE.Matrix4();

  constructor() {
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.deep.instanceMatrix = this.mesh.instanceMatrix;
    this.deep.frustumCulled = false;
    this.deep.count = 0;
    this.group.add(this.mesh, this.deep);
  }

  clear() {
    this.open.clear();
    this.old = [];
    this.mesh.count = 0;
    this.deep.count = 0;
  }

  /** How far a digger has sunk into its own hole. */
  depth(id: string) {
    const hole = this.open.get(id);

    return hole ? Math.max(0, hole.grown - 0.86) * 1.5 + 0.06 : 0;
  }

  /** The sheep is gone; its hole fills in after a while. */
  leave(id: string, now: number) {
    const hole = this.open.get(id);

    if (hole) {
      this.open.delete(id);
      this.old.push(hole);
      hole.aim = 0;
      hole.since = now;
    }
  }

  /** Where a sheep's hole is, or null when it has none. */
  where(id: string) {
    return this.open.get(id) ?? null;
  }

  update(units: Iterable<Unit>, now: number, dt: number) {
    for (const u of units) {
      this.tend(u, now);
    }

    const all = [...this.open.values(), ...this.old].slice(0, ROOM);

    for (const [i, hole] of all.entries()) {
      const wait = hole.aim === 0 && now - hole.since < FILL;
      hole.grown += (wait ? 0 : hole.aim - hole.grown) * (1 - Math.exp(-dt * 9));
      const s = Math.max(0.001, hole.grown);
      this.m.makeScale(s, Math.min(1, s * 1.3), s);
      this.m.setPosition(hole.x, lie(hole.x, hole.z), hole.z);
      this.mesh.setMatrixAt(i, this.m);
    }

    this.old = this.old.filter((h) => h.grown > 0.03);
    this.mesh.count = all.length;
    this.deep.count = all.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private tend(u: Unit, now: number) {
    const hole = this.open.get(u.id);
    const share = u.puff && u.graceUntil < now ? World.digShare(u) : 0;

    if (hole && (share === 0 || Math.hypot(hole.x - u.x, hole.z - u.y) > STRAY)) {
      this.leave(u.id, now);
    }

    if (share > 0.015) {
      const own = this.open.get(u.id) ?? { aim: 0, grown: 0, since: 0, x: u.x, z: u.y };
      own.aim = 0.86 + share * 0.34;
      this.open.set(u.id, own);
    }
  }
}
