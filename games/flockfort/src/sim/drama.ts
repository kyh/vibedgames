import { RAGE_TIME } from "../shared/constants.ts";
import { isPup } from "./world.ts";
import type { Unit, World, WorldEvent } from "./world.ts";

/** A moment worth shouting about, and worth showing again if nothing beats it. */
export type Feat = "dodge" | "save" | "alone" | "lone" | "hold" | "last";

export const FEATS: readonly Feat[] = ["dodge", "save", "alone", "lone", "hold", "last"];

type Miss = Extract<WorldEvent, { type: "miss" }>;

type Moment = Extract<WorldEvent, { type: "feat" }>;

type Rescue = Extract<WorldEvent, { type: "rescue" }>;

const HAIR = 1.2;

/** A dodge counts once the sheep is still free this long after it. */
export const PROOF = 0.45;
const STREAK = 6;
const REST = 5;
const NIGH = 6;
const CHAIN = 2.5;
const LONE_REST = 12;

/** Watches a round for close calls and scores them. The highest score is the play of the round. */
export class Drama {
  private readonly dodges = new Map<string, { at: number; told: number; run: number }>();
  private readonly saves = new Map<string, { at: number; run: number }>();
  private pending: { at: number; moment: Moment }[] = [];
  private free = 0;
  private loneAt = -LONE_REST;
  private begun = false;
  private done = false;

  /** Read what just happened and add the feats to it. Call before the events are drained. */
  watch(world: World, now: number) {
    this.done ||= !this.begun && world.win !== null;

    if (this.done) {
      return;
    }

    this.begun = true;
    const feats: (Moment | null)[] = [];
    const flock = [...world.units.values()].filter((u) => u.team === "sheep");
    const free = flock.filter((u) => !u.puff);
    const heat = world.raging(now) ? 12 : 0;

    for (const e of world.events) {
      if (e.type === "miss") {
        const moment = this.dodge(world, e, now, heat);
        this.pending.push(...(moment ? [{ at: now, moment }] : []));
      } else if (e.type === "rescue") {
        feats.push(this.save(world, e, now, heat));
      }
    }

    feats.push(...this.proven(world, now));
    const [left] = free;

    if (left && free.length === 1 && this.free > 1 && world.win === null) {
      feats.push(this.lone(left, now));
    }

    if (world.win !== null) {
      this.done = true;
      feats.push(Drama.finish(world, free, now));
    }

    this.free = free.length;
    world.events.push(...feats.filter((f) => f !== null));
  }

  private proven(world: World, now: number) {
    const due = this.pending.filter(({ moment }) => world.units.get(moment.id)?.puff === false);
    this.pending = due.filter((p) => now - p.at < PROOF);

    return due.flatMap((p) => (now - p.at < PROOF ? [] : [p.moment]));
  }

  private dodge(world: World, miss: Miss, now: number, heat: number) {
    const prey = world.units.get(miss.prey);

    if (!prey || prey.puff || prey.graceUntil > now || miss.gap > HAIR) {
      return null;
    }

    const last = this.dodges.get(prey.id) ?? { at: -STREAK, run: 0, told: -REST };
    const run = now - last.at < STREAK ? last.run + 1 : 0;
    const tells = now - last.told > REST;
    this.dodges.set(prey.id, { at: now, run, told: tells ? now : last.told });

    if (!tells) {
      return null;
    }

    const score =
      20 +
      10 * (1 - Math.max(0, miss.gap) / HAIR) +
      (prey.hop ? 8 : 0) +
      (world.few ? 12 : 0) +
      Math.min(2, run) * 7 +
      heat;

    return {
      by: miss.id,
      feat: "dodge",
      id: prey.id,
      score,
      type: "feat",
      x: prey.x,
      y: prey.y,
    } satisfies Moment;
  }

  private save(world: World, rescue: Rescue, now: number, heat: number) {
    const hero = world.units.get(rescue.by);

    if (!hero) {
      return null;
    }

    const last = this.saves.get(hero.id);
    const run = last && now - last.at < CHAIN ? last.run + 1 : 0;
    this.saves.set(hero.id, { at: now, run });
    const foe = Drama.nearestWolf(world, hero);
    const alone = this.free === 1 && run === 0;

    if (foe > NIGH && !alone) {
      return null;
    }

    const near = foe > NIGH ? 12 : 34 + (NIGH - foe) * 4 + (alone ? 30 : 0);

    return {
      by: rescue.id,
      feat: alone ? "alone" : "save",
      id: hero.id,
      score: near + Math.min(3, run) * 10 + heat,
      type: "feat",
      x: hero.x,
      y: hero.y,
    } satisfies Moment;
  }

  private lone(left: Unit, now: number) {
    if (now - this.loneAt < LONE_REST) {
      return null;
    }

    this.loneAt = now;

    return {
      by: "",
      feat: "lone",
      id: left.id,
      score: 0,
      type: "feat",
      x: left.x,
      y: left.y,
    } satisfies Moment;
  }

  private static finish(world: World, free: Unit[], now: number) {
    const [left] = free;

    if (world.win === "sheep") {
      const score = left && Drama.nearestWolf(world, left) < 8 ? 110 : 22;

      return left && free.length === 1
        ? ({
            by: "",
            feat: "hold",
            id: left.id,
            score,
            type: "feat",
            x: left.x,
            y: left.y,
          } satisfies Moment)
        : null;
    }

    const grab = world.events.findLast((e) => e.type === "catch");
    const spare = world.endAt - now;
    const score = 28 + (spare < RAGE_TIME ? 55 : 0) + (spare < 8 ? 15 : 0);

    return grab
      ? ({
          by: grab.id,
          feat: "last",
          id: grab.by,
          score,
          type: "feat",
          x: grab.x,
          y: grab.y,
        } satisfies Moment)
      : null;
  }

  private static nearestWolf(world: World, from: Unit) {
    let least = Infinity;

    for (const u of world.units.values()) {
      if (u.team === "wolf" && !isPup(u)) {
        least = Math.min(least, Math.hypot(u.x - from.x, u.y - from.y));
      }
    }

    return least;
  }
}
