import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "three";
import { skyline } from "./skyline.ts";

const isMesh: (node: T.Object3D) => node is T.Mesh = (node) => node instanceof T.Mesh;

const isInstanced: (node: T.Mesh) => node is T.InstancedMesh = (node) =>
  node instanceof T.InstancedMesh;

const build = () => {
  const scene = new T.Scene();
  const rock = new T.MeshStandardMaterial();
  const tex = new T.Texture();
  const update = skyline(scene, rock, tex);
  const meshes = scene.children.filter(isMesh);
  const instances = meshes.filter(isInstanced);
  const shards = instances.find(({ material }) => material === rock);
  const glows = instances.find(({ material }) => material !== rock);
  const gold = meshes.find((node) => node !== glows && node.material !== rock);
  assert.ok(shards && glows && gold);

  return { scene, meshes, shards, glows, gold, tex, update };
};

test("the skyline fits four draws and every glow surrounds a gold finial", () => {
  const { scene, meshes, shards, glows, gold, tex } = build();
  assert.equal(scene.children.length, 4);
  assert.equal(meshes.length, 4);

  for (const mesh of meshes) {
    assert.equal(mesh.children.length, 0);
    assert.ok(!Array.isArray(mesh.material));
  }

  assert.equal(shards.count, 70);
  assert.equal(glows.count, 16);
  assert.ok(glows.material instanceof T.MeshBasicMaterial);
  assert.equal(glows.material.map, tex);
  assert.equal(glows.material.blending, T.AdditiveBlending);
  assert.equal(glows.material.depthWrite, false);
  const colors = gold.geometry.getAttribute("color");
  const points = gold.geometry.getAttribute("position");
  const color = new T.Color();
  const corners: T.Vector3[] = [];

  for (let i = 0; i < colors.count; i += 1) {
    if (color.fromBufferAttribute(colors, i).getHex() === 0xff_e7_ac) {
      corners.push(new T.Vector3().fromBufferAttribute(points, i));
    }
  }

  const matrix = new T.Matrix4();

  for (let i = 0; i < glows.count; i += 1) {
    glows.getMatrixAt(i, matrix);
    const center = new T.Vector3().setFromMatrixPosition(matrix);
    const crystal = corners.filter((p) => p.distanceTo(center) < 1);
    assert.ok(crystal.length > 0);
    const midpoint = new T.Box3().setFromPoints(crystal).getCenter(new T.Vector3());
    assert.ok(midpoint.distanceTo(center) < 0.0001);
  }
});

test("reduced motion leaves the initial and paused shard matrices untouched", () => {
  const { shards, update } = build();
  const { instanceMatrix } = shards;

  for (const dt of [0, 1 / 60]) {
    update(0, dt);
    const initial = [...instanceMatrix.array];
    const { version } = instanceMatrix;
    assert.equal(version, dt === 0 ? 0 : 1);
    update(0, 0);
    update(9, 0);
    assert.equal(instanceMatrix.version, version);
    assert.deepEqual([...instanceMatrix.array], initial);
  }
});

test("the shard batch bounds cover the full bob and spin without changing", () => {
  const { shards, update } = build();
  const { boundingSphere } = shards;
  assert.ok(boundingSphere);
  const bounds = boundingSphere.clone();
  const vertices = shards.geometry.getAttribute("position");
  const point = new T.Vector3();
  const matrix = new T.Matrix4();
  const scale = new T.Vector3();
  const rotation = new T.Quaternion();

  const initial = Array.from({ length: shards.count }, (_, i) => {
    shards.getMatrixAt(i, matrix);
    matrix.decompose(point, rotation, scale);

    return { height: point.y, orientation: rotation.clone() };
  });

  let time = 0;

  for (const dt of [Math.PI / 2, Math.PI, 7, 9]) {
    time += dt;
    update(time, dt);
    assert.ok(bounds.equals(boundingSphere));

    for (const [i, { height, orientation }] of initial.entries()) {
      shards.getMatrixAt(i, matrix);
      matrix.decompose(point, rotation, scale);
      const expected = height + 0.42 * Math.sin(time + i);
      assert.ok(Math.abs(point.y - expected) < 0.00001);
      assert.ok(Math.abs(rotation.angleTo(orientation) - time * 0.14) < 0.00001);

      for (let j = 0; j < vertices.count; j += 1) {
        point.fromBufferAttribute(vertices, j).applyMatrix4(matrix);
        assert.ok(bounds.containsPoint(point));
      }
    }
  }
});
