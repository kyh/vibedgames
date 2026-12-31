import * as THREE from "three";

import { lie } from "./lie.ts";
import { FIELD, finish } from "./paint.ts";
import { ball, part, ring, weld } from "./shapes.ts";
import { POWER_TOYS } from "./wares.ts";

const MOST = 48;

/** When the drum is struck, after the call. */
export const BEATS = [0.26, 0.68] as const;

const STARS = 4;

/** Something over a body: stars round a dazed head, the pack's mark on a sheep, a wolf roused. */
export interface Badge {
  kind: "dazed" | "marked" | "tied" | "hidden" | "roused";
  x: number;
  y: number;
  z: number;
  wide: number;
}

const star = () => {
  const outline = new THREE.Shape();

  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? 0.1 : 0.21;
    outline.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }

  return part(
    new THREE.ExtrudeGeometry(outline, {
      bevelSegments: 1,
      bevelSize: 0.025,
      bevelThickness: 0.025,
      depth: 0.05,
    }),
    "#ffd445",
    { wash: 0.4 },
  );
};

const paw = () =>
  weld([
    part(ball(0.27, 12), "#ff4f9e", { at: [0, -0.13, 0], scale: [1.2, 0.92, 0.5], wash: 0.6 }),
    ...[-1.05, -0.36, 0.36, 1.05].map((a) =>
      part(ball(0.125, 10), "#ff77b4", {
        at: [Math.sin(a) * 0.42, Math.cos(a) * 0.42 - 0.08, 0],
        scale: [0.92, 1.2, 0.6],
        turn: [0, 0, -a * 0.5],
        wash: 0.6,
      }),
    ),
  ]);

const brackets = () =>
  weld(
    [0, 1, 2, 3].map((i) =>
      part(new THREE.TorusGeometry(1.12, 0.11, 6, 12, 0.85), "#ff4f9e", {
        turn: [Math.PI / 2, 0, i * (Math.PI / 2) + 0.36],
        wash: 0,
      }),
    ),
  );

const weights = () =>
  weld([
    ...[-1, 1].flatMap((side) => [
      part(ball(0.27, 10), "#ff6a4d", { at: [side * 0.62, 0, 0] }),
      part(ring(0.27, 0.055), "#fff0c8", { at: [side * 0.62, 0, 0], wash: 0.3 }),
    ]),
    part(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 6), "#fff0c8", {
      turn: [0, 0, Math.PI / 2],
      wash: 0,
    }),
  ]);

const angle = (grow: number, color: string, z: number) => {
  const outline = new THREE.Shape();
  const [w, h, t] = [0.44 + grow, 0.32, 0.23 + grow];

  for (const [x, y] of [
    [0, h / 2 + t],
    [w, t - h / 2],
    [w, -h / 2 - t * 0.55],
    [0, h / 2 - t * 0.55],
    [-w, -h / 2 - t * 0.55],
    [-w, t - h / 2],
  ] as const) {
    outline.lineTo(x, y);
  }

  return part(new THREE.ExtrudeGeometry(outline, { bevelEnabled: false, depth: 0.06 }), color, {
    at: [0, 0, z],
    wash: 0.3,
  });
};

const chevron = () => weld([angle(0.08, "#6b2338", -0.08), angle(0, "#ff9d3d", 0)]);

const lid = (thick: number, color: string, z: number) => [
  part(new THREE.TorusGeometry(0.3, thick, 7, 18, Math.PI * 0.8), color, {
    at: [0, 0.16, z],
    turn: [0, 0, Math.PI * 1.1],
    wash: 0,
  }),
  ...[-0.75, -0.25, 0.25, 0.75].map((a) =>
    part(new THREE.CapsuleGeometry(thick, 0.12, 3, 7), color, {
      at: [Math.sin(a) * 0.41, 0.16 - Math.cos(a) * 0.41, z],
      turn: [0, 0, a],
      wash: 0,
    }),
  ),
];

const shutEye = () => weld([...lid(0.09, "#4b3568", -0.04), ...lid(0.045, "#efe2ff", 0.05)]);

