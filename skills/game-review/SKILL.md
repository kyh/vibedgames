---
name: game-review
description: "Gate a game before it ships with a panel of fresh adversarial reviewer agents: one breaks it, one plays it cold, others judge feel, look, sound and release-readiness against a written bar. Use when a game is called done, before every deploy of a polished build, or when the person wants AAA quality or taste."
---

# Review the game

The agent that built a game is the worst judge of it. It knows what each
thing is meant to be, so it sees intent instead of pixels, forgives its own
shortcuts, and reports "looks great". This skill takes the verdict away from
the builder and gives it to a panel of **fresh reviewer agents whose only job
is to find out why the game is not good enough**. A build ships when the panel
cannot find a blocker. Nobody's word that it is done counts.

Use it at every "done": the end of a `production` round, before `deploy` of a
build anyone will see, and whenever the person asks for AAA quality, polish
or taste.

This skill owns how a game is judged. `art-direction`, `vector-art` and `pixel-art-direction` decide what the
frame should be; the bar that holds it to real references, the captures and
the critic live here:

- [references/visual-bar.md](references/visual-bar.md): lock 4–8 reference
  shots before any art, decompose them into `art/LOOK.md`, write
  `art/BAR.md` (C1–Cn), the light-first art order, the escalation ladder.
- [references/critic-loop.md](references/critic-loop.md): the capture spec,
  the fresh-critic prompt and verdict format, the stuck-loop diagnoser.
- [references/quality-bar.md](references/quality-bar.md): the cheap tells a
  stranger sees first, blunt PASS/FAIL judging, observed versus assumed.

Use existing project documents for the criteria and look. The paths
`art/BAR.md` and `art/LOOK.md` below are defaults. In a Zero run use
`.vgzero/spec.md` and `.vgzero/visual.md` and record QA in
`.vgzero/playtest.md`. Follow your assigned role and hand off open checks.

For a 3D game, give the look and feel reviewers the third column of
`game-playbook` → `references/aaa-techniques.md`: a technique that is in the code
but fails its test there is a finding.

## Rules for every reviewer

- **Fresh every round.** Spawn a new subagent or session for each role each
  round (in Claude Code, the Agent tool; elsewhere, a new session). A reviewer
  that saw round 3 passes in round 6 what it failed before.
- **Evidence only, never builder chat.** A reviewer gets the build URL, the
  commit, the bar (`art/BAR.md`, the ask register if there is one) and the
  evidence folder. Never the builder's summary, plan or reasons.
- **The game fails until shown otherwise.** A reviewer starts from FAIL and
  must cite what it saw to pass anything: a file, a frame, a timestamp, a
  report path. "Seems fine" is a FAIL.
- **Reviewers never edit.** They play, capture, measure and write a verdict.
  The builder fixes; the orchestrator (you) decides.
- **No partial credit.** Each criterion is PASS or FAIL. "Good for a browser
  game", "close enough" and "with notes" are FAILs; write the punch item.
- **Name the target, not the fix.** A punch item says what the player sees and
  when it is done, never which library or technique to use.
- **Use the studio term and its number.** Name the problem the way a studio
  would, with the measured value against the target from the craft skill
  (`game-feel`, `ship-ready`, `art-direction`, `audio`):
  "hitstop 0 ms on kills (target 100–200 ms)", "p99 frame 61 ms (target
  ≤ 2× median)", "no camera lead: the player runs into enemies they could not
  see".
- **Delegation unavailable or outside scope?** Run each role as its own pass that starts by
  reading only the evidence folder, and tell the person the review was not
  independent.

## The panel

Cover every applicable role for release. For a focused iteration, check
the changed interaction and adjacent regressions. Mark anything outside
the review scope as untested. For intentionally silent games, verify that
visual cues alone convey each event and skip audio measurements.

| Role               | Mandate                                                     | Tools                                                     |
| ------------------ | ----------------------------------------------------------- | --------------------------------------------------------- |
| **Breaker**        | Make it crash, softlock, cheat or misbehave                 | `vg playtest`, `vg playtest run`, errors and console      |
| **Cold player**    | Play it as a stranger: does the first minute work?          | `vg playtest run`, screenshots, recordings                |
| **Feel critic**    | Is every action responsive, weighty and readable in motion? | recordings, frame-stepped clips, `game-feel` numbers      |
| **Taste critic**   | Does it look like one shipped game, next to the refs?       | `references/critic-loop.md`, `quality-bar.md` tells       |
| **Sound critic**   | Is it mixed, never silent, never harsh?                     | `vg asset inspect-video` loudness, the `audio` skill's QA |
| **Release critic** | Would it survive real players on real phones?               | the `ship-ready` gate                                     |

### Breaker

Spends the whole budget trying to break the game, through the build players
get (the deployed or preview URL, not a dev server):

