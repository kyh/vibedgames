# Skills

The game studio, as skills: one directory each, the one copy every channel
serves. These are the product, not tooling for this repo:

- `/mcp` serves them over MCP's skills extension (and the `skills` tool), which is
  how Claude and the Claude directory connector get them.
- `/.well-known/agent-skills` serves them as an Agent Skills discovery index;
  `vg init --skills` installs from it into a user's project (for Claude Code, Cursor and
  Codex), and `vg update` refreshes them.
- `pnpm plugin:openai` packs them with the OpenAI manifest in
  [`apps/openai-plugin/`](../apps/openai-plugin) into the zip the ChatGPT and Codex directory takes.

An agent that has them can do what a studio does — design, scaffold, generate art,
add multiplayer, tune feel, ship.

| Area           | Skills                                                                                                                                                                                                                                                                                                                                                 |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Craft          | `game-playbook` · `ask-me` · `teach-me` · `game-feel` · `game-balance` · `game-ui` · `level-design` · `onboarding` · `animation` · `vector-art` · `motion-design` · `character-rigging` · `procedural-animation` · `vfx` · `audio` · `look` · `make-style` · `pixel-look` · `action-3d` · `design-lenses` · `finish-it` · `production` · `game-review` |
| Engines        | `phaser` · `threejs`                                                                                                                                                                                                                                                                                                                                   |
| Features       | `multiplayer` · `gamepad`                                                                                                                                                                                                                                                                                                                              |
| Generation     | `generate` · `model-catalog` · `model-prompting` · `pixel-art` · `character-design` · `cinematography` · `storytelling`                                                                                                                                                                                                                                |
| Asset pipeline | `animated-spritesheets` · `aseprite` · `asset-pipeline` · `blender` · `image-to-threejs` · `pixel-snapper`                                                                                                                                                                                                                                             |
| Tooling        | `vg-setup` · `deploy` · `distribute` · `fork` · `playtest` · `ship-ready` · `trailer`                                                                                                                                                                                                                                                                  |

`game-playbook` is the entry point — the build order from a one-line idea to a
shipped game; the rest are the deep modules it routes into.

## Editing them

```sh
pnpm skills:sync    # symlink skills/* into .claude/skills/, check cross-skill references
pnpm dogfood        # build + npm-link the local vg CLI, then skills:sync
pnpm dogfood:reset  # undo the link
```

`pnpm skills:sync` mirrors every `skills/*` into `.claude/skills/` as a
relative symlink (creating new ones, removing stale ones) and validates
cross-skill references. Those symlinks are committed, so a fresh clone — or a
remote Claude Code session — resolves the skills with no setup; only the
`npm link` step is per-machine.

Update the table above after adding or removing a skill. Run `pnpm skills:sync` to verify the inventory and links, then commit the
`.claude/skills/` change.

## Conventions

- One skill = one directory with a `SKILL.md` whose frontmatter `description`
  is what triggers it. Write the description as _when to use this_, not what it
  contains — it is the only part always in context.
- Names are short and lowercase. A body of craft or a tool is a noun (`audio`,
  `level-design`, `phaser`); something the user asks an agent to do is a verb
  first (`deploy`, `ask-me`, `make-style`).
- A skill that changes a user's output owns the lesson. Durable craft belongs
  in the SKILL.md (or its references), never only in a session note.
- A new skill is a new directory here; every channel picks it up.
- End-user-facing skills never name the generation provider as a brand — model
  endpoint IDs pass through verbatim, everything else is just "the CLI".
