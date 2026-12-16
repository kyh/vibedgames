import { Interpolator, RemoteClock, lerp } from "@vibedgames/multiplayer";

/** What a rival's dragon streams per tick, as rendered between ticks. */
export interface DragonPose {
  live: boolean;
  vy: number;
  y: number;
}

const blendPose = (a: DragonPose, b: DragonPose, k: number) => ({
  live: k < 0.5 ? a.live : b.live,
  vy: lerp(a.vy, b.vy, k),
  y: lerp(a.y, b.y, k),
});

/**
 * One rival's dragon, drawn 100 ms or more behind the moment its samples
 * land. The samples are stamped with the room's server time; the rival's own
 * RemoteClock learns from arrivals how long they take to get here (its hop
 * up to the server and ours down), so the delay only covers the send
 * interval and jitter, on a slow route as on a fast one. The clock measures
 * those too: on a jittery route, or a page too busy to read its messages on
 * time, the delay grows as far as the stream needs instead of running dry.
 * Drawing the newest sample instead jumped the dragon 20–50 px at every
 * packet, right in your forward view.
 */
export class RivalMotion {
  /** Stamp of the newest sample pushed: state is polled every frame, but only a new stamp is news. */
  stamp = Number.NaN;
  private readonly clock = new RemoteClock();
  private readonly interp = new Interpolator<DragonPose>({ clock: this.clock, lerp: blendPose });
  private life = Number.NaN;

  /**
   * Add the sample stamped `t` (server time), seen at local time
   * `receivedAt`. A new `life` (a respawn or restart) is a teleport: the
   * history goes, so the dragon appears there instead of gliding across the
   * screen. Any jump within one life is flight (a dive after a sender hitch)
   * and blends.
   */
  push(t: number, life: number, pose: DragonPose, receivedAt?: number) {
    if (life !== this.life) {
      this.interp.clear();
    }

    this.life = life;
    this.stamp = t;
    this.interp.push(t, pose, receivedAt);
  }

  /** The pose to draw at local time `now`; undefined before the first sample. */
  sample(now?: number) {
    return this.interp.sample(now);
  }

  /**
   * The rival's server time this frame's pose is drawn at (`now` is local):
   * pipes scrolled to the room's now sit `PIPE_SPEED * (now - renderTime)`
   * further on than the ones the rival was flying past.
   */
  renderTime(now?: number) {
    return this.interp.renderTime(now);
  }

  /**
   * The rival's samples come by another route from here on: back from its
   * own dropped connection, its socket may have redialled another way (a
   * phone off wifi). The clock forgets the old route's trips and measures the
   * new one, easing its offset across, so a slower route takes over at once
   * instead of the dragon being drawn early until the old route's faster
   * trips age out. (Our own reconnects are relearned by the SDK.)
   */
  relearn() {
    this.clock.relearn();
  }
}
