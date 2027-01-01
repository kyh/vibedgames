/** Skills that are about making media with a model from start to finish. */
export const LEFT_OUT_SKILLS: ReadonlySet<string> = new Set([
  "ai-models",
  "character-design",
  "cinematics",
  "generate",
  "pixel-art",
  "spritesheets",
]);

/** Files of the other skills that are, as `skill/path`. */
export const LEFT_OUT_FILES: ReadonlySet<string> = new Set([
  "asset-pipeline/references/media.md",
  "asset-pipeline/references/node-rules.md",
  "asset-pipeline/references/pipeline-patterns.md",
  "asset-pipeline/references/recipes.md",
  "asset-pipeline/references/utility-endpoints.md",
  "asset-pipeline/references/video-with-audio.md",
  "audio/references/generating-sound.md",
  "blender/references/character-selector.md",
]);

type Edit = readonly [passage: string, replacement: string];

/**
 * What the skills say differently at `/mcp/claude`, which serves no image,
 * video, audio or 3D generator (`lib/mcp-claude.ts`). The skills are written
 * for the whole toolset; each edit, by `skill/path`, swaps a passage that
 * sends the agent to a tool it can't see there for one it can follow. An edit
 * of a SKILL.md's description changes it wherever it is listed.
 *
 * `mcp-claude.test.ts` fails when a passage no longer stands in its skill, and
 * when a skill names a left-out tool or skill that no edit covers.
 */
