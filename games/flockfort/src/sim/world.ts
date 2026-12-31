import {
  BITE_DAMAGE,
  BITE_GAP,
  BITE_REACH,
  BITE_WINDUP,
  BRACE_CD,
  BRACE_RADIUS,
  BRACE_TIME,
  BUILD_GAP,
  BUILD_REACH,
  CATCH_PAY,
  DAY,
  FLIGHT,
  GRACE,
  HURL,
  ROOTED,
  WINDED,
  GRID,
  HEAD_START,
  HOWL_CD,
  HOWL_TIME,
  IMPROVES,
  MAX_CLOVERS,
  MAX_PIECES,
  NIGHT,
  PIECES,
  PUFF_SPEED,
  PUP_HALF,
  RESCUE_PAY,
  RESCUE_REACH,
  REGROW,
  ROUND_TIME,
  SHEEP_HALF,
  SHEEP_INCOME,
  SHEEP_LEAP,
  SHEEP_SPEED,
  SHEEP_START,
  TREE_HP,
  WARE_SPECS,
  WOLF_HALF,
  WOLF_INCOME,
  WOLF_LEAP,
  WOLF_SPEED,
  WOLF_START,
} from "../shared/constants.ts";
import type { PieceKind, Ware } from "../shared/constants.ts";
import { makeField } from "./lands.ts";
import { COVER, MID, PEN, TILE, at, denOf, inPen, inside } from "./map.ts";
import type { Field } from "./map.ts";
import { eyesOf, sees } from "./sight.ts";

export type Team = "sheep" | "wolf";

export interface Unit {
  id: string;
  name: string;
  bot: boolean;
  team: Team;
  skin: number;
  x: number;
  y: number;
  face: number;
  /** 0 on the ground, else how far through a leap (0 to 1). */
  air: number;
  /** Where the host last put this body itself: a spawn, the pen, a seat changing hands. */
  homeX: number;
  homeY: number;
  puff: boolean;
  gold: number;
  life: number;
  fangs: number;
  frenzy: number;
  paws: number;
  slowUntil: number;
  hasteUntil: number;
  cloakUntil: number;
  graceUntil: number;
  biteAt: number;
  buildAt: number;
  skillAt: number;
  saves: number;
  catches: number;
  smashed: number;
  owner: string;
  until: number;
}

export interface Piece {
  id: number;
  kind: PieceKind;
  x: number;
  y: number;
  hp: number;
  owner: string;
  slingAt: number;
}

export interface Swing {
  at: number;
  sheep: string;
  piece: number;
  tree: number;
  face: number;
}

export interface Stone {
  id: number;
  x: number;
  y: number;
  until: number;
}

export type WorldEvent =
  | { type: "build"; piece: Piece }
  | { type: "hit"; piece: Piece; by: string }
  | { type: "smash"; piece: Piece; by: string; pay: number }
  | { type: "drop"; piece: Piece }
  | { type: "chop"; x: number; y: number; fell: boolean; by: string }
  | { type: "catch"; id: string; by: string; x: number; y: number }
  | { type: "rescue"; id: string; by: string; x: number; y: number }
  | { type: "swing"; id: string; face: number }
  | { type: "miss"; id: string; x: number; y: number; close: boolean }
  | { type: "brace"; id: string }
  | { type: "howl"; id: string }
  | { type: "boulder"; x: number; y: number; at: number }
  | { type: "honey"; from: number; to: string; x: number; y: number }
  | { type: "buy"; id: string; ware: Ware }
  | { type: "over"; win: Team };

export const newUnit = (id: string, name: string, team: Team, skin: number, bot: boolean) =>
  ({
    air: 0,
    biteAt: 0,
    bot,
    buildAt: 0,
    catches: 0,
    cloakUntil: 0,
    face: 0,
    fangs: 0,
    frenzy: 0,
    gold: team === "sheep" ? SHEEP_START : WOLF_START,
    graceUntil: 0,
    hasteUntil: 0,
    homeX: MID,
    homeY: MID,
    id,
    life: 1,
    name,
    owner: "",
    paws: 0,
    puff: false,
    saves: 0,
    skillAt: 0,
    skin,
    slowUntil: 0,
    smashed: 0,
    team,
    until: 0,
    x: MID,
    y: MID,
  }) satisfies Unit;

const STEP = 0.2;

const ACROSS = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
] as const;

const DEN_ROOM = 4;
const CLIMB = 0.3;
const BOULDER_FALL = 0.75;
const BOULDER_RADIUS = 3.2;
const BOULDER_DAMAGE = 170;
const HONEY_REACH = 8;
const CHIME_REACH = 7;

const scoreOf = (u: Unit) => (u.team === "sheep" ? u.saves * 2 : u.catches * 2 + u.smashed / 20);

