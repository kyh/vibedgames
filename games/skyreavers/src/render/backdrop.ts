import * as THREE from "three";

import { TAU, mix, seeded } from "../core/math.ts";
import { uniforms } from "./materials.ts";

const CELL_W = 512;
const CELL_H = 256;

interface Lobe {
  x: number;
  y: number;
  r: number;
}

const cumulus = (rand: () => number) => {
  const base = CELL_H * 0.86;
  const lobes: Lobe[] = [];
  const count = 5 + Math.floor(rand() * 3);

  for (let i = 0; i < count; i += 1) {
    const u = i / (count - 1);
    const bell = Math.sin(Math.PI * mix(0.12, 0.88, u));
    const r = CELL_H * mix(0.11, 0.27, bell) * mix(0.8, 1.12, rand());
    const x = CELL_W * mix(0.13, 0.87, u) + mix(-14, 14, rand());
    const y = base - r * mix(0.45, 0.75, rand()) - bell * CELL_H * 0.12 * rand();
    lobes.push({ r, x, y });

    if (bell > 0.75 && rand() < 0.7) {
      lobes.push({ r: r * 0.72, x: x + mix(-12, 12, rand()), y: y - r * 0.95 });
    }

    for (let j = 0; j < 3; j += 1) {
      const a = mix(-2.4, -0.7, rand());
      const rr = r * mix(0.35, 0.62, rand());
      lobes.push({ r: rr, x: x + Math.cos(a) * r * 0.72, y: y + Math.sin(a) * r * 0.72 });
    }
  }

  lobes.sort((a, b) => b.y - a.y);

  return { base, lobes };
};

const paintCloud = (
  mask: CanvasRenderingContext2D,
  light: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  rand: () => number,
) => {
  const { base, lobes } = cumulus(rand);
  mask.save();
  light.save();
  mask.translate(ox, oy);
  light.translate(ox, oy);
  mask.beginPath();
  mask.rect(0, 0, CELL_W, base);
  mask.clip();
  light.beginPath();
  light.rect(0, 0, CELL_W, base);
  light.clip();
  mask.filter = "blur(3px)";
  light.filter = "blur(7px)";
  mask.fillStyle = "#fff";

  for (const l of lobes) {
    mask.beginPath();
    mask.arc(l.x, l.y, l.r, 0, TAU);
    mask.fill();
  }

  for (const l of lobes) {
    const g = light.createRadialGradient(
      l.x - l.r * 0.28,
      l.y - l.r * 0.5,
      l.r * 0.08,
      l.x,
      l.y,
      l.r * 1.02,
    );

    const top = Math.round(mix(225, 255, (base - l.y) / CELL_H));
    g.addColorStop(0, `rgb(${top},0,0)`);
    g.addColorStop(0.6, "rgb(185,0,0)");
    g.addColorStop(1, "rgb(130,0,0)");
    light.fillStyle = g;
    light.beginPath();
    light.arc(l.x, l.y, l.r, 0, TAU);
    light.fill();
  }

  light.filter = "none";
  const belly = light.createLinearGradient(0, base - CELL_H * 0.42, 0, base);
  belly.addColorStop(0, "rgba(50,0,0,0)");
  belly.addColorStop(1, "rgba(50,0,0,0.85)");
  light.fillStyle = belly;
  light.fillRect(0, 0, CELL_W, base);
  mask.restore();
  light.restore();
};

