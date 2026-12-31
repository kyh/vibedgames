import * as THREE from "three";

/** A painted mesh put together corner by corner. */
export class Sheet {
  private readonly spots: number[] = [];
  private readonly colors: number[] = [];
  private readonly index: number[] = [];

  get count() {
    return this.spots.length / 3;
  }

  spot(x: number, y: number, z: number, color: THREE.Color) {
    this.spots.push(x, y, z);
    this.colors.push(color.r, color.g, color.b);
  }

  tri(a: number, b: number, c: number) {
    this.index.push(a, b, c);
  }

  quad(a: number, b: number, c: number, d: number) {
    this.index.push(a, b, c, b, d, c);
  }

  done(flat = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.spots, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    g.setIndex(this.index);

    if (flat) {
      const up = Float32Array.from(this.spots, (_, i) => (i % 3 === 1 ? 1 : 0));
      g.setAttribute("normal", new THREE.BufferAttribute(up, 3));
    } else {
      g.computeVertexNormals();
    }

    return g;
  }
}
