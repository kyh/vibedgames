import { latchInput } from "./wire.ts";
import { obstruction, resolveCover } from "./arena.ts";
import { spellsFor } from "./heroes.ts";
import { Reconciler } from "@vibedgames/multiplayer";
import type { Fighter, Game, Input } from "./sim.ts";
import { at, predictMotion } from "./sim.ts";

const dt = 1 / 60;
const tickMs = 1000 * dt;

export class GuestMotion {
  private readonly correction = new Reconciler({
    deadZone: 0.035,
    snapDistance: 2.2,
    smoothingMs: 85,
    historyMs: 1500,
  });
  private body: Fighter | undefined;
  private previous: Fighter | undefined;
  private elapsed = 0;
  private lastEvent = 0;
  private pending: Input | undefined;
  private readonly history: { t: number; input: Input }[] = [];

  get playback() {
    return this.previous && { previous: this.previous, fraction: this.elapsed / dt };
  }

  clear() {
    this.correction.clear();
    this.body = undefined;
    this.previous = undefined;
    this.pending = undefined;
    this.elapsed = 0;
    this.lastEvent = 0;
    this.history.length = 0;
  }

  receive(world: Game, seat: number, ack: number | null | undefined) {
    const player = at(world.p, seat);

    if (world.phase !== "fight" || player.h <= 0) {
      this.clear();

      return;
    }

    const current = this.body;

    if (!current || current.kit !== player.kit) {
      this.clear();
      this.body = { ...player, cd: [...player.cd] };
      this.lastEvent = world.id;

      return;
    }

    if (ack === null || ack === undefined) {
      return;
    }

    const replay = { ...player, cd: [...player.cd] };

    for (const sample of this.history) {
      if (sample.t > ack + tickMs / 2) {
        predictMotion(replay, sample.input, dt, world.coverHp);
      }
    }

    const blink =
      spellsFor(player.kit)[1].kind === "blink" &&
      (at(replay.cd, 1) > at(player.cd, 1) ||
        replay.escapeCd > player.escapeCd ||
        world.events.some((e) => e.id > this.lastEvent && e.i === seat && e.k === "blinkIn"));

    this.lastEvent = world.id;

    if (blink || obstruction(current, replay, world.coverHp, 0.449) > -1) {
      this.correction.clear();
      this.previous = undefined;
      resolveCover(replay, world.coverHp);
      this.body = replay;

      return;
    }

    this.correction.reconcile(player.x, player.z, ack);
    this.body = { ...replay, x: current.x, z: current.z };
  }

  advance(world: Game, seat: number, input: Input, elapsed: number, now: number) {
    const { body } = this;

    if (!body || world.phase !== "fight") {
      return world;
    }

    this.elapsed += elapsed;

    let sample = latchInput(this.pending, input);
    this.pending = this.elapsed < dt ? sample : undefined;

    while (this.elapsed >= dt) {
      this.elapsed -= dt;
      const t = now - this.elapsed * 1000;
      this.history.push({ t, input: sample });

      if (this.history.length > 90) {
        this.history.shift();
      }

      this.previous = { ...body };
      predictMotion(body, sample, dt, world.coverHp);

      if (
        spellsFor(body.kit)[1].kind === "blink" &&
        (at(body.cd, 1) > at(this.previous.cd, 1) || body.escapeCd > this.previous.escapeCd)
      ) {
        this.previous = undefined;
      }

      sample =
        input.dashTap === true || input.jump === true
          ? { ...input, dashTap: false, jump: false }
          : input;

      const offset = this.correction.step(body.x, body.z, tickMs, t);
      body.x += offset.x;
      body.z += offset.y;

      if (obstruction(body, body, world.coverHp, 0.45) > -1) {
        resolveCover(body, world.coverHp);
        this.correction.clear();
      }
    }

    const players = [...world.p];
    const { x, z, dx, dz, fx, fz, dash, air, jumpCd, escapeCd, recovery } = body;
    players[seat] = {
      ...at(world.p, seat),
      x,
      z,
      dx,
      dz,
      fx,
      fz,
      dash,
      burn: body.burn,
      burnOwner: body.burnOwner,
      burnTick: body.burnTick,
      chill: body.chill,
      shock: body.shock,
      air,
      airStart: body.airStart,
      doubleJumped: body.doubleJumped,
      jumpHeld: body.jumpHeld,
      jumpCd,
      escapeCd,
      recovery,
    };

    return { ...world, p: players };
  }
}
