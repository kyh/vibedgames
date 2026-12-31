import * as THREE from "three";

import { BRACE_RADIUS, PIECES, PIECE_KINDS } from "../shared/constants.ts";
import type { PieceKind } from "../shared/constants.ts";
import { at as tile } from "../sim/map.ts";
import type { Piece, World } from "../sim/world.ts";
import type { Mist } from "./mist.ts";
import { FIELD, painted } from "./paint.ts";
import { lie } from "./lie.ts";
import { OTHERS, TOYS, boulder, bunting, link, stone } from "./toys.ts";
import type { Wear } from "./toys.ts";
import { hides } from "./hides.ts";
import type { Body, Sees } from "./hides.ts";

const QUARTER = Math.PI / 2;
const ROOM = 440;
const BARS = 3;
const LINES = 160;
const LINKS = 220;

interface Look {
  sankAt: number;
  bornAt: number;
  hitAt: number;
  hp: number;
  kind: PieceKind;
  duck: number;
  wear: Wear;
  hurtAt: number;
}

export type Stamps = Map<PieceKind, THREE.BufferGeometry>;

/** Each whole piece's painted geometry: in the field, as a ghost, on a card. */
export const stampPieces = () => new Map(PIECE_KINDS.map((kind) => [kind, TOYS[kind]()]));

const WORN = new Set<PieceKind>(["bale", "timber", "cobble", "barn"]);

const TALL = new Set<PieceKind>(["barn", "chime", "honey", "lantern"]);
const STRUNG = new Set<PieceKind>(["bale", "timber", "cobble", "hollow"]);

const HEIGHTS = new Map<PieceKind, number>([
  ["bale", 1.02],
  ["hollow", 1.02],
  ["timber", 0.9],
  ["cobble", 0.86],
]);

const TOPS: Record<PieceKind, number> = {
  bale: 1.5,
  barn: 3.5,
  chime: 2.4,
  clover: 1.3,
  cobble: 2.2,
  hollow: 1.6,
  honey: 2.6,
  lantern: 3,
  post: 1.4,
  timber: 1.9,
};

const SHOWN = 2.6;

