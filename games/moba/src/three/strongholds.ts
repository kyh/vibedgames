import * as THREE from "three";

import type { Vec2 } from "../sim/math.ts";
import type { Unit } from "../sim/types.ts";

const turn = Math.PI * 2;
const gold = 0xf8_bd_58;
const glint = 0xff_ec_ac;
const bronze = 0xae_63_2f;
const iron = 0x27_35_53;
const recess = 0x1c_21_37;
const ashlar = 0x97_af_c1;
const limestone = 0xd7_db_cd;
const joint = 0x54_65_84;
const timber = 0x68_37_44;
const oak = 0xab_5d_3f;
const candle = 0xff_de_6f;
const stone = [0x91_a6_b8, 0x9f_b4_c5, 0xb7_c6_cc, 0xa8_b9_c3, 0xc2_cb_d0];

type Point = [x: number, y: number, z: number];

class Masonry {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];

  quad(a: Point, b: Point, c: Point, d: Point, tint: number, low = 0.68) {
    const { r, g, b: blue } = new THREE.Color(tint);
    this.positions.push(...a, ...b, ...c, ...a, ...c, ...d);

    for (const f of [low, low, 1, low, 1, 1]) {
      this.colors.push(r * f, g * f, blue * f);
    }
  }

  drum(x: number, y: number, z: number, r: number, top: number, h: number, tint: number, n = 12) {
    for (let i = 0; i < n; i += 1) {
      const a = ((i - 0.5) * turn) / n;
      const b = a + turn / n;
      const lo = (t: number) => [x + r * Math.sin(t), y, z + r * Math.cos(t)] satisfies Point;

      const hi = (t: number) =>
        [x + top * Math.sin(t), y + h, z + top * Math.cos(t)] satisfies Point;

      this.quad(lo(a), lo(b), hi(b), hi(a), tint);

      if (top) {
        this.quad(hi(a), hi(b), [x, y + h, z], [x, y + h, z], tint, 1);
      }
    }
  }

  box(x: number, y: number, z: number, w: number, h: number, depth: number, tint: number, yaw = 0) {
    const point = (u: number, v: number, t: number) =>
      [
        x + u * w * Math.cos(yaw) + t * depth * Math.sin(yaw),
        y + h * v,
        z - u * w * Math.sin(yaw) + t * depth * Math.cos(yaw),
      ] satisfies Point;

    const a = point(-0.5, 0, 0.5);
    const b = point(0.5, 0, 0.5);
    const c = point(0.5, 0, -0.5);
    const d = point(-0.5, 0, -0.5);
    const A = point(-0.5, 1, 0.5);
    const B = point(0.5, 1, 0.5);
    const C = point(0.5, 1, -0.5);
    const D = point(-0.5, 1, -0.5);
    this.quad(a, b, B, A, tint);
    this.quad(b, c, C, B, tint);
    this.quad(c, d, D, C, tint);
    this.quad(d, a, A, D, tint);
    this.quad(A, B, C, D, tint, 1);
  }

  mesh(unlit = false) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));

    if (!unlit) {
      geometry.computeVertexNormals();
    }

    const material = unlit
      ? new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true })
      : new THREE.MeshLambertMaterial({ vertexColors: true });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = !unlit;
    mesh.receiveShadow = !unlit;

    return mesh;
  }
}

const radiance = (color: number, size: number) => {
  const pixels = new Uint8Array(64 * 64 * 4);

  for (let p = 0; p < 4096; p += 1) {
    const distance = Math.hypot((p % 64) - 31.5, Math.floor(p / 64) - 31.5) / 32;
    pixels.set([255, 255, 255, 220 * Math.max(0, 1 - distance) ** 2], p * 4);
  }

  const map = new THREE.DataTexture(pixels, 64, 64);
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;

  const light = new THREE.Sprite(
    new THREE.SpriteMaterial({
      blending: THREE.AdditiveBlending,
      color,
      depthWrite: false,
      map,
    }),
  );

  light.scale.setScalar(size);

  return light;
};

interface Ruin {
  drop: number;
  spell: number;
  tilt: number;
  wait: number;
}

const TOWER_RUIN: Ruin = { drop: 165, spell: 0.85, tilt: -0.42, wait: 0.06 };

