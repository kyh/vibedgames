import * as T from "three";
import {
  BASES,
  CELL,
  ELEV_LIFT,
  GRID,
  isHighCell,
  isLandCell,
  lanePath,
  NEUTRAL_CAMPS,
  TOWERS,
  TREE_CLUSTERS,
  WORLD,
} from "../data/map.ts";
import { guardianSpot } from "../data/siege.ts";
import type { Vec2 } from "../sim/math.ts";
import { ART } from "./pixels.ts";
import { DEPTH, LIFT } from "./projection.ts";

export const WATER_LEVEL = -58;

const { width: W, height: H } = WORLD;
const TAU = Math.PI * 2;
const STEP = 16;
const NX = W / STEP;
const NZ = H / STEP;

type Mask = (column: number, row: number) => boolean;

const soften = (mask: Mask) => {
  const sub = 8;
  const w = W / sub + 1;
  const h = H / sub + 1;
  let grid = new Float32Array(w * h);

  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < w; i += 1) {
      const hits = [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].filter(([dx = 0, dz = 0]) =>
        mask(Math.floor((i * sub + dx) / CELL), Math.floor((j * sub + dz) / CELL)),
      );

      grid[j * w + i] = hits.length / 4;
    }
  }

  const blur = (dx: number, dz: number) => {
    const next = new Float32Array(w * h);
    const reach = 3;

    for (let j = 0; j < h; j += 1) {
      for (let i = 0; i < w; i += 1) {
        let sum = 0;

        for (let k = -reach; k <= reach; k += 1) {
          const x = Math.min(w - 1, Math.max(0, i + k * dx));
          const z = Math.min(h - 1, Math.max(0, j + k * dz));
          sum += grid[z * w + x] ?? 0;
        }

        next[j * w + i] = sum / (reach * 2 + 1);
      }
    }

    grid = next;
  };

  blur(1, 0);
  blur(0, 1);
  blur(1, 0);
  blur(0, 1);

  const at = (x: number, z: number) => {
    const i = Math.min(w - 1, Math.max(0, Math.round(x / sub)));
    const j = Math.min(h - 1, Math.max(0, Math.round(z / sub)));

    return grid[j * w + i] ?? 0;
  };

  return { at, grid, h, w };
};

type Field = ReturnType<typeof soften>;

const fieldTexture = (land: Field, high: Field) => {
  const pixels = new Uint8Array(land.w * land.h * 4);

  for (let i = 0; i < land.w * land.h; i += 1) {
    pixels.set([255 * (land.grid[i] ?? 0), 255 * (high.grid[i] ?? 0), 0, 255], i * 4);
  }

  const texture = new T.DataTexture(pixels, land.w, land.h);
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearFilter;
  texture.needsUpdate = true;

  return texture;
};

