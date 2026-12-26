import type Phaser from "phaser";
import type { NetDiagnostics } from "@vibedgames/playtest";
import {
  isPlaytestRequested,
  publishDiagnostics,
  publishPlaytest,
  publishTestHooks,
} from "@vibedgames/playtest";

import type { WorldBuilder } from "../scenes/world-builder.ts";
import type { RoomState } from "../state/room-state.ts";
import type { RunState } from "../state/run-state.ts";
import type { SeatState } from "../state/seat-state.ts";
import { Navigator } from "./nav.ts";
import type { NavPoint, NavStep } from "./nav.ts";
import { Pilot } from "./pilot.ts";
import type { Intent, PilotTarget, PilotView } from "./pilot.ts";
import type { Director } from "./director.ts";

type Phase = "menu" | "fight" | "loot" | "calm" | "connecting" | "dead";

interface Foe {
  kind: string;
  state: string;
  hp: number;
  dx: number;
  dy: number;
}

export interface Diagnostics extends PilotView {
  frame: number;
  score: number;
  complete: boolean;
  player: { x: number; y: number; speed: number; vy: number; facing: number };
  entities: number;
  phase: Phase;
  night: {
    number: number;
    calm: boolean;
    secondsLeft: number | null;
    biome: number;
    enemies: number;
  };
  hearts: number;
  maxHearts: number;
  invulnerable: boolean;
  canJump: boolean;
  specialReady: boolean;
  nearestEnemy: (Foe & PilotTarget & { inReach: boolean }) | null;
  otherEnemies: Foe[];
  incoming: { dx: number; dy: number; vx: number } | null;
  pickup: (PilotTarget & { kind: string }) | null;
  net: NetDiagnostics | null;
}

export interface DiagWorld {
  run: RunState;
  room: RoomState;
  seat: SeatState;
  director: Director;
  builder: WorldBuilder;
}

const REACH = 28;
const REACH_UP = -30;
const REACH_DOWN = 28;
const OTHERS = 2;

const beat = { complete: false, frame: 0, score: 0 };
let world: DiagWorld | null = null;
let seen: { frame: number; diag: Diagnostics } | null = null;
const foeNav = new Navigator();
const pickupNav = new Navigator();
const homeNav = new Navigator();

const roundStep = (s: NavStep) => ({ ...s, dx: Math.round(s.dx), dy: Math.round(s.dy) });

const idle: () => Diagnostics = () => ({
  ...beat,
  canJump: false,
  dashReady: false,
  entities: 0,
  grounded: false,
  hearts: 0,
  home: null,
  incoming: null,
  invulnerable: false,
  maxHearts: 0,
  nearestEnemy: null,
  onWall: 0,
  otherEnemies: [],
  net: null,
  night: { biome: 0, calm: true, enemies: 0, number: 0, secondsLeft: null },
  phase: "menu",
  pickup: null,
  player: { facing: 1, speed: 0, vy: 0, x: 0, y: 0 },
  specialReady: false,
});

interface LiveFoe extends NavPoint {
  kind: string;
  state: string;
  hp: number;
  hw: number;
}

const liveFoes = (room: RoomState) => {
  const foes: LiveFoe[] = [];

  for (const e of room.enemies) {
    if (!e.body.dead) {
      const { x, y, hp, state, kind } = e.body;
      foes.push({ hp, hw: kind.hw, kind: kind.name, state, x, y });
    }
  }

  const boss = room.boss?.body;

  if (boss && !boss.dead) {
    const box = boss.hurtBox();
    const hw = (box.right - box.left) / 2;
    foes.push({ hp: boss.hp, hw, kind: "boss", state: boss.state, x: boss.x, y: boss.y });
  }

  return foes;
};

const netOf = (w: DiagWorld) => {
  const id = w.seat.session?.playerId;

  if (id === undefined || id === null || id === "" || w.seat.session?.offline !== false) {
    return null;
  }

  const { player, remote, remoteId } = w.seat;
  const drawn: NetDiagnostics["drawn"] = {};

  if (remote && remoteId !== null && remoteId !== "" && !remote.body.dead) {
    drawn[remoteId] = { x: remote.drawn.x, y: remote.drawn.y };
  }

  const net: NetDiagnostics = {
    drawn,
    id,
    self:
      w.run.state === "active" && !player.body.dead
        ? { x: player.drawn.x, y: player.drawn.y }
        : null,
  };

  return net;
};

const lootOf = (w: DiagWorld) => {
  const loot: (NavPoint & { kind: string })[] = [];

  const { fountain } = w.room;

  if (fountain && !fountain.used && w.run.hearts < w.run.maxHearts) {
    loot.push({ kind: "heal", x: fountain.x, y: fountain.y });
  }

  for (const m of w.room.moonfalls) {
    if (m.landed) {
      loot.push({ kind: "cache", x: m.x, y: m.y });
    }
  }

  for (const p of w.room.pickups) {
    loot.push({ kind: p.kind, x: p.x, y: p.y });
  }

  for (const item of w.room.merchantItems) {
    if (!item.bought && w.run.gold >= item.price) {
      loot.push({ kind: "relic", x: item.x, y: item.y });
    }
  }

  return loot;
};

