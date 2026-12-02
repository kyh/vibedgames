import { Interpolator, RemoteClock, lerp, lerpAngle } from "@vibedgames/multiplayer";
import type { JsonRecord, JsonValue, MultiplayerClient } from "@vibedgames/multiplayer";
import * as THREE from "three";

import {
  playBeep,
  playBoom,
  playClick,
  playFanfare,
  playKnockout,
  playPickup,
  playPlace,
  playWarn,
  playZone,
} from "./audio/sfx.ts";
import type { Input } from "./input.ts";
import { arr, kindIndex, kindOf, num, packBots, readRound, rec, str, unpackBots } from "./net/wire.ts";
import type { RoundInfo } from "./net/wire.ts";
import { BoardView } from "./render/board.ts";
import { BUILDS, Character, Marker, SKINS, buildOf, coatOf } from "./render/characters.ts";
import { COAT_NAMES } from "./render/palette.ts";
import { Fx } from "./render/fx.ts";
import type { Stage } from "./render/stage.ts";
import { Things } from "./render/things.ts";
import {
  BODY_SEND_HZ,
  BOT_SEND_HZ,
  COUNTDOWN,
  FUSE,
  GRID,
  GUEST_QUIET_MS,
  LATE_JOIN,
  MATCH_SIZE,
  MAX_DT,
  MAX_RANGE,
  RESULTS_TIME,
  START_RANGE,
  VICTORY_TIME,
  ZONE_START,
  ZONE_WARN,
} from "./shared/constants.ts";
import { Bots } from "./sim/bot.ts";
import { CELL, idx } from "./sim/map.ts";
import { fillSeats, seatBodies, stepHost } from "./sim/match.ts";
import type { Seat } from "./sim/match.ts";
import { World, cellX, cellY, grant, newBody } from "./sim/world.ts";
import type { Body, WorldEvent } from "./sim/world.ts";
import { centreRing, lastRing, openRing, ringStart } from "./sim/zone.ts";
import type { Hud } from "./ui/hud.ts";

interface Pose { x: number; y: number; f: number }

const lerpPose = (p: Pose, q: Pose, k: number): Pose => ({ f: lerpAngle(p.f, q.f, k), x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k) });

const PITCH = THREE.MathUtils.degToRad(57);
const NEAR_DIST = 15.5;
const FAR_DIST = 34;

export interface GameDiagnostics {
  phase: "title" | "countdown" | "playing" | "dead" | "won" | "results";
  alive: number;
  me: { x: number; y: number; alive: boolean; bombs: number; range: number; speed: number; kills: number } | null;
  inDanger: boolean;
  bombs: number;
  host: boolean;
  round: string;
  zoneRing: number;
}

/** Server time before the first clock probe reads near zero: nothing is timed off it until it lands. */
const CLOCK_SANE = 1e9;

export class Game {
  private world: World | null = null;
  private round: RoundInfo | null = null;
  private readonly bots = new Bots();
  private readonly board = new BoardView(GRID);
  private readonly fx = new Fx();
  private readonly things = new Things();
  private readonly marker = new Marker();
  private readonly chars = new Map<string, Character>();
  private readonly remote = new Map<string, Interpolator<Pose>>();
  private readonly botClock = new RemoteClock();
  private readonly lastPose = new Map<string, Pose>();
  private readonly hiddenPickups = new Set<number>();
  private readonly pending = new Map<number, { cell: number; at: number }>();
  private predictSeq = 0;
  private wasHost = false;
  private started = false;
  private skin = 0;
  readonly name: string;
  private me: Body | null = null;
  private sendAcc = 0;
  private announcedAt = 0;
  private botAcc = 0;
  private readonly dirty = new Set<string>();
  private lastFrame = 0;
  private readonly camPos = new THREE.Vector3(GRID / 2, 30, GRID / 2 + 18);
  private readonly camLook = new THREE.Vector3(GRID / 2, 0, GRID / 2);
  private camDist = FAR_DIST;
  private shake = 0;
  private watch: string | null = null;
  private lastCount = -1;
  private warnedRing = 0;
  private victoryAt = 0;
  private readonly seenDead = new Set<string>();
  private hostOut: { bombs: JsonRecord; fires: JsonRecord; picks: JsonRecord; open: JsonRecord; graves: JsonRecord; dead: JsonRecord; seats: JsonRecord } = {
    bombs: {},
    dead: {},
    fires: {},
    graves: {},
    open: {},
    picks: {},
    seats: {},
  };
  private titleSpin = 0;
  private simAt = 0;
  /** Let the bot brain drive the local body (trailers, captures, `?auto=1`). */
  autopilot = false;
  private preview: Character | null = null;

  private readonly stage: Stage;
  private readonly client: MultiplayerClient;
  private readonly input: Input;
  private readonly hud: Hud;

  constructor(stage: Stage, client: MultiplayerClient, input: Input, hud: Hud, options: { skin: number; name: string }) {
    this.stage = stage;
    this.client = client;
    this.input = input;
    this.hud = hud;
    this.skin = options.skin;
    this.name = options.name;
    const { scene } = stage;
    scene.add(this.board.group, this.things.group, this.fx.group, this.marker.root);
    this.showPreview();
    this.titleWorld = new World(Math.floor(Math.random() * 1e9), MATCH_SIZE, Infinity, GRID);
    this.board.build(this.titleWorld);
  }

  private readonly titleWorld: World;

  get skinName() {
    const coat = COAT_NAMES[Math.floor(this.skin / BUILDS.length) % COAT_NAMES.length] ?? COAT_NAMES[0];

    return `${coat} ${buildOf(this.skin).toUpperCase()}`;
  }

