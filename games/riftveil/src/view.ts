import { watchContextLoss } from "@repo/embed";
import * as T from "three";
import type { sight } from "./aim.ts";
import { altitude, cover } from "./arena.ts";
import { dust, flash, impact, rubble, sparks, warmBlocks } from "./fx/index.ts";
import { createFinish } from "./fx/finish.ts";
import { paved } from "./fx/floors.ts";
import { createStage } from "./fx/stage.ts";
import type { BoltView, Cast, ZoneView } from "./fx/types.ts";
import { heroes, spellsFor } from "./heroes.ts";
import type { Spell } from "./heroes.ts";
import { figures, measurePanels, nameplate } from "./labels.ts";
import { follower } from "./lens.ts";
import { frameBudget } from "./pacing.ts";
import { palette } from "./regalia.ts";
import { reticle } from "./reticle.ts";
import { detailLayer } from "./silhouette.ts";
import { book } from "./spells/book.ts";
import { at } from "./state.ts";
import type { CombatEvent, Fighter, Game, Point, Shot, Zone } from "./state.ts";
import { createUnit, forceOf } from "./unit.ts";
import { createWorld } from "./world.ts";

const canvas = document.querySelector("#world");
const hud = document.querySelector("#hud");

if (!(canvas instanceof HTMLCanvasElement) || !hud) {
  throw new Error("Missing arena canvas or HUD");
}

const low = matchMedia("(pointer: coarse)").matches;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const reduced = () => calm.matches;
const renderer = new T.WebGLRenderer({ canvas, antialias: low });
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(60, 1, 0.05, 220);
const budget = frameBudget();
watchContextLoss(canvas);
scene.matrixWorldAutoUpdate = false;
camera.layers.enable(detailLayer);

const resize = () => {
  const full = Math.min(devicePixelRatio, 1.6, (low ? 960 : 1600) / innerWidth);
  const severe = low ? 640 : 720;
  const normal = low ? 780 : 960;
  const minimum = (budget.overloaded ? severe : normal) / Math.max(innerWidth, innerHeight);
  const ratio = Math.min(full, Math.max(minimum, budget.scale * full));

  if (
    ratio !== renderer.getPixelRatio() ||
    canvas.width !== Math.floor(innerWidth * ratio) ||
    canvas.height !== Math.floor(innerHeight * ratio)
  ) {
    renderer.setDrawingBufferSize(innerWidth, innerHeight, ratio);
  }

  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
};

resize();
addEventListener("resize", resize);

const world = await createWorld({ renderer, scene, camera, low, reduced });
const finish = createFinish({ renderer, scene, camera, low, reduced: reduced() });

const fx = createStage({
  scene,
  camera,
  finish,
  low,
  reduced: reduced(),
  sun: world.toSun,
  ground: world.ground,
  floor: paved(),
  body: (index) => at(units, index).body,
});

const { stage } = fx;
const units = palette.map((color, seat) => createUnit(stage, seat, color));
const plates = palette.map((color, seat) => nameplate(hud, seat, color, camera));
const numbers = figures(hud, camera);
const mark = reticle(scene, world.ground);
const rig = follower(camera, reduced);

for (const [seat, unit] of units.entries()) {
  unit.wear(seat % heroes.length);
}

warmBlocks(stage);

for (const spell of Object.values(book)) {
  spell?.warm?.(stage);
}

await fx.warm(renderer);

const colors = new Map<string, T.Color>(
  heroes.flatMap((hero) => hero.spells.map(({ kind, color }) => [kind, new T.Color(color)])),
);

const spellColor = (kind = "") => colors.get(kind) ?? white;
const white = new T.Color(1, 1, 1);
const spot = new T.Vector3();
const up = new T.Vector3(0, 1, 0);
const boltHeight = 1.08;

const spellOf = (a: Fighter, kind: string | undefined): Spell =>
  spellsFor(a.kit).find((spell) => spell.kind === kind) ?? spellsFor(a.kit)[0];

