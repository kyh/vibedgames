import { createPauseOverlay } from "@repo/embed";

import { isMuted, setMuted } from "./audio/sfx.ts";
import { CONTROLS } from "./controls.ts";

let online = false;

export const setPauseOnline = (on: boolean) => {
  online = on;
};

export const pauseOverlay = createPauseOverlay({
  controls: CONTROLS,
  help: [
    {
      body: "Up to four pilots fly one raid. Thin the escort, silence three flak batteries, then tear the four engines off the Dreadnought airship and blow its core.",
      title: "The raid",
    },
    {
      body: "Barrels heat up as they fire and jam at the top of the gauge. Short bursts keep them cool. Every kill patches your plane a little and builds the team's chain.",
      title: "Firing",
    },
    {
      body: "Seekers loose six homing darts. Arc shocks a foe and jumps to its neighbours. Scorch sprays a short flame cone. Grapple pulls a fighter in for a heavy snap. Each reloads on its own.",
      title: "Gadgets",
    },
    {
      body: "Roll to dodge fire and rammers. Chase steers you onto the marked target for a few seconds, then rests. Run out of planes and you sit out until the next sector.",
      title: "Staying alive",
    },
  ],
  mute: { get: isMuted, set: setMuted },
  note: () =>
    online ? "The raid flies on without you. Your plane is shielded and holds its course." : null,
});
