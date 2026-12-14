import * as THREE from "three";

import { BoostPlume } from "../src/fx/boost-plume.ts";
import { DriftTrails } from "../src/fx/trails.ts";
import { ChaseCamera } from "../src/fx/camera-rig.ts";
import { renderCapabilities, setRenderCapabilities } from "../src/render/capabilities.ts";
import { CAMERA } from "../src/shared/constants.ts";
import { buildFreeways, isFreewayDeckContact } from "../src/world/freeways.ts";
import { makeLandClassAt, wheelSurface } from "../src/world/land-class.ts";
import { RoadNetwork } from "../src/world/network.ts";
import { CeilingIndex, deckCeilings, SolidIndex } from "../src/world/solid-index.ts";
import { DriveSurface } from "../src/world/surface.ts";
import { Terrain } from "../src/world/terrain.ts";
import type { CityRestPayload } from "../src/world/city.ts";
import type { AuditWorld } from "./geometry-audit.mts";
import { isMesh } from "../src/shared/three-guards.ts";

type Check = (name: string, condition: boolean, detail?: string) => void;

const pixelWidth = (
  rig: ChaseCamera,
  car: { readonly position: THREE.Vector3; readonly heading: number },
) => {
  const dx = Math.cos(car.heading);
  const dz = -Math.sin(car.heading);

  const left = new THREE.Vector3(
    car.position.x - dx,
    car.position.y + 1,
    car.position.z - dz,
  ).project(rig.camera);

  const right = new THREE.Vector3(
    car.position.x + dx,
    car.position.y + 1,
    car.position.z + dz,
  ).project(rig.camera);

  return Math.abs(right.x - left.x) * 422;
};

const hillHeight = (_x: number, z: number) => {
  const f = THREE.MathUtils.clamp(-z / 13, 0, 1);

  return -z * 0.72 + Math.sin(f * Math.PI) * 3;
};

const sampleFreewayDeck = (
  world: AuditWorld,
  positions: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  landAt: ReturnType<typeof makeLandClassAt>,
) => {
  const stride = Math.max(1, Math.floor(positions.count / (3 * 256))) * 3;
  let matched = 0;
  let samples = 0;
  let slopes = 0;
  let approach = "";
  let span = "";
  let underpass: { x: number; y: number; z: number; kind: string } | null = null;

  for (let i = 0; i + 2 < positions.count; i += stride) {
    const x = (positions.getX(i) + positions.getX(i + 1) + positions.getX(i + 2)) / 3;
    const y = (positions.getY(i) + positions.getY(i + 1) + positions.getY(i + 2)) / 3;
    const z = (positions.getZ(i) + positions.getZ(i + 1) + positions.getZ(i + 2)) / 3;

    const slope =
      Math.max(positions.getY(i), positions.getY(i + 1), positions.getY(i + 2)) -
      Math.min(positions.getY(i), positions.getY(i + 1), positions.getY(i + 2));

    samples += 1;

    if (isFreewayDeckContact(world.terrain, world.network, x, z, y + 0.03)) {
      matched += 1;
    }

    if (slope > 0.03) {
      slopes += 1;
    }

    const ground = world.terrain.heightAt(x, z);
    const clearance = y - ground;
    const coordinate = `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`;

    if (!approach && slope > 0.03 && clearance > 0.5 && clearance < 3) {
      approach = coordinate;
    }

    if (!span && clearance > 6) {
      span = coordinate;
    }

    const kind = wheelSurface(landAt(x, z));

    if (!underpass && clearance > 4 && kind !== "road" && kind !== "concrete") {
      underpass = { kind, x, y: ground, z };
    }
  }

  return { approach, matched, samples, slopes, span, underpass };
};

const findConcrete = (group: THREE.Group) => {
  const m = group.getObjectByName("freeway-concrete");

  if (!m || !isMesh(m)) {
    throw new TypeError("Freeway structure missing");
  }

  return m;
};

