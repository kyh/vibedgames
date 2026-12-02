/**
 * Boss Siege bot matches, start to finish. Checks the mode's loop actually
 * happens with nobody at the keys: shots fly, crystals pay, the Armory sells,
 * Grimhorn and the Guardians telegraph, and a match ends in a sane time.
 *
 *   node tools/siege-smoke.mts            # 3 seeds
 *   node tools/siege-smoke.mts 8          # more seeds, prints a length spread
 */
import { SIM_DT } from "../src/data/config.ts";
import { HEROES } from "../src/data/heroes.ts";
import { UPGRADES } from "../src/data/siege.ts";
import type { World } from "../src/sim/types.ts";
import { createWorld, spawnHero, step } from "../src/sim/world.ts";

let pass = 0;
let fail = 0;

const check = (name: string, cond: boolean, extra = "") => {
  if (cond) {
    pass += 1;
    console.log(`  ok   ${name} ${extra}`);
  } else {
    fail += 1;
    console.log(`  FAIL ${name} ${extra}`);
  }
};

interface MatchStats {
  seed: number;
  minutes: number;
  winner: string;
  swings: number;
  shots: number;
  crystalPayouts: number;
  bossKills: number;
  slams: number;
  tiers: number[];
  /** Gold each hero earned all match (spent + in hand). */
  earned: number[];
  kills: number;
  crashed: string;
  nan: boolean;
}

const MAX_MIN = 30;

const runMatch = (seed: number): MatchStats => {
  const w: World = createWorld(seed, "siege");
  const ids = HEROES.map((h) => h.id);

  // Mirror the line-ups on odd seeds so a side's win rate isn't just its picks.
  const flip = seed % 2 === 1;

  for (let i = 0; i < 4; i += 1) {
    const a = ids[i % ids.length] ?? "ironvow";
    const b = ids[(i + 3) % ids.length] ?? "ironvow";
    spawnHero(w, flip ? b : a, "radiant", `r${i}`, true, i);
    spawnHero(w, flip ? a : b, "dire", `d${i}`, true, i);
  }

  const seenProj = new Set<string>();
  const stats: MatchStats = {
    bossKills: 0,
    crashed: "",
    crystalPayouts: 0,
    earned: [],
    kills: 0,
    minutes: 0,
    nan: false,
    seed,
    shots: 0,
    slams: 0,
    swings: 0,
    tiers: [],
    winner: "none",
  };

  try {
    for (let n = 0; n < MAX_MIN * 60 * 30 && w.phase !== "ended"; n += 1) {
      step(w, SIM_DT);

      for (const fx of w.fx) {
        if (fx.t === "swing") {
          stats.swings += 1;
        } else if (fx.t === "slam") {
          stats.slams += 1;
        } else if (fx.t === "kill") {
          stats.kills += 1;
        } else if (fx.t === "teamGold") {
          if (fx.source === "crystal") {
            stats.crystalPayouts += 1;
          } else if (fx.source === "boss") {
            stats.bossKills += 1;
          }
        }
      }

      w.fx.length = 0;

      for (const p of w.projectiles.values()) {
        if (p.aimed && !seenProj.has(p.id)) {
          seenProj.add(p.id);
          stats.shots += 1;
        }
      }
    }
  } catch (error) {
    stats.crashed = error instanceof Error ? (error.stack ?? error.message) : String(error);
  }

  for (const u of w.units.values()) {
    if (u.kind === "hero" && u.hero) {
      const h = u.hero;
      stats.tiers.push(UPGRADES.reduce((a, up) => a + h.upgrades[up.id], 0));
      const spent = UPGRADES.reduce(
        (a, up) => a + up.costs.slice(0, h.upgrades[up.id]).reduce((x, y) => x + y, 0),
        0,
      );
      stats.earned.push(Math.round(spent + h.gold));

      if (!Number.isFinite(u.x) || !Number.isFinite(u.y) || !Number.isFinite(u.hp)) {
        stats.nan = true;
      }
    }
  }

  stats.minutes = w.gameTime / 60;
  stats.winner = w.winner ?? "none";

  return stats;
};

const seeds = Number(process.argv[2] ?? 3);
const all: MatchStats[] = [];

for (let i = 0; i < seeds; i += 1) {
  const s = runMatch(1000 + i * 77);
  all.push(s);
  console.log(
    `seed ${s.seed}: ${s.minutes.toFixed(1)} min, winner ${s.winner}, kills ${s.kills}, shots ${s.shots}, swings ${s.swings}, crystals ${s.crystalPayouts}, boss ${s.bossKills}, slams ${s.slams}, tiers ${s.tiers.join("/")}, gold/min ${Math.round(s.earned.reduce((a, b) => a + b, 0) / s.earned.length / Math.max(1, s.minutes))}`,
  );
  check(`seed ${s.seed}: no crash`, s.crashed === "", s.crashed);
  check(`seed ${s.seed}: no NaN hero state`, !s.nan);
  check(`seed ${s.seed}: match ends`, s.winner !== "none", `${s.minutes.toFixed(1)} min`);
  check(`seed ${s.seed}: ranged shots fly`, s.shots > 200, `${s.shots}`);
  check(`seed ${s.seed}: melee swings land`, s.swings > 100, `${s.swings}`);
  check(`seed ${s.seed}: crystals pay out`, s.crystalPayouts >= 6, `${s.crystalPayouts}`);
  check(`seed ${s.seed}: bosses telegraph and slam`, s.slams > 5, `${s.slams}`);
  check(
    `seed ${s.seed}: every bot shops the Armory`,
    s.tiers.length === 8 && s.tiers.every((t) => t >= 3),
    s.tiers.join("/"),
  );
}

const ended = all.filter((s) => s.winner !== "none").map((s) => s.minutes);

if (ended.length > 0) {
  const avg = ended.reduce((a, b) => a + b, 0) / ended.length;
  check("average match length 8–18 min", avg >= 8 && avg <= 18, `${avg.toFixed(1)} min`);
  const radiant = all.filter((s) => s.winner === "radiant").length;
  console.log(`  (radiant won ${radiant}/${all.length})`);
}

console.log(`\n${pass} passed, ${fail} failed`);

if (fail > 0) {
  process.exit(1);
}
