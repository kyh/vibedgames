import { createAnimationLab } from "@vibedgames/animation-lab";
import { Scene } from "phaser";

import { CREEPS, SIM_DT, enemyOf } from "../data/config.ts";
import type { CreepKind, Team } from "../data/config.ts";
import { DEFAULT_HERO, HERO_BY_ID, HEROES } from "../data/heroes.ts";
import type { AbilityKey, HeroDef, HeroStats } from "../data/heroes.ts";
import { NEUTRAL_CAMPS } from "../data/map.ts";
import { castAbility } from "../sim/abilities.ts";
import { dealDamage } from "../sim/combat.ts";
import { dist } from "../sim/math.ts";
import { N_BOSS, N_LARGE, N_SMALL, baseUnit, issueOrder, spawnHero, step } from "../sim/world.ts";
import type { Unit, World } from "../sim/types.ts";
import { nextId } from "../sim/types.ts";

import { WorldView } from "../render/view.ts";
import { buildGalleryNav } from "./gallery-nav.ts";

const STAGE = { x: 960, y: 1536 };
const DUMMY_DX = 280;
const ABILITY_KEYS: AbilityKey[] = ["Q", "W", "E", "R"];

type Entry =
  | { type: "hero"; id: string; label: string }
  | { type: "creep"; ckind: CreepKind; label: string }
  | { type: "neutral"; variant: "skull" | "gnoll" | "minotaur"; label: string };

const ENTRIES: Entry[] = [
  ...HEROES.map((h) => ({ id: h.id, label: h.name, type: "hero" }) satisfies Entry),
  { ckind: "melee", label: "Melee creep", type: "creep" },
  { ckind: "ranged", label: "Ranged creep", type: "creep" },
  { ckind: "siege", label: "Siege creep", type: "creep" },
  { label: "Skull (small camp)", type: "neutral", variant: "skull" },
  { label: "Gnoll (big camp)", type: "neutral", variant: "gnoll" },
  { label: "Minotaur (Grimhorn)", type: "neutral", variant: "minotaur" },
];

const showcaseWorld: () => World = () => ({
  campRespawnAt: Object.fromEntries(NEUTRAL_CAMPS.map((c) => [c.id, Number.POSITIVE_INFINITY])),
  fx: [],
  gameTime: 0,
  groundEffects: [],
  mines: new Map(),
  nextWaveAt: Number.POSITIVE_INFINITY,
  now: 0,
  phase: "playing",
  projectiles: new Map(),
  rngState: 99,
  seq: 0,
  units: new Map(),
  waveCount: 0,
  telegraphs: [],
  winner: null,
});

const stageStats = (e: Extract<Entry, { type: "creep" | "neutral" }>) => {
  if (e.type === "creep") {
    return CREEPS[e.ckind];
  }

  if (e.variant === "minotaur") {
    return N_BOSS;
  }

  if (e.variant === "gnoll") {
    return N_LARGE;
  }

  return N_SMALL;
};

const heroInfo = (def: HeroDef) => {
  const s = (k: keyof HeroStats) => Math.round(def.base[k]);

  const lines = [
    def.role,
    `HP ${s("hp")}   DMG ${s("damage")}`,
    `armor ${s("armor")}   range ${def.base.attackRange}   move ${s("moveSpeed")}`,
    "",
  ];

  for (const k of ABILITY_KEYS) {
    const a = def.abilities[k];
    lines.push(`[${k}] ${a.name}`, a.desc, "");
  }

  return lines.join("\n");
};

const resetDummy = (dummy: Unit) => {
  if (!dummy.alive) {
    dummy.alive = true;
    dummy.statuses = [];
    dummy.x = STAGE.x + DUMMY_DX;
    dummy.y = STAGE.y;
  }

  dummy.hp = dummy.maxHp;
  dummy.order = { type: "hold" };
};

const paceDir = (sub: Unit) => {
  if (sub.x > STAGE.x + 110) {
    return -1;
  }

  if (sub.x < STAGE.x - 110) {
    return 1;
  }

  return sub.facing;
};

export class ShowcaseScene extends Scene {
  private world = showcaseWorld();
  private view!: WorldView;
  private acc = 0;
  private index = 0;
  private faction: Team = "radiant";
  private subject: Unit | null = null;
  private dummy: Unit | null = null;
  private mode: "idle" | "walk" | "attack" = "idle";
  private busyUntil = 0;
  private deathAt = 0;
  private lab?: ReturnType<typeof createAnimationLab>;
  private elapsed = 0;
  private action = "idle";
  constructor() {
    super("Showcase");
  }

