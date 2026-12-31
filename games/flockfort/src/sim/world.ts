import {
  AGAIN,
  AGAIN_GRACE,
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
  FEW,
  FLIGHT,
  GRACE,
  HURL,
  WINDED,
  GRID,
  HEAD_START,
  CRACK_HURT,
  CRACK_TIME,
  DAZE_REST,
  LEAP_TIME,
  MARK_POUNCE,
  RAISE_COST,
  TIERS,
  MAX_CLOVERS,
  MAX_PIECES,
  NIGHT,
  PIECES,
  CRUMBLE,
  SHOVE_REST,
  TUNNEL_REST,
  PUFF_SPEED,
  PUP_HALF,
  RESCUE_PAY,
  RAGE_BITE,
  RAGE_SPEED,
  RAGE_TIME,
  RESCUE_REACH,
  LOITER,
  LOITER_PACE,
  RING,
  SHUT_TIME,
  WELCOME,
  WELCOME_BACK,
  REGROW,
  REFUND,
  ROUND_TIME,
  SHEEP_HALF,
  SHEEP_INCOME,
  SHEEP_LEAP,
  SHEEP_SPEED,
  SQUEEZE,
  SHEEP_START,
  TREE_HP,
  WARE_SPECS,
  WOLF_HALF,
  WOLF_INCOME,
  WOLF_LEAP,
  WOLF_SPEED,
  WOLF_START,
} from "../shared/constants.ts";
import { levelOf, opensAt, topRank, wolfBreed, WOLF } from "../shared/breeds.ts";
import type { Ability, Breed } from "../shared/breeds.ts";
import type { PieceKind, Ware } from "../shared/constants.ts";
import type { Feat } from "./drama.ts";
import { makeField } from "./lands.ts";
import { COVER, MID, PEN, TILE, at, denOf, inPen, inside } from "./map.ts";
import type { Field } from "./map.ts";
import { eyesOf, sees } from "./sight.ts";
import { fullHp, isWall, shelters, workOf, worthOf } from "./piece.ts";
import type { Piece } from "./piece.ts";
import { popDecoy, repay, retort, shadeOf, toil } from "./works.ts";

export type Team = "sheep" | "wolf";

/** A body carried from one spot to another by a leap, a shove or a charge. */
export interface Hop {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  at: number;
  time: number;
  /** Whether it leaves the ground. */
  high: boolean;
}

export interface Unit {
  id: string;
  name: string;
  bot: boolean;
  team: Team;
  breed: Breed;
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
  xp: number;
  /** How far each of the three abilities and the ultimate is learnt. */
  ranks: number[];
  /** When each can be used again. */
  ready: number[];
  pointAt: number;
  dazedUntil: number;
  markedUntil: number;
  rallyUntil: number;
  hop: Hop | null;
  /** Came out of a burrow and hasn't left it yet. */
  tunnelled: boolean;
  /** When a burrow or a throw works on it again. */
  tunnelAt: number;
  shoveAt: number;
}

export interface Swing {
  at: number;
  sheep: string;
  piece: number;
  tree: number;
  face: number;
  stretch: number;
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
  | { type: "refund"; id: string; pay: number; x: number; y: number }
  | { type: "drop"; piece: Piece }
  | { type: "chop"; x: number; y: number; fell: boolean; by: string }
  | { type: "catch"; id: string; by: string; x: number; y: number }
  | { type: "rescue"; id: string; by: string; x: number; y: number }
  | { type: "swing"; id: string; face: number }
  | { type: "miss"; id: string; x: number; y: number; prey: string; gap: number }
  | { type: "feat"; feat: Feat; id: string; by: string; score: number; x: number; y: number }
  | { type: "brace"; id: string }
  | { type: "cast"; id: string; ability: Ability; rank: number; x: number; y: number }
  | { type: "level"; id: string }
  | { type: "shove"; id: string; hop: Hop }
  | { type: "daze"; id: string; until: number }
  | { type: "boulder"; x: number; y: number; at: number }
  | { type: "work"; piece: Piece; kind: PieceKind; to: string; x: number; y: number }
  | { type: "buy"; id: string; ware: Ware }
  | { type: "shut"; x: number; y: number }
  | { type: "over"; win: Team };

export const newUnit = (
  id: string,
  name: string,
  team: Team,
  skin: number,
  bot: boolean,
  breed: Breed = team === "wolf" ? "brute" : "mason",
) =>
  ({
    air: 0,
    biteAt: 0,
    bot,
    breed,
    buildAt: 0,
    catches: 0,
    cloakUntil: 0,
    dazedUntil: 0,
    face: 0,
    fangs: 0,
    frenzy: 0,
    gold: team === "sheep" ? SHEEP_START : WOLF_START,
    graceUntil: 0,
    hasteUntil: 0,
    homeX: MID,
    homeY: MID,
    hop: null,
    id,
    life: 1,
    markedUntil: 0,
    name,
    owner: "",
    paws: 0,
    pointAt: 0,
    puff: false,
    rallyUntil: 0,
    ranks: [0, 0, 0, 0],
    ready: [0, 0, 0, 0],
    saves: 0,
    shoveAt: 0,
    skillAt: 0,
    skin,
    slowUntil: 0,
    smashed: 0,
    team,
    tunnelAt: 0,
    tunnelled: false,
    until: 0,
    x: MID,
    xp: 0,
    y: MID,
  }) satisfies Unit;

const STEP = 0.2;

const ACROSS = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
] as const;

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

