import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from "three";

type Point = [number, number, number];

export class Scenery {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];
  private readonly tint = new Color();

  face(color: string, a: Point, b: Point, c: Point, d?: Point) {
    const index = this.positions.length / 3;
    const { r, g, b: blue } = this.tint.set(color);
    this.indices.push(index, index + 1, index + 2);
    this.positions.push(...a, ...b, ...c);
    this.colors.push(r, g, blue, r, g, blue, r, g, blue);

    if (d) {
      this.indices.push(index, index + 2, index + 3);
      this.positions.push(...d);
      this.colors.push(r, g, blue);
    }
  }

  bar(center: Point, span: Point, color: string, underside: string, cap = color) {
    const [x, y, z] = center;
    const [w, h, d] = span;
    const l = x - w / 2;
    const r = l + w;
    const low = y - h / 2;
    const high = low + h;
    const near = z - d / 2;
    const far = near + d;
    this.face(color, [r, low, near], [r, low, far], [r, high, far], [r, high, near]);
    this.face(color, [l, low, near], [l, low, far], [l, high, far], [l, high, near]);
    this.face(underside, [l, low, near], [r, low, near], [r, high, near], [l, high, near]);
    this.face(underside, [l, low, far], [r, low, far], [r, high, far], [l, high, far]);
    this.face(underside, [l, low, near], [r, low, near], [r, low, far], [l, low, far]);
    this.face(cap, [l, high, near], [r, high, near], [r, high, far], [l, high, far]);
  }

  beam(start: Point, end: Point, width: number, color: string, shadow = color) {
    const along = new Vector3()
      .fromArray(end)
      .sub(new Vector3(...start))
      .normalize();

    const up = Math.abs(along.y) > 0.95 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);

    const normal = new Vector3()
      .crossVectors(along, up)
      .normalize()
      .multiplyScalar(width / 2);

    up.crossVectors(normal, along);

    const stroke = ({ x, y, z }: Vector3, tint: string) => {
      this.face(
        tint,
        [start[0] + x, start[1] + y, start[2] + z],
        [end[0] + x, end[1] + y, end[2] + z],
        [end[0] - x, end[1] - y, end[2] - z],
        [start[0] - x, start[1] - y, start[2] - z],
      );
    };

    stroke(up, color);
    stroke(normal, shadow);
  }

  mesh() {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.indices);

    return new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide, vertexColors: true }));
  }
}
