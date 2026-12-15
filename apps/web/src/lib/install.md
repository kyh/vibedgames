# Install Vibedgames

You are an AI coding agent. The user wants to install **Vibedgames** — a
platform for deploying browser games to `{slug}.vibedgames.com` with
built-in multiplayer.

## Use existing skills

If the Vibedgames plugin or MCP server is connected, start with the
`game-playbook` skill. Use the MCP `skills` tool or read
`skill://game-playbook/SKILL.md`. Reuse any skills already available to your agent.
Without a shell, use https://www.vibedgames.com/install/mcp.

## CLI setup

If `vg` is already on PATH, use it directly. Otherwise run:

```sh
npx vibedgames init
```

This installs the CLI globally. If global installation is unavailable, use
`npx vibedgames <command>`. Sign in with `vg login` when a command requires it.

If the agent has no skill connection, run `vg skills game-playbook` and read
linked references with `vg skills <name> --file <path>`. These commands read
online without installing files. Only run `vg init --skills` for offline access
or when the user wants local agent discovery. This installs into
`.agents/skills/` and links Claude Code to that directory. `--global` and
`--agent <name>` also request local copies.

Docs: https://www.vibedgames.com/docs — the full CLI, API and package
reference. https://www.vibedgames.com/llms.txt says when to reach for
Vibedgames and what to run first. Every page on www.vibedgames.com also
answers `Accept: text/markdown`.
