import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

import { addInkHulls } from "./ink-hull.ts";
import { applyLacquer } from "./lacquer.ts";
import { applySunRim, RIM_HERO } from "./sun-rim.ts";

type Section = readonly [y: number, halfWidth: number, rear: number, nose: number, corner: number];

const shell = (sections: readonly Section[], axles?: readonly number[]) => {
  const vertices: number[] = [];
  const indices: number[] = [];
  const arc = 4;
  const sideSteps = axles ? 24 : 1;
  const count = 4 * (arc + 1) + 2 * (sideSteps - 1);

  for (const [layer, [y, w, rear, nose, r]] of sections.entries()) {
    for (let corner = 0; corner < 4; corner += 1) {
      const sign = corner < 2 ? 1 : -1;
      const x = (w - r) * sign;
      const z = corner === 0 || corner === 3 ? nose - r : rear + r;

      for (let i = 0; i <= arc; i += 1) {
        const angle = ((corner + i / arc) * Math.PI) / 2;
        vertices.push(x + r * Math.sin(angle), y, z + r * Math.cos(angle));
      }

      if (corner % 2 === 0) {
        for (let k = 1; k < sideSteps; k += 1) {
          const depth = THREE.MathUtils.lerp(z, rear + nose - z, k / sideSteps);
          let bottom = y;

          if (axles && layer === 0) {
            for (const axle of axles) {
              const d = Math.abs(depth - axle);

              if (d < 0.393) {
                bottom = Math.max(bottom, 0.365 + Math.sqrt(0.393 ** 2 - d ** 2));
              }
            }
          }

          vertices.push(w * sign, bottom, depth);
        }
      }
    }

    if (layer === 0) {
      continue;
    }

    const offset = (layer - 1) * count;

    for (let i = 0; i < count; i += 1) {
      const a = offset + i;
      const b = offset + ((i + 1) % count);
      indices.push(a, b, b + count, a, b + count, a + count);
    }
  }

  const top = count * (sections.length - 1);

  for (let i = 1; i < count - 1; i += 1) {
    indices.push(top, top + i, top + i + 1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  return geometry;
};

const graphite = 0x16_20_30;

const rubber = 0x2b_26_38;

class Parts {
  private readonly pieces: THREE.BufferGeometry[] = [];
  add(geo: THREE.BufferGeometry, hex: number, x: number, y: number, z: number) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute("uv");
    g.translate(x, y, z);
    const tint = new THREE.Color(hex);
    const colors = new Float32Array(g.getAttribute("position").count * 3);

    for (let i = 0; i < colors.length; i += 3) {
      tint.toArray(colors, i);
    }

    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.pieces.push(g);
  }
  oval(hex: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.add(
      new THREE.SphereGeometry(1, w > 0.13 ? 14 : 8, w > 0.13 ? 6 : 4).scale(w, h, d),
      hex,
      x,
      y,
      z,
    );
  }
  box(hex: number, x: number, y: number, z: number, w: number, h: number, d: number, r = 0) {
    this.add(
      r ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d),
      hex,
      x,
      y,
      z,
    );
  }
  geometry() {
    return mergeGeometries(this.pieces);
  }
}

const trimMat = new THREE.MeshStandardMaterial({
  metalness: 0.22,
  roughness: 0.42,
  vertexColors: true,
});

applySunRim(trimMat, RIM_HERO);

const wheelMat = new THREE.MeshStandardMaterial({
  metalness: 0.16,
  roughness: 0.56,
  vertexColors: true,
});

const glassMat = new THREE.MeshStandardMaterial({
  color: 0x24_47_63,
  metalness: 0.24,
  roughness: 0.16,
});

glassMat.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <opaque_fragment>",
    `
#if NUM_DIR_LIGHTS > 0
vec3 skyRay = transformDirectionByInverseViewMatrix(reflect(-normalize(vViewPosition), normal),viewMatrix);
float streak = 1.0 - smoothstep(0.045,0.22,abs(skyRay.y+skyRay.x*0.2-0.41));
outgoingLight += vec3(0.052,0.117,0.18)*directionalLights[0].color*
 (0.42*smoothstep(-0.2,0.7,skyRay.y)+0.42*streak);
#endif
#include <opaque_fragment>`,
  );
};

glassMat.customProgramCacheKey = () => "taxi-glazing";

applySunRim(glassMat, RIM_HERO);

const lights = new THREE.MeshBasicMaterial({ vertexColors: true });
const running = new THREE.MeshBasicMaterial({ color: 0xff_17_25 });
const stopping = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.09, 0.023) });
const rearName = "stop-lamps";

export const setBrakeLamps = (mesh: THREE.Mesh, active: boolean) => {
  mesh.material = active ? stopping : running;
};

const cream = 0xff_f0_cf;
const honey = 0xff_b4_48;
const dark = 0x27_21_39;

