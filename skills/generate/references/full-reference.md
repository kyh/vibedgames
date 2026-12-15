# vg generate: Full CLI Reference

Complete command surface. SKILL.md has the trigger surface and quick patterns; this file is the manual.

## Install

```bash
npm install -g vibedgames            # optional: puts `vg` on PATH
npx -y vibedgames@latest generate …  # same thing, no install
```

Commands that reach Vibedgames need a signed-in account (`vg login`, or an API key in `VG_TOKEN`); see the `vg-setup` skill. The `codex` provider below needs no Vibedgames account. The Vibedgames server holds the model API keys, so there is no per-machine API-key configuration step.

## models: search and inspect

```bash
vg generate models "text to video"
vg generate models "flux" --category text-to-image
vg generate models --category text-to-speech --limit 5
vg generate models --status all # include deprecated
vg generate models --endpoint_id fal-ai/flux/dev,fal-ai/flux/schnell # specific models
vg generate models --endpoint_id fal-ai/flux/dev --expand openapi-3.0
vg generate models "flux" --cursor <token> # pagination
```

| Option          | Description                                               |
| --------------- | --------------------------------------------------------- |
| `--category`    | `text-to-image`, `image-to-video`, `text-to-speech`, etc. |
| `--status`      | `active` (default), `deprecated`, `all`                   |
| `--limit`       | Max results (default 20)                                  |
| `--cursor`      | Pagination token from a previous response                 |
| `--endpoint_id` | Fetch specific model(s), comma-separated or repeated      |
| `--expand`      | `openapi-3.0`, `enterprise_status`                        |

## schema: inspect inputs/outputs

```bash
vg generate schema fal-ai/flux/dev
vg generate schema fal-ai/flux/dev --format openapi
```

| Option     | Description                                          |
| ---------- | ---------------------------------------------------- |
| `--format` | `compact` (default) or `openapi` (full OpenAPI JSON) |

Always run `schema` before `run` for an unfamiliar endpoint. The exact field names matter, guessed flags fail with 422.

## run: execute a model

```bash
vg generate run fal-ai/flux/dev --prompt "pixel-art slime enemy, side view"
vg generate run fal-ai/flux/dev --prompt "pixel-art slime enemy" --num_images 2
vg generate run fal-ai/veo3.1 --prompt "a wolf running through a snowy forest" --async
vg generate run fal-ai/flux/dev --prompt "pixel-art slime enemy" --download
vg generate run fal-ai/flux/dev --prompt "pixel-art slime enemy" --num_images 3 \
 --download "./out/{index}.{ext}"
vg generate schema fal-ai/flux/dev # the parameters a model takes as flags
```

Any model input parameter can be passed as `--<param> <value>`. Run `vg generate schema <endpoint_id> --json` to see a model's accepted parameters; pass each as `--<param> <value>`.

| Option                  | Description                                                                                                                                                                                                                                                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--<param>`             | Any model input parameter                                                                                                                                                                                                                                                                                                                   |
| `--async`               | Submit to queue without waiting, returns a `request_id`                                                                                                                                                                                                                                                                                     |
| `--provider <name>`     | Backend for this run: `vibedgames`, or `codex` for **image generation** through a locally-installed Codex CLI (see below). Without it, the saved `generate.provider` preference applies; the literal endpoint `codex` implies Codex unless overridden.                                                                                      |
| `--download [template]` | Save every media URL in the result. Optional template uses `{index}`, `{name}`, `{ext}`, `{request_id}` placeholders. Omitted → cwd with source file names. Trailing `/` or existing dir → dir + source names. Plain filename + multiple outputs → `_1`, `_2` collision suffixes. Downloaded paths appear under `downloaded_files` in JSON. |

### Provider: codex (use your own Codex plan for images)

If you have a Codex plan that includes image generation, the `codex` provider generates images locally through the `codex` CLI instead of the Vibedgames catalog — nothing hits the Vibedgames backend. Opt in once with `vg config set generate.provider codex` (or `VG_GENERATE_PROVIDER=codex` for one shell): OpenAI image runs (`openai/gpt-image-*`) that Codex can serve then go to Codex, and every other endpoint stays on vibedgames. A run Codex can't serve (`--async`, a URL reference) uses Vibedgames and says so on stderr. `--provider codex` forces Codex for one run whatever the endpoint; Codex runs its own built-in image model, so use it for OpenAI-style image work only. It needs **no Vibedgames auth** (`vg login` / `VG_TOKEN` are not required); the only credential is your own signed-in Codex plan.

```bash
# Text-to-image via your Codex plan. The endpoint_id is required by the
# command but ignored for codex (Codex uses its own built-in image model).
vg generate run codex --provider codex --prompt "a fox in a hat" --json