- Mash, hold and combine every input; pause and unpause mid-action; restart
  from every state; lose focus mid-run (tab away, minimise); resize and rotate.
- Hunt softlocks: stand in corners, back into walls, kill yourself during a
  transition, finish a level while dying. A `longestStuckRun` of 3 or more
  from `vg playtest run` is a finding.
- Hunt exploits: a strategy that wins without playing (stand still, spam one
  attack, farm one spot). Point `vg playtest run` at "win without playing
  properly" as the goal.
- Reload mid-run, open it in two tabs where neither may lose what the other
  saved, go offline, return on a second visit with saved settings. Press
  pause with a second finger while the first holds, and double-tap where
  another button takes the first one's place.
- **Replay a win blind.** Record the inputs and timings of one win and send
  them again in a new run and on the other levels. If they still win and no
  new level follows, the game is solved. Look for the opposite too: a run
  nobody can win, or a loss nobody could have seen coming.
- **Two takes from one start.** Open the same seed (`?test=1&seed=<n>`) at
  the same spot. Take A does what the designer intended (open the door,
  take the jump). Take B deliberately does something else (walk past, stand
  still, go the wrong way). Both stay under the player's controls the whole
  time. A prompt, trigger zone or cutscene that takes over the camera or
  body when B only passes by is a blocker. Report the first frame where the
  two takes differ and what input caused it. Then recover: fail once, retry,
  reach the goal twice without a reload. One action must give one reward,
  one sound and no stale prompt.
- **Art off, same outcome.** Where the game can swap final art for its
  stand-ins (a debug flag, the gray-box build), replay take A both ways.
  If the result changes, the art is driving gameplay: collision, pivot or
  timing came from the mesh or sprite instead of the code.
