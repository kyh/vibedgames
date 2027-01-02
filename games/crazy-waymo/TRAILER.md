# City action reel

Open `?trailer=1` for five shots of the current Waymo. The reel runs for 15.95 seconds of simulation, plus scenery loading. It uses the game's car, physics, traffic, day cycle and effects. Trailer sessions stay offline and never write the saved best.

| Shot               | Seconds | Action                                                         |
| ------------------ | ------: | -------------------------------------------------------------- |
| `hill-lead`        |     2.6 | Track the car from the front as it leans down the hill         |
| `drift-orbit`      |     3.6 | Swing around the junction through the charge and mini-turbo    |
| `jump-game`        |    1.55 | Follow the launch and landing on Nob Hill with the driving HUD |
| `bridge-sprint`    |     4.0 | Boost through the Golden Gate towers in the evening light      |
| `twin-peaks-vista` |     4.2 | Pull back from the summit road to reveal the bay               |

Use `&manual=1` to start with sound, `&loop=1` to repeat, or `&clean=1` to hide the HUD and dialogue. Escape returns to the game. The wider shot catalog remains available by name. For example, `?trailer=1&scene=drift-orbit,bridge-sprint&clean=1` runs just those two shots.

The Discover card uses a separate silent 640×360 H.264 loop at 30 fps, uploaded with `node apps/cli/scripts/add-cover.ts crazy-waymo <video>` and named by `clip` in `packages/contract/src/games/featured-games.ts`. Its three shots use every other simulation tick at 60 Hz. The illustrated covers live in `apps/web/public/covers` and the landscape share image in `public/og.jpg`. The stills below are clean in-game captures.

![Hill descent](art/trailer/hill.webp)
![Intersection drift](art/trailer/drift.webp)
![Nob Hill jump](art/trailer/jump.webp)
![Golden Gate boost](art/trailer/bridge.webp)
![Twin Peaks at dusk](art/trailer/bay.webp)

## Capture

```sh
# From the repo root. Builds, starts preview, records footage and clean references.
node games/crazy-waymo/tools/capture-trailer.mts --out /tmp/crazy-waymo-trailer

# Reuse a running dev server.
node games/crazy-waymo/tools/capture-trailer.mts \
  --url http://localhost:5194 --out /tmp/crazy-waymo-trailer
```

Requires Chrome, `ffmpeg`, and `ffprobe`. Keep capture Chrome foregrounded;
run one browser capture at a time. `--no-clean` skips the second pass.
`--scene <id>` captures one shot. `--reencode <raw-directory>` repeats encoding
without another browser run. Raw captures are retained at the reported path.

Outputs:

- `crazy-waymo-trailer.mp4`: 1920×1080 H.264, AAC game sound/music; gameplay HUD and NPC comments.
- `crazy-waymo-clean.mp4`: same shot list, HUD and dialogue hidden.
- `clean-shots/`: individual reference clips and three stills per shot.
- `review/`: individual footage clips, stills and contact sheet.
- `report.json`: dimensions, frame rate, audio peak, timeline, alignment, removed stalls and errors.

The recorder preserves Chrome's native 25 fps footage; it invents no motion frames.
Each shot is trimmed using its reported visible interval, removing scenery-loading
holds. Near-identical recorded frames held for at least 240 ms are reduced to one
frame; the matching audio span is cut with them. Shot clips copy the master at
forced keyframes, avoiding another lossy encode.
Audio comes from the game's final WebAudio output. A temporary white plate
synchronizes audio/video and is excluded from the export. Alignment is accurate
to about one recorded frame plus audio encoder latency.

## Video model input

Use one clean shot per generation, paired with its still. Keep the HUD/comment
version as the reference for game behavior. Add hero shots, titles and text in the
later edit. Generated city detail and vehicle motion need comparison against the
source; do not assume the model preserved geography, contacts or driving rules.

Suggested direction:

> Preserve the input shot's camera path, vehicle silhouette, driving direction,
> timing, road layout and landmark positions. Improve lighting and surface detail.
> Keep the same vehicles and actions. No added roads, stunts, logos, text or UI.

Current reference workflows support targeted video restyling and image guidance:
[Runway video editing](https://help.runwayml.com/hc/en-us/articles/52150503729171-Aleph-2-0-Prompting-Guide),
[Veo reference images and first/last frames](https://deepmind.google/models/veo/).
