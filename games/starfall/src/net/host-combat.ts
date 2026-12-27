import { now as simNow } from "../shared/clock.ts";
import {
  ASTEROID_DROP_CHANCE,
  ASTEROID_MAX_RADIUS,
  BOOSTER_KINDS,
  BOSS_PHASE_MIN_MS,
  FODDER_DROP_CHANCE,
  ITEMS_MAX_LIVE,
  KILL_ORE,
  LOOT_BOOSTER_WEIGHTS,
  LOOT_CLASSES,
  LOOT_PITY,
  LOOT_SHIELD_WEIGHTS,
  SHARDS_MAX_LIVE,
  SHARD_LIFETIME_MS,
  SHIELD_MOD_KINDS,
  SPLITTER_CHILDREN,
  SPLITTER_CHILD_SPEED,
  SHARD_DRIFT_SPEED,
  SPILL_DRIFT_SPEED,
  KNOCK_GAP_MS,
  SPILL_GAP_MS,
  SPILL_LIFETIME_MS,
  SPILL_PIECES_MAX,
  SPLITTER_GRACE_MS,
  UFO_BLINK_MS,
  WARDEN_SHIELDED_DR,
  WARDEN_VENT_DR,
  WEAPONS_SPECIAL,
  asteroidDestroyedBy,
  asteroidIron,
  asteroidSpeed,
  bossPhase,
  rollLootClass,
  rollWeightedKey,
  spawnEnemyState,
  spawnItemState,
  spawnShardState,
  spawnWeaponItemState,
} from "../shared/constants.ts";
import type { ItemDrop, LootClass, SharedState } from "../shared/constants.ts";
import { KNOCK_MAX, ORE_IRON } from "../shared/ore.ts";
import { rand } from "../shared/rng.ts";
import { isRival } from "../rivals/rival-id.ts";
import type { EnemyAi } from "../sys/enemy-ai.ts";
import { DEG } from "../sys/geometry.ts";
import type { HostHit, Spill } from "./intents.ts";

const KNOCK_SLACK = 0.6;
const OWED_MS = 6000;

/** Director state HostCombat reports into; the director is built after it. */
export interface HostCombatHooks {
  /** Frees the arena-wide boss slot and arms the spawn cooldown. */
  onBossKilled: (now: number) => void;
}

/** Lowest HP a hit may leave the boss at. While the phase floor is `held`
 *  the current phase's lower boundary holds; afterwards one hit may only
 *  reach the TOP of the next phase. +1 keeps hp strictly above the
 *  bossPhase() f > 0.66/0.33 cut. */
export const bossHpFloor = (phase: 1 | 2 | 3, held: boolean, maxHp: number) => {
  if (held) {
    if (phase === 1) {
      return 0.66 * maxHp + 1;
    }

    return phase === 2 ? 0.33 * maxHp + 1 : 1;
  }

  if (phase === 1) {
    return 0.33 * maxHp + 1;
  }

  return phase === 2 ? 1 : 0;
};

export interface HostCombatDeps {
  world: SharedState;
  ai: EnemyAi;
  hooks: HostCombatHooks;
}

/** Host-side resolution of reported hits: damage the shared asteroid/UFO/enemy, kill and split, drop ore, roll loot with per-class pity. */
export class HostCombat {
  private lootPity = { booster: 0, shield: 0, weapon: 0 } satisfies Record<LootClass, number>;

  private readonly spilledAt = new Map<string, number>();

  private readonly owedUntil = new Map<string, number>();

  private readonly knockedAt = new Map<string, number>();

  private readonly world: SharedState;

  private readonly ai: EnemyAi;

  private readonly hooks: HostCombatHooks;

  constructor(deps: HostCombatDeps) {
    this.world = deps.world;
    this.ai = deps.ai;
    this.hooks = deps.hooks;
  }

  /** Host: apply a client's reported hit to the shared entity. */
  hostHandleHit(hit: HostHit) {
    switch (hit.kind) {
      case "ufo": {
        this.hostDamageUfo(hit.damage);
        break;
      }

      case "asteroid": {
        this.hostDamageAsteroid(hit.id, hit.damage);
        break;
      }

      case "enemy": {
        this.hostDamageEnemy(hit.id, hit.damage, hit.kx, hit.ky);
        break;
      }

      default: {
        hit satisfies never;
      }
    }
  }

  private hostDamageAsteroid(id: string, damage: number) {
    const w = this.world;
    const idx = w.asteroids.findIndex((a) => a.id === id);

    if (idx === -1) {
      return;
    }

    const a = w.asteroids[idx];

    if (!a) {
      return;
    }

    if (asteroidDestroyedBy(a.radius, damage)) {
      w.asteroids.splice(idx, 1);
      this.hostDropOre(a.x, a.y, ORE_IRON, asteroidIron(a.radius));
      this.hostRollLoot(a.x, a.y, ASTEROID_DROP_CHANCE, false);
    } else {
      const newRadius = a.radius - ASTEROID_MAX_RADIUS * Math.min(damage, 1);
      a.radius = newRadius;
      const ang = Math.atan2(a.vy, a.vx) + (rand() * 60 - 30) * DEG;
      const speed = asteroidSpeed(newRadius);
      a.vx = Math.cos(ang) * speed;
      a.vy = Math.sin(ang) * speed;
    }
  }

