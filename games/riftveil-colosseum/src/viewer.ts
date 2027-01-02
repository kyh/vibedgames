import { bakeClip, createAnimationLab, threePose, threeViews } from "@vibedgames/animation-lab";
import type { Clip, Profile } from "@vibedgames/animation-lab";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { jumpTime } from "./arena.ts";
import { heroes } from "./heroes.ts";
import type { Spell } from "./heroes.ts";
import { fullSpeed } from "./motion/gait.ts";
import { personas } from "./motion/moves/all.ts";
import { rehearsal, ways } from "./motion/rehearsal.ts";
import type { Rehearsal } from "./motion/rehearsal.ts";
import { fighter } from "./regalia.ts";
import type { Avatar } from "./roster.ts";
import { openStudio } from "./studio.ts";

const RATE = 120;
const SETTLE = 2;

const feet = ["mixamorigLeftToeBase", "mixamorigRightToeBase"];

const profile: Profile = {
  limits: {
    mixamorigLeftLeg: [0, 145.1],
    mixamorigRightLeg: [0, 145.1],
    mixamorigLeftHand: [-13.76, 13.76],
    mixamorigRightHand: [-13.76, 13.76],
  },
};

const track = ({ root }: Avatar) => {
  const nodes: T.Object3D[] = [root, ...root.children];
  const bones: T.Object3D[] = [];
  root.traverse((node) => {
    if (node instanceof T.Bone) {
      bones.push(node);
      nodes.push(node);
    }
  });

  return { bones, nodes };
};

interface Move {
  id: string;
  label: string;
  group: string;
  duration: number;
  run?: readonly [number, number];
  begin?: (on: Rehearsal) => void;
  cues?: { time: number; label: string; act?: (on: Rehearsal) => void }[];
  profile?: Profile;
}

const loop = (id: string, label: string, period: number, run: readonly [number, number]) =>
  ({
    id,
    label,
    group: "Locomotion",
    duration: period,
    run,
    profile: {
      loop: true,
      feet,
      contactHeight: 0.004,
      gait: {
        speed: Math.hypot(...run),
        cadence: 120 / period,
        stride: Math.hypot(...run) * period,
        lean: 0,
      },
    },
  }) satisfies Move;

const spellMove = (
  { kind, name, windup }: Spell,
  slot: number,
  run?: readonly [number, number],
) => {
  const move: Move = {
    id: run ? `${kind}-running` : kind,
    label: run ? `${name}, running` : name,
    group: run ? "Casts on the run" : "Casts",
    duration: windup + 1.6,
    begin: (on) => {
      on.cast({ kind, windup });
    },
    cues: [{ time: windup, label: "Release" }],
  };

  if (run) {
    move.run = run;
  }

  if (slot === 0) {
    const again = [1, 2, 3].map((n) => n * 0.5);
    move.duration = 2.6;
    move.cues = again.map((time) => ({
      time,
      label: "Again",
      act: (on) => {
        on.cast({ kind, windup });
      },
    }));
  }

  return move;
};

const blows = [
  ["hit", "Hit in front", 0, -1, 0.4],
  ["hit-side", "Hit on the side", 1, 0, 0.6],
  ["hit-back", "Hit in the back", 0, 1, 1],
] as const;

const falls = [
  ["thrown-back", "Thrown back", 0, -1],
  ["thrown-ahead", "Thrown ahead", 0, 1],
  ["thrown-side", "Thrown sideways", 1, -0.2],
] as const;

const deaths = [
  ["death-crumple", "Crumples", 0, -1, 0.1],
  ["death-back", "Falls back", 0, -1, 0.45],
  ["death-ahead", "Falls ahead", 0, 1, 0.3],
  ["death-spun", "Spun round", 1, 0, 0.45],
  ["death-thrown", "Blown off the feet", 0, -1, 1],
] as const;

