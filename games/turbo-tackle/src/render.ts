import { Scene as World, Vector3, WebGLRenderer } from "three";

import { GOAL_TIME } from "./sim.ts";
import { FINALE_SPEED, GoalReplay, REPLAY_START, REPLAY_IMPACT } from "./replay.ts";
import { Blast } from "./blast.ts";
import { volleyLanding } from "./sport.ts";
import { courtBall } from "./sport-ball.ts";
import { createArena } from "./arena.ts";
import { ChaseCamera } from "./camera.ts";
import { ballIndicator, lightPool, makeDriver, makePad, shadow } from "./effects.ts";
import { driverHud, matchHud } from "./hud.ts";
import type { Match, MatchEvent, Team } from "./sim.ts";
import { makeSky } from "./sky.ts";
import { Bursts } from "./particles.ts";
import { TireMarks } from "./tire-marks.ts";
import { Wake } from "./trails.ts";
import { createBall } from "./sprites.ts";

export class Scene {
  private readonly renderer: WebGLRenderer;
  private readonly world = new World();
  private readonly sky = makeSky();
  private readonly balls = {
    soccer: createBall(),
    basketball: courtBall(true),
    volleyball: courtBall(false),
  };
  private ball = this.balls.soccer;
  readonly tape = new GoalReplay();
  readonly echoes: MatchEvent[] = [];
  private replaying = false;
  private finish?: MatchEvent;
  private readonly burst = new Blast();
  private readonly shade = shadow();
  private readonly ring = ballIndicator();
  private readonly landing = ballIndicator();
  private readonly drivers = [makeDriver(0), makeDriver(1)];
  private readonly views = [new ChaseCamera(), new ChaseCamera()];
  private readonly pads: ReturnType<typeof makePad>[];
  private arena: ReturnType<typeof createArena>;
  private readonly arenas = new Map<Match["sport"], ReturnType<typeof createArena>>();
  private readonly sparks = new Bursts();
  private readonly marks = new TireMarks();
  private readonly wake = new Wake(6, 0.22);
  private readonly flash = lightPool("#ffcd43", 0.6);
  private impact = 0;
  private lastPhase: Match["phase"] = "kickoff";
  private readonly timers = [0, 0];
  private readonly dashes = [0, 0];
  private readonly axis = new Vector3();
  private elapsed = 0;
  private shake = 0;
  private start = 0;
  private wide = true;
  private tracking = true;
  reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(canvas: HTMLCanvasElement, m: Match) {
    this.renderer = new WebGLRenderer({ alpha: false, antialias: false, canvas });
    this.renderer.setScissorTest(true);
    this.arena = createArena(m.sport);
    this.arenas.set(m.sport, this.arena);
    this.pads = m.pads.map((p) => makePad(p.x, p.y));
    this.world.add(
      this.sky,
      this.arena,
      this.marks.mesh,
      this.wake.mesh,
      this.flash,
      this.burst.root,
      this.ball,
      this.shade,
      this.ring,
      this.landing,
      this.sparks.root,
      ...this.drivers.map((c) => c.root),
      ...this.pads.map((p) => p.base),
    );
  }

  private clearFx() {
    this.sparks.clear();
    this.burst.clear();
    this.marks.clear();
    this.wake.clear();
    this.impact = 0;
    this.flash.visible = false;
    this.shake = 0;
    this.timers.fill(0);
    this.dashes.fill(0);

    for (const driver of this.drivers) {
      driver.clear();
    }
  }

  motion(reduced: boolean) {
    this.reduced = reduced;

    if (reduced) {
      this.clearFx();
    }
  }

  get effects() {
    return {
      particles: this.sparks.count,
      replay: this.replaying,
      ballVisible: this.ball.visible,
      explosion: this.burst.root.visible,
      reduced: this.reduced,
      shake: this.shake,
      streak: this.wake.mesh.visible,
      tireMarks: this.marks.mesh.count,
    };
  }

  reset(m: Match) {
    if (this.ball !== this.balls[m.sport]) {
      this.world.remove(this.arena, this.ball);
      this.arena = this.arenas.get(m.sport) ?? createArena(m.sport);
      this.arenas.set(m.sport, this.arena);
      this.ball = this.balls[m.sport];
      this.world.add(this.arena, this.ball);
    }

    this.finish = undefined;
    this.replaying = false;
    this.tape.reset();
    this.clearFx();
    this.elapsed = 0;
    this.lastPhase = "kickoff";
    this.shake = 0;
    this.start = 0;
    this.ball.rotation.set(0, 0, 0);

    for (const view of this.views) {
      view.snap();
    }
  }