/** Who did most for the side that won, if anyone did anything. */
export const starOf = (world: World) => {
  const [best] = [...world.units.values()]
    .filter((u) => !isPup(u) && u.team === world.win && scoreOf(u) > 0)
    .toSorted((a, b) => scoreOf(b) - scoreOf(a));

  return best;
};

export const isPup = (unit: Unit) => unit.owner !== "";

export const halfOf = (unit: Unit) => {
  if (unit.team === "sheep") {
    return SHEEP_HALF;
  }

  return isPup(unit) ? PUP_HALF : WOLF_HALF;
};

/** The round's rules: bodies, fort pieces, bites, rescues and pay. The host steps it; guests mirror it. */
export class World {
  readonly field: Field;
  readonly units = new Map<string, Unit>();
  readonly pieces = new Map<number, Piece>();
  readonly stones = new Map<number, Stone>();
  /** Trees bitten down, by tile, and when each grows back. */
  readonly felled = new Map<number, number>();
  private readonly barkLeft = new Map<number, number>();
  private wood: Uint8Array | null = null;
  readonly tiles: Uint32Array;
  readonly den: { x: number; y: number };
  readonly seed: number;
  readonly go: number;
  nextId = 1;
  braces: { x: number; y: number; until: number }[] = [];
  boulders: { x: number; y: number; at: number; by: string }[] = [];
  howlUntil = 0;
  readonly swings = new Map<string, Swing>();
  win: Team | null = null;
  events: WorldEvent[] = [];

  constructor(seed: number, go: number) {
    this.seed = seed;
    this.go = go;
    this.field = makeField(seed);
    this.tiles = new Uint32Array(GRID * GRID);
    this.den = denOf(seed);
  }

  get huntAt() {
    return this.go + HEAD_START;
  }

  get endAt() {
    return this.go + HEAD_START + ROUND_TIME;
  }

  isNight(now: number) {
    const t = Math.max(0, now - this.go) % (DAY + NIGHT);

    return t >= DAY;
  }

  spawn(unit: Unit, order: number) {
    if (unit.team === "wolf") {
      unit.x = this.den.x + (order - 1) * 2.9;
      unit.y = this.den.y + (order === 1 ? 0.8 : -0.4);
    } else {
      const a = (order / 6) * Math.PI * 2 + 0.4;
      unit.x = MID + Math.cos(a) * 8;
      unit.y = MID + Math.sin(a) * 8;
    }

    unit.face =
      unit.team === "sheep"
        ? Math.atan2(unit.y - MID, unit.x - MID)
        : Math.atan2(MID - unit.y, MID - unit.x);
    World.moor(unit);
    this.units.set(unit.id, unit);
  }

  /** Note where the host put a body, so the player who owns it follows. */
  static moor(unit: Unit) {
    unit.homeX = unit.x;
    unit.homeY = unit.y;
  }

  /** Hand a seat to someone else: a bot's to a late joiner, a leaver's to a bot. */
  reseat(unit: Unit, id: string, to: { bot: boolean; name: string; skin: number }) {
    this.units.delete(unit.id);

    for (const p of this.pieces.values()) {
      if (p.owner === unit.id) {
        p.owner = id;
      }
    }

    for (const u of this.units.values()) {
      if (u.owner === unit.id) {
        u.owner = id;
      }
    }

    Object.assign(unit, to, { air: 0, id, life: unit.life + 1 });
    World.moor(unit);
    this.units.set(id, unit);
  }

  /** What stands on a tile, once felled trees are taken off the field. */
  groundAt(x: number, y: number) {
    if (!inside(x, y) || this.felled.has(at(x, y))) {
      return TILE.grass;
    }

    return this.field.tiles[at(x, y)] ?? TILE.grass;
  }

  /** The height of the ground, in levels. */
  heightAt(x: number, y: number) {
    return this.field.relief.heightAt(x, y);
  }

  private leafy(x: number, y: number) {
    return ACROSS.some(([dx, dy]) => {
      const [a, b] = [this.groundAt(x + dx, y + dy), this.groundAt(x - dx, y - dy)];

      return (a === TILE.tree && b >= TILE.tree) || (b === TILE.tree && a >= TILE.tree);
    });
  }

  private coverNow(x: number, y: number) {
    const ground = this.groundAt(x, y);

    if (ground === TILE.tree || ground === TILE.rock) {
      return COVER.solid;
    }

    return ground === TILE.grass && this.leafy(x, y) ? COVER.leaf : COVER.none;
  }

  /** What hides things on a tile: a trunk or rock, or the leaves where trees meet over a gap. */
  coverAt(x: number, y: number) {
    this.wood ??= Uint8Array.from({ length: GRID * GRID }, (_, i) =>
      this.coverNow(i % GRID, Math.floor(i / GRID)),
    );

    const there = inside(x, y) ? (this.wood[at(x, y)] ?? COVER.none) : COVER.none;

    return there !== COVER.none && this.felled.size > 0 ? this.coverNow(x, y) : there;
  }