const paintRidge = (
  mask: CanvasRenderingContext2D,
  light: CanvasRenderingContext2D,
  oy: number,
  rand: () => number,
  tall: number,
) => {
  const w = CELL_W * 2;
  const peaks: { x: number; y: number }[] = [];
  let x = 0;

  let swell = rand();

  while (x <= w) {
    swell = Math.min(1, Math.max(0, swell + mix(-0.35, 0.35, rand())));
    const peak = mix(0.14, tall, swell) * mix(0.72, 1, rand());
    peaks.push({ x, y: CELL_H * (1 - peak) });
    x += mix(14, 42, rand());
  }

  mask.save();
  light.save();
  mask.translate(0, oy);
  light.translate(0, oy);
  mask.fillStyle = "#fff";
  mask.beginPath();
  mask.moveTo(0, CELL_H);

  for (const p of peaks) {
    mask.lineTo(p.x, p.y);
  }

  mask.lineTo(w, CELL_H);
  mask.fill();

  for (let i = 1; i < peaks.length; i += 1) {
    const a = peaks[i - 1];
    const b = peaks[i];

    if (!a || !b) {
      continue;
    }

    const lit = b.y < a.y ? 210 : 105;
    light.fillStyle = `rgb(${lit},0,0)`;
    light.beginPath();
    light.moveTo(a.x, a.y);
    light.lineTo(b.x, b.y);
    light.lineTo(b.x, CELL_H);
    light.lineTo(a.x, CELL_H);
    light.fill();
  }

  mask.restore();
  light.restore();
};

const sheet = () => {
  const c = document.createElement("canvas");
  c.width = CELL_W * 2;
  c.height = CELL_H * 2;

  return c;
};

const atlas = (
  paint: (mask: CanvasRenderingContext2D, light: CanvasRenderingContext2D) => void,
) => {
  const maskCanvas = sheet();
  const lightCanvas = sheet();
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
    vec3 dayFar = vec3(1., .64, .45), duskFar = vec3(1., .56, .44), nightFar = vec3(.2, .42, .57), stormFar = vec3(.34, .39, .39);
    vec3 dayNear = vec3(.39, .37, .6), duskNear = vec3(.45, .25, .5), nightNear = vec3(.07, .12, .27), stormNear = vec3(.15, .18, .19);
    vec3 far = mix(mix(mix(dayFar, duskFar, wx.x), nightFar, wx.y), stormFar, wx.z);
    vec3 near = mix(mix(mix(dayNear, duskNear, wx.x), nightNear, wx.y), stormNear, wx.z);
    vec3 c;
    if (ridge > .5) {
      vec3 body = mix(near, far, vFar);
      c = mix(body * .82, mix(body, far, .45), smoothstep(.3, .7, value));
    } else {
      vec3 shade = mix(vec3(.6, .55, .76), vec3(.4, .29, .47), wx.x);
      vec3 mid = mix(vec3(1., .78, .66), vec3(.9, .55, .5), wx.x);
      vec3 lit = mix(vec3(1., .98, .9), vec3(1., .83, .6), wx.x);
      shade = mix(shade, vec3(.06, .1, .24), wx.y);
      mid = mix(mid, vec3(.2, .3, .5), wx.y);
      lit = mix(lit, vec3(.5, .74, .9), wx.y);
      shade = mix(shade, vec3(.16, .19, .2), wx.z);
      mid = mix(mid, vec3(.33, .38, .38), wx.z);
      lit = mix(lit, vec3(.6, .65, .63), wx.z);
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
    paintRidge(mask, light, 0, rand, 0.78);
    paintRidge(mask, light, CELL_H, rand, 0.55);
  });

  const mountainCards: Card[] = [];

  for (const [row, dist, far, height] of [
    [0, 3500, 0.75, 360],
    [1, 3300, 0.42, 230],
  ] as const) {
    const segments = 7;
    const offset = rand();

    for (let i = 0; i < segments; i += 1) {
      const az = ((i + offset) * TAU) / segments;
      const width = (TAU * dist) / segments + 40;
      mountainCards.push({
        alt: -0.07,
        az,
        cell: [0, (1 - row) * 0.5, 1, 0.5],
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
      cell: [(k % 2) * 0.5, Math.floor(k / 2) * 0.5, 0.5, 0.5],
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
      cell: [(k % 2) * 0.5, Math.floor(k / 2) * 0.5, 0.5, 0.5],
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