const wheelGeometry = () => {
  const pieces = new Parts();

  const profile = [
    [0, -0.15],
    [0.29, -0.15],
    [0.365, -0.068],
    [0.365, 0.07],
    [0.347, 0.124],
    [0.3, 0.15],
    [0, 0.15],
  ];

  const points = profile.map(([r, x]) => new THREE.Vector2(r, x));
  pieces.add(new THREE.LatheGeometry(points, 16).rotateZ(-Math.PI / 2), rubber, 0, 0, 0);
  pieces.add(new THREE.CircleGeometry(0.241, 18).rotateY(Math.PI / 2), cream, 0.163, 0, 0);
  pieces.add(new THREE.CircleGeometry(0.18, 18).rotateY(Math.PI / 2), graphite, 0.167, 0, 0);
  pieces.oval(honey, 0.173, 0, 0, 0.045, 0.115, 0.115);

  for (let i = 0; i < 5; i += 1) {
    const angle = (i * Math.PI * 2) / 5;
    pieces.add(
      new THREE.PlaneGeometry(0.044, 0.072).rotateY(Math.PI / 2).rotateX(angle),
      cream,
      0.175,
      0.147 * Math.cos(angle),
      0.147 * Math.sin(angle),
    );
  }

  return pieces.geometry();
};

const wheel = wheelGeometry();

const styles = {
  waymo: [0x55_d7_c4, 0x10_91_95, 1.39, -0.87, 0.65, 0.76],
  cruise: [0xff_86_45, 0xc2_42_27, 1.33, -0.72, 0.57, 0.74],
  zoox: [0x87_cb_ef, 0x39_79_bc, 1.54, -1.03, 0.97, 0.86],
  lyft: [0xff_93_ad, 0xd7_42_72, 1.27, -0.55, 0.47, 0.73],
  uber: [0x69_64_b0, 0x33_2c_61, 1.31, -0.74, 0.42, 0.79],
  cybercab: [0xff_ca_4b, 0xe8_72_25, 1.19, -0.53, 0.36, 0.81],
} as const;

const topper = (p: Parts, id: string, y: number, paint: number, accent: number) => {
  if (id === "waymo") {
    p.oval(cream, 0, y + 0.015, -0.06, 0.29, 0.114, 0.29);
    p.add(new THREE.CylinderGeometry(0.196, 0.206, 0.12, 18), graphite, 0, y + 0.115, -0.06);
    p.oval(cream, 0, y + 0.17, -0.06, 0.21, 0.073, 0.21);
    p.add(
      new THREE.SphereGeometry(1, 12, 7).scale(0.28, 0.11, 0.15).rotateZ(0.43),
      0xbe_f1_54,
      0.206,
      y + 0.346,
      -0.06,
    );
    p.add(
      new THREE.SphereGeometry(1, 12, 7).scale(0.23, 0.1, 0.13).rotateZ(-0.31),
      0x52_d9_67,
      -0.171,
      y + 0.309,
      -0.06,
    );
  } else if (id === "cruise") {
    p.box(0x8b_43_28, 0, y + 0.1, -0.09, 0.86, 0.26, 0.56, 0.095);
    p.box(0xf3_ad_48, 0, y + 0.17, -0.09, 0.87, 0.17, 0.57, 0.07);

    for (const s of [-1, 1]) {
      p.box(0x6e_3e_38, 0.259 * s, y + 0.145, -0.09, 0.074, 0.246, 0.583, 0.032);
      p.box(honey, 0.259 * s, y + 0.124, -0.387, 0.092, 0.072, 0.023);
    }
  } else if (id === "zoox") {
    p.box(paint, 0, y + 0.015, 0, 1.02, 0.13, 1.16, 0.06);
    p.box(cream, 0, y + 0.086, 0, 0.92, 0.106, 1.1, 0.05);
  } else if (id === "cybercab") {
    for (const s of [-1, 1]) {
      p.box(dark, 0.424 * s, 1.04, -1.07, 0.058, 0.28, 0.1);
      p.box(accent, 0.656 * s, 1.207, -1.09, 0.062, 0.168, 0.35, 0.03);
    }

    p.box(paint, 0, 1.18, -1.09, 1.36, 0.086, 0.303, 0.04);
  } else {
    for (const s of [-1, 1]) {
      const bunny = id === "lyft";
      const h = bunny ? 0.296 : 0.213;

      const ear = (scale: number, color: number, z: number) => {
        const outline = bunny
          ? new THREE.SphereGeometry(1, 12, 8)
          : new THREE.ConeGeometry(1, 2, 12);

        p.add(
          outline
            .scale((bunny ? 0.13 : 0.212) * scale, h * scale, 0.091 * scale)
            .rotateZ(-s * 0.32),
          color,
          s * 0.37,
          y + h * 0.53,
          z,
        );
      };

      ear(1, paint, -0.12);
      ear(0.64, bunny ? 0xff_c9_bd : 0xff_b4_72, -0.073);
    }
  }
};

