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

export { createMuteSetting } from "./mute-setting.ts";

export { inPage } from "./in-page.ts";

export { nextPaint } from "./next-paint.ts";

export { createPauseOverlay } from "./overlay.ts";

export {
  isPlayables,
  isSystemPaused,
  markFirstFrame,
  markGameReady,
  playablesAudio,
  watchSystemPause,
} from "./playables.ts";

export type { PlayablesAudio } from "./playables.ts";

export type { ControlHint, HelpSection, PauseOverlay, PauseOverlayOptions } from "./overlay.ts";

export { PAUSE_OVERLAY_Z, createPauseShell, resumeOnPadPress } from "./pause-shell.ts";

export type { MuteAccessor, PauseShell, PauseShellOptions } from "./pause-shell.ts";

export { sealPointerEvents } from "./pointer-seal.ts";

export { createSoundToggle } from "./sound-toggle.ts";

export type { SoundToggleOptions } from "./sound-toggle.ts";

export type { PointerSealOptions } from "./pointer-seal.ts";

export { clearStored, readStored, readStoredScore, writeStored } from "./storage.ts";

export {
  describeGpu,
  probeWebGL,
  requireWebGL,
  showWebGLVeil,
  watchContextLoss,
  webglFailureMessage,
} from "./webgl.ts";

export type { WebGLProbe } from "./webgl.ts";
