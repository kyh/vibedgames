import * as THREE from "three";

import { TAU, mix, seeded } from "../core/math.ts";
import { uniforms } from "./materials.ts";

const CELL_W = 512;
const CELL_H = 256;
const PAD_U = 4 / (CELL_W * 2);
const RIDGE_WIDE = 4;
const PAD_V = 4 / (CELL_H * 2);

interface Lobe {
  x: number;
  y: number;
  r: number;
}

const sprout = (rand: () => number, lobes: Lobe[], parent: Lobe, depth: number) => {
  const count = depth === 0 ? 4 : 3;

  for (let i = 0; i < count; i += 1) {
    const a = mix(-2.75, -0.4, (i + rand()) / count);
    const r = parent.r * mix(0.34, 0.58, rand()) * (depth === 0 ? 1 : 0.85);
    const reach = parent.r * mix(0.62, 0.86, rand());
    const child = { r, x: parent.x + Math.cos(a) * reach, y: parent.y + Math.sin(a) * reach };
    lobes.push(child);

    if (depth < 1 && r > 10 && rand() < 0.8) {
      sprout(rand, lobes, child, depth + 1);
    }
  }
};

const cumulus = (rand: () => number) => {
  const base = CELL_H * 0.86;
  const lobes: Lobe[] = [];
  const count = 4 + Math.floor(rand() * 3);
  const crown = mix(0.3, 0.7, rand());

  for (let i = 0; i < count; i += 1) {
    const u = i / (count - 1);
    const bell = Math.exp(-(((u - crown) / 0.32) ** 2));
    const r = CELL_H * mix(0.08, 0.25, bell) * mix(0.75, 1.15, rand());
    const x = CELL_W * mix(0.12, 0.88, u) + mix(-18, 18, rand());
    const y = base - r * mix(0.35, 0.6, rand()) - bell * CELL_H * 0.14 * rand();
    const lobe = { r, x, y };
    lobes.push(lobe);
    sprout(rand, lobes, lobe, bell > 0.5 ? 0 : 1);
  }

  for (let i = 0; i < 10; i += 1) {
    const r = CELL_H * mix(0.03, 0.07, rand());
    lobes.push({ r, x: CELL_W * mix(0.06, 0.94, rand()), y: base - r * mix(0.1, 0.5, rand()) });
  }

  return { base, lobes };
};

const SUN = { x: -0.45, y: 1 };

const paintCloud = (
  mask: CanvasRenderingContext2D,
  light: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  rand: () => number,
) => {
  const { base, lobes } = cumulus(rand);
  const silhouette = document.createElement("canvas");
  silhouette.width = CELL_W;
  silhouette.height = CELL_H;
  const sc = silhouette.getContext("2d");
  const depth = document.createElement("canvas");
  depth.width = CELL_W;
  depth.height = CELL_H;
  const dc = depth.getContext("2d");

  if (!sc || !dc) {
    return;
  }

  sc.beginPath();
  sc.rect(0, 0, CELL_W, base);
  sc.clip();
  sc.fillStyle = "#000";

  for (const l of lobes) {
    sc.beginPath();
    sc.arc(l.x, l.y, l.r, 0, TAU);
    sc.fill();
  }

  dc.fillStyle = "rgb(255,0,0)";
  dc.fillRect(0, 0, CELL_W, CELL_H);
  dc.globalAlpha = 0.11;

  for (let k = 1; k <= 12; k += 1) {
    const step = 2.2 * k ** 1.25;
    dc.drawImage(silhouette, -SUN.x * step, SUN.y * step);
  }

  dc.globalAlpha = 1;
  dc.globalCompositeOperation = "destination-in";
  dc.drawImage(silhouette, 0, 0);
  dc.globalCompositeOperation = "source-over";
  const belly = dc.createLinearGradient(0, base - CELL_H * 0.3, 0, base);
  belly.addColorStop(0, "rgba(40,0,0,0)");
  belly.addColorStop(1, "rgba(40,0,0,0.75)");
  dc.globalCompositeOperation = "source-atop";
  dc.fillStyle = belly;
  dc.fillRect(0, 0, CELL_W, base);
  dc.globalCompositeOperation = "source-over";

  mask.save();
  light.save();
  mask.translate(ox, oy);
  light.translate(ox, oy);
  light.fillStyle = "rgb(90,0,0)";
  light.fillRect(0, 0, CELL_W, CELL_H);
  light.filter = "blur(2.5px)";
  light.drawImage(depth, 0, 0);
  mask.filter = "blur(1.5px)";
  mask.drawImage(silhouette, 0, 0);
  mask.restore();
  light.restore();
};

