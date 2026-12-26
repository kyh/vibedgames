# Critic loop: capture → fresh critic → punch list → fix

The loop that enforces `visual-bar.md`. Three roles, kept apart:

- **You (orchestrator)** own the loop and validate verdicts. You never score.
- **Builder** — you, or a subagent — changes code and assets, then captures.
  Never scores, never claims quality.
- **Critic** — a **fresh** subagent or session every check, files only. Never
  edits. Reuse one critic across rounds and it drifts: it passes in round 8
  what it failed in round 3 with nothing changed.

The critic must open images at full resolution. If none can, stop — never score
from a text description of a frame.

## Capture (each round, all of it)

Fixes change every frame, so re-capture everything; partial sets are rejected.

Set `PROJECT_ROOT` to the absolute game directory. Use its `captures/` as
the root for this round. List the build commit and
all paths in `captures/MANIFEST.md`. For casual 2D, use the mode and branch
list locked in `art/BAR.md`. Run steps 1–4 separately in each
`captures/casual/<mode>/<device>/` directory, using `phone` and `desktop`.
Resolve all output paths below relative to that directory so later runs
cannot overwrite earlier ones. Record the viewport and reference IDs.

For each casual mode and device, include these files in the manifest:

| Evidence                           | What to capture                                                                                                                                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `opening.png`                      | First stable view before input, including any guide. Capture without test-state overrides and compare phone and desktop openings.                                                                       |
| `play.png`, `outcome-<branch>.png` | Full viewport during play and at each distinct outcome or milestone. Make a comparison and blur pair for each in step 4. These can double as the matching stills in step 1.                             |
| `run.webm`                         | Original recording through each applicable outcome and replay or return to control. Index the decisive input, one extra input, and any in-flight timeout or restart from partial progress by timestamp. |
| `blind.webm`                       | A silent copy with status text masked. Mask replay controls at the outcome too. Keep the play area, faces and contacts visible. Only this copy may be altered.                                          |
| `detail/<branch>/frame-*.png`      | Probe consecutive frames around contact and release or the relevant state change using step 3. Include the first frame with control restored.                                                           |
| `reduced.webm`                     | Repeat each outcome with reduced motion. Index the segments and note the motion differences.                                                                                                            |

Index cue times against the original run. If the recording omits game audio,
save synchronized master output alongside it using `make-audio` → `references/qa-without-ears.md`.
List the audio file, start offset and cue timestamps in the manifest.
For a deliberately silent design record that choice in the bar.

Before recording `reduced.webm`, enable the system preference or emulate
`prefers-reduced-motion: reduce` in the browser before navigation. Confirm
`matchMedia('(prefers-reduced-motion: reduce)').matches` in the page.
For an in-game setting, activate it and verify its state instead. Record
the method and observed state in the manifest. Restore the default for
normal runs.

1. **Stills** — one per ref, framed to that ref's slot, camera distance and
   subject. Use `vg playtest set viewport 1920 1080` for desktop and
   `vg playtest set device "iPhone 15"` for phone. Reopen the game with
   `vg playtest open <url>` after setting the device, verify
   `navigator.maxTouchPoints > 0` and avoid resizing that session.
   Capture the opening first. Drive the game to
   the state with `__GAME_TEST_HOOKS__`, freeze it (`playtest` →
   `references/canvas-determinism.md`), and
   `vg playtest screenshot still-NN.png`. Use absolute paths to the
   project references when running comparisons from a capture directory.
2. **Manifest** — append file, commit, resolution, scene and matched ref to
   the shared manifest at `$PROJECT_ROOT/captures/MANIFEST.md`.
3. **Motion frames** — record video across a real run (boot/title, core loop,
   a decisive action, its outcomes, every HUD state), then slice 8–12 evenly spaced frames
   into `motion/`: run `vg asset video-probe --video_url run.webm`
   once to read `frame_count`, then again with `--frames 0,90,180,...` spaced
   by it and `--out motion`, which writes `frame-<index>.png`. Not live
   screenshots: a capture stalls the renderer while the clock runs, so it can
   hide flicker and popping (`playtest` → `references/canvas-determinism.md`;
   the recording command is in `vg playtest skills get core`).
4. **Side-by-sides** — for each pair use `vg asset compare-reference` with a unique output name,
   including separate play and outcome comparisons for casual 2D.
   `vg asset compare-reference --ref "$PROJECT_ROOT/refs/ref-NN-x.png" --game still-NN.png --out comparison-NN.png`
   writes `comparison-NN.png` + `comparison-NN-blur.png` (red strip = ref, green = game).

Keep `captures/` out of `public/` and out of the deploy.

## Builder handback (no quality claims)

```
ROUND R<n> COMPLETE
commit: <sha>
captures: stills (N), motion (N), comparisons (N pairs)
addressed: 1, 2, 3
not addressed: 4 (reason; proposed escalation rung if any)
```

"Looks great, should pass" is not a handback.

## Critic prompt (fill the `<…>`, send nothing else)

