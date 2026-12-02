import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { ZONE_WARN } from "../shared/constants.ts";
import { hash2 } from "../shared/random.ts";
import { CELL, STYLE, idx, inside } from "../sim/map.ts";
import type { World } from "../sim/world.ts";
import { CellInstances } from "./instances.ts";
import {
  CAP,
  CRATE,
  CRATE_BASE,
  DANGER_HOT,
  FLOOR_TINTS,
  FOAM,
  KNOB,
  POOL_RIM,
  VENT,
  WATER,
  WATER_DEEP,
  ZONE,
  ZONE_SHADE,
} from "./palette.ts";
import { FLAT, toon } from "./stage.ts";
import {
  brickTexture,
  bridgeTexture,
  dangerTexture,
  fanTexture,
  fireTexture,
  padTexture,
  scorchTexture,
  tileTexture,
} from "./textures.ts";

const APRON = 14;
const TILE_TOP = 0;
const TILE_ODDS = [0.72, 0.82, 0.92, 1.01] as const;
const WATER_Y = -0.16;

const tint = (hex: string, k: number) => new THREE.Color(hex).multiplyScalar(k);

const twoTone = (geometry: THREE.BufferGeometry, low: string, high: string, split: number) => {
  const pos = geometry.getAttribute("position");
  const colours = new Float32Array(pos.count * 3);
  const a = new THREE.Color(low);
  const b = new THREE.Color(high);

  for (let i = 0; i < pos.count; i += 1) {
    const c = pos.getY(i) < split ? a : b;
    colours.set([c.r, c.g, c.b], i * 3);
  }

  geometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));

  return geometry;
};

const paintAll = (geometry: THREE.BufferGeometry, colour: string) => {
  const pos = geometry.getAttribute("position");
  const c = new THREE.Color(colour);
  const colours = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i += 1) {
    colours.set([c.r, c.g, c.b], i * 3);
  }

  geometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));

  return geometry;
};

const byFacing = (geometry: THREE.BufferGeometry, side: string, top: string) => {
  const normals = geometry.getAttribute("normal");
  const colours = new Float32Array(normals.count * 3);
  const a = new THREE.Color(side);
  const b = new THREE.Color(top);

  for (let i = 0; i < normals.count; i += 1) {
    const c = normals.getY(i) > 0.55 ? b : a;
    colours.set([c.r, c.g, c.b], i * 3);
  }

  geometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));

  return geometry;
};

const WATER_VERT = `
attribute float edges;
varying vec2 vWorld;
varying vec2 vLocal;
varying float vEdges;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  vLocal = position.xz;
  vEdges = edges;
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = world.xz;
  gl_Position = projectionMatrix * viewMatrix * world;
  #include <logdepthbuf_vertex>
}`;

