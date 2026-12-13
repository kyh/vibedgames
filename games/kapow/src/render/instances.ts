import * as THREE from "three";

/**
 * Many copies of one mesh keyed by board cell, split into square chunks so
 * the camera culls whole chunks it cannot see. Each cell holds at most one
 * copy; `set` places it, `hide` takes it away.
 */
export class CellInstances {
  readonly group = new THREE.Group();
  private readonly chunks: THREE.InstancedMesh[] = [];
  private readonly slot: Int32Array;
  private readonly owner: Int32Array[];
  private readonly used: number[];
  private readonly free: number[][];
  private readonly across: number;
  private readonly matrix = new THREE.Matrix4();
  private readonly hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly colour = new THREE.Color();
  readonly span: number;
  readonly origin: number;
  readonly chunk: number;

  /**
   * `span` cells across the area (it may be wider than the board, for the
   * apron), `origin` the cell coordinate of its corner, `chunk` cells per
   * chunk side, `per` copies a chunk can hold.
   */
  constructor(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    span: number,
    origin: number,
    chunk = 8,
    options: {
      shadows?: boolean;
      receive?: boolean;
      layer?: number;
      coloured?: boolean;
      per?: number;
    } = {},
  ) {
    this.span = span;
    this.origin = origin;
    this.chunk = chunk;
    this.across = Math.ceil(span / chunk);
    const per = options.per ?? chunk * chunk;
    this.slot = new Int32Array(span * span).fill(-1);
    this.owner = [];
    this.used = [];
    this.free = [];

    for (let cy = 0; cy < this.across; cy += 1) {
      for (let cx = 0; cx < this.across; cx += 1) {
        const mesh = new THREE.InstancedMesh(geometry, material, per);
        mesh.count = 0;
        mesh.castShadow = options.shadows === true;
        mesh.receiveShadow = options.receive === true;

        if (options.layer !== undefined) {
          mesh.layers.set(options.layer);
        }

        if (options.coloured === true) {
          mesh.instanceColor = new THREE.InstancedBufferAttribute(
            new Float32Array(per * 3).fill(1),
            3,
          );
        }

        const half = chunk / 2;

        const centre = new THREE.Vector3(
          origin + cx * chunk + half - 0.5,
          1,
          origin + cy * chunk + half - 0.5,
        );

        mesh.geometry = geometry;
        mesh.boundingSphere = new THREE.Sphere(centre, half * 1.5 + 3);
        this.chunks.push(mesh);
        this.owner.push(new Int32Array(per).fill(-1));
        this.used.push(0);
        this.free.push([]);
        this.group.add(mesh);
      }
    }
  }

  private chunkOf(x: number, y: number) {
    const lx = x - this.origin;
    const ly = y - this.origin;

    return Math.floor(ly / this.chunk) * this.across + Math.floor(lx / this.chunk);
  }

  private key(x: number, y: number) {
    return (y - this.origin) * this.span + (x - this.origin);
  }

  has(x: number, y: number) {
    return (this.slot[this.key(x, y)] ?? -1) !== -1;
  }

  /** Places (or moves) the copy at cell (x, y) with a full matrix. */
  setMatrix(x: number, y: number, matrix: THREE.Matrix4, colour?: THREE.ColorRepresentation) {
    const lx = x - this.origin;
    const ly = y - this.origin;

    if (lx < 0 || ly < 0 || lx >= this.span || ly >= this.span) {
      return;
    }

    const k = this.key(x, y);
    const c = this.chunkOf(x, y);
    const mesh = this.chunks[c];
    const owner = this.owner[c];

    if (!mesh || !owner) {
      return;
    }

    let s = this.slot[k] ?? -1;

    if (s === -1) {
      const recycled = this.free[c]?.pop();
      s = recycled ?? this.used[c] ?? 0;

      if (recycled === undefined) {
        if (s >= owner.length) {
          return;
        }

        this.used[c] = s + 1;
        mesh.count = Math.max(mesh.count, s + 1);
      }

      this.slot[k] = s;
      owner[s] = k;
    }

    mesh.setMatrixAt(s, matrix);
    mesh.instanceMatrix.needsUpdate = true;

    if (colour !== undefined && mesh.instanceColor) {
      mesh.setColorAt(s, this.colour.set(colour));
      mesh.instanceColor.needsUpdate = true;
    }
  }

  set(
    x: number,
    y: number,
    px: number,
    py: number,
    pz: number,
    sx = 1,
    sy = 1,
    sz = 1,
    rot = 0,
    colour?: THREE.ColorRepresentation,
  ) {
    this.matrix.makeRotationY(rot);
    this.matrix.scale(new THREE.Vector3(sx, sy, sz));
    this.matrix.setPosition(px, py, pz);
    this.setMatrix(x, y, this.matrix, colour);
  }

  hide(x: number, y: number) {
    const lx = x - this.origin;
    const ly = y - this.origin;

    if (lx < 0 || ly < 0 || lx >= this.span || ly >= this.span) {
      return;
    }

    const k = this.key(x, y);
    const s = this.slot[k] ?? -1;

    if (s === -1) {
      return;
    }

    const c = this.chunkOf(x, y);
    const mesh = this.chunks[c];

    if (!mesh) {
      return;
    }

    mesh.setMatrixAt(s, this.hidden);
    mesh.instanceMatrix.needsUpdate = true;
    this.slot[k] = -1;
    this.free[c]?.push(s);
  }

  clear() {
    this.slot.fill(-1);

    for (const [c, mesh] of this.chunks.entries()) {
      mesh.count = 0;
      this.used[c] = 0;
      this.free[c] = [];
    }
  }

  dispose() {
    for (const mesh of this.chunks) {
      mesh.dispose();
    }
  }
}
