import * as THREE from "three";

import { IS_TOUCH } from "../input.ts";
import { GRID } from "../shared/constants.ts";
import { seeded } from "../shared/random.ts";
import { MID, PEN, TILE, at } from "../sim/map.ts";
import type { World } from "../sim/world.ts";
import {
  LEAVES,
  bush,
  fir,
  flowers,
  moss,
  pebble,
  rock,
  skirt,
  solidOf,
  stump,
  toadstools,
  tree,
  tuft,
} from "./foliage.ts";
import { cutHills, kerbGrass, markers, slabStones, stairsOf, stairStones } from "./cliffs.ts";
import type { Slab } from "./cliffs.ts";
import { lie, setLie } from "./lie.ts";
import { traceGround } from "./strokes.ts";
import { BLADES, MEADOW, bareness, survey } from "./meadow.ts";
import { FIELD, finish, painted } from "./paint.ts";
import { PAINT as P } from "./palette.ts";
import { ball, block, cone, drum, part, ring, weld } from "./shapes.ts";
import { fencePost, ropeSpan } from "./toys.ts";
import { hides } from "./hides.ts";
import { setSeason } from "./seasons.ts";
import type { Body, Sees } from "./hides.ts";

const APRON = 60;
const SLABS = 260;
const FLAGS = 160;
const LEAF_SHADE = "#8fc4dc";

const DEN = ["#7d6896", "#8f79a8", "#a28cb8"] as const;

const bone = (x: number, z: number, turn: number, s: number) => {
  const c = Math.cos(turn);
  const d = Math.sin(turn);

  return [
    part(drum(0.07 * s, 0.07 * s, 0.7 * s, 7), P.petal, {
      at: [x, 0.09, z],
      turn: [Math.PI / 2, 0, turn],
      wash: 0.3,
    }),
    ...[-1, 1].flatMap((end) =>
      [-1, 1].map((side) =>
        part(ball(0.11 * s, 9), P.petal, {
          at: [
            x + (-d * end * 0.36 + c * side * 0.08) * s,
            0.1,
            z + (c * end * 0.36 + d * side * 0.08) * s,
          ],
          wash: 0.3,
        }),
      ),
    ),
  ];
};

const totem = (x: number, z: number, lean: number) => [
  part(drum(0.12, 0.17, 2.7, 8), P.woodDark, {
    at: [x, 1.35, z],
    turn: [0, 0, lean],
    wobble: 0.06,
  }),
  part(block(0.95, 1.15, 0.07, 0.03), P.clay, {
    at: [x - lean * 1.7, 1.75, z + 0.18],
    turn: [0.08, 0, lean],
    wobble: 0.05,
  }),
  part(ball(0.17, 10), P.petal, { at: [x - lean * 1.7, 1.66, z + 0.23], scale: [1.15, 0.9, 0.25] }),
  ...[-0.22, -0.07, 0.09, 0.24].map((dx, i) =>
    part(ball(0.075, 8), P.petal, {
      at: [x - lean * 1.7 + dx, 1.93 + (i % 3 ? 0.07 : 0), z + 0.24],
      scale: [1, 1.2, 0.3],
    }),
  ),
  part(ring(0.19, 0.045), P.rope, { at: [x - lean * 2.3, 2.42, z], turn: [Math.PI / 2, 0.1, 0] }),
];

