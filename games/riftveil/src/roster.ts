import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { jumpHeight } from "./arena.ts";
import { refineShoulders } from "./shoulders.ts";
import { readTakes, retarget } from "./retarget.ts";
import { scarf } from "./scarf.ts";
import { smoothLoop } from "./interpolation.ts";
import { footwork, soles } from "./footwork.ts";
import { posture } from "./posture.ts";
import { locomotion } from "./locomotion.ts";
import type { Fighter } from "./sim.ts";

import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { heroes } from "./heroes.ts";
import { fighterPaint } from "./fighter-paint.ts";
import { brushStrokes } from "./brush.ts";
import { castLayer, castMotion, releaseTime } from "./casting.ts";
import { createHandPose } from "./hands.ts";
import { bodyReaction } from "./reaction.ts";
import type { HandCast } from "./launch.ts";
import type { Impulse } from "./reaction.ts";

const isSkin: (node: T.Object3D) => node is T.SkinnedMesh = (node) => node instanceof T.SkinnedMesh;

const palms = {
  Cael: [12, 87, -11],
  Varr: [23, 84, -16],
  Iria: [-3, 85, -1],
  Sola: [-4, 102, -8],
  Ren: [1, 92, -2],
  Nyx: [3, 90, 0],
} satisfies Record<(typeof heroes)[number]["name"], [number, number, number]>;

const lowerBody = /Hips|Leg|Foot|ToeBase/u;

