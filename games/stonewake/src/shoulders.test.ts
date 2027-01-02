import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { loadRoster } from "./roster.ts";
import { fullSpeed } from "./motion/gait.ts";
import { rehearsal } from "./motion/rehearsal.ts";
import { heroes } from "./heroes.ts";
import { refineShoulders } from "./shoulders.ts";

// WARNING: This test only decodes the packed geometry and skinning data.
Object.assign(globalThis, { self: globalThis, createImageBitmap: () => ({ height: 1, width: 1 }) });

const roster = readFileSync(new URL("../public/roster.bin", import.meta.url));
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

const motion = readFileSync(new URL("../public/motion.bin", import.meta.url));
const fighters = await loadRoster(Uint8Array.from(roster).buffer, Uint8Array.from(motion).buffer);

const isSkin: (node?: T.Object3D) => node is T.SkinnedMesh = (node) =>
  node instanceof T.SkinnedMesh;

const sample = (skin: T.SkinnedMesh) => {
  const { geometry, skeleton } = skin;
  const joint = geometry.getAttribute("skinIndex");
  const weight = geometry.getAttribute("skinWeight");
  const { index } = geometry;
  assert.ok(index);

  const arm = skeleton.bones.map(({ name }) =>
    /(?:Right|Left)(?:Arm|ForeArm|Shoulder)$/u.test(name),
  );

  const affected = Array.from({ length: joint.count }, (_, i) =>
    [0, 1, 2, 3].some(
      (j) => weight.getComponent(i, j) > 0 && arm[joint.getComponent(i, j)] === true,
    ),
  );

  const points = new Map<number, T.Vector3>();
  const edges: { a: T.Vector3; b: T.Vector3; length: number }[] = [];

  const point = (i: number) => {
    const v =
      points.get(i) ?? skin.getVertexPosition(i, new T.Vector3()).applyMatrix4(skin.matrixWorld);

    points.set(i, v);

    return v;
  };

  for (let t = 0; t < index.count; t += 1) {
    const i = index.getX(t);
    const k = index.getX(t % 3 === 2 ? t - 2 : t + 1);

    if (affected[i] === true || affected[k] === true) {
      const a = point(i);
      const b = point(k);
      const length = a.distanceTo(b);

      if (length >= 0.004) {
        edges.push({ a, b, length });
      }
    }
  }

  return () => {
    for (const [i, v] of points) {
      skin.getVertexPosition(i, v).applyMatrix4(skin.matrixWorld);
    }

    let max = 0;
    let worst = 0;
    let count = 0;

    for (const { a, b, length } of edges) {
      const d = a.distanceTo(b);
      max = Math.max(max, d - length);
      worst = Math.max(worst, d / length);

      if (d > 2 * length) {
        count += 1;
      }
    }

    return { max, worst, count, bounds: new T.Box3().setFromPoints([...points.values()]) };
  };
};

const checkWeights = (skin: T.SkinnedMesh, before: number[], original: number[]) => {
  const { geometry, skeleton } = skin;
  const position = geometry.getAttribute("position");
  const weights = geometry.getAttribute("skinWeight");
  const joints = geometry.getAttribute("skinIndex");
  const seams = new Map<string, number>();
  let changed = 0;
  let welded = 0;

  for (let i = 0; i < weights.count; i += 1) {
    const sum = weights.getX(i) + weights.getY(i) + weights.getZ(i) + weights.getW(i);
    assert.ok(Math.abs(sum - 1) < 1e-6);

    const start = 4 * i;

    if (
      [0, 1, 2, 3].every(
        (j) =>
          joints.array[start + j] === before[start + j] &&
          weights.array[start + j] === original[start + j],
      )
    ) {
      continue;
    }

    changed += 1;
    const x = position.getX(i);
    const key = [x, position.getY(i), position.getZ(i)].join(",");
    const copy = seams.get(key);
    const opposite = x > 0 ? "Right" : "Left";

    for (let j = 0; j < 4; j += 1) {
      const previous = skeleton.bones[before[start + j] ?? -1];
      const next = skeleton.bones[joints.getComponent(i, j)];
      assert.ok(next && previous);
      assert.doesNotMatch(previous.name, /Hand|Leg|Foot|ToeBase/u);
      assert.doesNotMatch(next.name, /Hand|Leg|Foot|ToeBase/u);
      assert.equal(next.name.includes(opposite), false);

      if (copy !== undefined) {
        welded += 1;
        assert.equal(weights.getComponent(copy, j), weights.getComponent(i, j));
        assert.equal(joints.getComponent(copy, j), joints.getComponent(i, j));
      }
    }

    seams.set(key, i);
  }

  assert.ok(welded > 100);
  assert.ok(changed > 200 && changed < weights.count * 0.35);
};

