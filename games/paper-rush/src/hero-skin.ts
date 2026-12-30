import type { Group } from "three";
import { BackSide, Bone, Color, ShaderMaterial, SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { accent, stock, heavyArmor } from "./paper-mesh.ts";
import { heroIds, heroes } from "./roster.ts";
import type { Hero } from "./roster.ts";

const originals = new Map<Hero, Group>();
const loader = new GLTFLoader();

const rigs = [
  new URL("rigs/kite.glb", import.meta.url),
  new URL("rigs/rook.glb", import.meta.url),
  new URL("rigs/bloom.glb", import.meta.url),
  new URL("rigs/vex.glb", import.meta.url),
  new URL("rigs/flint.glb", import.meta.url),
  new URL("rigs/pulse.glb", import.meta.url),
  new URL("rigs/wisp.glb", import.meta.url),
  new URL("rigs/volt.glb", import.meta.url),
  new URL("rigs/tide.glb", import.meta.url),
  new URL("rigs/sol.glb", import.meta.url),
] as const;

const load = async (url: URL) => {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Cannot load ${url.pathname}`);
  }

  return await response.arrayBuffer();
};

export const preloadHeroes = async (read = load) => {
  await Promise.all(
    heroIds.map(async (hero) => {
      if (originals.has(hero)) {
        return;
      }

      const bytes = await read(rigs[hero]);
      const { scene } = await loader.parseAsync(bytes, "");
      originals.set(hero, scene);
    }),
  );
};

const vertexShader = `
#include <common>
#include <skinning_pars_vertex>
varying vec3 dye;
varying vec3 viewPoint;
varying vec3 smoothNormal;
varying vec4 pattern;
uniform vec3 team;
uniform vec3 trim;
void main() {
  #include <skinbase_vertex>
  #include <beginnormal_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 eye = modelViewMatrix * vec4(transformed, 1.);
  smoothNormal = normalize(normalMatrix * objectNormal);
  #ifdef OUTLINE
    eye.xyz += smoothNormal * clamp(-eye.z * 0.00125, 0.005, 0.016);
    eye.z -= 0.003;
  #endif
  viewPoint = eye.xyz;
  pattern = vec4(position, color.a);
  dye = color.rgb;
  if (color.b > 3. * color.r && color.b > 0.09) dye = team * color.b;
  if (color.r > 3. * color.b) dye = trim * color.r;
  gl_Position = projectionMatrix * eye;
}`;

const fragmentShader = `
varying vec3 dye;
varying vec3 viewPoint;
varying vec3 smoothNormal;
uniform vec3 team;
uniform vec3 trim;
uniform float brow;
uniform float knee;
uniform float hips;
uniform float cuff;
uniform float tank;
varying vec4 pattern;

const vec3 ivory = vec3(1.,0.962,0.852);
const vec3 midnight = vec3(0.011,0.018,0.068);

vec3 panels(vec3 base) {
  float x = abs(pattern.x);
  float y = pattern.y;
  float z = pattern.z;
  float mask = pattern.a;

  if (y > brow - 0.127 && y < brow + 0.11 && x < 0.143 && z < -0.028) {
    float crest = y - brow - 0.42*x;
    float glass = step(-0.109 - 0.42*x, crest) * step(crest, 0.019);
    vec3 helm = mix(ivory, midnight, glass);
    if (abs(crest-0.041) < 0.008) helm = team;
    float lens = abs(crest + 0.022) + abs(x-0.068)*0.46;
    if (lens < 0.023) return trim * 2.8;
    if (lens < 0.028) return trim * 0.65;
    return helm * mask;
  }
  if (y < hips - 0.074) {
    float boot = y + 0.21*z;
    float pad = y - knee + 0.29*abs(x-0.19);
    if (boot < 0.041) return midnight;
    if (boot < 0.171) return (boot < 0.069 || boot > 0.143 ? team : ivory) * mask;
    if (abs(pad)<0.126) {
      if (abs(pad)>0.106) return midnight;
      if (abs(pad-0.036)<0.01) return ivory;
      return team * mask;
    }
    float hip = y - hips + 0.43*(x-0.12);
    if (abs(hip+0.141)<0.051) return (abs(hip+0.13)<0.007 ? ivory : team)*mask;
    if (abs(hip+0.232)<0.014) return midnight;
  }
  if (y > hips - 0.065 && y < hips + 0.078 && z < 0.173) {
    return (abs(y-hips) < 0.035 && x<0.054 ? team : midnight)*mask;
  }
  if (y>1.175 && y<1.59 && z<0.15) {
    float sleeve = x + 0.35*(y-1.41);
    if (sleeve > cuff-0.245) {
      float band = sleeve - cuff;
      if (band> -0.02) return midnight * mask;
      if (band> -0.103) return (abs(band+0.082)<0.008 ? trim : team)*mask;
      return (band< -0.216 ? midnight : ivory)*mask;
    }
    if (x > 0.21 + 0.055*tank) {
      float seam = y + 0.61*(x-0.31) - 0.044*tank;
      if (seam > 1.461) return (abs(seam-1.51)<0.011 ? team : ivory)*mask;
      if (seam > 1.316) return (abs(seam-1.415)<0.012 ? trim : team)*mask;
    }
    if (x < 0.204 && y > 1.207) {
      float vest = y - 0.58*x;
      if (vest < 1.307) return team * mask;
      if (vest < 1.46) return (abs(vest-1.38)<0.017 ? team : ivory)*mask;
      if (vest < 1.518) return team * mask;
    }
  }
  return base;
}

void main() {
  vec3 ink = vec3(0.006,0.011,0.049);
  #ifdef OUTLINE
    gl_FragColor = vec4(ink, 1.);
  #else
    vec3 normal = normalize(cross(dFdx(viewPoint), dFdy(viewPoint)));
    vec3 sun = normalize(mat3(viewMatrix) * vec3(-0.45,0.86,0.37));
    float lit = dot(normalize(normal + 0.65 * smoothNormal), sun);
    float band = smoothstep(-0.14,-0.09,lit);
    vec3 tone = mix(vec3(0.48,0.52,0.70),vec3(0.93,0.94,0.99),band);
    float edge = dot(normalize(smoothNormal),-normalize(viewPoint));
    vec2 dotGrid = mat2(0.866, 0.5, -0.5, 0.866) * gl_FragCoord.xy / 4.;
    float stipple = 1. - smoothstep(0.1, 0.24, length(fract(dotGrid)-0.5));
    vec3 pigment = panels(dye) * tone * (1.06 + 0.24 * lit);
    pigment *= 1. - 0.34 * stipple * (1. - band) * smoothstep(-6.,-2.,viewPoint.z);
    pigment += vec3(0.055,0.067,0.11) * (1. - smoothstep(0.07,0.48,edge)) * step(0., lit);
    gl_FragColor = vec4(mix(ink, pigment, smoothstep(-0.06,0.125,edge)), 1.);
  #endif
  #include <colorspace_fragment>
}`;

const ink = new ShaderMaterial({
  defines: { OUTLINE: 1 },
  fragmentShader,
  side: BackSide,
  vertexColors: true,
  vertexShader,
});

const pigments = new Map<string, ShaderMaterial>();

const paper = (hero: Hero, team: number, joint: (name: string) => Bone) => {
  const key = `${hero}-${team}`;
  const cached = pigments.get(key);

  if (cached) {
    return cached;
  }

  const trim = [0x5c_e4_ff, 0xff_c5_3b, 0x1b_f8_a7][hero] ?? accent(hero);

  const material = new ShaderMaterial({
    fragmentShader,
    uniforms: {
      team: { value: new Color(team === 0 ? stock.blue : stock.red) },
      brow: { value: [1.68, 1.74, 1.66, 1.704, 1.7, 1.7, 1.7, 1.68, 1.69, 1.707][hero] },
      knee: { value: joint("LeftLeg").getWorldPosition(new Vector3()).y },
      hips: { value: joint("Hips").position.y },
      cuff: { value: Math.abs(joint("LeftHand").getWorldPosition(new Vector3()).x) },
      tank: { value: heavyArmor(hero) ? 1 : 0 },
      trim: { value: new Color(trim) },
    },
    vertexColors: true,
    vertexShader,
  });

  pigments.set(key, material);

  return material;
};

export const skin = (hero: Hero, team: number) => {
  const source = originals.get(hero);

  if (!source) {
    throw new Error(`Missing rig for ${heroes[hero].name}`);
  }

  const body = clone(source);
  const mesh = body.getObjectByName(heroes[hero].name.toLowerCase());

  if (!(mesh instanceof SkinnedMesh)) {
    throw new TypeError("Missing skinned character");
  }

  const outline = new SkinnedMesh(mesh.geometry, ink);
  outline.bind(mesh.skeleton, mesh.bindMatrix);
  body.add(outline);

  const joint = (name: string) => {
    const bone = body.getObjectByName(name);

    if (!(bone instanceof Bone)) {
      throw new TypeError(`Missing joint ${name}`);
    }

    return bone;
  };

  mesh.material = paper(hero, team, joint);

  return { body, joint };
};
