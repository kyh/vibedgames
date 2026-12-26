---
name: motion-design
description: "Stage Phaser button feedback, rewards, transitions and HUD animation with responsive timing, interruption and reduced motion. Use when buttons, score changes or screen changes feel abrupt or lifeless."
---

# Animate the UI

Identify what changed, where the player should look and when they can act
again. Use a single focal motion per event. Keep score and controls readable.

- On press, compress the visible child to 94% in about 60 ms. Release over
  140 ms with a small overshoot. Keep a fixed hit zone at least 44 CSS px
  wide and tall on the smallest supported phone. Handle release outside.
- Commit a reward once in the game model. Show the result immediately near
  the action, then lead the eye to the counter. Replace any running counter
  tween from its displayed value. Never grant currency from a tween callback.
- For mistakes pair a changed symbol or short text with a small recoil. For
  success try a local ring and a settling scale pulse. Avoid relying on color.
- Use scene time. Stop old tweens on the animated child before replaying.
  Cancel pending transitions on restart and restore input on every exit.
- With prefers-reduced-motion, skip decorative movement, retain persistent
  feedback and preserve gameplay timing. Test double taps, pause, resize,
  keyboard focus, replay and rapid navigation with `playtest`.

## Transfer attention at the end of a round

Capture the result at thumbnail size and compare it with live gameplay.
The main outcome should be the first thing a viewer notices. If the same
title, HUD or bright scenery dominates both, retire redundant HUD elements,
lower background contrast and concentrate light behind the result. Keep
particles clear of the lettering. Preserve a legible replay target that
cannot consume a queued gameplay tap. Test an imperfect win and a loss
with partial progress, then replay without reloading.
