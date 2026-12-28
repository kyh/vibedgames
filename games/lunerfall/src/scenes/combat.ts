import type { Scene } from "phaser";

import { sfx } from "../audio/sfx.ts";
import { COLORS, TILE } from "../config.ts";
import { bossKind, midriff } from "../data/bosses.ts";
import type { BossKind } from "../data/bosses.ts";
import { LIT_FUSE } from "../data/enemies.ts";
import type { Boss } from "../entities/boss.ts";
import type { Blast } from "../entities/boss-body.ts";
import type { Enemy } from "../entities/enemy.ts";
import { reachesAcross } from "../entities/enemy-body.ts";
import type { EnemyBody } from "../entities/enemy-body.ts";
import type { Player } from "../entities/player.ts";
import { PLAYER_BODY_H, onBossHead, onEnemyHead, rectsOverlap } from "../entities/player-body.ts";
import type { AttackBox, PlayerBody, Rect } from "../entities/player-body.ts";
import {
  arrowSprite,
  BOLT_HALF,
  BOLT_TALL,
  flyArrow,
  flyCrescent,
  shotSprite,
} from "../render/drops.ts";
import { moonAt } from "../render/orbit.ts";
import { flySurge, SURGE_FOOT, surgeSprite } from "../render/surge.ts";
import { projId } from "../state/room-state.ts";
import type { RoomState, Shot, ShotLook } from "../state/room-state.ts";
import type { RunState } from "../state/run-state.ts";
import { combatState, inputDriven, livePlayers } from "../state/seat-state.ts";
import type { SeatState } from "../state/seat-state.ts";
import {
  debris,
  explosion,
  glow,
  groundShock,
  hitBurst,
  hitSpark,
  impactRing,
  popText,
  scorch,
  slashArc,
  soulBurst,
} from "../sys/fx.ts";
import { rand } from "../sys/rng.ts";
import { REDUCED_MOTION } from "../sys/screen.ts";
import { BLADE_UP, NOTICES, REINFORCED, SPARED } from "../data/notices.ts";
import { slamOf, sparkTo } from "../render/bursts.ts";
import { bossHarm, enemyHarm, mercy } from "../sys/director.ts";
import type { Director } from "../sys/director.ts";
import type { BannerHud } from "./banner-hud.ts";
import type { LastStand } from "./last-stand.ts";
import type { SceneChrome, SceneHooks } from "./scene-hooks.ts";
import type { Siege } from "./siege.ts";

const COMBO_WINDOW = 3;
const DEATH_LINGER = 0.55;
const BOMB_LINGER = LIT_FUSE + 0.35;
const WARD_MOST = 0.5;
const LEECH_MOST = 0.25;
const ARROW_GRAV = 150;
const CLAIM_REACH = 28;
const SIGHT_X = 226;
const SIGHT_Y = 128;
const SIGHT_IN = 10;

/** The blow a falling boss goes out on. */
export const LAST_CRACK = 3;

const SURGE_CLIMB = 20;
const SURGE_FALL = 260;
const SLAM_REACH = 18;
const SLAM_GROWTH = 58;
const SLAM_UP = 30;
const SLAM_DOWN = 46;
const ARC_REACH = 130;
const SLOW_BEAT = 0.5;
const COMBO_CAP = 20;
const NOVA_EVERY = 10;
const NOVA_R = 92;
const EMBER_R = 120;
const EMBER_HEARTS = 2;
const QUAKE_R = 62;
const THUNDER_R = 170;
const MOON_DMG = 1;
const MOON_BITE = 10;
const MOON_REST = 0.55;
const CRESCENT_V = 270;
const CRESCENT_LIFE = 0.62;
const RETURN_V = 330;
const DASH_PAD = 6;
const BOLT_DMG = 3;
const EMBER_DMG = 5;
const EMBER_GLOW = 0xff_7a_3c;
const STORM = 0xb9_9c_ff;
const MOONLIGHT = 0xcf_e2_ff;
const STORM_WARN = 0.8;
const NOTICE = 0.34;
const NOTICE_LESS = 0.11;
const NOTICE_LEAST = 0;
const WARY_FADE = 0.4;
const WARY_MOST = 4;
const STOP_MOST = 0.2;
const STOP_REFILL = 0.14;

const turns = (night: number, players: number) => ({
  archer: 1 + Math.floor(night / 3) + players - 1,
  bomber: 99,
  charger: 1 + Math.floor(night / 4) + players - 1,
  flyer: 1 + Math.floor(night / 4) + players - 1,
  melee: 2 + Math.floor(night / 3) + players - 1,
  rival: 99,
  storm: 1 + Math.floor(night / 9) + players - 1,
});

const foeName = (eb: EnemyBody) => `THE ${eb.kind.name.toUpperCase()}`;

const comboColor = (combo: number) => {
  if (combo >= 8) {
    return "#ff5a5a";
  }

  if (combo >= 5) {
    return "#ff9a3c";
  }

  return "#ffd15c";
};

interface Blow {
  dmg: number;
  kb: number;
  dir: number;
  color: number;
  heavy?: boolean;
  breaks?: boolean;
}

interface DashCut {
  hit: Set<Enemy>;
  boss: boolean;
}

export interface DuelTarget {
  hurt: (vic: Player, dmg: number, dir: number) => boolean;
}

export interface CombatDeps {
  scene: Scene;
  run: RunState;
  director: Director;
  room: RoomState;
  seat: SeatState;
  banners: BannerHud;
  lastStand: LastStand;
  siege: Siege;
  chrome: SceneChrome;
  hooks: SceneHooks;
}

export class Combat {
  private readonly scene: Scene;
  private readonly run: RunState;
  private readonly director: Director;
  private readonly room: RoomState;
  private readonly seat: SeatState;
  private readonly banners: BannerHud;
  private readonly lastStand: LastStand;
  private readonly siege: Siege;
  private readonly chrome: SceneChrome;
  private readonly hooks: SceneHooks;
  lastCrit = false;
  private held = 0;
  private wary = 0;
  private stopLeft = STOP_MOST;
  /** Seconds the moons have been circling. */
  moonT = 0;
  private bossMoonAt = 0;
  private readonly mooned = new WeakMap<Enemy, number>();
  private readonly dashes = new WeakMap<Player, DashCut>();

