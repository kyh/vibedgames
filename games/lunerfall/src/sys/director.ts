import { AFFIXES } from "../data/affixes.ts";
import type { EnemyName } from "../data/animations.ts";
import { biomePalette } from "../data/biomes.ts";
import { OMEN_KINDS } from "../data/omens.ts";
import type { Omen } from "../data/omens.ts";
import { TILE } from "../config.ts";
import type { Grid } from "./grid.ts";
import { footing, surfacesOf } from "./nav.ts";
import { rand } from "./rng.ts";
import type { Spot } from "./world.ts";

export const NIGHTS_PER_BIOME = 5;

const FIRST_CALM = 10;

/** Seconds between nights: enough to cross half the map and still shop. */
export const CALM = 28;
const SURGE = 14;
const LULL_FROM = 0.68;
const NEAR = 96;
const FAR = 232;
const REACH_Y = 120;
const MAX_ALIVE = 26;
const BOSS_ALIVE = 5;
const SWARM_FROM = 7;
const SWARM = 0.7;
const MERCY = [6, 3, 2, 1.5, 1];
const FIRST_STEPS = 9;
const FIRST_STRIDE = 20;

export type Phase = "calm" | "night";

export type DirectorCheckpoint = {
  night: number;
  phase: Phase;
  t: number;
  spawnT: number;
  meteors: number;
  omen: Omen;
  bag: Omen[];
  omenT: number;
  calls: number;
  held: number;
};

export type FallKind = "relic" | "heart" | "shards" | "dust";

export type Spawn = Spot & { name: EnemyName; affix: string | null };

/** What the night asks of the scene this step. */
export type Cue =
  | { kind: "nightfall"; boss: boolean }
  | { kind: "dawn" }
  | { kind: "spawn"; spawns: Spawn[] }
  | { kind: "meteor"; fall: FallKind }
  | { kind: "beacon" }
  | { kind: "rival" }
  | { kind: "bolts" };

/** The night each of them first comes out of the dark. */
export const DEBUTS: readonly (readonly [name: EnemyName, night: number])[] = [
  ["warrior", 1],
  ["spearman", 2],
  ["moth", 3],
  ["archer", 4],
  ["bomber", 4],
  ["warden", 6],
  ["stormcaller", 6],
];

const mostOf = (name: EnemyName, night: number) => {
  if (name === "warden") {
    return 1 + Math.floor(night / 6);
  }

  if (name === "archer") {
    return 2 + Math.floor(night / 5);
  }

  if (name === "stormcaller") {
    return 1 + Math.floor(night / 9);
  }

  return name === "moth" ? 2 + Math.floor(night / 5) : Number.POSITIVE_INFINITY;
};

const rosterFor = (night: number) => {
  const { roster } = biomePalette(biomeOf(night));

  return DEBUTS.flatMap(([name, first]) =>
    first <= night
      ? [{ name, weight: roster[name] * (first === night && night > 1 ? 2.2 : 1) }]
      : [],
  );
};

const pickName = (night: number, count: (name: EnemyName) => number) => {
  const pool = rosterFor(night).filter((p) => count(p.name) < mostOf(p.name, night));
  let roll = rand() * pool.reduce((sum, p) => sum + p.weight, 0);

  for (const p of pool) {
    roll -= p.weight;

    if (roll <= 0) {
      return p.name;
    }
  }

  return "warrior" satisfies EnemyName;
};

const eliteChance = (night: number) => (night < 4 ? 0 : Math.min(0.32, 0.05 * (night - 3)));

export const biomeOf = (night: number) => Math.floor((night - 1) / NIGHTS_PER_BIOME) + 1;
export const isBossNight = (night: number) => night % NIGHTS_PER_BIOME === 0;

export const nightLength = (night: number) =>
  isBossNight(night) ? Number.POSITIVE_INFINITY : Math.min(62, 34 + night * 4);

/** Extra health per enemy, so late nights outgrow a stacked build slowly. */
export const enemyVigor = (night: number) =>
  Math.floor((night - 1) / 3) + Math.max(0, Math.floor((night - 5) * 0.6));

/** How much quicker the crowd moves than on the first night. */
export const enemyHaste = (night: number) => 1 + Math.min(0.35, 0.025 * (night - 1));