  get currentSkin() {
    return this.skin;
  }

  cycleSkin(step: number) {
    this.skin = (this.skin + step + SKINS) % SKINS;
    playClick();
    this.showPreview();
  }

  private showPreview() {
    this.preview?.dispose();
    this.preview = new Character(this.skin);
    this.stage.scene.add(this.preview.root);
  }

  /** The title's PLAY: join the round (or wait for the next). */
  start() {
    this.started = true;
    this.preview?.dispose();
    this.preview = null;
    this.client.updateMyState({ n: this.name, s: this.skin });
  }

  get playing() {
    return this.started;
  }

  private now() {
    return this.client.serverNow() / 1000;
  }

  private id() {
    return this.client.playerId ?? "";
  }


  private seatsFromState(state: JsonRecord): Seat[] {
    const seats: Seat[] = [];

    for (const [id, v] of Object.entries(rec(state.seats))) {
      const a = arr(v);
      seats.push({ bot: num(a[2]) === 1, id, name: str(a[0], "Kid"), skin: num(a[1]) });
    }

    return seats;
  }

  private enterRound(info: RoundInfo, state: JsonRecord) {
    this.round = info;
    const world = new World(info.seed, info.size, info.go / 1000, GRID);
    const seats = this.seatsFromState(state);
    seatBodies(world, seats);

    for (const [id, v] of Object.entries(rec(state.seats))) {
      const a = arr(v);
      const body = world.bodies.get(id);

      if (body && a.length >= 5) {
        body.x = num(a[3], body.x);
        body.y = num(a[4], body.y);
      }
    }

    this.world = world;
    this.board.build(world);
    this.things.reset();

    for (const c of this.chars.values()) {
      c.dispose();
    }

    this.chars.clear();
    this.remote.clear();
    this.lastPose.clear();
    this.hiddenPickups.clear();
    this.pending.clear();
    this.seenDead.clear();
    this.bots.reset();
    this.me = world.bodies.get(this.id()) ?? null;
    this.watch = null;
    this.lastCount = -1;
    this.warnedRing = 0;
    this.victoryAt = 0;
    this.hostOut = { bombs: {}, dead: {}, fires: {}, graves: {}, open: {}, picks: {}, seats: rec(state.seats) };
    this.hud.showResults(null, 0);
    this.hud.setCaption(null);
    this.camDist = FAR_DIST;
  }

  private standing(world: World, me: Body, won: boolean) {
    const ownBomb = me.killer === me.id;

    return {
      field: world.bodies.size,
      killer: me.killer !== null && !ownBomb ? (world.bodies.get(me.killer)?.name ?? null) : null,
      kills: me.kills,
      ownBomb,
      place: me.alive ? 1 : me.place,
      restart: this.client.isHost && this.alone(),
      won,
    };
  }

  /** No other person is in the room: this player can restart whenever they like. */
  private alone() {
    return Object.keys(this.client.players).every((id) => id === this.id());
  }

  private anyoneReady() {
    return (
      this.started ||
      Object.entries(this.client.players).some(([id, player]) => id !== this.id() && str(rec(player.state).n) !== "")
    );
  }

  /** The results card's NEW ROUND: only when nobody else is waiting on this round. */
  again() {
    if (this.client.isHost && this.alone() && this.started) {
      this.hostNewRound();
    }
  }

  /** Becoming host mid-round: carry on from the shared maps, not from empty ones. */
  private takeOver(state: JsonRecord, now: number) {
    this.hostOut = {
      bombs: { ...rec(state.bombs) },
      dead: { ...rec(state.dead) },
      fires: { ...rec(state.fires) },
      graves: { ...rec(state.graves) },
      open: { ...rec(state.open) },
      picks: { ...rec(state.picks) },
      seats: { ...rec(state.seats) },
    };
    this.simAt = now;
  }

  private hostNewRound() {
    const now = this.client.serverNow();
    const seed = Math.floor(Math.random() * 2 ** 31);
    const people: Seat[] = [];

    for (const [id, player] of Object.entries(this.client.players)) {
      const s = rec(player.state);

      if (id === this.id() ? this.started : str(s.n) !== "") {
        people.push({ bot: false, id, name: str(s.n, "Kid"), skin: num(s.s) % SKINS });
      }
    }

    const seats = fillSeats(people.slice(0, MATCH_SIZE), MATCH_SIZE, SKINS, seed);
    const seatRec: JsonRecord = {};

    for (const seat of seats) {
      seatRec[seat.id] = [seat.name, seat.skin, seat.bot ? 1 : 0];
    }

    const round: JsonRecord = {
      end: 0,
      go: Math.round(now + (COUNTDOWN + 1.2) * 1000),
      id: seed.toString(36),
      seed,
      size: MATCH_SIZE,
      win: "",
    };

    this.client.updateSharedState((prev) => ({
      ...prev,
      bombs: {},
      bt: 0,
      bots: "",
      dead: {},
      fires: {},
      graves: {},
      open: {},
      picks: {},
      round,
      seats: seatRec,
    }));
    const info = readRound(this.client.sharedState);

    if (info) {
      this.enterRound(info, this.client.sharedState);
    }
  }


