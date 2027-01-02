import type { TableGroup } from "#/lib/doc.ts";

/** Every `vg` command by what it is for, worded as in `apps/cli/README.md`: a test holds the two together. */
export const commandGroups: TableGroup[] = [
  {
    title: "Generate",
    rows: [
      ["`vg generate image`", "Make images from a prompt, or edit and combine pictures"],
      ["`vg generate video`", "Make a clip from a prompt, or animate an image"],
      [
        "`vg generate 3d`",
        "Make a textured 3D model (GLB) from a prompt or pictures of the subject",
      ],
      ["`vg generate music`", "Compose music"],
      ["`vg generate sound`", "Make a sound effect from a description"],
      ["`vg generate speech`", "Speak a line of text"],
      ["`vg generate remove-background`", "Cut the subject out of an image"],
      ["`vg generate upload`", "Upload a file and get a URL the other commands take"],
      ["`vg generate pricing`", "Show a model's price"],
      ["`vg generate run`", "Run any model by its endpoint id"],
      ["`vg generate models`", "Search the models"],
      ["`vg generate schema`", "Show a model's inputs and outputs"],
      ["`vg generate docs`", "Search the models' documentation"],
    ],
  },
  {
    title: "Blender",
    rows: [
      ["`vg blender session`", "Create, list, resume, fork, restore or delete a scene"],
      ["`vg blender execute-code`", "Run Python in the scene"],
      ["`vg blender get-scene-info`", "List the scene's objects, materials and animations"],
      ["`vg blender preview`", "Take pictures of the scene from several angles"],
      ["`vg blender search-assets`", "Search Poly Haven for models, textures and HDRIs"],
      ["`vg blender import-asset`", "Bring in a model, an image or a Poly Haven asset"],
      ["`vg blender render`", "Render a scene or a model file as an image or a turntable video"],
      ["`vg blender export`", "Export the scene, or convert an FBX or OBJ to GLB"],
      ["`vg blender measure`", "Lay a grid in metres over pictures, or check a model against them"],
      ["`vg blender parts`", "Write the helpers that build a model from measured parts"],
      ["`vg blender decimate`", "Make a lighter copy that keeps the look"],
      ["`vg blender bake`", "Bake a detailed model's maps onto a game-ready one"],
      ["`vg blender project-texture`", "Paint pictures back onto a model"],
      ["`vg blender rig`", "Give a character a skeleton and animate it"],
      ["`vg blender add-animations`", "Add animations to a rigged character"],
    ],
  },
  {
    title: "3D models",
    rows: [
      ["`vg asset inspect-model`", "Report a GLB's triangles, size, textures, skeleton and clips"],
      [
        "`vg asset optimize`",
        "Fix a GLB's scale, facing and pivot, cut its triangles and compress it",
      ],
      ["`vg asset texture-compress`", "Resize and recompress a GLB's textures"],
      ["`vg asset render-model`", "Take review pictures of a three.js model written as code"],
      [
        "`vg asset rebuild-object`",
        "Rebuild an object from a picture as three.js code, one step at a time",
      ],
    ],
  },
  {
    title: "Sprites and images",
    rows: [
      ["`vg asset sprite-presets`", "List the animation presets: frames, timing and poses"],
      [
        "`vg asset sprite-prompt`",
        "Write the prompt for a sprite or a pose board, or to repair one frame",
      ],
      [
        "`vg asset slice-spritesheet`",
        "Cut a pose board into clean, aligned frames, a sheet and a GIF. `--recover` finds poses that drifted off the grid",
      ],
      ["`vg asset normalize-canvas`", "Put frames on one canvas size with a shared baseline"],
      ["`vg asset pack-spritesheet`", "Pack frames into a sheet and its JSON"],
      [
        "`vg asset inspect-image`",
        "List image sizes. With `--frame WxH`, also a sheet's filled cells and faulty frames",
      ],
      [
        "`vg asset sprite-baseline`",
        "Measure or fix where feet and centres sit in a sheet's cells",
      ],
      [
        "`vg asset pixel-snapper`",
        "Snap an image to its true pixel grid, or a sheet with `--cols` and `--rows`",
      ],
      ["`vg asset chroma-clean`", "Key out a flat coloured background"],
      [
        "`vg asset scale-image`",
        "Upscale pixel art by a whole number, or resize a picture smoothly",
      ],
      ["`vg asset align-framing`", "Match a render's framing to a reference, or crop a region"],
      ["`vg asset compare-reference`", "Put a reference and a capture side by side"],
      ["`vg asset inspect-aseprite`", "Read an Aseprite file as JSON"],
      ["`vg asset manifest-check`", "Check an asset manifest against the files on disk"],
      ["`vg asset manifest-export-json`", "Convert a Lua asset manifest to JSON"],
      ["`vg asset tilemap-editor`", "Edit a tilemap in the browser"],
    ],
  },
  {
    title: "Audio and video",
    rows: [
      ["`vg asset audio-master`", "Trim, level and encode an audio take"],
      ["`vg asset video-to-sheet`", "Turn a video into a sprite sheet"],
      ["`vg asset frames-to-video`", "Turn frames into a video"],
      ["`vg asset inspect-video`", "Inspect a video frame by frame: cuts, silences, stills"],
      ["`vg asset trailer-render`", "Cut and mix a trailer"],
    ],
  },
  {
    title: "Build and test",
    rows: [
      [
        "`vg new`",
        "Start a Phaser game, or three.js, React Three Fiber or no engine with `--engine`",
      ],
      ["`vg skills`", "List the game-studio skills, or read one"],
      ["`vg references search`", "Search prefabs, 3D models and captures of games"],
      ["`vg references get`", "Copy a prefab or a model into the game, or open a capture"],
      ["`vg playtest canvas`", "Check that a build draws and throws no page error"],
      ["`vg playtest scripted`", "Play a fixed sweep of inputs and report progress"],
      ["`vg playtest run`", "Have a model play the game and report"],
      ["`vg playtest`", "Drive a browser by hand: `open`, `click`, `press`, `screenshot` and more"],
      ["`vg animation`", "Check and film clips in the game's Animation Lab viewer"],
      ["`vg job status`", "Follow a long-running job, fetch its result or cancel it"],
    ],
  },
  {
    title: "Ship",
    rows: [
      ["`vg deploy`", "Publish a build at `{slug}.vibedgames.com`"],
      ["`vg games list`", "List your games"],
      ["`vg games browse`", "Browse everyone's games"],
      ["`vg games delete`", "Delete one of your games for good"],
      ["`vg games source`", "List or download a game's source as last deployed"],
      ["`vg games update`", "Rename a game, or make its source remixable or private"],
      ["`vg fork`", "Fork a remixable game's source into a new game of yours"],
      ["`vg distribute`", "Package a build for itch.io, Poki, iOS, Android and more"],
    ],
  },
  {
    title: "Account and setup",
    rows: [
      ["`vg whoami`", "Show the signed-in account"],
      ["`vg credits`", "Show your credit balance and recent usage"],
      ["`vg credits redeem`", "Redeem a credit code"],
      ["`vg credits buy`", "Start a card payment for credit"],
      ["`vg report issue`", "Report a bug in Vibedgames as a public GitHub issue"],
      ["`vg login`", "Sign in through the browser"],
      ["`vg logout`", "Sign out"],
      ["`vg init`", "Install `vg`, and the skills with `--skills`"],
      ["`vg update`", "Update `vg` and the installed skills"],
      ["`vg config`", "Show and change saved settings"],
      ["`vg completions`", "Print shell completions"],
    ],
  },
];
