import type { HostCombat } from "../net/host-combat.ts";
import { encodeFire } from "../net/fire-wire.ts";
import type { Salvo } from "../net/intents.ts";
import type { PeerRoster } from "../net/peer-roster.ts";
import { now as simNow } from "../shared/clock.ts";
import { INTEREST_RADIUS, POINTS, RESPAWN_DELAY_MS, entityId } from "../shared/constants.ts";
import type { PlayerNetState, SharedState, Vec } from "../shared/constants.ts";
import { rand } from "../shared/rng.ts";
import type { Link } from "../state/link.ts";
import type { FlownShip } from "../sys/remote-fire.ts";
import type { Rocks } from "../sys/rocks.ts";
import type { FireSpec } from "../sys/volley.ts";
import { RivalCrew } from "./rival-crew.ts";
import { RivalFeed } from "./rival-feed.ts";
import { encodeRivals } from "./rival-wire.ts";
import type { Rival } from "./rival.ts";

const SEATS_MIN = 6;
const SEATS_MAX = 8;
const FIRST_IN = 3;
const JOIN_MIN_MS = 6000;
const JOIN_MAX_MS = 16_000;
const OUT_OF_SIGHT = 1100;
const TURNOVER = 0.15;

/** What the rivals need of the rest of the game, most of it built later. */
export interface RivalsHooks {
  prepareHost: () => boolean;
  myState: (now: number) => PlayerNetState;
  /** A shot of a rival flown here, to play on this screen. */
  play: (id: string, spec: FireSpec) => void;
  /** I brought a rival down. */
  iKilled: (victim: string) => void;
}

export interface RivalsDeps {
  world: SharedState;
  link: Link;
  roster: PeerRoster;
  rocks: Rocks;
  hostCombat: HostCombat;
  hooks: RivalsHooks;
  /** Seats to fill, or null to roll them. */
  seats: number | null;
}

/**
 * Rivals the game flies itself, so a quiet arena is still a free-for-all. The
 * host flies them (RivalCrew) and shares them with the room; everyone else
 * draws what it shares (RivalFeed). To the rest of the game they are ships like
 * any other in `link.peerStates`, listed in `link.rivals` where it matters
 * that nobody is behind them. They fill the room to six to eight ships, a few at a
 * time, and make way as people join.
 */
export class Rivals {
  private readonly crew: RivalCrew;

  private readonly feed: RivalFeed;

  private readonly flown = new Map<string, FlownShip>();

  private readonly fellAt = new Map<string, number>();

  private shown = new Map<string, PlayerNetState>();

  private shownAt = 0;

  private flying = false;

  private round = 0;

  private seats = 0;

  private joinAt = 0;

  private readonly world: SharedState;

  private readonly link: Link;

  private readonly roster: PeerRoster;

  private readonly rocks: Rocks;

  private readonly hooks: RivalsHooks;

  private readonly fixedSeats: number | null;

  constructor(deps: RivalsDeps) {
    this.world = deps.world;
    this.link = deps.link;
    this.roster = deps.roster;
    this.rocks = deps.rocks;
    this.hooks = deps.hooks;
    this.fixedSeats = deps.seats;
    this.feed = new RivalFeed(deps.link);
    this.crew = new RivalCrew({
      hooks: {
        fire: (r, spec) => {
          this.fire(r, spec);
        },
        killedBy: (player, victim) => {
          this.credit(player, victim);
        },
      },
      hostCombat: deps.hostCombat,
      link: deps.link,
      rocks: deps.rocks,
      world: deps.world,
    });
  }

  /** The ships flown here, for the DEV harness. */
  get flownHere() {
    return this.crew.rivals;
  }

  /** Nobody is here yet: the arena starts over. */
  restart() {
    this.crew.clear();
    this.feed.clear();
    this.flown.clear();
    this.fellAt.clear();
    this.shown.clear();
    this.flying = false;
  }

  /** Take in what the host just sent, as it lands. */
  ingest(perfNow: number) {
    this.feed.ingest(perfNow);
  }

  /** Once per frame, after the roster: fly them or draw them, into
   *  `link.peerStates`. `elapsedMs` is real time since the last frame. */
  update(perfNow: number, now: number, elapsedMs: number, me: Vec) {
    const { link } = this;
    link.rivals.clear();

    if (link.trailer || link.bareStage || !this.rocks.terrain.ready) {
      return;
    }

    if (!link.amHost) {
      if (this.flying) {
        this.restart();
      }

      this.feed.refresh(perfNow, me);

      return;
    }

    if (!this.hooks.prepareHost()) {
      return;
    }

    if (!this.flying) {
      this.takeOver(now);
    }

    const people = this.people(perfNow, now);

    if (this.round !== this.rocks.round) {
      this.turnRound(now, people);
    }

    if (link.started || !link.offline) {
      this.fillSeats(now, [...people.values()]);
    }

    const t = link.serverNow(perfNow);
    this.crew.step(people, t, now, Math.min(100, elapsedMs) / 1000);
    this.shown = this.crew.states(t, now);
    this.shownAt = t;

    for (const [id, st] of this.shown) {
      link.rivals.add(id);
      link.peerStates.set(id, st);
    }
  }

