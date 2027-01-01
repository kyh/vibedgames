# Measuring the pixel look

Look first, at the size the game ships and in 4× crops. Numbers come last:
they find what the eye skims past (lone pixels, a dead flat wall, a palette
that cannot hold a reference) and show whether a fix moved anything.

## The bars

Measure captures of the running game at their **native** resolution (one art
pixel per sample). Luma is Rec.709 luma of the sRGB bytes, 0–1. Bands come
from measured frames in this style; a dark scene or a scene with large calm
areas on purpose has its own column.

| metric           | what it measures                                       | generic  | dark scene | big calm areas | when it fails, look at                                       |
| ---------------- | ------------------------------------------------------ | -------- | ---------- | -------------- | ------------------------------------------------------------ |
| `isolatedPct`    | px with no equal 4-neighbour                           | ≤ 2.5    | ≤ 2.5      | ≤ 2.5          | 1 px marks, rotated sprites, dither fields, unsnapped assets |
| `flatPct`        | share of 9×9 windows (not dark) with luma range < 0.04 | ≤ 22     | ≤ 22       | ≤ 50           | big untextured areas, a light pool that became one tone      |
| `contrast`       | median 9×9 luma range                                  | ≥ 0.11   | ≥ 0.06     | ≥ 0.05         | flat art, too much fill light                                |
| `largestFlatPct` | largest one-colour region (not dark)                   | ≤ 2.5    | ≤ 2.5      | ≤ 2.5          | a wall or sky band with no variation                         |
| `darkPct`        | px with luma < 0.135                                   | ≤ 40     | info       | ≤ 40           | murk; compare with the reference                             |
| `blackPct`       | px with luma < 0.045                                   | ≈ 0      | 5–30       | info           | crushed blacks: lift them to the palette's ink               |
| `hotPct`         | luma > 0.75 and saturation > 0.5                       | ≤ 0.5    | ≤ 1        | ≤ 0.5          | saturated highlights; only small emitters may be hot         |
| `satP50`         | median HSV saturation                                  | 0.3–0.43 | info       | info           | candy colours, or grey mush                                  |
| `colours`        | distinct colours on screen                             | 24–96    | 24–96      | 24–96          | an unsnapped asset (hundreds), or too few ramps              |

- **A reference sets the bands when there is one.** Measure the locked refs
  (`game-review` → `references/visual-bar.md`) the same way and hold the game
  to their range, widened by about 15 %. Keep `isolatedPct`, `largestFlatPct`
  and `colours` on the generic band: soft or generated refs are not comparable
  there.
- **Several refs that disagree** make bands so wide that anything passes.
  Judge against the closest ref alone too.
- **Bloom and additive FX add colours** after the palette, so `colours` can
  run over on a correct frame. A starfield adds about its star count to the
  lone pixels: report it, don't remove the stars.
- **A blockout fails by design.** Check the bars after light and detail, not
  before.
- **Explain, don't chase.** A fine lattice is busy by nature; a frame that
  matches its reference and misses a band shows the band is wrong for this
  subject. Keep calm areas calm and say so.

## Measuring a frame

Skills ship no scripts, so put this in the game as a dev-only module (for
example `src/dev/pixel-art-direction.ts`, imported only when `import.meta.env.DEV`) and
read it with `vg playtest eval`. It works on any `ImageData`.

