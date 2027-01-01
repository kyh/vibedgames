# `webgpu-frame.ts`

The realistic frame for `WebGPURenderer`: a sky that lights the scene, contact shadows, light that bounces off walls, haze that thins with height, sunbeams, steady edges, glow, ACES and one grade. For `WebGLRenderer` use [`realism.md`](realism.md).

**Which one?** WebGL runs everywhere and has more ready effects. Take WebGPU when the game lives by bounced light or by simulating a lot on the graphics card, and test on the weakest device you promise. Choose before the first material: they don't share shader code, `ShaderMaterial` and `onBeforeCompile` don't work here, and custom shaders are written in TSL.

| Tier     | Has                                        | For                  |
| -------- | ------------------------------------------ | -------------------- |
| `low`    | sky, haze, steady edges, glow, tone, grade | phones, old laptops  |
| `medium` | and contact shadows and sunbeams           | most computers       |
| `high`   | and bounced light with occlusion           | a real graphics card |

1. `import * as THREE from "three/webgpu"` everywhere, never `"three"` beside it. `await renderer.init()` before anything else. Leave `antialias` off: the frame smooths its own edges.
2. Set `renderer.toneMapping = ACESFilmicToneMapping` and the exposure. The frame applies them once, so add no second curve.
3. The sun is one `DirectionalLight` that casts shadows, with `sun.target` in the scene. Beams are cut from its shadow map, so nothing outside the shadow camera makes one.
4. `makeSky(renderer, scene, toSun, look)`, then `makeFrame(...)`, then call `render()` each frame in place of `renderer.render`. On a resize, set the renderer's size and the camera's aspect as usual.
5. Start with `density` 0.006, `falloff` 25, `beam` 0.5, `saturation` 1.05, a sun of 7 and exposure 0.9. Beams wash the picture out before they look strong, so turn them down first.
6. Start at `medium`. Go to `high` only after a second of measured frames under 10 ms, and step down when it doesn't hold.

All three tiers were drawn on WebGPU and on its WebGL 2 fallback, both without a graphics card. Nobody has measured their speed on a real one, so measure on yours. Check fast movement too: smoothing over time can leave trails.

