# Performance: steady frames on ordinary machines

A steady 60 beats an average of 90 that drops to 30. Players feel the tail,
not the mean.

## Measure honestly

- **Count frames the browser actually presented**, from
  `requestAnimationFrame` timestamps on the built game, through the real menu
  into real play. Log tier, renderer (WebGL/WebGPU), render scale and pixel
  ratio beside every number.
- **Bare runs only.** No screenshot, `readPixels`, profiler overlay or test
  hook that changes behaviour during a timing run. Those slow the frame they
  measure.
- **A/B by interleaving.** Call a change faster only from paired runs of both
  builds alternated in one session on a quiet machine. On a GPU shared with
  other work, compare measured cost (ms per pass), not frame rate.
- **Count the work beside the time.** Draw calls, triangles, bytes moved
  to the GPU or between workers, and jobs started then thrown away are the
  same on any machine, so they compare two builds even where frame time
  can't (a software GPU, a loaded laptop). Report both from the same
  scripted run, before and after; a time from a software renderer is never
  quoted as a frame rate.
- **Every slow frame has an owner.** Split frame time by system (input,
  simulation, AI, physics, render, post) and by render pass, so a frame over
  budget names its cause. Keep the unattributed share small.
- **Pin adaptive quality while benchmarking**, or the number measures the
  adapter.
- **Know which side is the wall.** Halve the render scale: if frame time
  drops, the frame is GPU-bound (pixels, overdraw, post, fill rate) and
  triangle cuts won't help; if not, it is CPU-bound (draw calls, JS, physics,
  GC). Optimise the side that sets the frame time.

## Written budgets

Write them before optimising, and keep them in one file:

| Budget                            | Starting point (desktop / phone)  |
| --------------------------------- | --------------------------------- |
| Frame time median                 | 16.7 ms / 16.7–33 ms              |
| p99 frame time                    | ≤ 2× median                       |
| Draw calls per frame              | ≤ 300 / ≤ 120                     |
| Triangles drawn                   | ≤ 1.5 M / ≤ 300 k                 |
| Shadow casters                    | count it; cut the ones off screen |
| Pixels drawn                      | ≤ ~2.5 M device px / ≤ ~1.5 M     |
| Shader compiles after first frame | 0                                 |
| Allocations per steady frame      | 0                                 |
| Overdraw, worst view (average)    | ≤ 2–3×                            |

## The usual wins, in order

1. **Cap pixels, not pixel ratio.** Choose `renderer.setPixelRatio` from a
   pixel budget (`Math.min(devicePixelRatio, sqrt(budget / (w*h)))`), so a
   4K or retina display doesn't quadruple GPU cost.
2. **Draws scale with materials, not objects.** Merge static geometry, instance
   repeats (`InstancedMesh`, `BatchedMesh`), put crowd animation on the GPU.
3. **Nothing compiles during play.** Fixed light count (see `direct-look` →
   `references/lighting.md`), every material and pass warmed before the menu
   hands over (`renderer.compileAsync(scene, camera)` on WebGPU,
   `renderer.compile` on WebGL, then render one frame offscreen).
4. **Write state only when it changes.** Setting a uniform, a transform or a
   DOM value to the same value still triggers uploads and layout downstream.
5. **Nothing allocates per frame.** Reuse vectors, arrays and event objects.
   Check with the browser's allocation timeline: a sawtooth in the heap is GC
   cutting through your frames.
6. **One decode per image.** Fetch, decode and upload each texture once
   whatever uses it; pick compressed GPU formats (KTX2/Basis) by measuring
   (`use-threejs` → `modules/asset-loader.md`).
7. **Large uploads in small pieces**, never in the task that handles a key
   press or on a run's first frame.
8. **Menus and previews draw only what changed.** A still 3D preview doesn't
   re-render every frame; a pause menu doesn't cost more than play.

## Where the frame goes

Name the cost before cutting it:

- **Frame budget split.** 16.7 ms at 60 fps (8.3 at 120), divided per system
  in writing, with ~20% left for the browser.
- **Hitch vs stutter.** A hitch is one long frame (GC, a shader compile, an
  upload, a sync decode); stutter is uneven pacing. Each hitch in the frame
  log names its cause.
- **Fill-rate or bandwidth bound.** GPU time set by pixels shaded (resolution
  × overdraw × shader cost) or memory traffic (big textures, many full-screen
  targets). Fix with fewer, smaller passes and the pixel budget, not fewer
  triangles.
