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
  const arc = 5;
  const sideSteps = 32;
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

              if (d < 0.346) {
                bottom = Math.max(bottom, 0.3 + Math.sqrt(0.346 ** 2 - d ** 2));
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
const silver = 0xbb_ca_d5;
const rubber = 0x13_15_1e;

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

const wheelMat = new THREE.MeshStandardMaterial({
  metalness: 0.16,
  roughness: 0.56,
  vertexColors: true,
});

const glassMat = new THREE.MeshStandardMaterial({
  color: 0x1a_39_51,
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

const wheelGeometry = () => {
  const parts = new Parts();

  const disc = (r: number, w: number, hex: number, x: number) => {
    parts.add(new THREE.CylinderGeometry(r, r, w, 24).rotateZ(Math.PI / 2), hex, x, 0, 0);
  };

  disc(0.295, 0.235, rubber, 0);
  disc(0.21, 0.015, silver, 0.119);
  disc(0.185, 0.014, graphite, 0.129);

  for (let i = 0; i < 6; i += 1) {
    const angle = (i * Math.PI) / 3;
    parts.add(
      new THREE.BoxGeometry(0.016, 0.147, 0.044).rotateX(angle + 0.22),
      silver,
      0.14,
      0.111 * Math.cos(angle),
      0.111 * Math.sin(angle),
    );
  }

  disc(0.059, 0.026, graphite, 0.143);
  disc(0.032, 0.012, 0x60_c9_d6, 0.16);

  return parts.geometry();
};

const wheel = wheelGeometry();

const sensorDeck = (trim: Parts, lit: Parts) => {
  const drum = (r: number, h: number, y: number, color: number, parts = trim) => {
    parts.add(new THREE.CylinderGeometry(r, r, h, 24), color, 0, y, 0.04);
  };

  trim.box(0xe9_f0_f4, 0, 1.32, 0.04, 0.64, 0.11, 0.52, 0.05);
  drum(0.228, 0.16, 1.435, graphite);
  drum(0.233, 0.036, 1.466, 0x30_c8_ff, lit);
  drum(0.235, 0.039, 1.52, 0xee_f6_ff);
  trim.add(
    new THREE.SphereGeometry(0.232, 20, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1),
    0xf6_f8_ff,
    0,
    1.537,
    0.04,
  );

  for (const sign of [-1, 1]) {
    trim.box(graphite, 0.44 * sign, 1.275, -0.51, 0.14, 0.105, 0.16, 0.04);
    lit.box(0x4e_bc_fa, 0.44 * sign, 1.28, -0.596, 0.073, 0.042, 0.012);
  }
};

const mountWheels = (root: THREE.Group, s: number, axles: readonly number[]) => {
  for (const z of axles) {
    const tire = new THREE.Mesh(wheel, wheelMat);
    tire.name = `wheel-${z > 0 ? "front" : "back"}${s < 0 ? "-right" : "-left"}`;
    tire.position.set(s * 0.55, 0.3, z);
    tire.scale.x = s;
    tire.rotation.order = "YXZ";
    tire.castShadow = true;
    root.add(tire);
  }
};

const buildTemplate = (id: string) => {
  const suv = id === "waymo";
  const black = id === "uber";
  const paint = black ? 0x24_2d_41 : 0xf4_f7_fc;
  const sedanAccent = black ? silver : 0xff_3d_b4;
  const accent = suv ? 0x14_b4_bc : sedanAccent;
  const axles = suv ? [-0.71, 0.81] : [-0.66, 0.66];
  const roof = suv ? 1.28 : 1.18;
  const back = suv ? -1.19 : -0.97;
  const rearRoof = suv ? -0.865 : -0.51;
  const root = new THREE.Group();

  const coat = new THREE.MeshPhysicalMaterial({
    clearcoat: 1,
    clearcoatRoughness: 0.1,
    color: paint,
    roughness: 0.3,
  });

  applyLacquer(coat, RIM_HERO);
  const belt: Section = [0.805, 0.635, back, 0.745, 0.14];
  const crown: Section = [roof - 0.04, 0.506, rearRoof, 0.33, 0.145];

  const lower = shell(
    [
      [0.21, 0.661, -1.274, 1.294, 0.148],
      [0.667, 0.68, -1.31, 1.32, 0.16],
      [0.74, 0.671, -1.287, 1.292, 0.17],
      [0.797, 0.642, -1.236, 1.162, 0.17],
      belt,
    ],
    axles,
  );

  const cap = shell([
    crown,
    [roof, 0.467, rearRoof + 0.02, 0.29, 0.14],
    [roof + 0.026, 0.31, rearRoof + 0.145, 0.17, 0.12],
  ]);

  const body = new THREE.Mesh(mergeGeometries([lower, cap]), coat);
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);
  body.name = "coachwork";
  const glass = new THREE.Mesh(shell([belt, crown]), glassMat);
  glass.castShadow = true;
  root.add(glass);
  const trim = new Parts();
  const lit = new Parts();
  const tail = new Parts();
  trim.box(graphite, 0, 0.35, 0, 1.02, 0.35, 2.48, 0.04);
  trim.box(graphite, 0, 0.305, -1.266, 1.2, 0.21, 0.107, 0.048);
  trim.box(silver, 0, 0.258, -1.322, 0.86, 0.032, 0.018);
  trim.box(graphite, 0, 0.64, -1.3, 1.17, 0.153, 0.062, 0.026);
  trim.box(graphite, 0, 0.46, -1.306, 0.398, 0.157, 0.033, 0.013);
  trim.box(0xe1_ed_ff, 0, 0.46, -1.325, 0.336, 0.114, 0.012);

  for (let i = -2; i <= 2; i += 1) {
    trim.box(0x27_49_68, i * 0.052, 0.46, -1.334, 0.024, 0.063, 0.01);
  }

  trim.box(graphite, 0, 0.39, 1.299, 1.19, 0.255, 0.096, 0.042);
  trim.box(silver, 0, 0.304, 1.351, 0.9, 0.023, 0.01);

  for (let i = -1; i <= 1; i += 1) {
    trim.box(0x39_49_58, 0, 0.407 + i * 0.037, 1.352, 0.76, 0.014, 0.012);
  }

  trim.box(graphite, 0, 0.66, 1.306, 1.16, 0.139, 0.06, 0.028);
  lit.box(0xa3_ef_ff, 0, 0.67, 1.341, 0.94, 0.022, 0.01);
  tail.box(0xff_ff_ff, 0, 0.65, -1.337, 1.08, 0.034, 0.014);
  trim.box(accent, 0, 0.621, -1.346, 0.115, 0.089, 0.014, 0.007);
  trim.box(paint, 0, roof - 0.015, rearRoof - 0.018, 1.04, 0.058, 0.16, 0.027);
  tail.box(0xff_ff_ff, 0, roof - 0.039, rearRoof - 0.105, 0.45, 0.026, 0.014);

  for (const s of [-1, 1]) {
    const h = roof - 0.845;

    for (const z of [-0.14, 0.25]) {
      trim.add(
        new THREE.BoxGeometry(0.027, Math.hypot(h, 0.129), 0.05).rotateZ(s * Math.atan2(0.129, h)),
        graphite,
        0.57 * s,
        0.805 + h / 2,
        z,
      );
    }

    trim.box(graphite, 0.62 * s, 0.878, 0.416, 0.245, 0.063, 0.079);
    trim.box(paint, 0.74 * s, 0.905, 0.417, 0.17, 0.126, 0.165, 0.043);
    trim.box(graphite, 0.74 * s, 0.906, 0.334, 0.126, 0.078, 0.017);
    trim.box(graphite, s * 0.652, 0.237, 0, 0.069, 0.134, suv ? 0.79 : 0.614);
    trim.box(accent, s * 0.689, 0.269, 0, 0.013, 0.043, suv ? 0.78 : 0.61);

    for (const z of [-0.486, 0.014]) {
      trim.box(graphite, s * 0.678, 0.735, z, 0.019, 0.027, 0.139);
    }

    for (let i = 0; i < 4; i += 1) {
      trim.add(
        new THREE.BoxGeometry(0.013, 0.144, 0.044).rotateX(i % 2 ? 0.45 : -0.45),
        i < 2 && suv ? 0x36_81_e4 : accent,
        s * 0.683,
        0.544,
        -0.168 + i * 0.063,
      );
    }

    lit.box(0xff_ff_fc, 0.444 * s, 0.667, 1.346, 0.255, 0.058, 0.021);
    lit.box(0x9a_f1_ff, 0.555 * s, 0.614, 1.341, 0.032, 0.085, 0.018);
    tail.box(0xff_ff_ff, 0.445 * s, 0.633, -1.34, 0.232, 0.071, 0.022);
    tail.box(0xff_ff_ff, 0.538 * s, 0.572, -1.336, 0.046, 0.092, 0.017);
    mountWheels(root, s, axles);
  }

  if (suv) {
    sensorDeck(trim, lit);
  }

  const brightwork = new THREE.Mesh(trim.geometry(), trimMat);
  brightwork.castShadow = true;
  const brakes = new THREE.Mesh(tail.geometry(), running);
  brakes.name = rearName;
  root.add(brightwork, new THREE.Mesh(lit.geometry(), lights), brakes);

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
