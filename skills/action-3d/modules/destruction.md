# `support-graph.ts`, `collapse.ts` and `kit-pieces.ts`

Buildings that come down for a reason. The building is made of pieces, a graph knows what holds what, and whatever loses its support, or no longer balances on what is left, falls as one body. Copy the three files into `src/modules/`. Checked with Rapier: a four-storey house that keeps one of its three ground-floor bays leans, comes down as one body of 70 pieces and rests on what is left. In a building of 5,000 pieces one hit costs about 5 ms.

## Build it to break

- **Model in pieces from the start**: columns, wall panels, floor slabs, beams and roof sections of 1–3 m, with real thickness and an inside face. A shell can't break. `blender` → `modules/building-kit.md` makes whole streets of them from one script, with `anchored` and `reach` on every piece.
- **Name each piece's material**: its hit points, its `reach` (how far it can hang sideways: brick 1, wood 2, steel 4), its debris, dust colour and sound.
- **Anchor only what stands on the ground.** Then call `remove([])` once: anything it returns was floating in your level.
- **Draw whole pieces with `KitPieces`**: three houses of 228 pieces took 65 draw calls instead of 953. `take(id)` hides a piece there and hands you its own mesh, for `collapse` or to throw away.
- **Break small things by swapping**: a crate or window has a broken version cut beforehand in Blender (6–12 chunks), shown the frame it dies.

## When something is hit

1. Take the pieces in the blast out: `take` them, remove their colliders, throw 5–12 chunks from each away from the blast, with dust.
2. `graph.remove(ids)`. For each group, remove its static colliders, `take` its pieces and pass them to `collapse`. A piece's origin can be anywhere: `collapse` measures the mesh.
3. **Give a big fall a warning**: 0.3–0.6 s of creak, dust from the joints and a small lean, then let go. The player must be able to run.
4. A falling group hurts what it lands on, by mass and speed. Where it lands: a shake by size, a ring of dust, a low boom.
5. When `follow()` answers false, turn the rubble into static colliders and merge it into the level. At the first landing, split a group of more than about 12 pieces into 2–4 parts: remove its body and call `collapse` again for each part.
6. **Update navigation.** With `recast-navigation`, keep walls as obstacles in a tile cache: `removeObstacle` for the wall that fell, `addBoxObstacle` for the rubble, then `tileCache.update(navMesh)` until `upToDate`. One wall takes about 1 ms. Then every enemy with a path plans again, over a few frames.
7. The hole must matter: a new way in, a new sightline, cover gone.

Limits: 60 falling bodies on a phone and 150 on a computer, chunks gone in 6–10 s, and one collapse at a time planned in a frame. Online, the host decides what breaks and sends piece ids, and every player's own machine draws the fall.

## `support-graph.ts`