type Pt = readonly [number, number];

const jag = (from: Pt, to: Pt, rough: number, rand: () => number, depth = 5) => {
  let line: Pt[] = [from, to];

  for (let d = 0; d < depth; d += 1) {
    const next: Pt[] = [];

    for (let i = 0; i < line.length - 1; i += 1) {
      const p = line[i] ?? from;
      const q = line[i + 1] ?? to;
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      next.push(p, [
        (p[0] + q[0]) / 2 + mix(-0.3, 0.3, rand()) * len * rough,
        (p[1] + q[1]) / 2 + mix(-0.5, 0.5, rand()) * len * rough,
      ]);
    }

    next.push(to);
    line = next;
  }

  return line.slice(0, -1);
};

interface Peak {
  outline: Pt[];
  lit: Pt[];
  gullies: Pt[][];
  h: number;
}

const peak = (x: number, h: number, rand: () => number) => {
  const left: Pt = [x - h * mix(1.3, 2.4, rand()), CELL_H];
  const right: Pt = [x + h * mix(1.1, 2, rand()), CELL_H];
  const apex: Pt = [x, CELL_H - h];
  const up = jag(left, apex, 0.16, rand);
  const down = jag(apex, right, 0.16, rand);
  const foot: Pt = [x + (right[0] - x) * mix(0.05, 0.35, rand()), CELL_H];
  const spur = jag(apex, foot, 0.12, rand, 4);
  const gullies: Pt[][] = [];

  for (let i = 0; i < 3; i += 1) {
    const at = up[Math.floor(mix(0.35, 0.85, rand()) * up.length)] ?? apex;
    const end: Pt = [at[0] + mix(-0.1, 0.25, rand()) * h, CELL_H];
    gullies.push(jag(at, end, 0.1, rand, 3));
  }

  return {
    gullies,
    h,
    lit: [...up, ...spur, foot],
    outline: [...up, ...down, right],
  } satisfies Peak;
};

const trace = (ctx: CanvasRenderingContext2D, pts: readonly Pt[], dx: number) => {
  ctx.beginPath();

  for (const [i, [px, py]] of pts.entries()) {
    if (i === 0) {
      ctx.moveTo(px + dx, py);
    } else {
      ctx.lineTo(px + dx, py);
    }
  }
};

const paintRidge = (
  mask: CanvasRenderingContext2D,
  light: CanvasRenderingContext2D,
  oy: number,
  rand: () => number,
  tall: number,
) => {
  const w = CELL_W * 2 * RIDGE_WIDE;
  const peaks: Peak[] = [];

  for (let x = 0; x < w; x += mix(40, 130, rand())) {
    const kind = rand();
    const swell = 0.5 + 0.5 * Math.sin((x / w) * TAU * 4 + rand());
    const h = CELL_H * tall * swell * (kind < 0.25 ? mix(0.7, 1, rand()) : mix(0.22, 0.6, rand()));
    peaks.push(peak(x, Math.max(h, 8), rand));
  }

  peaks.sort((m, n) => n.h - m.h);
  mask.save();
  light.save();
  mask.translate(0, oy);
  light.translate(0, oy);
  mask.fillStyle = "#fff";
  light.lineCap = "round";

  for (const m of peaks) {
    for (const dx of [-w, 0, w]) {
      trace(mask, m.outline, dx);
      mask.fill();
      trace(light, m.outline, dx);
      light.fillStyle = "rgb(92,0,0)";
      light.fill();
      trace(light, m.lit, dx);
      light.fillStyle = "rgb(214,0,0)";
      light.fill();
      light.strokeStyle = "rgb(140,0,0)";
      light.lineWidth = Math.max(1.5, m.h * 0.025);

      for (const g of m.gullies) {
        trace(light, g, dx);
        light.stroke();
      }
    }
  }

  mask.restore();
  light.restore();
};

const sheet = (wide: number) => {
  const c = document.createElement("canvas");
  c.width = CELL_W * 2 * wide;
  c.height = CELL_H * 2;

  return c;
};

