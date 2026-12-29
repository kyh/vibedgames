import type { Cue, Pose } from "../net/wire.ts";
import { GRID, PIECES, PIECE_KINDS } from "../shared/constants.ts";
import type { PieceKind } from "../shared/constants.ts";
import { MID } from "../sim/map.ts";
import { STAGE } from "../sim/vignette.ts";
import { eyesOf, sees } from "../sim/sight.ts";
import { isPup } from "../sim/world.ts";
import type { Unit, World } from "../sim/world.ts";
import type { Hud } from "../ui/hud.ts";
import { Actor } from "./actors.ts";
import { Forts } from "./forts.ts";
import { Fx } from "./fx.ts";
import { Ghost } from "./ghost.ts";
import { Ground } from "./ground.ts";
import { Mist, setNightfall } from "./mist.ts";
import type { Behind } from "./ground.ts";
import type { Models, Stamp } from "./models.ts";
import { PAINT, coat } from "./palette.ts";
import type { Stage } from "./stage.ts";

const DISTANCE = 31;

const CHIPS: Record<PieceKind, string[]> = {
  bale: ["#f3c653", "#d99e35", "#fff0cf"],
  barn: ["#fff0cf", "#e5593f", "#f6b93b"],
  chime: ["#e5593f", "#f6b93b", "#9fb0bd"],
  clover: ["#46a866", "#6cc677", "#9c6238"],
  cobble: ["#9fb0bd", "#b9c7d0", "#f6b93b"],
  hollow: ["#f3c653", "#d99e35", "#fff0cf"],
  honey: ["#f6b93b", "#ffd45e", "#9c6238"],
  lantern: ["#ffe48a", "#3aa79b", "#9c6238"],
  post: ["#c98a50", "#fff0cf", "#e5593f"],
  timber: ["#d79c60", "#3aa79b", "#c98a50"],
};

const PIECES_BY_NAME = new Map<string, PieceKind>(PIECE_KINDS.map((kind) => [kind, kind]));

const WOOL = ["#fffaf0", "#fff0dc", "#f2e2c8"];

/** Everything on screen that isn't the interface: takes a world and poses, draws them. */
export class View {
  readonly stage: Stage;
  readonly fx = new Fx();
  private readonly ground: Ground;
  private readonly forts: Forts;
  private readonly ghosts: Ghost;
  private readonly mist = new Mist();
  private readonly models: Models;
  private readonly hud: Hud;
  private readonly actors = new Map<string, Actor>();
  private readonly last = new Map<string, Pose>();
  private readonly pace = new Map<string, number>();
  private readonly lunges = new Set<string>();
  private built: World | null = null;
  private snap = true;
  private dawn = true;
  private dayOnly: World | null = null;
  private mapAt = 0;
  private wake: { x: number; y: number; until: number } | null = null;
  private focus = { x: MID, y: MID };
  private readonly onLanded: (x: number, y: number) => void;

  constructor(
    stage: Stage,
    models: Models,
    stamps: Map<PieceKind, Stamp>,
    hud: Hud,
    onLanded: (x: number, y: number) => void,
  ) {
    this.onLanded = onLanded;
    this.stage = stage;
    this.models = models;
    this.hud = hud;
    this.ground = new Ground(models);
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

  /** Stay a moment on the spot where the player was caught, then cut to the pen. */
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
      this.focus = { x: wake.x, y: wake.y };
      near = 9;
    } else if (wake) {
      this.wake = null;
      this.snap = true;
      this.fx.ring(this.focus.x, this.focus.y, now, 2.6, "#fff8d8", 0.6);
      this.fx.dust(this.focus.x, this.focus.y, now, 14);
    }

