import * as THREE from "three";

import { GRID, PIECES } from "../shared/constants.ts";
import { PEN, at } from "../sim/map.ts";
import { clearLine, eyesOf } from "../sim/sight.ts";
import type { Eye } from "../sim/sight.ts";
import type { Team, World } from "../sim/world.ts";
import { world as painted } from "./paint.ts";

const data = new Uint8Array(GRID * GRID * 4).fill(255);

for (let i = 1; i < data.length; i += 4) {
  data[i] = 0;
}

const texture = new THREE.DataTexture(data, GRID, GRID);

texture.magFilter = THREE.LinearFilter;

texture.minFilter = THREE.LinearFilter;

texture.needsUpdate = true;

painted.uMist.value = texture;

const SCRAP = 5;
const STEP = 0.32;
const HOLD = 0.55;

/** The viewer team's sight, tile by tile. What is drawn cross-fades between looks, never snaps. */
export class Mist {
  readonly seen = new Uint8Array(GRID * GRID).fill(1);
  private readonly lastSeen = new Float64Array(GRID * GRID).fill(-9);
  private readonly soft = new Float32Array(GRID * GRID).fill(1);
  private readonly shown = new Uint8Array(GRID * GRID).fill(1);
  private readonly trod = new Float32Array(GRID * GRID);
  private readonly worn = new Float32Array(GRID * GRID);
  private wornAt = 0;
  private readonly found = new Set<number>();
  private nextAt = 0;
  private stepAt = -9;

  reset() {
    this.found.clear();
    this.nextAt = 0;
    this.stepAt = -9;
    this.lastSeen.fill(-9);
  }

  update(world: World, team: Team | null, now: number, extra: { x: number; y: number } | null) {
    if (now >= this.nextAt || this.nextAt > now + 1) {
      this.nextAt = now + 0.1;
      this.cast(world, team, now, extra);

      for (let i = 0; i < this.seen.length; i += 1) {
        if (this.seen[i] === 1) {
          this.lastSeen[i] = now;
        }
      }
    }

    if (now >= this.stepAt + STEP || this.stepAt > now) {
      const fresh = now > this.stepAt + 2 || this.stepAt > now;
      this.stepAt = now;
      this.advance(world, now, fresh);
    }

    this.wear(now);
    painted.uBlend.value = Math.min(1, (now - this.stepAt) / STEP);
  }

  private wear(now: number) {
    const gone = now - this.wornAt;
    const share = gone < 0 || gone > 1 ? 1 : gone * 5;
    this.wornAt = now;
    let changed = false;

    for (let i = 0; i < this.worn.length; i += 1) {
      const from = this.worn[i] ?? 0;
      const to = this.trod[i] ?? 0;

      if (from !== to) {
        const step = Math.max(-share * 0.5, Math.min(share, to - from));
        this.worn[i] = from + step;
        data[i * 4 + 1] = Math.round((from + step) * 255);
        changed = true;
      }
    }

    if (changed) {
      texture.needsUpdate = true;
    }
  }

  private advance(world: World, now: number, fresh: boolean) {
    this.tidy(now);
    this.tread(world);
    this.soften();

    for (let i = 0; i < this.soft.length; i += 1) {
      const next = Math.round((this.soft[i] ?? 0) * 255);
      data[i * 4] = fresh ? next : (data[i * 4 + 2] ?? 0);
      data[i * 4 + 2] = next;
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
            sum += (this.shown[at(cx, cy)] ?? 0) * (i === 0 ? 2 : 1) * (j === 0 ? 2 : 1);
          }
        }

        this.soft[at(x, y)] = sum / 16;
      }
    }
  }

  private tread(world: World) {
    this.trod.fill(0);

    for (const p of world.pieces.values()) {
      const { size } = PIECES[p.kind];

      if (size < 2 || !this.known(p.id, p.x, p.y, size)) {
        continue;
      }

      for (let y = Math.max(0, p.y - 1); y <= Math.min(GRID - 1, p.y + size); y += 1) {
        for (let x = Math.max(0, p.x - 1); x <= Math.min(GRID - 1, p.x + size); x += 1) {
          const inner = x >= p.x && x < p.x + size && y >= p.y && y < p.y + size;
          const i = at(x, y);
          this.trod[i] = Math.min(1, (this.trod[i] ?? 0) + (inner ? 1 : 0.34));
        }
      }
    }
  }

  private known(id: number, x: number, y: number, size: number) {
    if (this.sees(x, y) || this.sees(x + size - 1, y + size - 1)) {
      this.found.add(id);
    }

    return this.found.has(id);
  }

  private tidy(now: number) {
    const held = Uint8Array.from(this.lastSeen, (t) => (now - t < HOLD ? 1 : 0));
    this.shown.set(held);
    const met = new Uint8Array(GRID * GRID);

    for (let start = 0; start < met.length; start += 1) {
      if (met[start] === 1) {
        continue;
      }

      const lit = held[start] ?? 0;
      const patch = [start];
      met[start] = 1;

      for (const i of patch) {
        const x = i % GRID;

        for (const [step, ok] of [
          [-1, x > 0],
          [1, x < GRID - 1],
          [-GRID, i >= GRID],
          [GRID, i < GRID * (GRID - 1)],
        ] as const) {
          if (ok && met[i + step] === 0 && held[i + step] === lit) {
            met[i + step] = 1;
            patch.push(i + step);
          }
        }
      }

      if (patch.length < SCRAP) {
        for (const i of patch) {
          this.shown[i] = 1 - lit;
        }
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
      eyes.push({ blind: false, keen: true, lift: 0, r: 8, x: extra.x, y: extra.y });
    }

    for (const eye of eyes) {
      this.look(world, eye);
    }
  }

  private look(world: World, eye: Eye) {
    const [x0, x1] = [Math.max(0, Math.floor(eye.x - eye.r)), Math.min(GRID - 1, eye.x + eye.r)];
    const [y0, y1] = [Math.max(0, Math.floor(eye.y - eye.r)), Math.min(GRID - 1, eye.y + eye.r)];

    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        if (
          this.seen[at(x, y)] === 0 &&
          Math.hypot(x + 0.5 - eye.x, y + 0.5 - eye.y) < eye.r &&
          clearLine(world, eye, x + 0.5, y + 0.5)
        ) {
          this.seen[at(x, y)] = 1;
        }
      }
    }
  }
}
