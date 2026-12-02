import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import { ARROW, COATS, INK, RING } from "./palette.ts";
import { FLAT, toon } from "./stage.ts";
import { blobTexture, ringTexture } from "./textures.ts";

/**
 * The cast: chunky toon kids in eight original builds and ten colourways.
 * A body's look is one number, `skin`: build = skin % 8, coat = skin / 8.
 */
export const BUILDS = ["bandit", "boxbot", "ninja", "baldy", "dino", "kitty", "buzz", "cappy"] as const;
export const SKINS = BUILDS.length * COATS.length;

const SKIN_TONES = ["#f6cfae", "#e0a77c", "#b97a52", "#8a5638"] as const;
const SHOE = "#2a2433";
const GLOVE = "#fbf8f2";

export const buildOf = (skin: number) => BUILDS[skin % BUILDS.length] ?? "bandit";
export const coatOf = (skin: number) => COATS[Math.floor(skin / BUILDS.length) % COATS.length] ?? COATS[0];

const paint = (geometry: THREE.BufferGeometry, hex: string) => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const c = new THREE.Color(hex);
  const n = g.getAttribute("position").count;
  const colours = new Float32Array(n * 3);

  for (let i = 0; i < n; i += 1) {
    colours.set([c.r, c.g, c.b], i * 3);
  }

  g.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  g.deleteAttribute("uv");

  return g;
};

const sphere = (r: number, hex: string, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
  const g = new THREE.SphereGeometry(r, 20, 14);
  g.scale(sx, sy, sz);
  g.translate(x, y, z);

  return paint(g, hex);
};

const box = (w: number, h: number, d: number, hex: string, x = 0, y = 0, z = 0, r = 0.04) => {
  const g = new RoundedBoxGeometry(w, h, d, 2, r);
  g.translate(x, y, z);

  return paint(g, hex);
};

const cone = (r: number, h: number, hex: string, x: number, y: number, z: number, rx = 0, rz = 0) => {
  const g = new THREE.ConeGeometry(r, h, 10);
  g.rotateX(rx);
  g.rotateZ(rz);
  g.translate(x, y, z);

  return paint(g, hex);
};

const HEAD_Y = 0.66;
export const KID_SCALE = 1.38;
const HEAD_R = 0.27;

