import { bakeClip, createAnimationLab, threePose, threeViews } from "@vibedgames/animation-lab";
import type { Clip, Profile } from "@vibedgames/animation-lab";
import {
  ACESFilmicToneMapping,
  AnimationMixer,
  Bone,
  CircleGeometry,
  Color,
  DirectionalLight,
  Fog,
  GridHelper,
  HemisphereLight,
  LoopOnce,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  SkeletonHelper,
  Vector3,
  WebGLRenderer,
} from "three";
import type { Object3D } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import { gaitWeights, PACE, STRIDE_NAMES, STRIDES, strideLength } from "./soldier/soldier-gait.ts";
import type { Stride } from "./soldier/soldier-gait.ts";
import { SoldierModel } from "./soldier/soldier-model.ts";
import type { Kit, SoldierPose } from "./soldier/soldier-model.ts";
import { CLIP_NAMES, soldierBody } from "./soldier/soldier-rig.ts";
import type { ClipName } from "./soldier/soldier-rig.ts";

const RATE = 120;
const SETTLE = 2;
const SHUFFLE_PACE = 0.8;
const CHEST = 1.25;
const FEET = ["LeftToeBase", "RightToeBase"];

const FLAT = { groundHeight: () => 0, raycast: () => null };

const SOLDIERS = [
  { id: "operator", label: "Operator" },
  { id: "garrison", label: "Garrison" },
] as const satisfies readonly { id: Kit; label: string }[];

type Velocity = readonly [right: number, ahead: number];

const STILL: Velocity = [0, 0];

interface Actor {
  model: SoldierModel;
  pose: SoldierPose;
  velocity: Velocity;
}

interface Move {
  id: string;
  label: string;
  detail?: string;
  group: string;
  duration: number;
  loop?: boolean;
  velocity?: Velocity;
  crouch?: number;
  aiming?: boolean;
  events?: { time: number; label: string }[];
  act?: (actor: Actor, time: number, reached: (at: number) => boolean) => void;
}

const gaitOf = ([right, ahead]: Velocity, crouch: number) => {
  const pace = Math.hypot(right, ahead);
  const heading = Math.atan2(right, ahead);
  const stride = strideLength(gaitWeights(pace, heading, crouch, Math.abs(heading) > 1.9));

  return { pace, period: stride / pace, stride };
};

const moving = (id: string, label: string, velocity: Velocity, crouch = 0) => {
  const { pace, period } = gaitOf(velocity, crouch);

  return {
    id,
    label: `${label}, ${pace.toFixed(1)} m/s`,
    group: "In game: moving",
    duration: period,
    loop: true,
    velocity,
    crouch,
  } satisfies Move;
};

const shot = ({ model, pose }: Actor) => {
  const at = new Vector3(pose.x + 0.12, CHEST, pose.z);
  model.hit(at, new Vector3(0.35, 0, 1).normalize());
};

const kill = (actor: Actor) => {
  shot(actor);
  actor.pose.alive = false;
};

const MOVES: readonly Move[] = [
  { id: "stand", label: "Stand", group: "In game: still", duration: 2 },
  { id: "aim", label: "Aim", group: "In game: still", duration: 2, aiming: true },
  {
    id: "crouched",
    label: "Crouch, aiming",
    group: "In game: still",
    duration: 2,
    crouch: 1,
    aiming: true,
  },
  {
    id: "turn",
    label: "Turn on the spot",
    group: "In game: still",
    duration: 1.4,
    aiming: true,
    act: ({ pose }, time) => {
      pose.yaw = (Math.PI / 2) * Math.min(1, time / 0.5);
    },
  },
  {
    id: "duck",
    label: "Crouch and rise",
    group: "In game: still",
    duration: 1.4,
    aiming: true,
    act: ({ pose }, time) => {
      pose.crouch = Math.max(0, Math.min(1, time / 0.2, (1 - time) / 0.2));
    },
  },
  moving("walking", "Walk", [0, PACE.walk]),
  moving("jogging", "Jog", [0, PACE.jog]),
  moving("sprinting", "Sprint", [0, PACE.sprint]),
  { ...moving("walking-aimed", "Walk, aiming", [0, PACE.walk]), aiming: true },
  { ...moving("backing", "Back away, aiming", [0, -PACE.walk]), aiming: true },
  { ...moving("side-left", "Sidestep left, aiming", [-SHUFFLE_PACE, 0]), aiming: true },
  { ...moving("side-right", "Sidestep right, aiming", [SHUFFLE_PACE, 0]), aiming: true },
  { ...moving("crouch-walking", "Crouch walk", [0, 1.6], 1), aiming: true },
  {
    id: "stop",
    label: "Sprint to a stop",
    group: "In game: moving",
    duration: 0.8,
    velocity: [0, PACE.sprint],
    act: (actor) => {
      actor.velocity = STILL;
    },
  },
  {
    id: "fire",
    label: "Fire a burst",
    group: "In game: combat",
    duration: 1,
    aiming: true,
    events: [0.1, 0.2, 0.3].map((time) => ({ time, label: "Shot" })),
    act: ({ model }, _time, reached) => {
      if (reached(0.1) || reached(0.2) || reached(0.3)) {
        model.fire();
      }
    },
  },
  {
    id: "flinch",
    label: "Take a hit",
    group: "In game: combat",
    duration: 0.9,
    aiming: true,
    events: [{ time: 0.1, label: "Hit" }],
    act: (actor, _time, reached) => {
      if (reached(0.1)) {
        shot(actor);
      }
    },
  },
  {
    id: "death",
    label: "Die standing",
    detail: "Ragdoll. The way it topples is random, so it changes after a reload.",
    group: "In game: combat",
    duration: 2.5,
    aiming: true,
    events: [{ time: 0.1, label: "Killed" }],
    act: (actor, _time, reached) => {
      if (reached(0.1)) {
        kill(actor);
      }
    },
  },
  {
    id: "death-running",
    label: "Die at a run",
    detail: "Ragdoll. The way it topples is random, so it changes after a reload.",
    group: "In game: combat",
    duration: 2.5,
    velocity: [0, PACE.jog],
    events: [{ time: 0.1, label: "Killed" }],
    act: (actor, _time, reached) => {
      if (reached(0.1)) {
        kill(actor);
      }
    },
  },
];

