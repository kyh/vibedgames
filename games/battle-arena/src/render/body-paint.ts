import * as THREE from "three";
import { HERO_AT, HERO_SHOWN, fadeGlsl } from "./forest/clay.ts";
import { isMesh } from "./mesh.ts";

const CLOTH = /_(?:cape|hat|mask)$/iu;

const UNIFORMS =
  "uniform vec4 uFlash;\nuniform vec3 uCloth;\nuniform vec3 uHero;\nuniform float uHeroShown;";

const FLASH_GLSL = "outgoingLight = mix(outgoingLight, uFlash.rgb, uFlash.a);";

const CLOTH_GLSL =
  "diffuseColor.rgb = uCloth * (0.45 + 1.1 * dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)));";

const FADE_GLSL = fadeGlsl("transpose(mat3(viewMatrix)) * -vViewPosition", "0.7");

/** Dress a hero's cape, hat or hood in the player's colour, so two players on
 *  one hero stay apart. Returns the materials that wear it. */
export const clothOf = (root: THREE.Object3D) => {
  const cloth = new Set<THREE.Material>();

  root.traverse((o) => {
    if (isMesh(o) && CLOTH.test(o.name) && !Array.isArray(o.material)) {
      cloth.add(o.material);
    }
  });

  return cloth;
};

interface Paint {
  /** Materials that wear the player's colour. */
  cloth?: ReadonlySet<THREE.Material>;
  color?: number;
  /** Dither out of the way when between the camera and the hero. */
  fades?: boolean;
}

/** Let a whole body flash one flat colour, and paint its cloth. */
export const paintBody = (
  materials: THREE.Material[],
  { cloth = new Set(), color = 0xff_ff_ff, fades = false }: Paint = {},
) => {
  const uFlash = { value: new THREE.Vector4(1, 1, 1, 0) };
  const uCloth = { value: new THREE.Color(color) };

  for (const mat of materials) {
    const dressed = cloth.has(mat);

    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        uCloth,
        uFlash,
        uHero: HERO_AT,
        uHeroShown: HERO_SHOWN,
      });
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${UNIFORMS}`)
        .replace(
          "#include <clipping_planes_fragment>",
          `#include <clipping_planes_fragment>\n${fades ? FADE_GLSL : ""}`,
        )
        .replace("#include <map_fragment>", `#include <map_fragment>\n${dressed ? CLOTH_GLSL : ""}`)
        .replace("#include <opaque_fragment>", `${FLASH_GLSL}\n#include <opaque_fragment>`);
    };

    mat.customProgramCacheKey = () => `ba-body${dressed ? "-cloth" : ""}${fades ? "-fade" : ""}`;
    mat.needsUpdate = true;
  }

  return {
    flash(tone: THREE.Color, amount: number) {
      uFlash.value.set(tone.r, tone.g, tone.b, amount);
    },
  };
};

export type BodyPaint = ReturnType<typeof paintBody>;
