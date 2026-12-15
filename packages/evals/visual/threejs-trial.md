# Three.js visual trials

## Protocol

These trials followed the [earlier market failure](trial.md) on PR 492. Each builder used a fresh directory, the same five-minute brief, Three.js 0.187.0 and code-drawn assets. Two independent blind reviewers assessed each pair against [four gameplay references](references.md#depth-and-rail). Each saw only the brief, references and captures. A pass requires agreement on all four [visual criteria](README.md#judge-before-revealing-the-key) on both emulated sizes. A preference alone earns no pass.

The first round compared the skills on main at `f6b8f0001` with the PR at `62c0c0c19` after the staging guidance, before the explicit CSS and terrain clearance examples. Two pairs used [the market](depth.md) and a third used [the railway](rail.md). We compared all eight fresh builders’ skill directories byte for byte with the corresponding Git snapshots. We kept the original builds unchanged and separated corrections from new generations.

## Night market

| PR build      | Phone | Desktop | What the reviewers saw                                                                                                                                                                   |
| ------------- | ----- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First market  | Pass  | Fail    | Both preferred it on both devices, but one failed desktop art. Rock faces pierced the path in `opening.png` and `outcome.png`. The main build lost its pale prompts against a white sky. |
| Second market | Fail  | Fail    | Both preferred main. The PR's white sky swallowed the title throughout play. One reviewer also found the first stall's change of light ambiguous.                                        |

All four PR sessions decoded as UTF-8. Both markets had a zero-height body. The first painted its own sky, while the second relied on a gradient on the collapsed body. Checking the height alone would have rejected a working layout.

We separated two questions. Can an independent repair pass address the recorded failures? Can brand-new builders avoid them without seeing the earlier games? The revised skills include a full-viewport CSS example and a check for the highest point of a transformed mesh beneath a walking surface. The runner reports body height and character set, and flags a body gradient with zero height. A controlled fixture reproduced that failure on both sizes and passed with a separately sized stage.

### After one review pass

Two independent agents received separate copies of the original PR markets, the review frames and the relevant defects. Two new blind reviewers then graded the corrected games against the same references. This pair measures the effect of review and repair. It does not compare the PR with main.

| Build         | Phone | Desktop | Observed change                                                                                                                                                                               |
| ------------- | ----- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First market  | Pass  | Pass    | The paving was clear, all three faces were visible and the stalls lit left, right, center. Both reviewers noted a clipped peripheral lantern on phone and some facial highlights washing out. |
| Second market | Pass  | Pass    | The gradient filled the frame. The elevated rear lights read separately from the two front stalls. The replay button remained legible. Low awnings still hid the tips of ears.                |

Both reviewers observed a complete return to the opening state. Neither found the surface detail as varied as the shipped references. Passing the visual checks does not establish equivalent production value.

### Fresh builds with the final skills

Two additional agents received the revised skill files at `38e077703` and the original market brief. They saw no prior game, feedback or screenshots. Their skill files matched the packaged plugin byte for byte. Two other reviewers judged this pair without seeing the assignment key.

| Build | Phone | Desktop | Evidence                                                                                                                                                                                                                                                                                                                                           |
| ----- | ----- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A     | Pass  | Fail    | Both reviewers could follow the rabbit, panda and rear vendor lighting up in order. On desktop the front awnings hid the rear counter and progress icons touched the roof at the outcome. One reviewer failed framing and outcome, the other failed art for the repetitive blossom clusters and rough island rim. Both saw replay reset the scene. |
| B     | Pass  | Pass    | Illustrated signs, masonry and tiered displays distinguished the stalls. The rabbit and cat waved in sequence. The bear, overhead lamps and three new visitors marked completion. Replay cleared the visitors and reset the lights. Both reviewers noticed foliage across the bear's muzzle.                                                       |

Phone preferences split. Both preferred B on desktop. Both games avoided the white sky, character encoding and broken replay text seen in earlier trials. One of two fresh games cleared the full review. The remaining desktop miss shows why checking the final camera with progress indicators and scenery at maximum height matters.

## Railway

The same first-round skill snapshots faced a different interaction. Three bridge pieces drop into a gorge and a train crosses the completed track. We ran both builds without changes.

- **Simulated time.** Two blind reviewers passed the PR build on every criterion at both sizes. Each span was airborne at 300 ms and in place by 800 ms. In `outcome-800.png` the engine was crossing. It was parked by `outcome-1400.png` and `restart.png` restored the gaps, engine and empty indicators. Both reviewers noted that gold particles briefly covered part of the boiler and station clock.
- Both preferred the PR on both devices. The main build's train was still crossing after the fourth input. Its post-arrival replay remained untested in that sequence. The simulated clock provides evidence of ordering and visible changes, without measuring real frame rate.
- **Real time.** The initial run timed out during one desktop screenshot and two canvas waits while repository tests were running. We retained the failed run and repeated the same builds alone, with a 90-second browser operation timeout.

Two new reviewers examined the real-time repeat. Both passed framing, settled actions and outcome/replay for both builds on both sizes. Both preferred main on phone for the red train's contrast against green terraces and the PR on desktop for its layered ridges and varied canopy.

| Real-time build | Phone                                                                | Desktop                                                                                                                                      |
| --------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| PR              | Pass for settled states. The autumn foliage competed with the train. | Fail. One reviewer passed art for the shoreline foam and truss details. The other failed it for broad untextured surfaces and angular steam. |
| Main            | Pass for settled states. Low contrast weakened the progress display. | Fail. Both flagged repeated flowers and the bare cliff.                                                                                      |

Motion was **blocked** in all four real-time sessions. The first action frames were requested 1.1–4.4 seconds after the logged step starts on this software renderer. By then the spans had settled. The longer interval also allowed the main train to arrive before replay. The simulated captures explain the timing discrepancy but cannot override the desktop art disagreement.

## What this establishes

One fresh market and both independently repaired markets passed blind review at 390×844 with touch and 1440×900 with a mouse. The railway passed in simulated time and missed the full real-time verdict. The eight new builds and two repairs show that the Three.js workflow can produce a passing game. They leave first-pass consistency, frame rate on physical devices and parity with shipped games open. Keep a full-size desktop review of exposed materials and check the final composition with the HUD visible before accepting a build.