const BAR_VERT = `
attribute float aPart;
varying vec2 vP;
varying float vPart;
void main() {
  vP = position.xy;
  vPart = aPart;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;

const BAR_FRAG = `
varying vec2 vP;
varying float vPart;
float pill(vec2 p, vec2 half2) {
  vec2 q = abs(p) - half2 + half2.y;
  return length(max(q, 0.0)) - half2.y;
}
void main() {
  vec2 p = vP * vec2(5.4, 1.0);
  float w = fwidth(p.y);
  float body = pill(p, vec2(2.7, 0.5));
  float well = pill(p, vec2(2.5, 0.3));
  vec3 full = vPart > 0.6 ? vec3(0.42, 0.78, 0.3) : vPart > 0.3 ? vec3(0.97, 0.7, 0.2) : vec3(0.92, 0.33, 0.26);
  float left = step(p.x, -2.5 + 5.0 * vPart);
  vec3 c = mix(vec3(0.23, 0.14, 0.25), mix(vec3(0.45, 0.33, 0.44), full, left), 1.0 - smoothstep(-w, w, well));
  gl_FragColor = vec4(c, 1.0 - smoothstep(-w, w, body));
}`;

const wearOf = (kind: PieceKind, part: number) => {
  if (!WORN.has(kind) || part > 0.7) {
    return 0;
  }

  return part > 0.36 ? 1 : 2;
};

/** Every fort piece on the field: pops up when built, flinches when bitten, wears a bar when hurt. */
export class Forts {
  readonly group = new THREE.Group();
  private readonly meshes = new Map<string, THREE.InstancedMesh>();
  private readonly looks = new Map<number, Look>();
  private readonly upright = new Map<number, boolean>();
  private readonly known = new Set<number>();
  private readonly bars: THREE.InstancedMesh;
  private readonly parts = new THREE.InstancedBufferAttribute(new Float32Array(BARS), 1);
  private readonly stones: THREE.InstancedMesh;
  private readonly lines: THREE.InstancedMesh;
  private readonly links: Map<string, THREE.InstancedMesh>;
  private seenAt = 0;
  readonly rocks: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly tilt = new THREE.Euler();
  private readonly tint = new THREE.Color();

  constructor(stamps: Stamps) {
    const paint = painted(FIELD);
    const cuts = new Map<string, THREE.BufferGeometry>();

    for (const [kind, stamp] of stamps) {
      cuts.set(`${kind}0`, stamp);

      for (const wear of WORN.has(kind) ? ([1, 2] as const) : []) {
        cuts.set(`${kind}${wear}`, TOYS[kind](wear));
      }
    }

    for (const [kind, cut] of OTHERS) {
      cuts.set(`${kind}0b`, cut());
    }

    for (const [key, cut] of cuts) {
      const mesh = new THREE.InstancedMesh(cut, paint, ROOM);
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
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        fragmentShader: BAR_FRAG,
        stencilFunc: THREE.NotEqualStencilFunc,
        stencilFuncMask: 1,
        stencilRef: 1,
        stencilWrite: true,
        transparent: true,
        vertexShader: BAR_VERT,
      }),
      BARS,
    );
    this.bars.geometry.setAttribute("aPart", this.parts);
    this.bars.renderOrder = 5;
    this.bars.frustumCulled = false;
    this.stones = new THREE.InstancedMesh(stone(), paint, 40);
    this.stones.castShadow = true;
    this.stones.frustumCulled = false;
    this.rocks = new THREE.InstancedMesh(boulder(), paint, 12);
    this.rocks.castShadow = true;
    this.rocks.frustumCulled = false;
    this.rocks.count = 0;
    this.lines = new THREE.InstancedMesh(bunting(), paint, LINES);
    this.lines.castShadow = true;
    this.lines.frustumCulled = false;
    this.lines.count = 0;
    this.links = new Map(
      (["bale", "timber", "cobble", "ivy"] as const).map((kind) => {
        const mesh = new THREE.InstancedMesh(link(kind), paint, LINKS);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        mesh.count = 0;

        return [kind, mesh];
      }),
    );
    this.group.add(this.bars, this.stones, this.rocks, this.lines, ...this.links.values());
  }

  /** Brace domes standing now, set by the effects. */
  domes: { x: number; z: number }[] = [];

  /** Whom no tall piece may hide. */
  bodies: Body[] = [];

  /** The player's own spot: the walls between it and the camera sit low. */
  hero: { x: number; z: number } | null = null;

  /** Pieces that broke a step further since the last look. */
  cracked: Piece[] = [];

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

  private lookOf(p: Piece, wear: Wear, now: number) {
    let look = this.looks.get(p.id);

    if (!look) {
      look = {
        bornAt: now,
        hitAt: 0,
        sankAt: -9,
        hurtAt: -9,
        hp: p.hp,
        kind: p.kind,
        duck: 0,
        wear,
      };
      this.looks.set(p.id, look);
    }

    if (look.kind !== p.kind) {
      Object.assign(look, { bornAt: now, hp: p.hp, kind: p.kind });
    }

    if (p.hp < look.hp - 1) {
      look.hitAt = now;
      look.hurtAt = now;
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

  private survey(world: World) {
    this.upright.clear();

    const wall = (x: number, y: number) => {
      const kind = world.pieces.get(world.tiles[tile(x, y)] ?? 0)?.kind;

      return kind !== undefined && STRUNG.has(kind);
    };

    for (const { id, kind, x, y } of world.pieces.values()) {
      if (STRUNG.has(kind)) {
        const sides = [wall(x - 1, y) || wall(x - 1, y + 1), wall(x + 2, y) || wall(x + 2, y + 1)];
        const ends = [wall(x, y - 1) || wall(x + 1, y - 1), wall(x, y + 2) || wall(x + 1, y + 2)];
        this.upright.set(id, ends.filter(Boolean).length > sides.filter(Boolean).length);
      }
    }
  }

  private static dress(p: Piece, guise: PieceKind, wear: Wear) {
    const other = wear === 0 && OTHERS.has(guise) && [0, 2, 5].includes((p.x * 3 + p.y * 5) % 7);

    return `${guise}${wear}${other ? "b" : ""}`;
  }

  private static crumbling(p: Piece, look: Look, want: Wear, now: number) {
    const own = 0.03 + ((p.id * 0.37) % 1) * 0.24;
    const waits = now - look.hurtAt < own || now - look.sankAt < 0.14;

    if (want <= look.wear) {
      return want;
    }

    if (waits) {
      return look.wear;
    }

    return look.wear === 0 ? 1 : 2;
  }

  private yawOf(p: Piece) {
    if (p.kind === "barn" || p.kind === "chime") {
      return 0;
    }

    const along = this.upright.get(p.id);
    const own = Math.sin(p.id * 9.1);

    if (along === undefined) {
      return ((p.id * 7) % 4) * QUARTER + own * 0.13;
    }

    return (along ? QUARTER : 0) + (p.id % 2 ? Math.PI : 0) + own * 0.03;
  }

  /** `fooled`: the viewer is a wolf, to whom a hollow looks like any bale. */
  update(
    world: World,
    mist: Mist,
    now: number,
    { camera, sees }: { camera: THREE.Camera; sees: Sees },
    fooled: boolean,
    clear: (x: number, y: number, z: number) => number,
  ) {
    this.survey(world);
    const counts = new Map<string, number>();
    const dt = Math.max(0, Math.min(0.1, now - this.seenAt));
    this.seenAt = now;
    this.cracked = [];
    const hurt: { p: Piece; part: number; at: number }[] = [];

    for (const p of world.pieces.values()) {
      if (!this.shows(p, mist)) {
        continue;
      }

      const part = Math.min(1, p.hp / PIECES[p.kind].hp);
      const guise = fooled && p.kind === "hollow" ? "bale" : p.kind;
      const look = this.lookOf(p, wearOf(guise, part), now);
      const wear = Forts.crumbling(p, look, wearOf(guise, part), now);
      const looks = Forts.dress(p, guise, wear);
      const mesh = this.meshes.get(looks);
      const n = counts.get(looks) ?? 0;

      if (!mesh || n >= ROOM) {
        continue;
      }

      if (wear > look.wear) {
        this.cracked.push(p);
        look.hitAt = now;
        look.sankAt = now;
      }

      look.wear = wear;
      this.crouch(p, look, camera, dt);

      if (!sees(p.x + 1, p.y + 1, 1.6)) {
        continue;
      }

      this.stamp(mesh, n, p, look, now);
      counts.set(looks, n + 1);

      if (part < 0.99 && now - look.hitAt < SHOWN && mist.sees(p.x, p.y)) {
        hurt.push({ at: look.hitAt, p, part });
      }
    }

    for (const [kind, mesh] of this.meshes) {
      mesh.count = counts.get(kind) ?? 0;
      mesh.instanceMatrix.needsUpdate = true;

      if (mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
      }
    }

    this.barsOver(hurt, camera, clear);
    this.stringUp(world, sees, now);
    this.placeStones(world, mist);

    for (const id of this.looks.keys()) {
      if (!world.pieces.has(id)) {
        this.looks.delete(id);
        this.known.delete(id);
      }
    }
  }

  private crouch(p: Piece, look: Look, camera: THREE.Camera, dt: number) {
    const half = PIECES[p.kind].size / 2;

    if (!TALL.has(p.kind)) {
      const want = this.before(p, half) ? 1 : 0;
      look.duck += Math.max(-dt * 2.6, Math.min(dt * 5, want - look.duck));

      return;
    }

    const spot = { tall: TOPS[p.kind] * 0.8, wide: half * 0.8, x: p.x + half, z: p.y + half };
    const want = hides(spot, camera.position, this.bodies) ? 1 : 0;
    look.duck += Math.max(-dt * 2.6, Math.min(dt * 5, want - look.duck));
  }

  private before(p: Piece, half: number) {
    if (!this.hero) {
      return false;
    }

    const deep = p.y + half - this.hero.z;

    return (
      Math.abs(p.x + half - this.hero.x) < half + 0.7 && deep > half * 0.4 && deep < half + 1.3
    );
  }

  private static level(p: Piece, q: Piece) {
    return lie(p.x + 0.5, p.y + 0.5) === lie(q.x + 0.5, q.y + 0.5);
  }

  private stringUp(world: World, sees: Sees, now: number) {
    const corner = new Map<number, Piece>();

    for (const p of world.pieces.values()) {
      if (STRUNG.has(p.kind) && this.known.has(p.id) && p.hp > PIECES[p.kind].hp * 0.36) {
        corner.set(p.x * 1000 + p.y, p);
      }
    }

    let n = 0;

    for (const p of corner.values()) {
      const next = [0, 1, -1]
        .map((d) => corner.get((p.x + 3) * 1000 + p.y + d))
        .find((q) => q !== undefined && Forts.level(p, q));

      const ready = next ? Math.min(this.ageOf(p, now), this.ageOf(next, now)) - 0.4 : -1;

      if (next && ready > 0 && n < LINES && (p.x + p.y * 3) % 5 < 2) {
        this.at.set(p.x + 2.5, lie(p.x + 1, p.y + 1), p.y + 1 + (next.y - p.y) / 2);
        this.size.set(1, Math.min(1, ready * 4), 1);
        this.lines.setMatrixAt(n, this.m.compose(this.at, this.turn.identity(), this.size));
        n += 1;
      }
    }

    this.lines.count = n;
    this.lines.instanceMatrix.needsUpdate = true;
    this.join(corner, sees, now);
  }

  private join(corner: Map<number, Piece>, sees: Sees, now: number) {
    const counts = new Map<string, number>();

    for (const p of corner.values()) {
      const stuff = p.kind === "hollow" ? "bale" : p.kind;

      for (const [dx, dy] of [
        [2, 0],
        [0, 2],
      ] as const) {
        const beside = corner.get((p.x + dx) * 1000 + p.y + dy);
        const next = beside && Forts.level(p, beside) ? beside : undefined;
        const kin = next && (next.kind === "hollow" ? "bale" : next.kind) === stuff;
        const fill = kin === true ? stuff : "ivy";
        const mesh = this.links.get(fill);
        const n = counts.get(fill) ?? 0;
        const ready = next ? Math.min(this.ageOf(p, now), this.ageOf(next, now)) - 0.3 : -1;

        if (mesh && next && ready > 0 && n < LINKS && sees(p.x + 1, p.y + 1, 1.6)) {
          const own = Math.sin(p.id * 3.7 + dx);
          const pop = Math.min(1, ready * 5);
          this.at.set(p.x + 1 + dx / 2, lie(p.x + 1, p.y + 1), p.y + 1 + dy / 2);
          this.turn.setFromEuler(this.tilt.set(0, (dx ? 0 : Math.PI / 2) + own * 0.12, 0));
          this.size.set(1, (1.33 + own * 0.05) * pop, 1);
          mesh.setMatrixAt(n, this.m.compose(this.at, this.turn, this.size));
          counts.set(fill, n + 1);
        }
      }
    }

    for (const [stuff, mesh] of this.links) {
      mesh.count = counts.get(stuff) ?? 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private ageOf(p: Piece, now: number) {
    return now - (this.looks.get(p.id)?.bornAt ?? now);
  }

  private guarded(x: number, z: number, now: number) {
    const inside = this.domes.some((d) => Math.hypot(d.x - x, d.z - z) < BRACE_RADIUS);

    return inside ? 0.75 + Math.sin(now * 7) * 0.25 : 0;
  }

  private stamp(mesh: THREE.InstancedMesh, n: number, p: Piece, look: Look, now: number) {
    const age = Math.max(0, now - look.bornAt);

    const pop = age < 0.4 ? 1 + Math.sin((age / 0.4) * Math.PI * 1.5) * 0.24 * (1 - age / 0.4) : 1;

    const rise = Math.min(1, Math.max(0.02, (age - 0.07) * 7));
    const sink = 1 + 0.42 * Math.max(0, 1 - (now - look.sankAt) / 0.28);
    const jolt = Math.max(0, 1 - (now - look.hitAt) / 0.22);
    const { hp, size } = PIECES[p.kind];
    const part = Math.min(1, p.hp / hp);
    this.at.set(p.x + size / 2, lie(p.x + size / 2, p.y + size / 2), p.y + size / 2);
    this.tilt.set(
      Math.sin(now * 55) * jolt * 0.09,
      this.yawOf(p),
      Math.cos(now * 47) * jolt * 0.09 + (1 - part) * 0.05 * (p.id % 2 ? 1 : -1),
    );
    this.turn.setFromEuler(this.tilt);

    const low = look.duck * look.duck * (3 - 2 * look.duck);
    const high = (HEIGHTS.get(p.kind) ?? 0.92) * (1 - low * 0.46);

    const own = Math.sin(p.id * 5.3 + p.y);
    const wide = pop * (HEIGHTS.has(p.kind) ? 1 : 0.97 + own * 0.04);
    this.size.set(wide, pop * rise * high * sink * (0.95 + part * 0.05), wide);
    this.m.compose(this.at, this.turn, this.size);
    mesh.setMatrixAt(n, this.m);
    const flash = (1 + jolt * 0.55) * (0.8 + part * 0.2) * (0.96 + own * 0.08);
    const guard = this.guarded(this.at.x, this.at.z, now);
    this.tint.setRGB(flash * (1 + guard * 0.3), flash * (1 + guard * 0.22), flash);
    mesh.setColorAt(n, this.tint);
  }

  private barsOver(
    hurt: { p: Piece; part: number; at: number }[],
    camera: THREE.Camera,
    clear: (x: number, y: number, z: number) => number,
  ) {
    const last = hurt.toSorted((a, b) => b.at - a.at).slice(0, BARS);

    for (const [i, { p, part }] of last.entries()) {
      const { size } = PIECES[p.kind];
      const high = TOPS[p.kind] + lie(p.x + size / 2, p.y + size / 2);
      this.at.set(p.x + size / 2, high, p.y + size / 2);
      const wide = (size === 1 ? 1 : 1.5) * Math.max(0.001, clear(this.at.x, this.at.y, this.at.z));
      this.size.set(wide, wide / 5.4, 1);
      this.m.compose(this.at, camera.quaternion, this.size);
      this.bars.setMatrixAt(i, this.m);
      this.parts.setX(i, part);
    }

    this.bars.count = last.length;
    this.bars.instanceMatrix.needsUpdate = true;
    this.parts.needsUpdate = true;
  }

  private placeStones(world: World, mist: Mist) {
    let n = 0;

    for (const s of world.stones.values()) {
      if (n < 40 && mist.sees(s.x, s.y)) {
        this.stones.setMatrixAt(n, this.m.makeTranslation(s.x, lie(s.x, s.y), s.y));
        n += 1;
      }
    }

    this.stones.count = n;
    this.stones.instanceMatrix.needsUpdate = true;
  }
}
