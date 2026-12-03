# Plugins

The game studio, as skills, in [`vibedgames/skills/`](./vibedgames/skills): the one
copy every channel serves. These are the product, not tooling for this repo:

- `/mcp` serves them over MCP's skills extension (and the `skills` tool), which is
  how Claude and the Claude directory connector get them.
- `/.well-known/agent-skills` serves them as an Agent Skills discovery index;
  `vg init` installs from it into a user's project (for Claude Code, Cursor and
  Codex), and `vg update` refreshes them.
- `pnpm plugin:openai` packs them with the OpenAI manifest in
  [`vibedgames/`](./vibedgames) into the zip the ChatGPT and Codex directory takes.

An agent that has them can do what a studio does — design, scaffold, generate art,
add multiplayer, tune feel, ship.

| Area           | Skills                                                                                                                                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Craft          | `game-playbook` · `ask-me` · `teach-me` · `game-feel` · `game-balance` · `game-ui` · `level-design` · `onboarding` · `animation` · `vfx` · `audio` · `look` · `action-3d` · `design-lenses` · `finish-it` · `production` |
| Engines        | `phaser` · `threejs` · `capacitor-ios`                                                                                                                                                                                   |
| Features       | `multiplayer` · `gamepad`                                                                                                                                                                                                |
| Generation     | `generate` · `model-catalog` · `model-prompting` · `media-workflow` · `pixel-art` · `character-design` · `cinematography` · `storytelling` · `regenerate-3d`                                                             |
| Asset pipeline | `animated-spritesheets` · `aseprite` · `asset-pipeline` · `image-to-threejs` · `pixel-snapper`                                                                                                                           |
| Tooling        | `vg-setup` · `deploy` · `distribute` · `fork` · `playtest` · `ship-ready` · `trailer`                                                                                                                                    |

`game-playbook` is the entry point — the build order from a one-line idea to a
shipped game; the rest are the deep modules it routes into.

## Editing them

```sh
pnpm dogfood        # build + npm-link the local vg CLI, sync .claude/skills/
pnpm dogfood:reset  # undo the link
```

`pnpm dogfood` mirrors every `plugins/*/skills/*` into `.claude/skills/` as a
relative symlink (creating new ones, removing stale ones) and validates
cross-skill references. Those symlinks are committed, so a fresh clone — or a
remote Claude Code session — resolves the skills with no setup; only the
`npm link` step is per-machine.

Re-run `pnpm dogfood` after adding or removing a skill, then commit the
`.claude/skills/` change.

## Conventions

- One skill = one directory with a `SKILL.md` whose frontmatter `description`
  is what triggers it. Write the description as _when to use this_, not what it
  contains — it is the only part always in context.
- A skill that changes a user's output owns the lesson. Durable craft belongs
  in the SKILL.md (or its scripts), never only in a session note.
- New skills go in `vibedgames/skills/`. Don't split out a second plugin; one
  install should get the whole studio.
- End-user-facing skills never name the generation provider as a brand — model
  endpoint IDs pass through verbatim, everything else is just "the CLI".
