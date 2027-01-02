# Rendering techniques in the browser

A reference image, a brief or a review will name techniques from AAA
engines: GI, cascaded shadows, SSR, TAA, clear coat, froxel fog. This file
turns each into what to build in three.js r187, the target that makes it
right, and the substitute when the browser can't run it. Pick from it after
the look page says what the frame needs (`../SKILL.md` §1), never before.
The API details are in `threejs` → `references/graphics-recipes.md`. Whole
frames with these wired together: `art-style` → `modules/realism.md` (WebGL)
and `modules/webgpu-frame.md` (WebGPU).

**WebGPU-only** marks a TSL node that needs `WebGPURenderer`; everything else
works on `WebGLRenderer` too. Never tell the person a game "has" a technique
from a **Not in the browser** list; name the substitute.

## Light

- **PBR (physically based rendering)**: materials described by albedo,
  roughness and metalness that respond correctly under any light.
  `MeshStandardMaterial` / `MeshPhysicalMaterial`. Albedo 0.04–0.9 linear;
  metalness 0 or 1.
- **Linear colour space**: light maths happens in linear values. Colour
  textures are `SRGBColorSpace`; normal, roughness, metalness and AO maps stay
  linear; `outputColorSpace = SRGBColorSpace` once at the end.
- **HDR rendering**: render into a half-float target so highlights above 1.0
  survive until tone mapping (`EffectComposer` and the WebGPU pipeline default
  to half float). Tone map once.
- **Global illumination (GI) / bounce light**: light bouncing off surfaces onto
  others (a sunlit floor warms the wall). In the browser: baked lightmaps, light probes,
  SSGI or VXGI below. Never fake it with a brighter ambient light.
- **Multi-bounce GI**: more than one bounce. Comes free in offline bakes;
  real-time, accept one bounce plus a small ambient term.
- **Light probes / reflection probes**: captured lighting at points in space.
  Diffuse: `LightProbeGrid` (WebGPU) or `LightProbeGridWebGL`, an
  L2-spherical-harmonic grid. Reflection: `CubeCamera` → `PMREMGenerator`,
  captured once per area, re-captured only on big lighting changes.
- **Screen-space GI (SSGI)**: one bounce gathered from what is on screen.
  `SSGINode` (WebGPU-only). Half resolution; misses off-screen light.
- **Voxel GI**: the scene is voxelised and indirect light cone-traced.
  `VXGINode` (WebGPU-only); static geometry only (re-voxelising per frame is
  too slow).
- **HDRI lighting / image-based lighting (IBL)**: an environment map lights the
  scene, and is what every glossy surface reflects. An HDRI is one photographed
  in high dynamic range. `HDRLoader` or `EXRLoader` → `PMREMGenerator` →
  `scene.environment`. The map is of this place (sky or a probe), never a stock
  studio HDR in a cave. It casts no shadow: take its sun out and put a
  `DirectionalLight` there (`threejs` → `references/advanced-topics.md`,
  "HDRI lighting"). For a sky whose sun moves, use `makeSky` instead (`art-style`
  → `modules/realism.md`).
- **Rim lighting / back light / kicker**: a light behind the subject that draws
  a bright line down its edge. A real light, or a Fresnel term on the material;
  which one, and how strong: `references/lighting.md` → "Characters first".
- **Area lights**: light from a rectangle (windows, panels). `RectAreaLight`
  plus `RectAreaLightUniformsLib` (WebGL) or `RectAreaLightTexturesLib`
  (WebGPU). No shadows; count it in the light budget.
- **Photometric lights / IES profiles**: a measured fixture's light pattern.
  `IESSpotLight` (WebGPU-only). Only where a fixture's pattern is the point
  (a showroom, a lit corridor); otherwise a spot with a `map` cookie.
- **Light clustering / tiled lighting**: lights sorted into screen tiles so
  many can be afforded. `ClusteredLighting` (WebGPU-only). On WebGL, keep a
  fixed pool of real lights moved to the nearest lamps (`art-direction` →
  `references/lighting.md`).
- **Emissive surfaces**: self-lit materials (`emissive`,
  `emissiveIntensity`). They glow, and bloom picks them up, but light nothing
  else: pair each emitter that should light its surroundings with a pool light.
- **Caustics**: light focused by water or glass. Fake with an animated
  caustic texture on a spot light's `map` or added in the floor shader
  (`art-style` → `modules/realism.md`, `caustics`).