  toggleCamera(action: "track" | "wide" | "cycle") {
    const wasWide = this.wide;

    if (action === "wide") {
      this.wide = !this.wide;
    } else if (action === "cycle" && !this.wide && !this.tracking) {
      this.wide = true;
    } else {
      this.tracking = this.wide || !this.tracking;
      this.wide = false;
    }

    if (wasWide !== this.wide) {
      for (const view of this.views) {
        view.snap();
      }
    }

    return this.view;
  }

  get view() {
    if (this.wide) {
      return "wide";
    }

    return this.tracking ? "ball" : "chase";
  }

  event(e: MatchEvent) {
    if (e.type === "go") {
      this.start = 0.5;
    }

    if (e.type === "pad" && e.team !== null) {
      this.timers[e.team] = 0.55;
    }

    if (e.type === "dash" && e.team !== null) {
      this.dashes[e.team] = 0.23;
    }

    if (e.type === "goal") {
      this.finish = e;

      if (!this.reduced) {
        this.burst.start(e);
      }
    }

    if (this.reduced || ["go", "over", "overtime"].includes(e.type)) {
      return;
    }

    if (e.type === "goal" || e.type === "hit" || e.type === "bump") {
      this.shake = e.type === "goal" ? 0.22 : 0.096 * e.power;
    }

    if (e.type === "hit" || e.type === "goal") {
      this.impact = e.type === "goal" ? 0.46 : 0.08 + 0.1 * e.power;
      this.flash.position.set(e.x, 0.35, e.y);
      this.flash.material.color.set(e.team === 1 ? "#ff672d" : "#32bdff");
      this.wake.clear();
    }

    this.sparks.emit(e);
  }

  private update(m: Match, dt: number, age: number) {
    if (m.phase === "kickoff" && this.lastPhase !== "kickoff") {
      this.clearFx();
      this.ball.rotation.set(0, 0, 0);
    }

    this.lastPhase = m.phase;
    this.elapsed += dt;
    this.shake = Math.max(0, this.shake - dt);
    this.start = Math.max(0, this.start - dt);
    const t = this.reduced ? 0 : this.elapsed;
    const goal = m.phase === "goal";
    this.arena.update(t, goal ? m.lastGoal : null, goal ? age : -1, this.reduced);
    this.impact = Math.max(0, this.impact - dt);
    this.flash.visible = this.impact > 0;
    this.flash.material.opacity = Math.min(0.78, this.impact * 4);
    this.flash.scale.setScalar(goal ? 58 : 28);
    this.marks.update(dt);

    for (const c of m.cars) {
      this.drivers[c.team]?.update(
        c,
        t,
        dt,
        m.phase === "play",
        this.reduced,
        this.sparks,
        this.marks,
      );
      this.timers[c.team] = Math.max(0, (this.timers[c.team] ?? 0) - dt);
      this.dashes[c.team] = Math.max(0, (this.dashes[c.team] ?? 0) - dt);
    }

    for (const [i, pad] of m.pads.entries()) {
      const obj = this.pads[i];

      if (obj) {
        const ready = !pad.cooldown;
        obj.base.scale.setScalar(this.wide ? 0.8 : 1);
        obj.center.visible = ready;
        obj.light.visible = ready;
        obj.symbol.visible = ready;
        obj.symbol.position.y = 2.4 + (this.reduced ? 0 : Math.sin(t * 4 + i) * 0.4);
        obj.symbol.rotation.y = t * 2 + i;
      }
    }

    this.updateBall(m, dt, t);
    this.sparks.update(dt);
    this.burst.update(dt);
  }
  private updateBall(m: Match, dt: number, t: number) {
    const b = m.ball;
    const visible = m.phase === "play" || m.phase === "kickoff";
    this.ball.visible = visible;
    this.shade.visible = visible;
    this.ring.visible = visible;
    this.ball.position.set(b.x, b.z + 10, b.y);
    const speed = Math.hypot(b.vx, b.vy);

    if (m.phase === "play" && speed > 0) {
      this.axis.set(b.vy / speed, 0, -b.vx / speed);
      this.ball.rotateOnWorldAxis(this.axis, (dt * speed) / 10);
    }

    this.shade.position.set(b.x - b.z * 0.16, 0.27, b.y - b.z * 0.08);
    this.shade.scale.setScalar(12 + 0.08 * b.z);
    this.shade.material.opacity = Math.max(0.36, 0.82 - b.z * 0.012);
    this.ring.scale.setScalar(1 + b.z * 0.005);
    this.wake.update(
      this.ball.position,
      t,
      !this.reduced && m.phase === "play" && speed > 105 && m.lastTouch !== null,
      m.lastTouch ?? 0,
    );
    this.ring.position.set(b.x, 0.32, b.y);
    this.landing.visible = m.sport === "volleyball" && m.lastTouch !== null && b.z > 4 && visible;

    if (this.landing.visible) {
      const spot = volleyLanding(b);
      this.landing.position.set(spot.x, 0.4, spot.y);
      this.landing.scale.setScalar(1.54 + (this.reduced ? 0 : Math.cos(7 * t) * 0.18));
      this.landing.material.color.set("#ff5914");
    }
  }

