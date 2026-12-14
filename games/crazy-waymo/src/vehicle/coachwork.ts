import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

import { addInkHulls } from "./ink-hull.ts";
import { applyLacquer } from "./lacquer.ts";
import { applySunRim, RIM_HERO } from "./sun-rim.ts";

type Section = readonly [y: number, halfWidth: number, rear: number, nose: number, corner: number];

export const BODY_LENGTH_SCALE = 0.775;
export const VISUAL_WHEEL_RADIUS = 0.166;
const arch = VISUAL_WHEEL_RADIUS + 0.045;

const shell = (sections: readonly Section[], axles?: readonly number[]) => {
  const vertices: number[] = [];
  const indices: number[] = [];
  const arc = 4;
  const sideSteps = axles ? 28 : 1;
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
              const d = Math.abs((depth - axle) * BODY_LENGTH_SCALE);

              if (d < arch) {
                bottom = Math.max(bottom, VISUAL_WHEEL_RADIUS + Math.sqrt(arch ** 2 - d ** 2));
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

const rubber = 0x1c_20_29;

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
  color: 0x19_33_49,
  transparent: true,
  opacity: 0.535,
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

const silver = 0xca_d3_dc;

const wheelGeometry = (hub: number) => {
  const parts = new Parts();

  const profile = [
    [0, -0.093],
    [0.85, -0.093],
    [1, -0.065],
    [1, 0.06],
    [0.94, 0.089],
    [0.8, 0.1],
    [0, 0.1],
  ];

  const points = profile.map(([r = 0, x]) => new THREE.Vector2(r * VISUAL_WHEEL_RADIUS, x));
  parts.add(new THREE.LatheGeometry(points, 20).rotateZ(-Math.PI / 2), rubber, 0, 0, 0);
  parts.add(new THREE.CircleGeometry(0.107, 20).rotateY(Math.PI / 2), hub, 0.102, 0, 0);
  parts.add(new THREE.CircleGeometry(0.009, 6).rotateY(Math.PI / 2), rubber, 0.106, 0.095, 0);
  parts.add(new THREE.CircleGeometry(0.082, 20).rotateY(Math.PI / 2), graphite, 0.104, 0, 0);
  parts.add(new THREE.SphereGeometry(1, 12, 5).scale(0.024, 0.068, 0.068), silver, 0.107, 0, 0);

  return parts.geometry();
};

const gold = 0xe6_b9_68;
const wheel = wheelGeometry(0x98_aa_b6);
const goldWheel = wheelGeometry(gold);

const sensorDeck = (trim: Parts, lit: Parts, roof: number) => {
  const drum = (r: number, h: number, y: number, color: number, parts = trim) => {
    parts.add(new THREE.CylinderGeometry(r, r, h, 18, 1, true), color, 0, roof + y, 0.04);
  };

  trim.box(0xe9_f0_f4, 0, roof + 0.04, 0.04, 0.64, 0.11, 0.52, 0.05);
  drum(0.228, 0.16, 0.155, graphite);
  drum(0.233, 0.036, 0.186, 0x30_c8_ff, lit);
  drum(0.235, 0.039, 0.24, 0xee_f6_ff);
  trim.add(
    new THREE.SphereGeometry(0.232, 16, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1),
    0xf6_f8_ff,
    0,
    roof + 0.257,
    0.04,
  );

  for (const sign of [-1, 1]) {
    trim.box(graphite, 0.44 * sign, roof - 0.005, -0.51, 0.14, 0.105, 0.16);
    lit.box(0x4e_bc_fa, 0.44 * sign, roof, -0.596, 0.073, 0.042, 0.012);
  }
};

const luggageRack = (trim: Parts, roof: number) => {
  const leather = 0x78_3d_28;
  const strap = 0xff_e6_b3;
  const z = -0.085;
  const base = roof + 0.125;
  trim.box(0xd5_76_36, 0, base + 0.092, z, 0.856, 0.184, 0.583, 0.049);
  trim.box(0xed_8c_98, 0.036, base + 0.268, z, 0.684, 0.17, 0.496, 0.049);

  for (const side of [-1, 1]) {
    const x = 0.214 * side;
    trim.box(silver, 0, base - 0.019, z + side * 0.204, 1.008, 0.038, 0.045);
    trim.box(0xb2_96_78, side * 0.457, base + 0.012, z, 0.041, 0.058, 0.69);
    trim.box(strap, x, base + 0.356, z, 0.043, 0.014, 0.502);
    trim.box(leather, 0, base + 0.094, z + side * 0.294, 0.784, 0.021, 0.014);

    for (const end of [-1, 1]) {
      trim.box(graphite, side * 0.411, roof + 0.062, z + end * 0.204, 0.068, 0.078, 0.068);
      trim.add(
        new THREE.BoxGeometry(0.042, 0.365, 0.013).rotateX(-end * 0.196),
        strap,
        x,
        base + 0.175,
        z + end * 0.281,
      );
      trim.box(gold, x, base + 0.103, z + end * 0.302, 0.067, 0.048, 0.023);
    }
  }

  trim.box(leather, 0.036, base + 0.26, z - 0.257, 0.162, 0.035, 0.035);
};

const roofEquipment = (trim: Parts, lit: Parts, id: string, roof: number) => {
  if (id === "waymo") {
    sensorDeck(trim, lit, roof);
  } else if (id === "lyft") {
    luggageRack(trim, roof);
  }
};

const styles = {
  waymo: [0xf5_f8_ff, 0x18_b2_c6, 1.4, -1.1, 0.83, -0.85, 0.48, 0.79],
  cruise: [0xfc_f9_f4, 0xff_52_23, 1.53, -1.26, 1.26, -1.026, 1.026, 0.87],
  zoox: [0x33_40_49, 0x40_dc_c4, 1.46, -1.25, 1.25, -0.986, 0.986, 0.89],
  lyft: [0xff_f7_f8, 0xff_39_a9, 1.346, -0.963, 0.795, -0.665, 0.427, 0.76],
  uber: [0x19_20_2c, silver, 1.29, -1.02, 0.79, -0.718, 0.411, 0.79],
  cybercab: [gold, graphite, 1.091, -1.106, 0.928, -0.59, 0.318, 0.85],
} as const;

const doorSeam = (trim: Parts, side: number, paint: number) => {
  const tint = new THREE.Color(paint).multiplyScalar(0.46).getHex();

  const line = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0.644 * side, 0.753, -0.12),
      new THREE.Vector3(0.659 * side, 0.679, -0.12),
      new THREE.Vector3(0.676 * side, 0.594, -0.12),
      new THREE.Vector3(0.686 * side, 0.51, -0.12),
      new THREE.Vector3(0.674 * side, 0.286, -0.12),
      new THREE.Vector3(0.672 * side, 0.25, -0.082),
      new THREE.Vector3(0.672 * side, 0.25, 0.38),
    ],
    false,
    "catmullrom",
    0.25,
  );

  trim.add(new THREE.TubeGeometry(line, 12, 0.005, 3, false), tint, 0, 0, 0);
};

