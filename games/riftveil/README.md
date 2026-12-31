# Riftveil

Third-person spell combat for eight fighters. Every seat competes individually. One player hosts the simulation through the Vibedgames party relay. Humans can join an open seat during a match. AI controls unoccupied slots and takes over disconnected fighters. The last surviving fighter wins each round. Win three rounds to take the match.

## Play

Run `pnpm dev:riftveil` at the repository root or `pnpm --filter @repo/riftveil dev` and visit http://localhost:5201 with WebGL 2 enabled.

- **Practice vs AI** pits you against seven bots.
- **Create online match** opens the lobby. Copy the invite link (`?room=<code>`), share it, and choose **Start match** when ready. Both players need access to the same game URL. A localhost link only works on that computer.
- **Portable HTML** runs from a single file with all art and sound embedded. Every participant needs the file. The host selects **Create online match**, copies the code and shares it. Guests select **Join with code** and paste it. The multiplayer relay requires internet. If local HTML is disabled in a managed browser, use the served build.
- After elimination you can watch a survivor. Choose one spell upgrade between scored rounds. A draw replays the same round. After a match the current host can start a rematch.

## Choose a fighter

Use **3D view** on the fighter screen to inspect the in-game model. Drag or press the left and right arrows to rotate it. Try **Close-up**, **Run** and **Cast**, then press Escape or **Back** to return to the roster.

Pick your fighter and equip two of their three signature spells before practice or joining a room. Click an equipped spell to remove it, then choose its replacement. Use **Swap Q & E** to reverse their order. Your kit stays with you through rounds and rematches.

| Fighter | Primary  | Mobility | Signature choices                                                |
| ------- | -------- | -------- | ---------------------------------------------------------------- |
| Cael    | Flare    | Dash     | Nova reflects shots, Storm calls lightning, Mend restores health |
| Varr    | Salvo    | Rush     | Blast repels, Meteor hits a wide area, Recoil leaps backward     |
| Iria    | Shard    | Blink    | Vortex pulls inward, Frost clears bolts, Ward shields you        |
| Sola    | Sunburst | Glide    | Blast, Mend, Meteor                                              |
| Ren     | Gale     | Rush     | Vortex, Nova, Recoil                                             |
| Nyx     | Eclipse  | Blink    | Storm, Ward, Frost                                               |

## Sky Citadel

The arena floats above lava. Its reflective stone floor shrinks during the fight. Chain hits within four seconds to raise the letter grade shown at the lower right. Win the round by surviving. Grades are for style and do not affect damage or scoring.

A hit knocks the fighter back and scatters sparks. Harder hits add shock arcs and a deeper impact sound. Red numbers beside your fighter show health lost. Gold numbers show damage you dealt. A red marker around the crosshair indicates the direction you were struck from. The system reduced motion preference turns off the camera kick and red screen edges.

Choose an upgrade for your primary spell, Q or E with a click, tap or the 1, 2 and 3 keys. The cards show the next rank and its benefit. Attack spells gain damage, Mend heals more, Ward lasts longer and Recoil recharges faster. You can upgrade the same spell multiple times. A +1 on an icon indicates one upgrade. Everyone has up to 12 seconds to choose before the primary spell upgrades automatically. A rematch resets all ranks.

## Animation viewer

Open `/?viewer=1` for every fighter's movement, dodges, casts and hit reactions in the [Animation Lab](../../packages/animation-lab/README.md). The viewer records the game's 52-joint poses at 120 steps a second for scrubbing, measurements and comparisons. The sweep checks estimated toe contacts, knee and wrist limits, joint speeds and loop continuity. The portable HTML leaves the viewer out.

## Controls

| Input                            | Action                                                  |
| -------------------------------- | ------------------------------------------------------- |
| WASD or left-side drag           | Move relative to the camera                             |
| Mouse, arrows or right-side drag | Turn horizontally and adjust aim distance vertically    |
| Right mouse button               | Hold for precision aiming                               |
| Mouse wheel                      | Adjust ground spell distance                            |
| Hold F or left click             | Fire bolts that strike the first opponent in their path |
| Space                            | Jump, then tap again in midair for a second lift        |
| Shift                            | Use your movement skill or break knockback              |
| Q                                | Cast your first equipped spell                          |
| E                                | Cast your second equipped spell                         |
| Tab or tap the flag              | Toggle standings and radar                              |
| Escape                           | Pause practice or open the live match menu              |

A controller plays too: sticks move and aim, RT fires, A jumps, B dodges, X and Y cast your two spells, Start pauses and Back toggles standings.

The game starts silent. Turn sound on with the speaker on the title screen or the pause menu; your choice is remembered.

On the 28-metre platform, blue obelisks block incoming bolts and shockwaves permanently. Amber crystals lose one glowing band per bolt and shatter on the third hit. Ground spells can strike behind cover. Gain enough height to clear a bolt, a shockwave or a marked ground strike. Jumping does not shield you from the lava.

Press Space or tap Jump once for each lift. The second jump starts from your current height. Iria and Nyx can Blink up to 5 metres in the movement direction or along their aim when stationary. This crosses cover and works in the air. Press Shift or tap your mobility skill within half a second of a hit to break knockback. If your dash is recharging, this consumes a separate escape charge that returns after seven seconds. The orb beside your health shows escape charge.

Use the spell icons on touchscreens. Landscape offers the most room. The numbers and colored accents identify fighters. You aim every shot yourself. The crosshair shows your line of fire. Aim up to reach farther or down to cast closer. The violet circle shows Storm’s landing area and the cyan ring shows Nova’s reach while each is ready. The white arrow on the radar marks your position. Click the arena to capture the mouse and press Escape to release it. As health falls, incoming hits launch you farther. Lava drains health, so dash back to safety. The platform starts shrinking after 15 seconds.

## Build and check

Run `pnpm build` here, then `node tools/portable.mts` to create `dist/Riftveil.html`. The web build can also be served directly from dist at the root of an HTTP site. Run `pnpm test` for deterministic combat tests.

With the development server running and Chromium installed at /usr/bin/chromium, run `node tools/check.mts` to capture practice. The following tests use private rooms on the local relay, so run `pnpm dev:party` too.

| Command                          | Coverage                                                                                       |
| -------------------------------- | ---------------------------------------------------------------------------------------------- |
| `node tools/check.mts relay`     | Eight rendered browser clients, reduced frame rate, three scored rounds and a rematch          |
| `node tools/check.mts net`       | Eight rendered clients with reduced pixel density and presentation rate for software rendering |
| `node tools/check.mts migration` | Disconnect, late join, and host transfer at reduced resolution                                 |

## Production notes

The six custom Meshy fighters share a 52-bone Mixamo skeleton layout and a single 13-clip OpenGame animation library. The title and selection artwork are painted interpretations of the arena models. Lora and Kaushan Script are bundled with their SIL Open Font Licenses in `public/`. See [fighter assets and motion](art/MOTION.md) for sources, usage terms and runtime details. The ten Sound clips include a wind bed, impacts and hazard cues. No Spellscape model, game code, or audio is bundled.

Online play trusts the current host. It does not provide ranked matchmaking, durable match persistence or a dedicated authoritative server.

Additional checks with the dev server running include `node tools/check.mts handoff` for host departure after victory, `node tools/results-check.mts` for a controlled final knockout with two rendered clients, and `node tools/render-check.mts` for sampled poses. See [QA notes](art/QA.md) for the results and limitations.