  private hostDamageUfo(damage: number) {
    const u = this.world.ufo;

    if (!u) {
      return;
    }

    u.hp -= damage * 100;
    u.blinkUntil = simNow() + UFO_BLINK_MS;

    if (u.hp <= 0) {
      this.world.items.push(spawnWeaponItemState(u.x, u.y));
      this.world.ufo = null;
    }
  }

  /** Apply reported damage + knockback; kill (split, loot) at ≤0 HP. */
  hostDamageEnemy(id: string, damageHp: number, kx: number, ky: number) {
    const w = this.world;
    const idx = w.enemies.findIndex((e) => e.id === id);

    if (idx === -1) {
      return;
    }

    const e = w.enemies[idx];

    if (!e) {
      return;
    }

    let dmg = damageHp;

    if (e.kind === "warden") {
      dmg *= e.shielded ? WARDEN_SHIELDED_DR : WARDEN_VENT_DR;
    }

    if (e.kind === "dreadnought") {
      const sim = this.ai.simFor(e.id);
      const now = simNow();
      const phase = bossPhase(e.hp, e.maxHp);

      if (sim.bossPhaseSeen !== phase) {
        sim.bossPhaseSeen = phase;
        sim.bossPhaseFloorUntil = now + BOSS_PHASE_MIN_MS;
      }

      const held = now < sim.bossPhaseFloorUntil;
      e.hp -= dmg;
      const floorHp = bossHpFloor(phase, held, e.maxHp);

      if (e.hp < floorHp) {
        e.hp = floorHp;
      }

      const phaseAfter = bossPhase(e.hp, e.maxHp);

      if (sim.bossPhaseSeen !== phaseAfter) {
        sim.bossPhaseSeen = phaseAfter;
        sim.bossPhaseFloorUntil = now + BOSS_PHASE_MIN_MS;
      }
    } else {
      e.hp -= dmg;
    }

    if (e.kind === "lancer") {
      e.vx += kx;
      e.vy += ky;
    } else if (e.kind !== "dreadnought") {
      const sim = this.ai.simFor(e.id);
      sim.kbVx += kx;
      sim.kbVy += ky;
    }

    e.blinkUntil = simNow() + UFO_BLINK_MS;

    if (e.hp <= 0) {
      this.hostKillEnemy(idx);
    }
  }

  hostKillEnemy(idx: number) {
    const w = this.world;
    const e = w.enemies[idx];

    if (!e) {
      return;
    }

    const broodParent = this.ai.enemySim.get(e.id)?.broodParent;

    if (broodParent !== undefined && broodParent !== null && broodParent !== "") {
      const psim = this.ai.enemySim.get(broodParent);

      if (psim) {
        psim.broodCount = Math.max(0, psim.broodCount - 1);
      }
    }

    w.enemies.splice(idx, 1);
    this.ai.enemySim.delete(e.id);
    const now = simNow();

    const drop = KILL_ORE[e.kind];
    this.hostDropOre(e.x, e.y, drop.kind, drop.pieces, drop.count);

    if (e.kind === "dreadnought") {
      this.hostRollLoot(e.x, e.y, 1, true);
      this.hostRollLoot(e.x, e.y, 1, true);
      this.hooks.onBossKilled(now);

      return;
    }

    if (e.kind === "splitter") {
      for (let i = 0; i < SPLITTER_CHILDREN; i += 1) {
        const ang = e.angle + (Math.PI * 2 * i) / SPLITTER_CHILDREN;
        const child = spawnEnemyState("drone", e.x + Math.cos(ang) * 10, e.y + Math.sin(ang) * 10);
        child.angle = ang;
        child.vx = Math.cos(ang) * SPLITTER_CHILD_SPEED;
        child.vy = Math.sin(ang) * SPLITTER_CHILD_SPEED;
        child.graceUntil = now + SPLITTER_GRACE_MS;
        const sim = this.ai.simFor(child.id);
        sim.nextAttackAt = child.graceUntil + 400;
        w.enemies.push(child);
      }
    }

    if (e.kind === "drone" || e.kind === "wasp") {
      this.hostRollLoot(e.x, e.y, FODDER_DROP_CHANCE, true);
    } else {
      this.hostRollLoot(e.x, e.y, 1, true);
    }
  }

