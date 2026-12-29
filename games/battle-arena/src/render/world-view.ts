import * as THREE from "three";
import { CHAMP_BY_ID } from "../data/champions.ts";
import { CLIP_TIMING } from "../data/clip-timing.ts";
import { BOSS_HEIGHT, BOSS_POS } from "../data/map.ts";
import { destructibleProps } from "../data/props.ts";
import type { Coin, Projectile, Unit, World } from "../sim/types.ts";
import type { ModelLibrary } from "./models.ts";
import { AnimatedCharacter } from "./animated-character.ts";
import { surfaceHeight, terrainHeight } from "../data/terrain.ts";
import { firstCover } from "../sim/cover.ts";
import type { Lump } from "./body-bulk.ts";
import { arrowGeometry } from "./fx-arrow.ts";
import type { Fx } from "./fx.ts";
import {
  coinGeometry,
  parcelGeometry,
  pointerGeometry,
  shotGeometry,
  toyMaterial,
} from "./fx-toys.ts";
import type { TailLook } from "./fx-tail.ts";
import { groundFxColor } from "./telegraph.ts";
import { slotColor } from "./palette.ts";
import { OTHERS_AT } from "./forest/clay.ts";
import { isStealthed } from "../sim/stats.ts";
import { PropView } from "./prop-view.ts";
import { UnitView } from "./unit-view.ts";
import type { ViewDef } from "./unit-view.ts";

const CREEP_VIEW = new Map<string, ViewDef>(
  Object.entries({
    frostgolem: {
      attackDamageType: "physical",
      attackType: "melee",
      id: "frostgolem",
      model: "FrostGolem",
      rig: "large",
      scale: 1.45,
      weaponR: "FrostGolem_Axe_Large",
    },
    skmage: {
      attackDamageType: "magic",
      attackType: "ranged",
      id: "skmage",
      model: "Skeleton_Mage",
      weaponR: "Skeleton_Staff",
    },
    skminion: {
      attackDamageType: "physical",
      attackType: "melee",
      id: "skminion",
      model: "Skeleton_Minion",
    },
    skwarrior: {
      attackDamageType: "physical",
      attackType: "melee",
      id: "skwarrior",
      model: "Skeleton_Warrior",
    },
  } satisfies Record<string, ViewDef>),
);

const LOOT_WEAPONS = [
  "sword_A",
  "sword_D",
  "axe_A",
  "hammer_B",
  "dagger_A",
  "spear_A",
  "staff_B",
  "wand_B",
];

const LOOT_HEIGHT = 0.9;

const hashId = (id: string) => {
  let h = 0;

  for (let i = 0; i < id.length; i += 1) {
    // oxlint-disable-next-line no-bitwise -- uint32 wrap keeps the hash in range
    h = (h * 31 + (id.codePointAt(i) ?? 0)) >>> 0;
  }

  return h;
};

const makeLootPickup = (lib: ModelLibrary, id: string) => {
  const h = hashId(id);
  const piece = lib.instance(LOOT_WEAPONS[h % LOOT_WEAPONS.length] ?? "sword_A");
  const box = new THREE.Box3().setFromObject(piece);
  const size = new THREE.Vector3();
  box.getSize(size);
  const s = LOOT_HEIGHT / Math.max(0.1, Math.max(size.x, size.y, size.z));
  piece.scale.setScalar(s);
  const center = new THREE.Vector3();
  box.getCenter(center);
  piece.position.set(-center.x * s, -center.y * s, -center.z * s);
  const tilt = new THREE.Group();
  tilt.add(piece);
  tilt.rotation.z = 0.55 + (h % 3) * 0.12;
  tilt.rotation.x = 0.25;
  const pivot = new THREE.Group();
  pivot.add(tilt);

  return pivot;
};

const ARROW_TAIL: TailLook = { color: 0xff_c0_4a, life: 0.12, width: 0.1 };

const SHOT_TAIL = new Map<string, TailLook>([
  ["arrow", ARROW_TAIL],
  ["bolt", { color: 0x9a_4c_ff, life: 0.13, width: 0.17 }],
  ["ember", { color: 0xff_7a_1c, life: 0.16, width: 0.24 }],
  ["fireball", { color: 0xff_5a_1c, life: 0.24, width: 0.46 }],
  ["hexbolt", { color: 0x9a_4c_e0, life: 0.3, width: 0.3 }],
]);

