import type { BufferGeometry, Object3D } from "three";
import type { Traversal } from "./traversal.ts";
import {
  CapsuleGeometry,
  Euler,
  Group,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Vector3,
  Vector4,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

interface BodyPose {
  traversal: Traversal | null;
  speed: number;
  alive: boolean;
  pitch: number;
  crouching: boolean;
}

const { smoothstep, lerp } = MathUtils;

const target = new Vector3();
const rotation = new Quaternion();
const angles = new Euler();

const inverseView = new Quaternion();
const palmOffset = new Vector3();

interface View {
  position: Vector3;
  quaternion: Quaternion;
  fov: number;
}

const sideSweep = (move: Traversal | null) => {
  if (!move || move.landing !== move.start.y) {
    return 0;
  }

  const t = move.time / move.duration;

  return -move.lead * smoothstep(t, 0.07, 0.46) * (1 - smoothstep(t, 0.58, 0.97));
};

export const braceCamera = (move: Traversal, position: Vector3, playerY: number) => {
  const t = move.time / move.duration;
  const climb = move.landing > move.start.y;
  const press = climb ? 0.37 : 0.26;
  const settle = smoothstep(t, 0, press);
  const recover = smoothstep(t, press, climb ? 0.78 : 0.64);
  const edge = target.copy(move.palms[0]).lerp(move.palms[1], 0.5);
  const approach = Math.max(0, Math.hypot(edge.x - move.start.x, edge.z - move.start.z) - 0.72);
  const lean = approach * smoothstep(t, 0, 0.24) * (1 - recover);
  const eye = position.y - playerY;

  position.x -= Math.sin(move.yaw) * lean;
  position.z -= Math.cos(move.yaw) * lean;
  const sweep = sideSweep(move);

  position.x += Math.cos(move.yaw) * 0.095 * sweep;
  position.z -= Math.sin(move.yaw) * 0.095 * sweep;
  const rise = lerp(move.start.y + eye, edge.y + 0.71, settle);
  const glide = rise + 0.13 * Math.abs(sweep);

  position.y = climb
    ? lerp(rise, position.y, recover)
    : lerp(glide, move.landing + eye, smoothstep(t, 0.65, 1));

  return 0.19 * sweep;
};

export const plantHand = (
  move: Traversal,
  side: number,
  wrist: Vector3,
  orientation: Quaternion,
  shoulder: Vector3,
  pole: Vector3,
  camera: View,
  viewFov: number,
  scale: Vector3,
) => {
  const t = move.time / move.duration;
  const climb = move.landing > move.start.y;

  if (!climb && side !== move.lead) {
    scale.setScalar(1);

    return 0;
  }

  const lag = side === move.lead ? 0 : move.delay;
  const reach = smoothstep(t, lag, 0.17 + lag);
  const lift = (climb ? 0.46 : 0.4) + lag;
  const release = smoothstep(t, lift, lift + 0.22);
  const blend = reach * (1 - release);
  const load = smoothstep(t, 0.17 + lag, lift);
  const palm = move.palms[side < 0 ? 0 : 1];

  inverseView.copy(camera.quaternion).invert();
  target.copy(palm).sub(camera.position).applyQuaternion(inverseView);
  const ratio = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((viewFov * Math.PI) / 360);
  const weight = blend * smoothstep(-target.z, 0.04, 0.21);

  if (!weight) {
    scale.setScalar(1);

    return 0;
  }

  const size = 1.4;
  const lateral = lerp(ratio, size, weight);

  scale.set(lateral, lateral, lerp(1, size, weight));
  target.divideScalar(size);
  angles.set(
    -0.193 + 0.35 * (1 - reach) + 0.32 * release,
    move.yaw + side * (0.045 - 0.055 * move.variant),
    -side * 0.012 * load,
    "YXZ",
  );
  rotation.setFromEuler(angles).premultiply(inverseView);
  palmOffset.set(0, -0.028, -0.062).applyQuaternion(rotation);
  target.sub(palmOffset);
  target.y += (climb ? 0.55 : 0.38) * (1 - reach) + 0.38 * release;
  wrist.lerp(target, weight);
  orientation.slerp(rotation, weight);

  target.set(side * (0.185 + 0.025 * load), -0.43 + 0.1 * load, 0.035);
  const distance = target.distanceTo(wrist);

  if (distance > 0.55) {
    target.lerp(wrist, 1 - 0.55 / distance);
  }

  shoulder.lerp(target, weight);
  pole.lerp(target.set(side * (0.65 + 0.12 * move.variant), -0.85 + 0.5 * load, 0.1), weight);

  return weight;
};

export const createPalmShadow = (scene: Object3D) => {
  const strength = { value: 0 };
  const bounds = { value: new Vector4() };
  const geometry = new PlaneGeometry(0.28, 0.45);

  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { strength, bounds },
    vertexShader: `
      varying vec2 point;
      varying vec2 ground;
      void main(){
        point=uv*2.0-1.0;
        vec4 world=modelMatrix*vec4(position,1.0);
        ground=world.xz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader: `
      varying vec2 point;
      varying vec2 ground;
      uniform vec4 bounds;
      uniform float strength;
      void main(){
        if(any(lessThan(ground,bounds.xy)) || any(greaterThan(ground,bounds.zw)))discard;
        float shade=1.0-smoothstep(0.15,1.0,length(point));
        gl_FragColor=vec4(0.0,0.0,0.0,shade*strength);
      }`,
  });

  const shadow = new Mesh(geometry, material);

  shadow.visible = false;
  scene.add(shadow);

  return {
    update(move: Traversal | null, side: number, contact: number) {
      shadow.visible = move !== null && contact > 0.7;

      if (!move || !shadow.visible) {
        return;
      }

      const palm = move.palms[side < 0 ? 0 : 1];

      bounds.value.copy(move.bounds);
      shadow.rotation.set(-Math.PI / 2, move.yaw, 0, "YXZ");
      shadow.position.copy(palm);
      shadow.position.y += 0.002;
      shadow.translateY(0.025);
      strength.value = 0.64 * smoothstep(contact, 0.7, 1);
    },
    dispose() {
      shadow.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
};

const part = (
  parent: Group,
  geometry: BufferGeometry,
  material: MeshStandardMaterial,
  y: number,
  z: number,
) => {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(0, y, z);
  parent.add(mesh);
};

export const createLegs = (camera: Object3D, layer: number) => {
  const root = new Group();
  camera.add(root);
  root.name = "first-person-legs";
  const cloth = new MeshStandardMaterial({ color: 0x45_45_38, roughness: 0.95 });
  const rubber = new MeshStandardMaterial({ color: 0x19_1b_1b, roughness: 0.75 });
  const guard = new MeshStandardMaterial({ color: 0x30_34_2e, roughness: 0.56 });
  const boot = new MeshStandardMaterial({ color: 0x51_43_36, roughness: 0.82 });
  const thigh = new CapsuleGeometry(0.104, 0.27, 5, 12);
  const shin = new CapsuleGeometry(0.079, 0.32, 5, 12);
  const pad = new RoundedBoxGeometry(0.164, 0.19, 0.085, 3, 0.04);
  const shoe = new RoundedBoxGeometry(0.143, 0.15, 0.3, 3, 0.047);
  const sole = new RoundedBoxGeometry(0.15, 0.04, 0.31, 2, 0.018);
  const band = new RoundedBoxGeometry(0.179, 0.032, 0.18, 2, 0.015);

  const build = (side: number) => {
    const hip = new Group();
    const knee = new Group();
    const ankle = new Group();
    ankle.name = side < 0 ? "left-ankle" : "right-ankle";

    root.add(hip);
    hip.add(knee);
    knee.add(ankle);
    knee.position.y = -0.44;
    ankle.position.y = -0.44;
    part(hip, thigh, cloth, -0.21, 0);
    part(knee, shin, cloth, -0.21, 0);
    part(knee, pad, guard, -0.028, -0.077);
    part(knee, band, rubber, -0.113, 0);
    part(ankle, shoe, boot, -0.025, -0.061);
    part(ankle, sole, rubber, -0.1, -0.061);

    return { hip, knee, ankle, side };
  };

  const legs = [build(-1), build(1)];
  root.traverse((node) => {
    node.layers.set(layer);
  });
  root.visible = false;
  let phase = 0;

  return (player: BodyPose, dt: number, visible: boolean) => {
    const w = player.traversal?.weight ?? 0;
    const stride = Math.min(1, player.speed / 5);
    phase += dt * player.speed * 1.9;
    root.visible = visible && player.alive && (w > 0 || player.pitch < -0.62);

    if (!root.visible) {
      return;
    }

    const move = player.traversal;
    const t = move ? move.time / move.duration : 0;
    const climb = move !== null && move.landing > move.start.y;
    const direction = move ? -move.lead : 1;
    const shift = direction * w * Math.sin(Math.PI * (t - 0.35));
    const sweep = sideSweep(move);

    root.position.set(-0.035 * sweep, -0.048 * Math.abs(sweep), 0);
    root.rotation.set(
      -player.pitch * (1 - w),
      0.12 * shift - 0.33 * sweep,
      -0.09 * shift + 0.43 * sweep,
      "YXZ",
    );

    for (const { hip, knee, ankle, side } of legs) {
      const step = side * Math.sin(phase) * stride;
      const crouch = player.crouching ? 1 : 0;
      const leading = side === direction;
      const lag = leading ? 0 : 0.14 - 0.075 * Math.abs(sweep);
      const lift = smoothstep(t, 0.08 + lag, (climb ? 0.57 : 0.43) + lag);
      const drop = smoothstep(t, (climb ? 0.64 : 0.53) + lag, 0.86 + lag);
      const tuck = lift * (1 - drop);
      const swing = smoothstep(t, 0.32 + lag, 0.62 + lag) * (1 - smoothstep(t, 0.68 + lag, 1));
      const reach = swing * (leading ? 1 : 0.38 + 0.5 * Math.abs(sweep));
      const drive = tuck * (leading ? 1 - 0.07 * Math.abs(sweep) : 0.86 + 0.26 * Math.abs(sweep));
      const thighAngle = 0.13 + 0.43 * step + 0.92 * crouch;
      const kneeAngle = -0.25 - 0.49 * Math.max(0, -step) - 1.64 * crouch;

      hip.position.set(
        side * (0.132 + 0.025 * tuck - 0.076 * Math.abs(sweep)) + 0.027 * sweep,
        -0.69 + 0.37 * crouch + 0.27 * w + 0.1 * drive,
        0.055 - 0.15 * w - 0.06 * reach,
      );
      hip.rotation.set(
        lerp(thighAngle, 0.84, w) + 1.02 * drive + (climb ? 0.08 : 0.19) * reach,
        -side * 0.09 * drive,
        side * 0.08 * tuck,
      );
      const flex = lerp(kneeAngle, -0.83, w) - 0.96 * tuck;
      knee.rotation.x = lerp(flex, climb ? -1.08 : -0.29, reach);
      ankle.rotation.x =
        -hip.rotation.x - knee.rotation.x + 0.18 * drive + (climb ? 0.24 : 0.89) * reach;
    }
  };
};
