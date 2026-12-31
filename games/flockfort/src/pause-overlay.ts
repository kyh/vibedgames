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
      body: "Build on a wall again to add a layer, up to three. Some buildings go on top of a wall and get stronger there: spikes throw wolves back, a decoy dazes the whole pack.",
      title: "Stacking",
    },
    {
      body: "One bite turns a sheep into a puff, stuck in the pen in the middle. Any free sheep that touches a puff frees it. Wolves who hang round the pen too long are shut out of it for a while. The flock wins if one sheep is still free at the bell.",
      title: "Caught and rescued",
    },
    {
      body: "Trees and rocks block sight for both sides. A bite takes a moment to land: get behind a tree or out of reach and it misses.",
      title: "Trees and fog",
    },
    {
      body: "Wolves level up as they hunt. Each level is a point for one of three abilities or the ultimate, and some set each other up: slam cracks a wall, charge goes through it. Acorns buy fangs, speed and more along the bottom.",
      title: "The pack's abilities",
    },
    {
      body: "At night sheep see less far and wolves bite harder. For the last 30 seconds wolves are enraged: faster feet, faster bites.",
      title: "Night and the last 30 seconds",
    },
  ],
  mute: { get: isMuted, set: setMuted },
  note: () => (solo ? "The match waits for you" : "The match goes on without you"),
});