```js
export const pixelLook = (img, scale = 1) => {
  const w = Math.floor(img.width / scale),
    h = Math.floor(img.height / scale);
  const n = w * h,
    rgb = new Uint32Array(n),
    L = new Float32Array(n),
    sats = [];
  let dark = 0,
    black = 0,
    hot = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = (y * scale * img.width + x * scale) * 4,
        i = y * w + x;
      const r = img.data[o],
        g = img.data[o + 1],
        b = img.data[o + 2];
      rgb[i] = (r << 16) | (g << 8) | b;
      const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      const mx = Math.max(r, g, b),
        s = mx ? (mx - Math.min(r, g, b)) / mx : 0;
      L[i] = l;
      sats.push(s);
      if (l < 0.135) dark++;
      if (l < 0.045) black++;
      if (l > 0.75 && s > 0.5) hot++;
    }
  let isolated = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        c = rgb[i];
      if (!(
        (x > 0 && rgb[i - 1] === c) ||
        (x < w - 1 && rgb[i + 1] === c) ||
        (y > 0 && rgb[i - w] === c) ||
        (y < h - 1 && rgb[i + w] === c)
      ))
        isolated++;
    }
  const ranges = [];
  let flat = 0,
    windows = 0;
  for (let y = 4; y < h - 4; y += 3)
    for (let x = 4; x < w - 4; x += 3) {
      let lo = 1,
        hi = 0,
        sum = 0;
      for (let dy = -4; dy <= 4; dy++)
        for (let dx = -4; dx <= 4; dx++) {
          const l = L[(y + dy) * w + x + dx];
          lo = Math.min(lo, l);
          hi = Math.max(hi, l);
          sum += l;
        }
      ranges.push(hi - lo);
      if (sum / 81 >= 0.135) {
        windows++;
        if (hi - lo < 0.04) flat++;
      }
    }
  ranges.sort((a, b) => a - b);
  sats.sort((a, b) => a - b);
  const seen = new Uint8Array(n),
    stack = [];
  let largest = 0;
  for (let s = 0; s < n; s++) {
    if (seen[s] || L[s] < 0.135) continue;
    let size = 0;
    seen[s] = 1;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop(),
        x = i % w;
      size++;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w])
        if (j >= 0 && j < n && !seen[j] && rgb[j] === rgb[i]) {
          seen[j] = 1;
          stack.push(j);
        }
    }
    largest = Math.max(largest, size);
  }
  const pct = (v) => +((100 * v) / n).toFixed(2);
  return {
    size: `${w}x${h}`,
    colours: new Set(rgb).size,
    isolatedPct: pct(isolated),
    flatPct: windows ? +((100 * flat) / windows).toFixed(1) : 0,
    contrast: +ranges[Math.floor(ranges.length / 2)].toFixed(3),
    largestFlatPct: pct(largest),
    darkPct: pct(dark),
    blackPct: pct(black),
    hotPct: pct(hot),
    satP50: +sats[Math.floor(n / 2)].toFixed(2),
  };
};

export const imageDataOf = (source) => {
  const c = document.createElement("canvas");
  c.width = source.naturalWidth ?? source.width;
  c.height = source.naturalHeight ?? source.height;
  const ctx = c.getContext("2d");
  ctx.drawImage(source, 0, 0);
  return ctx.getImageData(0, 0, c.width, c.height);
};
```

Wire it to the game and to a reference:

```js
// Phaser: snapshot the next rendered frame; scale = canvas px per art px
window.__PIXEL_LOOK__ = (scale) =>
  new Promise((done) => game.renderer.snapshot((img) => done(pixelLook(imageDataOf(img), scale))));

// a locked ref: the dev server serves the project root, so refs/ is reachable
// without ever shipping it (keep refs out of public/)
window.__PIXEL_LOOK_REF__ = async (path, scale = 1) => {
  const img = new Image();
  img.src = path;
  await img.decode();
  return pixelLook(imageDataOf(img), scale);
};
```

```sh
vg playtest eval "window.__PIXEL_LOOK__(1)" --json
vg playtest eval "window.__PIXEL_LOOK_REF__('/refs/ref-01-forest.png', 4)" --json
```

`scale` is the canvas pixels per art pixel: 1 when the game renders at its
internal size and the browser scales it up (Phaser `zoom`), the integer zoom
when the canvas itself is drawn large. A ref that is upscaled pixel art takes
its own grid size (`vg asset pixel-snapper` reports it).

## Palette fit

Snap a reference (or an asset) to the game's palette to see what the palette
cannot paint. A mean distance over about 0.04 (Oklab) means visible colour
shifts; a reference that uses only a third of the entries, or turns warm greys
violet, means the palette is missing a ramp.

