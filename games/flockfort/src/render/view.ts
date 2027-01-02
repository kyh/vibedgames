import * as THREE from "three";

import type { Cue, Pose } from "../net/wire.ts";
import { CHARGE_WIND, FLIGHT, GRID, PIECES, PIECE_KINDS } from "../shared/constants.ts";
import type { PieceKind } from "../shared/constants.ts";
import { COVER, MID, PEN, at } from "../sim/map.ts";
import { ROW } from "../sim/lineup.ts";
import { STAGE } from "../sim/vignette.ts";
import { fullHp, isRaised, workOf } from "../sim/piece.ts";
import type { Piece } from "../sim/piece.ts";
import { eyesOf, sees } from "../sim/sight.ts";
import { MEND_REACH, OAK_REACH, cropOf, shadeOf } from "../sim/works.ts";
import { isPup, starOf } from "../sim/world.ts";
import type { Team, Unit, World } from "../sim/world.ts";
import type { Hud } from "../ui/hud.ts";
import { Actor } from "./actors.ts";
import { Bees } from "./bees.ts";
import { BEATS, Badges } from "./badges.ts";
import type { Badge } from "./badges.ts";
import { CALLS, GRIP, SLAM, carry, flownAt } from "./motion.ts";
import { Forts, TOPPER, tableOf } from "./forts.ts";
import { Fx } from "./fx.ts";
import { Ghost } from "./ghost.ts";
import type { Plan } from "./ghost.ts";
import { Ground } from "./ground.ts";
import { Halos } from "./halos.ts";
import { lie } from "./lie.ts";
import type { Flame } from "./halos.ts";
import { Mist } from "./mist.ts";
import { setNightfall, world as painted } from "./paint.ts";
import { PAINT, coat } from "./palette.ts";
import type { Stage } from "./stage.ts";

const DISTANCE = 31;
const TOGETHER = 9;
const HUFF_SECONDS = 0.8;

const LINGER = 0.4;
const TAG = 0.68;

const ROOF = 2.3;

const POP = 0.26;

const CHIPS: Record<PieceKind, string[]> = {
  bell: [PAINT.gold, PAINT.stone, PAINT.wood],
  bellows: [PAINT.clay, PAINT.gold, PAINT.wood],
  burrow: [PAINT.moss, PAINT.wood, PAINT.stone],
  clover: [PAINT.leaf, PAINT.moss, PAINT.woodDark],
  coil: ["#d8794f", "#4fb6a2", PAINT.gold],
  crate: ["#c98a5a", "#e2b27c", PAINT.wood],
  decoy: [PAINT.hay, PAINT.hayLight, PAINT.cream],
  hedge: ["#58b64a", "#a5d84e", PAINT.woodLight],
  hive: [PAINT.gold, PAINT.hayLight, PAINT.wood],
  hollow: [PAINT.hay, PAINT.hayLight, PAINT.hayDark],
  keep: [PAINT.stone, PAINT.red, PAINT.redLight, PAINT.wood],
  lantern: [PAINT.red, PAINT.hayLight, PAINT.woodDark],
  mistpot: ["#544a74", "#6f6494", PAINT.stone],
  oak: [PAINT.bark, "#4fb350", PAINT.woodLight],
  spikes: [PAINT.wood, PAINT.woodLight, PAINT.rope],
  stone: [PAINT.stone, PAINT.stoneLight, PAINT.stoneDark],
};

const LAMPS = new Map<PieceKind, { r: number; size: number; high: number; out: number }>([
  ["coil", { high: 3, out: 0.2, r: 6, size: 4 }],
  ["hive", { high: 1, out: 0.6, r: 4, size: 3 }],
  ["keep", { high: 2.06, out: 1.9, r: 4.6, size: 2.6 }],
  ["lantern", { high: 2.04, out: 0.2, r: 7, size: 3.6 }],
  ["mistpot", { high: 0.5, out: 0.5, r: 4, size: 2.6 }],
  ["oak", { high: 1.1, out: 0.7, r: 5, size: 2.6 }],
]);

const TOLL = 7.5;

const PIECES_BY_NAME = new Map<string, PieceKind>(PIECE_KINDS.map((kind) => [kind, kind]));

const NIGH = { blind: false, keen: true, lift: 0, r: 8 };

interface Point {
  x: number;
  y: number;
}

interface Trail {
  last: THREE.Vector3 | null;
}

interface Spring {
  at: number;
  from: { x: number; y: number };
  x: number;
  y: number;
}

/** One frame of a replay: whose moment it is, how close in to be, and the clocks to draw it on. */
export interface Rerun {
  id: string;
  by: string;
  push: number;
  fresh: boolean;
  now: number;
  dt: number;
  real: number;
}

/** Everything on screen that isn't the interface: takes a world and poses, draws them. */
export class View {
  readonly stage: Stage;
  readonly fx = new Fx();
  private readonly ground = new Ground();
  private readonly forts: Forts;
  private readonly ghosts: Ghost;
  private readonly mist = new Mist();
  private readonly tied = new Map<string, number>();
  private readonly halos = new Halos();
  private readonly badges = new Badges();
  private readonly bees = new Bees();
  private readonly pups = new Map<string, number>();
  private readonly litters = new Map<string, number>();
  private readonly popped = new Map<string, number>();
  private readonly hops = new Map<string, { x: number; y: number; at: number }>();
  private readonly hud: Hud;
  private readonly actors = new Map<string, Actor>();
  private readonly nudges = new Map<string, { x: number; y: number }>();
  private readonly last = new Map<string, Pose>();
  private readonly pace = new Map<string, number>();
  private readonly lunges = new Map<string, number>();
  private readonly presence = new Map<string, { seenAt: number; k: number }>();
  private readonly going = new Map<string, { x: number; y: number }>();
  private readonly landed = new Map<string, number>();
  private readonly tossed = new Map<
    string,
    { x: number; y: number; at: number; by: string; high: number; from: { x: number; y: number } }
  >();
  private readonly dodges = new Map<string, Spring>();
  private readonly crops = new Map<number, number>();
  private choosing = false;
  private chosen = "";
  private howls: { id: string; at: number }[] = [];
  private later: { at: number; run: (now: number) => void }[] = [];
  private readonly spot = new THREE.Vector3();
  private built: World | null = null;
  private mine = "";
  private curtained = false;
  private rerun = false;
  private hero = "";
  private star: Actor | null = null;
  private snap = true;
  private dawn = true;
  private dayOnly: World | null = null;
  private mapAt = 0;
  private wake: { x: number; y: number; until: number } | null = null;
  private readonly freed = new Map<string, number>();
  private focus = { x: MID, y: MID };
  private readonly onLanded: (x: number, y: number) => void;

  constructor(stage: Stage, hud: Hud, onLanded: (x: number, y: number) => void) {
    this.onLanded = onLanded;
    this.stage = stage;
    this.hud = hud;
    this.forts = new Forts();
    this.ghosts = new Ghost();
    stage.scene.add(
      this.ground.group,
      this.forts.group,
      this.ghosts.group,
      this.fx.group,
      this.halos.mesh,
      this.badges.group,
      this.bees.mesh,
    );
  }

  /** What a match needs and the title doesn't, in small pieces. */
  get jobs() {
    return this.forts.jobs;
  }

  reset() {
    this.built = null;
  }

  cut() {
    this.snap = true;
  }

  get lingering() {
    return this.wake !== null;
  }

  /** Stay with the player from where they were caught, through the air, to the pen. */
  linger(x: number, y: number, until: number) {
    this.wake = { until, x, y };
  }

  /** Keep a predicted piece's looks when the host's real one takes its place. */
  adopt(guess: number, real: number) {
    this.forts.rename(guess, real);
  }

  private prepare(world: World) {
    if (this.built?.field === world.field) {
      return;
    }

    this.built = world;
    this.ground.build(world);
    this.clear();
  }

  private clear() {
    this.forts.reset();
    this.fx.reset();
    this.badges.reset();
    this.bees.reset();
    this.mist.reset();
    this.tied.clear();
    this.snap = true;
    this.dawn = true;
    this.wake = null;
    this.curtained = false;
    this.last.clear();
    this.presence.clear();
    this.going.clear();
    this.tossed.clear();
    this.dodges.clear();
    this.crops.clear();
    this.howls = [];
    this.later = [];
    this.rerun = false;

    for (const actor of this.actors.values()) {
      actor.dispose();
    }

    this.actors.clear();
  }

  title(world: World, poses: Map<string, Pose>, now: number, dt: number) {
    this.dayOnly = world;
    this.prepare(world);
    this.ghosts.hide();
    this.stage.orbit(STAGE.x, STAGE.y + 1, 0.12 + Math.sin(now * 0.13) * 0.16);
    this.focus = { ...STAGE };
    this.draw(world, poses, null, now, dt);
  }