- On an emulated phone (`vg playtest set device`, then re-open and confirm
  `coarse: true`; `playtest`'s cheatsheet, § Environment and Emulation):
  every control reachable. Safe-area insets read 0 in emulation, so a notch
  collision is unverified until a real phone shows it.
- Any page error, console error or failed request is a blocker unless it
  can be named as harmless.

### Cold player

Plays with no knowledge beyond what the game itself shows. It gets no
`--goal` text from the builder: it writes its own goal from the title screen
and first frames, then plays by hand with game time standing still between its
commands (`playtest` → `modules/step-clock.md`), and with `vg playtest run`. Tell
it nothing, not even which keys there are, and keep file names neutral. It plays 4
to 8 minutes of game time, writes down what it believes the goal is whenever that
changes, and never computes exact paths. It reports in time order, in game time:

- When it understood what to do, and what told it. Over 10 seconds with no
  idea is a FAIL.
- The second at which it understood each rule, as a list, and the rules it only
  learnt by losing. A rule nothing on screen ever showed is a finding.
- What it enjoyed, by moment. A repair has to keep that.
- The second at which a real player would have quit, and why.
- The first moment it was bored, confused or punished unfairly.
- Whether it wanted to retry after the first fail, and why.
- After five runs, one of them played lazily: the seconds in which something
  new happened, the longest stretch without it, and whether the fifth run
  still surprised. A game that has shown everything in two minutes is a
  finding.
- `decisions.progress` and `meanConfidence` from the run. Low confidence is a
  finding about what the game shows, not about the model.

### Feel critic

Judges motion, never stills. It records runs (the recording command is in
`vg playtest skills get core`), steps through frames, and checks the
`game-feel` numbers: input to first visible response, acceleration and
deceleration curves, coyote time and input buffering, hitstop, impact frame,
screen shake, knockback, cancel windows, camera lead and damping. Every verb
the player uses gets a verdict. Compare a bare success, a perfect one and a
failure: they look, move and sound different without reading anything, and doing
it better does more. Watch what was hit as well as what hit it. Where the references library has a capture of the
same kind of moment (`vg references search "…" --kind capture`), judge against its
frames at the same milliseconds. Something that animates but has no weight (no anticipation,
no impact frame, no recovery, hands that move before the hips, steps with no
weight shift, a body that stops all at once, even spacing) is a FAIL; name which
(`game-feel` → `references/body-weight.md`).

### Taste critic

Runs `references/critic-loop.md` against the locked refs and `art/BAR.md`.
If the visual critic returns RECAPTURE, complete the missing evidence
before judging taste. If a medium remains inaccessible, report BLOCKED
and list the affected criteria under CANNOT JUDGE. A visual WIN still
needs the following taste checks:

- **Blind lineup** (a blind review). Mix 3 to 5 stills of the game, unlabelled, with stills of
  the reference games. Ask a second fresh agent to sort them by production
  tier and to name the one made by an amateur. If it picks the game, that is a
  FAIL on taste, whatever the criteria said.
- **The promise.** Read the pitch after playing. What it promises is plain on
  screen, and the last minute doesn't look like the first.
- **The tells** (`quality-bar.md`): placeholder or template art anywhere, mixed
  art styles or resolutions, scale and perspective that disagree, default fonts
  or a HUD that looks like a web page, generic AI gloss (soft gradients,
  plastic shading, purple-blue everything), empty or flat-lit scenes, effects
  louder than the action, a title screen that sells nothing.
- **Illustrated 2D** (`vector-art`): check the hero against its surroundings
  for consistent lighting and contact. Review the silent sequence before
  reading status copy. Follow each relevant action to recovery, checking
  contact through release when present. Compare blurred play with each
  outcome or milestone.
- **Pixel bars** (pixel-art layers): it measures native-resolution
  captures with `pixel-art-direction` → `references/measure.md` (lone pixels,
  flat share, contrast, largest flat region, dark share, colour count) against
  the refs' range, and checks integer scale, one pixel size, one palette and
  background light that scrolls with its layer on a pan. A miss it cannot
  explain from the subject is a FAIL.

### Sound critic

Records a full run with sound and measures it with
`vg asset inspect-video --video-url <recording>`: integrated loudness, true
peak, silences. It checks every action has a sound, nothing repeats
identically ten times in a row, music follows what happens and is still
heard under the effects, a result screen isn't dead silent, and music ducks
under important cues (`audio` skill, `references/qa-without-ears.md`). It always reports that an
agent cannot hear tone or harshness, so a person must listen before release.

### Release critic

Runs the `ship-ready` gate: frame-time tails (not the average), cold and warm
load on a throttled connection, memory and touch on a phone profile, crash-free
runs, accessibility (remapping, subtitles, signals that don't rely on colour,
reduced motion, flashes).

## The verdict every reviewer writes

```
ROLE: <role>   BUILD: <url> @ <commit>   ROUND: R<n>
VERDICT: SHIP | FAIL | BLOCKED
CRITERIA: <id> PASS|FAIL, ... (every criterion in its mandate)
FINDINGS:
1. [BLOCKER|MAJOR|MINOR] <what the player sees, where, how to reproduce>;
   evidence: <file / frame / timestamp / report path>. Done when <observable condition>.
CANNOT JUDGE: <what this role could not perceive or reach, e.g. sound tone, a real phone>
```

- **BLOCKER**: a crash, softlock, data loss, an unwinnable or trivially
  winnable game, or anything that makes a stranger quit in the first minute.
- **MAJOR**: a FAIL on the bar or on feel, look or sound that a player would
  notice in five minutes.
- **MINOR**: polish a reviewer would mention but a player would not leave over.

## Running the gate

1. **Evidence pack.** Serve the production build locally or use an existing
   authorized preview. A review slug is public too. Never publish just to
   run a review. Capture the critic loop evidence in `captures/` with the
   commit or build identifier. Record which hosted checks remain untested.
2. **Assign each applicable role** to a fresh reviewer when delegation is
   available and authorized. Give them the role, verdict format, reachable
   build or captures, build identifier and evidence paths. If they cannot
   play, mark interactive criteria unverified.
3. **Validate each verdict.** Wrong format, an uncited PASS, a banned phrase,
   or a reviewer that edited code: throw it away and spawn a new one.
4. **Merge** into one punch list: dedupe, keep the highest severity, order
   blockers first. Hand it to the builder verbatim.
5. **Repeat** with a fresh panel until the gate passes. Post one line per
   round: `R<n>: 2 blockers, 5 majors (breaker 1/2, taste 0/3, ...); next: builder R<n+1>`.
   Round count is never a reason to stop or to soften.
6. **Gate.** Require no BLOCKER or MAJOR and a passing blind comparison.
   Report any CANNOT JUDGE items, including human listening for games with
   audio. Never infer a pass from missing evidence. Hand the verdict to the
   release owner. Only publish when authorized, following `deploy`.

**Repair causes, not lines.** Ten small fixes don't turn a 5 into an 8. Read all
the verdicts together, write down the one or two causes behind most findings, and
fix those and the blockers first, in parallel where files allow. Add nothing new
in that round: no level, character or mode, unless the cause is that there is too
little to do. A weak core or too little depth is a design fault: change the rules in
the design document, because a tweaked number is no new decision for the player. A
weak picture goes to light, density and the way the art is made before effects.
A part that is no better after two rounds gets rebuilt another way.

If the same findings come back three rounds running, stop fixing items and
spawn a fresh diagnoser with the last verdicts and captures (`critic-loop.md`,
§ Stuck loop): the problem is usually one level up (wrong art direction, a
core loop with no decision in it, a camera that frames nothing).

## Report to the person

Report what the panel observed, not what the builder intended: which roles
pass, the open findings with their evidence, and what needs a human. If the
person stops early, say plainly which roles still fail.
