import { streetLighting } from "./street-lighting.ts";
import type { Group } from "three";
import { MeshStandardMaterial, Vector3 } from "three";

type Finish = string | MeshStandardMaterial;

interface Level {
  box: (
    mat: Finish,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    options?: { cast: boolean },
  ) => void;
  col: (
    x: number,
    y: number,
    z: number,
    x1: number,
    y1: number,
    z1: number,
    surface?: string,
  ) => void;
  rod: (mat: Finish, from: number[], to: number[], radius: number) => void;
  label: (
    text: string,
    h: number,
    x: number,
    y: number,
    z: number,
    face: string,
    options: { color: string; font: string; distress: number },
  ) => void;
  place: (prop: string, x: number, z: number, yaw: number, options: { seed: number }) => void;
  updaters: ((dt: number) => void)[];
  streetLamps: Vector3[];
  dynRoot: Group;
  G: {
    camera: { position: Vector3 };
    quality: { name: string };
    fx?: { smoke?: (point: Vector3, options: Record<string, number>) => void };
  };
}

const pane = (color: number, emissive: number) =>
  new MeshStandardMaterial({
    color,
    emissive,
    roughness: 0.24,
    metalness: 0.35,
  });

const hasBalcony = (floor: number, end: boolean, id: number) =>
  floor > 0 && !end && (id + floor) % 3 === 1;

const blinds = (
  draw: (u: number, y: number, span: number) => void,
  u: number,
  y: number,
  span: number,
) => {
  for (let slat = 0; slat < 5; slat += 1) {
    draw(u, y + 0.78 - slat * 0.105, span);
  }
};

