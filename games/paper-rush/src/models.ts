import { Group, MathUtils } from "three";
import type { Actor } from "./roster.ts";
import { heroes } from "./roster.ts";
import { pulse } from "./weapon-motion.ts";

import { blaster } from "./blasters.ts";
import { helmet } from "./helmets.ts";
import { PaperMesh, stock, heavyArmor, accent } from "./paper-mesh.ts";

export { createWeapon } from "./weapon-motion.ts";

const { ink, paper, shade, blue, red, night } = stock;

const chest = (hero: number, team: number) => {
  const m = new PaperMesh();
  const rook = heavyArmor(hero);
  m.upright(ink, [0, -47, 0, 368, 251, 73], [0, 505, 0, 471, 292, 80]);
  m.block(team, 0, 45, 0, 390, 256, 256, 61);
  m.block(night, 0, 96, 0, 410, 83, 277, 21);
  m.block(paper, 0, 97, -145, 93, 89, 45, 17);
  m.upright(shade, [0, 165, 0, 372, 246, 62], [0, 317, 0, 441, 298, 68]);
  m.upright(paper, [0, 284, 0, 408, 325, 83], [0, 530, 0, 555, 374, 112]);
  m.block(team, 0, 356, 151, 232, 303, 141, 41);
  m.block(shade, 0, 371, 213, 138, 184, 59, 22);
  m.face(
    team,
    [
      [0, 403, 246],
      [-58, 431, 246],
      [0, 366, 246],
      [58, 431, 246],
    ],
    false,
  );

  for (const s of [-1, 1]) {
    m.face(team, [
      [0, 287, -202],
      [0, 354, -236],
      [241 * s, 483, -142],
      [199 * s, 371, -152],
    ]);
    m.face(paper, [
      [0, 354, -236],
      [0, 529, -183],
      [241 * s, 483, -142],
    ]);
    m.upright(rook ? team : paper, [s * 224, -93, 16, 86, 269, 37], [s * 185, 93, 15, 69, 186, 23]);

    if (hero === 2) {
      m.block(ink, 122 * s, 389, -207, 47, 166, 43, 17);
      m.block(0x5d_f4_b8, 122 * s, 389, -219, 31, 130, 45, 11);
    }
  }

  m.upright(team, [0, 508, -22, 454, 449, 139], [0, 666, 3, 549, 475, 124]);
  m.face(team, [
    [-258, 634, -103],
    [0, 440, -243],
    [259, 630, -108],
    [0, 532, -299],
  ]);
  m.face(team, [
    [-258, 634, -103],
    [0, 532, -299],
    [259, 630, -108],
    [0, 612, -274],
  ]);

  return m.build(team);
};

const scarf = (hero: number, team: number) => {
  const m = new PaperMesh();
  const width = [127, 127, 237, 168, 113, 206, 247, 91, 178, 221][hero] ?? 127;
  const length = [876, 512, 512, 762, 423, 392, 604, 907, 634, 471][hero] ?? 512;

  for (const sign of [-1, 1]) {
    const s = sign * width;
    const end = sign === 1 ? length * 0.78 : length;
    const k = sign === 1 ? 90 : 0;
    m.face(team, [
      [0, -18, 0],
      [s, 3, 0],
      [s * 1.6, -21 + k, end * 0.37],
      [0, -111 + k, end * 0.42],
    ]);
    m.face(team, [
      [0, -111 + k, end * 0.42],
      [s * 1.6, -21 + k, end * 0.37],
      [s * 2, -218 + k, end],
      [s * 0.56, -188 + k, end * 0.73],
    ]);
    m.face(team, [
      [0, -111 + k, end * 0.42],
      [s * 0.56, -188 + k, end * 0.73],
      [s * 0.4, -263 + k, end],
      [0, -256 + k, end * 0.7],
    ]);
  }

  return m.build(team);
};