const canopy = (belt: Section, crown: Section) => {
  const ring = (t: number) => {
    const bulge = 4 * t * (1 - t);
    const at = (axis: 0 | 1 | 2 | 3 | 4) => THREE.MathUtils.lerp(belt[axis], crown[axis], t);

    return [
      at(0),
      at(1) + 0.037 * bulge,
      at(2) - 0.092 * bulge,
      at(3) + 0.092 * bulge,
      at(4),
    ] as const;
  };

  return { belt, crown, panes: [belt, ring(1 / 3), ring(2 / 3), crown] };
};

const cabinTrim = (
  trim: Parts,
  lit: Parts,
  s: number,
  shuttle: boolean,
  paint: number,
  accent: number,
  { belt, crown, panes }: ReturnType<typeof canopy>,
) => {
  const [beltY, , back, front] = belt;
  const [roof, , rearRoof, nose] = crown;

  for (const end of [-1, 1]) {
    const points = panes.map(
      ([y, w, rear, frontEdge, r]) =>
        new THREE.Vector3((w - r * 0.31) * s, y, end < 0 ? rear + r * 0.31 : frontEdge - r * 0.31),
    );

    trim.add(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 4, 0.055, 7),
      paint,
      0,
      0,
      0,
    );
  }

  const h = roof - beltY;
  trim.box(
    graphite,
    0.641 * s,
    beltY + 0.009,
    (front + back) / 2,
    0.021,
    0.022,
    front - back - 0.252,
  );
  trim.box(
    graphite,
    0.558 * s,
    roof - 0.034,
    (nose + rearRoof) / 2,
    0.02,
    0.024,
    nose - rearRoof - 0.245,
  );
  const edge = s > 0 ? front : back;
  const topEdge = s > 0 ? nose : rearRoof;
  trim.box(graphite, 0, beltY + 0.009, edge, 1.151, 0.024, 0.025);
  trim.box(graphite, 0, roof - 0.033, topEdge + ((edge - topEdge) * 0.033) / h, 0.956, 0.022, 0.02);

  for (const z of shuttle ? [-0.54, 0, 0.54] : [-0.12]) {
    const points = panes.map(([y, w]) => new THREE.Vector3(w * s, y, z));
    trim.add(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 4, 0.038, 5),
      paint,
      0,
      0,
      0,
    );
  }

  if (shuttle) {
    trim.box(graphite, s * 0.681, 0.429, 0, 0.025, 0.372, 1.065);
    trim.box(accent, s * 0.697, 0.44, 0, 0.015, 0.31, 0.025);

    for (const z of [-0.746, 0.746]) {
      trim.add(
        new THREE.CylinderGeometry(0.073, 0.089, 0.16, 12),
        graphite,
        0.426 * s,
        roof + 0.056,
        z,
      );
      lit.add(
        new THREE.CylinderGeometry(0.076, 0.076, 0.024, 12),
        accent,
        0.426 * s,
        roof + 0.111,
        z,
      );
    }
  } else {
    doorSeam(trim, s, paint);
    trim.box(silver, s * 0.667, 0.82, 0.463, 0.202, 0.033, 0.038);
    trim.box(paint, s * 0.746, 0.86, 0.463, 0.16, 0.118, 0.152, 0.048);
    trim.box(graphite, s * 0.746, 0.86, 0.385, 0.126, 0.076, 0.018);

    for (const z of [-0.53, 0.02]) {
      trim.box(silver, s * 0.67, 0.668, z, 0.021, 0.032, 0.136);
    }
  }

  if (shuttle) {
    trim.box(accent, 0.692 * s, 0.449, 0.425, 0.023, 0.275, 0.189);
    trim.box(accent, 0.692 * s, 0.449, -0.425, 0.023, 0.275, 0.189);

    for (const z of [-0.13, 0.13]) {
      trim.box(accent, 0.64 * s, 0.826, z, 0.033, 0.141, 0.025);
    }
  }
};