  constructor(deps: CombatDeps) {
    this.scene = deps.scene;
    this.run = deps.run;
    this.director = deps.director;
    this.room = deps.room;
    this.seat = deps.seat;
    this.banners = deps.banners;
    this.lastStand = deps.lastStand;
    this.siege = deps.siege;
    this.chrome = deps.chrome;
    this.hooks = deps.hooks;
  }

  /** Holds the world on a blow, out of a purse that empties in a brawl: a crowd never turns into a slideshow. */
  stop(seconds: number) {
    const more = Math.min(seconds - this.run.freeze, this.stopLeft);

    if (more > 0) {
      this.stopLeft -= more;
      this.run.freeze += more;
    }
  }

  private dmgOut(base: number) {
    const rage = this.run.mods.rage * Math.max(0, this.run.maxHearts - this.run.hearts);
    let out = base * (this.run.mods.dmg + rage);
    this.lastCrit = this.run.mods.crit > 0 && rand() < this.run.mods.crit;

    if (this.lastCrit) {
      out *= this.run.mods.critMult;
    }

    return Math.max(1, Math.floor(out) + (rand() < out % 1 ? 1 : 0));
  }

  private critFeedback(x: number, y: number) {
    if (!this.lastCrit) {
      return;
    }

    popText(this.scene, x, y - 6, "CRIT", "#ffd15c");
    hitSpark(this.scene, x, y, 0xff_d1_5c, 10);
    this.stop(0.06);
  }

  nearestPlayer(x: number, y: number) {
    let best = this.seat.player;
    let bd = Infinity;

    for (const pl of livePlayers(this.seat)) {
      if (pl.body.dead || pl.body.downed) {
        continue;
      }

      const d = Math.hypot(pl.x - x, pl.y - y);

      if (d < bd) {
        bd = d;
        best = pl;
      }
    }

    return best;
  }

  private inView(prey: Player, at: { x: number; y: number }) {
    const { worldView: view } = this.scene.cameras.main;

    return (
      prey !== this.seat.player ||
      (at.x > view.left + SIGHT_IN &&
        at.x < view.right - SIGHT_IN &&
        at.y > view.top + SIGHT_IN &&
        at.y - SIGHT_IN < view.bottom)
    );
  }

  /** Nobody in the crowd starts an attack for this long. */
  truce(seconds: number) {
    this.held = seconds;
  }

  /** Move the crowd, handing out turns to attack to those the target can see. */
  stepEnemies(dt: number) {
    this.held = Math.max(0, this.held - dt);
    this.wary = Math.max(0, this.wary - WARY_FADE * dt);
    this.stopLeft = Math.min(STOP_MOST, this.stopLeft + STOP_REFILL * dt);
    const left = turns(this.director.night, livePlayers(this.seat).length);
    const sharp = Math.max(NOTICE_LEAST, NOTICE - NOTICE_LESS * this.wary);
    const notice = this.held > 0 ? Number.POSITIVE_INFINITY : sharp;

    for (const { body } of this.room.enemies) {
      if (!body.dead && body.attacking) {
        left[body.kind.behavior] -= 1;
      }
    }

    for (const e of this.room.enemies) {
      const { body } = e;
      const t = this.nearestPlayer(body.x, body.y);

      const seen =
        Math.abs(t.x - body.x) < SIGHT_X &&
        Math.abs(t.y - body.y) < SIGHT_Y &&
        this.inView(t, body);

      const free = left[body.kind.behavior] > 0;
      const was = body.attacking;
      const { grounded } = t.body;
      body.watchAbove(dt, t, !grounded, notice);
      body.step(dt, t.x, t.y, was || (seen && free && this.held <= 0 && !t.body.downed));

      if (body.attacking && !was) {
        left[body.kind.behavior] -= 1;
      }

      if (
        !body.dead &&
        !body.flies &&
        this.room.grid.spikesInRect(body.x - 4, body.y - 6, body.x + 4, body.y)
      ) {
        this.impale(e);
      }
    }
  }

  private impale(e: Enemy) {
    const { body } = e;
    this.siege.burst("gore", body.x, body.y - 6, 1);

    if (body.kind.behavior === "rival") {
      this.siege.comeBack(e, this.nearestPlayer(body.x, body.y));
    } else {
      body.perish();
      this.slain(e);
    }
  }

  stepBoss(dt: number) {
    const { boss } = this.room;

    if (!boss) {
      return;
    }

    const target = this.nearestPlayer(boss.body.x, boss.body.y);
    boss.body.face(livePlayers(this.seat).length);
    boss.body.step(dt, target.x, target.y);

    if (boss.body.dead) {
      if (this.run.bossDeadT === 0) {
        this.onBossSlain(boss);
      }

      this.stepBossDeath(boss, dt);

      return;
    }

    if (boss.body.pendingWaves.length > 0) {
      sfx.flame("essential");

      for (const w of boss.body.pendingWaves) {
        this.spawnHazard(w.x, w.y, w.vx, w.dmg);
      }

      boss.body.pendingWaves.length = 0;
    }

    if (boss.body.pendingBlast) {
      this.resolveBossBlast(boss.body.pendingBlast);
      boss.body.pendingBlast = null;
    }

    for (const m of boss.body.pendingMarks.splice(0)) {
      this.siege.callBolt(m, m.left, 1 + bossHarm(this.director.night), this.director.biome);
    }

    if (boss.body.pendingAdds) {
      for (const a of boss.body.pendingAdds) {
        this.siege.openRift({ affix: null, name: a.name, x: a.x, y: a.y });
      }

      boss.body.pendingAdds = null;
      this.tell(REINFORCED);
    }

    const atk = boss.body.attackBox();

    for (const pl of livePlayers(this.seat)) {
      const pb = pl.body;

      if (pb.dead) {
        continue;
      }

      if (atk && rectsOverlap(atk, pb.hurtBox())) {
        this.hurtByBoss(atk.dmg, Math.sign(pb.x - boss.body.x) || 1, pl);
      } else if (boss.body.harmful && rectsOverlap(boss.body.bodyBox(), pb.hurtBox())) {
        this.hurtByBoss(1, Math.sign(pb.x - boss.body.x) || 1, pl);
      }
    }
  }

