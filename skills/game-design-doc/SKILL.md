---
name: game-design-doc
description: "Write a game design document (GDD) that an agent can build from: loop, rules, content tables, look, sound, scope and milestones, each naming the skill that does the work. Use when the person wants a design document, spec or plan for a game before it is built, or wants an existing game written up."
---

# Write the game design document

The document is `design/GDD.md`, with `design/` in the root of the game, beside its
`package.json` or `index.html`. Its reader is an agent that has these skills and none
of this conversation, so it has one job on every line: **say what this game is, and
name the skill that says how to do it well.** This skill owns the document. `ask-me`
owns the interview that finds the idea, and `game-playbook` owns the build that
follows.

- **Decide here, point there.** "Dash goes 4 tiles, once per landing" is a
  decision and belongs in the document. How a dash should ease, buffer and sound
  is craft: write `game-feel` and stop. Copied craft goes stale and drowns the
  decisions.
- **Every line can be built or checked.** "Combat is satisfying" is neither.
  "A grunt dies in 2 hits and drops 1 coin" is both.
- **Say whose decision it is.** The Decided section lists what the person chose, in
  their words. Everything else in the document is a default, which the builder may
  change when play says so.

In a Zero run the document is `.vgzero/spec.md`, and `visual.md` beside it takes the
place of `art/LOOK.md` and `art/BAR.md`.

## 1. Gather what is already decided

Read what exists before asking anything: `design/SPEC.md` (from `ask-me`), notes
and references the person gave, and for an existing game its source and the
running build. When the game exists, write down what it does today, and mark each
planned change _(change)_, so nobody rebuilds what already works.

## 2. Settle the spine

Seven decisions shape all the others: the hook, the 30-second loop, how a run
ends, perspective and engine, solo or online, the visual style, and what the first
release leaves out.

- **The hook or the loop is missing, or vague:** run `ask-me` first. A document
  cannot rescue an idea nobody has had yet.
- **Those two are clear and others are open:** ask about the ones that would be
  expensive to change later (online play, 2D or 3D), one at a time with your
  recommendation. Take a default for the rest.
- **The person said to just write it, or can't answer now:** pick a default for
  everything that is open. When that includes the idea, sketch three directions first, at
  least one of them a game nobody has made. Compare them by the first ten seconds, the one
  action the player will remember, what is new in run three and run ten, and whether a
  stranger would show it to a friend. Take the one with the highest ceiling, and pay for it
  with fewer places, enemies and minutes, never with less finish. A single timing button, a
  reskin, or a rule that is solved in two minutes is not a hook.

## 3. Write each section with its skill open

Follow [references/template.md](references/template.md). It has the sections in
order, what each must settle, and the **Skills** line to copy into it.

- **Read the few skills that decide what goes in, and only point to the rest.** Read
  `game-balance`, the chosen style's file in `art-style`, `level-design` when there
  are levels or waves, `multiplayer` when it is online, and `game-feel` when the
  riskiest assumption is about how an action feels. Four or five is normal. The template's pointers are checked, so
  copy them without opening the skill. A pointer of your own needs a look at that
  skill's headings first.
- **Point at the part that applies**: `game-balance` → "Cost & power curves". Use the
  skill's names for things.
- **Say it when you go against a skill.** "Portrait, though `ship-ready` asks for
  landscape" stops the builder from putting it back.
- **Drop what the game doesn't have.** A one-screen arcade game has no story or
  economy section. Take the heading out and, if a reader might expect it, put the
  thing under "Not in this game".
- **Real rows, not samples.** The enemy table lists every enemy in the first
  release with its numbers. "And so on" hands the design to the builder.
- **One name per thing.** The word in Terms is the word in every table, and later
  in the code.
- **Let the tables grow, not the prose.** Outside its tables, a small arcade game
  needs two to four pages, and no game more than ten: builders stop reading long ones. Each
  fact is told in one section, and the others name it.

`design/GDD.md` replaces `design/SPEC.md`: carry every decision over, then leave
one line in the SPEC that points to the document, so there is one place to look.

For a 3D game that aims high, choose from `game-playbook` → `references/aaa-techniques.md` and
write one line for each of the eleven: how this game uses it, or why it goes without.

## 4. Break it on paper

Fix what you find in the document itself.

1. **Degenerate play.** For each system: what if the player stands still, repeats
   the one best move, hoards, or never takes the risk? Write what answers it.
   Then play the core action as a dull, careful player would: the smallest safe
   version of it, one target at a time, never looking at the threat. If that wins, the
   threat is decoration. The core needs two situations in the first minute that call for
   opposite choices: name both, and what it costs to answer one with the other's move.
   Repair it with something the player sees and reacts to, such as a nearer threat or a
   bigger prize further off, and not with a rule to explain or a route to work out. Dull
   play may scrape by, as long as bold play pays and feels better. A core that needs more
   than two sentences to explain has traded one flaw for a worse one.
   Then play it a third time with the good player's choices, but lazy in the one part that
   is meant to be the skill. In a game about swinging, hold the key and wait. In a game
   about getting into place, drive straight at the target. If that comes close to the best
   score, the action isn't needed, however good the choices are. Put something in reach
   only of the action done well, such as a prize that holding still never gets to. Repeating
   a button press is no fault when getting into place is the skill and lazy driving loses.
   The score has to tell a clean run from a clumsy one that also wins: count what good
   play saves, such as time, blows or hits taken, so that the top score asks for it.
   Only play that ignores the board or the threat is a shortcut. Re-aiming at every new
   target, or a rule of thumb that reads the board, is a player getting good.