const upperGeometry = (skin: number) => {
  const build = buildOf(skin);
  const [main, second] = coatOf(skin);
  const tone = SKIN_TONES[Math.floor(skin / 3) % SKIN_TONES.length] ?? SKIN_TONES[0];
  const parts: THREE.BufferGeometry[] = [];
  const torsoColour = build === "baldy" ? main : build === "buzz" ? main : main;
  parts.push(sphere(0.2, torsoColour, 0, 0.32, 0, 1, 1.05, 0.9));

  if (build === "buzz") {
    parts.push(sphere(0.203, second, 0, 0.3, 0, 1, 0.28, 0.91));
  } else {
    parts.push(sphere(0.204, second, 0, 0.22, 0, 1, 0.2, 0.92));
  }

  switch (build) {
    case "bandit": {
      parts.push(sphere(HEAD_R, tone, 0, HEAD_Y, 0));
      parts.push(sphere(HEAD_R * 1.04, main, 0, HEAD_Y + 0.05, 0, 1, 0.82, 1), sphere(HEAD_R * 1.07, main, 0, HEAD_Y + 0.03, 0, 1, 0.24, 1.0));
      parts.push(sphere(0.075, main, 0, HEAD_Y + 0.29, 0));
      break;
    }

    case "boxbot": {
      parts.push(box(0.5, 0.42, 0.46, main, 0, HEAD_Y, 0, 0.07), box(0.4, 0.17, 0.05, "#2b2a3d", 0, HEAD_Y + 0.02, 0.22, 0.03));
      parts.push(sphere(0.05, second === "#2b2433" ? "#ffd23c" : second, 0, HEAD_Y + 0.34, 0), box(0.03, 0.12, 0.03, "#8a8f9c", 0, HEAD_Y + 0.26, 0, 0.01));
      break;
    }

    case "ninja": {
      parts.push(sphere(HEAD_R * 1.02, main, 0, HEAD_Y, 0));
      parts.push(cone(0.05, 0.2, second, 0.07, HEAD_Y + 0.02, -0.3, -1.3, -0.5), cone(0.05, 0.18, second, -0.05, HEAD_Y - 0.01, -0.3, -1.5, 0.6));
      parts.push(sphere(HEAD_R * 1.05, second, 0, HEAD_Y + 0.1, 0, 1, 0.16, 1));
      break;
    }

    case "baldy": {
      parts.push(sphere(HEAD_R * 1.08, tone, 0, HEAD_Y + 0.02, 0, 1, 1.03, 1), sphere(0.06, tone, HEAD_R * 1.04, HEAD_Y, 0, 0.5, 1, 1));
      parts.push(sphere(0.06, tone, -HEAD_R * 1.04, HEAD_Y, 0, 0.5, 1, 1));
      break;
    }

    case "dino": {
      parts.push(sphere(HEAD_R * 1.05, main, 0, HEAD_Y, 0));

      for (let i = 0; i < 4; i += 1) {
        const a = -0.4 + i * 0.5;
        parts.push(
          cone(0.06, 0.14, second === "#ffffff" ? "#ffd23c" : "#f7f2e4", 0, HEAD_Y + Math.cos(a) * HEAD_R * 1.05, -Math.sin(a) * HEAD_R * 1.05 - 0.02, -a),
        );
      }

      break;
    }

    case "kitty": {
      parts.push(sphere(HEAD_R * 1.04, main, 0, HEAD_Y, 0), cone(0.09, 0.16, main, 0.15, HEAD_Y + 0.24, 0, 0, -0.45));
      parts.push(cone(0.09, 0.16, main, -0.15, HEAD_Y + 0.24, 0, 0, 0.45), cone(0.05, 0.08, "#ffc2dc", 0.15, HEAD_Y + 0.235, 0.03, 0, -0.45));
      parts.push(cone(0.05, 0.08, "#ffc2dc", -0.15, HEAD_Y + 0.235, 0.03, 0, 0.45));
      break;
    }

    case "buzz": {
      parts.push(sphere(HEAD_R, main, 0, HEAD_Y, 0), box(0.02, 0.18, 0.02, INK, 0.08, HEAD_Y + 0.3, 0.02, 0.008));
      parts.push(box(0.02, 0.18, 0.02, INK, -0.08, HEAD_Y + 0.3, 0.02, 0.008), sphere(0.045, second, 0.08, HEAD_Y + 0.4, 0.02));
      parts.push(sphere(0.045, second, -0.08, HEAD_Y + 0.4, 0.02));
      break;
    }

    case "cappy": {
      parts.push(sphere(HEAD_R, tone, 0, HEAD_Y, 0), sphere(HEAD_R * 1.05, main, 0, HEAD_Y + 0.06, 0, 1, 0.75, 1));
      parts.push(box(0.36, 0.035, 0.2, main, 0, HEAD_Y + 0.1, 0.25, 0.015), sphere(0.04, second, 0, HEAD_Y + 0.27, 0));
      break;
    }
  }

  return mergeGeometries(parts, false);
};

