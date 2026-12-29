import type { JsonRecord, JsonValue } from "@vibedgames/multiplayer";

import { PIECES, PIECE_KINDS } from "../shared/constants.ts";
import { newUnit } from "../sim/world.ts";
import type { Piece, Stone, Team, Unit, WorldEvent } from "../sim/world.ts";

type WireField = JsonValue | undefined;

const isNumber = (v: WireField): v is number => Number.isFinite(v);

const isString = (v: WireField): v is string =>
  Object.prototype.toString.call(v) === "[object String]";

const isRecord = (v: WireField): v is JsonRecord =>
  Object.prototype.toString.call(v) === "[object Object]";

export const num = (v: WireField, fallback = 0) => (isNumber(v) ? v : fallback);
export const str = (v: WireField, fallback = "") => (isString(v) ? v : fallback);

export const rec = (v: WireField) => {
  if (isRecord(v)) {
    return v;
  }

  const none: JsonRecord = {};

  return none;
};

export const arr = (v: WireField) => {
  if (Array.isArray(v)) {
    return v;
  }

  const none: JsonValue[] = [];

  return none;
};

/** The round as the host writes it. Times are server-clock seconds. */
export interface RoundInfo {
  id: string;
  n: number;
  seed: number;
  go: number;
  end: number;
  win: string;
}

export const readRound = (state: JsonRecord) => {
  const r = rec(state.round);
  const id = str(r.id);

  if (!id) {
    return null;
  }

  return {
    end: num(r.end),
    go: num(r.go),
    id,
    n: num(r.n),
    seed: num(r.seed),
    win: str(r.win),
  } satisfies RoundInfo;
};

const two = (v: number) => Math.round(v * 100) / 100;

/** A seat's slow facts: everything but where the body is, except at a teleport (`life`). */
export const packUnit = (u: Unit) => {
  const row: JsonValue[] = [
    u.team === "wolf" ? 1 : 0,
    u.name,
    u.skin,
    u.bot ? 1 : 0,
    u.puff ? 1 : 0,
    Math.floor(u.gold),
    u.life,
    u.fangs,
    u.frenzy,
    u.paws,
    two(u.slowUntil),
    two(u.hasteUntil),
    two(u.cloakUntil),
    two(u.graceUntil),
    two(u.skillAt),
    u.saves,
    u.catches,
    u.smashed,
    u.owner,
    two(u.until),
    two(u.homeX),
    two(u.homeY),
  ];

  return row;
};

export const readUnit = (id: string, v: JsonValue, known: Unit | undefined) => {
  const a = arr(v);
  const team: Team = num(a[0]) === 1 ? "wolf" : "sheep";
  const unit = known ?? newUnit(id, str(a[1], "?"), team, num(a[2]), num(a[3]) === 1);

  Object.assign(unit, {
    bot: num(a[3]) === 1,
    catches: num(a[16]),
    cloakUntil: num(a[12]),
    fangs: num(a[7]),
    frenzy: num(a[8]),
    gold: num(a[5]),
    graceUntil: num(a[13]),
    hasteUntil: num(a[11]),
    homeX: num(a[20]),
    homeY: num(a[21]),
    life: num(a[6]),
    name: str(a[1], "?"),
    owner: str(a[18]),
    paws: num(a[9]),
    puff: num(a[4]) === 1,
    saves: num(a[15]),
    skillAt: num(a[14]),
    slowUntil: num(a[10]),
    smashed: num(a[17]),
    team,
    until: num(a[19]),
  });

  return unit;
};

export const packPiece = (p: Piece) => {
  const row: JsonValue[] = [PIECE_KINDS.indexOf(p.kind), p.x, p.y, Math.ceil(p.hp), p.owner];

  return row;
};

export const readPiece = (key: string, v: JsonValue) => {
  const a = arr(v);

  return {
    hp: num(a[3]),
    id: Number(key),
    kind: PIECE_KINDS[num(a[0])] ?? "bale",
    owner: str(a[4]),
    slingAt: 0,
    x: num(a[1]),
    y: num(a[2]),
  } satisfies Piece;
};

