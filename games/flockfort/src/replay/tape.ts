import type { Cue, Pose } from "../net/wire.ts";
import { PROOF } from "../sim/drama.ts";
import type { Piece } from "../sim/piece.ts";
import type { Stone, Unit, World } from "../sim/world.ts";

const EVERY = 1 / 32;
const KEEP = 5;
const BEFORE = 2.7;
const AFTER = 1.1;
const LEAST = 1.2;

const undone = (feat: Cue, grab: Cue) =>
  grab.id === feat.id && feat.kind !== "hold" && feat.kind !== "last";

/** What was drawn at one instant. */
export interface Shot {
  at: number;
  poses: Map<string, Pose>;
  units: Unit[];
  pieces: Piece[];
  felled: [number, number][];
  stones: Stone[];
  howlUntil: number;
  nightUntil: number;
}

/** Something that happened, and when. */
export interface Heard {
  at: number;
  cue: Cue;
}

/** The best moment of a round, cut out and ready to show again. */
export interface Clip {
  feat: Cue;
  at: number;
  shots: Shot[];
  heard: Heard[];
}

/** Remembers the last few seconds, and keeps the stretch round the round's best feat. */
export class Tape {
  private readonly shots: Shot[] = [];
  private readonly heard: Heard[] = [];
  private best: Heard | null = null;
  private clip: Clip | null = null;
  private due = false;

  /** Write down a drawn frame. */
  note(world: World, poses: ReadonlyMap<string, Pose>, now: number) {
    const last = this.shots.at(-1);

    if (last && now - last.at < EVERY) {
      return;
    }

    this.shots.push({
      at: now,
      felled: [...world.felled],
      howlUntil: world.howlUntil,
      nightUntil: world.nightUntil,
      pieces: Tape.pieces(world, last),
      poses: new Map([...poses].map(([id, pose]) => [id, { ...pose }])),
      stones: [...world.stones.values()].map((s) => ({ ...s })),
      units: [...world.units.values()].map((u) => ({
        ...u,
        hop: u.hop ? { ...u.hop } : null,
        ranks: [...u.ranks],
        ready: [...u.ready],
      })),
    });

    if (this.best && this.due && now > this.best.at + AFTER) {
      this.cut();
    }

    while ((this.shots[0]?.at ?? now) < now - KEEP) {
      this.shots.shift();
    }

    while ((this.heard[0]?.at ?? now) < now - KEEP) {
      this.heard.shift();
    }
  }

  /** Write down something that happened. A feat better than the best so far takes its place. */
  hear(cue: Cue, now: number) {
    const at = cue.type === "feat" && cue.kind === "dodge" ? now - PROOF : now;
    this.heard.push({ at, cue });

    if (cue.type === "catch" && this.due && this.best && undone(this.best.cue, cue)) {
      this.best = this.clip && { at: this.clip.at, cue: this.clip.feat };
      this.due = false;
    }

    if (cue.type === "feat" && cue.n > 0 && cue.n >= (this.best?.cue.n ?? 0)) {
      if (this.due) {
        this.cut();
      }

      this.best = { at, cue };
      this.due = true;
    }
  }

  /** The best moment, or nothing if this screen wasn't there to see it. */
  finish() {
    if (this.due) {
      this.cut();
    }

    return this.clip;
  }

  private cut() {
    this.due = false;
    const { best } = this;

    if (!best) {
      return;
    }

    const within = ({ at }: { at: number }) => at >= best.at - BEFORE && at <= best.at + AFTER;
    const shots = this.shots.filter(within);
    const lead = best.at - (shots[0]?.at ?? best.at);
    const gap = shots.some((s, i) => s.at - (shots[i - 1]?.at ?? s.at) > 0.5);

    if (lead >= LEAST && !gap) {
      this.clip = {
        at: best.at,
        feat: best.cue,
        heard: this.heard.filter(within).toSorted((a, b) => a.at - b.at),
        shots,
      };
    }
  }

  private static pieces(world: World, last: Shot | undefined) {
    const now = [...world.pieces.values()];

    const same =
      last?.pieces.length === now.length &&
      now.every((p, i) => {
        const was = last.pieces[i];

        return was?.id === p.id && was.hp === p.hp && was.tier === p.tier && was.top === p.top;
      });

    return same ? last.pieces : now.map((p) => ({ ...p, stamps: [...p.stamps] }));
  }
}
