---
name: studio-terms
description: "Look up what a game-studio term means as a concrete action with a target number (coyote time, hitstop, client-side prediction, frame budget, tone mapping, FTUE…) and which skill owns it. Use when a brief, note or review uses studio jargon, to write a precise punch item, or to check whether a AAA technique exists in the browser at all."
---

# Studio terms

The words a professional studio uses for game craft, each defined as
something an agent can do and check. Every entry gives three things:

- **What it is**, as an action ("jump still works 100 ms after leaving a
  ledge"), never a vibe.
- **A target**: a number, a range, or a pass/fail test.
- **The owner**: the skill that holds the method. Read the owner before
  building; this skill names things, the owner says how.

## Use the term, then the number

Write terms with their values in specs, code comments, punch items and
reports. "Hitstop 60 ms on heavy hits, 30 ms on light" can be built and
checked; "make hits feel punchier" cannot. A finding names the term, what
was measured and the target: "coyote time 0 ms (target 80–130 ms): walking
off the ledge at 0:42 eats the jump."

When the person uses a term, use the same word back and in the code, so the
next agent searches for it and finds it.

## Browser reality

Our games run in a browser (three.js, Phaser, 2D canvas) on ordinary laptops
and phones. Many AAA terms name console or PC techniques with no web
equivalent: hardware ray tracing, ReSTIR, mesh shaders, virtual shadow maps,
adaptive triggers, VRS. Each reference ends its sections with **Not in the
browser**: what to use instead. Never tell the person a game "has" one of
those; name the substitute.

## The references

| Area                                                                                       | Read                                                             | Owners                                                        |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- | ------------------------------------------------------------- |
| Game feel: input forgiveness, movement, impact, animation, camera, controls                | [references/feel.md](references/feel.md)                         | `game-feel`, `animation`, `action-3d`, `gamepad`              |
| Fun and motivation, space and navigation, the first minute                                 | [references/design.md](references/design.md)                     | `game-balance`, `level-design`, `onboarding`, `design-lenses` |
| Responsiveness, interface, accessibility, localization                                     | [references/interface.md](references/interface.md)               | `game-ui`, `ship-ready`, `onboarding`                         |
| Multiplayer netcode, systems correctness, tests                                            | [references/netcode.md](references/netcode.md)                   | `multiplayer`, `playtest`, `game-review`                      |
| Performance: frames, draws, shaders, CPU work                                              | [references/performance.md](references/performance.md)           | `ship-ready`, `threejs`                                       |
| Rendering: light, shadows, materials, reflections, sky and water, camera, geometry, nature | [references/rendering.md](references/rendering.md)               | `look`, `threejs`, `vfx`                                      |
| Audio, production and quality                                                              | [references/audio-production.md](references/audio-production.md) | `audio`, `production`, `game-review`, `playtest`              |

Open only the reference for the area. Each term is bold at the start of its
bullet, so a text search for the term lands on it.

## Names we use

Some terms have several spellings. Use these in code and reports:

- **hitstop** (not hit stop, hit-stop, freeze frame)
- **screen shake / trauma** for the trauma model; **camera kick** for a
  directional punch
- **input buffering** for any early press held until legal; **jump
  buffering** when it is the jump
- **apex hang** (not apex float) for lowered gravity at the top of a jump
- **camera lead** (look-ahead) and **camera damping** (smoothing)
- **client-side prediction** and **server reconciliation** even though our
  authority is the host's page (`Reconciler`); **entity interpolation** for
  drawing others (`Interpolator`)
- **rubber-banding (network)** vs **rubber-banding (difficulty)**: always
  say which
- **FTUE** for the first-time user experience