/** Decode six length-prefixed Meshy rigs and one shared animation library. */
export const loadRoster = async (bytes: ArrayBuffer, magic: ArrayBuffer) => {
  const captures = readTakes(magic);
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
            (track) => lowerBody.test(track.name) !== torso && !/Hand\w+\d\./u.test(track.name),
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

  for (const key of ["magic_idle", "fight_idle", "standard_run", "standard_walk", "run_backward"]) {
    for (const animation of clip(key)) {
      for (const track of animation.tracks) {
        smoothLoop(track, animation.duration);
      }
    }
  }

  const upper = (name: string) => clip(name)[1];
  const jump = clip("jump");
  const impact = upper("hit_reaction");

  // WARNING: Physics owns elevation. Replaying the clip's vertical root motion pops on a second lift.
  const lift = jump[0].tracks.find((track) => track.name === "mixamorigHips.position");

  if (lift) {
    const rest = lift.values[2] ?? 0;

    for (let i = 2; i < lift.values.length; i += 3) {
      if ((lift.times[(i - 2) / 3] ?? 0) >= jump[0].duration * 0.6) {
        break;
      }

      lift.values[i] = T.MathUtils.lerp(rest, lift.values[i] ?? rest, 0.18);
    }
  }

  return roster.map((source, hero) => {
    source.scene.traverse((node) => {
      if (!isSkin(node) || !(node.material instanceof T.MeshStandardMaterial)) {
        return;
      }

      node.frustumCulled = false;
      refineShoulders(node);
    });
    const melee = hero === 1 || hero === 4;
    const idle = clip(melee ? "fight_idle" : "magic_idle");
    const run = clip("standard_run");
    const retreat = clip("run_backward");
    const walk = clip("standard_walk");
    const clips = [idle, run, retreat, jump, walk];
    const nova = hero === 2 || hero === 5 ? "magic_2h_beam" : "magic_2h_blast";

    const gesture = (name: Parameters<typeof castMotion>[0]) => castMotion(name, clip(name));

    const burst = gesture(melee ? "magic_2h_slam" : nova);
    const sweeping = hero === 1 || hero === 5;
    const straight = gesture("magic_1h_forward");
    const sweep = gesture("magic_1h_sweep");
    const followUp = sweeping ? straight : sweep;
    const guardSide = sweeping ? 1 : -1;

    const casts = new Map([
      ["flare", sweeping ? sweep : straight],
      ["storm", gesture("magic_1h_upward")],
      ["nova", burst],
      ["mend", burst],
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

      const name = heroes[hero]?.name ?? "Cael";
      const [across, reach, depth] = palms[name];

      const hands = ["Left", "Right"].map((side) => {
        const hand = model.getObjectByName(`mixamorig${side}Hand`);

        if (!hand) {
          throw new Error("Missing fighter hand");
        }

        const scale = 1 / hand.getWorldScale(new T.Vector3()).y;
        const aura = glow(color, 0.22 * scale, hand);
        aura.position
          .set(side === "Left" ? across : -across, reach, depth)
          .multiplyScalar(scale / 1000);

        return { aura, hand, scale };
      });

      const strokes = brushStrokes(root, hands, color, hero);

      const reduced = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)") ?? {
        matches: false,
      };

      model.traverse((node) => {
        if (node instanceof T.SkinnedMesh && node.material instanceof T.MeshStandardMaterial) {
          const skin = node.material.clone();
          skin.onBeforeCompile = (shader, context) => {
            fighterPaint(shader, context);
            shader.uniforms.palmLight = { value: strokes.light };
            shader.uniforms.castLight = { value: strokes.radiance };
          };

          node.material = skin;
        }
      });
      const head = model.getObjectByName("mixamorigHead");
      const spine = model.getObjectByName("mixamorigSpine");

      const hips = model.getObjectByName("mixamorigHips");

      const rightArm = model.getObjectByName("mixamorigRightArm");

      if (!head || !spine || !hips || !rightArm) {
        throw new Error("Missing fighter skeleton");
      }

      const joints: {
        speedLimit: number;
        lower: boolean;
        previous: T.Quaternion;
        rotation: T.Quaternion;
        sampled: T.Quaternion;
        shown: T.Quaternion;
      }[] = [];

      model.traverse((node) => {
        if (node instanceof T.Bone && !/Hand\w+\d$/u.test(node.name)) {
          const rotation = node.quaternion;
          const speedLimit = T.MathUtils.degToRad(node.name.endsWith("Hand") ? 1080 : 1380);
          joints.push({
            rotation,
            sampled: rotation.clone(),
            shown: rotation.clone(),
            previous: rotation.clone(),
            lower: lowerBody.test(node.name),
            speedLimit,
          });
        }
      });

      const sampledHips = hips.position.clone();
      const previousHips = hips.position.clone();
      let started = false;
      const gait = locomotion(name, idle[0].duration);
      const plantFeet = footwork(root, name);
      const balance = posture(root, name, idle[0].duration);
      const cloth = name === "Cael" || name === "Varr" ? scarf(root, name) : undefined;
      const poseHands = createHandPose(model);
      const mixer = new T.AnimationMixer(model);

      const base = clips.map((pair) =>
        pair.map((animation) => mixer.clipAction(animation).setEffectiveWeight(0).play()),
      );

      const spell = castLayer(mixer, root, spine, hips, rightArm);
      const motion = retarget(root, hips, captures, soles[name]);
      const reaction = bodyReaction(model, impact);
      let guard = 0;
      let link = 0;
      let transition = 0;

      const remember = () => {
        previousHips.copy(hips.position);

        for (const { previous, shown } of joints) {
          previous.copy(shown);
        }
      };

      return {
        cycle: gait.cycle,
        release: (kind: string, duration: number) =>
          releaseTime(casts.get(kind)?.name ?? "", duration),
        study(take: string) {
          if (take || motion.grip.weight > 0) {
            remember();
            transition = 0.18;
            link = 0;
            spell.cancel();
            motion.study(take);
          }
        },
        connect: strokes.connect,
        palm: strokes.light,
        get elapsed() {
          return spell.elapsed;
        },
        draw(a: Fighter, dt: number, time: number, inPlace = false) {
          const travel =
            started && !inPlace
              ? Math.hypot(a.x - root.position.x, a.z - root.position.z)
              : undefined;

          const height = jumpHeight(a.air, a.airStart);
          root.position.set(a.x, height, a.z);
          const stride = gait.sample(a, dt, travel);
          root.rotation.y = stride.facing;

          const { air, moving, speed, turn, planted, weights, phases } = stride;
          link = Math.max(0, link - dt);
          const cast = spell.update(dt, planted);

          for (const [i, pair] of base.entries()) {
            for (const [part, action] of pair.entries()) {
              action.setEffectiveWeight(
                (weights[i] ?? 0) * (part === 0 ? 1 - spell.lowerWeight : 1 - cast),
              );

              if (i !== 0) {
                action.paused = true;
                action.time = (phases[i] ?? 0) * action.getClip().duration;
              }
            }
          }

          model.rotation.y = turn;

          // WARNING: Three skips writing unchanged tracks. Restore the last raw pose before mixing.
          for (const { rotation, sampled } of joints) {
            rotation.copy(sampled);
          }

          hips.position.copy(sampledHips);
          mixer.update(dt);
          sampledHips.copy(hips.position);

          for (const { rotation, sampled } of joints) {
            sampled.copy(rotation);
          }

          spell.align(cast, turn, moving);
          const study = motion.pose(dt, spell.phase, cast, planted);
          const active = Math.max(cast, study);
          spell.recoil();
          guard = T.MathUtils.damp(guard, T.MathUtils.smoothstep(link, 0, 0.33), 13, dt);
          balance(dt, stride, active, guardSide * guard, study);

          const recoil = reaction.pose(dt, a, cast, stride.dodge);
          poseHands({ air, cast: active, recoil, speed, phase: spell.phase, dt }, motion.grip);
          hips.position.z += 0.115 * stride.compress + 0.08 * Math.sin(Math.PI * stride.brake);
          spine.rotateX(0.215 * stride.compress * (1 - cast));

          plantFeet.ground(hips, study * planted);

          plantFeet.solve(stride, spell);
          transition = Math.max(0, transition - dt);
          const carry = Math.max(spell.carry, T.MathUtils.smoothstep(transition, 0, 0.18));

          if (carry > 0) {
            hips.position.lerp(previousHips, carry * planted);

            for (const { rotation, previous, lower } of joints) {
              rotation.slerp(previous, lower ? carry * planted : carry);
            }
          }

          const blend = Math.exp(-55 * dt) * (1 - study);

          for (const { rotation, shown, speedLimit, lower } of joints) {
            if (started && dt > 0) {
              rotation.slerp(shown, lower ? 0 : blend);
              shown.rotateTowards(rotation, speedLimit * dt);
              rotation.copy(shown);
            } else {
              shown.copy(rotation);
            }
          }

          cloth?.(a, dt, speed, cast);
          strokes.draw(a, time, spell.phase, cast, spell.elapsed, reduced.matches, motion.trace);
          started = true;
        },
        head,
        play(k: string, seconds: number, tint = color, impulse?: Impulse, launch?: HandCast) {
          const chained = k === "flare" && link > 0;
          const animation = chained ? followUp : casts.get(k);

          if (animation) {
            const lead = k === "flare" && !chained;
            link = lead ? (heroes[hero]?.spells[0].cooldown ?? 1) + 0.41 : 0;
            plantFeet.capture();

            if (spell.start(animation, seconds, k)) {
              remember();
            }

            motion.cue(k, animation.name);
            strokes.cue(animation.name, tint, k, seconds, launch);
          }

          if (k === "hit") {
            reaction.start(seconds, impulse);
          }
        },
        root,
      };
    };
  });
};