  private onBossSlain(boss: Boss) {
    const { x, y } = boss.body;
    this.bossDefeatFx(x, y, this.director.biome);
    sfx.boom("essential");
    this.hooks.shake(1);
    this.stop(0.34);
    this.run.slow = 1.1;
    this.siege.hush();
    this.run.score += 120 * this.director.biome;
    this.banners.show(`${boss.body.kind.name} SLAIN`, 1800, "payoff");
  }

  private stepBossDeath(boss: Boss, dt: number) {
    const before = Math.floor(this.run.bossDeadT / 0.22);
    this.run.bossDeadT += dt;
    const now = Math.floor(this.run.bossDeadT / 0.22);

    if (now !== before && now <= LAST_CRACK) {
      this.bossCrackFx(boss.body.x, boss.body.y, now, boss.body.kind);

      if (now === LAST_CRACK) {
        this.siege.scatter(boss.body.x, boss.body.y - 20, 24, 2);
      }
    }
  }

  bossCrackFx(x: number, y: number, n: number, kind: BossKind) {
    const { tint } = kind;
    const mid = y - midriff(kind);
    const at = { x: x + Math.sin(n * 2.4) * 24, y: mid + Math.cos(n * 3.7) * 18 };
    soulBurst(this.scene, x, mid, tint);

    if (n >= LAST_CRACK) {
      explosion(this.scene, x, mid, 84, tint);
      soulBurst(this.scene, x, mid - 10, 0xff_ff_ff);
      impactRing(this.scene, x, mid, tint, 130);
      impactRing(this.scene, x, mid, 0xff_ff_ff, 84);
      glow(this.scene, x, mid, 0xff_ff_ff, 5, 220);
      debris(this.scene, x, mid, tint, 26);
      debris(this.scene, x, mid, 0xff_ff_ff, 16);
      debris(this.scene, x, mid - 20, 0xff_d1_5c, 14);
      sfx.nova("essential");
      this.hooks.shake(0.9);

      return;
    }

    explosion(this.scene, at.x, at.y, 20 + n * 5, tint);
    sfx.boom();
    this.hooks.shake(0.3);
  }

  bossDefeatFx(x: number, y: number, biome: number) {
    const { tint } = bossKind(biome);
    explosion(this.scene, x, y - 20, 70, tint);
    impactRing(this.scene, x, y - 12, tint, 96);
    impactRing(this.scene, x, y - 12, 0xff_ff_ff, 60);
    scorch(this.scene, x, y, 110, tint);
  }

  private resolveBossBlast(b: Blast) {
    this.siege.burst("slam", b.x, b.y, slamOf(b.r, this.director.biome));
    this.stop(0.07);

    for (const pl of livePlayers(this.seat)) {
      if (!pl.body.dead && Math.hypot(pl.x - b.x, pl.y - PLAYER_BODY_H / 2 - b.y) < b.r + 8) {
        this.hurtByBoss(b.dmg, Math.sign(pl.x - b.x) || 1, pl);
      }
    }
  }

  private hitBoss(dmg: number, dir: number, color: number, from?: number) {
    const { boss } = this.room;

    if (!boss || boss.body.dead) {
      return;
    }

    const wound = boss.body.woundFrom(from ?? boss.body.x - dir);

    if (!boss.body.takeHit(dmg, 0, dir)) {
      return;
    }

    sfx.hit("local");
    hitBurst(this.scene, wound.x, wound.y, dir, color, boss.body.dead);

    if (boss.body.dead) {
      impactRing(
        this.scene,
        boss.body.x,
        boss.body.y - midriff(boss.body.kind),
        boss.body.kind.tint,
        40,
      );
    }

    this.stop(boss.body.dead ? 0.2 : 0.06);
    this.hooks.shake(boss.body.dead ? 0.8 : 0.2, dir);
  }

  spawnHazard(x: number, y: number, vx: number, dmg: number) {
    const spr = surgeSprite(this.scene, x, y, vx, this.director.biome);
    this.room.hazards.push({
      dmg,
      hitPlayer: false,
      id: projId(this.room),
      life: 2.6,
      spr,
      vx,
      x,
      y,
    });
  }

  stepHazards(dt: number) {
    for (let i = this.room.hazards.length - 1; i >= 0; i -= 1) {
      const h = this.room.hazards[i];

      if (!h) {
        continue;
      }

      h.x += h.vx * dt;
      h.life -= dt;
      const feet = h.y + SURGE_FOOT;
      const floor = this.room.grid.floorNear(h.x, feet, SURGE_CLIMB, TILE * 3);
      const walled = floor === null && this.room.grid.solidInRect(h.x - 2, feet - 4, h.x + 2, feet);
      const fallen = feet + SURGE_FALL * dt;
      h.y = Math.min(fallen, floor ?? fallen) - SURGE_FOOT;
      flySurge(this.scene, h.x, h.y, this.director.biome);
      h.spr.setPosition(Math.round(h.x), Math.round(h.y));
      const box = { bottom: h.y + 9, left: h.x - 14, right: h.x + 14, top: h.y - 9 };

      for (const pl of livePlayers(this.seat)) {
        if (!h.hitPlayer && !pl.body.dead && rectsOverlap(box, pl.body.hurtBox())) {
          this.hurtByBoss(h.dmg, Math.sign(h.vx) || 1, pl);
          h.hitPlayer = true;
        }
      }

      if (h.life <= 0 || walled) {
        h.spr.destroy();
        this.room.hazards.splice(i, 1);
      }
    }
  }

  /** The arc a swing cuts, wherever the swing came from. */
  showSwing(pl: Player, step: number) {
    const { body } = pl;
    slashArc(this.scene, body.x, body.y - 12, body.facing, step, pl.color, pl.reach(step));
  }

  onSpecialFx(kind: string, pl: Player = this.seat.player) {
    this.showSpecial(kind, pl.x, pl.y, pl.body.facing, pl.color, pl === this.seat.player);
  }

