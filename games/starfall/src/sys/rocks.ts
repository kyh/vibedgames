import { FixedRate } from "@vibedgames/multiplayer";
import { sfx } from "../audio/sfx.ts";
import type { PeerRoster } from "../net/peer-roster.ts";
import { asWireRecord, wireNum, wireStr } from "../net/wire-read.ts";
import type { WireRecord, WireValue } from "../net/wire-read.ts";
import type { FxPool } from "../render/fx-pool.ts";
import type { TraumaCamera } from "../render/trauma-camera.ts";
import { now as simNow } from "../shared/clock.ts";
import { addNoise } from "../shared/noise.ts";
import { ROUND_LENGTH_S, roundIdx, roundRelT } from "../shared/constants.ts";
import type { SharedState, Vec } from "../shared/constants.ts";
import { CUT_POWER_MAX, CUT_RADIUS_MAX, Terrain, nodeSpot, roundSeed } from "../shared/terrain.ts";
import type { CutResult, LooseOre } from "../shared/terrain.ts";
import { DIG_WIDTH_MAX, digOf } from "../shared/upgrades.ts";
import type { Link } from "../state/link.ts";
import type { Pilot } from "../state/pilot.ts";
import type { Cargo } from "./cargo.ts";
import { reachNow } from "./perks.ts";
import { WIDEST_BITE } from "./rock-bite.ts";

export const CUT_EVENT = "cut";

/** Shared key: every worn chunk of the round's rock, as text by chunk key, and
 *  under `n` the round it is of. */
export const ROCKS_KEY = "tr";

const CUT_NET_HZ = 12;
const MAX_CUTS = 96;
const QUEUE_CAP = 240;
const CLAIM_PREFIX = "o:";

const CLAIM_TTL_MS = 25_000;
const PENDING_MS = 5000;
const SAVE_HZ = 2;
const SAVE_PER_SHARE = 4;
const SAVE_QUIET_MS = 1500;
const SAVE_LATEST_MS = 20_000;

const ROUND_FIELD = "n";
const CLOCK_SLIP_S = 5;

const HOLD_MAX_MS = 1500;
const MAX_UNSENT = 1500;

const DIG_AREA_PER_SEC = 180_000;
const DIG_AREA_BURST = 3_000_000;

const GLOW_R = 1100;
const HOT_MS = 420;
const MAX_HOT = 40;
const SLIVER_R = 10;
const SPARK_TINT = 0xff_c4_84;

/** A cut still glowing. */
export interface HotCut {
  x: number;
  y: number;
  r: number;
  at: number;
}

interface Batch {
  t: number;
  cuts: number[];
  seq: number;
  round: number;
}

interface DigBudget {
  left: number;
  at: number;
}

export interface RocksDeps {
  world: SharedState;
  link: Link;
  roster: PeerRoster;
  pilot: Pilot;
  fx: FxPool;
  cargo: Cargo;
  trauma: TraumaCamera;
}

const intList = (v: WireValue | undefined, cap: number) => {
  const out: number[] = [];

  if (Array.isArray(v)) {
    for (const raw of v.slice(0, cap)) {
      out.push(Math.round(wireNum(raw) ?? 0));
    }
  }

  return out;
};

const readBatch = (payload: WireValue) => {
  const rec = asWireRecord(payload);
  const t = wireNum(rec?.t);

  if (!rec || t === null) {
    return null;
  }

  return {
    cuts: intList(rec.c, MAX_CUTS * 4),
    round: wireNum(rec[ROUND_FIELD]) ?? 0,
    seq: 0,
    t,
  } satisfies Batch;
};

/**
 * The room's rock and the ore in it, a new map every round. Whoever cuts, cuts its own copy on the
 * spot and tells the others: wear only grows, so cuts land in any order and
 * every copy ends the same (shared/terrain.ts). Each receiver plays them at
 * the moment it draws that player, like shots. The host also writes worn
 * chunks into the room, for whoever joins late or missed some. A save only
 * holds cuts that arrived here before it did, so it waits until those have
 * played: merged first, a queued cut it already holds would wear rock twice.
 * Each sender but the host digs on a budget, several times what the heaviest
 * weapons use, so a tampered client cannot wipe the map for the room.
 */
