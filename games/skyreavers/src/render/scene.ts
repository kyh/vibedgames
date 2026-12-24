import * as THREE from "three";

import { UP, V, basis, bearing, clamp, damp, forward, mix, smooth } from "../core/math.ts";
import { COLUMNS, GUN_BASES, hullSpace, surfaceContact } from "../sim/arena.ts";
import type { Hull } from "../sim/arena.ts";
import { FINALE_TIME, shipPosition } from "../sim/ship.ts";
import type { ShipPlan } from "../sim/ship.ts";
import type { FoeView } from "../sim/types.ts";
import { Fx } from "./fx.ts";
import { ownFade, steady, uniforms } from "./materials.ts";
import { banditModel, batteryModel, flagshipModel, mineModel } from "./models/foes.ts";
import type { Flagship } from "./models/foes.ts";
import { buildPlane, posePlane } from "./models/plane.ts";
import type { PlaneModel } from "./models/plane.ts";
import { buildBackdrop } from "./backdrop.ts";
import { createRain } from "./rain.ts";
import { createSky } from "./sky.ts";
import { buildWorld } from "./world.ts";
import type { World } from "./world.ts";

/** A plane's pose as any page draws it: the local pilot, a remote one, or the title hero. */
export interface PlanePose {
  p: THREE.Vector3;
  yaw: number;
  pitch: number;
  bank: number;
  spin: number;
  boost: boolean;
  shotAge: number;
  shots: number;
  special: number;
  steer: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
  on: boolean;
  depth: number;
}

const quatFor = (yaw: number, pitch: number) => {
  const f = forward(yaw, pitch);
  const r = V(Math.cos(yaw), 0, Math.sin(yaw));
  const up = r.clone().cross(f);

  return { f, q: basis(r, up, f), r, up };
};

/** The renderer, the world and every model in it; it owns nothing about the rules. */
export const drawPlane = (m: PlaneModel, pose: PlanePose, t: number) => {
  const { f, q, r, up } = quatFor(pose.yaw, pose.pitch);
  m.root.visible = true;
  m.root.position.copy(pose.p).addScaledVector(up, Math.sin(t * 4.6) * 0.087);
  m.root.quaternion.copy(q);
  m.root.rotateZ(pose.bank + pose.spin);
  m.root.rotateX(0.035 + 0.018 * Math.cos(t * 4.641));
  m.head.rotation.y = -0.493 * pose.steer;
  m.head.rotation.z = -0.16 * pose.bank;
  posePlane(m, t, pose.boost, pose.shotAge, pose.shots, pose.special);

  return { f, r, up };
};

const FIN_CLEAR = 14;
const HULL_CLEAR = 1.22;

const clearColumns = (eye: THREE.Vector3) => {
  for (const c of COLUMNS) {
    const dx = eye.x - c.x;
    const dz = eye.z - c.z;
    const d = Math.hypot(dx, dz);
    const room = c.r + 12;

    if (eye.y > c.bottom - 6 && eye.y < c.top + 6 && d < room) {
      if (d < 0.01) {
        eye.y = c.top + 8;
      } else {
        eye.x = c.x + (dx / d) * room;
        eye.z = c.z + (dz / d) * room;
      }
    }
  }
};

const victoryOffset = (plane: THREE.Vector3, f: THREE.Vector3, hull: Hull) => {
  const out = plane.clone().sub(hull.pos).setY(0);

  if (out.lengthSq() < 1) {
    out.set(-f.z, 0, f.x);
  }

  const reach = out.length();
  out.normalize();
  const ahead = f.clone().setY(0).normalize();
  const lone = reach > 340;

  const offset = out
    .multiplyScalar(lone ? 205 : Math.max(205, reach + 80))
    .addScaledVector(ahead, 40)
    .add(V(0, -24, 0));

  return { lone, offset };
};

const homes = new WeakMap<THREE.Object3D, THREE.Vector3>();

