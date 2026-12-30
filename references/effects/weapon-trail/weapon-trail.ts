import * as THREE from "three";

export interface WeaponTrailOptions {
  color?: THREE.ColorRepresentation;
  /** Seconds a point of the trail lasts. Default 0.16; past 0.25 it reads as a ribbon, not a cut. */
  life?: number;
}

interface Sample {
  base: THREE.Vector3;
  born: number;
  /** 0 where the swing began, 1 a few samples in. */
  grown: number;
  /** From the hand to the point. */
  reach: THREE.Vector3;
}

const SAMPLES = 32;
const STEPS = 8;
const ROWS = SAMPLES * STEPS;

const VERTEX = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 fade;
varying vec3 along;
void main(){
  along=fade;
  gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
  #include <logdepthbuf_vertex>
}`;

const FRAGMENT = /* glsl */ `
#include <logdepthbuf_pars_fragment>
uniform vec3 tint;
varying vec3 along;
float hash(vec2 q){return fract(sin(dot(q,vec2(41.3,289.1)))*43758.5);}
float grain(vec2 q){
  vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void main(){
  #include <logdepthbuf_fragment>
  float age=along.x,blade=along.y;
  float torn=grain(vec2(blade*13.,age*2.4));
  float body=smoothstep(age*.95,age*.95+.22,blade*(.72+.42*torn));
  float edge=smoothstep(.86,.97,blade)*(1.-age);
  float opacity=clamp(body*pow(1.-age,1.3)*.85*smoothstep(.05,.62,blade)+edge,0.,1.)*smoothstep(0.,1.,along.z);
  vec3 col=mix(tint*1.1,vec3(1.6),max(edge*.9,smoothstep(.8,1.,blade)*pow(1.-age,5.)));
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor=vec4(gl_FragColor.rgb*opacity,opacity*.85);
}`;

/**
 * The sheet of light a blade leaves. Feed it the blade's two ends in world
 * space every frame of the swing's active part; stop feeding it and it runs out.
 */
export const createWeaponTrail = (options: WeaponTrailOptions = {}) => {
  const life = options.life ?? 0.16;
  const positions = new THREE.BufferAttribute(new Float32Array(ROWS * 6), 3);
  const fades = new THREE.BufferAttribute(new Float32Array(ROWS * 6), 3);
  positions.setUsage(THREE.DynamicDrawUsage);
  fades.setUsage(THREE.DynamicDrawUsage);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", positions);
  geometry.setAttribute("fade", fades);
  geometry.setIndex(
    Array.from({ length: ROWS - 1 }, (_, row) => row * 2).flatMap((a) => [
      a,
      a + 1,
      a + 2,
      a + 1,
      a + 3,
      a + 2,
    ]),
  );
  geometry.setDrawRange(0, 0);

  const tint = new THREE.Color(options.color ?? "#2f9bff");

  const material = new THREE.ShaderMaterial({
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrc: THREE.OneFactor,
    blending: THREE.CustomBlending,
    depthWrite: false,
    forceSinglePass: true,
    fragmentShader: FRAGMENT,
    side: THREE.DoubleSide,
    transparent: true,
    uniforms: { tint: { value: tint } },
    vertexShader: VERTEX,
  });

  const object = new THREE.Mesh(geometry, material);
  object.frustumCulled = false;
  object.raycast = () => {};

  object.visible = false;

  const samples: Sample[] = Array.from({ length: SAMPLES }, () => ({
    base: new THREE.Vector3(),
    born: -1,
    grown: 0,
    reach: new THREE.Vector3(),
  }));

  let live = 0;
  let clock = 0;
  let began = 0;
  const base = new THREE.Vector3();
  const tip = new THREE.Vector3();

  const curve = (key: "base" | "reach", at: number, u: number, into: THREE.Vector3) => {
    const p1 = samples[at];
    const p2 = samples[Math.min(live - 1, at + 1)];
    const p0 = samples[Math.max(0, at - 1)];
    const p3 = samples[Math.min(live - 1, at + 2)];

    if (!(p0 && p1 && p2 && p3)) {
      return;
    }

    const u2 = u * u;
    const u3 = u2 * u;
    into
      .set(0, 0, 0)
      .addScaledVector(p1[key], 2 * u3 - 3 * u2 + 1)
      .addScaledVector(p2[key], 3 * u2 - 2 * u3);

    const step = p2.born - p1.born;
    const leave = ((u3 - 2 * u2 + u) * step) / (p2.born - p0.born);
    const arrive = ((u3 - u2) * step) / (p3.born - p1.born);
    into
      .addScaledVector(p2[key], leave)
      .addScaledVector(p0[key], -leave)
      .addScaledVector(p3[key], arrive)
      .addScaledVector(p1[key], -arrive);
  };

  const write = () => {
    let row = 0;

    for (let at = 0; at < live - 1; at += 1) {
      const from = samples[at]?.born ?? 0;
      const to = samples[at + 1]?.born ?? 0;
      const near = samples[at]?.grown ?? 0;
      const far = samples[at + 1]?.grown ?? 0;

      for (let step = 0; step < STEPS; step += 1) {
        const u = step / STEPS;
        const age = Math.min(1, (clock - (from + (to - from) * u)) / life);
        const grown = near + (far - near) * u;
        curve("base", at, u, base);
        curve("reach", at, u, tip);
        const long = samples[at]?.reach.length() ?? 0;
        const next = samples[at + 1]?.reach.length() ?? 0;
        tip.setLength(long + (next - long) * u).add(base);
        positions.setXYZ(row * 2, base.x, base.y, base.z);
        positions.setXYZ(row * 2 + 1, tip.x, tip.y, tip.z);
        fades.setXYZ(row * 2, age, 0, grown);
        fades.setXYZ(row * 2 + 1, age, 1, grown);
        row += 1;
      }
    }

    geometry.setDrawRange(0, Math.max(0, row - 1) * 6);
    positions.needsUpdate = true;
    fades.needsUpdate = true;
    object.visible = row > 1;
  };

  const stop = () => {
    live = 0;
    object.visible = false;
  };

  return {
    dispose: () => {
      object.removeFromParent();
      geometry.dispose();
      material.dispose();
    },

    /** The blade's two ends this frame, in world space: `from` near the hand, `to` at the point. */
    feed: (from: THREE.Vector3, to: THREE.Vector3) => {
      const [newest] = samples;

      if (live > 0 && newest?.born === clock) {
        newest.base.copy(from);
        newest.reach.subVectors(to, from);

        return;
      }

      const recycled = samples.pop();

      if (!recycled) {
        return;
      }

      recycled.base.copy(from);
      recycled.reach.subVectors(to, from);
      recycled.born = clock;
      recycled.grown = Math.min(1, (live > 0 ? (clock - began) / life : 0) * 2.5);
      began = live > 0 ? began : clock;
      samples.unshift(recycled);
      live = Math.min(SAMPLES, live + 1);
    },

    /** Add this to the scene itself, not to the character: its points are in world space. */
    object,

    /** Clears it at once. Call it before a new swing, or the new trail joins the old one. */
    stop,

    /** Advances it, in seconds. Call it after `feed`. */
    update: (delta: number) => {
      while (live > 0 && clock - (samples[live - 1]?.born ?? 0) > life) {
        live -= 1;
      }

      if (live > 1) {
        write();
      } else {
        object.visible = false;
      }

      clock += delta;
    },
  };
};
