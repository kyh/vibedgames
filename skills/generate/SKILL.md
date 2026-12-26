---
name: generate
description: "Run the `vg generate` CLI: search models, inspect schemas and pricing, run endpoints, upload inputs, track async jobs. The base every media skill here builds on. Use when making or editing any image, video, audio or 3D asset from the command line."
---

# Generate assets with `vg generate`

For editable geometry, route the generated model URL to `blender_import_asset` using the `blender` skill. Follow Blender jobs with `job_status`.

For game assets, use the connected generation tool for the medium, such as `generate_image` or `generate_music`. Read its schema for the inputs. If a job is pending, poll `job_status` with the returned `endpoint_id` and `request_id`, then use `action: "result"` once complete. Pass output URLs directly to the next tool.

Use the CLI below for catalog searches, custom endpoints and local files. Pass `--json` for structured output even when piping.

> **Vibedgames runtime.** The Vibedgames server holds the model API keys, so the only setup is a signed-in `vg`. If `vg` isn't on PATH or says you're not logged in, follow the `vg-setup` skill (no global install needed: `npx -y vibedgames@latest` stands in for `vg`). The CLI exposes `run`, `status`, `models`, `schema`, `upload`, `pricing`, `docs`, and one command per asset kind (`image`, `video`, `3d`, `animate-3d`, `music`, `sound`, `speech`, `remove-background`) — the read/write surface that maps to the queue, platform, storage, and docs APIs.