const paintUse = () => {
  const ctx = document.createElement("canvas").getContext("2d");

  if (!ctx) {
    throw new Error("Failed to create the ground canvas");
  }

  ctx.canvas.width = W / 4;
  ctx.canvas.height = H / 4;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  ctx.scale(0.25, 0.25);
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const SOFT = 8;

  const road = (nodes: readonly Vec2[], width: number) => {
    ctx.strokeStyle = `rgb(${Math.round(255 / SOFT)},0,0)`;

    for (let k = 0; k < SOFT; k += 1) {
      ctx.lineWidth = width + 36 - k * 9;
      ctx.beginPath();

      for (const { x, y } of nodes) {
        ctx.lineTo(x, y);
      }

      ctx.stroke();
    }
  };

  const patch = (x: number, y: number, radius: number, channel: 0 | 1 | 2, squash = 1) => {
    const step = Math.round(255 / SOFT);
    ctx.fillStyle = `rgb(${[0, 1, 2].map((c) => (c === channel ? step : 0)).join(",")})`;

    for (let k = 0; k < SOFT; k += 1) {
      const r = radius + 18 - k * 4.5;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * squash, 0, 0, TAU);
      ctx.fill();
    }
  };

  road(
    [
      { x: 750, y: 1536 },
      { x: W - 750, y: 1536 },
    ],
    84,
  );

  for (const lane of ["top", "bottom"] as const) {
    road([guardianSpot("radiant"), ...lanePath(lane, "radiant"), guardianSpot("dire")], 128);
  }

  for (const camp of NEUTRAL_CAMPS) {
    patch(camp.x, camp.y, camp.kind === "boss" ? 165 : 105, camp.kind === "boss" ? 1 : 0);
  }

  for (const { x, y } of TOWERS) {
    patch(x, y, 84, 1);
    patch(x + 8, y - 8, 58, 2);
  }

  for (const base of Object.values(BASES)) {
    const gate = guardianSpot(base.team);
    patch(gate.x, gate.y, 190, 1);
  }

  for (const { ancient } of Object.values(BASES)) {
    patch(ancient.x + 16, ancient.y - 10, 138, 2, 0.8);
  }

  for (const grove of TREE_CLUSTERS) {
    patch(grove.x, grove.y - 6, grove.r * 0.82, 2, 0.92);
  }

  const texture = new T.CanvasTexture(ctx.canvas);
  texture.flipY = false;
  texture.generateMipmaps = false;
  texture.minFilter = T.LinearFilter;

  return texture;
};

const sheet = (image: HTMLImageElement) => {
  const texture = new T.Texture(image);
  texture.flipY = false;
  texture.magFilter = T.NearestFilter;
  texture.minFilter = T.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  return texture;
};

const NOISE = `
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.547);}
float value(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}`;

const groundVertex = `
attribute vec4 side;
varying vec3 at;
varying vec4 wall;
void main(){
 at=position;
 wall=side;
 gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
}`;

const groundFragment = `
uniform sampler2D field;
uniform sampler2D use;
uniform sampler2D tiles;
uniform sampler2D meadow;
uniform sampler2D paving;
uniform vec2 size;
varying vec3 at;
varying vec4 wall;
${NOISE}
vec3 texel(sampler2D map,vec2 corner,vec2 p){
 return texelFetch(map,ivec2(corner+mod(p,64.)),0).rgb;
}
void main(){
 vec2 p=floor(vec2(at.x,at.z*${DEPTH}-at.y*${LIFT.toFixed(6)})/${ART}+.001);
 if(wall.x>.5){
  float down=floor(wall.y);
  float left=floor(wall.z)-down;
  float base=wall.w>.5?380.:318.;
  float row=left<34.?base-left:min(243.+down,wall.w>.5?344.:282.);
  vec4 stone=texelFetch(tiles,ivec2(384.+mod(p.x,64.),clamp(row,193.,383.)),0);
  if(stone.a<.5)discard;
  gl_FragColor=vec4(stone.rgb,0.);
  return;
 }
 bool raised=at.y>20.;
 vec2 st=at.xz/size;
 vec4 edges=texture2D(field,st);
 float rim=raised?edges.g:edges.r;
 vec3 used=texture2D(use,st).rgb;
 float rough=(value(p/5.)-.5)*.34+(hash(floor(p/2.))-.5)*.16;
 float broad=value(p/vec2(170.,104.))*.76+value(p/vec2(48.,31.)+9.)*.24;
 vec3 color=texel(tiles,vec2(64.),p);
 float light=broad+rough*.12-.6;
 if(light>0.)color=texel(meadow,vec2(64.),p);
 else if(light>-.018)color=vec3(.365,.627,.404);
 float road=raised?-1.:used.r+rough*.5+(value(p/vec2(34.,17.)+3.)-.5)*.5-.5;
 float stone=raised?-1.:used.g+rough*.2-.5;
 if(road>0.){
  vec3 sand=texel(meadow,vec2(384.,64.),p);
  float tone=dot(sand,vec3(.33));
  color=tone>.82?vec3(.835,.698,.463):tone>.7?vec3(.753,.596,.384):vec3(.647,.494,.325);
  if(value(p/vec2(11.,6.))>.76)color=vec3(.647,.494,.325);
  if(road<.06)color=vec3(.475,.427,.263);
 }else if(road>-.05)color=vec3(.306,.494,.376);
 if(stone>0.){
  vec3 slab=texel(paving,vec2(64.),p);
  color=mix(slab,vec3(.62,.56,.45),.42);
  if(stone<.05)color=vec3(.29,.32,.35);
 }
 float shadow=used.b;
 if(!raised){
  float over=texture2D(field,(at.xz+vec2(-15.,-20.))/size).g;
  shadow=max(shadow,over*1.02);
 }
 if(shadow+rough*.12>.5)color*=vec3(.66,.74,.8);
 float lip=rim-.5+(hash(vec2(floor(p.x/3.),floor(p.y/3.)))-.5)*.05;
 if(lip<.045)color=vec3(.196,.278,.29);
 else if(lip<.11)color=vec3(.306,.494,.376);
 else if(lip<.17&&road<0.&&stone<0.)color=vec3(.365,.627,.404);
 gl_FragColor=vec4(color,0.);
}`;