const faceTexture = (skin: number) => {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const ctx = c.getContext("2d");

  if (!ctx) {
    throw new Error("2d canvas unavailable");
  }

  const build = buildOf(skin);
  const [, second] = coatOf(skin);
  const tone = SKIN_TONES[Math.floor(skin / 3) % SKIN_TONES.length] ?? SKIN_TONES[0];
  ctx.clearRect(0, 0, S, S);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const eyes = (y: number, w: number, h: number, gap: number, angry = 0) => {
    for (const side of [-1, 1]) {
      const x = S / 2 + side * gap;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(x, y, w * 1.3, h * 1.3, side * angry, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(x + side * -3, y + 3, w * 0.5, h * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  if (build === "bandit") {
    ctx.fillStyle = "#1f1a26";
    ctx.beginPath();
    ctx.roundRect(28, 104, S - 56, 54, 26);
    ctx.fill();
    eyes(130, 26, 17, 48, 0.25);
  } else if (build === "boxbot") {
    ctx.fillStyle = "#7df0ff";
    ctx.beginPath();
    ctx.roundRect(76, 108, 30, 30, 6);
    ctx.roundRect(150, 108, 30, 30, 6);
    ctx.fill();
  } else if (build === "ninja") {
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.roundRect(36, 100, S - 72, 58, 28);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = INK;
    ctx.stroke();
    eyes(130, 24, 14, 46, 0.35);
  } else if (build === "baldy") {
    eyes(122, 16, 20, 34);
    ctx.lineWidth = 7;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.moveTo(96, 88);
    ctx.lineTo(118, 94);
    ctx.moveTo(160, 88);
    ctx.lineTo(138, 94);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(S / 2, 168, 16, 0.2, Math.PI - 0.2);
    ctx.stroke();
  } else if (build === "dino") {
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.ellipse(S / 2, 140, 84, 64, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = INK;
    ctx.stroke();
    eyes(128, 18, 22, 36);
    ctx.beginPath();
    ctx.arc(S / 2, 166, 14, 0.2, Math.PI - 0.2);
    ctx.stroke();
  } else if (build === "kitty") {
    eyes(126, 20, 24, 40);
    ctx.lineWidth = 5;
    ctx.strokeStyle = INK;
    ctx.fillStyle = "#ff8fb8";
    ctx.beginPath();
    ctx.moveTo(S / 2 - 9, 158);
    ctx.lineTo(S / 2 + 9, 158);
    ctx.lineTo(S / 2, 168);
    ctx.closePath();
    ctx.fill();

    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(S / 2 + side * 40, 166);
      ctx.lineTo(S / 2 + side * 86, 158);
      ctx.moveTo(S / 2 + side * 40, 176);
      ctx.lineTo(S / 2 + side * 84, 180);
      ctx.stroke();
    }
  } else if (build === "buzz") {
    ctx.fillStyle = "#1f1a26";
    ctx.beginPath();
    ctx.roundRect(36, 100, S - 72, 56, 26);
    ctx.fill();
    eyes(128, 24, 16, 46, 0.2);
    void second;
  } else {
    eyes(132, 18, 22, 36);
    ctx.lineWidth = 6;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.arc(S / 2, 172, 18, 0.25, Math.PI - 0.25);
    ctx.stroke();
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;

  return t;
};

const upperCache = new Map<number, THREE.BufferGeometry>();
const faceCache = new Map<number, THREE.MeshBasicMaterial>();
const bodyMaterial = toon({ vertexColors: true });
const shoeMaterial = toon({ color: SHOE });
const gloveMaterial = toon({ color: GLOVE });
const footGeometry = new RoundedBoxGeometry(0.13, 0.1, 0.19, 2, 0.04);
const handGeometry = new THREE.SphereGeometry(0.075, 12, 8);

const faceGeometry = new THREE.SphereGeometry(HEAD_R * 1.1, 24, 16, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.22, Math.PI * 0.5).rotateX(-0.32);
const blobMaterial = new THREE.MeshBasicMaterial({ depthWrite: false, map: blobTexture(), transparent: true });
const blobGeometry = new THREE.PlaneGeometry(0.75, 0.75).rotateX(-Math.PI / 2);

const upperFor = (skin: number) => {
  let g = upperCache.get(skin);

  if (!g) {
    g = upperGeometry(skin);
    upperCache.set(skin, g);
  }

  return g;
};

const faceFor = (skin: number) => {
  let m = faceCache.get(skin);

  if (!m) {
    m = new THREE.MeshBasicMaterial({ alphaTest: 0.4, map: faceTexture(skin), transparent: false });
    faceCache.set(skin, m);
  }

  return m;
};

/** One kid on the board: its meshes and the state of its walk. */
export class Character {
  readonly root = new THREE.Group();
  private readonly pivot = new THREE.Group();
  private readonly upper: THREE.Mesh;
  private readonly face: THREE.Mesh;
  private readonly feet: THREE.Mesh[];
  private readonly hands: THREE.Mesh[];
  private readonly blob: THREE.Mesh;
  private phase = 0;
  private yaw = 0;
  private squash = 0;
  readonly build: string;

  readonly skin: number;

  constructor(skin: number) {
    this.skin = skin;
    this.build = buildOf(skin);
    this.upper = new THREE.Mesh(upperFor(skin), bodyMaterial);
    this.upper.castShadow = true;
    this.face = new THREE.Mesh(faceGeometry, faceFor(skin));
    this.face.position.y = this.build === "boxbot" ? HEAD_Y : HEAD_Y + (this.build === "baldy" ? 0.02 : 0);
    this.face.layers.set(FLAT);

    if (this.build === "boxbot") {
      this.face.scale.set(1, 0.9, 1.05);
      this.face.position.z = 0.02;
    }

    this.pivot.add(this.upper, this.face);
    this.feet = [-1, 1].map((side) => {
      const foot = new THREE.Mesh(footGeometry, shoeMaterial);
      foot.position.set(side * 0.1, 0.05, 0.02);
      foot.castShadow = true;
      this.root.add(foot);

      return foot;
    });
    this.hands = [-1, 1].map((side) => {
      const hand = new THREE.Mesh(handGeometry, gloveMaterial);
      hand.position.set(side * 0.24, 0.3, 0.04);
      hand.castShadow = true;
      this.pivot.add(hand);

      return hand;
    });
    this.blob = new THREE.Mesh(blobGeometry, blobMaterial);
    this.blob.position.y = 0.006;
    this.blob.layers.set(FLAT);
    this.blob.renderOrder = -1;
    this.root.add(this.pivot, this.blob);
    this.root.scale.setScalar(KID_SCALE);
  }

  /** A pop of squash, as the kid sets a bomb. */
  plant() {
    this.squash = 1;
  }

  /**
   * Places the kid at board (x, y), turned to `face` (radians on the board),
   * walking at `pace` cells a second.
   */
  pose(x: number, y: number, face: number, pace: number, dt: number, t: number) {
    this.root.position.set(x, 0, y);
    const target = Math.PI / 2 - face;
    let d = target - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * Math.min(1, dt * 18);
    this.root.rotation.y = this.yaw;
    const walking = pace > 0.4;
    this.phase += dt * (walking ? 6 + pace * 2.2 : 0);

    if (!walking) {
      this.phase = Math.round(this.phase / Math.PI) * Math.PI * 0.2 + this.phase * 0.8;
    }

    const s = Math.sin(this.phase);
    const bob = walking ? Math.abs(s) * 0.07 : Math.sin(t * 3) * 0.012;
    this.squash = Math.max(0, this.squash - dt * 4);
    const q = Math.sin(this.squash * Math.PI) * 0.22;
    this.pivot.position.y = bob;
    this.pivot.scale.set(1 + q * 0.6, 1 - q, 1 + q * 0.6);
    this.pivot.rotation.x = walking ? 0.16 : 0;
    this.pivot.rotation.z = walking ? s * 0.06 : 0;
    const [l, r] = this.feet;
    const [hl, hr] = this.hands;

    if (l && r && hl && hr) {
      const stride = walking ? 0.11 : 0;
      l.position.z = 0.02 + s * stride;
      r.position.z = 0.02 - s * stride;
      l.position.y = 0.05 + Math.max(0, s) * stride * 0.5;
      r.position.y = 0.05 + Math.max(0, -s) * stride * 0.5;
      hl.position.z = 0.04 - s * stride * 0.9;
      hr.position.z = 0.04 + s * stride * 0.9;
      hl.position.y = 0.3 + (walking ? 0.02 : 0);
      hr.position.y = 0.3 + (walking ? 0.02 : 0);
    }
  }

  dispose() {
    this.root.removeFromParent();
  }
}

/** The local player's markers: a red ring at the feet and a yellow arrow over the head. */
export class Marker {
  readonly root = new THREE.Group();
  private readonly arrow: THREE.Mesh;

  constructor() {
    const ring = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ depthWrite: false, map: ringTexture(RING), transparent: true }),
    );

    ring.position.y = 0.01;
    ring.layers.set(FLAT);
    const pointer = new THREE.Shape();
    pointer.moveTo(-0.1, 0.32);
    pointer.lineTo(0.1, 0.32);
    pointer.lineTo(0.1, 0.12);
    pointer.lineTo(0.22, 0.12);
    pointer.lineTo(0, -0.14);
    pointer.lineTo(-0.22, 0.12);
    pointer.lineTo(-0.1, 0.12);
    pointer.closePath();
    const geo = new THREE.ExtrudeGeometry(pointer, { bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, depth: 0.1 });
    geo.translate(0, 0, -0.05);
    this.arrow = new THREE.Mesh(geo, toon({ color: ARROW }));
    this.root.add(ring, this.arrow);
  }

  place(x: number, y: number, t: number, cameraYaw: number, visible: boolean) {
    this.root.visible = visible;
    this.root.position.set(x, 0, y);
    this.arrow.position.y = 2.25 + Math.sin(t * 5) * 0.08;
    this.arrow.rotation.y = cameraYaw;
  }
}

/** A grave: a box in the fallen kid's colour with its head poking out, labelled. */
export class Grave {
  readonly root = new THREE.Group();

  constructor(skin: number, label: THREE.Texture, rotate: number) {
    const [main] = coatOf(skin);
    const boxMesh = new THREE.Mesh(new RoundedBoxGeometry(0.72, 0.5, 0.72, 2, 0.06), toon({ color: main }));
    boxMesh.position.y = 0.25;
    boxMesh.castShadow = true;
    boxMesh.receiveShadow = true;
    const head = new THREE.Mesh(upperFor(skin), bodyMaterial);
    head.position.y = -0.12;
    head.scale.setScalar(0.9);
    const face = new THREE.Mesh(faceGeometry, faceFor(skin));
    face.position.y = HEAD_Y * 0.9 - 0.12;
    face.scale.setScalar(0.9);
    face.layers.set(FLAT);

    const tag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.23),
      new THREE.MeshBasicMaterial({ alphaTest: 0.3, map: label }),
    );

    tag.position.set(0, 0.22, 0.365);
    tag.layers.set(FLAT);
    this.root.add(boxMesh, head, face, tag);
    this.root.rotation.y = rotate;
  }
}
