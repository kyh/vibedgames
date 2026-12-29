import { FixedRate, Interpolator, lerp, lerpAngle } from "@vibedgames/multiplayer";
import type { JsonRecord, JsonValue, MultiplayerClient } from "@vibedgames/multiplayer";
import type { NetDiagnostics } from "@vibedgames/playtest";

import {
  playBell,
  playBrace,
  playBuild,
  playBuy,
  playCatch,
  playClick,
  playEnd,
  playHit,
  playHoney,
  playHowl,
  playLeap,
  playMiss,
  playNo,
  playRescue,
  playSmash,
  playSwing,
  tickMusic,
} from "./audio/sfx.ts";
import type { Command, Input } from "./input.ts";
import {
  arr,
  cueOf,
  num,
  packCue,
  packPiece,
  packPoses,
  packStone,
  packUnit,
  poseOf,
  readCue,
  readPiece,
  readPoses,
  readRound,
  readUnit,
  rec,
  str,
} from "./net/wire.ts";
import type { Cue, Pose, RoundInfo } from "./net/wire.ts";
import type { View } from "./render/view.ts";
import {
  BITE_GAP,
  BODY_SEND_HZ,
  BOT_SEND_HZ,
  BRACE_CD,
  BUILD_MENU,
  BUILD_REACH,
  HOWL_CD,
  HOWL_TIME,
  IMPROVES,
  LEAP_TIME,
  PIECES,
  PIECE_KINDS,
  QUIET_MS,
  RESULTS_TIME,
  SEATS,
  SHEEP_LEAP_CD,
  WARES,
  WOLF_LEAP_CD,
} from "./shared/constants.ts";
import type { PieceKind } from "./shared/constants.ts";
import { seeded } from "./shared/random.ts";
import { Bots } from "./sim/bot.ts";
import { seatRound } from "./sim/match.ts";
import type { Person } from "./sim/match.ts";
import { World, isPup } from "./sim/world.ts";
import type { Piece, Unit } from "./sim/world.ts";
import type { Hud } from "./ui/hud.ts";

const CLOCK_SANE = 1e9;
const MAX_DT = 0.1;
const GUESS_FROM = 1e8;
const GET_READY = 3;
const UNIT_SEND_HZ = 6;

const leapAt = (from: number, to: number, k: number) => {
  if (from > 0 && to > from) {
    return lerp(from, to, k);
  }

  return k < 0.5 ? from : to;
};

const lerpPose = (p: Pose, q: Pose, k: number) => ({
  a: leapAt(p.a, q.a, k),
  f: lerpAngle(p.f, q.f, k),
  x: lerp(p.x, q.x, k),
  y: lerp(p.y, q.y, k),
});

const REFUSALS = new Map([
  ["acorns", "Need acorns"],
  ["blocked", "Blocked"],
  ["not now", "Wait"],
  ["too far", "Too far"],
  ["too many", "Too many"],
]);

const inPhase = (phase: GameDiagnostics["phase"]) => phase;

interface Hop {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  at: number;
}

interface Track {
  life: number;
  line: Interpolator<Pose>;
}

export interface GameDiagnostics {
  phase: "title" | "waiting" | "hiding" | "hunt" | "results";
  team: string;
  me: { x: number; y: number; puff: boolean; gold: number; life: number } | null;
  free: number;
  pieces: number;
  host: boolean;
  round: string;
  left: number;
  win: string;
  threat: number;
  net: NetDiagnostics | null;
}

/** One player's match: walks its own body, hosts or mirrors the round, and tells the view what to show. */
export class Game {
  private readonly view: View;
  private readonly client: MultiplayerClient;
  private readonly input: Input;
  private readonly hud: Hud;
  private world: World | null = null;
  private round: RoundInfo | null = null;
  private bots = new Bots(Math.random);
  private readonly demo: World;
  private readonly demoBots = new Bots(Math.random);
  private demoAt = 0;
  private started = false;
  private wasHost = false;
  private simAt = 0;
  private name: string;
  private look: number;
  private hunts = 0;
  private huntedRound = "";
  private picked = 0;
  private hop: Hop | null = null;
  private leapAt = 0;
  private biteAt = 0;
  private stood = { life: 0, round: "" };
  private readonly guesses = new Map<number, { at: number; cost: number }>();
  private guessSeq = 0;
  private readonly tracks = new Map<string, Track>();
  private readonly poses = new Map<string, Pose>();
  private readonly bodyRate = new FixedRate(BODY_SEND_HZ);
  private readonly botRate = new FixedRate(BOT_SEND_HZ);
  private readonly unitRate = new FixedRate(UNIT_SEND_HZ);
  private announcedAt = 0;
  private paintedAt = { x: -1, y: -1 };
  private toldPhase = "";
  private refusedAt = 0;
  private refusal = "";
  /** Let the bot brain drive the local body (trailers, captures, `?auto=1`). */
  autopilot = false;

