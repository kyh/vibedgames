# Tetris

3D Three.js tetris in an 8×8×12 well where the camera is gameplay — lean in front of the webcam to orbit the view, twist to rotate pieces, T-pose for a power sweep (MediaPipe PoseLandmarker), with full keyboard/touch/pad fallbacks; cleared layers collapse as physics debris (cannon-es). Single-player. Deployed at `tetris.vibedgames.com`.

## Develop

```bash
pnpm dev:tetris   # http://localhost:5187
pnpm --filter @repo/tetris typecheck   # tsrs --noEmit
pnpm --filter @repo/tetris build       # vite build
pnpm --filter @repo/tetris preview     # vite preview
pnpm --filter @repo/tetris test        # headless game-core smoke checks (scripts/smoke.ts, no three.js)
```

## Routes

| URL | What     |
| --- | -------- |
| `/` | the game |

## Controls

| Input                                           | Action      |
| ----------------------------------------------- | ----------- |
| ←→↑↓ / 📷 lean (touch drag, pad stick/d-pad)    | move        |
| R / 📷 twist (pad A)                            | rotate      |
| Q / E (pad LB/RB)                               | turn view   |
| Space (pad B)                                   | hard drop   |
| Shift (pad LT/RT)                               | soft drop   |
| C (pad X)                                       | hold piece  |
| F / 📷 T-pose (pad Y)                           | power sweep |
| V                                               | recenter    |
| Escape / P (touch: the page's Pause, pad START) | pause       |
| 🔊 button (title screen, pause)                 | mute        |

On a coarse pointer the six labelled circles (DROP / ROT / HOLD / PWR / ↺ ↻) plus a
floating stick cover every verb, the page's Pause button pauses, and the
webcam is opt-in — the panel reads "tap to play with the camera" and only then are the
camera requested and MediaPipe loaded.