const nodesOf = (root: Object3D) => {
  const nodes: Object3D[] = [];
  root.traverse((node) => {
    nodes.push(node);
  });

  return nodes;
};

const recorder = (kit: Kit, move: Move, timestep: number) => {
  const model = new SoldierModel(kit, move.id, FLAT);
  model.everyFrame = true;

  const actor: Actor = {
    model,
    pose: {
      aiming: move.aiming ?? false,
      alive: true,
      crouch: move.crouch ?? 0,
      pitch: 0,
      x: 0,
      y: 0,
      yaw: 0,
      z: 0,
    },
    velocity: move.velocity ?? STILL,
  };

  const walk = () => {
    const [right, ahead] = actor.velocity;
    actor.pose.x += right * timestep;
    actor.pose.z -= ahead * timestep;
    model.update(actor.pose, timestep);
  };

  const cycles = move.loop === true ? Math.ceil(SETTLE / move.duration) * move.duration : SETTLE;

  for (let i = 0; i < Math.round(cycles / timestep); i += 1) {
    walk();
  }

  let time = 0;

  const step = () => {
    const before = time;
    time += timestep;
    move.act?.(actor, time, (at) => before < at && time >= at);
    walk();
  };

  return { nodes: nodesOf(model.root), start: model.root.position.clone(), step };
};