/** Extra hearts every blow takes, one more with each world after the third. */
export const enemyHarm = (night: number) => Math.max(0, biomeOf(night) - 3);

/** Extra hearts on top of that from an elite, from the second world on. */
export const eliteHarm = (night: number) => (biomeOf(night) < 2 ? 0 : 1);

/** Extra hearts on top of that from a boss, from the third world on. */
export const bossHarm = (night: number) => (biomeOf(night) < 3 ? 0 : 1);

/** Seconds between arrivals: a build that has come together by the seventh night meets a real crowd. */
export const arrivalGap = (night: number) =>
  Math.max(0.7, 1.8 - night * 0.07) * (night < SWARM_FROM ? 1 : SWARM);

/** Seconds the dark holds back after it lands a blow, while a new arrival finds their feet. */
export const mercy = (night: number) => MERCY[night - 1] ?? 0.6;

const surge = (t: number) => {
  const p = (t % SURGE) / SURGE;

  return p < LULL_FROM ? 0.55 + (p / LULL_FROM) * 0.7 : 0.3;
};

/** How many enemies the night wants alive right now: waves that climb, crest and let go. */
export const pressure = (night: number, t: number, players: number) => {
  if (isBossNight(night)) {
    return BOSS_ALIVE * Math.min(1, t / 12) * (players > 1 ? 1.4 : 1);
  }

  if (night === 1 && t < FIRST_STRIDE) {
    return t < FIRST_STEPS ? 1 : 3 * (players > 1 ? 1.45 : 1);
  }

  const base = 4.4 + night * 1.45;

  return Math.min(MAX_ALIVE, base * surge(t) * (players > 1 ? 1.45 : 1));
};

const GENTLE: ReadonlySet<Omen> = new Set(["vigil", "shower", "blood"]);
const HARD_OMENS = 4;
const BEACON_AT = 5;
const RIVAL_AT = 7;
const BOLTS_EVERY = 1.9;
const SHOWER_EVERY = 2.2;
const HELD = 9;
const HELD_MOST = 26;
const WHOLE = 0.98;
const BLOOD_RUSH = 0.55;

const shuffledOmens = () => {
  const bag: Omen[] = ["blood", "vigil", "hunt", "storm", "shower"];

  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const a = bag[i];
    const b = bag[j];

    if (a !== undefined && b !== undefined) {
      bag[i] = b;
      bag[j] = a;
    }
  }

  return bag;
};

export interface NightWorld {
  grid: Grid;
  alive: number;
  /** How many of one kind stand, or are on their way. */
  count: (name: EnemyName) => number;
  players: readonly Spot[];
  /** A beacon stands unlit: the moon hangs where it is until someone keeps it. */
  beacon: boolean;
}

type Formation = "wall" | "pincer" | "ring";

const formationFor: (night: number) => Formation = (night) => {
  const r = rand();

  if (night < 2 || r < 0.4) {
    return "wall";
  }

  return r < 0.75 ? "pincer" : "ring";
};

/** A standing spot beside the player, on the given side, close enough to matter and far enough to read. */
export const spawnSpot = (grid: Grid, at: Spot, side: number) => {
  const want = NEAR + rand() * (FAR - NEAR);
  const spots: Spot[] = [];

  for (const s of surfacesOf(grid)) {
    const y = (s.r + 1) * TILE;
    const lo = Math.max(s.x0 * TILE + TILE, side > 0 ? at.x + NEAR : at.x - FAR);
    const hi = Math.min((s.x1 + 1) * TILE - TILE, side > 0 ? at.x + FAR : at.x - NEAR);

    if (Math.abs(y - at.y) <= REACH_Y && lo <= hi) {
      spots.push({ x: Math.min(Math.max(at.x + side * want, lo), hi), y });
    }
  }

  return spots[Math.floor(rand() * spots.length)] ?? null;
};

const BESIDE = 60;

const closeness = (dx: number) => Math.max(0, BESIDE - Math.abs(dx)) * 2;