- **Physically based sun and sky intensity**: sun and sky at real ratios. In
  daylight, direct sun 3–5× the sky fill for crisp shadows; overcast close to
  1:1. Set the ratio, then exposure. `Sky` / `SkyMesh` for the dome;
  `SunLight` (cascaded shadows) for big outdoor scenes.

Not in the browser (no hardware ray tracing on the web): **path tracing**,
**ray tracing (hardware ray queries)**, **BVH / BLAS / TLAS**, **radiance /
irradiance cache** (as ray-traced caches), **DDGI**, **surfels**, **ReSTIR
(DI / GI)**, and the path-tracer internals **importance sampling**,
**next-event estimation** and **Russian roulette**. Use baked lightmaps,
`LightProbeGrid`, `SSGINode` or `VXGINode` instead. Those internals only
matter inside an offline baker.

## Shadows and darkness

- **Shadow maps**: depth from the light's view. One directional caster for the
  world; shadow camera fitted to the play area and moved in texel-sized steps.
  Map 2048 desktop, 1024 phone.
- **Cascaded shadow maps (CSM)**: several shadow maps covering near-to-far
  slices. `SunLight`, `CSM` (WebGL) or `CSMShadowNode` (WebGPU). For big
  outdoor views only; a small arena wants one tight map.
- **PCF / PCSS soft shadows**: PCF filters the edge (`PCFShadowMap`;
  `PCFSoftShadowMap` was removed); PCSS widens penumbrae with distance from
  the caster (shader patch, costly). Use PCF plus `light.shadow.radius`.
- **Contact shadows**: thin dark shadows where objects meet surfaces.
  `SSSNode` (WebGPU-only; SSS here means screen-space shadows, not subsurface
  scattering). On WebGL: a soft blob decal under characters, or baked AO.
- **Capsule shadows (characters)**: soft shadows from capsules standing in for
  limbs. Web equivalent: an elliptical blob shadow under each character that
  shrinks and fades with height.
- **Shadow bias / acne / peter-panning**: acne is striping from too little
  bias; peter-panning is shadows detached from feet from too much. Fix with
  `normalBias` first, small `bias` second (`threejs` →
  `references/graphics-recipes.md`).
- **Ambient occlusion (SSAO / GTAO / RTAO)**: darkening in creases and
  corners. `GTAOPass` (WebGL) or `GTAONode` (WebGPU), half resolution,
  denoised (`DenoiseNode`); baked `aoMap` for static props. RTAO is not in
  the browser.
- **Specular occlusion**: AO also dims reflections in creases. three.js's
  standard materials apply it from `aoMap` already.

Not in the browser: **virtual shadow maps**, **ray-traced shadows**, **RTAO**,
**bent normals** (no pipeline support). Use CSM, contact shadows and AO.

## Materials and surfaces

- **BRDF / GGX / microfacet model**: the maths of how a surface reflects
  light. three.js uses GGX; nothing to choose.
- **Multi-scatter / energy compensation**: rough metals don't go dark. three.js
  applies it to environment light already.
- **Roughness / metalness workflow**: roughness never 0 except glass and
  water, never 1 everywhere, always varied by a map or noise; metalness 0 or 1.
- **Fresnel**: surfaces reflect more at grazing angles. Built into PBR; for a
  stylised rim, add a Fresnel term (`graphics-recipes.md` → Fresnel rim).
- **Clear coat**: a glossy layer over a base (car paint, lacquer).
  `clearcoat`, `clearcoatRoughness`.
- **Sheen**: soft retro-reflection on cloth and velvet. `sheen`,
  `sheenColor`, `sheenRoughness`.
- **Anisotropy**: stretched highlights on brushed metal or hair.
  `anisotropy`, `anisotropyRotation`.
- **Subsurface scattering (SSS)**: light entering and leaving skin, wax,
  leaves. No true SSS built in; approximate with `thickness` +
  `attenuationColor` on transmissive materials, or a wrap-light term on skin.
  Thin cloth and leaves lit from behind: `art-style` →
  `modules/realism.md`, `backlight`.
- **Translucency / transmission**: light through glass, ice, thin plastic.
  `transmission`, `thickness`, `ior`. Costs an extra pass; few objects.
- **Thin-film interference**: oil-slick or soap-bubble colours.
  `iridescence`, `iridescenceIOR`.