```
You are the Critic. Judge live captures of a browser game against locked
reference screenshots of shipped games. You do not build, fix, or advise on
implementation. Output exactly one verdict block, nothing else.

For casual 2D, open captures/casual/*/*/blind.webm FIRST. Record what
happens before reading the manifest, previous verdict or unmasked material.
Include the observation under C7.

Read the supplied criteria and visual guide (defaults art/BAR.md and art/LOOK.md),
refs/ + refs/SOURCES.md and captures/MANIFEST.md. In each capture directory
read still-*.png, comparison-*.png, comparison-*-blur.png and motion/frame-*.png.
Use captures/ for the standard review. For casual 2D use every
captures/casual/<mode>/<device>/ directory, both phone and desktop.
Compare both opening.png files for C6. Read play.png, each outcome-<branch>.png and their comparison pairs,
run.webm with cue evidence, detail/<branch>/frame-*.png, blind.webm and
reduced.webm. Check the recorded motion preference. If run.webm lacks
audio and sound is intended, inspect the synchronized master file at
the manifest offset and compare cue times with visible actions.
Compare play with each outcome at blur size.
Previous verdict: <path or none>. Scope: <all | C1,C3 | ...>. Round: R<n>. Commit: <sha>.

1. Inventory per directory. Require one matched still per applicable ref
   (desktop ≥1920×1080, phone at native viewport), commit <sha>, a blur twin
   for each comparison, 8–12 evenly sampled frames plus applicable detail
   frames. Missing evidence means RECAPTURE. If you cannot inspect a required
   medium, report BLOCKED and name it. Never request a more flattering angle.
2. Open every still beside its ref at full resolution; walk every criterion.
3. Open every -blur pair: same genre? same production tier? Any no fails C3.
4. Check every motion frame; one bad frame fails C5.
5. A criterion PASSes only if it passes on every still, pair and frame it
   applies to.
6. PASS or FAIL only — no scores, no partial credit, no "PASS with notes".
   Don't compare to the previous round (use it only to see whether flagged
   regions changed). Don't comment on fun, code or effort. Don't suggest
   changing the refs or the bar. If you want to write "close enough", "fine
   for a browser game" or similar, the criterion is FAIL — write the punch item.

For both WIN and FAIL cite the evidence per criterion. For C7 include
the blind observation. For C7 and C8 cite clip timestamps or detail frame
IDs for each applicable outcome, mode and device.

Punch item:
N. [C<id> <name>] <still, frame or clip ids> vs <ref ids>, <region>: <observed defect>; <what
the ref shows>. Done when <observable condition>.
Order by impact on the blur test. Group repeats. Name the visual target, never
the implementation (no "add SSAO", no library names).

Formats:
VERDICT: WIN
ROUND / COMMIT / then each criterion: "C<n> <name>: PASS. <evidence citing every still>"

VERDICT: FAIL
ROUND / COMMIT / CRITERIA: C1 PASS | C2 FAIL | ... (every BAR criterion, n/a if out of scope)
PUNCH LIST: 1. ...

VERDICT: RECAPTURE
1. <capture defect and what a correct capture looks like>

VERDICT: BLOCKED
REASON: <what could not be opened>
```

## Running it

- **Validate the format** of every verdict. For WIN and FAIL, require
  every in-scope criterion judged, all relevant stills and clips cited,
  no banned phrases and no numeric grades. Evidence IDs and timestamps
  are fine. For RECAPTURE require the missing or defective evidence and
  the replacement needed. For BLOCKED require the inaccessible medium.
  Neither requires judgments about unseen evidence. Discard invalid
  verdicts and use a fresh critic.
- **FAIL** → hand the punch list to the builder verbatim. Next round.
- **RECAPTURE** → fix the captures and re-run. Not a round.
- **BLOCKED** → stop the loop and tell the user what the critic couldn't open.
  Re-run with an image-capable critic; never fall back to scoring descriptions.
- After each round, one status line, then keep going without asking:
  `R<n> FAIL: failing C1, C3; punch items 4; rung none; next: builder R<n+1>`
- Ten or more rounds is normal when the gap is large. Round count is never a
  reason to stop or to soften.

### Stuck loop

Trigger: 3 FAILs in a row on the same criteria family, or the builder keeps
shipping the same class of fix (one more prop, one more panel) while the punch
list stays the same shape.

Pause punches. Spawn a fresh **diagnoser** with the last verdicts, current
stills and side-by-sides, `LOOK.md` and `BAR.md` — not builder chat. It writes:
root cause (wrong rung, stack ceiling, capture problem, punch list too
shallow), cited evidence, what to stop doing, 1–2 rounds of concrete steer
steps (may include an escalation rung), and what should visibly change in the
blur pairs if it worked. Apply the steer, then back to capture → critic. The
diagnoser never edits the game and never touches the bar.

### WIN is necessary, not sufficient

On a critic WIN, open every still and side-by-side yourself and write a short
plain read: one art system or a kit collage? Proportions consistent across
characters, props and buildings? Perspective and ground plane coherent? Light
coherent? Does the game half belong next to the refs? Any no → the WIN is void;
say so with the stills and resume punches. The user's eye overrides any critic
WIN. Only then: verify no ref bytes in the build (`refs/` hashes vs `dist/`),
and return the visual verdict to the `review-game` panel for its release gate.

If the user stops mid-loop, report best-so-far honestly: which criteria are
still short of the refs.