const orderedTriangles = (mesh: THREE.Mesh) => {
  const pos = mesh.geometry.getAttribute("position");
  const uv = mesh.geometry.getAttribute("uv");
  const normal = mesh.geometry.getAttribute("normal");
  const keys: string[] = [];

  for (let i = 0; i < pos.count; i += 3) {
    let key = "";

    for (let j = i; j < i + 3; j += 1) {
      key += `${[
        pos.getX(j),
        pos.getY(j),
        pos.getZ(j),
        normal.getX(j),
        normal.getY(j),
        normal.getZ(j),
        uv.getX(j),
        uv.getY(j),
      ].join(",")}|`;
    }

    keys.push(key);
  }

  return keys.toSorted();
};

const checkViaduct = (check: Check, world: AuditWorld) => {
  const saved = renderCapabilities();

  try {
    setRenderCapabilities({ multiDraw: false });
    const base = buildFreeways(world.terrain, world.network);
    setRenderCapabilities({ multiDraw: true });
    const split = buildFreeways(world.terrain, world.network);
    const before = findConcrete(base);
    const after = findConcrete(split);
    check(
      "Viaduct sections retain one multi-draw batch",
      after instanceof THREE.BatchedMesh && after.instanceCount > 1 && after.perObjectFrustumCulled,
    );
    const first = orderedTriangles(before);
    const second = orderedTriangles(after);
    check(
      "Sectioning preserves the position, winding, normals and member channels of every viaduct triangle",
      first.length === second.length && first.every((k, i) => k === second[i]),
      `${first.length} triangles`,
    );

    for (const group of [base, split]) {
      group.traverse((object) => {
        if (object instanceof THREE.BatchedMesh) {
          object.dispose();
        } else if (isMesh(object)) {
          object.geometry.dispose();
        }
      });
    }
  } finally {
    setRenderCapabilities(saved);
  }
};

const checkFreewayContacts = (check: Check, world: AuditWorld) => {
  const group = buildFreeways(world.terrain, world.network);
  const deck = group.getObjectByName("freeway-deck");

  if (deck === undefined || !isMesh(deck)) {
    throw new TypeError("Freeway deck fixture missing");
  }

  const positions = deck.geometry.getAttribute("position");
  const landAt = makeLandClassAt(world.plan, world.terrain);

  const { matched, samples, slopes, approach, span, underpass } = sampleFreewayDeck(
    world,
    positions,
    landAt,
  );

  check(
    "freeway tire material matches rendered mainline and sloped approach triangles",
    samples >= 200 && matched === samples && slopes > 10 && approach !== "" && span !== "",
    `${matched}/${samples} contacts; ${slopes} sloped; approach ${approach}; span ${span}`,
  );
  check(
    "loose terrain beneath a freeway keeps its own tire material",
    underpass !== null &&
      !isFreewayDeckContact(world.terrain, world.network, underpass.x, underpass.z, underpass.y),
    underpass === null
      ? "missing underpass fixture"
      : `${underpass.kind} at ${underpass.x.toFixed(2)},${underpass.y.toFixed(2)},${underpass.z.toFixed(2)}`,
  );
  group.traverse((object) => {
    if (isMesh(object)) {
      object.geometry.dispose();
    }
  });
};

