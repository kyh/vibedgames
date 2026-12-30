import * as T from "three";
import {
  BASES,
  CELL,
  GRID,
  isBridge,
  isCliffCell,
  isHighCell,
  isLandCell,
  isRampCell,
  NEUTRAL_CAMPS,
  TOWERS,
  TREE_CLUSTERS,
  WORLD,
} from "../data/map.ts";
import { ART } from "./pixels.ts";
import { DEPTH, LIFT } from "./projection.ts";

type Height = (x: number, y: number) => number;

interface Cutout {
  file: string;
  wide: number;
  tall: number;
  frames: number;
  foot: number;
}

const cutout = (file: string, wide: number, tall: number, frames: number, foot: number) =>
  ({ file, foot, frames, tall, wide }) satisfies Cutout;

/** Trees, bushes, rocks and small props, straight from the pack. */
export const CUTOUTS = {
  pine: cutout("deco/ftree1", 192, 256, 8, 229),
  fir: cutout("deco/ftree2", 192, 256, 8, 235),
  birch: cutout("deco/ftree3", 192, 192, 8, 160),
  aspen: cutout("deco/ftree4", 192, 192, 8, 157),
  bush: cutout("deco/Bushe1", 128, 128, 8, 73),
  shrub: cutout("deco/Bushe2", 128, 128, 8, 71),
  briar: cutout("deco/Bushe3", 128, 128, 8, 78),
  sprig: cutout("deco/Bushe4", 128, 128, 8, 75),
  rock1: cutout("deco/Rock1", 64, 64, 1, 47),
  rock2: cutout("deco/Rock2", 64, 64, 1, 48),
  rock3: cutout("deco/Rock3", 64, 64, 1, 45),
  rock4: cutout("deco/Rock4", 64, 64, 1, 51),
  toadstool: cutout("deco/01", 64, 64, 1, 39),
  toadstools: cutout("deco/02", 64, 64, 1, 43),
  pebble: cutout("deco/04", 64, 64, 1, 33),
  stone: cutout("deco/05", 64, 64, 1, 37),
  fern: cutout("deco/10", 64, 64, 1, 42),
  ferns: cutout("deco/11", 64, 64, 1, 46),
  thicket: cutout("deco/08", 64, 64, 1, 44),
  hedge: cutout("deco/09", 64, 64, 1, 49),
  pumpkin: cutout("deco/13", 64, 64, 1, 50),
  bone: cutout("deco/14", 64, 64, 1, 44),
  shin: cutout("deco/15", 64, 64, 1, 42),
  skerry1: cutout("terrain/wrock2", 128, 128, 8, 82),
  skerry2: cutout("terrain/wrock3", 128, 128, 8, 85),
  skerry3: cutout("terrain/wrock4", 128, 128, 8, 94),
} as const;

type Kind = keyof typeof CUTOUTS;

interface Prop {
  kind: Kind;
  x: number;
  y: number;
  h: number;
  flip: boolean;
  phase: number;
}

const { width: W, height: H } = WORLD;

const pack = (images: ReadonlyMap<string, HTMLImageElement>) => {
  const width = 1536;
  const spots = new Map<string, readonly [number, number]>();
  let x = 0;
  let y = 0;
  let row = 0;

  for (const [file, image] of images) {
    if (x + image.width > width) {
      x = 0;
      y += row;
      row = 0;
    }

    spots.set(file, [x, y]);
    x += image.width;
    row = Math.max(row, image.height);
  }

  const ctx = document.createElement("canvas").getContext("2d");

  if (!ctx) {
    throw new Error("Failed to create the scenery sheet");
  }

  ctx.canvas.width = width;
  ctx.canvas.height = y + row;

  for (const [file, image] of images) {
    const [u, v] = spots.get(file) ?? [0, 0];
    ctx.drawImage(image, u, v);
  }

  const texture = new T.CanvasTexture(ctx.canvas);
  texture.flipY = false;
  texture.magFilter = T.NearestFilter;
  texture.minFilter = T.NearestFilter;
  texture.generateMipmaps = false;

  return { spots, texture };
};

const isMeadow = (x: number, y: number) => {
  const i = Math.floor(x / CELL);
  const j = Math.floor(y / CELL);

  return (
    isLandCell(i, j) &&
    isLandCell(Math.floor((x - 26) / CELL), j) &&
    isLandCell(Math.floor((x + 26) / CELL), j) &&
    isLandCell(i, Math.floor((y + 30) / CELL)) &&
    isLandCell(i, Math.floor((y - 20) / CELL)) &&
    !isBridge(x, y) &&
    !isRampCell(i, j) &&
    !isCliffCell(i, j)
  );
};

