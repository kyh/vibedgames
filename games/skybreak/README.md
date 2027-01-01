# Skybreak

An original two-player platform fighter that runs in the browser. The four fighters share a core set of moves, with different speed, weight, reach and signature attacks. Land hits to raise your opponent’s damage percentage and send them farther with each blow. Take three lives to win. After three minutes, the player with more lives wins. Lower damage breaks a tie.

## Play

Run `pnpm dev:skybreak` from the VibedGames root and open [localhost:5202](http://localhost:5202/). The game loads all of its art, fonts and audio locally.

- **Solo Battle** pits you against an easy, normal or hard CPU. Select the CPU tab to change your opponent.
- **Local Versus** supports a shared keyboard or two gamepads. Both players pick their fighter on the same screen.
- **Online Duel** connects two players through the VibedGames party server. Pick your fighters, open Friend Room and have one player create the room. The other enters the six-character code. The creator chooses the stage. Both players can vote for a rematch. Opening the menu leaves the match running.
- **Training** gives you a passive target with unlimited lives. Press R or use Restart in the pause menu to reset.

For local online play, also run `pnpm dev:party` in the repository root on port 8787. Use two tabs at localhost, one per player. Production builds use `https://party.vibedgames.com`. Solo, local and training modes never need the party connection.

| Action              | Player 1 | Player 2 | Gamepad             |
| ------------------- | -------- | -------- | ------------------- |
| Move                | A / D    | ← / →    | Left stick or D-pad |
| Aim up / drop       | W / S    | ↑ / ↓    | Up / Down           |
| Jump or double jump | Space    | Enter    | A                   |
| Strike              | J        | 1        | X                   |
| Special             | K        | 2        | B                   |
| Dodge               | L        | 3        | RB                  |
| Recover             | W + K    | ↑ + 2    | Up + B              |
| Pause / resume      | Esc      | Esc      | Start               |

On touch devices, use the left stick to move and aim. Tap the right buttons to fight. Landscape gives you a larger view. Use the speaker button on the title screen or pause menu to turn sound on. Skybreak remembers your choice.

Aim up or down when striking for an uppercut or sweep. A full gold bar means your signature attack is ready. You can use a rising recovery once per airtime even when the bar is empty.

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

The simulation runs at 60 Hz with a fixed timestep. The host sends snapshots at 30 Hz. The guest predicts local movement while the host resolves hits, ring-outs and results. Tests in `tools` cover combat, CPU matches and the two-client room lifecycle. Use `?test=1` for the VibedGames playtest hooks with networking disabled, or `?offline=1` to disable room connections. The available test states are `menu`, `active-play`, `local`, `training` and `finish`.

The fighter illustrations in combat use animated Canvas paths. The background paintings, portraits, wordmark, battle theme and sound effects were generated for Skybreak. Anton and Barlow are distributed under the SIL Open Font License in `public/fonts`.