  constructor(
    view: View,
    client: MultiplayerClient,
    input: Input,
    hud: Hud,
    options: { name: string; look: number },
  ) {
    this.view = view;
    this.client = client;
    this.input = input;
    this.hud = hud;
    this.name = options.name;
    this.look = options.look;
    this.demo = new World(Math.floor(Math.random() * 1e6), 0);
    seatRound(this.demo, [], 1);

    while (this.demoAt < 34 && !this.demo.win) {
      this.stepDemo(1 / 12);
    }
  }

  get playing() {
    return this.started;
  }

  get currentLook() {
    return this.look;
  }

  setName(name: string) {
    this.name = name.trim().slice(0, 12) || "Sheep";
  }

  cycleLook(step: number) {
    this.look = (this.look + step + 8) % 8;
    playClick();
  }

  start() {
    this.started = true;
    this.view.reset();
    this.announce();
  }

  private announce() {
    this.client.updateMyState({
      h: this.hunts,
      n: this.name,
      s: this.look,
      t: Math.round(this.client.serverNow()),
    });
  }

  private now() {
    return this.client.serverNow() / 1000;
  }

  private id() {
    return this.client.playerId ?? "";
  }

  private me() {
    const unit = this.world?.units.get(this.id());

    return unit && !unit.bot ? unit : null;
  }

  private stepDemo(dt: number) {
    this.demoAt += dt;
    this.demoBots.step(this.demo, this.demoAt, dt, () => false);
    this.demo.step(this.demoAt, dt);

    if (this.demo.endAt - this.demoAt < 20) {
      this.demo.win = "sheep";
    }
  }

  frame(realDt: number) {
    const dt = Math.min(MAX_DT, realDt);
    const now = this.now();

    if (now < CLOCK_SANE && this.client.connectionStatus !== "offline") {
      this.input.read();
      this.showDemo(dt);

      return;
    }

    const state = this.client.sharedState;
    const host = this.client.isHost;
    this.followRound(state, now, host);
    const { world } = this;

    if (!world || !this.round) {
      this.input.read();
      this.keepAnnounced(now);
      this.showDemo(dt);

      return;
    }

    if (host) {
      this.hostStep(world, now, realDt);
    } else {
      this.mirror(world, state, now);
    }

    this.adoptSeat(world, now);
    this.drive(world, now, dt);
    this.sendMe(world, now, realDt);
    this.track(world, host);
    this.show(world, now, dt);
  }

  private showDemo(dt: number) {
    this.stepDemo(dt);

    for (const u of this.demo.units.values()) {
      this.poses.set(u.id, poseOf(u));
    }

    this.demo.drain();
    this.view.title(this.demo, this.poses, this.demoAt, dt);
  }

  private keepAnnounced(now: number) {
    if (this.started && now - this.announcedAt > 0.5) {
      this.announcedAt = now;
      this.announce();
    }
  }

  private people() {
    const people: Person[] = [];

    for (const [id, player] of Object.entries(this.client.players)) {
      const s = rec(player.state);
      const mine = id === this.id();

      if (mine ? this.started : str(s.n) !== "" && !this.isQuiet(id)) {
        people.push({
          hunts: mine ? this.hunts : num(s.h),
          id,
          name: mine ? this.name : str(s.n, "Sheep"),
          skin: mine ? this.look : num(s.s) % 8,
        });
      }
    }

    return people;
  }

  private isQuiet(id: string) {
    const player = this.client.players[id];

    if (!player) {
      return true;
    }

    return id !== this.id() && this.client.serverNow() - num(rec(player.state).t) > QUIET_MS;
  }

  private isSpent(info: RoundInfo | null, now: number) {
    if (!info) {
      return true;
    }

    const over = info.win !== "" && now > info.end + RESULTS_TIME;

    return over || (this.world === null && now > info.go + 600);
  }

