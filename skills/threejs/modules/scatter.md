# `scatter.ts`

Thousands of rocks, trees, crates or grass clumps that cost a few draw calls. The world is cut into square chunks; each chunk that the camera can see is drawn at the detail its distance asks for, and everything else is skipped. Tested with 20,000 rocks of 5,000 triangles: 4 draw calls and 1.1 million triangles instead of 50 million, and choosing them takes 0.06 ms a frame.

1. Make the levels from one model. It is free and runs on this computer: `vg asset optimize --model-url rock.glb --target-triangles 2500 --simplify-error 0.1 --out rock-near.glb`, then the same with 500 and 80. A model with several materials costs that many calls per level, so give scenery one.
2. `until` is where a level ends, in metres. The change must not show: move it out until you can't see it, then check on a phone. The last `until` is where the thing disappears, so hide that in haze.
3. Place by rule, not evenly: Poisson-disk points, thinned by slope, height and distance to paths, in clumps, with a turn and 0.8–1.3 of size each. Clutter in a room or a street has its own rules: `art-direction` → `references/rendering-techniques.md`, "Procedural clutter".
4. `chunk` is 20 m for undergrowth and 60 m for trees. Smaller chunks cull better and cost more per frame.
5. Set `shadowReach` to a little more than the shadow camera covers. That also turns shadows on. Leave it 0 for grass, which then casts none.

It is for things that stay put. For a building's pieces, which have to break, use `kit-pieces.ts` (`3d-action` → `modules/destruction.md`). Big walls and hills also hide what is behind them: split the level into rooms or districts and set `visible = false` on those that no doorway shows (`ship-ready` → `references/performance.md`).

```ts
import {
  BufferAttribute,
  type BufferGeometry,
  type Camera,
  Frustum,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  type Object3D,
  Sphere,
  Vector3,
} from "three";

/** One version of the thing, from heavy to light, used up to `until` metres from the camera. */
export interface Level {
  readonly model: Object3D;
  readonly until: number;
}

interface Chunk {
  readonly bounds: Sphere;
  level: number;
  /** 16 numbers for each copy. */
  readonly matrices: Float32Array;
}

/**
 * A mesh's geometry with its own place in the model baked in. `vg asset optimize` stores small whole
 * numbers and keeps their scale on the node, so they become ordinary numbers first.
 */
const baked = ({ geometry, matrixWorld }: Mesh) => {
  const own = geometry.clone();

  for (const name of ["position", "normal", "tangent"]) {
    const from = own.getAttribute(name);

    if (from !== undefined) {
      const { count, itemSize } = from;
      const values = Float32Array.from({ length: count * itemSize }, (_, index) =>
        from.getComponent(Math.floor(index / itemSize), index % itemSize),
      );

      own.setAttribute(name, new BufferAttribute(values, itemSize));
    }
  }

  return own.applyMatrix4(matrixWorld);
};

const partsOf = (model: Object3D) => {
  const parts: { geometry: BufferGeometry; material: Material | Material[] }[] = [];

  model.updateWorldMatrix(true, true);
  model.traverse((node) => {
    if (node instanceof Mesh) {
      parts.push({ geometry: baked(node), material: node.material });
    }
  });

  return parts;
};

/**
 * Thousands of copies of one thing for a handful of draw calls. The copies are sorted into square
 * chunks. Each chunk picks its version by distance, and a chunk that nobody sees isn't drawn.
 */
export class Scatter extends Group {
  readonly #chunks: Chunk[] = [];
  readonly #levels: readonly Level[];
  readonly #meshes: InstancedMesh[][] = [];
  readonly #frustum = new Frustum();
  readonly #view = new Matrix4();
  readonly #last = new Matrix4().makeScale(0, 0, 0);
  /** Chunks this close are drawn behind the camera too, so that their shadows don't vanish. */
  readonly shadowReach: number;

  constructor(
    levels: readonly Level[],
    places: readonly Matrix4[],
    { chunk = 20, shadowReach = 0 }: { chunk?: number; shadowReach?: number } = {},
  ) {
    super();
    this.#levels = levels;
    this.shadowReach = shadowReach;

    const squares = new Map<string, Matrix4[]>();
    const at = new Vector3();

    for (const place of places) {
      at.setFromMatrixPosition(place);

      const key = `${Math.floor(at.x / chunk)},${Math.floor(at.z / chunk)}`;
      const square = squares.get(key) ?? [];

      square.push(place);
      squares.set(key, square);
    }

    const reach = new Sphere();
    const whole = new Sphere().makeEmpty();

    for (const { model } of levels) {
      this.#meshes.push(
        partsOf(model).map(({ geometry, material }) => {
          const mesh = new InstancedMesh(geometry, material, places.length);

          mesh.castShadow = shadowReach > 0;
          mesh.receiveShadow = true;

          geometry.computeBoundingSphere();
          whole.union(geometry.boundingSphere ?? reach.makeEmpty());
          mesh.frustumCulled = false;
          mesh.count = 0;
          this.add(mesh);

          return mesh;
        }),
      );
    }

    for (const square of squares.values()) {
      const bounds = new Sphere().makeEmpty();
      const matrices = new Float32Array(square.length * 16);

      for (const [index, place] of square.entries()) {
        bounds.union(reach.copy(whole).applyMatrix4(place));
        place.toArray(matrices, index * 16);
      }

      this.#chunks.push({ bounds, level: -1, matrices });
    }
  }

  /** The level for a distance. A chunk goes back to a heavier version only 10% closer, so it never flickers. */
  #levelAt(distance: number, now: number) {
    const next = this.#levels.findIndex(({ until }) => distance < until);
    const wanted = next === -1 ? this.#levels.length : next;
    const edge = this.#levels[wanted]?.until ?? 0;

    return wanted === now - 1 && distance > edge * 0.9 ? now : wanted;
  }

  /** Once a frame, after the camera moved. Does nothing while the camera stands still. */
  update(camera: Camera) {
    camera.updateMatrixWorld();
    this.#view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

    if (this.#view.equals(this.#last)) {
      return;
    }

    this.#last.copy(this.#view);
    this.#frustum.setFromProjectionMatrix(
      this.#view,
      camera.coordinateSystem,
      camera.reversedDepth,
    );

    const eye = new Vector3().setFromMatrixPosition(camera.matrixWorld);
    const counts = this.#levels.map(() => 0);

    for (const chunk of this.#chunks) {
      const distance = Math.max(0, chunk.bounds.distanceToPoint(eye));

      chunk.level = this.#levelAt(distance, chunk.level);

      const meshes = this.#meshes[chunk.level];
      const seen = distance < this.shadowReach || this.#frustum.intersectsSphere(chunk.bounds);

      if (meshes === undefined || !seen) {
        continue;
      }

      const from = counts[chunk.level] ?? 0;

      for (const mesh of meshes) {
        mesh.instanceMatrix.array.set(chunk.matrices, from * 16);
      }

      counts[chunk.level] = from + chunk.matrices.length / 16;
    }

    for (const [level, meshes] of this.#meshes.entries()) {
      const count = counts[level] ?? 0;

      for (const mesh of meshes) {
        mesh.count = count;
        mesh.visible = count > 0;
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, count * 16);
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }
}
```