const epaulet = (
  m: PaperMesh,
  hero: number,
  side: number,
  x: number,
  edge: number,
  armor: number,
) => {
  if (hero >= 3) {
    const color = accent(hero);
    const outer = x + side * (armor / 2 + 47);
    m.block(color, edge, -16, -18, 28, 91, 108, 17);
    m.block(ink, edge + side * 19, -16, -18, 14, 37, 56, 9);

    if (hero === 3 || hero === 6 || hero === 9) {
      const count = hero === 6 ? 3 : 1;

      for (let i = 0; i < count; i += 1) {
        const y = 129 - i * 58;
        m.face(color, [
          [x - side * 38, y, -64],
          [outer + side * 106, y - 127, 127],
          [outer, y - 44, -111],
        ]);
        m.face(paper, [
          [x - side * 38, y, -64],
          [outer + side * 106, y - 127, 127],
          [x, y + 31, 111],
        ]);
      }
    } else if (hero === 4) {
      m.block(ink, x, 157, 8, 212, 65, 156, 18);

      for (const z of [-47, 3, 53]) {
        m.block(color, x, 191, z, 158, 17, 29, 4);
      }
    } else if (hero === 8) {
      m.face(color, [
        [x, 101, -91],
        [outer + 78 * side, 228, 176],
        [outer, 7, -109],
      ]);
      m.face(shade, [
        [x, 101, -91],
        [outer + 78 * side, 228, 176],
        [x, 118, 114],
      ]);
    }
  }

  if (hero === 2) {
    m.block(0x65_ff_df, edge, 0, 0, 16, 135, 38, 4, false);
    m.block(0x65_ff_df, edge, 0, 0, 16, 38, 135, 4, false);
  }
};

const gauntlets = (hero: number, team: number) => {
  const m = new PaperMesh();
  const rook = heavyArmor(hero);
  const width = rook ? 378 : 303;
  const armor = rook ? 368 : 230;
  const size = rook ? 209 : 146;
  const gloves = rook ? team : paper;

  for (const side of [-1, 1]) {
    const x = side * width;
    const elbowZ = side === 1 ? -121 : -318;
    const elbowX = side === 1 ? x + 35 : x + 63;
    const wristX = side === 1 ? 119 : 28;
    const wristZ = side === 1 ? -334 : -638;
    const wristY = side === 1 ? -161 : -117;
    m.upright(ink, [elbowX, -227, elbowZ, size, size, 42], [x, -3, 0, size, size, 42]);
    m.upright(
      paper,
      [elbowX, -179, elbowZ * 0.81, size + 16, size + 19, 35],
      [x, -90, elbowZ * 0.44, size + 30, size + 24, 37],
    );
    m.upright(
      team,
      [x, -123, -36, armor, armor + 45, 63],
      [x, 86, -12, armor + 44, armor + 81, 71],
    );
    m.upright(
      paper,
      [x, 85, -12, armor + 48, armor + 81, 81],
      [x - 39 * side, 151, 0, armor - 74, armor * 0.74, 51],
    );
    const edge = x + side * (armor / 2 + 19);
    const plateZ = -armor * 0.5 - 61;
    const stripe = side * armor * 0.19;
    m.face(
      paper,
      [
        [x - stripe, 63, plateZ],
        [x + stripe, 7, plateZ],
        [x + stripe, -24, plateZ],
        [x - stripe, 26, plateZ],
      ],
      false,
    );

    if (rook) {
      m.face(
        paper,
        [
          [x - stripe, 1, plateZ],
          [x + stripe, -54, plateZ],
          [x + stripe, -81, plateZ],
          [x - stripe, -24, plateZ],
        ],
        false,
      );
    }

    epaulet(m, hero, side, x, edge, armor);
    m.sleeve(
      ink,
      [wristX, wristY, wristZ, size * 0.78, size * 0.78, 40],
      [
        wristX * 0.65 + elbowX * 0.35,
        wristY - 33,
        wristZ * 0.65 + elbowZ * 0.35,
        size * 0.78,
        size * 0.78,
        42,
      ],
    );
    m.block(night, elbowX, -216, elbowZ, size * 0.84, size * 0.82, size * 0.86, 49);
    m.sleeve(
      paper,
      [wristX * 0.8 + elbowX * 0.2, wristY - 14, wristZ * 0.8 + elbowZ * 0.2, size, size, 38],
      [elbowX, -229, elbowZ, size + 27, size + 20, 47],
    );
    m.block(gloves, wristX, wristY, wristZ, size * 0.91, size * 0.86, 149, 38);

    for (const band of [-1, 0, 1]) {
      m.line(
        [wristX - size * 0.18, wristY + band * 29, wristZ - 76],
        [wristX + size * 0.2, wristY + band * 29, wristZ - 76],
      );
    }

    m.block(
      gloves,
      wristX - 36,
      wristY + size * 0.41,
      wristZ + 13,
      size * 0.37,
      size * 0.41,
      103,
      18,
    );
  }

  return m.build(team);
};

