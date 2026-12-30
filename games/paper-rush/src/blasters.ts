import { Group } from "three";
import {
  castSigil,
  crane,
  chargeStrip,
  cuff,
  powerCell,
  receiverDetails,
  spentSlip,
} from "./weapon-parts.ts";
import { armory } from "./armory.ts";
import { PaperMesh, stock, heavyArmor, accent } from "./paper-mesh.ts";

const { paper, shade, ink, night, orange, lemon } = stock;

const carbine = (m: PaperMesh, team: number) => {
  m.barrel(team, [0, 0, -565, 62, 62, 22], [0, 0, -433, 87, 80, 23]);
  m.block(night, 0, 0, -560, 81, 81, 23, 23);
  m.block(orange, 0, 0, -534, 69, 69, 15, 19);
  m.block(ink, 0, 0, -578, 45, 45, 15, 14);
  m.barrel(paper, [0, -2, -483, 92, 102, 26], [0, -4, -125, 125, 129, 29]);
  m.barrel(team, [0, 35, -457, 58, 51, 14], [0, 50, -125, 72, 45, 13]);
  m.block(ink, 0, 66, -279, 27, 13, 234);
  m.block(orange, 0, 74, -302, 9, 4, 144, 2, false);
  m.block(night, 0, 56, -466, 23, 54, 24);
  m.block(orange, 0, 84, -466, 10, 10, 15, 1, false);

  for (const s of [-1, 1]) {
    m.face(team, [
      [s * 34, 60, -352],
      [s * 72, 105, -158],
      [s * 62, 29, -134],
    ]);
    m.face(shade, [
      [s * 34, 60, -352],
      [s * 39, 48, -143],
      [s * 72, 105, -158],
    ]);
    m.face(
      orange,
      [
        [s * 59, 87, -220],
        [s * 72, 106, -158],
        [s * 71, 96, -154],
      ],
      false,
    );

    for (let i = 0; i < 4; i += 1) {
      const z = -445 + i * 24;
      m.block(night, s * (49 + i), 4, z, 5, 14, 12, 2, false);
    }
  }

  m.barrel(team, [0, 0, -186, 142, 153, 30], [0, 0, 41, 153, 146, 35]);
  m.barrel(paper, [0, 0, 38, 155, 151, 34], [0, -18, 167, 116, 120, 28]);
  m.barrel(ink, [0, 0, 21, 158, 155, 34], [0, 0, 38, 157, 151, 34]);
  m.block(paper, 0, 64, -63, 89, 34, 176, 10);
  m.block(ink, 0, 82, -82, 22, 9, 114, 2);
  m.block(orange, 0, 88, -83, 8, 5, 98, 2, false);
  m.block(ink, 0, 72, 16, 87, 43, 30, 6);

  for (const side of [-1, 1]) {
    m.upright(paper, [side * 32, 86, 12, 21, 36, 4], [side * 42, 123, 22, 16, 21, 5]);
    m.block(orange, side * 40, 113, 34, 9, 9, 3, 1, false);
  }

  for (const z of [79, 104]) {
    const y = 76.5 - (z - 38) * 0.26;
    m.face(
      team,
      [
        [0, y, z],
        [-28, y - 5, z + 19],
        [0, y - 2, z + 8],
        [28, y - 5, z + 19],
      ],
      false,
    );
  }

  m.line([-36, 54, 123], [0, 57, 112], [36, 54, 123]);
  m.face(
    paper,
    [
      [-78, 4, -163],
      [-78, 36, -59],
      [-78, 10, -82],
      [-78, -17, -79],
    ],
    false,
  );
  m.face(
    paper,
    [
      [-78, 6, -96],
      [-78, -5, -43],
      [-78, -36, -16],
      [-78, -20, -73],
    ],
    false,
  );

  for (const z of [-32, -15, 2]) {
    m.face(
      orange,
      [
        [-78, 38, z],
        [-78, 38, z + 8],
        [-78, 12, z + 18],
        [-78, 12, z + 10],
      ],
      false,
    );
  }

  return 585;
};