2. **Rejection gates** (`game-design-review`), those that paper can fail: no real decision
   in the first 30 seconds, a main mechanic the player can ignore, challenge that is
   only more things, rewards that change nothing, a space that shapes no decision.
3. **The numbers.** Walk one full run through the tables: time to the first
   decision, first loss and first win, and what the player owns at each point. When
   numbers act on each other (spawn times, prices, paths), run them in a small
   simulation with a lazy player and a careful one (`game-balance` → "Proving depth
   with simulated players"). By hand you will miss the wave nobody can win. If the
   document quotes a result, keep the script in `design/sim/` and say how the
   simulated players behave.
4. **Milestones against the rest.** Every row of content and every asset is in a
   milestone. A milestone uses only what it or an earlier one builds: no button to a
   screen that comes later, no proof that needs a sound that isn't in yet or a yes
   (to spend, to publish) that nobody has given.
5. **The same fact twice.** The thirty-second story, the tables and the proofs give
   the same times, distances and words.

Then look for what makes a sound plan forgettable. Reviewers of finished games found these
most often, and each was already in the plan:

1. **One plan wins everywhere.** The inputs that won last time lose on a retry and on every
   other level, unless the game is a set of hand-made puzzles, and then the first release has
   ten or more. Say what changes between runs and within which limits it stays fair. A new
   layout that the old plan still beats is the same level again.
2. **All of it seen in two minutes.** Add up the minutes until a first-time player has met
   everything, without counting retries. For a game that people should come back to, aim for 15.
3. **Needed before it is taught.** For everything a player must understand to win, name the
   earlier, easier moment where they do it once and see why it worked. In the first three
   challenges each cue shows at least a second before it is too late, and each challenge adds
   one new thing at most.
4. **No rise.** Say what is new in each quarter of a run, when it gets tighter, where the
   peak is, and the longest wait in a perfect run.
5. **Good play looks like lucky play.** Give what skill earns in one number: distance,
   damage, size or reward for a well-timed and a badly timed try.
6. **The pitch stays off screen.** Say in which seconds the player sees what the pitch
   promises, early and then bigger, as something they have to deal with.
7. **Rules that forbid weight.** "No shake, no flashes, no randomness, no music" protects
   clarity by removing the game. Make what matters stronger, not the rest quieter.
8. **A loss that is a panel.** Say what the player sees, hears and learns when they fail,
   before any panel covers it.

## 5. Have a stranger read it

Give the document alone to a fresh agent if you can start one, or read it again
yourself from the top as if you had never seen the game. The reader must be able to
answer these from the page:

- What do I build first, and how will I know that it worked?
- Which skills do I open for that, and for the milestone after it?
- What am I free to change, and what do I have to ask about?
- What is the player doing in second 20 of a run?

Have the same reader doubt it. Assume the plan leads to a tidy, forgettable game: play it in
your head through the first minute, minute two, run three and run ten, and answer the eight
points of step 4 with a quote from the page or with "it doesn't say". What would a player of
the games under References miss here, and what does this one have that none of them do? If the
idea itself is the flaw, say so and stop there, because details don't save it. Once the first
milestone can be played, what it shows outweighs the page.

Each question they have to guess at is a hole in the document. Then check the pointers
that didn't come from the template: the skill, section or file must exist.

## 6. Hand it over

Show the person the pitch, the first milestone and Open questions: the defaults that
cost the most to change later. That is what they need to look at; the rest is theirs
to browse. Move what they confirm into Decided.

If they asked for the document, stop here. If they asked for the game, start on the
first milestone with `game-playbook`.

While the game is built the document stays true: a change to the design goes into
it in the same change as the code. Other files keep their own jobs and the document
only links to them: `art/BAR.md` (`game-review`), `art/LOOK.md` (`art-direction`,
`pixel-art-direction`), `production/ASKS.md` (`production`), `NEXT_GAME.md` (`finish-it`).

## Anti-patterns

- **A document about documents**: market analysis, team roles, version tables, a
  page on the genre's history. Nobody builds from it.
- **Adjectives in place of rules**: tight, juicy, rewarding, immersive.
- **Skill soup**: ten skills on every section. Name the one or two that will change
  what gets built there.
- **Twelve weapons on day one.** The first release is one mechanic made deep
  (`finish-it`). The rest goes under Later.
- **Silent defaults.** The person finds out in the build that you picked online
  co-op for them.
- **Everything at the end.** A plan where the first playable moment is milestone 4
  finds out in milestone 4 that it isn't fun.

## Done means

- [ ] A fresh reader answers the four questions in step 5 from the page alone.
- [ ] Each section that has a **Skills** line in the template has one here, and every
      skill, section and file it names exists.
- [ ] Decided holds what the person chose and nothing that you chose.
- [ ] Each table is complete for the first release, with numbers.
- [ ] The first milestone is playable, tests the riskiest assumption and says what
      result would stop the project.
- [ ] Each milestone ends in something a player can do and a check that proves it.
- [ ] "Not in this game" and "Later" are both filled in.

## Related skills

- `ask-me`: the interview, when the idea is still fuzzy.
- `game-playbook`: builds from the document.
- `game-design-review`: judges the design once it can be played.
- `production`: runs the build when it takes many rounds or several agents.
- `finish-it`: cuts the scope when the document has grown past what will ship.
