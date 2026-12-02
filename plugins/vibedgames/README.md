# vibedgames

Seed your coding agent with a game studio: design, scaffold, generate art and
audio, add multiplayer, tune feel, and ship browser games with the `vg` CLI.

```sh
claude plugin marketplace add kyh/vibedgames-plugins
claude plugin install vibedgames@vibedgames
claude plugin install vibedgames-assets@vibedgames
claude plugin install vibedgames-3d@vibedgames
```

Three plugins, one studio: this one builds, designs and ships;
[`vibedgames-assets`](../vibedgames-assets) makes the art, audio and video;
[`vibedgames-3d`](../vibedgames-3d) covers Three.js. Skills call on each other
by name, so install all three.

This plugin connects the vibedgames MCP server
(`https://www.vibedgames.com/mcp`), which signs in with OAuth on first use. Skills
that run commands use the `vg` CLI when a shell is available
(`npx -y vibedgames@latest` when it isn't installed). Without a shell, the MCP
tools cover the commands that reach vibedgames (`deploy`, `generate`, …);
local ones like `vg new` and `vg playtest` still need a shell. The `vg-setup`
skill covers all of this and signing in. The OpenAI (ChatGPT and Codex) manifest,
`plugin.json` with `mcp.json` and `assets/`, lives beside this README in
kyh/vibedgames, is left out of the Claude marketplace mirror, and ships all three
plugins' skills in one zip.

Start with the `game-playbook` skill, which takes a one-line idea to a shipped
game and routes into the rest. Skill list:
[`plugins/README.md`](../README.md).

## Data and network use

The skills are local text and scripts. Data reaches the vibedgames service
(vibedgames.com, hosted on Cloudflare) only when a skill runs a `vg` command
that talks to it, or when your agent calls a vibedgames MCP tool:

| Command           | Sends                                    | Where it goes                                                                                            | Kept                                                  |
| ----------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `vg deploy`       | built game files; source with `--source` | vibedgames storage, served at `{slug}.vibedgames.com`                                                    | until the next deploy or game deletion                |
| `vg generate`     | prompt and input files                   | a third-party AI model provider: the prompt via vibedgames, input files uploaded straight to its storage | not stored by vibedgames                              |
| `vg playtest run` | game state snapshots                     | vibedgames, forwarded to a third-party AI model provider                                                 | not stored                                            |
| multiplayer       | player messages                          | vibedgames multiplayer servers, relayed to players in the same room                                      | not stored                                            |
| `vg login`        | OAuth sign-in                            | vibedgames; the token is saved on your machine                                                           | until you log out or revoke it                        |
| MCP sign-in       | OAuth sign-in                            | vibedgames; the token is kept by your agent's MCP client (Claude Code, claude.ai, ChatGPT, …)            | until you disconnect the app in Settings or revoke it |

Each MCP tool sends the same data to the same place as the matching `vg` command (`deploy`, `generate`, …).

Some skills also document third-party tools you install yourself (npm packages,
Playwright, uv). The skills never read credentials; `vg` uses only its own vibedgames token.
`vg` itself also checks npm for a newer version once a day and, when there is one,
installs it and updates the vibedgames skills (`vg config set update.auto false` turns
both off); `vg update` does the same on demand. `vg init` fetches the skills from GitHub,
`vg playtest` its browser tool from npm, and `vg new --template` a third-party template
from GitHub.

[Privacy Policy](https://vibedgames.com/privacy) ·
[Terms of Use](https://vibedgames.com/terms)
