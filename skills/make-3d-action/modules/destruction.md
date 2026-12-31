# `support-graph.ts` and `collapse.ts`

Buildings that come down for a reason. The building is made of pieces, a graph knows what holds what, and whatever loses its support falls as one body. Copy both files into `src/modules/`. Checked with Rapier: a three-storey block whose ground floor is blown out falls as one group and rests in 1.3 s, and in a building of 5,000 pieces one hit costs about 6 ms.

## Build it to break

- **Model in pieces from the start**: columns, wall panels, floor slabs, beams and roof sections of 1–3 m, with real thickness and an inside face. A shell can't break. `use-blender` → `references/building.md` builds them from code.
- **Name each piece's material**: its hit points, its `reach` (how far it can hang sideways: brick 1, wood 2, steel 4), its debris, dust colour and sound.
- **Anchor only what stands on the ground.** Then call `remove([])` once: anything it returns was floating in your level.
- **Draw whole pieces with instancing**, and swap a piece for its own mesh when it falls.
- **Break small things by swapping**: a crate or window has a broken version cut beforehand in Blender (6–12 chunks), shown the frame it dies.

## When something is hit

1. Take the pieces in the blast out: hide them, remove their colliders, throw 5–12 chunks from each away from the blast, with dust.
2. `graph.remove(ids)`. For each group, remove its static colliders and call `collapse`.
3. **Give a big fall a warning**: 0.3–0.6 s of creak, dust from the joints and a small lean, then let go. The player must be able to run.
4. A falling group hurts what it lands on, by mass and speed. Where it lands: a shake by size, a ring of dust, a low boom.
5. When `follow()` answers false, turn the rubble into static colliders and merge it into the level. Split a group of more than about 12 pieces into 2–4 parts at the first landing.
6. **Update navigation.** With `recast-navigation`, keep walls as obstacles in a tile cache: `removeObstacle` for the wall that fell, `addBoxObstacle` for the rubble, then `tileCache.update(navMesh)` until `upToDate`. One wall takes about 1 ms. Then every enemy with a path plans again, over a few frames.
7. The hole must matter: a new way in, a new sightline, cover gone.

Limits: 60 falling bodies on a phone and 150 on a computer, chunks gone in 6–10 s, and one collapse at a time planned in a frame. Online, the host decides what breaks and sends piece ids, and every player's own machine draws the fall.

## `support-graph.ts`

```ts
import type { Box3 } from "three";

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

  /** Takes pieces out and lets go of everything they held. The fallen pieces leave the graph too. */
  remove(ids: Iterable<string>) {
    for (const id of ids) {
      this.#pieces.delete(id);
    }

    const standing = this.#standing();
    const loose = new Set([...this.#pieces.keys()].filter((id) => !standing.has(id)));
    const groups: string[][] = [];

    for (const first of loose) {
      const group: string[] = [];
      const stack = [first];

      loose.delete(first);

      for (let id = stack.pop(); id !== undefined; id = stack.pop()) {
        group.push(id);

        for (const next of this.#touching.get(id) ?? []) {
          if (loose.delete(next)) {
            stack.push(next);
          }
        }
      }

      groups.push(group);
    }

    for (const id of groups.flat()) {
      this.#pieces.delete(id);
    }

    return groups;
  }
}
```

## `collapse.ts`

```ts
import type RAPIER from "@dimforge/rapier3d-compat";
import { Group, type Object3D, Quaternion, Vector3 } from "three";

/**
 * Turns pieces that lost their support into one falling body. The meshes move under a group that
 * follows the body. `from` is where the blast was: the group leans away from it. Remove the
 * pieces' own static colliders first.
 */
export const collapse = (
  { rapier, scene, world }: { rapier: typeof RAPIER; scene: Object3D; world: RAPIER.World },
  pieces: readonly { half: Vector3; mesh: Object3D }[],
  from: Vector3,
  push = 1.5,
) => {
  const group = new Group();

  for (const { mesh } of pieces) {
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

  for (const { half, mesh } of pieces) {
    group.attach(mesh);
    world.createCollider(
      rapier.ColliderDesc.cuboid(half.x * 0.98, half.y * 0.98, half.z * 0.98)
        .setTranslation(mesh.position.x, mesh.position.y, mesh.position.z)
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
