# `limb-ik.ts`

Copy this file into the project as `src/modules/limb-ik.ts`. Three things the mixer can't do: hold a foot, skate or paw on ground that slopes, steps, tilts or moves, put a hand on a grip, and let a cape, tail or hair swing. Checked in tests: a planted foot slides 0 mm while the body moves on, and the cape hangs the same at 30, 60 and 144 frames a second.

Every frame, in this order:

1. `mixer.update(dt)`, then move the root to where the controller is.
2. Lower the hips by `hipDrop`, smoothed over about 0.1 s, so the lower foot reaches its step.
3. `PlantedFoot.update` for each foot. `down` comes from the clip: mark the contact frames of each walk and run once, or call a foot down while its ankle is within 3 cm of its lowest height in the clip. `ground` is a downward physics ray from 0.5 m above, which answers null over a ledge. `pole` is the way the character faces. Each foot has its own ray and its own `PlantedFoot`: one point between two boots leaves both of them wrong. Where the ground moves, tilts or floats, the controller moves the body with it, as it has to anyway, and `carry` moves the planted spot by the same amount. Skates and skis take `slides: true` and need no `carry`, because they follow the body.
4. `reach` for a hand on a grip, lever or ledge.
5. `SpringChain.update` last, because it follows the body. Call `reset` after a teleport.

Turn foot planting off in the air, in rolls and in ragdolls: pass `down: false`. Skip it for characters under about 80 pixels tall. A foot that must reach further than the leg allows is a hip that sits too high, so check `hipDrop` before the leg.

| Chain            | stiffness | drag | gravity |
| ---------------- | --------- | ---- | ------- |
| Cape, long coat  | 30–45     | 5    | 9.8     |
| Hair, ponytail   | 60–120    | 5    | 6       |
| Animal tail      | 100–200   | 6    | 2       |
| Antenna, feather | 300–500   | 4    | 0       |

A cape needs 3–5 chains side by side with 4–6 bones each. For `collide`, push the point out of a capsule along the spine and one per thigh. Move the wind with noise over time and never hold it still: 1–3 is a breeze, and 10 turns a cape inside out.

Drag is against still air, so a walk alone lays a cape out flat. Let the air travel with the character: add the body's velocity × drag × 0.8 to the wind.