const castOf = (e: CombatEvent, a: Fighter, from: Point = e): Cast => {
  const start = new T.Vector3(from.x, 0, from.z);
  const aim = new T.Vector3(e.tx ?? e.x + a.fx * 10, 0, e.tz ?? e.z + a.fz * 10);
  const way = aim.clone().sub(start);

  if (way.lengthSq() < 0.01) {
    way.set(a.fx, 0, a.fz);
  }

  return { spell: spellOf(a, e.spell), body: at(units, e.i).body, from: start, aim, way: way.normalize() };
};

interface Flight {
  view: BoltView | undefined;
  owner: number;
  age: number;
  /** From the line the bolt flies to the hand it left. */
  offset: T.Vector3;
  at: T.Vector3;
  way: T.Vector3;
}

const flights = new Map<number, Flight>();
const fields = new Map<number, ZoneView | undefined>();
/** Where bolts ended this frame. */
const ends = new Map<number, T.Vector3>();
const departed = new Map<number, Point>();
const present = new Set<number>();
let last = 0;
let night = 0;
let slow = 0;
let celebrated = false;

const launchBolt = (q: Shot) => {
  const { body } = at(units, q.i);
  const spread = body.hand("right", new T.Vector3()).sub(spot.set(q.x, boltHeight, q.z));
  const young = q.life > 1.5;

  const flight: Flight = {
    view: book[q.kind]?.bolt?.(stage, body),
    owner: q.i,
    age: 0,
    offset: young && spread.length() < 2.4 ? spread : spread.setScalar(0),
    at: new T.Vector3(q.x, boltHeight, q.z),
    way: new T.Vector3(q.vx, 0, q.vz).normalize(),
  };

  flights.set(q.id, flight);

  return flight;
};

const showBolts = (shots: readonly Shot[], dt: number) => {
  present.clear();

  for (const q of shots) {
    present.add(q.id);
    let flight = flights.get(q.id);

    if (flight && flight.owner !== q.i) {
      flight.view?.end(flight.at);
      flight = undefined;
    }

    flight ??= launchBolt(q);
    flight.age += dt;
    const settle = Math.max(0, 1 - flight.age / 0.16) ** 2;
    flight.at.set(q.x, boltHeight, q.z).addScaledVector(flight.offset, settle);
    flight.way.set(q.vx, 0, q.vz).normalize();
    flight.view?.update(flight.at, flight.way, flight.age, dt);
  }

  for (const [id, flight] of flights) {
    if (!present.has(id)) {
      flight.view?.end(ends.get(id));
      flights.delete(id);
    }
  }

  ends.clear();
};

const showZones = (zones: readonly Zone[], dt: number) => {
  present.clear();

  for (const zone of zones) {
    present.add(zone.id);

    if (!fields.has(zone.id)) {
      fields.set(zone.id, book[zone.kind]?.zone?.(stage, zone));
    }

    fields.get(zone.id)?.update(zone, dt);
  }

  for (const [id, view] of fields) {
    if (!present.has(id)) {
      view?.end();
      fields.delete(id);
    }
  }
};

const wound = (e: CombatEvent, s: Game, me: number) => {
  const a = at(s.p, e.i);
  const { body } = at(units, e.i);
  const { pushX = 0, pushZ = 0, spell = "", owner } = e;
  const force = forceOf(e);
  const power = Math.hypot(pushX, pushZ);
  const way = new T.Vector3(power > 0.1 ? pushX : -a.fx, 0, power > 0.1 ? pushZ : -a.fz).normalize();
  const chest = body.chest(new T.Vector3());

  if (e.boltId !== undefined) {
    ends.set(e.boltId, chest);
  }

  (book[spell]?.hit ?? impact)(stage, { at: chest, way, force, victim: body, color: spellColor(spell) });
  at(units, e.i).hurt(e);
  numbers.show(e, me, altitude(a));

  // Both bodies hang for an instant: the heavier the blow, the longer.
  const pause = e.heavy === true ? 0.1 : Math.max(0, force - 0.3) * 0.16;

  if (pause > 0.01 && !reduced()) {
    at(units, e.i).freeze(pause);

    if (owner !== undefined && owner >= 0 && owner !== e.i && force > 0.4) {
      at(units, owner).freeze(pause * 0.7);
    }
  }
};

