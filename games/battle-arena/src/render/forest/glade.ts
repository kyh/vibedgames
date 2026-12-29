import * as THREE from "three";
import { hash2 } from "../../data/hash.ts";
import { clay } from "./clay.ts";
import { groundMaterials } from "./ground.ts";
import { tent } from "./landmarks.ts";
import { Planter } from "./planter.ts";
import { forestPieces } from "./wildwood.ts";

const TAU = Math.PI * 2;
const DIRT = new THREE.Color(0xd8_92_50);
const GRASS = new THREE.Color(0x6c_ba_2e);
const SHADE = new THREE.Color(0x3f_8c_30);
const SCRATCH = new THREE.Color();

const TENTS = [
  { size: 1.5, team: 0x4f_86_ff, turn: 0, x: 0, y: -10.5 },
  { size: 1.25, team: 0xff_5a_78, turn: 0.4, x: -8.2, y: -8.6 },
  { size: 1.25, team: 0xff_b1_3b, turn: -0.4, x: 8.2, y: -8.6 },
] as const;

const lawn = () => {
  const geo = new THREE.PlaneGeometry(90, 60, 180, 120).rotateX(-Math.PI / 2);
  const at = geo.getAttribute("position");
  const colors = new Float32Array(at.count * 3);

  for (let i = 0; i < at.count; i += 1) {
    const x = at.getX(i);
    const z = at.getZ(i);
    const bend = Math.sin(x * 0.35) * 0.35 + Math.sin(x * 0.9 + 2) * 0.12;
    const worn = 1 - THREE.MathUtils.smoothstep(Math.abs(z - 0.4 - bend), 2.1, 2.45);
    SCRATCH.copy(GRASS).lerp(SHADE, THREE.MathUtils.smoothstep(-z, 7, 13));
    SCRATCH.lerp(DIRT, worn);
    SCRATCH.toArray(colors, i * 3);
    at.setY(i, -0.09 * worn);
  }

  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  return geo;
};

const plantRing = (plants: Planter) => {
  for (let row = 0; row < 4; row += 1) {
    for (let k = -14; k <= 14; k += 1) {
      const j = hash2(k + 40, row + 3);
      const x = k * 2.5 + (j - 0.5) * 1.4;
      const z = -13 - row * 2.6 + Math.abs(k) * 0.2 + (hash2(k, row) - 0.5);
      const tall = 1.5 + j * 0.6 + row * 0.35;
      const tone = 0.62 + hash2(row, k + 30) * 0.35;
      plants.put(j < 0.2 ? "pine" : `tree${Math.floor(j * 9) % 3}`, x, 0, z, {
        size: tall,
        tint: SCRATCH.setRGB(tone * (0.9 + j * 0.25), tone, tone * 0.86),
        turn: j * TAU,
      });
    }
  }

  for (const side of [-1, 1]) {
    for (let k = 0; k < 5; k += 1) {
      const j = hash2(k + side * 7, 21);
      plants.put(`tree${k % 3}`, side * (12 + k * 1.3 + j), 0, -6 + k * 1.5, {
        size: 1.3 + j * 0.5,
        shade: 0.85 + j * 0.3,
        turn: j * TAU,
      });
    }
  }
};

const plantDetail = (plants: Planter) => {
  for (let k = 0; k < 260; k += 1) {
    const x = (hash2(k, 1) - 0.5) * 34;
    const z = -9 + hash2(k, 2) * 15;
    const j = hash2(k, 3);

    if (Math.abs(z - 0.4) < 2.7) {
      if (j < 0.3) {
        plants.put("pebble", x, -0.09, z, { size: 0.7 + j * 2, turn: j * 40 });
      }

      continue;
    }

    if (j < 0.72) {
      plants.put("tuft", x, 0, z, { size: 0.9 + j * 0.7, shade: 0.9 + j * 0.25, turn: j * 50 });
    } else if (j < 0.9) {
      const petal = [0xff_ff_ff, 0xff_d2_4a, 0xff_7f_a8][k % 3] ?? 0xff_ff_ff;
      plants.put("flower", x, 0, z, { size: 1.1, tint: SCRATCH.setHex(petal), turn: j * 50 });
    } else if (z < -4) {
      plants.put("bush", x, 0, z, { size: 0.8 + j * 0.3, turn: j * 50 });
    }
  }

  for (const [x, z, size] of [
    [-10.6, -3.4, 1],
    [10.9, -3.8, 1.2],
    [4.4, -8.4, 0.7],
    [-4.2, -7.9, 0.6],
  ] as const) {
    plants.put("boulder", x, 0, z, { size, turn: x });
    plants.put("mushroom", x + 1.1, 0, z + 0.4, { size: 1.3, turn: z });
  }
};

/** A small camp clearing for the hero line-up: lawn, tents and a wall of trees.
 *  Returns its release. */
export const buildGlade = (scene: THREE.Scene, coarse: boolean) => {
  const pieces = forestPieces(coarse);
  const plants = new Planter(pieces);
  plantRing(plants);
  plantDetail(plants);
  plants.grow(scene);

  const soil = groundMaterials();
  const ground = new THREE.Mesh(lawn(), soil.grass);
  ground.receiveShadow = true;
  scene.add(ground);

  const cloth = clay(
    0xff_ff_ff,
    { depth: 0.28, pits: 0.2, relief: "stroke", size: 2.4 },
    { roughness: 0.84, side: THREE.DoubleSide, vertexColors: true },
  );

  const tents = TENTS.map((t) => {
    const mesh = new THREE.Mesh(tent(t.team), cloth);
    mesh.position.set(t.x, 0, t.y);
    mesh.rotation.y = t.turn;
    mesh.scale.setScalar(t.size);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    return mesh;
  });

  return () => {
    plants.dispose();

    for (const mesh of [ground, ...tents]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }

    for (const piece of Object.values(pieces)) {
      piece.geo.dispose();
      piece.mat.dispose();
    }

    for (const mat of [soil.earth, soil.grass, cloth]) {
      mat.dispose();
    }
  };
};