const WATER_FRAG = `
uniform float time;
uniform vec3 shallow;
uniform vec3 deep;
uniform vec3 foam;
varying vec2 vWorld;
varying vec2 vLocal;
varying float vEdges;
#include <logdepthbuf_pars_fragment>
float bit(float v, float b) { return mod(floor(v / b), 2.0); }
void main() {
  #include <logdepthbuf_fragment>
  vec3 col = mix(deep, shallow, 0.6 + 0.4 * sin(vWorld.x * 0.7 + vWorld.y * 0.5 + time * 0.5));
  float row = floor(vWorld.y * 3.0);
  float dashX = fract(vWorld.x * 0.9 + row * 0.37 + time * 0.12 * (mod(row, 2.0) * 2.0 - 1.0));
  float dashY = abs(fract(vWorld.y * 3.0) - 0.5 - 0.08 * sin(vWorld.x * 6.0 + time * 2.0));
  col = mix(col, foam, step(0.72, dashX) * step(dashY, 0.05) * 0.9);
  float e = 0.0;
  float wob = 0.025 * sin((vWorld.x + vWorld.y) * 11.0 + time * 2.5);
  e = max(e, bit(vEdges, 1.0) * vLocal.x);
  e = max(e, bit(vEdges, 2.0) * -vLocal.x);
  e = max(e, bit(vEdges, 4.0) * vLocal.y);
  e = max(e, bit(vEdges, 8.0) * -vLocal.y);
  col = mix(col, foam, step(0.39 + wob, e));
  col = mix(col, vec3(0.137, 0.102, 0.169), step(0.47, e));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

interface Falling {
  x: number;
  y: number;
  at: number;
}

export class BoardView {
  readonly group = new THREE.Group();
  private world: World | null = null;
  private readonly tiles: CellInstances[] = [];
  private readonly crates: CellInstances;
  private readonly vents: CellInstances;
  private readonly fans: CellInstances;
  private readonly bricks: CellInstances;
  private readonly caps: CellInstances;
  private readonly knobs: CellInstances;
  private readonly zone: CellInstances;
  private readonly apron: CellInstances;
  private readonly warn: CellInstances;
  private readonly danger: CellInstances;
  private readonly fire: CellInstances;
  private readonly scorch: CellInstances;
  private readonly bridges: CellInstances;
  private water: THREE.InstancedMesh | null = null;
  private readonly waterMat: THREE.ShaderMaterial;
  private readonly waterTime = { value: 0 };
  private readonly extras = new THREE.Group();
  private readonly falling: Falling[] = [];
  private readonly fins: {
    mesh: THREE.Object3D;
    pool: { x: number; y: number; w: number; h: number };
    phase: number;
  }[] = [];
  private readonly scratch = new THREE.Matrix4();
  private warned = new Set<number>();
  private dangerCells = new Set<number>();
  private fireCells = new Set<number>();
  private readonly zoneSize: Float32Array;

  readonly grid: number;

  constructor(grid: number) {
    this.grid = grid;
    const span = grid + APRON * 2;
    const origin = -APRON;
    const tileGeo = new THREE.BoxGeometry(1, 0.3, 1);
    tileGeo.translate(0, TILE_TOP - 0.15, 0);

    for (let v = 0; v < 4; v += 1) {
      const mat = toon({ color: "#ffffff", map: tileTexture(v) });
      this.tiles.push(
        new CellInstances(tileGeo, mat, grid, 0, 8, { coloured: true, receive: true }),
      );
    }

    const crateTop = paintAll(new RoundedBoxGeometry(0.84, 0.62, 0.84, 2, 0.04), CRATE);
    crateTop.translate(0, 0.5, 0);

    const crateFoot = paintAll(new THREE.BoxGeometry(0.74, 0.2, 0.74), CRATE_BASE);
    crateFoot.translate(0, 0.1, 0);

    const crateGeo = mergeGeometries(
      [crateTop, crateFoot].map((g) => (g.index ? g.toNonIndexed() : g)),
      false,
    );

    this.crates = new CellInstances(crateGeo, toon({ vertexColors: true }), grid, 0, 8, {
      receive: true,
      shadows: true,
    });

    const ventGeo = twoTone(
      new RoundedBoxGeometry(0.94, 0.62, 0.94, 2, 0.1),
      "#6a86ab",
      VENT,
      -0.2,
    );

    ventGeo.translate(0, 0.31, 0);
    this.vents = new CellInstances(ventGeo, toon({ vertexColors: true }), grid, 0, 8, {
      receive: true,
      shadows: true,
    });
    const fanGeo = new THREE.PlaneGeometry(0.86, 0.86).rotateX(-Math.PI / 2);
    fanGeo.translate(0, 0.625, 0);
    this.fans = new CellInstances(
      fanGeo,
      new THREE.MeshBasicMaterial({ alphaTest: 0.5, map: fanTexture(), transparent: false }),
      grid,
      0,
      8,
      { layer: FLAT },
    );

    const brickGeo = new RoundedBoxGeometry(0.74, 1.2, 0.74, 1, 0.05);
    brickGeo.translate(0, 0.6, 0);
    const brickTex = brickTexture();
    this.bricks = new CellInstances(brickGeo, toon({ map: brickTex }), grid, 0, 8, {
      receive: true,
      shadows: true,
    });
    const capGeo = new RoundedBoxGeometry(0.92, 0.16, 0.92, 1, 0.05);
    capGeo.translate(0, 1.26, 0);
    this.caps = new CellInstances(capGeo, toon({ color: CAP }), grid, 0, 8, {
      receive: true,
      shadows: true,
    });
    const knobGeo = new THREE.SphereGeometry(0.22, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    knobGeo.scale(1, 0.75, 1);
    knobGeo.translate(0, 1.34, 0);
    this.knobs = new CellInstances(knobGeo, toon({ color: KNOB }), grid, 0, 8, { shadows: true });

    const zoneGeo = byFacing(new RoundedBoxGeometry(0.98, 1.05, 0.98, 2, 0.16), ZONE_SHADE, ZONE);
    zoneGeo.translate(0, 0.525, 0);
    const zoneMat = toon({ vertexColors: true });
    this.zone = new CellInstances(zoneGeo, zoneMat, grid, 0, 8, { receive: true, shadows: true });
    const apronGeo = byFacing(new RoundedBoxGeometry(0.98, 1.05, 0.98, 1, 0.16), ZONE_SHADE, ZONE);
    apronGeo.translate(0, 0.525, 0);
    this.apron = new CellInstances(apronGeo, zoneMat, span, origin, 11, { receive: true });
    this.zoneSize = new Float32Array(span * span);

    const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

    const decal = (map: THREE.Texture, opacity: number, y: number, order: number) => {
      const mat = new THREE.MeshBasicMaterial({
        depthWrite: false,
        map,
        opacity,
        polygonOffset: true,
        polygonOffsetFactor: -order,
        polygonOffsetUnits: -order,
        transparent: true,
      });

      const geo = flat.clone();
      geo.translate(0, y, 0);

      return { geo, mat };
    };

    const sc = decal(scorchTexture(), 0.62, TILE_TOP + 0.004, 1);
    this.scorch = new CellInstances(sc.geo, sc.mat, grid, 0, 8, { layer: FLAT });
    const dg = decal(dangerTexture(), 0.95, TILE_TOP + 0.008, 2);
    this.danger = new CellInstances(dg.geo, dg.mat, grid, 0, 8, { coloured: true, layer: FLAT });
    const fr = decal(fireTexture(), 1, TILE_TOP + 0.012, 3);
    this.fire = new CellInstances(fr.geo, fr.mat, grid, 0, 8, { layer: FLAT });
    const wn = decal(dangerTexture(), 0.75, TILE_TOP + 0.01, 2);
    wn.mat.color = new THREE.Color("#ff5fa2");
    this.warn = new CellInstances(wn.geo, wn.mat, grid, 0, 8, { layer: FLAT });
    const br = decal(bridgeTexture(), 1, TILE_TOP + 0.003, 1);
    br.mat.transparent = false;
    br.mat.depthWrite = true;
    this.bridges = new CellInstances(br.geo, br.mat, grid, 0, 8, { layer: FLAT });

    this.waterMat = new THREE.ShaderMaterial({
      fragmentShader: WATER_FRAG,
      uniforms: {
        deep: { value: new THREE.Color(WATER_DEEP) },
        foam: { value: new THREE.Color(FOAM) },
        shallow: { value: new THREE.Color(WATER) },
        time: this.waterTime,
      },
      vertexShader: WATER_VERT,
    });

    for (const layer of [
      ...this.tiles,
      this.crates,
      this.vents,
      this.fans,
      this.bricks,
      this.caps,
      this.knobs,
      this.zone,
      this.apron,
      this.scorch,
      this.danger,
      this.fire,
      this.warn,
      this.bridges,
    ]) {
      this.group.add(layer.group);
    }

    this.group.add(this.extras);
  }

  build(world: World) {
    this.world = world;
    const { grid } = this;
    const { cells, style } = world.map;

    for (const layer of [
      ...this.tiles,
      this.crates,
      this.vents,
      this.fans,
      this.bricks,
      this.caps,
      this.knobs,
      this.zone,
      this.apron,
      this.scorch,
      this.danger,
      this.fire,
      this.warn,
      this.bridges,
    ]) {
      layer.clear();
    }

    this.extras.clear();
    this.fins.length = 0;
    this.falling.length = 0;
    this.warned = new Set();
    this.dangerCells = new Set();
    this.fireCells = new Set();
    this.zoneSize.fill(0);

    const waterCells: number[] = [];

    for (let y = 0; y < grid; y += 1) {
      for (let x = 0; x < grid; x += 1) {
        const at = idx(x, y, grid);
        const kind = cells[at] ?? CELL.floor;
        const s = style[at] ?? 0;

        if (kind === CELL.water) {
          waterCells.push(at);
          continue;
        }

        if (s !== STYLE.pad) {
          const v = hash2(x, y, world.map.seed);
          const variant = TILE_ODDS.findIndex((odds) => v < odds);
          const tintHex = FLOOR_TINTS[s % 4] ?? FLOOR_TINTS[0];
          const k = 1.1 + hash2(y, x, 9) * 0.05;
          this.tiles[variant]?.set(x, y, x, 0, y, 1, 1, 1, 0, tint(tintHex, k));
        }

        if (s === STYLE.bridge) {
          const across =
            !inside(x - 1, y, grid) ||
            cells[idx(x - 1, y, grid)] === CELL.water ||
            cells[idx(x + 1, y, grid)] === CELL.water;

          this.bridges.set(x, y, x, 0, y, 1, 1, 1, across ? 0 : Math.PI / 2);
        }

        this.placeCell(x, y, kind);
      }
    }

    for (let y = -APRON; y < grid + APRON; y += 1) {
      for (let x = -APRON; x < grid + APRON; x += 1) {
        if (inside(x, y, grid)) {
          continue;
        }

        const r = hash2(x, y, 7);
        const sz = 0.94 + r * 0.08;
        this.apron.set(x, y, x, 0, y, sz, 1 + (hash2(y, x, 8) - 0.5) * 0.12, sz, (r - 0.5) * 0.08);
      }
    }

    const padTex = padTexture();

    for (const pad of world.map.pads) {
      const plane = new THREE.Mesh(new THREE.BoxGeometry(5, 0.3, 5), [
        toon({ color: "#2a2948" }),
        toon({ color: "#2a2948" }),
        toon({ map: padTex }),
        toon({ color: "#2a2948" }),
        toon({ color: "#2a2948" }),
        toon({ color: "#2a2948" }),
      ]);

      plane.position.set(pad.x, TILE_TOP - 0.15, pad.y);
      plane.receiveShadow = true;
      this.extras.add(plane);
    }

    this.buildWater(world, waterCells);
  }

  private buildWater(world: World, waterCells: number[]) {
    const { grid } = this;

    if (this.water) {
      this.group.remove(this.water);
      this.water.dispose();
    }

    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const edges = new Float32Array(waterCells.length);
    const mesh = new THREE.InstancedMesh(geo, this.waterMat, Math.max(1, waterCells.length));

    const isWater = (x: number, y: number) =>
      inside(x, y, grid) && world.map.cells[idx(x, y, grid)] === CELL.water;

    const wallGeo = new THREE.BoxGeometry(1, 0.32, 1);
    wallGeo.translate(0, WATER_Y - 0.17, 0);

    const bed = new THREE.InstancedMesh(
      wallGeo,
      toon({ color: POOL_RIM }),
      Math.max(1, waterCells.length),
    );

    for (const [i, at] of waterCells.entries()) {
      const x = at % grid;
      const y = Math.trunc(at / grid);
      let e = 0;

      e += isWater(x + 1, y) ? 0 : 1;
      e += isWater(x - 1, y) ? 0 : 2;
      e += isWater(x, y + 1) ? 0 : 4;
      e += isWater(x, y - 1) ? 0 : 8;
      edges[i] = e;
      this.scratch.makeTranslation(x, WATER_Y, y);
      mesh.setMatrixAt(i, this.scratch);
      bed.setMatrixAt(i, this.scratch.makeTranslation(x, 0, y));
    }

    geo.setAttribute("edges", new THREE.InstancedBufferAttribute(edges, 1));
    mesh.count = waterCells.length;
    bed.count = waterCells.length;
    this.water = mesh;
    this.group.add(mesh);
    this.extras.add(bed);

    const finGeo = new THREE.ConeGeometry(0.13, 0.3, 3);
    finGeo.scale(1, 1, 0.35);
    const finMat = toon({ color: "#4d5a6b" });

    for (const [i, pool] of world.map.pools.entries()) {
      if (pool.w * pool.h < 7 || i % 2 === 1) {
        continue;
      }

      const fin = new THREE.Mesh(finGeo, finMat);
      fin.position.y = WATER_Y + 0.1;
      this.extras.add(fin);
      this.fins.push({ mesh: fin, phase: hash2(pool.x, pool.y) * 10, pool });
    }
  }

  private placeCell(x: number, y: number, kind: number) {
    const r = hash2(x, y, 3);

    if (kind === CELL.crate) {
      this.crates.set(x, y, x, 0, y, 1, 0.96 + r * 0.08, 1, (r - 0.5) * 0.12);
    } else if (kind === CELL.hard) {
      this.vents.set(x, y, x, 0, y);
      this.fans.set(x, y, x, 0, y);
    } else if (kind === CELL.pillar) {
      this.bricks.set(x, y, x, 0, y, 1, 1, 1, r < 0.5 ? 0 : Math.PI / 2);
      this.caps.set(x, y, x, 0, y);
      this.knobs.set(x, y, x, 0, y);
    } else if (kind === CELL.zone) {
      this.setZone(x, y, 1);
    }
  }

  private setZone(x: number, y: number, k: number, drop = 0) {
    const r = hash2(x, y, 7);
    const s = 1 + r * 0.03;
    const h = 1 + (hash2(y, x, 8) - 0.5) * 0.12;
    this.zone.set(x, y, x, drop, y, s * k, h * k, s * k, (r - 0.5) * 0.08);
  }

  private bury(x: number, y: number) {
    this.vents.hide(x, y);
    this.fans.hide(x, y);
    this.bricks.hide(x, y);
    this.caps.hide(x, y);
    this.knobs.hide(x, y);
  }

  /** A crate or grave opened. */
  open(cell: number) {
    const x = cell % this.grid;
    const y = Math.trunc(cell / this.grid);
    this.crates.hide(x, y);
  }

  /** A zone block starts to fall on a cell. */
  dropZone(cell: number, now: number) {
    const x = cell % this.grid;
    const y = Math.trunc(cell / this.grid);
    this.crates.hide(x, y);
    this.warn.hide(x, y);
    this.warned.delete(cell);
    this.falling.push({ at: now, x, y });
  }

  /** Draws the frame: danger tiles, hot cells, scorch, warnings, falling pink, water. */
  update(world: World, now: number, focusX: number, focusY: number, reach: number) {
    this.waterTime.value = now;
    this.drawDanger(world, now);
    this.drawFire(world, now);
    this.drawWarnings(world, now, focusX, focusY, reach);
    this.drawFalling(now);
    this.drawFins(now);
  }

  private drawDanger(world: World, now: number) {
    const { grid } = this;
    const next = new Map<number, number>();

    for (const bomb of world.bombs.values()) {
      const left = bomb.at - now;
      const { cells } = world.blastCells(bomb);

      for (const cell of cells) {
        next.set(cell, Math.min(next.get(cell) ?? Infinity, left));
      }
    }

    for (const cell of this.dangerCells) {
      if (!next.has(cell)) {
        this.danger.hide(cell % grid, Math.trunc(cell / grid));
      }
    }

    const hot = new THREE.Color(DANGER_HOT);
    const white = new THREE.Color("#ffffff");

    for (const [cell, left] of next) {
      const x = cell % grid;
      const y = Math.trunc(cell / grid);

      if (world.cells[cell] !== CELL.floor) {
        if (this.dangerCells.has(cell)) {
          this.danger.hide(x, y);
        }

        next.delete(cell);
        continue;
      }

      const flash = left < 0.6 && Math.floor(now * 12) % 2 === 0;
      const c = flash ? hot : white.clone().lerp(hot, Math.max(0, 1 - left / 2.4) * 0.35);
      this.danger.set(x, y, x, 0, y, 1, 1, 1, 0, c);
    }

    this.dangerCells = new Set(next.keys());
  }

  private drawFire(world: World, now: number) {
    const { grid } = this;
    const fires = new Set<number>();

    for (let cell = 0; cell < world.fireUntil.length; cell += 1) {
      const until = world.fireUntil[cell] ?? 0;

      if (until > now && world.cells[cell] !== CELL.water) {
        fires.add(cell);
        const x = cell % grid;
        const y = Math.trunc(cell / grid);
        const life = Math.min(1, (until - now) / 0.18);
        const s = 0.9 + 0.1 * life;
        this.fire.set(x, y, x, 0, y, s, 1, s);
      }
    }

    for (const cell of this.fireCells) {
      if (!fires.has(cell)) {
        this.fire.hide(cell % grid, Math.trunc(cell / grid));
      }
    }

    this.fireCells = fires;
  }

  private drawWarnings(world: World, now: number, focusX: number, focusY: number, reach: number) {
    const { grid } = this;
    const since = now - world.go;
    const lo = Math.max(0, Math.floor(focusX - reach));
    const hi = Math.min(grid - 1, Math.ceil(focusX + reach));
    const loY = Math.max(0, Math.floor(focusY - reach));
    const hiY = Math.min(grid - 1, Math.ceil(focusY + reach));

    for (let y = loY; y <= hiY; y += 1) {
      for (let x = lo; x <= hi; x += 1) {
        const cell = idx(x, y, grid);
        const fall = world.falls[cell] ?? Infinity;
        const due = fall - since;
        const want = due > 0 && due < ZONE_WARN && world.cells[cell] !== CELL.zone;

        if (want && !this.warned.has(cell)) {
          this.warned.add(cell);
        }

        if (want) {
          const pulse = 0.85 + 0.15 * Math.sin(now * 14);
          this.warn.set(x, y, x, 0, y, pulse, 1, pulse);
        } else if (this.warned.has(cell)) {
          this.warned.delete(cell);
          this.warn.hide(x, y);
        }
      }
    }

    for (const cell of this.warned) {
      const x = cell % grid;
      const y = Math.trunc(cell / grid);

      if (x < lo || x > hi || y < loY || y > hiY) {
        this.warned.delete(cell);
        this.warn.hide(x, y);
      }
    }
  }

  private drawFalling(now: number) {
    for (let i = this.falling.length - 1; i >= 0; i -= 1) {
      const f = this.falling[i];

      if (!f) {
        continue;
      }

      const t = now - f.at;
      const fallT = 0.32;

      if (t < fallT) {
        const k = t / fallT;
        this.setZone(f.x, f.y, 1, 3.2 * (1 - k * k));
      } else if (t < fallT + 0.3) {
        this.bury(f.x, f.y);
        const k = (t - fallT) / 0.3;
        const squash = 1 - Math.sin(k * Math.PI) * 0.22 * (1 - k);
        const r = hash2(f.x, f.y, 7);
        const s = 1 + r * 0.03;
        this.zone.set(
          f.x,
          f.y,
          f.x,
          0,
          f.y,
          s * (2 - squash),
          squash,
          s * (2 - squash),
          (r - 0.5) * 0.08,
        );
      } else {
        this.setZone(f.x, f.y, 1);
        this.falling.splice(i, 1);
      }
    }
  }

  private drawFins(now: number) {
    for (const fin of this.fins) {
      const { pool } = fin;
      const long = Math.max(pool.w, pool.h);
      const t = (Math.sin(now * 0.35 + fin.phase) * 0.5 + 0.5) * (long - 1);
      const dir = Math.cos(now * 0.35 + fin.phase) >= 0 ? 1 : -1;

      if (pool.w >= pool.h) {
        fin.mesh.position.set(pool.x + t, WATER_Y + 0.1, pool.y + (pool.h - 1) / 2);
        fin.mesh.rotation.y = dir > 0 ? 0 : Math.PI;
      } else {
        fin.mesh.position.set(pool.x + (pool.w - 1) / 2, WATER_Y + 0.1, pool.y + t);
        fin.mesh.rotation.y = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      }
    }
  }

  /** Paints a scorch mark on every cell of a blast (first burn only). */
  scorchCells(cells: number[]) {
    for (const cell of cells) {
      const x = cell % this.grid;
      const y = Math.trunc(cell / this.grid);

      if (this.scorch.has(x, y) || this.world?.cells[cell] === CELL.water) {
        continue;
      }

      const r = hash2(x, y, 21);

      if (r < 0.3) {
        continue;
      }

      const s = 0.9 + hash2(x, y, 22) * 0.9;
      this.scorch.set(
        x,
        y,
        x + (hash2(x, y, 4) - 0.5) * 0.4,
        0,
        y + (hash2(y, x, 5) - 0.5) * 0.4,
        s,
        1,
        s,
        r * Math.PI * 2,
      );
    }
  }

  /** Re-place a cell's block (a guest catching up, a grave going down). */
  refresh(cell: number, kind: number) {
    const x = cell % this.grid;
    const y = Math.trunc(cell / this.grid);
    this.crates.hide(x, y);

    if (kind === CELL.crate) {
      this.placeCell(x, y, kind);
    }
  }
}
