import * as THREE from "three";

import { ModelCache } from "../src/assets/loader.ts";
import { Meadow } from "../src/fx/meadow.ts";
import { liveQuality, setLiveQuality } from "../src/render/quality.ts";
import { ROAD_TILE } from "../src/shared/constants.ts";
import { CityModel } from "../src/world/city.ts";
import { parkPathMaskAt } from "../src/world/sf-streets.ts";

type Check = (name: string, condition: boolean, detail?: string) => void;

const misplacedTufts = (mesh: THREE.InstancedMesh, city: CityModel) => {
  const { count } = mesh;
  let misplaced = 0;

  for (let i = 0; i < count; i += 1) {
    const matrix = new THREE.Matrix4();
    mesh.getMatrixAt(i, matrix);
    const p = new THREE.Vector3().setFromMatrixPosition(matrix);

    if (
      parkPathMaskAt(city.gridX(p.x), city.gridZ(p.z)) ||
      city.waterHeightAt(p.x, p.z) !== null ||
      city.surfaceKindAt(p.x, p.z, p.y) !== "grass" ||
      Math.abs(city.heightAt(p.x, p.z) - p.y) > 0.002
    ) {
      misplaced += 1;
    }
  }

  return misplaced;
};

const checkLawnClearance = (check: Check, city: CityModel, x: number, z: number) => {
  const edge = x + ROAD_TILE / 2;
  const lift = city.vehicleLift(x, 3.31, z);
  check(
    "Vehicle sits on the rendered turf above the driving surface",
    Math.abs(lift - 0.378) < 0.001,
  );
  check(
    "Lawn lift crosses tile boundaries continuously",
    city.vehicleLift(edge + 0.1, 3.31, z) === lift && city.vehicleLift(edge + 1.5, 3.31, z) < lift,
  );
  check(
    "Lawn lift clears on roads, bridges and beneath terraces",
    city.vehicleLift(edge + 2, 3.31, z) === 0 &&
      city.vehicleLift(x, 6, z) === 0 &&
      city.vehicleLift(x, 0, z) === 0,
  );
};

export const checkMeadow = (check: Check) => {
  const cache = new ModelCache();
  const { parkGround } = cache;
  const city = new CityModel(cache);
  const x = city.worldX(34);
  const z = city.worldZ(80);
  const scale = ROAD_TILE / 2;
  const tile = new THREE.Matrix4().makeScale(scale, scale, scale).setPosition(x, 3, z);
  parkGround.recordLawn(34, 80, tile);
  check("visual planting height includes the scaled park tile", city.parkLawnAt(34, 80) === 3.65);
  check("an omitted tile has no visual terrace", city.parkLawnAt(35, 80) === undefined);
  checkLawnClearance(check, city, x, z);
  parkGround.stamp(x, z);
  const pixels = parkGround.shade.image.data;
  check(
    "park shade is local and fits 2 MiB",
    !!pixels && pixels.length <= 2 ** 21 && pixels.some((value) => value > 0) && pixels[0] === 0,
  );
  parkGround.reset();
  check(
    "rebuilding clears shade and planted tiles",
    !!pixels && !pixels.some(Boolean) && city.parkLawnAt(34, 80) === undefined,
  );

  for (const mobile of [true, false]) {
    const meadow = new Meadow(mobile);
    const { mesh } = meadow;
    meadow.update(city, x, z, 0);
    const first = mesh.instanceMatrix.array.slice(0, mesh.count * 16);
    const { count } = mesh;
    const limit = mobile ? 500 : 900;
    const tier = mobile ? "phone" : "desktop";
    check(
      `${tier} rounded leaves fit the existing tuft budget`,
      mesh.geometry.getAttribute("position").count <= (mobile ? 12 : 18) * 3,
    );
    check(
      `${tier} meadow stays in one bounded, non-casting batch`,
      count > 0 &&
        count <= limit &&
        mesh.instanceMatrix.count === limit &&
        !mesh.castShadow &&
        !Array.isArray(mesh.material),
    );
    const misplaced = misplacedTufts(mesh, city);
    check(
      `${tier} wildflowers follow exposed grass and clear paths`,
      misplaced === 0,
      `${misplaced} of ${count} misplaced`,
    );
    const { version } = mesh.instanceMatrix;
    meadow.update(city, x + 1, z, 1 / 60);
    check(`${tier} wind needs no instance upload`, mesh.instanceMatrix.version === version);
    const quality = liveQuality();

    try {
      setLiveQuality({ ...quality, detailScale: 0.55 });
      meadow.update(city, x, z, 1 / 60);
      check(
        `${tier} low-detail meadow culls faded tufts without moving the camera`,
        mesh.count > 0 &&
          mesh.count < count &&
          mesh.instanceMatrix.updateRanges[0]?.count === mesh.count * 16,
        `${mesh.count} of ${count} remain`,
      );
    } finally {
      setLiveQuality(quality);
    }

    meadow.update(city, x + ROAD_TILE, z, 1 / 60);
    meadow.update(city, city.worldX(177), city.worldZ(65), 1 / 60);
    meadow.update(city, x, z, 1 / 60);
    check(
      `${tier} meadow survives cell eviction and return`,
      mesh.count === count && first.every((v, i) => v === mesh.instanceMatrix.array[i]),
    );
  }
};