/** The nearest standing room a couple of strides from someone, on the same floor if it has any. */
export const spotBeside = (grid: Grid, at: Spot, side: number) => {
  const near = [side, -side].flatMap((s) => {
    const spot = footing(grid, { x: at.x + s * BESIDE, y: at.y }, 10, 26);

    return spot ? [{ miss: Math.abs(spot.y - at.y) * 3 + closeness(spot.x - at.x), spot }] : [];
  });

  const [best] = near.toSorted((a, b) => a.miss - b.miss);

  return best?.spot ?? { x: at.x, y: at.y };
};

/** Keeps the clock of the run and decides what comes out of the dark, and when. */
export class Director {
  night = 1;
  phase: Phase = "calm";
  /** Seconds into the phase. */
  t = 0;
  private spawnT = 0;
  private meteors = 0;
  /** What sets this night apart; known from the calm before it. */
  omen: Omen = "none";
  private bag: Omen[] = [];
  private omenT = 0;
  private calls = 0;
  private told = 0;
  private held = 0;

  get biome() {
    return biomeOf(this.night);
  }

  get bossNight() {
    return isBossNight(this.night);
  }

  /** Seconds the phase lasts; endless on a boss night. */
  get length() {
    if (this.phase === "night") {
      return nightLength(this.night);
    }

    return this.night === 1 ? FIRST_CALM : CALM;
  }

  get remaining() {
    return Math.max(0, this.length - this.t);
  }

  begin(night = 1) {
    this.night = Math.max(1, Math.floor(night));
    this.phase = "calm";
    this.t = 0;
    this.spawnT = 0;
    this.meteors = 0;
    this.bag = [];
    this.omen = this.drawOmen();
  }

  private drawOmen() {
    this.omenT = 0;
    this.calls = 0;

    if (this.night === 1 || this.bossNight) {
      return "none" satisfies Omen;
    }

    if (this.bag.length === 0) {
      this.bag = shuffledOmens().toSorted(
        (a, b) => Number(a === this.omen) - Number(b === this.omen),
      );
    }

    const at = this.night < HARD_OMENS ? this.bag.findIndex((o) => GENTLE.has(o)) : 0;

    return this.bag.splice(Math.max(0, at), 1)[0] ?? "none";
  }

  /** A blow holds the world still, never the moon. */
  tick(dt: number) {
    this.t += dt;
  }

  /** Nobody is waiting for the dark: bring it on. */
  callNight() {
    if (this.phase === "calm") {
      this.t = this.length;
    }
  }

  /** The boss fell: its night is over. */
  bossSlain() {
    return this.endNight();
  }

  checkpoint() {
    return {
      bag: [...this.bag],
      calls: this.calls,
      held: this.held,
      meteors: this.meteors,
      night: this.night,
      omen: this.omen,
      omenT: this.omenT,
      phase: this.phase,
      spawnT: this.spawnT,
      t: this.t,
    };
  }

  restore(c: DirectorCheckpoint) {
    this.night = c.night;
    this.phase = c.phase;
    this.t = c.t;
    this.spawnT = c.spawnT;
    this.meteors = c.meteors;
    this.omen = c.omen;
    this.bag = [...c.bag];
    this.omenT = c.omenT;
    this.calls = c.calls;
    this.held = c.held;
  }

  /** A guest keeps the host's night, and counts on between its seconds. */
  follow(night: number, calm: boolean, clock: number, omen: Omen) {
    this.told = clock;
    const phase = calm ? "calm" : "night";

    if (night !== this.night || phase !== this.phase || Math.abs(this.t - clock - 0.5) > 0.8) {
      this.t = clock;
    }

    this.night = night;
    this.phase = phase;
    this.omen = omen;
  }

  /** A guest's clock between the host's words: never past the second it last named. */
  coast(dt: number) {
    this.t = Math.min(this.t + dt, Math.max(this.t, this.told + WHOLE));
  }