const atlas = (
  paint: (mask: CanvasRenderingContext2D, light: CanvasRenderingContext2D) => void,
  wide = 1,
) => {
  const maskCanvas = sheet(wide);
  const lightCanvas = sheet(wide);
  const mask = maskCanvas.getContext("2d");
  const light = lightCanvas.getContext("2d");

  if (!mask || !light) {
    return new THREE.Texture();
  }

  paint(mask, light);
  const a = mask.getImageData(0, 0, maskCanvas.width, maskCanvas.height).data;
  const v = light.getImageData(0, 0, lightCanvas.width, lightCanvas.height).data;
  const out = new Uint8Array(a.length / 2);

  for (let i = 0; i < out.length; i += 2) {
    out[i] = v[i * 2] ?? 0;
    out[i + 1] = a[i * 2 + 3] ?? 0;
  }

  const tex = new THREE.DataTexture(out, maskCanvas.width, maskCanvas.height, THREE.RGFormat);
  tex.flipY = true;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;

  return tex;
};

const fragment = `
  uniform sampler2D map;
  uniform vec4 wx;
  uniform float ridge;
  varying vec2 vUv;
  varying float vFar;
  void main() {
    vec2 s = texture2D(map, vUv).rg;
    if (s.g < .02) discard;
    float value = s.r;
    vec3 dayFar = vec3(.64, .72, .84), duskFar = vec3(1., .56, .44), nightFar = vec3(.2, .42, .57), stormFar = vec3(.34, .39, .39);
    vec3 dayNear = vec3(.38, .45, .63), duskNear = vec3(.45, .25, .5), nightNear = vec3(.07, .12, .27), stormNear = vec3(.15, .18, .19);
    vec3 far = mix(mix(mix(dayFar, duskFar, wx.x), nightFar, wx.y), stormFar, wx.z);
    vec3 near = mix(mix(mix(dayNear, duskNear, wx.x), nightNear, wx.y), stormNear, wx.z);
    vec3 c;
    if (ridge > .5) {
      vec3 body = mix(near, far, vFar);
      c = mix(body * .82, mix(body, far, .45), smoothstep(.3, .7, value));
    } else {
      vec3 shade = mix(vec3(.6, .62, .8), vec3(.4, .29, .47), wx.x);
      vec3 mid = mix(vec3(.93, .91, .94), vec3(.9, .55, .5), wx.x);
      vec3 lit = mix(vec3(1., 1., .97), vec3(1., .83, .6), wx.x);
      shade = mix(shade, vec3(.06, .1, .24), wx.y);
      mid = mix(mid, vec3(.2, .3, .5), wx.y);
      lit = mix(lit, vec3(.5, .74, .9), wx.y);
      shade = mix(shade, vec3(.11, .13, .15), wx.z);
      mid = mix(mid, vec3(.33, .38, .38), wx.z);
      lit = mix(lit, vec3(.74, .78, .76), wx.z);
      c = mix(shade, mid, smoothstep(.2, .55, value));
      c = mix(c, lit, smoothstep(.6, .92, value));
      c = mix(c, far, vFar * .55);
      c += .25 * wx.w * vec3(.69, .81, 1.);
    }
    gl_FragColor = vec4(c, s.g);
  }
`;