const SHOT_GEO = new Map(
  Object.entries({
    arrow: arrowGeometry().translate(0, 0, 0.7),
    bolt: shotGeometry.bolt(),
    ember: shotGeometry.ember(),
    fireball: shotGeometry.fireball(),
    hexbolt: shotGeometry.hexbolt(),
  }),
);

const COIN_GEO = coinGeometry();
const PARCEL_GEO = parcelGeometry();
const POINTER_GEO = pointerGeometry();
const COIN_TAIL: TailLook = { color: 0xff_c0_2c, life: 0.3, width: 0.36 };

const makeToy = (geo: THREE.BufferGeometry | undefined) => {
  const mesh = new THREE.Mesh(geo, toyMaterial);
  mesh.castShadow = true;

  return mesh;
};

const MUZZLE = 0.9;
const DIVE = 0.55;
const CLIMB = 0.95;
const LEAD_SPARE = 0.25;
const LOOKS_AHEAD = 3.2;
const OVER_AHEAD = [0.8, 1.6, 2.4, LOOKS_AHEAD] as const;
const BIG_BODY = 0.9;
const NEAR_BODY = 7;

const groundUnder = (p: Projectile, ux: number, uy: number) => {
  const here = surfaceHeight(p.x, p.y);
  const flown = p.traveled + MUZZLE;
  const wall = firstCover(p.x, p.y, p.x + ux * LOOKS_AHEAD, p.y + uy * LOOKS_AHEAD, flown);

  if (wall && wall.cover === "earth") {
    return here;
  }

  let top = here;

  for (const d of OVER_AHEAD) {
    if (p.traveled + d < p.range) {
      top = Math.max(top, surfaceHeight(p.x + ux * d, p.y + uy * d));
    }
  }

  return top;
};

const placeProjectile = (p: Projectile, mesh: THREE.Object3D, now: number, isNew: boolean) => {
  const drop = p.launchH * Math.max(0, 1 - p.traveled / 5);
  const speed = Math.hypot(p.vx, p.vy) || 1;
  const back = isNew ? p.traveled + MUZZLE : 0;
  const ux = p.vx / speed;
  const uy = p.vy / speed;
  const foot = isNew ? surfaceHeight(p.x - ux * back, p.y - uy * back) : groundUnder(p, ux, uy);
  const height = Math.max(0, foot) + 1.1 + drop;
  const lead = Math.min(p.traveled, Math.max(0, p.hitRadius - LEAD_SPARE));
  const wall = lead > 0 ? firstCover(p.x, p.y, p.x + ux * lead, p.y + uy * lead) : null;
  const ahead = wall?.far ?? lead;
  const px = p.x + ux * ahead;
  const py = p.y + uy * ahead;
  const run = Math.hypot(px - mesh.position.x, py - mesh.position.z);
  const from = mesh.position.y;
  const y = isNew ? height : Math.max(from - run * DIVE, Math.min(from + run * CLIMB, height));
  mesh.position.set(px, y, py);
  mesh.rotation.set(0, Math.atan2(p.vx, p.vy), p.kind === "arrow" ? 0 : now * 0.012);

  if (p.kind === "hexbolt") {
    const spd = Math.hypot(p.vx, p.vy) || 1;
    const wob = Math.sin(now * 0.02 + hashId(p.id) * 0.7) * 0.22;
    mesh.position.x += (-p.vy / spd) * wob;
    mesh.position.z += (p.vx / spd) * wob;
    mesh.position.y += Math.sin(now * 0.013 + hashId(p.id)) * 0.12;
  }
};

const viewDefFor = (u: Unit, isCreep: boolean) => {
  const def = (isCreep ? CREEP_VIEW.get(u.champId) : CHAMP_BY_ID[u.champId]) ?? CHAMP_BY_ID.knight;

  if (!def) {
    throw new Error(`no view def for ${u.champId}`);
  }

  return def;
};

