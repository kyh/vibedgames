import * as THREE from "three";

import type { Cue, Pose } from "../net/wire.ts";
import { FLIGHT, GRID, PIECES, PIECE_KINDS } from "../shared/constants.ts";
import type { PieceKind } from "../shared/constants.ts";
import { TILE, MID, PEN, at } from "../sim/map.ts";
import { STAGE } from "../sim/vignette.ts";
import { eyesOf, sees } from "../sim/sight.ts";
import { isPup, starOf } from "../sim/world.ts";
import type { Team, Unit, World } from "../sim/world.ts";
import type { Hud } from "../ui/hud.ts";
import { Actor } from "./actors.ts";
import { FURS } from "./critters.ts";
import { CALLS, GRIP, SLAM, carry, flownAt } from "./motion.ts";
import { Forts } from "./forts.ts";
import type { Stamps } from "./forts.ts";
import { Fx } from "./fx.ts";
import { Ghost } from "./ghost.ts";
import { Ground } from "./ground.ts";
import { Halos } from "./halos.ts";
import { lie } from "./lie.ts";
import type { Flame } from "./halos.ts";
import { Mist } from "./mist.ts";
import { setNightfall, world as painted } from "./paint.ts";
import { PAINT, coat } from "./palette.ts";
import type { Stage } from "./stage.ts";

const DISTANCE = 31;
const LINGER = 0.55;
const TAG = 0.68;

const CHIPS: Record<PieceKind, string[]> = {
  bale: [PAINT.hay, PAINT.hayLight, PAINT.hayDark],
  barn: [PAINT.cream, PAINT.red, PAINT.redLight, PAINT.wood],
  chime: [PAINT.wood, PAINT.gold, PAINT.stone],
  clover: [PAINT.leaf, PAINT.moss, PAINT.woodDark],
  cobble: [PAINT.stone, PAINT.stoneLight, PAINT.stoneDark],
  hollow: [PAINT.hay, PAINT.hayLight, PAINT.hayDark],
  honey: [PAINT.gold, PAINT.hayLight, PAINT.wood],
  lantern: [PAINT.red, PAINT.hayLight, PAINT.woodDark],
  post: [PAINT.wood, PAINT.woodLight, PAINT.rope],
  timber: [PAINT.wood, PAINT.woodLight, PAINT.woodDark],
};

const PIECES_BY_NAME = new Map<string, PieceKind>(PIECE_KINDS.map((kind) => [kind, kind]));

interface Point {
  x: number;
  y: number;
}

/** Everything on screen that isn't the interface: takes a world and poses, draws them. */
export class View {
  readonly stage: Stage;
  readonly fx = new Fx();
  private readonly ground = new Ground();
  private readonly forts: Forts;
  private readonly ghosts: Ghost;
  private readonly mist = new Mist();
  private readonly halos = new Halos();
  private readonly pups = new Map<string, number>();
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
  private readonly dodges = new Map<string, { x: number; y: number; at: number }>();
  private howls: { id: string; at: number }[] = [];
  private readonly spot = new THREE.Vector3();
  private built: World | null = null;
  private mine = "";
  private curtained = false;
  private star: Actor | null = null;
  private snap = true;
  private dawn = true;
  private dayOnly: World | null = null;
  private mapAt = 0;
  private wake: { x: number; y: number; until: number } | null = null;
  private readonly freed = new Map<string, number>();
  private focus = { x: MID, y: MID };
  private readonly onLanded: (x: number, y: number) => void;

  constructor(stage: Stage, stamps: Stamps, hud: Hud, onLanded: (x: number, y: number) => void) {
    this.onLanded = onLanded;
    this.stage = stage;
    this.hud = hud;
    this.forts = new Forts(stamps);
    this.ghosts = new Ghost(stamps);
    stage.scene.add(
      this.ground.group,
      this.forts.group,
      this.ghosts.group,
      this.fx.group,
      this.halos.mesh,
    );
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
    if (this.built === world) {
      return;
    }

    this.built = world;
    this.ground.build(world);
    this.forts.reset();
    this.fx.reset();
    this.mist.reset();
    this.snap = true;
    this.dawn = true;
    this.wake = null;
    this.curtained = false;
    this.last.clear();
    this.presence.clear();
    this.going.clear();
    this.tossed.clear();
    this.dodges.clear();
    this.howls = [];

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

    this.focus = { x: MID, y: MID };
    this.stage.bow(MID, MID + 0.6, Math.sin(now * 0.4) * 0.07);
    this.draw(world, poses, me, now, dt);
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
    this.snap = false;
    this.draw(world, poses, me, now, dt);
  }

