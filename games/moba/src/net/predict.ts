import { Reconciler } from "@vibedgames/multiplayer";

import { SIM_DT } from "../data/config.ts";
import type { Order, Unit, World } from "../sim/types.ts";
import { dashHero, issueOrder, settleBody, stepBody } from "../sim/world.ts";
import type { Intent } from "./protocol.ts";
import { emptyGuestWorld } from "./snapshot.ts";

const DEAD_ZONE = 4;
const SNAP_DISTANCE = 240;
const ADOPT_AFTER_MS = 250;
const MAX_FRAME_MS = 250;
const MAX_CATCH_UP_TICKS = 6;
const HISTORY_MS = 2000;
const STEP_MS = SIM_DT * 1000;

const sameOrder = (a: Order, b: Order) => JSON.stringify(a) === JSON.stringify(b);

const syncFromHost = (body: Unit, host: Unit) => {
  const { x, y, vx, vy, facing, order, path, pathIdx, repathAt, hero } = body;
  Object.assign(body, host);
  body.x = x;
  body.y = y;
  body.vx = vx;
  body.vy = vy;
  body.facing = facing;
  body.order = order;
  body.path = path;
  body.pathIdx = pathIdx;
  body.repathAt = repathAt;
  body.statuses = [...host.statuses];
  body.hero = host.hero && {
    ...host.hero,
    dashReadyAt: hero?.dashReadyAt ?? 0,
    dashUntil: hero?.dashUntil ?? 0,
    dashX: hero?.dashX ?? 1,
    dashY: hero?.dashY ?? 0,
  };
};

interface Pose {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: Unit["facing"];
}

const poseOf = (u: Unit) => ({ facing: u.facing, vx: u.vx, vy: u.vy, x: u.x, y: u.y });

/**
 * The guest's own hero, predicted on the host's fixed step. Every intent is
 * numbered and tagged with the step it is played before (`tick`), and the
 * host plays it the same number of its own steps later (net/input.ts), so the
 * host's copy walks each input for exactly as long as the prediction did.
 * Between steps the hero is drawn advanced by the part of the next step
 * already elapsed. While the host is silent (`frame`'s `silent`) a held
 * direction is not walked, as the host stops walking a guest it has not
 * heard from; nor is anything pressed during the silence, which the host
 * only hears afterwards.
 */
export class HeroPredictor {
  private readonly reconciler = new Reconciler({
    deadZone: DEAD_ZONE,
    historyMs: HISTORY_MS,
    snapDistance: SNAP_DISTANCE,
  });
  private readonly ctx: World = emptyGuestWorld();
  private body: Unit | null = null;
  private drawn: Pose | null = null;
  private wasAlive = false;
  private lastFrameAt: number | null = null;
  private acc = 0;
  private tick = 0;
  private seq = 0;
  private awaitSeq = 0;
  private heldBack = false;
  private silent = false;
  private readonly sentAt = new Map<number, number>();
  private readonly queued: Intent[] = [];

  /** The predicted body, for diagnostics and tests. */
  get hero() {
    return this.body;
  }

  /** The correction still being eased in (px), for diagnostics and tests. */
  get correction() {
    return this.reconciler.pending;
  }

  /** The order the prediction is running, to restate to a new host. */
  get order() {
    return this.body ? structuredClone(this.body.order) : null;
  }

  /** The hero runs on a held direction, which the host only believes while
   *  it keeps hearing from us. */
  get walking() {
    return this.body?.alive === true && this.body.order.type === "moveDir";
  }

  /** Where the prediction has the hero as of its newest step — the pose a
   *  new host takes over from — or null while it has none or it is dead. */
  get pose() {
    const { body } = this;

    return body?.alive === true ? { x: body.x, y: body.y } : null;
  }

  /** The hero as drawn this frame (prediction plus the elapsed part of the
   *  next step), or null before the first frame. */
  get drawnPose() {
    return this.drawn;
  }

  /**
   * Number an outgoing intent and queue it on the predicted body for the
   * step after the one under way — orders and dashes move it from then (the
   * step being drawn keeps what it started with, so the hero never jumps);
   * casts and Armory buys wait for the host. Returns the seq and step to send
   * with it.
   */
  input(intent: Intent) {
    this.seq += 1;
    const tick = this.tick + 1;
    const at = tick * STEP_MS;
    this.sentAt.set(this.seq, at);

    for (const [seq, sent] of this.sentAt) {
      if (at - sent <= HISTORY_MS) {
        break;
      }

      this.sentAt.delete(seq);
    }

    if (this.silent && intent.kind !== "keep" && intent.kind !== "pose") {
      this.heldBack = true;
    }

    if (intent.kind === "order" || intent.kind === "dash") {
      this.queued.push(structuredClone(intent));
    }

    return { seq: this.seq, tick };
  }

