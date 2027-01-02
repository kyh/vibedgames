import { watchContextLoss } from "@repo/embed";
import * as T from "three";
import type { sight } from "./aim.ts";
import { altitude, cover } from "./arena.ts";
import { dust, flash, impact, rubble, sparks, warmBlocks } from "./fx/index.ts";
import { createFinish } from "./fx/finish.ts";
import { paved } from "./fx/floors.ts";
import { createOmens } from "./fx/omen.ts";
import { createStage } from "./fx/stage.ts";
import type { BoltView, Cast, SpellFx, ZoneView } from "./fx/types.ts";
import { heroes, spellsFor } from "./heroes.ts";
import type { Spell } from "./heroes.ts";
import { fallSeconds } from "./hud.ts";
import { figures, measurePanels, nameplate } from "./labels.ts";
import { follower } from "./lens.ts";
import { frameBudget } from "./pacing.ts";
import { palette } from "./regalia.ts";
import { reticle } from "./reticle.ts";
import { detailLayer } from "./silhouette.ts";
import { looks } from "./spells/book.ts";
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
const finish = createFinish({ renderer, scene, camera, low, reduced });

const fx = createStage({
  scene,
  camera,
  finish,
  low,
  reduced,
  sun: world.toSun,
  ground: world.ground,
  floor: paved(),
  body: (index) => at(units, index).body,
});

const { stage } = fx;
const units = palette.map((color, seat) => createUnit(stage, seat, color));
const plates = palette.map((color, seat) => nameplate(hud, seat, color, camera));
const omens = createOmens(stage);
const numbers = figures(hud, camera);
const mark = reticle(scene, world.ground);
const rig = follower(camera, reduced);

for (const [seat, unit] of units.entries()) {
  unit.wear(seat % heroes.length);
}

warmBlocks(stage);

