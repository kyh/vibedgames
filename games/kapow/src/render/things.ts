import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import { FUSE } from "../shared/constants.ts";
import type { PickupKind } from "../shared/constants.ts";
import { hash2 } from "../shared/random.ts";
import type { World } from "../sim/world.ts";
import { Grave } from "./grave.ts";
import { BOMB, BOMB_HOT } from "./palette.ts";
import { FLAT, toon } from "./stage.ts";
import { blobTexture, graveLabel, pickupTexture, sparkTexture } from "./textures.ts";

const bombGeo = new THREE.SphereGeometry(0.37, 24, 16);
const capGeo = new RoundedBoxGeometry(0.16, 0.1, 0.16, 2, 0.03);
const shineGeo = new THREE.SphereGeometry(0.075, 10, 8);
const discGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.09, 28);
const iconGeo = new THREE.PlaneGeometry(0.56, 0.56).rotateX(-Math.PI / 2);
const blobGeo = new THREE.PlaneGeometry(0.8, 0.8).rotateX(-Math.PI / 2);

interface BombView {
  root: THREE.Group;
  body: THREE.Mesh;
  spark: THREE.Sprite;
  set: number;
  at: number;
  mat: THREE.MeshToonMaterial;
}

interface PickupView {
  root: THREE.Group;
  disc: THREE.Group;
  from: { x: number; y: number };
  to: { x: number; y: number };
  at: number;
}