const denToy = () => {
  const arch = Array.from({ length: 9 }, (_, i) => {
    const a = Math.PI * (0.02 + (i / 8) * 0.96);
    const s = 0.98 + ((i * 5) % 4) * 0.08;

    return part(block(s, s * 0.92, 1.25, 0.24), DEN[(i * 2) % 3] ?? DEN[0], {
      at: [Math.cos(a) * 1.95, 0.15 + Math.sin(a) * 2.15, 1.2 + ((i * 3) % 4) * 0.06],
      turn: [0, 0, a - Math.PI / 2],
      wobble: 0.09,
    });
  });

  const depth = [
    ["#5c4678", 1.62, 1.15],
    ["#46335f", 1.42, 1.3],
    ["#33234a", 1.16, 1.42],
  ] as const;

  const back = [
    [0, 1.15, -0.7, 1.9],
    [-1.75, 0.8, -0.5, 1.35],
    [1.75, 0.75, -0.5, 1.4],
    [-2.9, 0.4, 0.5, 0.95],
    [2.95, 0.4, 0.6, 1],
    [0.7, 2.3, -0.6, 1.05],
    [-0.8, 2.35, -0.7, 0.95],
  ] as const;

  return weld([
    ...back.map(([x, y, z, r], i) =>
      part(block(r * 1.75, r * 1.4, r * 1.5, r * 0.36), DEN[i % 3] ?? DEN[0], {
        at: [x, y, z],
        turn: [0, i * 0.5, 0.05 * (i % 2 ? 1 : -1)],
        wobble: 0.13,
      }),
    ),
    ...arch,
    ...depth.map(([color, r, z]) =>
      part(ball(r, 20), color, { at: [0, 0.42, z], scale: [1, 1.15, 0.22], wash: 0 }),
    ),
    ...[-0.95, -0.35, 0.32, 0.92].map((x, i) =>
      part(cone(0.2, 0.62 + (i % 2) * 0.18, 8), P.petal, {
        at: [x, 1.95 - Math.abs(x) * 0.42, 1.72],
        turn: [Math.PI, 0, x * 0.12],
        wash: 0.5,
      }),
    ),
    part(cone(0.62, 1.35, 8), DEN[0], {
      at: [-1.4, 3.35, -0.2],
      scale: [1, 1, 0.6],
      turn: [0, 0, 0.3],
      wobble: 0.05,
    }),
    part(cone(0.62, 1.35, 8), DEN[0], {
      at: [1.4, 3.35, -0.2],
      scale: [1, 1, 0.6],
      turn: [0, 0, -0.3],
      wobble: 0.05,
    }),
    part(cone(0.36, 0.85, 8), "#d9a3b8", {
      at: [-1.36, 3.25, 0.12],
      scale: [1, 1, 0.5],
      turn: [0, 0, 0.3],
      wash: 0.2,
    }),
    part(cone(0.36, 0.85, 8), "#d9a3b8", {
      at: [1.36, 3.25, 0.12],
      scale: [1, 1, 0.5],
      turn: [0, 0, -0.3],
      wash: 0.2,
    }),
    ...moss(0.7, -0.1, 3.02, -0.1),
    ...moss(0.5, 2.9, 1.02, 0.6),
    ...moss(0.42, -2.9, 1, 0.55),
    ...totem(-2.75, 2.3, 0.09),
    ...totem(2.8, 2.35, -0.08),
    ...bone(-1.5, 3.3, 0.6, 1.25),
    ...bone(1.7, 3.9, -0.9, 1.05),
    ...bone(0.5, 5.3, 1.4, 1.1),
    ...bone(-2.9, 5.2, 0.2, 0.9),
    skirt(3.3, 90, 0.1, 0.3).translate(0, 0, 0.1),
  ]);
};

const swag = () =>
  Array.from({ length: 9 }, (_, i) => {
    const x = -1.8 + i * 0.45;
    const y = 2.95 - Math.cos((x / 2.05) * 1.5) * 0.5;

    return [
      part(block(0.5, 0.05, 0.05, 0.02), P.rope, {
        at: [x, y, 0],
        turn: [0, 0, Math.sin((x / 2.05) * 1.5) * 0.35],
      }),
      ...(i % 2
        ? [
            part(cone(0.15, 0.32, 3), i % 4 === 1 ? P.clay : P.teal, {
              at: [x, y - 0.18, 0],
              scale: [1, 1, 0.2],
              turn: [Math.PI, 0, 0],
            }),
          ]
        : []),
    ];
  }).flat();