  private tileBlocks(x: number, y: number, unit: Unit) {
    if (!inside(x, y)) {
      return true;
    }

    if (this.groundAt(x, y) !== TILE.grass) {
      return true;
    }

    const piece = this.pieces.get(this.tiles[at(x, y)] ?? 0);

    return piece !== undefined && !(piece.kind === "hollow" && unit.team === "sheep");
  }

  fits(unit: Unit, x: number, y: number) {
    const h = halfOf(unit);

    if (
      this.field.relief.broken(
        Math.floor(x - h),
        Math.floor(y - h),
        Math.floor(x + h),
        Math.floor(y + h),
      )
    ) {
      return false;
    }

    for (let cy = Math.floor(y - h); cy <= Math.floor(y + h); cy += 1) {
      for (let cx = Math.floor(x - h); cx <= Math.floor(x + h); cx += 1) {
        if (this.tileBlocks(cx, cy, unit)) {
          return false;
        }
      }
    }

    return true;
  }

  private slide(unit: Unit, dx: number, dy: number) {
    const reach = Math.hypot(dx, dy);

    for (let off = 0.1; off <= 0.55; off += 0.1) {
      for (const side of [-off, off]) {
        const x = unit.x + (dx === 0 ? side : dx);
        const y = unit.y + (dy === 0 ? side : dy);

        if (this.fits(unit, x, y)) {
          const nudge = Math.sign(side) * Math.min(Math.abs(side), reach);
          const nx = unit.x + (dx === 0 ? nudge : 0);
          const ny = unit.y + (dy === 0 ? nudge : 0);

          if (this.fits(unit, nx, ny)) {
            unit.x = nx;
            unit.y = ny;
          }

          return;
        }
      }
    }
  }