```js
const oklab = (c) => {
  const f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const r = f((c >> 16) & 255),
    g = f((c >> 8) & 255),
    b = f(c & 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};

// snaps img in place to the nearest palette entry; returns how well it fit
export const paletteFit = (img, palette) => {
  const pal = palette.map((hex) => parseInt(hex.replace("#", ""), 16));
  const lab = pal.map(oklab),
    used = new Map(),
    cache = new Map();
  let total = 0,
    count = 0;
  for (let o = 0; o < img.data.length; o += 4) {
    if (img.data[o + 3] < 128) continue;
    const c = (img.data[o] << 16) | (img.data[o + 1] << 8) | img.data[o + 2];
    let hit = cache.get(c);
    if (!hit) {
      const p = oklab(c);
      let best = 0,
        bd = Infinity;
      lab.forEach((q, i) => {
        const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      hit = [best, bd];
      cache.set(c, hit);
    }
    total += hit[1];
    count++;
    used.set(hit[0], (used.get(hit[0]) ?? 0) + 1);
    const p = pal[hit[0]];
    img.data[o] = p >> 16;
    img.data[o + 1] = (p >> 8) & 255;
    img.data[o + 2] = p & 255;
  }
  return { meanDistance: +(total / count).toFixed(3), used: used.size, of: pal.length };
};
```

The same function remaps a generated asset onto the game's palette: put the
snapped `ImageData` back on a canvas and save it, so every sprite, tile and
background shares the ramps. Re-measure the whole frame after any palette
change: a new entry is a candidate for every pixel.

## Motion: boil and still masses

On a recording of the game at rest (`vg playtest` records; `game-review` →
Feel critic), compare frames 0.25 s apart:

- **Boil:** at most about 1 % of play-plane pixels change colour per 0.25 s
  at rest, 0.2 % of the background. A solid hot area is boil (drifting noise,
  fog or a flickering cast light re-snapping); hot edges are a moving mass,
  which is fine.
- **Still mass:** any plane over a tenth of the frame where nothing changes
  over several seconds is a backdrop. Give it a mover in its own layer pixels.
- **Rigid background:** pan the camera 8 and 64 px. Background pixels may
  only translate at their layer's parallax; light, glow or dither that
  re-forms on a pan is screen-space light over a scrolling layer
  ([light-2d.md](light-2d.md)).

## Common misses

| the frame shows                                                | why                                                                         | fix                                                                                                          |
| -------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| round tone blobs ("camouflage") on a wall, floor or cliff      | patches cut from free noise are round whatever the surface is               | patches made of the surface's own units (bricks, planks, courses), few, large and aligned                    |
| a big flat plane: one tone with marks painted on               | no form, so light lifts it evenly                                           | three-scale silhouette, lit tops and shade under lips, a normal map under computed light                     |
| calm areas with nothing in them                                | "calm" read as "empty"                                                      | 2–3 large soft shapes with narrow seams, lines that follow the surface, far silhouettes a step off the haze  |
| the same tree, rock or house again and again                   | one asset placed at a new x                                                 | per-instance variation (height, lean, flip, a gap, a dead one); never two equal silhouettes in view          |
| far planes as pale boxes in daylight                           | haze ate every dark                                                         | marked darks on far masses (openings, shade under overhangs); each far plane its own hue a step off the haze |
| busy speckle in the detail plane                               | 1 px marks everywhere                                                       | clusters of 2 px or more with quiet gaps                                                                     |
| grey or violet rings round small lamps and bright windows      | glow over a dark surface lands between ramps                                | a mix ramp for that light × material, a smaller halo, no neutral grey ramp to snap to                        |
| an overlay instead of light: additive triangles, painted pools | engine light looked wrong, so it was drawn over                             | light that lands on surfaces, drawn behind the actors; fix the light, don't cover it                         |
| a flash that pumps the whole frame                             | an intensity swing feeds every lit surface                                  | a steady light plus a short flash on the source's own pixels                                                 |
| a dead dark band along the top or bottom                       | framing ink stretched into a border                                         | ink only at corners and ends, with 2–3 dark tones and a rim from the nearest light                           |
| a hard black cone behind a figure next to a lamp               | the figure casts as a solid                                                 | figures don't block point lights; they get a contact shadow                                                  |
| a sprite that looks pasted in                                  | its painted light disagrees with the scene's key, or its pixel size differs | regenerate with the scene's key direction, snap it to the grid and the palette                               |
