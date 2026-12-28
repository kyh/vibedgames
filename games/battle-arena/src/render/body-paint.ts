import * as THREE from "three";
import { clayTextures } from "./forest/clay.ts";
import { isMesh } from "./mesh.ts";

const CLOTH = /_(?<kind>cape|hat|mask)$/iu;

interface Cloth {
  /** The garment's foot and height in its own space. */
  low: number;
  tall: number;
  /** Where its trim runs, as shares of that height. */
  trim: readonly [from: number, to: number];
}

const TRIMS = new Map<string, Cloth["trim"]>([
  ["cape", [0.035, 0.1]],
  ["hat", [0.2, 0.31]],
  ["mask", [0, 0]],
]);

const UNIFORMS = "uniform vec4 uFlash;\nuniform vec3 uCloth;";

const FLASH_GLSL = "outgoingLight = mix(outgoingLight, uFlash.rgb, uFlash.a);";

const CLOTH_VARY = "varying vec3 vSewn;";

const CLOTH_UNIFORMS = `uniform sampler2D uWeave; uniform vec4 uCut; ${CLOTH_VARY}`;

const CLOTH_GLSL = `
  float up = clamp((vSewn.y - uCut.x) / uCut.y, 0.0, 1.0);
  vec3 weave = texture2D(uWeave, vec2(atan(vSewn.x, vSewn.z) * 0.32, vSewn.y * 0.9)).rgb;
  float worn = 0.45 + 1.1 * dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
  vec3 dyed = uCloth * worn * mix(0.52, 1.12, smoothstep(0.0, 0.85, up)) * (0.72 + 0.42 * weave.b);
  dyed = mix(dyed, dyed * dyed * 1.15, 0.35);
  float trim = step(uCut.z, up) * step(up, uCut.w);
  float seam = smoothstep(0.012, 0.0, min(abs(up - uCut.z), abs(up - uCut.w))) * step(0.001, uCut.w);
  vec3 braid = vec3(0.98, 0.78, 0.36) * (0.7 + 0.45 * weave.b);
  diffuseColor.rgb = mix(mix(dyed, braid, trim), uCloth * 0.22, seam);`;

/** Find a hero's cape, hat and hood: the cloth that wears the player's colour. */
export const clothOf = (root: THREE.Object3D) => {
  const cloth = new Map<THREE.Material, Cloth>();

  root.traverse((o) => {
    const kind = CLOTH.exec(o.name)?.groups?.kind?.toLowerCase();

    if (kind === undefined || !isMesh(o) || Array.isArray(o.material)) {
      return;
    }

    o.geometry.computeBoundingBox();
    const box = o.geometry.boundingBox ?? new THREE.Box3();
    const tall = Math.max(0.01, box.max.y - box.min.y);
    cloth.set(o.material, { low: box.min.y, tall, trim: TRIMS.get(kind) ?? [0, 0] });
  });

  return cloth;
};

interface Paint {
  /** Materials that wear the player's colour. */
  cloth?: ReadonlyMap<THREE.Material, Cloth>;
  color?: number;
}

/** Let a whole body flash one flat colour, and dye its cloth: brushed, darker
 *  toward the hem and edged with gold braid. */
export const paintBody = (
  materials: THREE.Material[],
  { cloth = new Map(), color = 0xff_ff_ff }: Paint = {},
) => {
  const uFlash = { value: new THREE.Vector4(1, 1, 1, 0) };
  const uCloth = { value: new THREE.Color(color) };

  for (const mat of materials) {
    const cut = cloth.get(mat);

    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uCloth, uFlash });

      if (cut) {
        Object.assign(shader.uniforms, {
          uCut: { value: new THREE.Vector4(cut.low, cut.tall, ...cut.trim) },
          uWeave: { value: clayTextures().stroke },
        });
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", `#include <common>\n${CLOTH_VARY}`)
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSewn = position;");
      }

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>\n${UNIFORMS}\n${cut ? CLOTH_UNIFORMS : ""}`,
        )
        .replace("#include <map_fragment>", `#include <map_fragment>\n${cut ? CLOTH_GLSL : ""}`)
        .replace("#include <opaque_fragment>", `${FLASH_GLSL}\n#include <opaque_fragment>`);
    };

    mat.customProgramCacheKey = () => `ba-body${cut ? "-cloth" : ""}`;
    mat.needsUpdate = true;
  }

  return {
    flash(tone: THREE.Color, amount: number) {
      uFlash.value.set(tone.r, tone.g, tone.b, amount);
    },
  };
};

export type BodyPaint = ReturnType<typeof paintBody>;