export const lampHeight = (id: string) => (id === "cruise" || id === "zoox" ? 0.479 : 0.58);

const fitWheels = (
  root: THREE.Group,
  trim: Parts,
  s: number,
  axles: number[],
  coupe: boolean,
  paint: number,
) => {
  for (const z of axles) {
    const flare = coupe ? 0.034 : 0.066;
    trim.add(
      new THREE.TorusGeometry(VISUAL_WHEEL_RADIUS + flare + 0.009, flare, 5, 16, Math.PI + 0.28)
        .rotateZ(-0.14)
        .rotateY(Math.PI / 2)
        .scale(1, 1, 1 / BODY_LENGTH_SCALE),
      paint,
      0.658 * s,
      VISUAL_WHEEL_RADIUS,
      z,
    );
    const tire = new THREE.Mesh(coupe ? goldWheel : wheel, wheelMat);
    tire.name = `wheel-${z > 0 ? "front" : "back"}${s < 0 ? "-right" : "-left"}`;
    tire.position.set(s * 0.598, VISUAL_WHEEL_RADIUS, z * BODY_LENGTH_SCALE);
    tire.scale.x = s;
    tire.rotation.order = "YXZ";
    tire.castShadow = true;
    root.add(tire);
  }
};

const cabin = (trim: Parts, s: number, shuttle: boolean, roof: number, beltY: number) => {
  const leather = 0xff_be_79;
  const height = roof - beltY;
  const seatZ = shuttle ? 0.72 : -0.052;

  for (const z of [seatZ, shuttle ? -0.72 : -0.425]) {
    const lean = shuttle && z > 0 ? 0.134 : -0.134;
    trim.add(
      new RoundedBoxGeometry(0.406, height * 0.69, 0.172, 1, 0.086).rotateX(lean),
      leather,
      0.268 * s,
      beltY + height * 0.14,
      z,
    );
    trim.box(
      0xff_cd_94,
      0.268 * s,
      beltY + height * 0.585,
      z + height * 0.4 * lean,
      0.238,
      0.14,
      0.123,
      0.06,
    );
  }
};

