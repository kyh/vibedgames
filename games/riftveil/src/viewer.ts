import { bakeClip, createAnimationLab, threePose, threeViews } from "@vibedgames/animation-lab";
import type { Clip, Profile } from "@vibedgames/animation-lab";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { jumpHeight, jumpTime } from "./arena.ts";
import { castDuration } from "./casting.ts";
import { heroes } from "./heroes.ts";
import { fighter } from "./regalia.ts";
import { hitTime } from "./reaction.ts";
import { at, fresh } from "./sim.ts";
import type { Fighter } from "./sim.ts";
import { openStudio } from "./view.ts";

const RATE = 120;
const SETTLE = 2;
const FULL_SPEED = 5.6;
const WALK_SPEED = 1.5;
const DASH_SPEED = 27;
const DASH_TIME = 0.17;

type Model = ReturnType<typeof fighter>;

const feet = ["mixamorigLeftToeBase", "mixamorigRightToeBase"];

const profile: Profile = {
  limits: {
    mixamorigLeftLeg: [0, 145.1],
    mixamorigRightLeg: [0, 145.1],
    mixamorigLeftHand: [-13.76, 13.76],
    mixamorigRightHand: [-13.76, 13.76],
  },
};

const track = ({ root }: Model) => {
  const nodes: T.Object3D[] = [root, ...root.children];
  const bones: T.Object3D[] = [];
  root.traverse((node) => {
    if (node instanceof T.Bone) {
      bones.push(node);
      nodes.push(node);
    } else if (node instanceof T.Sprite) {
      nodes.push(node);
    }
  });

  return { bones, nodes };
};

interface Actor {
  play: Model["play"];
  body: Fighter;
}

interface Move {
  id: string;
  label: string;
  group: string;
  duration: number;
  startVelocity?: readonly [number, number];
  begin?: (actor: Actor) => void;
  secondLift?: number;
  events?: { time: number; label: string }[];
  profile?: Profile;
}

const gait = (
  cycle: Model["cycle"],
  id: string,
  label: string,
  [side, ahead]: readonly [number, number],
) => {
  const pace = Math.hypot(side, ahead);
  const period = cycle(pace, ahead < 0);

  return {
    id,
    label,
    group: "Locomotion",
    duration: period,
    startVelocity: [side, ahead],
    profile: {
      loop: true,
      feet,
      contactHeight: 0.004,
      gait: { speed: pace, cadence: 120 / period, stride: pace * period, lean: 0 },
    },
  } satisfies Move;
};

const cast = (model: Model, id: string, label: string, velocity?: readonly [number, number]) => {
  const seconds = id === "blink" ? 0.3 : castDuration(id);

  const move: Move = {
    id: velocity ? `${id}-running` : id,
    label: velocity ? `${label}, running` : label,
    group: "Casts",
    duration: seconds + 0.35,
    begin: ({ play }) => {
      play(id, seconds);
    },
    events: [
      { time: model.release(id, seconds), label: "Release pose" },
      { time: seconds, label: "Cast ends" },
    ],
  };

  if (velocity) {
    move.startVelocity = velocity;
  }

  return move;
};