const gateToy = (open: boolean) => {
  const low = open ? 1.35 : 1.12;
  const parts = open ? swag() : [];

  for (const g of parts) {
    g.translate(0, -low, 0);
  }

  for (const x of [-2.05, 2.05]) {
    parts.push(
      part(drum(0.24, 0.32, 3.2 - low, 9), P.wood, { at: [x, 1.6 - low / 2, 0], wobble: 0.06 }),
      part(drum(0.22, 0.22, 0.05, 9), P.woodLight, { at: [x, 3.22 - low, 0], turn: [0.1, 0, 0] }),
      part(block(0.34, 0.08, 0.34, 0.03), P.clay, { at: [x, 2.42 - low, 0.42] }),
      part(ball(0.17, 12), "#fff0a0", { at: [x, 2.22 - low, 0.42], scale: [1, 1.15, 1], wash: 0 }),
      part(block(0.28, 0.06, 0.28, 0.03), P.clay, { at: [x, 2.02 - low, 0.42] }),
      part(block(0.07, 0.07, 0.5, 0.03), P.woodDark, { at: [x, 2.5 - low, 0.24] }),
      part(ring(0.3, 0.06), P.rope, { at: [x, 2.7 - low, 0], turn: [Math.PI / 2, 0.1, 0] }),
      part(ring(0.3, 0.06), P.rope, { at: [x, 2.58 - low, 0], turn: [Math.PI / 2, -0.1, 0] }),
      part(block(0.5, 0.4, 0.06, 0.03), x < 0 ? P.teal : P.clay, {
        at: [x, open ? 0.44 : 0.52, 0.3],
        turn: [0.06, 0, 0],
        wobble: 0.03,
      }),
    );
  }

  return weld(parts);
};

interface Spot {
  x: number;
  z: number;
  size: number;
  turn: number;
}

interface Strewn {
  all: ArrayLike<number>;
  mesh: THREE.InstancedMesh;
  spots: Spot[];
}

interface Leafy extends Spot {
  kind: number;
  lofty: number;
  tile: number;
  duck: number;
  wantDuck: number;
  down: boolean;
  fall: number;
}

const KINDS = [
  () => tree(0, 0),
  () => tree(2, 0),
  () => tree(3, 1),
  () => tree(1, 2),
  () => tree(0, 3),
  () => fir(4),
  () => bush(0),
  () => bush(1),
];

const TREES_FIRST = -2;

const FIR = 5;

const BUSH = 6;

const LEAFY = {
  brush: 0.02,
  own: LEAVES,
  shade: LEAF_SHADE,
  whole: true,
  wind: 0.02,
};

const kindAt = (x: number, z: number, roll: number) => {
  const zone = Math.sin(x * 0.17 + 1.3) + Math.cos(z * 0.21 + x * 0.05);

  if (zone > 1.25) {
    return roll < 0.6 ? 3 : 1;
  }

  if (zone < -1.3) {
    return roll < 0.45 ? 4 : 0;
  }

  return roll > 0.72 ? FIR : Math.floor(roll * 4.1);
};

const PETALS = {
  helpers: "",
  name: "petals",
  paint: `if (texture2D(uMist, vFoot / ${GRID}.0).g > 0.2) { discard; }`,
  uniforms: {},
};