const phaseOf: (w: DiagWorld, foes: number, loot: number) => Phase = (w, foes, loot) => {
  if (w.run.state === "dead") {
    return "dead";
  }

  if (w.run.state !== "active") {
    return "connecting";
  }

  if (foes > 0) {
    return "fight";
  }

  return loot > 0 ? "loot" : "calm";
};

const observe = (w: DiagWorld) => {
  const { body } = w.seat.player;
  const grounded = body.grounded && body.vy >= 0;
  const me = { grounded, x: body.x, y: body.y };
  const rel = (p: NavPoint) => ({ dx: Math.round(p.x - body.x), dy: Math.round(p.y - body.y) });

  const target = (nav: Navigator, p: NavPoint) => ({
    ...rel(p),
    step: roundStep(nav.step(w.room.grid, me, p)),
  });

  const near = (p: NavPoint) => Math.abs(p.x - body.x) + 2 * Math.abs(p.y - body.y);

  const foes = liveFoes(w.room).toSorted((a, b) => near(a) - near(b));
  const brief = (f: LiveFoe) => ({ hp: f.hp, kind: f.kind, state: f.state, ...rel(f) });
  const [first] = foes;
  let nearestEnemy: Diagnostics["nearestEnemy"] = null;

  if (first) {
    const { dx, dy } = rel(first);
    const inReach = Math.abs(dx) < REACH + first.hw && dy > REACH_UP && dy < REACH_DOWN;
    nearestEnemy = { ...brief(first), inReach, step: target(foeNav, first).step };
  }

  const { spring } = w.builder;
  const { biome, night, phase: hour, remaining } = w.director;
  const shots = [...w.room.arrows, ...w.room.hazards].toSorted((a, b) => near(a) - near(b));
  const [shot] = shots;

  const loot = lootOf(w);
  const [grab] = loot.toSorted((a, b) => near(a) - near(b));

  return {
    ...beat,
    canJump: grounded,
    dashReady: body.dashReady,
    entities: w.room.enemies.length + w.room.guest.enemyPuppets.size,
    grounded,
    hearts: w.run.hearts,
    home: spring ? target(homeNav, spring) : null,
    incoming: shot ? { ...rel(shot), vx: Math.round(shot.vx) } : null,
    invulnerable: body.iframes > 0,
    maxHearts: w.run.maxHearts,
    nearestEnemy,
    net: netOf(w),
    night: {
      biome,
      calm: hour === "calm",
      enemies: foes.length,
      number: night,
      secondsLeft: Number.isFinite(remaining) ? Math.ceil(remaining) : null,
    },
    onWall: body.wallDir,
    otherEnemies: foes.slice(1, 1 + OTHERS).map((f) => brief(f)),
    phase: phaseOf(w, foes.length, loot.length),
    pickup: grab ? { ...target(pickupNav, grab), kind: grab.kind } : null,
    player: {
      facing: body.facing,
      speed: Math.round(Math.hypot(body.vx, body.vy)),
      vy: Math.round(body.vy),
      x: Math.round(body.x),
      y: Math.round(body.y),
    },
    specialReady: body.specialReadiness.kind === "ready",
  };
};

/** The running GameScene hands over its state in create() and takes it back on shutdown. */
export const attachDiag = (w: DiagWorld | null) => {
  world = w;
  seen = null;
};

/** Once per rendered frame: the heartbeat, and the two fields that outlive the scene (a death is read from the hub). */
export const tickDiag = () => {
  beat.frame += 1;

  if (world) {
    beat.score = world.run.score;
    beat.complete = world.run.state === "dead";
  }
};

const restartSolo = (game: Phaser.Game, seed?: number) => {
  for (const key of ["select", "game", "viewer"]) {
    if (game.scene.isActive(key)) {
      game.scene.stop(key);
    }
  }

  beat.frame = 0;
  seen = null;
  beat.score = 0;
  beat.complete = false;
  game.registry.set("party", "");
  game.scene.start("game", { hero: "axion", seed });
};

const KEYS = {
  attack: "KeyJ",
  dash: "ShiftLeft",
  down: "KeyS",
  jump: "Space",
  left: "KeyA",
  right: "KeyD",
  up: "ArrowUp",
} satisfies Record<keyof Intent, string>;

const BUTTONS: (keyof Intent)[] = ["attack", "dash", "down", "jump", "left", "right", "up"];

const STALL_FRAMES = 50;
const SHAKE_FRAMES = 18;
const STALL_PX = 4;