  private followRound(state: JsonRecord, now: number, host: boolean) {
    const info = readRound(state);

    if (host && !this.wasHost && info && this.world && info.id === this.round?.id) {
      this.takeOver(now);
    }

    this.wasHost = host;

    if (host && this.people().length > 0 && this.isSpent(info, now)) {
      this.newRound(info?.n ?? 0);

      return;
    }

    if (info && info.id !== this.round?.id) {
      this.enter(info);

      if (host) {
        this.mirror(this.world ?? this.demo, state, now);
        this.takeOver(now);
      }
    } else if (info) {
      this.round = info;
    }
  }

  private enter(info: RoundInfo) {
    this.round = info;
    this.world = new World(info.seed, info.go);
    this.bots = new Bots(seeded(info.seed));
    this.tracks.clear();
    this.poses.clear();
    this.guesses.clear();
    this.hop = null;
    this.leapAt = 0;
    this.biteAt = 0;
    this.stood = { life: 0, round: "" };
    this.toldPhase = "";
    this.hud.showResults(null, null, 0);
    this.view.reset();
  }

  private takeOver(now: number) {
    this.simAt = now;
    const { world } = this;

    if (!world) {
      return;
    }

    this.dropGuesses(world);

    for (const unit of world.units.values()) {
      const pose = this.poses.get(unit.id);

      if (pose && unit.bot) {
        Object.assign(unit, { air: 0, face: pose.f, x: pose.x, y: pose.y });
      }
    }
  }

  private newRound(last: number) {
    const now = this.now();
    const seed = Math.floor(Math.random() * 1e6);
    const n = last + 1;
    const info = { end: 0, go: now + GET_READY, id: `${n}-${seed.toString(36)}`, n, seed, win: "" };
    this.enter(info);
    const { world } = this;

    if (!world) {
      return;
    }

    seatRound(world, this.people(), n);
    this.simAt = now;
    this.client.updateSharedState((prev) => ({
      ...prev,
      bots: packPoses([...world.units.values()]),
      bt: Math.round(this.client.serverNow()),
      pieces: {},
      round: info,
      stones: {},
      units: Object.fromEntries([...world.units].map(([id, u]) => [id, packUnit(u)])),
    }));
  }

  private hostStep(world: World, now: number, realDt: number) {
    for (const unit of world.units.values()) {
      this.readBody(unit);
    }

    if (!world.win) {
      this.changeSeats(world);
    }

    let t = Math.max(this.simAt, now - 1.6);

    while (t < now - 1e-6) {
      const h = Math.min(1 / 30, now - t);
      t += h;
      this.bots.step(world, t, h, (id) => world.units.get(id)?.bot === false);
      world.step(t, h);
    }

    this.simAt = now;
    this.publish(world, now, realDt);
  }

  private readBody(unit: Unit) {
    if (unit.bot || unit.id === this.id()) {
      return;
    }

    const s = rec(this.client.players[unit.id]?.state);

    if (str(s.r) === this.round?.id && num(s.l) === unit.life) {
      Object.assign(unit, {
        air: num(s.a),
        face: num(s.f, unit.face),
        x: num(s.x, unit.x),
        y: num(s.y, unit.y),
      });
    }
  }

  private changeSeats(world: World) {
    for (const unit of world.units.values()) {
      const present = this.client.players[unit.id] !== undefined;

      if (!unit.bot && (unit.id === this.id() ? !this.started : this.isQuiet(unit.id))) {
        world.reseat(unit, present ? unit.id : `gone-${unit.id}`, {
          bot: true,
          name: unit.name,
          skin: unit.skin,
        });

        return;
      }
    }

    for (const p of this.people()) {
      const held = world.units.get(p.id);

      if (held && !held.bot) {
        continue;
      }

      const count = [...world.units.values()].filter((u) => !u.bot).length;
      const spare = [...world.units.values()].filter((u) => u.bot && !isPup(u));

      const seat =
        held ??
        spare.find((u) => u.team === "sheep" && !u.puff) ??
        spare.find((u) => u.team === "sheep") ??
        spare[0];

      if (seat && count < SEATS) {
        world.reseat(seat, p.id, { bot: false, name: p.name, skin: p.skin });
      }

      return;
    }
  }