```ts
import { MathUtils, Object3D, Quaternion, Vector3 } from "three";

const a = new Vector3();
const b = new Vector3();
const c = new Vector3();
const toTarget = new Vector3();
const bend = new Vector3();
const knee = new Vector3();
const from = new Vector3();
const to = new Vector3();
const turn = new Quaternion();
const parentTurn = new Quaternion();
const worldTurn = new Quaternion();
const kept = new Quaternion();

const turnWorld = (bone: Object3D, delta: Quaternion) => {
  bone.getWorldQuaternion(worldTurn).premultiply(delta);
  bone.parent?.getWorldQuaternion(parentTurn);
  bone.quaternion.copy(bone.parent ? parentTurn.invert().multiply(worldTurn) : worldTurn);
  bone.updateWorldMatrix(false, true);
};

const aim = (bone: Object3D, end: Vector3, at: Vector3) => {
  bone.getWorldPosition(from);
  to.copy(at).sub(from).normalize();
  from.subVectors(end, from).normalize();
  turnWorld(bone, turn.setFromUnitVectors(from, to));
};

export interface Limb {
  /** Thigh or upper arm. */
  upper: Object3D;
  /** Shin or forearm. */
  lower: Object3D;
  /** Foot or hand. */
  end: Object3D;
}

/**
 * Bends a two-bone limb so its end reaches `target`, after the mixer has posed it. `pole` is the
 * way the knee or elbow points, in world space. A target out of reach is reached for, never
 * stretched to: `maxReach` keeps the joint from locking straight.
 */
export const reach = (
  { end, lower, upper }: Limb,
  target: Vector3,
  pole: Vector3,
  maxReach = 0.995,
) => {
  upper.updateWorldMatrix(true, true);
  upper.getWorldPosition(a);
  lower.getWorldPosition(b);
  end.getWorldPosition(c);

  const top = a.distanceTo(b);
  const bottom = b.distanceTo(c);

  toTarget.copy(target).sub(a);

  const distance = MathUtils.clamp(
    toTarget.length(),
    Math.abs(top - bottom) + 1e-3,
    (top + bottom) * maxReach,
  );

  toTarget.normalize();

  const along = (top * top - bottom * bottom + distance * distance) / (2 * distance);
  const out = Math.sqrt(Math.max(0, top * top - along * along));

  bend.copy(pole).addScaledVector(toTarget, -pole.dot(toTarget)).normalize();
  knee.copy(a).addScaledVector(toTarget, along).addScaledVector(bend, out);
  aim(upper, b, knee);
  end.getWorldPosition(c);
  aim(lower, c, toTarget.multiplyScalar(distance).add(a));
};

export interface Ground {
  height: number;
  normal: Vector3;
}

/** One foot: where it stands and how far it has let go of the clip. */
export class PlantedFoot {
  readonly #lock = new Vector3();
  #weight = 0;
  #planted = false;

  /**
   * Call after the mixer, once per frame. `down` is whether the clip has this foot on the floor.
   * While it is, the foot stays on the spot where it landed, at the ground's own height. `ankle` is
   * the ankle's height above the sole. Set `slides` for skates, skis and sleds, which follow the
   * surface but never hold a spot, and pass `carry`, how far the ground under this foot moved this frame, on
   * ice floes, lifts and ships.
   */
  update(
    limb: Limb,
    {
      ankle,
      carry,
      dt,
      down,
      ground,
      pole,
      slides = false,
    }: {
      ankle: number;
      carry?: Vector3;
      dt: number;
      down: boolean;
      ground: (x: number, z: number) => Ground | null;
      pole: Vector3;
      slides?: boolean;
    },
  ) {
    limb.upper.updateWorldMatrix(true, true);

    const posed = limb.end.getWorldPosition(new Vector3());

    if (carry !== undefined) {
      this.#lock.add(carry);
    }

    const drift = Math.hypot(posed.x - this.#lock.x, posed.z - this.#lock.z);

    if (down && (slides || !this.#planted || drift > 0.35)) {
      this.#lock.copy(posed);
    }

    this.#planted = down;
    this.#weight = MathUtils.damp(this.#weight, down ? 1 : 0, down ? 25 : 12, dt);

    const floor = ground(this.#lock.x, this.#lock.z);

    if (floor === null || this.#weight < 0.01) {
      return;
    }

    const goal = new Vector3(this.#lock.x, floor.height + ankle, this.#lock.z);

    limb.end.getWorldQuaternion(kept);
    reach(limb, posed.lerp(goal, this.#weight), pole);
    turn.setFromUnitVectors(Object3D.DEFAULT_UP, floor.normal);
    kept.premultiply(new Quaternion().slerp(turn, this.#weight));
    turnWorld(limb.end, kept.multiply(limb.end.getWorldQuaternion(new Quaternion()).invert()));
  }
}

/** How far to lower the hips so that the lower foot still reaches. Smooth it before use. */
export const hipDrop = (body: number, left: Ground | null, right: Ground | null, most = 0.35) =>
  Math.max(-most, Math.min(0, (left?.height ?? body) - body, (right?.height ?? body) - body));

interface Link {
  readonly bone: Object3D;
  /** World offset to the next bone, in this bone's own rest pose. */
  readonly offset: Vector3;
  readonly rest: Quaternion;
  readonly pose: Quaternion;
  readonly at: Vector3;
  readonly before: Vector3;
}

/**
 * A cape, tail, hair strand or antenna: bones in a row, each one the parent of the next. The last
 * one only marks the tip.
 */
export class SpringChain {
  readonly #links: Link[];
  readonly #options: { drag?: number; gravity?: number; stiffness?: number };
  readonly #root = new Vector3();
  readonly #turn = new Quaternion();
  #left = 0;

  constructor(
    bones: readonly Object3D[],
    options: { drag?: number; gravity?: number; stiffness?: number } = {},
  ) {
    this.#options = options;
    bones[0]?.updateWorldMatrix(true, true);
    this.#links = bones.slice(0, -1).flatMap((bone, index) => {
      const next = bones[index + 1];

      if (next === undefined) {
        return [];
      }

      const at = next.getWorldPosition(new Vector3());
      const offset = next.position.clone().multiply(bone.getWorldScale(new Vector3()));

      const rest = bone.quaternion.clone();

      return [{ at, before: at.clone(), bone, offset, pose: rest.clone(), rest }];
    });
    this.reset();
  }

  /** After a teleport or a respawn, so that the cape doesn't fly across the map. */
  reset() {
    const place = new Vector3();
    const turned = new Quaternion();

    this.#anchor(place, turned);
    this.#root.copy(place);
    this.#turn.copy(turned);

    for (const { at, before, offset, pose, rest } of this.#links) {
      pose.copy(rest);
      turned.multiply(rest);
      place.add(at.copy(offset).applyQuaternion(turned));
      at.copy(place);
      before.copy(place);
    }
  }

  #anchor(place: Vector3, turned: Quaternion) {
    const first = this.#links[0]?.bone;

    first?.updateWorldMatrix(true, false);
    first?.getWorldPosition(place);
    first?.parent?.getWorldQuaternion(turned);
  }

  /**
   * Call after the mixer. It runs in fixed steps and slides its root along with them, so it hangs
   * the same at 30 and 144 frames a second. `wind` is an acceleration. `collide` moves a point out
   * of the body, in place.
   */
  update(dt: number, wind: Vector3, collide?: (point: Vector3) => void) {
    const { drag = 3, gravity = 9.8, stiffness = 40 } = this.#options;
    const step = 1 / 120;
    const place = new Vector3();
    const turned = new Quaternion();
    const home = new Vector3();
    const next = new Vector3();
    const way = new Vector3();
    const swing = new Quaternion();
    const nowAt = new Vector3();
    const nowTurn = new Quaternion();

    this.#anchor(nowAt, nowTurn);
    this.#left = Math.min(this.#left + dt, 0.1);

    const steps = Math.floor(this.#left / step + 1e-6);

    for (let index = 0; index < steps; index += 1) {
      const share = step / this.#left;

      this.#left -= step;
      place.copy(this.#root.lerp(nowAt, Math.min(1, share)));
      turned.copy(this.#turn.slerp(nowTurn, Math.min(1, share)));

      for (const { at, before, offset, pose, rest } of this.#links) {
        turned.multiply(rest);
        home.copy(offset).applyQuaternion(turned);
        next
          .copy(at)
          .sub(before)
          .multiplyScalar(Math.exp(-drag * step))
          .add(at);
        way.copy(home).add(place).sub(at).multiplyScalar(stiffness).add(wind);
        way.y -= gravity;
        next.addScaledVector(way, step * step);
        collide?.(next);
        before.copy(at);
        at.copy(next).sub(place).setLength(offset.length()).add(place);
        swing.setFromUnitVectors(home.normalize(), way.copy(at).sub(place).normalize());
        pose.copy(turned).invert().multiply(swing).multiply(turned).premultiply(rest);
        turned.premultiply(swing);
        place.copy(at);
      }
    }

    for (const { bone, pose } of this.#links) {
      bone.quaternion.copy(pose);
    }

    this.#links[0]?.bone.updateWorldMatrix(false, true);
  }
}
```