  showSpecial(
    kind: string,
    px: number,
    feetY: number,
    facing: number,
    color: number,
    local: boolean,
  ) {
    const py = feetY - 11;

    if (kind === "blink") {
      hitSpark(this.scene, px, py, color, 12);
      sfx.blink(local ? "local" : "routine");
    } else if (kind === "heal") {
      for (let i = 0; i < 8; i += 1) {
        const p = this.scene.add
          .circle(px + (Math.random() - 0.5) * 16, py + 6, 1.5, COLORS.teal, 0.9)
          .setDepth(60);

        this.scene.tweens.add({
          alpha: 0,
          duration: 500 + Math.random() * 200,
          onComplete: () => {
            p.destroy();
          },
          targets: p,
          y: py - 14,
        });
      }
    } else if (kind === "aoe") {
      explosion(this.scene, px, feetY - 6, 30, color);
      groundShock(this.scene, px, feetY, 40, color);
      sfx.boom(local ? "local" : "routine");

      if (local) {
        this.hooks.shake(0.4);
      }
    } else if (kind === "projectile") {
      hitSpark(this.scene, px + facing * 10, py, color, 5);
      sfx.flame(local ? "local" : "routine");
    }
  }

  playerOffense(pl: Player) {
    const pb = pl.body;

    if (pb.downed) {
      return;
    }

    const cs = combatState(this.seat, pl);
    const ab = pb.attackBox();

    if (ab) {
      if (pb.swingId !== cs.lastSwing) {
        cs.hitSwing.clear();
        cs.lastSwing = pb.swingId;
        this.throwCrescent(pl);
      }

      this.playerSwing(pl, ab, cs.hitSwing);
      this.cutArrows(pl, ab);

      if (this.bossInBox(ab) && pb.swingId !== cs.bossSwing) {
        cs.bossSwing = pb.swingId;
        this.hitBossFrom(pb, this.dmgOut(ab.dmg), COLORS.teal);
      }
    }

    const sb = pb.specialBox();

    if (sb) {
      if (pb.specialId !== cs.lastSpecial) {
        cs.hitSpecial.clear();
        cs.lastSpecial = pb.specialId;
      }

      this.playerSpecial(pl, sb, cs.hitSpecial);
      this.cutArrows(pl, sb);

      if (this.bossInBox(sb) && pb.specialId !== cs.bossSpecial) {
        cs.bossSpecial = pb.specialId;
        this.hitBossFrom(pb, this.dmgOut(sb.dmg), pl.color);
      }
    }

    this.dashCut(pl);

    if (pb.pendingSlam !== null) {
      this.slam(pl, pb.pendingSlam);
      pb.pendingSlam = null;
    }

    if (pb.pendingPrick) {
      pb.pendingPrick = false;
      this.siege.burst("prick", pb.x, pb.y - 4);

      if (this.director.night === 1) {
        this.tell(SPARED, pl);
      } else if (!this.run.downed) {
        this.run.tally.by = "THE SPIKES";
        this.loseHearts(1, pl);
      }
    }

    if (pb.pendingShot) {
      const s = pb.pendingShot;
      this.spawnShot(s.x, s.y, s.vx, s.vy, s.dmg, pl);
      pb.pendingShot = null;
    }

    if (pb.pendingHeal > 0) {
      this.siege.heal(pb.pendingHeal, { x: pb.x, y: pb.y - 14 });
      pb.pendingHeal = 0;
    }

    if (pb.vy > 20 && !inputDriven(this.seat, pl)) {
      this.playerStomp(pb);
    }
  }

  private throwCrescent(pl: Player) {
    const { body } = pl;

    if (this.run.mods.crescent > 0 && pl.finishes(body.attackStep)) {
      const vx = body.facing * CRESCENT_V;
      const dmg = this.run.mods.crescent;
      this.spawnShot(body.x + body.facing * 16, body.y - 13, vx, 0, dmg, pl, "crescent");
    }
  }

  private cutArrows(pl: Player, box: AttackBox) {
    for (let i = this.room.arrows.length - 1; i >= 0; i -= 1) {
      const a = this.room.arrows[i];
      const at = a ? { bottom: a.y + 5, left: a.x - 6, right: a.x + 6, top: a.y - 5 } : null;

      if (!a || !at || !rectsOverlap(box, at)) {
        continue;
      }

      a.spr.destroy();
      this.room.arrows.splice(i, 1);
      this.siege.burst("cut", a.x, a.y);
      this.stop(0.03);

      if (this.run.mods.mirror > 0) {
        const home = Math.sign(-a.vx) || pl.body.facing;
        this.spawnShot(a.x, a.y, home * RETURN_V, 0, this.run.mods.mirror, pl);
      }
    }
  }

  private dashCut(pl: Player) {
    const { body } = pl;

    if (!body.dashing || this.run.mods.phantom === 0) {
      this.dashes.delete(pl);

      return;
    }

    const cut = this.dashes.get(pl) ?? { boss: false, hit: new Set<Enemy>() };
    this.dashes.set(pl, cut);
    const hurt = body.hurtBox();

    const box = {
      bottom: hurt.bottom,
      dmg: this.run.mods.phantom,
      kb: 40,
      left: hurt.left - DASH_PAD,
      right: hurt.right + DASH_PAD,
      top: hurt.top,
    };

    this.sweep(pl, box, cut.hit, { heavy: true });

    if (!cut.boss && this.bossInBox(box)) {
      cut.boss = true;
      this.hitBossFrom(body, this.dmgOut(box.dmg), pl.color);
    }
  }

  /** The circling moons cut whoever they pass through. */
  stepMoons(dt: number) {
    this.moonT += dt;
    const n = this.run.mods.moons;

    if (n === 0) {
      return;
    }

    for (const pl of livePlayers(this.seat)) {
      if (pl.body.dead || pl.body.downed) {
        continue;
      }

      for (let i = 0; i < n; i += 1) {
        const at = moonAt(pl.body, this.moonT, i, n);

        this.moonBite(pl, {
          bottom: at.y + MOON_BITE / 2,
          left: at.x - MOON_BITE / 2,
          right: at.x + MOON_BITE / 2,
          top: at.y - MOON_BITE / 2,
        });
      }
    }
  }