export const packStone = (s: Stone) => {
  const row: JsonValue[] = [two(s.x), two(s.y), two(s.until)];

  return row;
};

/** Where a body is drawn: place, facing, and how far through a leap. */
export interface Pose {
  x: number;
  y: number;
  f: number;
  a: number;
}

export const poseOf = (u: Unit) => ({ a: u.air, f: u.face, x: u.x, y: u.y }) satisfies Pose;

export const packPoses = (units: Unit[]) =>
  units
    .map((u) =>
      [
        u.id,
        Math.round(u.x * 50),
        Math.round(u.y * 50),
        Math.round(u.face * 50),
        Math.round(u.air * 20),
      ].join(","),
    )
    .join(";");

export const readPoses = (text: string) => {
  const poses = new Map<string, Pose>();

  for (const row of text === "" ? [] : text.split(";")) {
    const [id = "", ...rest] = row.split(",");
    const [x = 0, y = 0, f = 0, a = 0] = rest.map(Number);
    poses.set(id, { a: a / 20, f: f / 50, x: x / 50, y: y / 50 });
  }

  return poses;
};

/** One moment to show and sound, the same on the host and on every guest. */
export interface Cue {
  type: WorldEvent["type"];
  id: string;
  by: string;
  x: number;
  y: number;
  n: number;
  kind: string;
}

const CUE_TYPES: WorldEvent["type"][] = [
  "build",
  "hit",
  "smash",
  "drop",
  "catch",
  "rescue",
  "swing",
  "miss",
  "brace",
  "howl",
  "boulder",
  "honey",
  "buy",
  "over",
  "chop",
];

export const cueOf = (e: WorldEvent, where: (id: string) => { x: number; y: number }) => {
  const cue: Cue = { by: "", id: "", kind: "", n: 0, type: e.type, x: 0, y: 0 };

  switch (e.type) {
    case "build":
    case "drop":
    case "hit":
    case "smash": {
      const half = PIECES[e.piece.kind].size / 2;
      Object.assign(cue, {
        by: e.type === "hit" || e.type === "smash" ? e.by : e.piece.owner,
        id: String(e.piece.id),
        kind: e.piece.kind,
        n: e.type === "smash" ? e.pay : 0,
        x: e.piece.x + half,
        y: e.piece.y + half,
      });
      break;
    }

    case "catch":
    case "rescue": {
      Object.assign(cue, { by: e.by, id: e.id, x: e.x, y: e.y });
      break;
    }

    case "boulder": {
      Object.assign(cue, { n: e.at, x: e.x, y: e.y });
      break;
    }

    case "honey": {
      Object.assign(cue, { id: e.to, n: e.from, x: e.x, y: e.y });
      break;
    }

    case "miss": {
      Object.assign(cue, { id: e.id, n: e.close ? 1 : 0, x: e.x, y: e.y });
      break;
    }

    case "chop": {
      Object.assign(cue, { by: e.by, n: e.fell ? 1 : 0, x: e.x, y: e.y });
      break;
    }

    case "over": {
      cue.kind = e.win;
      break;
    }

    default: {
      const kind = e.type === "buy" ? e.ware : "";
      Object.assign(cue, where(e.id), { id: e.id, kind, n: e.type === "swing" ? e.face : 0 });
    }
  }

  return cue;
};

export const packCue = (c: Cue) => {
  const row: JsonValue[] = [
    CUE_TYPES.indexOf(c.type),
    c.id,
    c.by,
    two(c.x),
    two(c.y),
    two(c.n),
    c.kind,
  ];

  return row;
};

export const readCue = (v: JsonValue) => {
  const a = arr(v);

  return {
    by: str(a[2]),
    id: str(a[1]),
    kind: str(a[6]),
    n: num(a[5]),
    type: CUE_TYPES[num(a[0])] ?? "hit",
    x: num(a[3]),
    y: num(a[4]),
  } satisfies Cue;
};