  /** One side's types in a row, the picked one ahead of the rest. */
  choose(world: World, poses: Map<string, Pose>, chosen: Unit | null, now: number, dt: number) {
    this.dayOnly = world;
    this.prepare(world);
    this.ghosts.hide();
    const wolf = chosen?.team === "wolf";
    this.stage.parade(ROW.x, ROW.y, wolf ? 1.75 : 1.2, dt, this.snap);
    this.snap = false;
    this.focus = { x: ROW.x, y: ROW.y };
    this.choosing = true;
    this.draw(world, poses, chosen, now, dt);
    this.choosing = false;

    if (chosen && chosen.id !== this.chosen) {
      this.actors.get(chosen.id)?.cheer(now + 1.1, now);
    }

    this.chosen = chosen?.id ?? "";
  }

  /** The end of a round: the winners take a bow in the pen, with the losers behind them. */
  curtain(world: World, me: Unit | null, now: number, dt: number) {
    this.prepare(world);
    this.ghosts.hide();
    const star = starOf(world);
    this.star = star ? (this.actors.get(star.id) ?? null) : null;
    const rank = (u: Unit) => (u.id === star?.id ? 1 : 0) - (u.id === me?.id ? 2 : 0);

    const cast = [...world.units.values()]
      .filter((u) => !isPup(u))
      .toSorted((a, b) => rank(a) - rank(b));

    if (this.rerun) {
      this.clear();
    }

    if (!this.curtained) {
      this.curtained = true;
      this.tossed.clear();
      this.fx.reset();
      this.presence.clear();
      this.last.clear();
      this.dawn = true;
    }

    this.wake = null;
    const poses = new Map<string, Pose>();

    for (const front of [true, false]) {
      const row = cast.filter((u) => (u.team === "sheep") === front);
      const gap = front ? Math.min(2, 7.2 / Math.max(1, row.length - 1)) : 3.4;

      for (const [i, u] of row.entries()) {
        const off = i - (row.length - 1) / 2;
        poses.set(u.id, {
          a: 0,
          f: Math.PI / 2,
          x: MID + off * gap,
          y: MID + (front ? 0.1 : -2.9) + (i % 2) * (front ? 0.75 : 0.4),
        });

        const actor = this.actors.get(u.id);

        if (u.team === world.win) {
          actor?.cheer(now + 0.6, now);
        } else {
          actor?.sulk(now + 0.6);
        }
      }
    }

    for (const [id, actor] of this.actors) {
      actor.root.visible &&= poses.has(id);
    }

    this.focus = { x: MID, y: MID };
    this.stage.bow(MID, MID + 0.6, Math.sin(now * 0.4) * 0.07);
    this.draw(world, poses, me, now, dt);
  }

  /** A moment shown again: no fog, close in on whoever did it. */
  again(world: World, poses: Map<string, Pose>, shot: Rerun) {
    this.prepare(world);
    this.ghosts.hide();

    if (shot.fresh) {
      this.clear();
      this.rerun = true;
    }

    const hero = poses.get(shot.id);
    const other = poses.get(shot.by);
    const apart = hero && other ? Math.hypot(other.x - hero.x, other.y - hero.y) : 99;
    const both = apart < TOGETHER;

    if (hero) {
      const share = both ? 0.5 : 0;
      this.focus = {
        x: hero.x + ((other?.x ?? 0) - hero.x) * share,
        y: hero.y + ((other?.y ?? 0) - hero.y) * share,
      };
    }

    const x = Math.min(GRID - 5, Math.max(5, this.focus.x));
    const y = Math.min(GRID - 3, Math.max(4, this.focus.y - 0.6));
    const tall = this.stage.camera.aspect < 1;
    const close = tall ? 1 + shot.push * 4 : 6 + shot.push * 7;
    const wide = both ? Math.max(0, apart - (tall ? 3 : 4.5)) * (tall ? 2.6 : 1.5) : 0;
    this.stage.follow(x, y, DISTANCE - close + wide, shot.real, this.snap);
    this.snap = false;
    this.fx.brim = this.stage.brim(0.1);
    this.hero = shot.id;
    this.draw(world, poses, null, shot.now, shot.dt);
    this.hero = "";
  }

  frame(
    world: World,
    poses: Map<string, Pose>,
    me: Unit | null,
    now: number,
    dt: number,
    lift: number,
  ) {
    this.prepare(world);
    const watch = me ?? [...world.units.values()].find((u) => !u.puff) ?? null;
    const pose = watch ? poses.get(watch.id) : null;

    if (pose) {
      this.focus = { x: pose.x, y: pose.y };
    }

    const { wake } = this;
    let near = 0;

    if (wake && now < wake.until) {
      const toss = 1 - (wake.until - now) / FLIGHT;
      const k = flownAt(toss);
      this.focus = {
        x: wake.x + (this.focus.x - wake.x) * k,
        y: wake.y + (this.focus.y - wake.y) * k,
      };
      near = toss < GRIP ? 6 : 0;
    } else {
      this.wake = null;
    }

    const x = Math.min(GRID - 6, Math.max(6, this.focus.x));
    const y = Math.min(GRID - 3, Math.max(5, this.focus.y));
    this.stage.follow(x, y, DISTANCE + lift - near, dt, this.snap);
    this.fx.brim = Infinity;
    this.snap = false;
    this.draw(world, poses, me, now, dt);
  }

  private dismiss(world: World) {
    for (const [id, actor] of this.actors) {
      if (!world.units.has(id)) {
        actor.dispose();
        this.actors.delete(id);
        this.last.delete(id);
        this.nudges.delete(id);
      }
    }
  }

  private draw(world: World, poses: Map<string, Pose>, me: Unit | null, now: number, dt: number) {
    const team = this.curtained || this.choosing ? null : (me?.team ?? null);
    this.mine = me?.id ?? "";
    this.mist.update(world, team, now, this.wake);
    const shows = this.sight(world, team, now);

    for (const unit of world.units.values()) {
      const pose = poses.get(unit.id);

      if (pose) {
        this.drawUnit(world, unit, pose, me, shows(unit), now, dt);
      }
    }

    this.stackTags(dt);
    this.callOut(now);
    this.comeDue(now);
    const bodies = this.bodies();
    this.fx.sidestep(bodies, now);

    const view = {
      eye: this.stage.camera.position,
      look: this.stage.aim,
      sees: this.stage.frame(),
    };

    painted.uClock.value = now % 1000;
    painted.uFocus.value.set(this.focus.x, this.focus.y, world === this.dayOnly ? 12 : 5.5);
    const spots = (x: number, z: number) => this.mist.sees(x, z);
    this.ground.sway(world, view, { bodies, spots }, now, dt);
    this.trace(view.eye);
    this.ground.slacken(this.treading(), dt);
    this.lamps(world, poses, me);
    this.forts.domes = this.fx.shields;
    this.forts.bodies = bodies;
    this.forts.hero = this.standing();
    this.fx.faces = this.faces();

    this.dismiss(world);

    const lens = { camera: this.stage.camera, sees: view.sees };
    this.forts.update(world, this.mist, now, lens, (x, y, z) => this.fx.clear(x, y, z));
    this.badges.update(this.marks(world, now), now);
    this.steam(world, now, dt);
    this.bees.update(
      now,
      [...world.pieces.values()].flatMap((p) =>
        workOf(p) === "hive" && this.mist.sees(p.x, p.y)
          ? {
              high: (isRaised(p) ? tableOf(p.kind, p.tier) : 0) + lie(p.x + 1, p.y + 1),
              x: p.x + 1,
              z: p.y + 1,
            }
          : [],
      ),
    );

    for (const p of this.forts.cracked) {
      if (this.mist.sees(p.x, p.y)) {
        const half = PIECES[p.kind].size / 2;
        this.fx.crumble(p.kind, p.x + half, p.y + half, now, CHIPS[p.kind]);
      }
    }

    this.fx.update(now, dt, this.forts.rocks, (f) => {
      this.fx.crater(f.x, f.y, now - 0.05);

      for (const actor of this.actors.values()) {
        if (Math.hypot(actor.root.position.x - f.x, actor.root.position.z - f.y) < 3.6) {
          actor.flatten(now);
        }
      }

      this.stage.kick(Math.max(0, 0.7 - Math.hypot(f.x - this.focus.x, f.y - this.focus.y) / 30));
      this.onLanded(f.x, f.y);
    });
    this.stage.setNight(this.dark(world, now), this.dawn ? 10 : dt);
    this.dawn = false;

    if (me && !this.choosing && now >= this.mapAt) {
      this.mapAt = now + 0.2;
      const { lit: seen, met } = this.mist;
      const pieces = this.forts.remembered;
      this.hud.drawMap(world, { me, met, night: world.isNight(now), pieces, seen, shows });
    }

    this.stage.render();
  }