  private moonBite(pl: Player, box: Rect) {
    for (const e of this.room.enemies) {
      const rested = this.moonT - (this.mooned.get(e) ?? -MOON_REST) >= MOON_REST;

      if (rested && !e.body.dead && rectsOverlap(box, e.body.hurtBox())) {
        this.mooned.set(e, this.moonT);
        const dir = Math.sign(e.body.x - pl.body.x) || 1;
        this.strike(e, { color: MOONLIGHT, dir, dmg: MOON_DMG, kb: 50 });
      }
    }

    if (this.moonT - this.bossMoonAt >= MOON_REST && this.bossInBox(box)) {
      this.bossMoonAt = this.moonT;
      this.hitBossFrom(pl.body, this.dmgOut(MOON_DMG), MOONLIGHT);
    }
  }

  /** A burst of light: everything hostile inside takes it, shields and all. */
  blast(x: number, y: number, r: number, dmg: number, color: number) {
    for (const e of this.room.enemies) {
      const mid = e.body.y - e.body.kind.h / 2;

      if (!e.body.dead && Math.hypot(e.body.x - x, mid - y) < r + e.body.kind.hw) {
        const dir = Math.sign(e.body.x - x) || 1;
        this.strike(e, { breaks: true, color, dir, dmg, heavy: true, kb: 240 });
      }
    }

    const boss = this.room.boss?.body;

    if (boss && !boss.dead && boss.within(x, y, r)) {
      this.hitBoss(this.dmgOut(dmg), Math.sign(boss.x - x) || 1, color);
    }
  }

  stepBolts(dt: number) {
    for (let i = this.room.bolts.length - 1; i >= 0; i -= 1) {
      const b = this.room.bolts[i];

      if (!b) {
        continue;
      }

      b.left -= dt;

      if (b.left > 0) {
        continue;
      }

      b.spr.destroy();
      this.room.bolts.splice(i, 1);
      this.siege.burst(b.biome > 0 ? "smite" : "bolt", b.x, b.y, b.biome);

      const box = {
        bottom: b.y + 4,
        left: b.x - BOLT_HALF,
        right: b.x + BOLT_HALF,
        top: b.y - BOLT_TALL,
      };

      for (const pl of livePlayers(this.seat)) {
        if (!pl.body.dead && rectsOverlap(box, pl.body.hurtBox())) {
          this.hurtPlayer(
            b.biome > 0 ? this.bossName : this.boltName(),
            b.dmg,
            Math.sign(pl.x - b.x) || 1,
            pl,
          );
        }
      }

      for (const e of this.room.enemies) {
        if (!e.body.dead && rectsOverlap(box, e.body.hurtBox())) {
          const dir = Math.sign(e.body.x - b.x) || 1;
          this.strike(e, { breaks: true, color: STORM, dir, dmg: BOLT_DMG, heavy: true, kb: 120 });
        }
      }
    }
  }

  private callThunder(x: number, y: number) {
    const near = this.room.enemies
      .filter((e) => !e.body.dead && Math.hypot(e.body.x - x, e.body.y - y) < THUNDER_R)
      .toSorted((a, b) => Math.abs(a.body.x - x) - Math.abs(b.body.x - x))
      .slice(0, this.run.mods.thunder);

    for (const e of near) {
      this.siege.burst("bolt", e.body.x, e.body.y);
      const dir = Math.sign(e.body.x - x) || 1;
      this.strike(e, { breaks: true, color: STORM, dir, dmg: 2, heavy: true, kb: 60 });
    }
  }

  /** How wide a dive of this power hits. */
  slamReach(power: number) {
    return (SLAM_REACH + power * SLAM_GROWTH) * (1 + this.run.mods.dive);
  }

  showSlam(x: number, y: number, power: number, color: number) {
    groundShock(this.scene, x, y, this.slamReach(power), color);
  }

  private slam(pl: Player, power: number) {
    const { x, y } = pl.body;
    const reach = this.slamReach(power);
    const dmg = Math.round((1 + power * 2.4) * (1 + this.run.mods.dive * 0.5));
    let struck = 0;
    this.wary = Math.min(WARY_MOST, this.wary + 1);

    for (const e of this.room.enemies) {
      const dy = e.body.y - y;

      if (
        !e.body.dead &&
        Math.abs(e.body.x - x) < reach + e.body.kind.hw &&
        dy > -SLAM_UP &&
        dy < SLAM_DOWN
      ) {
        const dir = Math.sign(e.body.x - x) || 1;
        this.strike(e, { breaks: true, color: pl.color, dir, dmg, heavy: true, kb: 230 });
        struck += 1;
      }
    }

    const box = { bottom: y + SLAM_DOWN, left: x - reach, right: x + reach, top: y - SLAM_UP };

    if (this.bossInBox(box)) {
      this.hitBossFrom(pl.body, this.dmgOut(dmg), pl.color);
      struck += 1;
    }

    if (this.run.mods.thunder > 0) {
      this.callThunder(x, y);
    }

    if (struck > 0) {
      this.stop(0.05 + power * 0.05);
    }
  }

  private blocked(e: Enemy, blow: Blow) {
    const { body } = e;

    if (!body.guards(blow.dir)) {
      return false;
    }

    if (body.iframes > 0) {
      return true;
    }

    const x = body.x - blow.dir * 12;
    const y = body.y - body.kind.h / 2;

    if (blow.breaks === true) {
      body.stagger();
      this.siege.burst("crack", x, y);

      return false;
    }

    const gave = body.block(blow.heavy === true ? 2 : 1, blow.dir);
    this.siege.burst(gave ? "crack" : "clang", x, y);
    this.stop(gave ? 0.09 : 0.04);

    return true;
  }

  private strike(e: Enemy, blow: Blow) {
    const { body } = e;
    const { color, dir, heavy = false } = blow;
    const y = body.y - body.kind.h / 2;

    if (body.dead || this.blocked(e, blow) || !body.takeHit(this.dmgOut(blow.dmg), blow.kb, dir)) {
      return;
    }

    this.critFeedback(body.x, y);
    hitBurst(this.scene, body.x - dir * 4, y, dir, color, heavy || body.dead || this.lastCrit);
    this.stop(body.dead ? 0.1 : 0.05);
    this.hooks.shake(body.dead ? 0.42 : 0.16, dir * (body.dead ? 0.8 : 0.5));

    if (body.dead) {
      this.slain(e, dir);
    } else {
      sfx.hit("local");
    }
  }

