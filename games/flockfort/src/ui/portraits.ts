import * as THREE from "three";

import type { Models, Stamp } from "../render/models.ts";
import { Actor } from "../render/actors.ts";
import { setNightfall } from "../render/mist.ts";
import type { PieceKind } from "../shared/constants.ts";
import { MID } from "../sim/map.ts";
import { newUnit } from "../sim/world.ts";
import type { Team } from "../sim/world.ts";

const CARD = 144;
const CAST = 300;

/** Photographs toys and cast members for the interface, on the game's own renderer. */
export class Studio {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly models: Models;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
  private readonly cast = new Map<string, string>();

  constructor(renderer: THREE.WebGLRenderer, models: Models) {
    this.renderer = renderer;
    this.models = models;
    const sun = new THREE.DirectionalLight("#fff3d6", 3);
    sun.position.set(MID - 3, 6, MID + 5);
    sun.target.position.set(MID, 0, MID);
    this.scene.add(sun, sun.target, new THREE.HemisphereLight("#ffffff", "#e8c89a", 2.2));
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

  /** Each fort piece, for its card. */
  pieces(stamps: Map<PieceKind, Stamp>) {
    const shots = new Map<PieceKind, string>();

    for (const [kind, stamp] of stamps) {
      const material = new THREE.MeshStandardMaterial({ roughness: 0.8, vertexColors: true });

      if (stamp.material instanceof THREE.MeshStandardMaterial) {
        material.map = stamp.material.map;
        material.vertexColors = stamp.material.vertexColors;
      }

      const mesh = new THREE.Mesh(stamp.geometry, material);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(stamp.base);
      const holder = new THREE.Group();
      holder.position.set(MID, 0, MID);
      holder.add(mesh);
      this.scene.add(holder);
      holder.updateMatrixWorld(true);
      const ball = new THREE.Box3().setFromObject(holder).getBoundingSphere(new THREE.Sphere());
      shots.set(
        kind,
        this.shoot(CARD, ball.center, ball.radius * 0.9, new THREE.Vector3(0.55, 0.62, 0.9)),
      );
      holder.removeFromParent();
      material.dispose();
    }

    return shots;
  }

  /** A cast member in its colours: cheering, or as a caught puff. */
  member(team: Team, skin: number, caught: boolean) {
    const key = `${team}${skin}${caught}`;
    const known = this.cast.get(key);

    if (known !== undefined) {
      return known;
    }

    const unit = { ...newUnit("cast", "", team, skin, true), puff: caught };
    const actor = new Actor(unit, this.models, false, false);
    actor.model(unit);
    this.scene.add(actor.root);
    actor.root.updateMatrixWorld(true);
    setNightfall(0, []);
    const wolf = team === "wolf";
    const middle = new THREE.Vector3(MID, caught ? 0.95 : 1.12 * (wolf ? 1.56 : 1), MID);
    const shot = this.shoot(CAST, middle, wolf ? 2.1 : 1.35, new THREE.Vector3(0.25, 0.3, 1));
    actor.dispose();
    this.cast.set(key, shot);

    return shot;
  }
}