const isQuiet = (x: number, y: number) => {
  const mx = Math.min(x, W - x);
  const my = Math.min(y, H - y);

  const lane =
    (my > 480 && my < 680 && mx > 460) ||
    (mx > 460 && mx < 690 && my > 560) ||
    Math.abs(y - 1536) < 90;

  return (
    !lane &&
    isMeadow(x, y) &&
    [...NEUTRAL_CAMPS, ...TOWERS].every((spot) => Math.hypot(spot.x - x, spot.y - y) > 150) &&
    Object.values(BASES).every(({ ancient }) => Math.hypot(ancient.x - x, ancient.y - y) > 330)
  );
};

const edgeOf = (x: number, y: number) => {
  const i = Math.floor(x / CELL);
  const j = Math.floor(y / CELL);
  const own = isHighCell(i, j);

  return [
    [22, 0],
    [-22, 0],
    [0, 34],
    [0, -22],
  ].some(
    ([dx = 0, dy = 0]) =>
      isHighCell(Math.floor((x + dx) / CELL), Math.floor((y + dy) / CELL)) !== own,
  );
};

type Put = (kind: Kind, x: number, y: number, h?: number) => void;

type Pick = (kinds: readonly Kind[]) => Kind;

interface Sower {
  rng: () => number;
  put: Put;
  pick: Pick;
}

const plantGroves = ({ rng, put, pick }: Sower) => {
  for (const grove of TREE_CLUSTERS) {
    const count = Math.round(grove.r / 17);
    const golden = rng() < 0.5;

    for (let i = 0; i < count; i += 1) {
      const a = i * 2.4 + 0.6;
      const r = grove.r * 0.68 * Math.sqrt((i + 0.35) / count);
      const x = grove.x + Math.cos(a) * r;
      const y = grove.y + Math.sin(a) * r * 0.92;
      put(rng() < (golden ? 0.45 : 0.16) ? pick(["birch", "aspen"]) : pick(["pine", "fir"]), x, y);
    }

    for (let i = 0; i < 7; i += 1) {
      const a = rng() * Math.PI * 2;
      const r = grove.r * (0.74 + rng() * 0.14);
      const x = grove.x + Math.cos(a) * r;
      const y = grove.y + Math.sin(a) * r;

      if (isMeadow(x, y)) {
        put(pick(["bush", "shrub", "fern", "ferns", "toadstools", "stone"]), x, y);
      }
    }
  }
};

const plantEdges = ({ rng, put, pick }: Sower) => {
  for (const x of [120, W - 120]) {
    for (let y = 1010; y <= 2100; y += 104) {
      const tx = x + (rng() - 0.5) * 34;

      if (isMeadow(tx, y)) {
        put(pick(["pine", "fir", "birch"]), tx, y);
      }
    }
  }

  for (let j = 0; j < GRID.rows; j += 1) {
    for (let i = 0; i < GRID.cols; i += 1) {
      if (isCliffCell(i, j)) {
        put("hedge", (i + 0.28) * CELL, (j + 0.42) * CELL);
        put(pick(["bush", "hedge", "shrub"]), (i + 0.76) * CELL, (j + 0.5) * CELL);
        put(pick(["bush", "thicket", "briar"]), (i + 0.5) * CELL, (j + 0.86) * CELL);
      }
    }
  }
};

const strewMeadows = ({ rng, put, pick }: Sower) => {
  for (let i = 0; i < 1500; i += 1) {
    const x = W * rng();
    const y = H * rng();

    if (!isQuiet(x, y) || edgeOf(x, y)) {
      continue;
    }

    const roll = rng();

    if (roll < 0.1) {
      put(pick(["rock1", "rock2", "rock3", "rock4"]), x, y);
    } else if (roll < 0.2) {
      put(pick(["bush", "shrub", "briar", "sprig"]), x, y);
    } else if (roll < 0.36) {
      put(pick(["toadstool", "toadstools", "pebble", "stone", "pumpkin"]), x, y);
    } else if (roll < 0.62) {
      put(pick(["fern", "ferns"]), x, y);
    }
  }
};

const dressCamps = ({ rng, put, pick }: Sower) => {
  for (const camp of NEUTRAL_CAMPS) {
    for (let i = 0; i < 5; i += 1) {
      const a = i * 1.26 + rng() * 0.6;
      const r = camp.kind === "boss" ? 190 : 120;
      const x = camp.x + Math.cos(a) * r;
      const y = camp.y + Math.sin(a) * r;

      if (isMeadow(x, y) && !edgeOf(x, y)) {
        put(pick(["bone", "shin", "rock1", "toadstool"]), x, y);
      }
    }
  }
};

