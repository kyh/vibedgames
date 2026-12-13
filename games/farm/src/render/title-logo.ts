// Custom slab lettering. Each row is a 12-pixel-wide ink mask.
const letters = [
  [
    "###########.",
    "###########.",
    ".###....###.",
    ".###........",
    ".###..##....",
    ".#######....",
    ".#######....",
    ".###..##....",
    ".###........",
    ".###........",
    "#####.......",
    "#####.......",
  ],
  [
    "....####....",
    "...######...",
    "...######...",
    "..###..###..",
    "..###..###..",
    "..###..###..",
    ".##########.",
    ".##########.",
    ".###....###.",
    ".###....###.",
    "#####..#####",
    "#####..#####",
  ],
  [
    "##########..",
    "###########.",
    ".###....###.",
    ".###....###.",
    ".###....###.",
    ".#########..",
    ".########...",
    ".###..###...",
    ".###...###..",
    ".###...###..",
    "#####..#####",
    "#####...####",
  ],
  [
    "####....####",
    "####....####",
    ".####..####.",
    ".####..####.",
    ".##########.",
    ".##.####.##.",
    ".##.####.##.",
    ".##..##..##.",
    ".##......##.",
    ".##......##.",
    "####....####",
    "####....####",
  ],
];
export const LOGO_WIDTH = 112;
export const LOGO_HEIGHT = 46;

export const paintLogo = (ctx: CanvasRenderingContext2D) => {
  const offsets = [6, 29, 57, 85];
  const ink = (pad: number, dy: number, color: string) => {
    for (const [i, letter] of letters.entries()) {
      for (const [row, line] of letter.entries()) {
        for (const [column, pixel] of [...line].entries()) {
          if (pixel !== "#") {
            continue;
          }
          const x = (offsets[i] ?? 0) + column * 2;
          const y = 12 + row * 2;
          ctx.fillStyle = color;
          ctx.fillRect(x - pad, y + dy - pad, 2 + pad * 2, 2 + pad * 2);
        }
      }
    }
  };
  ink(3, 5, "#432432");
  ink(3, 2, "#432432");
  ink(3, 0, "#432432");
  ink(2, 4, "#91412c");
  ink(2, 2, "#bc6129");
  ink(2, 0, "#773928");
  ink(1, 0, "#cb742f");
  ink(0, 0, "#f4a336");
  ink(0, -1, "#ffd253");
  ink(0, -2, "#ffef96");
  // Two little leaves grow out of the A.
  const shoot = [
    "           XXXX ",
    "          XlllgX",
    " XXXXX   XllgggX",
    "XlllgXX XlggggX ",
    " XllgggXXggggX  ",
    "  XgggggXggXX   ",
    "   XXXXXgXX     ",
    "       XgX      ",
    "       XgX      ",
    "       XXX      ",
  ];
  for (const [y, row] of shoot.entries()) {
    for (const [x, value] of [...row].entries()) {
      if (value === " ") {
        continue;
      }
      const leaf = value === "l" ? "#c9e65e" : "#69af45";
      ctx.fillStyle = value === "X" ? "#47302a" : leaf;
      ctx.fillRect(32 + x, y, 1, 1);
    }
  }
};
