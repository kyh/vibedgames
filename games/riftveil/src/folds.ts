import * as T from "three";

type Row = [number, number, number, number?];

const { cos, sin, PI, abs, max } = Math;
const ridge = (x: number) => max(0, 1 - abs(x));

export const tailored = (rows: Row[], part: "sleeve" | "coat" | "bell" | "wrap", hand = 1) => {
  const wrap = part === "wrap";
  const columns = wrap ? 64 : 40;
  const steps = part === "coat" ? 3 : 6;
  const count = (rows.length - 1) * steps;
  const mesh = new T.PlaneGeometry(1, 1, columns, count);
  mesh.name = "fabric";
  const pos = mesh.getAttribute("position");
  const shadows = [];

  const seam = new T.CatmullRomCurve3(
    rows.map(([y, w, d]) => new T.Vector3(w, y, d)),
    false,
    "catmullrom",
    0.34,
  );

  for (let i = 0; i <= count; i += 1) {
    const v = i / count;
    const p = seam.getPoint(v);

    for (let j = 0; j <= columns; j += 1) {
      const a = (hand * j * 2 * PI) / columns;
      const pinch = sin(PI * v);
      const slope = sin(a + 0.37);
      const bias = cos(a * 2 + v * 4);
      const pull = sin(4 * a - 2 * v);
      const along = part === "bell" ? 0.085 : 0.032;
      const broad = along * pinch * (pull + 0.43 * cos(a * 7 + v * 4));
      const bend = part === "coat" ? 0.124 : 0.065;
      const t = v + bend * slope + 0.032 * bias;
      const first = ridge((t - 0.42) / 0.085) * (0.6 + 0.4 * cos(a - 0.34));
      const second = ridge((v - 0.67 - 0.095 * slope) / 0.09) * (0.68 + 0.32 * cos(2 * a + 1));
      const third = ridge((t - 0.78) / 0.056) * (0.5 - 0.5 * sin(a));
      const crease = ridge((v - 0.61 - 0.201 * slope) / 0.073) * (0.5 + 0.5 * cos(a));
      const pleat = first + second + third + (part === "sleeve" ? crease : 0);
      const dip = { wrap: 0.11, coat: 0.073, bell: 0.17, sleeve: 0.165 }[part];
      let radius = 1 + broad + pinch * (0.041 - pleat * dip);
      let y = p.y + pinch * (wrap ? 0.016 * slope + 0.006 * bias : 0.024 * slope + 0.009 * bias);
      let tone = 1 - 0.59 * pleat * pinch - 0.08 * pinch * (1 - pull);

      if (part === "bell") {
        const flute = cos(7 * a + v * 0.9);
        y += v ** 3 * (0.017 * flute + 0.016 * slope);
        radius += 0.124 * v * flute;
        tone *= 0.83 + 0.17 * flute;

        if (v > 0.9) {
          tone = 1.8;
        }
      }

      if (wrap) {
        const overlap = ridge((v - 0.53 + 0.31 * slope) / 0.128);
        const tuck = ridge((v - 0.71 - 0.22 * slope) / 0.07) * max(0, cos(2 * a + 0.7));
        const depth = overlap + 0.6 * tuck;
        y = p.y + 0.012 * sin(2 * a) - 0.018 * cos(a) + 0.018 * slope * pinch;
        radius = 1 + 0.045 * pull * pinch - 0.115 * depth * pinch;
        tone =
          (0.88 - 0.53 * depth * pinch + 0.08 * bias) *
          (0.55 + 0.45 * T.MathUtils.smoothstep(v, 0, 0.28));
      }

      pos.setXYZ(i * (columns + 1) + j, p.x * radius * sin(a) * hand, y, p.z * radius * cos(a));
      tone = max(0.12, tone);
      shadows.push(tone, tone, tone);
    }
  }

  mesh.setAttribute("color", new T.Float32BufferAttribute(shadows, 3));
  mesh.computeVertexNormals();

  return mesh;
};
