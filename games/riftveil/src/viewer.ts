import { bakeClip, createAnimationLab, threePose, threeViews } from "@vibedgames/animation-lab";
import type { Clip, Point, Profile } from "@vibedgames/animation-lab";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { jumpTime } from "./arena.ts";
import { heroes } from "./heroes.ts";
import { gaitProfile } from "./motion.ts";
import { limits } from "./posture.ts";
import { fighter, skeleton } from "./regalia.ts";
import { at, fresh } from "./sim.ts";
import type { Fighter } from "./sim.ts";
import { openStudio } from "./view.ts";

const RATE = 120;
const SETTLE = 2;
const FULL_SPEED = 5.6;
const WALK_SPEED = 1.18;
const DASH_SPEED = 27;
const DASH_TIME = 0.17;
const BOLT_TIME = 0.44;
const SPELL_TIME = 0.82;
const HIT_TIME = 0.24;

const BONES = [
  "hips",
  "chest",
  "head",
  "shoulderR",
  "elbowR",
  "thighR",
  "kneeR",
  "ankleR",
  "shoulderL",
  "elbowL",
  "thighL",
  "kneeL",
  "ankleL",
  "wristR",
  "wristL",
] as const;

const LIMITS = new Map([
  ["chest", limits.spine],
  ["head", limits.neck],
  ["shoulder", limits.shoulder],
  ["elbow", limits.elbow],
  ["knee", T.MathUtils.degToRad(145)],
]);

const limited = BONES.flatMap((name) => {
  const limit = LIMITS.get(name.replace(/[LR]$/u, ""));

  return limit === undefined ? [] : [{ name, limit: T.MathUtils.radToDeg(limit) }];
});

const profile: Profile = {
  limits: Object.fromEntries(limited.map(({ name, limit }) => [name, [0, limit + 0.1]])),
};

interface Actor {
  play: (action: string, time: number) => void;
  body: Fighter;
}

interface Move {
  id: string;
  label: string;
  group: string;
  duration: number;
  startVelocity?: readonly [number, number];
  begin?: (actor: Actor) => void;
  events?: { time: number; label: string }[];
  profile?: Profile;
}

const gait = (
  hero: number,
  id: string,
  label: string,
  [side, ahead]: readonly [number, number],
) => {
  const pace = Math.hypot(side, ahead);

  const { cadence, period, strideLength, tilt } = gaitProfile(
    hero,
    pace / FULL_SPEED,
    ahead / FULL_SPEED,
    side / FULL_SPEED,
  );

  return {
    id,
    label,
    group: "Locomotion",
    duration: period,
    startVelocity: [side, ahead],
    profile: {
      loop: true,
      feet: ["toeL", "toeR"],
      contactHeight: 0.004,
      gait: { speed: pace, cadence, stride: strideLength, lean: T.MathUtils.radToDeg(tilt) },
    },
  } satisfies Move;
};

const cast = (id: string, label: string, seconds: number, velocity?: readonly [number, number]) => {
  const move: Move = {
    id: velocity ? `${id}-running` : id,
    label: velocity ? `${label}, running` : label,
    group: "Casts",
    duration: seconds + 0.35,
    begin: ({ play }) => {
      play(id, seconds);
    },
    events: [{ time: seconds, label: "Cast ends" }],
  };

  if (velocity) {
    move.startVelocity = velocity;
  }

  return move;
};

const movesOf = (hero: number) => {
  const slant = FULL_SPEED * Math.SQRT1_2;
  const spell = heroes[hero]?.spells[0].name ?? "Bolt";

  const moves: Move[] = [
    {
      id: "idle",
      label: "Idle",
      group: "Locomotion",
      duration: (2 * Math.PI) / (hero === 1 ? 2.5 : 3.3),
      profile: { loop: true },
    },
    gait(hero, "walk", "Walk", [0, WALK_SPEED]),
    gait(hero, "run", "Run", [0, FULL_SPEED]),
    gait(hero, "retreat", "Retreat", [0, -FULL_SPEED]),
    gait(hero, "strafe-left", "Strafe left", [FULL_SPEED, 0]),
    gait(hero, "strafe-right", "Strafe right", [-FULL_SPEED, 0]),
    gait(hero, "run-diagonal", "Run diagonally", [slant, slant]),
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
    cast("flare", spell, BOLT_TIME),
    cast("flare", spell, BOLT_TIME, [0, FULL_SPEED]),
    cast("nova", "Signature cast", SPELL_TIME),
    cast("storm", "Ground cast", SPELL_TIME),
    cast("hit", "Hit", HIT_TIME),
  ];

  return moves;
};

const toes = (bones: readonly T.Object3D[]) =>
  Object.fromEntries(
    (["L", "R"] as const).map((side) => {
      const toe = new T.Vector3(0, -0.095, 0.2);
      bones.find(({ name }) => name === `ankle${side}`)?.localToWorld(toe);

      return [`toe${side}`, [toe.x, toe.y, toe.z] satisfies Point];
    }),
  );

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
  const sparks: T.Sprite[] = [];

  const spark = (_color: number, _size: number, parent: T.Object3D) => {
    const sprite = new T.Sprite();
    sparks.push(sprite);
    parent.add(sprite);

    return sprite;
  };

  const model = skeleton(new T.Group(), 0, spark, hero);
  const body = newBody(move.startVelocity ?? [0, 0]);
  let time = 0;

  const step = () => {
    const dashing = body.dash > 0;
    const speed = dashing ? DASH_SPEED : 1;
    body.x += body.dx * speed * timestep;
    body.z += body.dz * speed * timestep;
    body.dash = Math.max(0, body.dash - timestep);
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

  move.begin?.({ body, play: model.play });

  return {
    nodes: [model.root, ...model.bones, ...sparks],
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
  let helmet = false;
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
    const sparks: T.Sprite[] = [];

    const model = fighter(
      studio,
      color,
      (c, size, parent) => {
        const sprite = glow(c, size, parent);
        sparks.push(sprite);

        return sprite;
      },
      hero,
    );

    for (const [i, bone] of model.bones.entries()) {
      bone.name = BONES[i] ?? bone.name;
    }

    const lines = new T.SkeletonHelper(model.root);
    lines.visible = false;
    model.root.visible = false;
    studio.add(lines);

    return { ...model, color, lines, nodes: [model.root, ...model.bones, ...sparks] };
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
    model.helmet(helmet);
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
        const contacts = toes(model.bones);

        for (const [i, [px, py, pz]] of Object.values(contacts).entries()) {
          contactShadows[i]?.position.set(px, 0.004, pz);
          contactShadows[i]?.scale.setScalar(Math.max(0, 1 - py * 1.6));
        }

        return {
          rotations,
          points: { ...points, ...contacts },
          travel: [x - origin.x, 0, z - origin.z],
          angles: Object.fromEntries(
            model.bones.map((bone) => [
              bone.name,
              T.MathUtils.radToDeg(bone.quaternion.angleTo(neutral)),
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
    const clips = catalog.get(hero) ?? movesOf(hero).map((move) => clipOf(hero, move));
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
      Helmet: {
        initial: false,
        get: () => helmet,
        set: (enabled) => {
          helmet = enabled;
          shown?.helmet(enabled);
        },
        disabled: () => shown?.color !== Number.parseInt(heroes[1].color.slice(1), 16),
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
