/** Flat-coloured discs drawn straight onto the art grid: sparks, smoke, beams, marks on the floor. */
export class DabSet {
  readonly centers: Float32Array;
  readonly data: Uint8Array;
  count = 0;

  constructor(capacity = 4096) {
    this.centers = new Float32Array(capacity * 3);
    this.data = new Uint8Array(capacity * 4);
  }

  get capacity() {
    return this.data.length / 4;
  }

  clear() {
    this.count = 0;
  }

  /**
   * One disc at (x, y, z), `size` world units across its middle. `flat` lays it
   * on the floor; `kept` from 1 to 15 makes it a halftone that keeps that many
   * of every sixteen pixels.
   */
  push(x: number, y: number, z: number, size: number, tone: number, flat = false, kept = 0) {
    if (this.count >= this.capacity) {
      return;
    }

    const i = this.count;
    this.centers[i * 3] = x;
    this.centers[i * 3 + 1] = y;
    this.centers[i * 3 + 2] = z;
    this.data[i * 4] = Math.min(255, Math.round(size * 100));
    this.data[i * 4 + 1] = Math.floor(tone / 8);
    this.data[i * 4 + 2] = tone % 8;
    this.data[i * 4 + 3] = (flat ? 2 : 0) + Math.min(15, Math.max(0, kept)) * 16;
    this.count += 1;
  }
}
