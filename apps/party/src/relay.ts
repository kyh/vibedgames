import { runInOrder } from "@repo/contract/run-in-order";

import type { JsonRecord, RelayAudience, RelayChannel } from "@vibedgames/multiplayer";
import {
  isJsonNumber,
  isJsonObject,
  isJsonString,
  parseJson,
  RELAY_DELIVERY,
} from "@vibedgames/multiplayer";

const API = "https://rtc.live.cloudflare.com/v1/apps";

const MAX_CHANNELS_PER_CALL = 32;

export interface RelayApp {
  id: string;
  token: string;
}

/** A player in the relay: its session on the SFU. */
export interface RelayPeer {
  player: string;
  session: string;
}

const call = async (
  app: RelayApp,
  path: string,
  body: JsonRecord | null,
  method: "POST" | "PUT" = "POST",
) => {
  const response = await fetch(`${API}/${app.id}/sessions/${path}`, {
    body: body === null ? null : JSON.stringify(body),
    headers: { authorization: `Bearer ${app.token}`, "content-type": "application/json" },
    method,
  });

  const reply = parseJson(await response.text());

  if (!response.ok || !isJsonObject(reply)) {
    throw new Error(`realtime ${path.split("/").slice(1).join("/")} answered ${response.status}`);
  }

  return reply;
};

/** Opens a player's connection to the SFU: its session id, and the answer to its offer. */
export const openSession = async (app: RelayApp, offer: string) => {
  const { sessionId } = await call(app, "new", null);

  if (!isJsonString(sessionId)) {
    throw new Error("realtime named no session");
  }

  const { sessionDescription } = await call(app, `${sessionId}/datachannels/establish`, {
    dataChannel: { dataChannelName: "server-events", location: "remote" },
    sessionDescription: { sdp: offer, type: "offer" },
  });

  if (!isJsonObject(sessionDescription) || !isJsonString(sessionDescription.sdp)) {
    throw new Error("realtime sent no answer");
  }

  return { answer: sessionDescription.sdp, session: sessionId };
};

/**
 * Changes sessions on the SFU one request at a time each, as Cloudflare asks:
 * https://developers.cloudflare.com/realtime/sfu/concepts/negotiation/
 */
export class RelaySwitch {
  private readonly busy = new Map<string, Promise<unknown>>();

  private async inTurn<T>(session: string, work: () => Promise<T>) {
    const before = this.busy.get(session);

    const turn = (async () => {
      await before?.catch(() => null);

      return await work();
    })();

    this.busy.set(session, turn);

    try {
      return await turn;
    } finally {
      if (this.busy.get(session) === turn) {
        this.busy.delete(session);
      }
    }
  }

  private async add(app: RelayApp, session: string, channels: JsonRecord[]) {
    const { dataChannels } = await this.inTurn(
      session,
      async () =>
        await call(app, `${session}/datachannels/new`, {
          dataChannels: channels.map((channel) => ({ ...channel, ...RELAY_DELIVERY })),
        }),
    );

    return (Array.isArray(dataChannels) ? dataChannels : []).map((channel) =>
      isJsonObject(channel) && isJsonNumber(channel.id) ? channel.id : null,
    );
  }

  /** Opens the two channels a player speaks on. */
  async publish(app: RelayApp, session: string) {
    const audiences: RelayAudience[] = ["all", "host"];

    const ids = await this.add(
      app,
      session,
      audiences.map((audience) => ({ dataChannelName: audience, location: "local" })),
    );

    return audiences.flatMap((audience, index) => {
      const id = ids[index];

      return isJsonNumber(id) ? [{ audience, from: null, id } satisfies RelayChannel] : [];
    });
  }

  /** Opens, on `session`, the channel each of `speakers` keeps for this audience. */
  async subscribe(app: RelayApp, session: string, speakers: RelayPeer[], audience: RelayAudience) {
    const opened: RelayChannel[] = [];
    const batches: RelayPeer[][] = [];

    for (let at = 0; at < speakers.length; at += MAX_CHANNELS_PER_CALL) {
      batches.push(speakers.slice(at, at + MAX_CHANNELS_PER_CALL));
    }

    await runInOrder(batches, async (batch) => {
      const ids = await this.add(
        app,
        session,
        batch.map((peer) => ({
          dataChannelName: audience,
          location: "remote",
          sessionId: peer.session,
        })),
      );

      for (const [index, { player }] of batch.entries()) {
        const id = ids[index];

        if (isJsonNumber(id)) {
          opened.push({ audience, from: player, id });
        }
      }
    });

    return opened;
  }

  /** Closes a channel its reader no longer wants, so the SFU stops sending to it. */
  async drop(app: RelayApp, session: string, id: number) {
    await this.inTurn(
      session,
      async () =>
        await call(app, `${session}/datachannels/close`, { dataChannels: [{ id }] }, "PUT"),
    );
  }
}
