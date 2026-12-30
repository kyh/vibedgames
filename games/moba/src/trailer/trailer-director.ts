import type { Game } from "phaser";
import { Scene, Scenes } from "phaser";

import { SIM_DT } from "../data/config.ts";
import type { CreepKind, Team } from "../data/config.ts";
import type { AbilityKey } from "../data/heroes.ts";
import type { LaneId } from "../data/map.ts";
import { NEUTRAL_CAMPS } from "../data/map.ts";
import { resetSound, resumeAudio, setMutedTransient, updateSoundscape } from "../render/audio.ts";
import { SCORE_STEP_SECONDS } from "../render/score.ts";
import { WorldView } from "../render/view.ts";
import { castAbility } from "../sim/abilities.ts";
import { dealDamage, updateStructureGating } from "../sim/combat.ts";
import { recomputeHeroStats } from "../sim/herokit.ts";
import type { Vec2 } from "../sim/math.ts";
import type { Unit, World } from "../sim/types.ts";
import { createWorld, issueOrder, spawnCreepAt, spawnHero, step } from "../sim/world.ts";
import { createFilm } from "../three/film.ts";
import type { Lens } from "../three/film.ts";
import { createTrailer } from "./trailer-shell.ts";
import type { TrailerScene } from "./trailer-shell.ts";

interface Cue {
  at: number;
  run: () => void;
}

interface Ramp {
  from: number;
  to: number;
  rate: number;
}

type LensKey = Lens & { at: number };

interface Shot {
  world: World;
  keys: LensKey[];
  cues: Cue[];
  ramps?: Ramp[];
}

interface HeroOpts {
  hp?: number;
  bot?: boolean;
  slot?: number;
}

const ABILITY_KEYS: AbilityKey[] = ["Q", "W", "E", "R"];
const RAMP_EDGE_MS = 110;
const TELEPORT = 150;

const smooth = (k: number) => k * k * (3 - 2 * k);
const clamp01 = (k: number) => Math.max(0, Math.min(1, k));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

const lensAt: (keys: LensKey[], t: number) => Lens = (keys, t) => {
  const next = keys.findIndex((key) => key.at > t);
  const b = keys[next === -1 ? keys.length - 1 : next];
  const a = keys[next === -1 ? keys.length - 1 : Math.max(0, next - 1)];

  if (!a || !b) {
    throw new Error("A shot needs a camera");
  }

  const span = b.at - a.at;
  const k = span > 0 ? smooth(clamp01((t - a.at) / span)) : 1;

  return {
    away: mix(a.away, b.away, k),
    fov: mix(a.fov, b.fov, k),
    h: mix(a.h, b.h, k),
    pitch: mix(a.pitch, b.pitch, k),
    roll: mix(a.roll ?? 0, b.roll ?? 0, k),
    x: mix(a.x, b.x, k),
    y: mix(a.y, b.y, k),
    yaw: mix(a.yaw, b.yaw, k),
  };
};

const rateAt = (ramps: Ramp[], t: number) => {
  let rate = 1;

  for (const ramp of ramps) {
    const inside = Math.min((t - ramp.from) / RAMP_EDGE_MS, (ramp.to - t) / RAMP_EDGE_MS);
    rate = Math.min(rate, mix(1, ramp.rate, smooth(clamp01(inside))));
  }

  return rate;
};

const stage = (seed: number) => {
  const world = createWorld(seed);
  world.nextWaveAt = Number.POSITIVE_INFINITY;

  for (const camp of NEUTRAL_CAMPS) {
    world.campRespawnAt[camp.id] = Number.POSITIVE_INFINITY;
  }

  return world;
};

const pump = (world: World, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / SIM_DT); i += 1) {
    step(world, SIM_DT);
  }

  world.fx.length = 0;
};

