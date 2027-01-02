import * as T from "three";
import { altitude, arenaRadius, moveWithCover } from "./arena.ts";
import { footShadow } from "./contact.ts";
import { createMovement } from "./fx/movement.ts";
import { createStates } from "./fx/states.ts";
import { death, elementOf, revive } from "./fx/death.ts";
import type { Body, Stage } from "./fx/types.ts";
import { fighter } from "./regalia.ts";
import { projectSilhouette } from "./silhouette.ts";
import type { CombatEvent, Fighter, Game } from "./state.ts";

const isSkin = (node: T.Object3D): node is T.SkinnedMesh => node instanceof T.SkinnedMesh;

/** From a push in metres a second to 0 for a scratch and 1 for the heaviest blow. */
export const forceOf = ({ pushX = 0, pushZ = 0, heavy }: CombatEvent) => {
  const power = Math.hypot(pushX, pushZ);

  return heavy === true
    ? 0.66 + 0.34 * T.MathUtils.clamp((power - 26) / 40, 0, 1)
    : Math.min(0.62, 0.06 + power / 44);
};

const build = (stage: Stage, seat: number, hero: number, color: number) => {
  const avatar = fighter(stage.scene, color, hero);
  const details: ReturnType<typeof projectSilhouette>[] = [];
  const skins: T.SkinnedMesh[] = [];
  avatar.root.traverse((node) => {
    if (isSkin(node)) {
      skins.push(node);
      node.receiveShadow = true;
    }
  });

  for (const skin of skins) {
    details.push(projectSilhouette(skin, stage.low));
  }

  const { root } = avatar;

  const body: Body = {
    index: seat,
    model: root,
    alive: true,
    foot: (out) => out.set(root.position.x, 0, root.position.z),
    chest: avatar.chest,
    head: avatar.head,
    hand: avatar.hand,
    forward: (out) => out.set(0, 0, 1),
  };

  const facing = new T.Vector3(0, 0, 1);
  body.forward = (out) => out.copy(facing);

  return {
    hero,
    avatar,
    body,
    facing,
    details,
    states: createStates(stage, body),
    movement: createMovement(stage, body, color),
  };
};

interface Fall {
  a: Fighter;
  age: number;
  vx: number;
  vz: number;
  drowned: boolean;
}

const way = new T.Vector3();
const at = new T.Vector3();

/**
 * One seat: its model, what lingers on it, and its body after it falls.
 *
 * `spot` is where the model is: a hold or a fall sets it apart from where the rules have the fighter.
 * `freeze` holds the pose for a blow, and with `rooted` the place too. It catches up afterwards.
 */
