# Vibedgames

Seed your coding agent with a game studio: design, scaffold, generate art and
audio, add multiplayer, tune feel, and ship browser games with the `vg` CLI.

The skills in [`skills/`](../../skills) reach agents three ways: the Vibedgames MCP
server (`https://www.vibedgames.com/mcp`, which signs in with OAuth on first use)
serves them over MCP's skills extension, `vg init --skills` installs them into a project
from `/.well-known/agent-skills`, and `pnpm plugin:openai` packs them with the
OpenAI (ChatGPT and Codex) manifest in this folder (`plugin.json`, `mcp.json`,
`assets/`) into the zip that directory takes. Skills
that run commands use the `vg` CLI when a shell is available
(`npx -y vibedgames@latest` when it isn't installed). Without a shell, the MCP
tools cover the commands that reach Vibedgames (`deploy`, `generate_*`,
`asset_*`, `playtest_run`, `check`, …); only local ones like `vg new` and
`vg distribute` need a shell. The `vg-setup`
skill covers all of this and signing in.

Start with the `game-playbook` skill, which takes a one-line idea to a shipped
game and routes into the others. Skill list:
[`skills/README.md`](../../skills/README.md).

## Data and network use

The skills are local text. Data reaches the Vibedgames service
(vibedgames.com, hosted on Cloudflare) only when a skill runs a `vg` command
that talks to it, or when your agent calls a Vibedgames MCP tool:

| Command           | Sends                                    | Where it goes                                                                                            | Kept                                                  |
| ----------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `vg deploy`       | built game files; source with `--source` | Vibedgames storage, served at `{slug}.vibedgames.com`                                                    | until the next deploy or game deletion                |
| `vg generate`     | prompt and input files                   | a third-party AI model provider: the prompt via Vibedgames, input files uploaded straight to its storage | not stored by Vibedgames                              |
| `vg playtest run` | game state snapshots                     | Vibedgames, forwarded to a third-party AI model provider                                                 | not stored                                            |
| cloud runs        | input files or the built game            | a short-lived Vibedgames container (`vg asset`, `vg playtest run`, `vg check` with `--where cloud`)      | results up to seven days; the container is deleted    |
| multiplayer       | player messages                          | Vibedgames multiplayer servers, relayed to players in the same room                                      | not stored                                            |
| `vg login`        | OAuth sign-in                            | Vibedgames; the token is saved on your machine                                                           | until you log out or revoke it                        |
| MCP sign-in       | OAuth sign-in                            | Vibedgames; the token is kept by your agent's MCP client (Claude Code, claude.ai, ChatGPT, …)            | until you disconnect the app in Settings or revoke it |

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