  private advance(m: Match, dt: number) {
    const age = m.phase === "goal" ? GOAL_TIME - m.phaseTime : -1;
    const replay = age >= REPLAY_START && !this.reduced;
    const progress = (age - REPLAY_START) / (REPLAY_IMPACT - REPLAY_START);
    const finale = replay && progress >= 1;
    const pace = finale ? dt * FINALE_SPEED : dt;
    this.echoes.length = 0;
    let viewing = m;

    if (finale) {
      if (this.lastPhase === "play" && this.finish) {
        this.echoes.push(this.finish);
      }

      viewing = this.tape.finale(m, pace, this.echoes);
    } else if (replay) {
      viewing = this.tape.sample(m, progress);
    }

    if (replay && !this.replaying) {
      this.clearFx();
    }

    for (const e of this.echoes) {
      this.event(e);
    }

    this.replaying = replay;
    this.update(viewing, pace, replay ? (age - REPLAY_IMPACT) * FINALE_SPEED : age);

    return { replay, progress, viewing };
  }

  draw(ctx: CanvasRenderingContext2D, m: Match, dt: number, duo: boolean) {
    const { canvas } = ctx;
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const portrait = window.matchMedia("(orientation: portrait)").matches;
    const touch = window.matchMedia("(any-pointer: coarse)").matches;
    let h = duo || aspect < 1.5 ? 432 : 360;

    if (portrait && !duo) {
      h = Math.min(828, Math.max(468, Math.round(250 / aspect / 4) * 4));
    }

    const w = Math.max(8, 8 * Math.round((h * aspect) / 8));
    const scale = 0.75;

    if (canvas.width !== w || canvas.height !== h || this.renderer.domElement.width !== w * scale) {
      canvas.width = w;
      canvas.height = h;
      this.renderer.setSize(w * scale, h * scale, false);
    }

    const { replay, progress, viewing } = this.advance(m, dt);
    ctx.clearRect(0, 0, w, h);
    const split = duo && (portrait || m.phase !== "goal");
    const width = split && !portrait ? w / 2 : w;
    const height = duo && portrait ? h / 2 : h;

    const view = (team: Team) => {
      const rig = this.views[team];

      if (!rig) {
        return;
      }

      const x = portrait ? 0 : width * team;
      const y = portrait ? height * team : 0;
      const inverted = portrait && touch && team === 1;
      rig.update(
        viewing,
        team,
        width / height,
        dt,
        this.wide,
        inverted,
        this.shake * 0.055,
        this.reduced,
        this.tracking,
        replay ? { impactY: m.ball.y, progress } : undefined,
      );
      const camera = rig.lens;
      this.sky.position.copy(camera.position);
      this.renderer.setViewport(x * scale, y * scale, width * scale, height * scale);
      this.renderer.setScissor(x * scale, y * scale, width * scale, height * scale);
      this.renderer.render(this.world, camera);
      ctx.save();
      ctx.translate(x, h - y - height);

      if (inverted) {
        ctx.translate(width, height);
        ctx.rotate(Math.PI);
      }

      if (m.phase !== "goal") {
        driverHud(ctx, m, camera, {
          dash: this.dashes[team] ?? 0,
          duo,
          h: height,
          invert: inverted,
          pickup: this.timers[team] ?? 0,
          reduced: this.reduced,
          team,
          time: this.elapsed,
          touch,
          tracking: this.tracking,
          w: width,
          wide: this.wide,
        });
      }

      if (duo && portrait) {
        matchHud(ctx, m, true, width, height, this.start, this.reduced);
      }

      ctx.restore();
    };

    view(0);

    if (split) {
      view(1);
      ctx.fillStyle = "#070927";

      if (portrait) {
        ctx.fillRect(0, height - 1, w, 2);
      } else {
        ctx.fillRect(width - 1, 0, 2, h);
      }
    }

    if (!duo || !portrait) {
      matchHud(ctx, m, duo, w, h, this.start, this.reduced);
    }
  }
}
