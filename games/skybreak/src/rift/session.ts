import type { PlaytestAdapter } from "./playtest.ts";
import type { Client } from "./offline.ts";
import type { RiftRoom } from "./room.ts";

type Match = NonNullable<RiftRoom["match"]>;

type Side = RiftRoom["side"];

export interface Controls {
  x: number;
  y: number;
  cx: number;
  cy: number;
  b: number;
}

export interface Rollback {
  state: Client["game"];
  local: (frame: number, input: Controls) => void;
  remote: (packet: Uint8Array) => void;
  tick: (now: number) => { send: Uint8Array[]; desync: { frame: number } | null };
  frame: () => number;
  confirmed: () => number;
  stats: () => { frame: number; confirmed: number; hashesCompared: number };
  asks: () => boolean;
  inputs: () => [Controls[], Controls[]];
}

export interface Engine extends Client, PlaytestAdapter {
  bot: (match: { fighter: string; rival: string; stage: number }) => void;
  release: () => void;
  stages: { name: string }[];
  before: () => Promise<void>;
  bring: (fighters: string[]) => Promise<void>;
  begin: (match: Match, side: Side, callbacks: ReturnType<typeof connect>) => void;
}

type Link = Pick<
  RiftRoom,
  "side" | "status" | "reconnecting" | "send" | "drain" | "finish" | "close"
>;

export const connect = (room: Link, sim: Rollback, lost: (message: string) => void) => ({
  asks: sim.asks,
  state: sim.state,
  stats: sim.stats,
  inputs: sim.inputs,
  side: () => room.side,
  kind: () => "direct",
  person: () => true,
  solo: () => false,
  older: () => null,
  trouble: () => "",
  tick(input: Controls, now: number) {
    if (room.reconnecting) {
      return null;
    }

    for (const packet of room.drain()) {
      sim.remote(packet);
    }

    sim.local(sim.frame(), input);
    const step = sim.tick(now);

    for (const packet of step.send) {
      room.send(packet);
    }

    if (step.desync) {
      queueMicrotask(() => {
        lost("The two games fell out of sync. Start a new duel.");
      });
    }

    return step;
  },

  ended() {
    const { over } = sim.state();

    return Boolean(over && sim.confirmed() >= over.frame);
  },
  finish() {
    room.finish();
  },
  score: () => null,
  more: () => false,
  close: () => room.status,
  quit: () => {
    room.close();
  },
});