export class Rocks {
  readonly terrain = new Terrain();

  hot: HotCut[] = [];

  /** The round this rock is of. Everything that turns with a round goes by
   *  this, so nothing of the new one meets the old map. */
  round = 0;

  private builtSeed = -1;

  private cuts: number[] = [];

  private readonly sendRate = new FixedRate(CUT_NET_HZ);

  private readonly saveRate = new FixedRate(SAVE_HZ);

  private readonly inbox = new Map<string, Batch[]>();

  private readonly pending = new Map<number, { at: number; kind: number | null }>();

  private readonly merged = new Map<string, WireValue>();

  private mergedRef: WireValue | undefined;

  private readonly budgets = new Map<string, DigBudget>();

  private lastSeq = 0;

  private held: { ref: WireValue; behind: number; since: number } | null = null;

  private hosting = false;

  private chipAt = 0;

  private breakAt = 0;

  private readonly world: SharedState;

  private readonly link: Link;

  private readonly roster: PeerRoster;

  private readonly pilot: Pilot;

  private readonly fx: FxPool;

  private readonly cargo: Cargo;

  private readonly trauma: TraumaCamera;

  constructor(deps: RocksDeps) {
    this.world = deps.world;
    this.link = deps.link;
    this.roster = deps.roster;
    this.pilot = deps.pilot;
    this.fx = deps.fx;
    this.cargo = deps.cargo;
    this.trauma = deps.trauma;
  }

  /** A run rebuilt from nothing: the next frame builds its rock anew. */
  restart() {
    this.builtSeed = -1;
  }

  /** When the round began, on the sim clock. */
  get roundStart() {
    return this.world.arenaEpoch + this.round * ROUND_LENGTH_S * 1000;
  }

  private roundAt(now: number) {
    const t = Math.max(0, (now - this.world.arenaEpoch) / 1000);
    const idx = roundIdx(t);
    const slipped = idx === this.round - 1 && roundRelT(t) > ROUND_LENGTH_S - CLOCK_SLIP_S;

    return this.terrain.seed === 0 || slipped ? this.round : idx;
  }

  /** Build the round's rock once the room's seed is known, then catch up on
   *  what the room has worn away. Runs before anything reads the rock. True on
   *  the frame a new round replaced the map. A guest's clock can slip back a
   *  little just past the turn, and that does not turn the map back. */
  sync(now: number) {
    const seed = this.world.rockSeed;

    if (seed === null) {
      return false;
    }

    const fresh = seed !== this.builtSeed;
    let turned = false;

    if (fresh) {
      this.builtSeed = seed;
      this.round = seed === 0 ? 0 : roundIdx((now - this.world.arenaEpoch) / 1000);
      this.inbox.clear();
      this.rebuild(seed);
    } else {
      const round = this.roundAt(now);
      turned = round !== this.round;

      if (turned) {
        this.round = round;
        this.rebuild(seed);
      }
    }

    this.playInbox(now);
    this.mergeRoom(now);

    return turned;
  }

  private rebuild(seed: number) {
    this.merged.clear();
    this.mergedRef = undefined;
    this.held = null;
    this.hot = [];
    this.cuts = [];
    this.pending.clear();

    if (seed === 0) {
      this.terrain.empty();
    } else {
      this.terrain.build(roundSeed(seed, this.round));
    }
  }

  private mergeRoom(now: number) {
    const raw = this.link.offline ? undefined : this.link.sharedState?.[ROCKS_KEY];

    if (raw === undefined || raw === this.mergedRef) {
      return;
    }

    const room = asWireRecord(raw) ?? {};

    if (room[ROUND_FIELD] !== this.round) {
      return;
    }

    const perfNow = performance.now();

    if (this.held?.ref !== raw) {
      this.held = { behind: this.lastSeq, ref: raw, since: this.held?.since ?? perfNow };
    }

    const { behind, since } = this.held;

    if (perfNow - since < HOLD_MAX_MS && this.owed(behind)) {
      return;
    }

    this.held = null;
    this.mergedRef = raw;

    for (const [key, text] of Object.entries(room)) {
      if (key !== ROUND_FIELD && this.merged.get(key) !== text) {
        this.merged.set(key, text);

        this.terrain.mergeChunk(Number(key), wireStr(text) ?? "", now);
      }
    }
  }

