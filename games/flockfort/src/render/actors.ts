import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";

import { isPup } from "../sim/world.ts";
import type { Unit } from "../sim/world.ts";
import type { Pose } from "../net/wire.ts";
import { BITE_WINDUP } from "../shared/constants.ts";
import { veil } from "./mist.ts";
import { isMesh } from "./models.ts";
import type { Models } from "./models.ts";
import { COATS, PAINT, coat } from "./palette.ts";
import { ball, cone, drum, painted, part, weld } from "./shapes.ts";
import { puff } from "./toys.ts";

const HEIGHT = { pup: 1.9, sheep: 2.1, wolf: 3.15 };
const RING = { sheep: 0.72, wolf: 1.15 };
const SNAP = 0.09;
const REAR = BITE_WINDUP - SNAP;
const LUNGE = 0.56;
const FOE = "#ff3b30";

const biteOf = (since: number) => {
  if (since < 0 || since > LUNGE) {
    return 0;
  }

  if (since < REAR) {
    return -Math.sin((since / REAR) * Math.PI * 0.5);
  }

  if (since < REAR + SNAP) {
    return -1 + ((since - REAR) / SNAP) * 2;
  }

  return (1 - (since - REAR - SNAP) / (LUNGE - REAR - SNAP)) ** 2;
};

const wolfEars = () => {
  const parts = [];

  for (const side of [-1, 1]) {
    parts.push(
      part(cone(0.36, 0.7, 12), "#7a4fa6", {
        at: [side * 0.62, 0.08, -0.1],
        scale: [1, 1, 0.6],
        turn: [-0.35, 0, side * -0.62],
      }),
      part(cone(0.21, 0.46, 12), "#ffc9b0", {
        at: [side * 0.6, 0.07, 0.06],
        scale: [1, 1, 0.5],
        turn: [-0.35, 0, side * -0.62],
      }),
    );
  }

  return weld(parts);
};

const wolfTail = () =>
  weld([
    part(ball(0.24), "#7a4fa6", { at: [0, 0, -0.1] }),
    part(ball(0.32), "#7a4fa6", { at: [0, 0.16, -0.42], scale: [1, 1, 1.25] }),
    part(ball(0.33), "#8a5cb8", { at: [0, 0.42, -0.74] }),
    part(ball(0.25), "#ffe9d2", { at: [0, 0.68, -0.94] }),
  ]);

const MUZZLE = 0.2;
const TEETH = [-0.3, -0.1, 0.1, 0.3];

const maw = () => {
  const parts = [
    part(ball(0.5), "#3a1430", { at: [0, 0, 0], scale: [1, 0.9, 0.62] }),
    part(ball(0.3), "#f0708c", { at: [0, -0.2, 0.2], scale: [1, 0.5, 0.7] }),
    part(ball(0.52), "#8a5cb8", { at: [0, -0.5, -0.02], scale: [1.02, 0.42, 0.72] }),
  ];

  for (const x of TEETH) {
    parts.push(
      part(cone(0.1, 0.28, 8), "#fffaf0", { at: [x, 0.3, 0.26], turn: [Math.PI, 0, 0] }),
      part(cone(0.09, 0.22, 8), "#fffaf0", { at: [x, -0.3, 0.28] }),
    );
  }

  return weld(parts);
};

const extrasPaint = veil(painted(0.85));

const standIn = (wolf: boolean) => {
  const fur = wolf ? "#7a4f86" : "#fff6e6";
  const face = wolf ? "#9a70a6" : "#f0cfa4";

  return weld([
    part(ball(0.52), fur, { at: [0, 0.75, 0], scale: [1, 1.05, 0.9] }),
    part(ball(0.46), face, { at: [0, 1.45, 0.06] }),
    part(cone(0.15, 0.4), fur, { at: [-0.28, 1.88, 0] }),
    part(cone(0.15, 0.4), fur, { at: [0.28, 1.88, 0] }),
    part(ball(0.06), PAINT.ink, { at: [-0.16, 1.52, 0.48] }),
    part(ball(0.06), PAINT.ink, { at: [0.16, 1.52, 0.48] }),
    part(drum(0.13, 0.15, 0.4), fur, { at: [-0.2, 0.2, 0] }),
    part(drum(0.13, 0.15, 0.4), fur, { at: [0.2, 0.2, 0] }),
  ]);
};

const tagTexture = (name: string, color: string, own: boolean) => {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const g = canvas.getContext("2d");

  if (g) {
    g.font = "700 34px 'Baloo 2', sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = 9;
    g.strokeStyle = PAINT.ink;
    g.strokeText(name, 128, 34);
    g.fillStyle = own ? "#ffffff" : color;
    g.fillText(name, 128, 34);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  return texture;
};

const shadeRing = () => {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.82, 1, 36),
    new THREE.MeshBasicMaterial({ depthWrite: false, opacity: 0.85, transparent: true }),
  );

  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  ring.renderOrder = 3;

  return ring;
};