```ts
import { Box3, Vector3 } from "three";

export interface StructurePiece {
  readonly id: string;
  readonly bounds: Box3;
  /** Bolted to the ground or the rock: it holds itself. */
  readonly anchored?: boolean;
  /** How many pieces sideways this one can carry before the overhang breaks off. Wood 2, steel 4. */
  readonly reach?: number;
}

const AXES = ["x", "y", "z"] as const;

/** How far two boxes overlap along an axis. Below zero they are apart. */
const shared = (a: Box3, b: Box3, axis: "x" | "y" | "z") =>
  Math.min(a.max[axis], b.max[axis]) - Math.max(a.min[axis], b.min[axis]);

/**
 * Which pieces of a building still stand. A piece stands when it rests on one that stands, or hangs
 * sideways within `reach` of one. `remove` answers with the groups that lose their support, each a
 * list of pieces that touch and can fall as one body.
 */
export class SupportGraph {
  readonly #pieces = new Map<string, StructurePiece>();
  readonly #touching = new Map<string, string[]>();

  constructor(pieces: Iterable<StructurePiece>, gap = 0.05) {
    for (const piece of pieces) {
      this.#pieces.set(piece.id, piece);
      this.#touching.set(piece.id, []);
    }

    const all = [...this.#pieces.values()].sort((a, b) => a.bounds.min.x - b.bounds.min.x);

    for (const [index, piece] of all.entries()) {
      const near = piece.bounds.clone().expandByScalar(gap);

      for (let next = index + 1; next < all.length; next += 1) {
        const other = all[next];

        if (other === undefined || other.bounds.min.x > near.max.x) {
          break;
        }

        if (
          near.intersectsBox(other.bounds) &&
          AXES.filter((axis) => shared(piece.bounds, other.bounds, axis) > gap).length >= 2
        ) {
          this.#touching.get(piece.id)?.push(other.id);
          this.#touching.get(other.id)?.push(piece.id);
        }
      }
    }
  }

  has(id: string) {
    return this.#pieces.has(id);
  }

  #rests(piece: StructurePiece, on: StructurePiece) {
    return (
      piece.bounds.min.y >= (on.bounds.min.y + on.bounds.max.y) / 2 &&
      shared(piece.bounds, on.bounds, "x") > 0 &&
      shared(piece.bounds, on.bounds, "z") > 0
    );
  }

  #standing() {
    const overhang = new Map<string, number>();
    const queue: string[] = [];

    for (const [id, { anchored }] of this.#pieces) {
      if (anchored === true) {
        overhang.set(id, 0);
        queue.push(id);
      }
    }

    for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
      const holder = this.#pieces.get(id);
      const carried = overhang.get(id);

      if (holder === undefined || carried === undefined) {
        continue;
      }

      for (const next of this.#touching.get(id) ?? []) {
        const piece = this.#pieces.get(next);

        if (piece === undefined) {
          continue;
        }

        const out = this.#rests(piece, holder) ? carried : carried + 1;

        if (out <= (piece.reach ?? 2) && out < (overhang.get(next) ?? Number.POSITIVE_INFINITY)) {
          overhang.set(next, out);
          queue.push(next);
        }
      }
    }

    return overhang;
  }

  /** Splits pieces into groups that touch. */
  #groups(ids: Iterable<string>) {
    const left = new Set(ids);
    const groups: string[][] = [];

    for (const first of left) {
      const group: string[] = [];
      const stack = [first];

      left.delete(first);

      for (let id = stack.pop(); id !== undefined; id = stack.pop()) {
        group.push(id);

        for (const next of this.#touching.get(id) ?? []) {
          if (left.delete(next)) {
            stack.push(next);
          }
        }
      }

      groups.push(group);
    }

    return groups;
  }

  /** Whether the middle of a group's weight has moved off the pieces that still hold it to the ground. */
  #topples(group: readonly string[]) {
    const foot = new Box3();
    const middle = new Vector3();
    const size = new Vector3();
    const centre = new Vector3();
    let weight = 0;

    for (const id of group) {
      const piece = this.#pieces.get(id);

      if (piece === undefined) {
        continue;
      }

      const mass = piece.bounds.getSize(size).x * size.y * size.z;

      weight += mass;
      middle.addScaledVector(piece.bounds.getCenter(centre), mass);

      if (piece.anchored === true) {
        foot.union(piece.bounds);
      }
    }

    middle.divideScalar(weight);

    return (
      middle.x < foot.min.x ||
      middle.x > foot.max.x ||
      middle.z < foot.min.z ||
      middle.z > foot.max.z
    );
  }

  /**
   * Takes pieces out and lets go of everything they held, also when what is left would tip over.
   * The fallen pieces leave the graph too.
   */
  remove(ids: Iterable<string>) {
    for (const id of ids) {
      this.#pieces.delete(id);
    }

    const standing = this.#standing();
    const loose = new Set([...this.#pieces.keys()].filter((id) => !standing.has(id)));

    for (const group of this.#groups(standing.keys())) {
      if (this.#topples(group)) {
        for (const id of group) {
          if (this.#pieces.get(id)?.anchored !== true) {
            loose.add(id);
          }
        }
      }
    }

    const groups = this.#groups(loose);

    for (const id of loose) {
      this.#pieces.delete(id);
    }

    return groups;
  }
}
```

## `collapse.ts`

