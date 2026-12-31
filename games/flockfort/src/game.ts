import { FixedRate, Interpolator } from "@vibedgames/multiplayer";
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
  playFeat,
  playHit,
  playLeap,
  playLevel,
  playMiss,
  playNo,
  playPower,
  playRage,
  playRescue,
  playRewind,
  playShut,
  playSmash,
  playStack,
  playSwing,
  playWork,
  tickMusic,
} from "./audio/sfx.ts";
import type { Place } from "./audio/sfx.ts";
import { IS_TOUCH } from "./input.ts";
import { Coach } from "./ui/coach.ts";
import type { Tip } from "./ui/coach.ts";
import type { Command, Input } from "./input.ts";
import {
  arr,
  cueOf,
  num,
  packCue,
  packPicks,
  packPiece,
  packPoses,
  packStone,
  packUnit,
  poseOf,
  readCue,
  readPicks,
  readPiece,
  readPoses,
  readRound,
  readUnit,
  rec,
  str,
} from "./net/wire.ts";
import type { Cue, Pose, RoundInfo } from "./net/wire.ts";
import type { View } from "./render/view.ts";
import { Replay } from "./replay/replay.ts";
import { Tape } from "./replay/tape.ts";
import { Drama } from "./sim/drama.ts";
import { lerpPose } from "./net/pose.ts";
import {
  DOZE,
  LOITER,
  RAGE_TIME,
  BODY_SEND_HZ,
  BOT_SEND_HZ,
  BRACE_CD,
  BUILD_REACH,
  FLIGHT,
  LEAP_TIME,
  PIECES,
  PIECE_KINDS,
  QUIET_MS,
  RESULTS_TIME,
  SEATS,
  SHEEP_LEAP_CD,
  WARES,
  WARE_SPECS,
  WOLF_LEAP,
  WOLF_LEAP_CD,
} from "./shared/constants.ts";
import { ABILITY_SPECS, WOLF, buildsOf, kitOf, wolfBreed } from "./shared/breeds.ts";
import type { Picks } from "./shared/breeds.ts";
import type { PieceKind } from "./shared/constants.ts";
import { seeded } from "./shared/random.ts";
import { Bots } from "./sim/bot.ts";
import { MID, nextSeed } from "./sim/map.ts";
import { Lineup } from "./sim/lineup.ts";
import { guiseOf, seatRound } from "./sim/match.ts";
import type { Person } from "./sim/match.ts";
import { STAGE, Vignette } from "./sim/vignette.ts";
import { isRaised } from "./sim/piece.ts";
import type { Piece } from "./sim/piece.ts";
import { HOWLS, NIGHTS, cast, unable } from "./sim/powers.ts";
import { World, canLearn, isPup, pointsOf } from "./sim/world.ts";
import type { Team, Unit } from "./sim/world.ts";
import type { Hud } from "./ui/hud.ts";

const CLOCK_SANE = 1e9;
const MAX_DT = 0.1;
const GUESS_FROM = 1e8;
const GET_READY = 3;
const FAR_ENOUGH = 13;
const DEN_NEAR = 21;

const KEY_TIPS: { id: Command; key: string; touch: string; text: string }[] = [
  { id: "leap", key: "Space", text: "leaps you over a wall, even your own", touch: "Leap" },
  { id: "power0", key: "Q", text: "halves every bite on the walls round you", touch: "Brace" },
  { id: "remove", key: "X", text: "takes back the last thing you built", touch: "Undo" },
];

const UNIT_SEND_HZ = 6;

const REFUSALS = new Map([
  ["acorns", "Need acorns"],
  ["blocked", "Blocked"],
  ["caught", "You're caught"],
  ["dazed", "Seeing stars"],
  ["maxed", "Already at its best"],
  ["no prey", "No sheep in sight"],
  ["no pups", "No pups to send"],
  ["not learnt", "Not learnt yet"],
  ["not now", "Not yet"],
  ["nothing", "Nothing to undo"],
  ["one only", "Only one of those"],
  ["resting", "Not ready"],
  ["tallest", "As tall as it goes"],
  ["too far", "Too far"],
  ["too many", "No more of those"],
]);

const inPhase = (phase: GameDiagnostics["phase"]) => phase;

const PLAIN = new Map([
  ["brace", playBrace],
  ["catch", playCatch],
  ["hit", playHit],
  ["miss", playMiss],
  ["rescue", playRescue],
  ["shut", playShut],
  ["smash", playSmash],
  ["swing", playSwing],
]);

const POWER_KEYS = ["Q", "E", "C", "R"];

const slotOf = (id: Command) => Number(id.slice(-1));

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

const tapWord = () => (document.body.classList.contains("touch") ? "Tap" : "Click");