const hero = (w: World, id: string, team: Team, x: number, y: number, opts: HeroOpts = {}) => {
  const unit = spawnHero(w, id, team, `${team}-${id}`, opts.bot ?? false, opts.slot ?? 0);

  if (unit.hero) {
    for (const key of ABILITY_KEYS) {
      unit.hero.abilities[key].rank = key === "R" ? 3 : 4;
    }

    recomputeHeroStats(unit);
  }

  Object.assign(unit, {
    facing: team === "radiant" ? 1 : -1,
    hp: unit.maxHp * (opts.hp ?? 1),
    order: { type: "hold" },
    x,
    y,
  });

  return unit;
};

const wave = (w: World, team: Team, lane: LaneId, kinds: CreepKind[], at: Vec2, gap = 44) =>
  kinds.map((kind, i) =>
    spawnCreepAt(
      w,
      team,
      lane,
      kind,
      at.x + (team === "radiant" ? -1 : 1) * Math.floor(i / 3) * 62 + (i % 2) * 22,
      at.y + ((i % 3) - 1) * gap,
    ),
  );

const cast = (w: World, unit: Unit, key: AbilityKey, at?: Vec2, target?: Unit) => {
  if (!unit.hero || !unit.alive) {
    return;
  }

  unit.hero.abilities[key].readyAt = 0;
  castAbility(w, unit, {
    key,
    point: at ? { x: at.x, y: at.y } : undefined,
    targetId: target?.id,
  });
};

const attack = (w: World, unit: Unit, target: Unit) => {
  issueOrder(w, unit, { targetId: target.id, type: "attackUnit" });
};

const fell = (w: World, attacker: Unit, victim: Unit | undefined) => {
  for (const damage of [1e4, 1e5, 1e6, 1e7]) {
    if (victim?.alive === true) {
      dealDamage(w, attacker, victim, damage, "physical", {});
    }
  }

  w.fx = w.fx.filter((fx) => fx.t !== "empower" && fx.t !== "teamGold");
};

const structure = (w: World, id: string) => {
  const unit = w.units.get(id);

  if (!unit) {
    throw new Error(`No structure ${id}`);
  }

  return unit;
};

const MELEE: CreepKind[] = ["melee", "melee", "melee"];
const RANGED: CreepKind[] = ["ranged", "ranged"];

const raze = (w: World, ids: string[]) => {
  for (const id of ids) {
    const tower = structure(w, id);
    tower.alive = false;
    tower.hp = 0;
  }

  updateStructureGating(w);

  for (const id of ids) {
    w.units.delete(id);
  }
};

const bridgeClash: () => Shot = () => {
  const w = stage(11);
  const storm = hero(w, "stormcaller", "radiant", 1800, 588);
  const iron = hero(w, "ironvow", "radiant", 1905, 610);
  const grix = hero(w, "emberhex", "dire", 2330, 560);
  const foe = hero(w, "ironvow", "dire", 2225, 610);
  const mob = wave(w, "dire", "top", [...MELEE, ...MELEE, ...RANGED], { x: 2090, y: 576 });
  wave(w, "radiant", "top", MELEE, { x: 1985, y: 576 });
  attack(w, iron, foe);
  attack(w, foe, iron);
  pump(w, 0.4);

  return {
    cues: [
      {
        at: 110,
        run: () => {
          cast(w, storm, "Q", { x: 2400, y: 582 });
        },
      },
      {
        at: 260,
        run: () => {
          cast(w, grix, "Q", { x: 1960, y: 590 });
        },
      },
      {
        at: 1180,
        run: () => {
          cast(w, storm, "Q", { x: 2400, y: 582 });
        },
      },
      ...[...mob, foe].map((victim, i) => ({
        at: 1260 + i * 50,
        run: () => {
          fell(w, storm, victim);
        },
      })),
    ],
    keys: [
      { at: 0, away: 330, fov: 46, h: 38, pitch: 0.14, x: 1900, y: 585, yaw: -0.36 },
      { at: 900, away: 360, fov: 46, h: 50, pitch: 0.17, x: 2050, y: 580, yaw: -0.12 },
      { at: 2150, away: 300, fov: 46, h: 56, pitch: 0.12, x: 2090, y: 580, yaw: 0.12 },
    ],
    world: w,
  };
};