const scatter = (m: PaperMesh, team: number) => {
  m.block(ink, 0, -10, -250, 177, 159, 418, 44);

  for (const s of [-1, 1]) {
    const x = s * 54;
    m.block(team, x, 13, -485, 110, 111, 153, 28);
    m.block(paper, x, 13, -548, 115, 115, 58, 33);
    m.block(ink, x, 13, -577, 88, 88, 10, 29);
    m.block(orange, x, 13, -497, 117, 117, 16, 33);
    m.block(night, x, 13, -463, 115, 115, 29, 33);
    m.block(shade, x, 0, -317, 111, 166, 251, 23);
    m.block(team, x, 81, -319, 82, 32, 234, 10);

    for (let i = 0; i < 6; i += 1) {
      m.block(night, x, 97, -406 + i * 34, 60, 9, 20, 3, false);
    }
  }

  m.barrel(paper, [0, 0, -234, 235, 206, 42], [0, 0, 40, 206, 177, 36]);
  m.block(ink, 0, 82, -91, 108, 71, 272, 11);
  m.block(team, 0, 0, -204, 248, 213, 43, 49);
  m.block(orange, 0, 0, -173, 239, 211, 12, 47);
  m.barrel(orange, [0, 0, 39, 203, 172, 33], [0, -13, 71, 160, 139, 29]);
  m.block(night, 0, -14, 95, 158, 134, 48, 26);
  m.block(team, 0, -92, -65, 272, 129, 183, 57);
  m.block(paper, 0, 108, -78, 132, 47, 205, 16);
  m.block(team, 0, 129, -77, 66, 13, 188, 5);

  for (let i = 0; i < 3; i += 1) {
    const z = -158 + i * 46;
    m.face(
      orange,
      [
        [-25, 137, z],
        [0, 137, z - 14],
        [25, 137, z],
        [0, 137, z - 3],
      ],
      false,
    );
  }

  m.block(orange, 0, 83, -437, 17, 57, 22);
  m.block(team, 0, 43, 98, 116, 39, 75, 13);

  for (let i = -2; i <= 2; i += 1) {
    m.block(orange, i * 17, 45, 136, 10, 17, 4, 1, false);
  }

  for (let i = 0; i < 11; i += 1) {
    const z = -139 + i * 13;
    m.line([-56, 133, z], [-41, 133, z - 6]);
  }

  m.block(night, -115, 8, -70, 10, 75, 153);

  for (let i = 0; i < 3; i += 1) {
    const z = -126 + i * 42;
    m.face(
      orange,
      [
        [-121, 30, z],
        [-121, 30, z + 22],
        [-121, -10, z + 44],
        [-121, -10, z + 21],
      ],
      false,
    );
  }

  return 583;
};

const rifle = (m: PaperMesh, team: number) => {
  m.block(night, 0, 0, -516, 53, 53, 401, 17);
  m.block(team, 0, 0, -688, 72, 72, 65, 22);
  m.block(orange, 0, 0, -643, 66, 66, 18, 22);
  m.block(ink, 0, 0, -718, 43, 43, 15, 13);
  m.block(orange, 0, 31, -523, 12, 7, 167, 3, false);
  m.barrel(paper, [0, 0, -471, 74, 94, 27], [0, 0, 37, 137, 151, 49]);

  for (const s of [-1, 1]) {
    m.barrel(team, [s * 46, 14, -670, 5, 11, 5], [s * 53, 14, -297, 27, 93, 9]);
    m.face(shade, [
      [s * 45, 18, -664],
      [s * 51, 108, -191],
      [s * 53, 14, -297],
    ]);
    m.face(
      orange,
      [
        [s * 48, 43, -521],
        [s * 52, 105, -200],
        [s * 52, 85, -206],
      ],
      false,
    );
    m.block(orange, s * 48, 0, -153, 23, 87, 304, 11);
  }

  m.block(team, 0, 0, -87, 162, 158, 191, 53);
  m.barrel(shade, [0, 0, 8, 157, 151, 45], [0, -17, 139, 95, 110, 25]);
  m.block(ink, 0, 66, -75, 65, 60, 187);

  for (let i = 0; i < 5; i += 1) {
    const z = -150 + i * 22;
    m.line([-69, 40, z], [-40, 69, z + 14]);
  }

  m.barrel(night, [0, 100, -234, 85, 85, 27], [0, 100, 31, 66, 66, 19]);
  m.block(paper, 0, 100, -225, 108, 108, 77, 32);
  m.block(team, 0, 100, -157, 89, 89, 37, 23);
  m.block(orange, 0, 100, -125, 87, 87, 18, 23);
  m.block(paper, 0, 100, 16, 92, 92, 56, 28);
  m.block(team, 0, 100, 46, 73, 73, 8, 22);
  m.block(ink, 0, 100, 52, 58, 58, 6, 17);
  m.block(orange, 0, 100, 57, 5, 37, 4, 2, false);
  m.block(orange, 0, 100, 57, 37, 5, 4, 2, false);
  m.block(paper, -82, 0, -90, 4, 55, 17, 1, false);
  m.block(paper, -82, 0, -90, 4, 17, 55, 1, false);

  return 726;
};

