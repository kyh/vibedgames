import type { Doc } from "#/lib/doc.ts";
import { siteConfig } from "#/lib/site-config.ts";

export const docsDoc: Doc = {
  description:
    "Developer documentation for Vibedgames: the vg CLI, the oRPC API, authentication, the packages a game imports, and the machine-readable endpoints an agent can fetch.",
  lead: [
    {
      kind: "p",
      text: "If you are an agent reading this for the first time, start with [/llms.txt](/llms.txt): it says when Vibedgames is the right tool and which command to run first.",
    },
  ],
  path: "/docs",
  sections: [
    {
      blocks: [
        {
          kind: "p",
          text: "One command installs the game-building skills into the project and puts the `vg` binary on PATH:",
        },
        { code: "npx vibedgames init --skills", kind: "code", lang: "sh" },
        {
          kind: "p",
          text: "The full install guide, including what to do when a global npm install is not permitted, is at [/install/cli](/install/cli); agents fetching [/install](/install) get it as markdown.",
        },
      ],
      heading: "Install",
    },
    {
      blocks: [
        {
          kind: "p",
          text: "Every command takes `--json` for machine-readable output and `--field <path>` to print a single value out of it, and exits with deterministic codes. `vg <command> --help` is authoritative. Commands that process files (`vg asset`, `vg playtest run`, `vg check`) take `--where auto|local|cloud`: `auto` runs on this machine when the tools it needs are installed and in a Vibedgames container otherwise, so nothing beyond `vg` ever has to be installed.",
        },
        {
          kind: "table",
          caption: "Commands",
          head: ["Command", "What it does"],
          rows: [
            ["`vg new <slug>`", "Scaffold a Phaser 4 + Vite + TypeScript game"],
            [
              "`vg new <slug> --engine threejs | react-r3f | none`",
              "The same for three.js, React Three Fiber or no engine",
            ],
            ["`vg init --skills`", "Install the skills + CLI into a project"],
            ["`vg update`", "Update the CLI and installed skills"],
            ["`vg config`", "Saved settings (generate.provider, update.auto, …)"],
            ["`vg login | logout | whoami`", "Sign in, sign out, or see who is signed in"],
            ["`vg deploy [dir]`", "Ship a built game to {slug}.vibedgames.com"],
            ["`vg games list`", "Your games; `vg games delete <slug> --yes` removes one"],
            ["`vg games browse [query]`", "The games on Vibedgames, to play or fork"],
            [
              "`vg references search [query]`",
              "Prefabs and 3D models to copy into a game, captures of games to study",
            ],
            ["`vg references get <id>`", "Copy a prefab's source or a model into the game"],
            [
              "`vg games source <slug>`",
              "A game's source; `vg games update <slug> --remixable` shares yours",
            ],
            ["`vg fork <slug> [target]`", "Fork a remixable game into a new game of yours"],
            ["`vg skills [name]`", "List the game-studio skills, or print one"],
            ["`vg credits`", "Generation credit balance and recent usage"],
            ["`vg playtest <url>`", "Drive a real browser against a game"],
            ["`vg playtest run`", "A model plays the game and reports"],
            ["`vg check <tool>`", "Headless checks: canvas, net, scripted-playtest"],
            ["`vg asset <tool>`", "Sprite, sheet, model and audio processing"],
            [
              "`vg blender <command>`",
              "Private cloud Blender scenes: session, execute-code, preview, render, export",
            ],
            [
              "`vg animation <command>`",
              "Check and capture clips in a game's Animation Lab viewer",
            ],
            ["`vg job status <job_id>`", "Follow a hosted asset, Blender, playtest or check job"],
            ["`vg report issue`", "Report a bug in Vibedgames as a public GitHub issue"],
            ["`vg distribute <target>`", "Package for itch, Poki, iOS, Android, …"],
          ],
        },
        { kind: "p", text: "Making assets, and looking up the models that make them:" },
        {
          kind: "table",
          caption: "Commands for generating assets",
          head: ["Command", "What it does"],
          rows: [
            [
              "`vg generate image | video | 3d | music | sound | speech | remove-background`",
              "Make one asset with the default model for its kind",
            ],
            ["`vg generate models [query]`", "Search the model endpoint catalog"],
            ["`vg generate schema <model>`", "A model's input/output schema"],
            ["`vg generate pricing <model>`", "A model's pricing"],
            ["`vg generate run <model> [args]`", "Run a model, wait for the result"],
            ["`vg job status <model> <id>`", "Poll, fetch or cancel an async generation"],
            ["`vg generate upload <file>`", "Upload an asset, get a URL"],
            ["`vg generate docs <query>`", "Search model documentation"],
          ],
        },
        {
          kind: "p",
          text: `Command reference: [apps/cli/README.md](${siteConfig.repository}/blob/main/apps/cli/README.md). Package: [vibedgames on npm](${siteConfig.npm}).`,
        },
      ],
      heading: "The vg CLI",
    },
    {
      blocks: [
        {
          kind: "p",
          text: 'The platform API is one [oRPC](https://orpc.unnoq.com) router served two ways. `POST https://www.vibedgames.com/api/v1/<router>/<procedure>` takes and returns plain JSON and is described by the OpenAPI 3.1 document at [/openapi.json](/openapi.json) — every operation with its input, response and error schemas and the credentials it needs. `POST /api/orpc/<router>/<procedure>` is oRPC\'s own wire format (body wrapped as `{"json": …}`), used by the CLI and the web app. Both are POST-only. Errors are JSON with a stable `code` (`UNAUTHORIZED`, `BAD_REQUEST`, …) and a `message`. The routers are `auth`, `apiKeys`, `connectedApps`, `waitlist`, `games`, `generate`, `asset`, `playtest`, `report`, `credits`, `references` and `admin`; each `vg` command calls the procedure it is named for (`vg games list` is `games.list`, `vg generate image` is `generate.image`).',
        },
        {
          kind: "p",
          text: "Authentication is [better-auth](https://better-auth.com). The CLI uses OAuth device authorization: it prints an eight-character code, the person approves it at [/device](/device), and the CLI polls until a token is issued and saved to `~/.config/vg/auth.json`. For CI and headless agents, set `VG_TOKEN` to a token obtained that way or to an API key (`vg_…`), and `VG_API_URL` to point at a non-production API. Raw HTTP calls send it as `Authorization: Bearer <token>`.",
        },
        {
          code: [
            "curl -s -X POST https://www.vibedgames.com/api/v1/games/list \\",
            '  -H "Authorization: Bearer $VG_TOKEN"',
          ].join("\n"),
          kind: "code",
          lang: "sh",
        },
        {
          kind: "p",
          text: "Auth endpoints live under `/api/auth/*` and are rate limited. Deploys and hosting are free; only `vg generate` and cloud runs (`--where cloud`) are metered, against a per-account credit balance readable with `vg credits`.",
        },
        {
          kind: "p",
          text: "Agents that speak MCP get the same platform as tools at `https://www.vibedgames.com/mcp` (Streamable HTTP, stateless), one per `vg` command that reaches the server, named for it with `_` for spaces and hyphens; [MCP tools](#mcp-tools) lists them. `vg generate run` (any model by endpoint id) and the model search behind it are CLI only. Anything that is not an OAuth client sends an API key (`vg_…`, from [Settings](/settings)) as `Authorization: Bearer`; browser cookies are ignored.",
        },
        {
          code: [
            "# OAuth: the client identifies itself and opens the consent page",
            "claude mcp add --transport http vibedgames https://www.vibedgames.com/mcp",
            "",
            "# or an API key",
            "claude mcp add --transport http vibedgames https://www.vibedgames.com/mcp \\",
            '  --header "Authorization: Bearer $VG_API_KEY"',
          ].join("\n"),
          kind: "code",
          lang: "sh",
        },
        {
          kind: "p",
          text: "Vibedgames is also an OAuth 2.1 authorization server for apps acting for a person (issuer `https://www.vibedgames.com/api/auth`, metadata at `/.well-known/oauth-authorization-server/api/auth`). A client identifies itself with a Client ID Metadata Document (its `client_id` is the HTTPS URL of its metadata) or registers itself (RFC 7591), then uses the authorization-code flow with PKCE, naming the resource it wants as `resource`: `https://www.vibedgames.com/mcp` or `https://www.vibedgames.com/api`. A token works only on the resource it was issued for, lasts an hour, and refreshes with `offline_access`. What it may do is its scopes: `games:read`, `games:write`, `generate`, `credits:read`, `playtest`, plus OpenID's `profile` for who it acts for; `credits:write` (buying and redeeming credit) is granted only to a client that asks for it by name, and discovery does not list it. A call outside them answers 403 `insufficient_scope` naming the scope to ask for (on `/mcp`, as a `WWW-Authenticate` challenge). Neither a token nor an API key reaches account settings such as API keys. People see and disconnect the apps they approved in [Settings](/settings#connected-apps).",
        },
      ],
      heading: "API and authentication",
    },
    {
      heading: "MCP tools",
      blocks: [
        {
          kind: "table",
          caption: "Tools for building a game",
          head: ["Task", "Tools"],
          rows: [
            ["Find games and read skills", "`games_browse`, `skills`"],
            [
              "Find prefabs, 3D models and captures of games",
              "`references_search`, `references_get`",
            ],
            [
              "Make art and animation",
              "`generate_image`, `generate_video`, `generate_3d`, `generate_remove_background`",
            ],
            ["Make audio", "`generate_music`, `generate_sound`, `generate_speech`"],
            ["Check prices and follow jobs", "`generate_pricing`, `job_status`"],
            [
              "Process assets",
              "`asset_inspect_model`, `asset_optimize`, `asset_pack_spritesheet`, `asset_audio_master`",
            ],
            [
              "Author 3D scenes",
              "`blender_session`, `blender_import_asset`, `blender_execute_code`, `blender_get_scene_info`, `blender_preview`",
            ],
            [
              "Find, process and export models",
              "`blender_search_assets`, `blender_add_animations`, `blender_bake`, `blender_measure`, `blender_decimate`, `blender_project_texture`, `blender_rig`, `blender_render`, `blender_export`",
            ],
            ["Test a build", "`playtest_run`, `check`"],
            ["Publish and manage games", "`deploy`, `games_list`, `games_delete`, `fork`"],
            ["Check your account", "`whoami`, `credits`"],
            ["Report a bug in Vibedgames", "`report_issue`"],
          ],
        },
        {
          kind: "p",
          text: "For a hosted test, pack the build as a gzipped tar with `index.html` at the root. Call `generate_upload` with `fileName` and `contentType`, then PUT the archive to `uploadUrl` with the returned `headers`. Pass `fileUrl` as `archive_url` to `playtest_run` or `check`. Use `check` with `canvas` to check rendering without test hooks. Both `scripted-playtest` and `playtest_run` need `window.__GAME_DIAGNOSTICS__` and `window.__GAME_TEST_HOOKS__` when opened with `?test=1`. Follow a returned `job_id` with `job_status`.",
        },
        {
          kind: "p",
          text: "To publish, call `deploy` with a `slug` and `bundle: true`. PUT the gzipped tar to `bundleUpload.url` with `bundleUpload.headers`, then call `deploy` with the same `slug`, the returned `deploymentId` and `publish: true`. Every publish commits the game's source to its Git history, which anyone can read and fork unless the publish call passes `remixable: false`. For small games, you can send text files and generated asset URLs directly in `files` with the slug and `publish: true`.",
        },
      ],
    },
    {
      blocks: [
        {
          kind: "p",
          text: "Install only what the game needs. Each works with any engine, and the skill of the same name teaches it:",
        },
        {
          code: [
            "npm install @vibedgames/multiplayer",
            "npm install @vibedgames/gamepad",
            "npm install @vibedgames/playtest",
            "npm install @vibedgames/animation-lab",
          ].join("\n"),
          kind: "code",
          lang: "sh",
        },
        {
          items: [
            {
              title: "@vibedgames/multiplayer",
              href: "https://www.npmjs.com/package/@vibedgames/multiplayer",
              text: `Host-authoritative shared state and React hooks over WebSockets, backed by Cloudflare Durable Objects. [Source](${siteConfig.repository}/tree/main/packages/multiplayer).`,
            },
            {
              title: "@vibedgames/gamepad",
              href: "https://www.npmjs.com/package/@vibedgames/gamepad",
              text: `On-screen joystick and buttons, plus physical controller input, so a desktop-built game works on a phone. [Source](${siteConfig.repository}/tree/main/packages/gamepad).`,
            },
            {
              title: "@vibedgames/playtest",
              href: "https://www.npmjs.com/package/@vibedgames/playtest",
              text: `The diagnostics, test hooks and control list a game publishes so \`vg playtest\` can measure and play it. [Source](${siteConfig.repository}/tree/main/packages/playtest).`,
            },
            {
              title: "@vibedgames/animation-lab",
              href: "https://www.npmjs.com/package/@vibedgames/animation-lab",
              text: `A viewer page for a game's own characters that plays, checks and captures their clips, driven by \`vg animation\`. [Source](${siteConfig.repository}/tree/main/packages/animation-lab).`,
            },
          ],
          kind: "cards",
        },
      ],
      heading: "Packages a game imports",
    },
    {
      blocks: [
        {
          kind: "p",
          text: "The game-studio skills — design critique, Phaser and Three.js, pixel art and spritesheets, VFX, game feel, level design, multiplayer, playtesting, deploy — are published under the Agent Skills discovery convention:",
        },
        {
          items: [
            "[/.well-known/agent-skills/index.json](/.well-known/agent-skills/index.json) — the discovery index, with a SHA-256 digest per skill.",
            "`/.well-known/agent-skills/{name}/SKILL.md` — each skill served verbatim as markdown.",
          ],
          kind: "ul",
        },
        {
          kind: "p",
          text: `Skill sources: [skills/](${siteConfig.repository}/tree/main/skills).`,
        },
      ],
      heading: "Agent skills",
    },
    {
      blocks: [
        {
          kind: "table",
          caption: "Endpoints",
          head: ["Address", "What it is"],
          rows: [
            [
              "[/llms.txt](/llms.txt)",
              "What Vibedgames is for, when an agent should use it, and the entry command.",
            ],
            ["[/openapi.json](/openapi.json)", "The OpenAPI 3.1 description of the HTTP API."],
            [
              "[/mcp](/mcp)",
              "The API as MCP tools, for agents that speak MCP; authenticated by OAuth or an API key.",
            ],
            [
              "[/.well-known/api-catalog](/.well-known/api-catalog)",
              "The API catalog (RFC 9727) pointing at the OpenAPI document and these docs.",
            ],
            ["[/install](/install)", "The install instructions, served as markdown."],
            [
              "[/docs](/docs)",
              "This page; also available as markdown via `Accept: text/markdown`.",
            ],
            ["[/sitemap.xml](/sitemap.xml)", "Every crawlable page on the web host."],
            ["[/robots.txt](/robots.txt)", "Crawler policy: open to every crawler, AI included."],
            [
              "[/.well-known/agent-skills/index.json](/.well-known/agent-skills/index.json)",
              "The skill index.",
            ],
          ],
        },
        {
          kind: "p",
          text: "Every prose page on this domain also answers `Accept: text/markdown` with a markdown representation of the same content, per the [acceptmarkdown.com](https://acceptmarkdown.com) convention:",
        },
        {
          code: 'curl -s -H "Accept: text/markdown" https://www.vibedgames.com/docs',
          kind: "code",
          lang: "sh",
        },
      ],
      heading: "Machine-readable endpoints on this domain",
    },
    {
      blocks: [
        {
          kind: "p",
          text: `The whole platform is MIT licensed at [${siteConfig.repository}](${siteConfig.repository}). Each app and most packages carry their own README, and \`AGENTS.md\` at the repository root is the runnable guide for working on it. Support channels are listed on [Contact](/contact).`,
        },
      ],
      heading: "Source and support",
    },
  ],
  title: "Vibedgames developer docs",
};
