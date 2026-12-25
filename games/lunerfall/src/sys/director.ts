import { AFFIXES } from "../data/affixes.ts";
import type { EnemyName } from "../data/animations.ts";
import { biomePalette } from "../data/biomes.ts";
import { TILE } from "../config.ts";
import type { Grid } from "./grid.ts";
import { surfacesOf } from "./nav.ts";
import { rand } from "./rng.ts";
import type { Spot } from "./world.ts";

export const NIGHTS_PER_BIOME = 5;

const FIRST_CALM = 5;
const CALM = 16;
const SURGE = 14;
const LULL_FROM = 0.68;
const NEAR = 96;
const FAR = 232;
const REACH_Y = 120;
const MAX_ALIVE = 26;
const BOSS_ALIVE = 5;

export type Phase = "calm" | "night";

export type DirectorCheckpoint = {
  night: number;
  phase: Phase;
  t: number;
  spawnT: number;
  meteors: number;
};

export type FallKind = "relic" | "heart" | "shards";

export type Spawn = Spot & { name: EnemyName; affix: string | null };

/** What the night asks of the scene this step. */
export type Cue =
  | { kind: "nightfall"; boss: boolean }
  | { kind: "dawn" }
  | { kind: "spawn"; spawns: Spawn[] }
  | { kind: "meteor"; fall: FallKind };

const DEBUTS: readonly EnemyName[] = ["warrior", "spearman", "archer", "bomber"];

const rosterFor = (night: number) => {
  const { roster } = biomePalette(biomeOf(night));
  const known = DEBUTS.slice(0, night);

  return known.map((name, i) => ({
    name,
    weight: roster[name] * (night <= DEBUTS.length && i === night - 1 && night > 1 ? 2 : 1),
  }));
};

const pickName = (night: number) => {
  const pool = rosterFor(night);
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
export const enemyVigor = (night: number) => Math.floor((night - 1) / 4);

const surge = (t: number) => {
  const p = (t % SURGE) / SURGE;

  return p < LULL_FROM ? 0.55 + (p / LULL_FROM) * 0.7 : 0.3;
};

/** How many enemies the night wants alive right now: waves that climb, crest and let go. */
export const pressure = (night: number, t: number, players: number) => {
  if (isBossNight(night)) {
    return BOSS_ALIVE * Math.min(1, t / 12) * (players > 1 ? 1.4 : 1);
  }

  const base = 4.2 + night * 1.3;

  return Math.min(MAX_ALIVE, base * surge(t) * (players > 1 ? 1.45 : 1));
};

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

/** Keeps the clock of the run and decides what comes out of the dark, and when. */
export class Director {
  night = 1;
  phase: Phase = "calm";
  /** Seconds into the phase. */
  t = 0;
  private spawnT = 0;
  private meteors = 0;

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
  }

  /** The boss fell: its night is over. */
  bossSlain() {
    return this.endNight();
  }

  checkpoint() {
    return {
      meteors: this.meteors,
      night: this.night,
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
  }

  /** A guest keeps the host's night, and counts on between its seconds. */
  follow(night: number, calm: boolean, clock: number) {
    const phase = calm ? "calm" : "night";

    if (night !== this.night || phase !== this.phase || Math.abs(this.t - clock - 0.5) > 0.8) {
      this.t = clock;
    }

    this.night = night;
    this.phase = phase;
  }

  step(dt: number, world: { grid: Grid; alive: number; players: readonly Spot[] }) {
    this.t += dt;
    const cues: Cue[] = [];

    if (this.phase === "calm") {
      if (this.t >= this.length) {
        this.phase = "night";
        this.t = 0;
        this.spawnT = 0.6;
        this.meteors = 0;
        cues.push({ boss: this.bossNight, kind: "nightfall" });
      }

      return cues;
    }

    if (this.t >= this.length) {
      cues.push(this.endNight());

      return cues;
    }

    this.dropMeteors(cues);
    this.spawnT -= dt;
    const want = pressure(this.night, this.t, world.players.length);

    if (this.spawnT <= 0 && world.alive < want && this.remaining > 3) {
      const spawns = this.rollGroup(world, want - world.alive);

      if (spawns.length > 0) {
        cues.push({ kind: "spawn", spawns });
      }

      this.spawnT = Math.max(0.7, 2.1 - this.night * 0.08) * (0.8 + rand() * 0.4);
    }

    return cues;
  }

  private endNight() {
    this.night += 1;
    this.phase = "calm";
    this.t = 0;

    return { kind: "dawn" } satisfies Cue;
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

  private rollGroup(world: { grid: Grid; players: readonly Spot[] }, room: number) {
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
        out.push({ ...spot, affix: affix?.id ?? null, name: pickName(this.night) });
      }
    }

    return out;
  }
}