  /** Every shot of this frame has flown: settle what hit whom. */
  settle(now: number, elapsedMs: number) {
    if (this.flying) {
      this.crew.settle(now, Math.min(100, elapsedMs) / 1000);
    }
  }

  private takeOver(now: number) {
    this.flying = true;
    const left = this.feed.handOver();
    this.feed.clear();
    this.crew.clear();
    this.crew.adopt(left, now);
    this.round = [...left.values()][0]?.round ?? this.rocks.round;
    this.rollSeats();
    this.joinAt = left.size > 0 ? now + JOIN_MIN_MS : 0;
  }

  private rollSeats() {
    this.seats = this.fixedSeats ?? SEATS_MIN + Math.floor(rand() * (SEATS_MAX - SEATS_MIN + 1));
  }

  private people(perfNow: number, now: number) {
    const { myId, peerStates } = this.link;
    const out = new Map<string, PlayerNetState>();

    for (const [id, st] of peerStates) {
      if (id !== myId && st?.present === true) {
        out.set(id, { ...st, ...this.roster.lead(id, perfNow) });
      }
    }

    const mine = this.hooks.myState(now);

    if (myId !== null && mine.present) {
      out.set(myId, mine);
    }

    return out;
  }

  private turnRound(now: number, people: ReadonlyMap<string, PlayerNetState>) {
    this.round = this.rocks.round;
    this.rollSeats();

    for (const id of this.crew.rivals.keys()) {
      if (rand() < TURNOVER) {
        this.crew.rivals.delete(id);
      }
    }

    this.crew.turnRound(now, [...people.values()]);
    this.fellAt.clear();

    for (const id of this.flown.keys()) {
      if (!this.crew.rivals.has(id)) {
        this.flown.delete(id);
      }
    }
  }

  private fillSeats(now: number, people: readonly Vec[]) {
    const { rivals } = this.crew;
    const want = Math.max(0, this.seats - Object.keys(this.link.peers).length);

    if (rivals.size > want) {
      this.makeWay(now, people);

      return;
    }

    if (rivals.size === want || now < this.joinAt) {
      return;
    }

    const together = this.joinAt === 0 ? Math.min(FIRST_IN, want) : 1;
    this.joinAt = now + JOIN_MIN_MS + rand() * (JOIN_MAX_MS - JOIN_MIN_MS);

    for (let i = 0; i < together; i += 1) {
      this.crew.join(now, people);
    }
  }

  private makeWay(now: number, people: readonly Vec[]) {
    for (const [id, { pilot }] of this.crew.rivals) {
      const watched =
        pilot.alive &&
        people.some((p) => Math.hypot(p.x - pilot.shipX, p.y - pilot.shipY) < OUT_OF_SIGHT);

      if (!watched) {
        this.crew.leave(id, now);

        return;
      }
    }
  }

  private fire(r: Rival, spec: FireSpec) {
    this.hooks.play(r.id, spec);
    const { myId, peerStates, rivals } = this.link;

    for (const [id, st] of peerStates) {
      if (!st || id === myId || rivals.has(id)) {
        continue;
      }

      if (Math.hypot(st.x - spec.x, st.y - spec.y) < INTEREST_RADIUS) {
        this.link.broadcast("fire", { ...encodeFire(spec), by: r.id });

        return;
      }
    }
  }

  private credit(player: string, victim: string) {
    if (player === this.link.myId) {
      this.hooks.iKilled(victim);
    } else {
      this.link.sendTo(player, "player_killed", { killerId: player, victimId: victim });
    }
  }

  /** The moment (server time) a rival is drawn at. */
  renderTime(id: string, perfNow: number) {
    return this.flying ? this.link.serverNow(perfNow) : this.feed.renderTime(id, perfNow);
  }

  /** What a rival's shots do, or null when another client flies it. */
  flownShip(id: string) {
    if (!this.flying || !this.crew.rivals.has(id)) {
      return null;
    }

    let ship = this.flown.get(id);

    if (!ship) {
      ship = {
        cut: (x, y, radius, power) => {
          this.crew.cut(id, x, y, radius, power);
        },
        land: (hit) => {
          this.crew.landed(id, hit);
        },
        pull: (x, y, ms) => {
          this.world.pulls.push({ id: entityId(), until: simNow() + ms, x, y });
        },
      };
      this.flown.set(id, ship);
    }

    return ship;
  }

  /** A player's shots struck a rival flown here. */
  struck(id: string, by: string, salvo: Salvo) {
    if (this.flying) {
      this.crew.struck(id, by, salvo);
    }
  }

  /** A player says a rival brought them down: heard once a life. */
  scored(killer: string, victim: string) {
    const now = simNow();

    if (now - (this.fellAt.get(victim) ?? -Infinity) < RESPAWN_DELAY_MS) {
      return;
    }

    this.fellAt.set(victim, now);
    const st = this.link.peerStates.get(victim) ?? this.hooks.myState(now);

    this.crew.killed(
      killer,
      { id: victim, kind: "player" },
      { x: st.x, y: st.y },
      POINTS.PLAYER_KILL,
      now,
    );
  }

  /** A claim's answer (Link onClaim). */
  onClaim(key: string, owner: string | null) {
    this.crew.onClaim(key, owner);
  }

  /** Every rival flown here, for the room. */
  share() {
    return encodeRivals(this.flying ? this.shown : new Map(), this.shownAt);
  }
}