/** One player's match: walks its own body, hosts or mirrors the round, and tells the view what to show. */
export class Game {
  private readonly view: View;
  private client: MultiplayerClient;
  private readonly input: Input;
  private readonly hud: Hud;
  private world: World | null = null;
  private round: RoundInfo | null = null;
  private bots = new Bots(Math.random);
  private readonly demo = new Vignette();
  private started = false;
  private wasHost = false;
  private simAt = 0;
  private name: string;
  private picks: Picks;
  /** The side being picked for on the line-up, or null when it is away. */
  picking: Team | null = null;
  private lineup: Lineup | null = null;
  private hunts = 0;
  private huntedRound = "";
  private picked = 0;
  private leapAt = 0;
  private biteAt = 0;
  private stood = { life: 0, round: "" };
  private stoodAt = { x: 0, y: 0 };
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
  private tape = new Tape();
  private drama = new Drama();
  private replay: Replay | "none" | "shown" = "none";
  private toldCamp = false;
  private toldRage = false;
  private toldFew = false;
  private touchedAt = 0;
  private dozing = false;
  private fewAt = -99;
  private readonly coach = new Coach();
  private walked = false;
  private readonly used = new Set<Command>();
  private refusedAt = 0;
  private refusal = "";
  private lag = 0;
  private heldAt = 0;
  private pressed: Pick<ReturnType<Input["read"]>, "aim" | "commands" | "fresh"> = {
    aim: null,
    commands: [],
    fresh: false,
  };
  private was: string;
  /** Let the bot brain drive the local body (trailers, captures, `?auto=1`). */
  autopilot = false;

  constructor(
    view: View,
    client: MultiplayerClient,
    input: Input,
    hud: Hud,
    options: { name: string; picks: Picks; was: string },
  ) {
    this.view = view;
    this.client = client;
    this.input = input;
    this.hud = hud;
    this.name = options.name;
    this.picks = options.picks;
    this.was = options.was;
  }

  get playing() {
    return this.started;
  }

  setName(name: string) {
    this.name = name.trim().slice(0, 12) || "Sheep";
  }

  /** Play these types from the next round on. */
  choose(picks: Picks) {
    this.picks = picks;
    playClick();
  }

  start() {
    this.started = true;
    this.view.reset();
    this.announce();
  }

  /** A match with nobody else in it can stop; a shared one can't. */
  get solo() {
    return this.client.connectionStatus === "offline";
  }

  hold(on: boolean) {
    if (on && this.solo && this.heldAt === 0) {
      this.heldAt = this.now();
    } else if (!on && this.heldAt > 0) {
      const held = this.heldAt;
      this.heldAt = 0;
      this.lag += this.now() - held;
    }
  }

  /** Whether this tab runs a round that others are playing in. */
  get hostsOthers() {
    return this.client.isHost && this.people().some((p) => p.id !== this.id());
  }

  /** Come back on a new connection, to the seat the old one held. */
  rejoin(client: MultiplayerClient) {
    this.was = this.id() || this.was;
    this.client = client;
    this.world = null;
    this.round = null;
    this.wasHost = false;
    this.toldPhase = "";
    this.view.reset();
  }

  private announce() {
    this.client.updateMyState({
      b: this.was,
      h: this.hunts,
      n: this.name,
      s: packPicks(this.picks),
      t: Math.round(this.client.serverNow()),
    });
  }

  private now() {
    if (this.heldAt > 0) {
      return this.heldAt;
    }

    return this.client.serverNow() / 1000 - this.lag;
  }

  private id() {
    return this.client.playerId ?? "";
  }

  private me() {
    const unit = this.world?.units.get(this.id());

    return unit && !unit.bot ? unit : null;
  }

  /** One drawn frame. `gap` can be below zero on the first one, whose stamp may predate the clock. */
  frame(gap: number) {
    const realDt = Math.max(0, gap);
    const dt = Math.min(MAX_DT, realDt);
    const now = this.now();

    if (now < CLOCK_SANE && this.client.connectionStatus !== "offline") {
      this.pressed = this.input.read();
      this.showDemo(dt);

      return;
    }

    const state = this.client.sharedState;
    const host = this.client.isHost;
    this.followRound(state, now, host);
    const { world } = this;

    if (!world || !this.round) {
      this.pressed = this.input.read();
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

    if (!this.finished(now)) {
      this.tape.note(world, this.poses, now);
    }

    this.show(world, now, dt);
  }

  private showLineup(team: Team, dt: number) {
    this.lineup ??= new Lineup();
    const { lineup } = this;
    const chosen = lineup.step(team, this.picks, dt);
    const poses = new Map([...lineup.world.units.values()].map((u) => [u.id, poseOf(u)]));
    this.view.choose(lineup.world, poses, chosen, lineup.now, dt);
    const { aim, fresh } = this.pressed;

    if (fresh && aim) {
      const spot = this.view.stage.pick(aim.x, aim.y);
      const unit = spot ? lineup.at(spot.x, spot.y) : null;

      if (unit) {
        this.hud.picker.choose(unit.breed);
      }
    }
  }

  private showDemo(dt: number) {
    if (this.picking) {
      this.showLineup(this.picking, dt);

      return;
    }

    const { demo } = this;
    const biter = demo.step(dt);

    for (const u of demo.world.units.values()) {
      this.poses.set(u.id, poseOf(u));
    }

    if (biter) {
      const { x, y } = STAGE;
      const cue: Cue = { by: "", id: biter.name, kind: "", n: 0, type: "swing", x, y };
      this.view.cue(cue, demo.world, demo.now, "");
    }

    this.view.title(demo.world, this.poses, demo.now, dt);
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
          picks: mine ? this.picks : readPicks(s.s),
          was: mine ? this.was : str(s.b),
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
        if (this.world) {
          this.mirror(this.world, state, now);
        }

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
    this.tape = new Tape();
    this.drama = new Drama();
    this.replay = "none";
    this.hud.showReplay(null);
    this.tracks.clear();
    this.poses.clear();
    this.guesses.clear();
    this.hud.picker.close();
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

    for (const piece of world.pieces.values()) {
      piece.slingAt = now + 1 + Math.random() * 3;
    }

    for (const unit of world.units.values()) {
      const pose = this.poses.get(unit.id);

      if (pose && unit.bot) {
        Object.assign(unit, { air: 0, face: pose.f, x: pose.x, y: pose.y });
      }
    }
  }

  private newRound(last: number) {
    const now = this.now();
    const seed = nextSeed(this.world?.seed ?? null, Math.random);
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
      felled: {},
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

    this.drama.watch(world, now);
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
          breed: unit.breed,
        });

