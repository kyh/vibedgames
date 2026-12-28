import * as THREE from "three";
import { CHAMP_BY_ID } from "../data/champions.ts";
import { SIM_DT } from "../data/config.ts";
import { BOSS_POS, CAMPS, SPAWNS } from "../data/map.ts";
import { castAbility } from "../sim/abilities.ts";
import { grantXp } from "../sim/economy.ts";
import { terrainHeight } from "../data/terrain.ts";
import { clamp, lerp, norm } from "../sim/math.ts";
import type { Vec2 } from "../sim/math.ts";
import { breakStealth } from "../sim/stats.ts";
import { ALL_ABILITY_KEYS, nextId } from "../sim/types.ts";
import type { AbilityKey, Unit, World } from "../sim/types.ts";
import { createWorld, setHeroInput, spawnCreep, spawnHero, step } from "../sim/world.ts";
import { Environment } from "../render/environment.ts";
import { HERO_SHOWN } from "../render/forest/clay.ts";
import { Fx } from "../render/fx.ts";
import type { ModelLibrary } from "../render/models.ts";
import type { View } from "../render/view.ts";
import { WorldView } from "../render/world-view.ts";
import { Cues } from "./cues.ts";
import { runTrailer } from "./trailer-shell.ts";
import type { TrailerScene } from "./trailer-shell.ts";

const SEED = 0xba_77_1e;
const FAR_RESPAWN = 1e15;
const CAMP_NEVER = 1e8;
const COIN_FLIGHT_MS = 900;

const WINGS = { x: -30, y: -42 };

const clamp01 = (t: number) => clamp(t, 0, 1);

const easeInOut = (t: number) => {
  const c = clamp01(t);

  return c < 0.5 ? 4 * c * c * c : 1 - (-2 * c + 2) ** 3 / 2;
};

const aimAt = (u: Unit, at: { x: number; y: number }, mx = 0, my = 0, attack = false) => {
  const d = norm(at.x - u.x, at.y - u.y);
  setHeroInput(u, mx, my, d.x, d.y, attack);
};

const nearestAlive = (list: Unit[], to: Unit) => {
  let best: Unit | null = null;
  let bestD = Infinity;

  for (const u of list) {
    if (!u.alive) {
      continue;
    }

    const d = (u.x - to.x) ** 2 + (u.y - to.y) ** 2;

    if (d < bestD) {
      bestD = d;
      best = u;
    }
  }

  return best;
};

interface SceneSpec {
  id: string;
  duration: number;
  burn?: number;
  setup: () => void;
  run?: (t: number) => void;
  teardown?: () => void;
}

interface Lens {
  az: number;
  dist: number;
  up: number;
  look?: number;
  fov?: number;
  lead?: number;
}

type Mark = [unit: Unit, x: number, y: number, toX: number, toY: number, hp?: number];

interface ShotSpec {
  id: string;
  duration: number;
  star: Unit;
  marks: Mark[];
  cues?: [at: number, act: () => void][];
  film: (k: number, t: number) => void;
  run?: (t: number) => void;
  rate?: (t: number) => number;
  start?: () => void;
  preRoll?: number;
  heat?: 0 | 1 | 2 | 3;
}

const TRACK_EASE = 0.08;

const four = (units: Unit[]) => {
  const [a, b, c, d] = units;

  if (!a || !b || !c || !d) {
    throw new Error("unreachable: the troupe has four of each");
  }

  return [a, b, c, d] as const;
};

class Director {
  private readonly world: World;
  private readonly worldView: WorldView;
  private readonly environment: Environment;
  private readonly fx: Fx;

  private readonly knight: Unit;
  private readonly ranger: Unit;
  private readonly mage: Unit;
  private readonly rogue: Unit;
  private readonly bk: Unit;
  private readonly witch: Unit;
  private readonly heroes: Unit[];
  private readonly warriors: Unit[] = [];
  private readonly minions: Unit[] = [];
  private readonly golem: Unit;
  private readonly creeps: Unit[] = [];
  private readonly parkSpot = new Map<string, { x: number; y: number; f: number }>();

  private holding = true;
  private pending: (() => void) | null = null;
  private acc = 0;
  private rate = 1;
  private readonly track: Vec2 = { x: 0, y: 0 };
  private trackFresh = true;
  private focusId = "";
  private readonly camPos = new THREE.Vector3(0, 26, 34);
  private readonly camLook = new THREE.Vector3(0, 2, 0);
  private camFov = 52;
  private camMode: "cinematic" | "follow" = "cinematic";
  private musicLevel: 0 | 1 | 2 | 3 = 0;
  private readonly view: View;

