import * as THREE from "three";
import {
  BRIDGES,
  CELL,
  ELEV_LIFT,
  GRID,
  WORLD,
  elevationFrac,
  isBlockedHighCell,
  isBridge,
  isCliffCell,
  isHighCell,
  isLandCell,
  isRampCell,
  rampAt,
  TREE_CLUSTERS,
} from "../data/map.ts";
import { reducedMotion } from "../render/presentation-settings.ts";
import { paintField, paintWater } from "./landscape-paint.ts";

export const groundHeight = (x: number, y: number) => {
  if (isBlockedHighCell(Math.floor(x / CELL), Math.floor(y / CELL))) {
    return ELEV_LIFT;
  }

  if (isBridge(x, y)) {
    return 2;
  }

  return ELEV_LIFT * elevationFrac(x, y);
};

const { width: W, height: H } = WORLD;
const TAU = Math.PI * 2;

class Batch {
  matrices: THREE.Matrix4[] = [];
  colors: THREE.Color[] = [];
  geo: THREE.BufferGeometry;
  constructor(geo: THREE.BufferGeometry) {
    this.geo = geo;
  }
  finish(scene: THREE.Scene, material: THREE.Material, shadows: boolean) {
    const mesh = new THREE.InstancedMesh(this.geo, material, this.matrices.length);

    for (const [i, matrix] of this.matrices.entries()) {
      mesh.setMatrixAt(i, matrix);
    }

    for (const [i, color] of this.colors.entries()) {
      mesh.setColorAt(i, color);
    }

    mesh.receiveShadow = true;
    mesh.castShadow = shadows;
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }
}