# Multiple images + a download template (same {index}/{ext}/{request_id} syntax).
vg generate run codex --provider codex --prompt "a fox" --num_images 2 \
  --download "./out/{request_id}_{index}.{ext}" --json

# Image edit: pass a LOCAL file path as the reference (no upload needed).
vg generate run codex --provider codex --image_url ./slime.png \
  --prompt "recolour the slime toxic green" --download ./out/ --json

# Opt in once: OpenAI image runs go to Codex from now on.
vg config set generate.provider codex
```

Notes:

- **Requirements:** the `codex` CLI on `PATH` (`npm install -g @openai/codex`) and a signed-in Codex plan with image generation (`codex login`). `vg config set generate.codex-bin <path>` points at a specific binary.
- **Images only.** Codex has no video/audio/3D generation; use the default provider for those.
- **Always synchronous.** `--async` is rejected — Codex writes files directly, so there is no queue or `request_id` to poll.
- Recognized inputs: `--prompt` (required), `--num_images` (1–8), size hints (`--image_size` / `--aspect_ratio` / `--width` + `--height`), and local reference files (`--image_url` / `--image_urls`). Other model params are ignored.
- Output always lands on disk (there are no remote URLs). Without `--download`, files are written to the cwd as `codex-image-<request_id>-<index>.png`; paths appear under `downloaded_files` in JSON.

**JSON output shape** (agents: read `downloaded_files` for the on-disk paths — there are no URLs to fetch):

```jsonc
{
  "status": "completed",
  "provider": "codex", // present only on the codex path; absent for vibedgames
  "endpoint_id": "codex", // echoes the positional arg; not meaningful for codex
  "request_id": "8455b74a", // locally-generated id (not a queue id — cannot be polled)
  "result": { "provider": "codex", "prompt": "<expanded prompt>", "images": [{ "path": "…png" }] },
  "downloaded_files": ["/abs/out/8455b74a.png"], // ← the deliverable
  "download_failures": [{ "url": "<source path>", "error": "…" }], // only if a copy failed
  "ignored_references": ["https://…/slime.png"], // only if a non-local reference was dropped
}
```

`ignored_references` lists any `--image_url`/`--image_urls` values that were **not** local files — Codex can only attach on-disk references, so URLs are dropped (also warned on stderr). If you need a URL as a reference, download it locally first and pass the path.

**Output passthrough.** Codex's own stdout/stderr (progress and messages) is forwarded straight to this command's **stderr** as it runs — even under `--json`/`--quiet` — so `stdout` stays a clean JSON document while the user still sees what Codex is doing.

**Failure semantics** (deterministic, for agent control flow):

- Success → exit `0`, `downloaded_files` non-empty.
- `codex` not on `PATH`, exec non-zero, or zero images produced → the command prints a single clean `ERROR` line to stderr (no stack trace) and exits **non-zero**; the message says which (missing binary / declined request / no image access) and names the Vibedgames fallback. Codex's own output already streamed to stderr above it.
- Every copy failed → exit `1` with `download_failures` populated and `downloaded_files` empty.

## status: async job

```bash
vg generate status fal-ai/veo3.1 <request_id>
vg generate status fal-ai/veo3.1 <request_id> --result
vg generate status fal-ai/veo3.1 <request_id> --logs
vg generate status fal-ai/veo3.1 <request_id> --cancel
vg generate status fal-ai/veo3.1 <request_id> --download ./out/ # implies --result
```

| Option                  | Description                                           |
| ----------------------- | ----------------------------------------------------- |
| `--result`              | Fetch the completed result                            |
| `--logs`                | Show logs verbosely                                   |
| `--cancel`              | Cancel the queued job                                 |
| `--download [template]` | Same template syntax as on `run`. Implies `--result`. |

## upload: file to hosted CDN

```bash
vg generate upload ./knight.png
```

Pass a local file path. The command returns a hosted URL usable as model input. If you already have a supported URL, pass it directly to the model’s URL field.

## pricing: cost per call

```bash
vg generate pricing fal-ai/flux/dev
```

Use before running an unfamiliar premium endpoint. Some endpoints (GPT Image 2 at `quality=high`, Seedance Pro at long durations) are an order of magnitude more expensive than alternatives.

## docs: documentation search

```bash
vg generate docs "how to use LoRA"
vg generate docs "webhook callbacks"
```

Searches generative-model documentation, guides, and API references.

## Updating

```bash
vg update   # update the CLI and the Vibedgames skills
```

`vg` also checks for a newer version once a day and installs it (`vg config set update.auto false` turns that off). `npx -y vibedgames@latest` always runs the newest release.

## Agent-first design

Use `--json` or set `VG_JSON_OUTPUT=1` for structured output, even in a pipe.

`--field` pulls one value out of it so nothing has to be piped through a JSON
processor:

```bash
vg generate run fal-ai/flux/dev --prompt "pixel-art slime enemy" --json
vg generate models "text to video" --json