const fall = (e: CombatEvent, s: Game) => {
  const killer = e.owner === undefined || e.owner < 0 ? undefined : at(s.p, e.owner).kit;
  at(units, e.i).die(e, at(s.p, e.i), killer);

  if (s.phase !== "fight" && !reduced()) {
    slow = 0.9;
  }
};

const chip = (e: CombatEvent) => {
  const end = new T.Vector3(e.x, boltHeight, e.z);
  sparks(stage, { at: end, color: "#ffd9a0", count: 9, life: [0.12, 0.35], size: [0.008, 0.016], speed: [2, 7], spread: 1.4 });
  dust(stage, { at: end, count: 3, density: 0.35, life: [0.3, 0.7], size: [0.14, 0.34], speed: [0.6, 2], spread: 1.5 });
  rubble(stage, { at: end, count: 4, life: [0.7, 1.4], size: [0.015, 0.045], speed: [1, 3.5], spread: 1.2, way: up });

  if (e.boltId !== undefined) {
    ends.set(e.boltId, end);
  }
};

const shatter = (e: CombatEvent) => {
  const index = cover.findIndex((c) => Math.hypot(c.x - e.x, c.z - e.z) < 0.1);
  const way = new T.Vector3(e.pushX ?? 0, 0, e.pushZ ?? 0);
  const middle = new T.Vector3(e.x, 1.1, e.z);
  world.break(index, way.lengthSq() > 0.01 ? way.normalize() : way.set(0, 0, 1));
  flash(stage, { at: middle, color: "#ffd18a", life: 0.12, size: 1.6 });
  dust(stage, { at: middle, count: 8, density: 0.4, life: [0.6, 1.3], radius: 0.5, size: [0.4, 0.9], speed: [1, 3.4], spread: 2 });
  stage.shake(middle, 0.3);

  if (e.boltId !== undefined) {
    ends.set(e.boltId, middle);
  }
};

/** Spells so large that the day darkens round them. */
const eclipses = new Map([
  ["meteor", 0.5],
  ["zenith", 0.7],
  ["singularity", 0.9],
  ["zero", 0.35],
  ["quake", 0.3],
]);

const show = (e: CombatEvent, s: Game, me: number) => {
  const a = at(s.p, e.i);
  const unit = at(units, e.i);
  const spell = book[e.spell ?? ""];

  switch (e.k) {
    case "cast": {
      const cast = castOf(e, a);
      unit.cast(cast.spell.kind, cast.spell.windup);
      spell?.windup?.(stage, cast);
      break;
    }

    case "release": {
      spell?.release?.(stage, castOf(e, a));
      night = Math.max(night, (eclipses.get(e.spell ?? "") ?? 0) * (e.i === me ? 1 : 0.6));
      break;
    }

    case "fire": {
      unit.cast(e.spell ?? "", 0);
      spell?.release?.(stage, castOf(e, a));
      break;
    }

    case "dash": {
      unit.cast(e.spell ?? "", 0);
      spell?.release?.(stage, castOf({ ...e, tx: e.x + a.dx * 5, tz: e.z + a.dz * 5 }, a));
      break;
    }

    case "blink": {
      departed.set(e.i, { x: e.x, z: e.z });
      break;
    }

    case "blinkIn": {
      unit.cast(e.spell ?? "", 0);
      spell?.release?.(stage, castOf({ ...e, tx: e.x, tz: e.z }, a, departed.get(e.i)));
      break;
    }

    case "return": {
      const { body } = unit;
      const turned = { at: new T.Vector3(e.x, boltHeight, e.z), way: body.forward(new T.Vector3()) };
      book.mirror?.strike?.(stage, { ...turned, radius: 1.5, body });
      break;
    }

    case "strike": {
      spell?.strike?.(stage, {
        at: new T.Vector3(e.x, 0, e.z),
        way: unit.body.forward(new T.Vector3()),
        radius: e.radius ?? 1,
        body: unit.body,
      });
      break;
    }

    case "hit": {
      wound(e, s, me);
      break;
    }

    case "burn":
    case "heal": {
      numbers.show(e, me, altitude(a));
      break;
    }

    case "ko": {
      fall(e, s);
      break;
    }

    case "block": {
      chip(e);
      break;
    }

    case "shatter": {
      shatter(e);
      break;
    }

    default: {
      break;
    }
  }
};