```ts
import type RAPIER from "@dimforge/rapier3d-compat";
import { Box3, Group, Matrix4, Mesh, type Object3D, Quaternion, Vector3 } from "three";

/** The piece's box in its own space, wherever its origin sits. */
const ownBox = (piece: Object3D) => {
  const box = new Box3();
  const intoPiece = piece.matrixWorld.clone().invert();

  piece.traverse((part) => {
    if (part instanceof Mesh) {
      part.geometry.computeBoundingBox();
      box.union(
        (part.geometry.boundingBox as Box3)
          .clone()
          .applyMatrix4(new Matrix4().multiplyMatrices(intoPiece, part.matrixWorld)),
      );
    }
  });

  return box;
};

/**
 * Turns pieces that lost their support into one falling body. The meshes move under a group that
 * follows the body. `from` is where the blast was: the group leans away from it. Remove the
 * pieces' own static colliders first.
 */
export const collapse = (
  { rapier, scene, world }: { rapier: typeof RAPIER; scene: Object3D; world: RAPIER.World },
  pieces: readonly Object3D[],
  from: Vector3,
  push = 1.5,
) => {
  const group = new Group();

  for (const mesh of pieces) {
    group.position.add(mesh.getWorldPosition(new Vector3()).divideScalar(pieces.length));
  }

  scene.add(group);
  group.updateWorldMatrix(true, false);

  const away = group.position.clone().sub(from).setY(0).normalize();

  const body = world.createRigidBody(
    rapier.RigidBodyDesc.dynamic()
      .setTranslation(group.position.x, group.position.y, group.position.z)
      .setLinvel(away.x * push, 0, away.z * push)
      .setAngvel({ x: away.z * 0.4, y: 0, z: -away.x * 0.4 }),
  );

  for (const mesh of pieces) {
    group.attach(mesh);
    mesh.updateWorldMatrix(true, true);

    const box = ownBox(mesh);
    const half = box.getSize(new Vector3()).multiply(mesh.scale).multiplyScalar(0.49);
    const centre = mesh.localToWorld(box.getCenter(new Vector3()));

    group.worldToLocal(centre);
    world.createCollider(
      rapier.ColliderDesc.cuboid(half.x, half.y, half.z)
        .setTranslation(centre.x, centre.y, centre.z)
        .setRotation(mesh.quaternion),
      body,
    );
  }

  return {
    body,
    /** Once a frame. False when the rubble has come to rest: bake it into the level and forget it. */
    follow() {
      group.position.copy(body.translation());
      group.quaternion.copy(new Quaternion().copy(body.rotation()));

      return !body.isSleeping();
    },
    group,
  };
};
```

## `kit-pieces.ts`

```ts
import { InstancedMesh, Matrix4, Mesh, type Object3D } from "three";

const HIDDEN = new Matrix4().makeScale(0, 0, 0);

/**
 * Draws every piece of a kit-built level with one call per shape and material, however many pieces
 * there are. `take` hides a piece there and answers with a copy of its own that can fall or be hit.
 * Give it pieces that share their geometry, as linked copies from Blender do.
 */
export class KitPieces {
  readonly #slots = new Map<string, { index: number; mesh: InstancedMesh }[]>();
  readonly #pieces: Map<string, Object3D>;

  constructor(scene: Object3D, pieces: readonly Object3D[]) {
    const shapes = new Map<string, { id: string; mesh: Mesh }[]>();

    this.#pieces = new Map(pieces.map((piece) => [piece.name, piece]));

    for (const piece of pieces) {
      piece.updateWorldMatrix(true, true);
      this.#slots.set(piece.name, []);
      piece.traverse((part) => {
        if (part instanceof Mesh) {
          const key = `${part.geometry.uuid} ${part.material.uuid}`;

          shapes.set(key, [...(shapes.get(key) ?? []), { id: piece.name, mesh: part }]);
        }
      });
    }

    for (const parts of shapes.values()) {
      const [first] = parts;

      if (first === undefined) {
        continue;
      }

      const mesh = new InstancedMesh(first.mesh.geometry, first.mesh.material, parts.length);

      for (const [index, part] of parts.entries()) {
        mesh.setMatrixAt(index, part.mesh.matrixWorld);
        this.#slots.get(part.id)?.push({ index, mesh });
      }

      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      scene.add(mesh);
    }
  }

  /** The piece on its own, standing where it stood, or nothing when it was taken before. */
  take(id: string) {
    const piece = this.#pieces.get(id);

    this.#pieces.delete(id);

    for (const { index, mesh } of this.#slots.get(id) ?? []) {
      mesh.setMatrixAt(index, HIDDEN);
      mesh.instanceMatrix.needsUpdate = true;
    }

    return piece;
  }
}
```
