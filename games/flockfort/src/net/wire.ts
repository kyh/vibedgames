import { isJsonNumber, isJsonObject, isJsonString } from "@vibedgames/multiplayer";
import type { JsonRecord, JsonValue } from "@vibedgames/multiplayer";

import { SHEEP_BREEDS, WOLF_BREEDS } from "../shared/breeds.ts";
import type { Breed, Picks } from "../shared/breeds.ts";
import { PIECES, PIECE_KINDS } from "../shared/constants.ts";
import { isRaised, workOf } from "../sim/piece.ts";
import type { Piece } from "../sim/piece.ts";
import { newUnit } from "../sim/world.ts";
import type { Stone, Team, Unit, WorldEvent } from "../sim/world.ts";

type WireField = JsonValue | undefined;

export const num = (v: WireField, fallback = 0) => (isJsonNumber(v) ? v : fallback);
export const str = (v: WireField, fallback = "") => (isJsonString(v) ? v : fallback);

export const rec = (v: WireField) => {
  if (isJsonObject(v)) {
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

const BREEDS: readonly Breed[] = [...SHEEP_BREEDS, ...WOLF_BREEDS];

const breedAt = (n: number, team: Team) => BREEDS[n] ?? (team === "wolf" ? "brute" : "mason");

export const packPicks = ({ coat, fur, sheep, wolf }: Picks) => {
  const row: JsonValue[] = [SHEEP_BREEDS.indexOf(sheep), coat, WOLF_BREEDS.indexOf(wolf), fur];

  return row;
};

export const readPicks = (v: WireField) => {
  const a = arr(v);

  return {
    coat: num(a[1]),
    fur: num(a[3]),
    sheep: SHEEP_BREEDS[num(a[0])] ?? "mason",
    wolf: WOLF_BREEDS[num(a[2])] ?? "brute",
  } satisfies Picks;
};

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
    BREEDS.indexOf(u.breed),
    Math.floor(u.xp),
    [...u.ranks],
    u.ready.map(two),
    two(u.dazedUntil),
    two(u.markedUntil),
    two(u.rallyUntil),
  ];

  return row;
};

export const readUnit = (id: string, v: JsonValue, known: Unit | undefined) => {
  const a = arr(v);
  const team: Team = num(a[0]) === 1 ? "wolf" : "sheep";
  const unit = known ?? newUnit(id, str(a[1], "?"), team, num(a[2]), num(a[3]) === 1);
  const four = (list: WireField) => [0, 1, 2, 3].map((i) => num(arr(list)[i]));

  const life = num(a[6]);

  Object.assign(unit, {
    bot: num(a[3]) === 1,
    breed: breedAt(num(a[22], -1), team),
    catches: num(a[16]),
    cloakUntil: num(a[12]),
    dazedUntil: num(a[26]),
    fangs: num(a[7]),
    frenzy: num(a[8]),
    gold: num(a[5]),
    graceUntil: num(a[13]),
    hasteUntil: num(a[11]),
    homeX: num(a[20]),
    homeY: num(a[21]),
    life,
    markedUntil: num(a[27]),
    name: str(a[1], "?"),
    owner: str(a[18]),
    paws: num(a[9]),
    puff: num(a[4]) === 1,
    rallyUntil: num(a[28]),
    ranks: four(a[24]),
    ready: four(a[25]),
    saves: num(a[15]),
    skillAt: num(a[14]),
    skin: num(a[2]),
    slowUntil: num(a[10]),
    smashed: num(a[17]),
    team,
    until: num(a[19]),
    xp: num(a[23]),
  });

  return unit;
};

export const packPiece = (p: Piece) => {
  const row: JsonValue[] = [
    PIECE_KINDS.indexOf(p.kind),
    p.x,
    p.y,
    Math.ceil(p.hp),
    p.owner,
    p.tier,
    p.top === "" ? -1 : PIECE_KINDS.indexOf(p.top),
    two(p.crackedUntil),
  ];

  return row;
};

