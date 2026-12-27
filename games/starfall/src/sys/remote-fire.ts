import { decodeFire } from "../net/fire-wire.ts";
import { asWireRecord, wireStr } from "../net/wire-read.ts";
import type { WireValue } from "../net/wire-read.ts";
import { isRival } from "../rivals/rival-id.ts";
import { SENTRY_LIFETIME_MS } from "../shared/constants.ts";
import { digBore } from "../shared/upgrades.ts";
import type { Link } from "../state/link.ts";
import type { Beam } from "./beam.ts";
import type { BeamOwner, BeamSim } from "./beam-sim.ts";
import type { Landing, ShooterHits } from "./shooter-hits.ts";
import { buildVolley } from "./volley.ts";
import type { FireSpec } from "./volley.ts";

const MAX_CATCH_UP_MS = 1000;
const CATCH_UP_STEP_MS = 1000 / 30;
const QUEUE_CAP = 64;

const NO_BEAMS: readonly Beam[] = [];

interface Turret {
  x: number;
  y: number;
  until: number;
}

interface Shooter {
  owner: BeamOwner;
  queue: FireSpec[];
  beams: Beam[];
  turret: Turret | null;
  at: number | null;
  round: number;
}

/** What the other ships' shots need to know of who flies them. */
export interface RemoteFireHooks {
  /** The moment (server time) a ship is drawn at, or null before any word of it. */
  renderTime: (id: string, perfNow: number) => number | null;
  /** The rivals this client flies: null for a ship flown elsewhere. */
  flown: (id: string) => FlownShip | null;
  /** A shot leaves another ship, to be heard if it is near. */
  heard: (spec: FireSpec) => void;
}

/** A ship this client flies, though it is not mine: its shots count from here. */
export interface FlownShip {
  cut: (x: number, y: number, radius: number, power: number) => void;
  pull: (x: number, y: number, ms: number) => void;
  land: (hit: Landing) => void;
}

export interface RemoteFireDeps {
  link: Link;
  sim: BeamSim;
  hits: ShooterHits;
  hooks: RemoteFireHooks;
}

/**
 * Every other player's shots, rebuilt from their `fire` events and flown
 * here with the same beam code as mine (sys/beam-sim.ts). A shot is stamped
 * with server time, like its shooter's pose, and plays at the moment that
 * shooter's ship is drawn at (net/peer-roster.ts renderTime) — at least
 * REMOTE_RENDER_DELAY_MS behind the moment its updates arrive, more when its
 * stream needs it — so it leaves the hull where you see it. Victims hit-test
 * these copies (sys/shield.ts): what drains you is what you saw.
 */
export class RemoteFire {
  private readonly shooters = new Map<string, Shooter>();

  private readonly staged = new Map<string, Beam[]>();

  private readonly link: Link;

  private readonly hooks: RemoteFireHooks;

  private readonly sim: BeamSim;

  private readonly hits: ShooterHits;

  constructor(deps: RemoteFireDeps) {
    this.link = deps.link;
    this.hooks = deps.hooks;
    this.sim = deps.sim;
    this.hits = deps.hits;
  }

  /** A `fire` event (socket listener): decode and queue — the work happens
   *  in the frame loop. Its stamp does not teach the shooter's clock: that
   *  clock sizes the hull's pose buffer from how long each pose stays the
   *  newest, and a shot landing between two poses would read as a pose. A
   *  shot from a shooter with no state yet never plays anyway. Events are
   *  not interest-filtered: a shooter out of range fires from past the edge
   *  of the screen, so its shots are dropped here, like the hull. The host
   *  fires for the rivals it flies, and names them. */
  receive(from: string, payload: WireValue) {
    const { hostId, myId, peers } = this.link;
    const by = wireStr(asWireRecord(payload)?.by) ?? from;
    const forged = by !== from && (from !== hostId || !isRival(by));

    if (from === myId || forged || peers[by]?.visible === false) {
      return;
    }

    const spec = decodeFire(payload);

    if (spec) {
      this.fire(by, spec);
    }
  }

  /** A ship fires: it plays when that ship is drawn at the moment it did. */
  fire(id: string, spec: FireSpec) {
    const { queue } = this.shooterFor(id);
    queue.push(spec);

    if (queue.length > QUEUE_CAP) {
      queue.shift();
    }
  }

