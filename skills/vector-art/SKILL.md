---
name: vector-art
description: Draw finished Phaser 4 illustrations with TypeScript, Canvas paths, SVG and Graphics. Use for vector characters, cartoon scenery, shape puzzles and layered UI.
---

# Vector art for Phaser

Make one complete gameplay frame first. Set the gameplay size, silhouette,
light direction, shadow hue and outline width. Compare the hero with the
background in grayscale at phone size. Keep the strongest contrast on the
action. Give each interactive shape a distinct profile even without color.

1. Block in a distant low-contrast layer, a playable plane and foreground
   overlaps. Use curved contours, varied spacing and cropped edge details.
2. Sketch the hero in local coordinates. Use a few continuous Bézier curves
   for the silhouette, a clipped underside shadow and a small highlight
   facing the light. Repeat the same lighting rules across props.
3. Bake static groups once. Use Phaser Graphics for simple fills, CanvasTexture
   for gradients and complex paths, or load SVG at the largest displayed size.
   Phaser rasterizes SVG. Budget for the maximum camera zoom and device scale.
   Keep text, joints and changing game pieces separate.
4. Give each texture a unique key including any palette or size variant. Reuse
   it across instances and scene restarts. For example in a Scene:

```ts
if (!this.textures.exists("leaf")) {
  const texture = this.textures.createCanvas("leaf", 160, 96)!;
  const ctx = texture.context;
  ctx.scale(2, 2);
  ctx.fillStyle = "#27805b";
  ctx.fill(new Path2D("M3 35 Q16 -10 77 9 Q59 58 3 35"));
  ctx.fillStyle = "#94ce61";
  ctx.fill(new Path2D("M3 35 Q16 -10 77 9 Q31 16 3 35"));
  texture.refresh();
}
this.add.image(90, 120, "leaf").setDisplaySize(80, 48);
```

Keep the canvas padded for strokes. Texture memory starts around width ×
height × 4 bytes per RGBA surface. Avoid baking a full screen for each pose.
Check a narrow phone, high zoom, scene restart and the built game with
`playtest`. Fix clipping, seams and fuzzy edges before adding more detail.

## Integrate an illustrated character with painted scenery

Before drawing the hero, mark the strongest light, the color bouncing up
from the ground and the surface under the character. Use those colors on
the rig. For example, a character on moonlit water can pick up a narrow
warm rim on the moon side and cool reflected color along its jaw. Break
the reflection into moving slivers at the waterline. Vary the edges and
veins of its support to match neighboring leaves. Keep contact shadow on
the support when the character jumps.

Inspect the phone and wide shots at gameplay size. If the character looks
pasted on, compare outline weight, shadow softness and light direction to
the nearest painted prop. Fix the mismatch before adding particles. For
different aspect ratios, preserve horizon and interaction anchors and
compose the outer scenery separately when a crop cuts off the framing.
