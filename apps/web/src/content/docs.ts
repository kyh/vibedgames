import type { Doc } from "#/lib/doc.ts";
import { siteConfig } from "#/lib/site-config.ts";

export const docsDoc: Doc = {
  description:
    "Use the Vibedgames plugin and MCP tools to design, test and publish browser games. Find authentication details, API endpoints and game packages.",
  lead: [
    {
      kind: "p",
      text: "[Connect the Vibedgames plugin or MCP server](/install/mcp) in ChatGPT, Codex, Claude or your coding agent. Start with the `game-playbook` skill and describe the first thing you want the player to do.",
    },
    {
      kind: "p",
      text: "Reading skills and browsing examples are public. A tool that acts on your account asks you to sign in. Hosted playtests, checks and other container jobs charge for compute time, starting at $0.01. Generation prices depend on the model. Hosting and deployment are free.",
    },
  ],
  path: "/docs",
  sections: [
    {
      heading: "Connect your agent",
      blocks: [
        {
          kind: "p",
          text: "Open the [plugin or connector guide](/install) for your client. For a custom MCP connection, add this Streamable HTTP server.",
        },
        { kind: "code", code: `${siteConfig.url}/mcp` },
        {
          kind: "p",
          text: "Try asking your agent to show three multiplayer games, then design a short co-op challenge with a shared goal.",
        },
      ],
    },
    {
      heading: "MCP tools",
      blocks: [
        {
          kind: "table",
          caption: "Tools for building a browser game",
          head: ["Task", "Tools"],
          rows: [
            ["Find games and read skills", "`games_browse`, `skills`"],
            [
              "Make art and animation",
              "`generate_image`, `generate_video`, `generate_3d`, `generate_animate_3d`, `generate_remove_background`",
            ],
            ["Make audio", "`generate_music`, `generate_sound`, `generate_speech`"],
            ["Check prices and follow jobs", "`generate_pricing`, `job_status`"],
            [
              "Process assets",
              "`asset_inspect`, `asset_optimize`, `asset_pack_spritesheet`, `asset_audio_master`",
            ],
            [
              "Author 3D scenes",
              "`blender_session`, `blender_import_asset`, `blender_execute_code`, `blender_get_scene_info`, `blender_look`",
            ],
            [
              "Find, process and export models",
              "`blender_search_assets`, `blender_add_animations`, `blender_bake`, `blender_render`, `blender_export`",
            ],
            ["Test a build", "`playtest_run`, `check`"],
            ["Publish and manage games", "`deploy`, `games_list`, `games_delete`, `fork`"],
            ["Check your account", "`whoami`, `credits`"],
          ],
        },
        {
          kind: "p",
          text: "For a hosted test, pack the build as a gzipped tar with `index.html` at the root. Call `generate_upload` with `fileName` and `contentType`, then PUT the archive to `uploadUrl` with the returned `headers`. Pass `fileUrl` as `archive_url` to `playtest_run` or `check`. Use `check` with `canvas` to check rendering without test hooks. Both `scripted-playtest` and `playtest_run` need `window.__GAME_DIAGNOSTICS__` and `window.__GAME_TEST_HOOKS__` when opened with `?test=1`. Follow a returned `job_id` with `job_status`.",
        },
        {
          kind: "p",
          text: "To publish, call `deploy` with a `slug` and `bundle: true`. PUT the gzipped tar to `bundleUpload.url` with `bundleUpload.headers`, then call `deploy` with the same `slug`, the returned `deploymentId` and `publish: true`. Add `source: true` on the publish call to make the built files forkable. For small games, you can send text files and generated asset URLs directly in `files` with the slug and `publish: true`.",
        },
        {
          kind: "p",
          text: "For tasks that need a shell, such as scaffolding a project or packaging a local build, see [local tools](/install/cli).",
        },
      ],
    },
    {
      blocks: [
        {
          kind: "p",
          text: 'The platform API is one [oRPC](https://orpc.unnoq.com) router served two ways. `POST https://www.vibedgames.com/api/v1/<router>/<procedure>` takes and returns plain JSON and is described by the OpenAPI 3.1 document at [/openapi.json](/openapi.json) — every operation with its input, response and error schemas and the credentials it needs. `POST /api/orpc/<router>/<procedure>` is oRPC\'s own wire format (body wrapped as `{"json": …}`), used by the CLI and the web app. Both are POST-only. Errors are JSON with a stable `code` (`UNAUTHORIZED`, `BAD_REQUEST`, …) and a `message`. The routers are `auth`, `apiKeys`, `connectedApps`, `waitlist`, `games`, `generate`, `asset`, `playtest`, `credits` and `admin`; each `vg` command calls the procedure it is named for (`vg games list` is `games.list`, `vg generate image` is `generate.image`).',
        },
        {
          kind: "p",
          text: "Authentication uses [better-auth](https://better-auth.com). Connectors use OAuth. A client without OAuth can send an API key from [Settings](/settings) as `Authorization: Bearer <key>`. For direct HTTP requests, store the key in `VG_TOKEN` and send it as a bearer token. Keep credentials out of game code.",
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
          text: "Vibedgames is also an OAuth 2.1 authorization server for apps acting for a person (issuer `https://www.vibedgames.com/api/auth`, metadata at `/.well-known/oauth-authorization-server/api/auth`). A client identifies itself with a Client ID Metadata Document (its `client_id` is the HTTPS URL of its metadata) or registers itself (RFC 7591), then uses the authorization-code flow with PKCE, naming the resource it wants as `resource`: `https://www.vibedgames.com/mcp` or `https://www.vibedgames.com/api`. A token works only on the resource it was issued for, lasts an hour, and refreshes with `offline_access`. What it may do is its scopes: `games:read`, `games:write`, `generate`, `credits:read`, `playtest`, plus OpenID's `profile` for who it acts for; `credits:write` (buying and redeeming credit) is granted only to a client that asks for it by name, and discovery does not list it. A call outside them answers 403 `insufficient_scope` naming the scope to ask for (on `/mcp`, as a `WWW-Authenticate` challenge). Neither a token nor an API key reaches account settings such as API keys. People see and disconnect the apps they approved in [Settings](/settings#connected-apps).",
        },
      ],
      heading: "API and authentication",
    },
    {
      blocks: [
        {
          items: [
            `[@vibedgames/multiplayer](https://www.npmjs.com/package/@vibedgames/multiplayer) — host-authoritative shared state and React hooks over WebSockets, backed by Cloudflare Durable Objects. Source: [packages/multiplayer](${siteConfig.repository}/tree/main/packages/multiplayer).`,
            `[@vibedgames/gamepad](https://www.npmjs.com/package/@vibedgames/gamepad) — on-screen joystick and buttons, plus physical controller input, so a desktop-built game works on a phone. Source: [packages/gamepad](${siteConfig.repository}/tree/main/packages/gamepad).`,
          ],
          kind: "ul",
        },
      ],
      heading: "Packages a game imports",
    },
    {
      blocks: [
        {
          kind: "p",
          text: "Call `skills` without arguments for the catalog, or with a name for the full guide. Clients with the MCP Skills extension can use `skills/list`, `skills/get` and resources such as `skill://game-playbook/SKILL.md`. The public discovery index also provides skills and references.",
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
          items: [
            "[/llms.txt](/llms.txt) — what Vibedgames is for, when an agent should use it, and which tools to use.",
            "[/openapi.json](/openapi.json) — the OpenAPI 3.1 description of the HTTP API.",
            "[/mcp](/mcp) — the API as MCP tools, for agents that speak MCP; authenticated by OAuth or an API key.",
            "[/.well-known/api-catalog](/.well-known/api-catalog) — the API catalog (RFC 9727) pointing at the OpenAPI document and these docs.",
            "[/install](/install) — the install instructions, served as markdown.",
            "[/docs](/docs) — this page; also available as markdown via `Accept: text/markdown`.",
            "[/sitemap.xml](/sitemap.xml) — every crawlable page on the web host.",
            "[/robots.txt](/robots.txt) — crawler policy: open to every crawler, AI included.",
            "[/.well-known/agent-skills/index.json](/.well-known/agent-skills/index.json) — the skill index.",
          ],
          kind: "ul",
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