const forearm = (m: PaperMesh, hero: number, team: number) => {
  const heavy = heavyArmor(hero);
  const x = heavy ? -113 : -62;
  const y = heavy ? -90 : -69;
  const z = heavy ? -286 : -290;
  m.barrel(night, [x + 22, y - 4, z - 64, 117, 116, 38], [x + 5, y - 29, z + 66, 125, 97, 41]);

  for (let i = 0; i < 4; i += 1) {
    const k = z - 57 + i * 29;
    m.block(paper, x + 31, y - 24, k, 144 - i * 5, 54, 28, 17);
  }

  m.barrel(paper, [x - 9, y + 44, z - 40, 35, 41, 15], [x - 36, y + 10, z + 50, 58, 79, 18]);
  m.block(shade, x - 40, y + 16, z + 26, 49, 56, 37, 12);
  m.barrel(paper, [x - 33, y + 8, z + 15, 75, 75, 28], [x - 21, y - 22, z + 83, 104, 75, 31]);
  m.barrel(paper, [x - 21, y - 20, z + 8, 101, 102, 35], [x - 20, y - 50, z + 114, 115, 106, 26]);
  m.barrel(
    accent(hero),
    [x - 19, y - 49, z + 101, 119, 117, 31],
    [x - 36, y - 64, z + 142, 126, 133, 36],
  );
  m.barrel(team, [x - 36, y - 67, z + 140, 140, 151, 36], [x - 53, y - 86, z + 176, 152, 156, 40]);
  m.barrel(
    paper,
    [x - 53, y - 86, z + 175, 156, 159, 40],
    [x - 258, y - 215, z + 463, 200, 201, 50],
  );
  m.barrel(
    team,
    [x - 109, y - 122, z + 254, 177, 178, 46],
    [x - 123, y - 130, z + 273, 180, 181, 46],
  );
  m.barrel(
    team,
    [x - 131, y - 135, z + 284, 182, 182, 47],
    [x - 138, y - 139, z + 294, 183, 184, 47],
  );
  cuff(m, x, y, z, hero);
};

const triggerHand = (m: PaperMesh, team: number) => {
  m.upright(ink, [0, -236, 58, 61, 104, 26], [0, -40, 0, 66, 102, 21]);
  m.block(night, 0, -99, -68, 29, 16, 72);
  m.barrel(paper, [20, -128, -13, 83, 71, 23], [44, -158, 103, 139, 130, 35]);
  m.barrel(team, [44, -158, 102, 143, 130, 35], [65, -162, 144, 156, 134, 37]);
  m.barrel(paper, [65, -162, 144, 156, 134, 37], [152, -218, 354, 195, 180, 42]);
};