```ts
import { bilateralBlur } from "three/addons/tsl/display/BilateralBlurNode.js";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { depthAwareBlend } from "three/addons/tsl/display/depthAwareBlend.js";
import { godrays } from "three/addons/tsl/display/GodraysNode.js";
import { ssgi } from "three/addons/tsl/display/SSGINode.js";
import { sss } from "three/addons/tsl/display/SSSNode.js";
import { traa } from "three/addons/tsl/display/TRAANode.js";
import {
  builtinShadowContext,
  cameraPosition,
  color,
  convertToTexture,
  diffuseColor,
  float,
  fog,
  luminance,
  mix,
  mrt,
  normalView,
  normalWorldGeometry,
  output,
  packNormalToRGB,
  pass,
  positionWorld,
  renderOutput,
  sample,
  screenUV,
  smoothstep,
  uniform,
  unpackRGBToNormal,
  vec3,
  vec4,
  velocity,
} from "three/tsl";
import {
  BackSide,
  Color,
  type DirectionalLight,
  Mesh,
  MeshBasicNodeMaterial,
  type Node,
  type PerspectiveCamera,
  PMREMGenerator,
  RenderPipeline,
  Scene,
  SphereGeometry,
  UnsignedByteType,
  type Vector3,
  type WebGPURenderer,
} from "three/webgpu";

/** Scene-linear light, so a channel may pass 1. */
export interface SkyLook {
  readonly ground: Color;
  readonly horizon: Color;
  readonly sun: Color;
  readonly zenith: Color;
}

/** Paints the sky behind everything, and lights every surface with it. Call it again when the sun moves. */
export const makeSky = (renderer: WebGPURenderer, scene: Scene, toSun: Vector3, look: SkyLook) => {
  const paint = (direction: typeof normalWorldGeometry, disc: number) => {
    const near = direction.dot(uniform(toSun.clone().normalize())).saturate();
    const air = mix(
      uniform(look.horizon),
      uniform(look.zenith),
      direction.y.saturate().pow(0.55),
    ).add(
      uniform(look.sun).mul(
        near
          .pow(6)
          .mul(0.1)
          .add(near.pow(60).mul(0.35))
          .add(smoothstep(0.9994, 0.9998, near).mul(12 * disc)),
      ),
    );

    return mix(air, uniform(look.ground), smoothstep(0, -0.06, direction.y));
  };

  const dome = new MeshBasicNodeMaterial({ side: BackSide });
  const inside = new Scene();
  const pmrem = new PMREMGenerator(renderer);

  // The light already is the sun. A disc in the map too would light everything twice.
  dome.colorNode = paint(normalWorldGeometry, 0);
  inside.add(new Mesh(new SphereGeometry(10, 48, 24), dome));
  scene.backgroundNode = paint(normalWorldGeometry, 1);
  scene.environment = pmrem.fromScene(inside).texture;
  pmrem.dispose();
};

/** What a machine can afford. Bounced light is by far the dearest, so it goes first. */
export type Tier = "low" | "medium" | "high";

export interface FrameLook {
  /** Seen from far away: the horizon's colour. */
  readonly air: Color;
  /** Share of light lost per metre at the ground. 0.004 is a clear day, 0.02 is mist. */
  readonly density: number;
  /** Metres above the ground where the haze has thinned to a third. */
  readonly falloff: number;
  /** Colour of the beams that the sun cuts through the haze, and how strong: 0.5 shows, 1 leads the shot. */
  readonly beams: Color;
  readonly beam: number;
  /** One grade over everything: tint of the darks and of the lights, near white. */
  readonly darks: Color;
  readonly lights: Color;
  /** 1 leaves colour alone. */
  readonly saturation: number;
}

/**
 * The whole picture in one place: contact shadows, bounced light, haze, sunbeams, steady edges, glow,
 * tone curve and grade. Call `render` in place of `renderer.render`.
 */
export const makeFrame = (
  renderer: WebGPURenderer,
  scene: Scene,
  camera: PerspectiveCamera,
  sun: DirectionalLight,
  look: FrameLook,
  tier: Tier,
) => {
  const pipeline = new RenderPipeline(renderer);
  const direction = positionWorld.sub(cameraPosition);
  const thin = positionWorld.y.max(0).div(look.falloff).negate().exp();
  const haze = direction.length().mul(look.density).mul(thin).negate().exp().oneMinus();
  const toSun = sun.position.clone().sub(sun.target.position).normalize();
  const glow = direction.normalize().dot(uniform(toSun)).saturate().pow(8);

  scene.fogNode = fog(mix(color(look.air), color(look.beams), glow.mul(0.5)), haze);

  const early = pass(scene, camera);

  early.transparent = false;
  early.setMRT(mrt({ output: packNormalToRGB(normalView), velocity }));

  const depth = early.getTextureNode("depth");
  const motion = early.getTextureNode("velocity");
  const bumps = early.getTextureNode("output");

  early.getTexture("output").type = UnsignedByteType;

  const scenePass = pass(scene, camera);

  scenePass.setMRT(mrt({ diffuse: diffuseColor, output }));
  scenePass.getTexture("diffuse").type = UnsignedByteType;

  if (tier !== "low") {
    const contact = sss(depth, camera, sun);

    contact.maxDistance.value = 0.25;
    contact.useTemporalFiltering = true;
    scenePass.contextNode = builtinShadowContext(contact.getTextureNode().sample(screenUV).r, sun);
  }

  const lit = scenePass.getTextureNode("output");
  let picture: Node<"vec4"> = lit;

  if (tier === "high") {
    const normals = sample((at) => unpackRGBToNormal(bumps.sample(at)));
    const bounce = ssgi(lit, depth, normals, camera);

    bounce.sliceCount.value = 2;
    bounce.stepCount.value = 8;
    picture = vec4(
      lit.rgb
        .mul(bounce.getAONode())
        .add(scenePass.getTextureNode("diffuse").rgb.mul(bounce.getGINode().rgb)),
      lit.a,
    );
  }

  if (tier !== "low" && look.beam > 0) {
    const beams = godrays(depth, camera, sun);

    beams.density.value = look.beam;
    beams.maxDensity.value = Math.min(1, look.beam);
    picture = depthAwareBlend(
      convertToTexture(picture),
      bilateralBlur(beams.getTextureNode()).getTextureNode(),
      depth,
      camera,
      { blendColor: color(look.beams) },
    );
  }

  const steady = traa(picture, depth, motion, camera);
  const graded = renderOutput(steady.add(bloom(steady, 0.35, 0.4, 1)));
  const light = luminance(graded.rgb);
  const tint = mix(color(look.darks), color(look.lights), light.smoothstep(0, 0.8));

  pipeline.outputColorTransform = false;
  pipeline.outputNode = vec4(mix(vec3(light), graded.rgb, float(look.saturation)).mul(tint), 1);

  return {
    dispose() {
      pipeline.dispose();
    },
    render() {
      pipeline.render();
    },
  };
};
```
