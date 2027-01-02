import type { RelayAudience, RelayChannel } from "./types.ts";
import { MAX_UNZIPPED_CHARS, unzip, zip } from "./relay-zip.ts";
import { MAX_RELAY_BYTES_PER_S, RELAY_DELIVERY } from "./types.ts";

const STUN = "stun:stun.cloudflare.com:3478";
const MAX_BACKLOG_BYTES = 32_768;

/** What the relay asks of the room's socket, which carries its signalling. */
export interface RelayHooks {
  offer: (sdp: string) => void;
  ready: () => void;
  /** Stop paying for a channel this page no longer reads. */
  drop: (id: number) => void;
  failed: () => void;
  receive: (packet: string, from: string) => void;
}

interface Channel {
  binaryType: string;
  readonly bufferedAmount: number;
  readonly readyState: string;
  addEventListener: (type: "message", listener: (event: { data: ArrayBuffer }) => void) => void;
  close: () => void;
  send: (data: ArrayBuffer) => void;
}

interface Peer {
  readonly connectionState: string;
  readonly localDescription: { readonly sdp: string } | null;
  readonly signalingState: string;
  addEventListener: (type: "connectionstatechange", listener: () => void) => void;
  close: () => void;
  createDataChannel: (
    label: string,
    options: { id: number; maxRetransmits?: number; negotiated: true; ordered?: boolean },
  ) => Channel;
  setLocalDescription: () => Promise<void>;
  setRemoteDescription: (description: { sdp: string; type: "answer" }) => Promise<void>;
}

const page: typeof globalThis & {
  RTCPeerConnection?: new (options: { iceServers: { urls: string }[] }) => Peer;
} = globalThis;

interface Heard {
  channel: Channel;
  from: string;
  audience: RelayAudience;
  id: number;
  bytes: number;
  since: number;
}

/**
 * This page's side of the relay: its own two channels (one everybody reads, one
 * the host reads), and one from each other player, through Cloudflare's Realtime
 * SFU. Nothing on them is resent or put in order; `relay-feed.ts` does that.
 */
export class Relay {
  private readonly peer: Peer;
  private readonly hooks: RelayHooks;
  private readonly own = new Map<RelayAudience, Channel>();
  private heard: Heard[] = [];
  private readonly muted = new Set<string>();

  private constructor(peer: Peer, hooks: RelayHooks) {
    this.hooks = hooks;
    this.peer = peer;
    this.peer.createDataChannel("server-events", { id: 0, negotiated: true });
    this.peer.addEventListener("connectionstatechange", () => {
      if (this.peer.connectionState === "connected") {
        hooks.ready();
      } else if (this.peer.connectionState === "failed") {
        hooks.failed();
      }
    });
    void this.offer();
  }

  /** Starts opening the relay, or gives null where the browser can't do WebRTC or deflate. */
  static start(hooks: RelayHooks) {
    return page.RTCPeerConnection === undefined || !("CompressionStream" in page)
      ? null
      : new Relay(new page.RTCPeerConnection({ iceServers: [{ urls: STUN }] }), hooks);
  }

  private async offer() {
    try {
      await this.peer.setLocalDescription();
      const sdp = this.peer.localDescription?.sdp;

      if (sdp !== undefined) {
        this.hooks.offer(sdp);
      }
    } catch {
      this.close();
    }
  }

  async answer(sdp: string) {
    try {
      await this.peer.setRemoteDescription({ sdp, type: "answer" });
    } catch {
      this.close();
    }
  }

  open(channels: RelayChannel[]) {
    if (this.peer.signalingState === "closed") {
      return;
    }

    for (const { audience, from, id } of channels) {
      if (from !== null && this.muted.has(from)) {
        this.hooks.drop(id);
        continue;
      }

      const channel = this.peer.createDataChannel(audience, {
        ...RELAY_DELIVERY,
        id,
        negotiated: true,
      });

      if (from === null) {
        this.own.set(audience, channel);
      } else {
        this.listen({ audience, bytes: 0, channel, from, id, since: performance.now() });
      }
    }
  }

  private listen(heard: Heard) {
    const { audience, from } = heard;
    this.stopReading((old) => old.from === from && old.audience === audience);
    this.heard.push(heard);
    heard.channel.binaryType = "arraybuffer";
    heard.channel.addEventListener("message", ({ data }) => {
      if (this.charge(heard, data.byteLength)) {
        void this.receive(data, heard);
      }
    });
  }

  private async receive(wire: ArrayBuffer, heard: Heard) {
    const packet = await unzip(wire);

    if (this.charge(heard, packet?.length ?? MAX_UNZIPPED_CHARS) && packet !== null) {
      this.hooks.receive(packet, heard.from);
    }
  }

  private charge(heard: Heard, size: number) {
    if (this.muted.has(heard.from)) {
      return false;
    }

    if (Relay.withinRate(heard, size)) {
      return true;
    }

    this.muted.add(heard.from);
    this.forget(heard.from);

    return false;
  }

  private static withinRate(heard: Heard, bytes: number) {
    const now = performance.now();

    if (now - heard.since > 1000) {
      heard.since = now;
      heard.bytes = 0;
    }

    heard.bytes += bytes;

    return heard.bytes <= MAX_RELAY_BYTES_PER_S;
  }

  /** Whether a packet for this audience could leave now. */
  isOpen(audience: RelayAudience) {
    const channel = this.own.get(audience);

    return channel?.readyState === "open" && channel.bufferedAmount < MAX_BACKLOG_BYTES;
  }

  async send(audience: RelayAudience, packet: string) {
    const wire = await zip(packet);

    const channel = this.own.get(audience);

    if (channel?.readyState !== "open") {
      return;
    }

    try {
      channel.send(wire);
    } catch {
      this.hooks.failed();
    }
  }

  /** Stops reading a player's channels. */
  forget(player: string) {
    this.stopReading(({ from }) => from === player);
  }

  /** Stops reading what players send the host alone: this page no longer is. */
  stepDown() {
    this.stopReading(({ audience }) => audience === "host");
  }

  private stopReading(done: (heard: Heard) => boolean) {
    for (const heard of this.heard.filter((item) => done(item))) {
      heard.channel.close();
      this.hooks.drop(heard.id);
    }

    this.heard = this.heard.filter((item) => !done(item));
  }

  close() {
    this.own.clear();
    this.heard = [];
    this.peer.close();
  }
}