const movesOf = (hero: number, model: Model) => {
  const { cycle } = model;
  const slant = FULL_SPEED * Math.SQRT1_2;
  const spell = heroes[hero]?.spells[0].name ?? "Bolt";

  const takeoff = jumpTime * 0.5;

  const moves: Move[] = [
    {
      id: "idle",
      label: "Idle",
      group: "Locomotion",
      duration: cycle(0),
      profile: { loop: true },
    },
    gait(cycle, "walk", "Walk", [0, WALK_SPEED]),
    gait(cycle, "run", "Run", [0, FULL_SPEED]),
    gait(cycle, "retreat", "Retreat", [0, -FULL_SPEED]),
    gait(cycle, "strafe-left", "Strafe left", [FULL_SPEED, 0]),
    gait(cycle, "strafe-right", "Strafe right", [-FULL_SPEED, 0]),
    gait(cycle, "run-diagonal", "Run diagonally", [slant, slant]),
    {
      id: "stop",
      label: "Run to a stop",
      group: "Locomotion",
      duration: 0.6,
      startVelocity: [0, FULL_SPEED],
      begin: ({ body }) => {
        body.dx = 0;
        body.dz = 0;
      },
    },
    {
      id: "jump",
      label: "Jump",
      group: "Evade",
      duration: jumpTime + 0.35,
      begin: ({ body }) => {
        body.air = jumpTime;
        body.jumpCd = 1.25;
      },
      events: [{ time: jumpTime, label: "Land" }],
    },
    {
      id: "double-jump",
      label: "Double jump",
      group: "Evade",
      duration: takeoff + jumpTime + 0.35,
      begin: ({ body }) => {
        body.air = jumpTime;
        body.jumpCd = 1.25;
      },
      secondLift: takeoff,
      events: [
        { time: takeoff, label: "Second lift" },
        { time: takeoff + jumpTime, label: "Land" },
      ],
    },
    {
      id: "dash",
      label: "Dash",
      group: "Evade",
      duration: 0.6,
      begin: ({ body }) => {
        body.dash = DASH_TIME;
        body.dz = 1;
      },
      events: [{ time: DASH_TIME, label: "Dash ends" }],
    },
    cast(model, "flare", spell),
    cast(model, "flare", spell, [0, FULL_SPEED]),
    cast(model, "nova", "Signature cast"),
    cast(model, "storm", "Ground cast"),
    {
      id: "hit",
      label: "Hit",
      group: "Reactions",
      duration: hitTime + 0.35,
      begin: ({ play }) => {
        play("hit", hitTime, undefined, { pushX: 21, pushZ: -18 });
      },
      events: [
        { time: hitTime * 0.26, label: "Recoil" },
        { time: hitTime * 0.64, label: "Brace" },
        { time: hitTime, label: "Recovered" },
      ],
    },
  ];

  if (heroes[hero]?.spells[1].kind === "blink") {
    moves.push({ ...cast(model, "blink", "Blink arrival"), group: "Evade" });
  }

  if (heroes[hero]?.spells.some((skill) => skill.kind === "ward") === true) {
    moves.push(cast(model, "ward", "Ward"));
  }

  return moves;
};

const newBody = ([dx, dz]: readonly [number, number]) => ({
  ...at(fresh().p, 0),
  x: 0,
  z: 0,
  fx: 0,
  fz: 1,
  dx,
  dz,
});

const recorder = (hero: number, move: Move, timestep: number) => {
  const model = fighter(
    new T.Scene(),
    0,
    (_color, _size, parent) => {
      const sprite = new T.Sprite();
      parent.add(sprite);

      return sprite;
    },
    hero,
  );

  const body = newBody(move.startVelocity ?? [0, 0]);
  let time = 0;
  let secondLift = Infinity;

  const step = () => {
    const dashing = body.dash > 0;
    const speed = dashing ? DASH_SPEED : 1;
    body.x += body.dx * speed * timestep;
    body.z += body.dz * speed * timestep;
    body.dash = Math.max(0, body.dash - timestep);

    if (time >= secondLift) {
      secondLift = Infinity;
      body.airStart = jumpHeight(body.air);
      body.doubleJumped = true;
      body.air = jumpTime;
      body.jumpCd = 1.25;
    }

    body.air = Math.max(0, body.air - timestep);
    body.jumpCd = Math.max(0, body.jumpCd - timestep);

    if (dashing && body.dash === 0) {
      body.dz = 0;
    }

    time += timestep;
    model.draw(body, timestep, time);
  };

  const cycles = move.profile?.loop === true ? Math.ceil(SETTLE / move.duration) : 0;
  const settle = Math.round((cycles > 0 ? cycles * move.duration : SETTLE) / timestep);

  for (let i = 0; i < settle; i += 1) {
    step();
  }

  if (move.profile?.gait) {
    const hip = model.root.getObjectByName("mixamorigHips");
    const chest = model.root.getObjectByName("mixamorigSpine2");

    if (hip && chest) {
      const torso = chest
        .getWorldPosition(new T.Vector3())
        .sub(hip.getWorldPosition(new T.Vector3()));

      move.profile.gait.lean = T.MathUtils.radToDeg(Math.atan2(torso.z, torso.y));
    }
  }

  secondLift = time + (move.secondLift ?? Infinity);
  move.begin?.({ body, play: model.play.bind(model) });

  return {
    nodes: track(model).nodes,
    start: model.root.position.clone(),
    step,
  };
};

