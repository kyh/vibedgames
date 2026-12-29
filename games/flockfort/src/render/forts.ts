import * as THREE from "three";

import { BRACE_RADIUS, PIECES, PIECE_KINDS } from "../shared/constants.ts";
import type { PieceKind } from "../shared/constants.ts";
import type { Piece, World } from "../sim/world.ts";
import type { Mist } from "./mist.ts";
import { veil } from "./mist.ts";
import type { Models, Stamp } from "./models.ts";
import { painted } from "./shapes.ts";
import { TOYS, boulder, stone } from "./toys.ts";

const ROOM = 440;
const BARS = 160;

interface Look {
  bornAt: number;
  hitAt: number;
  hp: number;
  kind: PieceKind;
}

/** How a piece is drawn, wherever it is drawn: in the field, as a ghost, on a card. */
export const stampsFor = (models: Models) => {
  const paint = veil(painted(), "none", "#ffffff", true);
  const made = new Map<PieceKind, Stamp>();

  for (const kind of PIECE_KINDS) {
    const { honey } = models.stamps;

    if (kind === "honey" && honey) {
      veil(honey.material, "none", "#ffffff", true);
      made.set(kind, honey);
    } else {
      made.set(kind, { base: new THREE.Matrix4(), geometry: TOYS[kind](), material: paint });
    }
  }

  return made;
};

const WORN = new Set<PieceKind>(["bale", "timber", "cobble", "barn"]);

const wearOf = (kind: PieceKind, part: number) => {
  if (!WORN.has(kind) || part > 0.7) {
    return 0;
  }

  return part > 0.36 ? 1 : 2;
};

const barColor = (part: number) => {
  if (part > 0.6) {
    return "#7ee08a";
  }

  return part > 0.3 ? "#ffd45e" : "#ff6b5e";
};

/** Every fort piece on the field: pops up when built, flinches when bitten, wears a bar when hurt. */
export class Forts {
  readonly group = new THREE.Group();
  private readonly meshes = new Map<string, THREE.InstancedMesh>();
  private readonly stamps = new Map<string, Stamp>();
  private readonly looks = new Map<number, Look>();
  private readonly known = new Set<number>();
  private readonly bars: THREE.InstancedMesh;
  private readonly stones: THREE.InstancedMesh;
  readonly rocks: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly tilt = new THREE.Euler();
  private readonly tint = new THREE.Color();