for (const spell of looks.values()) {
  spell.warm?.(stage);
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

const spellOf: (a: Fighter, kind: string | undefined) => Spell = (a, kind) =>
  spellsFor(a.kit).find((spell) => spell.kind === kind) ?? spellsFor(a.kit)[0];

const castOf: (e: CombatEvent, a: Fighter, from?: Point) => Cast = (e, a, from = e) => {
  const start = new T.Vector3(from.x, 0, from.z);
  const aim = new T.Vector3(e.tx ?? e.x + a.fx * 10, 0, e.tz ?? e.z + a.fz * 10);
  const way = aim.clone().sub(start);

  if (way.lengthSq() < 0.01) {
    way.set(a.fx, 0, a.fz);
  }

  return {
    spell: spellOf(a, e.spell),
    body: at(units, e.i).body,
    from: start,
    aim,
    way: way.normalize(),
    seconds: a.auraT,
  };
};

interface Flight {
  view: BoltView | undefined;
  owner: number;
  age: number;
  offset: T.Vector3;
  at: T.Vector3;
  way: T.Vector3;
}

const flights = new Map<number, Flight>();
const fields = new Map<number, ZoneView | undefined>();
const ends = new Map<number, T.Vector3>();
const departed = new Map<number, Point>();
const present = new Set<number>();
let last = 0;
let night = 0;
let slow = 0;
let celebrated = false;
let mourning = 0;
let standing = false;
let decided = 0;
let drawnAt = 0;
let followed = -1;

const launchBolt = (q: Shot) => {
  const { body } = at(units, q.i);
  const spread = body.hand("right", new T.Vector3()).sub(spot.set(q.x, boltHeight, q.z));
  const young = q.life > 1.5;

  const flight: Flight = {
    view: looks.get(q.kind)?.bolt?.(stage, body),
    owner: q.i,
    age: 0,
    offset: young && spread.length() < 3.4 ? spread : spread.setScalar(0),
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
    const settle = Math.max(0, 1 - flight.age / 0.16) ** 2;
    flight.at.set(q.x, boltHeight, q.z).addScaledVector(flight.offset, settle);
    flight.way.set(q.vx, 0, q.vz).normalize();
    flight.view?.update(flight.at, flight.way, flight.age, dt);
    flight.age += dt;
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
      fields.set(zone.id, looks.get(zone.kind)?.zone?.(stage, zone));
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

  const way = new T.Vector3(
    power > 0.1 ? pushX : -a.fx,
    0,
    power > 0.1 ? pushZ : -a.fz,
  ).normalize();

  const chest = body.chest(new T.Vector3());

  if (e.boltId !== undefined) {
    ends.set(e.boltId, chest);
  }

  (looks.get(spell)?.hit ?? impact)(stage, {
    at: chest,
    way,
    force,
    victim: body,
    color: spellColor(spell),
  });
  at(units, e.i).hurt(e);
  numbers.show(e, me, altitude(a));

  const { damage = 0 } = e;
  const beat = damage >= 12 ? 0.04 : 0.017;
  const light = damage < 4 ? 0 : Math.max(beat, (force - 0.3) * 0.16);
  const pause = e.heavy === true ? 0.1 : light;

  if (pause > 0.01 && !reduced()) {
    at(units, e.i).freeze(pause, e.i !== me);

    if (owner !== undefined && owner >= 0 && owner !== e.i && pause > 0.03) {
      at(units, owner).freeze(pause * 0.7, false);
    }
  }
};

const killHold = 0.15;

const fall = (e: CombatEvent, s: Game, me: number) => {
  const { i, owner = -1 } = e;
  at(units, i).die(e, at(s.p, i), owner < 0 ? undefined : at(s.p, owner).kit);

  if (e.spell !== "lava" && !reduced()) {
    at(units, i).freeze(killHold, i !== me);

    if (owner >= 0 && owner !== i) {
      at(units, owner).freeze(killHold * 0.7, false);
    }
  }

  if (s.phase !== "fight" && !reduced()) {
    slow = 0.9;
  }
};

const chip = (e: CombatEvent) => {
  const end = new T.Vector3(e.x, boltHeight, e.z);
  sparks(stage, {
    at: end,
    color: "#ffd9a0",
    count: 9,
    life: [0.12, 0.35],
    size: [0.008, 0.016],
    speed: [2, 7],
    spread: 1.4,
  });
  dust(stage, {
    at: end,
    count: 3,
    density: 0.35,
    life: [0.3, 0.7],
    size: [0.14, 0.34],
    speed: [0.6, 2],
    spread: 1.5,
  });
  rubble(stage, {
    at: end,
    count: 4,
    life: [0.7, 1.4],
    size: [0.015, 0.045],
    speed: [1, 3.5],
    spread: 1.2,
    way: up,
  });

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
  dust(stage, {
    at: middle,
    count: 8,
    density: 0.4,
    life: [0.6, 1.3],
    radius: 0.5,
    size: [0.4, 0.9],
    speed: [1, 3.4],
    spread: 2,
  });
  stage.shake(middle, 0.3);

  if (e.boltId !== undefined) {
    ends.set(e.boltId, middle);
  }
};

const eclipses = new Map([
  ["meteor", 0.5],
  ["zenith", 0.7],
  ["singularity", 0.9],
  ["zero", 0.35],
  ["quake", 0.3],
]);

interface Scene {
  a: Fighter;
  s: Game;
  me: number;
  unit: (typeof units)[number];
  look: SpellFx | undefined;
}

const dodge = ({ a, look, unit }: Scene, e: CombatEvent, from?: Point) => {
  unit.cast(e.spell ?? "", 0);
  look?.release?.(stage, castOf(e, a, from));
};

const shown = new Map<string, (e: CombatEvent, scene: Scene) => void>([
  [
    "cast",
    (e, { a, look, unit }) => {
      const cast = castOf(e, a);
      unit.cast(cast.spell.kind, cast.spell.windup);
      look?.windup?.(stage, cast);
    },
  ],
  [
    "release",
    (e, { a, look, me }) => {
      look?.release?.(stage, castOf(e, a));
      night = Math.max(night, (eclipses.get(e.spell ?? "") ?? 0) * (e.i === me ? 1 : 0.6));
    },
  ],
  [
    "fire",
    (e, given) => {
      dodge(given, e);
    },
  ],
  [
    "dash",
    (e, given) => {
      const { dx, dz } = given.a;
      dodge(given, { ...e, tx: e.x + dx * 5, tz: e.z + dz * 5 });
    },
  ],
  [
    "blink",
    (e) => {
      departed.set(e.i, { x: e.x, z: e.z });
    },
  ],
  [
    "blinkIn",
    (e, given) => {
      dodge(given, { ...e, tx: e.x, tz: e.z }, departed.get(e.i));
    },
  ],
  [
    "return",
    (e, { unit: { body } }) => {
      looks.get("mirror")?.strike?.(stage, {
        at: new T.Vector3(e.x, boltHeight, e.z),
        way: body.forward(new T.Vector3()),
        radius: 1.5,
        body,
      });
    },
  ],
  [
    "strike",
    (e, { look, unit: { body } }) => {
      look?.strike?.(stage, {
        at: new T.Vector3(e.x, 0, e.z),
        way: body.forward(new T.Vector3()),
        radius: e.radius ?? 1,
        body,
      });
    },
  ],
  [
    "hit",
    (e, { me, s }) => {
      wound(e, s, me);
    },
  ],
  [
    "burn",
    (e, { a, me }) => {
      numbers.show(e, me, altitude(a));
    },
  ],
  [
    "heal",
    (e, { a, me }) => {
      numbers.show(e, me, altitude(a));
    },
  ],
  [
    "ko",
    (e, { me, s }) => {
      fall(e, s, me);
    },
  ],
  ["block", chip],
  ["shatter", shatter],
]);

const show = (e: CombatEvent, s: Game, me: number) => {
  shown.get(e.k)?.(e, {
    a: at(s.p, e.i),
    s,
    me,
    unit: at(units, e.i),
    look: looks.get(e.spell ?? ""),
  });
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

  omens.clear();
  fx.clear();
  rig.cut();
  budget.clear();
  last = 0;
  night = 0;
  slow = 0;
  mourning = 0;
  standing = false;
  decided = 0;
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
  sound(
    e,
    own ? 1 : 0.7 / (1 + (d / 9) ** 2),
    d < 1.5 ? 0 : T.MathUtils.clamp(ear.x / (d + 4), -0.8, 0.8),
  );
};

let roundShown = -1;

const replay = (s: Game, a: Fighter, me: number, sound: Sound) => {
  for (const e of s.events) {
    if (e.id > last) {
      last = e.id;

      if (s.t - e.t <= 0.5) {
        show(e, s, me);
        hear(e, a, me, sound);
      }
    }
  }
};

const startRound = (s: Game) => {
  if (roundShown === s.round && !(s.phase === "ready" && celebrated)) {
    return;
  }

  roundShown = s.round;
  const heard = last;
  reset();
  last = heard;
};

const celebrate = ({ phase, win = -1 }: Game) => {
  if (!celebrated && (phase === "pick" || phase === "end") && win >= 0) {
    celebrated = true;
    at(units, win).victory();
  }
};

const showFighters = (s: Game, follow: number, dt: number) => {
  for (const [i, unit] of units.entries()) {
    const p = at(s.p, i);
    const distance = Math.hypot(camera.position.x - p.x, camera.position.z - p.z);
    unit.draw(p, s, dt, distance, i !== follow && budget.scale < 1);
  }

  celebrate(s);
};

const showLabels = (s: Game, me: number, follow: number, dt: number) => {
  measurePanels();

  for (const [i, plate] of plates.entries()) {
    if (i === follow) {
      plate.hide();
    } else {
      plate.place(at(s.p, i), at(s.p, follow), s.coverHp);
    }
  }

  numbers.update(s, me, dt);
};

const keepPace = (step: number) => {
  const { scale } = budget;
  budget.sample(document.hidden ? 0 : step);

  if (budget.scale !== scale) {
    resize();
  }
};

/** Whether the picture still stays with the beaten player's body. */
export const mourns = () => mourning > 0;

const lastFallSeconds = 1.2;

const watched = ({ phase, t, win = -1 }: Game, { target }: Fighter, step: number) => {
  const skipped = t - drawnAt > 1;
  decided = phase === "pick" || phase === "end" ? decided + step : 0;

  if (win >= 0 && decided > 0 && (skipped || decided > lastFallSeconds)) {
    decided = Math.max(decided, lastFallSeconds);

    return win;
  }

  return phase === "fight" && target >= 0 ? target : Math.max(0, followed);
};

export const draw = (
  s: Game,
  me: number,
  time: number,
  step: number,
  sound: Sound,
  aiming: Aiming,
) => {
  const player = at(s.p, me);
  const alive = player.h > 0;
  mourning = standing && !alive ? fallSeconds : Math.max(0, mourning - step);
  standing = alive;
  const follow = alive || mourning > 0 ? me : watched(s, player, step);
  const own = follow === me;
  drawnAt = s.t;
  const live = alive && (s.phase === "fight" || s.phase === "ready");
  const spell = live ? aiming.spell : undefined;
  slow = Math.max(0, slow - step);
  const dt = slow > 0 ? step * 0.35 : step;
  startRound(s);
  stage.local = follow;

  for (const [i, p] of s.p.entries()) {
    at(units, i).wear(p.kit);
  }

  replay(s, at(s.p, follow), me, sound);
  showFighters(s, follow, dt);
  const { x, z } = at(units, follow).spot;
  const a = { ...at(s.p, follow), x, z };

  if (followed !== follow) {
    followed = follow;
    rig.cut();
    finish.cut();
  }

  showBolts(s.shots, dt);
  showZones(s.zones, dt);
  mark(player, aiming.aim, spell, step);
  rig.place(a, own ? aiming.look : undefined, spell?.area === "point", step);
  omens.update(s.zones, stage.local, dt);
  fx.update(dt);
  night *= Math.exp(-dt * 1.9);
  world.dim(night);
  world.update({ radius: s.r, coverHp: s.coverHp, time, focus: a }, dt);
  showLabels(s, me, follow, dt);
  keepPace(step);
  scene.updateMatrixWorld();
  world.reflect(budget.mirror, dt);
  finish.render(dt, budget.overloaded);
};