const muzzle = (size: number, color: number, count: number) => {
  const burst = new PaperMesh();

  for (let i = 0; i < count; i += 1) {
    const a = (i * 2 * Math.PI) / count;
    const r = size * (i % 2 === 0 ? 2.34 : 1.25);
    const x = Math.sin(a);
    const y = Math.cos(a);
    const tip: [number, number, number] = [x * r, y * r, -0.24 * r];
    burst.face(color, [[-y * 34, x * 34, 0], tip, [y * 34, -x * 34, 0]], false);
    burst.face(
      paper,
      [
        [-y * 16, x * 16, 3],
        [x * r * 0.8, y * r * 0.8, -r * 0.06],
        [y * 16, -x * 16, 3],
      ],
      false,
    );

    if (i % 2 === 0) {
      burst.face(
        ink,
        [
          [x * r * 1.07 - y * 2, y * r * 1.07 + x * 2, 0],
          [x * r * 1.3, y * r * 1.3, -56],
          [x * r * 1.07 + y * 2, y * r * 1.07 - x * 2, 0],
        ],
        false,
      );
    }

    burst.face(
      lemon,
      [
        [-y * 25, x * 25, 1],
        [x * r * 0.75, y * r * 0.75, -0.25 * r],
        [y * 25, -x * 25, 1],
      ],
      false,
    );
    burst.face(
      color,
      [
        [x * r * 1.18 - y * 4, y * r * 1.18 + x * 4, -15],
        [x * r * 1.68, y * r * 1.68, -5],
        [x * r * 1.18 + y * 5, y * r * 1.18 - x * 5, -6],
      ],
      false,
    );
  }

  burst.barrel(lemon, [0, 0, -size * 3, 8, 7, 2], [0, 0, 0, size, size, size / 4], false);

  return burst.build();
};

const slide = (hero: number, team: number, cellX?: number) => {
  const weapon = new Group();
  const m = new PaperMesh();
  const style = [carbine, scatter, rifle, ...armory][hero] ?? carbine;
  const length = style(m, team);

  if (cellX !== undefined) {
    receiverDetails(m, hero, cellX);

    if (hero >= 3) {
      for (const z of [63, 85]) {
        const y = 74 - z * 0.302;
        m.face(
          z === 63 ? paper : accent(hero),
          [
            [-20, y, z],
            [20, y, z],
            [15, y - 3, z + 10],
            [-15, y - 3, z + 10],
          ],
          false,
        );
      }
    }
  }

  if (cellX === undefined) {
    m.upright(ink, [0, -194, 61, 61, 77, 13], [0, -37, 24, 65, 86, 13]);
    m.block(team, 0, -176, 55, 67, 25, 81, 9);
    m.block(night, 0, -63, -135, 92, 70, 86, 12);
  }

  const count = [9, 12, 7, 6, 8, 9, 5, 4, 10, 11][hero] ?? 8;
  const flash = muzzle(heavyArmor(hero) ? 112 : 74, accent(hero), count);
  flash.name = "muzzle";
  flash.position.z = -length;
  flash.visible = false;
  weapon.add(m.build(team), flash);

  return { flash, weapon };
};

export const blaster = (hero: number, team: number) => {
  const parts = slide(hero, team);
  const pack = new PaperMesh();
  pack.block(ink, 0, 0, 0, 66, 130, 84, 13);
  pack.block(team, 0, 0, 0, 68, 87, 87, 10);
  pack.block(accent(hero), 0, -25, 0, 70, 17, 90, 4);
  pack.block(paper, 0, -67, 0, 75, 21, 91, 8);
  const cell = pack.build(team);
  parts.weapon.add(cell);

  return { ...parts, cell };
};

export const handRig = (hero: number) => {
  const cellX = [-77, -127, -82, -69, -116, -73, -99, -88, -109, -76][hero] ?? -79;
  const rig = new Group();
  const { weapon, flash } = slide(hero, stock.blue, cellX);
  const fingers = new PaperMesh();
  const sleeve = new PaperMesh();
  triggerHand(fingers, stock.blue);
  forearm(sleeve, hero, stock.blue);
  const support = sleeve.build();
  const cell = powerCell(hero);
  const strip = chargeStrip();
  const seal = castSigil(hero);
  const slip = spentSlip(hero);
  const charm = crane(hero);
  charm.position.set(cellX - 34, 43, -30);
  strip.position.set(cellX - 5, 54, -180);
  slip.visible = false;
  seal.visible = false;
  rig.add(fingers.build(), weapon, support, slip, seal);
  weapon.add(cell, strip, charm);

  return { cell, cellX, charm, flash, rig, seal, slide: weapon, slip, strip, support };
};
