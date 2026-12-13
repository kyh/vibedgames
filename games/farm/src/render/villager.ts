import type Phaser from "phaser";
import type { NpcDef, NpcId } from "../data/npcs";
import { CHAR_FRAMES } from "../data/character";
import { TILE, CHAR_ORIGIN_Y } from "../config";

// Draw each accessory once at sprite resolution. The dark contour and the
// two lighter shades match the character strips' pixel scale.
const HATS: Record<NpcId, readonly string[]> = {
  finn: [
    "      ####        ",
    "     #wwww#       ",
    "    #wwbbbb###    ",
    "   #wwbbbbbbby#   ",
    "   #bbbbbbbbbb#   ",
    "   #dddddddddd### ",
    "    #bbbbbbbbbbb# ",
    "     ###########  ",
    "    #HH           ",
    "    #hh           ",
    "    #H            ",
    "    #Hh           ",
    "    #Hh HHHHH#    ",
    "     #hHHhHHh#    ",
    "      #hhHHh#     ",
    "       ######     ",
  ],
  hazel: [
    "     #######      ",
    "    #ooyyyo##     ",
    "   #oyyyyyodd#    ",
    "   #oyyyyodwwd#   ",
    "   #oyyyyodwyd#   ",
    "   #oooooodddo##  ",
    "  #yyyyyyyyyyyy#  ",
    "   ############   ",
    "   #HhhH     h#   ",
    "  #hHhh       #   ",
    "  #Hhh            ",
    "   #hh            ",
    "   #Hh            ",
    "   #y#            ",
    "  #Hh#            ",
    "   ##             ",
  ],
  willow: [
    "      ######      ",
    "    ##yywwyy##    ",
    "    #yyyyyyyo#    ",
    "   #yyyyyyyyo#    ",
    "   #ggggggggg#    ",
    " ##gprpggggggg##  ",
    "#yyyryryyyyyyyyo# ",
    " #ooopooooooooo#  ",
    "  #############   ",
    "  #hHHhhH    h#   ",
    "  #HHhh       #   ",
    "  #Hhh            ",
    " #hHh             ",
    " #Hhh        h#   ",
    "  #Hh#       #    ",
    "   ##             ",
  ],
};

const PALETTE = new Map(
  Object.entries({
    "#": "#2a202e",
    b: "#4089ba",
    d: "#274563",
    g: "#488958",
    o: "#bf6c30",
    p: "#fa98ae",
    r: "#d64253",
    w: "#fff5d2",
    y: "#ffcc56",
  }),
);

const HEAD_Y = {
  idle: [23, 23, 23, 24, 24, 24, 24, 24, 23],
  walk: [24, 25, 24, 23, 24, 25, 24, 23],
};
// WebP decoding can shift individual channels by one. Match each fabric
// and skin shade with a narrow tolerance, preserving the original ink.
const colors = {
  finn: {
    bib: 0x30_7f_b3,
    cheek: 0xe3_6a_53,
    cuff: 0xc9_77_26,
    hair: 0x75_82_9c,
    hem: 0x28_41_67,
    shade: 0xac_5c_47,
    sheen: 0xe4_ed_f3,
    shirt: 0xff_ca_49,
    skin: 0xd9_9a_6e,
  },
  hazel: {
    bib: 0x78_5b_94,
    cheek: 0xd4_51_41,
    cuff: 0xd8_52_2e,
    hair: 0x36_20_37,
    hem: 0x46_2e_51,
    shade: 0x78_3a_39,
    sheen: 0x76_43_61,
    shirt: 0xfc_8c_35,
    skin: 0xac_61_49,
  },
  willow: {
    bib: 0x5e_aa_51,
    cheek: 0xff_80_7d,
    cuff: 0xcb_41_53,
    hair: 0x91_3b_2a,
    hem: 0x28_5e_47,
    shade: 0xd7_7c_56,
    sheen: 0xe9_71_36,
    shirt: 0xf8_89_8d,
    skin: 0xff_c7_99,
  },
};

const rgb = (hex: number) =>
  [Math.floor(hex / 65_536), Math.floor(hex / 256) % 256, hex % 256] as const;

