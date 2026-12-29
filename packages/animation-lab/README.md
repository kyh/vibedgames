# @vibedgames/animation-lab

Give a browser game a lazy-loaded `?viewer=1` page. The game supplies the real assets, camera, renderer and gameplay timing. The lab owns clip time, diagnostics, controls and the browser API. The viewer loads React, Base UI and @use-gesture/react on demand. Games can use any renderer and do not need to mount a React app.

## Connect a game

Install with `npm install @vibedgames/animation-lab` after release, or use `workspace:^` in this monorepo. In the game's viewer branch, dynamically import the viewer module after the game has loaded its assets. Keep this branch separate from normal gameplay.

```ts
import { createAnimationLab, spriteSheet } from "@vibedgames/animation-lab";

const lab = createAnimationLab({
  title: "Practice stage",
  canvas,
  characters: [
    {
      id: "runner",
      clips: () => [
        spriteSheet("run", [100, 75, 125, 100], (i) => sprite.setFrame(i)),
        { id: "attack", start: () => resetAndAttackDummy() },
      ],
    },
  ],
});

function update(deltaSeconds) {
  const elapsed = lab.tick(deltaSeconds);
  advanceLiveSimulation(elapsed);
  render();
}
```

Use one clock per character. Stop the engine's automatic clip player during absolute seeking. Call `lab.dispose()` on scene shutdown. A live scenario runs its `start` callback each time it is selected or restarted. Keep simulation updates separate from clip playback. For deterministic scenarios, use `replayClip(id, { duration, timestep, reset, step, sample })`. Each seek restores your seeded checkpoint and steps to the requested time. Avoid seeking a live simulation that cannot reproduce a pose.

When a pose depends on springs, blends or physics, use `bakeClip(id, { duration, timestep, nodes, record, sample })`. It runs the motion once on a throwaway copy of the rig, then seeks between the recorded steps, so scrubbing and the sweep stay fast. `record` starts a run and returns `{ nodes, step }`, with its nodes in the same order as the `nodes` on screen. Settle the motion before returning, for whole cycles if the clip loops. Keep each run repeatable: seed its random draws.

```ts
bakeClip("run", {
  duration: 0.6,
  timestep: 1 / 120,
  nodes: [shown.root, ...shown.bones],
  record: () => {
    const actor = createRig();
    return { nodes: [actor.root, ...actor.bones], step: () => actor.update(1 / 120) };
  },
  sample: () => {
    shown.root.updateMatrixWorld(true);
    return threePose(shown.bones);
  },
});
```

For a Three.js camera with OrbitControls, spread `threeViews(camera, controls, { target, distance, facing })` into the adapter. It supplies the camera presets, `saveView` and `project`. Around each render, call `const settle = stage.follow(height)` and then `settle()` to keep a jump in frame with the ground below it.

For WebGL, register `afterRender(draw)` to invoke the callback after the next render in the same task. Use an origin-clean canvas. Captures include the game canvas, excluding DOM panels and other canvas layers. Video requires MediaRecorder and canvas captureStream. Keep the viewer tab active during capture.

## Inspect a movement

The viewer is laid out like an animation editor, with the game in the middle:

- **Actions**, on the left, picks the character and lists its actions. Each action group is its own section that folds.
- **Inspector**, on the right, holds speed, stage controls, diagnostics and captures. Its foot resets the stage and playback, resets the layout and saves a screenshot.
- **Timeline**, along the bottom, has playback and one row per kind of evidence: events, sprite frames, foot contacts, joint speed and, after **Run checks**, failed checks. Drag the playhead to scrub. Click an event or a failed check to jump to it. Drag either end of the clip bar to loop just that part, and use the button beside **Clip** to loop all of it again. A live scenario has no timeline, only playback.

The timeline shows a clip's timing. Change the motion itself in game source.

Drag the edge between a panel and the game to resize it. Double-click that edge to restore its size. Hide a panel with the button in its header and reopen it from the same edge. **Reset layout** restores sizes, visibility and sections, and clears this game's saved layout. Your selected animation, playback settings and baselines stay intact.

The browser remembers the layout per game in local storage. Desktop and mobile keep separate visibility settings. On small screens, open actions or the inspector with its corner button, one at a time. Drag a numeric field to scrub or click its value to type a precise number.

Deep link with `?viewer=1&char=runner&clip=run`. Use left and right arrows to switch characters, up and down to change actions. Step by authored sprite holds or 1/60 second for continuous poses. Select a failure to jump to its worst sample. Save a baseline, edit the game, reopen the same character and clip on the same origin and compare. The baseline stores a JPEG sheet and report in local storage. Save the corresponding source separately.

```sh
vg playtest open 'http://localhost:5173/?viewer=1&ui=0'
vg playtest wait --fn '!!window.__ANIMATION_LAB__'
vg animation describe --json
vg animation inspect runner run
vg animation analyze runner run --json
vg animation capture runner run --out run.jpg
vg animation frame runner run --at 0.18 --out contact.png
vg animation record runner attack --seconds 2 --out attack.webm
vg animation baseline runner run --out original.jpg
vg animation compare runner run --out candidate.jpg --json
vg animation test
```

