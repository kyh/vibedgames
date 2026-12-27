import { Interpolator, lerp, lerpAngle } from "@vibedgames/multiplayer";
import type { WireValue } from "../net/wire-read.ts";
import { INTEREST_RADIUS, REMOTE_RENDER_DELAY_MS } from "../shared/constants.ts";
import type { PlayerNetState, Vec } from "../shared/constants.ts";
import type { Link } from "../state/link.ts";
import { RIVALS_HOT_KEY, RIVALS_KEY, readRivalPoses, readRivals } from "./rival-wire.ts";
import type { RivalPose } from "./rival-wire.ts";

const blend = (a: RivalPose, b: RivalPose, k: number) => ({
  angle: lerpAngle(a.angle, b.angle, k),
  vx: lerp(a.vx, b.vx, k),
  vy: lerp(a.vy, b.vy, k),
  x: lerp(a.x, b.x, k),
  y: lerp(a.y, b.y, k),
});

interface Seen {
  net: PlayerNetState;
  interp: Interpolator<RivalPose>;
}

/** The rivals as a guest sees them: the host's rows, each drawn on the host's
 *  timeline like everything else the host moves. */
export class RivalFeed {
  private readonly seen = new Map<string, Seen>();

  private rowsRef: WireValue | undefined;

  private hotRef: WireValue | undefined;

  private readonly link: Link;

  constructor(link: Link) {
    this.link = link;
  }

  /** Take in what the host just sent, as it lands. */
  ingest(perfNow: number) {
    const { amHost, hostClock, offline, sharedState } = this.link;
    const rows = sharedState?.[RIVALS_KEY];
    const hot = sharedState?.[RIVALS_HOT_KEY];

    if (offline || amHost || !hostClock || (rows === this.rowsRef && hot === this.hotRef)) {
      return;
    }

    const read = readRivalPoses(hot);

    if (!read) {
      return;
    }

    const moved = hot !== this.hotRef;
    this.rowsRef = rows;
    this.hotRef = hot;
    const ships = readRivals(rows, read.poses, read.t);

    for (const id of this.seen.keys()) {
      if (!ships.has(id)) {
        this.seen.delete(id);
      }
    }

    for (const [id, net] of ships) {
      let one = this.seen.get(id);

      if (!one) {
        const interp = new Interpolator<RivalPose>({
          clock: hostClock,
          delayMs: REMOTE_RENDER_DELAY_MS,
          lerp: blend,
        });

        one = { interp, net };
        this.seen.set(id, one);
      } else if ((net.alive && !one.net.alive) || net.round !== one.net.round) {
        one.interp.clear();
      }

      one.net = net;
      const pose = read.poses.get(id);

      if (moved && pose) {
        one.interp.push(read.t, pose, perfNow);
      }
    }
  }

  /** Once per frame: every rival near enough to matter, where it is drawn. */
  refresh(perfNow: number, me: Vec) {
    this.ingest(perfNow);

    for (const [id, { interp, net }] of this.seen) {
      this.link.rivals.add(id);
      Object.assign(net, interp.sample(perfNow));
      const near = Math.hypot(net.x - me.x, net.y - me.y) <= INTEREST_RADIUS;
      this.link.peerStates.set(id, near ? net : null);
    }
  }

  /** The moment (server time) a rival is drawn at. */
  renderTime(id: string, perfNow: number) {
    return this.seen.get(id)?.interp.renderTime(perfNow) ?? null;
  }

  /** Every rival as last heard of, for the host that takes them over. */
  handOver() {
    return new Map(Array.from(this.seen, ([id, { net }]) => [id, net]));
  }

  clear() {
    this.seen.clear();
    this.rowsRef = undefined;
    this.hotRef = undefined;
  }
}