/** This shipped pier stands over a ground cut, below the uncorrected field. */
export const checkWorldDrivingFx = (check: Check, world: AuditWorld, rest: CityRestPayload) => {
  checkFreewayContacts(check, world);
  checkViaduct(check, world);
  const surface = new DriveSurface(world.terrain, world.plan, () => world.network);
  surface.addDecks(rest.decks);
  const x = 196.144;
  const z = -1181.7585;
  const y = surface.heightAt(x, z);
  const normal = surface.normalInto(new THREE.Vector3(), x, z);
  check(
    "flat pier normal follows its deck above corrected ground",
    Math.abs(y - 0.55) < 0.001 &&
      world.terrain.heightAt(x, z) > 1 &&
      normal.distanceToSquared(new THREE.Vector3(0, 1, 0)) < 1e-10,
    `surface ${y.toFixed(2)}u, raw ${world.terrain.heightAt(x, z).toFixed(2)}u, normal ${normal
      .toArray()
      .map((n) => n.toFixed(3))
      .join(",")}`,
  );

  const solids = new SolidIndex(rest.solids);
  const ceilings = new CeilingIndex(deckCeilings(rest.decks));

  const carAt = (cx: number, cz: number, heading: number) => ({
    forwardSpeed: 0,
    heading,
    isBoosting: false,
    position: new THREE.Vector3(cx, surface.heightAt(cx, cz) + 0.3, cz),
    slip: 0,
    speed: 0,
    steer: 0,
    velAngle: null,
  });

  const view = (car: ReturnType<typeof carAt>) => {
    const rig = new ChaseCamera(844 / 390);
    rig.setGround((gx, gz, gy) => surface.floorBelow(gx, gz, gy));
    rig.setCeilings(ceilings);
    rig.snapTo(car);

    for (let i = 0; i < 240; i += 1) {
      rig.update(1 / 60, car, solids);
    }

    rig.camera.updateMatrixWorld(true);

    return rig;
  };

  const downhill = carAt(-199.836, -260, -Math.PI / 2);
  const hill = view(downhill);
  const flat = carAt(-838.5, 452.4, 0);
  const widthRatio = pixelWidth(hill, downhill) / pixelWidth(view(flat), flat);
  check(
    "phone downhill framing preserves the taxi's apparent width",
    widthRatio >= 0.85 && widthRatio <= 1.3,
    `${(widthRatio * 100).toFixed(1)}% of flat-road width`,
  );
  const frameY = downhill.position.clone().project(hill.camera).y;
  check(
    "phone downhill taxi retains space below its wheels",
    frameY > -0.8 && frameY < 0,
    `${(((1 + frameY) * 390) / 2).toFixed(1)}px bottom margin`,
  );
  let clearance = Infinity;

  for (let i = 1; i <= 12; i += 1) {
    const point = downhill.position
      .clone()
      .add(new THREE.Vector3(0, CAMERA.lookHeight, 0))
      .lerp(hill.camera.position, i / 12);

    clearance = Math.min(
      clearance,
      point.y - surface.floorBelow(point.x, point.z, Math.max(point.y, downhill.position.y)),
    );
  }

  check(
    "shorter hill boom retains its entire terrain sightline",
    clearance >= 0.63,
    `${clearance.toFixed(3)}u minimum clearance`,
  );
  let step = 0;
  const before = new THREE.Vector3();

  for (let i = 0; i < 120; i += 1) {
    before.copy(hill.camera.position);
    downhill.position.x -= 0.1;
    downhill.position.y = surface.heightAt(downhill.position.x, downhill.position.z) + 0.3;
    hill.update(1 / 60, downhill, solids);
    step = Math.max(step, before.distanceTo(hill.camera.position));
  }

  check("hill framing changes smoothly while driving", step < 1, `${step.toFixed(3)}u max step`);
};

const checkStackedDecks = (check: Check, camera: ChaseCamera) => {
  const network = new RoadNetwork([], []);

  const surface = new DriveSurface(
    new Terrain([], () => 1),
    { buildingCells: [], cells: [], greenCells: [], roads: [], sizeX: 0, sizeZ: 0 },
    () => network,
  );

  const ground = surface.heightAt(0, 0);
  surface.addDecks([
    { maxX: 20, maxZ: 20, minX: -20, minZ: -20, y: 6, y2: 10 },
    { maxX: 20, maxZ: 20, minX: -20, minZ: -20, y: 14 },
  ]);
  check(
    "camera below stacked bridges keeps the ground floor",
    surface.heightAt(0, 0) === 8 && surface.floorBelow(0, 0, 3) === ground,
  );
  check(
    "camera on a sloping bridge keeps that deck below the upper bridge",
    surface.floorBelow(0, -10, 8) === 7 && surface.floorBelow(0, 10, 10) === 9,
  );
  check(
    "camera above stacked bridges selects the highest eligible deck",
    surface.floorBelow(0, 0, 15) === 14,
  );
  check("camera floor stops at the bridge footprint", surface.floorBelow(20.01, 0, 15) === ground);
  check(
    "tire materials follow each sloped or stacked deck contact",
    surface.isDeckContact(0, -10, 7.03) &&
      surface.isDeckContact(0, 10, 9) &&
      surface.isDeckContact(0, 0, 14),
  );
  check(
    "terrain below bridges keeps its tire material",
    !surface.isDeckContact(0, 0, ground) && !surface.isDeckContact(0, 0, 7),
  );
  check(
    "deck tire material ends at the deck footprint and contact plane",
    !surface.isDeckContact(20.01, 0, 8) && !surface.isDeckContact(0, 0, 8.5),
  );
  camera.setGround((x, z, y) => surface.floorBelow(x, z, y));
  const ceilings = new CeilingIndex(deckCeilings(surface.getDecks()));
  camera.setCeilings(ceilings);
  camera.snapTo({ heading: 0, position: new THREE.Vector3(0, 1.2, 0) });
  const eye = camera.camera.position;
  check(
    "camera cut under a real sloping deck clears ground and soffit",
    eye.y >= ground + 0.6 && eye.y < ceilings.ceilingAt(eye.x, eye.z, 3),
  );
};

