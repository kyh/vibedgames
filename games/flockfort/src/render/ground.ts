import * as THREE from "three";

import { GRID } from "../shared/constants.ts";
import { seeded } from "../shared/random.ts";
import { DENS, MID, PEN, TILE, at } from "../sim/map.ts";
import type { World } from "../sim/world.ts";
import { veil } from "./mist.ts";
import type { Models, Stamp } from "./models.ts";
import { PAINT } from "./palette.ts";
import { ball, block, cone, drum, painted, part, weld } from "./shapes.ts";
import { FLOWERS, daisy, fencePost, hedge, rock, stump, toadstools, tree, tuft } from "./toys.ts";

const PX = 32;
const SKIRT = 14;

const blob = (
  g: CanvasRenderingContext2D,
  spot: { x: number; y: number; r: number },
  color: string,
  rng: () => number,
) => {
  g.fillStyle = color;
  g.beginPath();
  const lumps = 11;

  const rim = Array.from({ length: lumps }, (_, i) => {
    const a = (i / lumps) * Math.PI * 2;
    const r = spot.r * (0.9 + rng() * 0.2);

    return { x: (spot.x + Math.cos(a) * r) * PX, y: (spot.y + Math.sin(a) * r) * PX };
  });

  for (const [i, p] of rim.entries()) {
    const q = rim[(i + 1) % lumps] ?? p;
    const mx = (p.x + q.x) / 2;
    const my = (p.y + q.y) / 2;

    if (i === 0) {
      const last = rim[lumps - 1] ?? p;
      g.moveTo((last.x + p.x) / 2, (last.y + p.y) / 2);
    }

    g.quadraticCurveTo(p.x, p.y, mx, my);
  }

  g.closePath();
  g.fill();
};

const paintMeadow = (canvas: HTMLCanvasElement, world: World) => {
  const g = canvas.getContext("2d");

  if (!g) {
    return;
  }

  const rng = seeded(world.seed + 5);
  g.fillStyle = PAINT.grass;
  g.fillRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < 90; i += 1) {
    const spot = { r: 1.6 + rng() * 3.4, x: rng() * GRID, y: rng() * GRID };
    g.globalAlpha = 0.5;
    blob(g, spot, i % 3 === 0 ? "#7cc571" : "#9bd97f", rng);
  }

  g.globalAlpha = 0.045;
  g.fillStyle = "#205a3a";

  for (let y = 0; y < GRID; y += 2) {
    for (let x = (y / 2) % 2 === 0 ? 0 : 2; x < GRID; x += 4) {
      g.fillRect(x * PX, y * PX, PX * 2, PX * 2);
    }
  }

  g.globalAlpha = 1;
  g.lineCap = "round";

  for (const [i, den] of DENS.entries()) {
    const mine = den.x === world.den.x && den.y === world.den.y;
    const bend = i % 2 ? 7 : -7;

    for (const [width, color] of [
      [2.5, "#c9b06e"],
      [2, "#e6cf8f"],
    ] as const) {
      g.strokeStyle = color;
      g.lineWidth = width * PX;
      g.beginPath();
      g.moveTo(den.x * PX, den.y * PX);
      g.quadraticCurveTo(
        ((den.x + MID) / 2 + bend) * PX,
        ((den.y + MID) / 2 - bend) * PX,
        MID * PX,
        MID * PX,
      );
      g.stroke();
    }

    blob(g, { r: mine ? 5.4 : 3, x: den.x, y: den.y }, mine ? "#8d6aa0" : "#d8c07f", rng);

    if (mine) {
      blob(g, { r: 4.7, x: den.x, y: den.y }, "#a783b8", rng);
    }
  }

  blob(g, { r: 8.6, x: MID, y: MID }, "#c9b06e", rng);
  blob(g, { r: 8.2, x: MID, y: MID }, "#ecd79a", rng);
  g.fillStyle = "#f7e8b8";
  g.beginPath();
  g.roundRect((PEN.x0 + 0.9) * PX, (PEN.y0 + 0.9) * PX, 8.2 * PX, 8.2 * PX, PX);
  g.fill();

  for (const pond of world.field.ponds) {
    blob(g, { r: pond.r + 0.95, x: pond.x, y: pond.y }, "#e6cf8f", rng);
    blob(g, { r: pond.r + 0.45, x: pond.x, y: pond.y }, PAINT.water, rng);
    blob(g, { r: pond.r * 0.62, x: pond.x + 0.2, y: pond.y + 0.2 }, "#46b2cb", rng);
    g.strokeStyle = PAINT.waterLight;
    g.lineWidth = 0.12 * PX;

    for (let i = 0; i < 4; i += 1) {
      const x = (pond.x + (rng() - 0.5) * pond.r) * PX;
      const y = (pond.y + (rng() - 0.5) * pond.r) * PX;
      g.beginPath();
      g.moveTo(x - PX * 0.4, y);
      g.quadraticCurveTo(x, y - PX * 0.25, x + PX * 0.4, y);
      g.stroke();
    }
  }

  g.globalAlpha = 0.2;

  for (let i = 0; i < 1500; i += 1) {
    const x = rng() * GRID * PX;
    const y = rng() * GRID * PX;
    g.strokeStyle = i % 2 ? "#4f9e59" : "#d8f5a9";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 3, y - 9);
    g.moveTo(x + 6, y);
    g.lineTo(x + 6, y - 7);
    g.stroke();
  }

  g.globalAlpha = 1;
};

