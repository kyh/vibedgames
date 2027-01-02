import {
  isPlaytestRequested,
  publishDiagnostics,
  publishPlaytest,
  publishTestHooks,
} from "@vibedgames/playtest";

import type { RiftRoom } from "./room.ts";
import type { Engine } from "./session.ts";

type Scene = "menu" | "active-play" | "training" | "local" | "finish";

type Room = Pick<RiftRoom, "side" | "playerId" | "rivalId">;

interface Fighter {
  ch: string;
  x: number;
  y: number;
  st: string;
  air: boolean;
  jumps: number;
  noJump: number;
  pct: number;
  shield: number;
  out: number;
}

interface Snapshot {
  mode: string;
  edge: number;
  paused: boolean;
  countdown: number;
  pending: number;
  tally: { kos: number; dealt: number }[];
  game: {
    f: Fighter[];
    items: { length: number };
    map: number;
    frame: number;
    stocks?: number[];
    clock?: number;
    over?: { winner: number | null } | null;
  };
}

export interface PlaytestAdapter {
  readSnapshot: () => Snapshot;
  testHarness?: {
    freeze: (paused: boolean) => void;
    motion: (reduced: boolean) => void;
    reset: (scene: Scene, seed: number, fighters: string[]) => void;
  };
}

const position = (fighter: Fighter | undefined) =>
  fighter?.out === 0 ? { x: fighter.x, y: fighter.y } : null;

const fighters = (me: Fighter | undefined, rival: Fighter | undefined, room: Room | null) => {
  const player = position(me);
  const foe = position(rival);
  const { playerId, rivalId } = room ?? { playerId: null, rivalId: null };

  return {
    action: me?.st,
    canJump: me?.out === 0 && me.noJump === 0 && (!me.air || me.jumps > 0),
    damage: me?.pct,
    enemy:
      rival && player && foe
        ? {
            action: rival.st,
            damage: rival.pct,
            dx: foe.x - player.x,
            dy: foe.y - player.y,
            fighter: rival.ch,
          }
        : null,
    fighter: me?.ch,
    guard: me?.shield,
    net:
      playerId === null
        ? null
        : {
            id: playerId,
            self: player,
            drawn: foe && rivalId !== null ? { [rivalId]: foe } : {},
          },
    player,
  };
};

const round = (game: Snapshot["game"] | null, side: number) => ({
  clock: game?.clock,
  enemyStocks: game?.stocks?.[1 - side],
  entities: game ? game.f.filter((f) => f.out === 0).length + game.items.length : 0,
  frame: game?.frame ?? 0,
  stage: game?.map,
  stocks: game?.stocks?.[side],
  winner: game?.over?.winner,
});

const read = (snapshot: Snapshot, room: Room | null) => {
  const { countdown, edge, mode, paused, pending, tally } = snapshot;

  const game = ["match", "online", "results", "practice", "replay"].includes(mode)
    ? snapshot.game
    : null;

  const side = room?.side ?? 0;
  const other = 1 - side;
  const stats = ["match", "online", "results"].includes(mode) ? tally[side] : undefined;
  const shell = document.querySelector<HTMLElement>("#shell");

  return {
    ...round(game, side),
    ...fighters(game?.f[side], game?.f[other], mode === "online" ? room : null),
    complete: mode === "results" || Boolean(game?.over),
    countdown,
    edge,
    mode,
    paused,
    pending,
    score: stats ? Math.floor(stats.dealt) + 1000 * stats.kos : 0,
    screen: shell?.hidden === false ? shell.dataset.on : mode,
    side,
  };
};

export type RiftDiagnostics = ReturnType<typeof read>;

const ready = async (client: Engine, scene: Scene) => {
  const { promise, resolve, reject } = Promise.withResolvers<{ state: Scene }>();
  const deadline = performance.now() + 60_000;

  const check = () => {
    const { mode, game, pending } = client.readSnapshot();
    const started = scene === "finish" ? mode === "results" : game.frame > 0;

    if (started && pending === 0) {
      resolve({ state: scene });
    } else if (performance.now() >= deadline) {
      reject(new Error(`Rift did not load ${scene} within 60 seconds`));
    } else {
      requestAnimationFrame(check);
    }
  };

  requestAnimationFrame(check);

  return await promise;
};

export const installPlaytest = (client: Engine, current: () => Room | null) => {
  publishDiagnostics(() => read(client.readSnapshot(), current()));

  const harness = client.testHarness;

  if (!isPlaytestRequested() || !harness) {
    return;
  }

  const roster = ["bolt", "kira"];
  let scene: Scene = "menu";
  let seed = 1;

  publishTestHooks({
    seed(value) {
      seed = value;
      harness.reset(scene, seed, roster);
    },
    setPausedForScreenshot: harness.freeze,
    setReducedMotion: harness.motion,
    async setState(name) {
      if (name === "menu") {
        scene = name;
        harness.reset(name, seed, roster);

        return { state: name };
      }

      if (name !== "active-play" && name !== "local" && name !== "training" && name !== "finish") {
        throw new RangeError(`Unknown Rift scene ${name}`);
      }

      await client.before();
      await client.bring(roster);
      scene = name;
      harness.reset(name, seed, roster);

      return await ready(client, name);
    },
  });
  publishPlaytest<RiftDiagnostics>({
    actions: {
      grab: { description: "Grab a nearby shielding rival", keys: ["KeyL"] },
      hit: { description: "Strike a nearby rival in the direction of travel", keys: ["KeyJ"] },
      jump: { description: "Jump or double jump when canJump is true", keys: ["Space"] },
      shield: { description: "Block an incoming hit while guard remains", keys: ["Semicolon"] },
      special: { description: "Use a directional special attack", keys: ["KeyK"] },
    },
    goal: "Knock the rival off the stage three times before losing your stocks. Hits raise damage and launch injured fighters farther. Positive enemy.dx means right and positive enemy.dy means up. Stay between -edge and edge. If you fall below y = 0, jump toward the center and use recovery.",
    minDisplacement: 1,
    move: {
      approach: {
        description: "Close to striking range without chasing the rival off the stage",
        reflex: (game) => {
          if (!game?.player || !game.enemy) {
            return null;
          }

          const { dx } = game.enemy;

          if (Math.abs(dx) < 8 || Math.sign(dx) * game.player.x > game.edge - 10) {
            return null;
          }

          return { keys: [dx > 0 ? "KeyD" : "KeyA"] };
        },
      },
      left: { description: "Move left", keys: ["KeyA"] },
      right: { description: "Move right", keys: ["KeyD"] },
      recovery: { description: "Launch upward with the up special", keys: ["KeyW", "KeyK"] },
    },
  });
};