  frame(realDt: number) {
    const dt = Math.min(MAX_DT, realDt);
    const now = this.now();

    if (now < CLOCK_SANE) {
      this.draw(now, dt);

      return;
    }
    const state = this.client.sharedState;
    const info = readRound(state);
    const host = this.client.isHost;

    if (host !== this.wasHost) {
      this.wasHost = host;
      this.botClock.relearn();

      if (host && this.world) {
        this.world.reseed(Math.floor(Math.random() * 2 ** 31));
        this.takeOver(state, now);
      }
    }

    if (info && info.id !== this.round?.id) {
      const stale = host && now * 1000 - info.go > 5000;

      if (stale && this.anyoneReady()) {
        this.hostNewRound();
      } else {
        this.enterRound(info, state);
      }
    }

    if (host && this.anyoneReady() && (!info || (info.end > 0 && now * 1000 > info.end + (VICTORY_TIME + RESULTS_TIME) * 1000))) {
      this.hostNewRound();
    }

    const {world} = this;

    if (world && this.round) {
      if (!host) {
        this.mirror(world, state, now);
      }

      this.joinIfLate(world, state, now, host);
      this.driveMe(world, now, dt, host);

      if (host) {
        let t = Math.max(this.simAt, now - 1.6);

        while (t < now - 1e-6) {
          const h = Math.min(1 / 30, now - t);
          t += h;
          this.hostStep(world, t, h);
        }

        this.simAt = now;
      } else {
        world.fallZone(now);
        world.cool(now);
      }

      this.handleEvents(world.drain(), now);
      this.sendMe(now, dt);
      this.roundFlow(world, now, host);
    } else {
      this.sendMe(now, dt);
    }

    this.draw(now, dt);
    this.lastFrame = now;
  }

  private joinIfLate(world: World, state: JsonRecord, now: number, host: boolean) {
    if (!host || !this.round) {
      return;
    }

    if (now - world.go > LATE_JOIN || this.round.end > 0) {
      return;
    }

    for (const [id, player] of Object.entries(this.client.players)) {
      if (world.bodies.has(id)) {
        continue;
      }

      const s = rec(player.state);
      const ready = id === this.id() ? this.started : str(s.n) !== "";

      if (!ready) {
        continue;
      }

      const danger = new Set<number>();

      for (const bomb of world.bombs.values()) {
        for (const cell of world.blastCells(bomb).cells) {
          danger.add(cell);
        }
      }

      const safe = (b: Body) =>
        !danger.has(world.bombCell(b)) && world.burning(b.x, b.y, now) === undefined && !world.crushed(b.x, b.y, now + 8);
      const bot = [...world.bodies.values()].find((b) => b.bot && b.alive && safe(b));

      if (!bot) {
        return;
      }

      world.bodies.delete(bot.id);
      this.bots.forget(bot.id);

      for (const bomb of world.bombs.values()) {
        if (bomb.owner === bot.id) {
          bomb.owner = id;
        }
      }

      this.chars.get(bot.id)?.dispose();
      this.chars.delete(bot.id);
      const x = Math.round(bot.x);
      const y = Math.round(bot.y);
      const body = newBody(id, str(s.n, "Kid"), num(s.s) % SKINS, false, x, y);
      world.bodies.set(id, body);
      const seats = { ...rec(state.seats) };
      delete seats[bot.id];
      seats[id] = [body.name, body.skin, 0, x, y];
      this.hostOut.seats = seats;
      this.client.updateSharedState({ seats });

      if (id === this.id()) {
        this.me = body;
      }
    }
  }

  private mirror(world: World, state: JsonRecord, now: number) {
    const seats = rec(state.seats);

    for (const [id, v] of Object.entries(seats)) {
      if (!world.bodies.has(id)) {
        const a = arr(v);
        world.bodies.set(id, newBody(id, str(a[0], "Kid"), num(a[1]), num(a[2]) === 1, num(a[3]), num(a[4])));

        if (id === this.id()) {
          this.me = world.bodies.get(id) ?? null;
        }
      }
    }

    for (const id of world.bodies.keys()) {
      if (!(id in seats)) {
        world.bodies.delete(id);
        this.chars.get(id)?.dispose();
        this.chars.delete(id);
      }
    }

    const graves = rec(state.graves);

    for (const key of Object.keys(rec(state.open))) {
      const cell = Number(key);
      const kind = world.cells[cell];

      if (kind === CELL.crate || (kind === CELL.grave && !(key in graves))) {
        world.openCell(cell);
      }
    }

    for (const [key, owner] of Object.entries(graves)) {
      const cell = Number(key);

      if (!world.graves.has(cell) && world.cells[cell] === CELL.floor) {
        world.cells[cell] = CELL.grave;
        world.graves.set(cell, str(owner));
      }
    }

    for (const [key, v] of Object.entries(rec(state.fires))) {
      const id = Number(key);

      if (world.fires.has(id) || id < world.nextId - 4096) {
        continue;
      }

      const a = arr(v);
      const at = num(a[0]) / 1000;

      if (at + 1 < now) {
        world.nextId = Math.max(world.nextId, id + 1);
        continue;
      }

      const cells = a.slice(3).map((c) => num(c));
      world.applyFire({ at, cells, center: num(a[2]), id, owner: str(a[1]) }, false);
    }

    const bombs = rec(state.bombs);

    for (const [id, bomb] of world.bombs) {
      if (id > 0 && !(String(id) in bombs)) {
        world.bombs.delete(id);
      }
    }

    for (const [key, v] of Object.entries(bombs)) {
      const id = Number(key);
      const a = arr(v);
      const cell = num(a[0]);
      const owner = str(a[2]);
      const at = num(a[4]) / 1000;
      const known = world.bombs.get(id);

      if (known) {
        known.at = at;
        continue;
      }

      for (const [pid, p] of this.pending) {
        if (p.cell === cell && owner === this.id()) {
          world.bombs.delete(-pid);
          this.pending.delete(pid);
        }
      }

      world.placeBomb(owner, cell, num(a[1]), num(a[3]) / 1000, id, at);
      world.events.pop();
    }

    for (const [pid, p] of this.pending) {
      if (now - p.at > 0.9) {
        world.bombs.delete(-pid);
        this.pending.delete(pid);
      }
    }

    const picks = rec(state.picks);

    for (const id of world.pickups.keys()) {
      if (!(String(id) in picks)) {
        world.pickups.delete(id);
      }
    }

    for (const [key, v] of Object.entries(picks)) {
      const id = Number(key);

      if (!world.pickups.has(id)) {
        const a = arr(v);
        world.dropPickup(num(a[0]), num(a[2]), num(a[3]) / 1000, kindOf(num(a[1])), id);
      }
    }

    for (const [id, v] of Object.entries(rec(state.dead))) {
      const body = world.bodies.get(id);

      if (!body || !body.alive || id === this.id()) {
        continue;
      }

      const a = arr(v);
      world.kill(body, num(a[2]) / 1000, str(a[1]) || null, num(a[3]) === 1 ? "zone" : "fire", false);
      body.place = num(a[0], body.place);
    }

    const packed = str(state.bots);
    const bt = num(state.bt);
    const botIds = [...world.bodies.values()].filter((b) => b.bot).map((b) => b.id);
    const poses = unpackBots(packed);

    for (const [i, id] of botIds.entries()) {
      const pose = poses[i];

      if (!pose || bt === 0) {
        continue;
      }

      let interp = this.remote.get(id);

      if (!interp) {
        interp = new Interpolator<Pose>({ clock: this.botClock, delayMs: 100, lerp: lerpPose });
        this.remote.set(id, interp);
      }

      interp.push(bt, { f: pose.face, x: pose.x, y: pose.y });
      const body = world.bodies.get(id);

      if (body?.alive === true) {
        body.x = pose.x;
        body.y = pose.y;
        body.face = pose.face;
      }
    }

    for (const [id, player] of Object.entries(this.client.players)) {
      const body = world.bodies.get(id);
      const s = rec(player.state);

      if (body?.alive === true && id !== this.id() && str(s.r) === this.round?.id) {
        body.x = num(s.x, body.x);
        body.y = num(s.y, body.y);
      }
    }
  }