  private publish(world: World, now: number, realDt: number) {
    const cues = world.drain().map((e) =>
      cueOf(e, (id) => {
        const u = world.units.get(id);

        return { x: u?.x ?? 0, y: u?.y ?? 0 };
      }),
    );

    if (cues.length > 0) {
      this.client.sendEvent("cues", cues.map(packCue), { except: this.id() });
    }

    const due = this.unitRate.due(realDt * 1000);
    const patch: JsonRecord = {};

    if (cues.length > 0 || due) {
      patch.units = Object.fromEntries([...world.units].map(([id, u]) => [id, packUnit(u)]));
      patch.pieces = Object.fromEntries(
        [...world.pieces.values()].map((p) => [String(p.id), packPiece(p)]),
      );
      patch.stones = Object.fromEntries(
        [...world.stones.values()].map((s) => [String(s.id), packStone(s)]),
      );
    }

    if (this.botRate.due(realDt * 1000)) {
      patch.bots = packPoses([...world.units.values()].filter((u) => u.bot));
      patch.bt = Math.round(this.client.serverNow());
    }

    if (world.win && this.round && this.round.win === "") {
      this.round = { ...this.round, end: now, win: world.win };
      patch.round = { ...this.round };
    }

    if (Object.keys(patch).length > 0) {
      this.client.updateSharedState(patch);
    }

    for (const cue of cues) {
      this.play(cue, world, now);
    }
  }

  private mirror(world: World, state: JsonRecord, now: number) {
    const units = rec(state.units);

    for (const [id, row] of Object.entries(units)) {
      const known = world.units.get(id);
      const unit = readUnit(id, row, known);

      if (!known) {
        Object.assign(unit, { x: unit.homeX, y: unit.homeY });
        world.units.set(id, unit);
      }
    }

    for (const id of world.units.keys()) {
      if (!(id in units)) {
        world.units.delete(id);
      }
    }

    this.mirrorPieces(world, state, now);
    const stones = rec(state.stones);
    world.stones.clear();

    for (const [key, row] of Object.entries(stones)) {
      const a = arr(row);
      world.stones.set(Number(key), {
        id: Number(key),
        until: num(a[2]),
        x: num(a[0]),
        y: num(a[1]),
      });
    }

    if (this.round && this.round.win !== "" && !world.win) {
      world.win = this.round.win === "wolf" ? "wolf" : "sheep";
    }
  }

  private mirrorPieces(world: World, state: JsonRecord, now: number) {
    const rows = rec(state.pieces);

    for (const id of world.pieces.keys()) {
      if (id < GUESS_FROM && !(String(id) in rows)) {
        world.unsetPiece(id);
      }
    }

    for (const [key, row] of Object.entries(rows)) {
      const piece = readPiece(key, row);
      const known = world.pieces.get(piece.id);

      if (known) {
        Object.assign(known, { hp: piece.hp, kind: piece.kind, owner: piece.owner });
      } else {
        this.settleGuess(world, piece);
        world.setPiece(piece);
      }
    }

    for (const [id, guess] of this.guesses) {
      if (now - guess.at > 1.2) {
        world.unsetPiece(id);
        this.guesses.delete(id);
      }
    }
  }

  private settleGuess(world: World, piece: Piece) {
    for (const id of this.guesses.keys()) {
      const guess = world.pieces.get(id);

      if (guess && guess.x === piece.x && guess.y === piece.y) {
        world.unsetPiece(id);
        this.guesses.delete(id);
        this.view.adopt(id, piece.id);
      }
    }
  }

  private dropGuesses(world: World) {
    for (const id of this.guesses.keys()) {
      world.unsetPiece(id);
    }

    this.guesses.clear();
    world.nextId = Math.max(
      1,
      ...[...world.pieces.keys(), ...world.stones.keys()].map((id) => id + 1),
    );
  }

  private adoptSeat(world: World, now: number) {
    const me = this.me();

    if (!me || !this.round) {
      return;
    }

    const fresh = this.stood.round !== this.round.id;

    if (fresh || this.stood.life !== me.life) {
      const rescued = !fresh && !me.puff && me.graceUntil > now;
      this.stood = { life: me.life, round: this.round.id };
      this.hop = null;
      me.air = 0;

      if (!rescued) {
        me.x = me.homeX;
        me.y = me.homeY;
        this.view.cut();
      }
    }

    if (me.team === "wolf" && this.huntedRound !== this.round.id) {
      this.huntedRound = this.round.id;
      this.hunts += 1;
    }
  }

  private spent() {
    let sum = 0;

    for (const guess of this.guesses.values()) {
      sum += guess.cost;
    }

    return sum;
  }