- **GPU timers.** Pass timing from timestamp queries
  (`renderer.resolveTimestampsAsync()` on WebGPU,
  `EXT_disjoint_timer_query_webgl2` where present); the Performance panel for
  CPU and GC.
- **Draw calls and state changes.** One draw per mesh × material × pass
  (shadow passes count again); switching material, shader or texture between
  draws costs on its own. Share materials, atlas textures, sort by material.
- **LOD, HLOD, impostors.** Lower-detail versions where the swap is under
  ~1 px on screen; a cluster of far objects merged into one simplified mesh
  (HLOD); a camera-facing card of a pre-rendered view for many far copies
  (impostors), rendered into an atlas once at load. LOD, instancing and culling
  together, as code: `use-threejs` → `modules/scatter.md`.
- **Culling.** Frustum culling is per object, so split huge meshes; add
  distance culling per object class and small-object culling (under a few
  pixels). Occlusion only by hand (rooms, portals, zones): the browser has no
  hierarchical-Z occlusion.
- **Streaming.** Load what the player is about to see, decode off the main
  thread, upload in small pieces across frames. The handoff is where it
  breaks, so:
  - **Old detail stays until all of its replacement is ready.** A coarse
    tile leaves only when every child is live; a far proxy stays until the
    near set covers it. Cross over per pixel (screen-door dither, two
    complementary masks), never by fading the whole object, which shows a
    hole while the new one loads.
  - **What the player stands on arrives as one.** Picture, collision and
    hazards for a patch come from the same generation and go live together;
    a floor drawn before its collider is a fall-through.
  - **Detail by screen size, not distance.** A body filling the view needs
    its silhouette now; one under a pixel needs almost nothing.
  - **Stable decisions.** Refine only when the budget covers every child,
    and with hysteresis on the threshold. Count jobs requested then
    discarded: a selector that churns does work nobody sees.
  - **Ground before decoration.** Scenery is a separate, later job, so the
    floor never waits on props.
  - **The player can't outrun it.** Cap travel speed near detail by what
    streaming keeps up with (`pending` in the diagnostics stays near 0),
    and test the fastest, shallowest approach.
- **Shader permutations.** Every distinct mix of material features, light
  count and fog is its own program. A fixed light count and shared materials
  keep the set small and precompiled.
- **Time slicing.** Spread heavy work over frames under a per-frame ms cap
  (AI thinks for a tenth of agents per frame, paths in chunks).
- **Workers, not threads.** Pathfinding, generation, physics and decoding can
  move to a Web Worker; transfer `ArrayBuffer`s. `SharedArrayBuffer` needs
  cross-origin isolation headers, which portals may not send.
- **Data-oriented layout** for thousands of entities (bullets, particles,
  crowds): flat typed arrays iterated in order, pooled, never one object each.
- **Dynamic resolution.** Render scale is the first adaptive step; upscale
  with `FSR1Node` (fragment-bound only) or `TAAUNode` on WebGPU, bilinear on
  WebGL. Never scale the HUD.
- **Not in the browser**: variable rate shading, async compute, GPU occlusion
  culling, register-pressure tooling. GPU-driven indirect draws exist on
  WebGPU but three.js won't cull or batch on the GPU for you; reach for them
  only when a profile shows draw submission is still the wall after
  instancing and batching.

## Adaptive quality

- Step down the **world** first (shadows, post, foliage density, render scale)
  and never the gameplay layer the player acts on (HUD, reticle, held item,
  board).
- Keep a step only if it bought time; climb back slowly with hysteresis so it
  never oscillates.
- The lowest tier still reads as the same game and never changes what cover
  hides from whom.
- A player's explicit setting is lowered only with a notice.

## Long sessions

Play for 30+ minutes with level switches and watch the whole tab's memory
(`performance.measureUserAgentSpecificMemory()` where available, otherwise the
browser task manager) and frame time per minute. Both stay flat. On a phone,
read frame time at minute 10, not minute 1: thermal throttling lowers clocks
after a few minutes of full load, and the tier must hold the floor when hot. Dispose
geometries, materials, textures and render targets on level exit.

## Pace frames by what lands

Input latency is the age of the picture on screen plus the input it carries.
Don't queue frames: if two frames are unfinished, skip starting a third.
Mouse look reads the latest input right before render, not at the start of a
long simulation step.