  constructor(view: View, lib: ModelLibrary) {
    this.view = view;
    const w = createWorld(SEED);
    this.world = w;
    w.nextCoinAt = Number.MAX_SAFE_INTEGER;
    w.nextDeliveryAt = Number.MAX_SAFE_INTEGER;
    w.killGoal = Number.MAX_SAFE_INTEGER;
    w.matchTime = Number.MAX_SAFE_INTEGER;

    for (const camp of CAMPS) {
      w.campRespawnAt[camp.id] = CAMP_NEVER;
    }

    this.worldView = new WorldView(view.scene, lib);
    this.worldView.localId = "";
    this.worldView.setupBoss();
    this.environment = new Environment(view.scene, lib);
    this.environment.setup();
    view.refreshShadows();
    this.fx = new Fx(view.scene, view);
    this.worldView.fx = this.fx;

    this.knight = this.addHero("knight", 0);
    this.ranger = this.addHero("ranger", 1);
    this.mage = this.addHero("mage", 2);
    this.rogue = this.addHero("rogue", 3);
    this.bk = this.addHero("blackknight", 4);
    this.witch = this.addHero("witch", 5);
    this.heroes = [this.knight, this.ranger, this.mage, this.rogue, this.bk, this.witch];

    for (let i = 0; i < 4; i += 1) {
      this.warriors.push(this.addCreep("skwarrior", WINGS.x + i * 2, WINGS.y));
      this.minions.push(this.addCreep("skminion", WINGS.x + i * 2, WINGS.y + 2.4));
    }

    this.golem = this.addCreep("frostgolem", WINGS.x, WINGS.y - 5);
    this.parkAll();

    w.fx.length = 0;
    this.worldView.sync(w, 0);

    for (let i = 0; i < 30; i += 1) {
      this.fx.update(w, 0.1);
      this.worldView.sync(w, 0.1);
    }
  }

  private addHero(champId: string, slot: number) {
    const u = spawnHero(this.world, {
      champId,
      id: `star-${champId}`,
      isBot: false,
      name: CHAMP_BY_ID[champId]?.name ?? champId,
      ownerId: `star-${champId}`,
      slot,
      team: `star-${champId}`,
    });

    grantXp(this.world, u, 1e6);

    return u;
  }

  private addCreep(type: string, x: number, y: number) {
    spawnCreep(this.world, type, x, y, { id: "troupe", x, y });
    const u = this.world.units.get(`c${this.world.seq}`);

    if (!u) {
      throw new Error("unreachable: spawnCreep always inserts a unit");
    }

    this.parkSpot.set(u.id, { f: Math.atan2(-y, -x), x, y });
    this.creeps.push(u);

    return u;
  }

  private place(u: Unit, x: number, y: number, facing: number) {
    u.alive = true;
    u.hp = u.maxHp;
    u.respawnAt = 0;
    u.statuses = [];
    u.pendingAttack = null;
    u.queuedCast = null;
    u.kbx = 0;
    u.kby = 0;
    u.kbUntil = 0;
    u.dashUntil = 0;
    u.dashVx = 0;
    u.dashVy = 0;
    u.jumpUntil = 0;
    u.empowerNext = 0;
    u.ambush = false;
    u.steerVx = 0;
    u.steerVy = 0;
    u.vx = 0;
    u.vy = 0;
    u.moveX = 0;
    u.moveY = 0;
    u.attackHeld = false;
    u.x = x;
    u.y = y;
    u.facing = facing;
    u.aimX = Math.cos(facing);
    u.aimY = Math.sin(facing);
    u.isBot = false;
    u.swingCount = 0;
    u.lastAttackAt = this.world.now - 9999;

    for (const key of ALL_ABILITY_KEYS) {
      u.abilities[key].readyAt = 0;
    }

    if (u.kind === "creep") {
      u.homeX = x;
      u.homeY = y;
    }
  }

  private parkAll() {
    for (const h of this.heroes) {
      const sp = SPAWNS[h.slot % SPAWNS.length];

      if (sp) {
        this.place(h, sp.x, sp.y, sp.facing);
      }
    }

    for (const c of this.creeps) {
      const p = this.parkSpot.get(c.id);

      if (p) {
        this.place(c, p.x, p.y, p.f);
      }
    }
  }

