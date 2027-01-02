# Skybreak Rift

Run `pnpm dev:skybreak` from the VibedGames root and open [localhost:5202](http://localhost:5202/). Add `pnpm dev:party` in a second terminal for online duels.

Pick one of eight fighters. Build damage with attacks, then launch your opponent off the stage. Move with WASD, jump with Space, strike with J, use a special with K, grab with L and shield with O. Open Keyboard or Controller to check or change bindings. Touch controls appear during fights. Use the speaker button to turn sound on.

- **Online Duel** gives each player three lives and four minutes. Choose Quick Match or create a room and send a friend the six-character code. The host picks the arena. Both players can vote for a rematch on the results screen. Opening the menu leaves the fight running.
- **Daily Blitz** starts both fighters at 80% damage with one life and 90 seconds. The matchup changes at midnight UTC. The game saves your fastest win on this device.
- **Local Battle** supports bots and up to four local players. Solo Challenges, Practice, fighter guides and illustrated stories also work offline.
- **Full and Lite** both render the game in 3D and require WebGL 2. Lite reduces rendering costs. The two players can use different settings.

## Multiplayer

Development uses the local Party worker on port 8787. Production connects to `https://party.vibedgames.com`. Use `?offline=1` to hide online play. When the server is unreachable during Quick Match, the game announces a CPU opponent. Private rooms and active duels never substitute a bot.

`@vibedgames/multiplayer` handles matchmaking, room membership, reconnects and input relay. Both players load the fighters and stage before the countdown. Each browser runs the simulation at 60 Hz with two frames of input delay and eight frames of rollback. The peers compare the confirmed state every 60 frames and stop the duel on a mismatch. The game uses targeted room events for input packets because they already carry frame numbers, redundant inputs, acknowledgements and state hashes. Rematches require two votes and discard late packets from the previous round.

## Development

- `src/rift/` contains the TypeScript entry point, Party session, gamepad and touch adapters, embed controls, Daily Blitz UI, graphics selection and playtest hooks. `src/controls.ts` describes keyboard, controller and touch bindings for VibedGames.
- `src/engine/` adapts the JavaScript modules from the supplied Worldfall offline browser build `bf90a34a`. Vite bundles them with the game. The combat simulation and rollback codec can run headlessly. Type declarations describe the boundary between the supplied JavaScript and the TypeScript platform code.
- Run `pnpm -F @repo/skybreak test` for local tests. With Party running, `SKYBREAK_ONLINE=1 pnpm -F @repo/skybreak test` adds live room tests. `pnpm -F @repo/skybreak test:online` starts Vite and drives two Chromium clients. Set `CHROMIUM_PATH` for a system Chromium installation.
- Open `?test=1` for temporary storage, offline play and the VibedGames test hooks. The available scenes are `menu`, `active-play`, `local`, `training` and `finish`. Normal sessions expose read-only gameplay diagnostics.

The cast, arenas, models, stories, sounds and songs in `public/assets/` come from the supplied build. The original server, accounts and rankings are outside this project. See Credits in the game and [the Three.js license](public/licenses/three.txt). The build shares one model set across devices and uses the smaller supplied Vesper model. The short sound samples are embedded in the audio index to meet the hosting limits.
