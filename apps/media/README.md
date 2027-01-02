# @repo/media

Cloudflare Worker + Containers that run hosted recipes: the cloud side of
`vg blender`, `vg model <recipe> --where cloud`, `vg asset <recipe> --where cloud`, `vg playtest run --where cloud`,
and the `blender_*`, `model_*`, `asset_*` and `playtest_*` MCP tools.

The same recipe code (`@repo/recipes`) runs on the user's machine when the tools
are installed. This Worker is the fallback for everyone else, including chat
apps with no machine at all.

## Images

One container per job (a Blender scene keeps one per scene instead), picked by the recipe's `image` in `RECIPES`
(`@repo/contract/asset/recipe-schema`):

| Image     | Durable Object     | Holds                                                              | Recipes                                                                                                             |
| --------- | ------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `tools`   | `ToolsContainer`   | ffmpeg, KTX, gltf-transform, the built `vg` CLI                    | `audio-master`, `frames-to-video`, `compress-textures`, `tool`, `trailer-render`, `inspect-video`, `video-to-sheet` |
| `blender` | `BlenderContainer` | Blender                                                            | `add-animations` (cross-rig), `bake`, `convert`, `render`, `rig`                                                    |
| `blender` | `SceneContainer`   | the same image, one warm container per scene                       | `blender-*` scene calls (see Blender scenes)                                                                        |
| `browser` | `BrowserContainer` | headless Chromium, vite + three, agent-browser, the built `vg` CLI | `render-threejs`, `playtest-run`                                                                                    |

Dockerfiles and the in-container HTTP server are in [`container/`](./container).

Each container app uses Cloudflare's `durable-object` scheduling policy: the
Durable Object starts its own container through `ctx.container`
([`src/container.ts`](./src/container.ts)) and names the image and instance size
as it does. There is no instance cap per app; the four running jobs an account
may hold and its credit balance are the limit.

The four classes marked `deleted` in `cloudflare.config.ts` held jobs before this
policy. Drop each entry once a deploy lists it as safe to remove.

## How a job runs

1. The web Worker starts a job through its `MEDIA_JOBS` service binding. This
   Worker has no public route; it answers `/jobs/rcp_<image>_<id>`.
2. The job's Durable Object opens the inputs (files we store come from the
   `GAMES_BUCKET` binding by key, the rest from media hosts), streams them into a
   fresh container and calls `runRecipe` there.
3. The container has no internet and is killed at the recipe's time cap.
   `BrowserContainer` is the one exception: it intercepts the playtest's decision
   calls (`CLOUD_DECIDE_URL`), and `DecideProxy` forwards them to the web Worker,
   so no token enters the container.
4. On done, outputs are copied into the Durable Object's storage (kept 7 days)
   and the container stops. The web Worker follows with one long-poll
   (`GET /jobs/{id}?wait=N`) and puts each output in R2 (kept 14 days), so
   it chains into the next step like any generation.

Billing (hold at the cap, settle to seconds used, $0.01 floor) lives in the
credit ledger (`packages/service/src/credits/recipe-metering.ts`), not here.

## Build and deploy

```sh
pnpm -F @repo/media build              # bundle the container server, copy apps/cli/dist
pnpm -F @repo/media build:cloudflare   # also build the three images with Docker
pnpm -F @repo/media exec cf dev        # run the Worker and its containers on this machine
```

`cf deploy` builds the images with Docker, pushes the layers Cloudflare's registry
does not hold yet, and only then uploads the Worker, so a failed push changes
nothing live: retry the build.

Deploys from Cloudflare Workers Builds on push to `main`, never by hand. Its
watch paths are `apps/media/*`, `apps/cli/*`, `packages/asset-tools/*`,
`packages/contract/*` and `packages/recipes/*`, because the images carry the
built CLI and the recipes. Deploy media before the first web deploy that binds
it. Previews have no `MEDIA_JOBS` binding, so recipes there answer 412 with the
local command.

Full design notes: [packages/recipes/AGENTS.md](../../packages/recipes/AGENTS.md).

## Blender scenes

The private `/scenes` route resolves the authenticated user to a SQLite-backed
`BlenderScenes` Durable Object, which lists each scene's last 3 revisions
(`KEEP_REVISIONS`; a save or restore deletes the one before them); the saved
files are in R2 under `scenes/`, a prefix nothing serves. Files saved before
2027 start in its database, and an alarm moves them there one by one. Session
management uses no container. Forks and restores share immutable blobs.
Deletion frees revisions that no other scene references and stops the scene's
container.

Scene calls (`blender_execute_code`, `blender_preview`, …) do not get a container
each. Every call is a `SceneJob` (job ids `rcp_scene_…`, followed like any job)
that hands the work to the scene's `SceneContainer`, one Durable Object and one
container per scene id. The container keeps one Blender open
(`packages/recipes/src/blender/warm-scene.ts`, `scene_host.py`) and sleeps
`SCENE_IDLE_SECONDS` (3 min) after the last call. Calls on one scene run one at
a time, in order. A call:

1. checks the expected revision against the store, starts the container if it
   sleeps, and loads the store's current revision into it when the container
   holds another one (cold start, restore, crash);
2. stages its media and Poly Haven inputs into the call's own folder and runs
   the recipe on the open scene;
3. for an edit, commits the saved snapshot to the store before answering, so
   the store is always the truth and an evicted container loses nothing.

A preview or render may change the open scene (a camera, a light), and a failed
edit may leave half its work; either marks it, and the next call reopens the
committed revision from local disk first. Blender is killed at the recipe's
cap and restarted on the next call.

A call is a `SceneJob` with a 30-second heartbeat alarm, as every recipe job has: an
idle Durable Object can be evicted while its container still works. If that object stops
while Blender works, the alarm or the next status call asks the session for the
same job again and gets its outcome; a script never runs twice.

Billing: a call pays its wall seconds at the Blender rate, plus warm seconds at
`SCENE_IDLE_MICRO_PER_SECOND` (2x Cloudflare's memory and disk, since idle CPU
is not billed): the gap since the previous billed call, or, for a call that
woke the container, one full idle window, which pays for the tail after the last
call. Failed calls are free, so the wake and warm time they used carry over to
the next successful call. No $0.01 floor applies to scene calls.

A packed revision may take 64 MiB. An owner can have 300 scenes. One nobody has used for 14
days (`KEEP_DAYS`) is deleted with its history, if its newest revision was exported
whole (no `objects`) or it is still empty; any other stays until it is deleted. Explicit
exports, renders and previews follow normal media storage and billing.
Deploy media before web so the SCENES binding is available to new jobs.