const towerFall: () => Shot = () => {
  const w = stage(31);
  const tower = structure(w, "d-top-t1");
  const grix = hero(w, "emberhex", "radiant", 2235, 555);
  const fizzle = hero(w, "boomtinker", "radiant", 2205, 650);
  const mob = wave(w, "dire", "top", [...MELEE, ...RANGED], { x: 2440, y: 620 });
  wave(w, "radiant", "top", MELEE, { x: 2320, y: 616 });
  cast(w, fizzle, "Q", { x: 2455, y: 620 });
  pump(w, 0.35);

  return {
    cues: [
      {
        at: 60,
        run: () => {
          cast(w, grix, "R", tower);
        },
      },
      {
        at: 300,
        run: () => {
          for (const victim of mob) {
            fell(w, fizzle, victim);
          }
        },
      },
      {
        at: 960,
        run: () => {
          fell(w, grix, tower);
        },
      },
    ],
    keys: [
      { at: 0, away: 470, fov: 40, h: 66, pitch: 0.16, x: 2370, y: 570, yaw: 0.3 },
      { at: 900, away: 440, fov: 40, h: 92, pitch: 0.08, x: 2420, y: 545, yaw: 0.18 },
      { at: 2150, away: 400, fov: 40, h: 84, pitch: 0.1, x: 2430, y: 550, yaw: 0.06 },
    ],
    ramps: [{ from: 960, rate: 0.55, to: 1450 }],
    world: w,
  };
};

const grimhorn: () => Shot = () => {
  const w = stage(41);
  w.campRespawnAt.grimhorn = 0;
  pump(w, 0.1);
  const boss = [...w.units.values()].find((u) => u.boss?.kind === "grimhorn");

  if (!boss?.boss) {
    throw new Error("Grimhorn did not wake");
  }

  const iron = hero(w, "ironvow", "radiant", 1915, 1545);
  const storm = hero(w, "stormcaller", "radiant", 1835, 1490);
  const brew = hero(w, "brewkeeper", "radiant", 1870, 1580);
  const grix = hero(w, "emberhex", "radiant", 2205, 1560);

  for (const unit of [storm, brew, grix]) {
    attack(w, unit, boss);
  }

  dealDamage(w, iron, boss, 40, "physical", {});
  boss.boss.step = 0;
  boss.boss.nextAt = w.now;
  pump(w, 0.2);

  return {
    cues: [
      {
        at: 1150,
        run: () => {
          cast(w, brew, "W", boss);
        },
      },
      {
        at: 1300,
        run: () => {
          cast(w, storm, "Q", boss);
        },
      },
      {
        at: 1450,
        run: () => {
          cast(w, grix, "Q", boss);
        },
      },
      {
        at: 2200,
        run: () => {
          fell(w, grix, boss);
        },
      },
    ],
    keys: [
      { at: 0, away: 380, fov: 44, h: 84, pitch: 0.05, x: 2020, y: 1510, yaw: -0.26 },
      { at: 850, away: 420, fov: 46, h: 78, pitch: 0.12, x: 2010, y: 1510, yaw: -0.1 },
      { at: 2860, away: 330, fov: 44, h: 72, pitch: 0.09, x: 2040, y: 1510, yaw: 0.22 },
    ],
    ramps: [
      { from: 760, rate: 0.5, to: 1120 },
      { from: 2200, rate: 0.7, to: 2860 },
    ],
    world: w,
  };
};