export const createUnit = (stage: Stage, seat: number, color: number) => {
  const built = new Map<number, ReturnType<typeof build>>();
  const shadow = footShadow(stage.scene, stage.ground);
  let current: ReturnType<typeof build> | undefined;
  let fall: Fall | undefined;
  let freeze = 0;
  let still = 0;
  const spot = new T.Vector3();
  const lag = new T.Vector3();

  const settle = (x: number, y: number, z: number, dt: number) => {
    if (still > 0) {
      lag.copy(spot).sub(at.set(x, y, z));
    } else {
      lag.multiplyScalar(Math.exp(-26 * dt));
    }

    if (lag.lengthSq() > 12) {
      lag.setScalar(0);
    }

    still = Math.max(0, still - dt);

    return spot.set(x, y, z).add(lag);
  };

  const wear = (hero: number) => {
    if (current?.hero === hero) {
      return current;
    }

    if (current) {
      current.avatar.root.removeFromParent();
      current.movement.clear();
    }

    current = built.get(hero) ?? build(stage, seat, hero, color);
    built.set(hero, current);
    stage.scene.add(current.avatar.root);
    shadow.bind(current.avatar.root);

    return current;
  };

  const drop = (one: Fall, dt: number, s: Game) => {
    const { a } = one;
    one.age += dt;
    a.hop = Math.max(0, a.hop - dt);
    const slow = Math.exp(-dt * (a.hop > 0 ? 1.6 : 6));
    moveWithCover(a, one.vx * dt, one.vz * dt, s.coverHp);
    one.vx *= slow;
    one.vz *= slow;

    if (!one.drowned && a.hop === 0 && Math.hypot(a.x, a.z) > s.r + 0.2) {
      one.drowned = true;
      death(stage, { body: wear(a.kit).body, element: "lava", way, wait: 0 });
    }
  };

  return {
    get body() {
      if (!current) {
        throw new Error(`Seat ${seat} has no fighter`);
      }

      return current.body;
    },
    spot,
    wear,
    freeze(seconds: number, rooted: boolean) {
      freeze = Math.max(freeze, seconds);
      still = Math.max(still, rooted ? seconds : 0);
    },
    cast(kind: string, windup: number) {
      current?.avatar.cast(kind, windup);
    },
    hurt(e: CombatEvent) {
      const { pushX = 0, pushZ = 0, heavy } = e;
      current?.avatar.hurt({ pushX, pushZ, force: forceOf(e), heavy: heavy === true });
    },
    victory() {
      current?.avatar.victory();
    },
    die(e: CombatEvent, a: Fighter, killer: number | undefined) {
      if (!current) {
        return;
      }

      const { pushX = 0, pushZ = 0, spell = "" } = e;
      const force = forceOf(e);
      const power = Math.hypot(pushX, pushZ);
      way.set(power > 0.1 ? pushX : -a.fx, 0, power > 0.1 ? pushZ : -a.fz).normalize();
      const speed = Math.min(15, 1.5 + power * 0.32);
      const thrown = force > 0.62;
      fall = {
        a: {
          ...a,
          h: 0,
          dx: 0,
          dz: 0,
          air: 0,
          hop: thrown ? 0.62 : 0,
          hopTime: 0.62,
          hopApex: 0.8 + force * 1.1,
          reel: 0,
        },
        age: 0,
        vx: way.x * speed,
        vz: way.z * speed,
        drowned: false,
      };
      current.avatar.die({ pushX: way.x * power, pushZ: way.z * power, force, spell });
      current.body.alive = false;

      if (spell !== "lava" && Math.hypot(a.x, a.z) < arenaRadius) {
        const element = killer === undefined ? "ember" : elementOf(killer);
        death(stage, { body: current.body, element, way, wait: thrown ? 0.6 : 0.3 });
      }
    },
    draw(a: Fighter, s: Game, dt: number, distance: number, constrained: boolean) {
      const one = wear(a.kit);
      const { avatar, body } = one;

      if (a.h > 0 && fall) {
        fall = undefined;
        revive(stage, body);
        avatar.revive();
        one.movement.clear();
      }

      const beat = freeze > 0 ? 0 : dt;
      freeze = Math.max(0, freeze - dt);

      if (fall) {
        drop(fall, beat, s);
      }

      const truth = fall ? fall.a : a;
      const outside = a.h > 0 && a.leap === 0 && Math.hypot(a.x, a.z) > s.r + 0.1;
      const sunk = (outside ? -0.28 : 0) - (fall?.drowned === true ? Math.min(2.4, fall.age) : 0);
      const place = settle(truth.x, altitude(truth) + sunk, truth.z, dt);
      const shown = { ...truth, x: place.x, z: place.z };
      one.facing.set(shown.fx, 0, shown.fz);
      body.alive = a.h > 0;
      avatar.root.visible = a.h > 0 || fall !== undefined;
      avatar.draw(shown, beat, s.t, place.y);
      avatar.root.updateMatrixWorld();

      for (const select of one.details) {
        select?.(distance, constrained);
      }

      one.states.update(a, dt);
      one.movement.update(shown, dt);
      shadow.patch.visible = a.h > 0 && !outside && a.aura !== "shroud";
      shadow.place(shown.x, shown.z);
    },
    clear() {
      fall = undefined;
      freeze = 0;
      still = 0;
      lag.setScalar(0);

      if (current) {
        revive(stage, current.body);
        current.avatar.revive();
        current.movement.clear();
        current.body.alive = true;
      }
    },
  };
};