  private bossInBox(box: Rect) {
    return (
      this.room.boss !== null &&
      !this.room.boss.body.dead &&
      this.room.boss.body.hurtBoxes().some((part) => rectsOverlap(box, part))
    );
  }

  private hitBossFrom(pb: PlayerBody, dmg: number, color: number) {
    if (!this.room.boss) {
      return;
    }

    this.hitBoss(dmg, Math.sign(this.room.boss.body.x - pb.x) || pb.facing, color, pb.x);
  }

  private playerSwing(pl: Player, ab: AttackBox, hit: Set<Enemy>) {
    const { attackStep, diving } = pl.body;
    this.sweep(pl, ab, hit, { breaks: diving, heavy: diving || pl.finishes(attackStep) });
  }

  private playerSpecial(pl: Player, sb: AttackBox, hit: Set<Enemy>) {
    this.sweep(pl, sb, hit, { breaks: true, heavy: true });
  }

  private sweep(pl: Player, box: AttackBox, hit: Set<Enemy>, how: Pick<Blow, "breaks" | "heavy">) {
    for (const e of this.room.enemies) {
      const stopped = pl.body.diving && this.pointed(pl.body, e.body);

      if (!e.body.dead && !stopped && !hit.has(e) && rectsOverlap(box, e.body.hurtBox())) {
        hit.add(e);
        const dir = Math.sign(e.body.x - pl.body.x) || pl.body.facing;
        this.strike(e, { ...how, color: pl.color, dir, dmg: box.dmg, kb: box.kb });
      }
    }
  }

  private pointed(pb: PlayerBody, eb: EnemyBody) {
    return eb.raised && !(pb.diving && this.run.mods.dive > 0);
  }

  private playerStomp(pb: PlayerBody) {
    for (const e of this.room.enemies) {
      if (
        !e.body.dead &&
        !this.pointed(pb, e.body) &&
        onEnemyHead(pb.x, pb.y, e.body.x, e.body.y, e.body.kind)
      ) {
        this.stompEnemy(pb, e);
        pb.bounce();
      }
    }

    const { boss } = this.room;

    if (boss && !boss.body.dead && onBossHead(pb.x, pb.y, boss.body.x, boss.body.hurtBox().top)) {
      this.stompBoss(pb);
      pb.bounce();
    }
  }

  /** A guest's stomp, judged on its own screen — where enemies stand about a
   * round trip in the past — and already bounced in its body's step. It lands
   * on the nearest head close enough here; with none, the bounce stands alone
   * rather than yank the guest back down. */
  claimedStomp(pl: Player) {
    const pb = pl.body;
    let target: Enemy | null = null;
    let best = CLAIM_REACH;

    for (const e of this.room.enemies) {
      const miss = Math.max(
        Math.abs(pb.x - e.body.x) - e.body.kind.hw,
        Math.abs(pb.y - e.body.hurtBox().top),
      );

      if (!e.body.dead && miss < best) {
        best = miss;
        target = e;
      }
    }

    if (target) {
      this.stompEnemy(pb, target);

      return;
    }

    const { boss } = this.room;

    if (
      boss &&
      !boss.body.dead &&
      Math.max(Math.abs(pb.x - boss.body.x) - 22, Math.abs(pb.y - boss.body.hurtBox().top)) <
        CLAIM_REACH
    ) {
      this.stompBoss(pb);
    }
  }

  private stompEnemy(pb: PlayerBody, e: Enemy) {
    impactRing(this.scene, e.body.x, e.body.hurtBox().top, COLORS.white, 14);
    const dir = Math.sign(pb.vx) || 1;
    this.wary = Math.min(WARY_MOST, this.wary + 1);
    this.strike(e, { breaks: true, color: COLORS.white, dir, dmg: 2, heavy: true, kb: 60 });
    this.stop(0.07);

    if (this.run.mods.quake > 0) {
      this.quake(e);
    }
  }

  private quake(from: Enemy) {
    const { x, y } = from.body;
    this.siege.burst("quake", x, y, QUAKE_R);

    for (const e of this.room.enemies) {
      const near = Math.abs(e.body.x - x) < QUAKE_R && Math.abs(e.body.y - y) < SLAM_UP;

      if (e !== from && !e.body.dead && near) {
        const dir = Math.sign(e.body.x - x) || 1;
        const dmg = this.run.mods.quake;
        this.strike(e, { breaks: true, color: COLORS.white, dir, dmg, heavy: true, kb: 180 });
      }
    }
  }

  private stompBoss(pb: PlayerBody) {
    this.hitBoss(1, Math.sign(pb.vx) || 1, COLORS.white);
    this.stop(0.06);
  }

  enemyOffense() {
    for (const e of this.room.enemies) {
      const eb = e.body;

      if (!eb.dead) {
        this.enemyBlows(eb);
      }

      if (eb.pendingProjectile) {
        const { vx, vy, x, y } = eb.pendingProjectile;
        this.spawnArrow(x, y, vx, vy, eb.blow(eb.kind.attackDmg));
        sfx.arrow();
        eb.pendingProjectile = null;
      }

      for (const at of eb.pendingBolts.splice(0)) {
        this.siege.callBolt(at, STORM_WARN, eb.blow());
      }

      if (eb.pendingBlast) {
        const b = eb.pendingBlast;
        eb.pendingBlast = null;
        this.enemyBlast(b, eb);

        if (eb.kind.behavior === "bomber") {
          this.blastCrowd(b, e);
        }
      }
    }
  }

  private enemyBlows(eb: EnemyBody) {
    const atk = eb.attackBox();
    const touch = eb.contactDamage();

    for (const pl of livePlayers(this.seat)) {
      const pb = pl.body;

      if (pb.dead) {
        continue;
      }

      const dir = Math.sign(pb.x - eb.x) || 1;
      const broken = eb.raised && !this.pointed(pb, eb);

      if (
        atk &&
        !broken &&
        rectsOverlap(atk, pb.hurtBox()) &&
        (eb.raised ? eb.sees(pb) : reachesAcross(this.room.grid, eb, pb.x))
      ) {
        if (eb.raised && pb.iframes <= 0) {
          this.tell(BLADE_UP, pl);
        }

        this.hurtPlayer(foeName(eb), atk.dmg, dir, pl);
      } else if (touch > 0 && rectsOverlap(eb.hurtBox(), pb.hurtBox())) {
        this.hurtPlayer(foeName(eb), touch, dir, pl);
      }
    }
  }

