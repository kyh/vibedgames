import * as THREE from "three";

import { PIECES } from "../shared/constants.ts";
import type { PieceKind } from "../shared/constants.ts";
import type { Piece } from "../sim/piece.ts";
import { TOPPER, tableOf } from "./forts.ts";
import type { Stamps } from "./forts.ts";
import { lie } from "./lie.ts";
import { painted } from "./paint.ts";
import { WALLS } from "./toys.ts";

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

/** What would be built, where, and whether it can be. */
export interface Plan {
  kind: PieceKind;
  spot: { x: number; y: number };
  me: { x: number; y: number };
  good: boolean;
  reach: number;
  /** The standing piece it would go on, if any. */
  onto: Piece | null;
}

/** The piece in hand, over the tiles it would take. */
export class Ghost {
  readonly group = new THREE.Group();
  private readonly pieces = new Map<PieceKind, THREE.Mesh>();
  private readonly skin = painted();
  private readonly mat = new THREE.MeshBasicMaterial({
    depthWrite: false,
    opacity: 0.5,
    transparent: true,
  });
  private readonly taller = new Map<string, THREE.BufferGeometry>();
  private readonly raised: THREE.Mesh;
  private readonly foot: THREE.Mesh;
  private readonly grid: THREE.Mesh;
  private readonly aim = new THREE.Vector2();
  private readonly hero = new THREE.Vector2();
  private readonly reach = { value: 6 };

  constructor(stamps: Stamps) {
    this.skin.transparent = true;
    this.skin.opacity = 0.74;

    for (const [kind, stamp] of stamps) {
      const mesh = new THREE.Mesh(stamp, this.skin);
      mesh.visible = false;
      this.group.add(mesh);
      this.pieces.set(kind, mesh);
    }

    this.raised = new THREE.Mesh(undefined, this.skin);
    this.raised.visible = false;
    this.group.add(this.raised);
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

  private layered({ kind, tier }: Piece) {
    const key = `${kind}${tier + 1}`;
    const known = this.taller.get(key) ?? WALLS.get(kind)?.(tier + 1, 0, false);

    if (known) {
      this.taller.set(key, known);
      this.raised.geometry = known;
    }
  }

  show({ good, kind, me, onto, reach, spot }: Plan) {
    this.group.visible = true;
    const under = onto ?? { ...spot, kind };
    const { size } = PIECES[under.kind];
    const x = under.x + size / 2;
    const y = under.y + size / 2;
    const high = lie(x, y);
    const raises = onto !== null && PIECES[kind].role === "wall";
    const table = onto && !raises ? tableOf(onto.kind, onto.tier) : 0;

    if (raises) {
      this.layered(onto);
    }

    this.raised.visible = raises;
    this.raised.position.set(x, high + 0.02, y);
    this.raised.scale.setScalar(1.03);

    for (const [k, mesh] of this.pieces) {
      mesh.visible = k === kind && !raises;
      mesh.position.set(x, high + table + 0.02, y);
      mesh.scale.setScalar(onto ? TOPPER : 1);
    }

    this.skin.color.set(good ? "#ffffff" : "#ff8a7c");
    this.skin.emissive.set(good ? "#123012" : "#4a0d06");
    const goodColor = onto ? "#ffd45e" : "#58d67c";
    this.mat.color.set(good ? goodColor : "#f2503f");
    this.foot.position.set(x, high + 0.05, y);
    this.foot.scale.set(size, size, 1);
    this.grid.position.set(me.x, high + 0.03, me.y);
    this.aim.set(x, y);
    this.hero.set(me.x, me.y);
    this.reach.value = reach + 0.6;
  }
}
