# Changelog

## 0.3.0 — 2027-01-02

- Added: any number of sticks, by name. Each floats or sits at a `position`, and
  has its own `region`, `hint`, sizes, `scale` and `label`.
- Added: `releasedStick(id)` reports how a stick was held when its finger lifted,
  and `dragged` on the reading tells a tap from a drag.
- Added: `travelX` / `travelY` on a stick's reading, for turning a camera.
- Added: `render.sticks` gives each stick its own look, or `false` for none.
- Added: `overElement(element)` in the DOM adapter, a `region` that covers an
  HTML button.
- Added: `pointerCancel(id)` on the core. A touch the browser takes away, and
  `reset()`, no longer count as a release, so they fire nothing.
- **Breaking:** `sticks: [{ id: "move", … }]` replaces `stick: { … }`, and
  `sticks: []` replaces `stick: false`. `getStick()` still reads the first one.
- **Breaking:** aim buttons are gone: use a stick with a `position`. `getAim(id)`
  is `getStick(id)` and `releasedAim(id)` is `releasedStick(id)`.
- **Breaking:** `getStickLayout()` returns a list.

## 0.2.0 — 2027-01-02

- Added: a faint stick shows until the first use, then nothing is drawn unless a
  thumb is down. `stick.hint` places it, or `false` turns it off. Hide the
  overlay on menus with `setVisible(false)`, or the hint shows there.
- Added: `dir4` and `dir8` on `StickState`. They, `stickDirection4()` and
  `stickDirection8()` hold steady when the stick rests near a diagonal, for touch
  sticks and physical controllers.
- Changed: a dark edge around the stick, so it reads on pale backgrounds.
- **Breaking:** `getStickLayout()` replaces `getStickGeometry()`, and the
  `StickLayout` type replaces `StickGeometry`. It also returns the hint; check
  `active` for a thumb.
- **Breaking:** `visible` defaults to `"coarse"` instead of `"touch"`, so the
  controls show on a phone before the first tap.

## 0.1.5 — 2026-12-30

- Added: `render.label` on the Phaser adapter sets the button labels'
  `fontFamily`, and a fixed `size` if wanted, to match the game's own type.

## 0.1.4 — 2026-12-20

- Added: aim buttons. `aim: true | { radius, deadZone }` on a fixed button turns
  it into a drag-to-aim stick measured from where the finger landed. Read it with
  `getAim(id)` (live) and `releasedAim(id)` (the lift frame; a dead-zone release
  is a tap). Both adapters draw a drag ring and knob, `getButtonLayout()` reports
  the drag, and `AimOptions` / `AimState` are exported.

## 0.1.3 — 2026-09-10

- Added: `region` on the stick. `region: (point, viewport) => boolean` limits
  where a touch may anchor the stick (screen px); a touch outside it goes to the
  buttons or does nothing, so a missed button tap doesn't grab the stick.
- Added: `setVisible(boolean)` on both the Phaser and DOM adapters. Hides the
  overlay regardless of the `visible` policy — e.g. behind a start screen — and
  brings it back; input keeps working while hidden.

## 0.1.2 — 2026-08-15

- Fixed: the Phaser overlay drew where it was **not** hit-tested on any scene whose
  camera zoom is not 1. Buttons are positioned and hit-tested in canvas pixels, but
  the overlay was drawn with only `setScrollFactor(0)` — which cancels the camera's
  _scroll_ and nothing else, so it still rode the zoom. A fixed button could render
  far enough from its touch target to be a decoy: at zoom 0.82 one sat 65px from a
  52px hit circle, i.e. completely unhittable at the place it appeared. The overlay
  now counters the camera's zoom **and roll** every frame, and is drawn at
  `PRE_RENDER` rather than from `update()` so a camera moved later in the frame
  cannot leave it a frame behind. Games on a zoom-1 camera are unaffected.
- Added: `screenSpaceTransform()` / `screenSpacePosition()` (and the `CameraView` /
  `ScreenSpaceTransform` types) for games that draw their own screen-fixed objects
  through a zoomed camera.
- The Phaser peer range is now `>=3.53` — `Scenes.Events.PRE_RENDER` is required.

## 0.1.1 — 2026-07-13

- The package now imports under plain Node ESM. Relative imports carry explicit `.js`
  extensions, so the emitted `dist` re-exports `./core.js` rather than `./core` —
  extensionless specifiers are what `moduleResolution: "bundler"` emits, and Node ESM
  rejects them, so 0.1.0 failed with `ERR_MODULE_NOT_FOUND` on import. It went unnoticed
  because bundlers resolve extensionless imports happily and every consumer so far went
  through one. No API or behaviour change.

## 0.1.0 — 2026-07-11

- First npm release
- `VirtualGamepad` core: floating analog stick + fixed/"rest" action buttons, edge-triggered `justPressed`/`justReleased`, pointer reconcile for lost touch-ups
- Phaser adapter (`@vibedgames/gamepad/phaser`): scene-wired input + screen-fixed Graphics overlay, button labels, per-player `setTint`
- DOM adapter (`@vibedgames/gamepad/dom`): pointer-events-none overlay for Three.js/canvas games, interactive-element ignore list
- `PhysicalGamepad`: real controllers (Gamepad API, standard mapping) behind the same read API — bindings, `getStick` → `StickState`, analog `buttonValue`, injectable poll for headless tests; `isPadConnected()` helper
- Safe-area-aware button anchoring (notch / home indicator insets)