  private draw(world: World, poses: Map<string, Pose>, me: Unit | null, now: number, dt: number) {
    const team = this.curtained ? null : (me?.team ?? null);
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
    const bodies = this.bodies();
    this.fx.sidestep(bodies, now);
    const behind = [...bodies];

    for (const p of world.pieces.values()) {
      const half = PIECES[p.kind].size / 2;

      if (this.mist.sees(p.x, p.y)) {
        behind.push({ wide: half - 0.1, x: p.x + half, z: p.y + half });
      }
    }

    behind.push(...this.fx.overhead(now).map((f) => ({ wide: 1.9, x: f.x, z: f.y })));

    const view = {
      eye: this.stage.camera.position,
      look: this.stage.aim,
      sees: this.stage.frame(),
    };

    painted.uClock.value = now % 1000;
    painted.uFocus.value.set(this.focus.x, this.focus.y, world === this.dayOnly ? 12 : 5.5);
    this.ground.sway(world, view, behind, now, dt);
    this.ground.slacken(this.treading(), dt);
    this.lamps(world, poses, me);
    this.forts.domes = this.fx.shields;
    this.forts.bodies = bodies;
    this.forts.hero = this.standing();
    this.fx.faces = this.faces();

    for (const [id, actor] of this.actors) {
      if (!world.units.has(id)) {
        actor.dispose();
        this.actors.delete(id);
        this.last.delete(id);
        this.nudges.delete(id);
      }
    }

    const lens = { camera: this.stage.camera, sees: view.sees };
    this.forts.update(world, this.mist, now, lens, team === "wolf", (x, y, z) =>
      this.fx.clear(x, y, z),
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

    if (me && now >= this.mapAt) {
      this.mapAt = now + 0.2;
      this.hud.drawMap(world, this.mist.seen, shows, me, world.isNight(now));
    }

    this.stage.render();
  }

  private sight(world: World, team: Team | null, now: number) {
    if (team === null) {
      return () => true;
    }

    const eyes = eyesOf(world, team, now);

    if (this.wake) {
      eyes.push({ keen: true, r: 8, x: this.wake.x, y: this.wake.y });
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

  private treading() {
    return [...this.actors.values()].flatMap(({ root, team }) =>
      root.visible && team === "sheep" ? { x: root.position.x, z: root.position.z } : [],
    );
  }

  private callOut(now: number) {
    for (const { at: due, id } of this.howls) {
      const actor = this.actors.get(id);

      if (due <= now && actor?.root.visible === true) {
        this.fx.ring(actor.root.position.x, actor.root.position.z, now, 8, "#c9a0ff", 0.8);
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

      if (p.kind === "lantern") {
        lights.push({ r: 7, x: p.x + 0.5, y: p.y + 0.8 });
        flames.push({ size: 3.6, x: p.x + 0.5, y: 2.04, z: p.y + 0.5 });
      } else if (p.kind === "honey") {
        lights.push({ r: 4, x: p.x + 1, y: p.y + 1.6 });
        flames.push({ size: 3, x: p.x + 1, y: 1, z: p.y + 1.6 });
      } else if (p.kind === "barn") {
        lights.push({ r: 4.6, x: p.x + 2, y: p.y + 4.4 });
        flames.push({ size: 2.6, x: p.x + 2, y: 2.06, z: p.y + 3.7 });
      }
    }

    this.halos.light(flames, this.stage.nightfall, this.stage.pixels);

    lights.sort(
      (a, b) =>
        Math.hypot(a.x - this.focus.x, a.y - this.focus.y) -
        Math.hypot(b.x - this.focus.x, b.y - this.focus.y),
    );
    setNightfall(this.stage.nightfall, lights);
  }

  private actorFor(unit: Unit, own: boolean, foe: boolean, fur: number) {
    const old = this.actors.get(unit.id);

    if (
      old &&
      old.name === unit.name &&
      old.skin === unit.skin &&
      old.team === unit.team &&
      old.own === own &&
      old.foe === foe &&
      old.fur === fur
    ) {
      return old;
    }

    old?.dispose();
    const actor = new Actor(unit, own, foe, fur);
    this.actors.set(unit.id, actor);
    this.stage.scene.add(actor.root);

    return actor;
  }

  private static furOf(world: World, unit: Unit) {
    const lead = isPup(unit) ? unit.owner : unit.id;

    const pack = [...world.units.values()].flatMap((u) =>
      u.team === "wolf" && !isPup(u) ? u.id : [],
    );

    return unit.team === "wolf" ? Math.max(0, pack.toSorted().indexOf(lead)) % FURS.length : 0;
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
    spot: Pose,
    me: Unit | null,
    shown: boolean,
    now: number,
    dt: number,
  ) {
    const foe = me !== null && me.team !== unit.team;
    const actor = this.actorFor(unit, unit.id === me?.id, foe, View.furOf(world, unit));
    const toss = this.tossOf(unit, this.spotFor(unit, spot, foe, now, dt), now);
    const shownNow = shown || toss !== null || this.holds(unit.id, now);
    this.shroud(world, unit.id, actor, spot, shownNow);
    const k = this.enter(unit.id, shownNow, actor.leafy, now, dt);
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

    const lunge = this.lunges.get(unit.id);

    if (lunge !== undefined) {
      actor.lunge(now, lunge, View.walled(world, pose, lunge) ? 0.42 : 1);
      this.lunges.delete(unit.id);
    }

    if (toss === null) {
      this.kickUp(unit, pose, last, pace, now, dt);
    }

    actor.grown = this.sprout(unit, pose, now);
    actor.root.visible = k > 0.06 && actor.grown > 0.12;

    const sheep = unit.team === "sheep";
    actor.room = this.roomFor(unit.id, pose) - (actor.missed ? 0.75 : 0);

    actor.pose(unit, toss ?? this.aside(unit, pose, actor, now, dt), {
      alarm: sheep && !this.curtained && View.hunted(world, pose),
      dt,
      faint: unit.cloakUntil > now,
      hope: this.hopes(world, unit, now),
      now,
      shown: k,
      tight: sheep && View.pressed(world, pose),
      ...(toss === null
        ? { loft: View.clears(unit, pose, pace), pace, toss: 0 }
        : { loft: toss.high, pace: 0, toss: toss.k }),
    });
  }

  private sprout(unit: Unit, pose: Pose, now: number) {
    if (!isPup(unit)) {
      return 1;
    }

    const since = this.pups.get(unit.id);

    if (since === undefined || since > now) {
      this.pups.set(unit.id, now);
      this.fx.arrive(pose.x, pose.y + 0.2, now);

      return 0.001;
    }

    const k = Math.min(1, Math.max(0, (now - since - 0.1) / 0.32));

    return Math.max(0.001, k + Math.sin(k * Math.PI) * 0.42 * k);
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

    return { ...pose, f, ...View.keepOff(pose, { x, y }, unit.team === "wolf" ? 1.05 : 0.7) };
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
    const from = this.dodges.get(id);
    const k = from ? (now - from.at) / 0.6 : 1;

    if (!from || k < 0 || k >= 1) {
      this.dodges.delete(id);

      return { x: 0, y: 0 };
    }

    const far = Math.min(1, k * 7) * (1 - k ** 3);

    return { x: from.x * far, y: from.y * far };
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

  private static wooded(world: World, { x, y }: Pose) {
    return [-1.5, -0.7, 0, 0.7, 1.5].some((dx) =>
      [-1.5, -0.7, 0, 0.7, 1.5].some(
        (dy) => world.groundAt(Math.floor(x + dx), Math.floor(y + dy)) === TILE.tree,
      ),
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

  private shroud(world: World, id: string, actor: Actor, pose: Pose, shown: boolean) {
    const seen = this.presence.get(id)?.k ?? 0;

    if (seen === 0 && shown) {
      this.last.set(id, { ...pose });
    }

    if (seen === 0 || seen === 1) {
      actor.leafy = View.wooded(world, this.last.get(id) ?? pose);
    }
  }

  private enter(id: string, shown: boolean, leafy: boolean, now: number, dt: number) {
    const old = this.presence.get(id) ?? { k: shown ? 1 : 0, seenAt: shown ? now : -9 };

    if (shown) {
      old.seenAt = now;
    }

    const aim = shown || Math.abs(now - old.seenAt) < LINGER ? 1 : 0;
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

  ghost(
    show: {
      kind: PieceKind;
      spot: { x: number; y: number };
      me: Unit;
      good: boolean;
      reach: number;
    } | null,
  ) {
    if (show) {
      this.ghosts.show(show.kind, show.spot, show.me, show.good, show.reach + 0.6);
    } else {
      this.ghosts.hide();
    }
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

  private bodyCue(cue: Cue, world: World, now: number, me: string) {
    const unit = world.units.get(cue.id);
    const there = this.mist.sees(cue.x, cue.y);

    switch (cue.type) {
      case "catch": {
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
          ?.fling(
            now,
            Math.atan2(cue.y - by.y, cue.x - by.x),
            Math.atan2(to.y - by.y, to.x - by.x),
          );

        if (there) {
          this.fx.shear(cue.x, cue.y, now);
          this.fx.ring(cue.x, cue.y, now, 3, "#ff6b5e", 0.45);
          this.fx.word(
            "Caught!",
            cue.x,
            4.6,
            cue.y,
            now,
            "#ff8d7d",
            [cue.id, cue.by].includes(me) ? 1.2 : 0.8,
          );
          this.actors.get(cue.by)?.cheer(now + FLIGHT + 0.7, now + FLIGHT);
        }

        if (cue.by === me) {
          this.stage.kick(0.5);
        }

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
          this.dodges.set(id, { at: now, x: Math.cos(to) * 1.15, y: Math.sin(to) * 1.15 });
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
        this.fx.dome(cue.x, cue.y, now, SLAM);
        this.actors.get(cue.id)?.strain(now);
        break;
      }

      case "howl": {
        this.actors.get(cue.id)?.howl(now);

        for (const d of CALLS) {
          this.howls.push({ at: now + d, id: cue.id });
        }

        break;
      }

      case "boulder": {
        this.fx.fall(cue.x, cue.y, cue.n, now);
        break;
      }

      case "honey": {
        const from = world.pieces.get(cue.n);

        if (from) {
          this.fx.sling(from.x + 1, from.y + 1, () => unit ?? cue, now);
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
}