  private driveMe(world: World, now: number, dt: number, host: boolean) {
    const {me} = this;

    if (!me) {
      this.input.read();

      return;
    }

    const live = me.alive && now >= world.go && this.round?.end === 0;
    const read = this.input.read();
    const { bomb, dx, dy } = this.autopilot && me.alive && now >= world.go ? this.bots.advise(world, me, now) : read;

    if (live) {
      let left = Math.min(0.25, Math.max(dt, now - (this.lastFrame || now)));

      while (left > 1e-6) {
        const h = Math.min(1 / 30, left);
        world.move(me, dx, dy, h);
        left -= h;
      }

      if (bomb && world.canBomb(me)) {
        const cell = world.bombCell(me);

        if (host) {
          world.placeBomb(me.id, cell, me.range, now);
        } else {
          this.predictSeq += 1;
          this.pending.set(this.predictSeq, { at: now, cell });
          world.placeBomb(me.id, cell, me.range, now, -this.predictSeq);
          this.client.sendToHost("bomb", { c: cell, r: me.range });
        }
      }

      if (host) {
        world.collect(me, now);
      } else {
        const cell = world.bombCell(me);
        const pickup = world.pickupAt(cell);

        if (pickup && !this.hiddenPickups.has(pickup.id) && pickup.at <= now) {
          world.collect(me, now);
          this.hiddenPickups.add(pickup.id);
          this.client.sendToHost("take", { id: pickup.id });
        }
      }
    } else {
      me.pace = 0;
    }

    if (!host && me.alive && this.round?.end === 0) {
      world.judge(now, [me], false);

      if (!me.alive) {
        this.client.sendToHost("died", { c: me.killer === null ? 1 : 0, k: me.killer ?? "", x: me.x, y: me.y });
      }
    }
  }

  /** Room events: guests' intents, read only by the host. */
  onRoomEvent(event: string, payload: JsonValue, from: string) {
    const {world} = this;

    if (!world || !this.client.isHost) {
      return;
    }

    const p = rec(payload);
    const body = world.bodies.get(from);

    if (!body || body.bot) {
      return;
    }

    const now = this.now();

    if (event === "bomb" && body.alive) {
      const cell = num(p.c, -1);

      if (cell >= 0 && world.cells[cell] === CELL.floor && !world.bombAt(cell) && world.activeBombs(from) < body.bombs + 1) {
        body.range = Math.max(body.range, Math.min(MAX_RANGE, num(p.r, START_RANGE)));
        world.placeBomb(from, cell, body.range, now);
      }
    } else if (event === "take") {
      const id = num(p.id, -1);
      const pickup = world.pickups.get(id);

      if (pickup && body.alive) {
        world.pickups.delete(id);
        grant(body, pickup.kind);
        world.events.push({ body: from, pickup, type: "take" });
      }
    } else if (event === "died" && body.alive) {
      body.x = num(p.x, body.x);
      body.y = num(p.y, body.y);
      world.kill(body, now, str(p.k) || null, num(p.c) === 1 ? "zone" : "fire", true);
    }
  }

