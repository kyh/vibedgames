# Skybreak

Run `pnpm dev:skybreak` from the VibedGames root and open [localhost:5202](http://localhost:5202/). The default game is **Rift**, the 3D edition. Choose **Classic 2D** in the footer for the original four-fighter game.

## Rift

Pick from eight fighters. Build damage with attacks, then launch your opponent off the stage. Move with WASD, jump with Space and strike with J. The Keyboard and Controller menus show the full bindings. Touch controls appear in a fight. Use the speaker button to turn on sound.

- **Online Duel** plays a one-on-one match with three lives and a four-minute clock. Pick a fighter and choose **Quick Match** to find another player, or choose **Create Room** and send a friend the six-character code. Your friend chooses their fighter, enters the code and presses **Join**. The host chooses the arena. Both players can vote for a rematch on the results screen. Opening the menu during an online duel leaves the fight running.
- **Daily Blitz** starts both fighters at 80% damage with one life and 90 seconds. A fresh matchup arrives at midnight UTC. Your fastest win is saved on this device.
- **Local Battle** supports bots and up to four local players. **Solo Challenges**, **Practice**, fighter guides and illustrated stories are also available without a server.
- **Graphics** cycles between 3D, Lite and 2D. Lite reduces GPU load. The 2D option draws the same Rift match without WebGL. Players can use different graphics settings in the same room.

### Multiplayer

During development, run `pnpm dev:party` alongside the game and open two browser windows. Both use the local Party worker on port 8787. A production build uses `https://party.vibedgames.com`. Use `?offline=1` to disable online play.

The `@vibedgames/multiplayer` client handles matchmaking, room membership and input relay. Rift has its own versioned lobby, separate from Classic. Both players load the same fighters and arena before the countdown. Each browser runs the simulation at 60 Hz with a two-frame input delay and an eight-frame rollback window. Every 60 frames the peers compare the confirmed state. A mismatch stops the duel. Temporary disconnects hold the match while the original seats reconnect. Rematches require two votes and discard late packets from the previous round.

### Project layout and credits

`src/rift/` contains the lobby, Party transport, rollback integration, embed controls and Daily Blitz UI. The static client in `public/engine/` adapts the supplied Worldfall offline browser build `bf90a34a`. The cast, stages, models, stories, sounds and songs in `public/assets/` come from that build. See **Credits** in the game and [the Three.js license](public/licenses/three.txt). The original server, accounts and rankings are outside this project.

The build shares a single set of models across devices. Vesper uses the smaller supplied model, and the short sound samples are embedded in the audio index to stay within the per-file and file-count limits.

## Classic 2D

An original two-player platform fighter that runs in the browser. The four fighters share a core set of moves, with different speed, weight, reach and signature attacks. Land hits to raise your opponent’s damage percentage and send them farther with each blow. Take three lives to win. After three minutes, the player with more lives wins. Lower damage breaks a tie.

Open [Classic](http://localhost:5202/classic.html) and choose **Learn to play** on the title screen for seven hands-on drills, from movement to a finishing smash.

- **Solo Battle** pits you against an easy, normal or hard CPU. Select the CPU tab to change your opponent.
- **Local Versus** supports a shared keyboard or two gamepads. Both players pick their fighter on the same screen.
- **Online Duel** offers **Quick Match** for a casual duel with another waiting player. To invite a friend, choose **Create room** and share the six-character code. The first player chooses the stage. Both can vote for a rematch. The menu leaves the fight running. A lost connection holds the match for up to 30 seconds.
- **Arcade Run** pits you against the other three fighters across three stages. Difficulty increases each round. The score rewards remaining lives and time. Retry a lost fight or complete the run to set a personal best on this browser.
- **Daily Blitz** starts a fight against a normal CPU with the usual Player 1 controls. You each have one life, 80% damage and 90 seconds. Retry to beat your fastest win on this browser. The fighters and stage change at midnight UTC.
- **Practice Lab** lets you change fighters and stages, set damage, and make the rival stand, shield, jump or spar. Turn on **Path** to see where the last hit would send a fighter without further input. Use **Speed** to slow or freeze time and **Step +1** to advance a single frame. Press R to reset the current drill or practice session.

| Action              | Player 1 | Player 2 | Gamepad             |
| ------------------- | -------- | -------- | ------------------- |
| Move                | A / D    | ← / →    | Left stick or D-pad |
| Aim up / drop       | W / S    | ↑ / ↓    | Up / Down           |
| Jump or double jump | Space    | Enter    | A                   |
| Strike              | J        | 1        | X                   |
| Special             | K        | 2        | B                   |
| Smash               | I        | 4        | Y                   |
| Shield              | ;        | 5        | LT / RT             |
| Grab                | L        | 6        | LB                  |
| Dodge               | O        | 3        | RB                  |
| Recover             | W + K    | ↑ + 2    | Up + B              |
| Pause / resume      | Esc      | Esc      | Start               |

Use **Keyboard** on the title screen to rebind either player’s controls. Assigning a key already in use swaps the two bindings. Choose **Reset both** to restore the defaults.

On touch devices, use the left stick to move and aim. Tap the right buttons to fight. Landscape gives you a larger view. Use the speaker button on the title screen or pause menu to turn sound on. Skybreak remembers your choice.

Tap jump to hop or hold it for height. Press down while descending to fall faster. Tap down again to drop through a ledge. Aim strikes and smashes up or down. Hold shield to block, or move as you shield to roll. Grabs beat shields. An empty blue bar leaves your guard broken and you briefly stunned.

A full gold bar means your signature attack is ready. You can use a rising recovery once per airtime even when the bar is empty.

| Fighter | Signature     | Effect                                         |
| ------- | ------------- | ---------------------------------------------- |
| Kiro    | Blaze Rush    | Lunge across the stage.                        |
| Bao     | Earthshaker   | Strike enemies on either side.                 |
| Yuna    | Flash Flurry  | Chain quick attacks into a stronger final hit. |
| Kage    | Night Feather | Launch a ranged bolt.                          |

## Build and verify

Run these commands from the repository root.

```sh
pnpm -F @repo/skybreak build
pnpm -F @repo/skybreak typecheck
pnpm -F @repo/skybreak test
# With the local party server listening on port 8787
SKYBREAK_ONLINE=1 pnpm -F @repo/skybreak test
```

The static entry point is `games/skybreak/dist/index.html`. The built folder and `vibedgames.json` are suitable for a VibedGames deployment. No keys are required in the client.

Classic runs at 60 Hz with a fixed timestep. The host sends snapshots at 30 Hz. The guest predicts local movement while the host resolves hits, ring-outs and results. Tests in `tools` cover combat, CPU matches and the two-client room lifecycle. Use `classic.html?test=1` for the Classic VibedGames playtest hooks with networking disabled, or `?offline=1` to disable room connections. The available test states are `menu`, `active-play`, `local`, `training` and `finish`. During Arcade Run or Daily Blitz, `round-clear` simulates a final ring-out to test progression.

The Classic fighter illustrations in combat use animated Canvas paths. The background paintings, portraits, wordmark, battle theme and sound effects were generated for Skybreak. Anton and Barlow are distributed under the SIL Open Font License in `public/fonts`.
