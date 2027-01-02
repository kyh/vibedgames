# Recipes

## Phaser quickstart (one stick, any other finger fires)

```ts
import { attachVirtualGamepad } from "@vibedgames/gamepad/phaser";

class GameScene extends Phaser.Scene {
  private gamepad!: ReturnType<typeof attachVirtualGamepad>;

  create() {
    this.gamepad = attachVirtualGamepad(this, {
      buttons: [{ id: "fire" }], // rest button: any non-stick finger fires
      onFirstTouch: () => this.hint?.destroy(),
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.gamepad.destroy());
  }

  update() {
    this.gamepad.update(); // once per frame: reconciles lost touches + publishes edges

    const stick = this.gamepad.getStick();
    if (stick.active && !stick.inDeadZone) {
      this.steer(stick.angle, stick.magnitude); // radians, 0–1
    }
    if (this.gamepad.isButtonDown("fire")) this.shoot();
  }
}
```

## Phaser recipe: grid game (joystick → 4-way + a bomb button)

```ts
import { attachVirtualGamepad, stickDirection4 } from "@vibedgames/gamepad/phaser";

this.gamepad = attachVirtualGamepad(this, {
  buttons: [
    {
      id: "bomb",
      // re-anchors on resize; viewport is the live canvas size
      position: ({ width, height, inset }) => ({
        x: width - 84 - inset.right,
        y: height - 84 - inset.bottom,
      }),
      radius: 52,
    },
  ],
  render: { depth: 1000, blendMode: Phaser.BlendModes.NORMAL }, // NORMAL for bright scenes
  onButtonDown: (id) => {
    if (id === "bomb") this.placeBomb(); // edge-triggered: fires once per tap
  },
});

// in update(), after this.gamepad.update():
const dir = stickDirection4(this.gamepad.getStick()); // "up"|"down"|"left"|"right"|null
if (dir) this.step(dir);
```

**Held vs. edge input:**

- Held (movement, continuous fire): read `isButtonDown(id)` / `getStick()` each frame.
- Edge (place a bomb, jump once per tap): use the `onButtonDown(id)` / `onButtonUp(id)` callbacks, or poll `justPressed(id)` / `justReleased(id)` after `update()` — polling fits fixed-timestep sims where input is sampled once per tick.

## Two sticks: move, and drag to aim

Either adapter. The aim stick fires when the finger lifts, like Brawl Stars.

```ts
const half = (x: number, width: number) => x < width / 2;

const gamepad = attachDomGamepad({
  sticks: [
    { id: "move", region: ({ x }, { width }) => half(x, width) },
    {
      id: "aim",
      region: ({ x }, { width }) => !half(x, width),
      hint: ({ width, height }) => ({ x: width - 110, y: height - 120 }),
    },
  ],
  render: { sticks: { aim: { knob: "background:#ff5533" } } },
});

// each frame, after gamepad.update():
const aim = gamepad.getStick("aim");
if (aim.active && !aim.inDeadZone) showAimGuide(aim.angle, aim.magnitude);

const shot = gamepad.releasedStick("aim"); // only on the frame the finger lifts
if (shot && !shot.dragged) fireAtNearest(); // a tap
else if (shot && !shot.inDeadZone) fire(shot.angle); // dragged back to the middle: cancelled
```

Hold to fire instead: shoot while `aim.active && !aim.inDeadZone`.

**Looking around in a 3D game:** the finger's movement turns the camera, not how
far the stick is pushed. Draw nothing for it:

```ts
sticks: [{ id: "move", region: leftHalf }, { id: "look" }],
render: { sticks: { look: false } },

const { travelX, travelY } = gamepad.getStick("look"); // px since the last frame
yaw -= travelX * 0.005;
pitch -= travelY * 0.005;
```

**Abilities that aim:** one fixed stick each, with `position` and `label`. They
go before the floating sticks in the list, so they win the touch. To aim from an
HTML button you already have, use `region: overElement(button)` and let the
button through `ignore`.

## DOM adapter (Three.js / canvas / vanilla)

`attachDomGamepad` renders the sticks + buttons as DOM elements in a
`pointer-events: none` overlay and listens on `window` for touch pointers
(mouse is ignored, same as Phaser). Taps on interactive elements (`button`,
`a`, inputs, `[data-gamepad-ignore]`) are left to the page, so it won't
swallow your HUD.

```ts
import { attachDomGamepad, stickDirection4 } from "@vibedgames/gamepad/dom";

const gamepad = attachDomGamepad({
  buttons: [
    {
      id: "jump",
      label: "JUMP",
      position: (v) => ({ x: v.width - 72 - v.inset.right, y: v.height - 72 - v.inset.bottom }),
    },
    { id: "fire" }, // rest button: any non-stick finger
  ],
});

// in your rAF game loop:
gamepad.update(); // once per frame: reconcile + edges + redraw
const stick = gamepad.getStick();
if (gamepad.justPressed("jump")) jump();
if (gamepad.isButtonDown("fire")) shoot();

// on teardown:
gamepad.destroy();
```

Requirements: your game surface needs `touch-action: none` (else the browser
scrolls instead of delivering moves), and `setTint` takes a CSS color string
here (`"#22d3ee"`), not a number.

### Overlays that dismiss on tap must cancel `touchend`

A tap that dismisses a start/pause overlay leaks the browser's compatibility
mouse `click` into the canvas ~1 ms after `touchend` — by then the overlay has
stopped hit-testing, so the click re-targets to whatever is underneath and the
game sees a phantom tap (a bomb, a jump, a flap). `preventDefault()` on
`pointerup` does **not** suppress it; cancelling the `touchend` does, because
the compatibility burst is that event's default action. Register the listener
non-passive and stop propagation on every pointer/touch/mouse type too, since
Phaser listens on `window` and sees taps that miss its canvas:

```ts
overlay.addEventListener(
  "touchend",
  (e) => {
    e.stopPropagation();
    if (e.cancelable) e.preventDefault();
  },
  { passive: false },
);
```

Dismiss on `pointerup`, never on `click`; an overlay button that genuinely
needs its `click` (a "how to play" link) is the one exception — leave that
target's `touchend` uncancelled.