/** The meadow: painted ground, pen, den, trees and rocks, all from the round's seed. */
export class Ground {
  readonly group = new THREE.Group();
  private readonly paint = painted(FIELD);
  private readonly petals = painted({ brush: 0, own: PETALS, whole: true });
  private readonly set = new THREE.Group();
  private readonly lawn = finish(new THREE.MeshLambertMaterial(), {
    brush: 0.03,
    own: MEADOW,
    shade: "#9cc6e0",
  });
  private readonly tops = new THREE.Mesh(new THREE.BufferGeometry(), this.lawn);
  private readonly face = new THREE.Mesh(
    new THREE.BufferGeometry(),
    painted({ brush: 0.13, keep: 0.1, out: 0.7 }),
  );
  private readonly slabs = slabStones().map(
    (stone) => new THREE.InstancedMesh(stone, this.paint, SLABS),
  );
  private readonly flags = stairStones().map(
    (stone) => new THREE.InstancedMesh(stone, this.paint, FLAGS),
  );
  private readonly stumps: THREE.InstancedMesh;
  private readonly leaves: THREE.InstancedMesh[];
  private scattered: Strewn[] = [];
  private readonly culledAt = new THREE.Vector3(Infinity, 0, 0);
  private leafy: Leafy[] = [];
  private lookAt = 0;
  private ropes: { drawn: THREE.InstancedMesh; spans: (Spot & { slack: number })[] } | null = null;

  constructor() {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(GRID + APRON * 2, GRID + APRON * 2),
      this.lawn,
    );

    floor.rotation.x = -Math.PI / 2;
    floor.position.set(MID, 0, MID);
    floor.receiveShadow = true;

    const leaf = painted(LEAFY);
    leaf.shadowSide = THREE.DoubleSide;
    const grown = KINDS.map((grow) => grow());

