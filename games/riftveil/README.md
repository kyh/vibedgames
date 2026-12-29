# Riftveil

Third-person spell combat for eight fighters. Every seat competes individually. One player hosts the simulation through the VibedGames party relay. Humans can join an open seat during a match. AI controls unoccupied slots and takes over disconnected fighters. The last surviving fighter wins each round. Win three rounds to take the match.

## Play

Run `pnpm dev:riftveil` at the repository root or `pnpm --filter @repo/riftveil dev` and visit http://localhost:5198 with WebGL 2 enabled.

- **Practice vs AI** pits you against seven bots.
- **Create online match** opens the lobby. Copy the invite link, share it, and choose **Start match** when ready. Both players need access to the same game URL. A localhost link only works on that computer.
- **Portable HTML** runs from a single file with all art and sound embedded. Every participant needs the file. The host selects **Create online match**, copies the code and shares it. Guests select **Join with code** and paste it. The multiplayer relay requires internet. If local HTML is disabled in a managed browser, use the served build.
- After elimination you can watch a survivor. Select a perk after each scored round. A draw replays the same round. After a match the current host can start a rematch.

## Choose a fighter

Use **3D view** on the fighter screen to inspect the in-game model. Drag or press the left and right arrows to rotate it. Try **Close-up**, **Run** and **Cast**, then press Escape or **Back** to return to the roster.

Pick your fighter and equip two of their three signature spells before practice or joining a room. Click an equipped spell to remove it, then choose its replacement. The selection screen shows the final Q and E bindings. Your kit stays with you through rounds and rematches.

| Fighter | Primary  | Mobility | Signature choices                                                |
| ------- | -------- | -------- | ---------------------------------------------------------------- |
| Cael    | Flare    | Dash     | Nova reflects shots, Storm calls lightning, Mend restores health |
| Varr    | Salvo    | Rush     | Blast repels, Meteor hits a wide area, Recoil leaps backward     |
| Iria    | Shard    | Glide    | Vortex pulls inward, Frost clears bolts, Ward shields you        |
| Sola    | Sunburst | Glide    | Blast, Mend, Meteor                                              |
| Ren     | Gale     | Rush     | Vortex, Nova, Recoil                                             |
| Nyx     | Eclipse  | Dash     | Storm, Ward, Frost                                               |

## Animation viewer

Open `/?viewer=1` for every fighter's movement, dodges and casts in the [Animation Lab](../../packages/animation-lab/README.md). Each clip is the real rig and motion code, recorded once at 120 steps a second, so it can be scrubbed, measured and compared. The sweep checks that planted toes stay put, that joints stay inside the limits in `src/posture.ts` and that loops close. The portable HTML leaves the viewer out.

## Controls

| Input                            | Action                                                  |
| -------------------------------- | ------------------------------------------------------- |
| WASD or left-side drag           | Move relative to the camera                             |
| Mouse, arrows or right-side drag | Turn horizontally and adjust aim distance vertically    |
| Right mouse button               | Hold for precision aiming                               |
| Mouse wheel                      | Adjust ground spell distance                            |
| Hold F or left click             | Fire bolts that strike the first opponent in their path |
| Space                            | Jump over bolts and low shockwaves                      |
| Shift                            | Dash in your movement direction and cancel knockback    |
| Q                                | Cast your first equipped spell                          |
| E                                | Cast your second equipped spell                         |
| Escape                           | Pause practice or open the live match menu              |
| M                                | Toggle the sound mix                                    |

On the 28-metre platform, blue obelisks block incoming bolts and shockwaves permanently. Amber crystals lose one glowing band per bolt and shatter on the third hit. Ground spells still strike behind cover and during a jump. Use the radar diamonds to locate the nearest shelter.

Press Space or tap Jump to leap. Time the apex to clear a projectile. You can dash in the air. Press Shift or tap your mobility skill within half a second of a hit to break knockback. If your dash is recharging, this consumes a separate escape charge that returns after seven seconds. Look for the gold Break prompt.

Use the spell icons on touchscreens. Landscape offers the most room. The numbers and colored accents identify fighters. You aim every shot yourself. The crosshair shows your line of fire. Aim up to reach farther or down to cast closer. The violet circle shows Storm’s landing area and the cyan ring shows Nova’s reach while each is ready. The white arrow on the radar marks your position. Click the arena to capture the mouse and press Escape to release it. As health falls, incoming hits launch you farther. Lava drains health, so dash back to safety. The platform starts shrinking after 15 seconds.

## Build and check

Run `pnpm build` here, then `node tools/portable.mts` to create `dist/Riftveil.html`. The web build can also be served directly from dist at the root of an HTTP site. Run `pnpm test` for deterministic combat tests.

With the development server running and Chromium installed at /usr/bin/chromium, run `node tools/check.mts` to capture practice. The following tests use private rooms on the live relay.

| Command                          | Coverage                                                                                       |
| -------------------------------- | ---------------------------------------------------------------------------------------------- |
| `node tools/check.mts relay`     | Eight rendered browser clients, reduced frame rate, three scored rounds and a rematch          |
| `node tools/check.mts net`       | Eight rendered clients with reduced pixel density and presentation rate for software rendering |
| `node tools/check.mts migration` | Disconnect, late join, and host transfer at reduced resolution                                 |

## Production notes

The six fighters use the supplied Elemental Vanguard sculpt, separated and simplified in Blender, with custom skin weights and projected front, rear and portrait illustrations. Each skeleton uses 15 bones, including two wrist joints weighted at load time. The illustrations are original generated art. The ten Sound clips include a wind bed, impacts and hazard cues. No Spellscape model, game code, or audio is bundled.

Online play trusts the current host. It does not provide ranked matchmaking, durable match persistence or a dedicated authoritative server.

Additional checks with the dev server running include `node tools/check.mts handoff` for host departure after victory, `node tools/results-check.mts` for a controlled final knockout with two rendered clients, and `node tools/render-check.mts` for sampled poses. See [QA notes](art/QA.md) for the results and limitations.

The runtime loads the six meshes in roster order from `vanguard.bin`. Each starts with four little-endian unsigned 32-bit counts for vertices, front indices, rear indices and face indices. Each 20-byte vertex stores three signed 16-bit position coordinates in ten-thousandths of a world unit, two normalized unsigned 16-bit texture coordinates, four byte-sized joint indices, four normalized byte weights and a normalized 16-bit shade. A contiguous unsigned 16-bit index buffer follows.

## Character motion

The run and casting performances come from Meshy’s biped library. A Mixamo rig on Low Poly Knight supplied the source joint motion. Only retargeted rotations ship with the game. The fighter meshes still use the six Vanguard designs.

`movement.bin` stores a run loop followed by excerpts from Meshy actions 125, 127, 129–133 and 136. Each track contains 37 samples of the chest, right upper arm, right forearm, left upper arm and left forearm in that order. Each local quaternion uses four signed little-endian 16-bit components in XYZW order scaled by 32767. The renderer blends these with the character’s stance and follows each shoulder swing with elbow and wrist movement. Foot contact uses world-space inverse kinematics. Leg recovery blends into hip-driven forward kinematics. See [movement profiles and biomechanics](art/MOTION.md) for the cadence, stride, pitch and joint limits. The 3D viewer slows down signature casts so the full gesture is visible.