interface DeliveryView {
  group: THREE.Group;
  crate: THREE.Mesh;
  pointer: THREE.Mesh;
}

const makeDeliveryView = () => {
  const group = new THREE.Group();
  const crate = makeToy(PARCEL_GEO);
  const pointer = makeToy(POINTER_GEO);
  group.add(crate, pointer);

  return { crate, group, pointer };
};

const CHEST = 1.1;

const showOthers = (w: World, localId: string) => {
  const others = [...w.units.values()].filter(
    (u) => u.kind === "hero" && u.id !== localId && u.alive && !isStealthed(u),
  );

  for (const [i, at] of OTHERS_AT.value.entries()) {
    const u = others[i];

    if (u) {
      at.set(u.x, surfaceHeight(u.x, u.y) + CHEST, u.y, 1);
    } else {
      at.w = 0;
    }
  }
};

export class WorldView {
  private readonly units = new Map<string, UnitView>();
  private readonly props = new Map<string, PropView>();
  private readonly propSpecs = destructibleProps();
  private readonly projectiles = new Map<string, THREE.Object3D>();
  private readonly coins = new Map<string, THREE.Object3D>();
  private readonly deliveries = new Map<string, DeliveryView>();
  private boss: AnimatedCharacter | null = null;
  private readonly seenCoins = new Set<string>();
  private readonly flyingCoins = new Set<string>();
  private readonly coinSparkleAt = new Map<string, number>();
  private readonly deliveryEmitAt = new Map<string, number>();
  private readonly emberNext = new Map<string, number>();
  private readonly spinners = new Set<string>();
  private bossReturnAt = 0;
  private bossNextTaunt = 6000;
  private lastBossLaunchAt = -Infinity;
  private fireballFlip = false;
  fx: Fx | null = null;
  localId = "";
  /** Who cheers: the match winner, or a whole line-up. */
  readonly cheering = new Set<string>();
  /** How far the drawn bodies trail the last step (ms), when a host blends steps. */
  trailsMs = 0;

  private readonly scene: THREE.Scene;
  private readonly lib: ModelLibrary;

  constructor(scene: THREE.Scene, lib: ModelLibrary) {
    this.scene = scene;
    this.lib = lib;
  }

  plateAnchor(id: string) {
    return this.units.get(id)?.plateAnchor() ?? null;
  }

  /** Where a unit's body was placed on the ground this frame (world x, z), or null. */
  drawnAt(id: string) {
    return this.units.get(id)?.drawnAt() ?? null;
  }

  /** Every body drops what it was doing at once, for a cut to another scene. */
  standDown() {
    for (const unit of this.units.values()) {
      unit.standDown();
    }
  }

  setupBoss() {
    this.boss = new AnimatedCharacter(this.lib, "Skeleton_Golem", "Large/");
    this.boss.root.position.set(
      BOSS_POS.x,
      terrainHeight(BOSS_POS.x, BOSS_POS.y) + BOSS_HEIGHT,
      BOSS_POS.y,
    );
    this.boss.root.scale.setScalar(1.5);
    this.scene.add(this.boss.root);
    this.boss.play("Idle_B", { fade: 0 });
  }

  /** Explicit match replacement reuses this view. Retained IDs cannot inherit
   * old character poses, pickup flights or decoration emission clocks. */
  resetCharacters() {
    for (const view of this.units.values()) {
      view.dispose(this.scene);
    }

    this.units.clear();

    for (const prop of this.props.values()) {
      prop.dispose(this.scene);
    }

    this.props.clear();

    for (const projectile of this.projectiles.values()) {
      this.scene.remove(projectile);
    }

    this.projectiles.clear();

    for (const coin of this.coins.values()) {
      this.scene.remove(coin);
    }

    this.coins.clear();

    for (const delivery of this.deliveries.values()) {
      this.scene.remove(delivery.group);
    }

    this.deliveries.clear();
    this.seenCoins.clear();
    this.flyingCoins.clear();
    this.coinSparkleAt.clear();
    this.deliveryEmitAt.clear();
    this.emberNext.clear();
    this.spinners.clear();
    this.fireballFlip = false;
    this.bossReturnAt = 0;
    this.bossNextTaunt = 6000;
    this.lastBossLaunchAt = -Infinity;
    this.boss?.play("Idle_B", { fade: 0 });
  }