const leg = (side: number, rook: boolean, team: number) => {
  const width = rook ? 205 : 166;
  const thigh = new PaperMesh();
  thigh.upright(night, [0, -403, 0, width * 0.74, width * 0.74, 36], [0, 0, 0, width, width, 38]);
  thigh.upright(paper, [0, -284, 0, width, width, 51], [0, -55, 0, width + 35, width + 43, 57]);
  thigh.block(team, 0, -152, 0, width + 39, 48, width + 36, 15);
  const calf = new PaperMesh();
  calf.block(ink, 0, -208, 0, width * 0.64, 367, width * 0.64, 36);
  calf.upright(
    paper,
    [0, -340, 0, width * 0.85, width * 0.86, 31],
    [0, -101, 0, width + 34, width + 32, 58],
  );
  calf.block(team, 0, -56, -35, width + 32, 191, width + 12, 51);
  const guardZ = -width * 0.5 - 42;
  calf.face(
    paper,
    [
      [0, -74, guardZ],
      [-width * 0.29, -38, guardZ],
      [0, -124, guardZ],
      [width * 0.29, -38, guardZ],
    ],
    false,
  );
  const shoe = new PaperMesh();
  shoe.barrel(ink, [0, -84, -206, width, 51, 18], [0, -84, 99, width, 51, 18]);
  shoe.barrel(team, [0, -38, -201, width, 60, 19], [0, -3, 94, width, 135, 29]);
  shoe.block(paper, 0, -43, -164, width + 5, 72, 104, 23);
  const hip = thigh.build(team);
  const knee = calf.build(team);
  const ankle = shoe.build(team);
  hip.add(knee);
  knee.add(ankle);
  hip.position.x = side * (rook ? 151 : 126);
  knee.position.y = -394;
  ankle.position.y = -394;

  const pose = (phase: number, run: number, height: number, jump: number) => {
    const angle = phase + (side === 1 ? 0 : Math.PI);
    const lift = Math.max(0, Math.sin(angle));
    const stride = (1 - jump) * run * Math.cos(angle) * 321 + side * jump * 219;
    const depth = height - 109 - lift * run * 172 - jump * (side === 1 ? 248 : 121);
    const bend = Math.acos(Math.min(1, Math.hypot(stride, depth) / 788));
    hip.rotation.x = bend - Math.atan2(stride, depth);
    knee.rotation.x = -2 * bend;
    ankle.rotation.x = bend + Math.atan2(stride, depth) - lift * run * 0.69;
  };

  return { hip, pose };
};

