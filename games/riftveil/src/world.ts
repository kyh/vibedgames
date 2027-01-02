import * as T from "three";
import { cover } from "./arena.ts";
import { asset } from "./asset.ts";
import { silhouetteLayer } from "./silhouette.ts";
import { air, hazeDensity } from "./world/air.ts";
import { crystals } from "./world/crystals.ts";
import { banners, drift, fires, motes, tear } from "./world/dressing.ts";
import { floorMesh } from "./world/floor.ts";
import { heavens } from "./world/heavens.ts";
import { foundering, lava } from "./world/lava.ts";
import { mirror } from "./world/mirror.ts";
import { quarry } from "./world/quarry.ts";
import { raise, ruins } from "./world/ruins.ts";
import { stoneMaterial } from "./world/stone.ts";

export interface Setting {
  renderer: T.WebGLRenderer;
  scene: T.Scene;
  camera: T.PerspectiveCamera;
  /** Phones and slow machines. */
  low: boolean;
  /** The player asks for less motion. */
  reduced: () => boolean;
}

export interface Moment {
  /** Radius of the floor that is left. */
  radius: number;
  /** Health of every piece in `cover`. */
  coverHp: readonly number[];
  time: number;
  /** Where the camera's fighter stands. */
  focus: { x: number; z: number };
}

const sunPower = 6.1;
const skyPower = 1.12;
const rimPower = 0.85;

const load = async (name: string) => {
  const response = await fetch(asset(name));

  if (!response.ok) {
    throw new Error(`Missing arena data ${name}`);
  }

  return new Uint8Array(await response.arrayBuffer());
};