  private sight(world: World, team: Team | null, now: number) {
    if (team === null) {
      return () => true;
    }

    const eyes = eyesOf(world, team, now);

    if (this.wake) {
      eyes.push({ ...NIGH, x: this.wake.x, y: this.wake.y });
    }

    return (u: Unit) => sees(world, eyes, team, u, now);
  }

  private dark(world: World, now: number) {
    if (this.curtained) {
      return world.win === "wolf";
    }

    return world !== this.dayOnly && world.isNight(now);
  }

  private bodies() {
    return [...this.actors.values()].flatMap(({ high, root, team }) => {
      const wide = team === "wolf" ? 0.75 : 0.45;

      return root.visible
        ? { wide: high > 0.4 ? wide + 0.7 : wide, x: root.position.x, z: root.position.z }
        : [];
    });
  }

  private standing() {
    const own = this.actors.get(this.mine);

    return own?.root.visible === true ? { x: own.root.position.x, z: own.root.position.z } : null;
  }

  private trace(eye: THREE.Vector3) {
    for (const actor of this.actors.values()) {
      const { x, z } = actor.root.position;
      const wide = actor.team === "wolf" ? 1 : 0.7;
      actor.trace(actor.root.visible && this.ground.screens({ wide, x, z }, eye));
    }
  }

  private treading() {
    return [...this.actors.values()].flatMap(({ root, team }) =>
      root.visible && team === "sheep" ? { x: root.position.x, z: root.position.z } : [],
    );
  }

  private comeDue(now: number) {
    const due = this.later.filter((l) => l.at <= now);
    this.later = this.later.filter((l) => l.at > now);

    for (const { run } of due) {
      run(now);
    }
  }

  private static hidden(world: World, unit: Unit, now: number) {
    const [x, y] = [Math.floor(unit.x), Math.floor(unit.y)];
    const under = world.shaded(x, y) || world.coverAt(x, y) === COVER.leaf;

    return unit.team === "sheep" && under && !world.bared(now) && now > world.huntAt;
  }

  private marks(world: World, now: number) {
    if (this.curtained) {
      return [];
    }

    const badges: Badge[] = [];

    for (const u of world.units.values()) {
      const actor = this.actors.get(u.id);

      if (actor?.root.visible === true && !u.puff) {
        const { x, y, z } = actor.root.position;
        const over = { x, y: y + actor.high + actor.tall, z };

        if (u.rallyUntil > now && u.cloakUntil <= now) {
          badges.push({ kind: "roused", wide: isPup(u) ? 0.75 : 1.45, x, y, z });
        }

        if ((this.tied.get(u.id) ?? 0) > now) {
          badges.push({ kind: "tied", wide: actor.tall * 0.46, x, y: y + actor.high + 0.8, z });
        }

        if (View.reels(u, actor, now)) {
          badges.push({ ...over, kind: "dazed", wide: isPup(u) ? 0.6 : 0.95 });
        } else if (u.markedUntil > now) {
          badges.push({ ...over, kind: "marked", wide: 1 });
        } else if (this.lurks(world, u, now)) {
          badges.push({ ...over, kind: "hidden", wide: 0.9 });
        }
      }
    }

    return badges;
  }

  private lurks(world: World, unit: Unit, now: number) {
    return unit.id === this.mine && View.hidden(world, unit, now);
  }

  private glimpses(x: number, z: number, reach: number) {
    return [0, 1, 2, 3, 4, 5, 6, 7].some((n) => {
      const a = (n * Math.PI) / 4;

      return this.mist.sees(x + Math.cos(a) * reach, z + Math.sin(a) * reach);
    });
  }

  private harvest(p: Piece, world: World, now: number) {
    const ripe = Math.floor((now + p.id * 0.73) * cropOf(p));
    const last = this.crops.get(p.id) ?? ripe;
    this.crops.set(p.id, ripe);

    if (ripe > last && world.units.get(p.owner)?.puff === false && this.mist.sees(p.x, p.y)) {
      const foot = isRaised(p) ? tableOf(p.kind, p.tier) : 0;
      this.fx.word("+1", p.x + 0.5, foot + 1.5, p.y + 0.5, now, "#ffd45e", 0.75);
      this.forts.worked(p.id, now);
    }
  }

  private steam(world: World, now: number, dt: number) {
    for (const p of world.pieces.values()) {
      if (workOf(p) === "clover" && p.owner === this.mine) {
        this.harvest(p, world, now);
      }

      const wide = shadeOf(p.kind) + 1;

      if (
        p.kind === "mistpot" &&
        this.glimpses(p.x + 1, p.y + 1, wide) &&
        Math.random() < dt * 22
      ) {
        this.fx.brew(p.x + 1, p.y + 1, now, shadeOf(p.kind) * 0.85);
        this.fx.rim(p.x + 1, p.y + 1, now, shadeOf(p.kind));
      }

      if (p.kind === "oak" && this.mist.sees(p.x, p.y) && Math.random() < dt * 1.2) {
        this.mend(world, { reach: OAK_REACH, x: p.x + 1, y: 2.6, z: p.y + 1 }, now, true);
      }
    }
  }

  private callOut(now: number) {
    for (const { at: due, id } of this.howls) {
      const actor = this.actors.get(id);

      if (due <= now && actor?.root.visible === true) {
        this.fx.bay(actor.root.position.x, actor.root.position.z, now);
      }
    }

    this.howls = this.howls.filter((h) => h.at > now && h.at < now + 2);
  }

  private faces() {
    return [...this.actors.values()].flatMap(({ high, root, team }) =>
      root.visible
        ? {
            r: team === "wolf" ? 1.15 : 0.85,
            x: root.position.x,
            y: root.position.y + high + (team === "wolf" ? 1.35 : 1),
            z: root.position.z,
          }
        : [],
    );
  }

  private lamps(world: World, poses: Map<string, Pose>, me: Unit | null) {
    const pose = me ? poses.get(me.id) : null;
    const lights: { r: number; x: number; y: number }[] = [];
    const flames: Flame[] = [];

    for (const [z, high] of [
      [PEN.y0 + 0.5, 1.72],
      [PEN.y1 - 0.5, 0.87],
    ] as const) {
      for (const x of [MID - 2.05, MID + 2.05]) {
        lights.push({ r: 4.6, x, y: z + 0.6 });
        flames.push({ size: 2.4, x, y: high, z: z + 0.42 });
      }
    }

    if (pose) {
      lights.push({ r: -5, x: pose.x, y: pose.y });
    }

    for (const p of world.pieces.values()) {
      if (!this.mist.sees(p.x, p.y)) {
        continue;
      }

      View.lamp(p, lights, flames);
    }

    this.halos.light(flames, this.stage.nightfall, this.stage.pixels);

    lights.sort(
      (a, b) =>
        Math.hypot(a.x - this.focus.x, a.y - this.focus.y) -
        Math.hypot(b.x - this.focus.x, b.y - this.focus.y),
    );
    setNightfall(this.stage.nightfall, lights);
  }

  private static lamp(p: Piece, lights: { r: number; x: number; y: number }[], flames: Flame[]) {
    const work = workOf(p);
    const half = PIECES[p.kind].size / 2;
    const [x, z] = [p.x + half, p.y + half];
    const foot = isRaised(p) ? tableOf(p.kind, p.tier) : 0;
    const k = isRaised(p) ? TOPPER : 1;

    const lamp = LAMPS.get(work);

    if (lamp) {
      lights.push({ r: lamp.r * (isRaised(p) ? 1.25 : 1), x, y: z + lamp.out });
      flames.push({ size: lamp.size, x, y: foot + lamp.high * k, z: z + lamp.out * k * 0.8 });
    }
  }

  private actorFor(unit: Unit, own: boolean, foe: boolean) {
    const old = this.actors.get(unit.id);

    if (
      old &&
      old.name === unit.name &&
      old.skin === unit.skin &&
      old.team === unit.team &&
      old.own === own &&
      old.foe === foe &&
      old.breed === unit.breed
    ) {
      return old;
    }

    old?.dispose();
    const actor = new Actor(unit, own, foe);
    this.actors.set(unit.id, actor);
    this.stage.scene.add(actor.root);

    return actor;
  }

  private roomFor(id: string, pose: Pose) {
    let room = 9;

    for (const [other, spot] of this.last) {
      const actor = this.actors.get(other);

      if (
        other !== id &&
        actor?.team === "sheep" &&
        actor.root.visible &&
        !this.tossed.has(other)
      ) {
        const { x, z } = actor.root.position;
        const far = Math.hypot(x - pose.x, z - pose.y);
        const off = Math.atan2(spot.y - pose.y, spot.x - pose.x) - pose.f;

        if (far < 4 && Math.cos(off) > 0.5) {
          room = Math.min(room, far - 2.05);
        }
      }
    }

    return Math.max(0.1, room);
  }