/** The fighter viewer behind `?viewer=1`. */
export const startViewer = () => {
  const { glow, renderer, studio, tint } = openStudio();
  const canvas = renderer.domElement;
  const camera = new T.PerspectiveCamera(32, 1, 0.05, 60);
  const orbit = new OrbitControls(camera, canvas);
  const grid = new T.GridHelper(6, 24, 0x8f_a6_d8, 0x33_42_66);
  const neutral = new T.Quaternion();
  const models = new Map<number, ReturnType<typeof stand>>();
  let shown: ReturnType<typeof stand> | undefined;
  let bonesVisible = false;
  let draw: (() => void) | undefined;
  grid.visible = false;
  studio.add(grid);

  const contactShadows = [0, 1].map(() => {
    const shadow = new T.Mesh(
      new T.CircleGeometry(0.2, 24).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: 0, depthWrite: false, opacity: 0.6, transparent: true }),
    );

    studio.add(shadow);

    return shadow;
  });

  const stand = (hero: number) => {
    const color = Number.parseInt((heroes[hero]?.color ?? "#ffffff").slice(1), 16);
    const model = fighter(studio, color, glow, hero);
    const lines = new T.SkeletonHelper(model.root);
    lines.visible = false;
    model.root.visible = false;
    studio.add(lines);

    return { ...model, ...track(model), color, lines };
  };

  const modelOf = (hero: number) => {
    const model = models.get(hero) ?? stand(hero);
    models.set(hero, model);

    return model;
  };

  const show = (hero: number) => {
    const model = modelOf(hero);

    if (shown !== model) {
      if (shown) {
        shown.root.visible = false;
        shown.lines.visible = false;
      }

      shown = model;
      model.root.visible = true;
      tint(model.color);
    }

    model.lines.visible = bonesVisible;
  };

  const clipOf = (hero: number, move: Move) => {
    const steps = Math.max(2, Math.round(move.duration * RATE));
    const timestep = move.duration / steps;
    const origin = new T.Vector3();
    const model = modelOf(hero);

    const clip = bakeClip(move.id, {
      duration: move.duration,
      timestep,
      nodes: model.nodes,
      record: () => {
        const run = recorder(hero, move, timestep);
        origin.copy(run.start);

        return run;
      },
      sample: () => {
        const { x, z } = model.root.position;
        model.root.position.setX(0).setZ(0);
        model.root.updateMatrixWorld(true);

        const { points, rotations } = threePose(model.bones);

        for (const [i, name] of feet.entries()) {
          const point = points[name];

          if (!point) {
            throw new Error(`Missing toe joint ${name}`);
          }

          const [px, py, pz] = point;
          contactShadows[i]?.position.set(px, 0.004, pz);
          contactShadows[i]?.scale.setScalar(Math.max(0, 1 - py * 1.6));
        }

        return {
          rotations,
          points,
          travel: [x - origin.x, 0, z - origin.z],
          angles: Object.fromEntries(
            model.bones.map((bone) => [
              bone.name,
              T.MathUtils.radToDeg(
                bone.name.endsWith("Hand")
                  ? new T.Euler().setFromQuaternion(bone.quaternion, "YXZ").z
                  : bone.quaternion.angleTo(neutral),
              ),
            ]),
          ),
        };
      },
    });

    return {
      ...clip,
      seek: (seconds) => {
        show(hero);

        return clip.seek(seconds);
      },
      label: move.label,
      group: move.group,
      events: move.events ?? [],
      profile: { ...profile, ...move.profile },
    } satisfies Clip;
  };

  const catalog = new Map<number, Clip[]>();

  const clipsOf = (hero: number) => {
    const clips =
      catalog.get(hero) ?? movesOf(hero, modelOf(hero)).map((move) => clipOf(hero, move));

    catalog.set(hero, clips);

    return clips;
  };

  const stage = threeViews(camera, orbit, { distance: 4.7, target: [0, 0.86, 0] });
  stage.views["Three-quarter"]();

  const lab = createAnimationLab({
    ...stage,
    title: "Riftveil",
    canvas,
    characters: heroes.map((hero, i) => ({
      id: hero.name.toLowerCase(),
      label: hero.name,
      detail: hero.title,
      clips: () => clipsOf(i),
    })),
    toggles: {
      Skeleton: {
        overlay: true,
        initial: false,
        get: () => bonesVisible,
        set: (enabled) => {
          bonesVisible = enabled;

          if (shown) {
            shown.lines.visible = enabled;
          }
        },
      },
      "Ground grid": {
        overlay: true,
        initial: false,
        get: () => grid.visible,
        set: (enabled) => {
          grid.visible = enabled;
        },
      },
    },
    controls: {
      Menu: () => {
        location.href = location.pathname;
      },
    },
    info: () => "Drag to orbit · wheel to zoom",
    afterRender: (next) => {
      draw = next;
    },
  });

  const fit = () => {
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 0.8 ? 44 : 32;
    camera.updateProjectionMatrix();
  };

  fit();
  addEventListener("resize", fit);

  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    lab.tick(Math.min(0.1, Math.max(0, now - last) / 1000));
    last = now;
    orbit.update();
    const settle = stage.follow(shown?.root.position.y ?? 0);
    renderer.render(studio, camera);
    settle();
    const pending = draw;
    draw = undefined;
    pending?.();
  });
};
