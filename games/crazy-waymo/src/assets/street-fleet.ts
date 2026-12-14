import * as THREE from "three";
import { isMesh } from "../shared/three-guards.ts";

const cream = 0xff_f1_cf;
const rubber = 0x23_1e_32;
const glass = 0x14_3c_55;
const chrome = 0xc0_d1_dd;
const gold = 0xff_b8_4c;
const red = 0xff_32_49;
const head = 0xff_ed_b2;
const blue = 0x49_bc_ff;
const sides = [-1, 1];

const enamel = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.34,
  metalness: 0.07,
});

enamel.customProgramCacheKey = () => "street-enamel";

enamel.onBeforeCompile = (shader) => {
  shader.vertexShader = `varying vec2 vFinish;\n${shader.vertexShader.replace(
    "#include <begin_vertex>",
    `#include <begin_vertex>
  vFinish=uv;`,
  )}`;
  shader.fragmentShader = `varying vec2 vFinish;\n${shader.fragmentShader.replace(
    "#include <opaque_fragment>",
    `
  #if NUM_DIR_LIGHTS > 0
  vec3 sky=transformDirectionByInverseViewMatrix(reflect(-normalize(vViewPosition),normal),viewMatrix);
  float band=1.0-smoothstep(0.01,0.14,abs(0.29-sky.y-0.22*sky.x));
  outgoingLight += directionalLights[0].color*vec3(0.09,0.22,0.34)*(smoothstep(-0.22,0.81,sky.y)*0.47+band*0.44)*vFinish.x;
  #endif
  outgoingLight += diffuseColor.rgb*vFinish.y;
  #include <opaque_fragment>`,
  )}`;
};

type Deck = readonly [height: number, radius: number, rear: number, front: number, corner: number];

type Bead = readonly [offset: number, radius: number, tint: number];

class Casting {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly finishes: number[] = [];
  private readonly indices: number[] = [];
  private readonly tint = new THREE.Color();
  private readonly windowNormals = new Map<number, THREE.Vector3>();

  private point(x: number, y: number, z: number, paint: number) {
    this.positions.push(x, y, z);
    this.tint.setHex(paint).toArray(this.colors, this.colors.length);
    this.finishes.push(
      paint === glass ? 1 : 0,
      paint === head || paint === red || paint === blue ? 0.7 : 0,
    );
  }

  private connect(first: number, count: number, rows: number, reverse = false) {
    const start = this.indices.length;

    for (let i = 0; i < count; i += 1) {
      const a = first + i;
      const b = first + ((i + 1) % count);

      for (let j = 0; j < rows - 1; j += 1) {
        const p = a + j * count;
        const q = b + j * count;
        this.indices.push(p, q, q + count, p, q + count, p + count);
      }
    }

    const top = first + (rows - 1) * count;

    for (let k = 1; k < count - 1; k += 1) {
      this.indices.push(first, first + k + 1, first + k, top, top + k, top + k + 1);
    }

    if (reverse) {
      for (let i = start; i < this.indices.length; i += 3) {
        const a = this.indices[i] ?? 0;
        this.indices[i] = this.indices[i + 1] ?? 0;
        this.indices[i + 1] = a;
      }
    }
  }

  shell(tint: number, decks: readonly Deck[], offset = 0, steps = 3, lean = 0) {
    const first = this.positions.length / 3;

    for (const [level, [y, w, rear, front, cornerRadius]] of decks.entries()) {
      const r = Math.min(cornerRadius, w * 0.98, (front - rear) * 0.49);

      for (let corner = 0; corner < 4; corner += 1) {
        const x = offset + level * lean + (corner < 2 ? 1 : -1) * (w - r);
        const z = corner === 0 || corner === 3 ? front - r : rear + r;

        for (let i = 0; i <= steps; i += 1) {
          const a = ((corner + i / steps) * Math.PI) / 2;

          if (tint === glass) {
            const lift = 0.02 + (0.23 * level) / (decks.length - 1);
            const angle = a + 0.073 * (i / steps - 0.5);
            this.windowNormals.set(
              this.positions.length / 3,
              new THREE.Vector3(Math.sin(angle), lift, Math.cos(angle)).normalize(),
            );
          }

          this.point(x + r * Math.sin(a), y, z + r * Math.cos(a), tint);
        }
      }
    }

    this.connect(first, 4 * (steps + 1), decks.length);
  }

  bar(tint: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    if (Math.min(w, h, d) < 0.085) {
      const first = this.positions.length / 3;

      for (const side of sides) {
        const level = y + (side * h) / 2;
        this.point(x + w / 2, level, z + d / 2, tint);
        this.point(x + w / 2, level, z - d / 2, tint);
        this.point(x - w / 2, level, z - d / 2, tint);
        this.point(x - w / 2, level, z + d / 2, tint);
      }

      this.connect(first, 4, 2);

      return;
    }

    const r = Math.min(w, d) * 0.28;
    this.shell(
      tint,
      [
        [y - h / 2, w / 2, z - d / 2, z + d / 2, r],
        [y + h / 2, w / 2, z - d / 2, z + d / 2, r],
      ],
      x,
      1,
    );
  }

  disc(
    x: number,
    y: number,
    z: number,
    side: number,
    axle: boolean,
    profile: readonly Bead[],
    steps: number,
  ) {
    const first = this.positions.length / 3;

    for (const [travel, r, tint] of profile) {
      for (let i = 0; i < steps; i += 1) {
        const a = (i * 2 * Math.PI) / steps - Math.PI / 2;
        const h = r * Math.cos(a);
        const v = r * Math.sin(a);
        this.point(x + (axle ? travel * side : h), y + v, z + (axle ? -h : travel * side), tint);
      }
    }

    this.connect(first, steps, profile.length, side < 0);
  }

  wheel(x: number, y: number, z: number, r: number, depth: number, sign: number, hub: number) {
    this.disc(
      x,
      y,
      z,
      sign,
      true,
      [
        [0, r * 0.86, rubber],
        [depth * 0.16, r, rubber],
        [depth * 0.8, r, rubber],
        [depth, r * 0.85, rubber],
        [depth, r * 0.615, rubber],
        [depth + 0.003, r * 0.589, cream],
        [depth + 0.012, r * 0.49, hub],
        [depth + 0.019, r * 0.264, hub],
        [depth + 0.043, r * 0.24, gold],
      ],
      14,
    );
  }

  lamps(z: number, sign: number, x: number, y: number) {
    const r = sign > 0 ? 0.131 : 0.102;

    for (const side of sides) {
      this.disc(
        side * x,
        y,
        z,
        sign,
        false,
        [
          [-0.12, r * 1.15, rubber],
          [0, r * 1.15, rubber],
          [0.024, r * 1.08, cream],
          [0.05, r * 0.92, sign > 0 ? head : cream],
          [0.066, r * (sign > 0 ? 0.7 : 0.85), sign > 0 ? head : red],
          [0.078, r * (sign > 0 ? 0.659 : 0.615), sign > 0 ? rubber : red],
        ],
        sign > 0 ? 12 : 10,
      );

      if (sign > 0) {
        this.disc(
          side * x - 0.024,
          y + 0.03,
          z,
          sign,
          false,
          [
            [0.077, 0.022, head],
            [0.082, 0.021, head],
          ],
          6,
        );
      }
    }

    if (sign > 0) {
      const start = this.positions.length / 3;

      for (let i = -4; i <= 4; i += 1) {
        const t = i / 4;
        const cy = y - 0.067 + 0.059 * t * t;
        const radius = Math.abs(i) === 4 ? 0.011 : 0.021;

        for (let k = 0; k < 5; k += 1) {
          const a = (k * 2 * Math.PI) / 5;
          this.point(
            t * 0.132,
            cy + radius * Math.sin(a),
            z + 0.012 - radius * Math.cos(a),
            rubber,
          );
        }
      }

      this.connect(start, 5, 9);
    }
  }

  geometry() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(this.finishes, 2));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    const normal = geometry.getAttribute("normal");

    for (const [i, n] of this.windowNormals) {
      normal.setXYZ(i, n.x, n.y, n.z);
    }

    return geometry;
  }
}

type Style = readonly [
  paint: number,
  halfLength: number,
  roof: number,
  rearWindow: number,
  windshield: number,
];

const styles = new Map<string, Style>([
  ["waymo", [0x55_d7_c4, 1.27, 1.39, -0.87, 0.65]],
  ["sedan", [0x38_bc_c5, 1.22, 1.3, -0.83, 0.74]],
  ["sedan-sports", [0xf7_77_68, 1.24, 1.19, -0.85, 0.65]],
  ["hatchback-sports", [0xbe_d9_4a, 1.09, 1.37, -0.97, 0.66]],
  ["suv", [0x32_91_d2, 1.31, 1.49, -1.18, 0.78]],
  ["suv-luxury", [0xa9_80_e4, 1.36, 1.41, -1.17, 0.79]],
  ["van", [0xee_99_a9, 1.36, 1.62, -1.23, 1.13]],
  ["truck", [0xec_69_44, 1.39, 1.43, -0.23, 0.94]],
  ["taxi", [0xff_b8_32, 1.28, 1.37, -0.96, 0.79]],
  ["race", [0xe9_37_55, 1.22, 1.08, -0.9, 0.55]],
  ["race-future", [0x48_db_c6, 1.28, 1.06, -0.97, 0.64]],
  ["police", [0x30_45_78, 1.32, 1.31, -0.97, 0.79]],
  ["delivery", [0xcd_94_52, 1.56, 1.59, 0.36, 1.4]],
  ["delivery-flat", [0x64_ab_de, 1.55, 1.58, 0.36, 1.4]],
  ["ambulance", [0xfa_68_53, 1.57, 1.6, 0.36, 1.4]],
  ["firetruck", [0xdc_32_3b, 1.61, 1.66, 0.31, 1.46]],
  ["garbage-truck", [0x50_ba_82, 1.58, 1.6, 0.36, 1.4]],
]);

const cargo = (car: Casting, id: string, paint: number, length: number) => {
  if (id === "delivery-flat" || id === "truck") {
    const end = id === "truck" ? -0.24 : 0.3;
    const depth = length + end - 0.12;
    const center = end - depth / 2;
    car.bar(rubber, 0, 0.8, center, 1.11, 0.05, depth);

    for (const sign of sides) {
      car.bar(paint, sign * 0.565, 0.84, center, 0.105, 0.19, depth);
    }

    car.bar(paint, 0, 0.84, -length + 0.11, 1.2, 0.17, 0.1);

    return;
  }

  const railLength = length - 0.016;
  const railCenter = 0.15 - railLength / 2;
  const fire = id === "firetruck";
  const height = fire ? 1.44 : 1.77;
  const color = id === "ambulance" || id === "delivery" ? cream : paint;
  car.shell(color, [
    [0.72, 0.62, -length + 0.045, 0.28, 0.12],
    [height - 0.09, 0.62, -length + 0.045, 0.28, 0.12],
    [height, 0.56, -length + 0.105, 0.22, 0.1],
  ]);
  car.bar(chrome, 0, (height + 0.69) * 0.5, -length + 0.036, 0.036, height - 0.89, 0.035);
  car.bar(paint, 0, 0.91, -length + 0.015, 0.955, 0.095, 0.046);

  for (const sign of sides) {
    const x = sign * 0.62;

    if (fire) {
      car.bar(chrome, x, 1.13, railCenter, 0.03, 0.43, railLength);

      for (let i = 0; i < 3; i += 1) {
        car.bar(
          0x78_8f_a3,
          sign * 0.631,
          1.03 + i * 0.095,
          railCenter,
          0.019,
          0.018,
          railLength - 0.034,
        );
      }

      car.bar(cream, sign * 0.29, height + 0.1, railCenter, 0.06, 0.14, railLength + 0.18);
    } else if (id === "garbage-truck") {
      for (let i = 0; i < 4; i += 1) {
        car.bar(0x36_83_69, x, 1.27, railCenter + ((i - 1.5) * railLength) / 4, 0.05, 0.72, 0.07);
      }
    } else if (id === "ambulance") {
      car.bar(paint, x, 0.955, railCenter, 0.04, 0.125, railLength);
      car.bar(paint, x, 1.125, railCenter, 0.04, 0.055, railLength);
      car.bar(glass, x, 1.394, railCenter - 0.26, 0.04, 0.243, 0.385);
      car.bar(glass, x, 1.394, railCenter + 0.26, 0.04, 0.243, 0.385);
    } else {
      car.bar(paint, x, 0.955, railCenter, 0.04, 0.125, railLength);
      car.bar(gold, x, 1.12, railCenter, 0.04, 0.07, railLength);
    }
  }

  if (fire) {
    for (let i = 0; i < 7; i += 1) {
      car.bar(
        chrome,
        0,
        height + 0.09,
        railCenter + ((i - 3) * railLength) / 6,
        0.63,
        0.055,
        0.055,
      );
    }
  }
};

const roofGear = (car: Casting, id: string, roof: number, z: number) => {
  if (id === "waymo") {
    car.bar(rubber, 0, roof + 0.06, z, 0.37, 0.13, 0.32);
    car.bar(cream, 0, roof + 0.14, z, 0.42, 0.068, 0.364);

    for (const sign of sides) {
      const size = sign > 0 ? 1 : 0.84;
      car.shell(
        sign > 0 ? 0xbe_f1_54 : 0x52_d9_67,
        [
          [roof + 0.148, 0.033, z - 0.042, z + 0.042, 0.031],
          [roof + 0.221 * size, 0.128, z - 0.108, z + 0.108, 0.102],
          [roof + 0.332 * size, 0.165, z - 0.129, z + 0.129, 0.122],
          [roof + 0.459 * size, 0.115, z - 0.087, z + 0.087, 0.082],
          [roof + 0.496 * size, 0.036, z - 0.039, z + 0.039, 0.034],
        ],
        0.017 * sign,
        2,
        0.089 * sign * size,
      );
    }
  } else if (id === "taxi") {
    car.bar(rubber, 0, roof + 0.02, z, 0.59, 0.064, 0.25);
    car.shell(head, [
      [roof + 0.05, 0.25, z - 0.1, z + 0.1, 0.05],
      [roof + 0.19, 0.21, z - 0.06, z + 0.06, 0.038],
    ]);
  } else if (id === "police" || id === "ambulance" || id === "firetruck") {
    car.bar(rubber, 0, roof + 0.024, z, 0.91, 0.06, 0.22);

    for (const sign of sides) {
      car.bar(
        sign > 0 && id === "police" ? blue : red,
        sign * 0.255,
        roof + 0.104,
        z,
        0.37,
        0.114,
        0.19,
      );
    }
  } else if (id === "suv" || id === "suv-luxury") {
    for (const sign of sides) {
      car.bar(chrome, sign * 0.34, roof + 0.028, z, 0.06, 0.08, 1.13);
    }

    if (id === "suv") {
      car.bar(0x9c_52_38, 0, roof + 0.15, z - 0.12, 0.87, 0.22, 0.69);

      for (const sign of sides) {
        car.bar(gold, sign * 0.26, roof + 0.15, z - 0.12, 0.053, 0.244, 0.71);
      }
    }
  }
};

const modelName = (url: string) => {
  const model = url.split("/cars/")[1]?.replace(".glb", "").replace("kk-car-", "") ?? "";

  return model.replace("stationwagon", "suv-luxury").replace(/^hatchback$/u, "hatchback-sports");
};

const compactProfile = (style: Style) => {
  const [paint, originalLength, roof, rearEdge, frontEdge] = style;
  const length = Math.max(0.952, originalLength * 0.79);
  const rear = rearEdge > 0 ? rearEdge : Math.max(-length + 0.046, rearEdge * 0.87);
  const front = Math.min(length - 0.045, frontEdge * 0.9);

  return { paint, length, roof, rear, front };
};

export const streetVehicle = (url: string) => {
  const id = modelName(url);
  const style = styles.get(id);

  if (!style) {
    return null;
  }

  const { paint, length, roof, rear, front } = compactProfile(style);
  const car = new Casting();
  const sporty = roof < 1.25;
  const cab = rear > 0;
  const w = cab ? 0.655 : 0.605;
  const middle = sporty ? 0.647 : 0.758;
  const back = -length;
  const center = (rear + front) / 2;
  car.shell(paint, [
    [0.111, w - 0.04, back + 0.12, length - 0.12, 0.18],
    [0.32, w, back + 0.01, length - 0.01, 0.164],
    [middle - 0.13, w, back, length, 0.255],
    [middle - 0.047, w - 0.024, back + 0.048, length - 0.048, 0.29],
    [middle, w - 0.091, back + 0.145, length - 0.145, 0.249],
  ]);
  car.shell(glass, [
    [middle - 0.06, w - 0.044, rear, front, 0.21],
    [middle + 0.05, w - 0.061, rear + 0.02, front - 0.028, 0.2],
    [roof - 0.13, w - 0.124, rear + 0.122, front - (sporty ? 0.23 : 0.146), 0.232],
  ]);
  car.shell(sporty ? paint : cream, [
    [roof - 0.15, w - 0.105, rear + 0.09, front - (sporty ? 0.198 : 0.11), 0.242],
    [roof - 0.067, w - 0.126, rear + 0.131, front - (sporty ? 0.237 : 0.151), 0.246],
    [roof, w - 0.275, rear + 0.286, front - (sporty ? 0.39 : 0.279), 0.194],
  ]);
  car.lamps(length, 1, w * 0.69, 0.557);
  car.lamps(back, -1, w * 0.704, sporty ? 0.535 : 0.594);

  for (const sign of sides) {
    const x = sign * (w - 0.127);

    for (const axle of sides) {
      const radius = cab ? 0.194 : 0.16;
      car.wheel(x, radius, axle * (length - 0.316), radius, 0.176, sign, paint);
    }

    const bumper = sign * (length - 0.007);
    car.shell(
      cream,
      [
        [0.244, 0.441, bumper - 0.049, bumper + 0.049, 0.035],
        [0.299, 0.523, bumper - 0.081, bumper + 0.081, 0.061],
        [0.362, 0.485, bumper - 0.052, bumper + 0.052, 0.048],
      ],
      0,
      1,
    );
    car.bar(cream, sign * w, 0.37, 0, 0.04, 0.07, 2 * length - 1.11);

    if (!sporty) {
      const span = roof - 0.105 - middle;
      const base = id === "van" || id === "police" ? cream : paint;
      car.shell(
        base,
        [
          [middle - 0.042, 0.032, center - 0.044, center + 0.044, 0.015],
          [middle + span - 0.031, 0.032, center - 0.044, center + 0.044, 0.015],
        ],
        sign * (w - 0.057),
        1,
        -sign * 0.077,
      );
      car.bar(cream, sign * w, 0.688, center + 0.146, 0.032, 0.045, 0.138);
    }

    car.disc(
      sign * (w + 0.003),
      middle + 0.061,
      front - 0.244,
      -1,
      false,
      [
        [-0.067, 0.036, paint],
        [-0.003, 0.082, paint],
        [0.033, 0.076, paint],
        [0.037, 0.061, glass],
      ],
      8,
    );

    if (sporty) {
      car.bar(rubber, sign * 0.33, middle + 0.063, back + 0.22, 0.047, 0.23, 0.08);
    }
  }

  if (sporty) {
    car.bar(cream, 0, middle + 0.18, back + 0.21, 1.24, 0.083, 0.216);
  }

  if (cab || id === "truck") {
    cargo(car, id, paint, length);
  }

  roofGear(car, id, roof, center);
  car.bar(cream, 0, 0.489, back - 0.006, 0.283, 0.127, 0.041);
  const mesh = new THREE.Mesh(car.geometry(), enamel);
  mesh.name = id;

  return mesh;
};

export const finishTractor = (scene: THREE.Object3D, shovel: boolean) => {
  const paint = shovel ? gold : 0x56_b7_6c;
  scene.traverse((mesh) => {
    if (!isMesh(mesh)) {
      return;
    }

    const car = new Casting();

    if (mesh.name.startsWith("wheel")) {
      mesh.geometry.computeBoundingBox();
      const bounds = mesh.geometry.boundingBox;

      if (!bounds) {
        return;
      }

      const radius = bounds.max.y * 0.56;
      car.wheel(
        0,
        radius - bounds.max.y,
        -mesh.position.z * 0.2,
        radius,
        bounds.max.x - bounds.min.x,
        mesh.position.x > 0 ? 1 : -1,
        paint,
      );
    } else if (mesh.name === "body") {
      car.shell(paint, [
        [0.025, 0.46, -0.96, 0.84, 0.11],
        [0.58, 0.49, -0.96, 0.86, 0.12],
        [0.76, 0.41, -0.87, 0.78, 0.14],
      ]);
      car.shell(glass, [
        [0.58, 0.458, -0.91, 0.05, 0.137],
        [1.36, 0.395, -0.86, -0.078, 0.097],
      ]);
      car.shell(cream, [
        [1.321, 0.481, -0.935, 0.078, 0.15],
        [1.402, 0.475, -0.916, 0.069, 0.154],
        [1.456, 0.395, -0.865, 0.026, 0.112],
      ]);

      for (const sign of sides) {
        car.bar(paint, 0.441 * sign, 0.996, -0.469, 0.056, 0.682, 0.068);
      }

      car.bar(rubber, 0.256, 1.05, 0.304, 0.077, 0.681, 0.076);
      car.bar(rubber, 0.256, 1.37, 0.304, 0.12, 0.14, 0.118);
      car.lamps(0.837, 1, 0.29, 0.576);
      car.lamps(-0.931, -1, 0.31, 0.56);
    } else if (mesh.name === "shovel") {
      car.shell(paint, [
        [-0.65, 0.65, 0.04, 0.607, 0.075],
        [-0.55, 0.655, 0.01, 0.581, 0.052],
      ]);
      car.bar(paint, 0, -0.35, 0.08, 1.27, 0.579, 0.126);

      for (const sign of sides) {
        car.bar(rubber, sign * 0.335, -0.159, -0.035, 0.078, 0.177, 0.33);
        car.bar(paint, sign * 0.605, -0.419, 0.279, 0.076, 0.331, 0.462);
      }
    } else {
      return;
    }

    mesh.geometry = car.geometry();

    if (!mesh.name.startsWith("wheel")) {
      mesh.geometry.scale(1, 1, 0.8).translate(0, 0, -mesh.position.z * 0.2);
    }

    mesh.material = enamel;
  });
};
