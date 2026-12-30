import type { Game } from "phaser";
import { Math as PhaserMath, Scene, Scenes } from "phaser";

import { SIM_DT } from "../data/config.ts";
import type { CreepKind, Team } from "../data/config.ts";
import type { AbilityKey } from "../data/heroes.ts";
import { NEUTRAL_CAMPS, WORLD } from "../data/map.ts";
import type { LaneId } from "../data/map.ts";
import { castAbility } from "../sim/abilities.ts";
import { dealDamage, updateStructureGating } from "../sim/combat.ts";
import { recomputeHeroStats } from "../sim/herokit.ts";
import { createWorld, dashHero, issueOrder, spawnCreepAt, spawnHero, step } from "../sim/world.ts";
import type { Unit, World } from "../sim/types.ts";
import { resetSound, resumeAudio, setMutedTransient, sfx } from "../render/audio.ts";
import { WorldView } from "../render/view.ts";
import { createBrawl } from "./brawl.ts";
import { runTrailer } from "./trailer-shell.ts";
import type { TrailerScene } from "./trailer-shell.ts";

const ABILITY_KEYS: AbilityKey[] = ["Q", "W", "E", "R"];

interface CamPose {
  x: number;
  y: number;
  z: number;
}

type Ease = (k: number) => number;

const easeInOut: Ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const easeOut: Ease = (k) => 1 - (1 - k) ** 3;

interface CamMove {
  from: CamPose;
  to: CamPose;
  dur: number;
  t: number;
  ease: Ease;
}

const clampAxis = (v: number, half: number, max: number) =>
  half * 2 >= max ? max / 2 : PhaserMath.Clamp(v, half, max - half);

type CamFollow =
  | { kind: "none" }
  | { kind: "unit"; id: string; k: number }
  | { kind: "fight"; units: Unit[]; k: number }
  | { kind: "fireball"; k: number; lastX: number; lastY: number };

interface Cue {
  at: number;
  fn: () => void;
  fired?: boolean;
}

interface SceneScript {
  cues?: Cue[];
  frame?: (t: number, dt: number) => void;
  done?: () => void;
}

interface HeroOpts {
  bot?: boolean;
  hpFrac?: number;
  facing?: 1 | -1;
  slot?: number;
}

const heroAt: (
  w: World,
  defId: string,
  team: Team,
  tag: string,
  x: number,
  y: number,
  o?: HeroOpts,
) => Unit = (w, defId, team, tag, x, y, o = {}) => {
  const u = spawnHero(w, defId, team, tag, o.bot ?? false, o.slot ?? 0);
  const h = u.hero;

  if (h) {
    for (const k of ABILITY_KEYS) {
      h.abilities[k].rank = k === "R" ? 3 : 4;
    }

    recomputeHeroStats(u);
    u.hp = u.maxHp;

    if (o.hpFrac !== undefined) {
      u.hp = Math.max(1, u.maxHp * o.hpFrac);
    }
  }

  u.x = x;
  u.y = y;
  u.facing = o.facing ?? (team === "radiant" ? 1 : -1);
  u.order = { type: "hold" };

  return u;
};

const toughen = (u: Unit, hp: number) => {
  u.maxHp = hp;
  u.hp = hp;
};

const lastLegs = (u: Unit) => {
  u.hp = Math.min(u.hp, 12);
};

const creepPack: (
  w: World,
  team: Team,
  lane: LaneId,
  kinds: CreepKind[],
  x: number,
  y: number,
  spreadY?: number,
) => Unit[] = (w, team, lane, kinds, x, y, spreadY = 56) =>
  kinds.map((k, i) =>
    spawnCreepAt(w, team, lane, k, x + (i % 2) * 34, y + (i - (kinds.length - 1) / 2) * spreadY),
  );

const openCamp = (w: World, campId: string) => {
  w.campRespawnAt[campId] = 0;
};

const campUnits = (w: World, campId: string) => {
  const out: Unit[] = [];

  for (const u of w.units.values()) {
    if (u.creep?.camp === campId && u.alive) {
      out.push(u);
    }
  }

  return out;
};

const weakest = (units: Unit[]) => {
  let best: Unit | undefined;

  for (const u of units) {
    if (!u.alive) {
      continue;
    }

    if (!best || u.hp < best.hp) {
      best = u;
    }
  }

  return best;
};

const finish = (w: World, attacker: Unit, victim: Unit | undefined, crit = false) => {
  if (!victim || !victim.alive) {
    return;
  }

  const deaths = victim.hero?.deaths ?? -1;

  for (let raw = 9999; raw < 1e7; raw *= 8) {
    dealDamage(w, attacker, victim, raw, "physical", { crit });

    if (!victim.alive) {
      return;
    }

    if (victim.hero && victim.hero.deaths !== deaths) {
      return;
    }
  }
};

const forceCast = (
  w: World,
  u: Unit,
  key: AbilityKey,
  aim: { point?: { x: number; y: number }; targetId?: string } = {},
) => {
  const h = u.hero;

  if (!h || !u.alive) {
    return;
  }

  h.abilities[key].readyAt = 0;
  castAbility(w, u, { key, point: aim.point, targetId: aim.targetId });
};