const light = (scene: Scene) => {
  const key = new DirectionalLight(0xff_f0_dc, 3.2);
  key.position.set(2.5, 5, -3.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -3;
  key.shadow.camera.right = 3;
  key.shadow.camera.top = 3;
  key.shadow.camera.bottom = -3;
  key.shadow.normalBias = 0.02;
  const rim = new DirectionalLight(0x9f_c4_ff, 1.8);
  rim.position.set(-3, 3, 4);

  const floor = new Mesh(
    new CircleGeometry(12, 64).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({ color: 0x4a_52_58, roughness: 0.95 }),
  );

  floor.receiveShadow = true;
  scene.add(key, rim, new HemisphereLight(0xc6_d6_e6, 0x6b_62_58, 2.4), floor);
};

const soldier = (kit: Kit, scene: Scene) => {
  const { root } = new SoldierModel(kit, kit, FLAT);
  const nodes = nodesOf(root);
  const bones = nodes.filter((node) => node instanceof Bone);
  const carbine = root.getObjectByName("carbine");
  const lines = new SkeletonHelper(root);
  const mixer = new AnimationMixer(root);
  root.visible = false;
  lines.visible = false;
  scene.add(root, lines);

  const bind = bones.map((bone) => ({
    bone,
    position: bone.position.clone(),
    turn: bone.quaternion.clone(),
  }));

  const rest = () => {
    mixer.stopAllAction();
    root.position.set(0, 0, 0);
    root.quaternion.identity();

    for (const { bone, position, turn } of bind) {
      bone.position.copy(position);
      bone.quaternion.copy(turn);
    }

    if (carbine) {
      carbine.visible = false;
    }
  };

  const pose = () => {
    root.updateMatrixWorld(true);

    return threePose(bones);
  };

  return { lines, mixer, nodes, pose, rest, root };
};

type Soldier = ReturnType<typeof soldier>;

const headingOf: (name: Stride) => Velocity = (name) => {
  if (name.endsWith("left")) {
    return [-1, 0];
  }

  if (name.endsWith("right")) {
    return [1, 0];
  }

  return [0, name.endsWith("back") ? -1 : 1];
};

const locomotion = (speed: number, stride: number) =>
  ({
    loop: true,
    feet: FEET,
    contactHeight: 0.015,
    gait: { speed, cadence: (120 * speed) / stride, stride, lean: 0 },
  }) satisfies Profile;

const sourceClip = (kit: Kit, name: ClipName, body: Soldier, show: () => void) => {
  const animation = soldierBody(kit).clips[name];
  const { duration } = animation;
  const stride = STRIDE_NAMES.find((candidate) => candidate === name);
  const length = stride ? STRIDES[stride].length : 0;
  const [right, ahead] = stride ? headingOf(stride) : STILL;

  return {
    id: name,
    label: name,
    group: "Source clips",
    duration,
    profile: stride ? locomotion(length / duration, length) : {},
    seek: (seconds) => {
      show();
      body.rest();
      const action = body.mixer.clipAction(animation).reset().setLoop(LoopOnce, 1).play();
      action.clampWhenFinished = true;
      action.time = seconds;
      body.mixer.update(0);
      const covered = (length * seconds) / duration;

      return { ...body.pose(), travel: [right * covered, 0, -ahead * covered] };
    },
  } satisfies Clip;
};

const gameClip = (kit: Kit, move: Move, body: Soldier, show: () => void) => {
  const timestep = move.duration / Math.max(2, Math.round(move.duration * RATE));
  const origin = new Vector3();
  const velocity = move.velocity ?? STILL;
  const { pace, stride } = gaitOf(velocity, move.crouch ?? 0);

  const clip = bakeClip(move.id, {
    duration: move.duration,
    timestep,
    nodes: body.nodes,
    record: () => {
      const run = recorder(kit, move, timestep);
      origin.copy(run.start);

      return run;
    },
    sample: () => {
      const { x, z } = body.root.position;
      body.root.position.set(0, 0, 0);

      return { ...body.pose(), travel: [x - origin.x, 0, z - origin.z] };
    },
  });

  return {
    ...clip,
    label: move.label,
    detail: move.detail ?? "",
    group: move.group,
    events: move.events ?? [],
    profile: move.loop === true ? locomotion(pace, stride) : {},
    seek: (seconds) => {
      const pose = clip.seek(seconds);
      show();

      return pose;
    },
  } satisfies Clip;
};

const openStage = (canvas: HTMLCanvasElement) => {
  const renderer = new WebGLRenderer({ antialias: true, canvas });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  scene.background = new Color(0x72_7f_88);
  scene.fog = new Fog(0x72_7f_88, 7, 13);
  light(scene);
  const grid = new GridHelper(12, 24, 0xff_b3_47, 0x6e_79_80);
  grid.position.y = 0.002;
  grid.visible = false;
  scene.add(grid);
  const camera = new PerspectiveCamera(32, 1, 0.05, 60);
  const orbit = new OrbitControls(camera, canvas);

  const fit = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 0.8 ? 44 : 32;
    camera.updateProjectionMatrix();
  };

  fit();
  addEventListener("resize", fit);

  return { camera, grid, orbit, renderer, scene };
};

/** The soldier viewer behind `?viewer=1`. The rig must have loaded. */
export const startViewer = () => {
  document.querySelector("#boot")?.remove();
  const canvas = document.querySelector("canvas");

  if (!canvas) {
    throw new Error("viewer: no canvas");
  }

  const { camera, grid, orbit, renderer, scene } = openStage(canvas);
  let bonesVisible = false;
  let shown: Soldier | undefined;
  let draw: (() => void) | undefined;

  const roster = SOLDIERS.map(({ id, label }) => {
    const body = soldier(id, scene);

    const show = () => {
      if (shown && shown !== body) {
        shown.root.visible = false;
        shown.lines.visible = false;
      }

      shown = body;
      body.root.visible = true;
      body.lines.visible = bonesVisible;
    };

    const clips = [
      ...MOVES.map((move) => gameClip(id, move, body, show)),
      ...CLIP_NAMES.map((name) => sourceClip(id, name, body, show)),
    ];

    return { id, label, clips: () => clips };
  });

  const stage = threeViews(camera, orbit, { distance: 4.7, facing: Math.PI, target: [0, 0.82, 0] });
  stage.views["Three-quarter"]();

  const lab = createAnimationLab({
    ...stage,
    title: "Strikeforce",
    canvas,
    characters: roster,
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

  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    lab.tick(Math.min(0.1, Math.max(0, now - last) / 1000));
    last = now;
    orbit.update();
    renderer.render(scene, camera);
    const pending = draw;
    draw = undefined;
    pending?.();
  });
};
