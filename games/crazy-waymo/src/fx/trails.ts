import * as THREE from "three";

import { REINHARD_GLSL } from "./reinhard.ts";
import { SKID_LIFT } from "./skids.ts";
import { TIER_COLORS } from "./tier.ts";

const SAMPLES = 44;
const RIBBONS = 2;
const LIFE = 0.5;
const HALF_W = 0.26;
const LIFT = SKID_LIFT + 0.04;
const MIN_STEP = 0.45;
const MAX_STEP = 4;
const TIER_INTENSITY = 1.2;
const SLIDE_INTENSITY = 0.85;

interface Sample {
  x: number;
  z: number;
  y: number;
  px: number;
  pz: number;
  sideRise: number;
  age: number;
  r: number;
  g: number;
  b: number;
  a: number;
  startsStroke: boolean;
}

export class DriftTrails {
  readonly mesh: THREE.Mesh;
  private readonly heightAt: (x: number, z: number) => number;
  private readonly samples: Sample[][] = [];
  private readonly heads: { x: number; z: number; connected: boolean }[] = [];
  private positions: Float32Array;
  private colors: Float32Array;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly colAttr: THREE.BufferAttribute;
  private readonly tmp = new THREE.Color();

  constructor(heightAt: (x: number, z: number) => number) {
    this.heightAt = heightAt;

    for (let r = 0; r < RIBBONS; r += 1) {
      this.samples.push([]);
      this.heads.push({ connected: false, x: 0, z: 0 });
    }

    const maxVerts = RIBBONS * SAMPLES * 2;
    const maxTris = RIBBONS * (SAMPLES - 1) * 2;
    this.positions = new Float32Array(maxVerts * 3);
    this.colors = new Float32Array(maxVerts * 4);
    const index = new Uint16Array(maxTris * 3);
    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.colAttr = new THREE.BufferAttribute(this.colors, 4);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colAttr.setUsage(THREE.DynamicDrawUsage);

    const side = Float32Array.from({ length: maxVerts }, (_, i) => (i % 2 === 0 ? -1 : 1));
    geo.setAttribute("aSide", new THREE.BufferAttribute(side, 1));
    geo.setAttribute("position", this.posAttr);
    geo.setAttribute("color", this.colAttr);
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    this.indexArray = index;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

    const mat = new THREE.MeshBasicMaterial({
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      forceSinglePass: true,
      side: THREE.DoubleSide,
      transparent: true,
      vertexColors: true,
    });

    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nattribute float aSide;\nvarying float vSide;",
        )
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSide = aSide;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying float vSide;\n${REINHARD_GLSL}`)
        .replace(
          "#include <opaque_fragment>",
          `// Hot spine, softer shoulders. Fade out the narrow core at distance
// instead of turning it into a one-pixel crawling line.
float widthPx = fwidth(vSide);
float offset = abs(vSide);
float spine = (1.0 - smoothstep(0.03,0.3,offset)) * (1.0 - smoothstep(0.16,0.6,widthPx));
float edge = 1.0 - smoothstep(0.45,1.0,offset);
diffuseColor.a *= edge * (0.54 + 0.46*spine);
float peak = max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
outgoingLight = reinhardClip(mix(outgoingLight, vec3(peak), 0.39*spine) * (1.0 + 0.45*spine));
#include <opaque_fragment>`,
        );
    };

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 2;
  }

  private indexArray: Uint16Array;

  /** Release the contact patch without erasing the previous stroke's fade. */
  break() {
    for (const head of this.heads) {
      head.connected = false;
    }
  }

  emit(ribbon: number, x: number, z: number, heading: number, kind: 0 | 1 | 2, strength: number) {
    const list = this.samples[ribbon];
    const head = this.heads[ribbon];

    if (!list || !head) {
      return;
    }

    const step = Math.hypot(x - head.x, z - head.z);
    const connected = head.connected && list.length > 0 && step <= MAX_STEP;

    if (connected && step < MIN_STEP) {
      return;
    }

    let px: number;
    let pz: number;

    if (connected && step > 1e-4) {
      px = (z - head.z) / step;
      pz = -(x - head.x) / step;
    } else {
      px = Math.cos(heading);
      pz = -Math.sin(heading);
    }

    head.x = x;
    head.z = z;
    head.connected = true;

    if (kind === 2) {
      this.tmp.set(TIER_COLORS[1]).multiplyScalar(TIER_INTENSITY);
    } else if (kind === 1) {
      this.tmp.set(TIER_COLORS[0]).multiplyScalar(TIER_INTENSITY);
    } else {
      this.tmp.setRGB(0.8, 0.88, 1).multiplyScalar(SLIDE_INTENSITY);
    }

    const sample: Sample = {
      a: (kind === 0 ? 0.45 : 0.75) * strength,
      age: 0,
      b: this.tmp.b,
      g: this.tmp.g,
      px,
      pz,
      r: this.tmp.r,
      sideRise:
        (this.heightAt(x + px * HALF_W, z + pz * HALF_W) -
          this.heightAt(x - px * HALF_W, z - pz * HALF_W)) /
        2,
      startsStroke: !connected,
      x,
      y: this.heightAt(x, z) + LIFT,
      z,
    };

    list.push(sample);

    if (list.length > SAMPLES) {
      list.shift();
    }
  }

  update(dt: number) {
    let vi = 0;
    let ii = 0;

    for (const list of this.samples) {
      while (list.length > 0) {
        const [first] = list;

        if (first && first.age > LIFE) {
          list.shift();
        } else {
          break;
        }
      }

      const start = vi / 3 / 2;

      for (let i = 0; i < list.length; i += 1) {
        const s = list[i];

        if (!s) {
          continue;
        }

        s.age += dt;

        const fade = Math.max(0, 1 - s.age / LIFE);
        const w = HALF_W * (0.4 + 0.6 * fade);
        const vx = s.x + s.px * w;
        const vz = s.z + s.pz * w;
        const wx = s.x - s.px * w;
        const wz = s.z - s.pz * w;
        this.positions[vi] = vx;
        this.positions[vi + 1] = s.y + s.sideRise * (w / HALF_W);
        this.positions[vi + 2] = vz;
        this.positions[vi + 3] = wx;
        this.positions[vi + 4] = s.y - s.sideRise * (w / HALF_W);
        this.positions[vi + 5] = wz;
        const ci = (vi / 3) * 4;
        const a = s.a * fade * fade;

        for (const off of [0, 4]) {
          this.colors[ci + off] = s.r;
          this.colors[ci + off + 1] = s.g;
          this.colors[ci + off + 2] = s.b;
          this.colors[ci + off + 3] = a;
        }

        vi += 6;

        if (i > 0 && !s.startsStroke) {
          const p = start + (i - 1);
          const c = start + i;
          this.indexArray[ii] = p * 2;
          ii += 1;
          this.indexArray[ii] = c * 2;
          ii += 1;
          this.indexArray[ii] = p * 2 + 1;
          ii += 1;
          this.indexArray[ii] = c * 2;
          ii += 1;
          this.indexArray[ii] = c * 2 + 1;
          ii += 1;
          this.indexArray[ii] = p * 2 + 1;
          ii += 1;
        }
      }
    }

    const geo = this.mesh.geometry;
    geo.setDrawRange(0, ii);
    this.mesh.visible = ii > 0;

    if (this.mesh.visible) {
      this.posAttr.clearUpdateRanges();
      this.posAttr.addUpdateRange(0, vi);
      this.posAttr.needsUpdate = true;
      this.colAttr.clearUpdateRanges();
      this.colAttr.addUpdateRange(0, (vi / 3) * 4);
      this.colAttr.needsUpdate = true;
      const idx = geo.getIndex();

      if (idx) {
        idx.clearUpdateRanges();
        idx.addUpdateRange(0, ii);
        idx.needsUpdate = true;
      }
    }
  }
}