export const createHero = (hero: number, team: number) => {
  const color = team === 0 ? blue : red;
  const rook = heavyArmor(hero);
  const root = new Group();
  const body = new Group();
  body.scale.setScalar(0.001);
  root.add(body);
  const vest = chest(hero, color);
  const head = helmet(hero, color);
  const shoulders = gauntlets(hero, color);
  const { weapon, flash } = blaster(hero, color);
  const tail = scarf(hero, color);
  const left = leg(-1, rook, color);
  const right = leg(1, rook, color);
  body.add(vest, head, shoulders, tail, left.hip, right.hip);
  shoulders.position.y = 528;
  shoulders.add(weapon);
  weapon.position.set(108, -19, -382);
  weapon.scale.setScalar(0.91);
  head.position.set(0, 801, -73);
  tail.position.set(0, 605, 175);

  if (rook) {
    vest.scale.set(1.29, 1, 1.18);
    head.scale.setScalar(1.1);
  }

  let phase = 0;
  let clock = 0;
  let run = 0;
  let jump = 0;
  let hit = 0;
  let flinch = 0;
  let land = 0;
  let lastAir = false;
  let lean = 0;
  let trailing = 0;

  const reset = () => {
    phase = 0;
    clock = 0;
    run = 0;
    jump = 0;
    hit = 0;
    flinch = 0;
    land = 0;
    lastAir = false;
    lean = 0;
    trailing = 0;
  };

  const update = (
    dt: number,
    speed: number,
    airborne: boolean,
    firing: number,
    pitch: number,
    state?: Actor,
    reduced = false,
  ) => {
    const hurt = state?.lastHit ?? 0;
    flinch = hurt > hit ? 1 : Math.max(0, flinch - dt * 5.9);
    hit = hurt;
    land = lastAir && !airborne ? 1 : Math.max(0, land - dt * 6.8);
    lastAir = airborne;
    const sway = state ? (state.vx * Math.cos(state.yaw) - state.vz * Math.sin(state.yaw)) / 8 : 0;
    lean = MathUtils.damp(lean, MathUtils.clamp(sway, -1, 1), 12, dt);
    const load = state ? Math.sin((state.reload / heroes[state.hero].reload) * Math.PI) : 0;
    const punch = flinch * flinch;
    const dash = (state?.dash ?? 0) > 0 ? 1 : 0;
    trailing = MathUtils.damp(trailing, run + dash * 0.32, 7, dt);
    clock += dt;
    phase += dt * speed * 2.28;
    run = MathUtils.damp(run, Math.min(1, speed / 6.2), 15, dt);
    jump = MathUtils.damp(jump, airborne ? 1 : 0, 21, dt);

    const height =
      842 +
      Math.sin(clock * 3.3) * 5 -
      Math.abs(Math.cos(phase)) * run * 41 -
      land * land * 83 -
      punch * 25;

    body.position.y = height * 0.001;
    left.pose(phase, run, height, jump);
    right.pose(phase, run, height, jump);
    vest.rotation.y = Math.sin(phase) * run * 0.1;
    vest.rotation.x = -run * 0.09 - dash * 0.12 + punch * 0.19;
    vest.rotation.z = -lean * 0.14;
    head.position.set(lean * 73, 801, -73 + punch * 82 - run * 48);
    shoulders.position.x = lean * 55;
    shoulders.position.z = punch * 67;
    weapon.position.z = -382 + firing * firing * 39;
    head.rotation.y = flinch * 0.144 + Math.sin(clock * 2.4) * 0.036;
    head.rotation.x = pitch * 0.61 + punch * 0.24 - load * 0.12;
    head.rotation.z = Math.sin(phase) * run * 0.043;
    shoulders.rotation.x = pitch * 0.76 + firing * 0.07 + punch * 0.17 - load * 0.34;
    shoulders.rotation.z =
      Math.sin(phase) * run * 0.058 - lean * 0.09 - punch * 0.145 - load * 0.39;
    tail.rotation.x =
      0.84 - trailing * 0.71 - jump * 0.29 - land * 0.21 + Math.cos(clock * 7) * 0.09;
    tail.rotation.y = Math.sin(clock * 5) * 0.18 - lean * 0.43;
    tail.rotation.z = Math.sin(clock * 8.7) * trailing * 0.17;
    pulse(flash, firing, clock, reduced);
  };

  update(0, 0, false, 0, 0);

  return { reset, root, update };
};
