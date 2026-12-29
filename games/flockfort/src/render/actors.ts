import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";

import { isPup } from "../sim/world.ts";
import type { Unit } from "../sim/world.ts";
import type { Pose } from "../net/wire.ts";
import { veil } from "./mist.ts";
import { isMesh } from "./models.ts";
import type { Models } from "./models.ts";
import { COATS, PAINT, coat } from "./palette.ts";
import { ball, cone, drum, painted, part, weld } from "./shapes.ts";
import { puff } from "./toys.ts";

const HEIGHT = { pup: 1.9, sheep: 2.1, wolf: 3.15 };
const RING = { sheep: 0.72, wolf: 1.15 };
const LUNGE = 0.34;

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

  constructor(unit: Unit, models: Models, own: boolean) {
    this.team = unit.team;
    this.name = unit.name;
    this.skin = unit.skin;
    const wolf = unit.team === "wolf";
    this.tall = isPup(unit) ? HEIGHT.pup : HEIGHT[unit.team];
    const color = wolf ? (COATS[(unit.skin + 2) % 8] ?? COATS[2]) : coat(unit.skin);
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
      flat.color.set(own ? "#ffffff" : color);
      this.skins.push(flat);
    }

    this.ring.scale.setScalar(isPup(unit) ? 0.85 : RING[unit.team]);
    this.tag = new THREE.Sprite(
      new THREE.SpriteMaterial({
        depthTest: false,
        map: tagTexture(unit.name, color, own),
        toneMapped: false,
        transparent: true,
      }),
    );
    this.tag.scale.set(3.2, 0.8, 1);
    this.tag.renderOrder = 8;
    this.tag.visible = !isPup(unit);
    this.root.add(this.body, this.ball, this.ring, this.tag);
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

  pose(unit: Unit, pose: Pose, pace: number, now: number, dt: number, faint: boolean, foe = false) {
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

    const since = now - this.lungeAt;
    const bite = since >= 0 && since < LUNGE ? Math.sin((since / LUNGE) * Math.PI) : 0;
    this.body.position.set(
      Math.sin(this.yaw) * bite * 0.75,
      hop * 1.9 + bite * 0.12,
      Math.cos(this.yaw) * bite * 0.75,
    );
    this.body.rotation.set(bite * 0.5 + (hop > 0 ? 0.25 : 0), this.yaw, 0, "YXZ");
    this.body.scale.set(1 - bite * 0.06, 1 + hop * 0.08, 1 + bite * 0.12);
    this.ring.visible = !faint;
    const flat = this.ring.material;

    if (foe && flat instanceof THREE.MeshBasicMaterial) {
      flat.color.set("#e8342a");
    }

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

    for (const skin of this.skins) {
      const unlit = skin instanceof THREE.MeshBasicMaterial;
      const solid = unlit ? 0.85 : 1;
      skin.transparent = faint || unlit;
      skin.opacity = faint ? 0.35 : solid;
    }

    this.mixer?.update(dt);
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
