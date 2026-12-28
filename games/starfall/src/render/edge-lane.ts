import type { EdgeSpot } from "./edge-pips.ts";

const NUDGES = 9;

/** The markers already at the screen's edge this frame. Whoever asks first gets
 *  the true spot; later ones slide along the edge until they are clear. */
export class EdgeLane {
  private taken: { x: number; y: number; r: number }[] = [];

  clear() {
    this.taken = [];
  }

  /** `r`: room the marker needs around it, world px. */
  place(at: EdgeSpot, r: number) {
    const flat = Math.abs(Math.cos(at.ang)) < Math.abs(Math.sin(at.ang));
    let spot = at;

    for (let i = 1; i <= NUDGES && this.blocked(spot, r); i += 1) {
      const by = r * (i % 2 === 1 ? 1 : -1) * Math.ceil(i / 2);
      spot = flat ? { ...at, x: at.x + by } : { ...at, y: at.y + by };
    }

    this.taken.push({ r, x: spot.x, y: spot.y });

    return spot;
  }

  private blocked(at: EdgeSpot, r: number) {
    return this.taken.some((t) => Math.hypot(t.x - at.x, t.y - at.y) < t.r + r);
  }
}