const retireStructure = (w: World, id: string) => {
  const u = w.units.get(id);

  if (!u || u.kind !== "structure") {
    return;
  }

  u.alive = false;
  u.hp = 0;
  updateStructureGating(w);
};

const scene: (
  stage: TrailerStage,
  id: string,
  duration: number,
  build: (s: TrailerStage) => SceneScript,
) => TrailerScene = (stage, id, duration, build) => {
  let cues: Cue[] = [];
  let frame: SceneScript["frame"];
  let done: SceneScript["done"];

  return {
    duration,
    id,
    run: (t, dt) => {
      stage.hold = false;

      for (const c of cues) {
        if (c.fired !== true && t >= c.at) {
          c.fired = true;
          c.fn();
        }
      }

      frame?.(t, dt);
    },
    setup: () => {
      const r = build(stage);
      cues = r.cues ?? [];
      ({ done, frame } = r);
      stage.hold = true;
    },
    teardown: () => {
      done?.();
      stage.worldView.setTarget("");
    },
  };
};

const buildConfig = (stage: TrailerStage) => {
  const scenes: TrailerScene[] = [
    scene(stage, "roster-6", 1500, (s) => {
      const w = s.installWorld(26);
      const ember = heroAt(w, "emberhex", "radiant", "r6", 1950, 1468);
      creepPack(w, "dire", "top", ["melee", "melee", "melee", "melee", "siege"], 2140, 1500, 46);
      s.worldView.playerHeroId = ember.id;
      s.pump(0.25);
      forceCast(w, ember, "R", { point: { x: 2060, y: 1500 } });
      s.pump(0.2);
      s.cut(2040, 1494, s.zb(2.3));
      s.glide(2058, 1500, s.zb(2.55), 1500, easeOut);

      return {};
    }),

    scene(stage, "cold-open-skirmish", 3400, (s) => {
      const w = s.installWorld(11);
      const dusk = heroAt(w, "duskblade", "radiant", "co-dusk", 1660, 640);
      const storm = heroAt(w, "stormcaller", "radiant", "co-storm", 1560, 570);
      const iron = heroAt(w, "ironvow", "dire", "co-iron", 1830, 620, { hpFrac: 0.4 });

      const ember = heroAt(w, "emberhex", "dire", "co-ember", 1930, 545, {
        hpFrac: 0.85,
      });

      creepPack(
        w,
        "radiant",
        "top",
        ["melee", "melee", "melee", "ranged", "ranged"],
        1740,
        686,
        44,
      );
      creepPack(w, "dire", "top", ["melee", "melee", "melee", "ranged", "ranged"], 1876, 662, 44);
      issueOrder(w, dusk, { targetId: iron.id, type: "attackUnit" });
      issueOrder(w, storm, { targetId: ember.id, type: "attackUnit" });
      issueOrder(w, iron, { targetId: dusk.id, type: "attackUnit" });
      issueOrder(w, ember, { targetId: storm.id, type: "attackUnit" });
      s.worldView.playerHeroId = dusk.id;
      s.pump(1.2);
      s.cut(1810, 608, s.zb(1.9));
      s.glide(1870, 612, s.zb(2.15), 3400, easeInOut);

      return {
        cues: [
          {
            at: 300,
            fn: () => {
              forceCast(w, storm, "Q", { point: { x: 2150, y: 620 } });
            },
          },
          {
            at: 800,
            fn: () => {
              forceCast(w, ember, "Q", { point: { x: dusk.x, y: dusk.y } });
            },
          },
          {
            at: 1250,
            fn: () => {
              forceCast(w, dusk, "Q", { point: { x: ember.x, y: ember.y } });
              issueOrder(w, dusk, { targetId: ember.id, type: "attackUnit" });
            },
          },
          {
            at: 1600,
            fn: () => {
              forceCast(w, iron, "Q", { targetId: dusk.id });
            },
          },
          {
            at: 1900,
            fn: () => {
              iron.hp = Math.min(iron.hp, 55);
            },
          },
          {
            at: 2400,
            fn: () => {
              finish(w, dusk, w.units.get(iron.id));
            },
          },
        ],
      };
    }),

    scene(stage, "map-reveal", 1800, (s) => {
      const w = s.installWorld(12);
      const wave: CreepKind[] = ["melee", "melee", "melee", "melee", "ranged", "ranged"];
      creepPack(w, "radiant", "top", wave, 1760, 578, 30);
      creepPack(w, "dire", "top", wave, 2340, 578, 30);
      creepPack(w, "radiant", "bottom", wave, 1900, 2528, 30);
      creepPack(w, "dire", "bottom", wave, 2200, 2528, 30);
      const mid: CreepKind[] = ["melee", "melee", "ranged"];
      creepPack(w, "radiant", "top", mid, 1680, 1520, 34);
      creepPack(w, "dire", "top", mid, 1820, 1520, 34);
      creepPack(w, "dire", "bottom", mid, 2400, 1520, 34);
      creepPack(w, "radiant", "bottom", mid, 2260, 1520, 34);

      for (const c of NEUTRAL_CAMPS) {
        openCamp(w, c.id);
      }

      s.pump(1.6);
      s.cut(2050, 578, s.zb(1.6));
      s.glide(WORLD.width / 2, WORLD.height / 2, s.zMap() * 1.12, 1700, easeInOut);

      return {};
    }),

    scene(stage, "the-run", 1600, (s) => {
      const w = s.installWorld(45);

      const storm = heroAt(w, "stormcaller", "radiant", "run", 2700, 2496);

      const hunter = heroAt(w, "duskblade", "dire", "run-d1", 2905, 2452, {
        facing: -1,
      });

      const caster = heroAt(w, "emberhex", "dire", "run-d2", 2950, 2548, {
        facing: -1,
      });

      creepPack(
        w,
        "radiant",
        "bottom",
        ["melee", "melee", "melee", "melee", "ranged", "ranged"],
        1470,
        2500,
        40,
      );
      issueOrder(w, storm, { to: { x: 1450, y: 2500 }, type: "move" });

      for (const d of [hunter, caster]) {
        issueOrder(w, d, { targetId: storm.id, type: "attackUnit" });
      }

      for (const c of creepPack(
        w,
        "dire",
        "bottom",
        ["melee", "melee", "ranged"],
        3040,
        2496,
        44,
      )) {
        issueOrder(w, c, { targetId: storm.id, type: "attackUnit" });
      }

      s.worldView.playerHeroId = storm.id;
      s.pump(0.3);
      s.cut(2600, 2466, s.zb(2.2));
      s.followUnit(storm.id, 3.4);

      return {
        cues: [
          {
            at: 120,
            fn: () => {
              dashHero(w, storm, -1, 0.02);
            },
          },
          {
            at: 220,
            fn: () => {
              forceCast(w, caster, "Q", { point: { x: storm.x - 40, y: storm.y } });
            },
          },
          {
            at: 950,
            fn: () => {
              dashHero(w, storm, -1, 0.02);
              s.followUnit(storm.id, 6);
            },
          },
          {
            at: 1050,
            fn: () => {
              issueOrder(w, storm, { to: { x: 2050, y: 2500 }, type: "attackMove" });
            },
          },
        ],
      };
    }),

    scene(stage, "the-lane", 2600, (s) => {
      const w = s.installWorld(46);
      const ours: CreepKind[] = ["melee", "melee", "melee", "melee", "ranged", "ranged", "siege"];
      const mine = creepPack(w, "radiant", "top", ours, 2190, 575, 40);

      const theirs = creepPack(
        w,
        "dire",
        "top",
        ["melee", "melee", "melee", "melee", "ranged", "ranged"],
        2340,
        575,
        40,
      );

      const storm = heroAt(w, "stormcaller", "radiant", "lane", 2120, 632);

      const foe = heroAt(w, "duskblade", "dire", "lane-foe", 2440, 618, {
        facing: -1,
        hpFrac: 0.75,
      });

      issueOrder(w, storm, { to: { x: 2270, y: 600 }, type: "attackMove" });
      const [head] = mine;

      if (head) {
        issueOrder(w, foe, { targetId: head.id, type: "attackUnit" });
      }

      s.worldView.playerHeroId = storm.id;
      s.pump(1.4);
      s.cut(2225, 552, s.zb(1.6));
      s.glide(2295, 548, s.zb(1.78), 2600, easeInOut);

      return {
        cues: [
          {
            at: 400,
            fn: () => {
              forceCast(w, storm, "W", { targetId: foe.id });
            },
          },
          {
            at: 800,
            fn: () => {
              finish(w, storm, weakest(theirs));
            },
          },
          {
            at: 1500,
            fn: () => {
              finish(w, storm, weakest(theirs));
            },
          },
          {
            at: 2100,
            fn: () => {
              finish(w, storm, weakest(theirs));
            },
          },
        ],
      };
    }),

    scene(stage, "roster-4", 1400, (s) => {
      const w = s.installWorld(24);
      const storm = heroAt(w, "stormcaller", "radiant", "r4", 772, 1620);

      const line = creepPack(
        w,
        "dire",
        "top",
        ["melee", "melee", "ranged", "melee", "ranged", "melee", "melee"],
        1060,
        1620,
        0,
      );

      for (const [i, c] of line.entries()) {
        c.x = 980 + i * 30;
        c.y = 1620 + (i % 2) * 14;
        c.order = { type: "hold" };
      }

      s.worldView.playerHeroId = storm.id;
      s.pump(0.3);
      s.cut(826, 1704, s.zb(2.15));
      s.glide(830, 1712, s.zb(2.25), 1400, easeOut);

      return {
        cues: [
          {
            at: 450,
            fn: () => {
              forceCast(w, storm, "Q", { point: { x: 1440, y: 1624 } });
            },
          },
        ],
      };
    }),

    scene(stage, "roster-3", 950, (s) => {
      const w = s.installWorld(23);
      const dusk = heroAt(w, "duskblade", "radiant", "r3", 1730, 1540);

      const vic = heroAt(w, "stormcaller", "dire", "r3v", 1852, 1534, {
        facing: -1,
        hpFrac: 0.3,
      });

      for (const c of creepPack(w, "dire", "top", ["melee", "ranged"], 1900, 1536, 44)) {
        issueOrder(w, c, { targetId: dusk.id, type: "attackUnit" });
      }

      s.worldView.playerHeroId = dusk.id;
      s.pump(0.3);
      s.cut(1756, 1532, s.zb(2.38));
      s.glide(1770, 1536, s.zb(2.5), 950, easeOut);

      return {
        cues: [
          {
            at: 220,
            fn: () => {
              forceCast(w, dusk, "R", { targetId: vic.id });
            },
          },
          {
            at: 520,
            fn: () => {
              finish(w, dusk, w.units.get(vic.id), true);
            },
          },
        ],
      };
    }),

    scene(stage, "signature-solo", 2000, (s) => {
      const w = s.installWorld(13);
      openCamp(w, "camp-lb");
      const solo = heroAt(w, "boomtinker", "radiant", "solo", 1190, 2075);
      s.pump(0.4);
      const gnoll = campUnits(w, "camp-lb").find((u) => u.maxHp >= 700);

      if (gnoll) {
        s.worldView.setTarget(gnoll.id);
      }

      s.worldView.playerHeroId = solo.id;
      s.cut(1212, 1974, s.zb(2.6));
      s.glide(1216, 1996, s.zb(2.85), 2000, easeInOut);

      return {
        cues: [
          {
            at: 120,
            fn: () => {
              forceCast(w, solo, "W", { point: { x: 1190, y: 2028 } });
            },
          },
          {
            at: 200,
            fn: () => {
              forceCast(w, solo, "W", { point: { x: 1262, y: 2016 } });
            },
          },
          {
            at: 280,
            fn: () => {
              forceCast(w, solo, "W", { point: { x: 1126, y: 2016 } });
            },
          },
          {
            at: 600,
            fn: () => {
              forceCast(w, solo, "E");

              if (gnoll?.alive === true) {
                issueOrder(w, solo, { targetId: gnoll.id, type: "attackUnit" });
              }
            },
          },
          {
            at: 1000,
            fn: () => {
              forceCast(w, solo, "Q", { point: { x: gnoll?.x ?? 1216, y: gnoll?.y ?? 2100 } });
            },
          },
        ],
      };
    }),

    scene(stage, "lane-push", 4000, (s) => {
      const w = s.installWorld(31);
      const tower = w.units.get("d-top-t1");

      if (tower) {
        tower.hp = tower.maxHp * 0.3;
      }

      creepPack(
        w,
        "radiant",
        "top",
        ["melee", "melee", "melee", "melee", "ranged", "ranged", "siege"],
        2200,
        555,
        44,
      );
      creepPack(
        w,
        "dire",
        "top",
        ["melee", "melee", "melee", "melee", "ranged", "ranged"],
        2350,
        555,
        44,
      );
      s.pump(1.1);
      const storm = heroAt(w, "stormcaller", "radiant", "push", 2030, 570);
      issueOrder(w, storm, { to: { x: 2310, y: 545 }, type: "move" });
      s.worldView.playerHeroId = storm.id;
      s.cut(2270, 512, s.zb(1.55));
      s.glide(2410, 478, s.zb(1.9), 3800, easeInOut);

      return {
        cues: [
          {
            at: 120,
            fn: () => {
              forceCast(w, storm, "E");
            },
          },
          {
            at: 700,
            fn: () => {
              forceCast(w, storm, "R", { point: { x: 2330, y: 552 } });
            },
          },
          {
            at: 3100,
            fn: () => {
              finish(w, storm, w.units.get("d-top-t1"));
            },
          },
        ],
      };
    }),

    scene(stage, "elevation-ambush", 2200, (s) => {
      const w = s.installWorld(32);
      const dusk = heroAt(w, "duskblade", "radiant", "amb", 1300, 1200);
      const vic = heroAt(w, "emberhex", "dire", "ambv", 1580, 1440, { hpFrac: 0.5 });
      creepPack(w, "dire", "top", ["melee", "melee"], 1520, 1512, 50);
      creepPack(w, "radiant", "top", ["melee", "melee"], 1636, 1540, 50);
      issueOrder(w, dusk, { to: { x: 1448, y: 1290 }, type: "move" });
      s.worldView.playerHeroId = dusk.id;
      s.pump(0.2);
      s.cut(1580, 1360, s.zb(2.1));
      s.glide(1620, 1420, s.zb(2.25), 2200, easeInOut);

      return {
        cues: [
          {
            at: 900,
            fn: () => {
              forceCast(w, dusk, "Q", { point: { x: vic.x, y: vic.y } });

              if (vic.alive) {
                issueOrder(w, dusk, { targetId: vic.id, type: "attackUnit" });
              }
            },
          },
          {
            at: 1150,
            fn: () => {
              forceCast(w, dusk, "W", { point: { x: vic.x, y: vic.y } });
            },
          },
          {
            at: 1350,
            fn: () => {
              finish(w, dusk, w.units.get(vic.id), true);
            },
          },
        ],
      };
    }),

    scene(stage, "fireball-track", 1800, (s) => {
      const w = s.installWorld(33);
      const ember = heroAt(w, "emberhex", "radiant", "fb", 1520, 2428);

      const pack = creepPack(
        w,
        "dire",
        "bottom",
        ["melee", "melee", "melee", "melee", "melee", "ranged", "ranged"],
        2280,
        2496,
        40,
      );

      const tail = creepPack(
        w,
        "dire",
        "bottom",
        ["melee", "melee", "melee", "ranged", "ranged"],
        2680,
        2496,
        40,
      );

      s.worldView.playerHeroId = ember.id;
      s.pump(1);

      for (const c of pack) {
        c.hp = Math.min(c.hp, 150);
      }

      s.cut(1740, 2466, s.zb(1.6));

      return {
        cues: [
          {
            at: 180,
            fn: () => {
              const alive = pack.filter((c) => c.alive);
              const cx = alive.length ? alive.reduce((a, c) => a + c.x, 0) / alive.length : 2000;
              const cy = alive.length ? alive.reduce((a, c) => a + c.y, 0) / alive.length : 2496;
              let px = cx;

              for (let i = 0; i < 3; i += 1) {
                const flight = Math.max(0, (px - ember.x - 40) / 700);
                px = cx - 240 * flight;
              }

              forceCast(w, ember, "Q", { point: { x: px, y: cy } });
              s.followFireball(9);
            },
          },
          {
            at: 1050,
            fn: () => {
              const next = tail.find((c) => c.alive);

              if (!next) {
                return;
              }

              s.followUnit(next.id, 2.2);
              s.glide(next.x, next.y, s.zb(2.05), 700, easeOut);
            },
          },
        ],
      };
    }),

    scene(stage, "grimhorn", 2650, (s) => {
      const w = s.installWorld(41);
      const iron = heroAt(w, "ironvow", "radiant", "ro-iron", 1958, 1504, { hpFrac: 0.45 });
      const storm = heroAt(w, "stormcaller", "radiant", "ro-storm", 1862, 1430);
      const brew = heroAt(w, "brewkeeper", "radiant", "ro-brew", 1848, 1582);
      openCamp(w, "grimhorn");
      s.pump(0.1);
      const [boss] = campUnits(w, "grimhorn");

      if (boss) {
        for (const u of [iron, storm, brew]) {
          issueOrder(w, u, { targetId: boss.id, type: "attackUnit" });
        }

        s.worldView.setTarget(boss.id);
      }

      s.worldView.playerHeroId = storm.id;
      s.pump(0.7);
      s.cut(2005, 1500, s.zb(2.2));
      s.glide(2035, 1500, s.zb(2.5), 2550, easeInOut);

      return {
        cues: [
          {
            at: 400,
            fn: () => {
              forceCast(w, iron, "W");
            },
          },
          {
            at: 1100,
            fn: () => {
              forceCast(w, brew, "Q", { targetId: iron.id });
            },
          },
          {
            at: 2200,
            fn: () => {
              finish(w, storm, boss);
            },
          },
        ],
      };
    }),

    scene(stage, "unbreaking-vow", 2000, (s) => {
      const w = s.installWorld(44);
      const iron = heroAt(w, "ironvow", "radiant", "uv-iron", 1580, 2000);
      const ally = heroAt(w, "stormcaller", "radiant", "uv-ally", 1390, 2100, { hpFrac: 0.28 });

      const foes = [
        heroAt(w, "duskblade", "dire", "uv-d1", 1688, 1932, { facing: -1 }),
        heroAt(w, "emberhex", "dire", "uv-d2", 1698, 2060, { facing: -1 }),
        heroAt(w, "boomtinker", "dire", "uv-d3", 1576, 2190, { facing: -1 }),
      ];

      for (const f of foes) {
        issueOrder(w, f, { targetId: ally.id, type: "attackUnit" });
      }

      s.worldView.playerHeroId = iron.id;
      s.pump(0.12);
      s.cut(1584, 1994, s.zb(1.95));
      s.glide(1580, 1990, s.zb(2.05), 2000, easeOut);

      return {
        cues: [
          {
            at: 0,
            fn: () => {
              forceCast(w, iron, "W");
            },
          },
          {
            at: 380,
            fn: () => {
              forceCast(w, iron, "R");
            },
          },
        ],
      };
    }),

    scene(stage, "duel", 6100, (s) => {
      const w = s.installWorld(41);
      const iron = heroAt(w, "ironvow", "radiant", "du-iron", 1965, 1520);
      const dusk = heroAt(w, "duskblade", "dire", "du-dusk", 2135, 1520);
      toughen(iron, 1700);
      toughen(dusk, 345);
      const brawl = createBrawl(w, { rx: 170, ry: 110, x: 2048, y: 1530 });
      brawl.enter(iron, dusk);
      brawl.enter(dusk, iron);
      s.worldView.playerHeroId = iron.id;
      s.cut(2048, 1490, s.zb(2.8));
      s.glide(2048, 1490, s.zb(3.5), 5400, easeInOut);
      s.followFight([iron, dusk]);

      return {
        cues: [
          {
            at: 600,
            fn: () => {
              forceCast(w, dusk, "W", { point: iron });
            },
          },
          {
            at: 1500,
            fn: () => {
              forceCast(w, dusk, "R", { targetId: iron.id });
            },
          },
          {
            at: 2150,
            fn: () => {
              dusk.statuses = dusk.statuses.filter((x) => x.kind !== "untargetable");
            },
          },
          {
            at: 3300,
            fn: () => {
              forceCast(w, dusk, "Q", { point: { x: iron.x * 2 - dusk.x, y: iron.y } });
            },
          },
          {
            at: 3900,
            fn: () => {
              forceCast(w, iron, "Q", { targetId: dusk.id });
            },
          },
          {
            at: 5200,
            fn: () => {
              forceCast(w, iron, "R");
              lastLegs(dusk);
            },
          },
        ],
        frame: brawl.tick,
      };
    }),

    scene(stage, "full-teamfight", 8000, (s) => {
      const w = s.installWorld(34);
      const iron = heroAt(w, "ironvow", "radiant", "tf-iron", 1950, 1520);
      const storm = heroAt(w, "stormcaller", "radiant", "tf-storm", 1870, 1450);
      const brew = heroAt(w, "brewkeeper", "radiant", "tf-brew", 1910, 1600);
      const dusk = heroAt(w, "duskblade", "dire", "tf-dusk", 2110, 1500);
      const ember = heroAt(w, "emberhex", "dire", "tf-ember", 2220, 1450);
      const boom = heroAt(w, "boomtinker", "dire", "tf-boom", 2160, 1600);
      const all = [iron, storm, brew, dusk, ember, boom];

      toughen(iron, 1700);
      toughen(storm, 1200);
      toughen(brew, 900);
      toughen(dusk, 180);
      toughen(ember, 420);
      toughen(boom, 700);

      if (boom.hero) {
        boom.hero.abilities.R.rank = 1;
      }

      const brawl = createBrawl(w, { rx: 200, ry: 130, x: 2048, y: 1530 });
      brawl.enter(iron, dusk);
      brawl.enter(dusk, iron);
      brawl.enter(storm, ember);
      brawl.enter(ember, storm);
      brawl.enter(brew, boom);
      brawl.enter(boom, brew);
      s.worldView.playerHeroId = iron.id;
      s.cut(2048, 1500, s.zb(2.1));
      s.glide(2048, 1500, s.zb(2.6), 7000, easeInOut);
      s.followFight(all);

      return {
        cues: [
          {
            at: 300,
            fn: () => {
              forceCast(w, ember, "Q", { point: storm });
            },
          },
          {
            at: 1000,
            fn: () => {
              forceCast(w, storm, "Q", { point: ember });
            },
          },
          {
            at: 1700,
            fn: () => {
              forceCast(w, boom, "Q", { point: brew });
            },
          },
          {
            at: 2300,
            fn: () => {
              forceCast(w, iron, "Q", { targetId: dusk.id });
              lastLegs(dusk);
            },
          },
          {
            at: 3000,
            fn: () => {
              brawl.face(iron, boom);
              forceCast(w, ember, "R", { point: brew });
            },
          },
          {
            at: 4300,
            fn: () => {
              forceCast(w, boom, "R", { point: brew });
            },
          },
          {
            at: 4900,
            fn: () => {
              forceCast(w, ember, "Q", { point: storm });
            },
          },
          {
            at: 5150,
            fn: () => {
              lastLegs(brew);
            },
          },
          {
            at: 5700,
            fn: () => {
              forceCast(w, iron, "R");
              lastLegs(ember);
            },
          },
          {
            at: 6500,
            fn: () => {
              lastLegs(boom);
            },
          },
        ],
        frame: brawl.tick,
      };
    }),

    scene(stage, "last-call", 2800, (s) => {
      const w = s.installWorld(42);
      const brew = heroAt(w, "brewkeeper", "radiant", "lc-brew", 1810, 2500);
      const iron = heroAt(w, "ironvow", "radiant", "lc-iron", 1762, 2548, { hpFrac: 0.16 });
      const dusk = heroAt(w, "duskblade", "radiant", "lc-dusk", 1884, 2552, { hpFrac: 0.2 });
      const ember = heroAt(w, "emberhex", "dire", "lc-ember", 2090, 2440, { facing: -1 });

      const pack = creepPack(
        w,
        "dire",
        "bottom",
        ["melee", "melee", "melee", "melee", "ranged", "ranged"],
        1996,
        2496,
        24,
      );

      for (const c of pack) {
        issueOrder(w, c, { targetId: iron.id, type: "attackUnit" });
      }

      issueOrder(w, ember, { targetId: dusk.id, type: "attackUnit" });
      forceCast(w, ember, "W", { point: { x: 1810, y: 2540 } });
      s.worldView.playerHeroId = brew.id;
      s.pump(0.45);
      s.cut(1842, 2524, s.zb(1.85));

      return {
        cues: [
          {
            at: 150,
            fn: () => {
              forceCast(w, brew, "R", { point: { x: brew.x, y: brew.y } });
            },
          },
          {
            at: 700,
            fn: () => {
              forceCast(w, brew, "E");
            },
          },
          {
            at: 1400,
            fn: () => {
              forceCast(w, brew, "Q", { targetId: iron.id });
            },
          },
          {
            at: 1700,
            fn: () => {
              s.glide(1832, 2530, s.zb(1.95), 1000, easeOut);
            },
          },
        ],
      };
    }),

    scene(stage, "ult-payoff", 1400, (s) => {
      const w = s.installWorld(35);
      const boom = heroAt(w, "boomtinker", "radiant", "ult", 2748, 1444);

      const mark = heroAt(w, "duskblade", "dire", "ult-mark", 2536, 1442, {
        facing: -1,
        hpFrac: 0.5,
      });

      const packDire = creepPack(
        w,
        "dire",
        "top",
        ["melee", "melee", "siege", "melee", "ranged"],
        2548,
        1440,
        48,
      );

      const siege = packDire.at(2);
      creepPack(w, "radiant", "top", ["melee", "melee", "ranged"], 2716, 1508, 46);
      s.worldView.playerHeroId = boom.id;
      s.pump(0.6);
      s.cut(2680, 1442, s.zb(1.9));

      return {
        cues: [
          {
            at: 480,
            fn: () => {
              forceCast(w, boom, "R", { point: { x: 2552, y: 1440 } });
              s.flash(150);
              s.glide(2560, 1430, s.zb(2.75), 260, easeOut);
            },
          },
          {
            at: 760,
            fn: () => {
              finish(w, boom, w.units.get(mark.id), true);
            },
          },
          {
            at: 1030,
            fn: () => {
              finish(w, boom, siege);
            },
          },
        ],
      };
    }),

    scene(stage, "victory", 7100, (s) => {
      const w = s.installWorld(36);

      for (const id of ["d-bot-t2", "d-base-1", "d-base-2"]) {
        retireStructure(w, id);
      }

      const guardian = w.units.get("d-ancient");

      if (!guardian?.boss) {
        throw new Error("The keep has no guardian");
      }

      const { boss } = guardian;
      const iron = heroAt(w, "ironvow", "radiant", "v-iron", 3300, 1690);
      const dusk = heroAt(w, "duskblade", "radiant", "v-dusk", 3270, 1610);
      const storm = heroAt(w, "stormcaller", "radiant", "v-storm", 3210, 1720);
      const ember = heroAt(w, "emberhex", "dire", "v-ember", 3440, 1610);
      const boom = heroAt(w, "boomtinker", "dire", "v-boom", 3420, 1710);

      toughen(iron, 1900);
      toughen(dusk, 1500);
      toughen(storm, 1300);
      toughen(ember, 290);
      toughen(boom, 235);
      toughen(guardian, 485);

      const brawl = createBrawl(w, { rx: 140, ry: 75, x: 3360, y: 1630 });
      brawl.enter(iron, boom);
      brawl.enter(dusk, ember);
      brawl.enter(storm, boom);
      brawl.enter(ember, dusk);
      brawl.enter(boom, iron);
      s.worldView.playerHeroId = iron.id;
      s.cut(3370, 1612, s.zb(2.2));

      return {
        cues: [
          {
            at: 500,
            fn: () => {
              forceCast(w, boom, "Q", { point: iron });
            },
          },
          {
            at: 1100,
            fn: () => {
              forceCast(w, storm, "Q", { point: ember });
            },
          },
          {
            at: 1500,
            fn: () => {
              lastLegs(ember);
              forceCast(w, dusk, "R", { targetId: ember.id });
            },
          },
          {
            at: 2300,
            fn: () => {
              lastLegs(boom);
              forceCast(w, iron, "Q", { targetId: boom.id });
            },
          },
          {
            at: 2700,
            fn: () => {
              brawl.face(iron, guardian, { x: 3310, y: 1682 });
              brawl.face(dusk, guardian, { x: 3225, y: 1630 });
              brawl.face(storm, guardian, { x: 3405, y: 1565 });

              boss.nextAt = w.now + 60;
            },
          },
          {
            at: 2900,
            fn: () => {
              forceCast(w, dusk, "Q", { point: { x: guardian.x - 90, y: guardian.y + 40 } });
            },
          },
          {
            at: 3300,
            fn: () => {
              forceCast(w, storm, "Q", { point: guardian });
            },
          },
          {
            at: 3700,
            fn: () => {
              forceCast(w, iron, "R");
            },
          },
          {
            at: 3500,
            fn: () => {
              if (storm.hero) {
                storm.hero.dashReadyAt = 0;
              }
            },
          },
          {
            at: 4400,
            fn: () => {
              s.glide(3490, 1570, s.zb(1.9), 900, easeInOut);
            },
          },
          {
            at: 4800,
            fn: () => {
              sfx.victory(true);
            },
          },
        ],
        frame: () => {
          w.phase = "playing";
          brawl.tick();
        },
      };
    }),
  ];

  return {
    onGesture: () => {
      setMutedTransient(false);
      resumeAudio();
    },
    scenes,
  };
};

