import { createPauseOverlay } from "@repo/embed";

import { isMuted, setMuted } from "./audio/sfx.ts";
import { CONTROLS } from "./controls.ts";

let solo = false;

/** Tell the pause screen whether the match stops with it. */
export const setSolo = (alone: boolean) => {
  solo = alone;
};

export const pauseOverlay = createPauseOverlay({
  controls: CONTROLS,
  help: [
    {
      body: "A sheep fits through a gap one tile wide. A wolf needs two. Build in a grid with one-tile gaps and you can run where the pack can't.",
      title: "The gap",
    },
    {
      body: "One bite turns a sheep into a puff, stuck in the pen in the middle. Any free sheep that touches a puff frees it. The flock wins if one sheep is still free at the bell.",
      title: "Caught and rescued",
    },
    {
      body: "Trees and rocks block sight for both sides. A bite takes a moment to land: get behind a tree or out of reach and it misses.",
      title: "Trees and fog",
    },
    {
      body: "Wolves earn acorns by biting through forts and catching sheep, and spend them in the shop along the bottom.",
      title: "The pack's shop",
    },
    {
      body: "At night sheep see less far and wolves bite harder.",
      title: "Night",
    },
  ],
  mute: { get: isMuted, set: setMuted },
  note: () => (solo ? "The match waits for you" : "The match goes on without you"),
});
