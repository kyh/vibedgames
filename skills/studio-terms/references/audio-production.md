# Audio and production terms

## Audio

Owner: `audio`. Generation is `vg generate sound|music|speech`.

- **Spatial audio / HRTF**: sounds placed in 3D around the listener.
  `PannerNode` (`THREE.PositionalAudio`), `panningModel: "HRTF"` for headphone
  games, `"equalpower"` (cheaper) for many sources. Distance model inverse,
  `refDistance` ~ the size of the source's action.
- **Occlusion / obstruction**: a sound behind a wall is muffled (occlusion:
  fully blocked; obstruction: partly). Low-pass to ~800–1500 Hz and −6 to
  −12 dB when a ray from listener to source hits geometry; ease the change
  over ~100 ms.
- **Reverb zones / convolution reverb**: each space has its own reverb.
  `ConvolverNode` with an impulse response per zone, crossfaded at the
  boundary over ~0.5 s.
- **Doppler effect**: pitch rises as a source approaches and falls as it
  leaves. Web Audio has no Doppler; set `playbackRate` from the relative
  velocity, clamped to ±10–15%, on fast movers only (cars, projectiles).
- **Ambience beds**: continuous loops that make a place (wind, room tone,
  crowd), low in the mix, with no period you can hear and nothing in them the
  player will read as an event.
- **Randomized variation (pitch, volume)**: every repeated sound varies:
  shuffled bags of 3–8 takes, ±3–5% rate, ±1 dB.
- **Audio LOD**: far or minor sources simplify: fewer layers, no HRTF, no
  reverb send, or not played at all past a distance.
- **Adaptive / dynamic music**: music follows play: stems or layers faded in
  and out by intensity, transitions on bar lines (scheduled on the audio
  clock), stingers on big events.
- **Sound priority / voice limiting**: a cap on simultaneous sources (~24–32
  desktop, ~16 phones); when full, steal the quietest, lowest-priority voice
  with a 10–20 ms fade. The player's own actions are never stolen.

## Production and quality

Owners: `production` (rounds, register), `game-review` (the gate),
`playtest` (driving the build), `look` (references).

- **Look development**: defining the look on a small test scene before
  building content: lighting, materials, grade and lens locked against
  references, written on the look page.
- **Reference matching (photo targets)**: build against measured reference
  frames (luminance, palette, FOV), judged side by side under one camera.
- **A/B captures**: two builds or settings captured from the same camera,
  seed and moment, shown side by side. Every look or feel change is reported
  as an A/B, never one still.
- **Blind review**: the judge doesn't know which capture is which (the taste
  critic's blind lineup mixes the game's stills with reference stills).
- **Playtesting**: real play of the real build by someone who didn't build it:
  `vg playtest run`, the `game-review` panel, and a person before release.
- **Telemetry / heatmaps**: record events with positions (deaths, quits, time
  per room) and plot them. A death spike is a telegraphing or layout fault.
  In playtests, log to a file; in production only with consent and a privacy
  note.
- **Crash reporting**: catch `window.onerror`, `unhandledrejection` and WebGL
  context loss, and show the player a recovery path. Sending reports off the
  page needs the person's go-ahead and a privacy note.
- **Bisecting regressions**: find the commit that broke something by halving
  the range (`git bisect run` with a check script that exits non-zero on the
  fault).
