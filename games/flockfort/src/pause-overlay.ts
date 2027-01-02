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
      body: "Build as much as your acorns pay for. Build on a wall again to add a layer, up to three: each takes one more bite to break. Some buildings go on top of a wall and get stronger there: spikes throw wolves back, a decoy dazes the whole pack.",
      title: "Stacking",
    },
    {
      body: "One bite catches a sheep and turns it into a puff, stuck in the pen in the middle. Any free sheep that touches a puff frees it. The flock wins if one sheep is still free at the bell.",
      title: "Caught and rescued",
    },
    {
      body: "You see only what your side sees now. Ground you have been to stays dim, the rest is dark. Trees and rocks block sight, and nobody sees up a hill from below. Stand in a berry bush and wolves only spot you from close by.",
      title: "Fog, hills and bushes",
    },
    {
      body: "Wolves level up as they hunt. Each level is a point for one of three abilities or the ultimate, and some set each other up: slam cracks a wall, charge goes through it. Acorns buy fangs, speed and more along the bottom.",
      title: "The pack's abilities",
    },
    {
      body: "At night sheep see less far and wolves bite faster. For the last 30 seconds wolves are enraged: faster feet, faster bites.",
      title: "Night and the last 30 seconds",
    },
  ],
  mute: { get: isMuted, set: setMuted },
  note: () => (solo ? "The match waits for you" : "The match goes on without you"),
});