  /** What an enemy's blast looks like, wherever it was decided. */
  showEnemyBlast(b: Pick<Blast, "x" | "y" | "r">, h: number) {
    explosion(this.scene, b.x, b.y, b.r, this.siege.tint);
    scorch(this.scene, b.x, b.y + h / 2, b.r * 1.7, this.siege.tint);
    sfx.boom();
    this.hooks.shakeAt(b.x, b.y, 0.45);
  }

  private enemyBlast(b: Blast, eb: EnemyBody) {
    this.showEnemyBlast(b, eb.kind.h);
    this.stop(0.06);

    for (const pl of livePlayers(this.seat)) {
      const near = Math.hypot(pl.x - b.x, pl.y - eb.kind.h / 2 - b.y) < b.r;

      if (near && !pl.body.dead && b.dmg > 0) {
        this.hurtPlayer(foeName(eb), b.dmg, Math.sign(pl.x - b.x) || 1, pl);
      }
    }
  }

  private blastCrowd(b: Blast, from: Enemy) {
    for (const e of this.room.enemies) {
      if (e !== from && !e.body.dead && Math.hypot(e.body.x - b.x, e.body.y - 12 - b.y) < b.r + 6) {
        const dir = Math.sign(e.body.x - b.x) || 1;
        this.strike(e, { breaks: true, color: this.siege.tint, dir, dmg: 3, heavy: true, kb: 180 });
      }
    }

    const boss = this.room.boss?.body;

    if (boss?.within(b.x, b.y, b.r) === true) {
      this.hitBoss(3, Math.sign(boss.x - b.x) || 1, this.siege.tint);
    }
  }

  /** Every death the players caused, by blade, blast, spike or falling moon. */
  slain(e: Enemy, dir = 0) {
    const { body } = e;
    const y = body.y - body.kind.h / 2;
    const elite = e.baseTint !== 0xff_ff_ff;
    this.registerKill(body.x, body.y - body.kind.h, 5 + this.director.biome * 2);
    soulBurst(this.scene, body.x, y, elite ? e.baseTint : this.siege.tint, dir);
    sfx.kill("local", this.run.combo);
    const streak = Math.min(2, Math.floor(this.run.combo / 10));
    this.siege.reward(body.x, y, (elite ? 5 : 2) + streak);

    if (
      this.run.mods.lifesteal > 0 &&
      rand() < Math.min(LEECH_MOST, this.run.mods.lifesteal * 0.5)
    ) {
      this.siege.heal(1, { x: body.x, y });
    }

    if (this.run.mods.chain > 0) {
      this.arc(body.x, y);
    }

    if (body.kind.behavior === "rival") {
      this.siege.rivalSlain(body);
    }
  }

  private arc(x: number, y: number) {
    const near = this.room.enemies
      .filter((e) => !e.body.dead && Math.hypot(e.body.x - x, e.body.y - 12 - y) < ARC_REACH)
      .toSorted(
        (a, b) => Math.hypot(a.body.x - x, a.body.y - y) - Math.hypot(b.body.x - x, b.body.y - y),
      );

    const [e] = near;

    if (e) {
      this.siege.burst("spark", x, y, sparkTo(e.body.x - x, e.body.y - 12 - y));
      const dir = Math.sign(e.body.x - x) || 1;
      this.strike(e, { breaks: true, color: 0x9a_ec_ff, dir, dmg: this.run.mods.chain, kb: 40 });
    }
  }

  private registerKill(x: number, y: number, base: number) {
    this.run.combo += 1;
    this.run.tally.foes += 1;
    this.run.tally.bestCombo = Math.max(this.run.tally.bestCombo, this.run.combo);
    this.run.comboT = COMBO_WINDOW;
    this.run.score += base * Math.min(this.run.combo, COMBO_CAP);

    if (this.run.combo >= 2) {
      popText(this.scene, x, y - 8, `x${this.run.combo}`, "#ffd15c");
      this.showCombo(this.run.combo);
    }

    this.hooks.updateHud();

    if (this.run.mods.nova > 0 && this.run.combo % NOVA_EVERY === 0) {
      this.siege.burst("nova", x, y + 10, NOVA_R);
      this.blast(x, y + 10, NOVA_R, this.run.mods.nova, COLORS.white);
    }
  }

  private tell(code: number, to?: Player) {
    if (to !== this.seat.remote || to === undefined) {
      this.say(code);
    }

    if (to !== this.seat.player) {
      this.run.told = { code, n: this.run.told.n + 1 };
    }
  }

  say(code: number) {
    const notice = NOTICES[code];

    if (notice) {
      this.banners.show(notice.text, notice.hold, notice.kind);
    }
  }

  private boltName() {
    return this.director.omen === "storm" ? "THE STORM" : "A STORMCALLER";
  }

  showCombo(combo: number) {
    const col = comboColor(combo);
    this.chrome.comboText.setText(`x${combo}`).setColor(col).setAlpha(1);
    this.scene.tweens.killTweensOf(this.chrome.comboText);
    const pin = this.hooks.pinScale();
    this.chrome.comboText.setScale(REDUCED_MOTION.matches ? pin : 1.35 * pin);

    if (!REDUCED_MOTION.matches) {
      this.scene.tweens.add({
        duration: 200,
        ease: "Back.easeOut",
        scale: pin,
        targets: this.chrome.comboText,
      });
    }
  }

  breakCombo() {
    this.run.combo = 0;
    this.scene.tweens.add({ alpha: 0, duration: 320, targets: this.chrome.comboText });
  }

  private hurtByBoss(dmg: number, dir: number, pl: Player) {
    this.hurtPlayer(this.bossName, dmg + bossHarm(this.director.night), dir, pl);
  }

