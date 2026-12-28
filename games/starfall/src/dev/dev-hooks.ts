import type { MultiplayerClient } from "@vibedgames/multiplayer";
import { kindIndex } from "../net/wire-read.ts";
import type { WireRecord } from "../net/wire-read.ts";
import type { SceneInternals } from "../scenes/game-scene.ts";
import { now as simNow } from "../shared/clock.ts";
import {
  BOOSTER_KINDS,
  BOOSTER_SPECS,
  ELITE_HP_BASE,
  OVERSHIELD_BONUS,
  SHIELD_MOD_DURATION_MS,
  SHIELD_MOD_KINDS,
  SPECIAL_WEAPON_DURATION_MS,
  WEAPONS_SPECIAL,
  arenaIntensity,
  eliteHp,
  spawnEnemyState,
  spawnItemState,
} from "../shared/constants.ts";
import type {
  BoostNetState,
  EnemyKind,
  ItemDrop,
  ItemState,
  SharedState,
  ShieldModKind,
  Vec,
} from "../shared/constants.ts";
import { ORE_IRON, ORE_SPECS } from "../shared/ore.ts";
import { CELL } from "../shared/terrain.ts";
import type { LooseOre, Terrain } from "../shared/terrain.ts";
import { gunsOf, scalePickup } from "../shared/guns.ts";
import type { Rival } from "../rivals/rival.ts";
import type { Skill } from "../shared/upgrades.ts";
import { isVeiled } from "../sys/perks.ts";

/** Diag snapshot surfaced to headless reviewers via `__starfall.summary()`. */
export interface StarfallSummary {
  alive: boolean;
  skills: Skill[];
  veiled: boolean;
  hold: Partial<Record<string, number>>;
  runPoints: number;
  streak: number;
  weapon: string;
  weaponUntil: number;
  windup: number;
  shieldHp: number;
  overHp: number;
  regen: boolean;
  mod: { kind: ShieldModKind; until: number } | null;
  boosts: BoostNetState[];
  mines: number;
  sentry: { x: number; y: number } | null;
  pulls: number;
  enemies: EnemyKind[];
  enemyShots: number;
  asteroids: number;
  items: ItemState["kind"][];
  shards: number;
  beams: number;
  /** Other players' shots this client is flying (rebuilt from fire events). */
  remoteBeams: number;
  isHost: boolean;
  docked: boolean;
  shops: readonly Vec[];
  intensity: number;
  now: number;
  recovery: { remainingMs: number; protectionMs: number; recapUntil: number };
  round: { idx: number; rel: number; score: number; best: number; bossIdx: number };
}

/** `__starfall.scene`: the live-state probes the two-client harness reads. */
export interface StarfallSceneProbe {
  readonly world: SharedState;
  readonly shipX: number;
  readonly shipY: number;
  readonly paused: boolean;
  readonly wasHost: boolean;
  readonly hostSnapshotReady: boolean;
  /** Send a raw event to the host (to the local inbox when I am host). */
  netSendEvent: (event: string, payload: WireRecord) => void;
  /** Where a remote ship is drawn this frame (its interpolated pose). */
  peerPose: (id: string) => { x: number; y: number; angle: number } | null;
}

