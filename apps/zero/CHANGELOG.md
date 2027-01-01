# Changelog

## Unreleased

- feat: Zero runs the Vibedgames skills directly. The first prompt of every game is to write its design document with the `game-design-doc` skill. Agents then build its milestones in order, as the `game-playbook` skill says, and each one is told which skills to open. Zero's own playbook and its prompt for each role are gone, and what they knew about making games is in the skills, where every agent gets it
- feat: agents are told which `vg` command does what, and to use it before they build something themselves. Zero says at the start when `vg` is signed out
- **Breaking:** there is no `creative` role, `concept.md` or `preview.html` any more. The designer finds the idea and the name while writing the design document.
- fix: agents no longer open browser windows on your computer. Browsers from `vg playtest` and from Node scripts they write are made hidden and silent, whatever the script asks for, agents are told to do the same with any other, and hidden ones still draw on your graphics card
- feat: agents judge movement and sound from a recording of the game, not from screenshots. `vgz film` records the tab and its Web Audio sound, and agents on Codex watch it with Codex's own video tool where your plan has it, which uploads the recording to OpenAI. Your other Codex apps stay off
- feat: Zero installs `vg` and the skills when they are missing, tries a second time when that gets it none, and doesn't start a game without skills
- feat: agents are told about their skills on every turn, hand them to their subagents, and name where in the game each one shows
- fix: a skill that gets a new name no longer stops Zero from using the others
- fix: after a failed review, Zero repairs what failed before it adds anything, and is told to call the next review when the repairs take long
- feat: a design has to say what keeps it from being forgettable: 15 minutes before a new player has seen everything, nothing needed before it is taught, and no win that works twice. An agent who built none of the game checks that in the running game before the first review
- feat: the core of the game is played in plain shapes first, and no art is made until it holds up. Planning used to take over an hour before anything could be played
- fix: an agent cut off in its first turn goes on where it was when the game resumes, where it used to start over, and a `vg playtest` browser it left open closes itself after 15 unused minutes
- fix: agents on Codex use the same `vg` as Zero. Their shells used to read your profile again, and could find an older one without the commands the skills need

## 0.6.0 — 2027-01-01

- agents use the merged and renamed skills (44, was 49), such as `cinematics` and `art-direction`
- feat: a much higher bar. Four new critics judge each build in place of one playtester, against games people pay for: a player who has never seen it, one for the picture, one for feel and sound, and one who tries to break it. The picture is judged unlabelled among screenshots of shipped games. A build passes when all four give 8 out of 10 or more in every part and find no blockers. Before, 4 out of 5 from one tester was enough
- feat: Zero collects screenshots of the best shipped games of the kind before it designs anything, and picks the concept with the highest ceiling, not the safest one
- feat: a skeptic picks the plan apart before anything is built, because most of what makes a game forgettable is already in its plan
- feat: a sound designer owns the music, effects, ambience and mix. Before, nobody did
- feat: Zero aims for a 3D world with a hero and something far larger in it, unless you ask for something else, and reads what the strongest 3D games made by agents have in common before it plans one
- feat: separate artists make the characters, the world and the props, and every agent knows which tools your computer has, such as Blender and ffmpeg
- feat: no two runs alike, pressure that rises to the end, and skill you can see and hear are now part of every design
- `--threads` is 4 by default, so all four critics work at once
- feat: agents on Codex think as hard as they can: `ultra` by default, or the highest level your plan has. Before, the level in your own Codex settings applied. `--effort` sets another level: lower is faster and uses less of your quota
- fix: a laptop that sleeps no longer fails the agents that were working. Only time awake counts toward `--idle-timeout` and `--session-timeout`
- `--codex-model` is now `openai/gpt-6.3-astra` by default, like `--model`
- feat: games take shape faster. The first playable is the whole game with plain stand-ins, and agents then work on it at the same time, not only after the first playtest
- fix: Zero no longer spends reviews on an opening that can't pass yet
- feat: with `--max-cycles`, Zero knows how many turns are left, and keeps enough for a review
- fix: a target that Zero sets along the way goes into `spec.md`, where the critic who tries to break the game looks

## 0.5.0 — 2026-12-31

- **Breaking:** Zero now decides which agent works next, in place of the fixed order of phases, and up to three work at the same time in their own Git worktrees (`--threads`). A game from an earlier version goes on from its files and documents. `backlog.json`, `next.json`, `journal.md`, `verdict.json` and `trace.jsonl` are no longer used: threads, scores and turns are in `.vgzero/zero.db`
- **Breaking:** `--interval`, `--checkpoint-wait` and checkpoints are gone. Zero never waits for you
- feat: the dashboard's feed shows what Zero says and what every agent does, and its threads take the backlog's place
- feat: steering with `i` reaches Zero at once, not at the next turn
- feat: a build has to score 4 out of 5 or more in six parts, with no blockers, before it is offered for publishing. Approving once publishes that build or the next one that passes. Approving twice publishes the current one as it is
- fix: agents no longer get what you connected to your own Codex or Claude Code, such as Gmail. They run without approval prompts, so nothing would have asked first
- fix: a Codex session that is resumed no longer has its earlier tokens counted again
- fix: agents can commit on a computer with no git identity, and never wait for a commit to be signed
- feat: when you stop it, or at `--max-cycles`, Zero ends by saying where the game stands and what comes next

## 0.4.0 — 2026-12-30

- **Breaking:** Vibedgames Factory is now Vibedgames Zero, the zero-prompt game maker. The package is `@vibedgames/zero`, not `@vibedgames/factory`, and the command is `vgz`, not `vgf`
- **Breaking:** a game's working folder is `.vgzero/`, not `.vgfactory/`. A game started before the rename has its folder moved the next time you run a command on it
- **Breaking:** set `ZERO_NOTIFY`, not `FACTORY_NOTIFY`; your command gets `ZERO_NOTIFY_TITLE` and `ZERO_NOTIFY_MESSAGE`

## 0.3.1 — 2026-12-26

- fix: a build that failed its playtest is no longer offered for release, or published by `--auto-deploy`. The playtester records a verdict, and your own approval overrides it
- fix: `vgf --version` prints the version instead of starting a game

## 0.3.0 — 2026-12-25

- feat: start a game from a Steam wishlist link, on the setup screen or with `--wishlist`. One random game from it is the inspiration, and its screenshots and full trailers, with sound, are shared by every factory on the computer
- the creative director names a new game. The setup screen has no SLUG field, and a name that is already live or in use is refused
- **Breaking:** the command is `vgf`, not `vg-factory`
- **Breaking:** `--model` takes AI Gateway names, such as `openai/gpt-6.3-astra`. The provider picks the CLI, so `--runner` is gone
- **Breaking:** agents run on `openai/gpt-6.3-astra` through Codex by default. The setup screen has no MODEL field, and `vgf --model <name>` opens it for another model
- the Vibedgames skills are installed or updated in the game's `.vgfactory/` folder at each start, by `vg init --skills`. Each role reads its own before it works, and the factory says so when one was not opened
- spend on Codex shows as tokens, and `--max-turns` is refused there, since Codex has no such limit

## 0.2.1 — 2026-12-24

- fix: approving a build that is ready for its first release publishes that build. The next turn could change it first
- fix: an approval waits for a Vibedgames login instead of being used up without one
- a blank `CLAUDE_BIN`, `CODEX_BIN` or `FACTORY_NOTIFY` counts as unset
