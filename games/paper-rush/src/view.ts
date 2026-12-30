import {
  BufferGeometry,
  CircleGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  LineSegments,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  SkinnedMesh,
  WebGLRenderer,
  Vector3,
} from "three";
import type { Object3D } from "three";
import { buildArena } from "./arena.ts";
import { createObjectives } from "./objectives.ts";
import { createHero, createWeapon } from "./models.ts";
import { heroes } from "./roster.ts";
import { floor } from "./motion.ts";
import type { Hero, Match, SimEvent } from "./sim.ts";
import { Effects } from "./effects.ts";

const releaseRig = (root: Group) => {
  root.traverse((part) => {
    if (part instanceof SkinnedMesh) {
      part.skeleton.dispose();
    } else if (
      (part instanceof Mesh || part instanceof LineSegments) &&
      part.geometry instanceof BufferGeometry
    ) {
      part.geometry.dispose();
    }
  });
};

const shell = new IcosahedronGeometry(1, 1);
const disc = new CircleGeometry(0.68, 18);

const character = (id: Hero, team: number) => {
  const actor = createHero(id, team);
  const group = new Group();

  const shadow = new Mesh(
    disc,
    new MeshBasicMaterial({
      color: 0x14_17_33,
      depthWrite: false,
      opacity: 0.18,
      transparent: true,
    }),
  );

  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.y = 0.73;
  const tint = team === 0 ? 0x21_54_ea : 0xef_42_2d;

  const armor = new Mesh(
    shell,
    new MeshBasicMaterial({
      color: tint,
      depthWrite: false,
      opacity: 0.6,
      transparent: true,
      wireframe: true,
    }),
  );

  armor.scale.set(0.88, 1.25, 0.88);
  armor.position.y = 1.05;
  armor.add(
    new Mesh(
      shell,
      new MeshBasicMaterial({
        color: tint,
        depthWrite: false,
        opacity: 0.095,
        side: DoubleSide,
        transparent: true,
      }),
    ),
  );
  group.add(actor.root, shadow, armor);

  const hand = actor.root.getObjectByName("LeftHandMiddle1");

  return { actor, armor, group, hand, muzzle: actor.root.getObjectByName("muzzle"), shadow };
};