const checkHillCamera = (check: Check) => {
  const hill = new ChaseCamera(16 / 9);
  hill.setGround(hillHeight);

  const parked = {
    forwardSpeed: 0,
    heading: 0,
    isBoosting: false,
    position: new THREE.Vector3(0, 1.2, 0),
    slip: 0,
    speed: 0,
    steer: 0,
    velAngle: null,
  };

  hill.snapTo(parked);
  const solids = new SolidIndex([]);

  for (const rootHeight of [0.02, 0.1, 0.3]) {
    const underpass = new ChaseCamera(390 / 844);
    const car = { ...parked, position: new THREE.Vector3(0, rootHeight, 0) };
    underpass.setGround(() => 0);
    underpass.setCeilings(new CeilingIndex([{ maxX: 30, maxZ: 30, minX: -30, minZ: -30, y: 4.2 }]));
    underpass.snapTo(car);

    for (let i = 0; i < 240; i += 1) {
      underpass.update(1 / 60, car, solids);
    }

    const underpassEye = underpass.camera.position;
    const boom = Math.hypot(underpassEye.x - car.position.x, underpassEye.z - car.position.z);
    check(
      `low underpass keeps the taxi outside the camera at root ${rootHeight}u`,
      boom >= CAMERA.distance - 0.01 &&
        underpassEye.y >= 0.65 &&
        underpassEye.y <= 4.2 - CAMERA.ceilingClear + 0.01,
      `${boom.toFixed(2)}u boom, eye ${underpassEye.y.toFixed(2)}u`,
    );
  }

  for (let i = 0; i < 240; i += 1) {
    hill.update(1 / 60, parked, solids);
  }

  const hillEye = hill.camera.position;
  check(
    "downhill camera keeps enough boom to frame the whole taxi",
    Math.hypot(hillEye.x - parked.position.x, hillEye.z - parked.position.z) >= 8,
  );
  let sightlineClearance = Infinity;

  for (let i = 1; i <= 12; i += 1) {
    const f = i / 12;
    const x = parked.position.x + (hillEye.x - parked.position.x) * f;
    const z = parked.position.z + (hillEye.z - parked.position.z) * f;
    const originY = parked.position.y + CAMERA.lookHeight;
    const y = originY + (hillEye.y - originY) * f;
    sightlineClearance = Math.min(sightlineClearance, y - hillHeight(x, z));
  }

  check(
    "downhill camera sightline clears the entire convex crest",
    sightlineClearance >= 0.64,
    `${sightlineClearance.toFixed(3)}u minimum clearance`,
  );
};