  private static hunted(world: World, pose: Pose) {
    return [...world.units.values()].some(
      (u) => u.team === "wolf" && Math.hypot(u.x - pose.x, u.y - pose.y) < 6.5,
    );
  }

  private static walled(world: World, pose: Pose, to: number) {
    return [1.2, 1.8].some(
      (d) =>
        (world.tiles[
          at(Math.floor(pose.x + Math.cos(to) * d), Math.floor(pose.y + Math.sin(to) * d))
        ] ?? 0) > 0,
    );
  }

  private static pressed(world: World, pose: Pose) {
    const x = Math.floor(pose.x);
    const y = Math.floor(pose.y);
    const shut = (cx: number, cy: number) => (world.tiles[at(cx, cy)] ?? 0) > 0;

    return (shut(x - 1, y) && shut(x + 1, y)) || (shut(x, y - 1) && shut(x, y + 1));
  }

  private drawUnit(
    world: World,
    unit: Unit,
    there: Pose,
    me: Unit | null,
    shown: boolean,
    now: number,
    dt: number,
  ) {
    const foe = me !== null && me.team !== unit.team;
    const spot = there;
    const actor = this.actorFor(unit, unit.id === (me?.id ?? this.hero), foe);
    const toss = this.tossOf(unit, this.spotFor(unit, spot, foe, now, dt), now);
    const met = shown || toss !== null || this.holds(unit.id, now);
    const shownNow = met || this.lingers(unit, now);
    this.shroud(world, unit.id, actor, spot, shownNow, now);
    const k = this.enter(unit.id, met, shownNow, actor.leafy, now, dt);
    const last = this.last.get(unit.id) ?? spot;
    const pose = shownNow ? spot : this.drift(unit.id, last, dt);
    actor.root.visible = k > 0.06;

    if (k === 0) {
      return;
    }

    const pace = this.paceOf(unit, pose, last, now, dt);
    this.last.set(unit.id, { ...pose });

    if (shownNow && dt > 0) {
      this.going.set(unit.id, { x: (pose.x - last.x) / dt, y: (pose.y - last.y) / dt });
    }

    this.strike(world, unit.id, actor, pose, now);
    this.surface(world, unit, pose, last, now);

    if (toss === null) {
      this.kickUp(unit, pose, last, pace, now, dt);

      if (shownNow && world.raging(now)) {
        this.seethe(unit, actor, now, dt);
      }
    }

    actor.grown = this.sprout(unit, pose, now);
    actor.root.visible = k > 0.06 && actor.grown > 0.12;

    actor.room = this.roomFor(unit.id, pose) - (actor.missed ? 0.75 : 0);

    actor.pose(unit, toss ?? this.aside(unit, pose, actor, now, dt), {
      ...this.mood(world, unit, actor, pose, now),
      dt,
      now,
      shown: k,
      ...(toss === null
        ? {
            loft: View.clears(unit, pose, pace),
            pace,
            toss: 0,
          }
        : { loft: toss.high, pace: 0, toss: toss.k }),
    });
  }

  private lingers(unit: Unit, now: number) {
    const seenAt = this.presence.get(unit.id)?.seenAt ?? -9;

    return now - seenAt < LINGER && unit.cloakUntil <= now && !unit.puff;
  }

  private mood(world: World, unit: Unit, actor: Actor, pose: Pose, now: number) {
    const sheep = unit.team === "sheep";

    return {
      alarm: sheep && !this.curtained && View.hunted(world, pose),
      dazed: View.reels(unit, actor, now) && !this.curtained,
      faint: unit.cloakUntil > now,
      hope: this.hopes(world, unit, now),
      nested: sheep && View.nested(world, pose),
      perch: View.perch(world, unit, pose),
      rage: !sheep && !this.curtained && world.raging(now),
      tight: sheep && View.pressed(world, pose),
    };
  }

  private surface(world: World, unit: Unit, pose: Pose, last: Pose, now: number) {
    const far = Math.hypot(pose.x - last.x, pose.y - last.y);

    if (unit.team !== "sheep" || unit.puff || far < 2.2) {
      return;
    }

    if (world.pieceAt(pose.x, pose.y)?.kind === "burrow") {
      this.popped.set(unit.id, now);
      this.fx.tunnel({ x: last.x, z: last.y }, { x: pose.x, z: pose.y }, now);
      this.later.push({
        at: now + POP,
        run: (t) => {
          this.fx.dig(pose.x, pose.y + 0.5, t, 1);
          this.fx.burrow(pose.x, pose.y, t);
        },
      });
    }
  }

  private sprout(unit: Unit, pose: Pose, now: number) {
    const out = now - (this.popped.get(unit.id) ?? -9) - POP;

    if (out < 0.4) {
      const k = Math.max(0, out / 0.4);

      return Math.max(0.001, Math.min(1, k * 3) + Math.sin(k * Math.PI * 2) * 0.24 * (1 - k));
    }

    if (!isPup(unit)) {
      return 1;
    }

    const since = this.pups.get(unit.id);

    if (since === undefined || since > now + 1) {
      const born = Math.max(now, this.litters.get(unit.owner) ?? 0);
      this.pups.set(unit.id, born);
      this.later.push({
        at: born,
        run: (t) => {
          this.fx.arrive(pose.x, pose.y + 0.2, t);
        },
      });

      return 0.001;
    }

    const k = Math.min(1, Math.max(0, (now - since - 0.1) / 0.32));

    return Math.max(0.001, k + Math.sin(k * Math.PI) * 0.42 * k);
  }

  private strike(world: World, id: string, actor: Actor, pose: Pose, now: number) {
    const lunge = this.lunges.get(id);

    if (lunge !== undefined) {
      actor.lunge(now, lunge, View.walled(world, pose, lunge) ? 0.42 : 1);
      this.lunges.delete(id);
    }
  }

  private aside(unit: Unit, pose: Pose, actor: Actor, now: number, dt: number) {
    const held = actor.own || actor.busyAt(now);
    const nudge = this.elbow(unit, pose, held, !actor.foe, now, dt);
    const dodge = this.dodge(unit.id, now);
    const hop = this.hop(unit.id, now);

    const dazed = unit.puff && now - (this.landed.get(unit.id) ?? -9) < 0.6;
    const f = dazed ? Math.PI / 2 : pose.f;

    const x = pose.x + nudge.x + dodge.x + hop.x;
    const y = pose.y + nudge.y + dodge.y + hop.y;

    if (pose.a > 0) {
      return { ...pose, f, x, y };
    }

    const kept = View.keepOff(pose, { x, y }, unit.team === "wolf" ? 1.05 : 0.7);
    nudge.x += kept.x - x;
    nudge.y += kept.y - y;

    return { ...pose, f, ...kept };
  }

  private static keepOff(from: Point, to: Point, wide: number) {
    const [x0, x1, y0, y1] = [PEN.x0 + 0.5, PEN.x1 - 0.5, PEN.y0 + 0.5, PEN.y1 - 0.5];
    const within = from.x > x0 && from.x < x1 && from.y > y0 && from.y < y1;
    const gate = Math.abs(from.x - MID) < 1.6;

    if (within) {
      const px = Math.min(wide, from.x - x0, x1 - from.x);
      const py = gate ? -9 : Math.min(wide, from.y - y0, y1 - from.y);

      return {
        x: Math.min(x1 - px, Math.max(x0 + px, to.x)),
        y: Math.min(y1 - py, Math.max(y0 + py, to.y)),
      };
    }

    const reach = (p: Point) => {
      const x = p.x - Math.min(x1, Math.max(x0, p.x));
      const y = p.y - Math.min(y1, Math.max(y0, p.y));

      return { far: Math.hypot(x, y), x, y };
    };

    const out = reach(to);
    const start = reach(from);
    const want = Math.min(wide, start.far);

    if (gate || out.far >= want) {
      return to;
    }

    const way = out.far > 0.01 ? out : start;
    const more = way.far > 0.01 ? (want - out.far) / way.far : 0;

    return { x: to.x + way.x * more, y: to.y + way.y * more };
  }

  private static reels(unit: Unit, actor: Actor, now: number) {
    return (
      unit.team === "wolf" && unit.dazedUntil > now && !actor.calling(now) && !actor.winding(now)
    );
  }

  private static nested(world: World, { x, y }: Pose) {
    return world.pieceAt(Math.floor(x), Math.floor(y))?.kind === "hollow";
  }

  private static perch(world: World, unit: Unit, { a, x, y }: Pose) {
    const under = world.pieceAt(Math.floor(x), Math.floor(y));

    return unit.team === "sheep" && a === 0 && under?.kind === "keep" ? ROOF : 0;
  }

