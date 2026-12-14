import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { geoLayoutKey, meshSourceOf, ModelCache } from "../src/assets/loader.ts";
import {
  CONSTRUCTION_VEHICLES,
  editorModelUrls,
  KK_CARS,
  modelUrl,
  POLICE_CAR,
  SERVICE_CARS,
  TRAFFIC_CARS,
} from "../src/assets/manifest.ts";
import { finishTractor } from "../src/assets/street-fleet.ts";
import { isMesh } from "../src/shared/three-guards.ts";

type Check = (name: string, condition: boolean, detail?: string) => void;

const consistentCaps = (
  positions: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  index: THREE.BufferAttribute,
) => {
  const winding = new Map<number, number>();

  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    const b = index.getX(i + 1);
    const c = index.getX(i + 2);

    if (positions.getY(a) !== positions.getY(b) || positions.getY(a) !== positions.getY(c)) {
      continue;
    }

    const area =
      (positions.getX(b) - positions.getX(a)) * (positions.getZ(c) - positions.getZ(a)) -
      (positions.getZ(b) - positions.getZ(a)) * (positions.getX(c) - positions.getX(a));

    if ((winding.get(a) ?? area) * area < 0) {
      return false;
    }

    winding.set(a, area);
  }

  return true;
};

const tractor = async (name: string, material: THREE.Material, check: Check) => {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(`public/models/cars/${name}.glb`);

  for (const texture of doc.getRoot().listTextures()) {
    texture.dispose();
  }

  const bytes = await io.writeBinary(doc);
  const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, "");
  const nodes: THREE.Mesh[] = [];
  scene.traverse((object) => {
    if (isMesh(object)) {
      nodes.push(object);
    }
  });
  scene.updateMatrixWorld();
  const matrices = nodes.map((mesh) => mesh.matrixWorld.clone());
  finishTractor(scene, name === "tractor-shovel");
  scene.updateMatrixWorld();
  const after: THREE.Mesh[] = [];
  scene.traverse((object) => {
    if (isMesh(object)) {
      after.push(object);
    }
  });
  check(
    `${name} keeps the baked construction mesh references and transforms`,
    after.length === nodes.length &&
      after.length > 0 &&
      after.every((mesh, i) => mesh === nodes[i] && matrices[i]?.equals(mesh.matrixWorld) === true),
  );
  check(
    `${name} uses street enamel on every component`,
    after.every((mesh) => mesh.material === material && mesh.geometry.hasAttribute("color")),
  );
};

export const checkStreetFleet = async (check: Check) => {
  const cache = new ModelCache();
  const names = [...TRAFFIC_CARS, ...SERVICE_CARS, POLICE_CAR, ...KK_CARS, "waymo"];
  const urls = names.map((id) => modelUrl("cars", id));
  const editor = editorModelUrls();
  check(
    "editor covers every legacy vehicle",
    [...KK_CARS, "waymo"].every((id) => editor.includes(modelUrl("cars", id))),
  );
  await cache.preload(urls);

  const parts = urls.map((url) => {
    const mesh = cache.instance(url);

    if (!isMesh(mesh) || Array.isArray(mesh.material) || !mesh.geometry.index) {
      throw new TypeError(`Expected one indexed street mesh at ${url}`);
    }

    const src = meshSourceOf(mesh);
    const faces = mesh.geometry.index.count / 3;
    const positions = mesh.geometry.getAttribute("position");
    const bounds = cache.bounds(url);
    check(
      `${mesh.name} horizontal caps keep consistent winding`,
      consistentCaps(positions, mesh.geometry.index),
    );
    check(
      `${mesh.name} is a grounded and batchable fleet model`,
      src?.url === url &&
        src.idx === 0 &&
        cache.srcMesh(url, 0)?.geometry === mesh.geometry &&
        mesh.children.length === 0 &&
        Math.abs(bounds.min.y) < 0.001 &&
        bounds.size.x > 1 &&
        bounds.size.x < 1.7 &&
        bounds.size.z > 2 &&
        bounds.size.z < 2.8 &&
        mesh.geometry.hasAttribute("color") &&
        mesh.geometry.hasAttribute("normal") &&
        mesh.geometry.hasAttribute("uv") &&
        faces > 0 &&
        faces < 3000,
      `${faces} triangles`,
    );

    return {
      geometry: mesh.geometry,
      material: mesh.material,
      vertices: positions.count,
      indices: mesh.geometry.index.count,
    };
  });

  const [first] = parts;

  if (!first) {
    throw new Error("Missing traffic");
  }

  check(
    "moving, parked and editor vehicles share one compatible material and vertex layout",
    parts.every(
      (part) =>
        part.material === first.material &&
        geoLayoutKey(part.geometry) === geoLayoutKey(first.geometry),
    ),
  );

  const batch = new THREE.BatchedMesh(
    parts.length,
    parts.reduce((n, p) => n + p.vertices, 0),
    parts.reduce((n, p) => n + p.indices, 0),
    first.material,
  );

  for (const part of parts) {
    batch.addInstance(batch.addGeometry(part.geometry));
  }

  batch.computeBoundingSphere();
  check(
    "street fleet fits one batch with finite geometry",
    batch.instanceCount === names.length && Number.isFinite(batch.boundingSphere?.radius),
  );
  batch.dispose();
  await Promise.all(
    CONSTRUCTION_VEHICLES.map(async (name) => {
      await tractor(name, first.material, check);
    }),
  );
};
