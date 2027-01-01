---
name: production
description: "Run a long game build — one agent or many — so the person's notes land in few rounds: a written bar, a register of their asks in their own words, streams that own their paths, rounds that end in a tested build, and updates that show evidence. Use when a game takes many rounds of feedback, several agents share one game, or fixes keep not reaching the build."
---

# Run a production

Most lost days on a big game are not hard problems. They are notes that were
paraphrased, fixes that never reached the build the person plays, agents that
overwrote each other, and a lead that sat waiting for an answer. This skill is
the operating system for a build that runs over many rounds. It sits on top of
`game-playbook` (what to build, in what order) and `finish-it` (when to stop). For a big
3D game, `game-playbook` → `references/aaa-techniques.md` lists the techniques to
hand out and when each one counts as working.

## Before the first build: the bar

What the game is lives in `design/GDD.md` (`game-design-doc`): its milestones are
the plan and its tables are what streams divide up. How good it has to be lives here.

Write the criteria in the project brief (`art/BAR.md` by default).
In Zero runs use `.vgzero/spec.md` and `.vgzero/visual.md`.
Use the same criteria in `game-review`.

- The reference frames per screen (named shipped games or the person's
  concept art) and the criteria C1–Cn they justify (`game-review` →
  `references/visual-bar.md`; `art-direction`, `vector-art` or `pixel-art-direction` for the statements).
- A Budgets section: target devices, the frame-rate floor, load and size
  budgets (`ship-ready`), and spend caps for generation (`vg generate
  pricing` per endpoint, and a total the person agreed to).

Every quality number lives in that file and nowhere else.

## The ask register

`production/ASKS.md`, one row per thing the person asked for:

| id  | their exact words | as a rule for every instance | dates repeated | status | evidence |
| --- | ----------------- | ---------------------------- | -------------- | ------ | -------- |

- **Their words, verbatim.** A paraphrase that strengthens or softens a note
  produces the wrong fix.
- **Rewrite each as a rule over the whole class.** "This gun looks like a
  toy" becomes "no held weapon may read as a toy at hip distance", and the
  fix sweeps every gun before it is reported.
- **Rank by repeats.** A note the person gave three times outranks anything
  new. Twice-reported classes get an automated check (`playtest`) that sees
  the problem the way they do.
- **Status rises only on evidence** from the exact build under review, gathered by
  someone other than whoever made the fix.
- Superseded asks are marked, not deleted.

## Rounds

- **End each round with a playable build.** Serve the built files locally
  or open an authorized preview. Play through the real entry point and
  capture the result before reporting.
- **Review with evidence.** Run `game-review` on that build and report
  findings. Keep publishing separate. A review slug is public and requires
  authorization. In Zero runs only the assigned shipper may deploy.

- **Each round fixes the highest-impact open gap game-wide**, re-judged from
  fresh captures. A fault that comes back twice gets a found cause before a
  third patch.
- **Batch the person's feedback**: one message or play session becomes
  register rows, and the whole batch lands in one round.
- **Freeze what they approve.** Keep the approved capture and commit; later
  changes are diffed against it (an A/B capture: same camera, seed and
  moment), and a regression is fixed by restoring first. When the cause
  isn't obvious, bisect: `git bisect run` with a check that fails on the
  fault.
- **Say it in studio terms.** Updates and register rules use the craft
  skills' names with their numbers ("coyote time now 100 ms", "p99 frame
  24 ms on the test phone"), so the person and every agent mean the same
  thing.

## Many agents in one game

- **One goal is one milestone's part, and carries its skills.** Give each agent
  the rows of the design document it builds, the files it owns, the milestone's
  Proof to run before it reports, and the Skills lines that apply, by name. An
  agent that isn't told which skills to open mostly opens none.
- **A typed contract first.** One agent sets up the project and the first
  milestone, with the rules, the drawing, the sound and the interface in their
  own files, before anyone else starts. Shared types for the seams (entities, events,
  asset manifests) before streams start.
- **Each stream owns its paths** (e.g. `src/audio/**`, `src/ai/**`,
  `public/models/**`). Nobody edits another stream's files; requests go in
  that stream's `REQUESTS.md`.
- **Split art by kind, not by level**, when a game needs a lot of it:

  | Owner      | Makes                                           | Reads first                              |
  | ---------- | ----------------------------------------------- | ---------------------------------------- |
  | Characters | models, rigs, clips                             | `ai-models`, `blender`, `3d-action`      |
  | World      | buildings, terrain, scatter, collision          | `blender`, `level-design`, `threejs`     |
  | Props      | weapons, pickups, furniture                     | `blender`, `ai-models`                   |
  | Effects    | hits, spells, weather                           | `vfx`, and `vg references search`        |
  | Sound      | effects in several takes, music, rooms          | `audio`                                  |
  | Integrator | scene, light, loading, budgets; merges the rest | `art-direction`, `threejs`, `ship-ready` |

  All work from one style sheet: sizes in metres, palette, texture density,
  triangle budgets, file names. An owner delivers a finished file and a render
  of it in the game's light. Only the integrator edits the scene. An agent
  working alone does these jobs one after another, in this order.

- **Status lives in files.** Each stream keeps `production/status/<stream>.md`
  with its current state at the top, so a replacement agent reads it cold and
  carries on. Commit often; nothing important lives only in a session.
- **One path to the shared tree.** Branches per stream, one integrator
  merges, the shared tree always builds and boots. Nobody rewrites shared
  history.
- **Size the team to what you have.** More agents than the model's rate limit
  sustains stalls all of them. Heavy jobs (builds, browsers, captures) each
  take a slot, free it on every exit, and are watched until their result is
  read.
- **Never block the loop on the person.** Decide, write the decision and why
  in `production/DECISIONS.md`, and carry on; put the question in the next
  update with your default.

## Reference first for iconic things

Anything players will compare with something they know (a real weapon or
vehicle, a known creature type, an item from the person's earlier game) is
built from measured reference before its first build, and judged side by side
under one camera. Generated hard-surface objects top out at passable; plan
for authored or licensed models where the player looks closely.

## Updates to the person

Short, at an agreed interval, and in this order:

1. Corrections and anything that broke since last time.
2. The playable link (the review slug until the gate passes) and the build
   it serves, and whether you booted it.
3. What was **seen** working, separately from what was only tested or
   reported.
4. One thing to try.

Every picture you send is reviewed whether or not you meant it to be: name
its flaws in its caption.
