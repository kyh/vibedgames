import { sfx } from "../audio/sfx.ts";
import { COLORS } from "../config.ts";
import type { Player } from "../entities/player.ts";
import { rectsOverlap } from "../entities/player-body.ts";
import type { NetSession } from "../net/session.ts";
import type { NetVersus } from "../net/snapshot.ts";
import type { RoomState } from "../state/room-state.ts";
import type { RunState } from "../state/run-state.ts";
import { duelHits, inputDriven, livePlayers, ownerId, seatPlayer } from "../state/seat-state.ts";
import type { SeatState } from "../state/seat-state.ts";
import { vsPhaseFrozen } from "../sys/versus.ts";
import type { VsSide } from "../sys/versus.ts";
import type { BannerHud } from "./banner-hud.ts";
import type { Combat, DuelTarget } from "./combat.ts";
import type { SceneChrome, SceneHooks } from "./scene-hooks.ts";
import type { Siege } from "./siege.ts";

export interface VersusFlowDeps {
  run: RunState;
  room: RoomState;
  seat: SeatState;
  banners: BannerHud;
  combat: Combat;
  siege: Siege;
  chrome: SceneChrome;
  touch: boolean;
  party: string;
  hooks: SceneHooks;
}

export class VersusFlow implements DuelTarget {
  private readonly run: RunState;
  private readonly room: RoomState;
  private readonly seat: SeatState;
  private readonly banners: BannerHud;
  private readonly combat: Combat;
  private readonly siege: Siege;
  private readonly chrome: SceneChrome;
  private readonly touch: boolean;
  private readonly party: string;
  private readonly hooks: SceneHooks;
  opponentGone = false;
  private offered = false;

  constructor(deps: VersusFlowDeps) {
    this.run = deps.run;
    this.room = deps.room;
    this.seat = deps.seat;
    this.banners = deps.banners;
    this.combat = deps.combat;
    this.siege = deps.siege;
    this.chrome = deps.chrome;
    this.touch = deps.touch;
    this.party = deps.party;
    this.hooks = deps.hooks;
  }

  noticeOpponentGone(sess: NetSession) {
    if (
      this.seat.mode !== "versus" ||
      this.opponentGone ||
      this.room.guest.snapT <= 0 ||
      sess.otherPlayer()
    ) {
      return;
    }

    this.opponentGone = true;
    this.banners.show(
      this.touch ? "OPPONENT LEFT — EXIT FOR HUB" : "OPPONENT LEFT — ESC FOR HUB",
      60_000,
      "critical",
    );
  }

  /** Alone in the arena: how to be joined, and how to go. */
  sayWaiting(head: string) {
    const leave = this.touch ? "EXIT: LEAVE" : "ESC: LEAVE";
    this.banners.show(`${head}\nROOM ${this.party}  -  ${leave}`, 600_000, "critical");
  }

  applyNet(v: NetVersus | null) {
    const prev = this.run.matchNet;
    this.run.matchNet = v;

    if (!v || v.phase === (prev?.phase ?? "")) {
      return;
    }

    if (v.phase === "countdown") {
      this.banners.show(v.round === 1 ? "ROUND 1" : `ROUND ${v.round}`, 1100, "critical");
      sfx.door("local");
    } else if (v.phase === "fighting") {
      this.banners.show("FIGHT!", 700, "critical");
      sfx.bossRoar();
    } else if (v.phase === "roundEnd") {
      this.banners.show(this.roundLine(v.winner), 1500, "critical");
      sfx.die();
    } else if (v.phase === "matchEnd") {
      this.sayEnd(v);
    }
  }

  showAdoptedResult() {
    const match = this.seat.role === "guest" ? this.run.matchNet : this.run.match?.encode();

    if (match?.phase === "matchEnd") {
      this.sayEnd(match);
    }
  }

