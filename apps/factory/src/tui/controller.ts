/** A new game's settings, as the setup screen collects them. */
export interface SetupForm {
  slug: string;
  idea: string;
  dir: string;
  runner: "claude" | "codex";
  model: string;
  /** Whether the game takes the connected Steam wishlist. Undefined until the operator chooses. */
  useSteam?: boolean;
}

/** Semantic actions the keyboard dispatches; the controller owns behavior. */
export interface AppController {
  /** Open Steam's sign-in page and connect the profile it proves. */
  connectSteam: () => void;
  submitSetup: (form: SetupForm) => void;
  /** The slug the form would resolve to (explicit → folder name → idea words). */
  previewSlug: (form: SetupForm) => string | null;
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
  expandPath: (raw: string) => string;
  /** Where a new game lands when FOLDER is left empty (for the hint). */
  defaultDirLabel: () => string;
}
