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
  /** Start no more turns / go on. */
  togglePause: () => void;
  /** Stop at the next release point (a release, or a build ready for one). */
  stopAtRelease: () => void;
  /** Set (empty = clear) the standing operator directive. */
  redirect: (text: string) => void;
  expandPath: (raw: string) => string;
  /** Where a new game lands when FOLDER is left empty (for the hint). */
  defaultDirLabel: () => string;
}