Automated browsers reporting WebDriver and `vg animation` commands use a clean stage by default. Add `&ui=0` to start clean before recording in any browser, or `&ui=1` to test the controls. A clean stage leaves saved layouts untouched. Mark diagnostic toggles with `overlay: true` and supply `hideOverlays()` for game-specific HUD layers. Call `lab.prepareCapture()` to switch an existing viewer to a clean stage until reload.

Commands use the current playtest session. Each has its own flags in `vg animation <command> --help`. `test` checks every clip, exits 1 for failed checks and lists skipped live scenarios. A clip that throws is reported as a failed `clip-error` and the sweep carries on. Review unavailable checks separately. The browser exposes `window.__ANIMATION_LAB__` with `describe`, `list`, `select`, `state`, `play(false)`, `seek(seconds)`, `step(1)`, `setLoop`, `setRange([from, to])`, `setSpeed`, `view`, `sample`, `analyze(profile)`, `guidance`, `testAll`, `setParameters`, `screenshot`, `record(seconds, { character, clip })`, `onionSkin`, `captureContactSheet(views)`, `baseline(views)` and `compare(views)`. Await captures sequentially. While `busy()` is true, overlapping captures and scene edits reject. Recording with a selection restarts the action after the recorder starts. Without a selection it records current playback. Changing a parameter updates the game via its setter. Persist accepted values in game source.

## Supply evidence for skeletal checks

Return a fresh pose from `seek(seconds)` at every time including the exact end before wrapping. Supply local unit quaternions in XYZW order and world joint points in metres, Y up. For in-place locomotion add cumulative world displacement as `travel`. Leave it out for baked world motion. Report signed rig-specific joint angles in degrees as `angles`. Use matching keys in `profile.limits`. A gait declares speed in m/s, cadence in steps/min, stride in metres per two steps and lean in degrees. The speed check validates the declared cadence and stride. Lean is an authoring target.

Give a held pose `duration: 0`. It can be shown and captured, and its motion checks report as unavailable. Set `profile.loop` only for intentional loops. Prefer explicit stance intervals, for example `contacts: { footL: [[0, 0.32]] }` in normalized cycle time. Split intervals at the seam. With only `feet: ["footL"]` the lab estimates contacts near each foot's minimum height. Inspect these estimates before adjusting animation. Default review thresholds are 2 cm horizontal drift, 1440°/s peak joint speed, and 3° seam rotation. Seam velocity compares the loop point with the clip itself: it fails when a joint changes speed there by over 120°/s and by over 1.5 times its sharpest change inside the clip. Set `profile.seamVelocity` in °/s for a fixed limit. Calibrate per movement. Impacts and stylized poses may exceed them deliberately.

## Compare art direction and effects

Use `describe` to discover camera presets, clip kinds and numeric controls. For a seekable clip, match camera, viewport, seed and time across revisions. Inspect full-resolution PNGs for edges and contrast, contact sheets for spacing, and recordings for motion. For live scenarios use `record` and compare the same event in each take. If you need repeatable timing, expose a seeded `replayClip`. Frame sampling can miss brief events.

In Battle Arena, try one change at a time in the same viewer session.

```sh
vg animation baseline knight Running_B --views Front,Side --out best.jpg
vg animation compare knight Running_B --views Front,Side --params '{"Travel speed multiplier":1.05}' --out trial.jpg --json
vg animation record mage cast-R --seconds 3 --out meteor.webm
```

Compare writes `trial.before.jpg` and `trial.jpg` with both reports on stdout. Baselines are keyed by game title, character, clip and ordered view names within the origin. Omitting views uses the current camera. Implement `saveView()` to return a callback that restores manual orbit and zoom after a multi-view sheet. Supply `onEscape()` for a game-specific exit shortcut.

## Examples in the repository

- Lunerfall uses `phaserClip` with retimed attack frames, strike markers and reach overlays.
- Battle Arena uses `threePose` after updating world matrices. Try `?viewer=1&char=knight&clip=Running_B` with Trails, Skeleton and Side. Running clips use the champion's base speed and estimated foot contacts. One stage unit is treated as one metre.
- MOBA keeps real combat in live scenarios. Use the faction switch and cast spells against the dummy. Review recordings for effects that depend on simulation state.
- Riftveil bakes procedural motion with `bakeClip`: springs, foot IK and captured casts. Its toes are the contact points and its joint limits come from the game.
- Strikeforce shows each soldier twice over: the source clips from the model file, and what the game makes of them once they are blended, aimed and turned into a ragdoll. Compare `jog` with `jogging`.
- Showdown bakes its champions' attacks, supers and dodges from the match code, on the game's own renderer.