    const x = Math.min(GRID - 6, Math.max(6, this.focus.x));
    const y = Math.min(GRID - 3, Math.max(5, this.focus.y));
    this.stage.follow(x, y, DISTANCE + lift - near, dt, this.snap);
    this.snap = false;
    this.draw(world, poses, me, now, dt);
  }

  private draw(world: World, poses: Map<string, Pose>, me: Unit | null, now: number, dt: number) {
    const team = me?.team ?? null;
    this.mist.update(world, team, now, dt, this.wake);
    const eyes = team ? eyesOf(world, team, now) : [];

    if (this.wake) {
      eyes.push({ keen: true, r: 8, x: this.wake.x, y: this.wake.y });
    }

    const shows = (u: Unit) => team === null || sees(world, eyes, team, u, now);

    const behind: Behind[] = [];

    for (const unit of world.units.values()) {
      const pose = poses.get(unit.id);

      if (pose) {
        const shown = shows(unit);
        this.drawUnit(unit, pose, me, shown, now, dt);

        if (shown) {
          behind.push({ wide: unit.team === "wolf" ? 0.8 : 0.45, x: pose.x, y: pose.y });
        }
      }
    }

    for (const p of world.pieces.values()) {
      const half = PIECES[p.kind].size / 2;

      if (this.mist.sees(p.x, p.y)) {
        behind.push({ wide: half - 0.3, x: p.x + half, y: p.y + half });
      }
    }

    this.ground.sway(world, this.stage.camera.position, behind, now, dt);
    this.lamps(world, poses, me);
    this.forts.domes = this.fx.shields;

    for (const [id, actor] of this.actors) {
      if (!world.units.has(id)) {
        actor.dispose();
        this.actors.delete(id);
        this.last.delete(id);
      }
    }

    this.forts.update(world, this.mist, now, this.stage.camera, team === "wolf");
    this.fx.update(now, dt, this.forts.rocks, (f) => {
      this.fx.burst(f.x, 0.6, f.y, now, {
        colors: ["#7d8f9f", "#c9d5dd", "#e6cf8f"],
        count: 36,
        size: 0.42,
        speed: 7,
        up: 8,
      });
      this.fx.scar(f.x, f.y, now, 2.6);
      this.fx.ring(f.x, f.y, now, 4.4, "#fff3d2", 0.5);
      this.stage.kick(Math.max(0, 0.7 - Math.hypot(f.x - this.focus.x, f.y - this.focus.y) / 30));
      this.onLanded(f.x, f.y);
    });
    this.stage.setNight(world !== this.dayOnly && world.isNight(now), this.dawn ? 10 : dt);
    this.dawn = false;

    if (me && now >= this.mapAt) {
      this.mapAt = now + 0.2;
      this.hud.drawMap(world, this.mist.seen, shows, me);
    }

    this.stage.render();
  }

  private lamps(world: World, poses: Map<string, Pose>, me: Unit | null) {
    const pose = me ? poses.get(me.id) : null;
    const lights = pose ? [{ r: 5, x: pose.x, y: pose.y }] : [];

    for (const p of world.pieces.values()) {
      if (p.kind === "lantern") {
        lights.push({ r: 8, x: p.x + 0.5, y: p.y + 0.5 });
      } else if (p.kind === "honey") {
        lights.push({ r: 4, x: p.x + 1, y: p.y + 1 });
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
    const actor = new Actor(unit, this.models, own, foe);
    this.actors.set(unit.id, actor);
    this.stage.scene.add(actor.root);

    return actor;
  }

  private drawUnit(
    unit: Unit,
    pose: Pose,
    me: Unit | null,
    shown: boolean,
    now: number,
    dt: number,
  ) {
    const actor = this.actorFor(unit, unit.id === me?.id, me !== null && me.team !== unit.team);
    actor.root.visible = shown;
    const last = this.last.get(unit.id) ?? pose;
    const moved = Math.hypot(pose.x - last.x, pose.y - last.y);
    const speed = moved > 3 || dt <= 0 ? 0 : moved / dt;
    const pace = (this.pace.get(unit.id) ?? 0) * 0.7 + speed * 0.3;
    this.pace.set(unit.id, pace);
    this.last.set(unit.id, { ...pose });

    if (!shown) {
      return;
    }

    if (this.lunges.delete(unit.id)) {
      actor.lunge(now);
    }

    if (pose.a > 0 && last.a === 0) {
      this.fx.dust(pose.x, pose.y, now, 8);
    } else if (pose.a === 0 && last.a > 0) {
      this.fx.dust(pose.x, pose.y, now, 8);
    } else if (pace > 4 && pose.a === 0 && !unit.puff && Math.random() < dt * 5) {
      this.fx.dust(pose.x, pose.y, now, 1);
    }

    actor.pose(unit, pose, pace, now, dt, unit.cloakUntil > now);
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
          this.fx.dust(cue.x, cue.y, now, 3 + PIECES[kind].size * 2);
        }

        break;
      }

      case "hit": {
        if (there && kind) {
          this.fx.burst(cue.x, 1, cue.y, now, {
            colors: CHIPS[kind],
            count: 5,
            size: 0.13,
            speed: 3,
          });
        }

        break;
      }

      case "chop": {
        if (there) {
          this.fx.burst(cue.x, 1.4, cue.y, now, {
            colors: ["#5fae3a", "#7cc64a", "#8b5a3c"],
            count: cue.n > 0 ? 30 : 9,
            size: cue.n > 0 ? 0.26 : 0.16,
            speed: cue.n > 0 ? 4.5 : 3,
          });
        }

        break;
      }

      case "drop":
      case "smash": {
        if (there && kind) {
          const { size } = PIECES[kind];
          this.fx.burst(cue.x, 0.8, cue.y, now, {
            colors: CHIPS[kind],
            count: 9 + size * 6,
            size: 0.16 + size * 0.05,
            speed: 3 + size,
            up: 6,
          });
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

  private bodyCue(cue: Cue, world: World, now: number, me: string) {
    const unit = world.units.get(cue.id);
    const there = this.mist.sees(cue.x, cue.y);

    switch (cue.type) {
      case "catch": {
        this.fx.burst(cue.x, 1, cue.y, now, {
          colors: WOOL,
          count: 34,
          life: 1,
          pull: 5,
          size: 0.26,
          speed: 5,
          up: 5,
        });
        this.fx.ring(cue.x, cue.y, now, 3, "#ff6b5e", 0.45);

        if (there) {
          this.fx.word("Caught!", cue.x, 2.4, cue.y, now, "#ff8d7d", 1.2);
        }

        if (cue.by === me) {
          this.stage.kick(0.5);
        }

        break;
      }

      case "rescue": {
        const color = coat(unit?.skin ?? 0);
        this.fx.burst(cue.x, 1, cue.y, now, {
          colors: [color, "#fffaf0", PAINT.gold],
          count: 30,
          life: 0.9,
          size: 0.2,
          speed: 5,
          up: 7,
        });
        this.fx.ring(cue.x, cue.y, now, 3.4, "#fff8d8", 0.55);
        this.fx.word("Free!", cue.x, 2.4, cue.y, now, "#a8f5b4", 1.2);
        this.actors.get(cue.by)?.cheer(now + 1.2);
        break;
      }

      case "swing": {
        this.lunges.add(cue.id);
        break;
      }

      case "miss": {
        if (there) {
          this.fx.word("Miss!", cue.x, 2.4, cue.y, now, "#cfe9ff", 1);
        }

        break;
      }

      default: {
        this.powerCue(cue, world, now);
      }
    }
  }

  private powerCue(cue: Cue, world: World, now: number) {
    const unit = world.units.get(cue.id);

    switch (cue.type) {
      case "brace": {
        this.fx.dome(cue.x, cue.y, now);
        this.fx.ring(cue.x, cue.y, now, 6, "#ffe9a0", 0.6);
        break;
      }

      case "howl": {
        for (const d of [0, 0.15, 0.3]) {
          this.fx.ring(cue.x, cue.y, now + d, 9, "#b78cd0", 0.9);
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
          this.fx.burst(unit.x, 2, unit.y, now, {
            colors: ["#ffd45e", "#b78cd0"],
            count: 12,
            size: 0.12,
            speed: 2.4,
            up: 4,
          });
        }

        break;
      }

      default: {
        break;
      }
    }
  }
}
