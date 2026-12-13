import type { GameScene } from "../scenes/game-scene";
import { TILE } from "../config";
import { getWorldMap } from "../world/map-store";
import { inField, tileFlipX, tileFlipY, tileIndex, tileRotate } from "../world/worldmap";
import type { WorldMapTileLayer } from "../world/worldmap";

const drawable = (source: unknown): source is CanvasImageSource =>
  source instanceof HTMLImageElement ||
  source instanceof HTMLCanvasElement ||
  (typeof ImageBitmap !== "undefined" && source instanceof ImageBitmap);

// Include recognizable landmarks such as the windmills, boats and wells.
// Live resources are drawn separately so chopping a tree clears it from the chart.
const paintLandmarks = (ctx: CanvasRenderingContext2D, g: GameScene) => {
  const map = getWorldMap();
  for (const s of map.sprites) {
    if (!/^spr_deco_(?:windmill$|windmill_withshadow|coracle|well|minecart)/u.test(s.sprite)) {
      continue;
    }
    const frame = g.textures.getFrame("deco-atlas", `${s.sprite}/0`);
    const def = map.deco[s.sprite];
    if (!def || !frame || !drawable(frame.source.image)) {
      continue;
    }
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.scale(s.sx, s.sy);
    ctx.drawImage(
      frame.source.image,
      frame.cutX,
      frame.cutY,
      frame.cutWidth,
      frame.cutHeight,
      frame.x - def.ox,
      frame.y - def.oy,
      frame.cutWidth,
      frame.cutHeight,
    );
    ctx.restore();
  }
};

// Render the current island directly from the game atlas. The parchment chart
// omits atmospheric layers, so cloud cover never hides paths or crossings.
const paintLayer = (
  ctx: CanvasRenderingContext2D,
  layer: WorldMapTileLayer,
  atlas: CanvasImageSource,
) => {
  const { grid, w, name } = layer;
  for (const [i, v] of grid.entries()) {
    if (v < 0) {
      continue;
    }
    const x = i % w;
    const y = Math.floor(i / w);
    if (name.startsWith("decoration") && inField(x, y)) {
      continue;
    }
    const n = tileIndex(v);
    ctx.save();
    ctx.translate(x * TILE + TILE / 2, y * TILE + TILE / 2);
    if (tileRotate(v)) {
      ctx.rotate(Math.PI / 2);
    }
    ctx.scale(tileFlipX(v) ? -1 : 1, tileFlipY(v) ? -1 : 1);
    ctx.drawImage(
      atlas,
      (n % 64) * TILE,
      Math.floor(n / 64) * TILE,
      TILE,
      TILE,
      -TILE / 2,
      -TILE / 2,
      TILE,
      TILE,
    );
    ctx.restore();
  }
};

export const paintChart = (canvas: HTMLCanvasElement, g: GameScene) => {
  const map = getWorldMap();
  canvas.width = map.w * TILE;
  canvas.height = map.h * TILE;
  const ctx = canvas.getContext("2d");
  const atlas = g.textures.get("atlas").getSourceImage();
  if (!ctx || !drawable(atlas)) {
    return;
  }
  ctx.imageSmoothingEnabled = false;
  for (const layer of map.tileLayers) {
    if (layer.name.startsWith("cloud")) {
      continue;
    }
    paintLayer(ctx, layer, atlas);
  }
  paintLandmarks(ctx, g);
  for (const o of g.world.objects) {
    if (o.type !== "tree" && o.type !== "rock") {
      continue;
    }
    const tree = o.variant === "tree2" ? "spr_deco_tree_02" : "spr_deco_tree_01";
    const frame =
      o.type === "rock"
        ? g.textures.getFrame("obj-rock")
        : g.textures.getFrame("deco-atlas", `${tree}/0`);
    if (!frame || !drawable(frame.source.image)) {
      continue;
    }
    const { cutX, cutY, cutWidth, cutHeight } = frame;
    ctx.drawImage(
      frame.source.image,
      cutX,
      cutY,
      cutWidth,
      cutHeight,
      (o.tx + 0.5) * TILE - cutWidth / 2,
      (o.ty + 1) * TILE - cutHeight,
      cutWidth,
      cutHeight,
    );
  }
};
