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
add multiplayer, tune feel, ship. They are the terminology part of the platform's
[philosophy](../AGENTS.md#philosophy): the studio's word for a thing, in the skill
where that work is done, with the action and the number behind it.

| Area           | Skills                                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Craft          | `make-game` · `ask-me` · `write-design-doc` · `teach-me` · `tune-feel` · `balance-game` · `design-ui` · `design-levels` · `design-onboarding` · `animate-sprites` · `test-animation` · `draw-vectors` · `animate-ui` · `rig-characters` · `animate-gameplay` · `make-vfx` · `make-audio` · `direct-look` · `make-style` · `direct-pixel-look` · `make-3d-action` · `critique-design` · `finish-it` · `run-production` · `review-game` |
| Engines        | `use-phaser` · `use-threejs`                                                                                                                                                                                                                                                                                                                                                                                                          |
| Features       | `add-multiplayer` · `add-gamepad`                                                                                                                                                                                                                                                                                                                                                                                                     |
| Generation     | `generate` · `pick-model` · `prompt-model` · `make-pixel-art` · `design-characters` · `direct-shots` · `tell-story`                                                                                                                                                                                                                                                                                                                   |
| Asset pipeline | `make-spritesheets` · `read-aseprite` · `prepare-assets` · `use-blender` · `make-threejs-prop` · `snap-pixels`                                                                                                                                                                                                                                                                                                                        |
| Tooling        | `set-up-vg` · `deploy` · `distribute` · `fork` · `playtest` · `make-ship-ready` · `make-trailer`                                                                                                                                                                                                                                                                                                                                      |

`make-game` is the entry point — the build order from a one-line idea to a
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

## The pattern

Every skill has the same shape, and `pnpm skills:sync` fails on one that doesn't.

- **Name**: a verb, then what it acts on: `make-style`, `design-levels`,
  `use-phaser`. A command that is already a verb stands alone (`deploy`,
  `playtest`). A new leading verb goes in the list in
  [`scripts/check-skill-pattern.ts`](../scripts/check-skill-pattern.ts); reuse one first.
- **Frontmatter**: `name` and `description`, nothing else. The description says
  what the skill does, then "Use when …" in the words a person would type.
- **Title**: one `#` line that says the job in plain words.
- **Opening**: what this skill decides, and which skill owns the neighbouring job.
- **Sections**: whatever the job needs, in the order it is done. Four have fixed
  names, used only when there is something to put in them:
  - `## References`: the files beside it, and when to open each.
  - `## Anti-patterns`: what goes wrong.
  - `## Done means`: how to tell that it is finished.
  - `## Related skills`: always last, after `Done means`.
- **Pointers to part of a skill**: the skill, an arrow and the start of the heading
  in quotes, as in `tune-feel` → "Camera", or `tune-feel` → `references/movement-recipes.md`. The
  sync fails when the heading or file is gone.
- **Files**: `SKILL.md`, `references/` for reading, `modules/` for code to copy.

## Conventions

- One skill = one directory with a `SKILL.md` whose frontmatter `description`
  is what triggers it. Write the description as _when to use this_, not what it
  contains — it is the only part always in context.
- A skill that changes a user's output owns the lesson. Durable craft belongs
  in the SKILL.md (or its references), never only in a session note.
- A new skill is a new directory here; every channel picks it up.
- End-user-facing skills never name the generation provider as a brand — model
  endpoint IDs pass through verbatim, everything else is just "the CLI".
