import * as THREE from "three";

import { BRACE_RADIUS, PIECES, TIERS } from "../shared/constants.ts";
import type { PieceKind } from "../shared/constants.ts";
import { at as tile } from "../sim/map.ts";
import { fullHp, isWall } from "../sim/piece.ts";
import type { Piece } from "../sim/piece.ts";
import type { World } from "../sim/world.ts";
import type { Mist } from "./mist.ts";
import { CUT_KEYS, cutOf } from "./cuts.ts";
import { FIELD, painted } from "./paint.ts";
import { lie } from "./lie.ts";
import { JOINS, TABLES, WALLS, boulder, bunting, link, stone } from "./toys.ts";
import type { Join, Wear } from "./toys.ts";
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
  tier: number;
  top: string;
  topAt: number;
  workAt: number;
  duck: number;
  waded: boolean;
  wear: Wear;
  hurtAt: number;
}

const WORN = new Set<PieceKind>([...WALLS.keys(), "keep"]);
const TALL = new Set<PieceKind>(["bell", "coil", "keep", "oak"]);
const SQUARED = new Set<PieceKind>(["bell", "bellows", "burrow", "decoy", "keep", "oak"]);

const HEIGHTS = new Map<PieceKind, number>([
  ["crate", 0.96],
  ["hedge", 1],
  ["hollow", 1.02],
  ["stone", 0.86],
]);

const TOPS: Record<PieceKind, number> = {
  bell: 4.1,
  bellows: 2,
  burrow: 1.5,
  clover: 1.3,
  coil: 3.9,
  crate: 0,
  decoy: 2.1,
  hedge: 0,
  hive: 2.6,
  hollow: 0,
  keep: 4,
  lantern: 3,
  mistpot: 2.1,
  oak: 3.7,
  spikes: 1.3,
  stone: 0,
};

/** How much smaller a thing is drawn on a wall than on the ground. */
export const TOPPER = 0.78;

const LID = 1.07;

const heightOf = (kind: PieceKind) => HEIGHTS.get(kind) ?? 1;

/** How far above its foot a wall's flat top is. */
export const tableOf = (kind: PieceKind, tier: number) =>
  (TABLES.get(kind)?.[tier - 1] ?? 0) * heightOf(kind);

const tallOf = (p: Piece) =>
  (isWall(p.kind) ? tableOf(p.kind, p.tier) + 0.4 : TOPS[p.kind]) +
  (p.top ? TOPS[p.top] * TOPPER : 0);

const SHOWN = 2.6;

