import * as THREE from "three";

import { isPup } from "../sim/world.ts";
import type { Unit } from "../sim/world.ts";
import type { Pose } from "../net/wire.ts";
import { grin, maw, sheepFigure, shornFigure, wolfFigure } from "./critters.ts";
import type { Figure, Limb } from "./critters.ts";
import { faceFor, faceMap } from "./faces.ts";
import type { Mood } from "./faces.ts";
import {
  Spring,
  biteOf,
  caught,
  cheat,
  fidget,
  flight,
  gapeOf,
  heave,
  joy,
  tripped,
  wail,
} from "./motion.ts";
import { WALL, finish, inked, painted } from "./paint.ts";
import type { Finish } from "./paint.ts";
import { COATS, PAINT, coat } from "./palette.ts";

const SIZE = { pup: 0.74, sheep: 1.14, wolf: 1.12 };
const MOST = { sheep: 0.74, wolf: 1.02 };
const RING = { sheep: 0.78, wolf: 1.2 };
const FOE = "#ff3b30";
const CAST = { brush: 0.02, keep: 0.72, shade: "#c6b3e4", soft: 0.35 };

const marked = <T extends THREE.Material>(material: T) => {
  material.stencilWrite = true;
  material.stencilRef = 1;
  material.stencilZPass = THREE.ReplaceStencilOp;

  return material;
};

const NEAR = 2.6;

const veiled = <T extends THREE.Material>(material: T) => {
  material.transparent = true;
  material.stencilWrite = true;
  material.stencilRef = WALL;
  material.stencilFuncMask = WALL;
  material.stencilFunc = THREE.EqualStencilFunc;

  return material;
};

/** One actor's paints, which wipe it on and off the field together. */
const paints = () => {
  const gone = { value: 0 };
  const skin: Finish = { ...CAST, gone };
  const face: Finish = { ...skin, brush: 0 };
  const mapped = () => new THREE.MeshLambertMaterial({ depthWrite: false, map: faceMap });
  const front = marked(finish(mapped(), face));
  front.transparent = true;

  return {
    face: front,
    gone,
    ink: marked(inked(PAINT.ink, { gone })),
    skin: marked(painted(skin)),
    veil: veiled(painted({ ...skin, near: NEAR })),
    veilFace: veiled(finish(mapped(), { ...face, near: NEAR })),
    veilInk: veiled(inked(PAINT.ink, { gone, near: NEAR })),
  };
};

const spare: ReturnType<typeof paints>[] = [];

const ghostSkin = painted(CAST);

ghostSkin.transparent = true;

ghostSkin.opacity = 0.34;

const ghostInk = inked(PAINT.ink);

ghostInk.transparent = true;

const { uFade } = ghostInk.uniforms;

if (uFade) {
  uFade.value = 0.4;
}

const STILL = { crouch: 0, slump: 0, sway: 0, up: 0 };
const REST = { look: 0, shake: 0, stretch: 0 };

const grinToy = grin();
const mawToy = maw();

const figures = new Map<string, Figure>();

const figureFor = (key: string, make: () => Figure) => {
  const known = figures.get(key);

  if (known) {
    return known;
  }

  const made = make();
  figures.set(key, made);

  return made;
};

const tagTexture = (name: string, color: string) => {
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 96;
  const g = canvas.getContext("2d");

  if (g) {
    g.font = "700 50px 'Baloo 2', sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = 13;
    g.strokeStyle = PAINT.ink;
    g.strokeText(name, 192, 52);
    g.fillStyle = color;
    g.fillText(name, 192, 52);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;

  return { map, wide: Math.min(1, ((g?.measureText(name).width ?? 200) + 16) / canvas.width) };
};

const flatDisc = (geometry: THREE.BufferGeometry, opacity: number, y: number) => {
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ depthWrite: false, opacity, transparent: true }),
  );

  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.renderOrder = 3;

  return mesh;
};

/** What the scene around an actor asks of its face and body this frame. */
export interface Scene {
  now: number;
  dt: number;
  pace: number;
  faint: boolean;
  /** A foe is close enough to be afraid of. */
  alarm: boolean;
  /** Walls press on both sides. */
  tight: boolean;
  /** How far through being tossed off its feet, 0 to 1. */
  toss: number;
  /** How high the toss carries it now. */
  loft: number;
  /** A free friend is near, or was just let out. */
  hope: boolean;
  /** How far it has stepped into view, 0 to 1. */
  shown: number;
  /** Something stands between it and the eye. */
  behind: boolean;
}

