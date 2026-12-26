# Print

A woodblock print (ukiyo-e): few inks, contour waves, paper grain, one red sun.
Suits calm games, strategy, sailing and folklore.

## What makes it

- **Tone**: two steps, close in value. Contrast stays low.
- **Shade**: a greyed blue.
- **Line**: about 3 px at 1080p, deep indigo.
- **Colour**: 12–16 inks for the whole game: indigo, faded blues, paper, ochre,
  moss, and one red.
- **Place**: a sky fading from blue into paper, a flat red sun, waves as contour
  lines.
- **Finish**: visible paper grain over the whole picture.
- **Assets**: "ukiyo-e woodblock print, limited ink palette, flat areas".

## In three.js

Read [drawn.md](drawn.md) first: the module, the wiring and the tuning order that
every drawn style shares. Copy into the project as `src/looks/print.ts`.

```ts
import type { Liquid, Style } from "../modules/stylize.ts";

const water: Liquid = {
  contours: { color: "#7fabc6", spacing: 0.16 },
  deep: "#123860",
  edge: { color: "#f7edd3", laps: 0.6, width: 0.12 },
  fade: 1.3,
  flow: 0.35,
  shallow: "#8fb7bd",
  sky: 0.1,
  steps: 0.4,
};

export const print: Style = {
  finish: {
    outline: { color: "#14233f", far: 60, fold: 0.9, width: 3 },
    palette: {
      colors: [
        "#14233f",
        "#2d5f8c",
        "#4d86a8",
        "#8fb7bd",
        "#f7edd3",
        "#e3c48a",
        "#c08a52",
        "#dc4a30",
        "#8a9c63",
        "#4f6b4a",
        "#6b4a3a",
        "#8e9a8c",
        "#c9d3c4",
        "#7d665c",
        "#7b7c76",
        "#47657f",
      ],
      dither: 0,
      mix: 0.7,
    },
    paper: 0.8,
  },
  haze: [25, 120],
  liquid: water,
  shading: { bands: 2, shade: "#8390a8" },
  sky: {
    clouds: { amount: 0.4, color: "#fbeed2", shade: "#ecd3a4" },
    disc: { low: "#e2694a", rise: 12, size: 0.09, top: "#dc4a30" },
    horizon: "#f6e3bb",
    top: "#4d86a8",
  },
  sun: "#fff4de",
};
```

## In 2D (Phaser 4)

Pick every fill from the ink list, so nothing has to be converted. Draw line and
shade as in [cel.md](cel.md), and waves as evenly spaced strokes. The paper is one
grain texture in a scene of its own, so the game camera can zoom, shake and scroll
without moving it:

```ts
class Paper extends Phaser.Scene {
  create() {
    if (!this.textures.exists("paper")) {
      const paper = this.textures.createCanvas("paper", 256, 256)!;
      const grain = paper.context.createImageData(256, 256);
      for (let i = 0; i < grain.data.length; i += 4) {
        const v = 225 + Math.random() * 30;
        grain.data.set([v, v, v * 0.97, 255], i);
      }
      paper.context.putImageData(grain, 0, 0);
      paper.refresh();
    }
    const { height, width } = this.scale;
    const sheet = this.add
      .tileSprite(0, 0, width, height, "paper")
      .setOrigin(0)
      .setBlendMode(Phaser.BlendModes.MULTIPLY);
    const fit = (size: Phaser.Structs.Size) => {
      sheet.setSize(size.width, size.height);
    };
    this.scale.on("resize", fit);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", fit);
    });
  }
}

// once, from the first game scene
this.scene.add("paper", Paper, true); // drawn above every scene added before it
```

## Make it this game's

- **The inks are the style.** Every colour moves toward the nearest one, so a
  hue with no ink near it changes: a pink wall turns purple. For each main
  material add its lit colour, its shadow (colour × `shade`) and one step
  lighter, then sky, near-black and paper. 12–16 in all. Fewer reads as more
  printed.
- **`palette.mix: 0.7`** leaves a little of the true colour. At 1 it turns into
  a poster.
- **One red.** The sun disc has it; the hero needs it too, and nothing else.
- **Water is contour lines, not foam.** `contours.spacing` is how far apart the
  brush strokes are.

## Watch for

- **Low contrast by nature.** Check the hero and threats in a greyscale capture.
- **A strange stripe across the sea**: the ink halfway between the water and the
  horizon colour is missing.