const fullBar = new Set(["cybercab", "uber", "zoox"]);

const lampHousing = (trim: Parts, id: string, s: number, lampY: number) => {
  if (fullBar.has(id) || (s > 0 && id === "cruise")) {
    trim.box(graphite, 0, lampY, 1.275 * s, 1.11, 0.144, 0.074, 0.034);
  }
};

const headlights = (trim: Parts, lit: Parts, id: string, s: number, y: number, accent: number) => {
  if (id === "cruise" || id === "zoox" || id === "uber") {
    lit.box(0xff_f6_e0, s * 0.397, y, 1.319, 0.244, 0.087, 0.022, 0.011);
    lit.box(accent, s * 0.529, y, 1.32, 0.028, 0.069, 0.017);

    return;
  }

  const x = s * 0.427;
  trim.add(
    new THREE.CylinderGeometry(0.113, 0.119, 0.077, 16).rotateX(Math.PI / 2),
    silver,
    x,
    y,
    1.288,
  );
  trim.add(new THREE.CircleGeometry(0.097, 16), graphite, x, y, 1.328);
  lit.oval(0xff_f1_d4, x, y, 1.331, 0.078, 0.078, 0.032);
  lit.oval(0xff_b9_59, s * 0.514, 0.413, 1.295, 0.035, 0.035, 0.022);
};

const mustache = (trim: Parts) => {
  for (const side of [-1, 1]) {
    const lobe = new THREE.SphereGeometry(1, 10, 6).rotateZ(Math.PI / 2);
    const vertices = lobe.getAttribute("position");

    for (let i = 0; i < vertices.count; i += 1) {
      const t = (vertices.getX(i) + 1) * 0.5;
      const curl = 0.043 * Math.cos(Math.PI * 1.55 * t) + 0.071 * t ** 5;
      const fullness = 1.35 - t;
      vertices.setXYZ(
        i,
        side * (0.454 * t - 0.015),
        curl + vertices.getY(i) * 0.109 * fullness,
        vertices.getZ(i) * 0.079 * fullness,
      );
    }

    if (side < 0) {
      lobe.scale(1, 1, -1);
    }

    lobe.computeVertexNormals();
    trim.add(lobe, 0xff_2d_b8, 0, 0.426, 1.345);
  }
};

