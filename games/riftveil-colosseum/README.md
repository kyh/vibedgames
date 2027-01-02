# Riftveil Colosseum

The realistic version of [Riftveil](../riftveil), kept as a reference for its look: a sunny stone colosseum, slabs that break out of the floor, film grade and four fixed spells for each fighter. Riftveil itself went on in its anime style. This copy is not developed further and is not on Discover.

Third-person spell combat for eight fighters. Every seat competes individually. One player hosts the simulation through the Vibedgames party relay. Humans can join an open seat during a match. Bots take open seats and take over for anyone who disconnects. The last surviving fighter wins each round. Win three rounds to take the match.

## Play

Run `pnpm dev:riftveil-colosseum` at the repository root or `pnpm --filter @repo/riftveil-colosseum dev` and visit http://localhost:5211 with WebGL 2 enabled.

- **Practice vs AI** pits you against seven bots.
- **Create online match** opens the lobby. Copy the invite link (`?room=<code>`), share it, and choose **Start match** when ready. Both players need access to the same game URL. A localhost link only works on that computer.
- **Portable HTML** runs from a single file with all art and sound embedded. Every participant needs the file. The host selects **Create online match**, copies the code and shares it. Guests select **Join with code** and paste it. The multiplayer relay requires internet. If local HTML is disabled in a managed browser, use the served build.
- After you fall you watch a survivor. In practice, Space skips to the next round. Choose one upgrade between rounds. A draw replays the round. After a match the current host can start a rematch.

## Choose a fighter

Six fighters, each with an attack, a dodge and four spells that no one else has. You bring them all. There is nothing to equip. The screen shows what each spell does, how far it reaches and how long it recharges. `src/heroes.ts` holds the numbers.

| Fighter | Attack   | Dodge       | 1           | 2           | 3            | 4             |
| ------- | -------- | ----------- | ----------- | ----------- | ------------ | ------------- |
| Cael    | Flare    | Riftstep    | Crescent    | Bladefall   | Mirror Guard | Riftbreak     |
| Varr    | Salvo    | Cinder Rush | Cinderwave  | Meteor      | Magma Shell  | Skybreaker    |
| Iria    | Shard    | Snowdrift   | Glacier     | Blizzard    | Frost Bloom  | Absolute Zero |
| Sola    | Sunburst | Glide       | Sunlance    | Corona      | Daybreak     | Zenith        |
| Ren     | Gale     | Gust Step   | Thunderclap | Cyclone     | Jade Wind    | Storm Dragon  |
| Nyx     | Eclipse  | Shadewalk   | Reap        | Dusk Ravens | Shroud       | Singularity   |

A spell takes two steps. Press its number to take it in hand, and the ground shows where it will land. Click to cast it. A right click, Escape or the same number puts it away. Red means out of range. A cast that is refused costs nothing.

## Sky Citadel

The arena is a round floor 44 metres across over a lake of lava. Twelve stone pillars stop bolts for good. Five crystals stop them too and shatter on the third hit. Spells that strike a marked place reach behind cover. A round lasts 75 seconds, and after the first 20 the floor falls away from the edge inwards.

The lower your health, the farther a blow throws you. Heavy blows knock you off your feet. Lava drains health, so get back to the floor. Within half a second of a blow, the dodge breaks you free even while it recharges. That uses an escape charge, which returns after seven seconds.

Burn costs two health a second. Chill slows you by 30 %. Shock halves how fast attacks recharge.

Between rounds you choose one upgrade for your attack or a spell, for the rest of the match. Click or tap a card, or press F for the attack and 1 to 4 for the spells. If you don't choose in time, the attack goes up. A rematch starts from scratch.

## Animation viewer

Open `/?viewer=1` for every fighter's movement, casts, hits and deaths in the [Animation Lab](../../packages/animation-lab/README.md). The portable HTML leaves it out. See the [motion notes](art/MOTION.md).

## Controls

| Action                            | Keyboard and mouse     | Touch                  | Controller   |
| --------------------------------- | ---------------------- | ---------------------- | ------------ |
| Move                              | WASD                   | Drag on the left half  | Left stick   |
| Turn, and set how far you aim     | Mouse, arrows or wheel | Drag on the right half | Right stick  |
| Attack, or cast the spell in hand | Left click or F        | Attack icon            | RT           |
| Take a spell in hand              | 1, 2, 3, 4             | Spell icons            | X, Y, RB, LB |
| Put the spell away                | Right click or Escape  | Its icon again         | LT           |
| Dodge                             | Shift                  | Dodge icon             | B            |
| Jump, and again in the air        | Space                  | Jump icon              | A            |
| Standings and map                 | Tab                    | Flag                   | Back         |
| Pause, or the online match menu   | Escape                 | Pause                  | Start        |

Hold the right button for finer aim. Click the arena to capture the mouse.

The game starts silent. Turn sound on with the speaker on the title screen or the pause menu. Your choice is remembered. The system's reduced motion setting turns off camera shake, screen flashes and drifting scenery.

## Build and check

Run `pnpm build` here, then `node tools/portable.mts` to create `dist/Riftveil.html`. The web build can also be served from `dist` at the root of an HTTP site. `pnpm test` runs the tests for combat, motion and the arena.

These need the development server and Chromium at `/usr/bin/chromium`. Set `TEST_URL` for another address.

| Command                                     | What it does                                                                                          |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `node tools/check.mts`                      | Plays practice: selection, pause, all four spells, an upgrade, the results and a rematch              |
| `node tools/lighting-check.mts desktop 6`   | Draw calls, triangles and frame time of five moments in a fight of eight. `mobile` for the phone tier |
| `node tools/lighting-check.mts mobile pace` | The same for consecutive frames                                                                       |

These use private rooms on the local relay, so run `pnpm dev:party` too.

| Command                          | What it does                                                           |
| -------------------------------- | ---------------------------------------------------------------------- |
| `node tools/check.mts relay`     | Eight clients, a whole match and a rematch                             |
| `node tools/check.mts net`       | The same with fewer pixels and frames, for software rendering          |
| `node tools/check.mts handoff`   | The host leaves after the last round and someone else starts a rematch |
| `node tools/check.mts migration` | Someone drops, someone joins late, then the host leaves mid-match      |
| `node tools/results-check.mts`   | Two clients from the last knockout through the results to a rematch    |

Two files in `public/` are made by scripts. Run them after changing what they read.

- `node src/world/bake.ts` writes `shade.bin`, the light and shadow baked into the ruins. Run it after any change to `src/world/ruins.ts`, `masonry.ts` or `mason.ts` that moves or adds a stone.
- `node tools/bake-motion.mts` writes `motion.bin`, the captured motion clips.

See the [art direction](art/LOOK.md), the [motion notes](art/MOTION.md) and the [QA notes](art/QA.md).

## Credits

- **Fighters**: custom models made with Meshy, on a shared Mixamo skeleton layout. The title and selection paintings show the same six.
- **Motion**: drawn by hand for this game as key poses. A few clips for walking and running come from [Quaternius](https://quaternius.com) and [Mesh2Motion](https://mesh2motion.org), both CC0.
- **Sound**: effects generated with ElevenLabs.
- **Type**: Lora and Kaushan Script, with their SIL Open Font Licenses in `public/`.

Online play trusts the current host. There is no ranked matchmaking, no saved matches and no dedicated server.