  private restage() {
    const w = this.world;
    w.projectiles.clear();
    w.grounds = [];
    w.strikes = [];
    w.coins = [];
    w.deliveries = [];
    w.fx.length = 0;
    this.fx.resetMatch();
    HERO_SHOWN.value = 0;

    for (const u of w.units.values()) {
      if (u.kind === "prop" && !u.alive) {
        u.alive = true;
        u.hp = u.maxHp;
        u.respawnAt = 0;
        u.statuses = [];
      }
    }

    this.parkAll();
  }

  private pinDeadTroupe() {
    for (const c of this.creeps) {
      if (!c.alive && c.respawnAt < FAR_RESPAWN) {
        c.respawnAt = FAR_RESPAWN;
      }
    }

    for (const h of this.heroes) {
      if (!h.alive && h.respawnAt < FAR_RESPAWN) {
        h.respawnAt = FAR_RESPAWN;
      }
    }
  }

  private focus(u: Unit) {
    this.focusId = u.id;
    this.fx.localId = u.id;
    this.fx.localOwnerId = u.ownerId;
  }

  private music(level: 0 | 1 | 2 | 3) {
    this.musicLevel = level;
    this.fx.audio.music?.setIntensity(level);
  }

  private expose(stops: number) {
    this.view.renderer.toneMappingExposure = stops;
  }

  private cast(u: Unit, key: AbilityKey, px: number, py: number) {
    u.abilities[key].readyAt = 0;
    const d = norm(px - u.x, py - u.y);
    castAbility(this.world, u, key, { dir: d, point: { x: px, y: py } });
  }

  private throwCoin(tx: number, ty: number, gold: number) {
    const w = this.world;
    w.coins.push({
      expireAt: w.now + 600_000,
      fromX: BOSS_POS.x,
      fromY: BOSS_POS.y,
      gold,
      id: nextId(w, "coin"),
      landAt: w.now + COIN_FLIGHT_MS,
      x: tx,
      y: ty,
    });
    w.fx.push({ t: "coinThrow", tx, ty, x: BOSS_POS.x, y: BOSS_POS.y });
  }

  private burnFx(ms: number) {
    const dt = 1 / 60;

    for (let i = Math.round(ms / 1000 / dt); i > 0; i -= 1) {
      this.fx.update(this.world, dt);
      this.fx.drawNumbers();
      this.worldView.sync(this.world, dt * this.fx.scaleNow());
    }
  }

  private settle() {
    this.worldView.sync(this.world, 0);
    this.worldView.standDown();

    for (let i = 0; i < 24; i += 1) {
      this.worldView.sync(this.world, 1 / 60);
    }
  }

  private preRoll(n: number) {
    for (let i = 0; i < n; i += 1) {
      step(this.world);
      this.pinDeadTroupe();
    }
  }

  private setCam(px: number, ph: number, py: number, lx: number, lh: number, ly: number, fov = 52) {
    this.camPos.set(px, ph, py);
    this.camLook.set(lx, lh, ly);
    this.camFov = fov;
  }

  private scene(spec: SceneSpec) {
    const out: TrailerScene = {
      duration: spec.duration,
      id: spec.id,
      run: (t) => {
        this.holding = false;
        this.pending = spec.run ? () => spec.run?.(t) : null;
      },
      setup: () => {
        this.holding = true;
        this.pending = null;
        this.camMode = "cinematic";
        this.expose(1);
        spec.setup();

        if (spec.burn !== undefined) {
          this.burnFx(spec.burn);
        }

        this.fx.update(this.world, 0);
        this.worldView.sync(this.world, 0);
      },
    };

    if (spec.teardown) {
      out.teardown = spec.teardown;
    }

    return out;
  }

