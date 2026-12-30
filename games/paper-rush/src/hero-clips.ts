import { bakeClip, threePose } from "@vibedgames/animation-lab";
import type { Clip, Point, Profile } from "@vibedgames/animation-lab";
import { Bone, MathUtils, Vector3 } from "three";
import type { Object3D } from "three";
import { kit } from "./kit.ts";
import { createHero, stride } from "./models.ts";
import { Match } from "./sim.ts";
import { heroes } from "./roster.ts";
import type { Hero } from "./roster.ts";

const pace = 7;
const step = 1 / 60;
const cue = 12;

interface Move {
  id: string;
  label: string;
  duration: number;
  x?: number;
  z?: number;
  event?: string;
}

const actions = (hero: Hero) => {
  const { ability, gun, shift } = kit(hero);
  const { reload } = heroes[hero];
  const cycle = stride / pace;

  return [
    { id: "idle", label: "Idle", duration: 2 },
    { id: "run", label: "Run", z: -pace, duration: cycle },
    { id: "back", label: "Backpedal", z: pace, duration: cycle },
    { id: "strafe", label: "Strafe", x: pace, duration: cycle },
    { id: "jump", label: "Jump", duration: 1.4, event: "Takeoff" },
    { id: "fire", label: gun[1], duration: 0.85, event: "Shot" },
    { id: "reload", label: "Reload", duration: reload + 0.5, event: "Reload" },
    { id: "cast", label: ability[1], duration: 1.1, event: "Cast" },
    { id: "shift", label: shift[1], duration: 1.7, event: "Cast" },
    { id: "hit", label: "Hit reaction", duration: 0.85, event: "Hit" },
  ] satisfies Move[];
};

const rig = (hero: Hero, team: number) => {
  const model = createHero(hero, team);
  const { root } = model;
  const nodes: Object3D[] = [];
  root.traverse((part) => nodes.push(part));
  const bones = nodes.filter((part) => part instanceof Bone);

  return { model, root, nodes, bones };
};

type Rig = ReturnType<typeof rig>;

const record = (hero: Hero, { model, nodes, root }: Rig, move: Move) => {
  const game = new Match(hero, 1);
  const actor = game.player;
  game.actors.length = 1;
  actor.ammo -= 1;
  model.reset();

  let frame = -60;
  let flash = 0;

  const advance = () => {
    frame += 1;
    const action = frame === cue ? move.id : "";
    game.events.length = 0;
    game.step(step, {
      ability: action === "cast",
      fire: action === "fire",
      jump: action === "jump",
      reload: action === "reload",
      shift: action === "shift",
      forward: 0,
      right: 0,
      yaw: 0,
      pitch: 0,
    });

    if (action === "hit") {
      actor.lastHit = game.elapsed;
    }

    actor.vx = move.x ?? actor.vx;
    actor.vz = move.z ?? actor.vz;
    const speed = Math.hypot(actor.vx, actor.vz);
    flash = game.events.some((event) => event.type === "shot")
      ? 1
      : Math.max(0, flash - step / 0.15);
    model.update(step, speed, !actor.grounded, flash, actor.pitch, actor);
    root.position.y = actor.y;
  };

  for (let i = 0; i < 60; i += 1) {
    advance();
  }

  return { nodes, step: advance };
};

const limits = {
  LeftForeArm: [0, 155],
  RightForeArm: [0, 155],
  LeftLeg: [0, 155],
  RightLeg: [0, 155],
  LeftHand: [-35, 25],
  RightHand: [-35, 25],
} satisfies Profile["limits"];

const anglesAt = (points: Record<string, Point>) => {
  const angles: Record<string, number> = {};

  for (const side of ["Left", "Right"]) {
    const point = (name: string) => {
      const value = points[side + name];

      if (!value) {
        throw new Error(`Missing joint ${side}${name}`);
      }

      return new Vector3(...value);
    };

    const axis = (a: string, b: string) => point(b).sub(point(a)).normalize();
    const forearm = axis("ForeArm", "Hand");
    const fingers = axis("Hand", "HandMiddle1");
    const thumbSide = axis("HandPinky1", "HandIndex1").projectOnPlane(fingers).normalize();
    const deviation = Math.asin(MathUtils.clamp(-forearm.dot(thumbSide), -1, 1));
    angles[`${side}Hand`] = MathUtils.radToDeg(deviation);
    angles[`${side}ForeArm`] = MathUtils.radToDeg(axis("Arm", "ForeArm").angleTo(forearm));
    angles[`${side}Leg`] = MathUtils.radToDeg(axis("UpLeg", "Leg").angleTo(axis("Leg", "Foot")));
  }

  return angles;
};

const clipOf = (hero: Hero, body: Rig, move: Move) => {
  const { id, duration, label, x = 0, z = 0 } = move;
  const running = x !== 0 || z !== 0;

  const profile: Profile = running
    ? {
        limits,
        loop: true,
        gait: { speed: pace, cadence: 120 / duration, stride, lean: 0 },
        feet: body.bones.filter((bone) => bone.name.endsWith("ToeBase")).map((bone) => bone.name),
        contactHeight: 0.005,
      }
    : { limits };

  const clip = bakeClip(id, {
    duration,
    nodes: body.nodes,
    timestep: step,
    record: () => record(hero, body, move),
    sample: (time) => {
      body.root.updateMatrixWorld(true);
      const pose = threePose(body.bones);
      const { Hips, Spine2 } = pose.points;

      if (time === 0 && profile.gait && Hips && Spine2) {
        profile.gait.lean = MathUtils.radToDeg(
          Math.atan2(Hips[2] - Spine2[2], Spine2[1] - Hips[1]),
        );
      }

      return { ...pose, angles: anglesAt(pose.points), travel: [x * time, 0, z * time] };
    },
  });

  return {
    ...clip,
    label,
    profile,
    group: move.event !== undefined && id !== "jump" ? "Combat" : "Movement",
    events: move.event === undefined ? [] : [{ time: cue * step, label: move.event }],
  } satisfies Clip;
};

export const heroClips = (hero: Hero, team: number) => {
  const body = rig(hero, team);

  return { root: body.root, clips: actions(hero).map((move) => clipOf(hero, body, move)) };
};