  private drive(world: World, now: number, dt: number) {
    const me = this.me();
    const read = this.input.read();

    if (!me || world.win) {
      this.view.ghost(null);

      return;
    }

    if (this.hop) {
      this.glide(world, me, this.hop, now);
    } else if (this.autopilot) {
      this.selfDrive(world, me, now, dt);
    } else {
      world.walk(me, read.dx, read.dy, dt, now);
    }

    if (!me.puff && !this.hop) {
      world.unstick(me);
    }

    if (this.autopilot) {
      return;
    }

    const point = read.aim ? this.view.stage.pick(read.aim.x, read.aim.y) : null;
    const ahead = me.team === "sheep" ? 2.4 : 2;

    const aim = point ?? {
      x: me.x + Math.cos(me.face) * ahead,
      y: me.y + Math.sin(me.face) * ahead,
    };

    for (const id of read.commands) {
      this.command(world, me, id, now);
    }

    if (me.team === "sheep") {
      this.sheepHands(world, me, aim, read, now);
    } else {
      this.view.ghost(null);
      this.wolfMouth(world, me, aim, point !== null, read, now);
    }
  }

  private selfDrive(world: World, me: Unit, now: number, dt: number) {
    const host = this.client.isHost;
    const held = world.events.length;
    this.bots.step(world, now, dt, (id) => id !== me.id);

    if (host) {
      return;
    }

    for (const e of world.events.splice(held)) {
      if (e.type === "build" && !this.guesses.has(e.piece.id)) {
        const { kind, x, y } = e.piece;
        world.unsetPiece(e.piece.id);
        me.gold += PIECES[kind].cost;
        this.build(world, me, kind, { x, y }, now);
      } else if (e.type === "swing") {
        this.client.sendToHost("bite", { f: e.face });
      } else if (e.type === "brace" || e.type === "howl") {
        this.client.sendToHost("do", { c: "skill" });
      } else if (e.type === "buy") {
        this.client.sendToHost("buy", { w: WARES.indexOf(e.ware), x: me.x, y: me.y });
      }
    }
  }

  private glide(world: World, me: Unit, hop: Hop, now: number) {
    const k = Math.min(1, (now - hop.at) / LEAP_TIME);
    me.x = lerp(hop.x0, hop.x1, k);
    me.y = lerp(hop.y0, hop.y1, k);
    me.air = k;

    if (k >= 1) {
      this.hop = null;
      me.air = 0;
      world.unstick(me);
      this.view.land(me, now);
    }
  }

  private static place(me: Unit, kind: PieceKind, aim: { x: number; y: number }) {
    const reach = BUILD_REACH + PIECES[kind].size / 2 - 0.75;
    const d = Math.max(1, Math.hypot(aim.x - me.x, aim.y - me.y) / reach);

    return World.corner(kind, me.x + (aim.x - me.x) / d, me.y + (aim.y - me.y) / d);
  }

  private sheepHands(
    world: World,
    me: Unit,
    aim: { x: number; y: number },
    read: ReturnType<Input["read"]>,
    now: number,
  ) {
    for (const slot of [...read.picks, ...(read.cycle === 0 ? [] : [this.picked + read.cycle])]) {
      const next = (slot + BUILD_MENU.length) % BUILD_MENU.length;
      this.picked = next;
      playClick();
      this.hud.explain(BUILD_MENU[next] ?? "bale");
    }

    if (me.puff) {
      this.view.ghost(null);

      return;
    }

    const kind = BUILD_MENU[this.picked] ?? "bale";
    const spot = Game.place(me, kind, aim);
    const purse = { ...me, gold: me.gold - this.spent() };
    const why = world.refusal(purse, kind, spot.x, spot.y, now);
    this.view.ghost({ good: why === "", kind, me, reach: BUILD_REACH, spot });

    if (!read.act) {
      this.paintedAt = { x: -1, y: -1 };

      return;
    }

    if (why === "") {
      if (now >= me.buildAt) {
        this.build(world, me, kind, spot, now);
        this.paintedAt = spot;
        this.hud.hush();
      }
    } else if (read.fresh && (spot.x !== this.paintedAt.x || spot.y !== this.paintedAt.y)) {
      this.refuse(why, me, now);
    }
  }

  private refuse(why: string, me: Unit, now: number) {
    if (now - this.refusedAt < 0.4 && why === this.refusal) {
      return;
    }

    this.refusedAt = now;
    this.refusal = why;
    playNo();

    this.view.fx.word(REFUSALS.get(why) ?? why, me.x, 2.6, me.y, now, "#ffb3a6", 0.8);
  }

