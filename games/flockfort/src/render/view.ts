import * as THREE from "three";

import type { Cue, Pose } from "../net/wire.ts";
import { FLIGHT, GRID, PIECES, PIECE_KINDS } from "../shared/constants.ts";
import type { PieceKind } from "../shared/constants.ts";
import { MID, PEN, TILE, at } from "../sim/map.ts";
import { STAGE } from "../sim/vignette.ts";
import { eyesOf, sees } from "../sim/sight.ts";
import { isPup } from "../sim/world.ts";
import type { Unit, World } from "../sim/world.ts";
import type { Hud } from "../ui/hud.ts";
import { Actor } from "./actors.ts";
import { GRIP, flownAt } from "./motion.ts";
import { Forts } from "./forts.ts";
import type { Stamps } from "./forts.ts";
import { Fx } from "./fx.ts";
import { Ghost } from "./ghost.ts";
import { Ground } from "./ground.ts";
import { Mist } from "./mist.ts";
import { setNightfall, setPeeks, world as painted } from "./paint.ts";
import type { Behind } from "./ground.ts";
import { PAINT, coat } from "./palette.ts";
import type { Stage } from "./stage.ts";

const DISTANCE = 31;
const LINGER = 0.3;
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

/** Everything on screen that isn't the interface: takes a world and poses, draws them. */
export class View {
  readonly stage: Stage;
  readonly fx = new Fx();
  private readonly ground = new Ground();
  private readonly forts: Forts;
  private readonly ghosts: Ghost;
  private readonly mist = new Mist();
  private readonly hud: Hud;
  private readonly actors = new Map<string, Actor>();
  private readonly nudges = new Map<string, { x: number; y: number }>();
  private readonly last = new Map<string, Pose>();
  private readonly pace = new Map<string, number>();
  private readonly lunges = new Map<string, number>();
  private readonly presence = new Map<string, { seenAt: number; k: number }>();
  private readonly tossed = new Map<
    string,
    { x: number; y: number; at: number; by: string; high: number }
  >();
  private readonly peeks = new Map<string, number>();
  private howls: { id: string; at: number }[] = [];
  private readonly spot = new THREE.Vector3();
  private readonly eyeSpot = new THREE.Vector3();
  private readonly screen = new THREE.Vector2();
  private built: World | null = null;
  private mine = "";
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
    stage.scene.add(this.ground.group, this.forts.group, this.ghosts.group, this.fx.group);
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
    this.last.clear();
    this.presence.clear();
    this.tossed.clear();
    this.peeks.clear();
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
    const team = me?.team ?? null;
    this.mine = me?.id ?? "";
    this.mist.update(world, team, now, this.wake);
    const eyes = team ? eyesOf(world, team, now) : [];

    if (this.wake) {
      eyes.push({ keen: true, r: 8, x: this.wake.x, y: this.wake.y });
    }

    const shows = (u: Unit) => team === null || sees(world, eyes, team, u, now);

    const behind: Behind[] = [];

    for (const unit of world.units.values()) {
      const pose = poses.get(unit.id);

      if (pose) {
        this.drawUnit(world, unit, pose, me, shows(unit), now, dt);
      }
    }

    this.stackTags(dt);
    this.peek(world, dt);
    this.callOut(now);

    for (const p of world.pieces.values()) {
      const half = PIECES[p.kind].size / 2;

      if (this.mist.sees(p.x, p.y)) {
        behind.push({ wide: half - 0.3, x: p.x + half, y: p.y + half });
      }
    }

    const view = {
      eye: this.stage.camera.position,
      look: this.stage.aim,
      reach: world === this.dayOnly ? 46 : 27,
    };

    painted.uClock.value = now % 1000;
    this.ground.sway(world, view, behind, now, dt);
    this.lamps(world, poses, me);
    this.forts.domes = this.fx.shields;
    this.fx.faces = this.faces();

    for (const [id, actor] of this.actors) {
      if (!world.units.has(id)) {
        actor.dispose();
        this.actors.delete(id);
        this.last.delete(id);
        this.nudges.delete(id);
      }
    }