  create() {
    this.world = showcaseWorld();
    this.acc = 0;
    this.mode = "idle";
    this.busyUntil = 0;
    this.deathAt = 0;
    this.cameras.main.centerOn(STAGE.x + DUMMY_DX / 2, STAGE.y);
    this.cameras.main.setZoom(1.2);

    this.view = new WorldView(this);

    buildGalleryNav(this, "viewer");
    this.lab = createAnimationLab({
      title: "Eldermoor",
      onEscape: () => {
        this.scene.start("Menu");
      },
      canvas: this.view.canvas,
      hideOverlays: () => {
        this.view.hideLabels();
        this.cameras.main.setVisible(false);
      },
      afterRender: (draw) => {
        this.events.once("postupdate", draw);
      },
      controls: {
        "Switch faction": () => {
          this.faction = enemyOf(this.faction);
          this.run(this.index, this.action);
        },
      },
      info: () => this.describe(),
      characters: ENTRIES.map((e, index) => ({
        id: e.type === "hero" ? e.id : e.label,
        label: e.label,
        clips: () => {
          const actions = ["idle", "walk", "attack", "death"].map((id) => ({
            id,
            start: () => {
              this.run(index, id);
            },
          }));

          if (e.type !== "hero") {
            return actions;
          }

          const def = HERO_BY_ID[e.id] ?? DEFAULT_HERO;

          return [
            ...actions,
            ...ABILITY_KEYS.flatMap((key) =>
              def.abilities[key].targeting === "passive"
                ? []
                : [
                    {
                      id: key,
                      key,
                      label: def.abilities[key].name,
                      start: () => {
                        this.run(index, key);
                      },
                    },
                  ],
            ),
          ];
        },
      })),
    });
    this.events.once("shutdown", () => this.lab?.dispose());
    const veil = document.querySelector("#veil");

    if (veil) {
      veil.classList.add("hidden");
      setTimeout(() => {
        veil.remove();
      }, 400);
    }
  }

  private clearWorld() {
    this.world.units.clear();
    this.world.projectiles.clear();
    this.world.groundEffects = [];
    this.world.mines.clear();
    this.world.fx = [];
    this.view.clearUnitViews();
  }

  private makeCreep(e: Extract<Entry, { type: "creep" | "neutral" }>, team: Team, x: number) {
    const neutral = e.type === "neutral";
    const ckind: CreepKind = e.type === "creep" ? e.ckind : "melee";
    const boss = neutral && e.variant === "minotaur";
    const stat = stageStats(e);
    const u = baseUnit(nextId(this.world, "c"), "creep", team, x, STAGE.y, stat.radius);
    u.hp = stat.hp;
    u.maxHp = stat.hp;
    u.baseDamage = stat.damage;
    u.armor = stat.armor;
    u.attackRange = stat.attackRange;
    u.attackSpeedBase = stat.attackSpeed;
    u.projectileSpeed = stat.projectileSpeed;
    u.moveSpeedBase = stat.moveSpeed;
    u.neutral = neutral;
    u.creep = { boss, ckind, lane: "top", spawnWave: 0, waypoints: [], wpIdx: 0 };
    this.world.units.set(u.id, u);

    return u satisfies Unit;
  }

  private select(idx: number) {
    this.index = ((idx % ENTRIES.length) + ENTRIES.length) % ENTRIES.length;
    this.mode = "idle";
    this.busyUntil = 0;
    this.deathAt = 0;
    this.clearWorld();
    const e = ENTRIES[this.index];

    if (!e) {
      return;
    }

    this.dummy = spawnHero(this.world, "ironvow", enemyOf(this.faction), "dummy", false, 2);
    this.dummy.x = STAGE.x + DUMMY_DX;
    this.dummy.y = STAGE.y;
    this.dummy.order = { type: "hold" };

    if (e.type === "hero") {
      const sub = spawnHero(this.world, e.id, this.faction, "subject", false, 2);
      sub.x = STAGE.x;
      sub.y = STAGE.y;
      sub.facing = 1;
      sub.order = { type: "hold" };
      const sh = sub.hero;

      if (sh) {
        for (const k of ABILITY_KEYS) {
          sh.abilities[k].rank = k === "R" ? 3 : 4;
        }
      }

      this.subject = sub;
    } else {
      this.subject = this.makeCreep(e, this.faction, STAGE.x);
      this.subject.facing = 1;
      this.subject.order = { type: "hold" };
    }

    this.view.playerHeroId = this.subject.id;
    this.view.playerTeam = this.faction;
  }

