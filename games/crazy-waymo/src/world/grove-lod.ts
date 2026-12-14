import * as THREE from "three";

const gridCoord = (x: number) => Math.round(x * 5);

export const groveProxy = (geometry: THREE.BufferGeometry) => {
  const { index } = geometry;

  if (!index || index.count < 900) {
    return null;
  }

  const p = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  const remap = new Uint32Array(p.count);
  const grid = new Map<string, number>();

  for (let i = 0; i < p.count; i += 1) {
    remap[i] = i;

    if (p.getY(i) < 0.18 || (uv.getX(i) > 0.77 && uv.getX(i) < 0.83 && uv.getY(i) < 0.25)) {
      continue;
    }

    const key = [
      gridCoord(p.getX(i)),
      gridCoord(p.getY(i)),
      gridCoord(p.getZ(i)),
      gridCoord(uv.getX(i)),
      gridCoord(uv.getY(i)),
    ].join(",");

    const j = grid.get(key);

    if (j === undefined) {
      grid.set(key, i);
    } else {
      remap[i] = j;
    }
  }

  const reduced: number[] = [];
  const vertex = (i: number) => remap[index.getX(i)] ?? index.getX(i);

  for (let i = 0; i < index.count; i += 3) {
    const a = vertex(i);
    const b = vertex(i + 1);
    const c = vertex(i + 2);

    if (a !== b && b !== c && a !== c) {
      reduced.push(a, b, c);
    }
  }

  if (reduced.length < 3 || reduced.length > index.count * 0.85) {
    return null;
  }

  const proxy = new THREE.BufferGeometry();

  for (const [name, attr] of Object.entries(geometry.attributes)) {
    proxy.setAttribute(name, attr);
  }

  proxy.setIndex(reduced);

  return proxy;
};

interface GroveInstance {
  mesh: THREE.BatchedMesh;
  id: number;
  near: number;
  far: number;
}

export class GroveLod {
  private readonly cells = new Map<number, { far: boolean; items: GroveInstance[] }>();
  clear() {
    this.cells.clear();
  }

  register(key: number, item: GroveInstance) {
    let cell = this.cells.get(key);

    if (!cell) {
      cell = { far: false, items: [] };
      this.cells.set(key, cell);
    }

    cell.items.push(item);
  }

  update(key: number, distance: number, scale: number) {
    const cell = this.cells.get(key);

    if (!cell) {
      return;
    }

    const far = distance > 95 + 90 * scale + (cell.far ? -12 : 12);

    if (far === cell.far) {
      return;
    }

    cell.far = far;

    for (const item of cell.items) {
      item.mesh.setGeometryIdAt(item.id, far ? item.far : item.near);
    }
  }
}
