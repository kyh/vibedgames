import { bakeClip, createAnimationLab, threePose, threeViews } from "@vibedgames/animation-lab";
import type { Clip, Profile } from "@vibedgames/animation-lab";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

import { BRAWLERS } from "./config.ts";
import type { AttackDef, BrawlerDef } from "./config.ts";
import { mustGet } from "./dom.ts";
import { buildBrawlerModel } from "./entities/brawler-model.ts";
import type { BrawlerModel } from "./entities/brawler-model.ts";
import { Brawler } from "./entities/brawler.ts";
import { EVADE } from "./entities/evasion.ts";
import { rangedPoseDuration } from "./entities/ranged-pose.ts";
import type { Game } from "./game.ts";
import { seededRandom } from "./utils.ts";

const RATE = 120;
const SETTLE = 1.5;
const NOON = 12.5;
const STRIDE_RATE = 3.3;
const BREATH_RATE = 2.3;
const FOOT = -0.36;
const TAIL = 0.3;
const RECORD_SEED = 7;

interface Move {
  id: string;
  label: string;
  detail?: string;
  group: string;
  duration: number;
  running?: boolean;
  begin?: (brawler: Brawler) => void;
  events?: { time: number; label: string }[];
  profile?: Profile;
}

const strikes = (a: AttackDef) => {
  switch (a.kind) {
    case "melee": {
      return [{ time: a.windup, label: "Contact" }];
    }

    case "burst": {
      return Array.from({ length: a.count }, (_, i) => ({ time: i * a.interval, label: "Shot" }));
    }

    case "leap": {
      return [{ time: a.flight, label: "Land" }];
    }

    case "spread":
    case "lob": {
      return [{ time: 0, label: "Release" }];
    }

    default: {
      const unhandled: never = a;
      throw new Error("unhandled case", { cause: unhandled });
    }
  }
};

const strike = (def: BrawlerDef, isSuper: boolean, running: boolean) => {
  const a = isSuper ? def.super : def.attack;
  const events = strikes(a);
  const last = events.at(-1)?.time ?? 0;
  const follow = a.kind === "melee" ? a.recovery : rangedPoseDuration(def.id, isSuper);
  const id = isSuper ? "super" : "attack";

  return {
    id: running ? `${id}-running` : id,
    label: `${isSuper ? def.superName : "Attack"}${running ? ", running" : ""}`,
    detail: isSuper ? def.superBlurb : def.blurb,
    group: "Combat",
    duration: last + follow + TAIL,
    running,
    events,
    begin: (brawler) => {
      const target = brawler.z + a.range;

      if (isSuper) {
        brawler.superCharge = 1;
        brawler.useSuper(0, 1, brawler.x, target);
      } else {
        brawler.attack(0, 1, brawler.x, target);
      }
    },
  } satisfies Move;
};

const movesOf = (def: BrawlerDef) => {
  const stride = (2 * Math.PI) / STRIDE_RATE;

  const moves: Move[] = [
    {
      id: "idle",
      label: "Idle",
      group: "Movement",
      duration: (2 * Math.PI) / BREATH_RATE,
      profile: { loop: true },
    },
    {
      id: "run",
      label: "Run",
      group: "Movement",
      duration: stride / def.speed,
      running: true,
      profile: {
        loop: true,
        gait: { speed: def.speed, cadence: (120 * def.speed) / stride, stride, lean: 7.4 },
      },
    },
    {
      id: "evade",
      label: "Dodge",
      group: "Movement",
      duration: EVADE.duration + TAIL,
      events: [
        { time: EVADE.invulnerable, label: "Can be hit" },
        { time: EVADE.duration, label: "Dodge ends" },
      ],
      begin: (brawler) => {
        brawler.evade(0, 1);
      },
    },
    strike(def, false, false),
    strike(def, false, true),
    strike(def, true, false),
    {
      id: "hit",
      label: "Take a hit",
      group: "Reactions",
      duration: 0.5,
      begin: (brawler) => {
        brawler.takeDamage(1);
      },
    },
    {
      id: "power-cube",
      label: "Pick up a power cube",
      group: "Reactions",
      duration: 0.5,
      begin: (brawler) => {
        brawler.addCube();
      },
    },
    {
      id: "defeat",
      label: "Defeat",
      group: "Reactions",
      duration: 0.4,
      begin: (brawler) => {
        brawler.alive = false;
      },
    },
  ];

  return moves;
};

const jointsOf = ({ arms, body, head, legs, offhand, rig, weapon }: BrawlerModel) => {
  const named: [string, THREE.Object3D | null][] = [
    ["rig", rig],
    ["body", body],
    ["head", head],
    ["armL", arms[0]],
    ["armR", arms[1]],
    ["weapon", weapon],
    ["offhand", offhand],
    ["legL", legs[0]],
    ["legR", legs[1]],
  ];

  return named.flatMap(([name, joint]) => {
    if (!joint) {
      return [];
    }

    joint.name = name;

    return [joint];
  });
};

const groupsOf = (model: BrawlerModel) => {
  const groups: THREE.Object3D[] = [];
  model.rig.traverse((node) => {
    if (node instanceof THREE.Group) {
      groups.push(node);
    }
  });

  return groups;
};

