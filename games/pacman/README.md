# Pacman

Three.js maze chase restyled as a Baymax-like plush clinic, driven by webcam face control (open mouth to chomp, turn head to steer, via MediaPipe FaceLandmarker) with keyboard/touch/pad fallbacks; online multiplayer via `@vibedgames/multiplayer` shows other pacs in the same maze. Deployed at `pacman.vibedgames.com`.

## Develop

```bash
pnpm dev:pacman   # http://localhost:5186
pnpm --filter @repo/pacman typecheck   # tsrs --noEmit
pnpm --filter @repo/pacman test        # netcode and maze rules, headless
pnpm --filter @repo/pacman test:online # two real clients (party server on :8787, Chromium)
pnpm --filter @repo/pacman build       # vite build
pnpm --filter @repo/pacman preview     # vite preview
```

## Routes

| URL          | What                                  |
| ------------ | ------------------------------------- |
| `/`          | the game                              |
| `?room=name` | dev server only: play in a named room |
| `?auto`      | dev server only: an autopilot plays   |

## Controls

| Input                                               | Action               |
| --------------------------------------------------- | -------------------- |
| 📷 open mouth (Space, swipe ↑, pad A)               | chomp                |
| 📷 turn head (← →, swipe, pad d-pad/stick)          | turn                 |
| ↓ / swipe ↓                                         | reverse              |
| Shift (pad LB, touch 🤳)                            | selfie cam           |
| 🔊 button (title screen, pause)                     | mute                 |
| Escape (touch: the page's Pause)                    | pause                |
| R / click / tap / any swipe on a banner (pad Start) | restart              |
| tap the porthole                                    | face camera on / off |

On touch the porthole boots as a pill and the face camera starts on the tap that opens it — phones only grant `getUserMedia` inside a gesture, and nothing of the ~6 MB face stack is fetched until then.

Multiplayer: auto-joins the shared `pacman-v3` room (up to 4 players), solo fallback when the party server is unreachable. Every pellet and power heart is a first-come claim the party server decides, so the host has no edge and a late joiner reads the maze straight from the claims. Rival pacs report in server time and each plays back on a clock that learns its own route.

Power hearts draw a draining blush ring under Pacman (another heart refills the clock); quick pellet streaks show the pearl-chain counter; the music swells when a ghost closes in. First round shows a STEP/TURN coach card. A finished round (win or game over) shows a result card: score, best, ghosts chomped, maze left.