export const district = (level: Level) => {
  const { box, col, label, place, rod } = level;

  const lighting = streetLighting(
    level.dynRoot,
    level.G.camera.position,
    level.G.quality.name === "low",
  );

  level.updaters.push(lighting.update);
  const glass = pane(0x26_37_41, 0x11_21_2b);
  const warm = pane(0xb7_97_76, 0xff_ac_58);
  const strip = pane(0xde_dd_d1, 0xff_e7_b6);

  const bulb = pane(0xff_dd_ad, 0xff_c4_83);
  bulb.emissiveIntensity = 7;
  strip.emissive.setHex(0xbd_e5_ff);
  strip.emissiveIntensity = 2.8;
  warm.emissiveIntensity = 1.9;

  const shops = [
    "MERCADO",
    "HOTEL",
    "CENTRAL",
    "CLINIC",
    "METRO",
    "CAFE",
    "CINEMA",
    "POST",
    "ARCADE",
  ];

  const colors = ["paint_red", "paint_teal", "paint_blue", "paint_green"];
  const walls = ["brick", "concrete", "concrete_painted", "concrete_dirty"];

  const solid = (
    mat: Finish,
    x: number,
    z: number,
    w: number,
    d: number,
    height: number,
    cap = 0,
  ) => {
    const body = height - cap;
    box(mat, w, body, d, x, body / 2, z);
    col(x - w / 2, 0, z - d / 2, x + w / 2, height, z + d / 2);
  };

  const shopName = (id: number) => shops[id % shops.length] ?? "CAFE";

  const building = (x: number, z: number, w: number, d: number, floors: number, id: number) => {
    const height = floors * 3.2;
    const accent = colors[id % 4] ?? "paint_red";
    solid(walls[id % 4] ?? "brick", x, z, w, d, height, 0.16);
    box("steel_dark", w + 0.15, 0.16, d + 0.15, x, height - 0.08, z);

    for (const side of [-1, 1]) {
      for (const end of [false, true]) {
        const width = end ? d : w;
        const edge = (end ? w : d) / 2;

        const detail = (
          mat: Finish,
          u: number,
          y: number,
          a: number,
          b: number,
          depth: number,
          offset = 0,
        ) => {
          const v = side * (edge + depth / 2 + offset);
          box(mat, end ? depth : a, b, end ? a : depth, x + (end ? v : u), y, z + (end ? u : v), {
            cast: false,
          });
        };

        const bays = Math.max(1, Math.floor(width / 2.4));

        for (let floor = 0; floor < floors; floor += 1) {
          const y = floor * 3.2 + 1.42;
          const balcony = hasBalcony(floor, end, id);

          for (let i = 0; i < bays; i += 1) {
            const u = width * ((i + 0.5) / bays - 0.5);
            const lit = (i * 7 + floor * 3 + id + side + (end ? 3 : 0)) % 9 === 0;
            const span = (width / bays) * (floor > 0 ? 0.57 : 0.83);
            detail("steel_dark", u, y, span + 0.14, 1.94, 0.045);
            detail(lit ? warm : glass, u, y, span, 1.8, 0.025, 0.046);
            detail("steel_dark", u, y, 0.065, 1.82, 0.04, 0.073);

            if (!balcony) {
              detail("concrete", u, y - 0.98, span + 0.24, 0.1, 0.18);
            }

            if (lit) {
              detail("steel_dark", u, y + 0.36, span, 0.07, 0.04, 0.09);
              blinds(
                (cx, cy, widthOfSlat) => {
                  detail("steel_worn", cx, cy, widthOfSlat - 0.04, 0.045, 0.035, 0.14);
                },
                u,
                y,
                span,
              );
            }
          }

          if (balcony) {
            detail("concrete_dirty", 0, y - 1, width - 0.32, 0.14, 0.55);
            detail("steel_dark", 0, y - 0.21, width - 0.32, 0.06, 0.06, 0.48);

            for (let u = -width / 2 + 0.2; u < width / 2; u += 0.65) {
              detail("steel_dark", u, y - 0.6, 0.03, 0.8, 0.03, 0.5);
            }
          }
        }

        if (!end) {
          detail(accent, 0, 2.755, width, 0.72, 0.2);
          detail("steel_dark", 0, 2.34, width + 0.05, 0.11, 0.34);
          detail(strip, 0, 2.273, width - 0.35, 0.048, 0.105, 0.19);
          detail("steel_galv", width * 0.5 - 0.14, 1.12, 0.1, 2.24, 0.17);
          detail("steel_dark", width * 0.5 - 0.14, 0.31, 0.15, 0.46, 0.2);
          detail("steel_dark", 0, 3.14, width, 0.08, 0.28);
          label(
            shopName(id),
            Math.min(0.43, w * 0.09),
            x,
            2.76,
            z + side * (edge + 0.225),
            side > 0 ? "z+" : "z-",
            { color: "white", font: "sans", distress: 0.09 },
          );
          detail("steel_dark", -w * 0.31, 1.15, 1.2, 2.3, 0.125);
          detail(glass, -w * 0.31, 1.38, 0.95, 1.55, 0.04, 0.13);
          detail("steel_galv", -w * 0.31 + 0.31, 1, 0.04, 0.35, 0.06, 0.175);
        }
      }
    }

    if (floors > 1) {
      box("steel_worn", w * 0.46, 1.16, d * 0.51, x, height + 0.58, z);
      box("steel_dark", w * 0.49, 0.12, d * 0.54, x, height + 1.2, z);
      rod("steel_galv", [x, height, z], [x, height + 4, z], 0.035);
      box(warm, 0.12, 0.16, 0.12, x, height + 4, z);
    }
  };

  building(-16.4, 20.9, 12, 4, 4, 6);
  building(0.8, 21.35, 11.9, 4.8, 2, 7);
  building(13.53, 21.35, 6, 4.8, 5, 1);
  building(-17.35, 11.16, 13.3, 4.7, 3, 0);
  building(-19.45, -5.12, 6, 2.36, 3, 4);
  building(3.7, -5.12, 6, 2.36, 2, 5);
  building(-16.4, 2.08, 12, 2.36, 1, 8);

  for (const side of [-1, 1]) {
    const z = side < 0 ? -4 : 13;

    for (const [index, x] of [-99, -76, -53].entries()) {
      const id = index + (side > 0 ? 3 : 0);
      building(x - 4.6, z, 7, 5, 1, id);
      building(x + 4.6, z, 7, 5, 1, id + 3);

      for (const sign of [-1, 1]) {
        const cx = x + sign * 5;
        const cz = z - side * 3.45;
        solid("concrete_dirty", cx, cz, 3.6, 1.86, 1.52, 0.11);
        box("paint_yellow", 3.63, 0.11, 1.89, cx, 1.465, cz);

        for (const offset of [-1.45, 1.45]) {
          box("steel_dark", 0.14, 1.4, 1.9, cx + offset, 0.7, cz);
        }
      }

      building(x + side * 3, side < 0 ? -13 : 22, 10, 6, 3 + ((id * 3) % 4), id + 1);
      place("dumpster", x - side * 5, side < 0 ? -12 : 21, 0, { seed: id + 71 });
      const post = x + 9;
      const curb = z - side * 2;
      rod("steel_dark", [post, 0, curb], [post, 5.6, curb], 0.085);
      col(post - 0.09, 0, curb - 0.09, post + 0.09, 5.6, curb + 0.09);
      rod("steel_dark", [post, 5.55, curb], [post, 5.85, curb - side * 2.6], 0.06);
      box("steel_dark", 0.44, 0.15, 1.24, post, 5.82, curb - side * 2.45);
      box(bulb, 0.36, 0.05, 1.12, post, 5.72, curb - side * 2.45);
      lighting.add(post, 5.43, curb - side * 2.45, true);
      level.streetLamps.push(new Vector3(post, 5.68, curb - side * 2.45));

      for (const sign of [-1, 1]) {
        lighting.add(x + sign * 4.6 - 2.42, 2.1, z - side * 3.64, false);
      }

      for (let wire = 0; wire < 2; wire += 1) {
        const end = x + side * 3;
        const farZ = side < 0 ? -10 : 19;

        const point = (t: number) => [
          post + (end - post) * t,
          5.25 + 1.7 * t - (0.84 + wire * 0.43) * 4 * t * (1 - t),
          curb + (farZ - curb) * t,
        ];

        for (let part = 0; part < 10; part += 1) {
          rod("rubber", point(part / 10), point((part + 1) / 10), 0.016);
        }
      }

      box("paint_green", 0.08, 0.51, 2.12, post, 3.74, curb - side * 0.95);

      for (const facing of [-1, 1]) {
        label(
          side > 0 ? "QUAY RD" : "OLD TOWN",
          0.235,
          post + facing * 0.06,
          3.74,
          curb - side * 0.95,
          facing > 0 ? "x+" : "x-",
          { color: "white", font: "sans", distress: 0.1 },
        );
      }

      const unit = x + side * 6;
      const back = z + side * 1.45;
      box("steel_worn", 2.2, 1, 1.2, unit, 3.7, back);
      col(unit - 1.1, 3.2, back - 0.6, unit + 1.1, 4.2, back + 0.6, "metal");

      for (let i = 0; i < 7; i += 1) {
        box("steel_dark", 1.94, 0.045, 1.23, unit, 3.42 + i * 0.09, back);
      }

      box("steel_dark", 2.26, 0.09, 1.26, unit, 4.17, back);

      if (side < 0) {
        building(x - 2, -23, 14, 5, 2 + index, id + 4);
      }

      for (const offset of [-4.6, 4.6]) {
        box("concrete", 7.8, 0.09, 6, x + offset, 0.035, z);
        box("paint_white", 7.8, 0.02, 0.13, x + offset, 0.013, z - side * 5);
      }
    }
  }

  paintRoad(box);

  const barriers: [number, number][] = [
    [-101, 6],
    [-91, 3],
    [-79, 5],
    [-68, 2],
    [-57, 6],
    [-47, 3],
  ];

  for (const [x, z] of barriers) {
    solid("concrete_dirty", x, z, 0.65, 3, 1.04);
    box("hazard_stripes", 0.68, 0.22, 3.02, x, 0.88, z);
    place("traffic_cone", x + 0.7, z + 1.6, 0, { seed: -x });
  }

  place("sandbags", -73, 6.3, 1.57, { seed: 75 });
  place("generator", -93, 6.7, 1.57, { seed: 82 });
  place("crate_stack", -52, 2.3, 0, { seed: 73 });
  place("floodlight_stand", -107, 5, 0, { seed: 89 });

  streetDetails(level);
  const plumes = [new Vector3(-82, 10, -32), new Vector3(-49, 8, 32), new Vector3(-6, 9, 33)];
  let elapsed = 0;
  level.updaters.push((dt) => {
    elapsed += dt;

    if (elapsed < 0.38) {
      return;
    }

    elapsed = 0;

    for (const point of plumes) {
      level.G.fx?.smoke?.(point, {
        size: 4,
        life: 6,
        rise: 2.4,
        count: 1,
        color: 0x3b_39_38,
        alpha: 0.44,
      });
    }
  });
};