const raiseSkerries = ({ rng, put, pick }: Sower) => {
  for (let i = 0; i < 900; i += 1) {
    const x = W * rng();
    const y = H * rng();

    const near = [60, 130].map((far) =>
      [0, 1, 2, 3, 4, 5, 6, 7].some((k) => {
        const a = (k * Math.PI) / 4;

        return isLandCell(
          Math.floor((x + Math.cos(a) * far) / CELL),
          Math.floor((y + Math.sin(a) * far) / CELL),
        );
      }),
    );

    if (near[0] === false && near[1] === true && rng() < 0.22) {
      put(pick(["skerry1", "skerry2", "skerry3"]), x, y, -56);
    }
  }
};

const plant = (rng: () => number, height: Height) => {
  const props: Prop[] = [];

  const sower: Sower = {
    pick: (kinds) => kinds[Math.floor(rng() * kinds.length)] ?? "fern",
    put(kind, x, y, h = height(x, y)) {
      props.push({ flip: rng() < 0.5, h, kind, phase: Math.floor(rng() * 8), x, y });
    },
    rng,
  };

  plantGroves(sower);
  plantEdges(sower);
  strewMeadows(sower);
  dressCamps(sower);
  raiseSkerries(sower);

  return props;
};

const vertex = `
attribute vec4 spot;
attribute vec4 cell;
attribute vec4 play;
uniform float clock;
varying vec2 st;
varying vec3 at;
flat varying float base;
void main(){
 vec2 size=cell.zw;
 float frame=mod(floor(clock*7.)+play.y,play.x);
 vec2 local=vec2(position.x+.5,.5-position.y);
 st=vec2(cell.x+(frame+(play.z>.5?1.-local.x:local.x))*size.x,cell.y+local.y*size.y);
 vec3 world=spot.xyz;
 world.x+=position.x*size.x*${ART};
 world.y+=(play.w-local.y*size.y)*${(ART / LIFT).toFixed(6)};
 at=world;
 base=spot.z;
 gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`;

const fragment = `
uniform sampler2D map;
uniform vec3 hero;
varying vec2 st;
varying vec3 at;
flat varying float base;
void main(){
 vec4 color=texelFetch(map,ivec2(st),0);
 if(color.a<.5)discard;
 float up=at.y*${LIFT.toFixed(6)}-at.z*${DEPTH};
 vec2 away=vec2(at.x-hero.x,up-hero.y);
 if(base>hero.z+4.&&length(away*vec2(1.,.8))<46.){
  ivec2 q=ivec2(gl_FragCoord.xy)&1;
  if(length(away*vec2(1.,.8))<37.||(q.x+q.y)==1)if(q.x+q.y!=0)discard;
 }
 gl_FragColor=vec4(color.rgb,0.);
}`;

/** Stands every prop upright on the map in one draw. */
export const createScenery = (
  scene: T.Scene,
  images: ReadonlyMap<string, HTMLImageElement>,
  height: Height,
  rng: () => number,
) => {
  const { spots, texture } = pack(images);
  const props = plant(rng, height);
  const geometry = new T.InstancedBufferGeometry();
  const quad = new T.PlaneGeometry(1, 1);
  geometry.setIndex(quad.getIndex());
  geometry.setAttribute("position", quad.getAttribute("position"));
  const spot: number[] = [];
  const cell: number[] = [];
  const play: number[] = [];

  for (const { kind, x, y, h, flip, phase } of props) {
    const { file, wide, tall, frames, foot } = CUTOUTS[kind];
    const [u, v] = spots.get(file) ?? [0, 0];
    const sx = Math.round(x / ART) * ART;
    const rise = (Math.round((h * LIFT - y * DEPTH) / ART) * ART + y * DEPTH) / LIFT;
    spot.push(sx, rise, y, 0);
    cell.push(u, v, wide, tall);
    play.push(frames, phase, flip ? 1 : 0, foot);
  }

  for (const [name, data] of [
    ["spot", spot],
    ["cell", cell],
    ["play", play],
  ] as const) {
    geometry.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(data), 4));
  }

  geometry.instanceCount = props.length;
  const clock = { value: 0 };
  const hero = { value: new T.Vector3(-1e4, 0, 0) };

  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      fragmentShader: fragment,
      side: T.DoubleSide,
      uniforms: { clock, hero, map: { value: texture } },
      vertexShader: vertex,
    }),
  );

  mesh.frustumCulled = false;
  scene.add(mesh);

  return {
    clock,
    dispose() {
      geometry.dispose();
      quad.dispose();
      texture.dispose();
      mesh.material.dispose();
    },
    reveal(x: number, y: number) {
      hero.value.set(x, (height(x, y) + 34) * LIFT - y * DEPTH, y);
    },
  };
};