export interface StarfallDevHooks {
  scene: StarfallSceneProbe;
  client: MultiplayerClient | null;
  spawnEnemy: (kind: EnemyKind, x?: number, y?: number) => string | null;
  damageEnemy: (id: string, amount: number) => number | null;
  grantShield: (raw: string) => void;
  grantBooster: (raw: string) => void;
  setShield: (hp: number) => void;
  damage: (amount: number) => string;
  grantWeapon: (ref: number | string) => void;
  spawnItem: (
    cls: "weapon" | "shield" | "booster",
    name: string,
    x?: number,
    y?: number,
  ) => string | null;
  dropShards: (count: number, x?: number, y?: number) => void;
  fire: () => void;
  spawnBeacon: (x?: number, y?: number, chargeS?: number, activeS?: number) => boolean;
  setArenaEpoch: (epochMs: number) => void;
  /** Buy at the shop I am in. */
  buy: (skill: Skill) => boolean;
  /** Fit skills for free, wherever I am. */
  fit: (skills: Skill[]) => void;
  grantOre: (iron: number, lumen: number, core: number) => void;
  intensity: () => number;
  /** How loud my digging is. */
  noise: () => number;
  setNoise: (level: number) => void;
  summary: () => StarfallSummary;
  /** The rivals flown here, live. */
  rivals: () => ReadonlyMap<string, Rival>;
  /** Put my ship down at a point (nearest open space is not looked for). */
  warp: (x: number, y: number) => void;
  /** Cut the rock as if one of my shots had. */
  cut: (x: number, y: number, radius: number, power: number) => number;
  /** How solid the rock is at a point (above 0 blocks). */
  rock: (x: number, y: number) => number;
  /** The nearest rock face to a point, the nearest ore still in rock, and the
   *  loose ore round it. */
  survey: (
    x: number,
    y: number,
    reach: number,
    kind?: number,
  ) => { face: Vec | null; vein: Vec | null; loose: LooseOre[] };
}

declare global {
  interface Window {
    __starfall?: StarfallDevHooks;
  }
}

const nearestVein = (terrain: Terrain, x: number, y: number, reach: number, kind = 0) => {
  let best: Vec | null = null;
  let bestDist = reach;

  for (let j = Math.floor((y - reach) / CELL); j <= (y + reach) / CELL; j += 1) {
    for (let i = Math.floor((x - reach) / CELL); i <= (x + reach) / CELL; i += 1) {
      const at = { x: (i + 0.5) * CELL, y: (j + 0.5) * CELL };
      const dist = Math.hypot(at.x - x, at.y - y);

      const ore = terrain.oreIn(i, j);

      if (dist < bestDist && ore > 0 && (kind === 0 || ore === kind)) {
        best = at;
        bestDist = dist;
      }
    }
  }

  return best;
};