  private build(
    world: World,
    me: Unit,
    kind: PieceKind,
    spot: { x: number; y: number },
    now: number,
  ) {
    if (this.client.isHost) {
      world.build(me, kind, spot.x, spot.y, now);

      return;
    }

    const { cost, hp } = PIECES[kind];
    this.guessSeq += 1;
    const id = GUESS_FROM + this.guessSeq;
    const piece = { hp, id, kind, owner: me.id, slingAt: 0, x: spot.x, y: spot.y };
    world.setPiece(piece);
    me.buildAt = now + 0.18;
    this.guesses.set(id, { at: now, cost });
    this.client.sendToHost("build", { k: PIECE_KINDS.indexOf(kind), x: spot.x, y: spot.y });
    const half = PIECES[kind].size / 2;
    this.play(
      { by: me.id, id: String(id), kind, n: 0, type: "build", x: spot.x + half, y: spot.y + half },
      world,
      now,
    );
  }

  private wolfMouth(
    world: World,
    me: Unit,
    aim: { x: number; y: number },
    pointed: boolean,
    read: ReturnType<Input["read"]>,
    now: number,
  ) {
    for (const slot of read.picks) {
      const ware = WARES[slot];

      if (ware && me.gold >= World.priceOf(me, ware)) {
        if (this.client.isHost) {
          world.buy(me, ware, aim.x, aim.y, now);
        } else {
          this.client.sendToHost("buy", { w: slot, x: aim.x, y: aim.y });
        }
      } else if (ware) {
        this.refuse("acorns", me, now);
      }
    }

    if (!read.act || now < world.huntAt || now < this.biteAt || this.hop) {
      return;
    }

    const face = pointed ? Math.atan2(aim.y - me.y, aim.x - me.x) : me.face;
    me.face = face;
    this.biteAt = now + BITE_GAP / (1 + me.frenzy * 0.16);

    if (this.client.isHost) {
      world.bite(me, face, now);
    } else {
      this.client.sendToHost("bite", { f: face });
      this.play(
        { by: "", id: me.id, kind: "", n: face, type: "swing", x: me.x, y: me.y },
        world,
        now,
      );
    }
  }

  private command(world: World, me: Unit, id: Command, now: number) {
    if (me.puff || now < world.go || (me.team === "wolf" && now < world.huntAt)) {
      return;
    }

    if (id === "leap") {
      const spot = now >= this.leapAt && !this.hop ? world.leapSpot(me) : null;

      if (spot) {
        this.leapAt = now + (me.team === "sheep" ? SHEEP_LEAP_CD : WOLF_LEAP_CD);
        this.hop = { at: now, x0: me.x, x1: spot.x, y0: me.y, y1: spot.y };
        playLeap(this.view.ear(me.x, me.y));
      } else {
        playNo();
      }

      return;
    }

    if (this.client.isHost) {
      Game.act(world, me, id, now);
    } else {
      this.client.sendToHost("do", { c: id });
    }
  }

  private static act(world: World, unit: Unit, id: string, now: number) {
    if (id === "skill") {
      world.skill(unit, now);
    } else if (id === "improve") {
      world.improve(unit);
    } else if (id === "remove") {
      world.removeLast(unit);
    }
  }

  onRoomEvent(event: string, payload: JsonValue, from: string) {
    const { world } = this;

    if (!world) {
      return;
    }

    const now = this.now();

    if (event === "cues") {
      for (const row of arr(payload)) {
        const cue = readCue(row);
        const mine = cue.type === "swing" && cue.id === this.id();
        const guessed = cue.type === "build" && cue.by === this.id() && cue.kind !== "timber";

        if (!mine && !guessed) {
          this.play(cue, world, now);
        }
      }

      return;
    }

    const unit = world.units.get(from);

    if (!this.client.isHost || !unit || unit.bot || world.win) {
      return;
    }

    this.readBody(unit);
    const p = rec(payload);

    if (event === "build") {
      const kind = PIECE_KINDS[num(p.k, -1)];

      if (kind) {
        unit.buildAt = 0;
        world.build(unit, kind, Math.round(num(p.x)), Math.round(num(p.y)), now);
      }
    } else if (event === "bite") {
      world.bite(unit, num(p.f), now);
    } else if (event === "buy") {
      const ware = WARES[num(p.w, -1)];

      if (ware) {
        world.buy(unit, ware, num(p.x), num(p.y), now);
      }
    } else if (event === "do") {
      Game.act(world, unit, str(p.c), now);
    }
  }

