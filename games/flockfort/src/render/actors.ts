import * as THREE from "three";

import { isPup } from "../sim/world.ts";
import { BITE_WINDUP } from "../shared/constants.ts";
import { sheepBreed, wolfBreed } from "../shared/breeds.ts";
import type { Breed } from "../shared/breeds.ts";
import type { Unit } from "../sim/world.ts";
import type { Pose } from "../net/wire.ts";
import { grin, maw, sheepFigure, shornFigure, wolfFigure } from "./critters.ts";
import type { Figure, Limb } from "./critters.ts";
import { faceFor, faceMap } from "./faces.ts";
import type { Mood } from "./faces.ts";
import {
  BOUNCE,
  GRIP,
  Spring,
  biteOf,
  caught,
  cheat,
  creep,
  facing,
  fidget,
  flight,
  flownAt,
  gapeOf,
  heave,
  hoist,
  hug,
  hurl,
  joy,
  pound,
  ram,
  throb,
  tripped,
  wail,
} from "./motion.ts";
import { finish, inked, painted, traced, tracing } from "./paint.ts";
import { PAINT, coat } from "./palette.ts";
import { footing, lean, nearStairs } from "./lie.ts";
import { smoothed } from "./shapes.ts";

const SNAP = 0.18;

const SIZE = { pup: 0.74, sheep: 1.14, wolf: 1.12 };
const MOST = { sheep: 0.74, wolf: 0.92 };
const NEAR = 0.55;
const FALL = 9;
const UP = new THREE.Vector3(0, 1, 0);
const RING = { sheep: 0.78, wolf: 1.2 };
const FOE = "#ff3b30";
const FRIEND = "#7fe8dc";
const CAST = { brush: 0.02, keep: 0.78, near: NEAR, shade: "#c6b3e4", soft: 0.16 };

const marked = <T extends THREE.Material>(material: T) => {
  material.stencilWrite = true;
  material.stencilRef = 1;
  material.stencilZPass = THREE.ReplaceStencilOp;

  return material;
};

const layers = (near: number) => {
  const face = marked(
    finish(new THREE.MeshLambertMaterial({ depthWrite: false, map: faceMap }), {
      ...CAST,
      brush: 0,
      near,
    }),
  );

  face.transparent = true;
  face.stencilFunc = THREE.EqualStencilFunc;
  face.stencilFuncMask = 1;

  return { face, ink: marked(inked(PAINT.ink, near)), skin: marked(painted({ ...CAST, near })) };
};

const paintsFor = () => {
  const proud = layers(NEAR + 1);
  proud.ink.stencilFunc = THREE.NotEqualStencilFunc;
  proud.ink.stencilFuncMask = 1;

  return { ...layers(NEAR), proud };
};

const outlines = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

const outline = (geometry: THREE.BufferGeometry) => {
  const known = outlines.get(geometry);

  if (known) {
    return known;
  }

  const made = smoothed(new THREE.BufferGeometry().copy(geometry).deleteAttribute("color"));
  outlines.set(geometry, made);

  return made;
};

const ghostSkin = marked(painted(CAST));

ghostSkin.transparent = true;

ghostSkin.opacity = 0.5;

const ghostMask = painted(CAST);

ghostMask.colorWrite = false;

ghostMask.transparent = true;

const ghostInk = inked(PAINT.ink, NEAR);

ghostInk.transparent = true;

const { uFade } = ghostInk.uniforms;

if (uFade) {
  uFade.value = 0.75;
}

const traceMask = tracing();

const traceLines = {
  foe: traced(FOE, NEAR),
  friend: traced(FRIEND, NEAR),
  own: traced("#ffffff", NEAR),
};

const STILL = { crouch: 0, slump: 0, sway: 0, up: 0 };
const NONE = { crouch: 0, up: 0 };

const NERVES = 1.5;
const HELD = 0.12;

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

const TO_EYE = new THREE.Vector3(0, Math.sin(0.873), Math.cos(0.873));
const CORE = new THREE.Vector3(0, 0.8, 0);
const HEART = new THREE.Vector3();
const SPIN = new THREE.Quaternion();

