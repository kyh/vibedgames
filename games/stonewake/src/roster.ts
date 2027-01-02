import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { fighterPaint } from "./fighter-paint.ts";
import { createHandPose } from "./hands.ts";
import { bodyMotion, persona } from "./motion/body.ts";
import type { Mover } from "./motion/body.ts";
import { readLibrary } from "./motion/library.ts";
import { personas } from "./motion/moves/all.ts";
import { measure, puppet } from "./motion/rig.ts";
import { scarf } from "./scarf.ts";
import { refineShoulders } from "./shoulders.ts";

const isSkin: (node: T.Object3D) => node is T.SkinnedMesh = (node) => node instanceof T.SkinnedMesh;

/** A blow as the body feels it: where it pushes in the arena, and how hard from 0 to 1. */
export interface Push {
  pushX: number;
  pushZ: number;
  force: number;
}

/** Decodes six length-prefixed Meshy rigs, and the motion they share. */
export const loadRoster = async (bytes: ArrayBuffer, motion: ArrayBuffer) => {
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

  const [roster, clips] = await Promise.all([
    Promise.all(personas.map(readEntry)),
    readLibrary(motion),
  ]);

  if (offset !== bytes.byteLength) {
    throw new Error("Unexpected fighter data");
  }

  let copies = 0;

  return roster.map((source, hero) => {
    source.scene.traverse((node) => {
      if (isSkin(node)) {
        node.frustumCulled = false;
        refineShoulders(node);
      }
    });

    const frame = measure(source.scene);
    const own = personas[hero];

    if (!own) {
      throw new Error("A fighter without moves");
    }

    const shared = persona(own);

    return (scene: T.Scene, _color: number) => {
      const root = new T.Group();
      const model = clone(source.scene);
      root.add(model);
      scene.add(root);

      const light = { at: new T.Vector3(), color: new T.Color(0) };

      model.traverse((node) => {
        if (isSkin(node) && node.material instanceof T.MeshStandardMaterial) {
          const skin = node.material.clone();
          skin.onBeforeCompile = (shader, context) => {
            fighterPaint(shader, context);
            shader.uniforms.palmLight = { value: light.at };
            shader.uniforms.castLight = { value: light.color };
          };

          node.material = skin;
        }
      });

      const doll = puppet(model, frame);
      const { bones } = doll;
      const body = bodyMotion(clips, frame, shared, copies);
      const closeHands = createHandPose(model);
      const cloth = own.scarf ? scarf(root, own.scarf) : undefined;
      const [across, reach, depth] = own.palm;
      const scale = bones.LeftHand.getWorldScale(new T.Vector3()).y * 1000;
      copies += 1;

      return {
        root,
        model,
        light,
        hand: (side: "left" | "right", out: T.Vector3) =>
          side === "left"
            ? bones.LeftHand.localToWorld(out.set(across, reach, depth).divideScalar(scale))
            : bones.RightHand.localToWorld(out.set(-across, reach, depth).divideScalar(scale)),
        chest: (out: T.Vector3) => bones.Spine2.getWorldPosition(out),
        head: (out: T.Vector3) => bones.Head.getWorldPosition(out),
        cast: (kind: string, windup: number) => {
          body.cast(kind, windup);
        },
        hurt: ({ heavy, ...push }: Push & { heavy: boolean }) => {
          body.hurt(push, heavy);
        },
        die: (push: Push & { spell: string }) => {
          body.die(push);
        },
        revive: () => {
          body.revive();
        },
        victory: () => {
          body.celebrate();
        },
        draw(fighter: Mover, dt: number, _time: number, lift: number) {
          root.position.set(fighter.x, lift, fighter.z);

          if (body.draw(fighter, dt, lift)) {
            root.rotation.y = body.place.yaw;
            doll.write(body.pose);
            closeHands(body.pose.grip, dt);
            cloth?.(fighter, dt, body.moving.speed / 5.6, body.act ? 1 : 0);
          }
        },
      };
    };
  });
};

export type Avatar = ReturnType<Awaited<ReturnType<typeof loadRoster>>[number]>;
