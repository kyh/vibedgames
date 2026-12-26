import { FixedRate } from "@vibedgames/multiplayer";
import { sfx } from "../audio/sfx.ts";
import type { PeerRoster } from "../net/peer-roster.ts";
import { asWireRecord, wireNum, wireStr } from "../net/wire-read.ts";
import type { WireRecord, WireValue } from "../net/wire-read.ts";
import type { FxPool } from "../render/fx-pool.ts";
import { now as simNow } from "../shared/clock.ts";
import { MAGNET_RANGE, SALVAGE_MULT } from "../shared/constants.ts";
import type { SharedState, Vec } from "../shared/constants.ts";
import {
  CUT_POWER_MAX,
  CUT_RADIUS_MAX,
  ORE_CORE,
  ORE_IRON,
  ORE_LUMEN,
  ORE_SCOOP_R,
  Terrain,
} from "../shared/terrain.ts";
import type { LooseOre } from "../shared/terrain.ts";
import type { Link } from "../state/link.ts";
import type { Pilot } from "../state/pilot.ts";
import type { Progression } from "./progression.ts";

export const CUT_EVENT = "cut";

/** Shared key: every worn chunk of the room's rock, as text by chunk key. */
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

const STALE_MS = 1200;
const MAX_UNSENT = 4000;
const GLOW_R = 1100;
const HOT_MS = 420;
const MAX_HOT = 40;
const FLIGHT_MS = 240;

interface OreSpec {
  name: string;
  tint: number;
  xp: number;
}

export const ORE_SPECS: ReadonlyMap<number, OreSpec> = new Map([
  [ORE_IRON, { name: "IRON", tint: 0xe0_a2_70, xp: 1 }],
  [ORE_LUMEN, { name: "LUMEN", tint: 0x5c_f2_d6, xp: 3 }],
  [ORE_CORE, { name: "CORE", tint: 0xc0_84_fc, xp: 8 }],
]);

/** A cut still glowing. */
export interface HotCut {
  x: number;
  y: number;
  r: number;
  at: number;
}

/** A scooped piece on its way to my hull. */
export interface OreFlight {
  x: number;
  y: number;
  kind: number;
  at: number;
}

interface Batch {
  t: number;
  cuts: number[];
}

export interface RocksDeps {
  world: SharedState;
  link: Link;
  roster: PeerRoster;
  pilot: Pilot;
  fx: FxPool;
  progress: Progression;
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

  return { cuts: intList(rec.c, MAX_CUTS * 4), t } satisfies Batch;
};

/**
 * The room's rock and the ore in it. Whoever cuts, cuts its own copy on the
 * spot and tells the others: wear only grows, so cuts land in any order and
 * every copy ends the same (shared/terrain.ts). Each receiver plays them at
 * the moment it draws that player, like shots. The host also writes worn
 * chunks into the room, for whoever joins late or missed some.
 */
export class Rocks {
  readonly terrain = new Terrain();

  /** Ore scooped this run, by kind. */
  readonly scooped = new Map<number, number>();

  hot: HotCut[] = [];

  flights: OreFlight[] = [];

  /** When ore last landed in the hold (the HUD pops on it). */
  lastScoopAt = 0;

  private builtSeed = -1;

  private cuts: number[] = [];

  private readonly sendRate = new FixedRate(CUT_NET_HZ);

  private readonly saveRate = new FixedRate(SAVE_HZ);

  private readonly inbox = new Map<string, Batch[]>();

  private readonly pending = new Map<number, { at: number; kind: number }>();

  private readonly merged = new Map<string, WireValue>();

  private mergedRef: WireValue | undefined;

  private hosting = false;

  private chipAt = 0;

  private scoopStreak = 0;

  private readonly world: SharedState;

  private readonly link: Link;

  private readonly roster: PeerRoster;

  private readonly pilot: Pilot;

  private readonly fx: FxPool;

  private readonly progress: Progression;

  constructor(deps: RocksDeps) {
    this.world = deps.world;
    this.link = deps.link;
    this.roster = deps.roster;
    this.pilot = deps.pilot;
    this.fx = deps.fx;
    this.progress = deps.progress;
  }

  /** A run rebuilt from nothing: the next frame builds its rock anew. */
  restart() {
    this.builtSeed = -1;
    this.scooped.clear();
    this.hot = [];
    this.flights = [];
    this.cuts = [];
    this.pending.clear();
  }

  /** Build the room's rock once its seed is known, then catch up on what
   *  the room has worn away. Runs before anything reads the rock. */
  sync(now: number) {
    const seed = this.world.rockSeed;

    if (seed === null) {
      return;
    }

    if (seed !== this.builtSeed) {
      this.builtSeed = seed;
      this.merged.clear();
      this.mergedRef = undefined;
      this.inbox.clear();

      if (seed === 0) {
        this.terrain.empty();
      } else {
        this.terrain.build(seed);
      }
    }

    this.mergeRoom(now);
    this.playInbox(now);
  }

  private mergeRoom(now: number) {
    const raw = this.link.offline ? undefined : this.link.sharedState?.[ROCKS_KEY];

    if (raw === undefined || raw === this.mergedRef) {
      return;
    }

    this.mergedRef = raw;

    for (const [key, text] of Object.entries(asWireRecord(raw) ?? {})) {
      if (this.merged.get(key) !== text) {
        this.merged.set(key, text);

        this.terrain.mergeChunk(Number(key), wireStr(text) ?? "", now);
      }
    }
  }

