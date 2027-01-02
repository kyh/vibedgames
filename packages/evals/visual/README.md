# Blind visual benchmark

See the [first trial](trial.md), [Three.js follow-up](threejs-trial.md) and [references library trial](references-trial.md) for observed failures and review disagreements.

Use this when changing game creation skills. The question is whether a fresh builder makes the action, world and payoff read at **both** sizes. Keep the absolute quality verdict separate from which version a reviewer prefers.

## Build matched pairs

Run [arcade](arcade.md), [puzzle](puzzle.md), [depth](depth.md) and [rail](rail.md) independently. For 3D skill changes, run the night market twice with new builders on both sides, then the railway once. Use the same skill snapshots in all three pairs and record every attempt. Use a new empty directory and fresh agent for each side. Give both the same model, budget, brief and engine files. Change only the skill snapshot. Record both commits, the builder settings and any missing tools. Preserve the first attempt, including broken builds.

Example setup from the repository root after installing dependencies, using the working tree for the candidate. Choose the exact baseline commit. If the candidate is uncommitted, save its diff and any untracked skills with the run.

```sh
work=$(mktemp -d)
game=arcade
mkdir "$work/left" "$work/right"
baseline=$(git rev-parse origin/main)
git archive "$baseline" skills | tar -x -C "$work/left"
cp -R skills "$work/right/"
for dir in "$work/left" "$work/right"; do
  cp "packages/evals/visual/$game.md" "$dir/brief"
  cp node_modules/.pnpm/phaser@4.2.1/node_modules/phaser/dist/phaser.min.js "$dir/"
  cp node_modules/.pnpm/three@0.187.0/node_modules/three/build/three.module.js "$dir/"
  cp node_modules/.pnpm/three@0.187.0/node_modules/three/build/three.core.js "$dir/"
done
echo "$work"
```

Send each builder only its directory and this instruction.

> Work only in the supplied directory. Read brief and build that game using the supplied skills. Budget five minutes, one implementation pass. Browser checks will be done separately. No other directories or delegation.

## Capture

Run one pair at a time. Use a Playwright Chromium installation or set `CHROMIUM_PATH` to a local Chromium executable. Supply trusted static folders containing `index.html`. The runner serves requests from the respective build through Playwright and blocks external HTTP requests. It does not publish anything.

```sh
node scripts/visual-benchmark.ts "$game" "$work/left" "$work/right" "$work/review"
```

The output directory must be new. Give reviewers only `blind/`, the brief and the references. Open `blind/index.html` to compare frames. Keep `key.json` private until verdicts are recorded. Each pair gets a random A/B assignment.

- Phone uses touch at 390×844 CSS pixels. Desktop uses a mouse at 1440×900. Both are Chromium emulation. Check the recorded layout viewport and zoom. Missing `width=device-width, initial-scale=1` metadata can offset taps on mobile. A mismatched layout size fails the run.
- The opening follows one second of visible canvas. Each input samples action at about 300 ms and the expected settled state at about 1600 ms. In `run.json`, `inputRequestedAt` and `start` bracket input dispatch. `requestedAt` and `completedAt` bracket each screenshot in milliseconds since navigation. These bounds cannot prove the exact animation timing or 1.4 second deadline. Captures can stall rendering, especially on software GPUs. The runner allows up to 90 seconds per browser operation so that a slow screenshot can complete. This timeout is independent of the requested in-game action duration. Run without other CPU-heavy jobs.
- For 3D, inspect foreground and background separation, vendor silhouettes or bridge joints, and the final state after effects settle. Check the title, icons and longest prompt at full resolution. The recorded `viewport.characterSet` and `viewport.bodyHeight` can help explain broken glyphs or a missing backdrop. A zero-height body with a CSS gradient fails the check because the backdrop can disappear. A separately sized stage may use a zero-height body without a gradient.
- The puzzle also tries the wrong valve first. Confirm that progress stays at zero. For every game verify three distinct advances, a visible result and the next input restoring the opening state. Filenames describe **expected** states. A late result in `restart.png` is a failure of the sampled sequence. Repeat in isolation before diagnosing the cause.
- A nonzero exit signals a capture or browser error. A clean exit says nothing about visual quality or gameplay correctness. Keep incomplete runs and flag missing evidence. These frames cannot establish animation continuity, sound, performance or real-device behavior. Use the full `game-review` loop for release.

## Inspect a fast transition

For a second look when normal capture missed the action, repeat with a new output directory and `--stepped`.

```sh
node scripts/visual-benchmark.ts rail "$work/left" "$work/right" "$work/motion" --stepped
```

This optional diagnostic pauses the browser clock before navigation and advances in 100 ms jumps. Each input gets frames at 300, 800, 1400 and 1600 ms of simulated time. For the railway, inspect the first descending span, train position halfway through the final action, arrival and reset. Each invocation randomizes the labels again. Keep the keys private and pair runs by build after independent review.

Use this only for elapsed-time animation. Skipped animation frames, clamped deltas and timer callbacks can change simulation behavior. The browser clock does not control CSS animations or the audio clock. Keep the real-time captures as the primary result and report timing limits explicitly.

## Judge before revealing the key

Lock four comparable gameplay references per brief in advance. Use [the reference list](references.md) for continuity or record replacements with a reason. Keep third-party images outside the repo and builds. Compare lighting, silhouette, material detail and composition at comparable display sizes. The references are examples of finish, never source assets.

Use two independent reviewers per pair. Give each the following prompt without builder history.

> Review each version and viewport independently against the brief and shipped references. Mark each row PASS, FAIL or BLOCKED. Cite frame paths and what a player can actually see. Inspect at full resolution as well as thumbnail size. Then choose A, B or tie per device and explain the deciding evidence.

| Row                | Required evidence                                                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Framing            | The first subject, objective and controls are readable. Check the furthest actor and the space behind the HUD at full extension. Look for clipping, occlusion or unused bands. |
| Art                | The environment has comparable depth and material detail to the references. Inspect exposed edges, repeated shapes, intersections and lighting.                                |
| Action             | A viewer can locate the interaction, read its effect and follow progress without relying solely on status text.                                                                |
| Outcome and replay | The world visibly resolves, the result is legible against the scene and the next input restores play.                                                                          |

Record case, device, label, four verdicts, evidence and preference for each reviewer. After revealing the key, report disagreements separately. Require all rows on both devices and agreement from both reviewers to claim a pass. For a general improvement claim, repeat with independent builds and new briefs. A single matched pair is exploratory.