  constructor(stamps: Map<PieceKind, Stamp>) {
    for (const [kind, stamp] of stamps) {
      this.stamps.set(`${kind}0`, stamp);

      for (const wear of WORN.has(kind) ? ([1, 2] as const) : []) {
        this.stamps.set(`${kind}${wear}`, { ...stamp, geometry: TOYS[kind](wear) });
      }
    }

    for (const [key, stamp] of this.stamps) {
      const mesh = new THREE.InstancedMesh(stamp.geometry, stamp.material, ROOM);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.setColorAt(0, this.tint.set("#ffffff"));
      this.meshes.set(key, mesh);
      this.group.add(mesh);
    }

    this.bars = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ depthTest: false, toneMapped: false, transparent: true }),
      BARS * 2,
    );
    this.bars.renderOrder = 5;
    this.bars.frustumCulled = false;
    this.bars.setColorAt(0, this.tint);
    const paint = veil(painted());
    this.stones = new THREE.InstancedMesh(stone(), paint, 40);
    this.stones.castShadow = true;
    this.stones.frustumCulled = false;
    this.rocks = new THREE.InstancedMesh(boulder(), paint, 12);
    this.rocks.castShadow = true;
    this.rocks.frustumCulled = false;
    this.rocks.count = 0;
    this.group.add(this.bars, this.stones, this.rocks);
  }

  /** Brace domes standing now, set by the effects. */
  domes: { x: number; z: number }[] = [];

  reset() {
    this.looks.clear();
    this.known.clear();
  }

  /** Carry a predicted piece's looks over to the real one. */
  rename(from: number, to: number) {
    const look = this.looks.get(from);

    if (look) {
      this.looks.set(to, look);
      this.known.add(to);
    }
  }

  private lookOf(p: Piece, now: number) {
    let look = this.looks.get(p.id);

    if (!look) {
      look = { bornAt: now, hitAt: 0, hp: p.hp, kind: p.kind };
      this.looks.set(p.id, look);
    }

    if (look.kind !== p.kind) {
      Object.assign(look, { bornAt: now, hp: p.hp, kind: p.kind });
    }

    if (p.hp < look.hp - 1) {
      look.hitAt = now;
    }

    look.hp = p.hp;

    return look;
  }

  private shows(p: Piece, mist: Mist) {
    if (this.known.has(p.id)) {
      return true;
    }

    const { size } = PIECES[p.kind];

    for (let cy = p.y; cy < p.y + size; cy += 1) {
      for (let cx = p.x; cx < p.x + size; cx += 1) {
        if (mist.sees(cx, cy)) {
          this.known.add(p.id);

          return true;
        }
      }
    }

    return false;
  }

  /** `fooled`: the viewer is a wolf, to whom a hollow looks like any bale. */
  update(world: World, mist: Mist, now: number, camera: THREE.Camera, fooled: boolean) {
    const counts = new Map<string, number>();
    let bars = 0;

    for (const p of world.pieces.values()) {
      if (!this.shows(p, mist)) {
        continue;
      }

      const part = Math.min(1, p.hp / PIECES[p.kind].hp);
      const guise = fooled && p.kind === "hollow" ? "bale" : p.kind;
      const looks = `${guise}${wearOf(guise, part)}`;
      const mesh = this.meshes.get(looks);
      const stamp = this.stamps.get(looks);
      const n = counts.get(looks) ?? 0;

      if (!mesh || !stamp || n >= ROOM) {
        continue;
      }

      const look = this.lookOf(p, now);
      this.stamp(mesh, n, p, look, stamp.base, now);
      counts.set(looks, n + 1);

      if (part < 0.99 && p.owner !== "" && bars < BARS && mist.sees(p.x, p.y)) {
        this.bar(bars, p, part, camera);
        bars += 1;
      }
    }

    for (const [kind, mesh] of this.meshes) {
      mesh.count = counts.get(kind) ?? 0;
      mesh.instanceMatrix.needsUpdate = true;

      if (mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
      }
    }

    this.bars.count = bars * 2;
    this.bars.instanceMatrix.needsUpdate = true;

    if (this.bars.instanceColor) {
      this.bars.instanceColor.needsUpdate = true;
    }

    this.placeStones(world, mist);

    for (const id of this.looks.keys()) {
      if (!world.pieces.has(id)) {
        this.looks.delete(id);
        this.known.delete(id);
      }
    }
  }

  private guarded(x: number, z: number, now: number) {
    const inside = this.domes.some((d) => Math.hypot(d.x - x, d.z - z) < BRACE_RADIUS);

    return inside ? 0.75 + Math.sin(now * 7) * 0.25 : 0;
  }

  private stamp(
    mesh: THREE.InstancedMesh,
    n: number,
    p: Piece,
    look: Look,
    base: THREE.Matrix4,
    now: number,
  ) {
    const age = Math.max(0, now - look.bornAt);

    const pop = age < 0.4 ? 1 + Math.sin((age / 0.4) * Math.PI * 1.5) * 0.24 * (1 - age / 0.4) : 1;

    const rise = Math.min(1, 0.35 + age * 5);
    const jolt = Math.max(0, 1 - (now - look.hitAt) / 0.22);
    const { hp, size } = PIECES[p.kind];
    const part = Math.min(1, p.hp / hp);
    this.at.set(p.x + size / 2, 0, p.y + size / 2);
    this.tilt.set(
      Math.sin(now * 55) * jolt * 0.09,
      ((p.id * 7) % 4) * (p.kind === "barn" || p.kind === "chime" ? 0 : Math.PI / 2),
      Math.cos(now * 47) * jolt * 0.09 + (1 - part) * 0.05 * (p.id % 2 ? 1 : -1),
    );
    this.turn.setFromEuler(this.tilt);
    this.size.set(pop, pop * rise * (0.95 + part * 0.05), pop);
    this.m.compose(this.at, this.turn, this.size).multiply(base);
    mesh.setMatrixAt(n, this.m);
    const flash = (1 + jolt * 1.4) * (0.8 + part * 0.2);
    const guard = this.guarded(this.at.x, this.at.z, now);
    this.tint.setRGB(flash * (1 + guard * 0.9), flash * (1 + guard * 0.65), flash);
    mesh.setColorAt(n, this.tint);
  }

  private bar(i: number, p: Piece, part: number, camera: THREE.Camera) {
    const { size } = PIECES[p.kind];
    const wide = size === 1 ? 0.9 : 1.5;
    this.at.set(p.x + size / 2, size === 4 ? 3.4 : 2.4, p.y + size / 2);
    this.size.set(wide + 0.14, 0.3, 1);
    this.m.compose(this.at, camera.quaternion, this.size);
    this.bars.setMatrixAt(i * 2, this.m);
    this.bars.setColorAt(i * 2, this.tint.set("#43294f"));
    this.at.x -= (wide * (1 - part)) / 2;
    this.size.set(Math.max(0.02, wide * part), 0.17, 1);
    this.m.compose(this.at, camera.quaternion, this.size);
    this.bars.setMatrixAt(i * 2 + 1, this.m);
    this.bars.setColorAt(i * 2 + 1, this.tint.set(barColor(part)));
  }

  private placeStones(world: World, mist: Mist) {
    let n = 0;

    for (const s of world.stones.values()) {
      if (n < 40 && mist.sees(s.x, s.y)) {
        this.stones.setMatrixAt(n, this.m.makeTranslation(s.x, 0, s.y));
        n += 1;
      }
    }

    this.stones.count = n;
    this.stones.instanceMatrix.needsUpdate = true;
  }
}