  private static clears(unit: Unit, pose: Pose, pace: number) {
    if (unit.team !== "sheep" || unit.puff || pose.a > 0) {
      return 0;
    }

    const x = Math.max(Math.abs(pose.x - MID) - (PEN.x1 - 0.5 - MID), -9);
    const y = Math.max(Math.abs(pose.y - MID) - (PEN.y1 - 0.5 - MID), -9);
    const gate = Math.abs(pose.x - MID) < 1.6 && y > x;
    const off = Math.abs(Math.max(x, y));

    return gate || off > 1.1 ? 0 : Math.cos((off / 1.1) * (Math.PI / 2)) * Math.min(1, pace / 3);
  }

  private paceOf(unit: Unit, pose: Pose, last: Pose, now: number, dt: number) {
    const moved = Math.hypot(pose.x - last.x, pose.y - last.y);
    const shoved = moved > 0.4 + dt * 14 && moved < 3 && pose.a === 0 && !unit.puff;

    if (shoved) {
      this.hops.set(unit.id, { at: now, x: last.x - pose.x, y: last.y - pose.y });
    }

    const speed = moved > 3 || shoved || dt <= 0 ? 0 : moved / dt;
    const old = this.pace.get(unit.id) ?? 0;
    const pace = old + (speed - old) * (1 - Math.exp(-dt * 21));
    this.pace.set(unit.id, pace);

    return pace;
  }

  private hop(id: string, now: number) {
    const from = this.hops.get(id);
    const k = from ? (now - from.at) / 0.2 : 1;

    if (!from || k < 0 || k >= 1) {
      this.hops.delete(id);

      return { x: 0, y: 0 };
    }

    const left = (1 - k) ** 2 * (1 + 2 * k);

    return { x: from.x * left, y: from.y * left };
  }

  private hopes(world: World, unit: Unit, now: number) {
    if (this.curtained) {
      return unit.team === world.win;
    }

    return unit.puff && View.hopeful(world, unit, this.freed, now);
  }

  private static hopeful(world: World, unit: Unit, freed: Map<string, number>, now: number) {
    return [...world.units.values()].some(
      (u) =>
        u.team === "sheep" &&
        !u.puff &&
        (Math.hypot(u.x - unit.x, u.y - unit.y) < 5.5 || now - (freed.get(u.id) ?? -9) < 1.6),
    );
  }

  private dodge(id: string, now: number) {
    const leap = this.dodges.get(id);
    const k = leap ? (now - leap.at) / 0.6 : 1;

    if (!leap || k < 0 || k >= 1) {
      this.dodges.delete(id);

      return { x: 0, y: 0 };
    }

    const out = Math.min(1, k * 5);
    const far = out * (1 - k ** 3);
    const { from } = leap;

    return { x: leap.x * far + from.x * (1 - out), y: leap.y * far + from.y * (1 - out) };
  }

  private static shove(unit: Unit, pose: Pose, other: Pose, actor: Actor, share: number) {
    const wide = (unit.team === "wolf" ? 1.35 : 1.04) + (actor.team === "wolf" ? 1.35 : 1.04);
    const want = other.a > 0 ? wide * 1.25 : wide;
    const deep = (pose.y - other.y) * (unit.team === "wolf" ? 0.6 : 0.8);
    const aside = Math.abs(pose.x - other.x);
    const far = Math.hypot(pose.x - other.x, deep);
    const out = { x: 0, y: 0 };

    if (aside < want * 0.62 && Math.abs(deep) < want) {
      const way = Math.sign(pose.x - other.x || unit.skin - actor.skin || 1);
      out.x += way * (want * 0.62 - aside) * share;
    }

    if (far < want) {
      const a = far < 0.05 ? unit.skin * 2.4 : Math.atan2(deep, pose.x - other.x);
      out.x += Math.cos(a) * (want - far) * share;
      out.y += Math.sin(a) * (want - far) * share;
    }

    return out;
  }

  private duckRocks(unit: Unit, pose: Pose, now: number) {
    const wide = unit.team === "wolf" ? 2.7 : 2.2;
    let x = 0;

    for (const rock of this.fx.overhead(now)) {
      const off = pose.x - rock.x;
      const deep = (pose.y - rock.y) * 0.7;

      if (Math.hypot(off, deep) < wide) {
        x += Math.sign(off || unit.skin - 2.5) * (Math.sqrt(wide ** 2 - deep ** 2) - Math.abs(off));
      }
    }

    return x;
  }

  private elbow(unit: Unit, pose: Pose, held: boolean, friend: boolean, now: number, dt: number) {
    const nudge = this.nudges.get(unit.id) ?? { x: 0, y: 0 };
    let x = 0;
    let y = 0;

    if (this.actors.get(unit.id)?.own !== true && pose.a === 0) {
      for (const [id, other] of this.last) {
        const actor = this.actors.get(id);

        if (actor && id !== unit.id && actor.root.visible && (!held || actor.own)) {
          const push = View.shove(
            unit,
            pose,
            other,
            actor,
            actor.own || actor.busyAt(now) ? 1 : 0.5,
          );

          x += push.x;
          y += push.y;
        }
      }

      x += this.duckRocks(unit, pose, now);
    }

    if (held && x === 0 && y === 0) {
      return nudge;
    }

    const long = Math.max(1, Math.hypot(x, y) / (friend ? 2.5 : 1.5));
    const dx = x / long - nudge.x;
    const dy = y / long - nudge.y;
    const most = (pose.a > 0 ? 3.5 : 8) * dt;
    const ease = Math.min(1 - Math.exp(-dt * 16), most / Math.max(0.001, Math.hypot(dx, dy)));
    nudge.x += dx * ease;
    nudge.y += dy * ease;
    this.nudges.set(unit.id, nudge);

    return nudge;
  }

  private static inBush(world: World, { x, y }: Pose) {
    return [-0.7, 0, 0.7].some((dx) =>
      [-0.7, 0, 0.7].some((dy) => world.bushAt(Math.floor(x + dx), Math.floor(y + dy))),
    );
  }

  private holds(id: string, now: number) {
    return [...this.tossed.values()].some((t) => t.by === id && now - t.at < FLIGHT * GRIP + 0.4);
  }

  private drift(id: string, last: Pose, dt: number) {
    const way = this.going.get(id);

    if (!way) {
      return last;
    }

    const quick = Math.hypot(way.x, way.y);
    const keep = Math.exp(-dt * 5) * Math.min(1, 7 / Math.max(0.1, quick));
    way.x *= keep;
    way.y *= keep;

    return { ...last, a: 0, x: last.x + way.x * dt, y: last.y + way.y * dt };
  }

  private shroud(world: World, id: string, actor: Actor, pose: Pose, shown: boolean, now: number) {
    const old = this.presence.get(id);
    const was = this.last.get(id);

    const lost = shown && old !== undefined && old.k > 0 && now - old.seenAt > LINGER;

    if (lost && was && Math.hypot(was.x - pose.x, was.y - pose.y) > 0.3) {
      this.fx.whisk(was.x, was.y, now);
      old.k = 0;
    }

    const seen = old?.k ?? 0;

    if (seen === 0 && shown) {
      this.last.set(id, { ...pose });
    }

    if (seen === 0 || seen === 1) {
      actor.leafy = View.inBush(world, this.last.get(id) ?? pose);
    }
  }

  private enter(id: string, met: boolean, shown: boolean, leafy: boolean, now: number, dt: number) {
    const old = this.presence.get(id) ?? { k: shown ? 1 : 0, seenAt: shown ? now : -9 };

    if (met) {
      old.seenAt = now;
    }

    const aim = shown ? 1 : 0;
    const was = this.last.get(id);

    if (was && ((aim === 0 && old.k === 1) || (aim === 1 && old.k === 0))) {
      if (leafy) {
        this.fx.burrow(was.x, was.y, now);
      } else {
        this.fx.whisk(was.x, was.y, now);
      }
    }

    old.k = Math.min(1, Math.max(0, old.k + Math.sign(aim - old.k) * dt * 3.4));
    this.presence.set(id, old);

    return old.k;
  }

  private spotFor(unit: Unit, pose: Pose, foe: boolean, now: number, dt: number) {
    if (!this.tossed.has(unit.id)) {
      return pose;
    }

    const { x, y } = this.elbow(unit, pose, false, !foe, now, dt);

    return { ...pose, x: pose.x + x, y: pose.y + y };
  }