const denToy = () =>
  weld([
    part(ball(2.5), "#7c5a8c", { at: [0, 0.4, 0], scale: [1.25, 0.95, 0.8] }),
    part(ball(1.3), "#8f6ba1", { at: [-2.3, 0.3, 0.5] }),
    part(ball(1.1), "#8f6ba1", { at: [2.4, 0.25, 0.5] }),
    part(ball(1.35), PAINT.ink, { at: [0, 0.55, 1.35], scale: [1, 1.05, 0.6] }),
    part(cone(0.55, 1.2, 4), "#7c5a8c", { at: [-1.35, 2.9, 0], turn: [0, 0, 0.25] }),
    part(cone(0.55, 1.2, 4), "#7c5a8c", { at: [1.35, 2.9, 0], turn: [0, 0, -0.25] }),
    part(ball(0.26), "#ffd45e", { at: [-0.7, 1.95, 1.65] }),
    part(ball(0.26), "#ffd45e", { at: [0.7, 1.95, 1.65] }),
  ]);

const gateToy = () => {
  const parts = [part(block(4.7, 0.36, 0.4, 0.14), PAINT.wood, { at: [0, 2.7, 0] })];

  for (const x of [-2.05, 2.05]) {
    parts.push(
      part(drum(0.22, 0.28, 2.6), PAINT.cream, { at: [x, 1.3, 0] }),
      part(ball(0.3), PAINT.gold, { at: [x, 2.95, 0] }),
    );
  }

  return weld(parts);
};

const stamped = (geometry: THREE.BufferGeometry, material: THREE.Material) =>
  ({ base: new THREE.Matrix4(), geometry, material }) satisfies Stamp;

interface Leaner extends Spot {
  lofty: number;
  tile: number;
  duck: number;
  wantDuck: number;
  fall: number;
}

/** Something a tree must not hide. */
export interface Behind {
  x: number;
  y: number;
  wide: number;
}

const GROWTH = [
  { lofty: 1, size: 1, tint: "#ffffff" },
  { lofty: 1.22, size: 0.9, tint: "#d2f0e2" },
  { lofty: 0.8, size: 1.14, tint: "#fff2b8" },
  { lofty: 1.08, size: 0.96, tint: "#e4ffd0" },
] as const;

interface Spot {
  x: number;
  z: number;
  size: number;
  turn: number;
  lofty?: number;
  tint?: string;
}

/** The meadow: painted ground, pen, den, trees and rocks, all from the round's seed. */
export class Ground {
  readonly group = new THREE.Group();
  private readonly canvas = document.createElement("canvas");
  private readonly map: THREE.CanvasTexture;
  private readonly paint = veil(painted(), "none", "#ffffff", true);
  private readonly set = new THREE.Group();
  private readonly treeStamp: Stamp;
  private grove: THREE.InstancedMesh | null = null;
  private stumps: THREE.InstancedMesh | null = null;
  private leaners: Leaner[] = [];
  private readonly tint = new THREE.Color();
  private lookAt = 0;

  constructor(models: Models) {
    this.canvas.width = GRID * PX;
    this.canvas.height = GRID * PX;
    this.map = new THREE.CanvasTexture(this.canvas);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.anisotropy = 4;

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(GRID, GRID),
      veil(new THREE.MeshStandardMaterial({ map: this.map, roughness: 1 })),
    );