const stallGuard = () => {
  let anchor = { x: 0, y: 0 };
  let stalled = 0;

  return (intent: Intent, at: NavPoint) => {
    const travelling = intent.left || intent.right;

    if (!travelling || Math.hypot(at.x - anchor.x, at.y - anchor.y) > STALL_PX) {
      anchor = { x: at.x, y: at.y };
      stalled = 0;

      return { intent, stuck: false };
    }

    stalled += 1;

    if (stalled < STALL_FRAMES) {
      return { intent, stuck: false };
    }

    const shaking = (stalled - STALL_FRAMES) % (STALL_FRAMES + SHAKE_FRAMES) < SHAKE_FRAMES;

    return {
      intent: shaking ? { ...intent, jump: true, left: intent.right, right: intent.left } : intent,
      stuck: true,
    };
  };
};

const held = (intent: Intent, stuck = false) => ({
  keys: BUTTONS.flatMap((name) => (intent[name] ? [KEYS[name]] : [])),
  stuck,
});

const GOAL = [
  "Lunerfall is a side-view platform survival game on one large map. Each night enemies step out of rifts around you until the moon sets; between nights there is a short calm. Every fifth night a boss holds the moon up until it dies. `score` rises with kills (a quick chain multiplies it) and with each night survived. The run ends when `hearts` reaches 0, so stay alive as many nights as you can.",
  "`phase` says what matters now: `fight` = enemies are alive, so choose `fight`; `loot` = something worth picking up is out (`pickup`), so choose `loot`; `calm` = nothing left to do before nightfall, so choose `home`.",
  "Every move is an autopilot that runs, jumps, air-dashes and drops through platforms on its own — you choose WHAT to do, never the keys. `fight` also swings the blade the moment `nearestEnemy.inReach` is true.",
  "`nearestEnemy` {kind, state, hp, dx, dy} is relative to the player (dx>0 = to the right, dy<0 = above). Touching one is safe; its attacks are not: `state` `windup`/`charge`/`attack` means a hit is coming in about a third of a second. With `hearts` at 1 and an enemy winding up within 60 px, `retreat` for a beat, then `fight` again.",
  "`pickup.kind` `cache` is a fallen piece of the moon with a relic, hearts or shards in it: go for it even mid-fight, it burns out in 20 seconds. `heal` is the shrine's spring (2 hearts, once per calm) and `relic` is a shrine relic you can afford; both close at nightfall.",
  "`special` depends on the hero; Axion's is a ground-smash that hits everything within ~34 px. Use it when `specialReady` and an enemy is within 40 px.",
].join(" ");

const publishManifest = () => {
  const pilot = new Pilot();
  const guard = stallGuard();

  const drive = (diag: Diagnostics, intent: Intent) => {
    const guarded = guard(intent, diag.player);

    return held(guarded.intent, guarded.stuck);
  };

  publishPlaytest<Diagnostics>({
    actions: {
      special: {
        description:
          "cast the ground-smash special (only when specialReady is true and nearestEnemy is within 40 px on both axes)",
        keys: ["KeyK"],
      },
    },
    goal: GOAL,
    move: {
      fight: {
        description:
          "Hunt the nearest enemy and strike it when in reach — the default whenever phase is `fight`; this is what scores",
        reflex: (diag) => (diag ? drive(diag, pilot.fight(diag)) : null),
      },
      home: {
        description:
          "Travel back to the shrine at the middle of the map — in a calm, to heal and buy relics",
        reflex: (diag) => (diag ? drive(diag, pilot.home(diag)) : null),
      },
      loot: {
        description:
          "Travel to `pickup` (a moon cache, a heart, shards, the spring or an affordable relic)",
        reflex: (diag) => (diag ? drive(diag, pilot.loot(diag)) : null),
      },
      retreat: {
        description:
          "Run away from the nearest enemy for a moment — only at 1 heart with an attack winding up close by",
        reflex: (diag) => (diag ? drive(diag, pilot.retreat(diag)) : null),
      },
    },
  });
};

const read = () => {
  if (seen?.frame !== beat.frame) {
    seen = { diag: world ? observe(world) : idle(), frame: beat.frame };
  }

  return seen.diag;
};

export const installTestHooks = (game: Phaser.Game) => {
  publishDiagnostics(read);

  if (!import.meta.env.DEV && !isPlaytestRequested()) {
    return;
  }

  publishTestHooks({
    seed: (n) => {
      restartSolo(game, n);
    },
    setPausedForScreenshot: (paused) => {
      if (paused) {
        game.loop.sleep();
      } else {
        game.loop.wake();
      }
    },
    setState: (name) => {
      const applies = name === "active-play";

      if (applies) {
        restartSolo(game);
      }

      return applies ? { state: name } : undefined;
    },
  });
  publishManifest();
};