  private tossOf(unit: Unit, pose: Pose, now: number) {
    const from = this.tossed.get(unit.id);

    if (!from) {
      return null;
    }

    const k = (now - from.at) / FLIGHT;

    if (k < 0 || k >= 1 || !unit.puff) {
      this.tossed.delete(unit.id);
      this.landed.set(unit.id, now);
      this.fx.thump(pose.x, pose.y, now, 1.3);
      this.stage.kick(unit.id === this.mine ? 0.35 : 0);

      return null;
    }

    const holder = this.actors.get(from.by);

    if (k < GRIP && holder) {
      const held = k / GRIP;
      const { high, out } = carry(held);
      const mouth = holder.jaws();
      const top = holder.crown();
      const pulled = Math.min(1, held / 0.28);
      const bitten = pulled * pulled * (3 - 2 * pulled);
      const chest = holder.root.position.z;
      const ahead = mouth.z > chest - 0.2 && from.from.y > chest;
      const front = ahead ? Math.max(mouth.z + 0.35, chest + 1.5) : mouth.z;
      const x = from.from.x + (mouth.x - from.from.x) * bitten;
      const drawn = from.from.y + (front - from.from.y) * bitten;
      const y = ahead ? Math.max(drawn, mouth.z + 0.35) : drawn;
      from.x = top.x + (x - top.x) * out;
      from.y = top.z + (y - top.z) * out;
      const under = lie(from.x, from.y);
      from.high = (top.y - under) * high + Math.max(0, mouth.y - under - 0.5) * bitten * out;

      return { a: 0, f: Math.PI / 2, high: from.high, k, x: from.x, y: from.y };
    }

    const flown = flownAt(k);
    const far = Math.hypot(pose.x - from.x, pose.y - from.y);
    const near = Math.max(0, pose.y - from.y) / Math.max(1, far);
    const bow = Math.sin(Math.min(1, flown * 1.6) * Math.PI) * near * 0.7;
    const x = from.x + (pose.x - from.x) * flown + Math.sign(pose.x - from.x || 1) * bow;
    const y = from.y + (pose.y - from.y) * flown;

    const high =
      from.high * (1 - flown) +
      Math.sin(flown * Math.PI) * Math.min(6, 1.5 + far * 0.24) * (1 - near * 0.55);

    if (flown > 0.12 && Math.random() < 0.5) {
      this.fx.shed(x, high + 0.7, y, now);
    }

    return { a: 0, f: Math.PI / 2, high, k, x, y };
  }

  private seethe(unit: Unit, actor: Actor, now: number, dt: number) {
    const furious = unit.team === "wolf" && unit.cloakUntil <= now && !this.curtained;
    const huffing = (now + unit.skin * 0.31) % HUFF_SECONDS < HUFF_SECONDS * 0.45;
    const rate = huffing ? 26 : 10;

    if (furious) {
      const { x, z } = actor.root.position;

      for (const ear of actor.ears()) {
        if (Math.random() < dt * rate) {
          this.fx.fume(ear, { x: ear.x - x, z: ear.z - z }, now, isPup(unit) ? 0.7 : 1);
        }
      }
    }
  }

  private kickUp(unit: Unit, pose: Pose, last: Pose, pace: number, now: number, dt: number) {
    if (pose.a > 0 && last.a === 0) {
      this.fx.spring(pose.x, pose.y, now, unit.team === "wolf" ? 1.3 : 0.9);
    } else if (pose.a === 0 && last.a > 0) {
      this.fx.thump(pose.x, pose.y, now, unit.team === "wolf" ? 1.2 : 0.8);
    } else if (pace > 4 && pose.a === 0 && !unit.puff && Math.random() < dt * 5) {
      this.fx.scuff(pose.x, pose.y, now);
    }
  }

  private stackTags(dt: number) {
    const { camera, small } = this.stage;
    const size = TAG * small;
    const across = (camera.projectionMatrix.elements[0] ?? 1) / DISTANCE;
    const upward = (camera.projectionMatrix.elements[5] ?? 1) / DISTANCE;
    const seen = [...this.actors.values()].filter((a) => a.root.visible);

    const clip = (a: Actor, y: number) => {
      const { x, y: ground, z } = a.root.position;
      this.spot.set(x, ground + y, z).project(camera);

      return { x: this.spot.x, y: this.spot.y };
    };

    const heads = seen.map((a) => ({
      a,
      foe: a.foe,
      team: a.team,
      ...clip(a, a.team === "wolf" ? 1.7 : 1.15),
    }));

    this.hud.avoid(heads.filter((h) => h.a.own || h.foe || h.y > 0.6));

    const bodies = heads.map(({ a, x, y }) => ({
      a,
      foot: clip(a, 0.1).y,
      top: y + 0.35 * upward,
      wide: (a.team === "wolf" ? 0.95 : 0.7) * across,
      x,
    }));

    const placed: { x: number; y: number; half: number }[] = [];
    this.fx.names = [];

    const rank = (a: Actor) => {
      const { x, z } = a.root.position;

      return a.own ? -1 : Math.hypot(x - this.focus.x, z - this.focus.y);
    };

    for (const a of seen.filter((b) => b.tag.visible).toSorted((b, c) => rank(b) - rank(c))) {
      a.tag.scale.set(size * 4, size, 1);
      a.tag.position.y -= this.curtained ? 0.7 : 0;

      if (this.curtained) {
        a.tag.material.opacity = a.own || a === this.star ? 1 : 0;
        continue;
      }

      const { x, y } = clip(a, a.tag.position.y);
      const half = a.tagWide * size * 2 * across;
      const tall = size * 0.36 * upward;

      const under = Math.abs(y) > 0.94 || [-half, 0, half].some((dx) => this.hud.covers(x + dx, y));

      const over = bodies.some(
        (b) =>
          b.a !== a && Math.abs(b.x - x) < b.wide + half && y - tall < b.top && y + tall > b.foot,
      );

      const clash = placed.some(
        (p) => Math.abs(p.x - x) < p.half + half && Math.abs(p.y - y) < tall * 2.2,
      );

      const hush = under || over || clash;
      a.quiet += ((hush ? 1 : 0) - a.quiet) * (1 - Math.exp(-dt * 26));
      a.tag.material.opacity = (1 - a.quiet) * (a.faded ? 0.5 : 1);

      if (!hush) {
        placed.push({ half, x, y });

        this.fx.names.push({
          half: a.tagWide * size * 2,
          x: a.root.position.x,
          y: a.root.position.y + a.tag.position.y,
          z: a.root.position.z,
        });
      }
    }
  }

  land(me: Unit, now: number) {
    this.fx.ring(me.x, me.y, now, 1.4, "#fff8e0", 0.3);
  }

  ghost(plan: Plan | null) {
    if (plan) {
      this.ghosts.show(plan);
    } else {
      this.ghosts.hide();
    }
  }

  /** Whether a body is on show now. */
  shows(id: string) {
    return this.actors.get(id)?.root.visible === true;
  }

  /** How loud and how far to a side something at a spot sounds. */
  ear(x: number, y: number) {
    const d = Math.hypot(x - this.focus.x, y - this.focus.y);

    return {
      near: Math.max(0, 1 - d / 26),
      pan: Math.max(-1, Math.min(1, (x - this.focus.x) / 14)),
    };
  }

  cue(cue: Cue, world: World, now: number, me: string) {
    const kind = PIECES_BY_NAME.get(cue.kind);
    const there = this.mist.sees(cue.x, cue.y);

    switch (cue.type) {
      case "build": {
        if (there && kind) {
          this.fx.raise(cue.x, cue.y, now, PIECES[kind].size);
          this.actors.get(cue.by)?.strain(now);
        }

        break;
      }

      case "hit": {
        if (there && kind) {
          const { size } = PIECES[kind];
          const from = this.snapAt(cue, size, now);

          if (from) {
            this.fx.gnaw(from.x, from.y, from.z, now, CHIPS[kind]);
          } else {
            this.fx.chip(cue.x, 1, cue.y, now, CHIPS[kind], 6, 0.6);
          }
        }

        break;
      }

      case "chop": {
        if (there) {
          this.snapAt(cue, 1, now);
          this.fx.rustle(cue.x, cue.y, now, cue.n > 0);
        }

        break;
      }

      case "drop":
      case "smash": {
        if (there && kind) {
          this.fx.smash(kind, cue.x, cue.y, now, CHIPS[kind], PIECES[kind].size);
        }

        if (cue.by === me && cue.n > 0) {
          this.fx.word(`+${cue.n}`, cue.x, 2.2, cue.y, now, "#ffd45e", 0.9);
          this.stage.kick(0.3);
        }

        break;
      }

      default: {
        this.bodyCue(cue, world, now, me);
      }
    }
  }

  private aimOf(world: World, cue: Cue) {
    const unit = world.units.get(cue.id);
    const from = this.actors.get(cue.id)?.root.position;

    if (!unit || !from) {
      return cue.n;
    }

    const { piece, sheep, tree } = world.biteTarget(unit, cue.n);
    const prey = sheep ? this.actors.get(sheep.id)?.root : null;

    if (prey?.visible === true) {
      return Math.atan2(prey.position.z - from.z, prey.position.x - from.x);
    }

    if (!piece && tree < 0) {
      return cue.n;
    }

    const size = piece ? PIECES[piece.kind].size : 1;
    const half = Math.max(0.2, size / 2 - 0.35);
    const x = (piece?.x ?? tree % GRID) + size / 2;
    const y = (piece?.y ?? Math.floor(tree / GRID)) + size / 2;

    return Math.atan2(
      Math.min(y + half, Math.max(y - half, from.z)) - from.z,
      Math.min(x + half, Math.max(x - half, from.x)) - from.x,
    );
  }