const movesOf = (hero: number) => {
  const period = personas[hero]?.gait.period ?? 0.7;
  const spells = heroes[hero]?.spells ?? [];
  const slant = fullSpeed * Math.SQRT1_2;
  const second = jumpTime * 0.5;

  const moves: Move[] = [
    { id: "idle", label: "Idle", group: "Locomotion", duration: 3, profile: { loop: true } },
    loop("run", "Run", period, ways.ahead),
    loop("retreat", "Retreat", period, ways.back),
    loop("strafe-left", "Strafe left", period, ways.left),
    loop("strafe-right", "Strafe right", period, ways.right),
    loop("run-diagonal", "Run diagonally", period, [slant, slant]),
    {
      id: "start",
      label: "Set off",
      group: "Locomotion",
      duration: 0.8,
      begin: (on) => {
        on.run(...ways.ahead);
      },
    },
    {
      id: "stop",
      label: "Run to a stop",
      group: "Locomotion",
      duration: 0.8,
      run: ways.ahead,
      begin: (on) => {
        on.run(0, 0);
      },
    },
    {
      id: "turn",
      label: "Turn back",
      group: "Locomotion",
      duration: 0.9,
      run: ways.ahead,
      begin: (on) => {
        on.run(...ways.back);
      },
    },
    {
      id: "jump",
      label: "Jump",
      group: "Evade",
      duration: jumpTime + 0.4,
      begin: (on) => {
        on.jump();
      },
      cues: [{ time: jumpTime, label: "Lands" }],
    },
    {
      id: "double-jump",
      label: "Double jump",
      group: "Evade",
      duration: second + jumpTime + 0.4,
      run: ways.ahead,
      begin: (on) => {
        on.jump();
      },
      cues: [
        {
          time: second,
          label: "Second jump",
          act: (on) => {
            on.jump();
          },
        },
        { time: second + jumpTime, label: "Lands" },
      ],
    },
    {
      id: "dodge-back",
      label: "Dodge back",
      group: "Evade",
      duration: 0.7,
      begin: (on) => {
        on.dodge(0, -1);
      },
    },
    {
      id: "dodge-side",
      label: "Dodge to the side",
      group: "Evade",
      duration: 0.7,
      begin: (on) => {
        on.dodge(1, 0);
      },
    },
    ...spells.map((spell, slot) => spellMove(spell, slot)),
    ...spells.map((spell, slot) => spellMove(spell, slot, ways.ahead)),
    ...blows.map(([id, label, pushX, pushZ, force]) => ({
      id,
      label,
      group: "Reactions",
      duration: 1,
      begin: (on: Rehearsal) => {
        on.strike({ pushX, pushZ, force });
      },
    })),
    ...falls.map(([id, label, pushX, pushZ]) => ({
      id,
      label,
      group: "Reactions",
      duration: 1.5,
      begin: (on: Rehearsal) => {
        on.strike({ pushX, pushZ, force: 1 }, true);
      },
      cues: [
        { time: 0.5, label: "Lands" },
        { time: 0.9, label: "Up again" },
      ],
    })),
    ...deaths.map(([id, label, pushX, pushZ, force]) => ({
      id,
      label,
      group: "Deaths",
      duration: 2.4,
      begin: (on: Rehearsal) => {
        on.kill({ pushX, pushZ, force });
      },
    })),
    {
      id: "victory",
      label: "Victory",
      group: "Reactions",
      duration: 2.6,
      begin: ({ avatar }) => {
        avatar.victory();
      },
    },
  ];

  return moves;
};

const recorder = (hero: number, move: Move, timestep: number) => {
  const on = rehearsal(fighter(new T.Scene(), 0, hero));
  const cues = (move.cues ?? []).filter(({ act }) => act);
  on.run(...(move.run ?? [0, 0]));
  const cycles = move.profile?.loop === true ? Math.ceil(SETTLE / move.duration) : 0;
  const settle = Math.round((cycles > 0 ? cycles * move.duration : SETTLE) / timestep);

  for (let i = 0; i < settle; i += 1) {
    on.step(timestep);
  }

  if (move.profile?.gait) {
    const torso = on.avatar.chest(new T.Vector3());
    const hip = on.avatar.root.getObjectByName("mixamorigHips");

    if (hip) {
      torso.sub(hip.getWorldPosition(new T.Vector3()));
      move.profile.gait.lean = T.MathUtils.radToDeg(Math.atan2(torso.z, torso.y));
    }
  }

  const began = on.time;
  move.begin?.(on);

  return {
    nodes: track(on.avatar).nodes,
    start: on.avatar.root.position.clone(),
    step: () => {
      const [next] = cues;

      if (next && on.time - began >= next.time - 1e-6) {
        cues.shift();
        next.act?.(on);
      }

      on.step(timestep);
    },
  };
};

/** The fighter viewer behind `?viewer=1`. */
export const startViewer = () => {
  const { renderer, studio, tint } = openStudio();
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
    const model = fighter(studio, color, hero);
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
      events: (move.cues ?? []).map(({ label, time }) => ({ label, time })),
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
    title: "Riftveil Colosseum",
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
