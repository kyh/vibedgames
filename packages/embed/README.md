# @repo/embed

What every example game needs and none should write twice: the postMessage
bridge to the page that wraps it, the pause menu, the mute button, saved
settings, the WebGL notices and the trailer screen. Online rooms are
[`@vibedgames/multiplayer`](../multiplayer).
Internal (not published).

The wrapper is the web app's player chrome
(`apps/web/src/components/game/game-chrome.tsx`); the game side is wired into
every example game under [`games/`](../../games).

## Game side

```ts
import { notifyGameStarted, setPauseHandlers } from "@repo/embed";

// When active play begins (past menus/start screens). Safe to call every
// round/serve/respawn — deduped until the wrapper pauses the game.
notifyGameStarted();

// Optional: let the wrapper's pause request actually freeze your game.
// Skip this for wall-clock (Date.now) driven sims and live online sessions —
// the built-in PAUSED overlay still shows; the sim just keeps running.
setPauseHandlers({
  onPause: () => game.loop.sleep(),
  onResume: () => game.loop.wake(),
});
```

On a pause request the package shows a full-screen "PAUSED — resume" overlay.
Clicking it (or releasing any key) hides the overlay, calls `onResume`, and
re-sends `game-started` so the wrapper can tuck its chrome away again.

Everything no-ops when the game runs standalone: at its own origin, in a native
shell, or framed by anything other than the wrapper, which names its iframe
`WRAPPER_FRAME_NAME` so the game can tell.

Games draw no pause button of their own: Escape pauses, and the wrapper's
Pause button covers touch.

## Mute buttons on the title screen and the pause menu

Games start muted until the player turns sound on (the choice is saved), and
have no mute key. Every game shows a speaker button on its title or home
screen, and its pause menu shows one too when `createPauseShell` gets `mute`:

```ts
import { createSoundToggle } from "@repo/embed";

createSoundToggle(titleEl, { className: "my-sound", mute });
```

`createMuteSetting` remembers the choice, muted until the player says
otherwise. The game wraps it to apply the choice to its own audio:

```ts
import { createMuteSetting } from "@repo/embed";
import type { MuteAccessor } from "@repo/embed";

const saved = createMuteSetting("my-game"); // stored under `my-game:sound`

const mute: MuteAccessor = {
  get: saved.get,
  set: (muted) => {
    saved.set(muted);
    applyLevel(muted); // and resume the AudioContext when unmuting
  },
};
```

It sits in the top-right corner of `titleEl` (which must be positioned) until
the game's CSS moves or restyles it through `className`. It redraws when the
pause menu flips the sound, keeps its tap from reaching the game, and drops focus
after a click so the next Space plays instead of muting again. Unmuting from it is a
user gesture, so `set` should also resume the game's AudioContext.

## Overlays that a tap dismisses

Any full-screen overlay a player taps away — the pause overlay, a game's own
start screen — must be sealed, or the game underneath acts on that same tap:

```ts
import { sealPointerEvents } from "@repo/embed";

sealPointerEvents(startEl); // before wiring its own dismissal handler
```

`createPauseShell` and `createSoundToggle` already do this for themselves.
The two leaks it closes, and why `preventDefault()` on the dismissal handler is
not one of the answers, are in [`src/pointer-seal.ts`](./src/pointer-seal.ts).

## Saved settings and best scores

`readStored`, `writeStored` and `clearStored` wrap `localStorage`, which can
throw in private windows and sandboxed frames; a refusal reads as nothing
saved. `readStoredScore(key)` reads a best score, 0 when there is none.

## The first paint

A game that builds its scene before it draws anything is a blank page for as
long as that takes: nine seconds for Flockfort on a slow phone. So the title
screen lives in the game's `index.html`, and the code takes it over:

```ts
import { inPage, nextPaint } from "@repo/embed";

const play = inPage(".play", HTMLButtonElement); // written in index.html, disabled

await document.fonts.load("800 40px 'Baloo 2'", "Flockfort");
await nextPaint(); // the title is on screen; now hold the main thread
buildScene();

// in the first animation frame, once it has drawn:
container.hidden = false;
play.disabled = false;
```

- Keep `#game` `hidden` until that frame, so an undrawn canvas never covers the
  page, and give `body` a colour or a tiny blurred picture of the scene.
- Give `document.fonts.load` the words it is for. Without them it asks for a
  space, which every alphabet of a `@fontsource` family holds, so all of them
  download.
- What the title doesn't show is made after it (`whenIdle` in Flockfort).

`src/first-paint.test.ts` fails for a game whose page is empty until its code runs.

## WebGL that is missing or taken away

```ts
import { requireWebGL, watchContextLoss } from "@repo/embed";

requireWebGL(); // before building the renderer: shows a notice and stops the boot
watchContextLoss(renderer.domElement); // the same notice, mid-game
```

In a Phaser game the canvas is `game.canvas`. Tetris and Crazy Waymo handle a
lost context themselves.

## Trailer screen

`@repo/embed/trailer` runs a `?trailer=1` page: letterbox, captions, fades,
the sound prompt, looping and Escape. The game passes its scenes to
`runTrailer`.

## Wrapper side

```ts
import { isGameStartedMessage, requestGamePause } from "@repo/embed/host";

window.addEventListener("message", (event) => {
  if (isGameStartedMessage(event.data)) hideChrome();
});

// e.g. from a pause button
requestGamePause(iframe.contentWindow);
```

## Which games can actually freeze

`setPauseHandlers` is opt-in per game because freezing is not always correct:

| Game shape                     | Pause handlers                            |
| ------------------------------ | ----------------------------------------- |
| Offline, sim-clock driven      | wire them — the sim really stops          |
| Wall-clock (`Date.now`) driven | skip — the sim would jump on resume       |
| Live online session            | skip — the room keeps running without you |

Skipping still shows the PAUSED overlay; only the freeze is declined.