class TrailerStage extends Scene {
  private world!: World;
  private view!: WorldView;
  private acc = 0;
  private pose: CamPose = { x: WORLD.width / 2, y: WORLD.height / 2, z: 0.5 };
  private camMove: CamMove | null = null;
  private camFollow: CamFollow = { kind: "none" };
  hold = false;

  constructor() {
    super("TrailerStage");
  }

  create() {
    this.view = new WorldView(this);
    this.view.buildTerrain();
    const cam = this.cameras.main;
    cam.roundPixels = true;

    this.installWorld(7);
    this.cut(WORLD.width / 2, WORLD.height / 2, this.zMap());

    setMutedTransient(true);
    this.events.once(Scenes.Events.SHUTDOWN, resetSound);

    runTrailer(buildConfig(this));
  }

  installWorld(seed: number) {
    resetSound();
    const w = createWorld(seed);
    w.nextWaveAt = Number.POSITIVE_INFINITY;

    for (const c of NEUTRAL_CAMPS) {
      w.campRespawnAt[c.id] = Number.POSITIVE_INFINITY;
    }

    this.view.clearUnitViews();
    this.view.setTarget("");
    this.view.playerHeroId = "";
    this.view.playerTeam = "radiant";
    this.world = w;
    this.view.resetStructures();
    this.acc = 0;
    this.camMove = null;
    this.camFollow = { kind: "none" };

    return w;
  }

