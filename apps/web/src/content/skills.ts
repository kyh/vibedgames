import type { TableGroup } from "#/lib/doc.ts";

/** Every game-studio skill by the area of a studio it covers, as grouped in `skills/README.md`: a test holds the two together. */
export const skillGroups: TableGroup[] = [
  {
    title: "Start and run a game",
    rows: [
      ["`game-playbook`", "The build order, from a one-line idea to a shipped game"],
      ["`ask-me`", "Questions that turn a fuzzy idea into something to build"],
      ["`teach-me`", "Learn to build games yourself, by building real ones"],
      ["`production`", "Run a long build, alone or with several agents"],
      ["`finish-it`", "Cut a stalled project down to something that ships"],
    ],
  },
  {
    title: "Game design",
    rows: [
      ["`game-design-doc`", "A design document an agent can build from"],
      ["`game-design-review`", "Why a game that works isn’t fun, and what to change"],
      ["`game-feel`", "Coyote time, hitstop, screen shake and camera, with numbers"],
      ["`game-balance`", "Economies, difficulty curves and fair fights"],
      ["`game-ui`", "HUDs, menus and the motion in them"],
      ["`game-review`", "A panel of reviewers that tries to fail the game before players do"],
      ["`level-design`", "Levels, waves and how hard they get"],
      ["`onboarding`", "The first minute, and the loop after a failure"],
      ["`3d-action`", "Enemies, bosses, weapons and collision that hold up in 3D"],
    ],
  },
  {
    title: "Art",
    rows: [
      ["`art-direction`", "Lighting, lens, grade and materials for a 3D game"],
      ["`pixel-art-direction`", "Scale, palette, depth and light for a 2D game"],
      ["`art-style`", "A whole look, from photorealistic to cel-shaded to 1-bit"],
      ["`pixel-art`", "Characters, backgrounds and effects as real pixel art"],
      ["`vector-art`", "Illustrations drawn in code for Phaser"],
      ["`character-design`", "One character that stays the same in every picture"],
      ["`vfx`", "Explosions, trails, smoke, spells and weather"],
    ],
  },
  {
    title: "Animation",
    rows: [
      ["`sprite-animation`", "Frame counts, timing and smears that read well"],
      ["`gameplay-animation`", "Steering, timed actions and 2D character rigs"],
      ["`animation-lab`", "A viewer to check and compare a game’s clips"],
    ],
  },
  {
    title: "Sound",
    rows: [["`audio`", "Effects, music and voice, mixed so the player’s action leads"]],
  },
  {
    title: "Things you make",
    rows: [
      ["`spritesheets`", "Animation frames, cut and packed for the engine"],
      ["`cinematics`", "Cutscenes: shots, storyboards and lip-sync"],
      ["`trailers`", "Trailers, from a filmable game to the final cut"],
      ["`image-to-threejs`", "A picture turned into a three.js prop that moves"],
      ["`asset-pipeline`", "Fix, check and chain assets before they go in"],
    ],
  },
  {
    title: "AI models",
    rows: [
      ["`generate`", "Run any model with `vg generate`"],
      ["`ai-models`", "Which model to use, and how to prompt it"],
    ],
  },
  {
    title: "Engines and tools",
    rows: [
      ["`phaser`", "2D games in Phaser 4"],
      ["`threejs`", "3D games in three.js or React Three Fiber"],
      ["`blender`", "Model, rig and export in Blender, here or in the cloud"],
      ["`aseprite`", "Load `.aseprite` files into a game"],
      ["`multiplayer`", "Shared state, events and a host for online play"],
      ["`gamepad`", "Touch controls and physical controllers"],
    ],
  },
  {
    title: "Test and ship",
    rows: [
      ["`playtest`", "Drive a real browser against the game"],
      ["`ship-ready`", "Frame rate, loading, phones and accessibility"],
      ["`deploy`", "Put it live at `{slug}.vibedgames.com`"],
      ["`distribute`", "Package it for itch.io, the App Store or Google Play"],
      ["`fork`", "Build on another game’s source, or open up yours"],
      ["`vg-setup`", "Connect an agent and sign it in"],
    ],
  },
];