const ropes = () =>
  weld([
    ...[-0.13, 0.12].map((y, i) =>
      part(new THREE.TorusGeometry(1, 0.095, 8, 28), i ? "#ffe9b8" : "#d08a45", {
        at: [0, y, 0],
        turn: [Math.PI / 2 + (i ? -0.16 : 0.13), 0, 0],
        wash: 0.3,
      }),
    ),
    ...[-1, 1].flatMap((side) => [
      part(ball(0.25, 10), "#ff6a4d", { at: [side * 0.42, -0.34, 1.05] }),
      part(ring(0.25, 0.05), "#fff0c8", { at: [side * 0.42, -0.34, 1.05], wash: 0.3 }),
      part(new THREE.CylinderGeometry(0.035, 0.035, 0.4, 5), "#f0d9a8", {
        at: [side * 0.3, -0.08, 1.05],
        turn: [0, 0, side * 0.6],
        wash: 0,
      }),
    ]),
  ]);

/** Marks that ride with bodies, and the bolas in flight. */
export class Badges {
  readonly group = new THREE.Group();
  private readonly stars: THREE.InstancedMesh;
  private readonly paws: THREE.InstancedMesh;
  private readonly rings: THREE.InstancedMesh;
  private readonly bolas: THREE.InstancedMesh;
  private readonly ropes: THREE.InstancedMesh;
  private readonly eyes: THREE.InstancedMesh;
  private readonly drums: THREE.InstancedMesh;
  private readonly chevrons: THREE.InstancedMesh;
  private readonly played: { at: number; where: () => { x: number; y: number } }[] = [];
  private readonly thrown: {
    at: number;
    time: number;
    from: { x: number; y: number };
    to: () => { x: number; y: number };
  }[] = [];
  private readonly lines: { line: THREE.InstancedMesh; mesh: THREE.InstancedMesh }[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly tilt = new THREE.Euler();

  constructor() {
    const paint = finish(new THREE.MeshLambertMaterial({ vertexColors: true }), {
      ...FIELD,
      brush: 0,
      keep: 0.8,
      near: 0.6,
    });

    const ink = new THREE.ShaderMaterial({
      fragmentShader: `
        uniform vec3 uInk;
        void main() {
          gl_FragColor = vec4(uInk, 1.0);
          #include <colorspace_fragment>
        }`,
      side: THREE.BackSide,
      uniforms: { uInk: { value: new THREE.Color("#3a2440") } },
      vertexShader: `void main() {
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position + normal * 0.065, 1.0);
      }`,
    });

    const make = (geometry: THREE.BufferGeometry) => {
      const mesh = new THREE.InstancedMesh(geometry, paint, MOST);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.group.add(mesh);

      return mesh;
    };

    const outline = (mesh: THREE.InstancedMesh) => {
      const line = new THREE.InstancedMesh(mesh.geometry, ink, MOST);
      line.instanceMatrix = mesh.instanceMatrix;
      line.frustumCulled = false;
      this.group.add(line);
      this.lines.push({ line, mesh });
    };

    this.stars = make(star());
    this.paws = make(paw());
    this.rings = make(brackets());
    this.bolas = make(weights());
    this.bolas.castShadow = true;
    this.ropes = make(ropes());
    this.eyes = make(shutEye());
    outline(this.bolas);
    outline(this.ropes);
    this.drums = make(POWER_TOYS.rally());
    this.drums.castShadow = true;
    this.chevrons = make(chevron());
    outline(this.paws);
    outline(this.drums);
  }

  reset() {
    this.thrown.length = 0;
    this.played.length = 0;
  }

  /** A drum stands `where` it is asked to and is struck at each of the beats. */
  drum(where: () => { x: number; y: number }, now: number) {
    this.played.push({ at: now, where });
  }

  /** A bola on its way to a body, there at `now` plus `time`. */
  hurl(
    from: { x: number; y: number },
    to: () => { x: number; y: number },
    now: number,
    time: number,
  ) {
    this.thrown.push({ at: now, from, time, to });
  }

  private set(mesh: THREE.InstancedMesh, n: number, scale: number) {
    this.turn.setFromEuler(this.tilt);
    this.size.setScalar(scale);
    mesh.setMatrixAt(n, this.m.compose(this.at, this.turn, this.size));
  }

  update(badges: Badge[], now: number) {
    let stars = 0;
    let marks = 0;
    let tied = 0;
    let hid = 0;
    let up = 0;

    for (const { kind, wide, x, y, z } of badges) {
      if (kind === "dazed") {
        for (let i = 0; i < STARS && stars < MOST; i += 1) {
          const a = now * 4.6 + (i / STARS) * Math.PI * 2;
          this.at.set(
            x + Math.cos(a) * wide,
            y + Math.sin(a * 2) * 0.07,
            z + Math.sin(a) * wide * 0.8,
          );
          this.tilt.set(-0.5, 0, Math.sin(now * 6 + i) * 0.4);
          this.set(this.stars, stars, 1.3 + Math.sin(a) * 0.18);
          stars += 1;
        }
      } else if (kind === "hidden") {
        this.at.set(x, y + 2.15 + Math.sin(now * 2.4) * 0.05, z);
        this.tilt.set(-0.8, 0, 0);
        this.set(this.eyes, hid, wide);
        hid += 1;
      } else if (kind === "tied" && tied < MOST) {
        this.at.set(x, y, z);
        this.tilt.set(Math.sin(now * 13) * 0.05, Math.sin(now * 9) * 0.14, 0);
        this.set(this.ropes, tied, wide);
        tied += 1;
      } else if (kind === "roused") {
        for (let i = 0; i < 4 && up < MOST; i += 1) {
          const k = (now * 1.1 + i * 0.27) % 1;
          this.at.set(x + (i % 2 ? 1 : -1) * wide * 1.12, y + k * 2.4, z + 0.7);
          this.tilt.set(-0.8, 0, 0);
          this.set(this.chevrons, up, Math.sin(k * Math.PI) ** 0.6 * wide * 0.8);
          up += 1;
        }
      } else if (marks < MOST) {
        this.at.set(x, y + 2.05 + Math.abs(Math.sin(now * 5)) * 0.16, z);
        this.tilt.set(-0.8, 0, Math.sin(now * 5) * 0.14);
        this.set(this.paws, marks, 1);
        this.at.set(x, lie(x, z) + 0.1, z);
        this.tilt.set(0, now * -1.3, 0);
        this.set(this.rings, marks, wide * (1.06 + Math.sin(now * 5) * 0.07));
        marks += 1;
      }
    }

    this.stars.count = stars;
    this.paws.count = marks;
    this.rings.count = marks;
    this.ropes.count = tied;
    this.eyes.count = hid;
    this.chevrons.count = up;
    this.fly(now);
    this.play(now);

    for (const mesh of [
      this.stars,
      this.paws,
      this.rings,
      this.bolas,
      this.ropes,
      this.eyes,
      this.drums,
      this.chevrons,
    ]) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }

    for (const { line, mesh } of this.lines) {
      line.count = mesh.count;
      line.visible = mesh.visible;
    }
  }

