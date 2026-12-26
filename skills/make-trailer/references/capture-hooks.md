# Making a game filmable

Film and screenshot tests need the same thing: a take that repeats exactly,
at any speed, with any camera, and no stray HUD. Build these hooks into the
game itself, each off by default, each changing only what it declares, and
stripped from the public build (`import.meta.env.DEV` or a `?capture=1` flag
the production build ignores). `playtest` → `references/canvas-determinism.md`
covers the same ideas for tests.

## The checklist

1. **The host steps one clock.** In capture mode the game does not run on
   `requestAnimationFrame`. The capture calls `step(n)`, which advances
   the simulation by a fixed `dt` per output frame and renders once. No game
   code reads `performance.now()` or `Date.now()` directly; everything reads
   the game clock.
2. **One time scale, and every timer obeys it.** Hitstop, shake, camera
   lerps, particles, physics, tweens, emitters, flashes and audio scheduling
   all run on scaled game time, so quarter speed looks like the same effect
   slowed down. A timer that ignores the scale shows up as an effect that
   finishes early in slow motion.
3. **One seed makes a take repeat.** All randomness comes from a seeded PRNG
   (e.g. mulberry32). Same seed + clock + scripted input = same frames.
4. **Scripted input.** A take's input is data (`[{frame: 120, press:
   "jump"}, …]`) fed through the same input layer the player uses, not
   teleports or state pokes.
5. **A director camera that wins.** When set, it overrides gameplay and
   cutscene cameras. A cut resets camera history (no smoothing carried across
   shots, no motion blur or TAA history smeared from the last shot).
6. **A clean feed, element by element.** Each HUD element and world marker
   can be hidden on its own, and music and voice can each be muted, from the
   launch URL.
7. **Ready means resident.** One awaitable state (`__CAPTURE__.ready`) that
   is true only when every model, texture, shader and sound the scene needs is
   loaded and quality is locked. A load failure reports itself.
8. **Commands are acknowledged by frame.** Every request names the
   simulation frame it applies to, and the game answers with the frame it ran
   on, so the capture never guesses.
9. **A state probe.** On request the game reports camera, player, key enemy
   and objective positions in render space, from the same snapshot it drew,
   so you can check "hero in frame" by numbers.
10. **Audio per bus at simulation rate.** Stems for music, voice, effects
    and ambience, captured on the game clock (record the master tap from
    `make-audio` → `references/qa-without-ears.md` per bus, or log every sound
    event with its game time and rebuild the mix offline).

## A minimal capture API

```ts
// src/capture.ts — imported only when the capture flag is on
export type CaptureApi = {
  ready: Promise<void>;
  seed: (n: number) => void;
  timeScale: (s: number) => void;
  step: (frames: number) => number; // returns the frame it ended on
  camera: (path: CameraKey[] | null) => void; // null hands control back
  hide: (ids: string[]) => void; // HUD element ids, "music", "voice"
  input: (script: InputEvent[]) => void;
  probe: () => { frame: number; camera: number[]; player: number[]; enemies: number[][] };
};

declare global {
  interface Window {
    __CAPTURE__?: CaptureApi;
  }
}
```

## Frame-stepped capture to video

Real-time screen recording (`vg playtest record`) drops frames under load and
cannot do real slow motion. Step instead, and screenshot every frame with
`vg playtest` (agent-browser; `vg` installs it and its browser on first use).
Capture has no hosted route: it runs on this machine.

```bash
vg playtest open "http://localhost:5173/?capture=1&seed=7"
vg playtest set viewport 1920 1080
vg playtest eval "__CAPTURE__.ready"   # waits until every asset is resident

rm -rf take-03 && mkdir take-03         # a take's folder holds only its frames
for i in $(seq 0 359); do
  printf '["eval","__CAPTURE__.step(1)"],["screenshot","take-03/%06d.png"],' "$i"
done | sed 's/^/[/; s/,$/]/' | vg playtest batch --bail
```

`batch` reads the JSON list of commands from stdin and runs the whole take in
one browser call (about 40 ms a frame for a light scene). Each `eval` waits for
a returned promise, so an async `step` works too, and prints the frame `step`
returned, which is the acknowledgement checklist item 8 asks for. Screenshots
read the composited page, so the renderer needs no `preserveDrawingBuffer`;
the one-frame proof below catches a renderer that disagrees. On Linux or
Windows a WebGPU canvas screenshots black headless: open with
`vg playtest --headed open …` (`playtest` → `references/canvas-determinism.md`).

Then encode the folder as H.264 (`--crf 14` for a master), on this machine
when ffmpeg is installed, else hosted:

```bash
vg asset frames-to-video --frames_url ./take-03/ --fps 60 --crf 14 --out ./trailer/take-03 --json
```

Install ffmpeg for real takes. The hosted fallback packs the folder as one
uncompressed tar and takes at most 200 MB, which 1080p PNG frames pass in a
few seconds of footage; hosted, capture short takes or JPEG frames
(`vg playtest --screenshot-format jpeg --screenshot-quality 95 batch --bail`,
with `.jpg` names).

For a slow-motion span, set `timeScale(0.25)` and keep stepping: four times
the frames, every one real.

## Before batching

- Prove the capture tool on one frame: compare it with what the screen shows,
  check colour (sRGB) and that the first frame isn't black.
- A capture proves its own label: log the build, seed, camera and frame with
  every file, and reject frames where the probe says the hero is off screen.
- Batch every shot for one look into one job; don't open more browsers than
  the GPU can hold.
