export {
  activeMethods,
  controlGroups,
  controlHints,
  isCoarsePointer,
  watchControlContext,
} from "./controls.ts";

export type {
  ControlContext,
  ControlEntry,
  ControlGroup,
  ControlMethod,
  ControlsManifest,
} from "./controls.ts";

export {
  isEmbedded,
  isPausable,
  notifyGameStarted,
  pauseGame,
  resumeGame,
  setPauseHandlers,
  watchPausable,
} from "./game.ts";

export type { PauseHandlers } from "./game.ts";

export { isOfflineRequested } from "./offline.ts";

export { createPauseOverlay } from "./overlay.ts";

export {
  isPlayables,
  isSystemPaused,
  markFirstFrame,
  markGameReady,
  watchSystemPause,
} from "./playables.ts";

export { connectSound } from "./sound.ts";

export type { GameSound } from "./sound.ts";

export type { ControlHint, HelpSection, PauseOverlay, PauseOverlayOptions } from "./overlay.ts";

export { PAUSE_OVERLAY_Z, createPauseShell, resumeOnPadPress } from "./pause-shell.ts";

export type { MuteAccessor, PauseShell, PauseShellOptions } from "./pause-shell.ts";

export { sealPointerEvents } from "./pointer-seal.ts";

export type { PointerSealOptions } from "./pointer-seal.ts";

export { createTouchControls } from "./touch-controls.ts";

export type { TouchControls, TouchControlsOptions } from "./touch-controls.ts";

export { describeGpu, probeWebGL, showWebGLVeil, webglFailureMessage } from "./webgl.ts";

export type { WebGLProbe } from "./webgl.ts";