  private hostStep(world: World, now: number, dt: number) {
    for (const [id, player] of Object.entries(this.client.players)) {
      const body = world.bodies.get(id);

      if (!body || id === this.id()) {
        continue;
      }

      const s = rec(player.state);

      if (str(s.r) === this.round?.id) {
        body.x = num(s.x, body.x);
        body.y = num(s.y, body.y);
      }
    }

    const live = this.round?.end === 0;
    stepHost(world, this.bots, now, dt, this.me ? [this.me] : [], live);

    if (live) {
      this.judgeGuests(world, now);
    }

    this.botAcc += dt;

    if (this.botAcc >= 1 / BOT_SEND_HZ && Math.abs(now - this.now()) < 0.05) {
      this.botAcc = 0;
      const bots = [...world.bodies.values()].filter((b) => b.bot);
      this.client.updateSharedState({ bots: packBots(bots), bt: Math.round(this.client.serverNow()) });
    }
  }

  /**
   * Guests judge their own blasts, but a guest whose tab stops (hidden, frozen,
   * gone) can't: the host takes anyone who has left, gone quiet or been crushed.
   */
  private judgeGuests(world: World, now: number) {
    const fallen: Body[] = [];

    for (const body of world.bodies.values()) {
      if (body.bot || !body.alive || body.id === this.id()) {
        continue;
      }

      const player = this.client.players[body.id];
      const stamp = player ? num(rec(player.state).t) : 0;
      const quiet = now > world.go + 5 && this.client.serverNow() - stamp > GUEST_QUIET_MS;

      if (!player || quiet || world.crushed(body.x, body.y, now)) {
        world.kill(body, now, null, "zone", true);
        fallen.push(body);
      }
    }

    for (const body of fallen) {
      body.place = world.alive() + 1;
    }
  }

  private hostWrite(world: World, events: WorldEvent[]) {
    const out = this.hostOut;
    const touched = new Set<keyof typeof out>();
    const ms = (t: number) => Math.round(t * 1000);

    for (const e of events) {
      if (e.type === "bomb") {
        out.bombs = { ...out.bombs, [e.bomb.id]: [e.bomb.cell, e.bomb.range, e.bomb.owner, ms(e.bomb.set), ms(e.bomb.at)] };
        touched.add("bombs");
      } else if (e.type === "fire") {
        const bombs = { ...out.bombs };

        for (const key of Object.keys(bombs)) {
          if (!world.bombs.has(Number(key))) {
            delete bombs[key];
          }
        }

        out.bombs = bombs;
        const fires: JsonRecord = {};

        for (const [key, v] of Object.entries(out.fires)) {
          if (num(arr(v)[0]) > ms(e.fire.at) - 2000) {
            fires[key] = v;
          }
        }

        fires[e.fire.id] = [ms(e.fire.at), e.fire.owner, e.fire.center, ...e.fire.cells];
        out.fires = fires;
        touched.add("bombs");
        touched.add("fires");
      } else if (e.type === "crate") {
        out.open = { ...out.open, [e.cell]: 1 };
        const graves = { ...out.graves };
        delete graves[e.cell];
        out.graves = graves;
        touched.add("open");
        touched.add("graves");
      } else if (e.type === "pickup") {
        out.picks = { ...out.picks, [e.pickup.id]: [e.pickup.cell, kindIndex(e.pickup.kind), e.pickup.from, ms(e.pickup.at)] };
        touched.add("picks");
      } else if (e.type === "take" || e.type === "burn-pickup") {
        const picks = { ...out.picks };
        delete picks[e.pickup.id];
        out.picks = picks;
        touched.add("picks");
      } else if (e.type === "death") {
        out.dead = { ...out.dead, [e.body.id]: [e.body.place, e.body.killer ?? "", ms(e.body.diedAt), e.cause === "zone" ? 1 : 0] };
        touched.add("dead");
        const graves: JsonRecord = {};

        for (const [cell, owner] of world.graves) {
          graves[cell] = owner;
        }

        out.graves = graves;
        touched.add("graves");
      } else if (e.type === "zone") {
        const graves = { ...out.graves };

        if (e.cell in graves) {
          delete graves[e.cell];
          out.graves = graves;
          touched.add("graves");
        }

        const bombs = { ...out.bombs };

        for (const key of Object.keys(bombs)) {
          if (!world.bombs.has(Number(key))) {
            delete bombs[key];
            touched.add("bombs");
          }
        }

        out.bombs = bombs;
        const picks = { ...out.picks };

        for (const key of Object.keys(picks)) {
          if (!world.pickups.has(Number(key))) {
            delete picks[key];
            touched.add("picks");
          }
        }

        out.picks = picks;
      }
    }

    for (const bomb of world.bombs.values()) {
      const row = arr(out.bombs[bomb.id]);

      if (row.length > 0 && num(row[4]) !== ms(bomb.at)) {
        out.bombs = { ...out.bombs, [bomb.id]: [bomb.cell, bomb.range, bomb.owner, ms(bomb.set), ms(bomb.at)] };
        touched.add("bombs");
      }
    }

    if (touched.size > 0) {
      const patch: JsonRecord = {};

      for (const key of touched) {
        patch[key] = out[key];
      }

      this.client.updateSharedState(patch);
    }
  }

  private sendMe(now: number, dt: number) {
    const {me} = this;
    this.sendAcc += dt;

    if (!me || !this.round) {
      if (this.started && now - this.announcedAt > 0.5) {
        this.announcedAt = now;
        this.client.updateMyState({ n: this.name, s: this.skin });
      }

      return;
    }

    if (this.sendAcc < 1 / BODY_SEND_HZ) {
      return;
    }

    this.sendAcc = 0;
    this.client.updateMyState({
      a: me.alive ? 1 : 0,
      f: Math.round(me.face * 100) / 100,
      n: this.name,
      r: this.round.id,
      s: this.skin,
      t: Math.round(this.client.serverNow()),
      x: Math.round(me.x * 100) / 100,
      y: Math.round(me.y * 100) / 100,
    });
  }