interface Puppet {
  hip: THREE.Group;
  torso: THREE.Group;
  ears: THREE.Group[];
  arms: THREE.Group[];
  feet: THREE.Group[];
  tail: THREE.Group;
  flap: THREE.Group;
  face: THREE.Mesh;
  through: THREE.Mesh | null;
  snout: THREE.Group;
  grin: THREE.Mesh;
  maw: THREE.Group;
  figure: Figure;
}

/** One sheep, wolf or pup on the field: a puppet of a few parts, moved by springs. */
export class Actor {
  readonly root = new THREE.Group();
  private readonly ring: THREE.Mesh;
  private readonly smudge: THREE.Mesh;
  readonly tag: THREE.Sprite;
  /** How much of the tag its letters fill. */
  readonly tagWide: number;
  private readonly whole: Puppet;
  private readonly shorn: Puppet | null;
  private readonly meshes: { mesh: THREE.Mesh; role: "skin" | "ink" | "face" }[] = [];
  private readonly veils: THREE.Mesh[] = [];
  private readonly paint = spare.pop() ?? paints();
  private readonly squash = new Spring(330, 17);
  private readonly earLag = new Spring(210, 13);
  private readonly tailLag = new Spring(120, 9);
  private readonly swirl = new Spring(90, 9);
  private readonly lean = new Spring(150, 16);
  private readonly nip = new Spring(200, 22);
  private readonly run = new Spring(130, 23);
  private readonly size: number;
  private faint = false;
  private yaw = 0;
  private stride = 0;
  /** How far off the ground it is. */
  high = 0;
  private lungeAt = -9;
  private lungeTo: number | null = null;
  private cheerAt = -9;
  private flopAt = -9;
  private wasTossed = false;
  tagLift = 0;
  /** How far its name has faded to keep off a face or the clock, 0 to 1. */
  quiet = 0;
  private cheerUntil = 0;
  private strainAt = -9;
  private howlAt = -9;
  private tripAt = -9;
  private show = 0;
  private side = 0;
  private airborne = false;
  private wasShorn = false;
  private born = true;
  private mood: Mood = "calm";
  readonly team: Unit["team"];
  readonly name: string;
  readonly skin: number;
  readonly own: boolean;
  readonly foe: boolean;

  constructor(unit: Unit, own: boolean, foe: boolean) {
    this.team = unit.team;
    this.name = unit.name;
    this.skin = unit.skin;
    this.own = own;
    this.foe = foe;
    const wolf = unit.team === "wolf";
    const pup = isPup(unit);
    this.size = pup ? SIZE.pup : SIZE[unit.team];
    const color = wolf ? (COATS[(unit.skin + 2) % 8] ?? COATS[2]) : coat(unit.skin);
    const badge = foe ? FOE : color;
    const make = wolf ? wolfFigure : sheepFigure;
    this.whole = this.assemble(figureFor(`${unit.team}${color}`, () => make(color)));
    this.shorn = wolf ? null : this.assemble(figureFor(`shorn${color}`, () => shornFigure(color)));
    this.ring = flatDisc(new THREE.RingGeometry(0.88, 1, 40), own ? 0.95 : 0.7, 0.05);
    this.smudge = flatDisc(new THREE.CircleGeometry(1, 24), 0.26, 0.035);

    if (this.ring.material instanceof THREE.MeshBasicMaterial) {
      this.ring.material.color.set(own ? "#ffffff" : badge);
    }

    if (this.smudge.material instanceof THREE.MeshBasicMaterial) {
      this.smudge.material.color.set("#1d4a45");
    }

    if (this.ring.material instanceof THREE.MeshBasicMaterial) {
      this.ring.material.stencilWrite = true;
      this.ring.material.stencilRef = 1;
      this.ring.material.stencilFuncMask = 1;
      this.ring.material.stencilFunc = THREE.NotEqualStencilFunc;
    }

    this.ring.renderOrder = own ? 4 : 3;
    this.smudge.renderOrder = 2;
    this.ring.scale.setScalar(pup ? 0.85 : RING[unit.team]);
    const team = wolf ? "#ff9d7a" : "#fffaf0";
    const { map, wide } = tagTexture(unit.name, own ? "#ffd84f" : team);
    this.tagWide = wide;
    this.tag = new THREE.Sprite(
      new THREE.SpriteMaterial({ depthTest: false, map, transparent: true }),
    );
    this.tag.renderOrder = own ? 9 : 8;
    this.root.add(this.smudge, this.ring, this.tag);
    this.stride = unit.skin * 1.3;
  }

