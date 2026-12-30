import * as THREE from "three";
import { NET_X } from "./sport.ts";
import type { Car, MatchEvent, Team } from "./sim.ts";

const tau = 2 * Math.PI;
const poolSize = 320;

const palette = [
  "#ffdc48",
  "#fffadd",
  "#219aff",
  "#5cfaff",
  "#ff3834",
  "#ffac2e",
  "#95e458",
  "#e2fa8d",
].map((value) => new THREE.Color(value));

const teamColor = (team: Team | null) => (team === null ? 0 : team * 2 + 2);

const kinds = {
  blast: { gravity: 64, length: 7, size: 1.4 },
  chip: { gravity: 175, length: 1.4, size: 0.75 },
  confetti: { gravity: 164, length: 1.9, size: 1.7 },
  flash: { gravity: 36, length: 4.5, size: 1 },
  glitter: { gravity: 78, length: 1.7, size: 1.1 },
};

type Kind = keyof typeof kinds;

const fragment = () => ({
  age: 0,
  color: 0,
  delay: 0,
  duration: 0,
  kind: kinds.chip,
  p: new THREE.Vector3(),
  v: new THREE.Vector3(),
});

const makeWave = () => {
  const material = new THREE.MeshBasicMaterial({
    depthWrite: false,
    side: THREE.DoubleSide,
    transparent: true,
  });

  material.forceSinglePass = true;
  const mesh = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48), material);
  mesh.visible = false;

  return { age: 0, duration: 0, mesh, radius: 0 };
};