  sync(w: World, dt: number) {
    const { now } = w;

    this.spinners.clear();

    for (const g of w.grounds) {
      if (g.effect === "whirlwind" && g.until > now) {
        this.spinners.add(g.ownerId);
      }
    }

    this.syncUnits(w, now, dt);
    showOthers(w, this.localId);
    this.syncProjectiles(w, now);

    this.syncGrounds(w);
    this.syncCoins(w, now);
    this.syncDeliveries(w, now);
    this.syncBoss(now, dt, w.phase === "ended");
    this.fx?.tails.draw();
  }

  show(id: string, visible: boolean) {
    this.units.get(id)?.show(visible);
  }

  private syncUnits(w: World, now: number, dt: number) {
    const seen = new Set<string>();
    const seenProps = new Set<string>();

    for (const u of w.units.values()) {
      if (u.kind === "prop") {
        seenProps.add(u.id);
        this.propView(u).update(u, now, dt, this.fx);
        continue;
      }

      if (u.kind !== "hero" && u.kind !== "creep") {
        continue;
      }

      seen.add(u.id);
      this.unitView(u).update(u, now, dt, this.fx, {
        cheers: this.cheering.has(u.id),
        over: w.phase === "ended",
        spinning: this.spinners.has(u.id),
        trailsMs: this.trailsMs,
      });
    }

    for (const [id, view] of this.units) {
      if (!seen.has(id)) {
        view.dispose(this.scene);
        this.units.delete(id);
        this.emberNext.delete(id);
      }
    }

    for (const [id, pv] of this.props) {
      if (!seenProps.has(id)) {
        pv.dispose(this.scene);
        this.props.delete(id);
      }
    }
  }

  /** Where the bodies of the big creatures near (x, y) are in their present pose. */
  bulkNear(w: World, x: number, y: number) {
    const lumps: Lump[] = [];

    for (const u of w.units.values()) {
      if (u.kind === "creep" && u.radius > BIG_BODY && Math.hypot(u.x - x, u.y - y) < NEAR_BODY) {
        lumps.push(...(this.units.get(u.id)?.bulk() ?? []));
      }
    }

    return lumps;
  }

  private propView(u: Unit) {
    const existing = this.props.get(u.id);

    if (existing) {
      return existing;
    }

    const pv = new PropView(this.scene, this.lib, u, this.propSpecs[u.slot]);
    this.props.set(u.id, pv);

    return pv;
  }

  private unitView(u: Unit) {
    const isLocal = u.kind === "hero" && u.id === this.localId;
    const existing = this.units.get(u.id);

    if (existing?.matches(u, isLocal) === true) {
      return existing;
    }

    if (existing) {
      existing.dispose(this.scene);
      this.units.delete(u.id);
      this.emberNext.delete(u.id);
    }

    const isCreep = u.kind === "creep";
    const color = isCreep ? 0x9a_a3_b5 : slotColor(u.slot);

    const view = new UnitView(
      this.scene,
      this.lib,
      viewDefFor(u, isCreep),
      color,
      isLocal,
      isCreep,
      {
        champId: u.champId,
        team: u.team,
      },
    );

    this.units.set(u.id, view);
    this.scene.add(view.group);

    return view;
  }

  private syncProjectiles(w: World, now: number) {
    const seenP = new Set<string>();

    for (const p of w.projectiles.values()) {
      seenP.add(p.id);
      let mesh = this.projectiles.get(p.id);
      const isNew = mesh === undefined;

      if (!mesh) {
        mesh = makeToy(SHOT_GEO.get(p.kind));
        this.projectiles.set(p.id, mesh);
        this.scene.add(mesh);
      }

      placeProjectile(p, mesh, now, isNew);
      this.fx?.tails.follow(
        p.id,
        mesh.position.x,
        mesh.position.y,
        mesh.position.z,
        SHOT_TAIL.get(p.kind) ?? ARROW_TAIL,
      );

      if (p.kind === "fireball") {
        this.fireballFlip = !this.fireballFlip;

        if (this.fireballFlip) {
          this.fx?.flameAt(mesh.position.x, mesh.position.y, mesh.position.z, 1.7);
        }
      }
    }

    for (const [id, mesh] of this.projectiles) {
      if (!seenP.has(id)) {
        this.scene.remove(mesh);
        this.projectiles.delete(id);
        this.fx?.tails.land(id);
      }
    }
  }

