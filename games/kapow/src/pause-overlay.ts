import { createPauseOverlay } from "@repo/embed";

import { isMuted, setMuted } from "./audio/sfx.ts";
import { CONTROLS } from "./controls.ts";
import { MATCH_SIZE } from "./shared/constants.ts";

export const pauseOverlay = createPauseOverlay({
  controls: CONTROLS,
  help: [
    {
      body: `${MATCH_SIZE} kids drop onto one big board. One life each. The last one standing wins.`,
      title: "Last kid standing",
    },
    {
      body: "Drop a bomb and get clear: it goes off in a cross, as far as your fire reaches. Red dotted tiles show where a set bomb will blow. A blast sets off any bomb it touches.",
      title: "Bombs",
    },
    {
      body: "Blow open the white crates. Some leave a disc: a bomb (one more at once), a flame (a longer blast) or a bolt (faster feet). Knock a kid out and everything they carried scatters for the taking.",
      title: "Pick-ups",
    },
    {
      body: "After a while the pink comes down: rings of soft blocks fall from the edge inwards, and anyone under one is out. Tiles glowing pink are next. Head for the middle.",
      title: "The pink",
    },
  ],
  mute: { get: isMuted, set: setMuted },
});