  simStep(dt: number) {
    const vs = this.run.match;

    if (!vs) {
      return;
    }

    this.siege.ageBursts(dt);
    const trans = vs.step(dt);

    if (trans === "fight") {
      this.banners.show("FIGHT!", 700, "critical");
      sfx.bossRoar();
    } else if (trans === "respawn") {
      this.respawn();
      this.banners.show(`ROUND ${vs.round}`, 1100, "critical");
      sfx.door("local");
    } else if (trans === "matchEnd") {
      this.sayEnd(vs);
    }

    for (const pl of livePlayers(this.seat)) {
      if (!inputDriven(this.seat, pl)) {
        pl.step(dt);
      }
    }

    this.combat.stepShots(dt, vs.phase === "fighting" ? this : null);

    if (vs.phase === "fighting" && this.seat.remote) {
      this.offense(this.seat.player, this.seat.remote);
      this.offense(this.seat.remote, this.seat.player);
    }

    this.hooks.updateHud();
  }

  respawn() {
    for (const s of this.room.shots) {
      s.spr.destroy();
    }

    this.room.shots = [];
    const pls = [this.seat.player, this.seat.remote];

    for (const pl of pls) {
      if (!pl) {
        continue;
      }

      const s = this.room.vsSpawns[this.side(pl) === "host" ? 0 : 1] ?? this.room.roomSpawn;
      pl.respawn(this.room.grid, s.x, s.y);
    }

    this.hooks.updateHud();
  }

  private offense(att: Player, vic: Player) {
    const seq = duelHits(this.seat, att);
    const dir = Math.sign(vic.body.x - att.body.x) || att.body.facing;
    const ab = att.body.attackBox();

    if (
      ab &&
      att.body.swingId !== seq.swing &&
      !vic.body.dead &&
      rectsOverlap(ab, vic.body.hurtBox()) &&
      this.hurt(vic, ab.dmg, dir)
    ) {
      seq.swing = att.body.swingId;
    }

    const sb = att.body.specialBox();

    if (
      sb &&
      att.body.specialId !== seq.special &&
      !vic.body.dead &&
      rectsOverlap(sb, vic.body.hurtBox()) &&
      this.hurt(vic, sb.dmg, dir)
    ) {
      seq.special = att.body.specialId;
    }

    this.intents(att, vic);

    if (att.body.vy > 20 && !vic.body.dead) {
      this.stomp(att, vic);
    }
  }

  private intents(att: Player, vic: Player) {
    if (att.body.pendingShot) {
      const s = att.body.pendingShot;
      this.combat.spawnShot(s.x, s.y, s.vx, s.vy, s.dmg, att);
      att.body.pendingShot = null;
    }

    if (att.body.pendingSlam !== null) {
      const reach = this.combat.slamReach(att.body.pendingSlam);
      const near = Math.abs(vic.body.x - att.body.x) < reach + 6;

      if (near && Math.abs(vic.body.y - att.body.y) < 16 && !vic.body.dead) {
        this.hurt(vic, 1, Math.sign(vic.body.x - att.body.x) || 1);
      }

      att.body.pendingSlam = null;
    }

    if (att.body.pendingHeal > 0) {
      const gained = this.run.match?.heal(this.side(att), att.body.pendingHeal) ?? 0;
      this.siege.burst("mend", att.body.x, att.body.y - 14, gained);
      att.body.pendingHeal = 0;
      this.hooks.updateHud();
    }
  }

  private stomp(att: Player, vic: Player) {
    const { top } = vic.body.hurtBox();

    if (att.body.y <= top + 8 && att.body.y >= top - 12 && Math.abs(att.body.x - vic.body.x) < 12) {
      att.body.bounce();
      sfx.jump();
      this.hurt(vic, 1, Math.sign(att.body.vx) || 1);
    }
  }

  hurt(vic: Player, dmg: number, dir: number) {
    const vs = this.run.match;

    if (!vs || vs.phase !== "fighting") {
      return false;
    }

    if (!vic.body.applyHurt(dir)) {
      return false;
    }

    this.run.freeze = Math.max(this.run.freeze, 0.06);
    this.siege.burst("duel", vic.x, vic.y - 11, dir);
    const ended = vs.damage(this.side(vic), dmg);
    this.hooks.updateHud();

    if (ended) {
      this.roundOver(vic);
    }

    return true;
  }