const teamfight: () => Shot = () => {
  const w = stage(34);
  const iron = hero(w, "ironvow", "radiant", 1985, 1545);
  const dusk = hero(w, "duskblade", "radiant", 1890, 1500);
  const storm = hero(w, "stormcaller", "radiant", 1830, 1560);
  const grix = hero(w, "emberhex", "dire", 2130, 1500);
  const foe = hero(w, "ironvow", "dire", 2070, 1560);
  hero(w, "brewkeeper", "dire", 2345, 1535);

  for (const [a, b] of [
    [iron, foe],
    [storm, foe],
    [foe, iron],
  ] as const) {
    attack(w, a, b);
  }

  pump(w, 0.3);
  cast(w, grix, "Q", { x: 1960, y: 1530 });

  return {
    cues: [
      {
        at: 420,
        run: () => {
          cast(w, storm, "Q", foe);
        },
      },
      {
        at: 700,
        run: () => {
          cast(w, iron, "R");
        },
      },
      {
        at: 980,
        run: () => {
          cast(w, dusk, "R", grix, grix);
        },
      },
      {
        at: 1720,
        run: () => {
          fell(w, dusk, grix);
        },
      },
      {
        at: 860,
        run: () => {
          fell(w, iron, foe);
        },
      },
    ],
    keys: [
      { at: 0, away: 430, fov: 44, h: 50, pitch: 0.18, x: 2020, y: 1520, yaw: 0.34 },
      { at: 1000, away: 380, fov: 44, h: 56, pitch: 0.14, x: 2050, y: 1520, yaw: 0.1 },
      { at: 2150, away: 300, fov: 42, h: 54, pitch: 0.1, x: 2110, y: 1515, yaw: -0.12 },
    ],
    ramps: [{ from: 1120, rate: 0.6, to: 1800 }],
    world: w,
  };
};

const lastBlow: () => Shot = () => {
  const w = stage(36);
  raze(w, ["d-bot-t1", "d-bot-t2", "d-top-t2", "d-base-1", "d-base-2"]);
  const guardian = structure(w, "d-ancient");
  const iron = hero(w, "ironvow", "radiant", 3225, 1600);
  const dusk = hero(w, "duskblade", "radiant", 3150, 1650);
  const storm = hero(w, "stormcaller", "radiant", 3105, 1590);
  const grix = hero(w, "emberhex", "radiant", 3150, 1530);

  for (const unit of [dusk, storm, grix]) {
    attack(w, unit, guardian);
  }

  pump(w, 0.2);
  dealDamage(w, iron, guardian, 40, "physical", {});

  if (guardian.boss) {
    guardian.boss.step = 1;
    guardian.boss.nextAt = w.now;
  }

  pump(w, 0.75);

  return {
    cues: [
      {
        at: 560,
        run: () => {
          cast(w, iron, "E");
        },
      },
      {
        at: 700,
        run: () => {
          cast(w, storm, "Q", guardian);
        },
      },
      {
        at: 780,
        run: () => {
          cast(w, grix, "Q", guardian);
        },
      },
      {
        at: 940,
        run: () => {
          cast(w, dusk, "R", guardian, guardian);
        },
      },
      {
        at: 1560,
        run: () => {
          fell(w, dusk, guardian);
        },
      },
      {
        at: 1900,
        run: () => {
          cast(w, grix, "Q", { x: 3520, y: 1536 });
        },
      },
      {
        at: 2260,
        run: () => {
          cast(w, storm, "Q", { x: 3600, y: 1536 });
        },
      },
    ],
    keys: [
      { at: 0, away: 350, fov: 48, h: 104, pitch: 0.04, x: 3275, y: 1590, yaw: 0.04 },
      { at: 900, away: 370, fov: 48, h: 88, pitch: 0.1, x: 3295, y: 1590, yaw: 0.04 },
      { at: 1750, away: 350, fov: 46, h: 84, pitch: 0.08, x: 3310, y: 1590, yaw: 0.02 },
      { at: 2750, away: 560, fov: 48, h: 150, pitch: 0.06, x: 3450, y: 1570, yaw: -0.12 },
      { at: 4290, away: 500, fov: 48, h: 116, pitch: 0.07, x: 3450, y: 1580, yaw: -0.2 },
    ],
    ramps: [{ from: 1560, rate: 0.6, to: 2100 }],
    world: w,
  };
};