let offset = 0;

for (const [i, { name, spells }] of heroes.entries()) {
  const size = roster.readUInt32LE(offset);
  const bytes = Uint8Array.from(roster.subarray(offset + 4, offset + 4 + size));
  offset += 4 + size;

  test(`${name} keeps the original rig and reduces shoulder stretch when reaching overhead`, async () => {
    const { scene } = await loader.parseAsync(bytes.buffer, "");
    scene.updateMatrixWorld(true);
    const skin = scene.getObjectByProperty("isSkinnedMesh", true);
    assert.ok(isSkin(skin));
    const measure = sample(skin);
    const indices = skin.geometry.getAttribute("skinIndex");
    const weights = skin.geometry.getAttribute("skinWeight");
    const original = [...indices.array];
    const savedWeights = [...weights.array];
    const rest = [...skin.geometry.getAttribute("position").array];
    const bind = new T.Vector3();
    const overhead = new T.Vector3(0, 1, 0.18).normalize();

    for (const side of ["Right", "Left"]) {
      const arm = scene.getObjectByName(`mixamorig${side}Arm`);
      assert.ok(arm);

      const target = overhead
        .clone()
        .applyQuaternion(arm.getWorldQuaternion(new T.Quaternion()).invert());

      arm.quaternion.multiply(new T.Quaternion().setFromUnitVectors(bind.set(0, 1, 0), target));
    }

    scene.updateMatrixWorld(true);
    const before = measure();
    refineShoulders(skin);
    const after = measure();
    assert.ok(before.bounds.min.distanceTo(after.bounds.min) < 0.022);
    assert.ok(before.bounds.max.distanceTo(after.bounds.max) < 0.022);
    assert.ok(
      after.count <= before.count * 0.25,
      `${name} stretched ${after.count} edges after refinement vs ${before.count} before`,
    );
    checkWeights(skin, original, savedWeights);
    assert.deepEqual([...skin.geometry.getAttribute("position").array], rest);
  });

  test(`${name} limits shoulder pulling in every cast, standing and on the run`, () => {
    const spawn = fighters[i];
    assert.ok(spawn);
    const on = rehearsal(spawn(new T.Scene(), 0));
    const { root } = on.avatar;
    const skin = root.getObjectByProperty("isSkinnedMesh", true);
    assert.ok(isSkin(skin));
    root.updateMatrixWorld(true);
    const measure = sample(skin);
    on.step(1 / 60);

    for (const { x, most } of [
      { x: 0, most: 4.5 },
      { x: fullSpeed, most: 8 },
    ]) {
      on.run(x, 0);

      for (const spell of spells) {
        on.cast(spell);

        for (let frame = 1; frame <= (spell.windup + 0.7) * 60; frame += 1) {
          on.step(1 / 60);

          if (frame % 4 === 0) {
            root.updateMatrixWorld(true);
            const { worst, max } = measure();
            const when = `${spell.kind} after ${frame} frames`;
            assert.ok(worst < most, `${when} stretches skin ${worst.toFixed(1)} times`);
            assert.ok(max < 0.062, `${when} pulls skin ${max.toFixed(3)} m`);
          }
        }
      }
    }
  });
}

test("Cael's inner tunic stays close to the white sleeve in every cast", () => {
  const [spawn] = fighters;
  const [cael] = heroes;
  assert.ok(spawn);
  const on = rehearsal(spawn(new T.Scene(), 0));
  const { root } = on.avatar;
  const skin = root.getObjectByProperty("isSkinnedMesh", true);
  assert.ok(isSkin(skin));

  const point = (i: number) =>
    skin.getVertexPosition(i, new T.Vector3()).applyMatrix4(skin.matrixWorld);

  for (const spell of cael.spells) {
    on.cast(spell);

    for (let frame = 1; frame <= (spell.windup + 0.5) * 60; frame += 1) {
      on.step(1 / 60);
      root.updateMatrixWorld(true);

      for (const [inside, sleeve] of [
        [12_225, 10_688],
        [12_229, 10_690],
        [8304, 785],
        [8303, 785],
      ] as const) {
        const gap = point(inside).distanceTo(point(sleeve));
        assert.ok(gap < 0.032, `${spell.kind}: lining at ${inside} is ${gap.toFixed(3)} m off`);
      }
    }
  }
});