  private roundOver(loser: Player) {
    const vs = this.run.match;

    if (!vs) {
      return;
    }

    loser.body.die();
    this.run.freeze = Math.max(this.run.freeze, 0.12);
    this.siege.burst("fell", loser.x, loser.y - 11);
    sfx.die();
    this.banners.show(this.roundLine(vs.winner), 1500, "critical");
    this.hooks.updateHud();
  }

  private side(pl: Player) {
    const id = ownerId(this.seat, pl);

    if (id !== null && id !== "") {
      return id === this.seat.seats.host ? "host" : "guest";
    }

    return pl === this.seat.player ? "host" : "guest";
  }

  private duelist(side: VsSide) {
    if (this.seat.session) {
      const id = this.seat.seats[side];

      if (id !== null && id !== "") {
        return seatPlayer(this.seat, id);
      }

      const other = this.seat.seats[side === "host" ? "guest" : "host"];
      const seated = other === this.seat.session.playerId;

      return this.seat.role === "guest" && !seated ? this.seat.player : undefined;
    }

    if (this.seat.role === "guest") {
      return side === "guest" ? this.seat.player : this.seat.remote;
    }

    return side === "host" ? this.seat.player : this.seat.remote;
  }

  /** This screen's fighter has the right-hand card. */
  get onRight() {
    return this.duelist("guest") === this.seat.player;
  }

  /** Nobody is left to fight, so walking out costs nothing. */
  get settled() {
    const phase = this.seat.role === "guest" ? this.run.matchNet?.phase : this.run.match?.phase;

    return phase === undefined || phase === "matchEnd" || phase === "waiting" || !this.seat.remote;
  }

  private rematchHint() {
    return this.touch ? "ATK: REMATCH  -  EXIT: LEAVE" : "J: REMATCH  -  ESC: LEAVE";
  }

  private sayEnd({ t, winner }: Pick<NetVersus, "t" | "winner">) {
    const best = winner === null ? undefined : this.duelist(winner);
    const mine = [this.duelist("host"), this.duelist("guest")].includes(this.seat.player);
    const verdict = best === this.seat.player ? "VICTORY" : "DEFEAT";
    const head = mine ? verdict : "MATCH OVER";

    this.offered = t <= 0;
    this.banners.show(
      `${head}\n${this.name(winner)} WINS THE MATCH\n${this.offered ? this.rematchHint() : " "}`,
      60_000,
      "critical",
    );
  }

  private roundLine(side: VsSide | null) {
    const pl = side ? this.duelist(side) : null;

    if (pl === this.seat.player) {
      return "YOU TAKE THE ROUND";
    }

    return `${pl?.title ?? "RIVAL"} TAKES THE ROUND`;
  }

  private name(side: VsSide | null) {
    if (!side) {
      return "";
    }

    const tag = side === "host" ? "P1" : "P2";
    const pl = this.duelist(side);

    if (!pl) {
      return tag;
    }

    return pl === this.seat.player ? `${tag} ${pl.title} (YOU)` : `${tag} ${pl.title}`;
  }

  updateHud() {
    const v = this.seat.role === "guest" ? this.run.matchNet : (this.run.match?.encode() ?? null);

    if (!v) {
      return;
    }

    if (v.phase === "matchEnd" && v.t <= 0 && !this.offered && !this.opponentGone) {
      this.sayEnd(v);
    }

    const view = (side: VsSide, hp: number, score: number) => {
      const pl = this.duelist(side);
      const own = pl === this.seat.player;
      const you = own ? "  YOU" : "";

      return pl
        ? { color: own ? pl.color : COLORS.partner, hp, name: `${pl.title}${you}`, score }
        : null;
    };

    this.chrome.host.show(view("host", v.hostHp, v.hostScore));
    this.chrome.guest.show(view("guest", v.guestHp, v.guestScore));
  }

  frozen() {
    const phase = this.seat.role === "guest" ? this.run.matchNet?.phase : this.run.match?.phase;

    return phase !== undefined && vsPhaseFrozen(phase);
  }
}