const grille = (trim: Parts, accent: number, shuttle: boolean, id: string) => {
  if (id === "lyft") {
    mustache(trim);

    return;
  }

  if (shuttle) {
    trim.box(accent, 0, 0.41, 1.3, 0.53, 0.133, 0.039);

    return;
  }

  trim.box(graphite, 0, 0.402, 1.296, 0.762, 0.167, 0.055, 0.027);

  for (const dy of [-0.046, 0, 0.046]) {
    trim.box(silver, 0, 0.402 + dy, 1.325, 0.689, 0.013, 0.014);
  }

  for (const x of [-0.265, -0.134, 0, 0.134, 0.265]) {
    trim.box(graphite, x, 0.402, 1.333, 0.014, 0.137, 0.011);
  }
};

const rearLights = (trim: Parts, tail: Parts, id: string, s: number, y: number) => {
  const white = 0xff_ff_ff;

  if (id === "waymo") {
    trim.box(graphite, s * 0.408, y, -1.291, 0.337, 0.135, 0.065, 0.032);
    tail.box(white, s * 0.413, y, -1.33, 0.285, 0.053, 0.019);
    tail.box(white, s * 0.53, y - 0.049, -1.33, 0.051, 0.081, 0.019);
  } else if (id === "cruise") {
    trim.box(graphite, s * 0.431, y, -1.295, 0.15, 0.239, 0.063, 0.03);
    tail.box(white, s * 0.431, y, -1.331, 0.088, 0.196, 0.023, 0.011);
  } else if (id === "lyft") {
    trim.oval(graphite, s * 0.4, y, -1.295, 0.153, 0.088, 0.04);
    tail.oval(white, s * 0.4, y, -1.317, 0.129, 0.061, 0.032);
  } else if (id === "uber") {
    for (const dy of [-0.031, 0.031]) {
      tail.box(white, s * 0.393, y + dy, -1.319, 0.286, 0.03, 0.023);
    }
  } else if (id === "zoox") {
    tail.box(white, s * 0.393, y, -1.319, 0.216, 0.084, 0.023, 0.011);
  }
};

const smokedGlass = glassMat.clone();

smokedGlass.transparent = false;

smokedGlass.opacity = 1;

smokedGlass.color.set(0x10_1a_28);

smokedGlass.onBeforeCompile = glassMat.onBeforeCompile.bind(glassMat);

smokedGlass.customProgramCacheKey = glassMat.customProgramCacheKey.bind(glassMat);

const lowerBody = (belt: Section, axles: readonly number[], flat: boolean) => {
  const [beltY] = belt;
  const shoulder: Section = [beltY - 0.061, 0.667, -1.277, 1.257, 0.258];

  const hood: Section[] = flat
    ? [shoulder]
    : [
        [0.594, 0.678, -1.287, 1.276, 0.285],
        [0.679, 0.656, -1.253, 1.187, 0.334],
        [0.736, 0.643, -1.163, 1.042, 0.32],
      ];

  return shell(
    [[0.158, 0.663, -1.262, 1.262, 0.15], [0.51, 0.683, -1.3, 1.3, 0.245], ...hood, belt],
    axles,
  );
};