const CORNERS = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
] as const;

const FORT_MOST = 170;
const DEN_ROOM = 4;
const CLIMB = 0.3;
const AMBUSH = 1.1;
const TEAR = 4;
const FRENZIED = 3;
const PREY_NEAR = 8;
const RALLIED = 1.45;
const SMASH_XP = 2;
const CATCH_XP = 26;
const SHARED_XP = 9;
const AUTO_LEARN = 12;

const scoreOf = (u: Unit) => (u.team === "sheep" ? u.saves * 2 : u.catches * 2 + u.smashed / 20);

/** Who did most for the side that won, if anyone did anything. */
export const starOf = (world: World) => {
  const [best] = [...world.units.values()]
    .filter((u) => !isPup(u) && u.team === world.win && scoreOf(u) > 0)
    .toSorted((a, b) => scoreOf(b) - scoreOf(a));

  return best;
};

export const pointsOf = (u: Unit) =>
  u.team === "wolf" && u.owner === ""
    ? levelOf(u.xp) - u.ranks.reduce((sum, rank) => sum + rank, 0)
    : 0;

/** Whether a wolf may put a point into one of its abilities now. */
export const canLearn = (u: Unit, slot: number) => {
  const rank = u.ranks[slot] ?? 9;

  return pointsOf(u) > 0 && rank < topRank(slot) && levelOf(u.xp) >= opensAt(slot, rank);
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
  private stamps = 0;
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
  boulders: { x: number; y: number; at: number; by: string; wide: number; hurt: number }[] = [];
  howlUntil = 0;
  nightUntil = 0;
  /** How far the pack's welcome by the pen is worn out, from 0 to 1. */
  worn = 0;
  /** Until when the pen's ring keeps the pack out. */
  shutUntil = 0;
  shut = false;
  held = false;
  few = false;
  private readonly freedAt = new Map<string, number>();
  private readonly shade = new Uint8Array(GRID * GRID);
  private later: { at: number; run: (now: number) => void }[] = [];
  readonly swings = new Map<string, Swing>();
  win: Team | null = null;
  events: WorldEvent[] = [];

  constructor(seed: number, go: number, field: Field = makeField(seed)) {
    this.seed = seed;
    this.go = go;
    this.field = field;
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
    if (this.nightUntil > now) {
      return true;
    }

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
  reseat(unit: Unit, id: string, to: { bot: boolean; name: string; skin: number; breed: Breed }) {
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

    Object.assign(unit, to, { air: 0, hop: null, id, life: unit.life + 1 });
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

    return piece !== undefined && !(unit.team === "sheep" && shelters(piece.kind));
  }

  ringBars(unit: Unit, x: number, y: number) {
    return (
      this.shut &&
      unit.team === "wolf" &&
      World.ringed({ x, y }) &&
      Math.hypot(x - MID, y - MID) < Math.hypot(unit.x - MID, unit.y - MID)
    );
  }

  fits(unit: Unit, x: number, y: number) {
    if (this.ringBars(unit, x, y)) {
      return false;
    }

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
    if (unit.dazedUntil > now) {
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

    if (unit.team === "wolf" && this.nightUntil > now) {
      speed *= 1.1;
    }

    if (unit.team === "wolf" && this.raging(now)) {
      speed *= RAGE_SPEED;
    }

    if (unit.team === "sheep" && this.pieceAt(unit.x, unit.y)?.kind === "hollow") {
      speed *= SQUEEZE;
    }

    if (isPup(unit)) {
      speed *= unit.rallyUntil > now ? 1.08 : 0.9;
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
    this.tunnel(unit, now);
    const penned = unit.team === "wolf" && now < this.huntAt;

    if (penned && Math.hypot(unit.x - this.den.x, unit.y - this.den.y) > DEN_ROOM) {
      unit.x = x;
      unit.y = y;
    }
  }

  private tunnel(unit: Unit, now: number) {
    const here = this.pieceAt(unit.x, unit.y);

    if (unit.team !== "sheep" || here?.kind !== "burrow") {
      unit.tunnelled = false;

      return;
    }

    const twin = [...this.pieces.values()].find(
      (p) => p.kind === "burrow" && p.owner === here.owner && p.id !== here.id,
    );

    const deep = Math.hypot(here.x + 1 - unit.x, here.y + 1 - unit.y) < 0.6;

    if (twin && deep && !unit.tunnelled && now >= unit.tunnelAt) {
      unit.tunnelled = true;
      unit.tunnelAt = now + TUNNEL_REST;
      unit.x = twin.x + 1;
      unit.y = twin.y + 1;
    }
  }

  pieceAt(x: number, y: number) {
    const [cx, cy] = [Math.floor(x), Math.floor(y)];

    return inside(cx, cy) ? (this.pieces.get(this.tiles[at(cx, cy)] ?? 0) ?? null) : null;
  }

  private pounce(unit: Unit, now: number) {
    const far = WOLF_LEAP * MARK_POUNCE;

    const marked = [...this.units.values()].find((u) => {
      const [dx, dy] = [u.x - unit.x, u.y - unit.y];
      const d = Math.hypot(dx, dy);

      return (
        u.markedUntil > now &&
        !u.puff &&
        d > WOLF_LEAP * 0.7 &&
        d < far + 2 &&
        Math.cos(Math.atan2(dy, dx) - unit.face) > 0.8
      );
    });

    if (!marked) {
      return WOLF_LEAP;
    }

    const short = Math.hypot(marked.x - unit.x, marked.y - unit.y) - 1.2;

    return Math.min(far, Math.max(WOLF_LEAP * 0.6, short));
  }

  /** The furthest free spot a leap can land on, or null when boxed in. Off a cliff, never up one. */
  leapSpot(unit: Unit, now: number) {
    const reach = unit.team === "sheep" ? SHEEP_LEAP : this.pounce(unit, now);
    const stood = this.heightAt(unit.x, unit.y);

    for (let d = reach; d >= 1; d -= 0.2) {
      const x = unit.x + Math.cos(unit.face) * d;
      const y = unit.y + Math.sin(unit.face) * d;

      const up = this.heightAt(x, y) > stood + 0.01;

      if (this.fits(unit, x, y) && !(up && this.field.relief.divides(unit, { x, y }))) {
        return { x, y };
      }
    }

    return null;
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

  /** What a click on a standing piece would do with this kind: another layer, something on top, or nothing. */
  static stacks(kind: PieceKind, onto: Piece) {
    const { cost, role } = PIECES[kind];

    if (role === "wall" && isWall(onto.kind) && onto.tier < TIERS) {
      return { cost: RAISE_COST[onto.tier] ?? 0, raise: true };
    }

    return role === "topper" && isWall(onto.kind) && onto.top === ""
      ? { cost, raise: false }
      : null;
  }

  private static stackRefusal(unit: Unit, kind: PieceKind, onto: Piece) {
    const stack = World.stacks(kind, onto);
    const half = PIECES[onto.kind].size / 2;

    if (!stack) {
      return onto.tier >= TIERS && isWall(kind) && isWall(onto.kind) ? "tallest" : "blocked";
    }

    if (Math.hypot(onto.x + half - unit.x, onto.y + half - unit.y) > BUILD_REACH + half) {
      return "too far";
    }

    return unit.gold < stack.cost ? "acorns" : "";
  }

  /** Why a piece can't go here, or "" when it can. `onto`: the piece it is stacked on, if any. */
  refusal(
    unit: Unit,
    kind: PieceKind,
    { x, y }: { x: number; y: number },
    now: number,
    onto: Piece | null = null,
  ) {
    const { cost, size } = PIECES[kind];

    if (unit.team !== "sheep" || unit.puff || now < this.go) {
      return "not now";
    }

    const own = [...this.pieces.values()].filter((p) => p.owner === unit.id);
    const crop = kind === "clover" && own.filter((p) => workOf(p) === kind).length >= MAX_CLOVERS;

    if (onto) {
      return crop ? "too many" : World.stackRefusal(unit, kind, onto);
    }

    if (unit.gold < cost) {
      return "acorns";
    }

    if (!this.groundFree(x, y, size)) {
      return "blocked";
    }

    if (Math.hypot(x + size / 2 - unit.x, y + size / 2 - unit.y) > BUILD_REACH + size / 2) {
      return "too far";
    }

    if (this.bodyIn(unit, x, y, size)) {
      return "blocked";
    }

    if (PIECES[kind].role === "ultimate" && own.some((p) => p.kind === kind)) {
      return "one only";
    }

    return crop || own.length >= MAX_PIECES ? "too many" : "";
  }

  setPiece(piece: Piece) {
    this.pieces.set(piece.id, piece);
    const { size } = PIECES[piece.kind];

    for (let cy = piece.y; cy < piece.y + size; cy += 1) {
      for (let cx = piece.x; cx < piece.x + size; cx += 1) {
        this.tiles[at(cx, cy)] = piece.id;
      }
    }

    this.overcast(piece, 1);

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
    this.overcast(piece, -1);
  }

  private overcast({ kind, x, y }: Piece, by: 1 | -1) {
    const wide = shadeOf(kind);

    if (wide === 0) {
      return;
    }

    for (let cy = Math.floor(y + 1 - wide); cy <= y + 1 + wide; cy += 1) {
      for (let cx = Math.floor(x + 1 - wide); cx <= x + 1 + wide; cx += 1) {
        if (inside(cx, cy) && Math.hypot(cx - x - 0.5, cy - y - 0.5) < wide) {
          this.shade[at(cx, cy)] = (this.shade[at(cx, cy)] ?? 0) + by;
        }
      }
    }
  }

  /** Whether a tile lies under a sheep's oak or in its mist, where wolves can't see from afar. */
  shaded(x: number, y: number) {
    return inside(x, y) && (this.shade[at(x, y)] ?? 0) > 0;
  }

  build(
    unit: Unit,
    kind: PieceKind,
    spot: { x: number; y: number },
    now: number,
    onto: Piece | null = null,
  ) {
    if (now < unit.buildAt || this.refusal(unit, kind, spot, now, onto) !== "") {
      return null;
    }

    unit.buildAt = now + BUILD_GAP;

    if (onto) {
      const stack = World.stacks(kind, onto);
      const before = fullHp(onto);
      unit.gold -= stack?.cost ?? 0;
      onto.tier += stack?.raise === true ? 1 : 0;
      onto.top = stack?.raise === true ? onto.top : kind;
      onto.slingAt = now + 1;
      this.stamp(onto);
      onto.hp += fullHp(onto) - before;
      this.events.push({ piece: onto, type: "build" });

      return onto;
    }

    unit.gold -= PIECES[kind].cost;

    if (kind === "burrow") {
      this.fillOldest(unit);
    }

    const piece: Piece = {
      crackedUntil: 0,
      hp: PIECES[kind].hp,
      hurtAt: 0,
      id: this.nextId,
      kind,
      owner: unit.id,
      slingAt: now + 1,
      stamps: [],
      tier: 1,
      top: "",
      x: spot.x,
      y: spot.y,
    };

    this.stamp(piece);
    this.setPiece(piece);
    this.events.push({ piece, type: "build" });

    return piece;
  }

  private stamp(piece: Piece) {
    this.stamps += 1;
    piece.stamps.push(this.stamps);
  }

  private fillOldest(unit: Unit) {
    const dug = [...this.pieces.values()].filter((p) => p.kind === "burrow" && p.owner === unit.id);

    if (dug.length > 1 && dug[0]) {
      this.unsetPiece(dug[0].id);
      this.events.push({ piece: dug[0], type: "drop" });
    }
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

  private static later(p: Piece, than: Piece | null) {
    const [a, b] = [p.stamps.at(-1) ?? 0, than?.stamps.at(-1) ?? 0];

    return !than || a > b || (a === b && p.id > than.id);
  }

  /** Take back the last thing a sheep did: a topper, a layer or a whole piece, for part of its price. */
  removeLast(unit: Unit) {
    if (unit.puff) {
      return;
    }

    let last: Piece | null = null;

    for (const p of this.pieces.values()) {
      if (p.owner === unit.id && World.later(p, last)) {
        last = p;
      }
    }

    if (!last) {
      return;
    }

    const worth = worthOf(last);
    last.stamps.pop();
    const share = last.hp / fullHp(last);

    if (last.top) {
      last.top = "";
    } else if (last.tier > 1) {
      last.tier -= 1;
    } else {
      this.unsetPiece(last.id);
    }

    const left = this.pieces.has(last.id) ? worthOf(last) : 0;
    unit.gold += Math.floor((worth - left) * share * REFUND);
    last.hp = fullHp(last) * share;
    this.events.push({ piece: last, type: "drop" });
  }

  /** What a blow takes off a piece, cracks and braces counted. */
  forceOn(piece: Piece, amount: number, now: number) {
    const half = PIECES[piece.kind].size / 2;

    const braced = this.braces.some(
      (b) => b.until > now && Math.hypot(b.x - piece.x - half, b.y - piece.y - half) < BRACE_RADIUS,
    );

    return amount * (piece.crackedUntil > now ? CRACK_HURT : 1) * (braced ? 0.5 : 1);
  }

  /** Hurt a piece; `by` is paid if it breaks. */
  damage(piece: Piece, amount: number, by: Unit | undefined, now: number) {
    piece.hp -= this.forceOn(piece, amount, now);
    piece.hurtAt = now;

    if (piece.hp > 0) {
      this.events.push({ by: by?.id ?? "", piece, type: "hit" });

      return;
    }

    this.unsetPiece(piece.id);
    const pay = Math.ceil(worthOf(piece) * 0.4) + 1;
    const payee = by && isPup(by) ? this.units.get(by.owner) : by;

    if (payee) {
      payee.gold += pay;
      payee.smashed += 1;
      payee.xp += SMASH_XP + worthOf(piece) / 5;
    }

    repay(this, piece);

    this.events.push({ by: payee?.id ?? "", pay, piece, type: "smash" });
  }

  /** The first piece, tree, rock or cliff on the line between two points. A hollow never shields whoever is inside it. */
  barrier(x0: number, y0: number, x1: number, y1: number) {
    if (this.parted({ x: x0, y: y0 }, x1, y1)) {
      return { piece: null, tree: -1 };
    }

    const ends = [this.pieceAt(x0, y0), this.pieceAt(x1, y1)];
    const inHay = new Set(ends.filter((p) => p?.kind === "hollow"));
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 6);

    for (let i = 1; i < steps; i += 1) {
      const x = Math.floor(x0 + ((x1 - x0) * i) / steps);
      const y = Math.floor(y0 + ((y1 - y0) * i) / steps);

      if (!inside(x, y)) {
        continue;
      }

      const found = this.pieces.get(this.tiles[at(x, y)] ?? 0) ?? null;
      const piece = found && inHay.has(found) ? null : found;
      const ground = this.groundAt(x, y);

      if (piece || ground === TILE.tree || ground === TILE.rock) {
        return { piece, tree: ground === TILE.tree ? at(x, y) : -1 };
      }
    }

    return null;
  }

  parted(from: { x: number; y: number }, x: number, y: number) {
    return this.field.relief.divides(from, { x, y });
  }

  /** What a bite would land on: a sheep in the open first, else the closest wall or tree ahead. */
  biteTarget(unit: Unit, face: number, stretch = 0) {
    const reach = halfOf(unit) + BITE_REACH + stretch;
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

    if (this.shut && World.ringed(unit)) {
      return false;
    }

    if (unit.dazedUntil > now) {
      return false;
    }

    unit.biteAt = now + this.biteGap(unit, now) * 0.92;
    const stretch = unit.cloakUntil > now ? AMBUSH : 0;
    unit.cloakUntil = 0;
    const { piece, sheep, tree } = this.biteTarget(unit, face, stretch);
    this.swings.set(unit.id, {
      stretch,
      at: now + BITE_WINDUP,
      face,
      piece: piece?.id ?? 0,
      sheep: sheep?.id ?? "",
      tree,
    });
    this.events.push({ face, id: unit.id, type: "swing" });

    return true;
  }

  private keen(unit: Unit, now: number) {
    const near = [...this.units.values()].some(
      (u) => u.markedUntil > now && !u.puff && Math.hypot(u.x - unit.x, u.y - unit.y) < PREY_NEAR,
    );

    return near && unit.breed === "stalker" && !isPup(unit) ? FRENZIED : 1;
  }

  /** Whether the round is so near its end that the wolves are enraged. */
  raging(now: number) {
    return now > this.endAt - RAGE_TIME;
  }

  biteGap(unit: Unit, now: number) {
    const gap = BITE_GAP / (1 + unit.frenzy * 0.16) / (unit.rallyUntil > now ? RALLIED : 1);

    return this.raging(now) ? gap / RAGE_BITE : gap;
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

  private warded(sheep: Unit) {
    return this.shut && World.ringed(sheep);
  }

  private landSwing(unit: Unit, swing: Swing, now: number) {
    const sheep = this.units.get(swing.sheep);
    const wall = sheep ? this.barrier(unit.x, unit.y, sheep.x, sheep.y) : null;

    if (sheep && !wall?.piece) {
      const gap =
        Math.hypot(sheep.x - unit.x, sheep.y - unit.y) -
        (halfOf(unit) + BITE_REACH + 0.7 + swing.stretch);

      const near = !wall && gap < 0;

      const seen = sees(this, eyesOf(this, "wolf", now), "wolf", sheep, now);

      if (near && seen && !this.warded(sheep) && !sheep.puff && sheep.graceUntil < now) {
        this.capture(sheep, unit, now);
      } else {
        this.events.push({
          gap: this.warded(sheep) ? Infinity : gap,
          id: unit.id,
          prey: sheep.id,
          type: "miss",
          x: sheep.x,
          y: sheep.y,
        });
      }

      return;
    }

    const piece = wall?.piece ?? this.pieces.get(swing.piece);
    const base = BITE_DAMAGE * (isPup(unit) ? 0.95 : 1) * (1 + unit.fangs * 0.35);

    const amount =
      base * (this.isNight(now) ? 1.25 : 1) * (swing.stretch > 0 ? TEAR : this.keen(unit, now));

    if (piece) {
      retort(this, piece, unit, now);

      if (!popDecoy(this, piece, unit, now)) {
        this.damage(piece, amount, unit, now);
      }
    } else if (swing.tree >= 0) {
      this.chop(swing.tree, amount, unit.id, now);
    } else {
      const x = unit.x + Math.cos(swing.face) * 2;
      const y = unit.y + Math.sin(swing.face) * 2;
      this.events.push({ gap: Infinity, id: unit.id, prey: "", type: "miss", x, y });
    }
  }

  chop(tile: number, amount: number, by: string, now: number) {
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

    for (const u of this.units.values()) {
      u.xp += u.team === "wolf" && !isPup(u) ? SHARED_XP : 0;
    }

    hunter.xp += CATCH_XP - SHARED_XP;
    this.events.push({ by: hunter.id, id: sheep.id, type: "catch", x: sheep.x, y: sheep.y });
    wolf.biteAt = Math.max(wolf.biteAt, now + HURL);
    sheep.puff = true;
    sheep.graceUntil = now + FLIGHT + WINDED;
    sheep.life += 1;
    const spot = this.penSpot(sheep, wolf);
    sheep.x = spot.x;
    sheep.y = spot.y;
    sheep.air = 0;
    sheep.hop = null;
    sheep.slowUntil = 0;
    sheep.markedUntil = 0;
    World.moor(sheep);

    for (const p of this.pieces.values()) {
      if (p.owner === sheep.id) {
        p.hp = Math.min(p.hp, Math.ceil(fullHp(p) * CRUMBLE));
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
          const again = now - (this.freedAt.get(puff.id) ?? -AGAIN) < AGAIN;
          this.freedAt.set(puff.id, now);
          puff.graceUntil = now + (again ? AGAIN_GRACE : GRACE);
          friend.saves += 1;
          friend.gold += again ? 0 : RESCUE_PAY;
          this.events.push({ by: friend.id, id: puff.id, type: "rescue", x: puff.x, y: puff.y });
          break;
        }
      }
    }
  }

  /** Whether the wolves know where every sheep is. */
  bared(now: number) {
    return this.howlUntil > now || (this.few && now > this.huntAt);
  }

  /** Work out who is left, who is held, and whether the pen is shut to wolves. */
  count(now: number) {
    this.few = [...this.units.values()].filter((u) => u.team === "sheep" && !u.puff).length <= FEW;
    this.shut = now < this.shutUntil;
    this.held = [...this.units.values()].some((u) => u.puff && u.graceUntil < now);
  }

  static ringed({ x, y }: { x: number; y: number }) {
    return Math.hypot(x - MID, y - MID) < RING;
  }

  private crowding() {
    let least = Infinity;

    for (const u of this.units.values()) {
      if (u.team === "wolf" && !isPup(u)) {
        least = Math.min(least, Math.hypot(u.x - MID, u.y - MID));
      }
    }

    if (least < RING) {
      return 1;
    }

    return least < LOITER ? LOITER_PACE : 0;
  }

  private guardPen(now: number, dt: number) {
    if (!this.shut) {
      const crowd = this.held ? this.crowding() : 0;
      const step = crowd > 0 ? (dt / WELCOME) * crowd : -dt / WELCOME_BACK;
      this.worn = Math.max(0, this.worn + step);

      if (this.worn < 1) {
        return;
      }

      this.worn = 0;
      this.shutUntil = now + SHUT_TIME;
      this.shut = true;
      this.events.push({ type: "shut", x: MID, y: MID });
    }

    for (const wolf of this.units.values()) {
      if (wolf.team === "wolf" && World.ringed(wolf) && !wolf.hop && now > wolf.shoveAt) {
        this.evict(wolf, now);
      }
    }
  }

  private evict(wolf: Unit, now: number) {
    const out = Math.atan2(wolf.y - MID, wolf.x - MID);

    const spots = Array.from({ length: 60 }, (_, i) => {
      const a = out + (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * 0.1;
      const far = RING + 0.4 + (i % 3) * 0.4;

      return { x: MID + Math.cos(a) * far, y: MID + Math.sin(a) * far };
    }).filter(({ x, y }) => this.fits(wolf, x, y));

    const spot = spots.find((s) => this.roams(wolf, s)) ?? spots[0];

    if (spot) {
      this.swings.delete(wolf.id);
      wolf.shoveAt = now + SHOVE_REST;
      this.carry(wolf, spot.x, spot.y, now, 0.45);
    }
  }

  private roams(wolf: Unit, from: { x: number; y: number }) {
    const body = { ...wolf, ...from };

    const queue = CORNERS.flatMap(([dx, dy]) => {
      const [x, y] = [Math.floor(from.x) + dx, Math.floor(from.y) + dy];

      return this.fits(body, x, y) ? [{ x, y }] : [];
    });

    const met = new Set(queue.map(({ x, y }) => at(x, y)));

    for (const { x, y } of queue) {
      if (met.size > FORT_MOST) {
        return true;
      }

      for (const [dx, dy] of STEPS) {
        const next = { x: x + dx, y: y + dy };

        if (!met.has(at(next.x, next.y)) && this.fits({ ...body, x, y }, next.x, next.y)) {
          met.add(at(next.x, next.y));
          queue.push(next);
        }
      }
    }

    return false;
  }

  /** A sheep's call: every piece near it takes half for a while. */
  brace(unit: Unit, now: number) {
    if (unit.team !== "sheep" || now < unit.skillAt || unit.puff || now < this.go) {
      return false;
    }

    unit.skillAt = now + BRACE_CD;
    this.braces.push({ until: now + BRACE_TIME, x: unit.x, y: unit.y });
    this.events.push({ id: unit.id, type: "brace" });

    return true;
  }

  static priceOf(unit: Unit, ware: Ware) {
    const spec = WARE_SPECS[ware];

    if (ware === "watch") {
      return spec.cost;
    }

    return unit[ware] >= spec.max ? Infinity : spec.cost * (unit[ware] + 1);
  }

  buy(unit: Unit, ware: Ware, now: number) {
    const price = World.priceOf(unit, ware);

    if (unit.team !== "wolf" || isPup(unit) || unit.gold < price || now < this.go) {
      return false;
    }

    unit.gold -= price;

    if (ware === "watch") {
      this.stones.set(this.nextId, { id: this.nextId, until: now + 60, x: unit.x, y: unit.y });
      this.nextId += 1;
    } else {
      unit[ware] += 1;
    }

    this.events.push({ id: unit.id, type: "buy", ware });

    return true;
  }

  /** Put a point into an ability. */
  learn(unit: Unit, slot: number) {
    if (!canLearn(unit, slot)) {
      return false;
    }

    unit.ranks[slot] = (unit.ranks[slot] ?? 0) + 1;
    unit.pointAt = 0;
    this.events.push({ id: unit.id, type: "level" });

    return true;
  }

  private grow(unit: Unit, now: number, dt: number) {
    unit.xp += now > this.huntAt ? dt : 0;

    if (pointsOf(unit) === 0) {
      unit.pointAt = 0;

      return;
    }

    unit.pointAt ||= now;

    if (now - unit.pointAt > (unit.bot ? 0.6 : AUTO_LEARN)) {
      const spent = unit.ranks.reduce((sum, rank) => sum + rank, 0);
      const { order } = WOLF[wolfBreed(unit.breed)];
      const slot = [order[spent] ?? 0, 0, 1, 2, 3].find((s) => canLearn(unit, s));

      if (slot !== undefined) {
        this.learn(unit, slot);
      }
    }
  }

  /** Do something on the host a moment from now. */
  after(due: number, run: (now: number) => void) {
    this.later.push({ at: due, run });
  }

  private comeDue(now: number) {
    const due = this.later.filter((job) => job.at <= now);
    this.later = this.later.filter((job) => job.at > now);

    for (const job of due) {
      job.run(now);
    }
  }

  /** Stop a wolf in its tracks, unless it only just shook off the last daze. */
  daze(unit: Unit, long: number, now: number) {
    if (unit.team !== "wolf" || now < unit.dazedUntil + DAZE_REST) {
      return false;
    }

    unit.dazedUntil = now + long;
    unit.cloakUntil = 0;
    this.swings.delete(unit.id);
    this.events.push({ id: unit.id, type: "daze", until: unit.dazedUntil });

    return true;
  }

  /** Carry a body to a spot: whoever drives it glides it there. */
  carry(unit: Unit, x: number, y: number, now: number, time = LEAP_TIME, high = true) {
    const hop = { at: now, high, time, x0: unit.x, x1: x, y0: unit.y, y1: y };
    unit.hop = hop;
    this.events.push({ hop, id: unit.id, type: "shove" });
  }

  /** Throw a body away from a point, as far as there is room. */
  shove(unit: Unit, from: { x: number; y: number }, far: number, now: number) {
    if (now < unit.shoveAt) {
      return false;
    }

    const a = Math.atan2(unit.y - from.y, unit.x - from.x);
    let spot: { x: number; y: number } | null = null;

    for (let d = 0.4; d <= far; d += 0.4) {
      const x = unit.x + Math.cos(a) * d;
      const y = unit.y + Math.sin(a) * d;

      if (!this.fits(unit, x, y) || this.heightAt(x, y) > this.heightAt(unit.x, unit.y) + CLIMB) {
        break;
      }

      spot = { x, y };
    }

    if (spot) {
      this.swings.delete(unit.id);
      unit.shoveAt = now + SHOVE_REST;
      this.carry(unit, spot.x, spot.y, now, 0.3);
    }

    return spot !== null;
  }

  /** One frame of a body in the air or mid-charge; true while it is carried. */
  static glide(unit: Unit, now: number) {
    const { hop } = unit;

    if (!hop) {
      return false;
    }

    const k = Math.min(1, Math.max(0, (now - hop.at) / hop.time));
    unit.x = hop.x0 + (hop.x1 - hop.x0) * k;
    unit.y = hop.y0 + (hop.y1 - hop.y0) * k;
    unit.air = hop.high && k < 1 ? k : 0;

    if (k >= 1) {
      unit.hop = null;
    }

    return true;
  }

  /** Bring a pup to its owner's side. */
  whelp(owner: Unit, until: number) {
    const pup = newUnit(`pup${this.nextId}`, "Pup", "wolf", owner.skin, true, owner.breed);
    this.nextId += 1;
    pup.owner = owner.id;
    pup.until = until;
    Object.assign(pup, this.beside(pup, owner));
    World.moor(pup);
    this.units.set(pup.id, pup);

    return pup;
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

  /** Drop a boulder: it hurts and cracks pieces, and fells trees. */
  drop(
    by: Unit,
    x: number,
    y: number,
    due: number,
    { hurt, wide }: { hurt: number; wide: number },
  ) {
    this.boulders.push({ at: due, by: by.id, hurt, wide, x, y });
    this.events.push({ at: due, type: "boulder", x, y });
  }

  /** Pieces whose middle lies within a circle, counting how wide they are. */
  piecesNear(x: number, y: number, wide: number) {
    return [...this.pieces.values()].filter((p) => {
      const half = PIECES[p.kind].size / 2;

      return Math.hypot(p.x + half - x, p.y + half - y) < wide + half - 0.6;
    });
  }

  private landBoulders(now: number) {
    for (const b of this.boulders.filter((rock) => rock.at <= now)) {
      const by = this.units.get(b.by);

      for (const p of this.piecesNear(b.x, b.y, b.wide)) {
        this.damage(p, b.hurt, by, now);
        p.crackedUntil = now + CRACK_TIME;
      }

      for (let y = Math.floor(b.y - b.wide); y <= b.y + b.wide; y += 1) {
        for (let x = Math.floor(b.x - b.wide); x <= b.x + b.wide; x += 1) {
          if (inside(x, y) && Math.hypot(x + 0.5 - b.x, y + 0.5 - b.y) < b.wide) {
            this.chop(at(x, y), TREE_HP, b.by, now);
          }
        }
      }
    }

    this.boulders = this.boulders.filter((rock) => rock.at > now);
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

      if (unit.team === "wolf" && !isPup(unit)) {
        this.grow(unit, now, dt);
      }

      if (unit.hop && unit.hop.at + unit.hop.time < now - 0.25) {
        unit.hop = null;
      }
    }

    for (const stone of this.stones.values()) {
      if (stone.until < now) {
        this.stones.delete(stone.id);
      }
    }

    this.braces = this.braces.filter((b) => b.until > now);
    this.comeDue(now);
    toil(this, now, dt);
    this.regrow(now);
    this.landSwings(now);
    this.landBoulders(now);
    this.rescues(now);
    this.count(now);
    this.guardPen(now, dt);
    this.settle(now);
  }

  drain() {
    const out = this.events;
    this.events = [];

    return out;
  }
}