const vertex = `
  varying vec2 vUv;
  varying float vFar;
  attribute vec4 cell;
  attribute float far;
  void main() {
    vUv = cell.xy + uv * cell.zw;
    vFar = far;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

interface Card {
  az: number;
  alt: number;
  width: number;
  height: number;
  cell: readonly [number, number, number, number];
  far: number;
  dist: number;
}

const cards = (
  parent: THREE.Object3D,
  list: Card[],
  map: THREE.Texture,
  ridge: boolean,
  order: number,
) => {
  const geometries: THREE.BufferGeometry[] = [];

  for (const c of list) {
    const g = new THREE.PlaneGeometry(c.width, c.height);
    g.translate(0, c.height / 2, 0);
    const look = new THREE.Object3D();
    look.position.set(Math.sin(c.az) * c.dist, Math.tan(c.alt) * c.dist, -Math.cos(c.az) * c.dist);
    look.lookAt(0, look.position.y, 0);
    look.updateMatrix();
    g.applyMatrix4(look.matrix);
    const n = g.getAttribute("position").count;
    g.setAttribute(
      "cell",
      new THREE.Float32BufferAttribute(Array.from({ length: n }, () => c.cell).flat(), 4),
    );
    g.setAttribute(
      "far",
      new THREE.Float32BufferAttribute(
        Array.from({ length: n }, () => c.far),
        1,
      ),
    );
    geometries.push(g);
  }

  const merged = new THREE.BufferGeometry();
  const attrs = ["position", "uv", "cell", "far"] as const;
  let indexOffset = 0;
  const index: number[] = [];

  for (const g of geometries) {
    for (const i of g.getIndex()?.array ?? []) {
      index.push(i + indexOffset);
    }

    indexOffset += g.getAttribute("position").count;
  }

  for (const name of attrs) {
    const first = geometries[0]?.getAttribute(name);
    const size = first?.itemSize ?? 1;
    const data = geometries.flatMap((g) => [...g.getAttribute(name).array]);
    merged.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
  }

  merged.setIndex(index);

  const mesh = new THREE.Mesh(
    merged,
    new THREE.ShaderMaterial({
      depthWrite: false,
      fragmentShader: fragment,
      transparent: true,
      uniforms: { map: { value: map }, ridge: { value: ridge ? 1 : 0 }, wx: uniforms.climate },
      vertexShader: vertex,
    }),
  );

  mesh.renderOrder = order;
  mesh.frustumCulled = false;
  parent.add(mesh);
};

/** Painted backdrop that rides with the sky: two hazed mountain rings and a ring of sculpted cumulus. */
export const buildBackdrop = (parent: THREE.Object3D) => {
  const rand = seeded(9127);

  const clouds = atlas((mask, light) => {
    for (let i = 0; i < 4; i += 1) {
      paintCloud(mask, light, (i % 2) * CELL_W, Math.floor(i / 2) * CELL_H, rand);
    }
  });

  const ridges = atlas((mask, light) => {
    paintRidge(mask, light, 0, rand, 0.9);
    paintRidge(mask, light, CELL_H, rand, 0.6);
  }, RIDGE_WIDE);

  const mountainCards: Card[] = [];

  for (const [row, dist, far, height] of [
    [0, 3500, 0.75, 360],
    [1, 3300, 0.42, 230],
  ] as const) {
    const segments = 7;
    const offset = rand();

    for (let i = 0; i < segments; i += 1) {
      const az = ((i + offset) * TAU) / segments;
      const width = 2 * dist * Math.tan(Math.PI / segments) + 2;
      mountainCards.push({
        alt: -0.07,
        az,
        cell: [i / segments, (1 - row) * 0.5 + PAD_V, 1 / segments, 0.5 - 2 * PAD_V],
        dist,
        far,
        height,
        width,
      });
    }
  }

  const cloudCards: Card[] = [];

  for (let i = 0; i < 34; i += 1) {
    const az = ((i + mix(-0.3, 0.3, rand())) * TAU) / 34;
    const width = mix(1300, 2700, rand());
    const k = Math.floor(rand() * 4);
    cloudCards.push({
      alt: mix(-0.04, 0.08, rand() ** 1.6),
      az,
      cell: [
        (k % 2) * 0.5 + PAD_U,
        Math.floor(k / 2) * 0.5 + PAD_V,
        0.5 - 2 * PAD_U,
        0.5 - 2 * PAD_V,
      ],
      dist: mix(3000, 3300, rand()),
      far: mix(0.2, 0.65, rand()),
      height: width * 0.52,
      width,
    });
  }

  for (let i = 0; i < 12; i += 1) {
    const width = mix(500, 1000, rand());
    const k = Math.floor(rand() * 4);
    cloudCards.push({
      alt: mix(0.14, 0.32, rand()),
      az: rand() * TAU,
      cell: [
        (k % 2) * 0.5 + PAD_U,
        Math.floor(k / 2) * 0.5 + PAD_V,
        0.5 - 2 * PAD_U,
        0.5 - 2 * PAD_V,
      ],
      dist: 3400,
      far: 0.1,
      height: width * 0.5,
      width,
    });
  }

  cloudCards.sort((a, b) => b.dist - a.dist);
  cards(
    parent,
    mountainCards.filter((c) => c.far > 0.5),
    ridges,
    true,
    -29,
  );
  cards(parent, cloudCards, clouds, false, -28);
  cards(
    parent,
    mountainCards.filter((c) => c.far <= 0.5),
    ridges,
    true,
    -27,
  );
};