    this.forts.update(world, this.mist, now, this.stage.camera, team === "wolf", (x, y, z) =>
      this.fx.clear(x, y, z),
    );
    this.fx.update(now, dt, this.forts.rocks, (f) => {
      this.fx.crater(f.x, f.y, now);

      for (const actor of this.actors.values()) {
        if (Math.hypot(actor.root.position.x - f.x, actor.root.position.z - f.y) < 2.6) {
          actor.flatten();
        }
      }

      this.stage.kick(Math.max(0, 0.7 - Math.hypot(f.x - this.focus.x, f.y - this.focus.y) / 30));
      this.onLanded(f.x, f.y);
    });
    this.stage.setNight(world !== this.dayOnly && world.isNight(now), this.dawn ? 10 : dt);
    this.dawn = false;

    if (me && now >= this.mapAt) {
      this.mapAt = now + 0.2;
      this.hud.drawMap(world, this.mist.seen, shows, me, world.isNight(now));
    }

    this.stage.render();
  }

  private peek(world: World, dt: number) {
    const { camera, renderer } = this.stage;
    const { height, width } = renderer.getDrawingBufferSize(this.screen);
    const zoom = (camera.projectionMatrix.elements[5] ?? 1) * height * 0.5;
    const spots: THREE.Vector4[] = [];

    for (const [id, actor] of this.actors) {
      const { x, z } = actor.root.position;
      const want = actor.root.visible && View.wooded(world, x, z) ? 1 : 0;

      const k =
        (this.peeks.get(id) ?? 0) + (want - (this.peeks.get(id) ?? 0)) * Math.min(1, dt * 9);

      this.peeks.set(id, k);

      if (k > 0.05) {
        const wolf = actor.team === "wolf";
        this.spot.set(x, actor.high + (wolf ? 1.35 : 0.9), z);
        const deep = -this.eyeSpot.copy(this.spot).applyMatrix4(camera.matrixWorldInverse).z;
        this.spot.project(camera);
        spots.push(
          new THREE.Vector4(
            (this.spot.x * 0.5 + 0.5) * width,
            (this.spot.y * 0.5 + 0.5) * height,
            deep,
            ((wolf ? 1.75 : 1.3) * k * zoom) / deep,
          ),
        );
      }
    }

    setPeeks(spots);
  }

  private static wooded(world: World, x: number, y: number) {
    for (let down = 0; down <= 5; down += 1) {
      for (let side = -2; side <= 2; side += 1) {
        const i = at(Math.floor(x) + side, Math.floor(y) + down);

        if (world.field.tiles[i] === TILE.tree && !world.felled.has(i)) {
          return true;
        }
      }
    }

    return false;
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
            y: high + (team === "wolf" ? 1.35 : 1),
            z: root.position.z,
          }
        : [],
    );
  }

  private lamps(world: World, poses: Map<string, Pose>, me: Unit | null) {
    const pose = me ? poses.get(me.id) : null;
    const lights = [PEN.y0 + 0.5, PEN.y1 - 0.5].map((y) => ({ r: 6, x: MID, y }));

    if (pose) {
      lights.push({ r: -5, x: pose.x, y: pose.y });
    }

    for (const p of world.pieces.values()) {
      if (p.kind === "lantern") {
        lights.push({ r: 8, x: p.x + 0.5, y: p.y + 0.5 });
      } else if (p.kind === "honey") {
        lights.push({ r: 4.5, x: p.x + 1, y: p.y + 1 });
      } else if (p.kind === "barn") {
        lights.push({ r: 5, x: p.x + 2, y: p.y + 4.4 });
      }
    }

    lights.sort(
      (a, b) =>
        Math.hypot(a.x - this.focus.x, a.y - this.focus.y) -
        Math.hypot(b.x - this.focus.x, b.y - this.focus.y),
    );
    setNightfall(this.stage.nightfall, lights);
  }

  private actorFor(unit: Unit, own: boolean, foe: boolean) {
    const old = this.actors.get(unit.id);

    if (
      old &&
      old.name === unit.name &&
      old.skin === unit.skin &&
      old.team === unit.team &&
      old.own === own &&
      old.foe === foe
    ) {
      return old;
    }

    old?.dispose();
    const actor = new Actor(unit, own, foe);
    this.actors.set(unit.id, actor);
    this.stage.scene.add(actor.root);

    return actor;
  }

  private static hunted(world: World, pose: Pose) {
    return [...world.units.values()].some(
      (u) => u.team === "wolf" && Math.hypot(u.x - pose.x, u.y - pose.y) < 6.5,
    );
  }

  private static covered(world: World, pose: Pose) {
    for (let down = 0; down <= 3; down += 1) {
      for (let x = Math.floor(pose.x) - 1; x <= Math.floor(pose.x) + 1; x += 1) {
        const i = at(x, Math.floor(pose.y) + down);

        if ((world.tiles[i] ?? 0) > 0 || world.field.tiles[i] === TILE.fence) {
          return true;
        }
      }
    }

    return (
      Math.abs(pose.x - MID) < 3.5 &&
      [PEN.y0, PEN.y1 - 1].some((y) => Math.abs(y - pose.y - 1.5) < 2.5)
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
    pose: Pose,
    me: Unit | null,
    shown: boolean,
    now: number,
    dt: number,
  ) {
    const actor = this.actorFor(unit, unit.id === me?.id, me !== null && me.team !== unit.team);
    const toss = this.tossOf(unit, pose, now);
    const shownNow = shown || toss !== null;
    const k = this.enter(unit.id, shownNow, now, dt);
    actor.root.visible = k > 0.02;
    const last = this.last.get(unit.id) ?? pose;

    if (!shownNow) {
      actor.vanish(k);

      return;
    }

    const moved = Math.hypot(pose.x - last.x, pose.y - last.y);
    const speed = moved > 3 || dt <= 0 ? 0 : moved / dt;
    const pace = (this.pace.get(unit.id) ?? 0) * 0.7 + speed * 0.3;
    this.pace.set(unit.id, pace);
    this.last.set(unit.id, { ...pose });

    const lunge = this.lunges.get(unit.id);

    if (lunge !== undefined) {
      actor.lunge(now, lunge);
      this.lunges.delete(unit.id);
    }

    if (toss === null) {
      this.kickUp(unit, pose, last, pace, now, dt);
    }

    const nudge = this.elbow(unit, pose, actor.own, !actor.foe, dt);

    actor.pose(unit, toss ?? { ...pose, x: pose.x + nudge.x, y: pose.y + nudge.y }, {
      alarm: unit.team === "sheep" && View.hunted(world, pose),
      behind: View.covered(world, pose),
      dt,
      faint: unit.cloakUntil > now,
      hope: unit.puff && View.hopeful(world, unit, this.freed, now),
      loft: toss?.high ?? 0,
      now,
      pace: toss === null ? pace : 0,
      shown: k,
      tight: unit.team === "sheep" && View.pressed(world, pose),
      toss: toss?.k ?? 0,
    });
  }

  private static hopeful(world: World, unit: Unit, freed: Map<string, number>, now: number) {
    return [...world.units.values()].some(
      (u) =>
        u.team === "sheep" &&
        !u.puff &&
        (Math.hypot(u.x - unit.x, u.y - unit.y) < 5.5 || now - (freed.get(u.id) ?? -9) < 1.6),
    );
  }

  private elbow(unit: Unit, pose: Pose, own: boolean, friend: boolean, dt: number) {
    const nudge = this.nudges.get(unit.id) ?? { x: 0, y: 0 };
    let x = 0;
    let y = 0;

    if (!own && pose.a === 0) {
      for (const [id, other] of this.last) {
        const actor = this.actors.get(id);

        if (!actor || id === unit.id || !actor.root.visible) {
          continue;
        }

        const want = (unit.team === "wolf" ? 1.12 : 0.7) + (actor.team === "wolf" ? 1.12 : 0.7);
        const deep = (pose.y - other.y) * (unit.team === "wolf" ? 0.6 : 0.8);
        const aside = Math.abs(pose.x - other.x);

        if (aside < want * 0.62 && Math.abs(deep) < want) {
          const way = Math.sign(pose.x - other.x || unit.skin - actor.skin || 1);
          x += way * (want * 0.62 - aside) * (actor.own ? 1 : 0.5);
        }

        const far = Math.hypot(pose.x - other.x, deep);

        if (far < want) {
          const a = far < 0.05 ? unit.skin * 2.4 : Math.atan2(deep, pose.x - other.x);
          const share = actor.own ? 1 : 0.5;
          x += Math.cos(a) * (want - far) * share;
          y += Math.sin(a) * (want - far) * share;
        }
      }
    }

    const long = Math.max(1, Math.hypot(x, y) / (friend ? 1.7 : 1.1));
    const ease = 1 - Math.exp(-dt * 9);
    nudge.x += (x / long - nudge.x) * ease;
    nudge.y += (y / long - nudge.y) * ease;
    this.nudges.set(unit.id, nudge);

    return nudge;
  }

  private enter(id: string, shown: boolean, now: number, dt: number) {
    const old = this.presence.get(id) ?? { k: shown ? 1 : 0, seenAt: shown ? now : -9 };

    if (shown) {
      old.seenAt = now;
    }

    const aim = shown || Math.abs(now - old.seenAt) < LINGER ? 1 : 0;
    const was = this.last.get(id);

    if (was && ((aim === 0 && old.k === 1) || (aim === 1 && old.k === 0))) {
      this.fx.burrow(was.x, was.y, now);
    }

    old.k = Math.min(1, Math.max(0, old.k + Math.sign(aim - old.k) * dt * 5));
    this.presence.set(id, old);

    return old.k;
  }

  private tossOf(unit: Unit, pose: Pose, now: number) {
    const from = this.tossed.get(unit.id);

    if (!from) {
      return null;
    }

    const k = (now - from.at) / FLIGHT;

    if (k < 0 || k >= 1 || !unit.puff) {
      this.tossed.delete(unit.id);
      this.fx.thump(pose.x, pose.y, now, 1.3);
      this.stage.kick(unit.id === this.mine ? 0.35 : 0);

      return null;
    }

    const wolf = this.last.get(from.by);

    if (k < GRIP && wolf) {
      const way = Math.atan2(pose.y - wolf.y, pose.x - wolf.x);
      const up = THREE.MathUtils.smoothstep(k / GRIP, 0.3, 0.92);
      const seize = THREE.MathUtils.smoothstep(k / GRIP, 0, 0.3);
      const held = 1.35 - up * 1.1;
      const hx = wolf.x + Math.cos(way) * held;
      const hy = wolf.y + Math.sin(way) * held * 0.6 + 0.25;
      from.x += (hx - from.x) * seize;
      from.y += (hy - from.y) * seize;
      from.high = 0.5 * seize + up * 1.75;

      return { a: 0, f: Math.PI / 2, high: from.high, k, x: from.x, y: from.y };
    }

    const flown = flownAt(k);
    const far = Math.hypot(pose.x - from.x, pose.y - from.y);
    const x = from.x + (pose.x - from.x) * flown;
    const y = from.y + (pose.y - from.y) * flown;

    const high =
      from.high * (1 - flown) + Math.sin(flown * Math.PI) * Math.min(7, 3.4 + far * 0.16);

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
    const ease = 1 - Math.exp(-dt * 7);
    const placed: { x: number; y: number; w: number }[] = [];

    const seen = [...this.actors.values()].filter((a) => a.root.visible);

    const heads = seen.map((a) => {
      const { x, z } = a.root.position;
      this.spot.set(x, a.team === "wolf" ? 1.7 : 1.15, z).project(camera);

      return { a, x: this.spot.x, y: this.spot.y };
    });

    this.hud.avoid(heads);

    const tags = seen
      .filter((a) => a.tag.visible)
      .toSorted((one, two) => two.root.position.z - one.root.position.z);

    for (const a of tags) {
      a.tag.scale.set(size * 4, size, 1);
      this.spot.copy(a.root.position);
      this.spot.y += a.tag.position.y;
      this.spot.applyMatrix4(camera.matrixWorldInverse);
      const w = a.tagWide * size * 4;
      let up = 0;

      for (const p of placed) {
        const near = Math.abs(p.x - this.spot.x) < (p.w + w) / 2;

        if (near && Math.abs(p.y - (this.spot.y + up)) < size * 0.8) {
          up = p.y + size * 0.8 - this.spot.y;
        }
      }

      a.tagLift += (up - a.tagLift) * ease;
      a.tag.center.set(0.5, 0.5 - a.tagLift / size);
      this.spot.copy(a.root.position);
      this.spot.y += a.tag.position.y;
      this.spot.project(camera);
      const { x: tx, y: ty } = this.spot;
      const across = (camera.projectionMatrix.elements[0] ?? 1) / DISTANCE;
      const under = this.hud.covers(tx, ty);

      const over = heads.some(
        (h) =>
          h.a !== a && Math.abs(h.x - tx) < 0.045 + (w / 2) * across && Math.abs(h.y - ty) < 0.075,
      );

      a.quiet += ((under || over ? 1 : 0) - a.quiet) * ease;
      a.tag.material.opacity = (1 - a.quiet) * (a.faded ? 0.5 : 1);
      placed.push({ w, x: this.spot.x, y: this.spot.y + up });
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
          const from = this.biter(cue, size);

          if (from) {
            const a = Math.atan2(from.y - cue.y, from.x - cue.x);
            const off = size * 0.3;
            const over = 1 + Math.max(0, from.y - cue.y) * 0.45;
            this.fx.gnaw(
              cue.x + Math.cos(a) * off,
              over,
              cue.y + Math.sin(a) * off * 0.5,
              now,
              CHIPS[kind],
            );
          } else {
            this.fx.chip(cue.x, 1, cue.y, now, CHIPS[kind], 6, 0.6);
          }
        }

        break;
      }

      case "chop": {
        if (there) {
          this.fx.rustle(cue.x, cue.y, now, cue.n > 0, this.biter(cue, 1) !== null);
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

  private biter(cue: Cue, size: number) {
    const from = this.last.get(cue.by);

    return from && Math.hypot(from.x - cue.x, from.y - cue.y) < size / 2 + 3 ? from : null;
  }

  private bodyCue(cue: Cue, world: World, now: number, me: string) {
    const unit = world.units.get(cue.id);
    const there = this.mist.sees(cue.x, cue.y);

    switch (cue.type) {
      case "catch": {
        const by = this.last.get(cue.by) ?? cue;
        this.tossed.set(cue.id, { at: now, by: cue.by, high: 0, x: cue.x, y: cue.y });
        this.actors.get(cue.by)?.fling(now, Math.atan2(MID - by.y, MID - by.x));

        if (there) {
          this.fx.shear(cue.x, cue.y, now);
          this.fx.ring(cue.x, cue.y, now, 3.4, "#ff6b5e", 0.45);
          this.fx.word("Caught!", cue.x, 4.6, cue.y, now, "#ff8d7d", 1.2);
          this.actors.get(cue.by)?.cheer(now + 2.2, now + 1);
        }

        if (cue.by === me) {
          this.stage.kick(0.5);
        }

        break;
      }

      case "rescue": {
        this.fx.free(cue.x, cue.y, now, coat(unit?.skin ?? 0));
        this.freed.set(cue.id, now);
        this.actors.get(cue.id)?.cheer(now + 1.3, now + 0.12);
        this.fx.word("Free!", cue.x, 4.2, cue.y, now, "#a8f5b4", 1.2);
        this.actors.get(cue.by)?.cheer(now + 1.9, now);
        break;
      }

      case "swing": {
        this.lunges.set(cue.id, cue.n);
        break;
      }

      case "miss": {
        if (there) {
          this.snapAir(cue, now);
        }

        break;
      }

      default: {
        this.powerCue(cue, world, now);
      }
    }
  }

  private snapAir(cue: Cue, now: number) {
    const from = this.last.get(cue.id) ?? cue;
    const to = Math.atan2(cue.y - from.y, cue.x - from.x);
    const x = from.x + Math.cos(to) * 2.6;
    const y = from.y + Math.sin(to) * 2.6;
    this.fx.whiff(x, y, now);

    if (cue.n > 0) {
      this.actors.get(cue.id)?.trip(now);
      this.fx.word("Miss!", x, 3.2, y, now, "#cfe9ff", 1.1);
    }
  }

  private powerCue(cue: Cue, world: World, now: number) {
    const unit = world.units.get(cue.id);

    switch (cue.type) {
      case "brace": {
        this.fx.dome(cue.x, cue.y, now);
        this.actors.get(cue.id)?.strain(now);
        this.fx.ring(cue.x, cue.y, now, 6, "#ffe9a0", 0.6);
        break;
      }

      case "howl": {
        this.actors.get(cue.id)?.howl(now);

        for (const d of [0.32, 0.54, 0.76]) {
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