export const SKILL_EDITS: ReadonlyMap<string, readonly Edit[]> = new Map<string, readonly Edit[]>([
  [
    "3d-action/SKILL.md",
    [
      [
        "Generating models and clips: `ai-models` →\n`references/3d.md`.",
        "Making models and clips: `blender`.",
      ],
      ["(`image-to-threejs`). Generate bodies, far props and variety.", "(`image-to-threejs`)."],
    ],
  ],
  [
    "3d-action/references/characters.md",
    [
      [
        "Generating, remeshing and rigging the mesh and clips: `ai-models` →\n`references/3d.md`. Identity and reference sheets: `character-design`.\n",
        "Building, remeshing and rigging the mesh and clips: `blender` →\n`references/character.md`.\n",
      ],
      ["**Generate from a clean, rig-ready image**", "**Model from a clean, rig-ready picture**"],
      [
        "decimate or remesh first (`ai-models` → `references/3d.md`)",
        "decimate or remesh first (`blender_decimate`)",
      ],
    ],
  ],
  [
    "art-direction/SKILL.md",
    [
      [
        'of the test scene in the intended look (`ai-models` →\n  `references/video-to-video.md`, "Blockout to look target") and measure\n  that. Keep it labelled as generated: it shows a target, never the game.\n  Before there is a test scene, generate one concept frame per key moment\n  of play',
        "of the test scene, paint over it with the person or find pictures of the\n  same place, hour and light, and measure those. Keep them labelled: they\n  show a target, never the game.\n  Before there is a test scene, collect one picture per key moment\n  of play",
      ],
    ],
  ],
  [
    "art-style/SKILL.md",
    [
      ["and generate or redraw every sprite to the", "and redraw every sprite to the"],
      [
        "Put the style's **Assets** line in\n  every generation prompt, so the art arrives in the style.",
        "Hold every asset to the\n  style's **Assets** line, so the art arrives in the style.",
      ],
    ],
  ],
  [
    "art-style/references/cel.md",
    [
      [
        'no baked light. Ask a generator for "flat cel\n  shading, two tones, clean line art".',
        "no baked light: flat cel\n  shading, two tones, clean line art.",
      ],
      [
        "Sprites from a generator: ask for the lines in **Assets**\nabove, and give all of them the same light side.",
        "Sprites from elsewhere: hold them to **Assets**\nabove, and give all of them the same light side.",
      ],
    ],
  ],
  [
    "art-style/references/low-poly.md",
    [
      [
        "lowers\n  them, and `ai-models` → `references/3d.md` names the generator that takes a\n  face count.",
        "lowers\n  them, and `blender` builds one to a face count.",
      ],
      [' Ask a generator for\n  a low face count, not only for "low poly" in the prompt.', ""],
    ],
  ],
  [
    "art-style/references/pixel.md",
    [
      [
        "`pixel-art-direction` (the picture) and `pixel-art` (the sprites). Neither needs\nthis module",
        "`pixel-art-direction`. It doesn't need\nthis module",
      ],
    ],
  ],
  [
    "art-style/references/realistic.md",
    [
      [
        "`references/procedural-art.md`,\n  `blender`, or `vg generate 3d`.",
        "`references/procedural-art.md`\n  or `blender`.",
      ],
    ],
  ],
  [
    "ask-me/SKILL.md",
    [
      [
        "| Pixel sprites, drawn vector shapes, generated 3D models, models built in Blender             | `pixel-art`, `vector-art`, `blender`    |",
        "| Their own art files, drawn vector shapes, models built in Blender, CC0 models                | `vector-art`, `blender`                 |",
      ],
      [
        "Generated assets\n   are cheap (`vg generate`), so ask for vibe and references, not asset lists.\n   If they can't picture the choice, generate one image of the same scene in each\n   style and let them point.",
        "Ask for vibe and references, and for any art\n   they already have, not asset lists.\n   If they can't picture the choice, link one shipped game in each\n   style and let them point.",
      ],
      ["before the first\n  asset is generated.", "before the first\n  asset is made."],
    ],
  ],
  [
    "asset-pipeline/SKILL.md",
    [
      [
        "Prepare game assets, chain voice, animation and video generation, validate manifests",
        "Prepare game assets, validate manifests",
      ],
      ["need fixing, checking or chaining before", "need fixing or checking before"],
      [
        "- For narration, batch generation and custom multi-step chains, follow [multi-step media](references/media.md). The [video sound](references/video-with-audio.md) guide covers individual shots. Cutscenes, talking portraits and lip-sync are `cinematics`.\n",
        "",
      ],
      [" What each check means is in `spritesheets`.", ""],
      [
        "staged like generated art, `pixel-art` Execution rule 6",
        "staged beside the originals, never over them",
      ],
    ],
  ],
  [
    "audio/SKILL.md",
    [
      [
        "Give a game its sound: a sound effect, music or voice line is generated with `vg generate sound|music|speech`, not synthesized by hand. Then make it sound finished: one master chain",
        "Make a game sound finished, from recordings the person has or licensed: one master chain",
      ],
      [
        "Generation is `vg generate` (see `generate`, `ai-models` →\n`references/text-to-audio.md`). Loading",
        "Start from sound files the person has, recorded or licensed (CC0 packs are\nthe quick way in), and keep each one's licence. Loading",
      ],
      [
        "Generating a sound bank: [references/generating-sound.md](references/generating-sound.md).\n",
        "",
      ],
    ],
  ],
  [
    "audio/modules/spatial-mix.md",
    [
      [
        "Generate 3–5 with `vg generate sound`, change a word in each prompt, and bring them",
        "Collect 3–5 recordings of each, and bring them",
      ],
    ],
  ],
  [
    "audio/references/qa-without-ears.md",
    [
      [
        "into a speech recogniser\n(`vg generate run fal-ai/wizper` or another endpoint from `ai-models` →\n`references/audio-to-text.md`) and compare",
        "into a speech recogniser\n(Whisper runs locally) and compare",
      ],
    ],
  ],
  [
    "audio/references/rhythm.md",
    [
      [
        "If the music is generated\n  (`vg generate music`), split stems with `fal-ai/demucs` and chart from\n  the featured stem,",
        "If you only have\n  the finished mix, split stems (Demucs runs locally) and chart from\n  the featured stem,",
      ],
    ],
  ],
  [
    "blender/SKILL.md",
    [
      [
        "- The `ai-models` skill's `references/3d.md`: generating a model, and the file tools that shrink, bake, paint and render one. Read it first when the asset is generated rather than built.\n- [`references/character-selector.md`](references/character-selector.md): an assembled Three.js character roster.\n",
        "",
      ],
      [
        "first get clean views of the approved concept from several angles (front, side, back, top, plain background) with `generate_image`, call out the parts the person cares about in the prompt, and let them pick a set.",
        "first get clean views of the approved concept from several angles (front, side, back, top, plain background): ask the person for theirs, or draw flat outlines they approve, and settle which parts they care about.",
      ],
      [
        "with a `model_url` returned by generation, export or upload",
        "with the URL an export or upload returned as its `model_url`",
      ],
      [
        " in one call: the `ai-models` skill's `references/3d.md` lists its clips. Use `generate_3d` for a mesh from a prompt or pictures when building one would take too long. Follow generation jobs with `job_status` using `endpoint_id` and `request_id`.",
        " in one call; its `clips` argument lists them.",
      ],
    ],
  ],
  [
    "blender/modules/clean-mesh.md",
    [
      ["A sculpted, melted or generated mesh", "A sculpted, melted or scanned mesh"],
      ["`vg blender decimate` (`ai-models` → `references/3d.md`)", "`vg blender decimate`"],
    ],
  ],
  [
    "blender/modules/creature-rig.md",
    [
      [
        "Leave them out of the generator's pictures, so they don't come fused to a leg.",
        "Cut them off a mesh where they are fused to a leg.",
      ],
    ],
  ],
  [
    "blender/references/building.md",
    [
      [
        "generate the mesh (`ai-models` → `references/3d.md`), or grow it from simple shapes with [`melt.md`]",
        "grow the mesh from simple shapes with [`melt.md`]",
      ],
    ],
  ],
  [
    "blender/references/character.md",
    [
      [" No 3D generator. The parts", " The parts"],
      ["Costs about $0.35, nearly all of it pictures. Expect", "Expect"],
      [
        "Use `generate_3d` instead (`ai-models` → `references/3d.md`) for a realistic human face seen close up, fur, or big loose hair, when the person wants it quickly, or when three rounds haven't brought the likeness.",
        "A realistic human face seen close up, fur and big loose hair are beyond it: use a finished model the person has, or one from `references_search`, and say so early.",
      ],
      [
        "| 1. Pictures | `generate_image`                                             | `vg generate image`                                                   |",
        "| 1. Pictures | the person's own                                             | the same                                                              |",
      ],
      [
        "Draw the other views, one `generate_image` call each, started together, every one from the person's own picture and never from another drawn view. Ask for:",
        "Ask the person for the other views. The ones they don't have you model from the front, so show them the back and sides early. Each picture should be:",
      ],
      ["Redraw the one that disagrees.", "Ask about the one that disagrees."],
    ],
  ],
  [
    "distribute/SKILL.md",
    [
      [
        "Make one (the `generate` skill; ask for a square app icon, full\n  bleed, no text, no transparency), save",
        "Draw one (`vector-art`) or ask the person for theirs: square, full\n  bleed, no text, no transparency. Then save",
      ],
    ],
  ],
  [
    "distribute/references/google-play.md",
    [
      [
        "Feature graphic: the `generate` skill at 1024×500\nfrom a screenshot as the reference.",
        "Feature graphic: 1024×500,\ncomposed from a screenshot and the game's own art.",
      ],
    ],
  ],
  [
    "distribute/references/web-portals.md",
    [
      [
        "the `generate` skill, from a screenshot as the\n  reference, at the portal's exact pixel size.",
        "composed from a screenshot and the game's own\n  art, at the portal's exact pixel size.",
      ],
    ],
  ],
  [
    "finish-it/SKILL.md",
    [["reuse and\n  generate assets without shame.", "reuse\n  assets without shame."]],
  ],
  [
    "fork/SKILL.md",
    [
      [
        "Keep large generated assets in\n  `.gitignore` if they push it past that; regenerate them with `vg generate`.",
        "Keep large assets in\n  `.gitignore` if they push it past that, and say where to get them.",
      ],
    ],
  ],
  [
    "game-design-doc/references/template.md",
    [
      [
        "**Skills:** `cinematics` for sequences and for a shot that needs direction,\n`character-design` for anyone who must look the same twice",
        "**Skills:** `3d-action` and `gameplay-animation` for how they move",
      ],
      [
        "say what may be spent on generating assets, or that the\nbuilder asks first",
        "say what may be spent on hosted tools, or that the\nbuilder asks first",
      ],
      [
        "| Still pixel sprite, background, parallax layer         | `pixel-art`                                                           |\n| 2D character with frame animation                      | `spritesheets`, timed with `sprite-animation`                         |",
        "| Pixel art the person has                               | `pixel-art-direction`, `asset-pipeline`                               |\n| 2D character with frame animation                      | `asset-pipeline`, timed with `sprite-animation`                       |",
      ],
      [
        "| `ai-models` → `references/3d.md`                                      |",
        "| `blender` → `references/character.md`, `references/building.md`       |",
      ],
      [
        "| Painted image or video clip                            | `generate`, with the model from `ai-models`                           |\n",
        "",
      ],
      [
        "`asset-pipeline`; `aseprite` for .ase; `pixel-art` for fake pixel art |",
        "`asset-pipeline`; `aseprite` for .ase                                 |",
      ],
    ],
  ],
  [
    "game-playbook/SKILL.md",
    [
      [
        "Pair a painted setting from `generate` with an",
        "Pair a painted setting the person has with an",
      ],
      [
        "Use `spritesheets` for frame animation.\n     For pixel art, set",
        "Time the frames with `sprite-animation`.\n     For pixel art, set",
      ],
      [
        "     - hero character still (`pixel-art` Recipe 1) → its animations as pose\n       boards (`spritesheets`: one board per action, sliced and packed\n       into `spritesheet.png` + JSON with the exact frame size).\n",
        "     - hero character: built and rigged in `blender`, its clips rendered as one\n       sheet (`blender` → `references/sprites.md`), or the person's frames packed\n       into `spritesheet.png` + JSON with the exact frame size\n       (`asset-pipeline`).\n",
      ],
      [
        "no alpha pass needed. A generated video, sliced into a frame strip, makes\n       great fire/explosion (see `pixel-art` Recipe 5).",
        "no alpha pass needed. Code makes them too (`vfx`).",
      ],
      [
        "`ai-models`'s `references/3d.md` (one path: mesh, then rig + clips).",
        "`blender`'s `references/character.md` (one path: mesh, then rig + clips).",
      ],
      ["rig, built from one generated reference image.", "rig, built from one reference image."],
      [
        "primitives/instances or a kit GLB, never a\n     fresh generation per copy.",
        "primitives/instances or a kit GLB, never a\n     fresh model per copy.",
      ],
      [
        "**Sound (both engines)** — `vg generate sound|music|speech`, then\n   `vg asset audio-master` on every take",
        "**Sound (both engines)** — recordings the person has or licensed, then\n   `vg asset audio-master` on every take",
      ],
      [
        "Each step's output URL feeds the next; chaining and polling:\n   `generate`. `vg asset`",
        "Each step's output URL feeds the next. `vg asset`",
      ],
      [
        "   - 2D still sprite or prop: `generate image --background transparent` (or\n     `generate remove-background`).\n",
        "   - 2D still sprite or prop: drawn with `vector-art`, rendered from `blender`, or the person's file →\n     `asset chroma-clean` when it has a flat background.\n",
      ],
      [
        "   - Frame-animated 2D character: `asset sprite-prompt anchor` → `generate image`\n     (the anchor) → `asset sprite-prompt pose-board` → `generate image` with\n     the anchor as reference → `asset slice-spritesheet` → `load.spritesheet`\n     with the frame size its JSON reports (`spritesheets`).\n   - Emitted-light FX: `generate video` on black → `asset video-to-sheet`\n     (`pixel-art` Recipe 5).\n   - 3D character: `generate 3d` → `blender decimate`",
        "   - Frame-animated 2D character: a rigged model's clips rendered as one sheet\n     (`blender` → `references/sprites.md`), or the person's frames → `asset pack-spritesheet`\n     (a sheet of poses first goes through `asset slice-spritesheet`) →\n     `load.spritesheet` with the frame size its JSON reports.\n   - Emitted-light FX: a clip on black → `asset video-to-sheet`, or `vfx` in code.\n   - 3D character: built in `blender` → `blender decimate`",
      ],
      [
        "   - 3D prop: `generate 3d` → `asset optimize`",
        "   - 3D prop: built in `blender`, or CC0 from `blender search-assets` → `asset optimize`",
      ],
      [
        "   - Sound: `generate sound|music|speech` → `asset audio-master`.",
        "   - Sound: a recording → `asset audio-master`.",
      ],
      [
        "- Loading AI sprite sheets **without exact frame dims**",
        "- Loading sprite sheets **without exact frame dims**",
      ],
      ["  (`spritesheets`, `asset-pipeline`).", "  (`asset-pipeline`)."],
      [
        "Use connected Vibedgames tools for\n   generation, asset processing,",
        "Use connected Vibedgames tools for\n   Blender, asset processing,",
      ],
      ["use authored or generated SFX/music —", "use recorded or licensed SFX/music —"],
      [
        "in a generation prompt,\n  or feeding a reference screenshot in as an image input. Describe the look;\n  refs are for review only.",
        "in a brief or a file name,\n  or tracing a reference screenshot. Describe the look;\n  refs are for review only.",
      ],
      ["loudness per family, generated banks, QA", "loudness per family, QA"],
    ],
  ],
  [
    "game-playbook/references/aaa-techniques.md",
    [
      [
        "`blender` → `modules/clean-mesh.md`; `ai-models` → `references/3d.md`                                                              |",
        "`blender` → `modules/clean-mesh.md`                                                                                                |",
      ],
      [
        "4. `ai-models` → `references/3d.md`: the hero",
        "4. `blender` → `references/character.md`: the hero",
      ],
      ["- **Without generation credits**, use Blender", "- **Without credits**, use Blender"],
    ],
  ],
  [
    "game-review/references/visual-bar.md",
    [
      [
        "variation and decals (`pixel-art`, `threejs` textures)",
        "variation and decals (`threejs` textures)",
      ],
      [
        "(`character-design`, `ai-models` 3d.md, `image-to-threejs`,",
        "(`blender`, `image-to-threejs`,",
      ],
      ["into a `vg generate` prompt. Describe", "into a brief or a file name. Describe"],
      [
        "- **Never feed a ref to `vg generate` as an image or edit input.** Refs are only\n  ever looked at.",
        "- **Never trace, paint over or ship a ref.** Refs are only\n  ever looked at.",
      ],
      [
        "This is the prompt vocabulary for every generation and the critic's checklist.",
        "This is the vocabulary for every asset brief and the critic's checklist.",
      ],
    ],
  ],
  [
    "image-to-threejs/SKILL.md",
    [
      [
        "For a still prop, a generated mesh is quicker.",
        "For a still prop, a mesh from `blender` is quicker.",
      ],
      ["driven by one generated\nreference image", "driven by one\nreference image"],
      [
        "This is the 3D sibling of `spritesheets`: generate one clean image with\n`vg generate`, run it through a staged pipeline, get a game-ready asset.",
        "Start from one clean image, run it through a staged pipeline, get a\ngame-ready asset.",
      ],
      [
        "| `vg generate 3d` (`ai-models` → `references/3d.md`) |",
        "| `blender`                                           |",
      ],
      [
        '```bash\nvg generate image \\\n  --prompt "A single <object>, <identity-defining features>, three-quarter view, centered, \\\nisolated game-prop reference on a plain flat light-grey background, even diffuse studio lighting, \\\nno cast shadow, full object visible with margin, sharp focus, no text, no props" \\\n  --image_size square_hd --download "./ref/<name>.{ext}" --json\n```\n\nThat runs the default model; `ai-models` picks another if you need one.\n\n**Look at what came back.** Models routinely ignore the view angle — a\n"three-quarter view" request often returns dead-on frontal, which hides the depth\naxis and makes every depth a guess. Re-roll; it is far cheaper than guessing.\n',
        "Use the person's own picture or photo, saved as `./ref/<name>.png`: a single\nobject in three-quarter view, centered on a plain flat background, even light,\nno cast shadow, the full object visible with margin.\n\n**Look at it first.** A dead-on frontal view hides the depth axis and makes\nevery depth a guess. Ask for another angle; it is far cheaper than guessing.\n",
      ],
      [
        "`ai-models`'s `3d.md` (the mesh branch)\n(reference-image prompt craft) · `spritesheets` (the 2D sibling) ·",
        "`blender` (the mesh branch) ·",
      ],
    ],
  ],
  [
    "pixel-art-direction/SKILL.md",
    [
      [
        "how to tell whether it does. `pixel-art` and\n`spritesheets` make the assets, `phaser`",
        "how to tell whether it does. `asset-pipeline`\nprepares the assets, `phaser`",
      ],
      ["the grid (`pixel-art` says why).", "the grid."],
      [
        "**Generated assets: one palette for all of them.** Each `vg generate` call\n  invents its own colours, and `vg asset pixel-snapper --k-colors` picks a\n  palette per image. Put the ramp hexes and the key direction in every asset\n  prompt (`pixel-art` → `references/prompts.md`), snap each asset to its grid,\n  then",
        "**Art from several sources: one palette for all of it.** Each artist or pack\n  brings its own colours, and `vg asset pixel-snapper --k-colors` picks a\n  palette per image. Snap each asset to its grid,\n  then",
      ],
      ["with numbers, before any generation:", "with numbers, before any asset is made:"],
      [
        'unlit colour (prompt for "flat\n  even lighting, no cast shadows, no highlights") plus',
        "unlit colour (flat,\n  even lighting, no cast shadows, no highlights) plus",
      ],
    ],
  ],
  [
    "pixel-art-direction/references/light-2d.md",
    [
      [
        'For generated art, derive one from the unlit sprite with the endpoint\n  `ai-models` names under "Normal, depth and PBR maps"\n  (`references/image-to-image.md`). Snap',
        "Derive one from the unlit sprite's height (a Sobel filter over a blurred\n  luminance or a hand-painted height map). Snap",
      ],
    ],
  ],
  [
    "pixel-art-direction/references/measure.md",
    [
      [
        "| regenerate with the scene's key direction, snap",
        "| redraw it with the scene's key direction, snap",
      ],
    ],
  ],
  [
    "production/SKILL.md",
    [
      [
        "and spend caps for generation (`vg generate\n  pricing` per endpoint, and a total the person agreed to).",
        "and a spend cap for hosted tools (a\n  total the person agreed to).",
      ],
      [
        "| `ai-models`, `blender`, `3d-action`      |",
        "| `blender`, `3d-action`                   |",
      ],
      [
        "| `blender`, `ai-models`                   |",
        "| `blender`, `image-to-threejs`            |",
      ],
    ],
  ],
  [
    "sprite-animation/SKILL.md",
    [
      [
        "Generating frames is pixel-art / spritesheets.",
        "Making frames is blender, packing them asset-pipeline.",
      ],
      [
        "**Generated sheets use these budgets**: `spritesheets` passes\nthe count as `--frames` when it makes the board. If a sheet",
        "**Sheets use these budgets**: pass\nthe count as `--frames` to `vg asset slice-spritesheet`. If a sheet",
      ],
      [
        "- `pixel-art` / `spritesheets`: generate the frames.",
        "- `asset-pipeline`: check and pack the frames.",
      ],
    ],
  ],
  [
    "teach-me/SKILL.md",
    [
      [
        "then generating\n   and integrating assets in it (`vg generate`, pixel-art workflows)",
        "then making\n   and integrating assets in it (`vector-art`, `blender`)",
      ],
      ["phaser, threejs, pixel-art, multiplayer", "phaser, threejs, vector-art, multiplayer"],
      ["asset-generation recipes", "asset recipes"],
    ],
  ],
  [
    "threejs/references/gameplay-systems.md",
    [
      [
        "## Wiring in generated assets\n\nGenerated GLB models and sound effects only matter",
        "## Wiring in finished assets\n\nGLB models and sound effects only matter",
      ],
      [
        "The generate skills produce the files; this closes the loop.",
        "The `blender` skill makes the models; this closes the loop.",
      ],
      ["- `vg generate` → GLB →", "- GLB →"],
      ["- `vg generate` → SFX/music →", "- SFX/music →"],
      [
        "Use the `ai-models` skill for the models: `references/3d.md` for meshes, rigs and clips, `text-to-audio` for sound. Keep generation and integration separate concerns: generate to disk, then load like any other asset.",
        "Use the `blender` skill for meshes, rigs and clips, and `audio` for sound. Keep making and integrating separate concerns: save to disk, then load like any other asset.",
      ],
    ],
  ],
  [
    "threejs/references/generated-assets.md",
    [
      ["# Generated Assets in a Running Game", "# Finished Assets in a Running Game"],
      [
        "Generation and integration are separate concerns. **Generate to disk, then load like any other asset.** This reference closes the loop the generate skills stop at: a GLB",
        "Making and integrating are separate concerns. **Save to disk, then load like any other asset.** This reference closes the loop: a GLB",
      ],
      [
        "Making the model, rig and clips is the `ai-models` skill's `references/3d.md`.",
        "Making the model, rig and clips is the `blender` skill.",
      ],
      ["covers procedural vs generated vs kit GLBs", "covers procedural vs mesh vs kit GLBs"],
      [
        '## Generated GLB → playable entity\n\n### 1. Generate to disk\n\nThe rig-and-animate step for characters is in the `ai-models` skill\'s `references/3d.md`; async runs and polling are the `generate` skill. This is the prop case:\n\n```bash\nvg generate 3d --prompt "a treasure chest, game asset" --target_polycount 8000 \\\n  --download ./public/models/chest/ --json\n```',
        "## GLB → playable entity\n\n### 1. Save to disk\n\nExport the model from Blender, run `asset_optimize` on it and save the result under `public/models/`.",
      ],
      ["A generated mesh arrives at an arbitrary", "A mesh from elsewhere arrives at an arbitrary"],
      [
        '### 1. Generate\n\n```bash\nvg generate sound --text "short metallic coin pickup chime, retro game" \\\n  --download ./public/sfx/pickup.mp3 --json\n```',
        "### 1. Save to disk\n\nRun the recording through `asset_audio_master` and save it as `public/sfx/pickup.mp3`.",
      ],
      [
        "If a clip is degenerate, regenerate the asset — don't",
        "If a clip is degenerate, export the asset again — don't",
      ],
      [
        "### Hero vs procedural: don't generate 40 GLBs\n\nGenerate **one hero-fidelity",
        "### Hero vs procedural: don't make 40 GLBs\n\nMake **one hero-fidelity",
      ],
      ["Forty unique generated GLBs", "Forty unique GLBs"],
      [
        "- [ ] Models generated and downloaded to `public/` (not generated at runtime).",
        "- [ ] Models saved to `public/` (not fetched from elsewhere at runtime).",
      ],
    ],
  ],
  [
    "threejs/references/procedural-art.md",
    [
      [
        "For everything not worth a generation call: hazards",
        "For everything not worth a modelling session: hazards",
      ],
      [
        "anything organic come from\n`vg generate 3d` (`ai-models` → `references/3d.md`); props",
        "anything organic come from\n`blender`; props",
      ],
    ],
  ],
  [
    "trailers/SKILL.md",
    [
      [
        "Shot language, lenses, camera moves, multi-shot continuity and storyboards:\n`cinematics`. Chaining generation steps (music,\nVO, a generated establishing shot): `asset-pipeline` → `references/media.md`. The game's own sound:\n`audio`.",
        "The game's own sound: `audio`.",
      ],
      [
        "(the game's own score, or generated with `vg generate music`) as short",
        "(the game's own score, or licensed tracks) as short",
      ],
      [
        "Generation is billed to their Vibedgames credit. State what will\n  be generated (music, VO, any video) and the likely cost from\n  `vg generate pricing <id> --json`, and get a yes before the first paid call.",
        "Hosted rendering is billed to their Vibedgames credit, from $0.01 a\n  job. Say so, and get a yes before the first paid call.",
      ],
      [
        ", music/VO/SFX through `vg generate`, and measurable",
        ", music, VO and SFX, and measurable",
      ],
    ],
  ],
  [
    "trailers/references/plan.md",
    [
      [
        "music they\n  own or licensed, then generated (`vg generate music`; give it a\n  structured prompt per section: intro, build, drop, break, outro, with\n  durations that match your edit).",
        "music they\n  own or licensed, with sections (intro, build, drop, break, outro) that\n  match your edit.",
      ],
      [
        "new\nlines through `vg generate speech`, voices chosen by the person from\nsamples.",
        "new\nlines recorded by the person or an actor they choose.",
      ],
      [
        "Measure a\n  generated track too: its tempo and sections only approximate what the\n  prompt asked for. Find",
        "Find",
      ],
    ],
  ],
  [
    "vfx/SKILL.md",
    [
      [
        "- **Generated spell/ability boards**: `pixel-art` Recipe 6 — 12-frame 4×3\n  board → 128px strip;",
        "- **Spell/ability sheets the person has**: 12-frame 4×3\n  board → 128px strip;",
      ],
      ["- `pixel-art`: generating FX sprites on black for ADD.\n", ""],
      [
        "natively coloured sequences or generate a board per colour.",
        "natively coloured sequences.",
      ],
    ],
  ],
  [
    "vg-setup/SKILL.md",
    [
      [
        "`generate_*` for art and audio, `asset_*` for processing",
        "`blender_*` for 3D models, `asset_*` for processing",
      ],
      [
        "`generate` (except runs the `codex` provider handles locally; `--async` runs and\nURL references fall back to Vibedgames), `credits`",
        "`credits`",
      ],
      [
        "## 5. Credit for generation and cloud jobs\n\nHosted generation and cloud processing spend",
        "## 5. Credit for cloud jobs\n\nCloud processing spends",
      ],
    ],
  ],
]);