const OVER_TREADS = -36_000;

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
  /** Pushing through a hollow wall. */
  nested: boolean;
  /** How high the thing underfoot is, above the ground. */
  perch: number;
  /** A free friend is near, or was just let out. */
  hope: boolean;
  /** How far it has stepped into view, 0 to 1. */
  shown: number;
  /** Seeing stars. */
  dazed: boolean;
  /** Enraged, as wolves are at the end of a round. */
  rage: boolean;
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
  private readonly disc = new THREE.Group();
  private readonly slope = new THREE.Vector3(0, 1, 0);
  private ground = Number.NaN;
  private readonly hint = flatDisc(new THREE.RingGeometry(0.88, 1, 40), 0.32, 0);
  private flying = false;
  readonly tag: THREE.Sprite;
  /** How much of the tag its letters fill. */
  readonly tagWide: number;
  private readonly whole: Puppet;
  private readonly shorn: Puppet | null;
  private readonly masks: THREE.Mesh[] = [];
  private readonly traces: THREE.Mesh[] = [];
  private behind = false;
  private readonly meshes: { mesh: THREE.Mesh; role: "skin" | "ink" | "face" }[] = [];
  private readonly squash = new Spring(260, 27);
  private readonly earLag = new Spring(210, 13);
  private readonly tailLag = new Spring(120, 9);
  private readonly swirl = new Spring(90, 9);
  private readonly lean = new Spring(150, 16);
  private readonly nip = new Spring(200, 22);
  private readonly run = new Spring(130, 23);
  private readonly size: number;
  private faint = false;
  private nested = false;
  private yaw = 0;
  private stride = 0;
  /** How far off the ground it is. */
  high = 0;
  private lungeAt = -9;
  private lungeTo: number | null = null;
  private lungeBy = 1;
  private flingAt = -9;
  private flingTo = 0;
  private flingFrom = 0;
  private cheerAt = -9;
  private gladAt = -9;
  private gladTo = -9;
  private leap = 0;
  private warm = 0;
  private moodAt = -9;
  private flopAt = -9;
  private wasTossed = false;
  private thin = false;
  private readonly paints = paintsFor();
  /** Whether it comes and goes through leaves, or out in the open. */
  leafy = false;
  /** How far it has sprung up since it was bought, 0 to 1 and a little over. */
  grown = 1;
  /** How far its name has faded to keep off a face or the clock, 0 to 1. */
  quiet = 0;
  /** How far a bite may carry it now. */
  room = 9;
  private cheerUntil = 0;
  private strainAt = -9;
  private hushUntil = -9;
  private howlAt = -9;
  private poundAt = -9;
  private ramAt = -9;
  private ramFor = 0;
  private tripAt = -9;
  private show = 0;
  private side = 0;
  private wentAt = -9;
  private readonly way = new THREE.Vector2();
  private airborne = false;
  private wasShorn = false;
  private woolAt = -9;
  private shornAt = -9;
  private wasAfraid = false;
  private alarmAt = -9;
  private frightAt = -9;
  private startledTo = -9;
  private sulkTo = -9;
  private readonly dread = new Spring(150, 17);
  private born = true;
  private mood: Mood = "calm";
  readonly team: Unit["team"];
  readonly name: string;
  readonly skin: number;
  readonly own: boolean;
  readonly foe: boolean;
  readonly breed: Breed;
  private readonly look: number;

  constructor(unit: Unit, own: boolean, foe: boolean) {
    this.team = unit.team;
    this.name = unit.name;
    this.skin = unit.skin;
    this.own = own;
    this.foe = foe;
    this.breed = unit.breed;
    const wolf = unit.team === "wolf";
    const pup = isPup(unit);
    this.size = pup ? SIZE.pup : SIZE[unit.team];
    const masked = unit.breed === "trickster" ? 1 : 0;
    this.look = wolf ? unit.skin : masked;
    const color = coat(unit.skin);
    const breed = sheepBreed(unit.breed);
    const badge = foe ? FOE : FRIEND;
    this.whole = this.assemble(
      figureFor(`${unit.breed}${unit.skin}`, () =>
        wolf ? wolfFigure(wolfBreed(unit.breed), unit.skin) : sheepFigure(color, breed),
      ),
    );
    this.shorn = wolf
      ? null
      : this.assemble(figureFor(`shorn${breed}${color}`, () => shornFigure(color, breed)));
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
      this.ring.material.polygonOffsetUnits = OVER_TREADS;
    }

    if (own) {
      this.ring.add(this.hint);
    }

    this.hint.rotation.x = 0;

    if (this.hint.material instanceof THREE.MeshBasicMaterial) {
      this.hint.material.depthFunc = THREE.GreaterDepth;
      this.hint.material.stencilWrite = true;
      this.hint.material.stencilRef = 1;
      this.hint.material.stencilFuncMask = 1;
      this.hint.material.stencilFunc = THREE.NotEqualStencilFunc;
    }

    this.ring.renderOrder = own ? 4 : 3;
    this.smudge.renderOrder = 2;
    this.ring.scale.setScalar(pup ? 0.85 : RING[unit.team]);
    const team = foe ? "#ff9d7a" : "#fffaf0";
    const { map, wide } = tagTexture(unit.name, own ? "#ffd84f" : team);
    this.tagWide = wide;
    this.tag = new THREE.Sprite(
      new THREE.SpriteMaterial({ depthTest: false, map, transparent: true }),
    );
    this.tag.renderOrder = own ? 9 : 8;
    this.disc.add(this.smudge, this.ring);
    this.root.add(this.disc, this.tag);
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
    const mesh = new THREE.Mesh(geometry, this.paints.skin);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    into.add(mesh);
    this.meshes.push({ mesh, role: "skin" });
    const mask = new THREE.Mesh(geometry, ghostMask);
    mask.renderOrder = 0.5;
    mask.visible = false;
    into.add(mask);
    this.masks.push(mask);

    const edge = new THREE.Mesh(outline(line), this.paints.ink);
    edge.renderOrder = 1;
    into.add(edge);
    this.meshes.push({ mesh: edge, role: "ink" });
    const inner = new THREE.Mesh(geometry, traceMask);
    inner.renderOrder = -1;
    const friend = this.foe ? traceLines.foe : traceLines.friend;
    const outer = new THREE.Mesh(outline(line), this.own ? traceLines.own : friend);
    outer.renderOrder = -0.5;

    for (const trace of [inner, outer]) {
      trace.visible = false;
      into.add(trace);
      this.traces.push(trace);
    }

    return mesh;
  }

  private assemble(figure: Figure) {
    const hip = new THREE.Group();
    const torso = new THREE.Group();
    hip.scale.setScalar(this.size);
    this.root.add(hip);
    hip.add(torso);
    this.solid(figure.body, torso, figure.line ?? figure.body);
    const face = new THREE.Mesh(faceFor(this.team, "calm", this.look), this.paints.face);
    face.position.set(...figure.face.at);
    face.scale.set(...figure.face.size);
    face.rotation.x = figure.face.tilt;
    face.renderOrder = 1;
    torso.add(face);
    this.meshes.push({ mesh: face, role: "face" });

    const snout = this.piece(figure.snout, torso);
    const mouth = new THREE.Group();
    mouth.visible = false;
    const smile = new THREE.Mesh(grinToy, this.paints.skin);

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
      torso,
    };

    return puppet;
  }

  /** Show the line round it where trees cover it, unless it is a cloaked foe's. */
  trace(covered: boolean) {
    const on = covered && !(this.foe && this.faint);

    if (on !== this.behind) {
      this.behind = on;

      for (const mesh of this.traces) {
        mesh.visible = on;
      }
    }
  }

  /** Hold still for a portrait: no ring, no name, glad to be there. */
  model(unit: Unit) {
    const still = {
      alarm: false,
      dt: 0.016,
      dazed: false,
      faint: false,
      hope: false,
      loft: 0,
      nested: false,
      perch: 0,
      now: 0.4,
      pace: 0,
      rage: false,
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
        puppet.face.geometry = faceFor("sheep", "calm", this.look);
      }
    }

    this.ring.visible = false;
    this.tag.visible = false;
    this.smudge.visible = false;
  }

  /** Bite toward a heading, which the body keeps until the bite is over, `by` as far as it can. */
  steer(to: number) {
    this.lungeTo = to;
  }

  lunge(now: number, to: number | null = null, by = 1) {
    this.lungeAt = now;
    this.lungeBy = by;
    this.lungeTo = to;
  }

  /** Swing what it caught up over its head and hurl it toward a heading. */
  fling(now: number, from: number, to: number) {
    this.flingAt = now;
    this.flingFrom = from;
    this.flingTo = to;
  }

  cheer(until: number, now = until - 1.2) {
    if (now >= this.cheerUntil) {
      this.cheerAt = now;
    }

    this.cheerUntil = until;
  }

  /** Out of the pen: a jump for joy, its name off for as long as a word is up. */
  release(now: number) {
    this.hushUntil = now + 1;
    this.cheer(now + 1.3, now + 0.12);
  }

  /** The little heave that sets a piece down. */
  strain(now: number) {
    this.strainAt = now;
  }

  /** Whether its latest bite met only air. */
  get missed() {
    return this.tripAt > this.lungeAt;
  }

  /** Rooted to the spot by what it does. */
  busyAt(now: number) {
    return now - this.howlAt < 0.88 || now - this.flingAt < 0.75;
  }

  /** Rooted by its own howl, not by a blow. */
  winding(now: number) {
    return this.ramAt > now;
  }

  calling(now: number) {
    return now - this.howlAt < 1.2;
  }

  howl(now: number) {
    this.howlAt = now;
  }

  /** Both fists up, then down into the ground. */
  pound(now: number) {
    this.poundAt = now;
  }

  /** Head down, through whatever is there. */
  ram(now: number, long: number) {
    this.ramAt = now;
    this.ramFor = long;
  }

  /** An arm flung out toward a heading. */
  point(now: number, to: number) {
    this.steer(to);
    this.lungeAt = now - BITE_WINDUP * 0.4;
    this.lungeBy = 0.3;
  }

  /** How high its head is off its feet. */
  get tall() {
    return this.whole.figure.tall * this.size;
  }

  /** A bite met only air. */
  trip(now: number) {
    this.tripAt = now;
  }

  /** Beaten: long faces until then. */
  sulk(until: number) {
    this.sulkTo = until;
  }

  /** Something heavy lands beside it: squashed, then a jump out of its skin. */
  flatten(now: number) {
    this.squash.kick(-7);
    this.frightAt = now + 0.08;
    this.startledTo = now + 0.75;
    this.cheerUntil = now;
  }

  private captive(s: Scene) {
    const since = s.now - this.flopAt;

    if (s.toss > GRIP) {
      const flown = flownAt(s.toss);

      return flown > 0.3 && flown < 0.72 ? "push" : "scared";
    }

    if (s.toss > 0 || since < 0.5 || s.now - this.shornAt < 0.4) {
      return "scared";
    }

    if (s.hope) {
      return "glad";
    }

    return since > 0.9 && (since - 0.9) % 2.1 < 0.72 ? "push" : "sad";
  }

  private cowed(s: Scene) {
    const calm = this.team === "wolf" || this.airborne || !s.alarm;

    return !calm && (s.tight || s.now >= this.cheerUntil);
  }

  private feel(unit: Unit, s: Scene, k: { bite: number; heave: number; wail: number }) {
    const wolf = this.team === "wolf";

    if (k.wail !== 0) {
      return "blink";
    }

    if (s.now < this.sulkTo) {
      return "sad";
    }

    if (unit.puff) {
      return this.captive(s);
    }

    if (s.dazed) {
      return "dizzy";
    }

    if (s.now < this.startledTo) {
      return "scared";
    }

    if (s.now - this.tripAt < 0.9 && this.missed) {
      return s.now - this.tripAt < 0.5 ? "scared" : "push";
    }

    if (k.bite !== 0 || k.heave !== 0) {
      return "push";
    }

    if (this.airborne && wolf) {
      return "push";
    }

    if (this.airborne && s.alarm) {
      return "push";
    }

    if (this.cowed(s)) {
      return "scared";
    }

    if (s.now < this.cheerUntil || this.airborne) {
      return "glad";
    }

    const beat = (s.now + unit.skin * 0.77) % 3.4;

    return beat < 0.13 ? "blink" : "calm";
  }

  private swell(shown: number) {
    const k = shown * shown * (3 - 2 * shown);

    if (!this.leafy) {
      return 0.8 + k * 0.2;
    }

    return Math.max(0.001, k * (1 + Math.sin(shown * Math.PI) * 0.1));
  }

  private thinOut(there: number) {
    const thin = there < 1;
    const { face, ink, skin } = this.paints;
    face.opacity = there;
    skin.opacity = there;

    if (ink.uniforms.uFade) {
      ink.uniforms.uFade.value = there;
    }

    if (thin !== this.thin) {
      this.thin = thin;
      skin.transparent = thin;
      skin.needsUpdate = true;
      ink.transparent = thin;
      this.maskOff();
    }
  }

  private maskOff() {
    for (const mask of this.masks) {
      mask.visible = this.faint || this.thin;
    }
  }

  private stand(pose: Pose, s: Scene) {
    this.wade(s.nested && !this.thin);
    const want = footing(pose.x, pose.y) + s.perch;
    const off = want - this.ground;
    const near = Number.isNaN(off) || Math.abs(off) < 0.32 || s.dt <= 0;
    this.ground = near ? want : this.ground + Math.sign(off) * Math.min(Math.abs(off), s.dt * FALL);
    const { x, z } = lean(pose.x, pose.y);
    this.slope.set(-x, 1, -z).normalize();

    if (this.ring.material instanceof THREE.MeshBasicMaterial) {
      this.ring.material.polygonOffset = nearStairs(pose.x, pose.y);
    }
  }

  private place(pose: Pose, hop: number, reach: number, shown: number) {
    this.thinOut(this.leafy ? 1 : shown);
    this.root.position.set(pose.x, this.ground, pose.y);
    this.disc.quaternion.setFromUnitVectors(UP, this.slope);
    this.root.scale.setScalar(this.swell(shown) * this.grown);
    const shrink = 1 - Math.min(0.6, hop * 0.16);
    const wide = (this.team === "wolf" ? 1.02 : 0.74) * this.size * shrink;
    this.smudge.position.x = Math.sin(this.yaw) * reach * 0.8;
    this.smudge.position.z = Math.cos(this.yaw) * reach * 0.8;
    this.smudge.scale.set(wide, wide, 1);
  }

  private truly(pose: Pose, s: Scene) {
    const { x, z } = this.root.position;
    const steady = !this.born && s.dt > 0 && s.toss === 0 && pose.a === 0;
    const k = 1 - Math.exp(-s.dt * 16);
    this.way.x = steady ? this.way.x + ((pose.x - x) / s.dt - this.way.x) * k : 0;
    this.way.y = steady ? this.way.y + ((pose.y - z) / s.dt - this.way.y) * k : 0;
    const speed = this.way.length();

    if (speed < 2 || speed > 11) {
      return { pose, s };
    }

    const f = Math.atan2(this.way.y, this.way.x);

    return { pose: { ...pose, f }, s: { ...s, pace: Math.max(s.pace, speed) } };
  }

  private busy(pose: Pose, since: number, { now, pace }: Scene) {
    const throwing = now >= this.flingAt && now - this.flingAt < 0.65;
    const hold = pace > 1.6 ? BITE_WINDUP + 0.08 : 0.45;
    const biting = !throwing && since >= 0 && since < hold && this.lungeTo !== null;

    if (throwing) {
      const snap = now - this.flingAt < SNAP;

      return { biting: snap, throwing, to: snap ? this.flingFrom : this.flingTo };
    }

    return { biting, throwing, to: biting ? (this.lungeTo ?? pose.f) : pose.f };
  }

  private turn(pose: Pose, s: Scene, since: number, call: number) {
    const { dt, now } = s;
    const { biting, throwing, to } = this.busy(pose, since, s);
    const want = Math.PI / 2 - to;
    const gap = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
    const step = this.born ? gap : gap * Math.min(1, dt * (biting || throwing ? 30 : 15));
    this.yaw += step;
    this.wentAt = s.pace > 1.6 || pose.a > 0 ? now : this.wentAt;
    const going = now - this.wentAt < 0.45;
    const face = call === 0 ? this.towards(biting, going, now) : (this.side || 1) * 1.12;
    this.side = Math.sign(face);
    const far = Math.atan2(Math.sin(face - this.show), Math.cos(face - this.show));
    const quick = biting || going;
    const ease = far * (this.born ? 1 : Math.min(1, dt * (quick ? 24 : 10)));
    const fast = this.born ? 9 : dt * (quick ? 17 : 8.5);
    const shift = Math.max(-fast, Math.min(fast, ease));
    this.show = Math.atan2(Math.sin(this.show + shift), Math.cos(this.show + shift));
    this.swirl.step(dt > 0 ? Math.max(-1, Math.min(1, (shift / dt) * 0.13)) : 0, dt);
    this.born = false;

    return dt > 0 ? step / dt : 0;
  }

  private towards(biting: boolean, going: boolean, now: number) {
    if (biting) {
      const rel = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));

      return Math.abs(rel) > 2.5 ? (this.side || 1) * 2.5 : rel;
    }

    if (hug(now - this.flingAt) > 0.5) {
      return 0;
    }

    if (going) {
      return facing(this.yaw, this.side);
    }

    return cheat(this.yaw, this.side, MOST[this.team]) * (now < this.cheerUntil ? 0.4 : 1);
  }

  private change(up: boolean, shorn: boolean, now: number) {
    if (this.airborne !== up) {
      this.airborne = up;
      this.squash.kick(up ? 3 : -5);
    }

    if (this.wasShorn !== shorn) {
      this.wasShorn = shorn;
      this.woolAt = shorn ? -9 : now;
      this.shornAt = shorn ? now : -9;
      this.squash.kick(shorn ? -4 : 3);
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
      fly: number;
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
    const beat = -Math.cos(this.stride * 2) * 0.05 * k.run;

    const glee =
      k.crouch * -0.15 +
      Math.min(0, k.call) * 0.13 +
      Math.max(0, k.call) * (0.06 + throb(now - this.howlAt) * 0.24);

    const chomp = k.bite < 0 ? k.bite * 0.2 : k.bite * 0.1;
    const work = k.heave < 0 ? k.heave * -0.06 : k.heave * -0.1;
    const pull = (k.air > 0 ? 0.08 : 0) + k.fly * 0.5 - k.gather * 0.24 - k.fear * 0.1;
    const aim = rest + beat + glee + chomp + work + pull - k.flop * 0.1;
    const most = 0.14;
    const tall = 1 + Math.max(-most, Math.min(most, this.squash.step(aim, dt)));
    const wide = tall ** -0.4;
    const slim = 1 - this.nip.step(k.tight ? 0.07 : 0, dt);
    const grown = Math.min(1, Math.max(0, now - this.woolAt) / 0.45);
    const fluff = 1 - (1 - grown) ** 2 * 0.2 + Math.sin(grown * Math.PI) * 0.07;
    const size = this.size * fluff;
    puppet.hip.scale.set(size * wide * slim, size * tall, size * wide * (2 - slim));
  }

  private wary({ alarm, now }: Scene) {
    this.alarmAt = alarm ? now : this.alarmAt;

    return now >= this.alarmAt && now - this.alarmAt < NERVES;
  }

  private rejoice(cheer: boolean, hoping: boolean, still: boolean, now: number) {
    if (cheer && now >= this.gladTo) {
      this.gladAt = hoping ? now : Math.max(now, this.cheerAt);
      this.gladTo = this.gladAt + BOUNCE;
    }

    return still && now < this.gladTo ? joy(now - this.gladAt) : NONE;
  }

  private hop(glad: ReturnType<typeof joy>, trying: typeof STILL, dt: number) {
    this.leap = creep(this.leap, Math.max(glad.up, trying.up), dt * 9);
    const tries = trying !== STILL && glad.up === 0;

    return {
      effort: { ...trying, up: tries ? this.leap : 0 },
      joy: { crouch: glad.crouch, up: tries ? 0 : this.leap },
    };
  }

  private startle(s: Scene, shorn: boolean) {
    const afraid = this.wary(s) && this.team === "sheep" && !shorn;

    if (afraid && !this.wasAfraid) {
      this.frightAt = s.now;
    }

    this.wasAfraid = afraid;

    return afraid;
  }

  private act(unit: Unit, pose: Pose, s: Scene, shorn: boolean) {
    const { dt, now } = s;
    const since = now - this.lungeAt;
    const hurled = hurl(now - this.flingAt);
    const struck = pound(now - this.poundAt);
    const heaved = struck === 0 ? heave(now - this.strainAt) : struck;
    const call = wail(now - this.howlAt);
    const spin = this.turn(pose, s, since, call);
    const run = Math.min(1, Math.max(0, this.run.step(Math.min(1, s.pace / 3.2), dt)));
    const hoping = s.hope && unit.puff && s.toss === 0 && now - this.flopAt > 0.9;
    const leaping = this.team === "sheep" && now - this.cheerAt < 1.3;
    const cheer = (s.pace < 1 || leaping) && (now < this.cheerUntil || hoping);
    const afraid = this.startle(s, shorn);
    this.land(s.toss > 0, now);
    const { flop, recoil, roll, swing, trying } = caught(s.toss, now - this.flopAt, shorn);

    const still = s.toss === 0 && (s.pace < 1 || leaping);
    const glad = this.rejoice(cheer, hoping, still, now);
    this.warm = creep(this.warm, cheer ? 1 : 0, dt * 6);

    return {
      ...flight(pose.a),
      ...this.hop(glad, trying && !hoping && s.pace < 1 ? trying : STILL, dt),
      bite: biteOf(since),
      call,
      cheer,
      dizzy: s.dazed ? 1 : 0,
      jolt: Math.max(0, Math.sin(Math.min(1, (now - this.frightAt) / 0.3) * Math.PI)),
      fear: Math.max(0, this.dread.step(afraid ? 1 - run : 0, dt)),
      flop,
      gape: gapeOf(since),
      hoist: hoist(now - this.flingAt),
      hug: hug(now - this.flingAt),
      hurled,
      pound: struck,
      ram: ram(now - this.ramAt, this.ramFor),
      recoil,
      roll,
      run,
      spin,
      swing,
      trip: tripped(now - this.tripAt),
      work: hurled === 0 ? heaved : hurled,
    };
  }

  private rise(k: ReturnType<Actor["act"]>, loft: number) {
    const wolf = this.team === "wolf";

    return (
      k.up * 1.7 +
      Math.abs(Math.sin(this.stride)) * k.run * (wolf ? 0.26 : 0.27) +
      k.joy.up * (wolf ? 0.75 : 0.95) +
      loft +
      k.effort.up * 0.95 +
      k.jolt * 0.26 +
      Math.max(0, -k.pound) * 0.55 +
      Math.max(0, -k.bite) * 0.12 +
      (k.hurled === 0 ? Math.max(0, -k.work) * (wolf ? 0.3 : 0.12) : Math.max(0, k.hurled) * 0.35)
    );
  }

  private tip(k: ReturnType<Actor["act"]>, along: number) {
    const thrown = k.hurled * (k.hurled < 0 ? 0.55 : 0.5);

    return (
      k.run * 0.12 +
      k.bite * (k.bite < 0 ? 0.3 : 0.2 + (this.lungeBy < 1 ? 0.42 : 0)) +
      (k.up > 0 ? (along - 0.5) * 0.8 : 0) +
      Math.cos(this.stride * 2) * 0.05 * k.run +
      (k.hurled === 0 ? k.work * 0.3 : thrown) +
      k.trip.pitch * 0.55 +
      k.ram * 0.62 +
      k.pound * 0.3 -
      k.dizzy * 0.06 +
      k.effort.slump * 0.2 -
      k.effort.up * 0.25 -
      k.call * (k.call > 0 ? 0.36 : -0.16) -
      k.joy.up * 0.2 -
      this.warm * 0.16 -
      k.recoil * 0.5 -
      k.fear * 0.12 -
      0.26
    );
  }

  pose(unit: Unit, spot: Pose, scene: Scene) {
    const { pose, s } = this.truly(spot, scene);
    const { dt, now } = s;
    const wolf = this.team === "wolf";
    const puppet = unit.puff ? (this.shorn ?? this.whole) : this.whole;
    const shorn = puppet === this.shorn;
    const k = this.act(unit, pose, s, shorn);
    const { effort, fear, run } = k;

    this.change(k.up > 0, shorn, now);
    this.stride += dt * s.pace * (wolf ? 1.3 : 1.6) * (shorn ? 1.4 : 1);

    const busy = [run, fear, s.toss, k.bite, k.call, k.hurled].some((n) => Math.abs(n) > 0.1);
    const rest = busy || k.cheer || shorn ? REST : fidget(now + unit.skin * 1.7);
    const lift = this.rise(k, s.loft);
    const climb = dt > 0 ? (lift - this.high) / dt : 0;
    this.high = lift;

    this.stretch(
      {
        air: Math.max(k.up, k.joy.up * 0.7, effort.up * 0.7),
        bite: k.bite,
        call: k.call,
        crouch: k.joy.crouch + k.recoil + effort.crouch + effort.slump * 0.45 + rest.stretch * 0.55,
        fear,
        flop: k.flop,
        fly: s.toss > GRIP ? Math.min(0.34, Math.abs(climb) * 0.022) : 0,
        gather: k.gather,
        heave: k.hurled === 0 ? k.work : k.hurled * 0.8,
        run,
        shorn,
        tight: s.tight,
      },
      puppet,
      now,
      dt,
    );
    const reach = this.reach(k.bite);
    const spun = -k.roll * Math.PI * 2;
    puppet.hip.position.set(reach.x, lift, reach.z - fear * 0.1);
    const roll = this.lean.step(Math.max(-0.3, Math.min(0.3, -k.spin * 0.035)) * (0.3 + run), dt);
    const rock = Math.sin(this.stride) * 0.1 * run - Math.sin(this.show) * run * 0.08;
    puppet.hip.rotation.set(
      0,
      this.show,
      roll +
        rock +
        k.flop * 0.14 +
        Math.sin(now * 5.2) * 0.13 * k.dizzy +
        effort.sway * 0.12 +
        k.swing +
        rest.shake * 0.07,
      "YXZ",
    );

    if (spun !== 0) {
      SPIN.setFromAxisAngle(TO_EYE, spun);
      puppet.hip.quaternion.premultiply(SPIN);
      puppet.hip.position.add(CORE).sub(HEART.copy(CORE).applyQuaternion(SPIN));
    }

    puppet.torso.rotation.set(
      this.tip(k, pose.a),
      rest.look +
        effort.sway * 0.35 +
        Math.cos(now * 5.2) * 0.2 * k.dizzy +
        k.trip.shake * 0.5 +
        rest.shake * 0.12,
      Math.sin(now * 1.1 + unit.skin) * 0.03 * (1 - run),
    );

    this.follow(
      puppet,
      unit,
      {
        air: k.up,
        bite: k.bite,
        call: Math.max(0, k.call),
        climb,
        fear,
        flail: s.toss > 0 ? 1 : 0,
        hoist: k.hoist,
        hug: k.hug,
        jump: Math.max(k.joy.up, effort.up * 0.8),
        ram: k.ram,
        now,
        run,
        shorn,
        step: this.stride,
        wolf,
        work: k.work,
      },
      dt,
    );
    Actor.chew(puppet, Math.max(k.gape, k.call * 0.7, k.joy.up * 0.55), Math.max(0, k.call));
    const mood = this.feel(unit, s, { bite: k.bite, heave: k.work, wail: k.call });
    this.wear(puppet, s.rage ? Actor.seeRed(mood) : mood, now);
    this.stand(pose, s);
    this.place(pose, lift, reach.far, s.shown);
    this.present(unit, s, puppet.figure.tall * this.size + lift * 0.9);
  }

  private soar(flying: boolean) {
    if (flying === this.flying) {
      return;
    }

    this.flying = flying;

    for (const { mesh, role } of this.meshes) {
      mesh.castShadow = !flying && !this.faint && role === "skin";
    }
  }

  private present(unit: Unit, s: Scene, tall: number) {
    this.soar(s.toss > GRIP);
    this.ring.visible = (!s.faint || this.own) && s.toss === 0 && s.shown > 0.5;
    this.smudge.visible = !s.faint && s.shown > 0.3;
    this.tag.visible =
      s.now > this.hushUntil &&
      !isPup(unit) &&
      s.shown > 0.6 &&
      s.toss === 0 &&
      Math.abs(s.now - this.flingAt - 0.35) > 0.35;
    this.tag.position.y = tall + (this.team === "wolf" ? 1 : 0.95);
    this.fade(s.faint);
  }

  /** Where a catch rides on its head, in the world. */
  crown() {
    return this.whole.torso.localToWorld(new THREE.Vector3(0, this.whole.figure.tall * 0.82, 0.12));
  }

  /** Where its muzzle ends in the world. */
  muzzle() {
    const [x, y, z] = this.whole.figure.snout?.at ?? this.whole.figure.face.at;

    return this.whole.torso.localToWorld(new THREE.Vector3(x, y - 0.1, z + 0.55));
  }

  /** Where its ears are in the world, the one on its left first. */
  ears() {
    return this.whole.ears.map((ear) => ear.localToWorld(new THREE.Vector3(0, 0.25, 0)));
  }

  /** Where its jaws hold a catch, in the world. */
  jaws() {
    return this.whole.torso.localToWorld(new THREE.Vector3(0, 0.5, 1.62));
  }

  private reach(bite: number) {
    const far =
      bite < 0 ? bite * 0.55 : Math.min(bite * 1.15 * this.lungeBy, Math.max(0, this.room));

    return { far, x: Math.sin(this.yaw) * far, z: Math.cos(this.yaw) * far };
  }

  private land(tossed: boolean, now: number) {
    if (this.wasTossed && !tossed) {
      this.flopAt = now;
      this.squash.kick(-5);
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
      climb: number;
      fear: number;
      flail: number;
      hoist: number;
      hug: number;
      jump: number;
      ram: number;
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
        side *
          (flop + droop + (i ? flick : -flick * 0.4) + Math.sin(k.now * 27 + i) * 0.13 * k.call),
      );
      const wave = k.flail * (2.1 + Math.sin(k.now * 19 + i * 2) * 0.8);

      const raised = Math.max(
        Math.max(this.warm, k.jump) * (1.1 + k.jump * (k.wolf ? 1.75 : 1.1)),
        -k.work * 2.6,
        wave,
      );

      const loose = 0.2 + k.air * 1.5 - k.bite * 0.35 + k.fear * 0.9 + k.call * 0.5;
      arm?.rotation.set(
        swing * 1.1 * k.run * (1 - k.ram) +
          k.ram * 1.5 -
          Math.max(0, k.bite) * 1.3 -
          Math.max(0, k.work) * 1.4 -
          k.fear * 0.7,
        0,
        side * Math.max(raised, loose * (1 - Math.min(1, raised * 4))),
      );

      if (arm) {
        const up = Math.min(1, raised / 2.6);
        const [ax, ay, az] = puppet.figure.arms.at;
        const high = ay + up * (k.wolf ? 0.5 : 0.4);
        arm.position.set(side * (ax + up * 0.14), high, az - up * 0.6);
        arm.scale.y = 1;

        if (k.hug > 0) {
          Actor.grasp(arm, side, k.hug, k.hoist);
        }
      }

      if (foot) {
        const up = Math.max(0, Math.cos(k.step + (i ? Math.PI : 0)));
        const kick = swing * (k.wolf ? 0.42 : 0.3) * k.run;
        foot.position.y = fy + up * 0.2 * k.run + (k.air + k.jump) * 0.05;
        foot.position.z = fz + kick - k.air * 0.22;
        foot.rotation.x = -swing * 0.6 * k.run + (k.air + k.jump * 0.35) * 0.9;
      }
    }

    const wag = Math.sin(k.now * (k.wolf ? 5 : 9) + unit.skin) * (k.wolf ? 0.24 : 0.16);
    puppet.tail.rotation.set(
      drag * 0.9 + Math.sin(k.now * 14) * 0.16 * k.call,
      wag * (1 - k.run * 0.5) - this.lean.at - this.swirl.at * 0.9,
      0,
    );
    puppet.flap.rotation.set(k.run * -0.9 + flop * 0.9 - k.air, 0, Math.sin(k.now * 3) * 0.06);
  }

  private static grasp(arm: THREE.Group, side: number, firm: number, up: number) {
    const mix = THREE.MathUtils.lerp;
    arm.position.set(
      mix(arm.position.x, side * mix(0.6, 0.78, up), firm),
      mix(arm.position.y, mix(0.98, 1.72, up), firm),
      mix(arm.position.z, mix(1.08, 0.42, up), firm),
    );
    arm.rotation.set(
      mix(arm.rotation.x, mix(-1.5, -3, up), firm),
      0,
      mix(arm.rotation.z, side * -0.28, firm),
    );
    arm.scale.y = 1 + firm * mix(0.3, 1, up);
  }

  private static chew(puppet: Puppet, gape: number, up: number) {
    if (!puppet.figure.snout) {
      return;
    }

    const [x, y, z] = puppet.figure.snout.at;
    puppet.maw.visible = gape > 0.03;
    puppet.grin.visible = gape < 0.2;
    puppet.maw.scale.set(0.82 + gape * 0.3, 0.15 + gape * 0.95, 1);
    puppet.maw.position.set(0, y - 0.02 - gape * 0.2 + up * 0.34, z - 0.02 + up * 0.06);
    puppet.maw.rotation.x = 0.1 - up * 0.75;
    puppet.snout.position.set(x, y + gape * 0.1 + up * 0.42, z - up * 0.1);
    puppet.snout.scale.set(1 + gape * 0.06, 1 - gape * 0.1, 1);
    puppet.snout.rotation.x = -gape * 0.28 - up * 0.95;
  }

  private static seeRed(mood: Mood) {
    return mood === "glad" || mood === "sad" || mood === "dizzy" ? mood : "rage";
  }

  private wear(puppet: Puppet, mood: Mood, now: number) {
    if (mood !== this.mood && now - this.moodAt > HELD) {
      this.mood = mood;
      this.moodAt = now;
    }

    puppet.face.geometry = faceFor(this.team, this.mood, this.look);
  }

  get faded() {
    return this.faint;
  }

  private fade(faint: boolean) {
    if (faint === this.faint) {
      return;
    }

    this.faint = faint;

    this.maskOff();

    for (const { mesh, role } of this.meshes) {
      mesh.castShadow = !faint && !this.flying && role === "skin";

      if (role === "skin") {
        mesh.material = faint ? ghostSkin : this.paints.skin;
      } else if (role === "ink") {
        mesh.material = faint ? ghostInk : this.paints.ink;
      }
    }

    this.nested = false;
  }

  private wade(nested: boolean) {
    if (nested === this.nested || this.faint) {
      return;
    }

    this.nested = nested;
    const paints = nested ? this.paints.proud : this.paints;

    for (const { mesh, role } of this.meshes) {
      mesh.material = paints[role];

      if (role === "ink") {
        mesh.renderOrder = nested ? 1.2 : 1;
      }
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.tag.material.map?.dispose();
    this.tag.material.dispose();

    const { proud, ...own } = this.paints;

    for (const paint of [...Object.values(own), ...Object.values(proud)]) {
      paint.dispose();
    }

    for (const disc of [this.ring, this.hint, this.smudge]) {
      disc.geometry.dispose();

      if (disc.material instanceof THREE.Material) {
        disc.material.dispose();
      }
    }
  }
}
