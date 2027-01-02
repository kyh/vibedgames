---
name: animation-lab
description: "Inspect and improve game animation with @vibedgames/animation-lab. Use when creating a viewer, testing clips or comparing locomotion, attack timing and poses."
---

# Test motion in the game

Ask what the motion must communicate. Write down gameplay speed, cast or impact time, camera and style. For locomotion, research relevant biomechanics before authoring poses. Record sources and define cadence (steps/min), stride (m per two steps), torso lean (degrees) and speed (m/s). For a symmetric biped, cadence × stride / 120 should match speed.

## Install

```sh
npm install @vibedgames/animation-lab
```

## Connect the viewer

Lazy-load it under `?viewer=1`, so players never download it:

```ts
if (new URLSearchParams(location.search).get("viewer") === "1") {
  const { startViewer } = await import("./viewer");
  startViewer();
}
```

A Three.js viewer for one rigged character, using the game's own `renderer`, `scene`, `camera`, `rig` and `clips` (from its GLB):

```ts
// viewer.ts
import { createAnimationLab, threePose } from "@vibedgames/animation-lab";
import { AnimationMixer, Bone } from "three";
import { camera, clips, renderer, rig, scene } from "./game";

export const startViewer = () => {
  const mixer = new AnimationMixer(rig);
  const bones: Bone[] = [];
  rig.traverse((node) => {
    if (node instanceof Bone) bones.push(node);
  });

  let draw: (() => void) | undefined;

  const lab = createAnimationLab({
    title: "My game",
    canvas: renderer.domElement,
    afterRender: (callback) => {
      draw = callback;
    },
    characters: [
      {
        id: "hero",
        clips: () =>
          clips.map((clip) => ({
            id: clip.name,
            duration: clip.duration,
            seek: (seconds) => {
              mixer.stopAllAction();
              mixer.clipAction(clip).play();
              mixer.setTime(Math.min(seconds, clip.duration - 1e-4));
              rig.updateMatrixWorld(true);

              return threePose(bones);
            },
          })),
      },
    ],
  });

  let last = 0;
  renderer.setAnimationLoop((now) => {
    lab.tick(last === 0 ? 0 : (now - last) / 1000);
    last = now;
    renderer.render(scene, camera);
    draw?.();
    draw = undefined;
  });

  return () => lab.dispose();
};
```

For sprites, `spriteSheet(id, durationsMs, showFrame)` and `phaserClip` build the clip for you.

Give `createAnimationLab` the game canvas, a title and characters with stable IDs. Call `lab.tick(dtSeconds)` before rendering and `lab.dispose()` at shutdown. For WebGL, provide `afterRender(draw)` that calls draw immediately after the next render, before the framebuffer clears.

Return real game clips from each character's `clips()`. A clip supplies `id`, `duration` in seconds (0 for a held pose) and `seek(seconds)` that applies and returns an absolute pose including at the end of a cycle. Use `phaserClip` for variable holds and `threePose` after updating the rig's world matrices. A live scenario supplies `id` and `start()` and advances by the delta returned from tick. Replayable scenarios can implement seek by restoring a seed and stepping the simulation to the target time. Use `bakeClip` for motion made in code with springs, blends or physics: it records one run on a copy of the rig and seeks the recording. For a Three.js camera with OrbitControls, spread `threeViews` into the adapter for camera presets.

Set rig-specific limits for rotation, wrist deviation and elbow flexion using local signed angles in degrees. Identify foot contact windows in normalized cycle time. For in-place clips provide cumulative simulated travel in world metres. Use IK during stance and hip-driven FK for recovery. Counter-rotate the pelvis and torso, stabilize the head and offset shoulders, elbows and wrists for follow-through.

## Improve one movement

Use `&ui=0` for testing, hill climbing and recording. This keeps panels, buttons and debug overlays out of the footage while the browser API stays available. Use `&ui=1` to inspect the controls themselves. Wait for the viewer and substitute the IDs from the list.

```sh
vg playtest open 'http://localhost:5173/?viewer=1&ui=0'
vg playtest wait --fn '!!window.__ANIMATION_LAB__'
vg animation describe --json
vg animation inspect knight Running_B
vg animation analyze knight Running_B --json
vg animation capture knight Running_B --views Front,Side --out run.jpg
vg animation frame knight Running_B --at 0.18 --view Side --out contact.png
vg animation baseline knight Running_B --views Front,Side --out best.jpg
vg animation compare knight Running_B --views Front,Side --params '{"Travel speed multiplier":1.05}' --out trial.jpg --json
```

Inspect the contact sheet, normal-speed playback and gameplay view. For attacks, compare anticipation, contact and recovery with the real hit event. When a move looks light or like a puppet, open `&ui=1` and read the timeline's joint speed rows: the strike should start in the hips, then the chest, then the arm (`game-feel` → `references/body-weight.md`). For sprites, inspect silhouette and frame holds. Review unavailable checks explicitly. Save the best source and parameters separately from the browser's visual baseline.

Change one cause at a time. Recheck foot sliding, joint snapping, joint limits and loop pose and velocity. Use parameter names and ranges from `describe`. They stay active in the viewer until changed or reloaded. Compare `trial.before.jpg` and `trial.jpg` plus both reports with identical view order, viewport, seed and origin. For a live effect use `vg animation record mage cast-R --seconds 3 --out meteor.webm` in Battle Arena. Inspect the warning, impact and decay against the gameplay background. Check whether the target and next threat stay readable. Use a seeded replay for exact frame comparisons. Keep a candidate only when it improves the requested feel and preserves gameplay timing and mechanical correctness. Restore the previous best otherwise. Stop at the user's budget or after two attempts without improvement. Run `vg animation test` to check other clips. Report remaining failures, skipped live scenarios and missing measurements. Show before and after evidence.