const recorder = (
  game: Game,
  def: BrawlerDef,
  move: Move,
  home: { x: number; z: number },
  timestep: number,
) => {
  const { heightAt } = game.world;
  game.rng = seededRandom(RECORD_SEED);
  game.elapsed = 0;

  const brawler = new Brawler(game, def, { ...home, drive: "predict", name: def.name });
  brawler.root.removeFromParent();
  brawler.hidden = true;
  brawler.walkPhase = 0;
  brawler.facing = 0;
  brawler.aimAngle = 0;
  const { position, quaternion, scale } = brawler.root;
  const carrier = new THREE.Object3D();
  const before = new THREE.Vector3();

  const step = () => {
    const { state } = game;
    game.state = "playing";
    game.elapsed += timestep;
    brawler.moveZ = move.running === true ? 1 : 0;
    before.copy(position);
    brawler.update(timestep);
    game.state = state;
    carrier.position.x += position.x - before.x;
    carrier.position.z += position.z - before.z;
    carrier.position.y = position.y - heightAt(position.x, position.z);
    carrier.quaternion.copy(quaternion);
    carrier.scale.copy(scale);
    carrier.visible = brawler.root.visible;

    if (!brawler.airborne) {
      position.set(home.x, heightAt(home.x, home.z), home.z);
    }
  };

  const settle =
    move.profile?.loop === true ? Math.ceil(SETTLE / move.duration) * move.duration : SETTLE;

  for (let i = 0; i < Math.round(settle / timestep); i += 1) {
    step();
  }

  carrier.position.set(0, 0, 0);
  const { state } = game;
  game.state = "playing";
  move.begin?.(brawler);
  game.state = state;

  return { nodes: [carrier, ...groupsOf(brawler.model)], step };
};

const footPoints = ({ legs }: BrawlerModel) =>
  Object.fromEntries(
    legs.map((leg) => {
      const { x, y, z } = leg.localToWorld(new THREE.Vector3(0, FOOT, 0));

      return [leg.name.replace("leg", "foot"), [x, y, z] as const];
    }),
  );

/** The champion viewer behind `?viewer=1`, on the game's own renderer and light. */
export const startViewer = (game: Game) => {
  const { camera, lighting, pipeline, scene, world } = game;
  const canvas = pipeline.renderer.domElement;
  game.clearEntities();
  game.hud.showMenu(false);
  mustGet("hud").classList.add("hidden");
  game.autoTime = false;
  lighting.setTime(NOON);
  pipeline.setToggle("bloom", false);

  const home = world.nearestOpen(0, 0);
  const ground = world.heightAt(home.x, home.z);
  const podium = new THREE.Group();
  podium.position.set(home.x, ground, home.z);
  scene.add(podium);

  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(9, 9, 0.2, 96),
    new THREE.MeshStandardMaterial({ color: 0x7d_8b_66, roughness: 1 }),
  );

  floor.position.y = -0.1;
  floor.receiveShadow = true;
  const grid = new THREE.GridHelper(8, 16, 0xff_ff_ff, 0x5d_6b_4c);
  grid.position.y = 0.005;
  grid.visible = false;
  podium.add(floor, grid);

  const clearArena = () => {
    game.combat.clear();

    for (const child of scene.children) {
      if (child !== podium && !(child instanceof THREE.Light)) {
        child.visible = false;
      }
    }
  };

  clearArena();
  let shown: BrawlerModel | undefined;
  let draw: (() => void) | undefined;
  let settle: (() => void) | undefined;

  const show = (model: BrawlerModel) => {
    if (shown && shown !== model) {
      shown.root.removeFromParent();
    }

    shown = model;
    podium.add(model.root);
  };

  const clipOf = (def: BrawlerDef, model: BrawlerModel, move: Move) => {
    const timestep = move.duration / Math.max(2, Math.round(move.duration * RATE));
    const joints = jointsOf(model);

    const clip = bakeClip(move.id, {
      duration: move.duration,
      timestep,
      nodes: [model.root, ...groupsOf(model)],
      record: () => recorder(game, def, move, home, timestep),
      sample: () => {
        const { x, z } = model.root.position;
        model.root.position.setX(0).setZ(0);
        model.root.updateWorldMatrix(true, true);
        const { points, rotations } = threePose(joints);

        return {
          rotations,
          points: { ...points, ...footPoints(model) },
          travel: [x, 0, z],
        };
      },
    });

    return {
      ...clip,
      label: move.label,
      detail: move.detail ?? "",
      group: move.group,
      events: move.events ?? [],
      profile: move.profile ?? {},
      seek: (seconds) => {
        show(model);

        return clip.seek(seconds);
      },
    } satisfies Clip;
  };

  const orbit = new OrbitControls(camera, canvas);

  const stage = threeViews(camera, orbit, {
    distance: innerWidth < innerHeight * 0.8 ? 6.2 : 4.6,
    pitch: 0.22,
    target: [home.x, ground + 0.66, home.z],
  });

  stage.views["Three-quarter"]();
  game.focus.set(home.x, ground, home.z);

  const lab = createAnimationLab({
    ...stage,
    title: "Showdown",
    canvas,
    characters: Object.values(BRAWLERS).map((def) => {
      const model = buildBrawlerModel(def, 0);
      const clips = movesOf(def).map((move) => clipOf(def, model, move));

      return { id: def.id, label: def.name, detail: def.role, clips: () => clips };
    }),
    toggles: {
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

  game.stage = {
    update: (dt) => {
      lab.tick(dt);
      clearArena();
      orbit.update();
      settle = stage.follow(shown?.root.position.y ?? 0);
    },
    drawn: () => {
      settle?.();
      const pending = draw;
      draw = undefined;
      pending?.();
    },
  };
};