    this.leaves = grown.map((cut, i) => {
      const mesh = new THREE.InstancedMesh(cut, leaf, i < BUSH ? 260 : 320);
      mesh.renderOrder = i < BUSH ? TREES_FIRST : 0;
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);

      if (IS_TOUCH) {
        const solid = solidOf(cut);

        mesh.onBeforeShadow = () => {
          cut.setDrawRange(0, solid);
        };

        mesh.onAfterShadow = () => {
          cut.setDrawRange(0, Infinity);
        };
      }

      return mesh;
    });
    this.stumps = new THREE.InstancedMesh(stump(), this.paint, 40);
    this.stumps.frustumCulled = false;
    this.stumps.receiveShadow = true;
    this.stumps.count = 0;

    for (const mesh of [this.tops, this.face, ...this.slabs, ...this.flags]) {
      mesh.castShadow = mesh !== this.tops;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
    }

    this.group.add(
      floor,
      this.tops,
      this.face,
      ...this.slabs,
      ...this.flags,
      this.set,
      this.stumps,
    );
  }

  private scatter(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    spots: Spot[],
    shadow = true,
  ) {
    const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
    const m = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);

    for (const [i, s] of spots.entries()) {
      turn.setFromAxisAngle(up, s.turn);
      m.compose(
        new THREE.Vector3(s.x, lie(s.x, s.z), s.z),
        turn,
        new THREE.Vector3().setScalar(s.size),
      );
      mesh.setMatrixAt(i, m);
    }

    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.set.add(mesh);
    this.scattered.push({ all: [...mesh.instanceMatrix.array], mesh, spots });

    return mesh;
  }

  /** Let the pen's rope drop to the ground where a sheep slips through, then draw it taut again. */
  slacken(sheep: { x: number; z: number }[], dt: number) {
    if (!this.ropes) {
      return;
    }

    const { drawn, spans } = this.ropes;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);

    for (const [i, s] of spans.entries()) {
      const mx = s.x + Math.cos(s.turn);
      const mz = s.z - Math.sin(s.turn);
      const along = Math.abs(Math.cos(s.turn));

      const under = sheep.some((b) => {
        const [dx, dz] = [Math.abs(b.x - mx), Math.abs(b.z - mz)];
        const [run, off] = along > 0.5 ? [dx, dz] : [dz, dx];

        return run < 1.25 && off < 0.95;
      });

      s.slack += Math.max(-dt * 4, Math.min(dt * 9, (under ? 1 : 0) - s.slack));
      const eased = s.slack * s.slack * (3 - 2 * s.slack);
      q.setFromAxisAngle(up, s.turn);
      m.compose(
        new THREE.Vector3(s.x, 0.04 * eased, s.z),
        q,
        new THREE.Vector3(1, 1 - eased * 0.94, 1),
      );
      drawn.setMatrixAt(i, m);
    }

    drawn.instanceMatrix.needsUpdate = true;
  }

  private cull({ eye, sees }: { eye: THREE.Vector3; sees: Sees }) {
    if (this.culledAt.distanceTo(eye) < 0.7) {
      return;
    }

    this.culledAt.copy(eye);

    for (const { all, mesh, spots } of this.scattered) {
      if (mesh === this.ropes?.drawn) {
        continue;
      }

      const { array } = mesh.instanceMatrix;
      let n = 0;

      for (const [i, s] of spots.entries()) {
        if (sees(s.x, s.z, 5)) {
          for (let k = 0; k < 16; k += 1) {
            array[n * 16 + k] = all[i * 16 + k] ?? 0;
          }

          n += 1;
        }
      }

      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Whether a tree stands between the camera and a body. */
  screens(body: Body, eye: THREE.Vector3) {
    return this.leafy.some(
      (t) =>
        t.kind < BUSH &&
        t.fall < 0.9 &&
        hides({ tall: 3.4 * t.lofty * t.size, wide: 1.1 * t.size, x: t.x, z: t.z }, eye, [body]),
    );
  }

  /**
   * Draw the trees and bushes in reach of the camera. Trees stand, until they are bitten down. A bush
   * shrinks under whoever pushes through it. What changes out of sight shows once it is in sight again.
   */
  sway(
    world: World,
    view: { eye: THREE.Vector3; sees: Sees },
    { bodies, spots }: { bodies: Body[]; spots: (x: number, z: number) => boolean },
    now: number,
    dt: number,
  ) {
    if (now >= this.lookAt || this.lookAt > now + 1) {
      this.lookAt = now + 0.08;

      for (const t of this.leafy) {
        const spot = { tall: t.lofty * t.size, wide: 0.6 * t.size, x: t.x, z: t.z };
        t.wantDuck = t.kind >= BUSH && hides(spot, view.eye, bodies) ? 1 : 0;

        if (t.tile >= 0 && spots(t.x, t.z)) {
          t.down =
            t.kind < BUSH
              ? world.felled.has(t.tile)
              : !world.bushAt(t.tile % GRID, Math.floor(t.z));
        }
      }
    }

    this.cull(view);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const where = new THREE.Vector3();
    const size = new THREE.Vector3();
    const counts = this.leaves.map(() => 0);
    let cut = 0;

    for (const t of this.leafy) {
      Ground.ease(t, dt);

      if (!view.sees(t.x, t.z, 2.2 * t.size)) {
        continue;
      }

      const gone = 1 - t.fall ** 6;
      const duck = t.duck * t.duck * (3 - 2 * t.duck);
      const wide = t.size * (1 - duck * 0.2) * gone;
      const high = t.lofty * t.size * (1 - duck * 0.62) * gone;
      q.setFromEuler(e.set(t.kind < BUSH ? t.fall * 1.5 : 0, t.turn, 0));
      m.compose(where.set(t.x, lie(t.x, t.z), t.z), q, size.set(wide, high, wide));
      const n = counts[t.kind] ?? 0;
      const drawn = this.leaves[t.kind];

      if (drawn && n < drawn.instanceMatrix.count) {
        drawn.setMatrixAt(n, m);
        counts[t.kind] = n + 1;
      }

      if (t.down && t.kind < BUSH && cut < 40) {
        const own = Math.sin(t.x * 12.9 + t.z * 78.2) * 43.7;
        const off = own - Math.floor(own);
        q.setFromEuler(e.set((off - 0.5) * 0.24, off * 40, 0));
        where.set(t.x + Math.cos(off * 40) * 0.34, lie(t.x, t.z), t.z + Math.sin(off * 40) * 0.34);
        size.set(0.78 + off * 0.5, 0.6 + ((off * 7) % 1) * 0.8, 0.78 + off * 0.5);
        this.stumps.setMatrixAt(cut, m.compose(where, q, size));
        cut += 1;
      }
    }

    for (const [i, mesh] of this.leaves.entries()) {
      mesh.count = counts[i] ?? 0;
      mesh.instanceMatrix.needsUpdate = true;
    }

    this.stumps.count = cut;
    this.stumps.instanceMatrix.needsUpdate = true;
  }

  private static ease(t: Leafy, dt: number) {
    t.duck += Math.max(-dt * 2.6, Math.min(dt * 5, t.wantDuck - t.duck));
    t.fall += ((t.down ? 1 : 0) - t.fall) * Math.min(1, dt * (t.down ? 6 : 2.5));
  }

  private grow(world: World, rng: () => number) {
    const plant = (x: number, z: number, size: number, tile: number, kind: number) => ({
      down: false,
      duck: 0,
      fall: 0,
      kind,
      lofty: 0.84 + rng() * 0.36,
      size,
      tile,
      turn: rng() * Math.PI * 2,
      wantDuck: 0,
      x,
      z,
    });

    this.leafy = world.field.props
      .filter((p) => p.kind === "tree")
      .map((p) =>
        plant(
          p.x,
          p.y,
          0.84 + rng() * 0.4,
          at(Math.floor(p.x), Math.floor(p.y)),
          kindAt(p.x, p.y, rng()),
        ),
      );

    for (const [tile, grown] of world.field.brush.entries()) {
      if (grown === 1) {
        const [x, z] = [(tile % GRID) + 0.5, Math.floor(tile / GRID) + 0.5];
        const off = () => (rng() - 0.5) * 0.24;
        const kind = BUSH + (rng() < 0.5 ? 1 : 0);
        this.leafy.push(plant(x + off(), z + off(), 0.98 + rng() * 0.24, tile, kind));
      }
    }

    for (let i = 0; i < 300; i += 1) {
      const along = rng() * (GRID + 20) - 10;
      const out = 2.4 + rng() * rng() * 16;
      const across = i % 4 < 2 ? -out : GRID + out;
      const [x, z] = i % 2 === 0 ? [along, across] : [across, along];
      this.leafy.push(plant(x, z, 1.1 + rng() * 0.5, -1, kindAt(x, z, rng())));
    }

    for (let i = 0; i < GRID / 1.7; i += 1) {
      for (const [x, z] of [
        [i * 1.7, -0.7],
        [i * 1.7 + 0.8, GRID + 0.7],
        [-0.7, i * 1.7 + 0.4],
        [GRID + 0.7, i * 1.7],
      ] as const) {
        const kind = BUSH + (rng() < 0.3 ? 1 : 0);
        this.leafy.push(plant(x, z + (rng() - 0.5) * 0.4, 1 + rng() * 0.45, -1, kind));
      }
    }
  }

  private static pile(stones: THREE.InstancedMesh[], slabs: Slab[]) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);

    const tint = new THREE.Color();

    for (const mesh of stones) {
      mesh.count = 0;
      mesh.instanceMatrix.needsUpdate = true;

      if (mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
      }
    }

    for (const [i, s] of slabs.entries()) {
      const mesh = stones[(i * 5 + Math.floor(i / 7)) % stones.length];

      if (mesh && mesh.count < mesh.instanceMatrix.count) {
        q.setFromAxisAngle(up, s.turn);
        m.compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(s.wide, s.high, s.deep));
        mesh.setMatrixAt(mesh.count, m);
        mesh.setColorAt(mesh.count, tint.setScalar(s.glow ?? 1));
        mesh.count += 1;
      }
    }
  }

  private fence(world: World) {
    const { tiles } = world.field;
    const posts: Spot[] = [];
    const ropes: Spot[] = [];

    for (let y = PEN.y0; y < PEN.y1; y += 1) {
      for (let x = PEN.x0; x < PEN.x1; x += 1) {
        if (tiles[at(x, y)] !== TILE.fence) {
          continue;
        }

        const spot = { size: 1, x: x + 0.5, z: y + 0.5 };
        posts.push({ ...spot, turn: x + y });

        for (const [dx, dy, turn] of [
          [1, 0, 0],
          [0, 1, -Math.PI / 2],
        ] as const) {
          for (const step of [1, 2]) {
            if (tiles[at(x + dx * step, y + dy * step)] === TILE.fence) {
              ropes.push({ ...spot, size: step / 2, turn });
              break;
            }
          }
        }
      }
    }

    this.scatter(fencePost(), this.paint, posts);
    const spans = ropes.flatMap((r) => (r.size === 1 ? { ...r, slack: 0 } : []));
    this.ropes = { drawn: this.scatter(ropeSpan(), this.paint, spans), spans };
    this.scatter(gateToy(false), this.paint, [{ size: 1, turn: 0, x: MID, z: PEN.y0 + 0.5 }]);
    this.scatter(gateToy(true), this.paint, [{ size: 1, turn: 0, x: MID, z: PEN.y1 - 0.5 }]);
  }

  build(world: World) {
    for (const { mesh } of this.scattered) {
      mesh.geometry.dispose();
      mesh.dispose();
    }

    this.scattered = [];
    this.culledAt.set(Infinity, 0, 0);
    this.set.clear();
    setLie(world.field.relief);
    traceGround();
    const { brows, face, lawn, slabs } = cutHills(world.field.relief, world.seed);
    this.tops.geometry.dispose();
    this.face.geometry.dispose();
    this.tops.geometry = lawn;
    this.face.geometry = face;
    const { kerbs, treads } = stairsOf(world.field.relief, world.seed);
    Ground.pile(this.slabs, [...slabs, ...kerbs]);
    Ground.pile(this.flags, treads);
    survey(world, brows);
    setSeason(world.field.season);
    const rng = seeded(world.seed + 31);
    const { den, field } = world;
    const spin = () => rng() * Math.PI * 2;
    this.grow(world, rng);
    this.lookAt = 0;
    this.scatter(rock(), this.paint, [
      ...field.props
        .filter((p) => p.kind === "rock")
        .map((p) => ({ size: 1.05, turn: p.turn, x: p.x, z: p.y })),
      ...markers(field.relief, world.seed),
    ]);
    this.fence(world);
    const outX = den.x < MID ? -1 : 1;
    const outZ = den.y < MID ? -1 : 1;
    this.scatter(denToy(), this.paint, [
      { size: 1, turn: Math.atan2(-outX, -outZ), x: den.x + outX * 6.4, z: den.y + outZ * 6.4 },
    ]);

    const stairs = (x: number, z: number) =>
      [-0.4, 0.4].some((d) => field.relief.isRamp(Math.floor(x), Math.floor(z + d)));

    const green = (n: number, pad = 0) => {
      const spots: Spot[] = [];

      while (spots.length < n) {
        const x = rng() * (GRID + pad * 2) - pad;
        const z = rng() * (GRID + pad * 2) - pad;
        const tile = field.tiles[Math.floor(z) * GRID + Math.floor(x)] ?? TILE.grass;

        if (
          (tile === TILE.grass || tile === TILE.tree) &&
          Math.hypot(x - MID, z - MID) > 9 &&
          Math.hypot(x - den.x, z - den.y) > 6 &&
          field.ponds.every((p) => Math.hypot(x - p.x, z - p.y) > p.r + 1.1) &&
          bareness(x, z) < -0.45 &&
          !field.relief.isStone(Math.floor(x), Math.floor(z)) &&
          !stairs(x, z)
        ) {
          spots.push({ size: 0.8 + rng() * 0.6, turn: (rng() - 0.5) * 0.7, x, z });
        }
      }

      return spots;
    };

    const verge = (n: number) => {
      const spots: Spot[] = [];

      for (let tries = 0; spots.length < n && tries < 60_000; tries += 1) {
        const x = rng() * GRID;
        const z = rng() * GRID;
        const deep = bareness(x, z);

        if (
          deep > -0.42 &&
          deep < 0.02 &&
          !stairs(x, z) &&
          !field.relief.isStone(Math.floor(x), Math.floor(z))
        ) {
          spots.push({ size: 0.8 + rng() * 0.5, turn: (rng() - 0.5) * 0.7, x, z });
        }
      }

      return spots;
    };

    const patch = (n: number, each: number, wide: number) =>
      green(n).flatMap((bed) =>
        Array.from({ length: each }, () => ({
          size: 0.8 + rng() * 0.5,
          turn: (rng() - 0.5) * 0.7,
          x: bed.x + (rng() - 0.5) * wide,
          z: bed.z + (rng() - 0.5) * wide * 0.7,
        })).filter(
          (s) =>
            bareness(s.x, s.z) < -0.3 &&
            !stairs(s.x, s.z) &&
            !field.relief.isStone(Math.floor(s.x), Math.floor(s.z)),
        ),
      );

    const blades = finish(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), {
      brush: 0,
      own: BLADES,
      shade: "#9cc6e0",
      whole: true,
      wind: 0.12,
    });

    const ringed = field.props
      .filter((p) => p.kind === "rock")
      .flatMap((p) =>
        Array.from({ length: 11 }, (_, i) => {
          const a = (i / 11) * Math.PI * 2 + rng() * 0.4;

          return {
            size: 0.9 + rng() * 0.6,
            turn: (rng() - 0.5) * 0.7,
            x: p.x + Math.cos(a) * (1.06 + rng() * 0.22),
            z: p.y + Math.sin(a) * (1.06 + rng() * 0.22),
          };
        }),
      );

    const heather = Array.from({ length: 60 }, (_, i) => {
      const a = (i % 11) * 0.571 + (rng() - 0.5) * 0.3;
      const r = 4 + rng() * 1.4;

      return {
        size: 0.9 + rng() * 0.6,
        turn: (rng() - 0.5) * 0.7,
        x: den.x + Math.cos(a) * r,
        z: den.y + Math.sin(a) * r,
      };
    });

    this.scatter(
      toadstools(),
      this.paint,
      heather.filter((_, i) => i % 9 === 0),
    );
    this.scatter(flowers("#c9a6ee", "#8a63b8", 7), this.petals, heather, false);
    this.scatter(tuft(3), blades, [...ringed, ...kerbGrass(field.relief, world.seed)], false);
    this.scatter(tuft(1), blades, [...green(560, 6), ...patch(80, 6, 2), ...verge(300)], false);
    this.scatter(tuft(2), blades, [...green(420, 6), ...patch(70, 6, 2), ...verge(300)], false);
    this.scatter(flowers(P.petal, P.gold, 3), this.petals, patch(52, 4, 2.6), false);
    this.scatter(flowers("#ffd86a", P.clay, 4), this.petals, patch(26, 5, 2.2), false);
    this.scatter(flowers("#ff9fc0", P.petal, 5), this.petals, patch(20, 5, 2.2), false);
    this.scatter(flowers("#9db4ff", P.petal, 6), this.petals, patch(20, 5, 2.2), false);
    this.scatter(
      pebble(),
      this.paint,
      green(70).map((s) => ({ ...s, turn: spin() })),
      false,
    );
    this.scatter(
      toadstools(),
      this.paint,
      this.leafy
        .filter((t, i) => t.tile >= 0 && t.kind < BUSH && i % 7 === 0)
        .map((t) => ({ size: 0.7, turn: spin(), x: t.x + 0.45, z: t.z + 0.6 })),
    );
  }
}