For the full command surface (every flag, every option, every example), see [references/full-reference.md](references/full-reference.md). For setup details, see the [Setup](#setup) section below.

## Critical rules

1. **Always use `--json` when an agent will read the output.** Pretty mode is for humans only.
2. **Never invent endpoint IDs.** Use `vg generate models "<query>"` to discover, `vg generate models --endpoint_id <id>` to verify.
3. **Inspect schema before running.** `vg generate schema <endpoint_id> --json` shows the exact field names. Guessed flags fail with 422.
4. **Save files with `--download`, not curl.** The CLI handles authentication, naming, and file format detection.
5. **Use `--async` for long-running generation.** Image work usually completes inline; video/audio/3D usually need queue + status polling.

## Command index

| Command                                                                  | Purpose                                                       |
| ------------------------------------------------------------------------ | ------------------------------------------------------------- |
| `vg generate models <query>`                                             | Search the catalog (or `--category`, or `--endpoint_id`)      |
| `vg generate schema <endpoint_id>`                                       | Inspect inputs/outputs (compact or `--format openapi`)        |
| `vg generate run <endpoint_id> --<param> <value>`                        | Execute a model                                               |
| `vg job status <endpoint_id> <request_id>`                               | Poll an async job (with `--result`, `--cancel`, `--download`) |
| `vg generate upload <path>`                                              | Upload a local file (returns a URL usable as a model input)   |
| `vg generate pricing <endpoint_id>`                                      | Check cost per call                                           |
| `vg generate docs <query>`                                               | Search generative-model documentation                         |
| `vg generate image\|video\|3d --prompt …`                                | Make one asset on the default model for it, inputs typed      |
| `vg generate animate-3d --model_url hero.glb --animation_action_ids 0,4` | Rig a character and bake clips by action ID                   |
| `vg generate music\|sound\|speech\|remove-background`                    | Same, for audio and cut-outs; `--help` lists each one's flags |

The asset commands pick the default model from the model-catalog skill (an image edit when `--image_urls` is given, image-to-video when `--image_url` is), upload local paths given to `*_url` flags, and take `--options '<json>'` for any other model input. They share `run`'s `--async`, `--download`, `--json` and `--field`. Use `run` for any other endpoint.

To make a generated GLB game-ready (inspect it, scale and ground it, simplify, compress, put every clip in one file), use `vg asset inspect`, `vg asset optimize` and `vg blender add-animations`: free and on this machine with nothing installed (add-animations bills only when it retargets a clip from another skeleton without Blender installed, on Vibedgames' servers), and each takes the URL a 3D generation returned (model-catalog → `references/3d.md`).

A `vg asset` or `vg blender` recipe that runs hosted (ffmpeg, Blender or a browser not installed here) returns a `job_id` in its `--json` result (`null` when it ran on this machine). The command waits and downloads by itself; if it is interrupted, or an MCP `asset_*` or `blender_*` tool hands back a `job_id`, follow it with `vg job status <job_id> --out <dir>`, which waits for the job and downloads its outputs, instead of submitting again.

> **Images can run through your own Codex plan.** The preference applies to `vg generate run` only. The typed `vg generate image` command always uses Vibedgames. With `vg config set generate.provider codex`, OpenAI image runs (`openai/gpt-image-*`) then go to the local `codex` CLI on the user's own Codex plan, with no Vibedgames auth or credits, while every other endpoint (Flux, video, audio, 3D) stays on the Vibedgames catalog. A run Codex can't serve (`--async`, a URL reference) uses Vibedgames and says so on stderr. `--provider codex|vibedgames` decides a single run, and the literal endpoint `codex` implies Codex unless overridden. On the codex path: images only, synchronous, local reference files only, and output is saved straight to disk — read `downloaded_files[]` from the `--json` result (there are no URLs). If `codex` is missing, a paid fallback needs an actual catalog endpoint and `--provider vibedgames`. Full contract (recognized inputs, JSON shape, failure semantics): [full-reference.md](references/full-reference.md#provider-codex-use-your-own-codex-plan-for-images).

## Credits

Each generation submitted to Vibedgames debits the account's credit balance: an estimated hold at submit, corrected to the actual cost when the result is fetched. Failed or cancelled jobs are refunded automatically. New accounts start at $0.00.

- **Check balance:** `vg credits` (or `vg credits --json` for agents). `vg generate pricing <id> --json` estimates cost before running.
- **If a submit fails with a FORBIDDEN error whose message starts with `insufficient_credits:`, STOP.** Retries cannot succeed — the balance is exhausted, and switching endpoints or re-queueing will fail the same way. Tell the human the balance; resume once `vg credits` shows a positive balance. Never start or complete a payment yourself.
- **If a submit fails with a BAD_REQUEST error whose message starts with `unknown_endpoint:`, the endpoint id has no published price, so it cannot be billed or run.** Retrying the same id fails the same way. Check it with `vg generate models --endpoint_id <id> --json` (usually a typo or a retired id), or find another with `vg generate models "<task>" --json`.

## Standard workflow

The canonical genmedia loop that every domain skill (character-design, cinematography, storytelling, …) runs:

1. **Resolve the endpoint.** Verify a known ID with `vg generate models --endpoint_id <id> --json`; fall back to `vg generate models "<task>" --json` / `vg generate docs "<topic>" --json` only when no routed endpoint covers the role.
2. **Inspect before running.** `vg generate schema <id> --json` for exact fields, `vg generate pricing <id> --json` when cost matters. Use only schema-supported fields (seed, reference image, image strength, negative prompt) and record what you used.
3. **Upload references** with `vg generate upload <path> --json`; reuse the returned URL.
4. **Run.** Stills usually complete inline; video/audio/3D need `--async` then `vg job status <id> <request_id> --json` to poll.
5. **Download** via `--download "./outputs/<dir>/{request_id}_{index}.{ext}"`, reading paths from `downloaded_files[]` — never curl URLs.

## Batches for a game

Generating a game's worth of assets is where credit and days get lost. Before
any batch:

1. **Prove one route end to end.** One asset from that endpoint and prompt
   style, downloaded, loaded in the running game, captured beside its
   reference and accepted. Only then buy the rest, and stop the batch the
   moment the route is shown not to reach the bar.
2. **Agree a cap and log every call.** Ask the human for a spend cap, check
   `vg generate pricing` per endpoint, and log the endpoint and estimate before each call.
   Add the request ID as soon as the submission returns. The running total comes from
   `vg credits --json` and the ledger, not from memory.
3. **Record every request so it can be rerun.** Keep the exact inputs (prompt,
   seed, reference URLs, endpoint) beside each output.
4. **Save at once, recover instead of rebuying.** Results expire upstream:
   always `--download`. A timed-out or interrupted job is recovered, not
   submitted again (see "If a job's outcome is ever ambiguous" below).
5. **One art direction.** Every generated asset follows one composed
   reference image of the game seen from the player's camera; a held or
   collected item is generated from an image of that item alone.
6. **References guide composition, not facts.** A generated image can set mood
   and layout; how a real object, text or mechanism looks comes from real
   references. Generated hard-surface objects held close to the camera top out
   at passable: prefer authored, procedural (`image-to-threejs`) or licensed
   models there, and keep each source and licence on file.
7. **It counts once it is in the game.** An asset that is generated but never
   loaded is waste; one shown only in a hero still is unverified.

## Quick patterns

### Run a model and download the result

```bash
vg generate image \
 --prompt "pixel-art knight sprite, side view" \
 --download "./out/{request_id}_{index}.{ext}" \
 --json
```

Any other endpoint runs the same way: `vg generate run <endpoint_id> --<param> <value> …`.

### Async + poll

```bash
vg generate video --image_url ./knight.png --prompt "the knight swings his sword" --async --json
# Substitute both IDs from the response. Repeat this read until COMPLETED.
vg job status <endpoint_id> <request_id> --json
# Only then fetch the result.
vg job status <endpoint_id> <request_id> \
 --download "./out/{request_id}_{index}.{ext}" \
 --json
```

**If a job's outcome is ever ambiguous, recover — don't resubmit.**

- Capture `request_id` the moment a submit returns (`--field request_id`, or `request_id` in the `--json` result) and resume with `vg job status <endpoint_id> <request_id>`.
- Never re-`run` after an ambiguous failure (connection lost, unclear response). Reconcile the request id or job history first; if none can be recovered, say so and get authorization before a potentially duplicate paid request.
- Retry only idempotent reads (`status`, `--download`) with backoff. A single transient error is not a completed recovery — exhausting bounded retries leaves the job pending, not permission to submit again.

### Chaining and polling

- **The next step takes the URL**, `result.images[0].url` (or `--field
  "result.images[0].url"`, quoted: an unquoted `[0]` is a glob in zsh).
  `downloaded_files` holds local paths as plain strings, so
  `downloaded_files[0].url` is `undefined` and poisons every later call.
- **`status --result` fetches once; it does not wait.** A 400 saying the
  request is still in progress means poll the same `status` call again in
  10–15 s (see "If a job's outcome is ever ambiguous").
- **Fire parallel jobs, poll in sequence.** Each `run --async` returns at
  once and all run server-side together; poll each `status` one after
  another so one failure doesn't cancel the rest.
- **`--download` paths are relative to the shell's cwd.** From a monorepo
  root, pass the game's own path (`games/my-game/public/assets/…`).

### Upload then run

```bash
URL=$(vg generate upload ./knight.png --field url)
vg generate image \
 --image_urls "$URL" \
 --prompt "same knight, armour recoloured crimson" \
 --download "./out/{request_id}_{index}.{ext}" \
 --json
```

### Discover when the user names a fuzzy task

```bash
vg generate models "background removal game sprite" --json
vg generate models --category text-to-video --limit 5 --json
vg generate docs "webhook callbacks" --json
```

## Setup

Signing in and the no-install fallback (`npx -y vibedgames@latest` for `vg`) are the `vg-setup` skill. The Vibedgames server holds the model API keys, so there is no per-machine API-key step. Output modes and JSON conventions: [full-reference.md](references/full-reference.md).