  private syncBoss(now: number, dt: number, over: boolean) {
    if (!this.boss) {
      return;
    }

    this.boss.update(dt);

    if (this.bossReturnAt && (over || now >= this.bossReturnAt)) {
      this.boss.play("Idle_B", { fade: 0.2 });
      this.bossReturnAt = 0;
    } else if (!over && !this.bossReturnAt && now >= this.bossNextTaunt) {
      this.boss.play("Skeletons_Taunt", { fade: 0.2, loop: false });
      this.bossReturnAt = now + this.boss.clipDuration("Skeletons_Taunt") * 1000;
      this.bossNextTaunt = now + 13_000;
    }
  }

  private syncCoins(w: World, now: number) {
    const seen = new Set<string>();
    let launched: Coin | null = null;

    for (const c of w.coins) {
      seen.add(c.id);

      if (!this.seenCoins.has(c.id)) {
        this.seenCoins.add(c.id);

        if (c.loot !== true && now < c.landAt && (!launched || c.landAt > launched.landAt)) {
          launched = c;
        } else if (c.loot === true) {
          this.fx?.impactRing(c.x, c.y, 0xff_d2_4a, 1);
          this.fx?.sparks(c.x, 0.6, c.y, 0, 1, 5, 0xff_f2_b0);
          this.fx?.dust(c.x, c.y, 2);
        }
      }

      const mesh = this.coinMesh(c);

      if (now < c.landAt) {
        this.flyCoin(c, mesh, now);
      } else {
        this.groundCoin(c, mesh, now);
      }

      if (c.loot === true) {
        mesh.rotation.y = now * 0.0022 + (hashId(c.id) % 7);
      } else {
        mesh.rotation.y = now * 0.005;
        mesh.scale.setScalar(1.25);
      }
    }

    if (launched) {
      this.bossThrow(launched, now);
    }

    for (const [id, mesh] of this.coins) {
      if (!seen.has(id)) {
        this.scene.remove(mesh);
        this.coins.delete(id);
        this.seenCoins.delete(id);
        this.flyingCoins.delete(id);
        this.coinSparkleAt.delete(id);
      }
    }
  }

  private coinMesh(c: Coin) {
    const existing = this.coins.get(c.id);

    if (existing) {
      return existing;
    }

    const mesh = c.loot === true ? makeLootPickup(this.lib, c.id) : makeToy(COIN_GEO);
    this.coins.set(c.id, mesh);

    this.scene.add(mesh);

    return mesh;
  }

  private flyCoin(c: Coin, mesh: THREE.Object3D, now: number) {
    const t = 1 - (c.landAt - now) / 900;
    const x = c.fromX + (c.x - c.fromX) * t;
    const z = c.fromY + (c.y - c.fromY) * t;
    const from = terrainHeight(c.fromX, c.fromY) + BOSS_HEIGHT;
    const height = 0.5 + from + (surfaceHeight(c.x, c.y) - from) * t + Math.sin(t * Math.PI) * 6;
    mesh.position.set(x, height, z);
    mesh.visible = this.fx?.offLens(mesh.position) !== false;
    this.flyingCoins.add(c.id);

    if (!this.fx) {
      return;
    }

    this.fx.telegraphs.mark(`coin:${c.id}`, c.x, c.y, 1.2, 0xff_d2_4a, Math.min(1, Math.max(0, t)));

    if (mesh.visible) {
      this.fx.tails.follow(c.id, x, height, z, COIN_TAIL);
    }
  }

