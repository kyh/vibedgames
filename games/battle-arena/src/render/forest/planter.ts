import * as THREE from "three";
import { GRID_HALF } from "../../data/tiles.ts";

const CHUNKS = 5;
const CHUNK_SIZE = (GRID_HALF * 2) / CHUNKS;

export interface Piece {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  casts: boolean;
  /** Not drawn past this distance from the camera. */
  seen?: number;
}

interface Spot {
  matrix: THREE.Matrix4;
  tint: THREE.Color;
}

interface PutOptions {
  size?: number;
  /** Scale per axis, in place of `size`. */
  stretch?: [number, number, number];
  turn?: number;
  /** Lean, for trees and stones: radians about the piece's own x and z. */
  lean?: [number, number];
  /** Brightness. */
  shade?: number;
  /** Colour to multiply by, in place of `shade`. */
  tint?: THREE.Color;
}

const POS = new THREE.Vector3();
const ROT = new THREE.Quaternion();
const EUL = new THREE.Euler(0, 0, 0, "YXZ");
const SCL = new THREE.Vector3();

export class Planter {
  private readonly pieces: Record<string, Piece>;
  private readonly spots = new Map<string, Map<number, Spot[]>>();
  private readonly drawn: { mesh: THREE.InstancedMesh; seen: number; center: THREE.Vector3 }[] = [];

  constructor(pieces: Record<string, Piece>) {
    this.pieces = pieces;
  }

  put(kind: string, x: number, height: number, y: number, o: PutOptions = {}) {
    POS.set(x, height, y);
    ROT.setFromEuler(EUL.set(o.lean?.[0] ?? 0, o.turn ?? 0, o.lean?.[1] ?? 0));

    if (o.stretch) {
      SCL.set(...o.stretch);
    } else {
      SCL.setScalar(o.size ?? 1);
    }

    const tint = o.tint?.clone() ?? new THREE.Color().setScalar(o.shade ?? 1);

    const col = Math.min(CHUNKS - 1, Math.max(0, Math.floor((x + GRID_HALF) / CHUNK_SIZE)));
    const row = Math.min(CHUNKS - 1, Math.max(0, Math.floor((y + GRID_HALF) / CHUNK_SIZE)));
    const byChunk = this.spots.get(kind) ?? new Map<number, Spot[]>();
    const list = byChunk.get(row * CHUNKS + col) ?? [];
    list.push({ matrix: new THREE.Matrix4().compose(POS, ROT, SCL), tint });
    byChunk.set(row * CHUNKS + col, list);
    this.spots.set(kind, byChunk);
  }

  /** Make the meshes for everything put down so far. */
  grow(into: THREE.Object3D) {
    for (const [kind, byChunk] of this.spots) {
      const piece = this.pieces[kind];

      if (!piece) {
        continue;
      }

      for (const list of byChunk.values()) {
        const mesh = new THREE.InstancedMesh(piece.geo, piece.mat, list.length);

        for (const [i, s] of list.entries()) {
          mesh.setMatrixAt(i, s.matrix);
          mesh.setColorAt(i, s.tint);
        }

        mesh.castShadow = piece.casts;
        mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        const center = mesh.boundingSphere?.center.clone() ?? new THREE.Vector3();
        this.drawn.push({
          center,
          mesh,
          seen: (piece.seen ?? 400) + (mesh.boundingSphere?.radius ?? 0),
        });
        into.add(mesh);
      }
    }

    this.spots.clear();
  }

  /** Hide chunks of small things that are too far to matter. */
  cull(from: THREE.Vector3) {
    for (const d of this.drawn) {
      d.mesh.visible = d.center.distanceTo(from) < d.seen;
    }
  }

  dispose() {
    for (const d of this.drawn) {
      d.mesh.removeFromParent();
      d.mesh.dispose();
    }

    this.drawn.length = 0;
  }
}