  step(dt: number, world: NightWorld) {
    this.t += dt;
    const cues: Cue[] = [];

    if (this.phase === "calm") {
      if (this.t >= this.length) {
        this.phase = "night";
        this.t = 0;
        this.spawnT = 0.6;
        this.meteors = 0;
        this.held = 0;
        cues.push({ boss: this.bossNight, kind: "nightfall" });
      }

      return cues;
    }

    if (world.beacon && this.held < HELD_MOST) {
      const over = Math.max(0, this.t - (this.length - HELD));
      this.held += over;
      this.t -= over;
    }

    if (this.t >= this.length) {
      cues.push(this.endNight());

      return cues;
    }

    this.dropMeteors(cues);
    this.stepOmen(dt, cues);
    this.spawnT -= dt;
    const want = pressure(this.night, this.t, world.players.length) * OMEN_KINDS[this.omen].crowd;

    if (this.spawnT <= 0 && world.alive < want && this.remaining > 3) {
      const spawns = this.rollGroup(world, want - world.alive);

      if (spawns.length > 0) {
        cues.push({ kind: "spawn", spawns });
      }

      const rush = this.omen === "blood" ? BLOOD_RUSH : 1;
      this.spawnT = arrivalGap(this.night) * (0.8 + rand() * 0.4) * rush;
    }

    return cues;
  }

  private endNight() {
    this.night += 1;
    this.phase = "calm";
    this.t = 0;
    this.omen = this.drawOmen();

    return { kind: "dawn" } satisfies Cue;
  }

  private stepOmen(dt: number, cues: Cue[]) {
    switch (this.omen) {
      case "vigil": {
        this.once(BEACON_AT, { kind: "beacon" }, cues);
        break;
      }

      case "hunt": {
        this.once(RIVAL_AT, { kind: "rival" }, cues);
        break;
      }

      case "storm": {
        if (this.beat(dt, BOLTS_EVERY)) {
          cues.push({ kind: "bolts" });
        }

        break;
      }

      case "shower": {
        if (this.beat(dt, SHOWER_EVERY)) {
          const r = rand();
          cues.push({ fall: r < 0.8 ? "dust" : "heart", kind: "meteor" });
        }

        break;
      }

      case "none":
      case "blood": {
        break;
      }

      default: {
        const unhandled: never = this.omen;
        throw new Error("unhandled case", { cause: unhandled });
      }
    }
  }

  private once(at: number, cue: Cue, cues: Cue[]) {
    if (this.calls === 0 && this.t >= at) {
      this.calls = 1;
      cues.push(cue);
    }
  }

  private beat(dt: number, every: number) {
    this.omenT -= dt;

    if (this.omenT > 0 || this.t < 3 || this.remaining < 2) {
      return false;
    }

    this.calls += 1;
    this.omenT = every * (0.75 + rand() * 0.5);

    return true;
  }

  private dropMeteors(cues: Cue[]) {
    const at = this.bossNight ? 9 + this.meteors * 22 : this.length * (0.3 + this.meteors * 0.38);
    const due = this.bossNight || this.meteors < (this.night < 3 ? 1 : 2);

    if (!due || this.t < at) {
      return;
    }

    this.meteors += 1;
    cues.push({ fall: this.rollFall(), kind: "meteor" });
  }

  private readonly rollFall: () => FallKind = () => {
    if (this.bossNight) {
      return "heart";
    }

    if (this.night === 1) {
      return "relic";
    }

    const r = rand();

    if (r < 0.34) {
      return "relic";
    }

    return r < 0.68 ? "heart" : "shards";
  };

  private rollGroup(world: NightWorld, room: number) {
    const at = world.players[Math.floor(rand() * world.players.length)];

    if (!at) {
      return [];
    }

    const n = Math.max(
      1,
      Math.min(Math.ceil(room), 1 + Math.floor(rand() * (1.6 + this.night / 4))),
    );

    const formation = this.bossNight ? "ring" : formationFor(this.night);
    const lead = rand() < 0.5 ? -1 : 1;
    const out: Spawn[] = [];

    for (let i = 0; i < n; i += 1) {
      const side = formation === "wall" ? lead : lead * (i % 2 === 0 ? 1 : -1);
      const spot = spawnSpot(world.grid, at, side) ?? spawnSpot(world.grid, at, -side);

      if (spot) {
        const elite = rand() < eliteChance(this.night);
        const affix = elite ? AFFIXES[Math.floor(rand() * AFFIXES.length)] : undefined;

        const name = pickName(
          this.night,
          (kind) => world.count(kind) + out.filter((s) => s.name === kind).length,
        );

        out.push({ ...spot, affix: affix?.id ?? null, name });
      }
    }

    return out;
  }
}
