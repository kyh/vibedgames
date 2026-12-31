import { runTrailer } from "@repo/embed/trailer";
import type { TrailerScene } from "@repo/embed/trailer";
import * as THREE from "three";
import { CHAMP_BY_ID } from "../data/champions.ts";
import { SIM_DT } from "../data/config.ts";
import { CAMPS, SPAWNS } from "../data/map.ts";
import { castAbility } from "../sim/abilities.ts";
import { grantXp } from "../sim/economy.ts";
import { terrainHeight } from "../data/terrain.ts";
import { clamp, lerp, norm } from "../sim/math.ts";
import type { Vec2 } from "../sim/math.ts";
import { ALL_ABILITY_KEYS } from "../sim/types.ts";
import type { AbilityKey, Unit, World } from "../sim/types.ts";
import { createWorld, setHeroInput, spawnCreep, spawnHero, step } from "../sim/world.ts";
import { Environment } from "../render/environment.ts";
import { HERO_SHOWN } from "../render/forest/clay.ts";
import { Fx } from "../render/fx.ts";
import type { ModelLibrary } from "../render/models.ts";
import type { View } from "../render/view.ts";
import { WorldView } from "../render/world-view.ts";
import { Cues } from "./cues.ts";

const SEED = 0xba_77_1e;
const FAR_RESPAWN = 1e15;
const CAMP_NEVER = 1e8;

const WINGS = { x: -30, y: -42 };

const clamp01 = (t: number) => clamp(t, 0, 1);

const aimAt = (u: Unit, at: { x: number; y: number }, mx = 0, my = 0, attack = false) => {
  const d = norm(at.x - u.x, at.y - u.y);
  setHeroInput(u, mx, my, d.x, d.y, attack);
};

interface SceneSpec {
  id: string;
  duration: number;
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
}

const TRACK_EASE = 0.08;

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
  private readonly brute: Unit;
  private readonly guard: Unit;
  private readonly minion: Unit;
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

    this.brute = this.addCreep("skwarrior", WINGS.x, WINGS.y);
    this.guard = this.addCreep("skwarrior", WINGS.x + 2, WINGS.y);
    this.minion = this.addCreep("skminion", WINGS.x, WINGS.y + 2.4);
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

  private frame(at: Vec2, { az, dist, up, look = 1.2, fov = 46 }: Lens) {
    const ground = terrainHeight(at.x, at.y);
    this.camPos.set(at.x + Math.cos(az) * dist, ground + up, at.y + Math.sin(az) * dist);
    this.camLook.set(at.x, ground + look, at.y);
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
        this.focus(spec.star);
        this.music(3);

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
    const { knight, ranger, mage, bk, witch, brute, guard, minion } = this;

    return [
      this.shot({
        cues: [
          [
            560,
            () => {
              this.cast(knight, "DASH", ranger.x, ranger.y);
            },
          ],
          [
            880,
            () => {
              this.cast(knight, "Q", ranger.x, ranger.y);
            },
          ],
        ],
        duration: 2250,
        film: (k) => {
          this.frame(
            { x: 17.4, y: lerp(20.4, 20.9, k) },
            { az: lerp(-2.7, -2.86, k), dist: 8.4, up: 3.6 },
          );
        },
        id: "cover",
        marks: [
          [knight, 16.6, 16.7, 17.2, 24],
          [ranger, 17.2, 24.2, 16.8, 17, 215],
        ],
        preRoll: 26,
        start: () => {
          aimAt(ranger, { x: 16.9, y: 17 }, 0, 0, true);
        },
        run: (t) => {
          aimAt(ranger, t < 700 ? { x: 16.9, y: 17 } : knight, 0, 0, true);
          aimAt(knight, ranger, 0, 0, t > 1240 && ranger.alive);
        },
        star: knight,
      }),
      this.shot({
        cues: [
          [
            420,
            () => {
              this.cast(mage, "W", mage.x, mage.y);
            },
          ],
          [
            1040,
            () => {
              this.cast(mage, "JUMP", mage.x, mage.y);
            },
          ],
        ],
        duration: 2200,
        film: (k) => {
          this.frame({ x: 23, y: 40 }, { az: lerp(-1.4, -1.85, k), dist: 9.6, look: 1.9, up: 4 });
        },
        id: "camp",
        marks: [
          [mage, 23, 39.6, 24.6, 44.6],
          [brute, 25.4, 47, 23, 39.6, 200],
          [guard, 29.2, 38.8, 23, 39.6, 320],
          [minion, 16.8, 40.6, 23, 39.6, 320],
        ],
        preRoll: 12,
        rate: (t) => (t > 1380 && t < 1600 ? 0.5 : 1),
        run: (t) => {
          if (t < 1020) {
            aimAt(mage, t < 400 ? brute : guard, 0, 0, false);
          }
        },
        star: mage,
        start: () => {
          this.cast(mage, "Q", brute.x, brute.y);
        },
      }),
      this.shot({
        cues: [
          [
            300,
            () => {
              this.cast(ranger, "Q", witch.x, witch.y);
            },
          ],
          [
            100,
            () => {
              this.cast(mage, "R", -1.7, 9.6);
            },
          ],
        ],
        duration: 2300,
        film: (k) => {
          this.frame(
            { x: -3, y: 8.8 },
            { az: lerp(2, 1.45, k), dist: lerp(10.4, 9.4, k), fov: 50, look: 1.6, up: 3.9 },
          );
        },
        id: "meteor",
        marks: [
          [mage, -8.6, 8.4, -2, 9],
          [bk, 0.7, 10, -1.7, 9.2, 600],
          [witch, -1.7, 9.2, 0.7, 10, 1000],
          [ranger, -5, 10.8, -1.7, 9.2, 520],
        ],
        preRoll: 6,
        run: (t) => {
          for (const [u, foe] of [
            [bk, witch],
            [witch, bk],
            [ranger, witch],
          ] as const) {
            if (t > 840) {
              const d = norm(u.x + 1.7, u.y - 9.6);
              setHeroInput(u, d.x, d.y, d.x, d.y, false);
            } else {
              aimAt(u, foe, 0, 0, true);
            }
          }
        },
        star: mage,
        start: () => {
          this.cast(bk, "Q", witch.x, witch.y);
        },
      }),
      this.shot({
        cues: [
          [
            620,
            () => {
              const d = norm(knight.x - bk.x, knight.y - bk.y);
              this.cast(knight, "DASH", knight.x + d.x * 5, knight.y + d.y * 5);
            },
          ],
          [
            1080,
            () => {
              this.cast(bk, "Q", knight.x, knight.y);
            },
          ],
          [
            1520,
            () => {
              this.cast(knight, "JUMP", bk.x, bk.y);
            },
          ],
        ],
        duration: 3200,
        film: (k) => {
          this.frame(this.middle([knight, bk]), { az: lerp(0.35, 0.8, k), dist: 7.8, up: 2.6 });
        },
        id: "duel",
        marks: [
          [knight, 7, 8.5, 9.1, 7],
          [bk, 9.1, 7, 7, 8.5, 130],
        ],
        preRoll: 6,
        rate: (t) => (t > 1600 && t < 1940 ? 0.4 : 1),
        run: (t) => {
          if (t < 600 || t > 960) {
            aimAt(knight, bk, 0, 0, t < 420);
          }

          const d = norm(knight.x - bk.x, knight.y - bk.y);
          const chases = t > 760 && t < 940 ? 0.8 : 0;
          aimAt(bk, knight, d.x * chases, d.y * chases, false);
        },
        star: knight,
        start: () => {
          this.cast(bk, "Q", knight.x, knight.y);
        },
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