const waterFragment = `
uniform sampler2D field;
uniform float clock;
uniform vec2 size;
varying vec3 at;
${NOISE}
void main(){
 vec2 p=floor(vec2(at.x,at.z*${DEPTH}-at.y*${LIFT.toFixed(6)})/${ART}+.001);
 vec2 st=at.xz/size;
 float land=texture2D(field,clamp(st,0.,1.)).r;
 float beat=floor(clock*7.);
 float wave=sin(clock*1.5+value(p/40.)*7.)*.03;
 float rough=(value(p/6.+beat*.13)-.5)*.1;
 vec3 color=vec3(.278,.671,.663);
 if(land>.055+wave*.5+rough*.3)color=vec3(.235,.592,.604);
 float line=land+rough*.45-.2-wave;
 if(abs(line)<.022&&value(p/vec2(23.,9.)+beat*.02)>.3)color=vec3(.776,.941,.859);
 if(land+rough*.4>.42)color=vec3(.776,.941,.859);
 vec2 cell=floor(p/vec2(118.,44.));
 float pick=hash(cell);
 vec2 local=mod(p,vec2(118.,44.));
 float life=fract(clock*.12+pick);
 float reach=26.*sin(life*3.14159);
 if(pick>.45&&land<.04&&local.y==floor(8.+pick*24.)&&abs(local.x-60.*pick-20.)<reach*.5)color=vec3(.42,.78,.76);
 gl_FragColor=vec4(color,0.);
}`;

