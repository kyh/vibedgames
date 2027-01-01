---
name: game-ui
description: "Design in-game interfaces and their motion design: HUD zoning and hierarchy, meters and numerals, menu and overlay states, touch targets and safe areas, button feedback, rewards, transitions and HUD animation with responsive timing, interruption and reduced motion, for Phaser, Three.js or DOM. Use when adding a HUD or menu, when an interface looks like a web page or breaks on phones, or when buttons, score changes or screen changes feel abrupt or lifeless."
---

# Design the game UI

Build a game interface, not a web dashboard. The defining failure of
prompt-built game UI: nested cards, marketing-hero title screens, generic
dashboard styling, and web-app typography wrapped around a canvas.
Anti-patterns to reject on sight: stat cards in rounded boxes inside boxes,
a hero section with a tagline over the game, `<h1>`-styled headings in a HUD,
one-note purple/blue gradient panels.

Visual hierarchy follows gameplay priority: survival/status first,
objective/progress second, immediate feedback third, flavor last. Group by
proximity, not boxes (Gestalt: things near each other, or alike in colour or
shape, read as one group). Prefer meters, icons, cooldown
rings, badges, and compact clusters over labeled stat cards — a meter is read
at glance-speed mid-dodge; a card is not.

## HUD zoning

- **Top-left**: objective, wave, distance, timer, progress.
- **Top-right**: score, currency, combo, pause.
- **Bottom-left/right**: touch movement/action controls (mobile).
- **Center**: reserved for transient banners (wave start, combo, warnings) —
  never persistent chrome, never stacked banners over the play path.
- **In-world (diegetic) where possible**: target markers, off-screen threat
  indicators, damage numbers, prompts anchored to the thing itself.
- **Waypoints / markers**: an objective marker in the world, clamped to the
  screen edge with an arrow and a distance when off-screen, faded when the
  target is in clear view.
- **Minimap or compass** only when the world can't guide alone
  (`level-design`): a minimap for open spaces where routes matter, a compass
  strip when only direction does; one orientation (north-up or player-up)
  throughout, objective marked.
- **Legible at distance**: world-space labels billboard and keep a minimum
  screen size; text over a varying background gets an outline or plate.
- **Anything checked more than once every 10 s shows on the character** too:
  ammo, charge, danger, cooldown as glow, posture, colour or sound. Keep the
  plain readout as an option.
- **Object classes have their own shape family**: friend, foe, pickup and
  hazard are told apart as solid black shapes at thumbnail size, in half a
  second.
- Keep all UI out of the play path — away from the player, threats, pickups,
  and the next decision.
- **The HUD layer never eats the canvas's input.** A full-screen HUD or
  overlay wrapper gets `pointer-events: none`; only its buttons and controls
  opt back in with `pointer-events: auto`. Otherwise drag-to-aim, orbit or
  touch steering dies over the HUD's empty margins.
- **No control instructions during play.** "M to mute", "WASD to move" and
  standing hint bars belong on the initial screen only. Allowed in play:
  pause/game-over/match-end modals (keep "P to resume"), just-in-time prompts
  gated on a transient state, ability-bar keycap glyphs, `?editor=` /
  `?gallery=` scenes. Mute renders icon-only with an `aria-label`. If
  stripping a hint leaves it untaught, build a start screen.

## Numbers that don't dance

- **Fixed-width numeric containers** for score, timer, ammo, speed, health:
  tabular numerals (`font-variant-numeric: tabular-nums`) or a monospace face.
  Changing values must never shift layout.
- **Test the longest likely value**: max score, `MM:SS` timer, multi-digit
  combo. No clipping, no wrap, no neighbor displacement.
- Animate value changes briefly (count-up, meter fill, pulse) — a silently
  incrementing corner number reads as broken (see `game-feel`). Totals roll
  up over 0.4–1 s, skippable; the real value updates at once.
- **The bar that drains twice**: a hit drops the health bar at once and leaves
  a paler section, which drains after 0.3–0.5 s, over 0.3 s. Each new hit
  restarts the wait, so a combo shows as one chunk.

## Color roles