const homeOf = (part: THREE.Object3D) => {
  let home = homes.get(part);

  if (!home) {
    home = part.position.clone();
    homes.set(part, home);
  }

  return home;
};

const shed = (part: THREE.Object3D, age: number, start: number, push: THREE.Vector3) => {
  const home = homeOf(part);
  const t = Math.max(0, age - start);
  part.position.copy(home).addScaledVector(push, t);
  part.position.y -= 9 * t + 26 * t * t;
  part.rotation.set(push.z * 0.05 * t, 0, push.x * -0.04 * t);
};

const SHED_FROM = [0.55, 0.95, 1.35, 1.75] as const;
const FIN_SHED = 1.15;

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(58, 1, 14, 9000);
  readonly arena = new THREE.Group();
  readonly fx: Fx;
  readonly sky: ReturnType<typeof createSky>;
  readonly world: World;
  readonly ship: Flagship;
  private readonly rain = createRain();
  private readonly title = new THREE.Group();
  private readonly titlePlanes: PlaneModel[] = [];
  private readonly titleShip: Flagship;
  private readonly batteries: THREE.Object3D[] = [];
  private readonly heroes = new Map<string, PlaneModel>();
  private readonly foes = new Map<string, THREE.Object3D>();
  private readonly templates = new Map<string, THREE.Object3D>();
  private lead = 0;
  private fov = 58;
  private fadeNext = 0;
  private sightNext: THREE.Vector3 | null = null;
  private overhead = 0;
  private reframe = 0;
  private readonly finFade = { value: 0 };
  quake = 0;
  celebrate = false;
  private victoryEye: ReturnType<typeof victoryOffset> | null = null;
  private readonly torn: THREE.Vector3[] = [];
  private shedAge = 0;
  hull: Hull | null = null;
  width = 1;
  height = 1;
  portrait = false;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    renderer.setClearColor(0x2c_2a_4a);
    this.sky = createSky();
    this.scene.add(this.sky.mesh);
    buildBackdrop(this.sky.mesh);
    this.scene.add(this.arena);
    this.scene.add(this.title);
    this.scene.add(this.rain.lines);
    this.world = buildWorld(this.arena);
    this.ship = flagshipModel(this.arena, true);
    this.ship.fins.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.ShaderMaterial) {
        o.material = ownFade(o.material, this.finFade);
      }
    });
    this.ship.root.visible = false;

    for (const [x, y, z] of GUN_BASES) {
      const b = batteryModel();
      b.position.set(x, y, z);
      b.visible = false;
      this.arena.add(b);
      this.batteries.push(b);
    }

    for (let i = 0; i < 3; i += 1) {
      const m = buildPlane(i, this.title);
      m.root.visible = false;
      this.titlePlanes.push(m);
    }

    this.titleShip = flagshipModel(this.title, false);
    this.titleShip.root.scale.setScalar(0.92);
    this.fx = new Fx(this.arena, this.camera);
    this.camera.up.set(0, 1, 0);
  }

  resize(w: number, h: number, ratio: number) {
    this.width = w;
    this.height = h;
    this.portrait = h > w * 1.05;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = `${w}px`;
    this.renderer.domElement.style.height = `${h}px`;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    uniforms.screen.value.set(w * ratio, h * ratio);
    uniforms.inkScale.value = ratio * (Math.min(w, h) < 560 ? 0.85 : 1);
  }

  /** Where a world point lands on screen in CSS pixels. */
  project(p: THREE.Vector3) {
    const v = p.clone().project(this.camera);
    const local = p.clone().applyMatrix4(this.camera.matrixWorldInverse);

    const point: ScreenPoint = {
      depth: -local.z,
      on: local.z < 0,
      x: ((v.x + 1) / 2) * this.width,
      y: ((1 - v.y) / 2) * this.height,
    };

    return point;
  }

  hero(id: string, plane: number) {
    const have = this.heroes.get(id);

    if (have && have.id === plane) {
      return have;
    }

    if (have) {
      this.arena.remove(have.root);
    }

    const m = buildPlane(plane, this.arena);
    m.root.scale.setScalar(1);
    m.root.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.ShaderMaterial) {
        o.material = steady(o.material);
      }
    });
    this.heroes.set(id, m);

    return m;
  }

  dropHeroesExcept(ids: Set<string>) {
    for (const [id, m] of this.heroes) {
      if (!ids.has(id)) {
        this.arena.remove(m.root);
        this.heroes.delete(id);
      }
    }
  }

  hideHeroes() {
    for (const m of this.heroes.values()) {
      m.root.visible = false;
    }
  }

  private template(key: string, make: () => THREE.Object3D) {
    let t = this.templates.get(key);

    if (!t) {
      t = make();
      this.templates.set(key, t);
    }

    return t.clone();
  }

  /** Show every live foe at its drawn pose; dead ones vanish (their blast is the caller's). */
  syncFoes(views: readonly FoeView[], t: number, eye: THREE.Vector3) {
    const seen = new Set<string>();
    const live = new Set<number>();

    for (const e of views) {
      if (e.kind === "turret") {
        const i = GUN_BASES.findIndex(
          ([x, , z]) => Math.abs(x - e.p.x) < 1 && Math.abs(z - e.p.z) < 1,
        );

        const b = this.batteries[i];

        if (b) {
          live.add(i);
          b.visible = true;
          const head = b.getObjectByName("head");

          if (e.hp > 0) {
            b.rotation.set(0, Math.atan2(eye.x - e.p.x, eye.z - e.p.z), 0);

            if (head) {
              head.rotation.set(0, 0, 0);
              head.visible = true;
            }
          } else if (head) {
            head.rotation.set(-0.5, 0, 0.3);
          }
        }

        continue;
      }

      if (e.kind === "engine" || e.kind === "core") {
        continue;
      }

      if (e.hp <= 0) {
        continue;
      }

      seen.add(e.id);
      let m = this.foes.get(e.id);

      if (!m) {
        m =
          e.kind === "mine"
            ? this.template("mine", mineModel)
            : this.template(`b${e.role}`, () => banditModel(e.role));
        this.arena.add(m);
        this.foes.set(e.id, m);
      }

      m.visible = true;
      m.position.copy(e.p);

      if (e.kind === "mine") {
        m.rotation.set(0, t * 0.543 + e.p.x, t * 0.323);
      } else {
        m.rotation.set(e.pitch, -e.yaw, e.bank + 0.164 * e.hurt * Math.sin(t * 104), "YXZ");
        m.scale.setScalar([1.21, 1.27, 1.23, 1.24][e.role] ?? 1.2);
        const turret = m.getObjectByName("turret");

        if (turret) {
          turret.rotation.y = e.yaw - bearing(eye.clone().sub(e.p));
        }
      }
    }

    for (const [id, m] of this.foes) {
      if (!seen.has(id)) {
        this.arena.remove(m);
        this.foes.delete(id);
      }
    }

    for (const [i, b] of this.batteries.entries()) {
      if (!live.has(i)) {
        b.visible = false;
      }
    }
  }

  /** The airship: drifting on its plan, engines out as they die, falling during the finale. */
  drawShip(
    plan: ShipPlan | null,
    visible: boolean,
    clock: number,
    engines: readonly boolean[],
    core: boolean,
    finaleAge: number,
  ) {
    const s = this.ship;
    s.root.visible = !!plan && visible;

    if (!plan || !visible) {
      return;
    }

    if (finaleAge > 0) {
      const fall = finaleAge * finaleAge;
      s.root.position.copy(shipPosition(plan, clock - finaleAge));
      s.root.position.y -= 3.41 * finaleAge + 6.68 * fall;
      s.root.rotation.set(
        0.18 * Math.sin(finaleAge * 0.9),
        plan.yaw,
        0.108 * finaleAge + 0.034 * fall,
      );
    } else {
      s.root.position.copy(shipPosition(plan, clock));
      s.root.rotation.set(0, plan.yaw, 0);
    }

    for (const [i, pod] of s.pods.entries()) {
      pod.visible = engines[i] ?? true;
      const wreck = s.wrecks[i];

      if (wreck) {
        wreck.visible = !pod.visible;
      }
    }

    this.breakUp(finaleAge);
    s.core.visible = core;
    s.core.rotation.y = clock * 1.39;

    for (const r of s.props) {
      r.rotation.z = clock * 14.63;
    }

    s.root.updateMatrixWorld(true);
  }

  /** The chase camera, from the reference's feel: low, a little to the outside of the turn. */
  follow(pose: PlanePose, dt: number, extra: number, kick: number, shotKick: number, snap = false) {
    const { f, r, up } = quatFor(pose.yaw, pose.pitch);
    const cam = this.camera;

    if (this.victoryShot(pose.p, f)) {
      return;
    }

    const t = snap ? 1 : damp(6.27, dt);
    this.lead = mix(this.lead, pose.steer, t);
    this.fov = mix(
      this.fov,
      (this.portrait ? 68 : 58) + (pose.boost ? 7 : 0) + (pose.spin ? 3.25 : 0),
      t,
    );
    cam.near = this.portrait ? 21.09 : 14.28;
    const dist = this.portrait ? 28.65 : 18.92;
    cam.position
      .copy(pose.p)
      .addScaledVector(f, -dist - 5 * extra)
      .addScaledVector(up, (this.portrait ? 10.4 : 8.1) + 4 * extra)
      .addScaledVector(r, -this.lead * 0.825);
    this.clearHull(cam.position, pose.p);
    clearColumns(cam.position);
    this.fadeNext = cam.position.distanceTo(pose.p) - 6 + 28 * this.underRigging(cam.position);
    this.sightNext = pose.p;
    cam.up
      .copy(up)
      .applyAxisAngle(
        f,
        pose.bank * -0.096 + 0.015 * Math.sin(performance.now() * 0.069) * this.quake,
      );
    this.overhead = mix(this.overhead, this.hullOverhead(cam.position), t);
    cam.fov = this.fov;
    cam.updateProjectionMatrix();

    const aim = pose.p
      .clone()
      .addScaledVector(f, 143)
      .addScaledVector(r, this.lead * 1.87);

    let look = aim;

    for (const k of [1, 0.5, 0]) {
      look = aim.clone().addScaledVector(UP, -34 * this.overhead * k);
      cam.lookAt(look);
      cam.updateMatrixWorld();

      if (pose.p.clone().project(cam).y < -0.05) {
        break;
      }
    }

    this.keepFramed(look, pose.p, t);

    if (shotKick > 0) {
      cam.position.addScaledVector(f, -shotKick);
    }

    if (kick) {
      cam.position.addScaledVector(f, -kick * 1.18);
    }

    if (this.quake) {
      const now = performance.now() / 1000;
      cam.position
        .addScaledVector(r, this.quake * 1.138 * Math.sin(now * 128))
        .addScaledVector(up, this.quake * Math.cos(now * 131));
    }

    cam.updateMatrixWorld();
    const depth = pose.p.clone().sub(cam.position).dot(cam.getWorldDirection(V()));
    cam.near = Math.min(cam.near, Math.max(1, depth - 6));
    this.commit();
  }

  private finNear() {
    const { fins } = this.ship;

    if (!this.ship.root.visible) {
      return 0;
    }

    const at = fins.worldToLocal(this.camera.position.clone());
    const span = 1 - smooth(46, 56, Math.abs(at.y));
    const reach = smooth(36, 46, at.x) * (1 - smooth(106, 116, at.x));

    return span * reach * (1 - smooth(16, 36, Math.abs(at.z)));
  }

  private hullOverhead(eye: THREE.Vector3) {
    const { hull } = this;

    if (hull?.visible !== true) {
      return 0;
    }

    const h = hullSpace(hull, eye);

    if (h.y > 0) {
      return 0;
    }

    return (1 - smooth(1.1, 1.8, Math.hypot(h.x, h.z))) * (1 - smooth(2.2, 4, -h.y));
  }

  private underRigging(eye: THREE.Vector3) {
    const { hull } = this;

    if (hull?.visible !== true) {
      return 0;
    }

    const h = hullSpace(hull, eye);

    return (
      (1 - smooth(1.55, 2.2, Math.hypot(h.x * 0.85, h.z * 0.78))) *
      smooth(-0.3, 0.2, -h.y) *
      (1 - smooth(2.6, 4.2, -h.y))
    );
  }

  /** Where a wrecked engine is drawn now, or null while the ship or that wreck is hidden. */
  wreckPoint(i: number) {
    const wreck = this.ship.wrecks[i];

    if (!this.ship.root.visible || wreck?.visible !== true) {
      return null;
    }

    return wreck.getWorldPosition(new THREE.Vector3());
  }

  private victoryShot(plane: THREE.Vector3, f: THREE.Vector3) {
    const { hull } = this;

    if (!this.celebrate || hull?.visible !== true) {
      this.victoryEye = null;

      return false;
    }

    const cam = this.camera;

    this.victoryEye ??= victoryOffset(plane, f, hull);
    cam.position.copy(hull.pos).add(this.victoryEye.offset);
    cam.near = 1.86;
    cam.up.copy(UP);
    cam.fov = this.fov;
    cam.updateProjectionMatrix();
    const toHull = hull.pos.clone().sub(cam.position);
    const toPlane = plane.clone().sub(cam.position);
    const withPlane = !this.victoryEye.lone && toPlane.dot(toHull) > 0 && toPlane.length() < 460;

    if (withPlane) {
      this.keepFramed(hull.pos.clone().lerp(plane, 0.3), plane, 1);
    } else {
      cam.lookAt(hull.pos);
      cam.updateMatrixWorld();
    }

    this.fadeNext = 0;
    this.sightNext = withPlane ? plane : null;
    this.commit();

    return true;
  }

  private keepFramed(look: THREE.Vector3, plane: THREE.Vector3, t: number) {
    const cam = this.camera;

    const framed = (s: number) => {
      cam.lookAt(look.clone().lerp(plane, s));
      cam.updateMatrixWorld();

      const v = plane.clone().project(cam);

      return v.z < 1 && Math.abs(v.x) < 0.4 && v.y < 0.25 && v.y > -0.8;
    };

    const need = [0, 0.35, 0.7, 1].find(framed) ?? 1;
    this.reframe = need > this.reframe ? need : mix(this.reframe, need, t);

    cam.lookAt(look.clone().lerp(plane, this.reframe));
    cam.updateMatrixWorld();
  }

  private clearHull(eye: THREE.Vector3, focus: THREE.Vector3) {
    const { hull } = this;

    if (hull?.visible !== true) {
      return;
    }

    for (let i = 0; i < 3; i += 1) {
      const touch = surfaceContact(eye, 16, hull);

      if (!touch) {
        break;
      }

      eye.addScaledVector(touch.n, touch.depth);
    }

    const local = eye.clone().sub(hull.pos).applyAxisAngle(UP, -hull.yaw);

    const near = focus.clone().sub(hull.pos).applyAxisAngle(UP, -hull.yaw);
    const view = near.clone().sub(local);
    const along = Math.abs(view.z) < 0.5 * view.length();

    if (
      along &&
      local.x > 50 &&
      local.x < 104 &&
      Math.abs(local.y) < 42 &&
      Math.abs(local.z) < FIN_CLEAR
    ) {
      const side = Math.abs(near.z) > 1 ? near.z : local.z;
      local.z = side < 0 ? -FIN_CLEAR : FIN_CLEAR;
      eye.copy(local.applyAxisAngle(UP, hull.yaw).add(hull.pos));
    }

    const h = hullSpace(hull, eye);
    const reach = h.length();

    if (reach > HULL_CLEAR || reach < 0.01) {
      return;
    }

    h.multiplyScalar(HULL_CLEAR / reach);
    eye
      .set(h.x * 88, h.y * 32 - 1, h.z * 30.4)
      .applyAxisAngle(UP, hull.yaw)
      .add(hull.pos);
  }

  /** Falling away from a shot-down plane. */
  wreck(p: THREE.Vector3, yaw: number, pitch: number, age: number) {
    const { f, r, up } = quatFor(yaw, pitch);
    const cam = this.camera;
    cam.near = 1.86;
    const target = p.clone().addScaledVector(f, 6 * age);
    target.y -= Math.min(16, 6 * age * age);
    const under = this.hullOverhead(p);
    cam.position
      .copy(p)
      .addScaledVector(f, -34 - age * 10)
      .addScaledVector(up, (6 + age * 4) * (1 - 2 * under))
      .addScaledVector(r, 10 + age * 10);
    cam.position.y += mix(14, -12, under);
    this.clearHull(cam.position, p);
    clearColumns(cam.position);
    this.fadeNext = cam.position.distanceTo(p) - 6;
    this.sightNext = p;
    cam.up.copy(UP);
    cam.lookAt(target);
    cam.fov = this.portrait ? 79 : 64;
    this.commit();
  }

  /** The Dreadnought going down, seen wide. */
  finale(plan: ShipPlan, clock: number, age: number) {
    const k = age / FINALE_TIME;
    const c = shipPosition(plan, clock - age);
    const angle = plan.yaw + mix(-0.61, 0.69, smooth(0, FINALE_TIME, age));
    const distance = (this.portrait ? 291 : 181) + mix(-16, 109, smooth(0.29, FINALE_TIME, age));
    const height = mix(-36, 66, smooth(0, FINALE_TIME, age));
    const target = c.clone().add(V(0, -11 - 4.45 * age * age, 0));
    const cam = this.camera;
    cam.near = 2.1;
    cam.position.copy(target).addScaledVector(V(Math.sin(angle), 0, Math.cos(angle)), distance);
    cam.position.y += height + Math.sin(8 * age) * this.quake * 2;
    cam.up.copy(UP);
    cam.lookAt(target);
    cam.rotateZ(0.036 * Math.sin(age * 1.43));
    cam.fov = (this.portrait ? 68 : 52) + 8 * k;
    this.commit();
  }

  /** The airship breaking up while it falls: chained blasts and smoke along the hull. */
  finaleBurn(dt: number) {
    const { root } = this.ship;

    if (!root.visible) {
      return false;
    }

    const torn = this.torn.splice(0);

    for (const at of torn) {
      this.fx.blast(at, 4.2);
    }

    const onHull = () => {
      const x = mix(-84, 84, Math.random());
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.max(0, 1 - (x / 88) ** 2));

      return root.localToWorld(V(x, Math.sin(a) * 31 * r, Math.cos(a) * 30 * r));
    };

    if (Math.random() < dt * 20) {
      this.fx.smoke(onHull(), mix(9, 14, Math.random()), Math.random() < 0.35);
    }

    if (Math.random() < dt * 7) {
      this.fx.blast(onHull(), mix(1.6, 3.2, Math.random()));

      return true;
    }

    return torn.length > 0;
  }

  private breakUp(age: number) {
    const s = this.ship;
    const was = this.shedAge;
    this.shedAge = age;

    const tear = (part: THREE.Object3D, start: number, push: THREE.Vector3) => {
      shed(part, age, start, push);

      if (was < start && age >= start && part.visible) {
        this.torn.push(part.getWorldPosition(new THREE.Vector3()));
      }
    };

    for (const [i, wreck] of s.wrecks.entries()) {
      const home = homeOf(wreck);
      tear(wreck, SHED_FROM[i] ?? 1, V(home.x * 0.3, 0, home.z * 0.45));
    }

    tear(s.fins, FIN_SHED, V(26, 6, 0));
  }

  /** A slow orbit over the arena: spectating with nobody left, or behind results. */
  orbit(clock: number) {
    const cam = this.camera;
    const a = clock * 0.05;
    cam.near = 4;
    cam.position.set(Math.sin(a) * 520, 190, Math.cos(a) * 520);
    cam.up.copy(UP);
    cam.lookAt(0, 30, 0);
    cam.fov = this.portrait ? 70 : 56;
    this.commit();
  }

  /** The hangar card: the chosen plane up close over the sea, the airship behind. */
  titleShot(plane: number, t: number) {
    const cam = this.camera;
    this.title.visible = true;
    this.hideHeroes();
    this.ship.root.visible = false;
    cam.near = 0.6;
    cam.fov = this.portrait ? 64 : 42;
    cam.position.set(0, 72, 640);
    cam.up.copy(UP);
    cam.lookAt(-30, 92, 0);
    cam.updateMatrixWorld();
    const right = V(1, 0, 0).applyQuaternion(cam.quaternion);
    const fwd = V(0, 0, -1).applyQuaternion(cam.quaternion);
    const camUp = V(0, 1, 0).applyQuaternion(cam.quaternion);

    for (const [i, m] of this.titlePlanes.entries()) {
      m.root.visible = i === plane;

      if (i !== plane) {
        continue;
      }

      const spot = cam.position
        .clone()
        .addScaledVector(fwd, this.portrait ? 26 : 19)
        .addScaledVector(right, this.portrait ? 0 : 5.2)
        .addScaledVector(camUp, (this.portrait ? -4.2 : -1.6) + Math.sin(t * 1.3) * 0.25);

      const yaw = bearing(fwd) + 2.55;
      const { q } = quatFor(yaw, -0.06);
      m.root.position.copy(spot);
      m.root.quaternion.copy(q);
      m.root.rotateZ(-0.32 + Math.sin(t * 0.9) * 0.05);
      posePlane(m, t, false, 10, 0, 0);
    }

    const ship = this.titleShip.root;
    ship.position.set(-80 + Math.sin(t * 0.07) * 20, 150, 330);
    ship.rotation.set(0, 0.35, 0.03 * Math.sin(t * 0.4));

    for (const r of this.titleShip.props) {
      r.rotation.z = t * 14.63;
    }

    this.commit();
  }

  hideTitle() {
    this.title.visible = false;
  }

  private commit() {
    uniforms.fade.value = this.fadeNext;
    this.finFade.value = Math.max(this.fadeNext, this.finNear() * 70);
    this.fadeNext = 0;
    const seen = this.sightNext;
    const sight = uniforms.sight.value;

    if (seen) {
      sight.set(
        seen.x - this.camera.position.x,
        seen.y - this.camera.position.y,
        seen.z - this.camera.position.z,
        1,
      );
    } else {
      sight.w = 0;
    }

    this.sightNext = null;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  render(t: number) {
    uniforms.clock.value = t;
    this.sky.mesh.position.copy(this.camera.position);
    this.world.update(t);
    this.fx.eye.copy(this.camera.position);
    this.rain.eye.value.copy(this.camera.position);
    this.rain.lines.visible = uniforms.climate.value.z > 0.01;
    this.renderer.render(this.scene, this.camera);
  }

  /** Scene budgets for diagnostics. */
  stats() {
    const info = this.renderer.info.render;

    return { calls: info.calls, triangles: info.triangles };
  }

  quakeDecay(dt: number) {
    this.quake = clamp(this.quake - dt, 0, 1);
  }
}