const BAR_VERT = `
attribute vec2 aPart;
varying vec2 vP;
varying vec2 vPart;
void main() {
  vP = position.xy;
  vPart = aPart;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;

const BAR_FRAG = `
varying vec2 vP;
varying vec2 vPart;
float pill(vec2 p, vec2 half2) {
  vec2 q = abs(p) - half2 + half2.y;
  return length(max(q, 0.0)) - half2.y;
}
void main() {
  vec2 p = vP * vec2(5.4, 1.0);
  float w = fwidth(p.y);
  float body = pill(p, vec2(2.7, 0.5));
  float well = pill(p, vec2(2.5, 0.3));
  vec3 full = vPart.x > 0.6 ? vec3(0.42, 0.78, 0.3) : vPart.x > 0.3 ? vec3(0.97, 0.7, 0.2) : vec3(0.92, 0.33, 0.26);
  float left = step(p.x, -2.5 + 5.0 * vPart.x);
  float bite = (p.x + 2.5) / 5.0 * vPart.y;
  float notch = abs(bite - floor(bite + 0.5)) * 5.0 / vPart.y;
  float inner = (1.0 - smoothstep(-w, w, well)) * smoothstep(0.08 - w, 0.08 + w, notch);
  vec3 c = mix(vec3(0.23, 0.14, 0.25), mix(vec3(0.45, 0.33, 0.44), full, left), inner);
  gl_FragColor = vec4(c, 1.0 - smoothstep(-w, w, body));
}`;

const wearOf = (kind: PieceKind, part: number) => {
  if (!WORN.has(kind) || part > 0.7) {
    return 0;
  }

  return part > 0.36 ? 1 : 2;
};

const CALM = { high: 1, wide: 1 };

const popped = (age: number) =>
  age < 0.4 ? 1 + Math.sin((age / 0.4) * Math.PI * 1.5) * 0.24 * (1 - age / 0.4) : 1;

const working = (kind: PieceKind, since: number) => {
  if (since < 0 || since > 0.6) {
    return CALM;
  }

  const k = 1 - since / 0.6;

  if (kind === "bellows") {
    const squeeze = Math.sin(Math.min(1, since / 0.16) * (Math.PI / 2)) * k;

    return { high: 1 - squeeze * 0.4, wide: 1 + squeeze * 0.16 };
  }

  const bounce = Math.sin(since * 26) * k * k;

  return { high: 1 + bounce * 0.2, wide: 1 - bounce * 0.12 };
};

/** Every fort piece on the field: pops up when built, flinches when bitten, wears a bar when hurt, one notch a bite. */
export class Forts {
  readonly group = new THREE.Group();
  private readonly meshes = new Map<string, THREE.InstancedMesh>();
  private readonly looks = new Map<number, Look>();
  private readonly upright = new Map<number, boolean>();
  private readonly known = new Set<number>();
  private readonly memory = new Map<number, Piece>();
  private readonly bars: THREE.InstancedMesh;
  private readonly parts = new THREE.InstancedBufferAttribute(new Float32Array(BARS * 2), 2);
  private readonly stones: THREE.InstancedMesh;
  private readonly lines: THREE.InstancedMesh;
  private readonly links: Map<Join, THREE.InstancedMesh>;
  private seenAt = 0;
  readonly rocks: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly tilt = new THREE.Euler();
  private readonly tint = new THREE.Color();
  private readonly white = new THREE.Color("#ffffff");
  private readonly paint = painted(FIELD);

  constructor() {
    const { paint } = this;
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
      JOINS.map((kind) => {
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

  /** Every cut in turn, made before a match asks for it mid-fight. */
  get jobs() {
    return CUT_KEYS.map((key) => () => {
      this.meshOf(key);
    });
  }

  private meshOf(key: string) {
    const known = this.meshes.get(key);
    const cut = known ? undefined : cutOf(key);

    if (!cut) {
      return known;
    }

    const mesh = new THREE.InstancedMesh(cut, this.paint, ROOM);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    mesh.setColorAt(0, this.white);
    this.meshes.set(key, mesh);
    this.group.add(mesh);

    return mesh;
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
    this.memory.clear();
  }

  /** A piece did its work just now: it jumps to it. */
  worked(id: number, now: number) {
    const look = this.looks.get(id);

    if (look) {
      look.workAt = now;
    }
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
        tier: p.tier,
        top: p.top,
        topAt: now,
        workAt: -9,
        duck: 0,
        waded: false,
        wear,
      };
      this.looks.set(p.id, look);
    }

    if (look.tier !== p.tier) {
      Object.assign(look, { bornAt: now - 0.07, hp: p.hp, tier: p.tier, wear });
    }

    if (look.top !== p.top) {
      Object.assign(look, { hp: p.hp, top: p.top, topAt: now, wear });
    }

    if (p.hp < look.hp - 0.1) {
      look.hitAt = now;
      look.hurtAt = now;
    }

    look.hp = p.hp;

    return look;
  }

  /** Every piece the viewer knows of, as it stood when last seen. */
  get remembered() {
    return [...this.memory.values()];
  }

  private recall(world: World, mist: Mist) {
    for (const p of world.pieces.values()) {
      if (Forts.inSight(p, mist)) {
        this.known.add(p.id);
        this.memory.set(p.id, mist.live ? p : { ...p });
      } else if (mist.live && this.known.has(p.id)) {
        this.memory.set(p.id, p);
      }
    }

    for (const [id, p] of this.memory) {
      if (!world.pieces.has(id) && (mist.live || Forts.inSight(p, mist))) {
        this.memory.delete(id);
        this.looks.delete(id);
        this.known.delete(id);
      }
    }
  }

  private static inSight(p: Piece, mist: Mist) {
    const { size } = PIECES[p.kind];

    for (let cy = p.y; cy < p.y + size; cy += 1) {
      for (let cx = p.x; cx < p.x + size; cx += 1) {
        if (mist.sees(cx, cy)) {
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

      return kind !== undefined && isWall(kind);
    };

    for (const { id, kind, x, y } of world.pieces.values()) {
      if (isWall(kind)) {
        const sides = [wall(x - 1, y) || wall(x - 1, y + 1), wall(x + 2, y) || wall(x + 2, y + 1)];
        const ends = [wall(x, y - 1) || wall(x + 1, y - 1), wall(x, y + 2) || wall(x + 1, y + 2)];
        this.upright.set(id, ends.filter(Boolean).length > sides.filter(Boolean).length);
      }
    }
  }

  private static dress(p: Piece, wear: Wear) {
    if (!isWall(p.kind)) {
      return `${p.kind}${wear}`;
    }

    const flat = p.kind === "stone" && p.tier === TIERS;
    const other = flat ? p.top !== "" : [0, 2, 5].includes((p.x * 3 + p.y * 5) % 7);

    return `${p.kind}${p.tier}${wear}${wear === 0 && other ? "b" : ""}`;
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
    if (SQUARED.has(p.kind)) {
      return 0;
    }

    const along = this.upright.get(p.id);
    const own = Math.sin(p.id * 9.1);

    if (along === undefined) {
      return ((p.id * 7) % 4) * QUARTER + own * 0.13;
    }

    if (p.kind === "crate") {
      return 0;
    }

    return (along ? QUARTER : 0) + (p.id % 2 ? Math.PI : 0) + own * 0.03;
  }

  update(
    world: World,
    mist: Mist,
    now: number,
    { camera, sees }: { camera: THREE.Camera; sees: Sees },
    clear: (x: number, y: number, z: number) => number,
  ) {
    this.survey(world);
    this.recall(world, mist);
    const counts = new Map<string, number>();
    const dt = Math.max(0, Math.min(0.1, now - this.seenAt));
    this.seenAt = now;
    this.cracked = [];
    const hurt: { p: Piece; part: number; at: number }[] = [];

    for (const p of this.memory.values()) {
      const part = Math.min(1, p.hp / fullHp(p));
      const look = this.lookOf(p, wearOf(p.kind, part), now);
      const wear = Forts.crumbling(p, look, wearOf(p.kind, part), now);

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

      this.stamp(counts, Forts.dress(p, wear), p, look, now);

      if (part < 0.99 && now - look.hitAt < SHOWN && mist.sees(p.x, p.y)) {
        hurt.push({ at: look.hitAt, p, part });
      }
    }

    for (const [kind, mesh] of this.meshes) {
      mesh.count = counts.get(kind) ?? 0;
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;

      if (mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
      }
    }

    this.barsOver(hurt, camera, clear);
    this.stringUp(sees, now);
    this.placeStones(world, mist);
  }

  private crouch(p: Piece, look: Look, camera: THREE.Camera, dt: number) {
    const half = PIECES[p.kind].size / 2;

    if (!TALL.has(p.kind)) {
      const inside =
        p.kind === "hollow" &&
        this.bodies.some(
          (b) => Math.abs(b.x - p.x - half) < half + 0.3 && Math.abs(b.z - p.y - half) < half + 0.3,
        );

      look.waded = inside || (look.waded && look.duck > 0.05);
      const want = inside || this.before(p, half) ? 1 : 0;
      look.duck += Math.max(-dt * 2.6, Math.min(dt * 5, want - look.duck));

      return;
    }

    const topped = this.bodies.some(
      (b) => p.kind === "keep" && Math.hypot(b.x - p.x - half, b.z - p.y - half) < half,
    );

    if (topped) {
      look.duck = Math.max(0, look.duck - dt * 5);

      return;
    }

    const spot = { tall: tallOf(p) * 0.8, wide: half * 0.8, x: p.x + half, z: p.y + half };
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

  private stringUp(sees: Sees, now: number) {
    const corner = new Map<number, Piece>();

    for (const p of this.memory.values()) {
      if (isWall(p.kind) && p.hp > fullHp(p) * 0.36) {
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
    const counts = new Map<Join, number>();

    for (const p of corner.values()) {
      for (const [dx, dy] of [
        [2, 0],
        [0, 2],
      ] as const) {
        const beside = corner.get((p.x + dx) * 1000 + p.y + dy);
        const next = beside && Forts.level(p, beside) ? beside : undefined;
        const fill = JOINS.find((j) => j === p.kind && j === next?.kind) ?? "ivy";
        const mesh = this.links.get(fill);
        const n = counts.get(fill) ?? 0;
        const ready = next ? Math.min(this.ageOf(p, now), this.ageOf(next, now)) - 0.3 : -1;

        if (mesh && next && ready > 0 && n < LINKS && sees(p.x + 1, p.y + 1, 1.6)) {
          const own = Math.sin(p.id * 3.7 + dx);
          const pop = Math.min(1, ready * 5);
          this.at.set(p.x + 1 + dx / 2, lie(p.x + 1, p.y + 1), p.y + 1 + dy / 2);
          const flush = fill === "crate";
          const sway = flush ? 0 : own * 0.12;
          this.turn.setFromEuler(this.tilt.set(0, (dx ? 0 : Math.PI / 2) + sway, 0));
          const tier = Math.min(p.tier, next.tier);

          const high = flush ? tableOf("crate", tier) / LID : 1.33 + own * 0.05 + (tier - 1) * 0.52;

          this.size.set(1, high * pop, 1);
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

  private stamp(counts: Map<string, number>, key: string, p: Piece, look: Look, now: number) {
    const age = Math.max(0, now - look.bornAt);
    const rise = Math.min(1, Math.max(0.02, (age - 0.07) * 7));
    const sink = 1 + 0.42 * Math.max(0, 1 - (now - look.sankAt) / 0.28);
    const jolt = Math.max(0, 1 - (now - look.hitAt) / 0.22);
    const { size } = PIECES[p.kind];
    const part = Math.min(1, p.hp / fullHp(p));
    this.at.set(p.x + size / 2, lie(p.x + size / 2, p.y + size / 2), p.y + size / 2);
    const lean = (1 - part) * 0.05 * (p.id % 2 ? 1 : -1);
    this.tilt.set(
      Math.sin(now * 55) * jolt * 0.09,
      this.yawOf(p),
      Math.cos(now * 47) * jolt * 0.09 + lean,
    );
    this.turn.setFromEuler(this.tilt);

    const low = look.duck * look.duck * (3 - 2 * look.duck);
    const own = Math.sin(p.id * 5.3 + p.y);

    const high =
      heightOf(p.kind) * (1 - low * (look.waded ? 0.68 : 0.46)) * sink * (0.95 + part * 0.05);

    const pop = popped(age);
    const wide = pop * (isWall(p.kind) ? 1 : 0.97 + own * 0.04);
    const work = isWall(p.kind) ? CALM : working(p.kind, now - look.workAt);
    this.size.set(wide * work.wide, pop * rise * high * work.high, wide * work.wide);
    const flash = (1 + jolt * 0.55) * (0.8 + part * 0.2) * (0.96 + own * 0.08);
    const guard = this.guarded(this.at.x, this.at.z, now);
    this.tint.setRGB(flash * (1 + guard * 0.3), flash * (1 + guard * 0.22), flash);
    this.place(counts, key);

    if (p.top) {
      this.crown(counts, p, p.top, look, { high: pop * rise * high, now });
    }

    if (p.kind === "bell") {
      this.swing(counts, high * pop * rise, now - look.workAt);
    }
  }

  private place(counts: Map<string, number>, key: string) {
    const mesh = this.meshOf(key);
    const n = counts.get(key) ?? 0;

    if (mesh && n < ROOM) {
      mesh.setMatrixAt(n, this.m.compose(this.at, this.turn, this.size));
      mesh.setColorAt(n, this.tint);
      counts.set(key, n + 1);
    }
  }

  private crown(
    counts: Map<string, number>,
    p: Piece,
    top: PieceKind,
    look: Look,
    { high, now }: { high: number; now: number },
  ) {
    const age = now - look.topAt;
    const work = working(top, now - look.workAt);
    const drop = Math.max(0, 1 - age / 0.16);
    const pop = popped(age);
    this.at.y += (TABLES.get(p.kind)?.[p.tier - 1] ?? 1) * high + drop * drop * 1.6;
    this.size.set(TOPPER * work.wide * pop, TOPPER * work.high * pop, TOPPER * work.wide * pop);

    if (SQUARED.has(top)) {
      this.tilt.y = 0;
      this.turn.setFromEuler(this.tilt);
    }

    this.place(counts, `${top}0`);
  }

  private swing(counts: Map<string, number>, high: number, since: number) {
    const force = since < 0 ? 0 : Math.max(0, 1 - since / 2.6);
    this.at.y += 2.62 * high;
    this.tilt.set(Math.sin(since * 7.5) * 0.85 * force * force, 0, 0);
    this.turn.setFromEuler(this.tilt);
    this.size.set(1, high, 1);
    this.place(counts, "clapper");
  }

  private barsOver(
    hurt: { p: Piece; part: number; at: number }[],
    camera: THREE.Camera,
    clear: (x: number, y: number, z: number) => number,
  ) {
    const last = hurt.toSorted((a, b) => b.at - a.at).slice(0, BARS);

    for (const [i, { p, part }] of last.entries()) {
      const { size } = PIECES[p.kind];
      const high = tallOf(p) + 0.3 + lie(p.x + size / 2, p.y + size / 2);
      this.at.set(p.x + size / 2, high, p.y + size / 2);
      const wide = (size === 1 ? 1 : 1.5) * Math.max(0.001, clear(this.at.x, this.at.y, this.at.z));
      this.size.set(wide, wide / 5.4, 1);
      this.m.compose(this.at, camera.quaternion, this.size);
      this.bars.setMatrixAt(i, this.m);
      this.parts.setXY(i, part, fullHp(p));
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