export class View {
  private readonly scene = new Scene();
  private readonly hands = new Scene();
  readonly camera = new PerspectiveCamera(74, 1, 0.045, 165);
  private readonly pov = new PerspectiveCamera(65, 1, 0.01, 4);
  private readonly renderer: WebGLRenderer;
  private readonly environment = buildArena(this.scene);
  private readonly muzzlePoint = new Vector3();
  private readonly effects = new Effects(this.scene);
  private readonly objectives = createObjectives(this.scene);
  private readonly players = new Map<string, ReturnType<typeof character>>();
  private weapon: ReturnType<typeof createWeapon> | undefined;
  private current: Hero | undefined;
  private readonly fire = Array.from({ length: 6 }, () => 0);
  private cast = 0;
  private grounded = true;
  private impact = 0;
  private fallSpeed = 0;
  private bank = 0;
  private punch = 0;
  private muzzle: Object3D | undefined;
  private bob = 0;
  private recoil = 0;
  private hurt = 0;
  private zoom = 0;
  private wide = 74;
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({
      alpha: false,
      antialias: true,
      canvas,
      powerPreference: "high-performance",
    });
    this.renderer.autoClear = false;
    this.renderer.info.autoReset = false;
    this.resize();
  }
  stats() {
    const { render, memory } = this.renderer.info;

    return { calls: render.calls, ...memory, triangles: render.triangles };
  }
  resize() {
    const w = innerWidth;
    const h = innerHeight;
    const aspect = w / h;
    this.wide = Math.max(74, Math.min(101, MathUtils.radToDeg(Math.atan(1 / aspect)) * 2));
    this.camera.aspect = aspect;
    this.pov.aspect = aspect;
    this.pov.fov = Math.max(65, MathUtils.radToDeg(Math.atan(0.92 / aspect)) * 2);
    this.pov.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio, Math.sqrt(2_100_000 / (w * h))));
    this.renderer.setSize(w, h, false);
  }
  reset(match: Match) {
    const bots = match.actors.slice(1);

    for (const [key, model] of this.players) {
      if (bots.some((a) => key === `${a.team}-${a.hero}`)) {
        model.actor.reset();
      } else {
        this.scene.remove(model.group);
        releaseRig(model.actor.root);
        model.shadow.material.dispose();
        model.armor.traverse((part) => {
          if (part instanceof Mesh && part.material instanceof MeshBasicMaterial) {
            part.material.dispose();
          }
        });
        this.players.delete(key);
      }
    }

    for (const a of bots) {
      const key = `${a.team}-${a.hero}`;

      if (!this.players.has(key)) {
        const model = character(a.hero, a.team);
        this.players.set(key, model);
        this.scene.add(model.group);
      }
    }

    const { hero } = match.player;

    if (this.weapon && this.current !== hero) {
      releaseRig(this.weapon.root);
      this.hands.clear();
      this.weapon = undefined;
    }

    const weapon = this.weapon ?? createWeapon(hero);

    if (!this.weapon) {
      this.hands.add(weapon.root, this.effects.powers.foreground.mesh);
      this.muzzle = weapon.root.getObjectByName("muzzle");
    }

    this.weapon = weapon;
    this.current = hero;
    weapon.draw();
    this.grounded = true;
    this.impact = 0;
    this.fallSpeed = 0;
    this.bank = 0;
    this.punch = 0;
    this.bob = 0;
    this.cast = 0;
    this.hurt = 0;
    this.recoil = 0;
    this.zoom = 0;
    this.fire.fill(0);
    this.effects.reset();
  }
  event(match: Match, e: SimEvent) {
    this.effects.event(match, e);

    if (e.type === "respawn") {
      const actor = match.actors[e.actor];

      if (e.actor === 0) {
        this.weapon?.draw();
      } else if (actor) {
        this.players.get(`${actor.team}-${actor.hero}`)?.actor.reset();
      }
    }

    if (e.type === "shot") {
      this.fire[e.actor] = 1;

      if (e.actor === 0) {
        const weight = heroes[match.player.hero].interval;
        this.recoil = Math.min(0.01, 0.0015 + weight * 0.012);
        this.punch = Math.min(1.7, weight * 2.5);
      }
    }

    if (e.type === "cast" && e.actor === 0) {
      this.cast = 1;
    }

    if (e.type === "hit" && e.target === 0) {
      this.hurt = Math.min(1, this.hurt + 0.13 + e.amount * 0.007);
    }
  }
  private intoScene(point: Vector3) {
    const scale = this.pov.projectionMatrix.elements[5] / this.camera.projectionMatrix.elements[5];
    point.x *= scale;
    point.y *= scale;

    return this.camera.localToWorld(point);
  }
  private castSocket(match: Match, dt: number, reduced: boolean) {
    const seal = this.effects.powers.hand(match.player, this.weapon?.seal, dt, reduced);

    if (seal) {
      this.intoScene(seal);
    }
  }
  private cameraPose(match: Match, dt: number, reducedMotion: boolean) {
    const p = match.player;
    const speed = Math.hypot(p.vx, p.vz);
    const dead = p.hp <= 0;
    this.bob += dt * speed * 1.9;
    const bob = p.grounded ? Math.sin(this.bob) * Math.min(1, speed / 7) : 0;
    const t = match.elapsed;

    if (!this.grounded && p.grounded) {
      this.impact = Math.min(this.fallSpeed * 0.009, 0.13);
    }

    this.fallSpeed = Math.max(0, -p.vy);
    this.grounded = p.grounded;
    const strafe = p.vx * Math.cos(p.yaw) - p.vz * Math.sin(p.yaw);
    this.bank = MathUtils.damp(this.bank, MathUtils.clamp(-strafe * 0.0016, -0.016, 0.016), 9, dt);
    const rush = p.dash > 0 ? 9 : Math.min(3.5, Math.max(0, speed - 6) * 0.8);
    this.zoom = MathUtils.damp(this.zoom, rush, 14, dt);
    const motion = reducedMotion || dead ? 0 : 1;
    this.camera.fov = this.wide + (this.zoom + this.punch) * motion;
    this.camera.updateProjectionMatrix();
    const height = dead ? Math.max(0.6, 1.62 - (4 - p.respawn) * 2.2) : 1.62;
    const trauma = this.hurt ** 2;
    const rock = this.bank + trauma * Math.cos(t * 40) * 0.017 + bob * 0.003;
    this.camera.position.set(p.x, p.y + height + (bob * 0.021 - this.impact) * motion, p.z);
    this.camera.rotation.set(p.pitch + this.recoil * motion, p.yaw, rock * motion, "YXZ");
    this.camera.updateMatrixWorld();
  }
  draw(match: Match, dt: number, reducedMotion: boolean) {
    const p = match.player;
    const speed = Math.hypot(p.vx, p.vz);
    const dead = p.hp <= 0;
    this.cameraPose(match, dt, reducedMotion);
    this.environment(match, dt, reducedMotion);
    this.objectives(match, reducedMotion);

    for (const a of match.actors) {
      if (a.id === 0) {
        continue;
      }

      const m = this.players.get(`${a.team}-${a.hero}`);

      if (!m) {
        continue;
      }

      m.group.visible = a.hp > 0;

      if (!m.group.visible) {
        continue;
      }

      m.group.position.copy(a);
      m.actor.root.rotation.y = a.yaw;
      m.actor.update(
        dt,
        Math.hypot(a.vx, a.vz),
        !a.grounded,
        this.fire[a.id] ?? 0,
        a.pitch,
        a,
        reducedMotion,
      );

      this.effects.powers.bind(a.id, m.hand);

      if (m.muzzle && (this.fire[a.id] ?? 0) > 0) {
        this.effects.muzzle(a, m.muzzle.getWorldPosition(this.muzzlePoint));
      }

      const altitude = a.y - floor(a, match.court.boxes);
      m.shadow.position.y = 0.014 - altitude;
      m.shadow.material.opacity = 0.21 / (1 + altitude * 0.8);
      const spread = 1 + altitude * 0.13;
      m.shadow.scale.set(spread, spread * 0.73, 1);
      m.armor.visible = a.shield > 0 || a.invulnerable > 0;
      m.armor.rotation.y = reducedMotion ? 0 : match.elapsed * 0.86;
    }

    if (!dead) {
      this.weapon?.update(
        dt,
        speed,
        !p.grounded,
        this.fire[0] ?? 0,
        p.reload / heroes[p.hero].reload,
        this.cast,
        p,
        reducedMotion,
      );

      if (this.muzzle && (this.fire[0] ?? 0) > 0) {
        const tip = this.muzzle.getWorldPosition(this.muzzlePoint);
        this.effects.muzzle(p, this.intoScene(tip));
      }
    }

    this.castSocket(match, dt, reducedMotion);
    this.effects.update(match, dt, reducedMotion);
    this.renderer.info.reset();
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);

    if (!dead) {
      this.renderer.clearDepth();
      this.renderer.render(this.hands, this.pov);
    }

    for (const [i, f] of this.fire.entries()) {
      this.fire[i] = Math.max(0, f - dt / 0.15);
    }

    this.hurt = Math.max(0, this.hurt - dt * 2.6);
    this.impact *= Math.exp(-16 * dt);
    this.punch *= Math.exp(-13 * dt);
    this.cast = Math.max(0, this.cast - dt * 2.5);
    this.recoil = Math.max(0, this.recoil - dt * 0.19);
  }
}
