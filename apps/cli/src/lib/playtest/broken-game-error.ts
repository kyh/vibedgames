/**
 * A game too broken to play: it threw while loading, or its screen is blank. The
 * run ends before the model plays and exits 1, as a failed playtest does.
 */
export class BrokenGameError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BrokenGameError";
  }
}
