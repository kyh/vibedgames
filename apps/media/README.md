# @repo/media

Cloudflare Worker + Containers that run hosted recipes: the cloud side of
`vg blender`, `vg asset <recipe> --where cloud`, `vg playtest run --where cloud`,
`vg check --where cloud`, and the `blender_*`, `asset_*`, `playtest_run` and `check` MCP tools.

The same recipe code (`@repo/recipes`) runs on the user's machine when the tools
are installed. This Worker is the fallback for everyone else, including chat
apps with no machine at all.

## Images

One container per job, picked by the recipe's `image` in `RECIPES`
(`@repo/contract/asset/recipe-schema`):

| Image     | Durable Object | Holds                                                              | Recipes                                                                                                          |
| --------- | -------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `tools`   | `RecipeJob`    | ffmpeg, KTX, gltf-transform, the built `vg` CLI                    | `audio-master`, `frames-to-video`, `texture-compress`, `tool`, `trailer-render`, `video-probe`, `video-to-sheet` |
| `blender` | `BlenderJob`   | Blender                                                            | `add-animations` (cross-rig), `bake`, `fbx-to-glb`, `render`                                                     |
| `browser` | `BrowserJob`   | headless Chromium, vite + three, agent-browser, the built `vg` CLI | `render-model`, `playtest-run`, `check`                                                                          |

Dockerfiles and the in-container HTTP server are in [`container/`](./container).

## How a job runs

1. The web Worker starts a job through its `MEDIA_JOBS` service binding. This
   Worker has no public route; it answers `/jobs/rcp_<image>_<id>`.
2. The job's Durable Object fetches the inputs (media-host URLs only), streams
   them into a fresh container and calls `runRecipe` there.
3. The container has no internet and is killed at the recipe's time cap.
   `BrowserJob` is the one exception: it intercepts the playtest's decision
   calls (`CLOUD_DECIDE_URL`) and forwards them to the web Worker, so no token
   enters the container.
4. On done, outputs are copied into the Durable Object's storage (kept 7 days)
   and the container stops. The web Worker follows with one long-poll
   (`GET /jobs/{id}?wait=N`) and streams each output into generate's storage, so
   it chains into the next step like any generation.

Billing (hold at the cap, settle to seconds used, $0.01 floor) lives in the
credit ledger (`packages/service/src/credits/recipe-metering.ts`), not here.

## Build and deploy

```sh
pnpm -F @repo/media build              # bundle the container server, copy apps/cli/dist
pnpm -F @repo/media build:cloudflare   # also build the three images with Docker
```

Deploys from Cloudflare Workers Builds on push to `main`, never by hand. Its
watch paths are `apps/media/*`, `apps/cli/*`, `packages/asset-tools/*`,
`packages/contract/*` and `packages/recipes/*`, because the images carry the
built CLI and the recipes. Deploy media before the first web deploy that binds
it. Previews have no `MEDIA_JOBS` binding, so recipes there answer 412 with the
local command.

Full design notes: [packages/recipes/AGENTS.md](../../packages/recipes/AGENTS.md).

## Blender scenes

The private `/scenes` route resolves the authenticated user to a SQLite-backed
`BlenderScenes` Durable Object. Session management uses no container. Each edit
or inspection gets a fresh offline Blender job. The Worker stages media and
Poly Haven dependencies before execution. It streams the private snapshot back
only on successful edits whose base revision still matches. Forks and restores
share immutable blobs. Deletion frees revisions that no other scene references.

Allow up to 100 scenes per owner and 64 MiB per packed revision. History remains
until deletion and counts toward the owner's Durable Object storage. Explicit
exports, renders and previews follow normal media storage and billing.
Deploy media before web so the SCENES binding is available to new jobs.
