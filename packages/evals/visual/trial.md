# Visual benchmark trial on PR 492

The first comparison used skills from `f6b8f0001` (main) and `24429e283` (PR). Six fresh agents each had one five-minute pass with the [matched briefs](README.md), Phaser 4.2.1 and Three.js 0.187.0. They drew original art in code. No image generation, outside assets or publishing were involved. Chromium 151 captured 116 frames across twelve sessions. The phone was emulated. Four fresh reviewers judged the randomized pairs, one per brief and one across all briefs.

## First comparison

| Brief  | Phone preference | Desktop preference | Evidence                                                                                                                                                                                                                                                 |
| ------ | ---------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arcade | Both chose main  | Both chose PR      | Main's landing marker, rooftop detail and celebration ribbon were clearer on phone. On desktop, main's `outcome.png` still showed two deliveries and `restart.png` showed victory. The mismatch repeated in an isolated rerun with label order reversed. |
| Puzzle | Both chose PR    | Split              | The PR's raised wings and progress symbols read well on phone. On desktop the center valve crowded the clock and repeated gears flattened the edges. The second reviewer preferred its instructions.                                                     |
| Depth  | Split            | Split              | On desktop one reviewer spotted a dark polygon through the PR's entrance carpet. The other preferred its quieter backdrop. The PR's lit lanterns and main's clearer progress icons divided the phone vote.                                               |

All twelve browser sessions logged zero errors. The state mismatch still failed review. Captures were initially run concurrently across briefs. Screenshot delays and software rendering prevent conclusions about animation speed or the cause of the missed state.

The results informed the next skill revision. Plan opening, action and payoff together. Vary repeated structures by their use. Keep controls clear of surrounding outlines. Inspect overlapping surfaces from both cameras. Verify the actual state after every input.

## Follow-up

Three more isolated builders used the revised skills on the same briefs. Two new reviewers each assessed all three pairs. We reused the main builds and captured both sides again. The second pass ran one pair at a time. Quality judgments apply to the captured states, with a disagreement or missing evidence counting against a pass.

| Brief  | Phone preference | Desktop preference | Revised build                                                                                                                                                                                                                                |
| ------ | ---------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arcade | Split            | Both chose PR      | Both reviewers passed both sizes. The glider pose, grounded landings and celebration were clear. Main still showed victory in the desktop restart frame. The reviewers disagreed on that reset, so the recorded frame decides.               |
| Puzzle | Split            | Both chose PR      | Both reviewers passed both sizes. Layered machinery, reflected water, exposed brickwork and the raised wings made the change of state legible. One reviewer preferred the larger owl on main.                                                |
| Depth  | Both chose main  | Both chose main    | Both reviewers failed the revised build's visual cohesion at both sizes. It had a white sky, almost invisible progress icons and garbled symbols. The replay control obscured its own text on phone. Both saw the market fill with visitors. |

**Two of three revised games passed all four visual rows at both sizes.** Across the six device comparisons, reviewers agreed on two preferences for the PR and two for main, with two splits. A preference and a pass measure different things. The test covers a narrow set of short interactions, one new sample per brief and no generated assets. It cannot establish consistent commercial quality, sustained gameplay or motion quality.

## Diagnostic follow-up

A separate Chromium test isolated the market's HTML overlay without changing its score. The original document decoded as Windows-1252. All children were positioned outside normal flow, leaving the gradient's container zero pixels high. The phone replay control split into two rectangles. With explicit UTF-8, a viewport-sized background and an inline-block control, the star glyph rendered correctly, the container heights were 844 and 900 pixels, and the control occupied one rectangle at each size.

The playbook and UI skill now call for those checks. The overlay diagnosis verifies the specific fix. The [Three.js follow-up](threejs-trial.md) tests the updated instructions with new builders and a second brief.
