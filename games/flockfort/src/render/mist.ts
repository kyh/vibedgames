import * as THREE from "three";

import { GRID } from "../shared/constants.ts";
import { PEN, TILE, at } from "../sim/map.ts";
import { eyesOf } from "../sim/sight.ts";
import type { Team, World } from "../sim/world.ts";

const data = new Uint8Array(GRID * GRID).fill(255);
const texture = new THREE.DataTexture(data, GRID, GRID, THREE.RedFormat);

texture.magFilter = THREE.LinearFilter;

texture.minFilter = THREE.LinearFilter;

texture.needsUpdate = true;

const GLOWS = 12;

const uniforms = {
  uGlow: { value: Array.from({ length: GLOWS }, () => new THREE.Vector3()) },
  uMist: { value: texture },
  uMistTint: { value: new THREE.Color("#5d79a8") },
  uNight: { value: 0 },
};

export type Swap = "scarf" | "jumper" | "none";

const MASKS: Record<Swap, string> = {
  jumper: "smoothstep(0.06, 0.2, min(diffuseColor.r, diffuseColor.g) - diffuseColor.b * 1.7)",
  none: "0.0",
  scarf: "smoothstep(0.03, 0.14, diffuseColor.r - max(diffuseColor.g, diffuseColor.b) * 2.1)",
};

const FOOT = `
  #ifdef USE_INSTANCING
    vFoot = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xz;
  #endif`;

const FUR = `
  float plum = (1.0 - cloth) * (1.0 - smoothstep(0.05, 0.2, weave));
  float ink = smoothstep(0.012, 0.03, diffuseColor.b);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.13, 0.45) * (0.8 + weave * 4.0), plum * ink);`;

/** Night falls over every veiled material, warm round the lights given (x, y, reach). */
export const setNightfall = (night: number, lights: { x: number; y: number; r: number }[]) => {
  uniforms.uNight.value = night;

  for (const [i, glow] of uniforms.uGlow.value.entries()) {
    const light = lights[i];
    glow.set(light?.x ?? 0, light?.y ?? 0, light?.r ?? 0);
  }
};

/**
 * Dim a material where the viewer's team can't see, cool it at night, and paint its team-colour
 * cloth. A `whole` one takes the fog of the tile it stands on, so a tree is all in or all out.
 */
export const veil = <T extends THREE.Material>(
  material: T,
  swap: Swap = "none",
  color = "#ffffff",
  whole = false,
) => {
  const coat = { value: new THREE.Color(color) };

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uCoat: coat });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vAt;\nvarying vec2 vFoot;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vec4 mistAt = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mistAt = instanceMatrix * mistAt;
        #endif
        vAt = (modelMatrix * mistAt).xyz;
        vFoot = vAt.xz;
        ${whole ? FOOT : ""}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vAt;
        varying vec2 vFoot;
        uniform sampler2D uMist;
        uniform vec3 uMistTint;
        uniform float uNight;
        uniform vec3 uGlow[${GLOWS}];
        uniform vec3 uCoat;`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        float cloth = ${MASKS[swap]};
        float weave = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
        diffuseColor.rgb = mix(diffuseColor.rgb, uCoat * (0.55 + weave), cloth);
        ${swap === "jumper" ? FUR : ""}`,
      )
      .replace(
        "#include <opaque_fragment>",
        `vec2 field = vFoot / ${GRID}.0;
        vec2 beyond = max(abs(field - 0.5) - 0.5, 0.0) * ${GRID}.0;
        float seen = smoothstep(0.1, 0.9, texture2D(uMist, field).r);
        seen = mix(seen, 0.62, smoothstep(0.0, 2.0, max(beyond.x, beyond.y)));
        float grey = dot(outgoingLight, vec3(0.3, 0.6, 0.1));
        float warm = 0.0;
        for (int i = 0; i < ${GLOWS}; i++) {
          vec3 g = uGlow[i];
          if (g.z > 0.0) warm += pow(max(0.0, 1.0 - distance(vAt.xz, g.xy) / g.z), 1.6);
        }
        warm = min(warm, 1.0) * uNight;
        vec3 moon = mix(outgoingLight, vec3(grey), 0.35) * vec3(0.5, 0.68, 1.12);
        outgoingLight = mix(outgoingLight, moon, uNight);
        outgoingLight = mix(outgoingLight, outgoingLight * vec3(2.7, 1.85, 0.95), warm);
        outgoingLight = mix(mix(outgoingLight, vec3(grey), 0.45) * uMistTint, outgoingLight, seen);
        #include <opaque_fragment>`,
      );
  };

  material.customProgramCacheKey = () => `veil-${swap}-${whole}`;

  return material;
};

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