  /**
   * Advance the prediction to `now`. `host` is the host's newest copy of our
   * hero and `world` the host's newest world (the guest's replica): they
   * supply everything prediction does not own — statuses, stats, life — and
   * the units to chase and collide with. `silent`: nothing has come from the
   * host for INPUT_STARVED_MS.
   */
  frame(host: Unit | undefined, world: World | null, now: number, silent = false) {
    const elapsed = this.lastFrameAt === null ? 0 : Math.max(0, now - this.lastFrameAt);
    this.lastFrameAt = now;
    this.silent = silent;

    if (!silent) {
      this.heldBack = false;
    }

    if (!host || !world) {
      this.runTicks(elapsed, null);

      return;
    }

    if (!this.body || this.body.id !== host.id || (host.alive && !this.wasAlive)) {
      this.start(host, world);
    }

    this.wasAlive = host.alive;
    const { body, ctx } = this;

    if (!body) {
      return;
    }

    syncFromHost(body, host);
    ctx.units = world.units;
    this.runTicks(elapsed, body);
    const drawn = this.partial(body);

    const fix = this.reconciler.step(
      drawn.x,
      drawn.y,
      Math.min(elapsed, MAX_FRAME_MS),
      this.tick * STEP_MS + this.acc,
    );

    body.x += fix.x;
    body.y += fix.y;
    drawn.x += fix.x;
    drawn.y += fix.y;
    this.drawn = drawn;
  }

  /**
   * The host's copy of our hero after a tick, with the tick's ack for us —
   * [seq, ms the host has run it] — or null when this host has none yet.
   * After a host change only acks of what was sent to the new host count.
   */
  reconcile(host: Unit, ack: [number, number] | null) {
    const { body } = this;

    if (!body || body.id !== host.id || !host.alive || !body.alive) {
      return;
    }

    if (this.awaitSeq > 0 && (!ack || ack[0] < this.awaitSeq)) {
      return;
    }

    const sent = ack ? this.sentAt.get(ack[0]) : undefined;

    if (ack && sent === undefined) {
      return;
    }

    this.reconciler.reconcile(
      host.x,
      host.y,
      ack && sent !== undefined ? sent + ack[1] : undefined,
    );

    if (
      ack &&
      ack[0] === this.seq &&
      ack[1] >= ADOPT_AFTER_MS &&
      !sameOrder(host.order, body.order)
    ) {
      body.order = structuredClone(host.order);
      body.path = [];
      body.pathIdx = 0;
      body.repathAt = 0;
    }
  }

  /** Draw the prediction: write its motion onto our hero in the rendered world. */
  draw(view: World) {
    const { body, drawn } = this;
    const u = body ? view.units.get(body.id) : undefined;

    if (!body || !u || !drawn) {
      return;
    }

    u.x = drawn.x;
    u.y = drawn.y;
    u.vx = drawn.vx;
    u.vy = drawn.vy;
    u.facing = drawn.facing;
    u.order = body.order;
  }

  /** The host changed: its copy of our hero is the old host's until it plays
   *  what we send it next (our restated pose and order), so corrections wait
   *  for its ack of that. */
  hostChanged() {
    this.awaitSeq = this.seq + 1;
  }

  /** Drop the body — a new match or a new host's world; the next frame starts
   *  again from the host's copy. Input numbering and steps carry on. */
  reset() {
    this.body = null;
    this.drawn = null;
    this.awaitSeq = 0;
    this.reconciler.clear();
  }

  private moving(body: Unit) {
    return body.alive && !(this.silent && (this.heldBack || body.order.type === "moveDir"));
  }

  private runTicks(elapsed: number, body: Unit | null) {
    this.acc += elapsed;
    let ticks = 0;

    while (this.acc >= STEP_MS) {
      this.acc -= STEP_MS;
      ticks += 1;

      if (body && ticks <= MAX_CATCH_UP_TICKS && this.moving(body)) {
        stepBody(this.ctx, body, SIM_DT);
        settleBody(this.ctx, body);
      }

      this.tick += 1;
      this.ctx.now += STEP_MS;
      this.play(body);
    }
  }

  private play(body: Unit | null) {
    if (body !== null && !this.silent) {
      for (const intent of this.queued.splice(0)) {
        if (body.alive) {
          this.apply(body, intent);
        }
      }
    }

    this.ctx.fx.length = 0;
    this.ctx.groundEffects = [];
  }

  private apply(body: Unit, intent: Intent) {
    if (intent.kind === "order") {
      issueOrder(this.ctx, body, intent.order);
    } else if (intent.kind === "dash") {
      dashHero(this.ctx, body, intent.dx, intent.dy);
    }
  }

  private partial(body: Unit) {
    if (this.acc <= 0 || !this.moving(body)) {
      return poseOf(body);
    }

    const ahead = structuredClone(body);
    const { now } = this.ctx;
    this.ctx.now = now + this.acc;
    stepBody(this.ctx, ahead, this.acc / 1000);
    settleBody(this.ctx, ahead);
    this.ctx.now = now;
    this.ctx.fx.length = 0;

    return poseOf(ahead);
  }

  private start(host: Unit, world: World) {
    const body = structuredClone(host);
    body.path = [];
    body.pathIdx = 0;
    body.repathAt = 0;
    const { hero } = body;

    if (hero) {
      hero.dashUntil = 0;
      hero.dashReadyAt = this.ctx.now + Math.max(0, hero.dashReadyAt - world.now);
    }

    this.body = body;
    this.drawn = poseOf(body);
    this.awaitSeq = 0;
    this.reconciler.clear();
  }
}
