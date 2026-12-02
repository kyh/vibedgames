# Plugins

The game studio, as skills, in three Claude Code plugins listed in
[`.claude-plugin/marketplace.json`](../.claude-plugin/marketplace.json). Each is a
`.claude-plugin/plugin.json` manifest plus a flat `skills/` directory. The Claude
directory takes at most 500 KiB of text per new plugin from an unverified
organization, so the studio is split by area. Skills still call on each other by
name, and every install path puts all three side by side.

These are the product, not tooling for this repo: `vg init` installs every
plugin's skills into a user's project (for Claude Code, Cursor and Codex), and
`vg update` refreshes them. Claude Code users can also install straight from the
marketplace: `claude plugin marketplace add kyh/vibedgames-plugins`, then
`claude plugin install <plugin>@vibedgames` for each. An agent that has them can
do what a studio does — design, scaffold, generate art, add multiplayer, tune
feel, ship.

| Plugin                                     | Skills                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`vibedgames`](./vibedgames)               | `game-playbook` · `ask-me` · `teach-me` · `game-feel` · `game-balance` · `game-ui` · `level-design` · `onboarding` · `animation` · `vfx` · `look` · `design-lenses` · `finish-it` · `production` · `phaser` · `multiplayer` · `gamepad` · `vg-setup` · `deploy` · `distribute` · `fork` · `playtest` · `ship-ready` |
| [`vibedgames-assets`](./vibedgames-assets) | `generate` · `model-catalog` · `model-prompting` · `media-workflow` · `pixel-art` · `character-design` · `cinematography` · `storytelling` · `audio` · `trailer` · `animated-spritesheets` · `aseprite` · `asset-pipeline` · `pixel-snapper`                                                                        |
| [`vibedgames-3d`](./vibedgames-3d)         | `threejs` · `action-3d` · `image-to-threejs` · `regenerate-3d` · `capacitor-ios`                                                                                                                                                                                                                                    |

`vibedgames` also carries the MCP server (`.mcp.json`) and the OpenAI manifest
(`plugin.json`, `mcp.json`, `assets/`); `pnpm plugin:openai` packs all three
plugins' skills under that manifest into the one zip the OpenAI directory takes.

`game-playbook` is the entry point — the build order from a one-line idea to a
shipped game; the rest are the deep modules it routes into.

## Editing them

Edit here, never in [`kyh/vibedgames-plugins`](https://github.com/kyh/vibedgames-plugins).
That repo is a read-only mirror of `plugins/` and `.claude-plugin/`, pushed by
`.github/workflows/sync-plugins.yml` on every change to main. It exists because
the plugin directory and `vg init` both download a whole repo, and the
game assets make this one far too big for either.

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
- A new skill goes in the plugin whose area it serves. Keep each plugin's text
  under 500 KiB (`pnpm dogfood` flags one that goes over); add a fourth
  plugin rather than overfill one.
- End-user-facing skills never name the generation provider as a brand — model
  endpoint IDs pass through verbatim, everything else is just "the CLI".