  private roundFlow(world: World, now: number, host: boolean) {
    const {round} = this;

    if (!round) {
      return;
    }

    const toGo = world.go - now;

    if (toGo > 0) {
      const n = Math.ceil(toGo);

      if (n !== this.lastCount && n <= COUNTDOWN) {
        this.lastCount = n;
        this.hud.bigWord(String(n), now, 0.8);
        playBeep(false);
      }
    } else if (this.lastCount > 0) {
      this.lastCount = 0;
      this.hud.bigWord("KABLAM!", now, 1.1);
      playBeep(true);
    }

    if (host && round.end === 0 && now > world.go) {
      const winner = world.champion();

      if (winner !== undefined) {
        const patch = { ...rec(this.client.sharedState.round), end: Math.round(now * 1000), win: winner?.id ?? "-" };
        this.client.updateSharedState({ round: patch });
        this.round = { ...round, end: patch.end, win: patch.win };
      }
    }

    if (!host) {
      const info = readRound(this.client.sharedState);

      if (info && info.id === round.id) {
        this.round = info;
      }
    }

    const r = this.round ?? round;
    const since = now - world.go;
    const ring = openRing(since, world.grid);
    const nextRing = ring <= centreRing(world.grid) ? ringStart(ring, world.grid) : Infinity;
    const toZone = nextRing - since;

    if (r.end === 0 && since > 0) {
      if (since < ZONE_START - ZONE_WARN) {
        this.hud.setZone(`PINK DROPS IN ${Math.ceil(ZONE_START - since)}`, false);
      } else if (Number.isFinite(toZone)) {
        this.hud.setZone(toZone < ZONE_WARN ? "THE PINK IS COMING!" : `SQUEEZE IN ${Math.ceil(toZone)}`, toZone < ZONE_WARN);

        if (toZone < ZONE_WARN && this.warnedRing !== ring) {
          this.warnedRing = ring;

          if (ring === 1) {
            this.hud.bigWord("HERE COMES THE PINK!", now, 1.4, "pink");
            playWarn();
          } else if (ring === lastRing(world.grid) + 1) {
            this.hud.bigWord("SUDDEN SQUEEZE!", now, 1.4, "pink");
            playWarn();
          }
        }
      } else {
        this.hud.setZone("NOWHERE LEFT!", true);
      }
    } else {
      this.hud.setZone(null, false);
    }

    const {me} = this;

    if (r.end > 0) {
      const endAt = r.end / 1000;

      if (this.victoryAt === 0) {
        this.victoryAt = endAt;
        const winner = r.win === "-" ? null : world.bodies.get(r.win);

        if (winner && winner.id === this.id()) {
          this.hud.bigWord("WINNER!", now, 2.6);
          playFanfare();
          this.hud.speedLines(now, 0.8);
        } else if (winner) {
          this.hud.bigWord(`${winner.name.toUpperCase()} WINS!`, now, 2.2, "blue");
        } else {
          this.hud.bigWord("NOBODY WINS!", now, 2.2, "pink");
        }

        this.watch = winner?.id ?? null;
      }

      if (now - endAt < VICTORY_TIME) {
        const w = r.win === "-" ? null : world.bodies.get(r.win);

        if (w && Math.random() < 0.12) {
          const a = Math.random() * Math.PI * 2;
          const d = 1.5 + Math.random() * 2.5;
          this.fx.blast([], w.x + Math.cos(a) * d, w.y + Math.sin(a) * d, now, 1, false);
          this.fx.pop(w.x + Math.cos(a) * d, w.y + Math.sin(a) * d, now, coatOf(w.skin)[0]);
        }
      }

      if (me && now - endAt > VICTORY_TIME * 0.6) {
        this.hud.showResults(this.standing(world, me, r.win === me.id), endAt + VICTORY_TIME + RESULTS_TIME - now);
      }

      this.hud.setCaption(null);
    } else if (me && !me.alive && host && this.alone() && now - me.diedAt > 2.5) {
      this.hud.setCaption(null);
      this.hud.showResults(this.standing(world, me, false), -1);
    } else if (me && !me.alive && now - me.diedAt < 3.5) {
      const killer = me.killer && me.killer !== me.id ? world.bodies.get(me.killer)?.name : null;
      this.hud.setCaption(
        `OUT IN #${me.place} — ${killer ? `KO'D BY ${killer.toUpperCase()}` : me.killer === me.id ? "OWN BOMB!" : "SQUASHED!"}`,
      );
    } else if (!me && this.started) {
      this.hud.setCaption("ROUND IN PROGRESS — YOU'RE IN THE NEXT ONE");
    } else {
      this.hud.setCaption(null);
    }
  }