const streetDetails = (level: Level) => {
  const { place, box } = level;

  for (const x of [-100, -77, -54]) {
    place("jerry_can", x, 8.15, 0.28, { seed: -x });
    place("traffic_cone", x - 0.64, 8, -0.3, { seed: 1 - x });
    place("traffic_cone", x + 0.48, 8.42, 0.12, { seed: 2 - x });
  }

  for (const x of [-58, -81, -94]) {
    place("traffic_cone", x - 0.26, 2.15, 0, { seed: 3 - x });
    place("jerry_can", x + 0.21, 2.33, -0.3, { seed: 5 - x });
  }

  for (const point of [
    new Vector3(-60, 0.05, 8.55),
    new Vector3(-83, 0.05, 1.24),
    new Vector3(-46, 0.05, 8.55),
    new Vector3(-29, 0.05, 2.12),
  ]) {
    box("steel_dark", 1.23, 0.035, 0.57, point.x, 0.017, point.z);

    for (let i = -6; i <= 6; i += 1) {
      box("steel_galv", 0.035, 0.03, 0.54, point.x + i * 0.09, 0.037, point.z);
    }

    let time = 0;
    let next = 0;
    level.updaters.push((dt) => {
      time += dt;

      if (time < next || level.G.camera.position.distanceToSquared(point) > 34 * 34) {
        return;
      }

      next = time + 0.125;
      const pressure = 0.5 + 0.5 * Math.sin(time * 1.5 + point.x);
      level.G.fx?.smoke?.(point, {
        size: 0.7 + pressure * 0.7,
        life: 1.7,
        rise: 0.48 + pressure * 0.5,
        count: 1,
        color: 0xba_c8_d2,
        alpha: 0.09 + pressure * 0.12,
      });
    });
  }
};

const paintRoad = (box: Level["box"]) => {
  const crossings = [-87.5, -64.5, -41.5];

  for (const x of crossings) {
    for (let j = 0; j < 10; j += 1) {
      box("paint_white", 3, 0.012, 0.42, x, 0.01, 0.6 + j * 0.86);
    }

    for (let j = 0; j < 6; j += 1) {
      box("paint_white", 0.1, 0.012, 2, x, 0.01, -27 + j * 4);
    }
  }

  for (let x = -106; x < -39; x += 5) {
    if (crossings.some((center) => Math.abs(center - x) < 2.7)) {
      continue;
    }

    box("paint_yellow", 2.4, 0.012, 0.1, x, 0.01, 4.5);
  }
};