  private snapAt(cue: Cue, size: number, now: number) {
    const from = this.last.get(cue.by);

    const actor = this.actors.get(cue.by);

    if (
      !from ||
      actor?.root.visible !== true ||
      Math.hypot(from.x - cue.x, from.y - cue.y) > size / 2 + 3
    ) {
      return null;
    }

    const { x: ax, z: az } = actor.root.position;
    const half = Math.max(0.2, size / 2 - 0.35);

    const to = new THREE.Vector3(
      Math.min(cue.x + half, Math.max(cue.x - half, ax)),
      0.95,
      Math.min(cue.y + half, Math.max(cue.y - half, az)),
    );

    actor.steer(Math.atan2(to.z - az, to.x - ax));
    const mark = to.clone().setY(to.y + lie(to.x, to.z));
    this.fx.chomp(() => mark, now);

    return to;
  }

  private seizedAt(cue: Cue) {
    const drawn = this.actors.get(cue.id)?.root;
    const step = drawn ? Math.hypot(drawn.position.x - cue.x, drawn.position.z - cue.y) : 9;

    return drawn?.visible === true && step < 3
      ? { x: drawn.position.x, y: drawn.position.z }
      : { x: cue.x, y: cue.y };
  }

  private seize(cue: Cue, unit: Unit | undefined, now: number, me: string) {
    const by = this.last.get(cue.by) ?? cue;
    const to = unit?.puff === true ? unit : { x: MID, y: MID };
    const from = this.seizedAt(cue);

    this.tossed.set(cue.id, {
      at: now,
      by: cue.by,
      from,
      high: 0,
      ...from,
    });
    this.actors
      .get(cue.by)
      ?.fling(now, Math.atan2(cue.y - by.y, cue.x - by.x), Math.atan2(to.y - by.y, to.x - by.x));

    if (this.mist.sees(cue.x, cue.y)) {
      this.fx.shear(cue.x, cue.y, now);
      this.fx.ring(cue.x, cue.y, now, 3, "#ff6b5e", 0.45);

      if (cue.id !== me) {
        this.fx.word("Caught!", cue.x, 4.6, cue.y, now, "#ff8d7d", cue.by === me ? 1.2 : 0.8);
      }

      this.actors.get(cue.by)?.cheer(now + FLIGHT + 0.7, now + FLIGHT);
    }

    if (cue.by === me) {
      this.stage.kick(0.5);
    }
  }

  private bodyCue(cue: Cue, world: World, now: number, me: string) {
    const unit = world.units.get(cue.id);
    const there = this.mist.sees(cue.x, cue.y);

    switch (cue.type) {
      case "catch": {
        this.seize(cue, unit, now, me);
        break;
      }

      case "rescue": {
        this.fx.free(cue.x, cue.y, now, coat(unit?.skin ?? 0));
        this.freed.set(cue.id, now);
        this.actors.get(cue.id)?.release(now);

        this.fx.word("Free!", cue.x, 3.3, cue.y, now, "#a8f5b4", 1);
        this.actors.get(cue.by)?.cheer(now + 1.9, now);
        break;
      }

      case "swing": {
        this.lunges.set(cue.id, this.aimOf(world, cue));
        break;
      }

      case "miss": {
        if (there) {
          this.snapAir(cue, now, me);
        }

        break;
      }

      default: {
        this.powerCue(cue, world, now);
      }
    }
  }

  private snapAir(cue: Cue, now: number, me: string) {
    const from = this.last.get(cue.id) ?? cue;
    const to = Math.atan2(cue.y - from.y, cue.x - from.x);
    const x = from.x + Math.cos(to) * 2.6;
    const y = from.y + Math.sin(to) * 2.6;
    this.fx.whiff(x, y, now);
    const jaws = this.actors.get(cue.id);

    if (jaws?.root.visible === true) {
      this.fx.chomp(() => jaws.muzzle(), now);
    }

    let mine = cue.id === me;

    if (cue.n > 0) {
      for (const [id, pose] of this.last) {
        if (
          this.actors.get(id)?.team === "sheep" &&
          Math.hypot(pose.x - cue.x, pose.y - cue.y) < 0.8
        ) {
          mine ||= id === me;
          this.dodges.set(id, {
            at: now,
            from: this.dodge(id, now),
            x: Math.cos(to) * 1.15,
            y: Math.sin(to) * 1.15,
          });
        }
      }

      this.actors.get(cue.id)?.trip(now);

      if (mine) {
        this.fx.word("Miss!", x, 4.2, y, now, "#cfe9ff", 1.1);
      }
    }
  }

  private powerCue(cue: Cue, world: World, now: number) {
    const unit = world.units.get(cue.id);

    switch (cue.type) {
      case "brace": {
        if (this.mist.sees(cue.x, cue.y)) {
          this.fx.dome(cue.x, cue.y, now, SLAM);
          this.actors.get(cue.id)?.strain(now);
        }

        break;
      }

      case "cast": {
        this.castCue(cue, world, now);
        break;
      }

      case "refund": {
        if (cue.id === this.mine) {
          this.fx.word(`+${cue.n}`, cue.x, 1.8, cue.y, now, "#ffd45e", 0.9);
        }

        break;
      }

      case "boulder": {
        this.fx.fall(cue.x, cue.y, cue.n, now);
        break;
      }

      case "work": {
        this.workCue(cue, world, now);
        break;
      }

      case "feat": {
        this.featCue(cue, now);
        break;
      }

      case "level": {
        if (unit && this.mist.sees(unit.x, unit.y) && !isPup(unit)) {
          this.fx.levelUp(unit.x, unit.y, now);
        }

        break;
      }

      case "buy": {
        if (unit && this.mist.sees(unit.x, unit.y) && !isPup(unit)) {
          this.fx.twinkle(unit.x, unit.y, now);
        }

        break;
      }

      default: {
        break;
      }
    }
  }

  private featCue(cue: Cue, now: number) {
    const { x, y } = this.last.get(cue.id) ?? cue;

    if (cue.kind === "hold") {
      this.actors.get(cue.id)?.cheer(now + 2.4, now);
    }

    if (cue.kind === "lone" || !this.mist.sees(x, y)) {
      return;
    }

    this.fx.ring(x, y, now, 3.2, "#ffd45e", 0.55);
    this.fx.ring(x, y, now, 2.1, "#fff6d8", 0.45, 0.08);
    this.fx.twinkle(x, y, now);

    if (cue.kind === "dodge") {
      this.fx.word("Close call!", x, 3.6, y, now, "#ffd45e", cue.id === this.mine ? 1.3 : 1);
    }
  }

  private workCue(cue: Cue, world: World, now: number) {
    const kind = PIECES_BY_NAME.get(cue.kind);
    const piece = world.pieces.get(cue.n);
    const x = piece ? piece.x + PIECES[piece.kind].size / 2 : cue.x;
    const z = piece ? piece.y + PIECES[piece.kind].size / 2 : cue.y;
    const foot = piece && isRaised(piece) ? tableOf(piece.kind, piece.tier) : 0;

    if (!this.mist.sees(x, z)) {
      return;
    }

    this.forts.worked(cue.n, now);
    const struck = () => this.actors.get(cue.id)?.root.position;

    switch (kind) {
      case "bell": {
        this.fx.toll(x, z, now, TOLL);
        this.mend(world, { reach: MEND_REACH, x, y: 2.8, z }, now, false);
        break;
      }

      case "bellows": {
        this.blow(cue, x, z, now, foot > 0 ? 6.5 : 4.4);
        break;
      }

      case "coil": {
        this.zap(cue, x, z, now);
        break;
      }

      case "decoy": {
        this.fx.burst(x, foot + 1, z, now, foot > 0 ? 5 : 2.4);
        break;
      }

      case "hive": {
        this.bees.send({ high: foot + lie(x, z), x, z }, struck, now);
        break;
      }

      case "spikes": {
        this.fx.jab(x, foot + 0.8, z + 0.6, now);
        break;
      }

      default: {
        break;
      }
    }
  }

  private zap(cue: Cue, x: number, z: number, now: number) {
    const hit = this.actors.get(cue.id)?.root.position ?? { x: cue.x, y: 0, z: cue.y };
    this.fx.bolt({ x, y: 3 + lie(x, z), z }, { x: hit.x, y: hit.y + 1.6, z: hit.z }, now);
  }

