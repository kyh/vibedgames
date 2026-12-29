import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { jumpHeight, jumpTime } from "./arena.ts";
import type { Fighter } from "./sim.ts";

import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { heroes } from "./heroes.ts";
import { brushStrokes } from "./brush.ts";
import { castLayer, castMotion } from "./casting.ts";
import { createHandPose } from "./hands.ts";

const paceOf = (speed: number) => Math.min(1, speed / 5.6);

/** Decode six length-prefixed Meshy rigs and one shared animation library. */
export const loadRoster = async (bytes: ArrayBuffer) => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const data = new DataView(bytes);
  let offset = 0;

  const readEntry = async () => {
    const size = data.getUint32(offset, true);
    offset += 4;
    const start = offset;
    offset += size;

    if (!size || offset > bytes.byteLength) {
      throw new Error("Invalid fighter data");
    }

    return await loader.parseAsync(bytes.slice(start, offset), "");
  };

  const models = heroes.map(readEntry);
  const library = readEntry();
  const [roster, motions] = await Promise.all([Promise.all(models), library]);

  if (offset !== bytes.byteLength) {
    throw new Error("Unexpected fighter data");
  }

  // WARNING: Finger axes differ between Meshy rigs. Only bind shared tracks up to the wrists.
  const animations = new Map(
    motions.animations.map(({ name, tracks, duration }) => {
      const part = (torso: boolean) =>
        new T.AnimationClip(
          name,
          duration,
          tracks.filter(
            (track) =>
              /Hips|Leg|Foot|ToeBase/u.test(track.name) !== torso &&
              !/Hand\w+\d\./u.test(track.name),
          ),
        );

      return [name, [part(false), part(true)] as const] as const;
    }),
  );

  const clip = (name: string) => {
    const pair = animations.get(name);

    if (!pair) {
      throw new Error(`Missing fighter clip ${name}`);
    }

    return pair;
  };

  const upper = (name: string) => clip(name)[1];
  const jump = clip("jump");
  const impact = upper("hit_reaction");

  // WARNING: Physics owns elevation. Replaying the clip's vertical root motion pops on a second lift.
  const lift = jump[0].tracks.find((track) => track.name === "mixamorigHips.position");

  if (lift) {
    const rest = lift.values[2] ?? 0;

    for (let i = 2; i < lift.values.length; i += 3) {
      lift.values[i] = T.MathUtils.lerp(rest, lift.values[i] ?? rest, 0.18);
    }
  }

  return roster.map((source, hero) => {
    source.scene.traverse((node) => {
      if (!(node instanceof T.SkinnedMesh) || !(node.material instanceof T.MeshStandardMaterial)) {
        return;
      }

      node.frustumCulled = false;
      node.material.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `float edge = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
           float key = dot(normal, vec3(-0.4, 0.7, 0.58));
           float lit = smoothstep(0.07, 0.16, key);
           vec3 shade = mix(vec3(.64, .68, .83), vec3(1.1, 1.04, .95), lit);
           vec3 paint = mix(outgoingLight, diffuseColor.rgb * shade, .46);
           paint += vec3(.31, .28, .24) * lit * (1.0 - smoothstep(.22, .37, edge));
           outgoingLight = mix(vec3(.005, .005, .012), paint, smoothstep(.15, .28, edge));
           #include <opaque_fragment>`,
        );
      };
    });
    const melee = hero === 1 || hero === 4;
    const idle = clip(melee ? "fight_idle" : "magic_idle");
    const run = clip("standard_run");
    const retreat = clip("run_backward");
    const walk = clip("standard_walk");
    const locomotion = [idle, run, retreat, jump, walk];

    const forwardRate = heroes[hero]?.name === "Sola" ? 1.36 : 1.24;

    const strideRate = (pace: number, backward: boolean) =>
      T.MathUtils.lerp(0.81, backward ? 1.64 : forwardRate, pace);

    const cycle = (velocity: number, backward = false) => {
      const pace = paceOf(velocity);

      if (!pace) {
        return idle[0].duration;
      }

      const forward = T.MathUtils.smoothstep(pace, 0.28, 0.65) < 0.5 ? walk : run;

      return (backward ? retreat : forward)[0].duration / strideRate(pace, backward);
    };

    const nova = hero === 2 || hero === 5 ? "magic_2h_beam" : "magic_2h_blast";

    const gesture = (name: Parameters<typeof castMotion>[0]) => castMotion(name, clip(name));

    const casts = new Map([
      ["flare", gesture(hero === 1 || hero === 5 ? "magic_1h_sweep" : "magic_1h_forward")],
      ["storm", gesture("magic_1h_upward")],
      ["nova", gesture(melee ? "magic_2h_slam" : nova)],
      ["ward", gesture("magic_2h_beam")],
      ["blink", gesture("magic_2h_blast")],
    ]);

    return (
      scene: T.Scene,
      color: number,
      glow: (c: number, size: number, parent: T.Object3D) => T.Sprite,
    ) => {
      const root = new T.Group();
      const model = clone(source.scene);
      root.add(model);
      scene.add(root);

      const hands = ["Left", "Right"].map((side) => {
        const hand = model.getObjectByName(`mixamorig${side}Hand`);

        if (!hand) {
          throw new Error("Missing fighter hand");
        }

        const scale = 1 / hand.getWorldScale(new T.Vector3()).y;
        const aura = glow(color, 0.22 * scale, hand);
        aura.position.y = 0.08 * scale;

        return { aura, hand, scale };
      });

      const strokes = brushStrokes(root, hands, color);
      const head = model.getObjectByName("mixamorigHead");
      const spine = model.getObjectByName("mixamorigSpine");

      const hips = model.getObjectByName("mixamorigHips");

      const rightArm = model.getObjectByName("mixamorigRightArm");

      if (!head || !spine || !hips || !rightArm) {
        throw new Error("Missing fighter skeleton");
      }

      const joints: {
        speedLimit: number;
        rotation: T.Quaternion;
        sampled: T.Quaternion;
        shown: T.Quaternion;
      }[] = [];

      model.traverse((node) => {
        if (node instanceof T.Bone && !/Hand\w+\d$/u.test(node.name)) {
          const rotation = node.quaternion;
          const speedLimit = T.MathUtils.degToRad(node.name.endsWith("Hand") ? 1080 : 1380);
          joints.push({ rotation, sampled: rotation.clone(), shown: rotation.clone(), speedLimit });
        }
      });

      let started = false;
      let turn = 0;
      const poseHands = createHandPose(model);
      const mixer = new T.AnimationMixer(model);

      const base = locomotion.map((pair) =>
        pair.map((animation) => mixer.clipAction(animation).setEffectiveWeight(0).play()),
      );

      const layer = () => {
        let action: T.AnimationAction | undefined;
        let elapsed = 0;
        let duration = 0;

        return {
          start(animation: T.AnimationClip, seconds: number) {
            action?.stop();
            elapsed = 0;
            duration = seconds;
            action = mixer.clipAction(animation).reset().play();
            action.paused = true;
          },
          update(dt: number, weight: number) {
            if (!action) {
              return 0;
            }

            elapsed += dt;

            if (elapsed >= duration) {
              action.stop();
              action = undefined;

              return 0;
            }

            const t = elapsed / duration;

            const amount =
              weight *
              T.MathUtils.smoothstep(t, 0, 0.16) *
              (1 - T.MathUtils.smoothstep(t, 0.72, 1));

            action.time = t * action.getClip().duration;
            action.setEffectiveWeight(amount);

            return amount;
          },
        };
      };

      const spell = castLayer(mixer, spine, hips, rightArm);
      const hit = layer();
      let speed = 0;
      let back = 0;

      return {
        cycle,
        draw(a: Fighter, dt: number, time: number) {
          root.position.set(a.x, jumpHeight(a.air, a.airStart), a.z);
          root.rotation.y = Math.atan2(a.fx, a.fz);
          const pace = a.dash > 0 ? 1 : paceOf(Math.hypot(a.dx, a.dz));
          speed = T.MathUtils.damp(speed, pace, 16, dt);
          back = T.MathUtils.damp(back, Number(a.dx * a.fx + a.dz * a.fz < -0.1), 15, dt);
          const air = T.MathUtils.smoothstep(root.position.y, 0, 0.8);
          const recoil = hit.update(dt, 0.65);
          const moving = T.MathUtils.smoothstep(speed, 0, 0.26);
          const walking = moving * (1 - back) * (1 - T.MathUtils.smoothstep(speed, 0.28, 0.65));

          const planted = (1 - Math.max(moving, T.MathUtils.smoothstep(pace, 0, 0.22))) * (1 - air);
          const cast = spell.update(dt, 1 - recoil, planted);

          const weights = [
            (1 - moving) * (1 - air),
            (moving * (1 - back) - walking) * (1 - air),
            moving * back * (1 - air),
            air,
            walking * (1 - air),
          ];

          for (const [i, pair] of base.entries()) {
            for (const [part, action] of pair.entries()) {
              action.setEffectiveWeight(
                (weights[i] ?? 0) * (part === 0 ? 1 - cast * planted : 1 - cast - recoil),
              );

              if (i === 3) {
                action.paused = true;
                // WARNING: The 0.64 s physics jump fits the airborne portion of the 2.17 s clip.
                const span = a.doubleJumped ? 0.43 : 0.6;
                action.time = (0.8 - (span * a.air) / jumpTime) * jump[0].duration;
              } else if (i !== 0) {
                action.timeScale = a.dash > 0 ? 1.75 : strideRate(speed, i === 2);
              }
            }
          }

          const side = a.dx * a.fz - a.dz * a.fx;
          const forward = a.dx * a.fx + a.dz * a.fz;
          const yaw = Math.atan2(side, Math.abs(forward)) * (1 - 2 * back);
          turn = T.MathUtils.damp(turn, yaw * pace, 18, dt);
          model.rotation.y = turn;

          // WARNING: Three skips writing unchanged tracks. Restore the last raw pose before mixing.
          for (const { rotation, sampled } of joints) {
            rotation.copy(sampled);
          }

          mixer.update(dt);

          for (const { rotation, sampled } of joints) {
            sampled.copy(rotation);
          }

          spell.align(cast, turn, moving);

          poseHands({ air, cast, recoil, speed, phase: spell.phase, dt });
          const blend = 1 - (1 - moving) * (1 - air) * Math.exp(-55 * dt);

          for (const { rotation, shown, speedLimit } of joints) {
            if (started && dt > 0) {
              rotation.slerp(shown, 1 - blend);
              shown.rotateTowards(rotation, speedLimit * dt);
              rotation.copy(shown);
            } else {
              shown.copy(rotation);
            }
          }

          strokes.draw(a, time, spell.phase, cast);
          started = true;
        },
        head,
        play(k: string, seconds: number, tint = color) {
          const animation = casts.get(k);

          if (animation) {
            strokes.cue(animation.name, tint, seconds);
            spell.start(animation, seconds);
          }

          if (k === "hit") {
            hit.start(impact, seconds);
          }
        },
        root,
      };
    };
  });
};