  private piece(limb: Limb | null, into: THREE.Object3D, side = 1) {
    const group = new THREE.Group();
    into.add(group);

    if (!limb) {
      return group;
    }

    const [x, y, z] = limb.at;
    group.position.set(x * side, y, z);
    this.solid(limb.geometry, group);

    if (side < 0) {
      group.scale.x = -1;
    }

    return group;
  }

  private solid(geometry: THREE.BufferGeometry, into: THREE.Object3D, line = geometry) {
    const mesh = new THREE.Mesh(geometry, this.paint.skin);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    into.add(mesh);
    this.meshes.push({ mesh, role: "skin" });

    if (!this.foe) {
      this.shade(geometry, this.paint.veil, mesh, 5);
      this.shade(line, this.paint.veilInk, mesh, 5);
    }

    const edge = new THREE.Mesh(line, this.paint.ink);
    edge.renderOrder = 1;
    into.add(edge);
    this.meshes.push({ mesh: edge, role: "ink" });

    return mesh;
  }

  private shade(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    under: THREE.Object3D,
    order: number,
  ) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = order;
    mesh.visible = false;
    under.add(mesh);
    this.veils.push(mesh);

    return mesh;
  }

  private assemble(figure: Figure) {
    const hip = new THREE.Group();
    const torso = new THREE.Group();
    hip.scale.setScalar(this.size);
    this.root.add(hip);
    hip.add(torso);
    this.solid(figure.body, torso, figure.line ?? figure.body);
    const face = new THREE.Mesh(faceFor(this.team, "calm"), this.paint.face);
    face.position.set(...figure.face.at);
    face.scale.set(...figure.face.size);
    face.rotation.x = figure.face.tilt;
    face.renderOrder = 1;
    torso.add(face);
    this.meshes.push({ mesh: face, role: "face" });
    const through = this.foe ? null : this.shade(face.geometry, this.paint.veilFace, face, 6);

    const snout = this.piece(figure.snout, torso);
    const mouth = new THREE.Group();
    mouth.visible = false;
    const smile = new THREE.Mesh(grinToy, this.paint.skin);

    if (figure.snout) {
      snout.add(smile);
      this.meshes.push({ mesh: smile, role: "skin" });
      torso.add(mouth);
      mouth.position.set(0, 0.96, 1);
      mouth.rotation.x = 0.1;
      this.solid(mawToy, mouth);
    }

    const puppet: Puppet = {
      arms: [1, -1].map((side) => this.piece(figure.arms, torso, side)),
      ears: [1, -1].map((side) => this.piece(figure.ears, torso, side)),
      face,
      feet: [1, -1].map((side) => this.piece(figure.feet, hip, side)),
      figure,
      flap: this.piece(figure.flap, torso),
      grin: smile,
      hip,
      maw: mouth,
      snout,
      tail: this.piece(figure.tail, torso),
      through,
      torso,
    };

    return puppet;
  }

  /** Hold still for a portrait: no ring, no name, glad to be there. */
  model(unit: Unit) {
    const still = {
      alarm: false,
      behind: false,
      dt: 0.016,
      faint: false,
      hope: false,
      loft: 0,
      now: 0.4,
      pace: 0,
      shown: 1,
      tight: false,
      toss: 0,
    };

    this.pose(unit, { a: 0, f: Math.PI / 2 - 0.42, x: unit.x, y: unit.y }, still);
    const puppet = unit.puff ? this.shorn : this.whole;

    if (puppet && !unit.puff) {
      for (const [i, arm] of puppet.arms.entries()) {
        arm.rotation.z = i ? 0.25 : 2;
      }

      if (this.team === "sheep") {
        puppet.face.geometry = faceFor("sheep", "calm");
      }
    }

    this.ring.visible = false;
    this.tag.visible = false;
    this.smudge.visible = false;
  }

  /** Bite toward a heading, which the body keeps until the bite is over. */
  lunge(now: number, to: number | null = null) {
    this.lungeAt = now;
    this.lungeTo = to;
  }

  cheer(until: number, now = until - 1.2) {
    if (now >= this.cheerUntil) {
      this.cheerAt = now;
    }

    this.cheerUntil = until;
  }

  /** The little heave that sets a piece down. */
  strain(now: number) {
    this.strainAt = now;
  }

  howl(now: number) {
    this.howlAt = now;
  }

  /** A bite met only air. */
  trip(now: number) {
    this.tripAt = now;
  }

  /** Something heavy lands on it. */
  flatten() {
    this.squash.kick(-11);
  }

  private captive(s: Scene) {
    const since = s.now - this.flopAt;

    if (s.toss > 0 || since < 0.5) {
      return "scared";
    }

    if (s.hope) {
      return "glad";
    }

    return since > 0.9 && (since - 0.9) % 2.1 < 0.72 ? "push" : "sad";
  }

  private feel(unit: Unit, s: Scene, k: { bite: number; heave: number; wail: number }) {
    const wolf = this.team === "wolf";

    if (k.wail !== 0) {
      return "blink";
    }

    if (unit.puff) {
      return this.captive(s);
    }

    if (s.now - this.tripAt < 0.9) {
      return s.now - this.tripAt < 0.5 ? "scared" : "blink";
    }

    if (k.bite !== 0 || k.heave !== 0) {
      return wolf && k.bite > 0 && k.bite < 0.16 ? "glad" : "push";
    }

    if (s.now < this.cheerUntil || (this.airborne && !wolf)) {
      return "glad";
    }

    if (s.alarm && !wolf) {
      return "scared";
    }

    const beat = (s.now + unit.skin * 0.77) % 3.4;

    return beat < 0.13 ? "blink" : "calm";
  }

  /** Leave the field, brush mark by brush mark. */
  vanish(shown: number) {
    this.paint.gone.value = 1 - shown;
    this.tag.visible = false;
    this.ring.visible = false;
    this.smudge.visible = shown > 0.3;
  }

  private place(pose: Pose, hop: number, reach: number) {
    this.root.position.set(pose.x, 0, pose.y);
    const shrink = 1 - Math.min(0.6, hop * 0.16);
    const wide = (this.team === "wolf" ? 1.02 : 0.74) * this.size * shrink;
    this.smudge.position.x = Math.sin(this.yaw) * reach * 0.8;
    this.smudge.position.z = Math.cos(this.yaw) * reach * 0.8;
    this.smudge.scale.set(wide, wide, 1);
  }

  private turn(pose: Pose, dt: number, since: number, call: number) {
    const biting = since >= 0 && since < 0.5 && this.lungeTo !== null;
    const want = Math.PI / 2 - (biting ? (this.lungeTo ?? pose.f) : pose.f);
    const gap = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
    const step = this.born ? gap : gap * Math.min(1, dt * (biting ? 30 : 15));
    this.yaw += step;
    const rel = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
    const open = cheat(this.yaw, this.side, MOST[this.team]);
    const bitten = biting ? Math.max(-1.45, Math.min(1.45, rel)) : open;
    const face = call === 0 ? bitten : (this.side || 1) * 0.95;
    this.side = Math.sign(face);
    const ease = (face - this.show) * (this.born ? 1 : Math.min(1, dt * (biting ? 26 : 15)));
    const fast = this.born ? 9 : dt * (biting ? 17 : 8.5);
    const shift = Math.max(-fast, Math.min(fast, ease));
    this.show += shift;
    this.swirl.step(dt > 0 ? Math.max(-1, Math.min(1, (shift / dt) * 0.13)) : 0, dt);
    this.born = false;

    return dt > 0 ? step / dt : 0;
  }

  private change(up: boolean, shorn: boolean) {
    if (this.airborne !== up) {
      this.airborne = up;
      this.squash.kick(up ? 7 : -9.5);
    }

    if (this.wasShorn !== shorn) {
      this.wasShorn = shorn;
      this.squash.kick(shorn ? -7 : 8);
    }

    this.whole.hip.visible = !shorn;

    if (this.shorn) {
      this.shorn.hip.visible = shorn;
    }
  }

  private stretch(
    k: {
      air: number;
      bite: number;
      call: number;
      crouch: number;
      fear: number;
      flop: number;
      gather: number;
      heave: number;
      run: number;
      shorn: boolean;
      tight: boolean;
    },
    puppet: Puppet,
    now: number,
    dt: number,
  ) {
    const rest = Math.sin(now * 2.6 + this.skin * 2) * 0.022 * (1 - k.run);
    const beat = -Math.cos(this.stride * 2) * 0.17 * k.run;
    const glee = k.crouch * -0.36 + Math.min(0, k.call) * 0.13 + Math.max(0, k.call) * 0.13;
    const chomp = k.bite < 0 ? k.bite * 0.2 : k.bite * 0.1;
    const shiver = Math.sin(now * 23) * 0.03 * k.fear - k.flop * 0.3;
    const work = k.heave < 0 ? k.heave * -0.16 : k.heave * -0.26;
    const pull = (k.air > 0 ? 0.2 : 0) - k.gather * 0.5 - k.fear * 0.2;
    const aim = rest + beat + glee + chomp + work + pull;
    const tall = 1 + this.squash.step(aim, dt) + shiver;
    const wide = 1 / Math.sqrt(Math.max(0.4, tall));
    const slim = 1 - this.nip.step(k.tight ? 0.27 : 0, dt);
    puppet.hip.scale.set(this.size * wide * slim, this.size * tall, this.size * wide * (2 - slim));
  }

  pose(unit: Unit, pose: Pose, s: Scene) {
    const { dt, now } = s;
    const wolf = this.team === "wolf";
    const since = now - this.lungeAt;
    const bite = biteOf(since);
    const work = heave(now - this.strainAt);
    const call = wail(now - this.howlAt);
    const spin = this.turn(pose, dt, since, call);
    const { gather, up: air } = flight(pose.a);
    const run = Math.min(1, Math.max(0, this.run.step(Math.min(1, s.pace / 3.2), dt)));
    const hoping = s.hope && unit.puff && s.toss === 0 && now - this.flopAt > 0.9;
    const cheer = (now < this.cheerUntil && s.pace < 1) || (hoping && s.pace < 1);
    const puppet = unit.puff ? (this.shorn ?? this.whole) : this.whole;
    const shorn = puppet === this.shorn;
    const fear = s.alarm && !wolf && !shorn ? 1 - run : 0;

    this.change(air > 0, shorn);
    this.stride += dt * s.pace * (wolf ? 1.5 : 2.1) * (shorn ? 1.4 : 1);
    const step = this.stride;
    const { crouch, up: jump } = cheer
      ? joy(hoping ? now + unit.skin * 0.17 : now - this.cheerAt)
      : { crouch: 0, up: 0 };
    this.land(s.toss > 0, now);

    const { flop, recoil, swing, trying } = caught(s.toss, now - this.flopAt, shorn);
    const effort = trying && !hoping && s.pace < 1 ? trying : STILL;
    const { pitch: stumble, shake: shrug } = tripped(now - this.tripAt);
    const idle = run < 0.1 && !cheer && bite === 0 && call === 0 && fear < 0.1 && s.toss === 0;
    const {
      look,
      shake: wriggle,
      stretch: reachUp,
    } = idle && !shorn ? fidget(now + unit.skin * 1.7) : REST;

    const lift =
      air * 1.7 +
      Math.abs(Math.sin(step)) * run * (wolf ? 0.3 : 0.34) +
      jump * (wolf ? 0.75 : 0.95) +
      s.loft +
      effort.up * 0.9 +
      Math.max(0, -bite) * 0.12 +
      Math.max(0, -work) * 0.3;

    const climb = dt > 0 ? (lift - this.high) / dt : 0;
    this.high = lift;

    this.stretch(
      {
        air: Math.max(air, jump * 0.7, effort.up * 0.7),
        bite,
        call,
        crouch: crouch + recoil + effort.crouch + effort.slump * 0.45 + reachUp * 0.55,
        fear,
        flop,
        gather,
        heave: work,
        run,
        shorn,
        tight: s.tight,
      },
      puppet,
      now,
      dt,
    );
    const reach = this.reach(bite);
    const shake = Math.sin(now * 29) * 0.035 * fear;
    puppet.hip.position.set(reach.x + shake, lift, reach.z - fear * 0.1);
    const roll = this.lean.step(Math.max(-0.3, Math.min(0.3, -spin * 0.035)) * (0.3 + run), dt);
    const rock = Math.sin(step) * 0.1 * run - Math.sin(this.show) * run * 0.08;
    puppet.hip.rotation.set(
      0,
      this.show,
      roll + rock + flop * 0.22 + effort.sway * 0.12 + swing * 0.75 + wriggle * 0.16,
      "YXZ",
    );

    const tip =
      run * 0.12 +
      bite * (bite < 0 ? 0.3 : 0.2) +
      Actor.pitch(air, pose.a) +
      Math.cos(step * 2) * 0.1 * run +
      work * 0.3 +
      stumble * 0.55 +
      effort.slump * 0.2 -
      effort.up * 0.25 -
      call * (call > 0 ? 0.5 - run * 0.28 : -0.12) -
      jump * 0.2 -
      recoil * 0.5 -
      fear * 0.12;

    puppet.torso.rotation.set(
      tip - 0.26,
      look + effort.sway * 0.35 + shrug * 0.5 + wriggle * 0.12,
      Math.sin(now * 1.1 + unit.skin) * 0.03 * (1 - run),
    );

    this.follow(
      puppet,
      unit,
      {
        air,
        bite,
        call: Math.max(0, call),
        cheer: cheer || effort.up > 0,
        climb,
        fear,
        flail: s.toss > 0 ? 1 : 0,
        jump: Math.max(jump, effort.up * 0.8),
        now,
        run,
        shorn,
        step,
        wolf,
        work,
      },
      dt,
    );
    Actor.chew(puppet, Math.max(gapeOf(since), call * 0.8, jump * 0.55));
    this.wear(puppet, this.feel(unit, s, { bite, heave: work, wail: call }));
    this.place(pose, lift, reach.far);
    this.present(unit, s, puppet.figure.tall * this.size + lift * 0.9);
  }

  private present(unit: Unit, s: Scene, tall: number) {
    this.paint.gone.value = 1 - s.shown;
    this.ring.visible = !s.faint && s.toss === 0 && s.shown > 0.5;
    this.smudge.visible = !s.faint && s.shown > 0.3;
    this.tag.visible = !isPup(unit) && s.shown > 0.6 && s.toss === 0;
    this.tag.position.y = tall + (this.team === "wolf" ? 0.95 : 0.6);
    this.fade(s.faint);
    this.unveil((s.behind || s.toss > 0) && !s.faint);

    if (this.ring.material instanceof THREE.MeshBasicMaterial) {
      this.ring.material.depthTest = !(s.behind && !this.foe);
    }
  }

  private static pitch(air: number, along: number) {
    return air > 0 ? (along - 0.5) * 0.8 : 0;
  }

  private reach(bite: number) {
    const far = bite * (bite < 0 ? 0.42 : 0.95);

    return { far, x: Math.sin(this.yaw) * far, z: Math.cos(this.yaw) * far };
  }

  private land(tossed: boolean, now: number) {
    if (this.wasTossed && !tossed) {
      this.flopAt = now;
      this.squash.kick(-8);
    }

    this.wasTossed = tossed;
  }

  private follow(
    puppet: Puppet,
    unit: Unit,
    k: {
      air: number;
      bite: number;
      call: number;
      cheer: boolean;
      climb: number;
      fear: number;
      flail: number;
      jump: number;
      now: number;
      run: number;
      shorn: boolean;
      step: number;
      wolf: boolean;
      work: number;
    },
    dt: number,
  ) {
    const flop = this.earLag.step(
      Math.max(-1.2, Math.min(1.2, -k.climb * 0.3)) - k.run * 0.3 - k.fear * 0.95,
      dt,
    );

    const drag = this.tailLag.step(
      Math.max(-1, Math.min(1, -k.climb * 0.24)) + k.run * 0.3 + k.call * 0.5,
      dt,
    );

    const flick = Math.max(0, Math.sin(k.now * 1.9 + unit.skin * 4) - 0.94) * 6;
    const [, fy, fz] = puppet.figure.feet.at;

    for (const [i, side] of [1, -1].entries()) {
      const swing = Math.sin(k.step + (i ? Math.PI : 0));
      const ear = puppet.ears[i];
      const arm = puppet.arms[i];
      const foot = puppet.feet[i];
      const droop = k.shorn ? -0.55 : 0;
      ear?.rotation.set(
        k.run * -0.35 - k.air * 0.5 + Math.min(0, k.bite) * 0.4,
        this.swirl.at * -0.5,
        side * (flop + droop + (i ? flick : -flick * 0.4)),
      );
      const wave = k.flail * (2.1 + Math.sin(k.now * 19 + i * 2) * 0.8);
      const raised = Math.max(k.cheer ? 1.1 + k.jump * 1.75 : 0, -k.work * 2.6, wave);
      const loose = 0.2 + k.air * 1.5 - k.bite * 0.35 + k.fear * 0.9 + k.call * 0.5;
      arm?.rotation.set(
        swing * 1.1 * k.run - Math.max(0, k.bite) * 1.3 - Math.max(0, k.work) * 1.4 - k.fear * 0.7,
        0,
        side * (raised > 0 ? raised : loose),
      );

      if (arm) {
        arm.position.y =
          puppet.figure.arms.at[1] + Math.min(1, raised / 2.6) * (k.wolf ? 0.5 : 0.46);
      }

      if (foot) {
        const up = Math.max(0, Math.cos(k.step + (i ? Math.PI : 0)));
        const kick = swing * (k.wolf ? 0.42 : 0.3) * k.run;
        foot.position.y = fy + up * 0.2 * k.run + (k.air + k.jump) * 0.05;
        foot.position.z = fz + kick - k.air * 0.22;
        foot.rotation.x = -swing * 0.6 * k.run + (k.air + k.jump * 0.8) * 0.9;
      }
    }

    const wag = Math.sin(k.now * (k.wolf ? 5 : 9) + unit.skin) * (k.wolf ? 0.24 : 0.16);
    puppet.tail.rotation.set(
      drag * 0.9,
      wag * (1 - k.run * 0.5) - this.lean.at - this.swirl.at * 0.9,
      0,
    );
    puppet.flap.rotation.set(k.run * -0.9 + flop * 0.9 - k.air, 0, Math.sin(k.now * 3) * 0.06);
  }

  private static chew(puppet: Puppet, gape: number) {
    if (!puppet.figure.snout) {
      return;
    }

    const [x, y, z] = puppet.figure.snout.at;
    puppet.maw.visible = gape > 0.03;
    puppet.grin.visible = gape < 0.2;
    puppet.maw.scale.set(0.82 + gape * 0.3, 0.15 + gape * 0.95, 1);
    puppet.maw.position.set(0, y - 0.04 - gape * 0.3, z + 0.02);
    puppet.snout.position.set(x, y + gape * 0.1, z);
    puppet.snout.scale.set(1 + gape * 0.06, 1 - gape * 0.1, 1);
    puppet.snout.rotation.x = -gape * 0.28;
  }

  private wear(puppet: Puppet, mood: Mood) {
    this.mood = mood;
    puppet.face.geometry = faceFor(this.team, this.mood);

    if (puppet.through) {
      puppet.through.geometry = puppet.face.geometry;
    }
  }

  private unveil(on: boolean) {
    for (const mesh of this.veils) {
      mesh.visible = on;
    }
  }

  get faded() {
    return this.faint;
  }

  private fade(faint: boolean) {
    if (faint === this.faint) {
      return;
    }

    this.faint = faint;

    for (const { mesh, role } of this.meshes) {
      mesh.castShadow = !faint && role === "skin";

      if (role === "skin") {
        mesh.material = faint ? ghostSkin : this.paint.skin;
      } else if (role === "ink") {
        mesh.material = faint ? ghostInk : this.paint.ink;
      }
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.tag.material.map?.dispose();
    this.tag.material.dispose();
    spare.push(this.paint);

    for (const disc of [this.ring, this.smudge]) {
      disc.geometry.dispose();

      if (disc.material instanceof THREE.Material) {
        disc.material.dispose();
      }
    }
  }
}