export const createLandscape = (scene: THREE.Scene, filmed = false) => {
  let seed = 24_107;

  const rng = () => {
    seed = (seed * 1_664_525 + 1_013_904_223) % 4_294_967_296;

    return seed / 4_294_967_296;
  };

  const pick = (a: string[]) => a[Math.floor(rng() * a.length)] ?? "#ffffff";
  const spots = new Map<string, Batch>();
  const box = new THREE.BoxGeometry();
  const rock = new THREE.DodecahedronGeometry(1);
  const bud = new THREE.IcosahedronGeometry(1);
  const post = new THREE.CylinderGeometry(0.8, 1, 1, 7);
  const spire = new THREE.ConeGeometry(1, 1, 9);
  const leaf = new THREE.OctahedronGeometry();

  for (const [g, gradient] of [
    [box, 0],
    [rock, 0.52],
    [bud, 0.61],
    [post, 0.23],
    [spire, 1.05],
    [leaf, 0.76],
  ] as const) {
    const pos = g.getAttribute("position");
    const color = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);

    for (let i = 0; i < pos.count; i += 1) {
      const v = 1 + pos.getY(i) * gradient;
      color.setXYZ(i, v, v, v);
    }

    g.setAttribute("color", color);
  }

  const put = (
    g: THREE.BufferGeometry,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    a = 0,
    r = 0,
  ) => {
    const key = [g.id, Math.floor(x / 512), Math.floor(z / 512)].join("/");
    let batch = spots.get(key);

    if (!batch) {
      batch = new Batch(g);
      spots.set(key, batch);
    }

    batch.colors.push(new THREE.Color(c));
    batch.matrices.push(
      new THREE.Matrix4()
        .makeRotationFromEuler(new THREE.Euler(0, a, r, "YXZ"))
        .scale(new THREE.Vector3(w, h, d))
        .setPosition(x, y, z),
    );
  };

  const field = paintField(rng);
  const vertices: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];

  const top = (x: number, z: number, l: number, r: number) => {
    const i = vertices.length / 3;

    for (const [dx, dz] of [
      [0, 0],
      [0, CELL],
      [CELL, CELL],
      [CELL, 0],
    ] as const) {
      vertices.push(x + dx, dx === 0 ? l : r, z + dz);
      uv.push((x + dx) / W, 1 - (z + dz) / H);
    }

    index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };

  const C = CELL;

  const cliff = (x: number, z: number, dx: number, dz: number, level: number, coast: boolean) => {
    const a = x + 32 + 30 * dx;
    const b = z + 32 + 30 * dz;
    const floor = coast ? -58 : -3;
    put(box, "#484662", a, (level + floor) / 2, b, dx ? 4 : 64, level - floor, dz ? 4 : 64);

    for (const s of [-17, 15]) {
      const xx = a + dz * s;
      const zz = b + dx * s;
      const shade = pick(["#81767a", "#706975", "#726779", "#898082", "#797889"]);
      put(
        rock,
        shade,
        xx,
        level - 29,
        zz,
        dx ? 13 : 25,
        32,
        dx ? 25 : 13,
        rng() * 0.25,
        rng() * 0.15,
      );
      put(bud, "#42465a", xx, level - 42, zz, dx ? 17 : 30, 15, dx ? 30 : 17, rng() * 0.3, 0);

      if (isBridge(xx, zz)) {
        continue;
      }

      const cap = pick(["#79a742", "#8ab045", "#88b845", "#97b94a"]);
      put(bud, cap, xx, level - 3, zz, dx ? 12 : 26, 7, dx ? 26 : 12, rng() * 0.2, 0);

      if (rng() < 0.45) {
        put(bud, "#477346", xx + dx * 10, level - 10, zz + dz * 10, 5, 8 + rng() * 11, 5, 0, 0.2);
      }
    }
  };

  const buildTerrain = () => {
    for (let j = 0; j < GRID.rows; j += 1) {
      for (let i = 0; i < GRID.cols; i += 1) {
        if (!isLandCell(i, j)) {
          continue;
        }

        const x = i * C;
        const z = j * C;
        const ramp = rampAt(i, j);
        const high = isHighCell(i, j);
        const level = high ? ELEV_LIFT : 0;
        top(x, z, ramp?.dir === "W" ? ELEV_LIFT : level, ramp?.dir === "E" ? ELEV_LIFT : level);

        if (ramp) {
          top(x, z, -1, -1);

          for (let k = 4; k < 64; k += 8) {
            const h = groundHeight(x + k, z + 32);
            put(box, "#78524b", x + k, h * 0.5 - 1, z + 32, 8, h, 63);
          }

          for (let s = 4; s < C; s += 8) {
            put(
              box,
              s % 16 === 4 ? "#bda57c" : "#9c856a",
              x + s,
              groundHeight(x + s, z + 32),
              z + 32,
              9.7,
              2,
              64,
              0,
              ramp.dir === "W" ? -0.644 : 0.644,
            );
          }
        }

        for (const [dx, dz] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ] as const) {
          const u = i + dx;
          const v = j + dz;
          const coast = !isLandCell(u, v);

          if (!coast && (!high || isHighCell(u, v) || isRampCell(u, v))) {
            continue;
          }

          cliff(x, z, dx, dz, level, coast);
        }
      }
    }

    const terrain = new THREE.BufferGeometry();
    terrain.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    terrain.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    terrain.setIndex(index);
    terrain.computeVertexNormals();
    const mesh = new THREE.Mesh(terrain, new THREE.MeshLambertMaterial({ map: field }));
    mesh.receiveShadow = true;
    scene.add(mesh);
  };

  buildTerrain();
  const water = paintWater(scene);

  const buildBridges = () => {
    for (const b of BRIDGES) {
      const x = b.x0 * C;
      const z = b.y0 * C + 64;
      const len = (b.x1 + 1) * C - x;
      put(box, "#593c49", x + len / 2, -7, z, len, 13, 138);

      for (let k = 8; k < len; k += 16) {
        put(
          box,
          pick(["#bd8255", "#dca467", "#c78b59", "#d69b5f"]),
          x + k,
          -1,
          z,
          15,
          6,
          141 + rng() * 6,
        );

        for (const side of [-1, 1]) {
          put(post, "#5c4d4c", x + k, 2, z + side * 54, 1.8, 1, 1.8);
          put(box, "#aa684a", x + k + rng() * 6 - 3, 2.2, z + side * 31, 1, 0.8, 12 + rng() * 25);
        }
      }

      for (const side of [-1, 1]) {
        const zz = z + side * 69;
        put(box, "#65373c", x + len / 2, 17, zz, len, 5, 6);
        put(box, "#cd8950", x + len / 2, 20, zz, len, 2, 7);

        for (let k = 0; k <= len; k += 64) {
          const end = k === 0 || k === len;
          put(post, "#794341", x + k, -14, zz, 9, 92, 9, 0, 0);
          put(post, "#37334a", x + k, 24, zz, 9, 6, 9);
          put(post, "#dfad5c", x + k, 30, zz, 9, 6, 9);

          if (end && !(filmed && side === 1)) {
            put(post, "#31304a", x + k, 40, zz, 5, 24, 5);
            put(rock, "#ffe284", x + k, 57, zz, 10, 14, 10);
            put(spire, "#334259", x + k, 74, zz, 14, 18, 14);
            put(bud, "#ecb854", x + k, 84, zz, 4, 7, 4);
          }
        }
      }
    }
  };

  buildBridges();

  const tree = (x: number, z: number, s: number, oak: boolean) => {
    const y = groundHeight(x, z);
    const yaw = rng() * TAU;
    put(post, "#663d42", x, y + 37 * s, z, 13 * s, 83 * s, 13 * s, yaw, 0.06);

    for (let n = 0; n < 5; n += 1) {
      const a = (n * TAU) / 5 + yaw;
      put(
        bud,
        "#593a40",
        x + Math.cos(a) * 10 * s,
        y + 9 * s,
        z - Math.sin(a) * 10 * s,
        7 * s,
        21 * s,
        8 * s,
        a,
        0.7,
      );
    }

    if (oak) {
      const hues =
        rng() < 0.38 ? ["#bf5b3f", "#eb9137", "#ffcc55"] : ["#457541", "#72a53d", "#adcf4a"];

      for (let n = 0; n < 7; n += 1) {
        const a = yaw + n * 2.4;
        const r = n === 6 ? 0 : 30 * s;
        const xx = x + r * Math.cos(a);
        const zz = z + r * Math.sin(a);
        const h = y + (n * 7 + 63) * s;
        put(rock, hues[0] ?? "#457541", xx, h, zz, 38 * s, 34 * s, 37 * s, a, 0.2);
        put(rock, hues[1] ?? "#72a53d", xx, h + 13 * s, zz, 38 * s, 30 * s, 37 * s, a, 0.2);

        for (let l = 0; l < 3; l += 1) {
          put(
            bud,
            hues[2] ?? "#adcf4a",
            xx + Math.cos(l * 2) * 18 * s,
            h + 32 * s,
            zz + Math.sin(l * 2) * 18 * s,
            17 * s,
            13 * s,
            17 * s,
            l,
            0,
          );
        }
      }
    } else {
      const hues =
        rng() < 0.6
          ? ["#174454", "#1f685b", "#318562", "#61a954"]
          : ["#203854", "#275866", "#318491", "#59ada1"];

      for (let layer = 0; layer < 4; layer += 1) {
        const w = (64 - layer * 10) * s;
        const h = (67 + layer * 29) * s;
        put(spire, hues[layer] ?? "#62914c", x, y + h, z, w, 88 * s, w, yaw + layer, 0.02);

        for (let n = 0; n < 7; n += 1) {
          const a = yaw + layer + (n * TAU) / 7;
          put(
            bud,
            hues[layer] ?? "#62914c",
            x + Math.cos(a) * w * 0.71,
            y + h - 25 * s,
            z - Math.sin(a) * w * 0.71,
            w * 0.32,
            s * 31,
            w * 0.4,
            a,
            0.56,
          );
        }
      }
    }
  };

  const plantGroves = () => {
    for (const grove of TREE_CLUSTERS) {
      for (let i = 0; i < 11; i += 1) {
        const angle = i * 2.4;
        const r = grove.r * 0.82 * Math.sqrt(i / 11);
        const x = grove.x + Math.cos(angle) * r;
        const z = grove.y + Math.sin(angle) * r;

        if (
          isLandCell(Math.floor(x / C), Math.floor(z / C)) &&
          !isRampCell(Math.floor(x / C), Math.floor(z / C))
        ) {
          tree(x, z, 0.56 + rng() * 0.34 + (i === 0 ? 0.34 : 0), rng() < 0.4);
        }
      }
    }

    for (const [x, z] of [
      [1984, 256],
      [2112, 2816],
      [2048, 960],
      [2048, 2112],
    ] as const) {
      tree(x, z, 0.87, true);
      tree(x + 31, z + 25, 0.42, false);
    }

    for (const x of [127, 3930]) {
      for (let z = 1050; z <= 2090; z += 110) {
        tree(x + rng() * 38, z, 0.71 + rng() * 0.3, rng() < 0.65);
      }
    }
  };

  plantGroves();

  const scatterMeadow = () => {
    for (let i = 0; i < 2400; i += 1) {
      const x = W * rng();
      const z = H * rng();
      const u = Math.floor(x / C);
      const v = Math.floor(z / C);

      if (!isLandCell(u, v) || isBridge(x, z) || isRampCell(u, v)) {
        continue;
      }

      const mx = Math.min(x, W - x);
      const mz = Math.min(z, H - z);

      if (
        (Math.abs(z - H / 2) < 410 && mx < 1070) ||
        (mz > 465 && mz < 690 && mx > 480) ||
        (mx > 433 && mx < 700 && mz > 560) ||
        Math.abs(z - 1536) < 94
      ) {
        continue;
      }

      const y = groundHeight(x, z);
      const density = rng();

      if (density < 0.07) {
        const s = 5 + rng() * 15;
        put(
          bud,
          pick(["#8f9382", "#86887c", "#888383"]),
          x,
          y,
          z,
          s,
          s * 0.8,
          s * 0.85,
          rng(),
          0.1,
        );
        put(bud, "#657854", x + 8, y, z + 9, s * 0.6, s * 0.45, s * 0.55, rng());
      } else {
        const hue = pick(["#ffe484", "#fffbe0", "#f9a3ba", "#bdadff"]);
        const s = density < 0.28 ? 1.55 : 0.9;

        for (let k = 0; k < 4; k += 1) {
          const a = TAU * rng();
          put(
            leaf,
            pick(["#59863c", "#88b53b", "#619542", "#a4c840"]),
            x + Math.cos(a) * 6,
            y + 5 * s,
            z - Math.sin(a) * 6,
            3 * s,
            (4 + rng() * 7) * s,
            4 * s,
            a,
            -0.65,
          );

          if (density < 0.28 && k % 2 === 0) {
            put(bud, hue, x + Math.cos(a) * 6, y + 11 * s, z - Math.sin(a) * 6, 3, 3, 3, a);
          }
        }
      }
    }
  };

  scatterMeadow();

  const plantHedges = () => {
    for (let j = 0; j < GRID.rows; j += 1) {
      for (let i = 0; i < GRID.cols; i += 1) {
        if (!isCliffCell(i, j)) {
          continue;
        }

        const x = (i + 0.5) * C;
        const z = (j + 0.5) * C;
        put(rock, "#244b44", x, 6, z, 45, 34, 44, rng());

        for (let k = 0; k < 4; k += 1) {
          const xx = x + Math.cos(k * 1.57) * 21;
          const zz = z + Math.sin(k * 1.57) * 21;
          const y = 16 + rng() * 14;
          put(bud, pick(["#49782f", "#307354", "#438953"]), xx, y, zz, 27, 24, 27, rng());
          put(bud, pick(["#7dab41", "#9abb3b", "#74ae5c"]), xx, y + 12, zz, 23, 18, 23, rng());

          if (rng() < 0.42) {
            put(bud, pick(["#f6d05a", "#f49f83", "#ffead1"]), xx + 6, y + 26, zz + 4, 6, 5, 6);
          }
        }
      }
    }
  };

  plantHedges();

  const material = new THREE.MeshLambertMaterial({ vertexColors: true });

  for (const batch of spots.values()) {
    batch.finish(scene, material, batch.geo !== leaf);
  }

  return {
    haze(color: THREE.Color, near: number, far: number) {
      water.haze.value.copy(color);
      water.far.value.set(near, far);
    },
    dim(light: number) {
      water.light.value = light;
    },
    update(timeSeconds: number) {
      if (!reducedMotion()) {
        water.clock.value = timeSeconds;
      }
    },
  };
};