const buildTemplate = (id: string) => {
  const [paint, accent, roof, back, front, rearRoof, nose, span] =
    Object.entries(styles).find(([key]) => key === id)?.[1] ?? styles.waymo;

  const shuttle = id === "zoox" || id === "cruise";
  const coupe = id === "cybercab";
  const root = new THREE.Group();

  const coat = new THREE.MeshPhysicalMaterial({
    color: paint,
    clearcoat: 1,
    clearcoatRoughness: 0.21,
    roughness: 0.32,
    metalness: coupe ? 0.42 : 0.08,
  });

  applyLacquer(coat, RIM_HERO);
  const axles = [-span, span];
  const beltY = shuttle ? 0.61 : 0.76;
  const belt: Section = [beltY, 0.64, back, front, 0.208];
  const crown: Section = [roof, 0.554, rearRoof, nose, 0.222];

  const lower = lowerBody(belt, axles, shuttle || coupe);

  const lip: Section = coupe ? crown : [roof - 0.052, 0.57, rearRoof - 0.047, nose + 0.047, 0.235];

  const cap = shell([
    lip,
    [roof + 0.025, 0.518, rearRoof + 0.032, nose - 0.032, 0.244],
    [roof + 0.083, 0.332, rearRoof + 0.197, nose - 0.197, 0.17],
  ]);

  const body = new THREE.Mesh(coupe ? lower : mergeGeometries([lower, cap]), coat);
  body.name = "coachwork";
  body.castShadow = true;
  body.receiveShadow = true;
  const greenhouse = canopy(belt, crown);
  const windows = shell(greenhouse.panes);

  if (coupe) {
    cap.scale(1, 0.38, 1).translate(0, 0.62 * roof, 0);
  }

  const glass = new THREE.Mesh(
    coupe ? mergeGeometries([windows, cap]) : windows,
    coupe ? smokedGlass : glassMat,
  );

  glass.castShadow = true;
  const trim = new Parts();
  const lit = new Parts();
  const tail = new Parts();
  trim.box(graphite, 0, 0.237, 0, 1.09, 0.212, 2.47, 0.05);

  for (const s of [-1, 1]) {
    trim.box(graphite, 0, 0.235, 1.216 * s, 1.321, 0.13, 0.204, 0.061);
    trim.box(silver, 0, 0.249, 1.301 * s, 1.195, 0.059, 0.074, 0.029);
    trim.box(paint, s * 0.66, 0.192, 0, 0.056, 0.09, 2 * span - 0.55);
    trim.box(accent, s * 0.688, 0.246, 0, 0.014, 0.035, 2 * span - 0.56);
    fitWheels(root, trim, s, axles, coupe, paint);
    const lampY = lampHeight(id);

    lampHousing(trim, id, s, lampY);

    if (!coupe) {
      cabinTrim(trim, lit, s, shuttle, paint, accent, greenhouse);
      cabin(trim, s, shuttle, roof, beltY);

      headlights(trim, lit, id, s, lampY, accent);
      rearLights(trim, tail, id, s, lampY);
    }
  }

  if (coupe) {
    lit.box(0xff_f9_e9, 0, 0.58, 1.318, 1.044, 0.037, 0.015);
    tail.box(0xff_ff_ff, 0, 0.58, -1.318, 1.044, 0.037, 0.015);
  } else {
    grille(trim, accent, shuttle, id);
    tail.box(0xff_ff_ff, 0, roof + 0.017, rearRoof - 0.007, 0.41, 0.026, 0.026);
  }

  trim.box(graphite, 0, 0.395, -1.301, 0.36, 0.142, 0.03, 0.013);
  trim.box(0xff_ef_c4, 0, 0.395, -1.319, 0.31, 0.097, 0.011);

  if (!coupe) {
    trim.box(graphite, 0, beltY + 0.003, 0, 1.235, 0.045, (front - back) * 0.86);

    for (const side of [-1, 1]) {
      trim.add(
        new THREE.BoxGeometry(0.379, 0.012, 0.012)
          .rotateZ(0.094)
          .rotateX(-Math.atan2(front - nose, roof - beltY)),
        graphite,
        0.224 * side,
        beltY + 0.043,
        front - (0.043 * (front - nose)) / (roof - beltY) + 0.01,
      );
    }
  }

  if (id === "zoox") {
    for (const side of [-1, 1]) {
      lit.box(accent, side * 0.49, 0.49, -1.32, 0.038, 0.126, 0.013);
    }
  }

  roofEquipment(trim, lit, id, roof);

  const brightwork = new THREE.Mesh(trim.geometry(), trimMat);
  brightwork.castShadow = true;
  const brakes = new THREE.Mesh(tail.geometry(), running);
  brakes.name = rearName;
  const sprung = new THREE.Group();
  sprung.name = "sprung-body";

  for (const panel of [body, glass, brightwork, new THREE.Mesh(lit.geometry(), lights), brakes]) {
    panel.geometry.scale(1, 1, BODY_LENGTH_SCALE);
    sprung.add(panel);
  }

  root.add(sprung);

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