  /** Another player's cuts (socket listener): queued for the frame that
   *  draws the moment they were made. */
  receive(from: string, payload: WireValue) {
    const batch = readBatch(payload);

    if (!batch || from === this.link.myId) {
      return;
    }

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

      while (queue.length > 0 && (queue[0]?.t ?? 0) <= at) {
        const batch = queue.shift();

        if (batch && (this.link.amHost || at - batch.t < STALE_MS)) {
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
      const { removed } = this.terrain.cut(x, y, r, Math.min(CUT_POWER_MAX, cuts[i + 3] ?? 0), now);

      if (removed > 0) {
        this.chips(x, y, r, removed, now, false);
      }
    }
  }

  /** Cut the rock here and for everyone. */
  cut(x: number, y: number, radius: number, power: number, now: number, mine = true) {
    if (radius <= 0 || power <= 0 || this.terrain.seed === 0) {
      return 0;
    }

    const op = [Math.round(x), Math.round(y), Math.round(radius), Math.round(power)] as const;
    const { removed } = this.terrain.cut(...op, now);

    if (removed > 0) {
      if (!this.link.offline) {
        this.cuts.push(...op);

        if (this.cuts.length > MAX_UNSENT * 4) {
          this.cuts.splice(0, 4);
        }
      }

      this.chips(op[0], op[1], op[2], removed, now, mine);
    }

    return removed;
  }

  private chips(x: number, y: number, r: number, removed: number, now: number, mine: boolean) {
    if (mine || this.near(x, y, GLOW_R)) {
      this.hot.push({ at: now, r: r + 14, x, y });
    }

    if (this.hot.length > MAX_HOT) {
      this.hot.shift();
    }

    const n = Math.min(mine ? 10 : 5, 2 + Math.round(removed / 26));
    const out = this.terrain.normal(x, y);
    const aim = out ? (Math.atan2(out.y, out.x) * 180) / Math.PI : 0;
    const spread = out ? 75 : 180;
    this.fx.debris(x, y, n, 0x9f_b4_cc, {
      angleMax: aim + spread,
      angleMin: aim - spread,
      lifeMax: 620,
      lifeMin: 280,
      speedMax: 190,
      speedMin: 50,
    });

    if (now - this.chipAt > 45 && this.near(x, y, 700)) {
      this.chipAt = now;
      sfx.play("rock_chip", {
        gain: (mine ? 0.55 : 0.25) * Math.min(1, 0.5 + removed / 260),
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
    this.flights = this.flights.filter((f) => now - f.at < FLIGHT_MS);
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

    const r = pilot.boosts.has("magnet") ? MAGNET_RANGE : ORE_SCOOP_R;

    for (const piece of this.terrain.looseNear(pilot.shipX, pilot.shipY, r)) {
      const far = Math.hypot(piece.x - pilot.shipX, piece.y - pilot.shipY);

      if (far <= r && now - piece.bornAt > 160 && !this.pending.has(piece.idx)) {
        this.grab(piece, now);
      }
    }
  }

  private grab(piece: LooseOre, now: number) {
    const key = `${CLAIM_PREFIX}${piece.idx}`;

    if (this.link.claimed(key)) {
      return;
    }

    this.pending.set(piece.idx, { at: now, kind: piece.kind });
    this.flights.push({ at: now, kind: piece.kind, x: piece.x, y: piece.y });
    this.link.claim(key, CLAIM_TTL_MS);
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

    const idx = Number(key.slice(CLAIM_PREFIX.length));
    const now = simNow();
    const pending = this.pending.get(idx);
    this.pending.delete(idx);
    this.terrain.take(idx, now);

    if (!pending || owner !== this.link.myId) {
      return;
    }

    this.bank(pending.kind, now);
  }

  private bank(kind: number, now: number) {
    const spec = ORE_SPECS.get(kind);

    if (!spec) {
      return;
    }

    const n = this.pilot.boosts.has("salvage") ? SALVAGE_MULT : 1;
    this.scooped.set(kind, (this.scooped.get(kind) ?? 0) + n);
    this.scoopStreak = now - this.lastScoopAt < 700 ? Math.min(14, this.scoopStreak + 1) : 0;
    this.lastScoopAt = now;
    this.progress.gainXp(spec.xp * n, now);
    sfx.play("ore", {
      gain: 0.4,
      priority: "local",
      rate: (kind === ORE_IRON ? 1 : 1.25) * 2 ** (this.scoopStreak / 12),
    });
  }

  /** Once per frame: my cuts to the room, and as host the worn chunks. */
  share(elapsedMs: number, now: number) {
    const due = this.sendRate.due(elapsedMs);

    if (this.link.offline) {
      return;
    }

    if (due && this.cuts.length > 0 && this.link.connected) {
      const t = Math.round(this.link.serverNow());

      for (let i = 0; i < this.cuts.length; i += MAX_CUTS * 4) {
        this.link.broadcast(CUT_EVENT, { c: this.cuts.slice(i, i + MAX_CUTS * 4), t });
      }

      this.cuts = [];
    }

    this.save(elapsedMs, now);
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

    const room = asWireRecord(this.link.sharedState?.[ROCKS_KEY]) ?? {};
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
      this.link.patchShared({ [ROCKS_KEY]: { ...room, ...fresh } });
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