  get worldView() {
    return this.view;
  }

  pump(seconds: number) {
    const steps = Math.max(1, Math.round(seconds / SIM_DT));

    for (let i = 0; i < steps; i += 1) {
      step(this.world, SIM_DT);
    }
  }

  private stageSize() {
    const sw = Math.min(this.scale.width, (this.scale.height * 16) / 9);

    return { h: (sw * 9) / 16, w: sw };
  }
  zb(f = 1) {
    return PhaserMath.Clamp(this.stageSize().h / 900, 0.45, 1.35) * f;
  }
  zMap() {
    return this.stageSize().w / WORLD.width;
  }

  cut(x: number, y: number, z: number) {
    this.pose = { x, y, z };
    this.camMove = null;
    this.camFollow = { kind: "none" };
  }
  glide(x: number, y: number, z: number, durMs: number, ease: Ease = easeInOut) {
    this.camMove = { dur: durMs, ease, from: { ...this.pose }, t: 0, to: { x, y, z } };
  }
  followUnit(id: string, stiffness = 4) {
    this.camFollow = { id, k: stiffness, kind: "unit" };
  }
  followFight(units: Unit[], stiffness = 2.2) {
    this.camFollow = { k: stiffness, kind: "fight", units };
  }
  followFireball(stiffness = 9) {
    this.camFollow = { k: stiffness, kind: "fireball", lastX: this.pose.x, lastY: this.pose.y };
  }
  flash(ms = 150) {
    this.cameras.main.flash(ms, 255, 244, 214);
  }