  private groundCoin(c: Coin, mesh: THREE.Object3D, now: number) {
    mesh.visible = true;

    if (this.flyingCoins.has(c.id)) {
      this.flyingCoins.delete(c.id);
      this.fx?.impactRing(c.x, c.y, 0xff_d2_4a, 1.2);
      this.fx?.sparks(c.x, 0.6, c.y, 0, 1, 6, 0xff_d2_4a);
      this.fx?.dust(c.x, c.y, 2);
    }

    mesh.position.set(c.x, surfaceHeight(c.x, c.y) + 0.6 + Math.sin(now * 0.004) * 0.15, c.y);
    const lastSparkle = this.coinSparkleAt.get(c.id) ?? 0;

    if (this.fx && now - lastSparkle > 700) {
      this.coinSparkleAt.set(c.id, now);
      this.fx.crossGlint(c.x, 0.9, c.y, 1, 0, 0xff_e0_7a, 0.5);
    }
  }

  private bossThrow(launched: Coin, now: number) {
    if (!this.boss) {
      return;
    }

    const launchAt = launched.landAt - 900;

    if (launchAt <= this.lastBossLaunchAt || launchAt > now) {
      return;
    }

    this.lastBossLaunchAt = launchAt;
    const timing = CLIP_TIMING.get("Melee_2H_Attack");
    const duration = this.boss.clipDuration("Melee_2H_Attack");
    const age = (now - launchAt) / 1000;
    const offset = duration * (timing?.contact ?? 0.35) + age;

    if (offset < duration) {
      this.boss.play("Melee_2H_Attack", { fade: age > 0.1 ? 0 : 0.06, loop: false, offset });
      this.bossReturnAt = now + (duration - offset) * 1000;
    }
  }

  private syncDeliveries(w: World, now: number) {
    const seen = new Set<string>();

    for (const d of w.deliveries) {
      seen.add(d.id);
      let view = this.deliveries.get(d.id);

      if (!view) {
        view = makeDeliveryView();
        this.deliveries.set(d.id, view);
        this.scene.add(view.group);
      }

      view.group.position.set(d.x, surfaceHeight(d.x, d.y), d.y);
      view.group.rotation.y = now * 0.0015;
      const hop = Math.abs(Math.sin(now * 0.0035));
      view.crate.position.y = 0.55 + hop * 0.4;
      view.crate.scale.set(1.08 - hop * 0.08, 0.9 + hop * 0.1, 1.08 - hop * 0.08);
      view.pointer.position.y = 2.1 + hop * 0.5;

      if (this.fx) {
        const last = this.deliveryEmitAt.get(d.id) ?? 0;

        if (now - last > 120) {
          this.deliveryEmitAt.set(d.id, now);
          const a = now * 0.004;

          for (const off of [0, Math.PI]) {
            this.fx.mote(
              d.x + Math.cos(a + off) * 0.9,
              0.4,
              d.y + Math.sin(a + off) * 0.9,
              0xff_e0_7a,
              2.4,
              0.7,
              0.55,
            );
          }
        }
      }
    }

    for (const [id, view] of this.deliveries) {
      if (!seen.has(id)) {
        this.scene.remove(view.group);
        this.deliveries.delete(id);
        this.deliveryEmitAt.delete(id);
      }
    }
  }

  private syncGrounds(w: World) {
    const { fx } = this;

    if (!fx) {
      return;
    }

    const now = fx.zoneClock(w);
    const grounds = w.phase === "ended" ? [] : w.grounds;
    const localTeam = w.units.get(this.localId)?.team ?? "";
    fx.telegraphs.sync(grounds, localTeam, now);

    for (const g of grounds) {
      fx.zoneAmbient(g, now);

      if (g.enemyDps === undefined || g.enemyDps === 0) {
        continue;
      }

      const r2 = g.radius * g.radius;

      for (const u of w.units.values()) {
        if (!u.alive || u.team === g.team) {
          continue;
        }

        if (u.kind !== "hero" && u.kind !== "creep") {
          continue;
        }

        if ((u.x - g.x) ** 2 + (u.y - g.y) ** 2 > r2) {
          continue;
        }

        const next = this.emberNext.get(u.id) ?? 0;

        if (now < next) {
          continue;
        }

        this.emberNext.set(u.id, now + 250);
        fx.zoneEmber(u.x, u.y, groundFxColor(g.effect));
      }
    }
  }
}
