# Connect Vibedgames

Use the Vibedgames plugin or MCP server to help the user build a browser game. Reuse an existing connection. You can read the skills without signing in or installing local files.

## Choose your client

- **ChatGPT and Codex** — open the [Vibedgames plugin](https://chatgpt.com/plugins/plugin_asdk_app_6b0a884feb348191890b727b308a0789) and choose **Connect** or **Install plugin**.
- **Claude, Claude Code, Cursor and other MCP clients** — add `https://www.vibedgames.com/mcp` as a Streamable HTTP server. See [client instructions](https://www.vibedgames.com/install/mcp).

## Build the first playable version

Read `skill://game-playbook/SKILL.md` or call the `skills` tool with `name` set to `game-playbook`. Ask what the player should do in the first ten seconds. Use `games_browse` for examples, the generation tools for assets, and `playtest_run` or `check` to verify the build. Use `deploy` when the user wants to publish.

A tool that needs an account will prompt the user to sign in. Generating assets and running hosted checks can spend credits. Reading skills, deploying and hosting are free.

See the [developer docs](https://www.vibedgames.com/docs) for tools and authentication and the [local tools guide](https://www.vibedgames.com/install/cli) for tasks that require a shell.
