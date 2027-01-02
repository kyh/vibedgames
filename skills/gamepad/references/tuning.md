# Tuning, visibility and the raw core

## Tuning

```ts
attachVirtualGamepad(this, {
  sticks: [
    {
      id: "move",
      radius: 64, // drag distance (px) that maps to full magnitude
      deadZone: 8, // no thrust / no re-aim within this drag (parked thumb)
      // baseRadius: 64, // ring drawn, when it should differ from the drag
      knobRadius: 26, // visual puck size
      // scale: ({ width }) => (width > 900 ? 1.4 : 1), // every size at once, e.g. on tablets
      // position: ({ height }) => ({ x: 110, y: height - 110 }), // fixed instead of floating
      // hint: ({ width, height }) => ({ x: width * 0.2, y: height * 0.6 }), // first-use hint; false for none
      // region: ({ x }, { width }) => x < width * 0.5, // which touches it takes (SKILL.md → Touch routing)
      // label: "✛", // text on the knob
    },
  ],
  // sticks: [],   // no stick (buttons-only)
  // extraPointers defaults to one per button and stick plus a spare
  // visible: "touch", // wait for the first touch (default "coarse": shown on phones and tablets)
  render: {
    depth: 95, // above the world, below a DOM HUD
    tint: 0xffffff, // knob + button color
    blendMode: Phaser.BlendModes.ADD, // ADD glows on dark scenes; NORMAL for bright
    // sticks: { aim: { tint: 0xff5533 }, look: false }, // per stick; false draws nothing
  },
});

// Recolor at runtime (e.g. to the local player's color), e.g. each frame:
this.gamepad.setTint(this.myPlayerColor());
```

In the DOM adapter a stick's look is CSS added to the default:
`render: { sticks: { aim: { base: "border-style:dashed", knob: "background:#f53", idleOpacity: 0.4 } } }`.
`var(--vg-tint)` is the current tint.

Pass `render: false` to suppress the built-in renderer and draw it yourself
from `gamepad.pad`: `getStickLayout()` lists each stick there is something to
draw for, with its base and knob positions, and `active: false` for a hint or a
fixed stick at rest (draw it fainter); `getButtonLayout()` gives the buttons.

`setVisible(false)` (either adapter) hides the overlay regardless of the
`visible` policy — behind a start screen, say — and input keeps working while
hidden.

## Visibility

By default the overlay shows on phones and tablets before the first touch:
buttons that don't exist until you touch the screen are undiscoverable. Desktop
with a mouse never sees it. `visible: "touch"` waits for the first touch, and
`visible: "always"` shows it everywhere.

## Framework-agnostic core (custom routing / custom renderer)

Reach for the raw core only when the DOM adapter doesn't fit (custom event
sources, in-engine rendering). Coordinates are **CSS pixels** — use
`clientX/clientY`, never `offsetX` against `canvas.width` (a HiDPI canvas
buffer is larger than its on-screen size, which mis-anchors fixed buttons).

```ts
import { VirtualGamepad, safeAreaInset, stickDirection8 } from "@vibedgames/gamepad";

const pad = new VirtualGamepad({ buttons: [{ id: "jump" }] });
pad.setViewport(window.innerWidth, window.innerHeight, safeAreaInset()); // re-call on resize

window.addEventListener("pointerdown", (e) => pad.pointerDown(e.pointerId, e.clientX, e.clientY));
window.addEventListener("pointermove", (e) => pad.pointerMove(e.pointerId, e.clientX, e.clientY));
window.addEventListener("pointerup", (e) => pad.pointerUp(e.pointerId));
window.addEventListener("pointercancel", (e) => pad.pointerCancel(e.pointerId)); // fires nothing

// each frame:
pad.reconcile([...activePointerIds]); // drop touches whose up was missed
pad.nextFrame(); // publish button edges, stick releases and travel
const stick = pad.getStick();
const dir = stickDirection8(stick); // 8-way, or stickDirection4 for grids
const jumping = pad.isButtonDown("jump");
// …then render the overlay yourself from pad.getStickLayout()/getButtonLayout().
```

## Drawing your own screen-fixed objects through a zoomed camera

`setScrollFactor(0)` cancels the camera's scroll and nothing else — a zoomed
or rolled camera still transforms the object. The Phaser adapter counters that
itself every frame (drawn at `PRE_RENDER` so a camera moved later in the
frame can't leave it a frame behind). For your own HUD objects (import these
from `@vibedgames/gamepad/phaser`),
`screenSpaceTransform(cameraView(scene.cameras.main))` gives the
position/rotation/scale under which local coordinates are canvas pixels, and
`screenSpacePosition(transform, x, y)` places a sibling object at canvas point
(`x`, `y`).