  start() {
    const timer = new THREE.Timer();
    this.view.renderer.setAnimationLoop((t) => {
      timer.update(t);
      const frameDt = Math.min(timer.getDelta(), 1 / 30) * this.rate;

      if (this.holding) {
        this.acc = 0;
      } else {
        this.acc += frameDt;
        let n = 0;

        while (this.acc >= SIM_DT && n < 5) {
          step(this.world);
          this.pinDeadTroupe();
          this.acc -= SIM_DT;
          n += 1;
        }
      }

      const { pending } = this;
      this.pending = null;
      pending?.();
      this.fx.update(this.world, frameDt);
      this.fx.feed.length = 0;
      this.fx.toasts.length = 0;
      this.fx.localHits.length = 0;
      const rdt = frameDt * this.fx.scaleNow();
      this.worldView.sync(this.world, rdt);
      const focus = this.world.units.get(this.focusId);

      if (focus && this.camMode === "follow") {
        this.environment.setLocalPos(focus.x, focus.y);
      }

      this.environment.update(this.world.gameTime, this.view.camera);
      this.view.tickAura(this.world.gameTime);

      if (this.camMode === "follow" && focus) {
        this.view.follow(
          focus.x,
          focus.y,
          focus.aimX,
          focus.aimY,
          0,
          rdt,
          terrainHeight(focus.x, focus.y),
        );
      } else {
        this.view.cinematic(this.camPos, this.camLook, rdt, this.camFov);
      }

      this.view.camera.updateMatrixWorld();
      this.fx.drawNumbers();
      this.view.render();
    });

    runTrailer({
      onGesture: () => {
        this.fx.audio.setMutedEphemeral(false);
        this.fx.audio.music?.setIntensity(this.musicLevel);
      },
      cutMs: 0,
      scenes: this.shots(),
    });
  }

  private frame(at: Vec2, { az, dist, up, look = 1.2, fov = 46, lead = 0 }: Lens) {
    const ground = terrainHeight(at.x, at.y);
    const side = az + Math.PI / 2;
    this.camPos.set(at.x + Math.cos(az) * dist, ground + up, at.y + Math.sin(az) * dist);
    this.camLook.set(at.x + Math.cos(side) * lead, ground + look, at.y + Math.sin(side) * lead);
    this.camFov = fov;
  }

  private middle(units: Unit[]) {
    let x = 0;
    let y = 0;

    for (const u of units) {
      x += u.x / units.length;
      y += u.y / units.length;
    }

    if (this.trackFresh) {
      this.trackFresh = false;
      this.track.x = x;
      this.track.y = y;
    } else {
      this.track.x += (x - this.track.x) * TRACK_EASE;
      this.track.y += (y - this.track.y) * TRACK_EASE;
    }

    return this.track;
  }

  private confetti(x: number, y: number) {
    for (const color of [0xff_d2_4a, 0x6b_ff_8e, 0x9f_d0_ff]) {
      this.fx.fountain(x, y, 16, color);
    }
  }

  private shot(spec: ShotSpec) {
    const cues = new Cues();

    return this.scene({
      duration: spec.duration,
      id: spec.id,
      run: (t) => {
        for (const [i, [at, act]] of (spec.cues ?? []).entries()) {
          cues.at(t >= at, `${i}`, act);
        }

        this.rate = spec.rate?.(t) ?? 1;
        spec.run?.(t);
        spec.film(clamp01(t / spec.duration), t);
      },
      setup: () => {
        cues.reset();
        this.restage();
        this.rate = 1;
        this.trackFresh = true;
        this.worldView.victorId = "";
        this.focus(spec.star);
        this.music(spec.heat ?? 3);

        for (const [u, x, y, tx, ty, hp] of spec.marks) {
          this.place(u, x, y, Math.atan2(ty - y, tx - x));
          u.hp = hp ?? u.maxHp;
        }

        this.settle();
        spec.start?.();
        this.preRoll(spec.preRoll ?? 6);
        spec.film(0, 0);
      },
    });
  }