/** The colosseum over the rift: floor, cover, lake, sky and the light on all of it. */
export const createWorld = async ({ renderer, scene, camera, low, reduced }: Setting) => {
  const light = air();
  const { toSun, sunlight, zenith, haze, day, clock, ground } = light;
  const grain = quarry(renderer, low ? 512 : 1024);

  const [painting, shade] = await Promise.all([
    new T.TextureLoader().loadAsync(asset("sky.webp")),
    load("shade.bin"),
  ]);

  const rock = stoneMaterial(light, grain);
  const laid = ruins();
  laid.setAttribute("shade", new T.BufferAttribute(shade, 2, true));
  const stones = raise(laid, rock, low);
  const floor = floorMesh(light, grain);
  const lake = lava(light, grain);
  const sinking = foundering(light, grain);
  const gems = crystals(light, grain);
  const floating = drift(light, rock);
  const dust = motes(light, low ? 160 : 420);
  const cloth = banners(light);
  const fire = fires(light);
  const rift = tear(light, grain);
  const sky = heavens(light, painting);

  const solid = [stones, floor.mesh, gems.standing, gems.flying, floating.mesh, cloth];
  const glowing = [lake, sinking, rift, fire, dust, sky];
  scene.add(...solid, ...glowing);

  for (const mesh of [...solid, ...glowing]) {
    mesh.updateMatrixWorld();
    mesh.matrixAutoUpdate = false;
  }

  const fill = new T.HemisphereLight(0x9f_b6_f2, 0xc0_7f_62, skyPower);
  const sun = new T.DirectionalLight(sunlight.value, sunPower);
  const rim = new T.DirectionalLight(0x9a_bb_ff, rimPower);
  rim.position.set(-toSun.value.x, 0.42, -toSun.value.z);
  scene.add(sun, sun.target, rim, fill);
  scene.fog = new T.FogExp2(haze.value.getHex(), hazeDensity);
  scene.background = haze.value.clone();

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  sun.castShadow = true;
  const { shadow } = sun;
  const texels = low ? 1024 : 2048;
  const half = low ? 15 : 21;
  shadow.mapSize.set(texels, texels);
  shadow.camera.layers.enable(silhouetteLayer);
  shadow.normalBias = 0.03;
  shadow.bias = -0.0004;
  shadow.radius = low ? 1 : 1.5;
  Object.assign(shadow.camera, { left: -half, right: half, top: half, bottom: -half });
  Object.assign(shadow.camera, { near: 1, far: 130 });
  shadow.camera.updateProjectionMatrix();

  const reflection = low
    ? undefined
    : mirror(renderer, scene, camera, [floor.mesh, lake, sinking, dust]);

  floor.uniforms.mirrorImage.value = reflection?.texture ?? null;

  const ahead = new T.Vector3();
  const centre = new T.Vector3();
  const side = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), toSun.value).normalize();
  const rise = new T.Vector3().crossVectors(toSun.value, side);
  const texel = (2 * half) / texels;

  const faded = cover.map(() => 0);
  const sight = new T.Line3();
  const near = new T.Vector3();
  const middle = new T.Vector3();

  const blocks = ({ x, z, radius }: (typeof cover)[number], hp: number) => {
    if (hp === 0) {
      return false;
    }

    sight.closestPointToPoint(middle.set(x, 0, z), true, near);
    const beside = middle.distanceTo(sight.start) < radius + 1;
    const before = camera.getWorldDirection(ahead).dot(middle.sub(sight.start)) > -0.3;

    return near.distanceTo(middle.add(sight.start)) < radius + 0.25 || (beside && before);
  };

  const fadeCover = (focus: Moment["focus"], coverHp: readonly number[], dt: number) => {
    sight.start.copy(camera.position).setY(0);
    sight.end.set(focus.x, 0, focus.z);

    for (const [i, c] of cover.entries()) {
      faded[i] = T.MathUtils.damp(faded[i] ?? 0, Number(blocks(c, coverHp[i] ?? 0)), 16, dt);
    }

    const worst = [...faded.entries()].toSorted((a, b) => b[1] - a[1]);

    for (const [k, slot] of light.gone.value.entries()) {
      const [i, amount] = worst[k] ?? [0, 0];
      const { x, z, radius } = cover[i] ?? { x: 0, z: 0, radius: 0 };
      slot.set(x, z, radius * 1.55, amount > 0.02 ? amount : 0);
    }
  };

  const aimSun = (focus: Moment["focus"]) => {
    camera.getWorldDirection(ahead).setY(0).normalize();
    centre.set(focus.x, 0, focus.z).addScaledVector(ahead, half * 0.45);
    const across = Math.round(centre.dot(side) / texel) * texel;
    const along = Math.round(centre.dot(rise) / texel) * texel;
    centre.copy(side).multiplyScalar(across).addScaledVector(rise, along);
    sun.target.position.copy(centre);
    sun.position.copy(centre).addScaledVector(toSun.value, 75);
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
  };

  const dim = (amount: number) => {
    day.value = 1 - 0.55 * amount;
    sun.intensity = sunPower * (1 - 0.6 * amount);
    fill.intensity = skyPower * (1 - 0.35 * amount);
  };

  rim.updateMatrixWorld();
  fill.updateMatrixWorld();

  return {
    sun,
    toSun: toSun.value,
    sunlight: sunlight.value,
    sky: zenith.value,
    ground,
    stone: grain,
    dim,
    update({ radius, coverHp, time, focus }: Moment, dt: number) {
      const still = reduced();
      ground.value = radius;
      clock.value = still ? 0 : time;
      light.focus.value.set(focus.x, 1.1, focus.z);
      dust.visible = !still;
      gems.update(coverHp, dt);

      if (!still) {
        floating.pose();
      }

      const [heart = 1, ...shards] = gems.grown;
      floor.uniforms.heart.value = heart;
      floor.uniforms.shards.value.fromArray(shards);
      aimSun(focus);
      fadeCover(focus, coverHp, dt);
    },
    break(index: number, way: T.Vector3) {
      if (cover[index]?.crystal === true) {
        gems.shatter(index, way);
      }
    },
    reflect(live: boolean, dt: number) {
      const { mirrorWeight, pixels } = floor.uniforms;
      renderer.getDrawingBufferSize(pixels.value);

      if (!reflection) {
        return;
      }

      mirrorWeight.value = T.MathUtils.clamp(mirrorWeight.value + (live ? 4 : -6) * dt, 0, 1);

      if (mirrorWeight.value > 0) {
        reflection.render();
      }
    },
  };
};

export type World = Awaited<ReturnType<typeof createWorld>>;
