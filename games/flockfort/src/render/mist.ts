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

const uniforms = {
  uEye: { value: new THREE.Vector3(0, 99, 0) },
  uHero: { value: new THREE.Vector3(0, -99, 0) },
  uMist: { value: texture },
  uMistTint: { value: new THREE.Color("#5d79a8") },
};

export type Swap = "scarf" | "jumper" | "none";

const MASKS: Record<Swap, string> = {
  jumper: "smoothstep(0.06, 0.2, min(diffuseColor.r, diffuseColor.g) - diffuseColor.b * 1.7)",
  none: "0.0",
  scarf: "smoothstep(0.03, 0.14, diffuseColor.r - max(diffuseColor.g, diffuseColor.b) * 2.1)",
};

const FUR = `
  float plum = (1.0 - cloth) * (1.0 - smoothstep(0.02, 0.16, weave));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 2.4 + vec3(0.075, 0.03, 0.1), plum);`;

/** Tell the tall things who to thin out for: the viewer's body, seen from the camera. */
export const lookPast = (eye: THREE.Vector3, x: number, y: number) => {
  uniforms.uEye.value.copy(eye);
  uniforms.uHero.value.set(x, 1, y);
};

const THIN = `
  vec3 sightline = uEye - uHero;
  float along = dot(vAt - uHero, sightline) / dot(sightline, sightline);
  float off = distance(vAt, uHero + sightline * along);
  float gap = fract(dot(floor(gl_FragCoord.xy), vec2(0.5, 0.25)) + 0.125);
  if (along * length(sightline) > 1.6 && gap > smoothstep(0.9, 2.1, off) * 1.1) discard;`;

/**
 * Dim a material where the viewer's team can't see, and paint its team-colour cloth. A `tall` one
 * also thins out where it would hide the viewer's own body.
 */
export const veil = <T extends THREE.Material>(
  material: T,
  swap: Swap = "none",
  color = "#ffffff",
  tall = false,
) => {
  const coat = { value: new THREE.Color(color) };

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uCoat: coat });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vAt;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vec4 mistAt = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mistAt = instanceMatrix * mistAt;
        #endif
        vAt = (modelMatrix * mistAt).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vAt;
        uniform sampler2D uMist;
        uniform vec3 uMistTint;
        uniform vec3 uEye;
        uniform vec3 uHero;
        uniform vec3 uCoat;`,
      )
      .replace("#include <clipping_planes_fragment>", tall ? THIN : "")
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
        `vec2 field = vAt.xz / ${GRID}.0;
        vec2 beyond = max(abs(field - 0.5) - 0.5, 0.0) * ${GRID}.0;
        float seen = smoothstep(0.1, 0.9, texture2D(uMist, field).r);
        seen = mix(seen, 0.62, smoothstep(0.0, 2.0, max(beyond.x, beyond.y)));
        float grey = dot(outgoingLight, vec3(0.3, 0.6, 0.1));
        outgoingLight = mix(mix(outgoingLight, vec3(grey), 0.45) * uMistTint, outgoingLight, seen);
        #include <opaque_fragment>`,
      );
  };

  material.customProgramCacheKey = () => `veil-${swap}-${tall}`;

  return material;
};

const RAYS = 220;

/** The viewer team's sight, tile by tile, eased so the edge drifts and never flickers. */
export class Mist {
  readonly seen = new Uint8Array(GRID * GRID).fill(1);
  private readonly level = new Float32Array(GRID * GRID).fill(1);
  private nextAt = 0;

  reset() {
    this.nextAt = 0;
  }

  update(world: World, team: Team | null, now: number, dt: number) {
    if (now >= this.nextAt || this.nextAt > now + 1) {
      this.nextAt = now + 0.1;
      this.cast(world, team, now);
    }

    const k = Math.min(1, dt * 7);

    for (let i = 0; i < data.length; i += 1) {
      const from = this.level[i] ?? 0;
      const next = from + ((this.seen[i] ?? 0) - from) * k;
      this.level[i] = next;
      data[i] = Math.round(next * 255);
    }

    texture.needsUpdate = true;
  }

  sees(x: number, y: number) {
    return (this.seen[at(Math.floor(x), Math.floor(y))] ?? 0) > 0;
  }

  private cast(world: World, team: Team | null, now: number) {
    if (team === null) {
      this.seen.fill(1);

      return;
    }

    this.seen.fill(0);

    for (let row = PEN.y0; row < PEN.y1; row += 1) {
      this.seen.fill(1, at(PEN.x0, row), at(PEN.x1, row));
    }

    for (const eye of eyesOf(world, team, now)) {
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
      const tile = world.field.tiles[at(x, y)];

      if (i > 1 && (tile === TILE.tree || tile === TILE.rock)) {
        return;
      }
    }
  }
}