export const reset = () => {
  for (const flight of flights.values()) {
    flight.view?.end();
  }

  for (const view of fields.values()) {
    view?.end();
  }

  flights.clear();
  fields.clear();
  ends.clear();
  departed.clear();
  numbers.clear();

  for (const unit of units) {
    unit.clear();
  }

  fx.clear();
  rig.cut();
  budget.clear();
  last = 0;
  night = 0;
  slow = 0;
  celebrated = false;
};

export type Sound = (e: CombatEvent, volume: number, pan: number) => void;

export interface Aiming {
  look: typeof sight;
  aim: Point;
  /** The spell in hand. */
  spell: Spell | undefined;
}

const ear = new T.Vector3();

const hear = (e: CombatEvent, a: Fighter, me: number, sound: Sound) => {
  const d = Math.hypot(e.x - a.x, e.z - a.z);
  const own = e.i === me || e.owner === me;
  ear.set(e.x, 1, e.z).applyMatrix4(camera.matrixWorldInverse);
  sound(e, own ? 1 : 0.7 / (1 + (d / 9) ** 2), d < 1.5 ? 0 : T.MathUtils.clamp(ear.x / (d + 4), -0.8, 0.8));
};

let roundShown = -1;

export const draw = (s: Game, me: number, time: number, step: number, sound: Sound, aiming: Aiming) => {
  const player = at(s.p, me);
  const follow = player.h > 0 ? me : Math.max(0, player.target);
  const watching = player.h > 0 || s.phase !== "fight";
  const a = at(s.p, watching ? me : follow);
  // The last blow of a round plays out slowly.
  slow = Math.max(0, slow - step);
  const dt = slow > 0 ? step * 0.35 : step;

  if (roundShown !== s.round || (s.phase === "ready" && celebrated)) {
    roundShown = s.round;
    celebrated = false;
    const heard = last;
    reset();
    last = heard;
  }

  stage.local = watching ? me : follow;

  for (const [i, p] of s.p.entries()) {
    at(units, i).wear(p.kit);
  }

  for (const e of s.events) {
    if (e.id > last) {
      last = e.id;

      if (s.t - e.t <= 0.5) {
        show(e, s, me);
        hear(e, a, me, sound);
      }
    }
  }

  for (const [i, unit] of units.entries()) {
    const p = at(s.p, i);
    const distance = Math.hypot(camera.position.x - p.x, camera.position.z - p.z);
    unit.draw(p, s, dt, distance, i !== follow && budget.scale < 1);
  }

  if (!celebrated && (s.phase === "pick" || s.phase === "end") && s.win !== undefined && s.win >= 0) {
    celebrated = true;
    at(units, s.win).victory();
  }

  showBolts(s.shots, dt);
  showZones(s.zones, dt);
  const live = player.h > 0 && (s.phase === "fight" || s.phase === "ready");
  const spell = live ? aiming.spell : undefined;
  mark(player, aiming.aim, spell, step);
  rig.place(a, player.h > 0 ? aiming.look : undefined, spell?.shape === "point", step);
  fx.update(dt);
  night *= Math.exp(-dt * 1.9);
  world.dim(night);
  world.update({ radius: s.r, coverHp: s.coverHp, time, focus: a }, dt);
  measurePanels();

  for (const [i, plate] of plates.entries()) {
    if (i === follow) {
      plate.hide();
    } else {
      plate.place(at(s.p, i), a, s.coverHp);
    }
  }

  numbers.update(s, me, dt);
  const { scale } = budget;
  budget.sample(document.hidden ? 0 : step);

  if (budget.scale !== scale) {
    resize();
  }

  scene.updateMatrixWorld();
  world.reflect(budget.mirror, dt);
  finish.render(dt, budget.overloaded);
};