  private handleEvents(events: WorldEvent[], now: number) {
    const {world} = this;

    if (!world) {
      return;
    }

    if (this.client.isHost) {
      this.hostWrite(world, events);
    }

    const focus = this.focus();
    const near = (x: number, y: number) => Math.max(0, 1 - Math.hypot(x - focus.x, y - focus.y) / 16);
    const pan = (x: number) => Math.max(-1, Math.min(1, (x - focus.x) / 10));
    const g = world.grid;

    for (const e of events) {
      switch (e.type) {
        case "bomb": {
          this.chars.get(e.bomb.owner)?.plant();

          if (e.bomb.owner === this.id()) {
            playPlace();
          }

          break;
        }

        case "fire": {
          const cx = cellX(e.fire.center, g);
          const cy = cellY(e.fire.center, g);
          const n = near(cx, cy);
          const cells = e.fire.cells.filter((c) => world.cells[c] !== CELL.water).map((c) => ({ x: cellX(c, g), y: cellY(c, g) }));
          const chain = [...world.fires.values()].filter((f) => Math.abs(f.at - e.fire.at) < 0.25).length;
          const wordy = n > 0.3 && Math.random() < 0.75;
          this.fx.blast(cells, cx, cy, now, chain, wordy);
          this.board.scorchCells(e.fire.cells);
          playBoom(n, e.fire.cells.length, pan(cx));
          this.shake = Math.max(this.shake, n * n * (0.25 + Math.min(chain, 5) * 0.05));

          break;
        }

        case "crate": {
          const x = cellX(e.cell, g);
          const y = cellY(e.cell, g);
          this.board.open(e.cell);
          this.fx.debris(x, y, now, e.kind === CELL.crate);
          break;
        }

        case "take": {
          const body = world.bodies.get(e.body);

          if (body) {
            this.fx.sparkle(body.x, body.y, now, e.pickup.kind === "bomb" ? "#3a3550" : e.pickup.kind === "fire" ? "#ffb02e" : "#3aa0e8");
          }

          if (e.body === this.id()) {
            playPickup(e.pickup.kind);
            this.hud.bigWord(e.pickup.kind === "bomb" ? "+1 BOMB" : e.pickup.kind === "fire" ? "+1 FIRE" : "SPEED UP!", now, 0.7, "blue");
          }

          break;
        }

        case "death": {
          const b = e.body;

          if (this.seenDead.has(b.id)) {
            break;
          }

          this.seenDead.add(b.id);
          this.fx.pop(b.x, b.y, now, coatOf(b.skin)[0]);
          const mine = b.id === this.id();
          playKnockout(mine, pan(b.x), near(b.x, b.y));
          const killer = b.killer && b.killer !== b.id ? (world.bodies.get(b.killer)?.name ?? null) : null;
          const byMe = b.killer === this.id() && !mine;

          if (mine || byMe || near(b.x, b.y) > 0.5) {
            this.hud.feedLine(e.cause === "zone" ? null : (killer ?? b.name), b.name, mine || byMe);
          }

          if (mine) {
            this.hud.speedLines(now, 0.7);
            this.hud.bigWord("KO!", now, 1.2, "pink");
            this.shake = Math.max(this.shake, 0.5);
            this.watch = b.killer && b.killer !== b.id ? b.killer : null;
          } else if (byMe) {
            this.hud.bigWord("KNOCKOUT!", now, 0.9);
          }

          this.chars.get(b.id)?.dispose();
          this.chars.delete(b.id);
          break;
        }

        case "zone": {
          const x = cellX(e.cell, g);
          const y = cellY(e.cell, g);
          this.board.dropZone(e.cell, now);
          const n = near(x, y);

          if (n > 0.2 && Math.random() < 0.3) {
            this.fx.dust(x, y, now + 0.32);
          }

          if (Math.random() < 0.25) {
            playZone(n, pan(x));
          }

          break;
        }

        default: {
          break;
        }
      }
    }
  }


  private focus() {
    const {world} = this;
    const {me} = this;

    if (!world) {
      return { x: GRID / 2, y: GRID / 2 };
    }

    if (me && me.alive) {
      return { x: me.x, y: me.y };
    }

    let target = this.watch ? world.bodies.get(this.watch) : undefined;

    if (!target || !target.alive) {
      target = [...world.bodies.values()].filter((b) => b.alive).sort((a, b) => b.kills - a.kills)[0];
      this.watch = target?.id ?? this.watch;
    }

    const pose = target ? this.poseOf(target) : null;

    return pose ? { x: pose.x, y: pose.y } : me ? { x: me.x, y: me.y } : { x: GRID / 2, y: GRID / 2 };
  }

  private poseOf(body: Body): Pose {
    if (this.client.isHost || body.id === this.id()) {
      return { f: body.face, x: body.x, y: body.y };
    }

    const interp = this.remote.get(body.id);
    const sample = interp?.sample();

    return sample ?? { f: body.face, x: body.x, y: body.y };
  }