  /** Walk a body, one axis at a time, easing it round corners and into gaps. */
  move(unit: Unit, dx: number, dy: number) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / STEP));

    for (let i = 0; i < steps; i += 1) {
      const sx = dx / steps;
      const sy = dy / steps;
      const freeX = sx !== 0 && this.fits(unit, unit.x + sx, unit.y);

      if (freeX) {
        unit.x += sx;
      }

      const freeY = sy !== 0 && this.fits(unit, unit.x, unit.y + sy);

      if (freeY) {
        unit.y += sy;
      }

      if (!freeX && !freeY) {
        if (Math.abs(sx) >= Math.abs(sy)) {
          this.slide(unit, sx, 0);
        } else {
          this.slide(unit, 0, sy);
        }
      }
    }
  }

  speedOf(unit: Unit, now: number) {
    if (unit.team === "wolf" && now < unit.skillAt - HOWL_CD + ROOTED) {
      return 0;
    }

    if (unit.puff) {
      return PUFF_SPEED;
    }

    let speed = unit.team === "wolf" ? WOLF_SPEED * (1 + unit.paws * 0.05) : SHEEP_SPEED;

    if (unit.hasteUntil > now) {
      speed *= 1.35;
    }

    if (unit.slowUntil > now) {
      speed *= 0.6;
    }

    if (unit.team === "sheep" && this.nearChime(unit.x, unit.y)) {
      speed *= 1.12;
    }

    return speed;
  }

  /** One frame of walking: held in the den before the hunt, kept in the pen as a puff. */
  walk(unit: Unit, dx: number, dy: number, dt: number, now: number) {
    const len = Math.hypot(dx, dy);

    if (len < 0.01 || now < this.go || (unit.puff && unit.graceUntil > now)) {
      return;
    }

    const step = (this.speedOf(unit, now) * dt) / Math.max(1, len);
    unit.face = Math.atan2(dy, dx);

    if (unit.puff) {
      unit.x = Math.min(PEN.x1 - 1.6, Math.max(PEN.x0 + 1.6, unit.x + dx * step));
      unit.y = Math.min(PEN.y1 - 1.6, Math.max(PEN.y0 + 1.6, unit.y + dy * step));

      return;
    }

    const { x, y } = unit;
    this.move(unit, dx * step, dy * step);
    const penned = unit.team === "wolf" && now < this.huntAt;

    if (penned && Math.hypot(unit.x - this.den.x, unit.y - this.den.y) > DEN_ROOM) {
      unit.x = x;
      unit.y = y;
    }
  }

  /** The furthest free spot a leap can land on, or null when boxed in. Off a cliff, never up one. */
  leapSpot(unit: Unit) {
    const reach = unit.team === "sheep" ? SHEEP_LEAP : WOLF_LEAP;
    const stood = this.heightAt(unit.x, unit.y);

    for (let d = reach; d >= 1; d -= 0.2) {
      const x = unit.x + Math.cos(unit.face) * d;
      const y = unit.y + Math.sin(unit.face) * d;

      const up = this.heightAt(x, y) - stood > CLIMB;

      if (this.fits(unit, x, y) && !(up && this.field.relief.divides(unit, { x, y }))) {
        return { x, y };
      }
    }

    return null;
  }

  private nearChime(x: number, y: number) {
    for (const p of this.pieces.values()) {
      if (p.kind === "chime" && Math.hypot(p.x + 1 - x, p.y + 1 - y) < CHIME_REACH) {
        return true;
      }
    }

    return false;
  }

  /** Where a piece of this size sits when aimed at a point. */
  static corner(kind: PieceKind, x: number, y: number) {
    const { size } = PIECES[kind];

    return { x: Math.round(x - size / 2), y: Math.round(y - size / 2) };
  }

  private groundFree(x: number, y: number, size: number) {
    const { relief } = this.field;

    if (relief.broken(x, y, x + size - 1, y + size - 1)) {
      return false;
    }

    for (let cy = y; cy < y + size; cy += 1) {
      for (let cx = x; cx < x + size; cx += 1) {
        if (
          !inside(cx, cy) ||
          inPen(cx + 0.5, cy + 0.5, 1) ||
          this.groundAt(cx, cy) !== TILE.grass ||
          relief.isRamp(cx, cy) ||
          (this.tiles[at(cx, cy)] ?? 0) !== 0
        ) {
          return false;
        }
      }
    }

    return true;
  }

  private bodyIn(builder: Unit, x: number, y: number, size: number) {
    return [...this.units.values()].some((other) => {
      const h = halfOf(other);

      return (
        other.id !== builder.id &&
        !other.puff &&
        other.x + h > x &&
        other.x - h < x + size &&
        other.y + h > y &&
        other.y - h < y + size
      );
    });
  }

  /** Why a piece can't go here, or "" when it can. */
  refusal(unit: Unit, kind: PieceKind, x: number, y: number, now: number) {
    const { cost, size } = PIECES[kind];

    if (unit.team !== "sheep" || unit.puff || now < this.go) {
      return "not now";
    }

    if (unit.gold < cost) {
      return "acorns";
    }

    if (Math.hypot(x + size / 2 - unit.x, y + size / 2 - unit.y) > BUILD_REACH + size / 2) {
      return "too far";
    }

    if (!this.groundFree(x, y, size) || this.bodyIn(unit, x, y, size)) {
      return "blocked";
    }

    const own = [...this.pieces.values()].filter((p) => p.owner === unit.id);
    const crowded = kind === "clover" && own.filter((p) => p.kind === kind).length >= MAX_CLOVERS;

    return crowded || own.length >= MAX_PIECES ? "too many" : "";
  }

  setPiece(piece: Piece) {
    this.pieces.set(piece.id, piece);
    const { size } = PIECES[piece.kind];

    for (let cy = piece.y; cy < piece.y + size; cy += 1) {
      for (let cx = piece.x; cx < piece.x + size; cx += 1) {
        this.tiles[at(cx, cy)] = piece.id;
      }
    }

    this.nextId = Math.max(this.nextId, piece.id + 1);
  }

  unsetPiece(id: number) {
    const piece = this.pieces.get(id);

    if (!piece) {
      return;
    }

    const { size } = PIECES[piece.kind];

    for (let cy = piece.y; cy < piece.y + size; cy += 1) {
      for (let cx = piece.x; cx < piece.x + size; cx += 1) {
        if (this.tiles[at(cx, cy)] === id) {
          this.tiles[at(cx, cy)] = 0;
        }
      }
    }

    this.pieces.delete(id);
  }

  build(unit: Unit, kind: PieceKind, x: number, y: number, now: number) {
    if (kind === "timber" || now < unit.buildAt || this.refusal(unit, kind, x, y, now) !== "") {
      return null;
    }

    unit.gold -= PIECES[kind].cost;
    unit.buildAt = now + BUILD_GAP;

    const piece: Piece = {
      hp: PIECES[kind].hp,
      id: this.nextId,
      kind,
      owner: unit.id,
      slingAt: now + 1,
      x,
      y,
    };

    this.setPiece(piece);
    this.events.push({ piece, type: "build" });

    return piece;
  }

  /** Step a body out of a wall it stands in: the shortest way, and backwards when it is a toss-up. */
  unstick(unit: Unit) {
    if (unit.puff || this.fits(unit, unit.x, unit.y)) {
      return false;
    }

    const stood = this.heightAt(unit.x, unit.y);
    let best: { x: number; y: number; score: number } | null = null;

    for (let r = 0.25; r <= 5; r += 0.25) {
      for (let i = 0; i < 16; i += 1) {
        const a = unit.face + (i / 16) * Math.PI * 2;
        const x = unit.x + Math.cos(a) * r;
        const y = unit.y + Math.sin(a) * r;
        const over = Math.abs(this.heightAt(x, y) - stood) > CLIMB * 2 ? 3 : 0;
        const score = r + (1 + Math.cos(a - unit.face)) * 0.6 + over;

        if ((best === null || score < best.score) && this.fits(unit, x, y)) {
          best = { score, x, y };
        }
      }

      if (best && r > best.score) {
        break;
      }
    }

    if (best) {
      unit.x = best.x;
      unit.y = best.y;
    }

    return best !== null;
  }

  private ownNearest(unit: Unit) {
    let best: Piece | null = null;
    let least = BUILD_REACH;

    for (const p of this.pieces.values()) {
      const half = PIECES[p.kind].size / 2;
      const d = Math.hypot(p.x + half - unit.x, p.y + half - unit.y);

      if (p.owner === unit.id && IMPROVES[p.kind] && d < least) {
        best = p;
        least = d;
      }
    }

    return best;
  }

  /** Upgrade a piece in reach: the nearest, unless one is chosen. */
  improve(unit: Unit, chosen = this.ownNearest(unit)) {
    const piece = unit.puff ? null : chosen;
    const next = piece ? IMPROVES[piece.kind] : undefined;

    if (!piece || !next || unit.gold < PIECES[next].cost) {
      return false;
    }

    unit.gold -= PIECES[next].cost;
    piece.kind = next;
    piece.hp = PIECES[next].hp;
    this.events.push({ piece, type: "build" });

    return true;
  }

  removeLast(unit: Unit) {
    let last: Piece | null = null;

    for (const p of this.pieces.values()) {
      if (p.owner === unit.id && (!last || p.id > last.id)) {
        last = p;
      }
    }

    if (last) {
      this.unsetPiece(last.id);
      this.events.push({ piece: last, type: "drop" });
    }
  }

  private damage(piece: Piece, amount: number, by: Unit | undefined, now: number) {
    const half = PIECES[piece.kind].size / 2;

    const braced = this.braces.some(
      (b) => b.until > now && Math.hypot(b.x - piece.x - half, b.y - piece.y - half) < BRACE_RADIUS,
    );

    piece.hp -= braced ? amount / 2 : amount;

    if (piece.hp > 0) {
      this.events.push({ by: by?.id ?? "", piece, type: "hit" });

      return;
    }

    this.unsetPiece(piece.id);
    const pay = Math.ceil(PIECES[piece.kind].cost * 0.5) + 1;
    const payee = by && isPup(by) ? this.units.get(by.owner) : by;

    if (payee) {
      payee.gold += pay;
      payee.smashed += 1;
    }

    this.events.push({ by: payee?.id ?? "", pay, piece, type: "smash" });
  }

  /** The first piece, tree, rock or cliff on the line between two points. */
  barrier(x0: number, y0: number, x1: number, y1: number) {
    if (this.parted({ x: x0, y: y0 }, x1, y1)) {
      return { piece: null, tree: -1 };
    }

    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 6);

    for (let i = 1; i < steps; i += 1) {
      const x = Math.floor(x0 + ((x1 - x0) * i) / steps);
      const y = Math.floor(y0 + ((y1 - y0) * i) / steps);

      if (!inside(x, y)) {
        continue;
      }

      const piece = this.pieces.get(this.tiles[at(x, y)] ?? 0) ?? null;
      const ground = this.groundAt(x, y);

      if (piece || ground === TILE.tree || ground === TILE.rock) {
        return { piece, tree: ground === TILE.tree ? at(x, y) : -1 };
      }
    }

    return null;
  }

  private parted(from: { x: number; y: number }, x: number, y: number) {
    return this.field.relief.divides(from, { x, y });
  }

  /** What a bite would land on: a sheep in the open first, else the closest wall or tree ahead. */
  biteTarget(unit: Unit, face: number) {
    const reach = halfOf(unit) + BITE_REACH;
    let sheep: Unit | null = null;
    let least = reach + SHEEP_HALF;

    for (const other of this.units.values()) {
      if (other.team !== "sheep" || other.puff) {
        continue;
      }

      const d = Math.hypot(other.x - unit.x, other.y - unit.y);
      const turn = Math.cos(Math.atan2(other.y - unit.y, other.x - unit.x) - face);

      if (d < least && (turn > 0.1 || d < 1.3) && !this.barrier(unit.x, unit.y, other.x, other.y)) {
        sheep = other;
        least = d;
      }
    }

    let piece: Piece | null = null;
    let near = reach;

    for (const p of this.pieces.values()) {
      const { size } = PIECES[p.kind];
      const px = Math.min(p.x + size, Math.max(p.x, unit.x));
      const py = Math.min(p.y + size, Math.max(p.y, unit.y));
      const d = Math.hypot(px - unit.x, py - unit.y);
      const turn = Math.cos(Math.atan2(py - unit.y, px - unit.x) - face);

      const inX = Math.min(p.x + size - 0.1, Math.max(p.x + 0.1, unit.x));
      const inY = Math.min(p.y + size - 0.1, Math.max(p.y + 0.1, unit.y));

      if (d - turn * 0.6 < near && turn > 0.3 && d < reach && !this.parted(unit, inX, inY)) {
        piece = p;
        near = d - turn * 0.6;
      }
    }

    const tree = this.treeAhead(unit, face, near);

    return { piece: tree < 0 ? piece : null, sheep, tree };
  }

  private treeAhead(unit: Unit, face: number, within: number) {
    const reach = halfOf(unit) + BITE_REACH;
    let near = within;
    let tree = -1;

    for (let y = Math.floor(unit.y - reach); y <= unit.y + reach; y += 1) {
      for (let x = Math.floor(unit.x - reach); x <= unit.x + reach; x += 1) {
        const px = Math.min(x + 1, Math.max(x, unit.x));
        const py = Math.min(y + 1, Math.max(y, unit.y));
        const d = Math.hypot(px - unit.x, py - unit.y);
        const turn = Math.cos(Math.atan2(py - unit.y, px - unit.x) - face);

        if (
          this.groundAt(x, y) === TILE.tree &&
          turn > 0.5 &&
          d < reach &&
          d - turn * 0.6 < near &&
          !this.parted(unit, x + 0.5, y + 0.5)
        ) {
          tree = at(x, y);
          near = d - turn * 0.6;
        }
      }
    }

    return tree;
  }

  bite(unit: Unit, face: number, now: number) {
    if (unit.team !== "wolf" || now < this.huntAt || now < unit.biteAt || this.win) {
      return false;
    }

    unit.biteAt = now + (BITE_GAP * 0.92) / (1 + unit.frenzy * 0.16);
    unit.cloakUntil = 0;
    const { piece, sheep, tree } = this.biteTarget(unit, face);
    this.swings.set(unit.id, {
      at: now + BITE_WINDUP,
      face,
      piece: piece?.id ?? 0,
      sheep: sheep?.id ?? "",
      tree,
    });
    this.events.push({ face, id: unit.id, type: "swing" });

    return true;
  }

  private landSwings(now: number) {
    for (const [id, swing] of this.swings) {
      const unit = this.units.get(id);

      if (swing.at > now) {
        continue;
      }

      this.swings.delete(id);

      if (unit) {
        this.landSwing(unit, swing, now);
      }
    }
  }

  private landSwing(unit: Unit, swing: Swing, now: number) {
    const sheep = this.units.get(swing.sheep);
    const wall = sheep ? this.barrier(unit.x, unit.y, sheep.x, sheep.y) : null;

    if (sheep && !wall?.piece) {
      const near =
        !wall && Math.hypot(sheep.x - unit.x, sheep.y - unit.y) < halfOf(unit) + BITE_REACH + 0.7;

      const seen = sees(this, eyesOf(this, "wolf", now), "wolf", sheep, now);

      if (near && seen && !sheep.puff && sheep.graceUntil < now) {
        this.capture(sheep, unit, now);
      } else {
        this.events.push({ close: true, id: unit.id, type: "miss", x: sheep.x, y: sheep.y });
      }

      return;
    }

    const piece = wall?.piece ?? this.pieces.get(swing.piece);
    const base = BITE_DAMAGE * (isPup(unit) ? 0.4 : 1) * (1 + unit.fangs * 0.35);
    const amount = base * (this.isNight(now) ? 1.25 : 1);

    if (piece) {
      this.damage(piece, amount, unit, now);
    } else if (swing.tree >= 0) {
      this.chop(swing.tree, amount, unit.id, now);
    } else {
      const x = unit.x + Math.cos(swing.face) * 2;
      const y = unit.y + Math.sin(swing.face) * 2;
      this.events.push({ close: false, id: unit.id, type: "miss", x, y });
    }
  }

  private chop(tile: number, amount: number, by: string, now: number) {
    const x = tile % GRID;
    const y = Math.floor(tile / GRID);

    if (this.groundAt(x, y) !== TILE.tree) {
      return;
    }

    const left = (this.barkLeft.get(tile) ?? TREE_HP) - amount;
    const fell = left <= 0;

    if (fell) {
      this.barkLeft.delete(tile);
      this.felled.set(tile, now + REGROW);
    } else {
      this.barkLeft.set(tile, left);
    }

    this.events.push({ by, fell, type: "chop", x: x + 0.5, y: y + 0.5 });
  }

  private regrow(now: number) {
    for (const [tile, due] of this.felled) {
      const x = tile % GRID;
      const y = Math.floor(tile / GRID);

      const taken =
        (this.tiles[tile] ?? 0) !== 0 ||
        [...this.units.values()].some((u) => Math.hypot(u.x - x - 0.5, u.y - y - 0.5) < 2);

      if (due < now && !taken) {
        this.felled.delete(tile);
      }
    }
  }

  private capture(sheep: Unit, wolf: Unit, now: number) {
    const hunter = isPup(wolf) ? (this.units.get(wolf.owner) ?? wolf) : wolf;
    hunter.gold += CATCH_PAY;
    hunter.catches += 1;
    this.events.push({ by: hunter.id, id: sheep.id, type: "catch", x: sheep.x, y: sheep.y });
    wolf.biteAt = Math.max(wolf.biteAt, now + HURL);
    sheep.puff = true;
    sheep.graceUntil = now + FLIGHT + WINDED;
    sheep.life += 1;
    const spot = this.penSpot(sheep, wolf);
    sheep.x = spot.x;
    sheep.y = spot.y;
    sheep.air = 0;
    World.moor(sheep);

    for (const p of this.pieces.values()) {
      if (p.owner === sheep.id) {
        p.hp = Math.min(p.hp, Math.ceil(PIECES[p.kind].hp / 3));
      }
    }
  }

  private penSpot(sheep: Unit, by: Unit) {
    const puffs = [...this.units.values()].filter((u) => u.puff && u.id !== sheep.id);
    let best = { room: -1, x: MID, y: MID };

    for (let i = 0; i < 7; i += 1) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      const r = i === 6 ? 0 : 2.5;
      const x = MID + Math.cos(a) * r;
      const y = MID + Math.sin(a) * r;
      const clear = Math.min(2.6, ...puffs.map((p) => Math.hypot(p.x - x, p.y - y)));
      const room = clear * 2 + Math.min(5, Math.hypot(by.x - x, by.y - y));

      if (room > best.room + 0.01) {
        best = { room, x, y };
      }
    }

    return best;
  }

  private rescues(now: number) {
    for (const puff of this.units.values()) {
      if (!puff.puff || puff.graceUntil > now) {
        continue;
      }

      for (const friend of this.units.values()) {
        if (
          friend.team === "sheep" &&
          !friend.puff &&
          Math.hypot(friend.x - puff.x, friend.y - puff.y) < RESCUE_REACH
        ) {
          puff.puff = false;
          puff.life += 1;
          World.moor(puff);
          puff.graceUntil = now + GRACE;
          friend.saves += 1;
          friend.gold += RESCUE_PAY;
          this.events.push({ by: friend.id, id: puff.id, type: "rescue", x: puff.x, y: puff.y });
          break;
        }
      }
    }
  }

  skill(unit: Unit, now: number) {
    const from = unit.team === "wolf" ? this.huntAt : this.go;

    if (now < unit.skillAt || unit.puff || now < from) {
      return false;
    }

    if (unit.team === "sheep") {
      unit.skillAt = now + BRACE_CD;
      this.braces.push({ until: now + BRACE_TIME, x: unit.x, y: unit.y });
      this.events.push({ id: unit.id, type: "brace" });
    } else {
      unit.skillAt = now + HOWL_CD;
      this.howlUntil = now + HOWL_TIME;
      this.events.push({ id: unit.id, type: "howl" });
    }

    return true;
  }

  static priceOf(unit: Unit, ware: Ware) {
    const spec = WARE_SPECS[ware];

    if (ware === "fangs" || ware === "frenzy" || ware === "paws") {
      return unit[ware] >= spec.max ? Infinity : spec.cost * (unit[ware] + 1);
    }

    return spec.cost;
  }

  buy(unit: Unit, ware: Ware, x: number, y: number, now: number) {
    const price = World.priceOf(unit, ware);

    if (unit.team !== "wolf" || isPup(unit) || unit.gold < price || now < this.go) {
      return false;
    }

    unit.gold -= price;

    switch (ware) {
      case "fangs":
      case "frenzy":
      case "paws": {
        unit[ware] += 1;
        break;
      }

      case "boulder": {
        const d = Math.max(1, Math.hypot(x - unit.x, y - unit.y) / 12);
        const bx = unit.x + (x - unit.x) / d;
        const by = unit.y + (y - unit.y) / d;
        this.boulders.push({ at: now + BOULDER_FALL, by: unit.id, x: bx, y: by });
        this.events.push({ at: now + BOULDER_FALL, type: "boulder", x: bx, y: by });
        break;
      }

      case "cloak": {
        unit.cloakUntil = now + 9;
        break;
      }

      case "gallop": {
        unit.hasteUntil = now + 6;
        break;
      }

      case "pup": {
        const pup = newUnit(`pup${this.nextId}`, "Pup", "wolf", unit.skin, true);
        this.nextId += 1;
        pup.owner = unit.id;
        pup.until = now + 25;
        Object.assign(pup, this.beside(pup, unit));
        World.moor(pup);
        this.units.set(pup.id, pup);
        break;
      }

      default: {
        this.stones.set(this.nextId, { id: this.nextId, until: now + 60, x: unit.x, y: unit.y });
        this.nextId += 1;
      }
    }

    this.events.push({ id: unit.id, type: "buy", ware });

    return true;
  }

  private beside(pup: Unit, owner: Unit) {
    const spots = Array.from({ length: 8 }, (_, i) => {
      const a = owner.face + Math.PI + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * (Math.PI / 4);

      return { x: owner.x + Math.cos(a) * 2, y: owner.y + Math.sin(a) * 2 };
    });

    return (
      spots.find(
        ({ x, y }) =>
          this.fits(pup, x, y) &&
          !this.parted(owner, x, y) &&
          inPen(x, y, 1) === inPen(owner.x, owner.y, 1),
      ) ?? {
        x: owner.x,
        y: owner.y,
      }
    );
  }

  private landBoulders(now: number) {
    for (const b of this.boulders.filter((rock) => rock.at <= now)) {
      const by = this.units.get(b.by);

      for (const p of this.pieces.values()) {
        const half = PIECES[p.kind].size / 2;

        if (Math.hypot(p.x + half - b.x, p.y + half - b.y) < BOULDER_RADIUS + half - 0.6) {
          this.damage(p, BOULDER_DAMAGE, by, now);
        }
      }

      for (let y = Math.floor(b.y - BOULDER_RADIUS); y <= b.y + BOULDER_RADIUS; y += 1) {
        for (let x = Math.floor(b.x - BOULDER_RADIUS); x <= b.x + BOULDER_RADIUS; x += 1) {
          if (inside(x, y) && Math.hypot(x + 0.5 - b.x, y + 0.5 - b.y) < BOULDER_RADIUS) {
            this.chop(at(x, y), TREE_HP, b.by, now);
          }
        }
      }
    }

    this.boulders = this.boulders.filter((rock) => rock.at > now);
  }

  private pieceWork(now: number, dt: number) {
    for (const p of this.pieces.values()) {
      if (p.kind === "clover") {
        const owner = this.units.get(p.owner);

        if (owner && !owner.puff) {
          owner.gold += 0.53 * dt;
        }
      } else if (p.kind === "chime") {
        for (const q of this.pieces.values()) {
          if (Math.hypot(q.x - p.x, q.y - p.y) < CHIME_REACH) {
            q.hp = Math.min(PIECES[q.kind].hp, q.hp + 4 * dt);
          }
        }
      } else if (p.kind === "honey" && now >= p.slingAt) {
        this.sling(p, now);
      }
    }
  }

  private sling(p: Piece, now: number) {
    for (const wolf of this.units.values()) {
      if (
        wolf.team === "wolf" &&
        wolf.cloakUntil < now &&
        Math.hypot(wolf.x - p.x - 1, wolf.y - p.y - 1) < HONEY_REACH
      ) {
        p.slingAt = now + 2.5;
        wolf.slowUntil = now + 1.6;
        this.events.push({ from: p.id, to: wolf.id, type: "honey", x: wolf.x, y: wolf.y });

        return;
      }
    }

    p.slingAt = now + 0.3;
  }

  private settle(now: number) {
    const flock = [...this.units.values()].filter((u) => u.team === "sheep");

    if (now >= this.endAt) {
      this.win = "sheep";
    } else if (flock.length > 0 && flock.every((u) => u.puff)) {
      this.win = "wolf";
    }

    if (this.win) {
      this.events.push({ type: "over", win: this.win });
    }
  }

  step(now: number, dt: number) {
    if (this.win || now < this.go) {
      return;
    }

    for (const unit of this.units.values()) {
      if (isPup(unit) && unit.until < now) {
        this.units.delete(unit.id);
      } else if (!isPup(unit) && !unit.puff && (unit.team === "sheep" || now > this.huntAt)) {
        unit.gold += (unit.team === "sheep" ? SHEEP_INCOME : WOLF_INCOME) * dt;
      }
    }

    for (const stone of this.stones.values()) {
      if (stone.until < now) {
        this.stones.delete(stone.id);
      }
    }

    this.braces = this.braces.filter((b) => b.until > now);
    this.pieceWork(now, dt);
    this.regrow(now);
    this.landSwings(now);
    this.landBoulders(now);
    this.rescues(now);
    this.settle(now);
  }

  drain() {
    const out = this.events;
    this.events = [];

    return out;
  }
}