One color = one meaning, everywhere: danger (damage, low health), reward
(score, pickups), shield/defense, boost/power, objective, disabled. A limited
status palette over neutral surfaces beats a rainbow. Critical states get two
channels (color + shape/motion/sound) — never color alone.

## Menus & overlays

- Required states beyond the HUD: pause/resume, fail/retry, win/next when
  relevant. Primary action first and biggest (resume, retry); secondary
  actions (settings, quit) smaller and farther from the cursor or thumb
  (Fitts's law). At most 3–5 choices on one screen (Hick's law); the rest go
  behind one "More" or a settings page (progressive disclosure).
- Buttons have stable dimensions plus hover/pressed/focus/disabled states.
- **Instant feedback**: every press shows its pressed state the same frame
  and sounds within ~50 ms, even when the result takes longer. Perceived
  latency is what counts: a wait that moves (a filling bar, a spinner on the
  button) feels shorter than a frozen one. Debounce only text and resize
  handlers (~150–250 ms), never a gameplay input.
- **Information scent and recognition over recall**: labels use the player's
  words, never internal names, and show the current value or binding (keycap
  glyphs on the ability bar) so nothing has to be remembered.
- **Consistency**: one colour, icon or input means one thing on every screen,
  and the device's conventions hold (Escape/Start pauses; confirm sits where
  the device puts it). When playtesters predict a rule wrongly, their mental
  model is the bug: fix the presentation or the rule.
- **Menus remember the last position**, take input during transitions, and
  keep transitions under 150 ms.
- **Skip, speed up, shorten**: hold ~0.5 s to skip any scene, text speeds up,
  and repeated animations and celebrations get shorter after the first few.
- **Safe to leave** (solo play): pause anywhere, save automatically at least
  every 1–2 minutes and on `visibilitychange`, and write the new save before
  removing the old one (storage traps: `deploy`). In a shared match the menu is
  local: the match keeps running, and a returning player rejoins from the
  room's state, never from their own save (`multiplayer`).
- **Undo in puzzles and tactics**: step back and restart each have a button;
  unlimited in puzzles, limited in tactics, and blocked once hidden
  information is revealed.
- Overlays pause underneath, act in one input, and never look like a landing
  page. Animate the overlay's content in, not a `<dialog>` that carries a
  `backdrop-filter` blur: over a WebGL canvas Chromium flickers its text
  mid-transition. Keep any blur layer static, or use an opaque dark scrim. Debug/tuning UI gates behind a dev flag or query param — it never
  ships as player UI.
- UI reads from the game state (single source of truth) and dispatches
  intents; check for stale values after restart.
- **Nothing before start.** Gate HUD, thumb pads and restart on a `started`
  state; camera panels fold to one pill until a stream is live. The sound
  toggle and the M binding live on the pause shell (games boot muted; phones
  still need an unmute path), never on the on-screen system cluster, which
  holds Pause only.
- **Start overlay over a live sim**: dismiss on key/pointer RELEASE
  (`keyboard.once("keyup")`) — keydown lets the same SPACE also fire. The
  overlay covers the canvas, so attach the pointer listener to the overlay
  element. A pause hook that no-ops before `started` makes a start-screen
  pause button a dead control — hide it until it works.
- Trap: `.x button { display: grid }` beats the UA `[hidden]` rule, so
  `el.hidden = true` silently no-ops. Add `button[hidden] { display: none }`.

## Front end: title, settings, loading

- **Menus sit on the game's world**, with that scene's sound under them and
  focus sounds, holding the same frame-rate floor as play. A grain, CRT or
  scanline effect is a texture over the backdrop; text and buttons never
  shake, roll or warp.
- **The title shows the world**, with the game's name as crisp live text and
  one clear way in.
- **The press that starts play** hides the menu in its own frame and starts
  play with no second wait and no "click to take control"; pointer lock is
  taken in the same press.
- **Interface time runs on the wall clock** (menu tweens, countdowns,
  loading bars), while the simulation keeps its own clamped step, so a press
  on any visible screen acts at once, even during an entrance animation.