const buildTemplate = (id: string) => {
  const [paint, accent, roof, rear, nose, span] =
    Object.entries(styles).find(([key]) => key === id)?.[1] ?? styles.waymo;

  const root = new THREE.Group();

  const coat = new THREE.MeshPhysicalMaterial({
    color: paint,
    clearcoat: 1,
    clearcoatRoughness: 0.21,
    roughness: 0.32,
  });

  applyLacquer(coat, RIM_HERO);
  const axles = [-span, span];

  const body = new THREE.Mesh(
    shell(
      [
        [0.28, 0.699, -1.12, 1.13, 0.32],
        [0.77, 0.786, -1.27, 1.28, 0.4],
        [0.839, 0.756, -1.226, 1.226, 0.391],
        [0.897, 0.709, -1.12, 1.083, 0.367],
        [0.918, 0.66, -1.038, 1.008, 0.35],
      ],
      axles,
    ),
    coat,
  );

  body.name = "coachwork";
  body.castShadow = true;

  const glass = new THREE.Mesh(
    shell([
      [0.887, 0.677, Math.min(-1.04, rear - 0.095), Math.max(0.86, nose + 0.105), 0.331],
      [0.967, 0.674, Math.min(-1.01, rear - 0.061), Math.max(0.835, nose + 0.075), 0.338],
      [roof - 0.092, 0.606, rear - 0.038, nose + 0.041, 0.339],
      [roof, 0.551, rear, nose, 0.34],
    ]),
    glassMat,
  );

  const trim = new Parts();
  const lit = new Parts();
  const tail = new Parts();
  trim.add(
    shell([
      [roof - 0.053, 0.599, rear - 0.069, nose + 0.068, 0.324],
      [roof - 0.019, 0.63, rear - 0.106, nose + 0.109, 0.341],
      [roof + 0.043, 0.59, rear - 0.06, nose + 0.056, 0.329],
      [roof + 0.086, 0.471, rear + 0.053, nose - 0.066, 0.263],
      [roof + 0.103, 0.327, rear + 0.17, nose - 0.18, 0.199],
    ]),
    cream,
    0,
    0,
    0,
  );
  trim.box(dark, 0, 0.293, 0, 1.23, 0.16, 1.926);
  trim.box(accent, 0, 0.349, 0, 1.54, 0.16, 0.83, 0.071);
  trim.box(cream, 0, 0.412, 1.178, 1.28, 0.168, 0.269, 0.082);
  trim.box(cream, 0, 0.412, -1.178, 1.28, 0.168, 0.269, 0.082);

  if (id === "lyft") {
    trim.oval(cream, 0, 0.669, -1.298, 0.186, 0.179, 0.165);

    for (const side of [-1, 1]) {
      trim.oval(cream, side * 0.126, 0.647, -1.322, 0.083, 0.098, 0.081);
    }
  } else if (id === "uber") {
    const curl = new THREE.CatmullRomCurve3(
      [
        [0, 0.477, -1.28],
        [-0.04, 0.632, -1.45],
        [0.13, 0.817, -1.44],
        [0.137, 0.935, -1.367],
        [0.04, 0.98, -1.295],
      ].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    );

    trim.add(new THREE.TubeGeometry(curl, 14, 0.067, 8, false), accent, 0, 0, 0);
    trim.oval(honey, 0.04, 0.98, -1.295, 0.082, 0.076, 0.079);
  } else if (id === "zoox") {
    trim.box(cream, 0, 1.192, -1.107, 0.051, 0.58, 0.083);
    trim.add(
      new THREE.CylinderGeometry(0.116, 0.116, 0.937, 16).rotateZ(Math.PI / 2),
      0xff_90_6a,
      0,
      1.653,
      -0.757,
    );

    for (const side of [-1, 1]) {
      trim.add(
        new THREE.CylinderGeometry(0.124, 0.124, 0.073, 16).rotateZ(Math.PI / 2),
        cream,
        side * 0.312,
        1.653,
        -0.757,
      );
      trim.box(cream, side * 0.067, 0.721, -1.265, 0.042, 0.117, 0.048);
    }
  } else if (id === "cruise") {
    trim.box(0x92_44_28, 0, 0.677, -1.307, 0.547, 0.321, 0.166, 0.07);
    trim.box(0xf6_ab_4e, 0, 0.764, -1.366, 0.56, 0.156, 0.069, 0.034);

    for (const side of [-1, 1]) {
      trim.box(0x70_38_26, side * 0.154, 0.679, -1.389, 0.058, 0.31, 0.031);
      trim.box(honey, side * 0.154, 0.708, -1.412, 0.079, 0.065, 0.021);
    }
  } else if (id === "cybercab") {
    trim.box(dark, 0, 0.449, -1.282, 0.671, 0.156, 0.121, 0.046);

    for (const side of [-1, 1]) {
      trim.add(new THREE.TorusGeometry(0.067, 0.019, 6, 12), cream, side * 0.191, 0.447, -1.349);
      trim.box(accent, side * 0.099, 0.669, -1.253, 0.128, 0.29, 0.047);
      trim.box(accent, side * 0.099, roof + 0.18, -0.08, 0.128, 0.012, 0.523);
    }
  } else {
    trim.box(accent, 0, 0.567, -1.257, 0.54, 0.182, 0.081, 0.037);
    trim.box(honey, 0, 0.563, -1.304, 0.388, 0.117, 0.018, 0.009);
    trim.box(cream, 0, 0.794, -1.269, 0.255, 0.045, 0.057, 0.021);
  }

  for (const s of [-1, 1]) {
    for (const z of axles) {
      const tire = new THREE.Mesh(wheel, wheelMat);
      tire.name = `wheel-${z > 0 ? "front" : "back"}${s < 0 ? "-right" : "-left"}`;
      tire.position.set(s * 0.687, 0.365, z);
      tire.scale.x = s;
      tire.rotation.order = "YXZ";
      tire.castShadow = true;
      root.add(tire);
      trim.add(
        new THREE.TorusGeometry(0.399, 0.041, 5, 14, Math.PI).rotateY((s * Math.PI) / 2),
        accent,
        s * 0.757,
        0.365,
        z,
      );
    }

    trim.box(cream, 0.768 * s, 0.465, 0, 0.07, 0.063, 0.784);
    trim.oval(cream, 0.785 * s, 0.742, -0.18, 0.032, 0.04, 0.102);
    trim.oval(accent, 0.714 * s, 0.971, 0.505, 0.106, 0.054, 0.065);
    trim.oval(cream, 0.799 * s, 0.998, 0.493, 0.113, 0.089, 0.126);
    trim.oval(graphite, 0.813 * s, 0.995, 0.423, 0.089, 0.065, 0.069);
    trim.oval(accent, s * 0.436, 0.684, 1.249, 0.178, 0.178, 0.079);
    trim.add(new THREE.TorusGeometry(0.128, 0.036, 5, 18), cream, s * 0.436, 0.684, 1.32);
    lit.add(new THREE.CircleGeometry(0.131, 16), 0xff_ef_d1, s * 0.436, 0.684, 1.339);
    trim.oval(dark, s * 0.427, 0.69, 1.345, 0.076, 0.097, 0.049);
    lit.oval(0xff_ff_ff, s * 0.401, 0.723, 1.387, 0.028, 0.03, 0.012);
    trim.oval(0xff_89_78, s * 0.541, 0.523, 1.265, 0.074, 0.032, 0.027);
    trim.oval(accent, s * 0.465, 0.681, -1.246, 0.171, 0.171, 0.081);
    trim.add(new THREE.TorusGeometry(0.128, 0.028, 5, 18), cream, s * 0.465, 0.681, -1.311);
    tail.oval(0xff_ff_ff, s * 0.465, 0.681, -1.303, 0.132, 0.132, 0.073);
    lit.oval(0xff_ab_72, s * 0.435, 0.722, -1.364, 0.048, 0.032, 0.013);
    trim.oval(honey, s * 0.465, 0.412, -1.307, 0.09, 0.04, 0.015);
    trim.add(
      new THREE.BoxGeometry(0.034, roof - 0.927, 0.067).rotateZ(s * Math.atan2(0.07, roof - 0.99)),
      accent,
      0.644 * s,
      (roof + 0.9) / 2,
      -0.174,
    );
  }

  trim.add(
    new THREE.TorusGeometry(0.117, 0.019, 6, 14, Math.PI * 0.77)
      .rotateZ(Math.PI * 1.115)
      .scale(1, 0.59, 1),
    dark,
    0,
    0.659,
    1.271,
  );
  topper(trim, id, roof + 0.079, paint, accent);
  const brightwork = new THREE.Mesh(trim.geometry(), trimMat);
  brightwork.castShadow = true;
  const brakes = new THREE.Mesh(tail.geometry(), running);
  brakes.name = rearName;
  root.add(body, glass, brightwork, new THREE.Mesh(lit.geometry(), lights), brakes);

  return root;
};

const templates = new Map<string, THREE.Group>();

export const coachwork = (id: string) => {
  let template = templates.get(id);

  if (!template) {
    template = buildTemplate(id);
    templates.set(id, template);
  }

  const clone = template.clone();
  const paint = clone.getObjectByName("coachwork");

  if (paint) {
    addInkHulls(paint, 1.55);
  }

  return clone;
};