  private sendMe(world: World, now: number, realDt: number) {
    const due = this.bodyRate.due(realDt * 1000);
    const me = this.me();

    if (!me || !this.round) {
      this.keepAnnounced(now);

      return;
    }

    if (!due) {
      return;
    }

    this.client.updateMyState({
      a: Math.round(me.air * 20) / 20,
      f: Math.round(me.face * 100) / 100,
      h: this.hunts,
      l: me.life,
      n: this.name,
      r: this.round.id,
      s: this.look,
      t: Math.round(this.client.serverNow()),
      x: Math.round(me.x * 100) / 100,
      y: Math.round(me.y * 100) / 100,
    });

    if (world.win) {
      me.air = 0;
    }
  }

  private lineFor(unit: Unit) {
    let track = this.tracks.get(unit.id);

    if (!track || track.life !== unit.life) {
      const line = new Interpolator<Pose>(
        unit.bot
          ? { clock: this.client.hostClock, delayMs: 100, lerp: lerpPose }
          : { delayMs: 100, lerp: lerpPose },
      );

      track = { life: unit.life, line };
      this.tracks.set(unit.id, track);
    }

    return track.line;
  }

  private track(world: World, host: boolean) {
    const { bots, bt } = this.client.sharedState;
    const poses = host ? null : readPoses(str(bots));
    this.poses.clear();

    for (const unit of world.units.values()) {
      if (unit.id === this.id() || (unit.bot && host)) {
        this.poses.set(unit.id, poseOf(unit));
        continue;
      }

      const line = this.lineFor(unit);

      if (unit.bot) {
        const pose = poses?.get(unit.id);

        if (pose) {
          line.push(num(bt), pose);
          Object.assign(unit, { air: pose.a, face: pose.f, x: pose.x, y: pose.y });
        }
      } else {
        const s = rec(this.client.players[unit.id]?.state);

        if (str(s.r) === this.round?.id && num(s.l) === unit.life) {
          line.push(num(s.t), { a: num(s.a), f: num(s.f), x: num(s.x), y: num(s.y) });
          this.readBody(unit);
        }
      }

      this.poses.set(
        unit.id,
        line.sample() ?? { a: 0, f: unit.face, x: unit.homeX, y: unit.homeY },
      );
    }
  }

  private play(cue: Cue, world: World, now: number) {
    const place = this.view.ear(cue.x, cue.y);
    const mine = cue.id === this.id() || cue.by === this.id();
    this.view.cue(cue, world, now, this.id());

    switch (cue.type) {
      case "build": {
        playBuild(place);
        break;
      }

      case "hit": {
        playHit(place);
        break;
      }

      case "smash": {
        playSmash(place);
        break;
      }

      case "swing": {
        playSwing(place);
        break;
      }

      case "miss": {
        playMiss(place);
        break;
      }

      case "catch": {
        playCatch(place);
        this.tellCatch(cue, world, now, mine);
        break;
      }

      case "rescue": {
        playRescue(place);
        this.tellRescue(cue, world, now, mine);
        break;
      }

      case "brace": {
        playBrace(place);
        break;
      }

      case "howl": {
        playHowl(this.view.ear(cue.x, cue.y));
        world.howlUntil = now + HOWL_TIME;
        this.hud.tell("The pack howls: every sheep is in sight", false);
        break;
      }

      case "honey": {
        playHoney(place);
        break;
      }

      case "buy": {
        if (mine) {
          playBuy();
        }

        break;
      }

      case "over": {
        playEnd(this.me()?.team === cue.kind);
        break;
      }

      default: {
        break;
      }
    }
  }

  private nameOf(world: World, id: string) {
    return id === this.id() ? "You" : (world.units.get(id)?.name ?? "Someone");
  }

  private tellCatch(cue: Cue, world: World, now: number, mine: boolean) {
    this.hud.tell(`${this.nameOf(world, cue.by)} caught ${this.nameOf(world, cue.id)}`, mine);

    if (cue.id === this.id()) {
      this.view.stage.kick(0.6);
      this.hud.shout("Caught! A friend can free you", now, 3, "bad");
    }
  }

  private tellRescue(cue: Cue, world: World, now: number, mine: boolean) {
    this.hud.tell(`${this.nameOf(world, cue.by)} freed ${this.nameOf(world, cue.id)}`, mine);

    if (cue.id === this.id()) {
      this.hud.shout("Free! Run!", now, 1.8, "good");
    }
  }

