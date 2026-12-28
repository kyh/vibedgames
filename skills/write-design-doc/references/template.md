# The design document, section by section

Copy the headings in this order into `design/GDD.md` and drop the ones the game
doesn't need. Under each heading here: what the section must settle, then its
**Skills** line. Copy that line into the document and keep only the skills this
game will use, with the reason where it isn't obvious.

- [How to read this document](#how-to-read-this-document) · [Decided](#decided)
- [Pitch](#pitch) · [Terms](#terms)
- [The loop](#the-loop) · [Controls and feel](#controls-and-feel) · [Rules and systems](#rules-and-systems)
- [Content](#content) · [Progression](#progression) · [The first minute](#the-first-minute)
- [Story and characters](#story-and-characters) · [Look](#look) · [Assets](#assets) · [Sound](#sound)
- [Screens and HUD](#screens-and-hud) · [Playing together](#playing-together) · [Technical](#technical)
- [Scope](#scope) · [Milestones](#milestones) · [Open questions](#open-questions)

## How to read this document

Copy this block as it is, at the top, under the title:

```md
> For an agent building this game. Read Decided, Pitch, Terms, Technical, Scope and
> the milestone you are on, then the sections that milestone names.
>
> - **Skills:** names Vibedgames skills. Open the milestone's before you start it and
>   a section's when you reach that section: from your installed skills, the `skills`
>   tool, or `npx -y vibedgames@latest skills <name>`.
> - This document says what the game is. The skills say how to do it well. Where
>   they disagree, this document wins.
> - Decided is what the person chose: ask before changing it. Everything else is a
>   default: change it when play says so.
> - Change this file in the same change as the game.
```

## Decided

A list of what the person chose, close to their own words. Short is fine: a one-line
brief gives three or four entries.

## Pitch

- **Hook**: one sentence, what the player does and why it is fun.
- **Feeling**: "the player feels X, because Y keeps happening, because of rule Z"
  (the MDA sentence in `critique-design`).
- **References**: two or three known games, what is taken from each, and the one
  thing that is different here.
- **Player and place**: who plays, on what, for how long at a time.
- **Pillars**: three at most, each one settling an argument in advance. "One hand,
  always: no action may need a second thumb."
- **Riskiest assumption**: the belief that kills the game if it is false. The first
  milestone tests it.
- Title, and the slug it deploys to: `{slug}.vibedgames.com`.

## Terms

A table of term and meaning, for each word the game uses in its own way (run, wave,
heat, core). Code, tables and on-screen text all use these words.

## The loop

- **Thirty seconds from the middle of a run**, told second by second, with the decision
  and the danger in it. The opening has its own section.
- **How a run ends**: win, lose, how long, and what makes the player press again.

**Skills:** `balance-game` → "Core loop construction", `design-onboarding` → "Failure & retry",
"Session shape"

## Controls and feel

One row per action the player has:

| Action | Keys | Touch | Gamepad | What it does, with numbers | The feel it is after |
| ------ | ---- | ----- | ------- | -------------------------- | -------------------- |

Then the camera (what it follows, how much of the world is in view), and the single
moment that has to feel best in the whole game, with how it shows itself before there
is any art or sound.

**Skills:** `tune-feel` (add `references/movement-recipes.md` when there is a jump or
a dash), `add-gamepad` for an on-screen stick or buttons and for controllers. A game played
by tapping or dragging the thing itself needs only `design-ui` → "Touch controls".

## Rules and systems

One heading for each system (combat, building, heat, weather). For each:

- the rule in a sentence or two, and its numbers
- what it does to the other systems
- the edge cases: both at once, at zero, at the cap, interrupted halfway
- the lazy way to play it, and the rule that makes that a bad idea

**Skills:** `balance-game` → "Economy", "Cost & power curves". Fights also need its
`references/fair-fights.md`, and in 3D `make-3d-action` → `references/enemies.md`.

## Content

One table for each kind of content. Every row has a milestone. These are the usual
ones; make the columns fit the game.

| Enemy or obstacle | What it asks of the player | Health, damage, speed | Tell | First appears | Milestone |
| ----------------- | -------------------------- | --------------------- | ---- | ------------- | --------- |

| Item or upgrade | Effect, with numbers | Cost or drop chance | What it competes with | Milestone |
| --------------- | -------------------- | ------------------- | --------------------- | --------- |

| Level, wave or arena | What it teaches or tests | Contents | Landmark | Length | Milestone |
| -------------------- | ------------------------ | -------- | -------- | ------ | --------- |

**Skills:** `design-levels`, and the part that fits:

- a fixed set of levels: `design-levels` → "Build procedure"
- endless or horde: `design-levels` → "Waves & arenas"
- open maps: `design-levels` → "Exploration"
- racer, dogfight, tower defense, puzzle, boss fight, physics table: `design-levels` →
  "Genre contracts"
- drops: `balance-game` → "Reward scheduling & loot"

## Progression

- What is different in minute 10 from minute 1, and in the tenth run from the first.
- What is kept between runs, what is lost, and where it is saved.
- The difficulty curve: what gets harder, by how much, and what never does.
- One reason to come back tomorrow, or a line saying that the game doesn't try.

**Skills:** `balance-game` → "Feedback loops & prestige", "Reasons to come back";
`design-onboarding` → "Difficulty curve"

## The first minute

What the player sees, does and learns, in order, up to the end of the first run. For
each thing they must learn: the moment that teaches it without text.

**Skills:** `design-onboarding`

## Story and characters

Only when the game has them. Who is in it, what each wants, what the player finds out
and when, and which moments need a cutscene.

**Skills:** `tell-story` for sequences, `design-characters` for anyone who must look
the same twice, `direct-shots` when a shot needs direction

## Look

- **Style**, by its name in `make-style` §1. The build opens that style's file.
- **Place and hour**: "salt desert, low sun".
- **View**: straight down, three-quarter, side-on or 3D, and how things turn and overlap
  in it.
- **Palette**: the colours, and what each one means. Whatever the player must spot first
  (danger, a pickup, themselves) has a colour that nothing else uses.
- **Readable at a glance**: what must stand out in every frame, at phone size.
- **Never**: what the style would allow and this game won't do, if anything.

**Skills:** `make-style`, then the one that directs the picture: `direct-look` (3D),
`direct-pixel-look` (pixel art) or `draw-vectors` (drawn). `make-vfx` for effects.

## Assets

One row for each thing that has to be made. The skill in the row is how it gets made, so
pick it here. Above the table, say what may be spent on generating assets, or that the
builder asks first. Once `art/BAR.md` exists, its Budgets section holds the spend cap and
the devices: move them there and leave a link.

| Asset | Used by | Skill | Size, frames or clips | Milestone |
| ----- | ------- | ----- | --------------------- | --------- |

| It is a …                                              | Skill                                                                        |
| ------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Still pixel sprite, background, parallax layer         | `make-pixel-art`                                                             |
| 2D character with frame animation                      | `make-spritesheets`, timed with `animate-sprites`                            |
| Drawn character with moving parts                      | `draw-vectors`, `rig-characters`, `animate-gameplay`                         |
| Scenery, shapes or icons drawn in code                 | `draw-vectors` in 2D, `use-threejs` in 3D                                    |
| Share image for the link                               | `deploy`                                                                     |
| 3D character, or a 3D prop that stays still            | `pick-model` → `references/3d.md`                                            |
| 3D prop that opens, turns or comes apart               | `make-threejs-prop`                                                          |
| 3D piece that needs exact geometry, materials or edits | `use-blender`                                                                |
| Painted image or video clip                            | `generate`, with the model from `pick-model`                                 |
| File the person already has                            | `prepare-assets`; `read-aseprite` for .ase; `snap-pixels` for fake pixel art |

## Sound

- **Music**: genre, lead instrument, tempo, and what makes it change.
- **Sounds**: a table of event, sound and priority. Begin with the player's own
  action, the hit, the pickup, the loss and the win.
- Voice, if any: who speaks and when.

**Skills:** `make-audio` (`references/rhythm.md` when play follows the beat)

## Screens and HUD

- Every screen, and what leads from one to the next: title, play, pause, result.
- The HUD: each thing shown, why the player needs it during play, and where it sits
  on a phone.

**Skills:** `design-ui`, `animate-ui` for buttons, rewards and transitions

## Playing together

Only when the game is online. How many, against or with each other, how they find each
other, what is shared, what happens when somebody leaves, and what one person alone
sees.

**Skills:** `add-multiplayer` → "Quick match, lobbies, private rooms", "Bots that fill a lobby"

## Technical

- **Engine**: `phaser` for 2D, `threejs` for 3D, or what the project already uses.
- **Devices**: the slowest phone and the browser it must run well on, and which way up.
  `make-ship-ready` assumes landscape, so say so when the game is upright.
- **Test states**: the places a tester has to reach in one call (the boss, the last
  wave, one coin short).
- Anything this game needs that is unusual: hundreds of enemies, a large map, physics.

**Skills:** the engine's own (`use-phaser` or `use-threejs`), `playtest` → "The diagnostics
contract", `make-ship-ready` for budgets, `set-up-vg` if the tools aren't connected

## Scope

- **First release**: the shortest list that is a whole game.
- **Later**: good ideas that wait.
- **Not in this game**: what a reader might assume and shouldn't.

**Skills:** `finish-it` → "Scoping a new game", "The cut list"

## Milestones

Each one ends in something a person can play. One heading for each:

```md
### M1: <what the player can do at the end of it>

- **Build:** the sections and table rows that go in, how a round starts, ends and
  repeats at this stage, and any content made only for this milestone.
- **Skills:** the ones to open for this milestone, in the order they are needed.
- **Proof:** what the builder runs, and the result that counts as a pass. Then, on its
  own line, what only people can show. The builder reports that part as open and goes on.
- **If it fails:** what is changed or cut. For M1: what would end the project.
```

A good default order:

1. **The riskiest assumption**, in gray shapes: the core action and the feedback it
   depends on, with no menus and no art. `make-game`, the engine skill, `tune-feel`,
   `playtest`. If it has to be judged on a phone, say how it gets there: the local
   network, or a test address, which is public and needs the person's yes.
2. **One finished slice**: one level or one minute with its real look, sound and
   screens, from title to retry, laid out to teach as The first minute says. It proves the style and the cost of making assets.
   `make-style` and the direction skill first, then the asset skills, `make-audio`,
   `design-ui`.
3. **The content**: the rest of the tables. `design-levels`, `balance-game`, and
   `add-multiplayer` if it is online. An online game settles its network design in M1 and
   plays with two people in M2.
4. **The first minute, tested on strangers, and the polish**: `design-onboarding`, `make-vfx`,
   `animate-ui`.
5. **The gate and the release**: `make-ship-ready`, `review-game`, then `deploy`. Add
   `make-trailer`, `distribute` (stores and portals) or `fork` (letting others remix it)
   if the person wants them.

When several agents build it, or it will take many rounds of notes, add `run-production`
and say which milestones can run side by side.

## Open questions

The defaults that would cost the most to change later, five or so, for the person to
confirm. A table: the question, the default that the build uses meanwhile, and the
milestone after which changing it gets expensive. The build never waits for an answer.
