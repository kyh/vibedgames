import * as THREE from "three";

type Point = [number, number, number];

type Tint = number;

export class Part {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];

  private append(
    geometry: THREE.BufferGeometry,
    tint: Tint,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    geometry.computeBoundingBox();
    const bounds = geometry.boundingBox;

    if (!bounds) {
      throw new Error("Missing geometry bounds");
    }

    const height = Math.max(0.01, bounds.max.y - bounds.min.y);
    const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    const pos = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const color = new THREE.Color(tint);
    const offset = this.positions.length / 3;
    const points = geometry.getAttribute("position");

    for (let i = 0; i < points.count; i += 1) {
      pos.fromBufferAttribute(points, i);
      const light = 0.56 + (0.52 * (pos.y - bounds.min.y)) / height;
      pos.applyQuaternion(rotation);
      normal.fromBufferAttribute(geometry.getAttribute("normal"), i).applyQuaternion(rotation);
      this.positions.push(pos.x + x, pos.y + y, pos.z + z);
      this.normals.push(normal.x, normal.y, normal.z);
      this.colors.push(color.r * light, color.g * light, color.b * light);
    }

    const { index } = geometry;

    for (let i = 0; i < (index?.count ?? points.count); i += 1) {
      this.indices.push(offset + (index ? index.getX(i) : i));
    }
  }

  orb(
    c: Tint,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rz = 0,
    rx = 0,
    n = 10,
  ) {
    this.append(
      new THREE.SphereGeometry(1, n, Math.max(5, Math.floor(n * 0.6))).scale(w, h, d),
      c,
      x,
      y,
      z,
      rx,
      0,
      rz,
    );
  }

  band(
    c: Tint,
    x: number,
    y: number,
    z: number,
    top: number,
    bottom: number,
    h: number,
    depth = 1,
    rz = 0,
    rx = 0,
    n = 12,
  ) {
    this.append(
      new THREE.CylinderGeometry(top, bottom, h, n).scale(1, 1, depth),
      c,
      x,
      y,
      z,
      rx,
      0,
      rz,
    );
  }

  gem(c: Tint, x: number, y: number, z: number, w: number, h: number, d: number, rz = 0, rx = 0) {
    this.append(new THREE.OctahedronGeometry().scale(w, h, d), c, x, y, z, rx, 0, rz);
  }

  rod(c: Tint, r: number, a: Point, b: Point, endRadius = r) {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const direction = to.clone().sub(from);
    const centre = from.lerp(to, 0.5);

    const geometry = new THREE.CylinderGeometry(
      endRadius,
      r,
      direction.length(),
      7,
    ).applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()),
    );

    this.append(geometry, c, centre.x, centre.y, centre.z);
  }

  plate(c: Tint, points: [number, number][], z: number, depth: number, bevel = 0.45) {
    const outline = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));

    const geo = new THREE.ExtrudeGeometry(outline, {
      depth,
      bevelSegments: 1,
      bevelSize: bevel,
      bevelThickness: bevel,
    });

    this.append(geo, c, 0, 0, z);
  }

  finish() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.indices);

    return geometry;
  }
}
