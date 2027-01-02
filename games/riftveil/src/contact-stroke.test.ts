import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "three";
import { contactPool } from "./brush.ts";
import { streamers } from "./streamers.ts";

const isMesh: (node: T.Object3D) => node is T.Mesh = (node) => node instanceof T.Mesh;
const disposed = () => assert.fail("Contact resources must survive reuse");

const contact = (scene: T.Scene) => {
  const mesh = scene.children.find(isMesh);
  assert.ok(mesh && mesh.material instanceof T.ShaderMaterial);
  const color: unknown = mesh.material.uniforms.tint?.value;
  assert.ok(color instanceof T.Color);

  return { mesh, material: mesh.material, color };
};

test("contact expiry and round resets preserve the mesh, material and shared geometry", () => {
  const scene = new T.Scene();
  const pool = contactPool(scene);
  const palm = new T.Vector3(1, 2, 3);
  const target = new T.Vector3(5, 2, 3);
  pool.emit(palm, target, 0xff_00_00);
  const { mesh, material, color } = contact(scene);
  const { geometry } = mesh;
  geometry.addEventListener("dispose", disposed);
  material.addEventListener("dispose", disposed);

  for (let i = 0; i < 32; i += 1) {
    pool.beginFrame(0.044, false);
    assert.equal(mesh.scale.x, 0.78 / 4);
    pool.beginFrame(0.044, false);
    assert.equal(scene.children.length, 0);
    pool.beginFrame(0.18, true);
    pool.emit(target, palm, 0x00_ff_00);
    assert.equal(mesh.scale.x, 0.35);
    assert.ok(mesh.position.equals(target));
    assert.ok(mesh.localToWorld(new T.Vector3(0, 0, 1)).distanceTo(palm) < 1e-6);
    assert.equal(color.getHex(), 0x00_ff_00);
    pool.reset();
    assert.equal(scene.children.length, 0);
    pool.emit(palm, target, 0xff_00_00);
    assert.equal(contact(scene).mesh, mesh);
    assert.equal(mesh.material, material);
    assert.equal(mesh.geometry, geometry);
    assert.equal(color.getHex(), 0xff_00_00);
  }

  geometry.removeEventListener("dispose", disposed);
  material.removeEventListener("dispose", disposed);
});

test("eight simultaneous salvos share geometry and retain independent colors and ages", () => {
  const scene = new T.Scene();
  const pool = contactPool(scene);
  const palm = new T.Vector3();
  const target = new T.Vector3(0, 0, 3);
  pool.emit(palm, target, 0xff_00_00);
  const first = contact(scene);
  pool.beginFrame(0.044, false);

  for (let i = 0; i < 24; i += 1) {
    pool.emit(palm, target, 0x00_00_ff);
  }

  assert.equal(scene.children.length, 24);
  assert.equal(first.color.getHex(), 0xff_00_00);
  pool.beginFrame(0.044, false);
  assert.equal(scene.children.length, 23);
  const next = contact(scene);
  assert.equal(next.mesh.geometry, first.mesh.geometry);
  assert.notEqual(next.material, first.material);
  assert.equal(next.color.getHex(), 0x00_00_ff);
  pool.reset();
  assert.equal(scene.children.length, 0);
});

test("each bolt core blends with its streamer's opacity before the surrounding strips", () => {
  for (const kind of ["flare", "gale", "lance", "shard", "salvo", "spark"]) {
    const head = new T.Group();
    const { core, opacity } = streamers(head, 0xff_ff_ff, 0, 4.7, kind);
    const strips = head.children.find((child) => child !== core);
    assert.ok(core && strips);
    assert.ok(core.renderOrder < strips.renderOrder);
    assert.equal(core.material.uniforms.opacity, opacity);
    assert.equal(core.material.transparent, true);
    assert.equal(core.material.depthWrite, false);
    assert.equal(core.material.depthTest, true);
  }
});