export const readPiece = (key: string, v: JsonValue) => {
  const a = arr(v);

  return {
    crackedUntil: num(a[7]),
    hp: num(a[3]),
    hurtAt: 0,
    id: Number(key),
    kind: PIECE_KINDS[num(a[0])] ?? "stone",
    owner: str(a[4]),
    slingAt: 0,
    stamps: [],
    tier: num(a[5], 1),
    top: PIECE_KINDS[num(a[6], -1)] ?? "",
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
  "cast",
  "level",
  "shove",
  "daze",
  "boulder",
  "work",
  "buy",
  "over",
  "chop",
  "refund",
  "shut",
  "feat",
];

type PieceEvent = Extract<WorldEvent, { type: "build" | "hit" | "smash" | "drop" }>;

const cueCount = (e: PieceEvent) => {
  if (e.type === "smash") {
    return e.pay;
  }

  return e.type === "build" && (e.piece.tier > 1 || isRaised(e.piece)) ? 1 : 0;
};

const pieceCue = (e: PieceEvent) => {
  const half = PIECES[e.piece.kind].size / 2;

  return {
    by: e.type === "hit" || e.type === "smash" ? e.by : e.piece.owner,
    id: String(e.piece.id),
    kind: e.type === "build" ? workOf(e.piece) : e.piece.kind,
    n: cueCount(e),
    x: e.piece.x + half,
    y: e.piece.y + half,
  };
};

type SelfEvent = Extract<WorldEvent, { type: "brace" | "buy" | "daze" | "level" | "swing" }>;

const selfCount = (e: SelfEvent) => {
  if (e.type === "swing") {
    return e.face;
  }

  return e.type === "daze" ? e.until : 0;
};

const selfCue = (e: SelfEvent) => ({ kind: e.type === "buy" ? e.ware : "", n: selfCount(e) });

const deedCue = (e: Extract<WorldEvent, { type: "cast" | "feat" }>) => {
  const { id, x, y } = e;

  return e.type === "cast"
    ? { id, kind: e.ability, n: e.rank, x, y }
    : { by: e.by, id, kind: e.feat, n: e.score, x, y };
};

export const cueOf = (e: WorldEvent, where: (id: string) => { x: number; y: number }) => {
  const cue: Cue = { by: "", id: "", kind: "", n: 0, type: e.type, x: 0, y: 0 };

  switch (e.type) {
    case "build":
    case "drop":
    case "hit":
    case "smash": {
      Object.assign(cue, pieceCue(e));
      break;
    }

    case "catch":
    case "rescue": {
      Object.assign(cue, { by: e.by, id: e.id, x: e.x, y: e.y });
      break;
    }

    case "refund": {
      Object.assign(cue, { id: e.id, n: e.pay, x: e.x, y: e.y });
      break;
    }

    case "boulder": {
      Object.assign(cue, { n: e.at, x: e.x, y: e.y });
      break;
    }

    case "work": {
      Object.assign(cue, { id: e.to, kind: e.kind, n: e.piece.id, x: e.x, y: e.y });
      break;
    }

    case "cast":
    case "feat": {
      Object.assign(cue, deedCue(e));
      break;
    }

    case "shove": {
      const { high, time, x1, y1 } = e.hop;
      Object.assign(cue, { id: e.id, kind: high ? "high" : "", n: time, x: x1, y: y1 });
      break;
    }

    case "miss": {
      Object.assign(cue, { id: e.id, n: e.prey ? 1 : 0, x: e.x, y: e.y });
      break;
    }

    case "chop": {
      Object.assign(cue, { by: e.by, n: e.fell ? 1 : 0, x: e.x, y: e.y });
      break;
    }

    case "shut": {
      Object.assign(cue, { x: e.x, y: e.y });
      break;
    }

    case "over": {
      cue.kind = e.win;
      break;
    }

    default: {
      Object.assign(cue, where(e.id), { id: e.id, ...selfCue(e) });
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