  private announcePhase(world: World, now: number, me: Unit | null) {
    const phase = this.phase(now);

    if (phase === this.toldPhase || !this.started) {
      return;
    }

    this.toldPhase = phase;

    if (phase === "hiding") {
      const sheep = me?.team !== "wolf";
      this.hud.shout(
        sheep ? "You're a sheep. Run and build!" : "You're a wolf. Pick your prey",
        now,
        3.4,
        sheep ? "good" : "",
      );
    } else if (phase === "hunt") {
      playBell();
      this.hud.shout(me?.team === "wolf" ? "Hunt!" : "The wolves are out!", now, 2, "bad");
    }
  }

  private static nearestFoe(world: World, me: Unit) {
    let least = 99;

    for (const u of world.units.values()) {
      if (u.team !== me.team && !u.puff) {
        least = Math.min(least, Math.hypot(u.x - me.x, u.y - me.y));
      }
    }

    return least;
  }

  private show(world: World, now: number, dt: number) {
    const me = this.me();

    if (!this.started) {
      this.view.title(world, this.poses, now, dt);

      return;
    }

    this.announcePhase(world, now, me);
    this.view.frame(world, this.poses, me, now, dt, this.hop === null ? 0 : 1);
    const cool = me?.team === "wolf" ? WOLF_LEAP_CD : SHEEP_LEAP_CD;
    const skillCool = me?.team === "wolf" ? HOWL_CD : BRACE_CD;
    this.hud.update(
      world,
      now,
      me
        ? {
            canImprove: Game.canImprove(world, me),
            gold: me.gold - this.spent(),
            leapReady: Math.min(1, 1 - (this.leapAt - now) / cool),
            picked: this.picked,
            priceOf: (slot) =>
              me.team === "sheep"
                ? PIECES[BUILD_MENU[slot] ?? "bale"].cost
                : World.priceOf(me, WARES[slot] ?? "fangs"),
            skillReady: Math.min(1, 1 - (me.skillAt - now) / skillCool),
            unit: me,
          }
        : null,
    );
    const over = this.round !== null && this.round.win !== "" && now > this.round.end + 1.6;
    this.hud.showResults(over ? world : null, me, (this.round?.end ?? 0) + RESULTS_TIME - now);
    const threat = me ? Game.nearestFoe(world, me) : 99;
    tickMusic(now > world.huntAt && threat < 11 ? 1 - threat / 11 : 0);
  }

  private static canImprove(world: World, me: Unit) {
    for (const p of world.pieces.values()) {
      const next = IMPROVES[p.kind];
      const half = PIECES[p.kind].size / 2;

      if (
        next &&
        p.owner === me.id &&
        me.gold >= PIECES[next].cost &&
        Math.hypot(p.x + half - me.x, p.y + half - me.y) < BUILD_REACH
      ) {
        return true;
      }
    }

    return false;
  }

  private phase(now: number) {
    const { world } = this;

    if (!this.started) {
      return inPhase("title");
    }

    if (!world || now < world.go) {
      return inPhase("waiting");
    }

    if (world.win) {
      return inPhase("results");
    }

    return inPhase(now < world.huntAt ? "hiding" : "hunt");
  }

  diagnostics() {
    const { world } = this;
    const now = this.now();
    const me = this.me();
    const flock = [...(world?.units.values() ?? [])].filter((u) => u.team === "sheep");

    return {
      free: flock.filter((u) => !u.puff).length,
      host: this.client.isHost,
      left: world ? Math.max(0, world.endAt - now) : 0,
      me: me ? { gold: me.gold, life: me.life, puff: me.puff, x: me.x, y: me.y } : null,
      net: this.netDiagnostics(world, me),
      phase: this.phase(now),
      pieces: world?.pieces.size ?? 0,
      round: this.round?.id ?? "",
      team: me?.team ?? "",
      threat: world && me ? Game.nearestFoe(world, me) : 99,
      win: this.round?.win ?? "",
    } satisfies GameDiagnostics;
  }

  private netDiagnostics(world: World | null, me: Unit | null) {
    if (!this.id() || !world) {
      return null;
    }

    const drawn: NetDiagnostics["drawn"] = {};

    for (const [id, pose] of this.poses) {
      if (id !== this.id() && world.units.get(id)?.bot === false) {
        drawn[id] = { x: pose.x, z: pose.y };
      }
    }

    const net: NetDiagnostics = { drawn, id: this.id(), self: me ? { x: me.x, z: me.y } : null };

    return net;
  }

  /** Test hook: a fresh round now, on the side asked for. */
  restart(side?: string) {
    if (!this.client.isHost) {
      return;
    }

    const wolf = side === "wolf";
    this.newRound(wolf ? 1 : 0);
  }

  get debugWorld() {
    return this.world;
  }
}