const recolor = (pixels: Uint8ClampedArray, id: NpcId) => {
  const c = colors[id];
  const shades = (
    [
      [0x3e_27_31, c.hair],
      [0x5d_3b_4a, c.sheen],
      [0xe8_ad_7d, c.skin],
      [0xfa_71_7a, c.cheek],
      [0xbb_6d_53, c.shade],
      [0xc8_7f_5b, c.shade],
      [0xd9_96_6d, c.shade],
      [0xe9_32_45, c.shirt],
      [0xa5_1f_33, c.cuff],
      [0x37_44_64, c.bib],
      [0x25_2c_43, c.hem],
    ] as const
  ).map(([src, dst]) => [rgb(src), rgb(dst)] as const);
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i + 3]) {
      continue;
    }
    for (const [src, dst] of shades) {
      if (
        Math.abs((pixels[i] ?? 0) - src[0]) <= 2 &&
        Math.abs((pixels[i + 1] ?? 0) - src[1]) <= 2 &&
        Math.abs((pixels[i + 2] ?? 0) - src[2]) <= 2
      ) {
        pixels.set(dst, i);
        break;
      }
    }
  }
};

// Bake hats, hairstyles and facial hair into the strip once. Frame flipping,
// depth and animation timing then belong to a single sprite.
const villagerClip = (scene: Phaser.Scene, id: NpcId, action: "idle" | "walk") => {
  const key = `villager-${id}-${action}`;
  if (scene.anims.exists(key)) {
    return key;
  }
  const base = `p-${action}`;
  const source = scene.textures.get(base);
  const strip = source.getSourceImage();
  if (!(strip instanceof HTMLImageElement || strip instanceof ImageBitmap)) {
    return base;
  }
  const texture = scene.textures.createCanvas(key, strip.width, strip.height);
  if (!texture) {
    return base;
  }
  const ctx = texture.context;
  ctx.drawImage(strip, 0, 0);
  const image = ctx.getImageData(0, 0, strip.width, strip.height);
  recolor(image.data, id);
  ctx.putImageData(image, 0, 0);
  const palette = new Map(PALETTE);
  palette.set("H", `#${colors[id].sheen.toString(16)}`);
  palette.set("h", `#${colors[id].hair.toString(16)}`);
  for (let i = 0; i < CHAR_FRAMES[action]; i += 1) {
    const frame = source.get(i);
    texture.add(i, 0, frame.cutX, frame.cutY, frame.width, frame.height);
    const left = frame.cutX + frame.width / 2 - 9;
    const top = frame.cutY + (HEAD_Y[action][i] ?? 23) - (id === "willow" ? 4 : 3);
    for (const [y, row] of HATS[id].entries()) {
      for (const [x, code] of [...row].entries()) {
        const color = palette.get(code);
        if (color) {
          ctx.fillStyle = color;
          ctx.fillRect(left + x, top + y, 1, 1);
        }
      }
    }
  }
  texture.refresh();
  scene.anims.create({
    frameRate: scene.anims.get(base)?.frameRate,
    frames: scene.anims.generateFrameNumbers(key, {}),
    key,
    repeat: -1,
  });
  return key;
};

export const dressVillager = (scene: Phaser.Scene, x: number, y: number, def: NpcDef) => {
  const idle = villagerClip(scene, def.id, "idle");
  const walk = villagerClip(scene, def.id, "walk");
  const body = scene.add.sprite(x, y, idle).setOrigin(0.5, CHAR_ORIGIN_Y).play(idle);
  const plate = scene.add
    .text(0, 0, `${def.name} · ${def.role}`, {
      backgroundColor: "#4c301edd",
      color: "#fff3cf",
      fontFamily: "monospace",
      fontSize: 13,
      fontStyle: "bold",
      padding: { x: 7, y: 4 },
    })
    .setOrigin(0.5, 1)
    .setVisible(false)
    .setDepth(640_000);
  return {
    body,
    hide: () => plate.setVisible(false),
    idle,
    update: (player: { x: number; y: number }, staged: boolean) => {
      const dx = player.x - body.x;
      const dy = player.y - body.y;
      const near = body.visible && !staged && Math.hypot(dx, dy) < TILE * 3;
      plate.setVisible(near);
      if (!near) {
        return;
      }
      const { zoom } = scene.cameras.main;
      const playerAbove = Math.abs(dx) < TILE && dy < 0;
      const labelY = playerAbove ? body.y + 6 : body.y - body.displayOriginY + 15;
      plate
        .setOrigin(0.5, playerAbove ? 0 : 1)
        .setScale(1 / zoom)
        .setPosition(body.x, labelY);
    },
    walk,
  };
};
