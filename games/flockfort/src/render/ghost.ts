import * as THREE from "three";

import { PIECES } from "../shared/constants.ts";
import type { PieceKind } from "../shared/constants.ts";
import type { Stamp } from "./models.ts";

const GRID_FRAG = `
varying vec2 vAt;
uniform vec2 uAim;
uniform vec2 uMe;
uniform float uReach;
uniform vec3 uColor;
void main() {
  vec2 cell = abs(fract(vAt) - 0.5);
  vec2 w = fwidth(vAt);
  float line = max(smoothstep(0.5 - w.x * 1.6, 0.5, cell.x), smoothstep(0.5 - w.y * 1.6, 0.5, cell.y));
  float near = 1.0 - smoothstep(2.0, 6.5, distance(vAt, uAim));
  float rim = 1.0 - smoothstep(0.03, 0.12, abs(distance(vAt, uMe) - uReach));
  gl_FragColor = vec4(uColor, max(line * near * 0.5, rim * 0.35));
}`;

const GRID_VERT = `
varying vec2 vAt;
void main() {
  vec4 at = modelMatrix * vec4(position, 1.0);
  vAt = at.xz;
  gl_Position = projectionMatrix * viewMatrix * at;
}`;

/** The piece in hand, over the tiles it would take. */
export class Ghost {
  readonly group = new THREE.Group();
  private readonly pieces = new Map<PieceKind, THREE.Mesh>();
  private readonly skins: THREE.MeshStandardMaterial[] = [];
  private readonly mat = new THREE.MeshBasicMaterial({
    depthWrite: false,
    opacity: 0.5,
    transparent: true,
  });
  private readonly foot: THREE.Mesh;
  private readonly grid: THREE.Mesh;
  private readonly aim = new THREE.Vector2();
  private readonly hero = new THREE.Vector2();
  private readonly reach = { value: 6 };

  constructor(stamps: Map<PieceKind, Stamp>) {
    for (const [kind, stamp] of stamps) {
      const skin = new THREE.MeshStandardMaterial({
        opacity: 0.72,
        roughness: 0.8,
        transparent: true,
        vertexColors: true,
      });

      if (stamp.material instanceof THREE.MeshStandardMaterial) {
        skin.map = stamp.material.map;
        skin.vertexColors = stamp.material.vertexColors;
      }

      this.skins.push(skin);
      const mesh = new THREE.Mesh(stamp.geometry, skin);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(stamp.base);
      mesh.visible = false;
      const holder = new THREE.Group();
      holder.add(mesh);
      this.group.add(holder);
      this.pieces.set(kind, mesh);
    }

    this.foot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat);
    this.foot.rotation.x = -Math.PI / 2;

    const lines = new THREE.ShaderMaterial({
      depthWrite: false,
      fragmentShader: GRID_FRAG,
      transparent: true,
      uniforms: {
        uAim: { value: this.aim },
        uColor: { value: new THREE.Color("#fffbe8") },
        uMe: { value: this.hero },
        uReach: this.reach,
      },
      vertexShader: GRID_VERT,
    });

    this.grid = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), lines);
    this.grid.rotation.x = -Math.PI / 2;
    this.grid.renderOrder = 1;
    this.foot.renderOrder = 2;
    this.group.add(this.foot, this.grid);
    this.group.visible = false;
  }

  hide() {
    this.group.visible = false;
  }

  show(
    kind: PieceKind,
    corner: { x: number; y: number },
    me: { x: number; y: number },
    good: boolean,
    reach: number,
  ) {
    this.group.visible = true;
    const { size } = PIECES[kind];
    const x = corner.x + size / 2;
    const y = corner.y + size / 2;

    for (const [k, mesh] of this.pieces) {
      mesh.visible = k === kind;
      mesh.parent?.position.set(x, 0.02, y);
    }

    for (const skin of this.skins) {
      skin.color.set(good ? "#ffffff" : "#ff8a7c");
      skin.emissive.set(good ? "#1c3a1c" : "#5a0d06");
    }

    this.mat.color.set(good ? "#58d67c" : "#f2503f");
    this.foot.position.set(x, 0.05, y);
    this.foot.scale.set(size, size, 1);
    this.grid.position.set(me.x, 0.03, me.y);
    this.aim.set(x, y);
    this.hero.set(me.x, me.y);
    this.reach.value = reach;
  }
}
