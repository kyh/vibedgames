---
name: ask-me
description: "Interview the user about a fuzzy game idea, one question at a time, until it is build-ready. Use when they have a vague idea or ask what they should make. Skip when they already know what to build."
---

# Ask about the game idea

Interview the user relentlessly about every aspect of the game they want to
make until you reach a shared, build-ready understanding. Walk down each
branch of the design tree, resolving dependencies between decisions
one-by-one.

**Ask the questions one at a time, waiting for the answer before
continuing** — multiple questions at once is bewildering. For each question,
provide your recommended answer and why — the user should be able to say
"yes, that" and move on.

**Offer names, not blanks.** "What art style?" gets a shrug. "Cel, neon or
one-bit?" gets an answer. When a branch has known kinds, give two to four of them
by name, each with a plain line on what it is like and a well-known game or image
that shows it, your pick first and why. Add "something else" and "mix these". Use
the client's multiple-choice question tool if it has one. The craft skills hold the
names (see [Where the names are](#where-the-names-are)): read the skill before you
ask, and use its word in the SPEC, so the build session opens the right file.

**Facts vs decisions**: if a _fact_ can be found by exploring an existing
project or codebase, look it up instead of asking. The _decisions_ are the
user's — put each one to them and wait; never answer your own question and
move on.

**Sharpen fuzzy terms as they appear.** When the user says "roguelike",
"combo", "level", "energy" — overloaded words — propose a precise meaning
and get agreement ("by 'roguelike' do you mean permadeath + procedural
runs, or just 'hard'?"). Pick one canonical name per concept and use it
consistently in the SPEC; later build sessions will mishandle synonyms.

**Stress-test answers with degenerate play.** When a loop or mechanic is
described, probe it with concrete hostile scenarios before accepting it:
what happens if the player stands still? Spams the one button? Hoards
instead of spends? Never takes the risky route? If the answer is "nothing
breaks, it's just boring," that's a finding — challenge the branch.

**Capture as you go.** Write each resolved branch into `design/SPEC.md`
the moment it settles, not in one batch at the end — a long interview that
dies mid-session should leave the decisions made so far on disk.

## The design tree

Resolve in dependency order — later answers hang off earlier ones. Skip
anything already answered; drill deeper wherever an answer is vague.

1. **The hook.** What is the player _doing_, and why is it fun? One sentence.
   Push until it's concrete: "dodge and counter in crowds" beats "an action
   game".
2. **References.** "X meets Y" — which existing games is this closest to, and
   what's the one twist that makes it not just a clone?
3. **Perspective and engine.** Top-down, side-on, isometric, 3D? This picks
   the engine (Phaser for 2D, Three.js for 3D) and constrains everything
   downstream.
4. **The 30-second loop.** Walk through exactly what the player does in a
   typical 30 seconds. If the answer has no tension or decision in it, that's
   a finding — challenge it: "where's the fun in this 30 seconds?"
5. **Input.** Keyboard-first? Mouse? Touch? Browser games live or die on
   instant, obvious controls.
6. **Win, lose, and session.** What ends a run? How long is one session?
   What pulls the player into "one more run"?
7. **Progression.** What's different in minute 10 vs minute 1? Difficulty
   curve, unlocks, escalation — or is it pure score-chase?
8. **Scope — the MVP cut.** What ships in the first deploy, and (more
   important) what's explicitly OUT? Push back hard here; the first version
   should be playable end-to-end in one sitting of work.
9. **Art direction.** Offer styles by name from `make-style` §1: realistic, cel,
   low-poly, comic, print, pixel, neon, one-bit or retro, narrowed to the three that suit the
   hook. Then the place and the hour ("salt desert, low sun"). Generated assets
   are cheap (`vg generate`), so ask for vibe and references, not asset lists.
   If they can't picture the choice, generate one image of the same scene in each
   style and let them point.
10. **Audio.** Offer three music directions, each a genre, a lead instrument and a
    tempo ("slow synth pads", "fast chiptune", "no music, only wind"), + the 3-5
    sounds that matter most (hit, pickup,
    death, win).
11. **Multiplayer.** Single-player first is almost always the right call.
    If multiplayer: the host (a player's page) is authoritative; the SDK has
    prediction/reconciliation for real-time action and tick rooms for
    lockstep/rollback (`add-multiplayer` skill). Say so if the idea needs a
    dedicated server or anti-cheat beyond that.
12. **Title and slug.** It deploys to `{slug}.vibedgames.com` — pick both.

13. **The riskiest assumption.** Which single belief, if false, kills this
    game? Usually "the core verb is fun with zero goals attached." Agree on
    the cheapest test that answers it — for a browser game, a grayblock
    scene: core verb only, no art, no menus, no progression. Define the
    fun-confirmed signal behaviorally, in advance (unprompted "one more
    run", the player narrating what happened, "wait, what if I…") and a
    kill/pivot criterion — deciding now is what stops a dead core from
    getting decorated with features later.

## Where the names are

| Branch           | Options to offer                                                                             | Read first                                      |
| ---------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Perspective      | Top-down, side-on, isometric, third-person, first-person                                     | `use-phaser` or `use-threejs`                   |
| Kind of game     | Arcade racer, dogfight, tower defense, physics table, boss fight, puzzle, waves, exploration | `design-levels` (Genre contracts, Waves)        |
| Movement         | A few button moves, context moves (wall jump, slide), chained moves                          | `tune-feel` (Movement depth)                    |
| Camera           | Locked, camera window, look-ahead, camera zones                                              | `tune-feel` (Camera)                            |
| Reason to return | Collections, social presence, daily rhythm, visible growth, replayability, prestige          | `balance-game` (Reasons to come back)           |
| Art style        | Realistic, cel, low-poly, comic, print, pixel, neon, one-bit, retro                          | `make-style` §1, then the style's file          |
| 2D pixel mood    | Cozy, moody, misty, crisp, retro, lush, pastel                                               | `direct-pixel-look` §1                          |
| How art is made  | Pixel sprites, drawn vector shapes, generated 3D models, models built in Blender             | `make-pixel-art`, `draw-vectors`, `use-blender` |
| Playing together | Solo, quick match, room list, private link                                                   | `add-multiplayer` (Quick match)                 |
| Difficulty help  | Slower speed, extra health, skip a section                                                   | `design-onboarding` (Assist mode)               |

The table is a way in, not the limit. When the skill you opened has more or better
names, offer those. When a name is new to the user, say what it is in the same line.

## Exit

When no unresolved branches remain, finalize `design/SPEC.md` (create the
dir if needed; most of it should already exist from capture-as-you-go):
hook, references, loop, controls, win/lose, progression, MVP cut list,
art/audio direction (the style by its `make-style` name), multiplayer decision, title/slug — plus the riskiest
assumption and its kill criterion, and the canonical term for each game
concept. Keep it to one page — it's a compass, not a plan.

**Do not start building until the user confirms the SPEC reflects a shared
understanding.**

The SPEC is now the foundation, not the finish line. Point the user at the
craft skills that turn a sound design into a game worth replaying, and pull
each in at its moment rather than dumping them all at once:

- **`write-design-doc`** — grow the SPEC into a full design document, when the
  game is too big for one page or another agent will build it.
- **`critique-design`** — pressure-test whether the idea is actually fun before
  building.
- **`tune-feel`** + **`make-vfx`** — make movement and impact feel good.
- **`design-levels`** + **`balance-game`** — shape the content and the
  difficulty curve.
- **`make-style`** — turn the chosen style into the picture, before the first
  asset is generated.
- **`design-onboarding`** — the first 30 seconds and teaching without a manual.
- **`finish-it`** — hold scope to the MVP cut and actually ship.

If you reached this interview from a **`teach-me`** session, return to it: the
user builds the game themselves, lesson by lesson, with you guiding — don't
build it for them.
