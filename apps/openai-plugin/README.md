# Vibedgames

Connect the Vibedgames plugin in ChatGPT or Codex to design games, generate assets, run hosted playtests and deploy. Other clients can [connect over MCP](https://www.vibedgames.com/install/mcp). Both provide skill access without a separate CLI setup.

The skills in [`skills/`](../../skills) reach agents three ways: the Vibedgames MCP
server (`https://www.vibedgames.com/mcp`, which requests OAuth when a tool needs account access)
serves them over MCP's skills extension, `vg init --skills` installs them into a project
from `/.well-known/agent-skills`, and `pnpm build:openai-plugin` packs them with the
OpenAI (ChatGPT and Codex) manifest in this folder (`plugin.json`, `mcp.json`,
`assets/`) into the zip that directory takes. Prefer connected tools for hosted jobs. Use the [CLI](../cli) for local operations such as project scaffolding, interactive browser controls and distribution.

Start with the `game-playbook` skill, which takes a one-line idea to a shipped
game and routes into the others. Skill list:
[`skills/README.md`](../../skills/README.md).

## Data and network use

The skills are local text. Data reaches the Vibedgames service
(vibedgames.com, hosted on Cloudflare) only when a skill runs a `vg` command
that talks to it, or when your agent calls a Vibedgames MCP tool:

| Command           | Sends                                   | Where it goes                                                                                                                                                                            | Kept                                                                    |
| ----------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `vg deploy`       | built game files and the project source | Vibedgames storage, served at `{slug}.vibedgames.com`; the source goes into the game's history on Cloudflare, which anyone can read and fork while the game is remixable (new games are) | files until the next deploy; source history until the game is deleted   |
| `vg generate`     | prompt and input files                  | the prompt goes to a third-party AI model provider; uploaded files go to Vibedgames storage, where the provider reads them                                                               | uploads 14 days; prompts are not stored by Vibedgames                   |
| `vg playtest run` | game state snapshots                    | Vibedgames, forwarded to a third-party AI model provider                                                                                                                                 | not stored                                                              |
| cloud runs        | input files or the built game           | Vibedgames storage, then a short-lived container (`vg asset`, `vg playtest run` with `--where cloud`)                                                                                    | uploads and results 14 days; the container is deleted                   |
| `vg blender`      | scene edits and imported models         | a private Blender scene on Vibedgames servers                                                                                                                                            | until you delete it, or 14 idle days after export                       |
| multiplayer       | player messages                         | Vibedgames multiplayer servers, relayed to players in the same room                                                                                                                      | messages are not stored; the room's shared state until the room empties |
| `vg login`        | OAuth sign-in                           | Vibedgames; the token is saved on your machine                                                                                                                                           | until you log out or revoke it                                          |
| MCP sign-in       | OAuth sign-in                           | Vibedgames; the token is kept by your agent's MCP client (Claude Code, claude.ai, ChatGPT, …)                                                                                            | until you disconnect the app in Settings or revoke it                   |

Stored uploads and results sit at long random addresses. Anyone who has an address can open that file until it expires.

Each MCP tool sends the same data to the same place as the matching `vg` command (`deploy`, `generate`, …).

Some skills also document third-party tools that run on your machine when you have
them (Playwright, ffmpeg, Blender, uv); without them the same command runs in a
Vibedgames container. The skills never read credentials; `vg` uses only its own Vibedgames token.
`vg` itself also checks npm for a newer version once a day and, when there is one,
installs it and updates the Vibedgames skills (`vg config set update.auto false` turns
both off); `vg update` does the same on demand. `vg init --skills` fetches the skills from vibedgames.com,
`vg playtest` its browser tool from npm, and `vg new --template` a third-party template
from GitHub.

[Privacy Policy](https://vibedgames.com/privacy) ·
[Terms of Use](https://vibedgames.com/terms)
