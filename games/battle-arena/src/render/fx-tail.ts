import * as THREE from "three";

const TAILS = 40;
const NODES = 14;
const STEP = 0.22;
const LANDS = 0.55;

const VERT = `
attribute vec3 aDir;
attribute vec3 aTint;
attribute vec2 aSide;   // which edge, half width
varying vec3 vTint;
varying float vSide;
void main() {
  vec3 across = cross(aDir, normalize(cameraPosition - position));
  vTint = aTint;
  vSide = aSide.x;
  gl_Position = projectionMatrix * viewMatrix * vec4(position + normalize(across + 1e-5) * aSide.x * aSide.y, 1.0);
}`;

const FRAG = `
varying vec3 vTint;
varying float vSide;
void main() {
  float edge = abs(vSide);
  float aa = fwidth(edge) + 0.02;
  float heart = 1.0 - smoothstep(0.58 - aa, 0.58 + aa, edge);
  vec3 cream = vec3(1.0, 0.97, 0.86);
  gl_FragColor = vec4(mix(mix(vTint, cream, 0.22), cream, heart), 1.0);
}`;

export interface TailLook {
  color: number;
  /** Half width at the head, in metres. */
  width: number;
  /** Seconds a point of the tail lasts. */
  life: number;
}

interface Node {
  at: number;
  x: number;
  y: number;
  z: number;
}

interface Tail {
  color: THREE.Color;
  id: string;
  life: number;
  nodes: Node[];
  width: number;
}

const newTail: () => Tail = () => ({
  color: new THREE.Color(),
  id: "",
  life: 0.2,
  nodes: [],
  width: 0.2,
});

/**
 * Solid tapered strips left behind anything quick: arrows, bolts, dashing
 * heroes, tossed coins. Every strip on screen is one draw call.
 */
export class TailPool {
  private readonly tails: Tail[] = Array.from({ length: TAILS }, newTail);
  private readonly geo = new THREE.BufferGeometry();
  private readonly mesh: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;
  private readonly at = new Float32Array(TAILS * NODES * 6);
  private readonly dir = new Float32Array(TAILS * NODES * 6);
  private readonly tint = new Float32Array(TAILS * NODES * 6);
  private readonly side = new Float32Array(TAILS * NODES * 4);
  private clock = 0;

  constructor(scene: THREE.Scene) {
    const index: number[] = [];

    for (let t = 0; t < TAILS; t += 1) {
      for (let n = 0; n < NODES - 1; n += 1) {
        const a = (t * NODES + n) * 2;
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }

    this.geo.setIndex(index);

    for (const [name, data, size] of [
      ["position", this.at, 3],
      ["aDir", this.dir, 3],
      ["aTint", this.tint, 3],
      ["aSide", this.side, 2],
    ] as const) {
      const attr = new THREE.BufferAttribute(data, size);
      attr.setUsage(THREE.DynamicDrawUsage);
      this.geo.setAttribute(name, attr);
    }

    this.mat = new THREE.ShaderMaterial({
      fragmentShader: FRAG,
      side: THREE.DoubleSide,
      vertexShader: VERT,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** Feed the head of tail `id` once a frame. Stop feeding it and it runs out. */
  follow(id: string, x: number, y: number, z: number, look: TailLook) {
    let tail = this.tails.find((t) => t.id === id);

    if (!tail) {
      tail = this.tails.find((t) => t.id === "");

      if (!tail) {
        return;
      }

      tail.id = id;
      tail.nodes.length = 0;
    }

    tail.color.setHex(look.color);
    tail.width = look.width;
    tail.life = look.life;
    const [head, neck] = tail.nodes;

    if (head && neck && Math.hypot(head.x - neck.x, head.y - neck.y, head.z - neck.z) < STEP) {
      head.x = x;
      head.y = y;
      head.z = z;
      head.at = this.clock;

      return;
    }

    tail.nodes.unshift({ at: this.clock, x, y, z });

    if (tail.nodes.length > NODES) {
      tail.nodes.pop();
    }
  }

  /** Carry the head of tail `id` on by one more frame of flight, into whatever it hit. */
  land(id: string) {
    const tail = this.tails.find((t) => t.id === id);
    const [head, neck] = tail?.nodes ?? [];

    if (tail && head && neck) {
      const on = LANDS / (Math.hypot(head.x - neck.x, head.y - neck.y, head.z - neck.z) || 1);
      tail.nodes.unshift({
        at: this.clock,
        x: head.x + (head.x - neck.x) * on,
        y: head.y + (head.y - neck.y) * on,
        z: head.z + (head.z - neck.z) * on,
      });
      tail.nodes.length = Math.min(tail.nodes.length, NODES);
    }
  }

  update(dt: number) {
    this.clock += dt;
  }

  /** Write the strips out. Call after every head of the frame has been fed, or tails trail a frame behind. */
  draw() {
    let live = false;

    for (const [i, tail] of this.tails.entries()) {
      while (tail.nodes.length > 0 && this.clock - (tail.nodes.at(-1)?.at ?? 0) > tail.life) {
        tail.nodes.pop();
      }

      if (tail.nodes.length === 0) {
        tail.id = "";
      } else {
        live = true;
      }

      this.write(i, tail);
    }

    if (live || this.mesh.visible) {
      for (const name of ["position", "aDir", "aTint", "aSide"]) {
        const attr = this.geo.getAttribute(name);
        attr.needsUpdate = true;
      }
    }

    this.mesh.visible = live;
  }

  private write(index: number, tail: Tail) {
    const last = tail.nodes.at(-1);

    for (let n = 0; n < NODES; n += 1) {
      const node = tail.nodes[n] ?? last;
      const v = (index * NODES + n) * 2;

      if (!node) {
        this.side[v * 2 + 1] = 0;
        this.side[v * 2 + 3] = 0;
        this.at.fill(0, v * 3, v * 3 + 6);
        continue;
      }

      const from = tail.nodes[Math.min(n + 1, tail.nodes.length - 1)] ?? node;
      const to = tail.nodes[Math.max(0, Math.min(n, tail.nodes.length - 1) - 1)] ?? node;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dz = to.z - from.z;
      const len = Math.hypot(dx, dy, dz) || 1;
      const left = Math.max(0, 1 - (this.clock - node.at) / tail.life);
      const along = 1 - n / Math.max(1, tail.nodes.length - 1);
      const nose = n === 0 ? 0 : 1;
      const half = tail.width * nose * Math.min(left, Math.max(0, along)) ** 0.75;

      for (let e = 0; e < 2; e += 1) {
        const at = (v + e) * 3;
        this.at.set([node.x, node.y, node.z], at);
        this.dir.set([dx / len, dy / len, dz / len], at);
        tail.color.toArray(this.tint, at);
        this.side[(v + e) * 2] = e * 2 - 1;
        this.side[(v + e) * 2 + 1] = half;
      }
    }
  }

  clear() {
    for (const tail of this.tails) {
      tail.id = "";
      tail.nodes.length = 0;
    }

    this.mesh.visible = false;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mat.dispose();
  }
}