- **Settings from one typed schema**: the settings screen, storage, defaults,
  migration and any import all read it, so a saved value can only be an
  allowed one and no two actions share a key. Every changed value survives a
  reload; tell the player if storage is blocked.
- **An honest loading bar** (`ship-ready` → `references/loading.md`): real
  work, small steps, never backwards, full only when play can start. The
  cover lifts at a deadline anyway, with the reason logged.
- **Every wait has a deadline and a fallback**; a failure says what happened
  and offers a way forward.
- **Text never clips** at any supported window size: not cut, ellipsised,
  overlapping or below readable size. When space runs out, drop decoration
  before words.
- **Later additions match**: every dialog, toast and card added later looks
  and sounds like the existing menus from its first frame.
- **Share image and icons come from the game** as it plays, with its name,
  and no debug text or placeholders.
- **Photo mode** (for a game with a look worth sharing): pause, a detached
  camera on a short leash, HUD hidden, exposure and depth-of-field sliders,
  save with `canvas.toBlob`.

## Touch controls (mobile)

- **Touch targets ≥ 48 CSS px** (Apple's floor is 44 pt; thumbs in a game
  want more), with enough separation that adjacent controls can't be
  fat-fingered.
- **Safe-area insets**: pad edge controls with `env(safe-area-inset-*)`;
  nothing interactive under the notch or home indicator.
- **Release paths**: handle `pointerup`, `pointercancel`,
  `lostpointercapture`, window `blur`, and visibility change — a stuck
  virtual button is a stuck key. Controls emit the same game intents as
  keyboard. `preventDefault()` on `pointerup` does not stop the compat
  `click` that follows `touchend` ~1 ms later — cancel `touchend`.
- The on-screen system cluster (top-right) holds Pause only; mute, settings
  and quit live on the pause overlay.
- `touch-action: none` only on the game surface and control regions, so page
  scroll/zoom can't steal input.
- Don't scale text with viewport width; use `clamp()` with sane floors.
  Verify portrait and landscape if both are supported.

## Animate the UI

Identify what changed, where the player should look and when they can act
again. Use a single focal motion per event. Keep score and controls readable.

- On press, compress the visible child to 94% in about 60 ms. Release over
  140 ms with a small overshoot. Keep a fixed hit zone at least 48 CSS px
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

## HTML overlays

- Declare UTF-8 near the start of the document and check the rendered
  symbols, including icons in CSS pseudo-elements. Test over HTTP.
- When every child is fixed or absolute, the wrapper can collapse to zero
  height. Give the stage explicit dimensions (for example `position: fixed`
  with `inset: 0`) and paint the base background there. Confirm its bounding
  box covers the viewport before judging transparent canvas layers.
- Test the longest state, often the replay prompt, on the narrowest screen.
  Keep the whole control in one box with `display: inline-block`,
  `box-sizing: border-box` and a maximum width within the safe area. Let text
  wrap inside that box or shorten it. Include decorative glyphs and padding
  when measuring. Capture the final layout with fonts loaded.

## Done means

- [ ] First screen is the game (or a deliberate modal), not a landing page.
- [ ] No nested cards / dashboard styling / marketing-hero layout.
- [ ] HUD zones match the map above; center is transient-only.
- [ ] Score/timer/ammo use fixed-width numerals; longest value tested.
- [ ] Alert colors consistent; critical states have ≥2 feedback channels.
- [ ] Pause, fail/retry (one input, <2s), win states exist and work.
- [ ] No control hints in play; start screen teaches them; mute is icon-only.
- [ ] Text legible over bright, dark, and moving backgrounds.
- [ ] Mobile: ≥48 CSS px targets, safe-area insets, release-path handling,
      no overlap between controls and HUD warnings.
- [ ] No layout shift, clipping, or overlap at desktop / narrow / phone
      widths.
- [ ] Debug UI gated; no stale HUD values after restart.

## Related skills

- `game-feel`: juice on value changes.
- `onboarding`: first-30s and control hints.
- `game-design-review`: Feedback/Accessibility lenses.
- `gamepad`: touch overlay and physical controller input.