  private blow(cue: Cue, x: number, z: number, now: number, reach: number) {
    const hit = this.actors.get(cue.id)?.root.position ?? { x: cue.x, z: cue.y };
    this.fx.gust(x, z, now, reach, Math.atan2(hit.z - z, hit.x - x));
  }

  private castCue(cue: Cue, world: World, now: number) {
    const actor = this.actors.get(cue.id);
    const unit = world.units.get(cue.id);
    const { x, z } = actor?.root.position ?? { x: cue.x, z: cue.y };

    if (cue.kind === "howl") {
      actor?.howl(now);
      this.howls.push({ at: now + CALLS[0], id: cue.id });
      this.later.push({
        at: now + CALLS[0] + 0.18,
        run: (t) => {
          for (const a of this.actors.values()) {
            if (a.team === "sheep" && a.root.visible) {
              this.fx.startle(a.root.position.x, a.root.position.z, t);
            }
          }
        },
      });

      return;
    }

    if (cue.kind === "nightfall") {
      actor?.howl(now);
      this.later.push({
        at: now + CALLS[0],
        run: (t) => {
          if (this.mist.sees(x, z)) {
            this.fx.dusk(x, z, t);
          }
        },
      });

      return;
    }

    if (actor && unit && this.mist.sees(x, z)) {
      View.gesture(cue, actor, now);
      this.flourish(cue, world, { x, y: z }, now);
    }
  }

  private static gesture({ kind, n, x, y }: Cue, actor: Actor, now: number) {
    if (kind === "slam" || kind === "quake") {
      actor.pound(now);
    } else if (kind === "charge") {
      actor.ram(now + CHARGE_WIND, 0.12 + (4.5 + n * 1.5) / 19);
    } else if (kind === "rally") {
      actor.pound(now);
    } else if (kind === "hunt") {
      actor.howl(now);
    } else if (kind === "fetch") {
      actor.point(now, Math.atan2(y - actor.root.position.z, x - actor.root.position.x));
    } else if (kind !== "bola" && kind !== "cloak") {
      actor.strain(now);
    }
  }

  private flourish(cue: Cue, world: World, from: Point, now: number) {
    const { x, y: z } = from;

    switch (cue.kind) {
      case "slam": {
        this.later.push({
          at: now + 0.26,
          run: (t) => {
            this.landSlam(x, z, t);
          },
        });
        break;
      }

      case "charge": {
        this.later.push({
          at: now + CHARGE_WIND,
          run: (t) => {
            this.fx.spring(x, z, t, 1.6);
            this.follow(cue, t);
          },
        });
        break;
      }

      case "rally": {
        this.drum(cue, world, now);
        break;
      }

      case "quake": {
        break;
      }

      case "bola": {
        this.throwBola(cue, world, from, now);
        break;
      }

      case "cloak": {
        this.fx.vanish(x, z, now);
        break;
      }

      case "scent": {
        this.fx.sniff(x, z, now);
        this.smell(world, { x, y: z }, 9 + cue.n * 4, now);
        break;
      }

      case "fetch": {
        const prey = View.nearest(world, cue);
        this.fx.ring(prey.x, prey.y, now, 2.6, "#ffd06a", 0.7);
        break;
      }

      case "hunt": {
        this.later.push({
          at: now + CALLS[0],
          run: (t) => {
            this.fx.rouse(x, z, t, 8);
          },
        });
        this.litters.set(cue.id, now + CALLS[0]);
        break;
      }

      default: {
        break;
      }
    }
  }

  private drum(cue: Cue, world: World, now: number) {
    const where = () => {
      const { x, z } = this.actors.get(cue.id)?.root.position ?? { x: cue.x, z: cue.y };
      const face = world.units.get(cue.id)?.face ?? 0;

      return { x: x + Math.cos(face) * 1.5, y: z + 0.75 + Math.sin(face) * 0.9 };
    };

    this.badges.drum(where, now);

    for (const [i, d] of BEATS.entries()) {
      this.later.push({
        at: now + d,
        run: (t) => {
          const { x, y } = where();
          this.fx.beat(x, y, t, 10);
        },
      });

      if (i > 0) {
        this.later.push({
          at: now + d - BEATS[0],
          run: (t) => {
            this.actors.get(cue.id)?.pound(t);
          },
        });
      }
    }
  }

  private smell(world: World, nose: Point, reach: number, now: number) {
    const to = { x: nose.x, y: 1.4, z: nose.y };

    for (const u of world.units.values()) {
      const spot = this.actors.get(u.id)?.root.position;

      if (u.team === "sheep" && !u.puff && spot) {
        const far = Math.hypot(spot.x - nose.x, spot.z - nose.y);

        if (far > 1.5 && far < reach) {
          this.fx.trace({ x: spot.x, y: 0.6, z: spot.z }, to, now);
        }
      }
    }
  }

  private mend(
    world: World,
    from: { x: number; y: number; z: number; reach: number },
    now: number,
    leafy: boolean,
  ) {
    const hurt = [...world.pieces.values()].filter((q) => {
      const half = PIECES[q.kind].size / 2;
      const far = Math.hypot(q.x + half - from.x, q.y + half - from.z);

      return far > 0.1 && far < from.reach && q.hp < fullHp(q) - 0.05 && this.mist.sees(q.x, q.y);
    });

    for (const q of hurt.toSorted(() => Math.random() - 0.5).slice(0, leafy ? 2 : 5)) {
      const half = PIECES[q.kind].size / 2;
      this.fx.mend(from, { x: q.x + half, y: 1.3, z: q.y + half }, now, leafy);
    }
  }

  private static nearest(world: World, spot: Point) {
    const [near] = [...world.units.values()]
      .filter((u) => u.team === "sheep" && !u.puff && Math.hypot(u.x - spot.x, u.y - spot.y) < 3)
      .toSorted(
        (a, b) => Math.hypot(a.x - spot.x, a.y - spot.y) - Math.hypot(b.x - spot.x, b.y - spot.y),
      );

    return near ?? spot;
  }

  private follow(cue: Cue, now: number) {
    const start = this.actors.get(cue.id)?.root.position.clone();

    if (!start) {
      return;
    }

    const a = Math.atan2(cue.y - start.z, cue.x - start.x);
    const trail: Trail = { last: start };

    for (let i = 1; i <= 12; i += 1) {
      this.later.push({
        at: now + i * 0.045,
        run: (t) => {
          const spot = this.actors.get(cue.id)?.root.position;

          if (!spot || !trail.last) {
            return;
          }

          if (Math.hypot(spot.x - trail.last.x, spot.z - trail.last.z) > 0.25) {
            this.fx.wake(spot.x, spot.z, t, a);
            trail.last = spot.clone();
          } else if (i > 2) {
            this.fx.ramInto(spot.x, spot.z, t, a);
            this.scatter(spot.x, spot.z, t);
            trail.last = null;
          }
        },
      });
    }
  }

  private scatter(x: number, z: number, now: number) {
    for (const a of this.actors.values()) {
      const { x: ax, z: az } = a.root.position;

      if (a.team === "sheep" && Math.hypot(ax - x, az - z) < 2.9) {
        a.flatten(now);
      }
    }
  }

  private landSlam(x: number, z: number, now: number) {
    this.fx.slam(x, z, now, 3.4);
    this.stage.kick(Math.max(0, 0.6 - Math.hypot(x - this.focus.x, z - this.focus.y) / 30));

    for (const a of this.actors.values()) {
      const { x: ax, z: az } = a.root.position;

      if (a.team === "sheep" && Math.hypot(ax - x, az - z) < 4.2) {
        a.flatten(now);
      }
    }
  }

  private throwBola(cue: Cue, world: World, from: Point, now: number) {
    const [near] = [...world.units.values()]
      .filter((u) => u.team === "sheep" && !u.puff)
      .toSorted(
        (a, b) => Math.hypot(a.x - cue.x, a.y - cue.y) - Math.hypot(b.x - cue.x, b.y - cue.y),
      );

    const prey = near ? this.actors.get(near.id) : undefined;

    const to = () => ({
      x: prey?.root.position.x ?? cue.x,
      y: prey?.root.position.z ?? cue.y,
    });

    const time = 0.2 + Math.hypot(cue.x - from.x, cue.y - from.y) / 22;
    this.actors.get(cue.id)?.point(now, Math.atan2(cue.y - from.y, cue.x - from.x));
    this.badges.hurl(from, to, now, time);
    this.later.push({
      at: now + time + 0.05,
      run: (t) => {
        const { x, y } = to();
        const caught = prey && near ? world.units.get(near.id) : undefined;

        if (caught && caught.slowUntil > t && caught.markedUntil > t) {
          this.fx.snare(x, y, t);
          this.tied.set(caught.id, caught.slowUntil);
        } else {
          this.fx.whiff(x, y, t);
          this.fx.word("Miss!", x, 3.6, y, t, "#cfe9ff", 0.9);
        }
      },
    });
  }
}