export class Things {
  readonly group = new THREE.Group();
  private readonly bombs = new Map<number, BombView>();
  private readonly pickups = new Map<number, PickupView>();
  private readonly graves = new Map<number, Grave>();
  private readonly sparkMat = new THREE.SpriteMaterial({
    depthWrite: false,
    map: sparkTexture(),
    transparent: true,
  });
  private readonly discMat = toon({ color: "#fbf8f2" });
  private readonly icons: Record<PickupKind, THREE.MeshBasicMaterial>;
  private readonly blobMat = new THREE.MeshBasicMaterial({
    depthWrite: false,
    map: blobTexture(),
    transparent: true,
  });
  private readonly label = graveLabel();
  private readonly capMat = toon({ color: "#8f8a9a" });
  private readonly shineMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });

  constructor() {
    this.icons = {
      bomb: new THREE.MeshBasicMaterial({ alphaTest: 0.4, map: pickupTexture("bomb") }),
      fire: new THREE.MeshBasicMaterial({ alphaTest: 0.4, map: pickupTexture("fire") }),
      speed: new THREE.MeshBasicMaterial({ alphaTest: 0.4, map: pickupTexture("speed") }),
    };
  }

  reset() {
    for (const v of this.bombs.values()) {
      this.group.remove(v.root);
      v.mat.dispose();
    }

    for (const v of this.pickups.values()) {
      this.group.remove(v.root);
    }

    for (const g of this.graves.values()) {
      this.group.remove(g.root);
    }

    this.bombs.clear();
    this.pickups.clear();
    this.graves.clear();
  }

  private makeBomb(set: number, at: number) {
    const root = new THREE.Group();
    const mat = toon({ color: BOMB });
    const body = new THREE.Mesh(bombGeo, mat);
    body.position.y = 0.37;
    body.castShadow = true;
    const cap = new THREE.Mesh(capGeo, this.capMat);
    cap.position.set(0.07, 0.74, -0.03);
    cap.rotation.z = -0.35;
    const shine = new THREE.Mesh(shineGeo, this.shineMat);
    shine.position.set(-0.15, 0.56, 0.19);
    shine.scale.set(1, 0.7, 0.5);
    shine.layers.set(FLAT);
    const spark = new THREE.Sprite(this.sparkMat);
    spark.position.set(0.14, 0.95, -0.05);
    spark.scale.setScalar(0.6);
    spark.layers.set(FLAT);
    root.add(body, cap, shine, spark);

    return { at, body, mat, root, set, spark };
  }

  private makePickup(kind: PickupKind) {
    const root = new THREE.Group();
    const disc = new THREE.Group();
    const base = new THREE.Mesh(discGeo, this.discMat);
    base.castShadow = true;
    const icon = new THREE.Mesh(iconGeo, this.icons[kind]);
    icon.position.y = 0.047;
    icon.layers.set(FLAT);
    disc.add(base, icon);
    const blob = new THREE.Mesh(blobGeo, this.blobMat);
    blob.position.y = 0.006;
    blob.layers.set(FLAT);
    root.add(disc, blob);

    return { disc, root };
  }

  /** Syncs to the world: adds what is new, drops what is gone, animates the rest. */
  update(world: World, now: number, hiddenPickups: Set<number>, graveSkin: (id: string) => number) {
    const g = world.grid;

    for (const [id, view] of this.bombs) {
      if (!world.bombs.has(id)) {
        this.group.remove(view.root);
        view.mat.dispose();
        this.bombs.delete(id);
      }
    }

    for (const bomb of world.bombs.values()) {
      let view = this.bombs.get(bomb.id);

      if (!view) {
        view = this.makeBomb(bomb.set, bomb.at);
        view.root.position.set(bomb.cell % g, 0, Math.trunc(bomb.cell / g));
        this.group.add(view.root);
        this.bombs.set(bomb.id, view);
      }

      view.at = bomb.at;
      const left = Math.max(0, bomb.at - now);
      const age = now - bomb.set;
      const land = Math.min(1, age / 0.18);
      const rate = 3 + (1 - left / FUSE) * 14;
      const throb = Math.sin(now * rate) * (0.04 + (1 - left / FUSE) * 0.06);
      const squash = land < 1 ? 1 - Math.sin(land * Math.PI) * 0.25 : 1;
      view.root.scale.set(
        (1 + throb) * (2 - squash),
        (1 - throb) * squash,
        (1 + throb) * (2 - squash),
      );
      const blink = left < 0.7 && Math.floor(now * 14) % 2 === 0;
      view.mat.color.set(blink ? BOMB_HOT : BOMB);
      view.spark.scale.setScalar(0.55 + Math.abs(Math.sin(now * 26)) * 0.25);
      view.spark.material.rotation = now * 6;
    }

    for (const [id, view] of this.pickups) {
      if (!world.pickups.has(id) || hiddenPickups.has(id)) {
        this.group.remove(view.root);
        this.pickups.delete(id);
      }
    }

    for (const pickup of world.pickups.values()) {
      if (hiddenPickups.has(pickup.id)) {
        continue;
      }

      let view = this.pickups.get(pickup.id);

      if (!view) {
        const made = this.makePickup(pickup.kind);
        view = {
          ...made,
          at: pickup.at,
          from: { x: pickup.from % g, y: Math.trunc(pickup.from / g) },
          to: { x: pickup.cell % g, y: Math.trunc(pickup.cell / g) },
        };
        this.group.add(view.root);
        this.pickups.set(pickup.id, view);
      }

      const flight = 0.45;
      const k = Math.min(1, Math.max(0, (now - (view.at - flight)) / flight));
      const x = view.from.x + (view.to.x - view.from.x) * k;
      const z = view.from.y + (view.to.y - view.from.y) * k;
      const arc = Math.sin(k * Math.PI) * 1.4;
      view.root.position.set(x, 0, z);
      view.disc.position.y = 0.42 + arc + (k >= 1 ? Math.sin(now * 3 + pickup.id) * 0.05 : 0);
      view.disc.rotation.set(0.95, 0, Math.sin(now * 1.5 + pickup.id) * 0.25);
      view.root.visible = now >= view.at - flight;
    }

    for (const [cell, grave] of this.graves) {
      if (!world.graves.has(cell)) {
        this.group.remove(grave.root);
        this.graves.delete(cell);
      }
    }

    for (const [cell, owner] of world.graves) {
      if (!this.graves.has(cell)) {
        const grave = new Grave(graveSkin(owner), this.label, (hash2(cell, 1) - 0.5) * 0.12);
        grave.root.position.set(cell % g, 0, Math.trunc(cell / g));
        this.group.add(grave.root);
        this.graves.set(cell, grave);
      }
    }
  }
}
