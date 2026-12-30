import { accent, stock } from "./paper-mesh.ts";
import type { PaperMesh } from "./paper-mesh.ts";

const { ink, paper, night, shade } = stock;

const receiver = (m: PaperMesh, team: number, finish: number, width = 144) => {
  m.barrel(finish, [0, 0, -385, width * 0.72, 97, 24], [0, 0, 14, width, 136, 31]);
  m.barrel(team, [0, 0, 11, width + 2, 139, 29], [0, -18, 132, width * 0.72, 102, 21]);
  m.block(ink, 0, -16, -28, width + 7, 103, 33, 20);
};

const smg = (m: PaperMesh, team: number) => {
  const violet = accent(3);
  receiver(m, team, ink, 131);
  m.block(paper, 0, 0, -362, 108, 107, 94, 27);
  m.block(ink, 0, 0, -432, 69, 69, 65, 19);
  m.block(violet, 0, 0, -442, 81, 81, 19, 23);
  m.block(violet, 0, 53, -127, 87, 41, 345, 17);

  for (const s of [-1, 1]) {
    m.barrel(paper, [s * 38, 63, -243, 13, 19, 4], [s * 55, 84, 21, 34, 61, 10]);
    m.block(violet, s * 55, 98, 22, 17, 16, 5, 3, false);
    m.face(
      violet,
      [
        [s * 66, 34, -258],
        [s * 69, -12, -67],
        [s * 66, 20, -84],
      ],
      false,
    );
  }

  for (const z of [-163, -108, -53]) {
    m.block(ink, 0, 74, z, 55, 5, 21, 2, false);
  }

  return 466;
};

const rivet = (m: PaperMesh, team: number) => {
  const ember = accent(4);
  receiver(m, team, paper, 213);
  m.block(ink, 0, 0, -413, 183, 162, 282, 39);
  m.block(ember, 0, 0, -507, 205, 186, 35, 43);
  m.block(shade, 0, 0, -578, 81, 81, 72, 18);
  m.block(team, 0, 0, -603, 125, 125, 32, 33);
  m.block(ember, 0, 0, -622, 58, 58, 13, 21);
  m.block(team, 0, 77, -189, 155, 66, 411, 15);
  m.block(ink, 0, 101, -177, 97, 39, 371, 13);

  for (let i = 0; i < 5; i += 1) {
    const z = -314 + 69 * i;
    m.block(ember, 0, 118, z, 56, 35, 37, 10);
    m.block(ink, -92, 4, z, 53, 121, 53, 12);
    m.block(ember, -92, 68, z, 47, 28, 46, 9);
  }

  m.block(paper, 0, 82, 16, 176, 51, 53, 14);
  m.block(ink, 0, 84, 43, 127, 27, 6, 4);

  for (const x of [-36, 0, 36]) {
    m.block(ember, x, 84, 47, 19, 17, 4, 4, false);
  }

  return 629;
};

const sonic = (m: PaperMesh, team: number) => {
  const cyan = accent(5);
  receiver(m, team, paper);
  m.block(team, 0, 0, -410, 87, 95, 192, 23);
  m.block(night, 0, 0, -521, 63, 72, 51, 19);

  for (const z of [-485, -453, -421]) {
    m.block(cyan, 0, 0, z, 96, 106, 15, 25);
  }

  m.block(night, 0, 66, -145, 76, 46, 347, 18);

  for (let i = 0; i < 7; i += 1) {
    const z = -276 + 42 * i;
    m.block(cyan, 0, 88, z, 47, 9, 24, 4, false);
    m.block(team, -66, 0, z, 12, 59, 21, 6);
  }

  for (const s of [-1, 1]) {
    m.upright(paper, [s * 52, 28, -23, 31, 65, 7], [s * 42, 126, -74, 28, 42, 8]);
    m.upright(cyan, [s * 42, 122, -74, 31, 49, 6], [s * 42, 137, -74, 27, 44, 7]);
  }

  m.block(cyan, 0, 66, 31, 33, 13, 9, 4, false);

  return 548;
};