const buildMesh = (field: Field, top: number, bottom: number, wet: boolean) => {
  const positions: number[] = [];
  const sides: number[] = [];
  const tall = ((top - bottom) * LIFT) / ART;

  const flat = (points: readonly (readonly [number, number])[]) => {
    const [first] = points;

    for (let i = 1; i < points.length - 1; i += 1) {
      for (const point of [first, points[i], points[i + 1]]) {
        if (point) {
          positions.push(point[0], top, point[1]);
          sides.push(0, 0, 0, 0);
        }
      }
    }
  };

  const face = (a: readonly [number, number], b: readonly [number, number]) => {
    const [l, r] = a[0] < b[0] ? [a, b] : [b, a];

    for (const [[x, z], y] of [
      [l, bottom],
      [r, bottom],
      [r, top],
      [l, bottom],
      [r, top],
      [l, top],
    ] as const) {
      positions.push(x, y, z);
      sides.push(1, ((top - y) * LIFT) / ART, tall, wet ? 1 : 0);
    }
  };

  const inside = (i: number, j: number) => field.at(i * STEP, j * STEP) >= 0.5;

  const cut = (i: number, j: number, k: number, l: number) => {
    const a = field.at(i * STEP, j * STEP);
    const b = field.at(k * STEP, l * STEP);
    const t = (0.5 - a) / (b - a);

    return [(i + (k - i) * t) * STEP, (j + (l - j) * t) * STEP] as const;
  };

  for (let j = 0; j < NZ; j += 1) {
    let run = -1;

    for (let i = 0; i <= NX; i += 1) {
      const corners = [
        [i, j],
        [i + 1, j],
        [i + 1, j + 1],
        [i, j + 1],
      ] as const;

      const full = i < NX && corners.every(([x, z]) => inside(x, z));

      if (full && run < 0) {
        run = i;
      }

      if (!full && run >= 0) {
        const [a, b, c, d] = [run * STEP, i * STEP, j * STEP, (j + 1) * STEP + 0.4];
        flat([
          [a, c],
          [a, d],
          [b, d],
          [b, c],
        ]);
        run = -1;
      }

      if (full || i === NX) {
        continue;
      }

      const outline: (readonly [number, number])[] = [];
      const crossings: (readonly [number, number])[] = [];

      for (const [k, [x, z]] of corners.entries()) {
        const [u, v] = corners[(k + 1) % 4] ?? [x, z];

        if (inside(x, z)) {
          outline.push([x * STEP, z * STEP]);
        }

        if (inside(x, z) !== inside(u, v)) {
          const point = cut(x, z, u, v);
          outline.push(point);
          crossings.push(point);
        }
      }

      flat(outline);
      const [a, b] = crossings;

      if (a && b) {
        const mx = (a[0] + b[0]) / 2;
        const mz = (a[1] + b[1]) / 2;

        if (field.at(mx, mz + 14) < field.at(mx, mz - 14)) {
          face(a, b);
        }
      }
    }
  }

  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("side", new T.Float32BufferAttribute(sides, 4));

  return geometry;
};

export interface GroundArt {
  tiles: HTMLImageElement;
  meadow: HTMLImageElement;
  paving: HTMLImageElement;
}

/** Grass, roads and stone rims in the pack's own pixels, and the sea around them. */
export const createGround = (scene: T.Scene, art: GroundArt) => {
  const land = soften((i, j) => isLandCell(i, j));

  const high = soften(
    (i, j) => i >= 0 && j >= 0 && i < GRID.cols && j < GRID.rows && isHighCell(i, j),
  );

  const field = { value: fieldTexture(land, high) };
  const size = { value: new T.Vector2(W, H) };

  const material = new T.ShaderMaterial({
    fragmentShader: groundFragment,
    side: T.DoubleSide,
    uniforms: {
      field,
      meadow: { value: sheet(art.meadow) },
      paving: { value: sheet(art.paving) },
      size,
      tiles: { value: sheet(art.tiles) },
      use: { value: paintUse() },
    },
    vertexShader: groundVertex,
  });

  const levels = [buildMesh(land, 0, WATER_LEVEL, true), buildMesh(high, ELEV_LIFT, 0, false)].map(
    (geometry) => new T.Mesh(geometry, material),
  );

  scene.add(...levels);

  const clock = { value: 0 };

  const water = new T.Mesh(
    new T.PlaneGeometry(W * 4, H * 4),
    new T.ShaderMaterial({
      fragmentShader: waterFragment,
      uniforms: { clock, field, size },
      vertexShader:
        "varying vec3 at;void main(){vec4 w=modelMatrix*vec4(position,1.);at=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}",
    }),
  );

  water.rotation.x = -Math.PI / 2;
  water.position.set(W / 2, WATER_LEVEL, H / 2);
  scene.add(water);

  return {
    clock,
    dispose() {
      for (const { value } of Object.values(material.uniforms)) {
        if (value instanceof T.Texture) {
          value.dispose();
        }
      }

      for (const mesh of [...levels, water]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
};