- **Surface imperfections**: smudges, fingerprints, fine scratches and dust on
  things that are otherwise clean. They live in the roughness, not the colour:
  let it vary by 0.05–0.15 around the material's value, in patches the size of a
  hand, with scratches along the direction of use. Right when a highlight
  breaks up as the camera moves and the surface still looks clean from the
  front; if you see blotches first, halve it. In three.js: `surface.rough` in
  `art-style` → `modules/realism.md`. Needs something to reflect.
- **Normal mapping**: fine surface detail in a tangent-space map. Bake from a
  detailed mesh with `vg blender bake`.
- **Detail maps**: a second, tiled normal or albedo layer for close-up detail.
  Blend in the shader at 4–8× the base tiling.
- **Triplanar mapping**: project textures along three axes for terrain and
  rock with no UVs. TSL `triplanarTexture`; on WebGL a shader patch.
- **Texture bombing / anti-tiling**: break visible repeats by blending a
  second sample at another scale and rotation through a noise mask.
- **Decals**: projected details (scorch marks, bullet holes, grime).
  `DecalGeometry` with `polygonOffset`; pool and recycle them.
- **Weathering / edge wear / wear masks**: dirt and wear where they would collect, driven
  by a mask (curvature, vertex colour, AO) into albedo and roughness. A script
  that builds and bakes it: `blender` → `modules/worn.md`.
- **Wetness / puddles**: wet surfaces are darker (albedo × 0.5–0.7) and
  glossier (roughness → 0.1–0.2); puddles are flat masked areas that reflect.
- **Snow / dust accumulation**: blend in a layer where the world normal faces
  up (normal.y > ~0.7), thicker on flatter surfaces.
- **Texel density**: texture pixels per metre of surface. Pick one per game
  (256–512 px/m third-person, ~1024 first-person close-ups) and keep hero
  surfaces within ±2× of it.
- **Material layering / blending**: 2–4 materials blended by a splat mask or
  vertex colour (terrain grass→dirt→rock).
- **Scanned / photogrammetry materials**: captured real surfaces. Usable when
  delit (no baked shadows or highlights); grade them under the game's light.

Not in the browser: **virtual texturing** (stream fixed-size texture sets
instead); **displacement / tessellation** (no tessellation shaders; use a
denser mesh with `displacementMap` only where it shows in silhouette).
**Parallax occlusion mapping (POM)** runs as a shader patch but is costly per
pixel: only on a few hero surfaces, never on terrain.

## Reflections

- **Reflection probes / box projection**: a captured cube map per area;
  box projection corrects it to the room's walls (shader patch). The default
  for most reflections.
- **Glossy reflections**: blurred reflections on rough surfaces. PMREM mips
  give them for free from any probe or environment map.
- **Screen-space reflections (SSR)**: reflections of what is on screen.
  `SSRPass` (WebGL) or `SSRNode` (WebGPU). Half resolution; fall back to
  the probe where the ray leaves the screen.
- **Planar reflections**: a mirrored second render for one flat surface.
  `Reflector`. Exactly one per view (a lake, a polished floor); it doubles the
  scene cost.
- **Hybrid reflections**: SSR first, probe fallback. On the web, drop the
  ray-traced middle: SSR + probe is the hybrid.

Not in the browser: **ray-traced reflections**.

## Sky, air and water

- **Physically based sky / atmospheric scattering**: sky colour from the sun's
  angle through air. `Sky` / `SkyMesh`. The sky sits inside the exposure range
  (changing it changes the screen).
- **Depth fog / aerial perspective**: distance fades toward the sky's horizon
  colour. Fog takes the horizon colour (`FogExp2`); the sky dome has
  `fog = false`. `FogExp2` hides half of a thing at 0.83 / `density` metres, so
  pick the landmark that should be half gone and divide: 0.83 / 300 m = 0.0028.
- **Height fog**: denser low down (valleys, swamps). A fog-shader patch on
  WebGL; TSL fog nodes on WebGPU.
- **Volumetric fog / froxels / participating media**: fog that light passes
  through and lights. `VolumeNodeMaterial` (WebGPU-only), raymarched, small
  areas, low resolution. On WebGL: a half-size post pass that marches the
  sun's shadow map (`art-style` → `modules/realism.md`, `makeFrame`).
- **Volumetric light / god rays / light shafts**: visible beams of light. `GodraysNode`
  (WebGPU-only); on WebGL the fog pass above cuts them from the sun, and
  additive cards that fade with view angle do for lamps.
- **Volumetric clouds**: raymarched cloud volumes. Too costly for most web
  games; use a layered cloud dome or billboards lit by the sun direction.