const puffPaint = painted(0.95);

veil(puffPaint);

const puffWool = puff();

/** One sheep, wolf or pup on the field. */
export class Actor {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly ball: THREE.Mesh;
  private readonly ring = shadeRing();
  private readonly tag: THREE.Sprite;
  private readonly mixer: THREE.AnimationMixer | null = null;
  private readonly mouth = new THREE.Group();
  private head: THREE.Object3D | null = null;
  private gape = new THREE.Vector3(1, 1, 1);
  private faint = false;
  private readonly clips = new Map<string, THREE.AnimationAction>();
  private readonly skins: THREE.Material[] = [];
  private playing = "";
  private yaw = 0;
  private lungeAt = -9;
  private cheerUntil = 0;
  private born = true;
  private readonly tall: number;
  readonly team: Unit["team"];
  readonly name: string;
  readonly skin: number;
  readonly own: boolean;
  readonly foe: boolean;

  constructor(unit: Unit, models: Models, own: boolean, foe: boolean) {
    this.team = unit.team;
    this.name = unit.name;
    this.skin = unit.skin;
    this.own = own;
    this.foe = foe;
    const wolf = unit.team === "wolf";
    this.tall = isPup(unit) ? HEIGHT.pup : HEIGHT[unit.team];
    const color = wolf ? (COATS[(unit.skin + 2) % 8] ?? COATS[2]) : coat(unit.skin);
    const badge = foe ? FOE : color;
    const gltf = wolf ? models.actors.wolf : models.actors.sheep;

    if (gltf) {
      const figure = clone(gltf.scene);
      const box = new THREE.Box3().setFromObject(gltf.scene);
      const scale = this.tall / Math.max(0.1, box.max.y - box.min.y);
      figure.scale.multiplyScalar(scale);
      figure.position.y = -box.min.y * scale;
      figure.traverse((node) => {
        if (isMesh(node) && node.material instanceof THREE.Material) {
          const paint = veil(node.material.clone(), wolf ? "jumper" : "scarf", color);
          node.material = paint;
          this.skins.push(paint);
        }
      });
      this.body.add(figure);

      if (wolf) {
        this.dress(figure);
      }

      this.mixer = new THREE.AnimationMixer(figure);

      for (const clip of gltf.animations) {
        this.clips.set(clip.name, this.mixer.clipAction(clip));
      }
    } else {
      const mesh = new THREE.Mesh(standIn(wolf), veil(painted()));
      mesh.scale.setScalar(this.tall / 2);
      mesh.castShadow = true;
      this.body.add(mesh);
    }

    this.ball = new THREE.Mesh(puffWool, puffPaint);
    this.ball.castShadow = true;

    const sash = new THREE.Mesh(
      new THREE.TorusGeometry(0.44, 0.09, 8, 22),
      veil(new THREE.MeshStandardMaterial({ color, roughness: 0.8 })),
    );

    sash.rotation.x = Math.PI / 2 - 0.25;
    sash.position.y = 0.42;
    this.skins.push(sash.material);
    this.ball.add(sash);
    this.ball.visible = false;
    const flat = this.ring.material;

    if (flat instanceof THREE.MeshBasicMaterial) {
      flat.color.set(own ? "#ffffff" : badge);
      this.skins.push(flat);
    }

    this.ring.renderOrder = own ? 4 : 3;
    this.ring.scale.setScalar(isPup(unit) ? 0.85 : RING[unit.team]);
    this.tag = new THREE.Sprite(
      new THREE.SpriteMaterial({
        depthTest: false,
        map: tagTexture(unit.name, badge, own),
        toneMapped: false,
        transparent: true,
      }),
    );
    this.tag.scale.set(3.2, 0.8, 1);
    this.tag.renderOrder = own ? 9 : 8;
    this.tag.visible = !isPup(unit);
    this.root.add(this.body, this.ball, this.ring, this.tag);
  }

  private dress(figure: THREE.Object3D) {
    const { body, mouth, tall } = this;
    body.updateWorldMatrix(true, true);
    const head = figure.getObjectByName("Head");
    const hips = figure.getObjectByName("Hips");
    this.head = head ?? null;
    mouth.add(new THREE.Mesh(maw(), extrasPaint));
    mouth.position.set(0, 0.6 * tall, MUZZLE * tall);
    mouth.scale.setScalar(tall / 3.15);
    body.add(mouth);
    mouth.updateWorldMatrix(true, false);
    head?.attach(mouth);
    this.gape = mouth.scale.clone();
    mouth.visible = false;

    for (const [piece, bone, y, z] of [
      [wolfEars(), head, 0.95, -0.02],
      [wolfTail(), hips, 0.3, -0.2],
    ] as const) {
      const mesh = new THREE.Mesh(piece, extrasPaint);
      mesh.castShadow = true;
      mesh.scale.setScalar(tall / 3.15);
      mesh.position.set(0, y * tall, z * tall);
      body.add(mesh);
      mesh.updateWorldMatrix(true, false);
      bone?.attach(mesh);
    }
  }

