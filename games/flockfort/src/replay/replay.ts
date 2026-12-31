import { lerpPose } from "../net/pose.ts";
import type { Cue, Pose } from "../net/wire.ts";
import type { Piece } from "../sim/piece.ts";
import { World, isPup } from "../sim/world.ts";
import type { Unit } from "../sim/world.ts";
import type { Clip, Shot } from "./tape.ts";

const STEP = 1.6;
const SLOW = 0.28;

const UNIT_TIMES = [
  "biteAt",
  "buildAt",
  "cloakUntil",
  "dazedUntil",
  "graceUntil",
  "hasteUntil",
  "markedUntil",
  "rallyUntil",
  "shoveAt",
  "skillAt",
  "slowUntil",
  "tunnelAt",
  "until",
] as const;

const foeOf = ({ at, feat, shots }: Clip) => {
  if (feat.kind === "dodge" || feat.kind === "last") {
    return feat.by;
  }

  const shot = shots.findLast((s) => s.at <= at) ?? shots[0];
  const hero = shot?.poses.get(feat.id);
  const pack = shot?.units.filter((u) => u.team === "wolf" && !isPup(u)) ?? [];

  const far = ({ id }: Unit) => {
    const pose = shot?.poses.get(id);

    return hero && pose ? Math.hypot(pose.x - hero.x, pose.y - hero.y) : Infinity;
  };

  return pack.toSorted((a, b) => far(a) - far(b))[0]?.id ?? "";
};

/** Plays a clip in a world of its own, slowing down as the moment comes. */
export class Replay {
  readonly world: World;
  readonly feat: Cue;
  /** The other one in the picture: the wolf it was close to, or the sheep it caught. */
  readonly foe: string;
  private readonly clip: Clip;
  private readonly by: number;
  private readonly start: number;
  private readonly end: number;
  private at: number;
  private shot = -1;
  private next = 0;
  private laid: Piece[] | null = null;

  /** `now` is the clock the picture is drawn on. The clip runs on from there. */
  constructor(clip: Clip, seen: World, now: number) {
    this.clip = clip;
    this.feat = clip.feat;
    this.foe = foeOf(clip);
    this.start = clip.shots[0]?.at ?? clip.at;
    this.end = clip.shots.at(-1)?.at ?? clip.at;
    this.at = this.start;
    this.by = now - this.start;
    this.world = new World(seen.seed, seen.go + this.by, seen.field);
  }

  get over() {
    return this.at >= this.end;
  }

  /** How close the moment is, from 0 to 1. */
  get peak() {
    const off = this.at - this.clip.at;
    const k = Math.min(1, Math.max(0, 1 - (off < 0 ? -off / 0.75 : off / 0.6)));

    return k * k * (3 - 2 * k);
  }

  /** How far the camera has pushed in, from 0 to 1. It stays in once the moment has passed. */
  get push() {
    return this.at > this.clip.at ? Math.max(this.peak, 0.75) : this.peak;
  }

  /** Run on by a real `dt`: what to draw, and what is heard on the way. */
  step(dt: number) {
    const pace = 1 + (SLOW - 1) * Math.min(1, this.peak * 1.8);
    const by = Math.min(dt * pace, this.end - this.at);
    this.at += by;
    const { heard, shots } = this.clip;

    while (this.shot < shots.length - 2 && (shots[this.shot + 1]?.at ?? Infinity) <= this.at) {
      this.shot += 1;
    }

    const shot = shots[Math.max(0, this.shot)];
    const after = shots[Math.max(0, this.shot) + 1];
    const poses = new Map<string, Pose>();

    if (shot) {
      this.set(shot);
      const k = after ? Math.min(1, (this.at - shot.at) / Math.max(0.001, after.at - shot.at)) : 0;

      for (const [id, pose] of shot.poses) {
        const to = after?.poses.get(id);
        const near = to && Math.hypot(to.x - pose.x, to.y - pose.y) < STEP;
        poses.set(id, near === true ? lerpPose(pose, to, k) : pose);
      }
    }

    const cues: Cue[] = [];

    for (let due = heard[this.next]; due && due.at <= this.at; due = heard[this.next]) {
      cues.push(this.shift(due.cue));
      this.next += 1;
    }

    return { cues, dt: by, now: this.at + this.by, poses };
  }

  private shift(cue: Cue) {
    return cue.type === "boulder" || cue.type === "daze" ? { ...cue, n: cue.n + this.by } : cue;
  }

  private set(shot: Shot) {
    const { by, world } = this;
    world.units.clear();

    for (const was of shot.units) {
      const unit = { ...was, ready: was.ready.map((t) => t + by) };

      for (const key of UNIT_TIMES) {
        unit[key] += by;
      }

      unit.hop = was.hop && { ...was.hop, at: was.hop.at + by };
      world.units.set(unit.id, unit);
    }

    world.howlUntil = shot.howlUntil + by;
    world.nightUntil = shot.nightUntil + by;
    world.felled.clear();

    for (const [tile, due] of shot.felled) {
      world.felled.set(tile, due + by);
    }

    world.stones.clear();

    for (const s of shot.stones) {
      world.stones.set(s.id, { ...s, until: s.until + by });
    }

    this.lay(shot.pieces);
    world.count();
  }

  private lay(pieces: Piece[]) {
    if (this.laid === pieces) {
      return;
    }

    this.laid = pieces;
    const { by, world } = this;

    for (const id of world.pieces.keys()) {
      world.unsetPiece(id);
    }

    for (const p of pieces) {
      world.setPiece({
        ...p,
        crackedUntil: p.crackedUntil + by,
        hurtAt: p.hurtAt + by,
        slingAt: p.slingAt + by,
      });
    }
  }
}