  /** Set `pieces` of ore adrift at (x,y), worth `count` each. */
  hostDropOre(x: number, y: number, kind: number, pieces: number, count = 1) {
    const w = this.world;

    for (let i = 0; i < pieces; i += 1) {
      w.shards.push(
        spawnShardState(x, y, {
          count,
          drift: SHARD_DRIFT_SPEED,
          kind,
          lifeMs: SHARD_LIFETIME_MS,
          scatter: 6 + pieces * 4,
        }),
      );
    }

    this.capShards();
  }

  /** A ship died with ore aboard: it breaks into a few pieces that hold all of
   *  it. One spill per ship every SPILL_GAP_MS, whatever it asks for. */
  hostSpill(from: string, spill: Spill, now: number) {
    if (now - (this.spilledAt.get(from) ?? -Infinity) < SPILL_GAP_MS) {
      return;
    }

    this.spilledAt.set(from, now);

    for (const [id, until] of this.owedUntil) {
      if (until <= now) {
        this.owedUntil.delete(id);
      }
    }

    const each = Math.floor(SPILL_PIECES_MAX / Math.max(1, spill.ore.size));

    for (const [kind, total] of spill.ore) {
      const pieces = Math.min(each, total);

      for (let i = 0; i < pieces; i += 1) {
        const count = Math.floor((total * (i + 1)) / pieces) - Math.floor((total * i) / pieces);

        const piece = spawnShardState(spill.x, spill.y, {
          count,
          drift: SPILL_DRIFT_SPEED,
          kind,
          lifeMs: SPILL_LIFETIME_MS,
          scatter: 70,
        });

        this.world.shards.push(piece);

        if (!isRival(from)) {
          this.owedUntil.set(piece.id, now + OWED_MS);
        }
      }
    }

    this.capShards();
  }

  /** A person's wreck is theirs to come back for: rivals let it lie at first. */
  owed(shard: string, now: number) {
    return (this.owedUntil.get(shard) ?? 0) > now;
  }

  /** A raider's hit shook ore out of a ship: a few pieces, close by. One lot
   *  per ship every KNOCK_GAP_MS (less what the net bunches up), and never more than a hit is good for. */
  hostKnock(from: string, spill: Spill, now: number) {
    if (now - (this.knockedAt.get(from) ?? -Infinity) < KNOCK_GAP_MS * KNOCK_SLACK) {
      return;
    }

    this.knockedAt.set(from, now);

    for (const [kind, total] of spill.ore) {
      this.hostDropOre(spill.x, spill.y, kind, 1, Math.min(KNOCK_MAX, total));
    }
  }

  private capShards() {
    const { shards } = this.world;

    while (shards.length > SHARDS_MAX_LIVE) {
      let worst = 0;

      for (const [i, s] of shards.entries()) {
        const than = shards[worst];

        if (than && s.count * s.kind < than.count * than.kind) {
          worst = i;
        }
      }

      shards.splice(worst, 1);
    }
  }

  /** `bypassCap` (UFO-drop precedent): a GUARANTEED payout — the beacon hold
   *  crystal — must never be silently skipped by the in-flight item cap. */
  hostRollLoot(x: number, y: number, chance: number, feedPity: boolean, bypassCap = false) {
    const w = this.world;

    const bumpAll = () => {
      if (!feedPity) {
        return;
      }

      for (const c of LOOT_CLASSES) {
        this.lootPity[c] += 1;
      }
    };

    if (!bypassCap && w.items.length >= ITEMS_MAX_LIVE) {
      bumpAll();

      return;
    }

    let cls: LootClass | null = null;

    if (feedPity) {
      if (this.lootPity.shield >= LOOT_PITY.shield) {
        cls = "shield";
      } else if (this.lootPity.booster >= LOOT_PITY.booster) {
        cls = "booster";
      } else if (this.lootPity.weapon >= LOOT_PITY.weapon) {
        cls = "weapon";
      }
    }

    if (!cls && rand() >= chance) {
      bumpAll();

      return;
    }

    cls ??= rollLootClass();

    if (feedPity) {
      for (const c of LOOT_CLASSES) {
        if (c === cls) {
          this.lootPity[c] = 0;
        } else {
          this.lootPity[c] += 1;
        }
      }
    }

    let drop: ItemDrop;

    if (cls === "shield") {
      drop = {
        kind: "shield",
        shieldIdx: SHIELD_MOD_KINDS.indexOf(rollWeightedKey(LOOT_SHIELD_WEIGHTS)),
      };
    } else if (cls === "booster") {
      drop = {
        boosterIdx: BOOSTER_KINDS.indexOf(rollWeightedKey(LOOT_BOOSTER_WEIGHTS)),
        kind: "booster",
      };
    } else {
      drop = { kind: "weapon", weaponIdx: Math.floor(rand() * WEAPONS_SPECIAL.length) };
    }

    w.items.push(spawnItemState(x, y, drop));
  }
}
