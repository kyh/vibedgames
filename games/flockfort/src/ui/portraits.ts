import * as THREE from "three";

import { stampOf } from "../render/cuts.ts";
import { weld } from "../render/shapes.ts";
import { clapper } from "../render/toys.ts";
import { indoors, painted } from "../render/paint.ts";
import { POWER_TOYS, WARE_TOYS } from "../render/wares.ts";
import { ABILITIES } from "../shared/breeds.ts";
import type { Ability } from "../shared/breeds.ts";
import { PIECE_KINDS, WARES } from "../shared/constants.ts";
import type { PieceKind, Ware } from "../shared/constants.ts";
import { MID } from "../sim/map.ts";
import { picture } from "./dom.ts";

const CARD = 144;

export type Shot = PieceKind | Ware | Ability;

interface Sitter {
  toy: () => THREE.BufferGeometry;
  from: THREE.Vector3;
}

const PIECE_VIEW = new THREE.Vector3(0.55, 0.62, 0.9);
const POWER_VIEW = new THREE.Vector3(0.22, 0.34, 1);
const WARE_VIEW = new THREE.Vector3(0.32, 0.4, 1);

const pieceToy = (kind: PieceKind) => {
  const stamp = stampOf(kind);

  return kind === "bell" ? weld([stamp, clapper().translate(0, 2.62, 0)]) : stamp;
};

const SITTERS = new Map<Shot, Sitter>([
  ...PIECE_KINDS.map(
    (kind) => [kind, { from: PIECE_VIEW, toy: () => pieceToy(kind) }] satisfies [Shot, Sitter],
  ),
  ...ABILITIES.map(
    (power) => [power, { from: POWER_VIEW, toy: POWER_TOYS[power] }] satisfies [Shot, Sitter],
  ),
  ...WARES.map(
    (ware) => [ware, { from: WARE_VIEW, toy: WARE_TOYS[ware] }] satisfies [Shot, Sitter],
  ),
]);

const KEYS: readonly Shot[] = [...SITTERS.keys()];

/** Photographs toys and cast members for the interface, on the game's own renderer. */
export class Studio {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
  private readonly paint = painted();
  private readonly shots = new Map<Shot, string>();
  private readonly asked = new Map<Shot, HTMLImageElement[]>();

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    const sun = new THREE.DirectionalLight("#ffffff", Math.PI);
    sun.position.set(MID - 3, 6, MID + 5);
    sun.target.position.set(MID, 0, MID);
    this.scene.add(sun, sun.target);
  }

  private shoot(size: number, middle: THREE.Vector3, radius: number, from: THREE.Vector3) {
    const { renderer } = this;
    const target = new THREE.WebGLRenderTarget(size, size, { samples: 4 });
    target.texture.colorSpace = THREE.SRGBColorSpace;
    const pixels = new Uint8Array(size * size * 4);
    const clear = renderer.getClearAlpha();
    const d = radius / Math.sin(THREE.MathUtils.degToRad(12));
    this.camera.position.copy(middle).add(from.normalize().multiplyScalar(d));
    this.camera.lookAt(middle);
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
    renderer.setRenderTarget(null);
    renderer.setClearAlpha(clear);
    target.dispose();
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext("2d");
    const image = g?.createImageData(size, size);

    if (g && image) {
      for (let y = 0; y < size; y += 1) {
        const row = (size - 1 - y) * size * 4;
        image.data.set(pixels.subarray(row, row + size * 4), y * size * 4);
      }

      g.putImageData(image, 0, 0);
    }

    return canvas.toDataURL();
  }

  private portray(toy: THREE.BufferGeometry, from: THREE.Vector3) {
    const holder = new THREE.Group();
    holder.position.set(MID, 0, MID);
    holder.add(new THREE.Mesh(toy, this.paint));
    this.scene.add(holder);
    holder.updateMatrixWorld(true);
    const ball = new THREE.Box3().setFromObject(holder).getBoundingSphere(new THREE.Sphere());
    const shot = indoors(() => this.shoot(CARD, ball.center, ball.radius * 0.9, from.clone()));
    holder.removeFromParent();

    return shot;
  }

  private develop() {
    const key = this.asked.keys().next().value ?? KEYS.find((k) => !this.shots.has(k));
    const sitter = key === undefined ? undefined : SITTERS.get(key);

    if (key === undefined || !sitter) {
      return;
    }

    const shot = this.portray(sitter.toy(), sitter.from);
    this.shots.set(key, shot);

    for (const img of this.asked.get(key) ?? []) {
      img.src = shot;
    }

    this.asked.delete(key);
  }

  /** Every picture, one job each, taken in the order the interface asks for them. */
  get jobs() {
    return KEYS.map(() => () => {
      this.develop();
    });
  }

  /** A picture of `key`, blank until it has been taken. */
  picture(key: Shot) {
    const img = picture();
    const shot = this.shots.get(key);

    if (shot === undefined) {
      this.asked.set(key, [...(this.asked.get(key) ?? []), img]);
    } else {
      img.src = shot;
    }

    return img;
  }
}