  private owed(seq: number) {
    for (const queue of this.inbox.values()) {
      if ((queue[0]?.seq ?? Infinity) <= seq) {
        return true;
      }
    }

    return false;
  }

  private allow(from: string, cuts: number[]) {
    if (from === this.link.hostId) {
      return cuts;
    }

    const now = performance.now();
    const budget = this.budgets.get(from) ?? { at: now, left: DIG_AREA_BURST };
    const refill = ((now - budget.at) / 1000) * DIG_AREA_PER_SEC;
    budget.left = Math.min(DIG_AREA_BURST, budget.left + refill);
    budget.at = now;
    this.budgets.set(from, budget);
    const out: number[] = [];

    for (let i = 0; i + 3 < cuts.length; i += 4) {
      const r = Math.min(WIDEST_BITE * DIG_WIDTH_MAX, Math.max(1, cuts[i + 2] ?? 0));

      if (r * r > budget.left) {
        break;
      }

      budget.left -= r * r;
      out.push(cuts[i] ?? 0, cuts[i + 1] ?? 0, r, cuts[i + 3] ?? 0);
    }

    return out;
  }

  /** Another player's cuts (socket listener): queued for the frame that
   *  draws the moment they were made. */
  receive(from: string, payload: WireValue) {
    const batch = readBatch(payload);

    if (!batch || from === this.link.myId) {
      return;
    }

    batch.cuts = this.allow(from, batch.cuts);
    this.lastSeq += 1;
    batch.seq = this.lastSeq;
    const queue = this.inbox.get(from);

    if (!queue) {
      this.inbox.set(from, [batch]);
    } else if (queue.length < QUEUE_CAP) {
      queue.push(batch);
    }
  }

  private playInbox(now: number) {
    const perfNow = performance.now();

    for (const [from, queue] of this.inbox) {
      const at = this.roster.renderTime(from, perfNow) ?? Infinity;

      const wait = queue.findIndex((b) => b.t > at || b.round > this.round);

      for (const batch of queue.splice(0, wait === -1 ? queue.length : wait)) {
        if (batch.round === this.round) {
          this.playBatch(batch, now);
        }
      }

      if (queue.length === 0) {
        this.inbox.delete(from);
      }
    }
  }

  private playBatch(batch: Batch, now: number) {
    const { cuts } = batch;

    for (let i = 0; i + 3 < cuts.length; i += 4) {
      const x = cuts[i] ?? 0;
      const y = cuts[i + 1] ?? 0;
      const r = Math.min(CUT_RADIUS_MAX, cuts[i + 2] ?? 0);
      const got = this.terrain.cut(x, y, r, Math.min(CUT_POWER_MAX, cuts[i + 3] ?? 0), now);

      if (got.removed > 0) {
        this.chips(x, y, r, got, now, false);
      }
    }
  }

  /** Cut the rock here and for everyone. My own cuts are as wide and hard as
   *  my ship digs. */
  cut(x: number, y: number, wide: number, hard: number, now: number, mine = true) {
    if (wide <= 0 || hard <= 0 || this.terrain.seed === 0) {
      return 0;
    }

    const dig = digOf(this.pilot.skills);
    const radius = mine ? wide * dig.width : wide;
    const power = mine ? hard * dig.power : hard;

    const got = this.wear(x, y, radius, power, now);

    if (mine) {
      addNoise(this.pilot.noise, got.removed, now);
    }

    if (got.broke.length > 0) {
      for (const idx of this.terrain.slivers(x, y, radius)) {
        const at = nodeSpot(idx);
        got.broke.push(...this.wear(at.x, at.y, SLIVER_R, CUT_POWER_MAX, now).broke);
      }
    }

    if (got.removed > 0) {
      this.chips(x, y, radius, got, now, mine);
    }

    return got.removed;
  }

