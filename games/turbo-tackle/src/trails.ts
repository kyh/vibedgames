import * as THREE from "three";

const count = 32;
const stride = 12;
const bands = [-1, -0.42, -0.24, 0.24, 0.42, 1];

export class Wake {
  private readonly history = Array.from({ length: count }, () => ({
    point: new THREE.Vector3(),
    time: 0,
  }));
  private readonly positions = new THREE.BufferAttribute(new Float32Array(count * stride * 3), 3);
  private readonly paint = new THREE.BufferAttribute(new Float32Array(count * stride * 4), 4);
  private readonly mid = new THREE.Vector3();
  private readonly delta = new THREE.Vector3();
  private readonly edge = new THREE.Color();
  private readonly light = new THREE.Color();
  private readonly tint = new THREE.Color();
  private readonly geometry = new THREE.BufferGeometry();
  private used = 0;
  private first = 0;
  private cutoff = 0;
  readonly mesh = new THREE.Mesh(
    this.geometry,
    new THREE.MeshBasicMaterial({
      depthWrite: false,
      side: THREE.DoubleSide,
      transparent: true,
      vertexColors: true,
    }),
  );
  private readonly width: number;
  private readonly duration: number;
  constructor(width: number, duration: number) {
    this.width = width;
    this.duration = duration;
    const index = [];

    for (let i = 0; i < count - 1; i += 1) {
      for (let k = 0; k < stride; k += 1) {
        if ((k + 1) % 6 === 0) {
          continue;
        }

        const a = i * stride + k;
        index.push(a, a + 1, a + stride, a + stride, a + 1, a + stride + 1);
      }
    }

    this.positions.setUsage(THREE.DynamicDrawUsage);
    this.paint.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setIndex(index);
    this.geometry.setAttribute("position", this.positions);
    this.geometry.setAttribute("color", this.paint);
    this.mesh.frustumCulled = false;
    this.mesh.material.forceSinglePass = true;
    this.clear();
  }

  clear() {
    this.used = 0;
    this.cutoff = 0;
    this.mesh.visible = false;
  }

  private sample(offset: number) {
    return this.history[(this.first + offset) % count];
  }

  private add(p: THREE.Vector3, t: number) {
    const last = this.sample(0);

    if (this.used && last && t - last.time > this.duration) {
      this.clear();
    }

    const anchor = this.sample(1);

    if (this.used < 2 || !last || !anchor || last.point.distanceToSquared(anchor.point) > 1.6) {
      this.first = (this.first + count - 1) % count;
      this.used = Math.min(count, this.used + 1);
    }

    const slot = this.sample(0);

    if (slot) {
      slot.point.copy(p);
      slot.time = t;
    }
  }

  update(p: THREE.Vector3, t: number, active: boolean, team: number) {
    const fade = 0.12;

    if (active) {
      this.cutoff = t + fade;
    } else if (t >= this.cutoff) {
      this.clear();

      return;
    }

    this.mesh.material.opacity = Math.min(1, (this.cutoff - t) / fade);
    this.add(p, t);
    this.edge.set(team === 0 ? "#0d4fff" : "#f01d32");
    this.light.set(team === 0 ? "#38f8ff" : "#ffb124");
    let rows = 0;

    for (let i = 0; i < this.used; i += 1) {
      const node = this.sample(i);

      if (!node || t - node.time > this.duration) {
        break;
      }

      const prev = this.sample(Math.max(0, i - 1)) ?? node;
      const next = this.sample(Math.min(this.used - 1, i + 1)) ?? node;
      this.delta.subVectors(prev.point, next.point).normalize();
      this.mid.copy(node.point);

      if (i > 0 && i < this.used - 1) {
        this.mid
          .multiplyScalar(0.6)
          .addScaledVector(prev.point, 0.2)
          .addScaledVector(next.point, 0.2);
      }

      const freshness = 1 - (t - node.time) / this.duration;
      const radius = this.width * freshness * (i === this.used - 1 ? 0 : 1);
      const side = Math.atan2(this.delta.z, this.delta.x);
      this.row(i, side, radius, freshness);
      rows += 1;
    }

    this.used = rows;
    this.mesh.visible = rows >= 2;

    if (!this.mesh.visible) {
      return;
    }

    this.geometry.setDrawRange(0, (rows - 1) * 60);
    this.positions.needsUpdate = true;
    this.paint.needsUpdate = true;
  }

  private row(row: number, angle: number, radius: number, f: number) {
    for (let k = 0; k < stride; k += 1) {
      const offset = bands[k % 6] ?? 0;
      const v = row * stride + k;
      const vertical = k >= 6;
      const span = offset * radius;
      const dx = vertical ? 0 : -Math.sin(angle) * span;
      const dz = vertical ? 0 : Math.cos(angle) * span;
      this.positions.setXYZ(
        v,
        this.mid.x + dx,
        this.mid.y + (vertical ? span : 0),
        this.mid.z + dz,
      );
      const center = Math.abs(offset) < 0.3;
      const outside = Math.abs(offset) > 0.9;
      this.tint.copy(this.edge).lerp(this.light, center ? 1 : f * 0.8);

      if (center) {
        this.tint.lerp(white, f * f);
      }

      this.paint.setXYZW(v, this.tint.r, this.tint.g, this.tint.b, (outside ? 0.1 : 0.9) * f);
    }
  }
}

const white = new THREE.Color("#fffee9");