  private shots() {
    const { knight, ranger, mage, rogue, bk, witch, golem } = this;
    const [w0, w1, w2] = four(this.warriors);
    const [m0, m1, m2] = four(this.minions);

    return [
      this.shot({
        cues: [
          [
            60,
            () => {
              this.cast(knight, "JUMP", bk.x, bk.y);
            },
          ],
          [
            640,
            () => {
              this.cast(bk, "Q", knight.x, knight.y);
            },
          ],
          [
            900,
            () => {
              this.cast(knight, "Q", bk.x, bk.y);
            },
          ],
        ],
        duration: 1300,
        film: (k) => {
          this.frame(this.middle([knight, bk]), { az: lerp(2.05, 2.45, k), dist: 6.4, up: 2.2 });
        },
        id: "clash",
        marks: [
          [knight, 0.4, 21.6, 0, 16],
          [bk, -0.2, 16.6, 0, 22],
        ],
        run: () => {
          aimAt(bk, knight, 0, 0, false);
        },
        star: knight,
      }),
      this.shot({
        duration: 1150,
        film: (k) => {
          const y = lerp(33.6, 29.6, easeInOut(k));
          this.setCam(lerp(3.4, 1.2, k), lerp(2.6, 3.6, k), y, 0, lerp(3.4, 5.2, k), 0, 50);
        },
        id: "rally",
        marks: [
          [knight, 0.4, 24.6, 0, 0],
          [bk, -2.2, 25.8, 0, 0],
          [ranger, 2.6, 26, 0, 0],
          [rogue, -0.6, 22.2, 0, 0],
          [witch, -1, 28, 0, 0],
          [mage, 1.6, 28.4, 0, 0],
        ],
        run: () => {
          for (const h of this.heroes) {
            const d = norm(-h.x * 0.15, -20);
            setHeroInput(h, d.x, d.y, d.x, d.y, false);
          }
        },
        star: knight,
      }),
      this.shot({
        cues: [
          [
            1180,
            () => {
              this.cast(knight, "DASH", ranger.x, ranger.y);
            },
          ],
          [
            1560,
            () => {
              this.cast(knight, "Q", ranger.x, ranger.y);
            },
          ],
        ],
        duration: 2300,
        film: (k) => {
          this.frame({ x: 17.2, y: 19.6 }, { az: lerp(-2.45, -2.95, k), dist: 7.4, up: 2.6 });
        },
        id: "pinned",
        marks: [
          [knight, 16.6, 16.7, 17.2, 24],
          [ranger, 17.3, 24.2, 16.8, 17, 420],
        ],
        run: (t) => {
          aimAt(ranger, { x: 16.9, y: 17 }, 0, 0, t < 1300);

          if (t < 1100) {
            aimAt(knight, ranger, 0, 0, false);
          }
        },
        star: knight,
      }),
      this.shot({
        cues: [
          [
            40,
            () => {
              this.cast(mage, "DASH", 18.4, 31);
            },
          ],
          [
            240,
            () => {
              this.cast(mage, "W", 18.6, 30.6);
            },
          ],
          [
            820,
            () => {
              this.cast(mage, "Q", w0.x, w0.y);
            },
          ],
        ],
        duration: 1250,
        film: (k) => {
          this.frame({ x: 18.4, y: 30.6 }, { az: lerp(-0.9, -1.45, k), dist: 7.6, up: 3.4 });
        },
        id: "nova",
        marks: [
          [mage, 12.6, 34, 18, 31],
          [w0, 20.6, 29.6, 18, 31, 260],
          [w1, 16.4, 28.8, 18, 31, 260],
          [m0, 20.4, 32.4, 18, 31, 90],
          [m1, 17, 33, 18, 31, 90],
        ],
        star: mage,
      }),
      this.shot({
        cues: [
          [
            620,
            () => {
              this.cast(witch, "R", 27.6, 17);
            },
          ],
        ],
        duration: 2000,
        film: (k) => {
          this.frame(
            { x: 25.2, y: 17.2 },
            { az: lerp(1.15, 0.75, k), dist: 9, look: 1.4, up: 4.8 },
          );
        },
        id: "over-the-hedge",
        marks: [
          [witch, 21.4, 17.8, 27, 17],
          [knight, 27.4, 15.2, 22, 17],
          [bk, 27, 17.4, 22, 17],
          [ranger, 28.2, 19, 22, 17],
        ],
        run: (t) => {
          aimAt(witch, bk, 0, 0, t < 560);

          for (const u of [knight, bk, ranger]) {
            aimAt(u, witch, 0, 0, false);
          }
        },
        star: witch,
      }),
      this.shot({
        cues: [
          [
            0,
            () => {
              this.cast(rogue, "E", rogue.x, rogue.y);
            },
          ],
          [
            960,
            () => {
              this.cast(rogue, "R", mage.x, mage.y);
            },
          ],
          [
            1000,
            () => {
              breakStealth(rogue);
            },
          ],
        ],
        duration: 1700,
        film: (k) => {
          this.frame({ x: 2.8, y: 9.8 }, { az: lerp(1.95, 1.45, k), dist: 7, up: 2.2 });
        },
        id: "flank",
        marks: [
          [rogue, -2.6, 11.4, 3, 10],
          [mage, 2.4, 10, 5, 8.4, 160],
          [knight, 6.7, 6.8, 2, 10],
        ],
        rate: (t) => (t > 1040 && t < 1340 ? 0.35 : 1),
        run: () => {
          const d = norm(mage.x - rogue.x, mage.y - rogue.y);
          setHeroInput(rogue, d.x * 0.6, d.y * 0.6, d.x, d.y, false);
          aimAt(mage, knight, 0, 0, true);
        },
        star: rogue,
      }),
      this.shot({
        cues: [
          [
            60,
            () => {
              this.cast(knight, "R", knight.x, knight.y);
            },
          ],
        ],
        duration: 1500,
        film: (k) => {
          this.frame({ x: -22, y: 34 }, { az: lerp(0.9, 1.6, k), dist: 8.4, look: 1, up: 4 });
        },
        id: "whirlwind",
        marks: [
          [knight, -20.4, 35.4, -22, 34],
          [w0, -22.4, 32.4, -20, 35, 330],
          [w1, -24.2, 34.6, -20, 35, 330],
          [m0, -22.6, 36.4, -20, 35, 120],
          [m1, -20.6, 32.6, -20, 35, 120],
          [m2, -24.6, 32.4, -20, 35, 220],
        ],
        run: (t) => {
          const a = t * 0.004 + 3.4;
          setHeroInput(knight, Math.cos(a), Math.sin(a), Math.cos(a), Math.sin(a), false);
        },
        star: knight,
      }),
      this.shot({
        duration: 1850,
        film: () => {
          this.camMode = "follow";
        },
        id: "players-eye",
        marks: [
          [ranger, 6.9, 9.5, 4.9, 8.4],
          [mage, 0.2, 6.9, 6, 9, 320],
          [witch, -0.8, 10.4, 6, 9, 170],
        ],
        run: (t) => {
          const foe = nearestAlive([mage, witch], ranger);

          for (const u of [mage, witch]) {
            aimAt(u, ranger, 0, 0, true);
          }

          if (foe) {
            aimAt(ranger, foe, t > 200 ? -0.3 : 0, t > 200 && t < 700 ? 1 : 0, t > 300);
          }
        },
        cues: [
          [
            480,
            () => {
              this.cast(ranger, "Q", witch.x, witch.y);
            },
          ],
          [
            1250,
            () => {
              this.cast(ranger, "JUMP", ranger.x, ranger.y);
            },
          ],
        ],
        preRoll: 30,
        star: ranger,
      }),
      this.shot({
        duration: 1900,
        film: (k) => {
          this.frame(golem, { az: lerp(-2.5, -2.1, k), dist: 10.4, fov: 48, look: 2.4, up: 2 });
        },
        id: "golem",
        marks: [
          [golem, 27, 42, 22, 38, 2600],
          [bk, 23.8, 39.6, 27, 42],
          [knight, 25.8, 37.6, 27, 42],
          [mage, 31.4, 38.4, 27, 42],
        ],
        cues: [
          [
            150,
            () => {
              this.cast(knight, "W", golem.x, golem.y);
            },
          ],
          [
            420,
            () => {
              this.cast(mage, "Q", golem.x, golem.y);
            },
          ],
          [
            900,
            () => {
              this.cast(bk, "W", golem.x, golem.y);
            },
          ],
          [
            1300,
            () => {
              this.cast(knight, "JUMP", golem.x, golem.y);
            },
          ],
        ],
        run: () => {
          for (const u of [bk, knight, mage]) {
            aimAt(u, golem, 0, 0, true);
          }
        },
        star: knight,
      }),
      this.shot({
        cues: [
          [
            40,
            () => {
              this.cast(ranger, "JUMP", ranger.x, ranger.y);
            },
          ],
        ],
        duration: 1000,
        film: (k) => {
          this.frame({ x: 17, y: -7 }, { az: lerp(1.35, 1.05, k), dist: 7.4, look: 2.4, up: 1.7 });
        },
        id: "tempest",
        marks: [
          [ranger, 17, -7, 19, -3],
          [m0, 13, -6.4, 17, -7, 60],
          [m1, 14.6, -9.2, 17, -7, 60],
          [m2, 18.4, -9.4, 17, -7, 60],
          [w0, 20.8, -7.8, 17, -7, 90],
        ],
        rate: (t) => (t > 330 && t < 620 ? 0.5 : 1),
        star: ranger,
      }),
      this.shot({
        cues: [
          [
            350,
            () => {
              this.cast(mage, "Q", ranger.x, ranger.y);
            },
          ],
          [
            700,
            () => {
              this.cast(ranger, "R", 9, 13.6);
            },
          ],
        ],
        duration: 2000,
        film: (k) => {
          this.frame({ x: 8.8, y: 11.4 }, { az: lerp(0.75, 0.4, k), dist: 9, look: 1.7, up: 2.6 });
        },
        id: "high-ground",
        marks: [
          [ranger, 7.6, 9.1, 9, 13],
          [mage, 5.6, 13.4, 7.6, 9],
          [knight, 8.2, 13.2, 7.6, 9, 500],
          [rogue, 9.7, 11.9, 7.6, 9, 300],
        ],
        run: () => {
          aimAt(mage, ranger, 0, 0, true);
          aimAt(ranger, rogue, 0, 0, true);
          aimAt(knight, ranger, 0.1, -0.1, false);
          aimAt(rogue, ranger, 0.2, -0.2, false);
        },
        star: ranger,
      }),
      this.shot({
        cues: [
          [
            0,
            () => {
              this.throwCoin(1, 25, 300);
            },
          ],
          [
            560,
            () => {
              this.cast(rogue, "DASH", 1, 25);
            },
          ],
        ],
        duration: 1450,
        film: (k) => {
          const e = easeInOut(k * 1.3);
          this.setCam(
            lerp(1.4, 2.6, e),
            lerp(4.6, 2.9, e),
            lerp(33.5, 30.6, e),
            lerp(0, 1, e),
            lerp(3, 1, e),
            lerp(18, 24.6, e),
            48,
          );
        },
        id: "coin",
        marks: [
          [rogue, 6.4, 26.6, 1, 25],
          [bk, -3.6, 24.6, 1, 25],
        ],
        run: () => {
          const goal = { x: 1, y: 25 };

          for (const u of [rogue, bk]) {
            const far = Math.hypot(goal.x - u.x, goal.y - u.y) > 0.8;
            const d = norm(goal.x - u.x, goal.y - u.y);
            setHeroInput(u, far ? d.x : 0, far ? d.y : 0, d.x, d.y, false);
          }
        },
        star: rogue,
      }),
      this.shot({
        cues: [
          [
            40,
            () => {
              this.cast(mage, "JUMP", mage.x, mage.y);
            },
          ],
        ],
        duration: 1050,
        film: (k) => {
          this.frame({ x: 40, y: 1 }, { az: lerp(3.1, 2.6, k), dist: 9.2, look: 1.7, up: 4.2 });
        },
        id: "ember",
        marks: [
          [mage, 40, 1, 38, 4],
          [w0, 36.6, -0.4, 40, 1, 90],
          [w1, 43.4, 2.2, 40, 1, 90],
          [w2, 41.8, -2.4, 40, 1, 90],
          [m0, 38.2, -2.6, 40, 1, 60],
          [m1, 43, -0.6, 40, 1, 60],
        ],
        rate: (t) => (t > 380 && t < 640 ? 0.5 : 1),
        star: mage,
      }),
      this.shot({
        cues: [
          [
            80,
            () => {
              this.cast(bk, "R", bk.x, bk.y);
            },
          ],
        ],
        duration: 1250,
        film: (k) => {
          this.frame({ x: 8, y: 8 }, { az: lerp(0.3, 0.75, k), dist: 7.4, look: 1.4, up: 2.4 });
        },
        id: "oblivion",
        marks: [
          [bk, 8, 8, 11, 9],
          [rogue, 7, 4.9, 8, 8, 500],
          [witch, 5.6, 9.4, 8, 8],
          [ranger, 5, 6.2, 8, 8],
          [mage, 10.4, 5.8, 8, 8],
        ],
        star: bk,
      }),
      this.shot({
        cues: [
          [
            60,
            () => {
              this.cast(knight, "Q", bk.x, bk.y);
            },
          ],
          [
            240,
            () => {
              this.cast(ranger, "Q", mage.x, mage.y);
            },
          ],
          [
            560,
            () => {
              this.cast(rogue, "R", witch.x, witch.y);
            },
          ],
          [
            900,
            () => {
              this.cast(witch, "E", rogue.x, rogue.y);
            },
          ],
        ],
        duration: 1600,
        film: (k) => {
          this.setCam(lerp(2.4, -1.8, k), lerp(4.8, 4.2, k), 18.6, lerp(0.5, -0.2, k), 3.5, 8, 50);
        },
        id: "brawl",
        marks: [
          [knight, -1.3, 11.2, 1.4, 11, 3600],
          [bk, 1.4, 11, -1.3, 11.2, 3600],
          [witch, -4.4, 10, 0, 11, 3600],
          [rogue, -6.6, 9.6, -4.4, 10, 3600],
          [ranger, 4.2, 10.4, 6.6, 9.4, 3600],
          [mage, 6.8, 9.4, 4.2, 10.4, 3600],
        ],
        preRoll: 22,
        run: () => {
          for (const [a, b] of [
            [knight, bk],
            [witch, rogue],
            [ranger, mage],
          ] as const) {
            aimAt(a, b, 0, 0, true);
            aimAt(b, a, 0, 0, true);
          }
        },
        star: knight,
        start: () => {
          this.cast(bk, "Q", knight.x, knight.y);
        },
      }),
      this.shot({
        cues: [
          [
            0,
            () => {
              this.cast(mage, "R", -2.2, 9.4);
            },
          ],
          [
            1150,
            () => {
              this.cast(knight, "JUMP", mage.x, mage.y);
            },
          ],
        ],
        duration: 1900,
        film: (k) => {
          this.frame(
            { x: -3, y: 8.8 },
            {
              az: lerp(1.9, 1.45, k),
              dist: lerp(10.6, 9.6, k),
              fov: 54,
              look: 2.8,
              up: 2.4,
            },
          );
        },
        id: "meteor",
        marks: [
          [mage, -10.4, 7.6, -2, 9],
          [bk, -2.6, 8.6, -8, 7, 260],
          [witch, -1.8, 10.6, -8, 7, 200],
          [ranger, -1.2, 7.4, -8, 7, 240],
          [knight, -7.6, 4.2, -9, 8],
        ],
        star: mage,
      }),
      this.shot({
        cues: [
          [
            60,
            () => {
              this.cast(bk, "Q", knight.x, knight.y);
            },
          ],
          [
            560,
            () => {
              this.cast(knight, "JUMP", bk.x, bk.y);
            },
          ],
        ],
        duration: 1900,
        film: (k) => {
          this.frame(this.middle([knight, bk]), { az: lerp(-0.25, 0.1, k), dist: 6.6, up: 1.5 });
        },
        id: "last-blow",
        marks: [
          [knight, 5, 10, 9, 7],
          [bk, 8.8, 7.2, 5, 10, 90],
        ],
        rate: (t) => (t > 640 && t < 980 ? 0.4 : 1),
        run: () => {
          aimAt(knight, bk, 0, 0, false);
          aimAt(bk, knight, 0, 0, false);
        },
        star: knight,
      }),
      this.shot({
        cues: [
          [
            0,
            () => {
              this.confetti(-4.1, 5.2);
              this.confetti(4.1, 5.2);
            },
          ],
          [
            900,
            () => {
              this.confetti(-1.5, 6);
              this.confetti(1.5, 6);
            },
          ],
        ],
        duration: 2300,
        film: (k) => {
          const e = easeInOut(k);
          this.setCam(
            lerp(1.2, -0.4, e),
            lerp(4.4, 5, e),
            lerp(17.8, 20.6, e),
            0,
            lerp(5.4, 6.4, e),
            6,
            54,
          );
        },
        heat: 1,
        id: "crown",
        marks: [
          [knight, 0, 11, 0.6, 16],
          [witch, -1.9, 10.2, -0.8, 16],
          [ranger, 1.9, 10.2, 1.2, 16],
          [rogue, -3.7, 10.6, -2, 16],
          [mage, 3.7, 10.6, 2.2, 16],
          [bk, -5.4, 10.2, -3, 16],
        ],
        run: () => {
          this.worldView.victorId = knight.id;
        },
        star: knight,
      }),
    ];
  }
}

/** Boot trailer mode: assets are already loaded by main(); this owns the
 *  render loop and hands scene control to the shell. */
export const runBattleArenaTrailer = (view: View, lib: ModelLibrary) => {
  const director = new Director(view, lib);

  if (import.meta.env.DEV) {
    Object.assign(window, { __baTrailer: director });
  }

  director.start();
};