        return;
      }
    }

    for (const p of this.people()) {
      const was = p.was ?? "";
      const old = was === p.id ? undefined : world.units.get(was);
      const held = world.units.get(p.id) ?? world.units.get(`gone-${was}`) ?? old;

      if (held && !held.bot && held.id === p.id) {
        continue;
      }

      const count = [...world.units.values()].filter((u) => !u.bot).length;
      const spare = [...world.units.values()].filter((u) => u.bot && !isPup(u));

      const seat =
        held ??
        spare.find((u) => u.team === "sheep" && !u.puff) ??
        spare.find((u) => u.team === "sheep") ??
        spare[0];

      if (seat && (count < SEATS || seat === old)) {
        world.reseat(seat, p.id, { bot: false, name: p.name, ...guiseOf(p.picks, seat.team) });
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
      patch.pen = [Math.round(world.worn * 100) / 100, world.shutUntil];
      patch.stones = Object.fromEntries(
        [...world.stones.values()].map((s) => [String(s.id), packStone(s)]),
      );
      patch.felled = Object.fromEntries(
        [...world.felled].map(([tile, back]) => [String(tile), Math.round(back)]),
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
    const pen = arr(state.pen ?? []);
    world.worn = num(pen[0]);
    world.shutUntil = num(pen[1]);
    world.count(now);
    world.felled.clear();

    for (const [key, due] of Object.entries(rec(state.felled))) {
      world.felled.set(Number(key), num(due));
    }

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
        const { crackedUntil, hp, owner, tier, top } = piece;
        Object.assign(known, { crackedUntil, hp, owner, tier, top });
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
      me.hop = null;
      me.air = 0;

      if (!rescued) {
        const { x, y } = this.stoodAt;
        me.x = me.homeX;
        me.y = me.homeY;

        if (!fresh && me.puff) {
          this.view.linger(x, y, now + FLIGHT);
        } else {
          this.view.cut();
        }
      }
    }

    this.stoodAt = { x: me.x, y: me.y };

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

  private dozes(world: World, me: Unit, read: ReturnType<Input["read"]>, now: number) {
    const awake =
      read.act ||
      read.fresh ||
      read.dx !== 0 ||
      read.dy !== 0 ||
      read.cycle !== 0 ||
      read.commands.length + read.picks.length > 0;

    if (awake || me.team !== "wolf") {
      this.touchedAt = now;
    }

    const dozing = now - Math.max(this.touchedAt, world.huntAt) > DOZE;

    if (dozing && !this.dozing) {
      this.hud.shout("A bot hunts for you. Move to take over", now, 2.6);
    }

    this.dozing = dozing;

    return dozing;
  }

  private drive(world: World, now: number, dt: number) {
    const me = this.me();
    const read = this.input.read();

    if (!me || world.win || me.team === "wolf") {
      this.hud.offer("");
    }

    this.pressed = read;

    if (!me || world.win) {
      this.view.ghost(null);

      return;
    }

    const driven = this.autopilot || this.dozes(world, me, read, now);

    if (this.picking) {
      this.view.ghost(null);

      return;
    }

    if (me.hop) {
      this.glide(world, me, now);
    } else if (driven) {
      this.selfDrive(world, me, now, dt);
    } else {
      world.walk(me, read.dx, read.dy, dt, now);
    }

    if (!me.puff && !me.hop) {
      world.unstick(me);
    }

    if (driven) {
      this.hud.offer("");

      return;
    }

    const point = read.aim ? this.view.stage.pick(read.aim.x, read.aim.y) : null;
    const ahead = me.team === "sheep" ? 2.4 : 2;

    const aim = point ?? {
      x: me.x + Math.cos(me.face) * ahead,
      y: me.y + Math.sin(me.face) * ahead,
    };

    this.scrape(read);

    for (const id of read.commands) {
      this.command(world, me, id, now, point);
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
    const stood = new Map([...world.pieces.values()].map((p) => [p.id, p.tier]));
    this.bots.step(world, now, dt, (id) => id !== me.id);

    if (host) {
      return;
    }

    for (const e of world.events.splice(held)) {
      if (e.type === "build" && !this.guesses.has(e.piece.id)) {
        const { id, kind, tier, top, x, y } = e.piece;
        const was = stood.get(id);

        if (was === undefined) {
          world.unsetPiece(id);
          me.gold += PIECES[kind].cost;
          this.build(world, me, kind, { x, y }, now, null);
        } else {
          this.sendBuild(tier > was || top === "" ? kind : top, { x, y }, { id, tier: was });
        }
      } else if (e.type === "swing") {
        this.client.sendToHost("bite", { f: e.face });
      } else if (e.type === "brace") {
        this.client.sendToHost("do", { c: "power0" });
      } else if (e.type === "cast") {
        const s = kitOf(me.breed).indexOf(e.ability);
        this.client.sendToHost("cast", { s, x: e.x, y: e.y });
      } else if (e.type === "buy") {
        this.client.sendToHost("buy", { w: WARES.indexOf(e.ware) });
      }
    }
  }

  private glide(world: World, me: Unit, now: number) {
    const high = me.hop?.high === true;
    World.glide(me, now);

    if (!me.hop) {
      world.unstick(me);

      if (high) {
        this.view.land(me, now);
      }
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
    const menu = buildsOf(me.breed);
    this.pickPiece(menu, read);

    if (me.puff) {
      this.view.ghost(null);
      this.hud.offer("");

      return;
    }

    const kind = menu[this.picked] ?? menu[0];
    const under = world.pieceAt(aim.x, aim.y);
    const onto = under && under.id < GUESS_FROM && World.stacks(kind, under) ? under : null;
    const spot = Game.place(me, kind, aim);
    const purse = { ...me, gold: me.gold - this.spent() };
    const why = world.refusal(purse, kind, spot, now, onto);
    this.view.ghost({ good: why === "", kind, me, onto, reach: BUILD_REACH, spot });
    this.hud.offer(onto ? Game.offerOf(kind, onto) : "");

    if (!read.act) {
      this.paintedAt = { x: -1, y: -1 };
    } else if (why === "") {
      if (now >= me.buildAt && (read.fresh || !onto)) {
        this.build(world, me, kind, spot, now, onto);
        this.paintedAt = spot;
      }
    } else if (read.fresh && (spot.x !== this.paintedAt.x || spot.y !== this.paintedAt.y)) {
      this.refuse(under && under.tier > 2 && why === "blocked" ? "tallest" : why, me, now);
    }
  }

  private pickPiece(menu: readonly PieceKind[], read: ReturnType<Input["read"]>) {
    const turned = read.cycle === 0 ? [] : [this.picked + read.cycle + menu.length];

    for (const slot of [...read.picks.filter((n) => n < menu.length), ...turned]) {
      this.picked = slot % menu.length;
      playClick();
      this.hud.explain(PIECES[menu[this.picked] ?? "stone"]);
    }
  }

  private static offerOf(kind: PieceKind, onto: Piece) {
    const stack = World.stacks(kind, onto);
    const { combo, label } = PIECES[kind];

    if (stack?.raise === true) {
      return `${tapWord()} to add layer ${onto.tier + 1} for ${stack.cost}`;
    }

    return stack ? `${label} on a wall: ${combo}` : "";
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

  private sendBuild(
    kind: PieceKind,
    { x, y }: { x: number; y: number },
    onto: Pick<Piece, "id" | "tier"> | null,
  ) {
    this.client.sendToHost("build", {
      k: PIECE_KINDS.indexOf(kind),
      o: onto?.id ?? 0,
      t: onto?.tier ?? 0,
      x,
      y,
    });
  }

  private build(
    world: World,
    me: Unit,
    kind: PieceKind,
    spot: { x: number; y: number },
    now: number,
    onto: Piece | null,
  ) {
    if (this.client.isHost) {
      world.build(me, kind, spot, now, onto);

      return;
    }

    this.sendBuild(kind, spot, onto);
    me.buildAt = now + 0.18;

    if (onto) {
      return;
    }

    const { cost, hp } = PIECES[kind];
    this.guessSeq += 1;
    const id = GUESS_FROM + this.guessSeq;

    world.setPiece({
      crackedUntil: 0,
      hp,
      hurtAt: 0,
      id,
      kind,
      owner: me.id,
      slingAt: 0,
      stamps: [],
      tier: 1,
      top: "",
      x: spot.x,
      y: spot.y,
    });
    this.guesses.set(id, { at: now, cost });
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

      if (ware) {
        this.hud.explain(WARE_SPECS[ware]);
      }

      if (ware && me.gold >= World.priceOf(me, ware)) {
        if (this.client.isHost) {
          world.buy(me, ware, now);
        } else {
          this.client.sendToHost("buy", { w: slot });
        }
      } else if (ware) {
        this.refuse(World.priceOf(me, ware) === Infinity ? "maxed" : "acorns", me, now);
      }
    }

    if (read.act && read.fresh && now < world.huntAt) {
      this.refuse("not now", me, now);
    }

    const held = me.hop !== null || me.dazedUntil > now;

    if (!read.act || now < world.huntAt || now < this.biteAt || held) {
      return;
    }

    const face = pointed ? Math.atan2(aim.y - me.y, aim.x - me.x) : me.face;
    me.face = face;
    this.biteAt = now + world.biteGap(me, now);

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

  private command(
    world: World,
    me: Unit,
    id: Command,
    now: number,
    point: { x: number; y: number } | null,
  ) {
    if (id.startsWith("learn")) {
      this.learn(world, me, slotOf(id));

      return;
    }

    if (me.puff || now < world.go || (me.team === "wolf" && now < world.huntAt)) {
      this.refuse(me.puff ? "caught" : "not now", me, now);

      return;
    }

    if (id === "leap") {
      this.leap(world, me, now);

      return;
    }

    if (me.team === "wolf") {
      if (id !== "remove") {
        this.cast(world, me, slotOf(id), now, point ?? this.autoAim(world, me));
      }

      return;
    }

    const why = Game.whyNot(world, me, id, now);

    if (why !== "") {
      this.refuse(why, me, now);
    } else if (this.client.isHost) {
      Game.act(world, me, id, now);
    } else {
      this.client.sendToHost("do", { c: id });
    }
  }

  private scrape(read: ReturnType<Input["read"]>) {
    this.walked ||= read.dx !== 0 || read.dy !== 0;

    for (const id of read.commands) {
      this.used.add(id);
    }
  }

  private leap(world: World, me: Unit, now: number) {
    if (me.dazedUntil > now) {
      this.refuse("dazed", me, now);

      return;
    }

    const ready = now >= this.leapAt && !me.hop;
    const spot = ready ? world.leapSpot(me, now) : null;

    if (spot) {
      this.leapAt = now + (me.team === "sheep" ? SHEEP_LEAP_CD : WOLF_LEAP_CD);
      const far = Math.hypot(spot.x - me.x, spot.y - me.y);

      me.hop = {
        at: now,
        high: true,
        time: LEAP_TIME * Math.max(1, far / WOLF_LEAP),
        x0: me.x,
        x1: spot.x,
        y0: me.y,
        y1: spot.y,
      };
      playLeap(this.view.ear(me.x, me.y));
    } else {
      this.refuse(ready ? "blocked" : "resting", me, now);
    }
  }

  private autoAim(world: World, me: Unit) {
    let least = 13;
    let aim = { x: me.x + Math.cos(me.face) * 6, y: me.y + Math.sin(me.face) * 6 };

    for (const u of world.units.values()) {
      const d = Math.hypot(u.x - me.x, u.y - me.y);

      if (u.team === "sheep" && !u.puff && d < least && this.view.shows(u.id)) {
        aim = { x: u.x, y: u.y };
        least = d;
      }
    }

    return aim;
  }

  private cast(world: World, me: Unit, slot: number, now: number, aim: { x: number; y: number }) {
    const why = unable(world, me, slot, now, aim);

    if (why !== "") {
      this.refuse(why, me, now);
    } else if (this.client.isHost) {
      cast(world, me, slot, now, aim);
    } else {
      this.client.sendToHost("cast", { s: slot, x: aim.x, y: aim.y });
    }
  }

  private learn(world: World, me: Unit, slot: number) {
    if (me.team !== "wolf" || !canLearn(me, slot)) {
      return;
    }

    if (this.client.isHost) {
      world.learn(me, slot);
    } else {
      this.client.sendToHost("learn", { s: slot });
    }
  }

  private static whyNot(world: World, me: Unit, id: Command, now: number) {
    if (id === "power0") {
      return now < me.skillAt ? "resting" : "";
    }

    return id === "remove" && ![...world.pieces.values()].some((p) => p.owner === me.id)
      ? "nothing"
      : "";
  }

  private static act(world: World, unit: Unit, id: string, now: number) {
    if (id === "power0") {
      world.brace(unit, now);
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
        const guessed = cue.type === "build" && cue.by === this.id() && cue.n === 0;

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
    Game.asked(world, unit, event, rec(payload), now);
  }

  private static asked(world: World, unit: Unit, event: string, p: JsonRecord, now: number) {
    if (event === "build") {
      const kind = PIECE_KINDS[num(p.k, -1)];
      const onto = world.pieces.get(num(p.o)) ?? null;

      if (kind && buildsOf(unit.breed).includes(kind) && onto?.tier === (num(p.t) || undefined)) {
        unit.buildAt -= 0.07;
        world.build(unit, kind, { x: Math.round(num(p.x)), y: Math.round(num(p.y)) }, now, onto);
      }
    } else if (event === "bite") {
      world.bite(unit, num(p.f), now);
    } else if (event === "cast") {
      cast(world, unit, num(p.s, -1), now, { x: num(p.x), y: num(p.y) });
    } else if (event === "learn") {
      world.learn(unit, num(p.s, -1));
    } else if (event === "buy") {
      const ware = WARES[num(p.w, -1)];

      if (ware) {
        world.buy(unit, ware, now);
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
      b: this.was,
      f: Math.round(me.face * 100) / 100,
      h: this.hunts,
      l: me.life,
      n: this.name,
      r: this.round.id,
      s: packPicks(this.picks),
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

  private static voice(cue: Cue, place: Place) {
    switch (cue.type) {
      case "build": {
        (cue.n > 0 ? playStack : playBuild)(place);
        break;
      }

      case "chop": {
        (cue.n > 0 ? playSmash : playHit)(place);
        break;
      }

      case "work": {
        playWork(cue.kind, place);
        break;
      }

      case "cast": {
        playPower(cue.kind, place);
        break;
      }

      case "feat": {
        if (cue.kind !== "lone") {
          playFeat(place);
        }

        break;
      }

      default: {
        PLAIN.get(cue.type)?.(place);
      }
    }
  }

  private play(cue: Cue, world: World, now: number) {
    const mine = cue.id === this.id() || cue.by === this.id();
    this.tape.hear(cue, now);
    this.view.cue(cue, world, now, this.id());
    Game.voice(cue, this.view.ear(cue.x, cue.y));

    switch (cue.type) {
      case "catch": {
        this.tellCatch(cue, world, now, mine);
        break;
      }

      case "rescue": {
        this.tellRescue(cue, world, now, mine);
        break;
      }

      case "feat": {
        this.tellFeat(cue, world, now);
        break;
      }

      case "shut": {
        this.tellShut(now);
        break;
      }

      case "cast": {
        this.tellCast(cue, world, now);
        break;
      }

      case "shove": {
        this.shoved(cue, now);
        break;
      }

      case "level": {
        if (mine) {
          playLevel();
        }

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

  private tellFeat(cue: Cue, world: World, now: number) {
    const me = this.me();
    const mine = cue.id === this.id();
    const name = this.nameOf(world, cue.id);

    if (cue.kind === "alone") {
      this.hud.shout(`${name} saved the flock!`, now, 2, me?.team === "wolf" ? "bad" : "good");
    } else if (cue.kind === "save" && mine) {
      this.hud.shout("What a rescue!", now, 1.6, "good");
    } else if (cue.kind === "lone") {
      this.fewAt = now;

      if (me?.team === "wolf") {
        this.hud.shout("One sheep left!", now, 2.4, "good");
      } else {
        const who = mine ? "You're" : `${name} is`;
        this.hud.shout(`${who} the last sheep standing!`, now, 2.6, "bad");
      }
    }
  }

  private shoved(cue: Cue, now: number) {
    const me = this.me();

    if (me && cue.id === me.id && !this.client.isHost) {
      me.hop = {
        at: now,
        high: cue.kind === "high",
        time: Math.max(0.05, cue.n),
        x0: me.x,
        x1: cue.x,
        y0: me.y,
        y1: cue.y,
      };
    }
  }

  private tellCast(cue: Cue, world: World, now: number) {
    if (cue.kind === "howl") {
      world.howlUntil = now + (HOWLS[cue.n - 1] ?? 0);
      this.hud.tell("The pack howls: every sheep is in sight", "");
    } else if (cue.kind === "nightfall") {
      world.nightUntil = now + (NIGHTS[cue.n - 1] ?? 0);
      this.hud.shout("Night falls!", now, 1.6, this.me()?.team === "wolf" ? "good" : "bad");
    } else if (cue.kind === "quake" || cue.kind === "hunt") {
      const wolf = this.me()?.team === "wolf";
      this.hud.shout(
        cue.kind === "quake" ? "Quake!" : "The wild hunt!",
        now,
        1.5,
        wolf ? "good" : "bad",
      );
    }
  }

  private nameOf(world: World, id: string, you = "You") {
    return id === this.id() ? you : (world.units.get(id)?.name ?? "Someone");
  }

  private tellCatch(cue: Cue, world: World, now: number, mine: boolean) {
    const lost = cue.id === this.id() ? "lost" : "mine";
    const won = mine ? lost : "";
    this.hud.tell(`${this.nameOf(world, cue.by)} caught ${this.nameOf(world, cue.id, "you")}`, won);

    if (cue.id === this.id()) {
      this.view.stage.kick(0.6);
      this.hud.shout("Caught!", now, 1.3, "bad");

      if ([...world.pieces.values()].some((p) => p.owner === cue.id)) {
        this.hud.tell("Your walls lose half their strength", "mine");
      }
    }
  }

  private warnCamp(world: World, me: Unit | null, now: number) {
    const near = me?.team === "wolf" && Math.hypot(me.x - MID, me.y - MID) < LOITER;
    const due = near && world.held && !world.shut && world.worn > 0.45;

    if (due && !this.toldCamp) {
      this.hud.shout("Move on, or the pen shuts you out", now, 2, "bad");
    }

    this.toldCamp = due;
  }

  private warnRage(world: World, me: Unit | null, now: number) {
    const raging = world.raging(now) && world.win === null;
    const free = !this.hud.shouting || now > world.endAt - RAGE_TIME + 2.5;

    if (raging && !this.toldRage && free) {
      this.toldRage = true;
      playRage();

      if (me?.team === "wolf") {
        this.hud.shout("Enraged! Run and bite faster", now, 2.6, "good");
      } else {
        this.hud.shout("The wolves are enraged! Hold on", now, 2.6, "bad");
      }
    }

    this.toldRage &&= raging;
  }

  private tellShut(now: number) {
    const me = this.me();

    if (me?.team === "wolf") {
      const near = Math.hypot(me.x - MID, me.y - MID) < LOITER;
      this.hud.shout(near ? "The pen shut you out!" : "The pen is shut to wolves", now, 2.4, "bad");
    } else {
      const text =
        me?.puff === true
          ? "Wolves shut out! Help can reach you"
          : "Wolves shut out! Free your friends";

      this.hud.shout(text, now, 2.4, "good");
    }
  }

  private warnFew(world: World, me: Unit | null, now: number) {
    const few = world.few && now > world.huntAt && world.win === null;

    if (few && !this.toldFew && me && !me.puff && now > this.fewAt + 9) {
      this.fewAt = now;
      this.hud.shout(
        me.team === "wolf" ? "Last ones! You can smell them" : "Last ones! They can smell you",
        now,
        2.4,
        me.team === "wolf" ? "good" : "bad",
      );
    }

    this.toldFew = few;
  }

  private tellRescue(cue: Cue, world: World, now: number, mine: boolean) {
    this.hud.tell(
      `${this.nameOf(world, cue.by)} freed ${this.nameOf(world, cue.id, "you")}`,
      mine ? "mine" : "",
    );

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

    if (phase === "waiting") {
      this.hud.shout(world.field.name, now, 2.8);
    } else if (phase === "hiding") {
      const sheep = me?.team !== "wolf";
      this.hud.shout(
        sheep ? "You're a sheep. Run and build!" : "You're a wolf. Shop, then hunt!",
        now,
        2,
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

  private finished(now: number) {
    return this.round !== null && this.round.win !== "" && now > this.round.end + 1.6;
  }

  private show(world: World, now: number, dt: number) {
    const me = this.me();

    if (!this.started) {
      this.showDemo(dt);

      return;
    }

    this.announcePhase(world, now, me);

    this.warnCamp(world, me, now);
    this.warnRage(world, me, now);
    this.warnFew(world, me, now);
    const over = this.finished(now);

    if (this.picking) {
      this.showLineup(this.picking, dt);
    } else if (over && this.rerun(world, now, dt)) {
      return;
    } else if (over && world.win) {
      this.view.curtain(world, me, now, dt);
    } else {
      this.view.frame(world, this.poses, me, now, dt, me?.hop?.high === true ? 1 : 0);
    }

    const cool = me?.team === "wolf" ? WOLF_LEAP_CD : SHEEP_LEAP_CD;
    this.hud.update(
      world,
      now,
      me
        ? {
            gold: me.gold - this.spent(),
            leapReady: Math.min(1, 1 - (this.leapAt - now) / cool),
            picked: this.picked,
            priceOf: (slot) =>
              me.team === "sheep"
                ? PIECES[buildsOf(me.breed)[slot] ?? "stone"].cost
                : World.priceOf(me, WARES[slot] ?? "fangs"),
            now,
            skillReady: Math.min(1, 1 - (me.skillAt - now) / BRACE_CD),
            unit: me,
          }
        : null,
    );
    this.coax(world, me, now, dt);
    this.hud.showResults(over ? world : null, me, (this.round?.end ?? 0) + RESULTS_TIME - now);
    const threat = me ? Game.nearestFoe(world, me) : 99;
    tickMusic(now > world.huntAt && threat < 11 ? 1 - threat / 11 : 0);
  }

  private rerun(world: World, now: number, dt: number) {
    if (this.replay === "shown") {
      return false;
    }

    const fresh = this.replay === "none";

    if (this.replay === "none") {
      const clip = this.tape.finish();

      if (!clip) {
        this.replay = "shown";

        return false;
      }

      this.replay = new Replay(clip, world, now);
      this.hud.showReplay(this.caption(world, clip.feat));
      playRewind();
    }

    const { replay } = this;
    const skips = this.pressed.fresh || this.pressed.commands.length > 0;

    if (replay.over || (skips && !fresh)) {
      this.replay = "shown";
      this.hud.showReplay(null);

      return false;
    }

    const { feat, push } = replay;
    const step = replay.step(dt);

    for (const cue of step.cues) {
      this.view.cue(cue, replay.world, step.now, "");
      Game.voice(cue, this.view.ear(cue.x, cue.y));
    }

    this.view.again(replay.world, step.poses, {
      by: feat.by,
      dt: step.dt,
      fresh,
      id: feat.id,
      now: step.now,
      push,
      real: dt,
    });

    return true;
  }

  private caption(world: World, { by, id, kind }: Cue) {
    const hero = this.nameOf(world, id);
    const other = this.nameOf(world, by, "you");

    switch (kind) {
      case "dodge": {
        return `${hero} slipped away from ${other}`;
      }

      case "save": {
        return `${hero} freed ${other} right by a wolf`;
      }

      case "alone": {
        return `${hero} saved the flock, freeing ${other}`;
      }

      case "hold": {
        return `${hero} held out alone until the bell`;
      }

      default: {
        return `${hero} caught the last sheep, ${other}`;
      }
    }
  }

  private coax(world: World, me: Unit | null, now: number, dt: number) {
    this.hud.waitFor(
      me ? Game.nearestFriend(world, me) : null,
      this.view.lingering ? null : me,
      world.shutUntil - now,
    );
    const pace = this.hud.faded ? 0.3 : 1;
    const { shouting } = this.hud;
    this.hud.teach(me ? this.coach.say(this.tips(world, me, now), dt * pace, !shouting) : "");
    this.hud.cue(IS_TOUCH && me !== null && !this.walked && now > world.go && !me.puff);
  }

  private static nearestFriend(world: World, me: Unit) {
    let best: Unit | null = null;
    let least = Infinity;

    for (const u of world.units.values()) {
      const d = Math.hypot(u.x - me.x, u.y - me.y);

      if (u.team === "sheep" && !u.puff && u.id !== me.id && d < least) {
        best = u;
        least = d;
      }
    }

    return best;
  }

  private dreams(me: Unit) {
    const kind = buildsOf(me.breed)[this.picked];

    return kind !== undefined && PIECES[kind].role === "ultimate";
  }

  private tips(world: World, me: Unit, now: number) {
    if (world.win || now < world.go) {
      const none: Tip[] = [];

      return none;
    }

    return me.team === "wolf" ? Game.wolfTips(world, me, now) : this.sheepTips(world, me, now);
  }

  private static wolfTips(world: World, me: Unit, now: number) {
    const { combo, kit } = WOLF[wolfBreed(me.breed)];
    const slot = [3, 0, 1, 2].find((i) => canLearn(me, i));
    const key = POWER_KEYS[slot ?? 0] ?? "";
    const { label } = ABILITY_SPECS[kit[slot ?? 0] ?? "slam"];

    return [
      {
        id: "shop",
        text: "The sheep are hiding. Spend your acorns while you wait.",
        wants: now < world.huntAt,
      },
      {
        id: `level-${slot ?? 0}`,
        text: IS_TOUCH ? `Level up: tap + on ${label}` : `Level up: Shift + ${key} for ${label}`,
        wants: slot !== undefined && pointsOf(me) > 0,
      },
      {
        done: me.smashed > 0,
        id: "smash",
        text: "You don't fit through one-tile gaps. Bite walls and trees to break them.",
        wants: now > world.huntAt,
      },
      {
        id: "pen",
        text: "Don't sit at the pen. When its ring fills up, it throws the whole pack out.",
        wants: world.held && world.worn > 0.2 && World.ringed(me),
      },
      { id: "combo", text: combo, wants: me.ranks.filter((n) => n > 0).length > 1 },
    ];
  }

  private sheepTips(world: World, me: Unit, now: number) {
    const mine = [...world.pieces.values()].filter((p) => p.owner === me.id);
    const out = Math.hypot(me.x - MID, me.y - MID);
    const hiding = now < world.huntAt;
    const free = !me.puff;
    const penned = [...world.units.values()].some((u) => u.puff);

    return [
      {
        id: "den",
        text: "The wolves wake up right here! Run the other way.",
        urgent: true,
        wants: hiding && Math.hypot(me.x - world.den.x, me.y - world.den.y) < DEN_NEAR,
      },
      {
        done: mine.length > 1,
        id: "move",
        text: IS_TOUCH
          ? "Drag to run. Tap with your other hand to build."
          : "Run with WASD or the arrows. Click to build.",
        wants: free,
      },
      {
        id: "gap",
        text: "Wall yourself in, but leave gaps one tile wide. You fit through, wolves don't.",
        wants: free,
      },
      {
        id: "far",
        text: "Build where you can't see the pen. Wolves keep coming back to it.",
        wants: free && !penned && out < FAR_ENOUGH,
      },
      {
        id: "dream",
        text: "Build walls first. An ultimate with no walls round it soon falls.",
        wants: mine.length < 8 && this.dreams(me),
      },
      {
        done: me.saves > 0,
        id: "free",
        text: "A friend is in the pen, in the middle. Touch them to free them, but look out for wolves.",
        wants: free && penned,
      },
      ...KEY_TIPS.map(({ id, key, text, touch }) => ({
        done: this.used.has(id),
        id,
        text: `${IS_TOUCH ? touch : key} ${text}.`,
        wants: free && !hiding,
      })),
      {
        done: mine.some((p) => p.tier > 1 || isRaised(p)),
        id: "stack",
        text: `${tapWord()} a wall again to make it taller. Buildings on top of walls get stronger.`,
        wants: free && mine.length > 2,
      },
    ];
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
