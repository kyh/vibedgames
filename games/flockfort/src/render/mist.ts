import * as THREE from "three";

import { GRID } from "../shared/constants.ts";
import { PEN, TILE, at } from "../sim/map.ts";
import { eyesOf } from "../sim/sight.ts";
import type { Team, World } from "../sim/world.ts";
import { world as painted } from "./paint.ts";

const data = new Uint8Array(GRID * GRID).fill(255);
const texture = new THREE.DataTexture(data, GRID, GRID, THREE.RedFormat);

texture.magFilter = THREE.LinearFilter;

texture.minFilter = THREE.LinearFilter;

texture.needsUpdate = true;

painted.uMist.value = texture;

const RAYS = 220;

/** The viewer team's sight, tile by tile, eased so the edge drifts and never flickers. */
export class Mist {
  readonly seen = new Uint8Array(GRID * GRID).fill(1);
  private readonly level = new Float32Array(GRID * GRID).fill(1);
  private readonly soft = new Float32Array(GRID * GRID).fill(1);
  private nextAt = 0;

  reset() {
    this.nextAt = 0;
  }

  update(
    world: World,
    team: Team | null,
    now: number,
    dt: number,
    extra: { x: number; y: number } | null,
  ) {
    if (now >= this.nextAt || this.nextAt > now + 1) {
      this.nextAt = now + 0.1;
      this.cast(world, team, now, extra);
    }

    const k = Math.min(1, dt * 7);
    this.soften();

    for (let i = 0; i < data.length; i += 1) {
      const from = this.level[i] ?? 0;
      const next = from + ((this.soft[i] ?? 0) - from) * k;
      this.level[i] = next;
      data[i] = Math.round(next * 255);
    }

    texture.needsUpdate = true;
  }

  private soften() {
    for (let y = 0; y < GRID; y += 1) {
      for (let x = 0; x < GRID; x += 1) {
        let sum = 0;

        for (let j = -1; j <= 1; j += 1) {
          for (let i = -1; i <= 1; i += 1) {
            const cx = Math.min(GRID - 1, Math.max(0, x + i));
            const cy = Math.min(GRID - 1, Math.max(0, y + j));
            sum += this.seen[at(cx, cy)] ?? 0;
          }
        }

        this.soft[at(x, y)] = Math.min(1, sum / 6);
      }
    }
  }

  sees(x: number, y: number) {
    return (this.seen[at(Math.floor(x), Math.floor(y))] ?? 0) > 0;
  }

  private cast(
    world: World,
    team: Team | null,
    now: number,
    extra: { x: number; y: number } | null,
  ) {
    if (team === null) {
      this.seen.fill(1);

      return;
    }

    this.seen.fill(0);

    for (let row = PEN.y0; row < PEN.y1; row += 1) {
      this.seen.fill(1, at(PEN.x0, row), at(PEN.x1, row));
    }

    const eyes = eyesOf(world, team, now);

    if (extra) {
      eyes.push({ keen: true, r: 8, x: extra.x, y: extra.y });
    }

    for (const eye of eyes) {
      for (let i = 0; i < RAYS; i += 1) {
        this.ray(world, eye, (i / RAYS) * Math.PI * 2);
      }
    }
  }

  private ray(world: World, eye: { x: number; y: number; r: number }, a: number) {
    const cx = Math.cos(a) * 0.5;
    const cy = Math.sin(a) * 0.5;

    for (let i = 0; i <= eye.r * 2; i += 1) {
      const x = Math.floor(eye.x + cx * i);
      const y = Math.floor(eye.y + cy * i);

      if (x < 0 || y < 0 || x >= GRID || y >= GRID) {
        return;
      }

      this.seen[at(x, y)] = 1;
      const tile = world.groundAt(x, y);

      if (i > 1 && (tile === TILE.tree || tile === TILE.rock)) {
        return;
      }
    }
  }
}