const sniper = (m: PaperMesh, team: number) => {
  const rose = accent(6);
  receiver(m, team, night, 127);
  m.block(ink, 0, 0, -562, 51, 51, 466, 13);
  m.barrel(paper, [0, 0, -832, 73, 73, 26], [0, 0, -675, 68, 68, 25]);
  m.block(rose, 0, 0, -705, 83, 83, 17, 21);
  m.block(ink, 0, 0, -835, 48, 48, 12, 14);
  m.barrel(paper, [0, 0, -507, 71, 91, 18], [0, 0, -160, 131, 135, 27]);
  m.block(rose, 0, 55, -264, 73, 24, 243, 9);
  m.block(ink, 0, 78, -85, 53, 56, 171, 10);
  m.block(team, 0, 108, -122, 83, 88, 326, 23);
  m.block(paper, 0, 108, -302, 152, 152, 62, 42);
  m.block(rose, 0, 108, -251, 124, 124, 33, 32);
  m.block(rose, 0, 108, -16, 121, 121, 22, 35);
  m.block(ink, 0, 108, 14, 131, 131, 52, 39);
  m.block(rose, 0, 108, 44, 106, 106, 12, 29);
  m.block(night, 0, 108, 53, 87, 87, 11, 28);
  m.face(
    rose,
    [
      [0, 132, 60],
      [23, 108, 60],
      [0, 84, 60],
      [-23, 108, 60],
    ],
    false,
  );
  m.block(paper, -83, 3, -98, 53, 47, 49, 14);

  return 841;
};

const arc = (m: PaperMesh, team: number) => {
  const lemon = accent(7);
  receiver(m, team, night);
  m.block(lemon, 0, 8, -392, 67, 58, 292, 18);

  for (const s of [-1, 1]) {
    m.barrel(paper, [s * 32, 17, -556, 22, 18, 4], [s * 72, 33, -178, 43, 131, 17]);
    m.face(lemon, [
      [s * 42, 42, -497],
      [s * 76, 115, -236],
      [s * 84, 29, -163],
    ]);
    m.block(team, s * 73, 0, -155, 41, 131, 102, 18);
  }

  for (let i = 0; i < 5; i += 1) {
    const z = -249 + i * 57;
    m.block(paper, 0, 55, z, 103, 72, 29, 24);
    m.block(lemon, 0, 88, z, 51, 18, 19, 7);
  }

  m.face(
    lemon,
    [
      [-76, 28, -126],
      [-76, -10, -58],
      [-76, -9, -106],
    ],
    false,
  );

  return 557;
};

const wave = (m: PaperMesh, team: number) => {
  const aqua = accent(8);
  receiver(m, team, paper, 208);
  m.barrel(team, [0, 0, -466, 268, 126, 27], [0, -12, -159, 196, 134, 37]);
  m.block(ink, 0, 0, -456, 291, 149, 53, 37);

  for (const x of [-93, 0, 93]) {
    m.block(aqua, x, 0, -498, 91, 126, 47, 24);
    m.block(ink, x, 0, -517, 69, 92, 26, 18);
  }

  for (const s of [-1, 1]) {
    m.face(aqua, [
      [s * 122, 24, -436],
      [s * 106, 134, -178],
      [s * 66, 29, -88],
    ]);
    m.face(paper, [
      [s * 122, 24, -436],
      [s * 55, 71, -138],
      [s * 106, 134, -178],
    ]);

    for (let i = 0; i < 4; i += 1) {
      const z = -147 + 34 * i;
      m.face(
        team,
        [
          [s * 105, 34, z],
          [s * 105, -22, z + 24],
          [s * 105, 34, z + 20],
        ],
        false,
      );
    }
  }

  m.block(ink, 0, 69, -142, 134, 59, 326, 21);
  m.block(aqua, 0, 91, -128, 76, 41, 276, 16);

  for (const z of [-197, -132, -67]) {
    m.block(paper, 0, 92, z, 102, 57, 21, 17);
  }

  return 531;
};

const solar = (m: PaperMesh, team: number) => {
  const gold = accent(9);
  receiver(m, team, paper, 149);
  m.block(night, 0, 0, -479, 65, 65, 269, 18);
  m.block(gold, 0, 0, -589, 91, 91, 35, 28);
  m.block(ink, 0, 0, -611, 48, 48, 25, 16);

  for (const s of [-1, 1]) {
    m.face(gold, [
      [s * 26, 16, -573],
      [s * 112, 85, -203],
      [s * 47, 4, -98],
    ]);
    m.face(shade, [
      [s * 26, 16, -573],
      [s * 31, 69, -144],
      [s * 112, 85, -203],
    ]);
    m.block(team, s * 58, 29, -74, 33, 68, 134, 11);
  }

  m.block(ink, 0, 64, -135, 62, 47, 295, 12);
  m.block(gold, 0, 79, -127, 24, 34, 292, 8);

  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4;
    const b = a + Math.PI / 4;
    const x = Math.cos(a) * 52;
    const y = 115 + Math.sin(a) * 52;
    m.face(gold, [
      [x, y, -89],
      [Math.cos(b) * 52, 115 + Math.sin(b) * 52, -89],
      [Math.cos(b) * 32, 115 + Math.sin(b) * 32, -89],
      [Math.cos(a) * 32, 115 + Math.sin(a) * 32, -89],
    ]);
  }

  return 624;
};

export const armory = [smg, rivet, sonic, sniper, arc, wave, solar];
