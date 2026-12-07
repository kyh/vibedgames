# Performance terms

Owner: `ship-ready` (→ `references/performance.md`, the budget table is
there and is the one authority), with three.js specifics in `threejs` →
`references/debugging-and-profiling.md`. Measure on the built game, through
the real menu, never on a dev server.

## Frames

- **Frame budget**: the time one frame may take: 16.7 ms at 60 fps, 8.3 ms
  at 120. Split it per system (input, sim, AI, physics, render, post) in
  writing before optimising, and leave ~20% headroom for the browser.
- **Frame pacing**: frames presented at even intervals. A steady 60 beats an
  average 90 that dips to 30. Don't queue frames; if two are unfinished, skip
  starting a third.
- **Percentile frame times (p99 / 1% lows)**: report median, p95, p99 and the
  worst frame, never the average alone. Target: p99 ≤ 2× median; no frame over
  50 ms after warm-up. "1% lows" is the fps of the slowest 1% of frames.
- **Hitches / stutter**: single long frames (hitch) or uneven pacing
  (stutter). Usual browser causes: garbage collection, a shader compiling
  mid-play, a texture upload, a synchronous decode. Each has an owner in the
  frame log.
- **CPU-bound vs GPU-bound**: which side sets the frame time. Test: halve the
  render resolution. If the frame time drops, you are GPU-bound (pixels,
  overdraw, post); if not, CPU-bound (draw calls, JS, physics).
- **Bandwidth-bound / fill-rate-bound**: GPU time set by memory traffic
  (big textures, many render targets, high-precision buffers) or by pixels
  shaded (resolution × overdraw × shader cost). Fix with fewer, smaller passes
  and a pixel budget, not fewer triangles.
- **Overdraw**: the same pixel shaded several times (stacked transparent
  particles, full-screen layers). Target: average under ~2–3× in the worst
  view; sort opaque front to back; keep particle cards small.
- **Thermal throttling**: phones slow their clocks after a few minutes of full
  load. Measure frame time at minute 10, not minute 1, and keep a tier that
  holds the floor when hot.
- **Profiling / GPU timers**: Chrome DevTools Performance panel for CPU and
  GC; `renderer.info` for calls and triangles; GPU pass timing with
  timestamp queries (`renderer.resolveTimestampsAsync()` on WebGPU,
  `EXT_disjoint_timer_query_webgl2` where present). Every slow frame names its
  cause.

## Draws and geometry

- **Draw calls**: one per mesh × material × pass (shadows count again).
  Budget in `ship-ready`. Usually the first CPU limit in three.js.
- **State changes**: switching material, shader or texture between draws.
  Share materials, atlas textures, sort by material.
- **Instancing / batching**: one draw for many copies (`InstancedMesh`) or for
  many different static meshes sharing a material (`BatchedMesh`, merged
  geometry).
- **LOD (level of detail)**: lower-detail versions past a distance
  (`THREE.LOD`). Target: swap where the change is under
  ~1 px on screen; same material on every level.
- **HLOD**: a cluster of distant objects replaced by one merged, simplified
  mesh. Use for big static worlds (a whole far town as one mesh).
- **Impostors**: a camera-facing card showing a pre-rendered view of a distant
  object (trees, crowds). Use for many far copies; render the views into an
  atlas once at load, from a few angles, and pick the nearest angle per
  frame.
- **Culling (frustum, occlusion, distance, small-object)**: skip what can't be
  seen. Frustum is automatic per object in three.js (keep bounding volumes
  right; split huge meshes so they can cull). Distance: hide past a range
  per object class. Small-object: hide what covers under a few pixels.
  Occlusion: only by hand (rooms and portals, zone visibility); no general
  GPU occlusion in WebGL.
- **Streaming**: load content as the player approaches instead of up front.
  Load what is visible first, decode off the main thread, upload in small
  pieces across frames.
- **Asset compression (texture, mesh)**: KTX2/Basis textures (smaller on GPU
  and on the wire), Meshopt or Draco geometry, quantised attributes.
  `vg asset texture-compress`, `vg asset optimize`.

## Shaders and CPU work

- **Shader precompilation / pipeline cache**: compile every material and pass
  before play (`renderer.compileAsync(scene, camera)`, then one offscreen
  frame). Target: 0 compiles after the first frame of play.
- **Shader permutations**: each distinct combination of material features,
  light count and fog is a separate program. Keep the light count fixed, share
  materials, avoid toggling `defines` in play.
- **Time slicing / amortization**: spread expensive work over frames (AI
  thinks for a tenth of agents per frame, pathfinding in chunks, one shadow
  cascade updated per frame) with a per-frame millisecond cap.
- **Job system / multithreading**: browsers give Web Workers, not threads with
  shared objects. Move pathfinding, procedural generation, physics or decoding
  to a worker; pass `ArrayBuffer`s by transfer or `SharedArrayBuffer` (needs
  cross-origin isolation headers, which portals may not send).
- **Data-oriented design / cache locality**: keep hot per-entity data in flat
  typed arrays (`Float32Array` positions, velocities) iterated in order,
  instead of thousands of objects. Use where entity counts reach the
  thousands (bullets, particles, crowds).
- **Memory pools / allocation-free frames**: reuse vectors, arrays, particles
  and events; never `new` in the frame loop. Target: zero allocations per
  steady frame; a flat heap in the allocation timeline.
- **Dynamic resolution / upscaling**: lower the render scale when frames run
  long and climb back slowly with hysteresis. Upscale with FSR 1
  (`FSR1Node`, fragment-bound only) or TAAU (`TAAUNode`) on WebGPU, or plain
  bilinear on WebGL. Never scale the HUD.

## Not in the browser

- **GPU-driven rendering / indirect draws**: WebGPU has `drawIndirect`, but
  three.js does not cull or batch on the GPU for you. Skip unless a profile
  proves CPU draw submission is the wall after instancing and batching.
- **Hierarchical Z-buffer (HZB) occlusion**: not available in three.js. Use
  manual zones and distance culling.
- **Async compute**: WebGPU has no separate async compute queue. Skip.
- **Register pressure / occupancy**: no tooling to see it in the browser.
  Treat it as "simplify the shader" when a pass is slow.
- **Variable rate shading (VRS)**: no web API. Use a lower render scale for
  expensive passes (bloom, AO at half resolution) instead.