  private run(index: number, id: string) {
    this.action = id;
    this.select(index);

    if (id === "idle") {
      this.demoIdle();
    }

    if (id === "walk") {
      this.demoWalk();
    }

    if (id === "attack") {
      this.demoAttack();
    }

    if (id === "death") {
      this.demoDeath();
    }

    const ability = ABILITY_KEYS.find((k) => k === id);

    if (ability) {
      this.demoCast(ability);
    }
  }

  private describe() {
    const e = ENTRIES[this.index];
    const u = this.subject;

    if (e?.type === "hero") {
      const def = HERO_BY_ID[e.id] ?? DEFAULT_HERO;

      return [this.faction, def.title, heroInfo(def)].join("\n");
    }

    return u
      ? [
          this.faction,
          e?.label,
          `HP ${Math.round(u.maxHp)}   DMG ${Math.round(u.baseDamage)}   ARMOR ${u.armor}`,
          `range ${u.attackRange}   move ${Math.round(u.moveSpeedBase)}`,
        ].join("\n")
      : "";
  }

  private demoIdle() {
    this.mode = "idle";
    this.busyUntil = 0;

    if (this.subject) {
      issueOrder(this.world, this.subject, { type: "hold" });
    }
  }
  private demoWalk() {
    this.mode = "walk";
  }
  private demoAttack() {
    this.mode = "attack";

    if (this.subject && this.dummy) {
      issueOrder(this.world, this.subject, { targetId: this.dummy.id, type: "attackUnit" });
    }
  }
  private demoDeath() {
    this.mode = "idle";

    if (this.subject) {
      dealDamage(this.world, null, this.subject, 1e9, "pure", {});
    }

    this.deathAt = this.elapsed + 2200;
  }
  private demoCast(key: AbilityKey) {
    const sub = this.subject;

    if (!sub?.hero || !this.dummy) {
      return;
    }

    const def = HERO_BY_ID[sub.hero.defId]?.abilities[key];

    if (!def || def.targeting === "passive") {
      return;
    }

    this.mode = "idle";
    this.busyUntil = this.elapsed + 1500;
    sub.hero.abilities[key].readyAt = 0;

    if (def.targeting === "unit") {
      const ally = def.effect === "brewkeeper:Q";

      if (!ally && dist(sub, this.dummy) > def.castRange) {
        sub.x = this.dummy.x - def.castRange;
      }

      castAbility(this.world, sub, { key, targetId: ally ? sub.id : this.dummy.id });
    } else if (def.targeting === "point") {
      castAbility(this.world, sub, { key, point: { x: this.dummy.x, y: this.dummy.y } });
    } else {
      castAbility(this.world, sub, { key });
    }
  }

  override update(_t: number, deltaMs: number) {
    const dt = this.lab?.tick(Math.min(0.05, deltaMs / 1000)) ?? 0;
    this.elapsed += dt * 1000;

    if (this.deathAt && this.elapsed >= this.deathAt) {
      this.deathAt = 0;
      this.select(this.index);

      return;
    }

    const { dummy } = this;

    if (dummy) {
      resetDummy(dummy);
    }

    const sub = this.subject;

    if (this.mode === "walk" && sub && sub.alive) {
      issueOrder(this.world, sub, { dx: paceDir(sub), dy: 0, type: "moveDir" });
    }

    this.acc += dt;
    let steps = 0;

    while (this.acc >= SIM_DT && steps < 5) {
      step(this.world, SIM_DT);
      this.acc -= SIM_DT;
      steps += 1;
    }

    if (sub?.alive === true && this.mode === "idle" && this.elapsed >= this.busyUntil) {
      if (sub.order.type !== "hold") {
        sub.order = { type: "hold" };
      }

      sub.x = STAGE.x;
      sub.y = STAGE.y;
      sub.vx = 0;
      sub.vy = 0;
    }

    if (dummy?.alive === true) {
      dummy.x = STAGE.x + DUMMY_DX;
      dummy.y = STAGE.y;
      dummy.vx = 0;
      dummy.vy = 0;
    }

    this.view.sync(this.world, dt);
  }
}
