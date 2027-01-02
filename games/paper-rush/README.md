# Paper Rush

A single-player, first-person 3v3 capture-the-flag game set in three origami arenas. Choose one of ten heroes and play alongside two bots against three opponents. Each team gets one offensive hero, one tank and one support. The five bots draw different heroes from the rest of the roster each match. The game runs locally in WebGL 2 and requires no account or game server.

## Play

Run `pnpm dev:paper-rush` from the workspace root and open [the game](http://localhost:5199). Select a portrait with a click, tap, arrow keys or number keys 1 through 9 and 0. Select **3D** to rotate your hero by dragging, try Run or Cast and switch heroes with the arrows. Select the grid to return to portraits. Use **Map** beside Play to choose an arena. Press Play or Enter to start.

- **Fold District** has a low center wall for a direct rooftop flag run.
- **Lotus Gate** has a central temple, winding lanes and flanking routes through the gardens.
- **Skyport 09** has staggered cargo stacks that give marksmen a view of the runway.

Steal the red flag at B and touch the blue stand at A while your flag is home. The first team to three captures wins. After four minutes, the leading team wins and a tie goes to sudden death. Eliminations drop the flag. Touch your own dropped flag to return it, or wait 12 seconds. Taking the flag from its stand grants two seconds of armor.

| Hero  | Role     | Primary               | Shift                                            | E or right click                                                                        |
| ----- | -------- | --------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Kite  | Runner   | Auto carbine          | Slipstream dashes forward                        | Razor Wing homes in and hits again on return                                            |
| Rook  | Tank     | Scatter cannon        | Hard Shell blocks 78% of damage for 3 seconds    | Shockwave knocks nearby opponents back                                                  |
| Bloom | Support  | Pulse rifle           | Sky Hop leaps over cover                         | Regrowth heals the squad within 9 m                                                     |
| Vex   | Runner   | Needle SMG            | Blink teleports up to 7 m forward                | Siphon drains health from enemies within 8 m                                            |
| Flint | Tank     | Rivet gun             | Battering Ram damages and knocks foes aside      | Reforge restores up to 120 HP                                                           |
| Pulse | Support  | Three-shot Beat rifle | Upbeat speeds up nearby allies for 4 seconds     | Resupply reloads the squad and cuts other cooldowns by 3 seconds                        |
| Wisp  | Marksman | Longshot sniper rifle | Backflip vaults backward                         | Eagle Eye boosts damage by 45% for 4 seconds                                            |
| Volt  | Runner   | Arc gun               | Overdrive reloads and boosts speed for 3 seconds | Chain Bolt arcs between up to three enemies                                             |
| Tide  | Tank     | Reef cannon           | Undertow pulls enemies in from up to 10 m        | Riptide damages and slows nearby foes for 3 seconds                                     |
| Sol   | Support  | Sun blaster           | Halo gives nearby allies 2 seconds of armor      | Sunbeam heals up to 135 HP for the most injured visible ally within 28 m, including Sol |

Move with WASD, jump with Space, aim with the mouse, hold left click to fire and press R to reload. If the browser blocks mouse capture, drag to aim or use the arrow keys. Press Esc to pause, change look speed or return to hero select. A controller works too: sticks move and aim, RT fires, A jumps, B and Y use the two powers, X reloads and Start pauses. The game starts silent; turn sound on with the speaker on the hero screen or under Pause.

Select Low motion under Controls or Pause to reduce camera movement and muzzle flashes and remove the speed lines. The game follows your system motion preference at startup. An orange trail on the health bar shows recent damage. The colored fill on each ability button tracks its cooldown.

On touch screens, move with your left thumb and drag the right side to aim. Hold the target and drag to fire while aiming. The two center buttons trigger your hero's abilities.

## Build and test

- `pnpm --filter @repo/paper-rush build` builds the static site into `dist/`.
- `pnpm --filter @repo/paper-rush test` tests all three maps, spells, weapons, skin deformation, and ten animation clips for each hero.
- `pnpm --filter @repo/paper-rush typecheck` checks the TypeScript app.
- `window.__GAME_DIAGNOSTICS__` exposes match progress and player state. In development or with `?test=1`, the Vibedgames playtest hooks support seeded restarts, menu and active play, and freezing for screenshots.

For animation QA, open [Animation Lab](http://localhost:5199/?viewer=1) on the development server. The viewer supports `char`, `clip`, and `team` parameters, for example [Vex strafing on red](http://localhost:5199/?viewer=1&char=vex&clip=strafe&team=red). The production build only includes the player-facing 3D view.

## Assets

The [Discover listing](../../packages/contract/src/games/featured-games.ts) names the gameplay trailer, uploaded with `node apps/cli/scripts/add-cover.ts paper-rush <video>`, and uses the [landscape](../../apps/web/public/covers/paper-rush.webp) and [portrait](../../apps/web/public/covers/paper-rush-portrait.webp) covers. The game ships its own [share card](./public/og.webp). The [merge workflow](../../.github/workflows/deploy-games.yml) reads the slug from [vibedgames.json](./vibedgames.json) through the CLI.

The game loads its Three.js meshes, illustrated roster and typefaces locally. Meshy T2.5 generated the ten original hero meshes. The [game GLBs](./src/rigs) retain the skin weights on a shared 52-joint Mixamo hierarchy, with custom adjustments for armor and appendages. Each character has a separate skeleton instance. [Materials](./src/hero-skin.ts) add team-specific paper panels, screen tones and an ink outline. [Motion](./src/models.ts) and [limb IK](./src/limbs.ts) animate each skeleton at runtime, matching the stride to horizontal speed and hand targets to the weapon. The arenas, scarves and weapons use procedural geometry. Combat effects use Web Audio. Fontsource supplied the Latin builds of Anton, Barlow and Barlow Condensed. Their licenses are included in `public/`.