const checkTrailsAndPlume = (check: Check) => {
  const trails = new DriftTrails((x) => x * 0.4);
  const side = trails.mesh.geometry.getAttribute("aSide");
  check(
    "drift ribbon shades both edges in one pass",
    !Array.isArray(trails.mesh.material) &&
      trails.mesh.material.forceSinglePass &&
      side.getX(0) === -1 &&
      side.getX(1) === 1,
  );
  trails.emit(0, 10, 10, 0, 1, 1);
  trails.emit(0, 10, 11, 0, 1, 1);
  trails.update(1 / 60);
  check(
    "consecutive contact patches make one ribbon segment",
    trails.mesh.geometry.drawRange.count === 6,
  );

  trails.break();
  trails.emit(0, 10, 12, 0, 1, 1);
  trails.update(1 / 60);
  check(
    "released drift does not reconnect a fading ribbon",
    trails.mesh.geometry.drawRange.count === 6,
  );
  trails.emit(0, 10, 13, 0, 1, 1);
  trails.update(1 / 60);
  check("new drift resumes with its own segment", trails.mesh.geometry.drawRange.count === 12);

  trails.emit(0, 800, 900, 0, 1, 1);
  trails.update(1 / 60);
  check(
    "teleport cannot stretch a ribbon across the city",
    trails.mesh.geometry.drawRange.count === 12,
  );

  const position = trails.mesh.geometry.getAttribute("position");
  const leftRise = position.getY(0) - position.getY(1);
  const slopeRise = (position.getX(0) - position.getX(1)) * 0.4;
  check("ribbon width follows a banked surface", Math.abs(leftRise - slopeRise) < 1e-5);
  trails.update(1);
  trails.update(0);
  check(
    "expired interrupted ribbons disappear",
    !trails.mesh.visible && trails.mesh.geometry.drawRange.count === 0,
  );

  const plume = new BoostPlume({ value: 1 });
  plume.drive(-0.55, 0.5, -2, 0.55, 0.5, -2, 0, 0, -1, 1);

  for (let i = 0; i < 60; i += 1) {
    plume.update(1 / 60);
  }

  const { material } = plume.mesh;

  if (!(material instanceof THREE.ShaderMaterial)) {
    throw new TypeError("Boost plume lost its shader");
  }

  const sustained = Number(material.uniforms.uIntensity?.value);
  plume.drive(-0.55, 0.5, -2, 0.55, 0.5, -2, 0, 0, -1, 0);
  let lastVisibleIntensity = 0;

  for (let i = 0; i < 90; i += 1) {
    plume.update(1 / 60);
    const intensity = Number(material.uniforms.uIntensity?.value);

    if (plume.mesh.visible) {
      lastVisibleIntensity = intensity;
    }
  }

  check(
    "boost plume fades below a tenth of burn before hiding",
    Number.isFinite(sustained) && lastVisibleIntensity < sustained * 0.1 && !plume.mesh.visible,
  );
};

/** Camera terrain/bridge clearance, interrupted ribbons and boost release. */
export const checkDrivingFx = (check: Check) => {
  const camera = new ChaseCamera(16 / 9);
  camera.setGround((_x, z) => -z);
  camera.snapTo({ heading: 0, position: new THREE.Vector3(0, 1.2, 0) });
  check(
    "downhill camera cut clears the uphill road behind the car",
    camera.camera.position.y >= -camera.camera.position.z + 0.6,
  );
  camera.setCeilings(new CeilingIndex([{ maxX: 30, maxZ: 30, minX: -30, minZ: -30, y: 6 }]));
  camera.setGround(() => 6.8);
  camera.snapTo({ heading: 0, position: new THREE.Vector3(0, 1.2, 0) });
  check("overhead deck is never mistaken for the camera floor", camera.camera.position.y < 6);

  const moving = {
    forwardSpeed: 30,
    speed: 30,
    steer: 0,
    heading: 0,
    position: new THREE.Vector3(),
    velAngle: 0,
    slip: 0,
    isBoosting: false,
  };

  const chase = new ChaseCamera(16 / 9);
  const solids = new SolidIndex([]);
  chase.snapTo(moving);

  for (let i = 0; i < 120; i += 1) {
    moving.position.z += 0.5;
    chase.update(1 / 60, moving, solids);
  }

  const gap = moving.position.z - chase.camera.position.z;
  check(
    "High-speed camera stays within 13 units of a moving car",
    gap > 10 && gap < 13,
    gap.toFixed(2),
  );
  checkStackedDecks(check, camera);
  checkHillCamera(check);
  checkTrailsAndPlume(check);
};