  private play(now: number) {
    let n = 0;

    for (let i = this.played.length - 1; i >= 0; i -= 1) {
      const drum = this.played[i];
      const age = drum ? now - drum.at : 9;

      if (!drum || age > 1.25 || age < 0) {
        this.played.splice(i, 1);
        continue;
      }

      const { x, y } = drum.where();
      const come = Math.min(1, age / 0.14);
      const gone = Math.max(0, (age - 1.05) / 0.2);
      const hit = Math.max(...BEATS.map((d) => (age < d ? 0 : Math.exp((d - age) * 12))));
      this.at.set(x, lie(x, y) + 0.05, y);
      this.tilt.set(-0.25, 0, 0);
      this.turn.setFromEuler(this.tilt);
      const size = (come + Math.sin(come * Math.PI) * 0.3) * (1 - gone);
      this.size.set(size * (1 + hit * 0.22), size * (1 - hit * 0.3), size * (1 + hit * 0.22));
      this.drums.setMatrixAt(n, this.m.compose(this.at, this.turn, this.size));
      n += 1;
    }

    this.drums.count = n;
  }

  private fly(now: number) {
    let n = 0;

    for (let i = this.thrown.length - 1; i >= 0; i -= 1) {
      const b = this.thrown[i];
      const k = b ? (now - b.at) / b.time : 2;

      if (!b || k >= 1 || k < 0) {
        this.thrown.splice(i, 1);
        continue;
      }

      const to = b.to();
      const x = b.from.x + (to.x - b.from.x) * k;
      const z = b.from.y + (to.y - b.from.y) * k;
      this.at.set(x, lie(x, z) + 1.7 - k * 0.8 + Math.sin(k * Math.PI) * 0.7, z);
      this.tilt.set(0.35, now * 24, 0);
      this.set(this.bolas, n, 1.35);
      n += 1;
    }

    this.bolas.count = n;
  }
}