  /** Hold still for a portrait: no ring, no name, cheering at the camera. */
  model(unit: Unit) {
    this.pose(unit, { a: 0, f: Math.PI / 2 + 0.75, x: unit.x, y: unit.y }, 0, 0, 0, false);
    this.play("cheer", 1);
    this.clips.get("cheer")?.setEffectiveWeight(1).stopFading();
    this.clips.get("idle")?.stop();
    this.mixer?.update(0.7);
    this.ring.visible = false;
    this.tag.visible = false;
  }

  lunge(now: number) {
    this.lungeAt = now;
  }

  cheer(until: number) {
    this.cheerUntil = until;
  }

  private play(name: string, rate: number) {
    const next = this.clips.get(name) ?? this.clips.get("idle");

    if (!next) {
      return;
    }

    next.timeScale = rate;

    if (this.playing === name) {
      return;
    }

    const prev = this.clips.get(this.playing);
    next.reset().setEffectiveWeight(1).fadeIn(0.12).play();
    prev?.fadeOut(0.12);
    this.playing = name;
  }

  pose(unit: Unit, pose: Pose, pace: number, now: number, dt: number, faint: boolean) {
    const want = Math.PI / 2 - pose.f;
    const gap = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
    this.yaw += this.born ? gap : gap * Math.min(1, dt * 16);
    this.born = false;
    const hop = pose.a > 0 ? Math.sin(Math.min(1, pose.a) * Math.PI) : 0;
    this.root.position.set(pose.x, 0, pose.y);
    this.body.visible = !unit.puff;
    this.ball.visible = unit.puff;

    if (unit.puff) {
      const t = now * 3 + unit.skin;
      this.ball.position.y = Math.abs(Math.sin(t)) * 0.28;
      this.ball.rotation.y = this.yaw;
      const squash = 1 + Math.cos(t * 2) * 0.06;
      this.ball.scale.set(1.5 / squash, 1.5 * squash, 1.5 / squash);
      this.tag.position.y = 2.3;

      return;
    }

    const bite = biteOf(now - this.lungeAt);
    const reach = bite < 0 ? bite * 0.45 : bite * 0.95;
    this.body.position.set(
      Math.sin(this.yaw) * reach,
      hop * 1.9 + Math.max(0, -bite) * 0.25,
      Math.cos(this.yaw) * reach,
    );
    this.body.rotation.set(bite * 0.42 + (hop > 0 ? 0.25 : 0), this.yaw, 0, "YXZ");
    this.body.scale.set(1 - bite * 0.07, 1 + hop * 0.08 - bite * 0.1, 1 + bite * 0.16);
    this.ring.visible = !faint;

    this.tag.position.y = this.tall + 0.6 + hop * 1.9;

    if (hop > 0) {
      this.play("leap", 2.2);
    } else if (now < this.cheerUntil && pace < 0.5) {
      this.play("cheer", 1.1);
    } else if (pace > 0.6) {
      this.play("run", Math.min(1.7, 0.65 + pace * 0.1));
    } else {
      this.play("idle", 1);
    }

    this.fade(faint, now);
    this.mixer?.update(dt);
    this.chew(now - this.lungeAt);
  }

  private chew(since: number) {
    if (this.team !== "wolf") {
      return;
    }

    const shut = Math.max(0, 1 - (since - REAR) / SNAP);
    const open = since < REAR ? Math.min(1, since / (REAR * 0.6)) : shut;
    const on = since > 0 && since < LUNGE && open > 0.02;
    this.mouth.visible = on;

    if (on) {
      this.mouth.scale.set(this.gape.x, this.gape.y * (0.15 + open), this.gape.z);
      this.head?.rotateX(-open * 0.45);
    }
  }

  private fade(faint: boolean, now: number) {
    if (faint !== this.faint) {
      this.faint = faint;

      for (const skin of this.skins) {
        if (!(skin instanceof THREE.MeshBasicMaterial)) {
          skin.transparent = faint;
          skin.depthWrite = !faint;
          skin.needsUpdate = true;
        }
      }

      this.tag.material.opacity = faint ? 0.5 : 1;
      this.root.traverse((node) => {
        if (isMesh(node)) {
          node.castShadow = !faint;
        }

        if (isMesh(node) && node.material === extrasPaint) {
          node.visible = !faint;
        }
      });
    }

    for (const skin of this.skins) {
      if (!(skin instanceof THREE.MeshBasicMaterial)) {
        skin.opacity = faint ? 0.26 + Math.sin(now * 6) * 0.08 : 1;
      }
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.mixer?.stopAllAction();
    this.tag.material.map?.dispose();
    this.tag.material.dispose();

    for (const skin of this.skins) {
      skin.dispose();
    }
  }
}
