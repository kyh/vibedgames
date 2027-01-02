# Skills

The game studio, as skills: one directory each, the one copy every channel
serves. These are the product, not tooling for this repo:

- `/mcp` serves them over MCP's skills extension (and the `skills` tool), which is
  how Claude and the Claude directory connector get them.
- `/.well-known/agent-skills` serves them as an Agent Skills discovery index;
  `vg init --skills` installs from it into a user's project (for Claude Code, Cursor and
  Codex), and `vg update` refreshes them.
- `pnpm build:openai-plugin` packs them with the OpenAI manifest in
  [`apps/openai-plugin/`](../apps/openai-plugin) into the zip the ChatGPT and Codex directory takes.

An agent that has them can do what a studio does — design, scaffold, generate art,
add multiplayer, tune feel, ship. They are the terminology part of the platform's
[philosophy](../AGENTS.md#philosophy): the studio's word for a thing, in the skill
where that work is done, with the action and the number behind it.

| Area                 | Skills                                                                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Start and run a game | `game-playbook` · `ask-me` · `teach-me` · `production` · `finish-it`                                                                              |
| Game design          | `game-design-doc` · `game-design-review` · `game-feel` · `game-balance` · `game-ui` · `game-review` · `level-design` · `onboarding` · `3d-action` |
| Art                  | `art-direction` · `pixel-art-direction` · `art-style` · `pixel-art` · `vector-art` · `character-design` · `vfx`                                   |
| Animation            | `sprite-animation` · `gameplay-animation` · `animation-lab`                                                                                       |
| Sound                | `audio`                                                                                                                                           |
| Things you make      | `spritesheets` · `cinematics` · `trailers` · `image-to-threejs` · `asset-pipeline`                                                                |
| AI models            | `generate` · `ai-models`                                                                                                                          |
| Engines and tools    | `phaser` · `threejs` · `blender` · `aseprite` · `multiplayer` · `gamepad`                                                                         |
| Test and ship        | `playtest` · `ship-ready` · `deploy` · `distribute` · `fork` · `vg-setup`                                                                         |

`game-playbook` is the entry point — the build order from a one-line idea to a
shipped game; the rest are the deep modules it routes into.

## Editing them

```sh
node scripts/skills-sync.ts    # symlink skills/* into .claude/skills/, check cross-skill references
node scripts/dogfood.ts        # build + npm-link the local vg CLI, then sync skills
node scripts/dogfood-reset.ts  # undo the link
```

`node scripts/skills-sync.ts` mirrors every `skills/*` into `.claude/skills/` as a
relative symlink (creating new ones, removing stale ones) and validates
cross-skill references. Those symlinks are committed, so a fresh clone — or a
remote Claude Code session — resolves the skills with no setup; only the
`npm link` step is per-machine.

Update the table above after adding or removing a skill. Run `node scripts/skills-sync.ts` to verify the inventory and links, then commit the
`.claude/skills/` change.

## How they are served

`skills/` is the only place a skill is edited. `/mcp` serves it over MCP's skills extension (how Claude and the Claude directory connector get skills; there is no Claude Code plugin or marketplace); `/.well-known/agent-skills/index.json` lists it as an Agent Skills discovery index (`apps/web/src/lib/agent-skills.ts`: a skill that is `SKILL.md` alone as `skill-md`, any other as a `.tar.gz` of its directory, dated the epoch so every isolate builds the bytes its digest names), which `vg init --skills` and `vg update` install from, checking each digest (`apps/cli/src/lib/skills-install.ts`); and `pnpm build:openai-plugin [out.zip]` packs it with the OpenAI-only manifest in `apps/openai-plugin/` (`plugin.json`, `mcp.json`, `assets/`) into the zip the ChatGPT and Codex directory takes, because that listing counts only skills inside the zip: `plugin.json` at the zip root, `vibedgames-<version>.zip` by default. uicapsule's plugin zip follows the same contract, so keep it stable. The directories' checks allow only Markdown, text, JSON, YAML and raster images in a plugin, so skills ship no scripts: their tools are `vg asset <tool>` and `vg playtest <test>` (`apps/cli/src/commands/asset.ts`, `playtest-tests.ts`), with the Python ones and the tilemap editor's HTML in `apps/cli/assets/`. A skill never fetches or runs code from outside the package either (ChatGPT's plugin review flags it): `image-to-threejs`'s pipeline is img2threejs vendored into `apps/cli/assets/rebuild-object/` and run as `vg asset rebuild-object <step>`. Never edit it there: re-run `pnpm -F vibedgames vendor:rebuild-object <checkout>`, which copies it, rewrites every command it prints to a `vg` step and writes `steps.json`, then re-check the skill's `references/spec-contract.md` against the new version.

## The pattern

Every skill has the same shape, and `node scripts/skills-sync.ts` fails on one that doesn't.

- **Name**: what a game studio calls it, clear to someone who has read nothing else.
  Skills of one kind are named alike, so look at the area's row above before naming a
  new one: `game-design-doc` beside `game-design-review`, `sprite-animation` beside
  `gameplay-animation`. A skill about a tool or a `vg` command has its name (`phaser`,
  `deploy`). Say `ai-models`, not `models`: to a game developer a model is 3D.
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
  in quotes, as in `game-feel` → "Camera", or `game-feel` → `references/movement-recipes.md`. The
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
