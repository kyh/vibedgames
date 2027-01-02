import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { takes, sampleRate, channels } from "../src/captures.ts";

const source = process.argv.at(2);

if (source === undefined || !source) {
  throw new Error("Supply the unzipped Kolopow Studios Magic Animations Pack Vol. 1 GLB folder");
}

const loader = new GLTFLoader();
const X = new T.Vector3(1, 0, 0);
const Y = new T.Vector3(0, 1, 0);
const Z = new T.Vector3(0, 0, 1);

const frame = (x: T.Vector3, y: T.Vector3) =>
  new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, x.clone().cross(y)));

const upright = frame(Z.clone().negate(), X);
const samples: number[] = [];
const relative = (a: T.Quaternion, b: T.Quaternion) => a.clone().invert().multiply(b).normalize();

const record = (q: T.Quaternion) => {
  samples.push(...q.toArray());
};

const arm = (scene: T.Group, side: "l" | "r") => {
  const along = X.clone().multiplyScalar(side === "l" ? 1 : -1);
  const basis = frame(Y, along);
  const palm = frame(Z, along);

  const joint = (key: string) => {
    const node = scene.getObjectByName(`${key}_${side}`);

    if (!node) {
      throw new Error(`Missing Manny joint ${key}_${side}`);
    }

    return node;
  };

  const clavicle = joint("clavicle");
  const upper = joint("upperarm");
  const lower = joint("lowerarm");
  const hand = joint("hand");
  const fingers = ["index", "middle", "ring", "pinky"].map((name) => joint(`${name}_02`));

  return (chest: T.Quaternion) => {
    const shoulder = clavicle.getWorldQuaternion(new T.Quaternion()).multiply(basis);
    const bicep = upper.getWorldQuaternion(new T.Quaternion()).multiply(basis);
    const forearm = lower.getWorldQuaternion(new T.Quaternion()).multiply(basis);
    const wrist = hand.getWorldQuaternion(new T.Quaternion()).multiply(palm);
    const twist = relative(forearm, wrist);
    const roll = 2 * Math.atan2(twist.y, twist.w);
    const angle = T.MathUtils.euclideanModulo(roll + Math.PI, 2 * Math.PI) - Math.PI;
    forearm.multiply(
      new T.Quaternion().setFromAxisAngle(Y, 0.68 * T.MathUtils.clamp(angle, -1.5, 1.5)),
    );
    record(relative(chest, shoulder));
    record(relative(shoulder, bicep));
    record(relative(bicep, forearm));
    record(relative(forearm, wrist));

    const curl = fingers.reduce(
      (total, finger) => total + 2 * Math.acos(Math.min(1, Math.abs(finger.quaternion.w))),
      0,
    );

    return T.MathUtils.clamp((curl / 4 - 0.12) / 1.32, 0, 1);
  };
};

const leg = (scene: T.Group, side: "l" | "r") => {
  const basis = frame(Z, X.clone().multiplyScalar(side === "l" ? -1 : 1));

  const bones = ["thigh", "calf", "foot"].map((part) => {
    const joint = scene.getObjectByName(`${part}_${side}`);

    if (!joint) {
      throw new Error(`Missing Manny joint ${part}_${side}`);
    }

    return joint;
  });

  const ankle = bones.at(2);

  return (pelvis: T.Quaternion) => {
    let parent = pelvis;

    for (const joint of bones) {
      const q = joint.getWorldQuaternion(new T.Quaternion()).multiply(basis);

      if (joint === ankle) {
        const sideAxis = X.clone().applyQuaternion(q);
        sideAxis.y = 0;
        const height = joint.getWorldPosition(new T.Vector3()).y;
        const roll = T.MathUtils.clamp((height - 0.087) * 5, 0, 0.46);
        q.copy(frame(sideAxis.normalize(), Y.clone().negate())).multiply(
          new T.Quaternion().setFromAxisAngle(X, -roll),
        );
      }

      record(relative(parent, q));
      parent = q;
    }
  };
};

const sources = await Promise.all(
  takes.map(async (name) => {
    const bytes = readFileSync(path.join(source, `Spell_${name}_Forward.glb`));
    const gltf = await loader.parseAsync(Uint8Array.from(bytes).buffer, "");

    return { name, scene: gltf.scene, clip: gltf.animations.at(0) };
  }),
);

for (const { name, scene, clip } of sources) {
  const spine = scene.getObjectByName("spine_05");
  const head = scene.getObjectByName("head");
  const hips = scene.getObjectByName("pelvis");

  if (!spine || !head || !hips || !clip) {
    throw new Error(`Invalid source rig ${name}`);
  }

  const mixer = new T.AnimationMixer(scene);
  const action = mixer.clipAction(clip);
  action.clampWhenFinished = true;
  action.setLoop(T.LoopOnce, 1).play();
  const left = arm(scene, "l");
  const right = arm(scene, "r");
  const leftLeg = leg(scene, "l");
  const rightLeg = leg(scene, "r");
  const count = Math.round(clip.duration * sampleRate) + 1;
  samples.push(count / 32_767);
  const start = samples.length;

  for (let i = 0; i < count; i += 1) {
    mixer.setTime(i / sampleRate);
    scene.updateMatrixWorld(true);
    const chest = spine.getWorldQuaternion(new T.Quaternion()).multiply(upright);
    record(chest);
    record(head.getWorldQuaternion(new T.Quaternion()).multiply(upright));
    const l = left(chest);
    const r = right(chest);
    const position = hips.getWorldPosition(new T.Vector3());
    samples.push(0.95 - position.y, l, r, position.x, position.z);
    const pelvis = hips.getWorldQuaternion(new T.Quaternion()).multiply(upright);
    record(pelvis);
    leftLeg(pelvis);
    rightLeg(pelvis);
  }

  if (samples.length - start !== channels * count) {
    throw new Error(`Bad frame width for ${name}`);
  }
}

const packed = new Int16Array(
  samples.map((n) => {
    if (!Number.isFinite(n) || Math.abs(n) > 1.0001) {
      throw new Error("Out of range sample");
    }

    return Math.round(n * 32_767);
  }),
);

writeFileSync(new URL("../public/magic.bin", import.meta.url), packed);