  private hurtPlayer(by: string, dmg: number, dir: number, pl: Player) {
    if (this.run.state === "dead" || this.bossFalling || !pl.body.applyHurt(dir)) {
      return;
    }

    if (this.run.mods.armor > 0 && rand() < Math.min(WARD_MOST, this.run.mods.armor)) {
      this.siege.burst("ward", pl.x, pl.y - 11);

      return;
    }

    this.siege.burst("gore", pl.x, pl.y - 11, dir);
    this.held = mercy(this.director.night);
    this.run.tally.by = by;
    this.loseHearts(dmg + enemyHarm(this.director.night), pl);
  }

  private get bossName() {
    return bossKind(this.director.biome).name;
  }

  private get bossFalling() {
    return this.room.boss?.body.dead === true;
  }

  private loseHearts(dmg: number, pl: Player) {
    if (this.run.state === "dead" || this.bossFalling) {
      return;
    }

    this.run.hearts -= dmg;
    this.stop(0.08);

    if (this.run.hearts <= 0 && this.run.embers < this.run.mods.ember) {
      this.run.embers += 1;
      this.run.hearts = Math.min(EMBER_HEARTS, this.run.maxHearts);
      this.run.slow = Math.max(this.run.slow, SLOW_BEAT);
      this.siege.burst("ember", pl.x, pl.y - 12, EMBER_R);
      this.blast(pl.x, pl.y - 12, EMBER_R, EMBER_DMG, EMBER_GLOW);
    }

    if (this.run.hearts === 1) {
      this.run.slow = Math.max(this.run.slow, SLOW_BEAT);
    }

    this.hooks.updateHud();

    if (this.run.hearts <= 0) {
      if (this.lastStand.can()) {
        this.lastStand.enter(pl);
      } else {
        this.hooks.playerDie();
      }
    }
  }

  spawnArrow(x: number, y: number, vx: number, vy: number, dmg: number) {
    const spr = arrowSprite(this.scene, x, y);
    this.room.arrows.push({ dmg, id: projId(this.room), life: 3, spr, vx, vy, x, y });
  }

  stepArrows(dt: number) {
    for (let i = this.room.arrows.length - 1; i >= 0; i -= 1) {
      const a = this.room.arrows[i];

      if (!a) {
        continue;
      }

      a.vy += ARROW_GRAV * dt;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.life -= dt;
      flyArrow(a.spr, a);
      const hitWall = this.room.grid.solidInRect(a.x - 2, a.y - 2, a.x + 2, a.y + 2);
      const box = { bottom: a.y + 3, left: a.x - 3, right: a.x + 3, top: a.y - 3 };
      let hitPlayer = false;

      for (const pl of livePlayers(this.seat)) {
        if (!pl.body.dead && rectsOverlap(box, pl.body.hurtBox())) {
          this.hurtPlayer("AN ARROW", a.dmg, Math.sign(a.vx) || 1, pl);
          hitPlayer = true;
        }
      }

      if (a.life <= 0 || hitWall || hitPlayer) {
        if (hitWall) {
          this.siege.burst("thud", a.x, a.y);
        }

        a.spr.destroy();
        this.room.arrows.splice(i, 1);
      }
    }
  }

  spawnShot(
    x: number,
    y: number,
    vx: number,
    vy: number,
    dmg: number,
    owner: Player | null,
    look: ShotLook = "shot",
  ) {
    const spr = shotSprite(this.scene, x, y, vx, look);
    this.room.shots.push({
      dmg,
      hit: new Set(),
      hitBoss: false,
      hitP: new Set(),
      id: projId(this.room),
      life: look === "crescent" ? CRESCENT_LIFE : 1.4,
      look,
      owner,
      spr,
      vx,
      vy,
      x,
      y,
    });
  }

  stepShots(dt: number, duel: DuelTarget | null = null) {
    for (let i = this.room.shots.length - 1; i >= 0; i -= 1) {
      const s = this.room.shots[i];

      if (!s) {
        continue;
      }

      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      s.spr.setPosition(Math.round(s.x), Math.round(s.y));
      const tall = s.look === "crescent" ? 15 : 8;

      if (s.look === "crescent") {
        flyCrescent(s.spr);
      }

      const box: Rect = { bottom: s.y + tall, left: s.x - 12, right: s.x + 12, top: s.y - tall };
      this.shotHitsEnemies(s, box);

      if (this.bossInBox(box) && !s.hitBoss) {
        this.hitBoss(this.dmgOut(s.dmg), Math.sign(s.vx) || 1, COLORS.magenta);
        s.hitBoss = true;
      }

      if (duel) {
        this.shotHitsDuelist(s, box, duel);
      }

      const hitWall = this.room.grid.solidInRect(s.x - 4, s.y - 4, s.x + 4, s.y + 4);

      if (s.life <= 0 || hitWall) {
        s.spr.destroy();
        this.room.shots.splice(i, 1);
      }
    }
  }

  private shotHitsEnemies(s: Shot, box: Rect) {
    for (const e of this.room.enemies) {
      if (e.body.dead || s.hit.has(e) || !rectsOverlap(box, e.body.hurtBox())) {
        continue;
      }

      s.hit.add(e);
      const color = s.owner?.color ?? COLORS.magenta;
      this.strike(e, { color, dir: Math.sign(s.vx) || 1, dmg: s.dmg, kb: 120 });
    }
  }

  private shotHitsDuelist(s: Shot, box: Rect, duel: DuelTarget) {
    for (const pl of livePlayers(this.seat)) {
      if (pl === s.owner || pl.body.dead || s.hitP.has(pl)) {
        continue;
      }

      if (rectsOverlap(box, pl.body.hurtBox())) {
        s.hitP.add(pl);
        duel.hurt(pl, s.dmg, Math.sign(s.vx) || 1);
      }
    }
  }

  cullEnemies(dt: number) {
    for (let i = this.room.enemies.length - 1; i >= 0; i -= 1) {
      const e = this.room.enemies[i];

      if (!e || !e.body.dead) {
        continue;
      }

      const t = (this.room.deadTimers.get(e) ?? 0) + dt;
      this.room.deadTimers.set(e, t);

      const linger = e.body.kind.behavior === "bomber" ? BOMB_LINGER : DEATH_LINGER;

      if (t > linger) {
        e.sprite.setAlpha(Math.max(0, 1 - (t - linger) * 4));

        if (t > linger + 0.25) {
          e.destroy();
          this.room.enemies.splice(i, 1);
        }
      }
    }
  }
}