export class Bursts {
  readonly root = new THREE.Group();
  private readonly pool = Array.from({ length: poolSize }, fragment);
  private readonly waves = Array.from({ length: 8 }, makeWave);
  private readonly mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(),
    new THREE.MeshBasicMaterial(),
    poolSize,
  );
  private readonly unit = new THREE.Object3D();
  private readonly tint = new THREE.Color();
  private cursor = 0;
  private nextWave = 0;
  private seed = 123;
  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.root.add(this.mesh, ...this.waves.map((w) => w.mesh));
  }

  get count() {
    return this.mesh.count;
  }

  clear() {
    this.mesh.count = 0;

    for (const p of this.pool) {
      p.duration = 0;
    }

    for (const wave of this.waves) {
      wave.mesh.visible = false;
    }

    this.seed = 123;
    this.cursor = 0;
    this.nextWave = 0;
  }

  private random() {
    this.seed = (this.seed * 16_807) % 2_147_483_647;

    return this.seed / 2_147_483_647;
  }

  private spawn(
    kind: Kind,
    color: number,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    delay = 0,
  ) {
    const p = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % poolSize;

    if (!p) {
      return;
    }

    p.kind = kinds[kind];
    p.p.set(x, y, z);
    p.v.set(vx, vy, vz);
    p.color = color;
    p.duration = life;
    p.age = 0;
    p.delay = delay;
  }

  private wave(
    e: MatchEvent,
    r: number,
    duration: number,
    delay: number,
    upright: boolean,
    color: number,
  ) {
    const wave = this.waves[this.nextWave];
    this.nextWave = (this.nextWave + 1) % this.waves.length;

    if (!wave) {
      return;
    }

    wave.age = -delay;
    wave.duration = duration;
    wave.radius = r;
    const { mesh } = wave;
    mesh.visible = true;
    mesh.material.opacity = 0;
    mesh.material.color.copy(palette[color] ?? this.tint);
    mesh.position.set(e.x, 0.44, e.y);
    mesh.rotation.set(-Math.PI / 2, 0, 0);

    if (upright) {
      mesh.rotation.set(0, Math.PI / 2, 0);
      mesh.position.set(e.x, e.z + 10, e.y);
    }
  }

  private goal(e: MatchEvent) {
    const side = e.x > NET_X ? -1 : 1;
    const color = teamColor(e.team);
    this.wave(e, 47, 0.4, 0, true, 1);
    this.wave(e, 66, 0.53, 0.09, true, color + 1);
    this.wave(e, 260, 0.8, 0, false, color + 1);

    for (let i = 0; i < 40; i += 1) {
      const angle = (i * tau) / 40;
      const speed = 65 + this.random() * 126;
      this.spawn(
        "blast",
        i % 3 ? color + 1 : 1,
        e.x,
        e.z + 10,
        e.y,
        side * (25 + this.random() * 50),
        Math.sin(angle) * speed,
        Math.cos(angle) * speed,
        0.23 + this.random() * 0.22,
      );
    }

    for (let i = 0; i < 178; i += 1) {
      const post = i % 2 ? 1 : -1;

      const tint =
        i % 4 === 0 ? Math.floor(this.random() * 2) : color + Math.floor(this.random() * 2);

      this.spawn(
        "confetti",
        tint,
        e.x + side * 10,
        2,
        e.y + post * 26,
        side * (12 + this.random() * 58),
        81 + this.random() * 79,
        post * (this.random() - 0.36) * 85,
        0.66 + this.random() * 0.73,
        0.035 + this.random() * 0.33 + (i % 3 === 0 ? 0.32 : 0),
      );
    }
  }

  emit(e: MatchEvent) {
    if (e.type === "goal") {
      this.goal(e);

      return;
    }

    const hit = e.type === "hit";
    const pickup = e.type === "pad";
    const jump = e.type === "jump";
    const dash = e.type === "dash";
    const tint = teamColor(e.team);

    if (hit && e.power > 0.54) {
      this.wave(e, 24 + e.power * 15, 0.29, 0, false, tint + 1);
    }

    if (pickup) {
      this.wave(e, 22, 0.24, 0, false, 0);
    }

    if (jump || dash) {
      this.wave(e, dash ? 30 : 18, 0.21, 0, false, tint + 1);
    }

    const amount = hit ? Math.ceil(6 + e.power * 13) : 10;

    for (let i = 0; i < amount; i += 1) {
      const a = ((i + this.random() * 0.3) * tau) / amount;
      const x = Math.cos(a);
      const z = Math.sin(a);

      if (jump) {
        this.spawn(
          "chip",
          6 + (i % 2),
          e.x + x * 10,
          0.7,
          e.y + z * 8,
          x * 24,
          18 + this.random() * 17,
          z * 24,
          0.35,
        );
      } else if (pickup) {
        this.spawn(
          "glitter",
          i % 2,
          e.x + x * 7,
          4,
          e.y + z * 7,
          x * 14,
          25 + this.random() * 46,
          z * 14,
          0.22 + this.random() * 0.21,
        );
      } else {
        const speed = (20 + this.random() * 58) * e.power;
        const y = hit ? e.z + 10 : e.z + 4;
        this.spawn(
          "flash",
          i % 3 ? tint + (i % 2) : 1,
          e.x + x * 7,
          y,
          e.y + z * 7,
          x * speed,
          (this.random() - 0.15) * 84,
          z * speed,
          0.14 + this.random() * 0.16,
        );
      }
    }
  }

  shed(c: Car) {
    for (let i = 0; i < 2; i += 1) {
      this.spawn(
        "glitter",
        i ? teamColor(c.team) + 1 : 0,
        c.x + (this.random() - 0.5) * 12,
        c.z + 4 + this.random() * 8,
        c.y + (this.random() - 0.5) * 12,
        c.vx * 0.25,
        10 + this.random() * 20,
        c.vy * 0.25,
        0.25 + this.random() * 0.3,
      );
    }
  }

  turf(c: Car, landing: boolean) {
    const x = Math.cos(c.angle);
    const z = Math.sin(c.angle);
    const n = landing ? 14 : 2;

    for (let i = 0; i < n; i += 1) {
      const f = landing ? (this.random() - 0.5) * 25 : -10;
      const s = i % 2 ? 8 : -8;
      this.spawn(
        "chip",
        6 + (i % 2),
        c.x + x * f - z * s,
        1,
        c.y + z * f + x * s,
        (this.random() - 0.5) * 47,
        12 + this.random() * 21,
        (this.random() - 0.5) * 47,
        0.16 + this.random() * 0.16,
      );
    }
  }

  update(dt: number) {
    for (const w of this.waves) {
      if (!w.mesh.visible) {
        continue;
      }

      w.age += dt;

      if (w.age < 0) {
        continue;
      }

      const f = Math.max(0, 1 - w.age / w.duration);
      w.mesh.scale.setScalar((1 - 0.86 * f * f * f) * w.radius);
      w.mesh.material.opacity = f * 0.93;
      w.mesh.visible = f > 0;
    }

    const { mesh, unit } = this;
    mesh.count = 0;

    for (const p of this.pool) {
      if (p.age >= p.duration) {
        continue;
      }

      if (p.delay > 0) {
        p.delay -= dt;
        continue;
      }

      p.age += dt;
      const f = 1 - p.age / p.duration;
      p.p.addScaledVector(p.v, dt);
      p.v.y -= p.kind.gravity * dt;

      if (f <= 0 || p.p.y < 0) {
        p.duration = 0;
        continue;
      }

      unit.position.copy(p.p);

      if (p.kind.length > 3) {
        unit.rotation.set(
          -Math.atan2(p.v.y, Math.hypot(p.v.x, p.v.z)),
          Math.atan2(p.v.x, p.v.z),
          0,
          "YXZ",
        );
      } else {
        unit.rotation.set(p.age * 11, p.age * 8, p.color + p.age * 5);
      }

      const size = p.kind.size * Math.min(1, f * 2);
      unit.scale.set(size, size * 0.6, size * p.kind.length);
      unit.updateMatrix();
      const color = palette[p.color];

      if (color) {
        this.tint.copy(color);

        if (p.kind.length > 3) {
          this.tint.lerp(hot, Math.max(0, f * 3 - 2));
        }

        mesh.setColorAt(mesh.count, this.tint);
      }

      mesh.setMatrixAt(mesh.count, unit.matrix);
      mesh.count += 1;
    }

    mesh.instanceMatrix.needsUpdate = mesh.count > 0;

    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = mesh.count > 0;
    }
  }
}

const hot = new THREE.Color("#ffffff");