  /** Once per frame, after the roster refresh. */
  update(perfNow: number) {
    const { peers, peerStates, rivals } = this.link;

    for (const [id, sh] of this.shooters) {
      if (!(id in peers) && !rivals.has(id)) {
        this.shooters.delete(id);
        continue;
      }

      const st = peerStates.get(id);

      if (!st || !st.alive || !st.present) {
        sh.beams = [];
        sh.turret = null;
        sh.queue.length = 0;
        sh.at = null;
        continue;
      }

      if (st.round !== sh.round) {
        sh.round = st.round;
        sh.beams = [];
        sh.turret = null;
      }

      const at = this.hooks.renderTime(id, perfNow);

      if (at === null) {
        continue;
      }

      const dt = sh.at === null ? 0 : Math.min(0.1, Math.max(0, (at - sh.at) / 1000));
      sh.at = at;

      if (sh.beams.length > 0) {
        sh.beams = this.sim.step(sh.beams, sh.owner, dt, at);
        this.hits.react(sh.beams, sh.owner, at, this.hooks.flown(id)?.land ?? null);
        this.sim.tickMines(sh.beams, sh.owner, at);
      }

      if (sh.turret && at >= sh.turret.until) {
        sh.turret = null;
      }

      while (sh.queue.length > 0) {
        const [spec] = sh.queue;

        if (!spec || spec.t > at) {
          break;
        }

        sh.queue.shift();
        this.spawn(sh, spec, at);
      }
    }
  }

  /** A shooter's live beams — the victim-side PvP test reads these. */
  beamsOf(id: string) {
    return this.staged.get(id) ?? this.shooters.get(id)?.beams ?? NO_BEAMS;
  }

  /** Every remote shooter's beams and the moment (server time) they are at. */
  forEachVolley(draw: (beams: readonly Beam[], at: number) => void, perfNow: number) {
    for (const sh of this.shooters.values()) {
      if (sh.at !== null && sh.beams.length > 0) {
        draw(sh.beams, sh.at);
      }
    }

    for (const [id, beams] of this.staged) {
      if (this.link.peerStates.get(id)?.alive === true) {
        draw(beams, perfNow);
      }
    }
  }

  /** A shooter's SENTRY turret and how long it has left (ms), or null. */
  turretOf(id: string) {
    const sh = this.shooters.get(id);

    if (!sh?.turret || sh.at === null) {
      return null;
    }

    return { leftMs: sh.turret.until - sh.at, x: sh.turret.x, y: sh.turret.y };
  }

  /** Trailer: stage (or with null, clear) a fake peer's bolts. */
  stage(id: string, beams: Beam[] | null) {
    if (beams) {
      this.staged.set(id, beams);
    } else {
      this.staged.delete(id);
    }
  }

  private shooterFor(id: string) {
    let sh = this.shooters.get(id);

    if (!sh) {
      sh = {
        at: null,
        beams: [],
        owner: {
          bore: () => {
            const st = this.link.peerStates.get(id);

            return st ? digBore(st.skills) : 0;
          },
          cut: (x, y, radius, power) => {
            this.hooks.flown(id)?.cut(x, y, radius, power);
          },
          hull: () => {
            const st = this.link.peerStates.get(id);

            return st && st.alive ? { x: st.x, y: st.y } : null;
          },
          id,
          local: false,
          pull: (x, y, ms) => {
            this.hooks.flown(id)?.pull(x, y, ms);
          },
        },
        queue: [],
        round: 0,
        turret: null,
      };
      this.shooters.set(id, sh);
    }

    return sh;
  }

  private spawn(sh: Shooter, spec: FireSpec, at: number) {
    const { weapon } = spec;

    if (spec.kind === "volley" && weapon.sentry) {
      sh.turret = { until: spec.t + SENTRY_LIFETIME_MS, x: spec.x, y: spec.y };
    }

    const late = at - spec.t;
    const isMine = spec.kind === "volley" && weapon.mine;

    if (late > MAX_CATCH_UP_MS && !isMine) {
      return;
    }

    this.hooks.heard(spec);

    if (isMine) {
      this.sim.capMines(sh.beams);
    }

    let fresh = buildVolley(spec);

    if (!isMine) {
      let { t } = spec;

      while (t < at && fresh.length > 0) {
        const stepMs = Math.min(CATCH_UP_STEP_MS, at - t);
        t += stepMs;
        fresh = this.sim.step(fresh, sh.owner, stepMs / 1000, t);
      }
    }

    sh.beams.push(...fresh);
  }
}