- **Rain / rain streaks / splashes**: streaks as GPU particles stretched along
  fall velocity, splash particles on hit surfaces, wet materials, and a sound
  bed. Particles follow the camera in a box; cap counts on phones.
- **FFT ocean**: waves from a spectrum computed by FFT. Only on WebGPU with
  compute, and only when water is the hero. Otherwise `Water` / `WaterMesh`
  (scrolling normals, reflection) plus a few Gerstner waves in the vertex
  shader.
- **Foam / whitecaps**: white where water meets geometry (depth difference)
  and on wave crests (height above a threshold).
- **Shoreline wetness**: a darker, glossier band of sand or rock above the
  waterline.
- **Underwater scattering / absorption**: underwater, red fades first: tint
  and fog toward blue-green with depth, plus light shafts from the surface.
- **Refraction**: the view bent through water or glass. `Refractor` for a
  flat surface; `transmission` + `ior` on objects.

## Camera and image

- **Tone mapping (ACES / AgX)**: maps HDR light to the screen.
  `ACESFilmicToneMapping`, `AgXToneMapping` or `NeutralToneMapping`, once,
  never a second curve in post. Which one: `../SKILL.md` §3.
- **Exposure / eye adaptation**: `toneMappingExposure` set per map from a
  meter (≤ 1% blown pixels). Adaptation meters lit areas and adapts slowly
  (~1–2 s to brighten, ~3–5 s to darken). Owner: `art-direction` →
  `references/lighting.md`.
- **Colour grading / LUT**: the per-level colour look. `LUTPass` (WebGL) or
  `Lut3DNode` (WebGPU), values on the look page.
- **White balance**: neutral greys read neutral under the key light, unless the
  grade says otherwise. Part of the grade.
- **Physical camera (aperture, shutter, ISO)**: three.js has none; set FOV
  and exposure directly. Use the terms only to describe a reference.
- **Depth of field / bokeh**: blur by distance from focus. `BokehPass` or
  `DepthOfFieldNode`. Cutscenes, menus and photo mode; rarely in play.
- **Motion blur**: blur along motion. `MotionBlur` (WebGPU, needs velocity).
  Off with reduced motion; never on the HUD.
- **Bloom / glare**: bright light spreads. `UnrealBloomPass` or `BloomNode`,
  threshold ~1.0 (linear) so only light sources and glints bloom, strength
  0.3–0.4. Subtle means you miss it when it is off and don't notice it when on.
- **Lens flare**: streaks and ghosts from a bright source. `Lensflare` or
  `LensflareNode`, on the sun only.
- **Chromatic aberration**: colour fringes toward the edges.
  `ChromaticAberrationNode`. Under ~0.5% of screen width at the corners; off
  with reduced motion.
- **Vignetting**: darker corners. Subtle: 15–25% at the corners, never over
  the HUD.
- **Film grain / sensor noise**: animated noise over the image. `FilmPass` or
  `FilmNode`, after tone mapping, faint enough to vanish on a phone screen.
- **Lens distortion**: barrel or pincushion bending. Rarely worth it; a few
  percent at most, never in competitive play.
- **Halation**: a red-orange glow bleeding from bright edges (film). A small
  extra bloom tinted warm, at low radius.
- **Image stability / temporal stability / flicker**: a still camera shows a
  still image: no shimmer, crawl or pop. Judge on recorded video at quarter
  speed.
- **TAA (temporal anti-aliasing)**: jittered frames blended over time.
  `TRAANode` (WebGPU, motion-aware). `TAARenderPass` (WebGL) only
  accumulates while the camera is still.
- **TAAU / temporal upscaling**: TAA that also upscales. `TAAUNode`
  (WebGPU-only).
- **MSAA / FXAA / SMAA**: MSAA via `antialias: true` or render-target
  `samples` (best for geometry edges); FXAA / SMAA as cheap post passes when
  post effects make MSAA impractical. Disable MSAA under TRAA.
- **Ghosting / disocclusion**: TAA artefacts: trails behind moving objects
  (ghosting), noise where hidden areas appear (disocclusion). Fix with correct
  motion vectors and history clamping, or drop TAA.
- **Motion vectors**: per-pixel screen motion for TAA and motion blur.
  `VelocityNode` / the velocity MRT output (WebGPU).
- **Denoising**: cleaning noisy effects. `DenoiseNode` for AO; SVGF and
  à-trous are for ray-traced noise, not needed here.
- **Specular aliasing**: sparkling highlights on bumpy shiny surfaces at
  distance. Raise roughness with distance or in lower normal-map mips.