  private wear(x: number, y: number, radius: number, power: number, now: number) {
    const op = [Math.round(x), Math.round(y), Math.round(radius), Math.round(power)] as const;
    const got = this.terrain.cut(...op, now);

    if (got.worn && !this.link.offline) {
      this.cuts.push(...op);

      if (this.cuts.length > MAX_UNSENT * 4) {
        this.cuts.splice(0, 4);
      }
    }

    return got;
  }

  private chips(x: number, y: number, r: number, got: CutResult, now: number, mine: boolean) {
    if (mine || this.near(x, y, GLOW_R)) {
      this.hot.push({ at: now, r: r + 14, x, y });
    }

    if (this.hot.length > MAX_HOT) {
      this.hot.shift();
    }

    const out = this.terrain.normal(x, y);
    const aim = out ? (Math.atan2(out.y, out.x) * 180) / Math.PI : 0;
    const spread = out ? 65 : 180;
    this.fx.sparks(x, y, Math.min(mine ? 7 : 3, 2 + Math.round(got.removed / 40)), SPARK_TINT, {
      angleMax: aim + spread,
      angleMin: aim - spread,
      lifeMax: 300,
      lifeMin: 120,
      scale: 0.5,
      speedMax: 320,
      speedMin: 90,
    });
    this.fx.rock.hit({
      broke: got.broke.map((idx) => nodeSpot(idx)),
      out,
      radius: r,
      solid: (px, py) => this.terrain.solidAt(px, py),
      x,
      y,
    });
    const broken = got.broke.length;

    if (mine && broken > 0) {
      this.trauma.add(Math.min(0.12, broken * 0.012));
    }

    if (broken > 2 && now - this.breakAt > 90 && this.near(x, y, 800)) {
      this.breakAt = now;
      sfx.play("rock_break", {
        gain: (mine ? 0.7 : 0.35) * Math.min(1, 0.45 + broken / 24),
        rate: (broken > 14 ? 0.7 : 1) * (0.88 + Math.random() * 0.24),
      });
    } else if (now - this.chipAt > 45 && this.near(x, y, 700)) {
      this.chipAt = now;
      sfx.play("rock_chip", {
        gain: (mine ? 0.55 : 0.25) * Math.min(1, 0.5 + got.removed / 260),
        rate: (r > 60 ? 0.65 : 1) * (0.85 + Math.random() * 0.3),
      });
    }
  }

  private near(x: number, y: number, r: number) {
    return Math.hypot(x - this.pilot.shipX, y - this.pilot.shipY) <= r;
  }

  /** Scoop loose ore in reach. Two ships can want one piece, so each is
   *  claimed; it flies to the hull at once and pays when the claim is mine. */
  scoop(now: number) {
    this.hot = this.hot.filter((h) => now - h.at < HOT_MS);

    for (const [idx, p] of this.pending) {
      if (now - p.at > PENDING_MS) {
        this.pending.delete(idx);
      }
    }

    const { pilot } = this;

    if (!pilot.alive || !pilot.spawned || !this.link.canClaim) {
      return;
    }

    const r = reachNow(pilot);

    for (const piece of this.terrain.looseNear(pilot.shipX, pilot.shipY, r)) {
      const far = Math.hypot(piece.x - pilot.shipX, piece.y - pilot.shipY);

      if (far <= r && now - piece.bornAt > 160 && !this.pending.has(piece.idx)) {
        this.grab(piece, now);
      }
    }
  }

  private grab(piece: LooseOre, now: number) {
    const key = this.claimKey(piece.idx);

    if (this.link.claimed(key)) {
      return;
    }

    const kind = this.cargo.dig(piece.x, piece.y, piece.kind, now);
    this.pending.set(piece.idx, { at: now, kind });
    this.link.claim(key, CLAIM_TTL_MS);
  }

  /** The key a piece of loose ore is claimed by. */
  claimKey(idx: number) {
    return `${CLAIM_PREFIX}${this.round}:${idx}`;
  }

