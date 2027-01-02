# @vibedgames/gamepad

On-screen touch controls for browser games — any number of analog
sticks plus action buttons. Framework-agnostic core, with drop-in adapters that wire the
input and render the overlay for you: a [Phaser](https://phaser.io) adapter
(`@vibedgames/gamepad/phaser`) and a DOM adapter (`@vibedgames/gamepad/dom`)
for everything else — Three.js, raw canvas, plain pages.

## Install

```sh
npm install @vibedgames/gamepad
```

## Phaser quickstart

```ts
import { attachVirtualGamepad } from "@vibedgames/gamepad/phaser";

// in your scene's create():
this.gamepad = attachVirtualGamepad(this, {
  // a "rest" button (no position) — any finger that isn't on a stick fires:
  buttons: [{ id: "fire" }],
  onFirstTouch: () => this.hint?.remove(),
});

// in your scene's update():
this.gamepad.update(); // reconcile stale touches + redraw the overlay

const stick = this.gamepad.getStick();
if (stick.active && !stick.inDeadZone) {
  this.steer(stick.angle, stick.magnitude); // radians, 0–1 thrust
}
if (this.gamepad.isButtonDown("fire")) this.shoot();
```

### Sticks

A game lists as many sticks as it wants and decides what each one does. No stick
is the "left" or "right" one. Leave `sticks` out and you get one, `"move"`.

```ts
attachVirtualGamepad(this, {
  sticks: [
    { id: "move", region: ({ x }, { width }) => x < width / 2 },
    { id: "aim", region: ({ x }, { width }) => x >= width / 2 },
    { id: "grenade", position: ({ width, height }) => ({ x: width - 70, y: height - 70 }) },
  ],
});
```

Each touch goes to the first free stick, in that order, whose `region` holds it.

- **Floating** (the default): the base appears where the finger lands and stays
  there until it lifts, even when the finger runs past its edge. It is invisible
  unless a finger is on it, so it never covers the game.
- **Fixed**: give it a `position`. It is always drawn there, and a touch inside
  its ring takes it. The drag counts from where the finger landed, so an
  off-centre touch never lurches.

Read one by id. `getStick()` with no id reads the first.

| You want                | Read                                                                          |
| ----------------------- | ----------------------------------------------------------------------------- |
| Move, steer             | `getStick("move")`: `angle`, `magnitude` 0–1, `inDeadZone`                    |
| Walk on a grid          | `stickDirection4(getStick("move"))`                                           |
| Aim while held          | `getStick("aim")`: `active && !inDeadZone`, then `angle`                      |
| Fire or cast on release | `releasedStick("aim")`: set only on the frame the finger lifts                |
| Tap to auto-aim         | that release with `dragged` false                                             |
| Cancel a shot           | that release with `dragged` true and back `inDeadZone`                        |
| Turn a camera           | `getStick("look")`: add `travelX`, `travelY`, the finger's move in this frame |

| Option                     | Default                                                        |
| -------------------------- | -------------------------------------------------------------- |
| `radius`                   | 64: the drag that gives full magnitude                         |
| `deadZone`                 | 8                                                              |
| `baseRadius`, `knobRadius` | `radius`, 26: what is drawn                                    |
| `scale`                    | `(viewport) => number`, multiplies every size (tablets)        |
| `region`                   | anywhere, or the ring of a fixed stick                         |
| `position`                 | none: the stick floats                                         |
| `hint`                     | the first stick hints in the bottom-left corner, others do not |
| `label`                    | none: text on the knob                                         |

The **hint** is a faint stick that shows a floating one exists, until the player
first drags it. Keep it off your HUD with `hint: (viewport) => ({ x, y })`.
Return null, or pass `false`, for none.

The mouse is ignored on purpose, so a desktop build keeps whatever controls it
already had — the gamepad is purely the touch overlay. `isTouch` flips true the
first time a finger lands.

## DOM quickstart (Three.js, canvas, anything)

Same controller, rendered as positioned DOM elements in a
`pointer-events: none` overlay — it never steals taps from your HUD. Touches
on interactive elements (`button`, `a`, inputs, `[data-gamepad-ignore]`) are
left to the page.

```ts
import { attachDomGamepad } from "@vibedgames/gamepad/dom";

const gamepad = attachDomGamepad({
  buttons: [
    {
      id: "jump",
      label: "JUMP",
      position: (v) => ({ x: v.width - 72 - v.inset.right, y: v.height - 72 - v.inset.bottom }),
    },
  ],
});

// in your game loop:
gamepad.update();
const stick = gamepad.getStick();
if (gamepad.justPressed("jump")) jump();
```

Give your game surface `touch-action: none` so the browser delivers moves
instead of scrolling. `setTint` takes a CSS color here (`"#22d3ee"`).

### Fixed buttons (e.g. a bomb button)

Give a button a `position` resolver to pin it on-screen; it re-anchors on
resize. The resolver's viewport includes safe-area insets (`inset.top/right/
bottom/left` — notch and home indicator, zeros elsewhere; requires
`viewport-fit=cover` in your viewport meta tag on iOS). Use `onButtonDown` or
`justPressed(id)` for edge-triggered actions (place a bomb once per tap) and
`isButtonDown` for held input.

```ts
attachVirtualGamepad(this, {
  buttons: [
    {
      id: "bomb",
      label: "💣",
      position: ({ width, height, inset }) => ({
        x: width - 80 - inset.right,
        y: height - 80 - inset.bottom,
      }),
      radius: 48,
    },
  ],
  onButtonDown: (id) => {
    if (id === "bomb") this.placeBomb();
  },
});
```

Buttons with a `label` render it (text in the DOM adapter, a `Text` object in
Phaser). Both adapters show them on phones and tablets before the first touch,
because an invisible button is undiscoverable: call `setVisible(false)` while a
menu is up, or pass `visible: "touch"` to wait for a touch.

### Sticks on your own buttons (DOM)

An HTML button can be dragged to aim: put a stick over it and let it through
`ignore`, since touches on buttons are left to the page by default.

```ts
import { attachDomGamepad, overElement } from "@vibedgames/gamepad/dom";

attachDomGamepad({
  ignore: (target) => target !== canvas && target !== superButton,
  render: { sticks: { super: false } }, // the button is already drawn
  sticks: [{ id: "super", region: overElement(superButton) }, { id: "move" }],
});
```

### Grid movement

For tile-based games, snap the stick to a direction:

```ts
import { stickDirection4 } from "@vibedgames/gamepad/phaser";

const dir = stickDirection4(this.gamepad.getStick()); // "up" | "down" | "left" | "right" | null
if (dir) this.step(dir);
```

The direction is steady: a thumb trembling on a diagonal keeps the one it had.
`stickDirection8` does the same for eight directions.

### Rendering

The Phaser adapter draws the sticks + fixed buttons into a screen-fixed
`Graphics` object. Tune it with `render: { depth, tint, blendMode, label }`, recolor at
runtime with `setTint(0xff00aa)`, and hide it behind a start screen with
`setVisible(false)` (input keeps working).

Each stick can have its own look, or none, by id:

```ts
// Phaser
render: { sticks: { aim: { tint: 0xff5533 }, look: false } }

// DOM: CSS added to the default look
render: {
  sticks: {
    aim: {
      base: "background:none;border:2px dashed #123",
      knob: "background:url(/crosshair.svg) center/cover;border:0",
      idleOpacity: 0.4, // the hint, or a fixed stick at rest
    },
  },
}
```

Or pass `render: false` and draw everything yourself from `gamepad.pad`:
`getStickLayout()` lists the sticks there is something to draw for, and
`getButtonLayout()` lists the buttons.

## Framework-agnostic core

The `VirtualGamepad` class has no engine dependency — feed it raw pointer
events in screen-space (CSS pixel) coordinates and read the state back. Most
non-Phaser games want `attachDomGamepad` instead; drive the core directly only
for custom event routing or a custom renderer.

```ts
import { VirtualGamepad, safeAreaInset } from "@vibedgames/gamepad";

const pad = new VirtualGamepad({ buttons: [{ id: "jump" }] });
pad.setViewport(window.innerWidth, window.innerHeight, safeAreaInset());

// clientX/clientY, NOT offsetX or canvas.width — the pad works in CSS pixels,
// and a HiDPI canvas's buffer size is larger than its on-screen size.
window.addEventListener("pointerdown", (e) => pad.pointerDown(e.pointerId, e.clientX, e.clientY));
window.addEventListener("pointermove", (e) => pad.pointerMove(e.pointerId, e.clientX, e.clientY));
window.addEventListener("pointerup", (e) => pad.pointerUp(e.pointerId));
window.addEventListener("pointercancel", (e) => pad.pointerCancel(e.pointerId));

// each frame:
pad.nextFrame(); // publish justPressed/justReleased edges, stick releases and travel
const stick = pad.getStick();
const jumping = pad.isButtonDown("jump");
```

Touch `up` events can go missing (finger slides off the canvas, tab switch) —
call `pad.reconcile(liveIds)` each frame with the pointer ids you know are
down, or `pad.reset()` on blur, like the adapters do.

### Touch routing

Each `pointerDown` is routed in order:

1. **Fixed buttons** — a touch inside a button's circle presses it.
2. **Sticks**, in the order listed — the first free one whose `region` holds the
   touch takes it.
3. **A "rest" button** (a button with no `position`) — catches everything else.

This covers twin sticks, a stick + a rest "fire" button (any second finger
shoots), and a stick + a fixed action button.

## Physical controllers

`PhysicalGamepad` reads real controllers (the
[Gamepad API](https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API),
standard mapping, first connected pad wins) with the same read API as the
virtual pad, so one code path serves both. Bind your game's action ids to
physical buttons and poll once per frame:

```ts
import { PhysicalGamepad, stickDirection4 } from "@vibedgames/gamepad";

const pad = new PhysicalGamepad({
  bindings: { jump: ["a"], dash: ["b", "rb"] },
  onConnect: () => showToast("🎮 controller connected"),
});

// in your game loop:
pad.update();
const dir = stickDirection4(pad.getStick()); // left stick; getStick("right") too
const jumped = vpad.justPressed("jump") || pad.justPressed("jump");
```

Raw button names (`"a"`, `"rt"`, `"up"`, …) work without a binding, and
`buttonValue("rt")` exposes analog trigger values for driving games.
`isPadConnected()` is a standalone check for UI ("show controller hints only
when a pad is plugged in"). Everything is poll-based — no listeners, no DOM —
and the pad source is injectable (`poll`) for headless tests.

## Related

- [`@vibedgames/multiplayer`](https://www.npmjs.com/package/@vibedgames/multiplayer) — real-time multiplayer for browser games (framework-agnostic core + React hooks). Pairs naturally: recolor the joystick/buttons per player with `setTint`.

## License

MIT