    floor.rotation.x = -Math.PI / 2;
    floor.position.set(MID, 0, MID);
    floor.receiveShadow = true;

    const skirt = new THREE.Mesh(
      new THREE.PlaneGeometry(GRID + SKIRT * 6, GRID + SKIRT * 6),
      veil(new THREE.MeshStandardMaterial({ color: "#6db56a", roughness: 1 })),
    );

    skirt.rotation.x = -Math.PI / 2;
    skirt.position.set(MID, -0.04, MID);
    skirt.receiveShadow = true;
    const stamp = models.stamps.tree;

    if (stamp) {
      veil(stamp.material, "none", "#ffffff", true);
    }

    this.treeStamp = stamp ?? stamped(tree(), this.paint);
    this.group.add(skirt, floor, this.set);
  }

  private scatter(stamp: Stamp, spots: Spot[], shadow = true) {
    const mesh = new THREE.InstancedMesh(stamp.geometry, stamp.material, spots.length);
    const m = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);

    for (const [i, s] of spots.entries()) {
      turn.setFromAxisAngle(up, s.turn);
      m.compose(
        new THREE.Vector3(s.x, 0, s.z),
        turn,
        new THREE.Vector3(s.size, s.size * (s.lofty ?? 1), s.size),
      );
      mesh.setMatrixAt(i, m.multiply(stamp.base));

      if (s.tint !== undefined) {
        mesh.setColorAt(i, this.tint.set(s.tint));
      }
    }

    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.set.add(mesh);

    return mesh;
  }

  /** Duck the trees that stand in front of something, and drop the ones bitten down. */
  sway(world: World, eye: THREE.Vector3, behind: Behind[], now: number, dt: number) {
    const { grove, stumps } = this;

    if (!grove || !stumps) {
      return;
    }

    if (now >= this.lookAt || this.lookAt > now + 1) {
      this.lookAt = now + 0.08;

      for (const t of this.leaners) {
        t.wantDuck = Ground.hides(t, eye, behind) ? 1 : 0;
      }
    }

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    let cut = 0;

    for (const [i, t] of this.leaners.entries()) {
      const down = world.felled.has(t.tile);
      t.duck += (t.wantDuck - t.duck) * Math.min(1, dt * 11);
      t.fall += ((down ? 1 : 0) - t.fall) * Math.min(1, dt * (down ? 6 : 2.5));
      const wide = t.size * (1 - t.duck * 0.34) * (1 - t.fall ** 6);
      const high = t.lofty * t.size * (1 - t.duck * 0.78) * (1 - t.fall ** 6);
      q.setFromEuler(e.set(t.fall * 1.5, t.turn, 0));
      m.compose(new THREE.Vector3(t.x, 0, t.z), q, new THREE.Vector3(wide, high, wide));
      grove.setMatrixAt(i, m.multiply(this.treeStamp.base));

      if (down) {
        stumps.setMatrixAt(cut, m.makeTranslation(t.x, 0, t.z));
        cut += 1;
      }
    }

    stumps.count = cut;
    grove.instanceMatrix.needsUpdate = true;
    stumps.instanceMatrix.needsUpdate = true;
  }

  private static hides(trunk: Leaner, eye: THREE.Vector3, behind: Behind[]) {
    const away = Math.hypot(trunk.x - eye.x, trunk.z - eye.z);
    const ux = (trunk.x - eye.x) / away;
    const uz = (trunk.z - eye.z) / away;

    return behind.some((b) => {
      const dx = b.x - trunk.x;
      const dz = b.y - trunk.z;
      const past = dx * ux + dz * uz;

      return past > -0.4 && past < 2.7 && Math.abs(dx * uz - dz * ux) < b.wide + 0.8;
    });
  }

  build(world: World) {
    for (const child of this.set.children) {
      if (child instanceof THREE.InstancedMesh) {
        child.dispose();
      }
    }

    this.set.clear();
    paintMeadow(this.canvas, world);
    this.map.needsUpdate = true;
    const rng = seeded(world.seed + 31);
    const { field } = world;
    const spin = () => rng() * Math.PI * 2;

    const grown = () => {
      const kind = Math.floor(rng() * GROWTH.length);

      return GROWTH[kind] ?? GROWTH[0];
    };

    this.leaners = field.props
      .filter((p) => p.kind === "tree")
      .map((p) => ({
        duck: 0,
        fall: 0,
        ...grown(),
        tile: at(Math.floor(p.x), Math.floor(p.y)),
        turn: p.turn,
        wantDuck: 0,
        x: p.x,
        z: p.y,
      }));
    this.lookAt = 0;
    const trees: Spot[] = [];

    for (let i = 0; i < 230; i += 1) {
      const along = rng() * (GRID + 16) - 8;
      const out = 2.6 + rng() * rng() * 14;
      const across = i % 4 < 2 ? -out : GRID + out;
      const [x, z] = i % 2 === 0 ? [along, across] : [across, along];
      const { lofty, size, tint } = grown();
      trees.push({ lofty, size: size * (1.1 + rng() * 0.5), tint, turn: spin(), x, z });
    }

    this.scatter(this.treeStamp, trees);
    this.grove = this.scatter(this.treeStamp, this.leaners);
    this.stumps = this.scatter(stamped(stump(), this.paint), this.leaners);
    this.stumps.count = 0;
    this.scatter(
      stamped(rock(), this.paint),
      field.props
        .filter((p) => p.kind === "rock")
        .map((p) => ({ size: 1.05, turn: p.turn, x: p.x, z: p.y })),
    );
    const posts: Spot[] = [];

    for (let i = 0; i < field.tiles.length; i += 1) {
      if (field.tiles[i] === TILE.fence) {
        posts.push({
          size: 1,
          turn: 0,
          x: (i % GRID) + 0.5,
          z: Math.floor(i / GRID) + 0.5,
        });
      }
    }

    this.scatter(stamped(fencePost(), this.paint), posts);
    this.scatter(stamped(gateToy(), this.paint), [
      { size: 1, turn: 0, x: MID, z: PEN.y0 + 0.5 },
      { size: 1, turn: 0, x: MID, z: PEN.y1 - 0.5 },
    ]);
    const { den } = world;
    const outX = den.x < MID ? -1 : 1;
    const outZ = den.y < MID ? -1 : 1;
    this.scatter(stamped(denToy(), this.paint), [
      {
        size: 1,
        turn: Math.atan2(-outX, -outZ),
        x: den.x + outX * 6.4,
        z: den.y + outZ * 6.4,
      },
    ]);

    const border: Spot[] = [];

    for (let i = 0; i < GRID / 4; i += 1) {
      const along = i * 4 + 2;
      border.push(
        { size: 1, turn: 0, x: along, z: -0.6 },
        { size: 1, turn: Math.PI, x: along, z: GRID + 0.6 },
        { size: 1, turn: Math.PI / 2, x: -0.6, z: along },
        { size: 1, turn: -Math.PI / 2, x: GRID + 0.6, z: along },
      );
    }

    this.scatter(stamped(hedge(), this.paint), border);

    const green = (n: number) => {
      const spots: Spot[] = [];

      while (spots.length < n) {
        const x = rng() * GRID;
        const z = rng() * GRID;

        if (
          field.tiles[Math.floor(z) * GRID + Math.floor(x)] === TILE.grass &&
          Math.hypot(x - MID, z - MID) > 9.5 &&
          Math.hypot(x - den.x, z - den.y) > 6
        ) {
          spots.push({ size: 0.8 + rng() * 0.6, turn: spin(), x, z });
        }
      }

      return spots;
    };

    this.scatter(stamped(tuft(), this.paint), green(420), false);
    this.scatter(stamped(daisy(), this.paint), green(170), false);
    this.scatter(
      stamped(toadstools(), this.paint),
      this.leaners
        .filter((_, i) => i % 9 === 0)
        .map((t) => ({ size: 0.62, turn: spin(), x: t.x + 0.45, z: t.z + 0.5 })),
    );

    for (const bloom of FLOWERS) {
      const beds = green(9).flatMap((bed) =>
        Array.from({ length: 5 }, () => ({
          size: 0.8 + rng() * 0.5,
          turn: spin(),
          x: bed.x + (rng() - 0.5) * 2.6,
          z: bed.z + (rng() - 0.5) * 2.2,
        })),
      );

      this.scatter(stamped(bloom(), this.paint), beds, false);
    }
  }
}
