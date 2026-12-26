import type { Fighter } from "./sim.ts";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const { sin, cos, PI } = Math;
const V = T.Vector3;

const cloth = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.56,
  side: T.DoubleSide,
});

const black = 0x13_13_24;
const navy = 0x21_23_40;
const gold = 0xef_ad_51;
const white = 0xf7_ef_eb;
const skin = 0xe5_aa_95;
const cache = new Map<string, T.BufferGeometry>();

const sculpt = () => {
  const parts: T.BufferGeometry[] = [];

  const add = (
    geometry: T.BufferGeometry,
    c: number,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.rotateX(rx);
    g.rotateZ(rz);
    g.rotateY(ry);
    g.translate(x, y, z);
    const col = new T.Color(c);
    const { count } = g.getAttribute("position");
    const data = new Float32Array(3 * count);

    for (let j = 0; j < count; j += 1) {
      col.toArray(data, 3 * j);
    }

    g.setAttribute("color", new T.BufferAttribute(data, 3));
    g.deleteAttribute("uv");
    parts.push(g);
  };

  const oval = (
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rot = 0,
  ) => {
    add(new T.SphereGeometry(1, 12, 8).scale(w, h, d), c, x, y, z, 0, 0, rot);
  };

  const band = (c: number, y: number, h: number, top: number, base: number, depth = 1) => {
    add(new T.CylinderGeometry(top, base, h, 16).scale(1, 1, depth), c, 0, y, 0);
  };

  const curve = (c: number, width: number, ...points: [number, number, number][]) => {
    add(
      new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new V(...p))), 10, width, 5),
      c,
    );
  };

  return { tools: { add, oval, band, curve }, parts };
};

const section = (
  name: string,
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  build: (tools: ReturnType<typeof sculpt>["tools"]) => void,
) => {
  const group = new T.Group();
  group.position.set(x, y, z);
  parent.add(group);
  let geometry = cache.get(name);

  if (!geometry) {
    const { tools, parts } = sculpt();
    build(tools);
    geometry = mergeGeometries(parts);
    cache.set(name, geometry);
  }

  group.add(new T.Mesh(geometry, cloth));

  return group;
};

export const palette = [
  0x38_ea_ff, 0xff_68_38, 0xbb_84_ff, 0xff_c7_40, 0x56_f4_9f, 0xff_5e_a6, 0x60_8f_ff, 0xeb_ff_76,
];