  private draw(now: number, dt: number) {
    const {world} = this;
    const { camera } = this.stage;

    if (world) {
      for (const [id, player] of Object.entries(this.client.players)) {
        if (id === this.id() || this.client.isHost) {
          continue;
        }

        const s = rec(player.state);
        const body = world.bodies.get(id);

        if (!body || str(s.r) !== this.round?.id) {
          continue;
        }

        let interp = this.remote.get(id);

        if (!interp) {
          interp = new Interpolator<Pose>({ delayMs: 100, lerp: lerpPose });
          this.remote.set(id, interp);
        }

        interp.push(num(s.t), { f: num(s.f), x: num(s.x), y: num(s.y) });
      }
    }

    if (!this.started || !world) {
      const shown = world ?? this.titleWorld;
      this.titleSpin += dt;
      const cx = shown.grid / 2;
      const target = new THREE.Vector3(cx + Math.sin(this.titleSpin * 0.05) * 8, 0, cx + Math.cos(this.titleSpin * 0.05) * 8);
      camera.position.set(target.x, 22, target.z + 15);
      camera.lookAt(target);

      if (this.preview) {
        const p = new THREE.Vector3();
        p.copy(camera.position).lerp(target, 0.62);
        this.preview.root.position.copy(p).add(new THREE.Vector3(-3.4, 0, 0));
        this.preview.root.scale.setScalar(2.4);
        this.preview.pose(p.x - 3.4, p.z, Math.PI / 2 + Math.sin(this.titleSpin * 1.2) * 0.6, 0, dt, now);
        this.preview.root.position.y = p.y - 1.2;
      }

      this.drawWorld(shown, now, dt, target.x, target.z, 22);

      this.stage.aimSun(target.x, target.z, 22);
      this.stage.render();

      return;
    }

    const f = this.focus();
    const {me} = this;
    const before = world.go - now;
    const zoomIn = before > 0 ? Math.max(0, Math.min(1, 1 - (before - 0.3) / COUNTDOWN)) : 1;
    const wantDist = me && me.alive ? lerp(FAR_DIST, NEAR_DIST, zoomIn * zoomIn * (3 - 2 * zoomIn)) : NEAR_DIST + 3;
    const victory = this.round && this.round.end > 0 ? Math.min(1, (now - this.round.end / 1000) / 1.2) : 0;
    this.camDist += (wantDist - victory * 6 - this.camDist) * Math.min(1, dt * 3);
    const look = new THREE.Vector3(f.x, 0, f.y + 0.6);
    this.camLook.lerp(look, Math.min(1, dt * 7));
    const off = new THREE.Vector3(0, Math.sin(PITCH), Math.cos(PITCH)).multiplyScalar(this.camDist);
    this.camPos.copy(this.camLook).add(off);
    this.shake = Math.max(0, this.shake - dt * 1.8);
    const sk = this.shake * this.shake;
    camera.position.set(
      this.camPos.x + (Math.random() - 0.5) * sk,
      this.camPos.y + (Math.random() - 0.5) * sk,
      this.camPos.z + (Math.random() - 0.5) * sk * 0.5,
    );
    camera.lookAt(this.camLook);
    this.drawWorld(world, now, dt, f.x, f.y, this.camDist * 0.6);
    this.stage.aimSun(this.camLook.x, this.camLook.z, this.camDist * 0.8);
    this.stage.render();
  }

  private drawWorld(world: World, now: number, dt: number, fx: number, fy: number, reach: number) {
    this.board.update(world, now, fx, fy, reach);
    this.things.update(world, now, this.hiddenPickups, (id) => world.bodies.get(id)?.skin ?? 0);
    this.fx.update(now, dt);

    for (const body of world.bodies.values()) {
      if (!body.alive) {
        continue;
      }

      const pose = this.poseOf(body);

      if (Math.abs(pose.x - fx) > reach * 1.25 || Math.abs(pose.y - fy) > reach * 1.1) {
        const c = this.chars.get(body.id);

        if (c) {
          c.root.visible = false;
        }

        continue;
      }

      let c = this.chars.get(body.id);

      if (!c) {
        c = new Character(body.skin);
        this.chars.set(body.id, c);
        this.stage.scene.add(c.root);
      }

      c.root.visible = true;
      const last = this.lastPose.get(body.id);
      let {pace} = body;
      let face = pose.f;

      if (!(this.client.isHost || body.id === this.id()) && last) {
        const moved = Math.hypot(pose.x - last.x, pose.y - last.y);
        pace = dt > 0 ? moved / dt : 0;

        if (moved > 0.004) {
          face = Math.atan2(pose.y - last.y, pose.x - last.x);
        } else {
          face = last.f;
        }
      }

      this.lastPose.set(body.id, { f: face, x: pose.x, y: pose.y });
      c.pose(pose.x, pose.y, face, pace, dt, now);
    }

    const {me} = this;
    this.marker.place(me?.x ?? 0, me?.y ?? 0, now, 0, Boolean(me?.alive) && this.started);
    this.hud.setAlive(world.alive());

    if (me) {
      this.hud.setStats(me.bombs, me.range, me.speedUps, me.kills);
    }

    this.hud.update(now);
  }

  diagnostics(): GameDiagnostics {
    const {world} = this;
    const {me} = this;
    const now = this.now();
    const {round} = this;
    let phase: GameDiagnostics["phase"] = "title";

    if (this.started && world && round) {
      if (round.end > 0) {
        phase = now - round.end / 1000 > VICTORY_TIME ? "results" : "won";
      } else if (now < world.go) {
        phase = "countdown";
      } else {
        phase = me && me.alive ? "playing" : "dead";
      }
    }

    const danger = world && me ? this.bots.read(world, now) : null;
    const here = world && me ? idx(Math.round(me.x), Math.round(me.y), world.grid) : 0;

    return {
      alive: world?.alive() ?? 0,
      bombs: world?.bombs.size ?? 0,
      host: this.client.isHost,
      inDanger: danger !== null && (danger[here] ?? Infinity) < now + FUSE,
      me: me
        ? { alive: me.alive, bombs: me.bombs, kills: me.kills, range: me.range, speed: me.speedUps, x: me.x, y: me.y }
        : null,
      phase,
      round: round?.id ?? "",
      zoneRing: world ? openRing(now - world.go, world.grid) : 0,
    };
  }

  /** What the bot brain would press for the local body (playtests drive with it). */
  advice() {
    const {world} = this;
    const {me} = this;

    if (!world || !me || !me.alive || this.now() < world.go) {
      return { bomb: false, dx: 0, dy: 0 };
    }

    return this.bots.advise(world, me, this.now());
  }

  /** Test hook: a fresh round now. */
  restartForTest() {
    if (this.client.isHost) {
      this.hostNewRound();
    }
  }

  /** Test hook: the world, for probes. */
  get debugWorld() {
    return this.world;
  }

  get frameTime() {
    return this.lastFrame;
  }
}
