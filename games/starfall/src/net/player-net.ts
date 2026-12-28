import { FixedRate } from "@vibedgames/multiplayer";
import { isRival } from "../rivals/rival-id.ts";
import type { Rivals } from "../rivals/rivals.ts";
import { now as simNow } from "../shared/clock.ts";
import { PLAYER_NET_HZ, POINTS, entityId } from "../shared/constants.ts";
import type { BoostNetState, PlayerNetState, SharedState } from "../shared/constants.ts";
import { playerToWire } from "../shared/wire.ts";
import type { Link } from "../state/link.ts";
import type { Pilot } from "../state/pilot.ts";
import { isVeiled } from "../sys/perks.ts";
import type { Perks } from "../sys/perks.ts";
import type { Progression } from "../sys/progression.ts";
import type { RemoteFire } from "../sys/remote-fire.ts";
import { CUT_EVENT } from "../sys/rocks.ts";
import type { Rocks } from "../sys/rocks.ts";
import type { Shield } from "../sys/shield.ts";
import type { Weapons } from "../sys/weapons.ts";
import type { HostCombat } from "./host-combat.ts";
import { LEFT_EVENT, readIntents, readLeft } from "./intents.ts";
import type { PeerRoster } from "./peer-roster.ts";
import { removeById } from "./shared-world.ts";
import { asWireRecord, wireStr } from "./wire-read.ts";
import type { WireValue } from "./wire-read.ts";
import type { WorldSync } from "./world-sync.ts";

export interface PlayerNetDeps {
  world: SharedState;
  pilot: Pilot;
  link: Link;
  weapons: Weapons;
  hostCombat: HostCombat;
  sync: WorldSync;
  shield: Shield;
  progress: Progression;
  remoteFire: RemoteFire;
  rocks: Rocks;
  roster: PeerRoster;
  perks: Perks;
  rivals: Rivals;
}

/** My ship on the wire — a fixed-rate push of flat primitives, stamped with server time for the receivers' interpolation — and the inbound event router: other players' shots, kill credit, and host intents when I am host. */
export class PlayerNet {
  private readonly sendRate = new FixedRate(PLAYER_NET_HZ);

  private readonly world: SharedState;

  private readonly pilot: Pilot;

  private readonly link: Link;

  private readonly weapons: Weapons;

  private readonly hostCombat: HostCombat;

  private readonly sync: WorldSync;

  private readonly shield: Shield;

  private readonly progress: Progression;

  private readonly remoteFire: RemoteFire;

  private readonly rocks: Rocks;

  private readonly roster: PeerRoster;

  private readonly perks: Perks;

  private readonly rivals: Rivals;

  constructor(deps: PlayerNetDeps) {
    this.world = deps.world;
    this.pilot = deps.pilot;
    this.link = deps.link;
    this.weapons = deps.weapons;
    this.hostCombat = deps.hostCombat;
    this.sync = deps.sync;
    this.shield = deps.shield;
    this.progress = deps.progress;
    this.remoteFire = deps.remoteFire;
    this.rocks = deps.rocks;
    this.roster = deps.roster;
    this.perks = deps.perks;
    this.rivals = deps.rivals;
  }

  /** `elapsedMs`: real wall-clock time since the last frame. */
  netSend(elapsedMs: number, now: number) {
    if (this.sendRate.due(elapsedMs)) {
      this.pushMyState(now);
    }
  }

  /** My live boosters and their expiries (the DEV summary). */
  boostsNetState() {
    const out: BoostNetState[] = [];

    for (const [kind, until] of this.pilot.boosts) {
      out.push({ kind, until });
    }

    return out;
  }

  /** My ship as everyone else sees it. */
  myState(now: number) {
    const { boosts } = this.pilot;

    return {
      alive: this.pilot.alive,
      angle: this.pilot.shipAngle,
      invuln: now < this.pilot.invulnUntil,
      hold: this.pilot.hold,
      magnet: boosts.has("magnet"),
      nitro: boosts.has("nitro"),
      noise: this.pilot.noise.level,
      overHp: Math.max(0, Math.round(this.shield.overHp)),
      present: this.pilot.spawned,
      round: this.rocks.round,
      roundScore: Math.round(this.progress.roundScore),
      shieldHp: Math.max(0, Math.round(this.shield.shieldHp)),
      shieldMod: this.shield.shieldModNetState(now),
      streak: this.progress.streak,
      t: this.link.serverNow(),
      tesla: this.weapons.teslaActive(now),
      skills: this.pilot.skills,
      twin: this.weapons.droneOut(),
      veiled: isVeiled(this.pilot, now),
      vx: this.pilot.shipVX,
      vy: this.pilot.shipVY,
      weaponName: this.pilot.weapon.name,
      windup: this.weapons.windupFrac(),
      x: this.pilot.shipX,
      y: this.pilot.shipY,
    } satisfies PlayerNetState;
  }

  pushMyState(now: number) {
    if (this.link.myId !== null && this.link.myId !== "") {
      this.link.pushMyState(playerToWire(this.myState(now)));
    }
  }

  handleEvent(event: string, payload: WireValue, from: string) {
    if (event === "fire") {
      this.remoteFire.receive(from, payload);

      return;
    }

    if (event === CUT_EVENT) {
      this.rocks.receive(from, payload);

      return;
    }

    if (event === "player_killed") {
      this.creditKill(payload, from);

      return;
    }

    if (event === LEFT_EVENT) {
      this.hostLeft(payload);

      return;
    }

    if (event !== "intents" || !this.sync.prepareHost()) {
      return;
    }

    const batch = readIntents(payload);

    if (!batch) {
      return;
    }

    for (const hit of batch.hits) {
      this.hostCombat.hostHandleHit(hit);
    }

    if (batch.round === this.rocks.round) {
      for (const { id, salvo } of batch.strikes) {
        this.rivals.struck(id, from, salvo);
      }
    }

    for (const id of batch.shots) {
      removeById(this.world.enemyShots, id);
    }

    const now = simNow();

    if (batch.spill && batch.round === this.rocks.round) {
      this.hostCombat.hostSpill(from, batch.spill, now);
    }

    if (batch.knock && batch.round === this.rocks.round) {
      this.hostCombat.hostKnock(from, batch.knock, now);
    }

    for (const pull of batch.pulls) {
      this.world.pulls.push({ id: entityId(), until: now + pull.ms, x: pull.x, y: pull.y });
    }
  }

  private creditKill(payload: WireValue, from: string) {
    const news = asWireRecord(payload);
    const killer = wireStr(news?.killerId);
    const named = wireStr(news?.victimId);
    const victim = named !== null && isRival(named) && from === this.link.hostId ? named : from;

    if (killer === this.link.myId) {
      this.killedPlayer(victim);
    } else if (killer !== null && isRival(killer) && this.sync.prepareHost()) {
      this.rivals.scored(killer, victim);
    }
  }

  /** I brought a ship down. */
  killedPlayer(id: string) {
    const st = this.link.peerStates.get(id);
    const at = st ? { x: st.x, y: st.y } : { x: this.pilot.shipX, y: this.pilot.shipY };
    const now = simNow();
    this.progress.registerKill(POINTS.PLAYER_KILL, now, "player", at.x, at.y);
    this.perks.onKill({ id, kind: "player" }, at, now);
  }

  private hostLeft(payload: WireValue) {
    const left = readLeft(payload);

    if (
      left &&
      left.round === this.rocks.round &&
      this.sync.prepareHost() &&
      this.roster.takeLeaver(left.id)
    ) {
      this.hostCombat.hostSpill(left.id, left.spill, simNow());
    }
  }
}
