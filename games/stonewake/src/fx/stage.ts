import * as T from "three";
import type { Finish } from "./finish.ts";
import { createLamps } from "./lamps.ts";
import { noiseTexture } from "./noise.ts";
import type { Body, Effect, Floor, Shared, Stage } from "./types.ts";

export interface StageOptions {
  scene: T.Scene;
  camera: T.PerspectiveCamera;
  /** Left out: nothing bends or blurs, as on phones. */
  finish?: Finish;
  /** Read whenever it matters, so that the setting may change during a match. */
  reduced: () => boolean;
  low: boolean;
  /** Direction to the sun. */
  sun: T.Vector3;
  /** Its light on a pale surface that faces it. Default warm daylight. */
  sunlight?: T.Color;
  /** The sky's light in the shade. */
  sky?: T.Color;
  /** Radius of the floor that is left. */
  ground: T.IUniform<number>;
  floor: Floor;
  body: (index: number) => Body;
}

interface Kept {
  effect: Effect;
  busy: boolean;
}

const calming = 1.9;

export const createStage = (options: StageOptions) => {
  const { body, camera, finish, floor, ground, low, reduced, scene } = options;
  const kept = new Map<string, Kept[]>();
  const shared = new Map<string, Shared>();
  const lamps = createLamps(low ? 1 : 3);
  const sway = new T.Euler();
  const turn = new T.Quaternion();
  const sun = options.sun.clone().normalize();
  const sunlight = options.sunlight ?? new T.Color(1.55, 1.32, 1.02);
  const sky = options.sky ?? new T.Color(0.3, 0.38, 0.58);
  let trauma = 0;
  scene.add(lamps.object);

  const sharedOf = <S extends Shared>(key: string, make: (stage: Stage) => S) => {
    const found = shared.get(key);

    if (found) {
      // oxlint-disable-next-line typescript/consistent-type-assertions, typescript/no-unsafe-type-assertion -- a key always names the system its own module made
      return found as S;
    }

    const made = make(stage);
    shared.set(key, made);
    scene.add(made.object);

    return made;
  };

  const take = <E extends Effect>(key: string, make: (stage: Stage) => E) => {
    const pool = kept.get(key) ?? [];
    kept.set(key, pool);
    const idle = pool.find(({ busy }) => !busy);

    if (idle) {
      idle.busy = true;
      idle.effect.object.visible = true;

      // oxlint-disable-next-line typescript/consistent-type-assertions, typescript/no-unsafe-type-assertion -- a key always names the effect its own module made
      return idle.effect as E;
    }

    const effect = make(stage);
    pool.push({ busy: true, effect });
    scene.add(effect.object);

    return effect;
  };

  const stage: Stage = {
    body,
    camera,
    floor,
    ground,
    lens: (at, radius, power) => {
      finish?.lens(at, radius, power);
    },
    local: -1,
    low,
    now: 0,
    get reduced() {
      return reduced();
    },
    scene,
    shake: (at, power) => {
      if (!reduced()) {
        const away = at.distanceTo(camera.position);
        trauma = Math.min(1, trauma + power / (1 + (away / 10) ** 2));
      }
    },
    share: sharedOf,
    shine: lamps.shine,
    shock: (at, power) => {
      finish?.shock(at, power);
    },
    sky,
    sun,
    sunlight,
    take,
    wound: (power) => {
      finish?.wound(power);
    },
    uniforms: {
      eye: { value: new T.Vector3() },
      ground,
      noise: { value: noiseTexture() },
      now: { value: 0 },
      sky: { value: sky },
      sun: { value: sun },
      sunlight: { value: sunlight },
      watched: { value: new T.Vector3() },
    },
  };

  const shiver = (salt: number) =>
    Math.sin(stage.now * 47 + salt * 5) * 0.55 +
    Math.sin(stage.now * 83 + salt * 11) * 0.3 +
    Math.sin(stage.now * 21 + salt * 3) * 0.35;

  const rock = (dt: number) => {
    const force = trauma * trauma;
    trauma = Math.max(0, trauma - dt * calming * (0.45 + trauma));

    if (force < 0.0005) {
      return;
    }

    camera.position.x += shiver(1) * force * 0.16;
    camera.position.y += shiver(2) * force * 0.2;
    camera.position.z += shiver(3) * force * 0.16;
    sway.set(shiver(4) * force * 0.02, shiver(5) * force * 0.016, shiver(6) * force * 0.032);
    camera.quaternion.multiply(turn.setFromEuler(sway));
    camera.updateMatrixWorld();
  };

  return {
    stage,
    update: (dt: number) => {
      stage.now += dt;
      stage.uniforms.now.value = stage.now;
      lamps.rest();

      for (const pool of kept.values()) {
        for (const one of pool) {
          if (!one.busy) {
            continue;
          }

          one.busy = one.effect.update(dt);

          if (one.busy) {
            one.effect.object.updateMatrixWorld();
          } else {
            one.effect.object.visible = false;
          }
        }
      }

      for (const system of shared.values()) {
        system.update(dt);
      }

      lamps.object.updateMatrixWorld(true);
      finish?.advance(dt);
      rock(dt);

      const { eye, watched } = stage.uniforms;
      eye.value.copy(camera.position);
      watched.value.copy(camera.position);

      if (stage.local >= 0) {
        finish?.follow(body(stage.local).chest(watched.value));
      }
    },
    clear: () => {
      for (const pool of kept.values()) {
        for (const one of pool) {
          one.busy = false;
          one.effect.object.visible = false;
        }
      }

      for (const system of shared.values()) {
        system.clear();
      }

      trauma = 0;
      finish?.cut();
    },
    warm: async (renderer: T.WebGLRenderer) => {
      const target = finish?.target ?? null;
      const bound = renderer.getRenderTarget();
      const shown: { part: T.Object3D; visible: boolean; frustumCulled: boolean }[] = [];
      renderer.setRenderTarget(target);
      const ready = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(bound);
      await ready;

      scene.traverse((part) => {
        if (part instanceof T.Light) {
          return;
        }

        shown.push({ frustumCulled: part.frustumCulled, part, visible: part.visible });
        part.visible = true;
        part.frustumCulled = false;

        if (part instanceof T.Mesh && part.geometry instanceof T.InstancedBufferGeometry) {
          part.geometry.instanceCount = Math.max(1, part.geometry.instanceCount);
        }
      });

      const scissor = renderer.getScissor(new T.Vector4());
      const tested = renderer.getScissorTest();
      renderer.setRenderTarget(target);
      renderer.setScissorTest(true);
      renderer.setScissor(0, 0, 1, 1);
      target?.scissor.set(0, 0, 1, 1);
      renderer.render(scene, camera);
      target?.scissor.set(0, 0, target.width, target.height);
      renderer.setScissor(scissor);
      renderer.setScissorTest(tested);
      renderer.setRenderTarget(bound);

      for (const { frustumCulled, part, visible } of shown) {
        part.visible = visible;
        part.frustumCulled = frustumCulled;
      }

      finish?.render(0);
    },
  };
};