  private applyCamera(dt: number) {
    const m = this.camMove;

    if (m) {
      m.t += dt * 1000;
      const k = m.ease(Math.min(1, m.t / m.dur));
      this.pose.z = PhaserMath.Linear(m.from.z, m.to.z, k);

      if (this.camFollow.kind !== "fight") {
        this.pose.x = PhaserMath.Linear(m.from.x, m.to.x, k);
        this.pose.y = PhaserMath.Linear(m.from.y, m.to.y, k);
      }

      if (m.t >= m.dur) {
        this.camMove = null;
      }
    }

    const f = this.camFollow;

    if (f.kind === "fight") {
      const standing = f.units.filter((u) => u.alive);
      const k = (1 - Math.exp(-f.k * dt)) / Math.max(1, standing.length);

      for (const u of standing) {
        this.pose.x += (u.x - this.pose.x) * k;
        this.pose.y += (u.y - 30 - this.pose.y) * k;
      }
    } else if (f.kind === "unit") {
      const u = this.world.units.get(f.id);

      if (u) {
        const k = 1 - Math.exp(-f.k * dt);
        this.pose.x += (u.x - this.pose.x) * k;
        this.pose.y += (u.y - 30 - this.pose.y) * k;
      }
    } else if (f.kind === "fireball") {
      for (const p of this.world.projectiles.values()) {
        if (p.kind === "fireball") {
          f.lastX = p.x;
          f.lastY = p.y;
          break;
        }
      }

      const k = 1 - Math.exp(-f.k * dt);
      this.pose.x += (f.lastX - this.pose.x) * k;
      this.pose.y += (f.lastY - this.pose.y) * k;
    }

    const cam = this.cameras.main;
    const { z } = this.pose;
    cam.setZoom(z);
    const { w: sw, h: sh } = this.stageSize();
    const cx = clampAxis(this.pose.x, sw / (2 * z), WORLD.width);
    const cy = clampAxis(this.pose.y, sh / (2 * z), WORLD.height);
    cam.setScroll(cx - cam.width / 2 + this.view.shakeX, cy - cam.height / 2 + this.view.shakeY);
    cam.setRotation(this.view.shakeRot);
  }

  override update(_t: number, deltaMs: number) {
    const dt = Math.min(0.05, deltaMs / 1000);

    if (!this.hold) {
      this.acc += dt;
      let steps = 0;

      while (this.acc >= SIM_DT && steps < 5) {
        step(this.world, SIM_DT);
        this.acc -= SIM_DT;
        steps += 1;
      }
    }

    this.applyCamera(this.hold ? 0 : dt);
    this.view.sync(this.world, dt);
  }
}

/** Called from BootScene's ?trailer=1 branch (after assets + anims are ready). */
export const launchTrailer = (game: Game) => {
  game.scene.add("TrailerStage", TrailerStage, true);
};