# One value, printed bare, ready for $(...) capture
vg generate run fal-ai/flux/dev --prompt "pixel-art slime enemy" --field "result.images[0].url"
vg generate upload ./input.png --field url
```

`--field` takes a dotted path, accepts `images[0]` or `images.0`, and counts
negative indices from the end. Scalars print bare, arrays of scalars print one
per line, and anything structural prints as JSON. An unresolvable path is an
error, not an empty line.

## Common patterns

### Run + download in one go

```bash
vg generate run fal-ai/flux/dev \
 --prompt "..." \
 --download "./out/{request_id}_{index}.{ext}" \
 --json
```

### Async submission, then poll until done

```bash
ENDPOINT=fal-ai/flux/dev
REQ=$(vg generate run "$ENDPOINT" --prompt "pixel-art slime" --async --field request_id) || exit 1
printf 'Request ID %s\n' "$REQ" >&2

# Poll until status is COMPLETED
for attempt in {1..120}; do
 STATUS=$(vg generate status "$ENDPOINT" "$REQ" --field status) || exit 1
 [ "$STATUS" = "COMPLETED" ] && break
 [ "$STATUS" = "FAILED" ] && { vg generate status "$ENDPOINT" "$REQ" --json; exit 1; }
 sleep 5
done
[ "$STATUS" = "COMPLETED" ] || exit 1  # Resume polling the same request later.

vg generate status "$ENDPOINT" "$REQ" \
 --download "./out/{request_id}_{index}.{ext}" \
 --json
```

### Upload then reference

```bash
URL=$(vg generate upload ./input.png --field url)
vg generate run fal-ai/nano-banana-pro/edit \
 --image_urls "[\"$URL\"]" \
 --prompt "..." \
 --download "./out/{request_id}_{index}.{ext}" \
 --json
```

### Inspect before run (always)

```bash
vg generate schema <endpoint_id> --json
vg generate pricing <endpoint_id> --json
```

## Errors

| Symptom                    | Likely cause                                            | Fix                                                                                |
| -------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `422 Unprocessable Entity` | Wrong field name or missing required field              | `vg generate schema <endpoint_id> --json` and read `validation_errors`             |
| `401 Unauthorized`         | The Vibedgames server is missing its generation API key | The platform operator must configure the server credentials and redeploy / restart |
| `Endpoint not found`       | Wrong endpoint ID, deprecated, or typo                  | `vg generate models "<task>" --json` to discover                                   |
| `unknown_endpoint: …`      | The endpoint ID has no published price, so it can't run | `vg generate models --endpoint_id <id> --json`, or search for another endpoint     |
| `Input validation failed`  | An endpoint or request ID with a capital or a symbol    | Spell endpoint IDs as `vg generate models` lists them, request IDs as returned     |
| Slow / timeout             | Long-running generation                                 | Use `--async`, then `vg generate status … --result`                                |

## Environment

The CLI itself takes no required env vars — it talks to the Vibedgames proxy, which holds the generation credentials server-side. Override the proxy URL with `VG_API_URL` if pointing at a non-default deployment.

Saved preferences live in `vg config` (`vg config list --json` shows each value and where it comes from). An env var overrides its saved setting for that process:

| Env var                | Effect                                                                                        |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| `VG_GENERATE_PROVIDER` | Overrides `generate.provider` (`vibedgames` or `codex`). `--provider` wins over both.         |
| `VG_CODEX_BIN`         | Overrides `generate.codex-bin`, the `codex` binary the codex provider runs (default `codex`). |
