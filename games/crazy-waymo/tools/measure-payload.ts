import { buildRoadParts } from "../src/world/roads.ts";
import { RoadNetwork } from "../src/world/network.ts";
import { makeTerrain } from "../src/world/sf-map.ts";
import { generateCity } from "../src/world/grid.ts";
import { makeGroundColorAt, makeGroundOffset } from "../src/world/ground.ts";
import * as THREE from "three";
import { isMesh } from "../src/shared/three-guards.ts";

const network = new RoadNetwork();
const terrain = makeTerrain();
const plan = generateCity();

const parts = buildRoadParts(network, terrain);
let roadBytes = 0;
let roadVerts = 0;

for (const p of parts) {
  roadBytes += p.position.byteLength + p.normal.byteLength + (p.uv?.byteLength ?? 0);
  roadVerts += p.position.length / 3;
}

const ground = terrain.buildMesh(
  new THREE.MeshBasicMaterial(),
  makeGroundColorAt(plan, terrain),
  makeGroundOffset(network),
);

let tileBytes = 0;
let tileVerts = 0;

for (const t of ground.children) {
  if (!isMesh(t)) {
    continue;
  }

  const g = t.geometry;

  for (const k of ["position", "normal", "color"]) {
    const a = g.attributes[k];

    if (a !== undefined) {
      tileBytes += a.array.byteLength;
    }
  }

  if (g.index) {
    tileBytes += g.index.array.byteLength;
  }

  tileVerts += g.getAttribute("position").count;
}

console.log(
  JSON.stringify({
    roadMB: +(roadBytes / 1e6).toFixed(1),
    roadVerts,
    tileMB: +(tileBytes / 1e6).toFixed(1),
    tileVerts,
    totalMB: +((roadBytes + tileBytes) / 1e6).toFixed(1),
  }),
);
