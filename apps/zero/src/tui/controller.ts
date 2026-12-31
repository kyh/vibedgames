/** What a new game starts from: the operator's words, or a random game from a Steam wishlist. */
export type Seed = { from: "description"; text: string } | { from: "wishlist"; link: string };

/** A new game's settings, as the setup screen collects them. */
export interface SetupForm {
  dir: string;
  seed: Seed;
}

/** Semantic actions the keyboard dispatches; the controller owns behavior. */
export interface AppController {
  submitSetup: (form: SetupForm) => void;
  approve: () => void;
  stop: () => void;
  resume: () => void;
  quit: () => void;
  /** Hold the loop between steps / release the hold. */
  togglePause: () => void;
  /** Stop at the next release point (ship or ship-ready build). */
  stopAtRelease: () => void;
  /** Skip an open checkpoint countdown and continue immediately. */
  continueNow: () => void;
  /** Set (empty = clear) the standing operator directive. */
  redirect: (text: string) => void;
  /** Send a message to a thread, or to the orchestrator for 0. */
  say: (text: string, thread: number) => void;
  expandPath: (raw: string) => string;
  /** Where a new game lands when FOLDER is left empty (for the hint). */
  defaultDirLabel: () => string;
}