const collapse = (standing: THREE.Object3D, rubble: THREE.Object3D, ruin: Ruin, age: number) => {
  const sunk = Math.min(1, Math.max(0, age - ruin.wait) / ruin.spell);
  const heap = Math.min(1, Math.max(0, (sunk - 0.3) / 0.6));
  standing.visible = sunk < 1;
  standing.position.set(sunk > 0 ? 3 * Math.sin(age * 71) : 0, -ruin.drop * sunk ** 2, 0);
  standing.rotation.z = ruin.tilt * sunk ** 2;
  rubble.visible = heap > 0;
  rubble.scale.y = Math.max(0.05, heap);
};

/** Seconds the keep stands after its Guardian falls, so both deaths are seen. */
export const KEEP_WAIT = 0.65;

const KEEP_RUIN: Ruin = { drop: 250, spell: 1.3, tilt: -0.2, wait: KEEP_WAIT };

export const createStronghold = (unit: Unit) => {
  const castle = unit.structure?.tier === "ancient";
  const blue = unit.team === "radiant";
  const slate = blue ? 0x18_43_82 : 0x82_1f_46;
  const tile = blue ? 0x16_83_ae : 0xd6_36_47;
  const edge = blue ? 0x53_d8_df : 0xff_80_5b;
  const magic = blue ? 0x25_e9_ff : 0xff_52_25;
  const root = new THREE.Group();
  const standing = new THREE.Group();
  const walls = new Masonry();
  const ruins = new Masonry();
  const flags = new Masonry();
  const jewel = new Masonry();
  const scale = castle ? 1.6 : 1;
  const crystalY = castle ? 278 : 178;
  const pulse = radiance(magic, scale * 126);

  const pennant = (x: number, y: number, z: number, size: number) => {
    walls.drum(x, y, z, 2, 1.6, size, gold, 6);
    walls.drum(x, y + size, z, 4, 0, 9, glint, 6);

    const point = (i: number, v: number) =>
      [x + i * size * 0.14, y + size * (0.97 - v * (0.57 - i * 0.043)), z] satisfies Point;

    for (let i = 0; i < 9; i += 1) {
      flags.quad(
        point(i, 0),
        point(i + 1, 0),
        point(i + 1, 0.85),
        point(i, 0.85),
        i === 1 ? glint : tile,
      );
      flags.quad(point(i, 0.85), point(i + 1, 0.85), point(i + 1, 1), point(i, 1), gold);
    }
  };

  const bastion = (x: number, z: number, radius: number, height: number, roof: boolean) => {
    const ring = (y: number, r: number, top: number, h: number, tint: number) => {
      walls.drum(x, y, z, radius * r, radius * top, h, tint);
    };

    ring(-6, 1.28, 1.28, 12, iron);
    ring(6, 1.28, 1.09, 12, joint);
    ring(18, 1.09, 1.09, 3, limestone);
    ring(21, 1, 1, height - 21, joint);
    const courses = Math.round((height - 21) / 14);
    const blockHeight = (height - 21) / courses;

    for (let j = 0; j < courses; j += 1) {
      for (let i = 0; i < 12; i += 1) {
        const a = ((i + (j % 2) * 0.5) * turn) / 12;
        const r = radius * 0.96;
        walls.box(
          x + Math.sin(a) * r,
          21 + j * blockHeight,
          z + Math.cos(a) * r,
          radius * 0.52,
          blockHeight - 0.9,
          radius * 0.12,
          stone[(i * 7 + j * 3) % 5] ?? ashlar,
          a,
        );
      }
    }

    for (let i = 0; i < 8; i += 1) {
      const a = (i * turn) / 8;

      const detail = (r: number, y: number, w: number, h: number, d: number, tint: number) => {
        walls.box(x + Math.sin(a) * r, y, z + Math.cos(a) * r, w, h, d, tint, a);
      };

      if (i % 2) {
        detail(radius, height - 34, 11, 24, 6, recess);
        detail(radius + 3, height - 32, 5, 19, 2, candle);
        detail(radius, height - 38, 16, 5, 11, limestone);
      } else {
        detail(radius, 16, 13, height - 21, 12, joint);
        detail(radius + 5, 17, 9, height - 24, 5, ashlar);
        detail(radius + 3, 22, 15, 5, 13, gold);
      }

      detail(radius, height - 7, 12, 15, 16, timber);

      if (!roof) {
        detail(radius * 1.1, height + 17, 18, 17, 13, ashlar);
        detail(radius * 1.1, height + 34, 20, 4, 15, limestone);
      }
    }

    ring(height, 1.15, 1.32, 9, slate);
    ring(height + 9, 1.32, 1.32, 4, gold);
    ring(height + 13, 1.32, 1.28, 5, edge);
    ring(height + 18, 1.17, 1.17, 1, iron);
    const y = height - 31;
    const front = z + radius + 10;

    const lozenge = (w: number, h: number, d: number, tint: number) => {
      walls.quad(
        [x, y - h, front + d],
        [x + w, y, front + d],
        [x, y + h, front + d],
        [x - w, y, front + d],
        tint,
      );
    };

    walls.box(x, y - 16, front - 1, 22, 37, 4, slate);
    walls.box(x, y - 14, front + 1, 16, 34, 2, tile);
    walls.box(x, y + 18, front, 27, 4, 6, gold);
    lozenge(11, 15, 3, gold);
    lozenge(8, 12, 4, iron);
    lozenge(5, 9, 5, magic);

    if (roof) {
      for (let i = 0; i < 5; i += 1) {
        const eave = height + 18 + i * 12;
        const r = 1.35 - i * 0.25;
        ring(eave, r, r, 3, slate);
        ring(eave + 3, r, r - 0.32, 13, tile);
        ring(eave + 3, r + 0.01, r - 0.05, 2, edge);
      }

      ring(height + 80, 0.15, 0, 14, gold);
      pennant(x, height + 87, z, 37);
    }
  };

  const buildKeep = () => {
    walls.box(0, -8, 0, 241, 24, 194, joint);
    walls.box(0, 16, 0, 220, 69, 168, ashlar);
    walls.box(0, 80, 0, 227, 11, 175, slate);
    walls.box(0, 91, 0, 229, 4, 177, gold);
    walls.box(0, 95, 0, 223, 5, 171, joint);

    for (let i = -5; i <= 5; i += 1) {
      for (let j = -4; j <= 4; j += 1) {
        if (i * i + j * j > 8) {
          walls.box(i * 20, 100, j * 18, 19, 2, 17, (i + j) % 2 ? 0x70_84_97 : 0x7d_92_a3);
        }
      }
    }

    for (const sign of [-1, 1]) {
      for (let i = -2; i <= 2; i += 1) {
        walls.box(i * 27, 99, 80 * sign, 16, 15, 14, limestone);
        walls.box(105 * sign, 99, i * 23, 14, 15, 15, limestone);
      }

      bastion(sign * 106, -79, 33, 151, true);
      bastion(sign * 106, 78, 33, 98, true);
      walls.box(sign * 45, 14, 91, 22, 83, 24, joint);
      walls.box(sign * 45, 14, 104, 16, 76, 6, slate);
      walls.box(sign * 45, 30, 107, 9, 54, 3, tile);
      walls.box(sign * 45, 86, 91, 26, 10, 27, gold);
    }

    walls.box(0, 16, 88, 70, 42, 15, recess);

    for (let i = -4; i <= 4; i += 1) {
      const h = 39 + Math.sqrt(34 ** 2 - (i * 7.5) ** 2);
      walls.box(i * 7.5, 15, 96, 7, h, 7, i % 2 ? timber : oak);
      walls.box(i * 7.5, 15 + h, 96, 8, 8, 9, limestone);
    }

    for (const y of [24, 54]) {
      walls.box(0, y, 100, 66, 6, 4, iron);
    }

    for (let i = 0; i < 4; i += 1) {
      walls.box(0, i * 4, 135 - i * 10, 80, 4, 13, ashlar);
    }

    bastion(0, 0, 56, 166, false);
  };

  if (castle) {
    buildKeep();
  } else {
    bastion(0, 0, 42, 92, false);
    pennant(-39, 116, -22, 57);
  }

  const dais = castle ? 185 : 111;

  for (const [offset, radius, top, height, tint] of [
    [0, 32, 28, 8, bronze],
    [8, 28, 30, 4, gold],
    [12, 26, 25, 4, slate],
    [16, 22, 22, 1, magic],
    [17, 20, 20, 1, iron],
    [18, 14, 14, 1, gold],
    [19, 12, 12, 1, slate],
  ] as const) {
    walls.drum(0, dais + offset * scale, 0, radius * scale, top * scale, height * scale, tint);
  }

  for (let i = 0; i < 4; i += 1) {
    const a = ((i + 0.5) * turn) / 4;
    const x = 29 * scale * Math.sin(a);
    const z = 29 * scale * Math.cos(a);
    walls.drum(x, dais + 6, z, 7 * scale, 5 * scale, 19 * scale, bronze, 5);
    walls.drum(x, dais + 6 + 19 * scale, z, 6 * scale, 0, 18 * scale, glint, 5);
  }

  for (let i = 0; i < 6; i += 1) {
    const gemPoint = (j: number) =>
      [17 * Math.sin((turn * j) / 6), 0, 17 * Math.cos((turn * j) / 6)] satisfies Point;

    const tip: Point = [0, 34, 0];
    const point: Point = [0, -29, 0];
    jewel.quad(point, point, gemPoint(i + 1), gemPoint(i), i % 2 ? tile : slate, 0.24);
    jewel.quad(gemPoint(i), gemPoint(i + 1), tip, tip, i % 3 === 0 ? 0xff_ff_ff : magic, 0.45);
  }

  const crystal = jewel.mesh(true);
  crystal.scale.setScalar(scale);
  const cloth = flags.mesh(true);
  const position = cloth.geometry.getAttribute("position");
  const rest = position.clone();
  const body = walls.mesh();
  standing.add(body, cloth, crystal, pulse);
  const surfaces = [body.material, cloth.material, crystal.material];

  const fade = (player?: Vec2) => {
    if (!player) {
      return 1;
    }

    const dx = Math.abs(player.x - root.position.x);
    const dz = root.position.z - player.y;
    const gap = Math.max(dx - (castle ? 160 : 62), dz - (castle ? 480 : 235), -dz);

    return THREE.MathUtils.lerp(0.18, 1, THREE.MathUtils.smoothstep(gap, -10, 23));
  };

  const size = castle ? 138 : 54;
  ruins.drum(0, -5, 0, size, size, 12, joint);

  for (let i = 0; i < 32; i += 1) {
    const angle = i * 2.4;
    const r = size * Math.sqrt(i / 33);
    ruins.box(
      r * Math.cos(angle),
      2,
      r * Math.sin(angle),
      size * 0.37,
      (0.6 - (r / size) * 0.4) * size,
      size * 0.31,
      [iron, joint, timber, slate, ashlar][i % 5] ?? ashlar,
      angle,
    );
  }

  const rubble = ruins.mesh();
  root.add(standing, rubble);

  let seen = 0;
  const ruin = castle ? KEEP_RUIN : TOWER_RUIN;

  const update = (timeSeconds: number, current: Unit, player?: Vec2) => {
    if (current.alive) {
      seen = timeSeconds;
    }

    const age = seen === 0 ? 99 : timeSeconds - seen;
    collapse(standing, rubble, ruin, current.alive ? 0 : age);

    if (!current.alive) {
      return;
    }

    const t = timeSeconds + unit.x * 0.01;
    crystal.rotation.y = t;
    crystal.position.y = crystalY + Math.sin(t * 2.2) * 4;
    pulse.position.set(0, crystal.position.y + 8, 18 * scale);
    const opacity = fade(player);

    for (const surface of surfaces) {
      if (surface.transparent !== opacity < 1) {
        surface.transparent = opacity < 1;
        surface.needsUpdate = true;
      }

      surface.opacity = opacity;
    }

    pulse.material.opacity =
      opacity * ((current.structure?.attackable === true ? 0.85 : 0.55) + Math.sin(3 * t) * 0.14);

    for (let i = 0; i < position.count; i += 1) {
      const anchor = castle ? Math.sign(rest.getX(i)) * 106 : -39;
      const distance = rest.getX(i) - anchor;
      position.setZ(i, rest.getZ(i) + distance * 0.14 * Math.sin(4 * t - distance * 0.13));
    }

    position.needsUpdate = true;
  };

  update(0, unit);

  return { root, update };
};
