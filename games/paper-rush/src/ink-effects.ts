import {
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from "three";
import type { Point } from "./sim.ts";
import type { Box } from "./map.ts";
import { HALF_X, HALF_Z } from "./map.ts";

export const ink = 0x13_19_41;
export const white = 0xff_fb_e6;
export const gold = 0xff_ae_19;
export const jade = 0x00_ab_7f;
export const turn = Math.PI * 2;
const palette = new Map<number, Color>();

const pigment = (hex: number) => {
  const stored = palette.get(hex);

  if (stored) {
    return stored;
  }

  const paint = new Color(hex);
  palette.set(hex, paint);

  return paint;
};

export class InkBatch {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  readonly eye = new Vector3();
  private readonly positions: Float32BufferAttribute;
  private readonly colors: Float32BufferAttribute;
  private count = 0;
  private readonly origin = new Vector3();
  private readonly u = new Vector3();
  private readonly v = new Vector3();
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly axis = new Vector3();
  private readonly side = new Vector3();

  constructor(budget: number) {
    const geometry = new BufferGeometry();
    this.positions = new Float32BufferAttribute(new Float32Array(budget * 3), 3).setUsage(
      DynamicDrawUsage,
    );
    this.colors = new Float32BufferAttribute(new Float32Array(budget * 4), 4).setUsage(
      DynamicDrawUsage,
    );
    geometry.setAttribute("position", this.positions);
    geometry.setAttribute("color", this.colors);

    const material = new MeshBasicMaterial({
      depthWrite: false,
      side: DoubleSide,
      transparent: true,
      vertexColors: true,
    });

    material.forceSinglePass = true;
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  begin(eye: Point, yaw: number, pitch: number) {
    this.count = 0;
    this.eye.copy(eye);
    this.right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    this.up.set(Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch));
  }

  finish() {
    this.mesh.visible = this.count > 0;
    this.mesh.geometry.setDrawRange(0, this.count);

    if (this.count === 0) {
      return;
    }

    for (const attribute of [this.positions, this.colors]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, this.count * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }

  face(point: Point, size: number, angle = 0, tilt = 1) {
    const c = Math.cos(angle) * size;
    const s = Math.sin(angle) * size;
    this.origin.copy(point);
    this.u.copy(this.right).multiplyScalar(c).addScaledVector(this.up, s).multiplyScalar(tilt);
    this.v.copy(this.up).multiplyScalar(c).addScaledVector(this.right, -s);
  }

  surface(point: Point, normal: Vector3, size: number, spin: number) {
    this.origin.copy(point).addScaledVector(normal, 0.011);

    if (normal.y) {
      this.u.set(1, 0, 0);
    } else {
      this.u.set(normal.z, 0, -normal.x);
    }

    this.u.applyAxisAngle(normal, spin).multiplyScalar(size);
    this.v.crossVectors(normal, this.u);
  }

  private vertex(x: number, y: number, c: Color, alpha: number) {
    const { u, v, origin, count } = this;
    this.positions.setXYZ(
      count,
      origin.x + u.x * x + v.x * y,
      origin.y + u.y * x + v.y * y,
      origin.z + u.z * x + v.z * y,
    );
    this.colors.setXYZW(count, c.r, c.g, c.b, alpha);
    this.count += 1;
  }

  triangle(
    color: number,
    opacity: number,
    x: number,
    y: number,
    a: number,
    b: number,
    c: number,
    d: number,
  ) {
    if (this.count + 3 > this.positions.count) {
      return;
    }

    const paint = pigment(color);
    this.vertex(x, y, paint, opacity);
    this.vertex(a, b, paint, opacity);
    this.vertex(c, d, paint, opacity);
  }

  bar(color: number, opacity: number, rx: number, ry: number) {
    this.triangle(color, opacity, -rx, -ry, rx, -ry, rx, ry);
    this.triangle(color, opacity, -rx, -ry, rx, ry, -rx, ry);
  }

  fold(base: Vector3, edge: Vector3, tip: Vector3, tint: number, alpha: number) {
    this.origin.copy(base);
    this.u.subVectors(edge, base);
    this.v.subVectors(tip, base);
    this.triangle(ink, alpha, -0.045, -0.034, 1.075, -0.034, -0.018, 1.06);
    this.triangle(tint, alpha, 0, 0, 1, 0, 0, 1);
    this.triangle(white, alpha * 0.89, 0, 0, 0.38, 0.04, 0, 1);
    this.triangle(ink, alpha * 0.73, 0.36, 0.04, 0.42, 0.04, 0, 1);
  }

  filament(from: Vector3, to: Vector3, width: number, end: number, tint: number, alpha: number) {
    this.stroke(from, to, width * 1.42, end * 1.42, ink, alpha * 0.89);
    this.stroke(from, to, width, end, tint, alpha);
    this.stroke(from, to, width * 0.33, end * 0.33, white, alpha);
  }

  stroke(from: Vector3, to: Vector3, width: number, end: number, color: number, alpha: number) {
    this.origin.copy(from);
    this.u.subVectors(to, from);
    this.axis.subVectors(this.eye, from);
    this.side.crossVectors(this.u, this.axis).normalize();
    this.v.copy(this.side);
    this.triangle(color, alpha, 0, -width, 1, -end, 1, end);
    this.triangle(color, alpha, 0, -width, 1, end, 0, width);
  }

  star(point: Point, radius: number, color: number, alpha: number, spin: number) {
    this.face(point, radius, spin);

    for (let i = 0; i < 9; i += 1) {
      const angle = (i * turn) / 9;
      const x = Math.cos(angle);
      const y = Math.sin(angle);
      const reach = i % 2 === 0 ? 1 : 0.59;
      this.triangle(ink, alpha, -0.25 * y, 0.25 * x, x * reach, y * reach, 0.25 * y, -0.25 * x);
      this.triangle(
        color,
        alpha,
        -0.17 * y,
        0.17 * x,
        x * reach * 0.85,
        y * reach * 0.85,
        0.17 * y,
        -0.17 * x,
      );
    }

    this.triangle(white, alpha, 0, -0.49, -0.38, 0.23, 0.4, 0.16);
    this.triangle(white, alpha, -0.33, -0.25, 0, 0.45, 0.32, -0.26);
  }

  puncture(
    point: Point,
    normal: Vector3,
    radius: number,
    tint: number,
    opacity: number,
    spin: number,
  ) {
    this.surface(point, normal, radius, spin);
    this.triangle(ink, opacity, -1, 0.53, 0.47, -0.61, 0.32, 0.18);
    this.triangle(ink, opacity, -0.66, -0.58, 0.8, 0.24, -0.08, 0.36);
    this.triangle(tint, opacity, -0.42, 0.19, 0.16, -0.31, 0.31, 0.07);
    this.triangle(white, opacity, 0.16, -0.31, 0.57, -0.12, 0.32, 0.18);
    this.triangle(ink, opacity, -0.65, 0.18, -1.67, -0.17, -1.32, -0.2);
    this.triangle(tint, opacity, 0.61, 0.17, 1.25, 0.81, 1.16, 0.49);
    this.triangle(tint, opacity, -0.46, 0.75, -0.33, 0.76, -0.35, 0.93);
  }
}

export const surfaceNormal = (p: Point, n: Vector3, boxes: Box[]) => {
  const { x, y, z } = p;
  const ax = Math.abs(x);
  const az = Math.abs(z);

  if (y < 0.001) {
    return n.set(0, 1, 0);
  }

  if (az > HALF_Z - 0.001 && y < (ax < 7 ? 7 : 3.2)) {
    return n.set(0, 0, -Math.sign(z));
  }

  const sideHeight = az > 21 ? 3.2 : 4.1;

  if (ax > HALF_X - 0.001 && y < (az < 11 ? 2.2 : sideHeight)) {
    return n.set(-Math.sign(x), 0, 0);
  }

  for (const box of boxes) {
    if (
      x < box.minX - 0.001 ||
      x > box.maxX + 0.001 ||
      z < box.minZ - 0.001 ||
      z > box.maxZ + 0.001 ||
      y > box.height + 0.001
    ) {
      continue;
    }

    if (y >= box.height - 0.001) {
      return n.set(0, 1, 0);
    }

    if (x <= box.minX + 0.001) {
      return n.set(-1, 0, 0);
    }

    if (x >= box.maxX - 0.001) {
      return n.set(1, 0, 0);
    }

    if (z <= box.minZ + 0.001) {
      return n.set(0, 0, -1);
    }

    if (z >= box.maxZ - 0.001) {
      return n.set(0, 0, 1);
    }
  }

  return null;
};