export const installDevHooks = (scene: SceneInternals) => {
  if (!import.meta.env.DEV) {
    return;
  }

  const roundT = () => Math.max(0, (simNow() - scene.rocks.roundStart) / 1000);

  window.__starfall = {
    buy: (skill) => scene.shops.buy(skill, simNow()),
    fit: (skills) => {
      scene.pilot.skills.clear();

      for (const skill of skills) {
        scene.pilot.skills.add(skill);
      }

      scene.progress.applyBaseLoadout(simNow());
      scene.shield.shieldHp = scene.shield.max;
    },
    client: scene.link.rawClient,
    cut: (x, y, radius, power) => scene.rocks.cut(x, y, radius, power, simNow()),
    damage: (amount: number) =>
      scene.shield.applyDamage(
        amount,
        scene.pilot.shipX + 12,
        scene.pilot.shipY,
        "DEV",
        null,
        simNow(),
      ),
    damageEnemy: (id: string, amount: number) => {
      if (!scene.link.amHost) {
        return null;
      }

      scene.hostCombat.hostDamageEnemy(id, amount, 0, 0);

      return scene.world.enemies.find((e) => e.id === id)?.hp ?? null;
    },
    dropShards: (count: number, x?: number, y?: number) => {
      if (!scene.link.amHost) {
        return;
      }

      scene.hostCombat.hostDropOre(
        x ?? scene.pilot.shipX + 120,
        y ?? scene.pilot.shipY,
        ORE_IRON,
        count,
      );
    },
    fire: () => {
      scene.weapons.fireWeapon(simNow());
    },
    grantBooster: (raw: string) => {
      const kind = BOOSTER_KINDS.find((k) => k === raw.toLowerCase());

      if (!kind) {
        return;
      }

      if (kind === "repair") {
        scene.shield.shieldHp = Math.max(scene.shield.shieldHp, scene.shield.max);
        scene.shield.lastDamageAt = 0;
      } else {
        scene.pilot.boosts.set(kind, simNow() + BOOSTER_SPECS[kind].durationMs);
      }
    },
    grantOre: (iron: number, lumen: number, core: number) => {
      const { hold } = scene.pilot;
      const counts = [iron, lumen, core];

      for (const [i, kind] of [...ORE_SPECS.keys()].entries()) {
        hold.set(kind, (hold.get(kind) ?? 0) + (counts[i] ?? 0));
      }
    },
    grantShield: (raw: string) => {
      const lowered = raw.toLowerCase();
      const kind = SHIELD_MOD_KINDS.find((k) => k === lowered);

      if (!kind) {
        return;
      }

      const now = simNow();
      scene.shield.shieldMod = kind;
      scene.shield.shieldModUntil = now + SHIELD_MOD_DURATION_MS;
      scene.shield.overHp = kind === "overshield" ? OVERSHIELD_BONUS : 0;
      scene.shield.phaseReadyAt = 0;
    },
    grantWeapon: (ref: number | string) => {
      const weapon = WEAPONS_SPECIAL.find((w, i) => w.name === ref || i === ref);

      if (!weapon) {
        return;
      }

      scene.pilot.specialBase = weapon;
      scene.pilot.weapon = scalePickup(weapon, gunsOf(scene.pilot.skills));
      scene.pilot.weaponUntil = simNow() + SPECIAL_WEAPON_DURATION_MS;
      scene.weapons.windupAcc = 0;
    },
    intensity: () => arenaIntensity(roundT()),
    noise: () => scene.pilot.noise.level,
    setNoise: (level) => {
      const { noise } = scene.pilot;
      noise.level = Math.min(0.999, level);
      noise.heardUntil = 0;
      noise.cutAt = simNow();
    },
    scene: {
      get hostSnapshotReady() {
        return scene.link.hostSnapshotReady;
      },
      netSendEvent: (event, payload) => {
        scene.link.toHost(event, payload);
      },
      get paused() {
        return scene.link.paused;
      },
      peerPose: (id) => {
        const st = scene.link.peerStates.get(id);

        return st ? { angle: st.angle, x: st.x, y: st.y } : null;
      },
      get shipX() {
        return scene.pilot.shipX;
      },
      get shipY() {
        return scene.pilot.shipY;
      },
      get wasHost() {
        return scene.host.wasHost;
      },
      get world() {
        return scene.world;
      },
    },
    setArenaEpoch: (epochMs: number) => {
      if (!scene.link.amHost) {
        return;
      }

      scene.world.arenaEpoch = epochMs;
    },
    setShield: (hp: number) => {
      const now = simNow();
      scene.shield.shieldHp = Math.min(scene.shield.overhealMax, hp);
      scene.shield.lastDamageAt = now;
      scene.pilot.foughtAt = now;
      scene.shield.regenActive = false;

      if (scene.shield.shieldHp <= 0 && scene.pilot.alive) {
        scene.shield.die(now, null, "DEV");
      }
    },
    spawnBeacon: (x?: number, y?: number, chargeS?: number, activeS?: number) => {
      if (!scene.link.amHost) {
        return false;
      }

      scene.host.hostSpawnBeacon(
        x ?? scene.pilot.shipX + 200,
        y ?? scene.pilot.shipY,
        simNow(),
        chargeS,
        activeS,
      );

      return true;
    },
    spawnEnemy: (kind: EnemyKind, x?: number, y?: number) => {
      if (!scene.link.amHost) {
        return null;
      }

      const e = spawnEnemyState(kind, x ?? scene.pilot.shipX + 320, y ?? scene.pilot.shipY);

      if (ELITE_HP_BASE.has(kind)) {
        e.hp = eliteHp(kind, roundT());
        e.maxHp = e.hp;
      }

      scene.world.enemies.push(e);

      return e.id;
    },
    spawnItem: (cls: "weapon" | "shield" | "booster", name: string, x?: number, y?: number) => {
      if (!scene.link.amHost) {
        return null;
      }

      let drop: ItemDrop | null = null;

      if (cls === "weapon") {
        const i = WEAPONS_SPECIAL.findIndex((w) => w.name === name.toUpperCase());

        if (i !== -1) {
          drop = { kind: "weapon", weaponIdx: i };
        }
      } else if (cls === "shield") {
        const i = kindIndex(SHIELD_MOD_KINDS, name.toLowerCase());

        if (i !== -1) {
          drop = { kind: "shield", shieldIdx: i };
        }
      } else {
        const i = kindIndex(BOOSTER_KINDS, name.toLowerCase());

        if (i !== -1) {
          drop = { boosterIdx: i, kind: "booster" };
        }
      }

      if (!drop) {
        return null;
      }

      const item = spawnItemState(x ?? scene.pilot.shipX, y ?? scene.pilot.shipY, drop);
      scene.world.items.push(item);

      return item.id;
    },
    summary: () => ({
      alive: scene.pilot.alive,
      asteroids: scene.world.asteroids.length,
      beams: scene.weapons.beams.length,
      boosts: scene.net.boostsNetState(),
      docked: scene.shops.dock !== null,
      enemies: scene.world.enemies.map((e) => e.kind),
      enemyShots: scene.world.enemyShots.length,
      hold: Object.fromEntries(
        Array.from(scene.pilot.hold, ([kind, n]) => [ORE_SPECS.get(kind)?.name ?? kind, n]),
      ),
      intensity: arenaIntensity(roundT()),
      isHost: scene.link.amHost,
      items: scene.world.items.map((it) => it.kind),
      mines: scene.weapons.beams.filter((b) => b.mine !== null && !b.exploding && !b.vanished)
        .length,
      mod: scene.shield.shieldMod
        ? { kind: scene.shield.shieldMod, until: scene.shield.shieldModUntil }
        : null,
      now: simNow(),
      overHp: scene.shield.overHp,
      pulls: scene.world.pulls.length,
      recovery: {
        protectionMs: scene.pilot.alive ? Math.max(0, scene.pilot.invulnUntil - simNow()) : 0,
        recapUntil: scene.hud.recapUntil,
        remainingMs:
          scene.pilot.spawned && !scene.pilot.alive
            ? Math.max(0, scene.pilot.respawnAt - simNow())
            : 0,
      },
      regen: scene.shield.regenActive,
      remoteBeams: [...scene.link.peerStates.keys()].reduce(
        (n, id) => n + scene.remoteFire.beamsOf(id).filter((b) => !b.vanished).length,
        0,
      ),
      runPoints: scene.progress.runPoints,
      round: {
        best: scene.hud.roundBest,
        bossIdx: scene.world.roundBossIdx,
        idx: scene.rocks.round,
        rel: roundT(),
        score: Math.round(scene.progress.roundScore),
      },
      sentry: scene.weapons.sentry
        ? { x: scene.weapons.sentry.x, y: scene.weapons.sentry.y }
        : null,
      shards: scene.world.shards.length,
      shops: scene.rocks.terrain.shops,
      shieldHp: Math.round(scene.shield.shieldHp * 10) / 10,
      streak: scene.progress.streak,
      skills: [...scene.pilot.skills],
      veiled: isVeiled(scene.pilot, simNow()),
      weapon: scene.pilot.weapon.name,
      weaponUntil: scene.pilot.weaponUntil,
      windup: scene.weapons.windupFrac(),
    }),
    rivals: () => scene.rivals.flownHere,
    rock: (x, y) => scene.rocks.terrain.sample(x, y),
    survey: (x, y, reach, kind) => ({
      face: scene.rocks.terrain.nearestRock(x, y, reach),
      loose: [...scene.rocks.terrain.looseNear(x, y, reach)],
      vein: nearestVein(scene.rocks.terrain, x, y, reach, kind),
    }),
    warp: (x: number, y: number) => {
      scene.pilot.shipX = x;
      scene.pilot.shipY = y;
      scene.pilot.shipVX = 0;
      scene.pilot.shipVY = 0;
    },
  };
};