export const fighter = (
  scene: T.Scene,
  color: number,
  glow: (c: number, size: number, parent: T.Object3D) => T.Sprite,
) => {
  const root = new T.Group();
  scene.add(root);

  const hip = section("hips", root, 0, 1.01, 0, ({ oval, band }) => {
    oval(black, 0, 0, 0, 0.178, 0.147, 0.132);
    band(gold, 0.09, 0.028, 0.171, 0.179, 0.79);
    band(navy, 0.05, 0.071, 0.176, 0.18, 0.78);
  });

  const body = section("coat", hip, 0, 0.06, 0, ({ band, oval, curve, add }) => {
    band(black, 0.11, 0.24, 0.164, 0.148, 0.76);
    band(white, 0.34, 0.32, 0.236, 0.167, 0.69);
    band(gold, 0.19, 0.022, 0.172, 0.172, 0.72);
    band(white, 0.52, 0.082, 0.113, 0.236, 0.7);
    band(navy, 0.595, 0.106, 0.127, 0.113);
    band(gold, 0.64, 0.014, 0.13, 0.13);

    for (const d of [-1, 1]) {
      curve(
        gold,
        0.008,
        [0, 0.55, -0.102],
        [0.16 * d, 0.49, -0.12],
        [0.113 * d, 0.37, -0.119],
        [0, 0.176, -0.127],
      );
      curve(gold, 0.009, [0, 0.47, -0.17], [0.14 * d, 0.435, -0.132], [0.205 * d, 0.486, -0.079]);
      curve(navy, 0.008, [0, 0.2, -0.124], [0.084 * d, 0.3, -0.125], [0, 0.49, -0.165]);
      curve(gold, 0.008, [0, 0.17, 0.13], [0.14 * d, 0.38, 0.108], [0, 0.57, 0.126]);
      oval(gold, 0.092 * d, 0.065, -0.108, 0.02, 0.02, 0.015);
    }

    add(new T.OctahedronGeometry(1).scale(0.066, 0.116, 0.043), gold, 0, 0.44, -0.155);
  });

  const gem = new T.Mesh(
    new T.OctahedronGeometry(1).scale(0.04, 0.076, 0.026),
    new T.MeshBasicMaterial({ color }),
  );

  gem.position.set(0, 0.44, -0.182);
  body.add(gem);
  glow(color, 0.3, gem);

  const head = section("head", body, 0, 0.746, 0, ({ oval, add }) => {
    oval(skin, 0, 0.002, 0.008, 0.129, 0.161, 0.13);
    oval(skin, 0, -0.046, 0.124, 0.015, 0.023, 0.019);

    for (const d of [-1, 1]) {
      oval(black, 0.052 * d, -0.014, 0.127, 0.033, 0.008, 0.006, d * 0.14);
      oval(0x4d_d9_fa, 0.05 * d, -0.018, 0.129, 0.011, 0.007, 0.005);
      oval(skin, 0.127 * d, -0.017, 0, 0.023, 0.045, 0.02);
    }

    oval(0x8f_52_4a, 0, -0.087, 0.115, 0.028, 0.003, 0.003);
    oval(0xb8_ba_da, 0, 0.056, -0.025, 0.164, 0.162, 0.166);

    for (const [layer, tint] of [0x91_96_bb, 0xc6_cb_e2, 0xee_ea_f7].entries()) {
      for (let j = 0; j < 17; j += 1) {
        const angle = (j * 2 * PI) / 17 + layer * 0.31;
        const front = cos(angle);
        const tip = -0.132 + layer * 0.066 + 0.048 * sin(15 * j) + 0.134 * Math.max(0, front);
        const g = new T.CylinderGeometry(0.003, 0.04, 0.2, 6, 5, true);
        const pos = g.getAttribute("position");

        for (let k = 0; k < pos.count; k += 1) {
          const t = pos.getY(k) * 5 + 0.5;
          const theta = angle + 0.65 * t + 0.22 * sin(j * 23 + layer) * t * t;
          const rad = 0.04 + 0.15 * sin(t * 1.97) + pos.getX(k) * 0.8;
          const h = 0.216 - t * t * (0.216 - tip) + 0.015 * sin(j + t * 4);
          pos.setXYZ(
            k,
            rad * sin(theta) + pos.getZ(k) * cos(theta),
            h,
            rad * cos(theta) - pos.getZ(k) * sin(theta) - 0.033,
          );
        }

        g.computeVertexNormals();
        add(g, tint);
      }
    }
  });

  const limbs = [-1, 1].map((d) => {
    const thigh = section("thigh", hip, 0.104 * d, -0.014, 0, ({ band, oval }) => {
      band(navy, -0.225, 0.436, 0.109, 0.068);
      oval(black, 0, -0.44, 0, 0.072, 0.076, 0.073);
      band(gold, -0.376, 0.014, 0.083, 0.082);
    });

    const shin = section("boots", thigh, 0, -0.448, 0, ({ band, oval }) => {
      band(black, -0.196, 0.422, 0.08, 0.05);
      band(navy, -0.12, 0.178, 0.086, 0.073);
      band(gold, -0.037, 0.025, 0.089, 0.086);
      band(gold, -0.36, 0.022, 0.062, 0.062);
      oval(black, 0, -0.438, 0.049, 0.074, 0.062, 0.141);
      oval(gold, 0, -0.442, 0.165, 0.055, 0.028, 0.026);
    });

    const arm = section("sleeve", body, 0.228 * d, 0.461, 0, ({ band, oval }) => {
      oval(white, 0, 0, 0, 0.108, 0.117, 0.111);
      band(white, -0.142, 0.29, 0.103, 0.078);
      band(gold, -0.095, 0.016, 0.105, 0.105);
      band(navy, -0.27, 0.062, 0.089, 0.087);
      band(gold, -0.235, 0.012, 0.091, 0.091);
      oval(gold, 0, 0.072, 0, 0.119, 0.036, 0.119);
    });

    const fore = section("gauntlet", arm, 0, -0.306, 0, ({ band, oval }) => {
      oval(navy, 0, 0, 0, 0.075, 0.072, 0.073);
      band(white, -0.097, 0.188, 0.081, 0.063);
      band(gold, -0.182, 0.026, 0.079, 0.078);
      band(black, -0.25, 0.129, 0.063, 0.049);
      band(gold, -0.282, 0.015, 0.057, 0.059);
      oval(black, 0, -0.344, 0.018, 0.052, 0.08, 0.058);

      for (let j = -2; j <= 2; j += 1) {
        oval(black, j * 0.018, -0.4, 0.036, 0.012, 0.05 - 0.004 * Math.abs(j), 0.016);
      }
    });

    const tail = section("tail", hip, d * 0.133, 0.025, -0.082, ({ add }) => {
      for (const k of [0, 1]) {
        const g = new T.PlaneGeometry(0.172, 0.83, 5, 8);
        const p = g.getAttribute("position");

        for (let j = 0; j < p.count; j += 1) {
          const v = 0.5 - p.getY(j) / 0.83;
          const u = p.getX(j);
          p.setXYZ(
            j,
            u * (1 + v * 0.33) * (k ? 0.83 : 1),
            -0.83 * v + Math.abs(u) * v - 0.005 * k,
            -0.16 * v - 0.055 * sin(v * 4) - 0.02 * cos(28 * u) - 0.007 * k,
          );
        }

        g.computeVertexNormals();
        add(g, k ? white : gold);
      }
    });

    const cuff = new T.Mesh(
      new T.CylinderGeometry(0.105, 0.094, 0.07, 14),
      new T.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.3,
      }),
    );

    arm.add(cuff);
    cuff.position.y = -0.183;
    const orb = glow(color, 0.5, fore);
    orb.position.set(0, -0.39, 0.05);

    return { d, thigh, shin, arm, fore, tail, orb };
  });

  const scarf = new T.Mesh(
    new T.CylinderGeometry(0.133, 0.155, 0.095, 18),
    new T.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.19,
    }),
  );

  body.add(scarf);
  scarf.position.y = 0.573;
  let action = "";
  let life = 0;
  let duration = 0;
  let walk = 0;

  return {
    root,
    play: (k: string, time: number) => {
      action = k;
      life = time;
      duration = time;
    },
    draw(a: Fighter, dt: number, t: number) {
      root.position.set(a.x, 0, a.z);
      root.rotation.y = Math.atan2(a.fx, a.fz);
      life = Math.max(0, life - dt);

      const strength =
        life > 0
          ? T.MathUtils.smoothstep(duration - life, 0, 0.085) *
            T.MathUtils.smoothstep(life, 0, duration * 0.65)
          : 0;

      const speed = Math.min(1, Math.hypot(a.dx, a.dz) / 5.6);
      const dash = a.dash > 0;
      const cast = ["flare", "storm", "nova"].includes(action) ? strength : 0;
      walk += dt * (4 + speed * 9);
      const lean = (a.dx * a.fz - a.dz * a.fx) / 6;
      hip.position.y =
        0.983 - 0.08 * cast + Math.abs(sin(walk)) * 0.051 * speed + 0.008 * sin(t * 3);
      hip.rotation.y = 0.24 * cos(walk) * speed;
      body.rotation.set(
        0.058 + 0.23 * speed + (dash ? 0.42 : 0) - (action === "hit" ? strength * 0.41 : 0),
        -0.26 * cos(walk) * speed + 0.6 * cast,
        -0.16 * lean,
      );
      head.rotation.y = -body.rotation.y * 0.75;

      for (const { d, thigh, shin, arm, fore, tail, orb } of limbs) {
        const stride = d * sin(walk) * speed;
        thigh.rotation.set(
          -0.24 - 0.68 * stride - 0.23 * cast,
          0.14 * d,
          0.21 * d + lean * 0.22 * stride,
        );
        shin.rotation.x = 0.42 + 0.24 * cast + Math.max(0, -stride) * 0.88;
        const reach = d < 0 || action !== "flare" ? cast : 0;
        arm.rotation.set(
          -0.07 + 0.64 * stride - reach * (action === "storm" ? 2.68 : 1.5),
          d * 0.13,
          d * (0.36 + 0.09 * sin(t * 3) + reach * (action === "nova" ? 1 : 0.08)),
        );
        fore.rotation.x = -0.48 - 0.55 * speed + 0.36 * reach;
        tail.rotation.set(
          0.07 + speed * 0.59 + 0.08 * sin(t * 5 + d) + 0.12 * stride,
          d * 0.08,
          d * (0.32 + 0.14 * speed),
        );
        orb.scale.setScalar(0.3 + 0.13 * sin(t * 4) + reach * 0.94);
      }
    },
  };
};