  /** Claim a piece for a ship this client flies that is not mine: my hold
   *  never sees it. False when someone has it already. */
  grabFor(idx: number, now: number) {
    const key = this.claimKey(idx);

    if (this.pending.has(idx) || this.link.claimed(key)) {
      return false;
    }

    this.pending.set(idx, { at: now, kind: null });
    this.link.claim(key, CLAIM_TTL_MS);

    return true;
  }

  /** Mine and on its way in: no longer drawn where it lay. */
  grabbed(idx: number) {
    return this.pending.has(idx);
  }

  /** A claim's answer. Everyone hears a grant, so a scooped piece leaves
   *  every copy at once, whoever got it. */
  onClaim(key: string, owner: string | null) {
    if (owner === null || !key.startsWith(CLAIM_PREFIX)) {
      return;
    }

    const [round, idx] = key.slice(CLAIM_PREFIX.length).split(":").map(Number);

    if (round !== this.round || idx === undefined) {
      return;
    }

    const now = simNow();
    const pending = this.pending.get(idx);
    this.pending.delete(idx);
    this.terrain.take(idx, now);

    const kind = pending?.kind ?? null;

    if (kind !== null && owner === this.link.myId) {
      this.cargo.dug(kind, now);
    }
  }

  /** Once per frame: my cuts to the room, and as host the worn chunks. */
  share(elapsedMs: number, now: number) {
    const due = this.sendRate.due(elapsedMs);

    if (this.link.offline) {
      return;
    }

    if (due) {
      this.sendCuts();
    }

    this.save(elapsedMs, now);
  }

  private sendCuts() {
    if (this.cuts.length > 0 && this.link.connected) {
      const t = Math.round(this.link.serverNow());

      for (let i = 0; i < this.cuts.length; i += MAX_CUTS * 4) {
        this.link.broadcast(CUT_EVENT, {
          c: this.cuts.slice(i, i + MAX_CUTS * 4),
          [ROUND_FIELD]: this.round,
          t,
        });
      }

      this.cuts = [];
    }
  }

  private save(elapsedMs: number, now: number) {
    if (!this.link.amHost || !this.link.hostSnapshotReady) {
      this.hosting = false;

      return;
    }

    const { terrain } = this;

    if (!this.hosting) {
      this.hosting = true;

      for (const key of terrain.cutChunks()) {
        terrain.unsaved.set(key, { cutAt: now, since: now });
      }
    }

    if (!this.saveRate.due(elapsedMs)) {
      return;
    }

    this.sendCuts();

    if (this.cuts.length > 0) {
      return;
    }

    const saved = asWireRecord(this.link.sharedState?.[ROCKS_KEY]) ?? {};
    const room = saved[ROUND_FIELD] === this.round ? saved : {};
    const fresh: WireRecord = {};
    let count = 0;

    for (const [key, u] of terrain.unsaved) {
      if (now - u.cutAt < SAVE_QUIET_MS && now - u.since < SAVE_LATEST_MS) {
        continue;
      }

      terrain.unsaved.delete(key);
      const text = terrain.encodeChunk(key);

      if (text !== "" && room[key] !== text) {
        fresh[key] = text;
        this.merged.set(String(key), text);
        count += 1;
      }

      if (count >= SAVE_PER_SHARE) {
        break;
      }
    }

    if (count > 0) {
      this.link.patchShared({
        [ROCKS_KEY]: { ...room, ...fresh, [ROUND_FIELD]: this.round },
      });
    }
  }

  /** Open ground for a body of radius `r` in the ring around `anchor`, or
   *  null when `tries` rolls all land in rock. */
  openRing(anchor: Vec, minR: number, maxR: number, r: number, roll: () => number, tries = 24) {
    const { playH, playW } = this.world;

    for (let i = 0; i < tries; i += 1) {
      const a = roll() * Math.PI * 2;
      const d = minR + roll() * (maxR - minR);
      const x = anchor.x + Math.cos(a) * d;
      const y = anchor.y + Math.sin(a) * d;
      const inside = x > r + 40 && y > r + 40 && x < playW - r - 40 && y < playH - r - 40;

      if (inside && this.terrain.openAround(x, y, r)) {
        return { x, y } satisfies Vec;
      }
    }

    return null;
  }
}