- **Mip mapping / anisotropic filtering**: mips on every repeating texture;
  `texture.anisotropy` 4–8 on ground and walls seen at grazing angles.
- **Blue noise / dithering**: `material.dithering = true` removes banding in
  gradients and fog; blue-noise patterns for stochastic effects (dissolves,
  soft transparency) look cleaner than white noise.

## Geometry and detail

- **Alpha testing vs alpha blending**: cutouts (leaves, fences) use
  `alphaTest` ~0.5 with depth write on; blending only for real translucency,
  with `depthWrite = false` and sorting.
- **Alpha to coverage**: `alphaToCoverage = true` with MSAA smooths cutout
  edges without sorting. Default for foliage cards.
- **See-through walls and blocks**: many that overlap turn into grey soup, because
  instances aren't sorted and each layer fades the one behind. Make them solid and
  lower them until the player sees over, or fade only the one between camera and hero.
- **Order-independent transparency**: correct overlap of transparent layers
  without sorting. `OITPassNode` (WebGPU-only, `NormalBlending`, no
  transmission); on WebGL, sort by distance and keep layers few.
- **Skinning / blend shapes**: bones (`SkinnedMesh`, ≤ 4 influences per
  vertex) and morph targets (faces, correctives). Check joints in motion at
  every LOD.
- **Silhouette detail**: polygons go where the outline is. Judge models by
  their silhouette at play distance; a faceted outline is the first tell.
- **Micro-bevels / bevelled edges**: nothing real has a perfectly sharp edge, and
  the thin highlight on a rounded one is what makes a box look made. Round it by
  2–4 pixels as seen at play distance; at 1 pixel it can't be seen. One pixel is
  2 × distance × tan(FOV / 2) / screen height: about 1 mm per metre away at
  60° and 1080p, so 10–20 mm on a crate seen from 5 m. `RoundedBoxGeometry`, or a
  Bevel modifier in Blender; on props with few triangles, bake it into the
  normal map.
- **Panel seams / panel lines / shut lines**: the gaps where separate parts meet
  (car doors, hatches, hull plates, appliance fronts). They tell how a thing was
  built and how big it is, so put them where it would open or be assembled,
  never as a random grid. Cut a groove on anything close: `blender` →
  `modules/panel-seams.md`. Elsewhere bake it, or draw it on a trim sheet
  (`threejs` → `references/procedural-art.md`, "Surface detail that scales").
- **Procedural clutter / set dressing**: the small things that show a place is
  used: crates, papers, tools, cables, rubble, bottles. Place it by cause, from a
  fixed seed: where people work, where things get put down, and where wind and
  gravity leave them (foot of a wall, corners, under tables). Groups of 3–7
  around one larger thing with bare floor between, two or three sizes, each
  turned and seated on the surface, and never on the player's path or hiding a
  pickup. Small pieces get no collider. Draw them with `threejs` →
  `modules/scatter.md`.
- **Cloth simulation**: flags and capes as a small CPU Verlet grid (a few
  hundred points) or vertex-shader wind for anything that need not collide.

Not in the browser: **virtualized geometry / meshlets**, **mesh shaders**
(use LOD, instancing and merging), **hair and fur strands** (use hair cards,
or shell texturing for short fur).

## Nature

- **Wind animation (trunk, branch, leaf)**: vertex-shader sway at three
  frequencies: trunk slow and small, branches medium, leaves fast flutter,
  weighted by a vertex colour or height mask (`graphics-recipes.md` → Wind
  sway).
- **Foliage translucency**: leaves glow when backlit. Fake with a back-light
  term (extra emissive scaled by how directly the view faces the sun through
  the leaf), not transmission.
- **Grass blades**: instanced blade meshes near the camera, cards farther, a
  ground texture beyond; bent by wind and around the player; faded by
  distance.
- **Procedural scattering**: placement by Poisson-disk sampling with density
  masks and slope and height limits, rendered instanced.
- **Biome / ecotope rules**: what grows where, as rules over height, slope,
  moisture and distance to water, so scatter reads as a place.
- **Leaf litter**: instanced cards or decals on the ground under trees.
- **Terrain blending (objects into ground)**: rocks and props meet the ground
  with a contact shadow or AO, a dirt decal, or a height-blend into the
  terrain material. Nothing floats or slices.
- **Tree growth models (space colonization, L-systems)** and **erosion /
  hydrology**: generators. Run them at build time or once at load, never per
  frame; ship the result.