const SCORE_PACE = 1.5;
const STEP_MS = (SCORE_STEP_SECONDS * 1000) / SCORE_PACE;

const SHOTS: { id: string; steps: number; build: () => Shot }[] = [
  { build: bridgeClash, id: "bridge-clash", steps: 9 },
  { build: towerFall, id: "tower-fall", steps: 9 },
  { build: grimhorn, id: "grimhorn", steps: 11 },
  { build: teamfight, id: "teamfight", steps: 8 },
  { build: lastBlow, id: "last-blow", steps: 17 },
];

class TrailerStage extends Scene {
  private view!: WorldView;
  private shot!: Shot;
  private advance!: (dt: number) => void;
  private acc = 0;
  private rate = 1;
  private beat = 0;
  private readonly was = new Map<string, Vec2>();

  constructor() {
    super("TrailerStage");
  }

  create() {
    this.view = new WorldView(this);
    this.view.buildTerrain(true);
    this.view.poseOf = (id) => this.pose(id);
    this.open(bridgeClash());
    this.view.shoot(createFilm, lensAt(this.shot.keys, 0));
    resetSound();
    setMutedTransient(true);
    this.events.once(Scenes.Events.SHUTDOWN, resetSound);
    this.advance = createTrailer({
      onGesture: () => {
        setMutedTransient(false);
        resumeAudio();
      },
      scenes: SHOTS.map((spec) => this.scripted(spec)),
    });
  }

  private scripted({ build, id, steps }: (typeof SHOTS)[number]) {
    let waiting: Cue[] = [];

    return {
      duration: steps * STEP_MS,
      id,
      run: (t) => {
        while (waiting[0] && waiting[0].at <= t) {
          waiting.shift()?.run();
        }

        this.rate = rateAt(this.shot.ramps ?? [], t);
        this.view.setLens(lensAt(this.shot.keys, t));
      },
      setup: () => {
        this.open(build());
        waiting = this.shot.cues.toSorted((a, b) => a.at - b.at);
      },
    } satisfies TrailerScene;
  }

  private open(shot: Shot) {
    this.view.clearUnitViews();
    this.view.resetStructures();
    this.shot = shot;
    this.acc = 0;
    this.was.clear();
  }

  private pose(id: string) {
    const { projectiles, units } = this.shot.world;
    const now = units.get(id) ?? projectiles.get(id);
    const was = this.was.get(id);

    if (!now || !was || Math.hypot(now.x - was.x, now.y - was.y) > TELEPORT) {
      return now;
    }

    const k = this.acc / SIM_DT;

    return { x: mix(was.x, now.x, k), y: mix(was.y, now.y, k) };
  }

  private play(dt: number) {
    const { world } = this.shot;
    this.acc += dt;

    while (this.acc >= SIM_DT) {
      this.was.clear();

      for (const [id, { x, y }] of [...world.units, ...world.projectiles]) {
        this.was.set(id, { x, y });
      }

      step(world, SIM_DT);
      this.acc -= SIM_DT;
    }
  }

  override update(_t: number, deltaMs: number) {
    const film = Math.min(50, deltaMs);
    this.advance(film);
    this.beat += (film / 1000) * SCORE_PACE;
    updateSoundscape({
      kind: window.__trailer?.done === true ? "ended" : "battle",
      time: this.beat,
      water: false,
    });
    const dt = (film / 1000) * this.rate;
    this.play(dt);
    const lens = lensAt(this.shot.keys, window.__trailer?.t ?? 0);
    const cam = this.cameras.main;
    cam.setZoom(1);
    cam.setScroll(lens.x - cam.width / 2, lens.y - cam.height / 2);
    this.view.sync(this.shot.world, dt);
  }
}

/** Called from BootScene's ?trailer=1 branch (after assets + anims are ready). */
export const launchTrailer = (game: Game) => {
  game.scene.add("TrailerStage", TrailerStage, true);
};
