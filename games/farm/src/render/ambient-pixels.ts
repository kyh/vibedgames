import type Phaser from "phaser";

// White masks share a texture and take their local palette from the weather,
// flowers or water. One character is one source pixel at the farm's scale.
const pixels = {
  butterfly: ["++   ++", "+#. .#+", " +#.# +", " +#.# +", "  + +  "],
  closed: ["  + +  ", "  # #  ", "  #.#  ", "  +.+  ", "       "],
  flake: [" + ", "+#+", " + "],
  gleam: ["  +  ", "  #  ", "+###+", "  #  ", "  +  "],
  leaf: ["  ++", " +##", "+#++", " +  "],
  petal: [" #+", "+# "],
  ring: ["   +###+   ", " +       + ", "#         #", " +       + ", "   +###+   "],
  speck: ["#"],
  streak: ["#", "#", "#", "#", "#", "#"],
  wake: ["  +#####+  ", "##       ##", "  +#####+  "],
};

export const AMBIENT_ATLAS = "farm-ambient-pixels";

export const prepareAmbientPixels = (scene: Phaser.Scene): void => {
  if (scene.textures.exists(AMBIENT_ATLAS)) {
    return;
  }
  const texture = scene.textures.createCanvas(AMBIENT_ATLAS, 128, 64);
  if (!texture) {
    throw new Error("Could not create farm ambience texture");
  }
  const ctx = texture.getContext();
  const palette = new Map([
    ["#", "#fff"],
    ["+", "#ffffffae"],
    [".", "#504050"],
  ]);
  let left = 0;
  for (const [frame, rows] of Object.entries(pixels)) {
    const width = rows[0]?.length ?? 0;
    for (const [y, row] of rows.entries()) {
      for (const [x, c] of [...row].entries()) {
        const color = palette.get(c);
        if (color) {
          ctx.fillStyle = color;
          ctx.fillRect(left + x, y, 1, 1);
        }
      }
    }
    texture.add(frame, 0, left, 0, width, rows.length);
    left += width + 2;
  }
  // A soft falloff behind the bright pixel core. Draw only at startup.
  const halo = ctx.createRadialGradient(25, 33, 0, 25, 33, 24);
  halo.addColorStop(0, "#fff");
  halo.addColorStop(0.3, "#ffffff84");
  halo.addColorStop(1, "#ffffff00");
  ctx.fillStyle = halo;
  ctx.fillRect(1, 9, 48, 48);
  texture.add("halo", 0, 1, 9, 48, 48);
  ctx.drawImage(texture.canvas, 1, 9, 48, 48, 54, 9, 15, 15);
  ctx.fillStyle = "#fff";
  ctx.fillRect(61, 16, 1, 1);
  texture.add("glow", 0, 54, 9, 15, 15);
  texture.refresh();
};
