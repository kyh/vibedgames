# Showdown: game design document

## How to read this document

> For an agent building this game. Read Decided, Pitch, Terms, Technical, Scope and
> the milestone you are on, then the sections that milestone names.
>
> - **Skills:** names Vibedgames skills. Open the milestone's before you start it and
>   a section's when you reach that section: from your installed skills, the `skills`
>   tool, or `npx -y vibedgames@latest skills <name>`.
> - This document says what the game is. The skills say how to do it well. Where
>   they disagree, this document wins.
> - Decided is what the person chose: ask before changing it. Everything else is a
>   default: change it when play says so.
> - Change this file in the same change as the game.

The game is live, and this is what it does today. Every row in every table ships now, so the
tables have no milestone column. A line marked _(change)_ is proposed and not built.

## Decided

- The touch stick behaves like the one in Brawl Stars: it appears where the thumb lands, its
  base stays put until the thumb lifts, and nothing is drawn while no thumb is down. It is the
  one shared stick from `@vibedgames/gamepad`.

Nothing else is on record as the owner's choice. The rest of this document describes the build
as it is, and the parts that cost most to change are under Open questions. Move a line here
when the owner confirms it.

## Pitch

- **Hook**: eight medieval champions, one arena, poison gas closing in, and a sun that sets while you
  fight to be the last one.
- **Feeling**: the player feels hunted and brave in turn, because three shots are all they have before
  a reload, because bushes hide whoever waited.
- **References**: _Brawl Stars_'s Showdown for the royale, the boxes and the super; _Battlerite_ for
  champions who each fight one way; _Fortnite_ for the circle. Different here: a match is a whole
  evening long, from afternoon light to lamps.
- **Player and place**: anyone, on a phone or laptop, for a few matches of two to three minutes.
- **Pillars**: two thumbs. Every champion is clear from its weapon. Nobody is safe by hiding.
- **Riskiest assumption**: that nine champions play differently enough for people to try a second one.
- Title: Showdown. Slug: `showdown.vibedgames.com`.

## Terms

| Term  | Meaning                                                        |
| ----- | -------------------------------------------------------------- |
| Shot  | One of three charges of the basic attack; each reloads in turn |
| Super | The big attack, charged by dealing damage                      |
| Cube  | A power cube: more health and damage until the match ends      |
| Box   | A crate that holds a cube                                      |
| Gas   | The poison that closes in from the edge                        |
| Bush  | Tall grass that hides whoever stands in it beyond 2.4 m        |
| Evade | A short roll that weapons can't hit                            |

## The loop

**Thirty seconds from the middle of a match.** Four are left, the light is orange and the gas is ten
metres behind you. You have two cubes; the hammer across the clearing has four. Between you stands a
box at half health. Shooting it empties your shots and tells everyone where you are. You shoot twice
and keep the third. The hammer comes out of the grass as you reach for the cube. You roll past the
swing, put your last shot in its back, and your super is ready.

**How a match ends.** The last champion standing wins. Match time is about three minutes at most,
because the gas leaves a square of 8 m. The result shows your place, kills and cubes, and a button
for the next match.

**Skills:** `game-balance` → "Core loop construction", `onboarding` → "Failure & retry",
"Session shape"

## Controls and feel

| Action | Keys                              | Touch                         | Gamepad     | What it does, with numbers                       | The feel it is after   |
| ------ | --------------------------------- | ----------------------------- | ----------- | ------------------------------------------------ | ---------------------- |
| Move   | WASD                              | Left thumb                    | Left stick  | 3.05 to 4.05 m/s by champion                     | Quick, never slippery  |
| Aim    | Mouse                             | Right thumb                   | Right stick | Shows the reach and shape of the attack          | I see what I will hit  |
| Attack | Click                             | Lift to fire, tap to auto-aim | RT, A       | One of three shots; 0.72 to 1.75 s to reload one | A weapon with a weight |
| Super  | Space, right click: hold, release | SUPER, drag                   | LT, RB      | The champion's big attack, when charged          | Saved up, then spent   |
| Evade  | Shift                             | DODGE                         | B, LB       | A roll that weapons miss; 2.4 s to come back     | Just in time           |

The camera looks down at the champion from above and behind, at a fixed angle.

The moment that has to feel best is landing the super: it is worth two to five basic attacks. A
basic shot fired straight at a moving target misses; one that leads it hits.

**Skills:** `game-feel`, `gamepad`

## Rules and systems

### Health

It comes back by itself: 13% a second, once 3 s have passed without giving or taking a hit. The gas
doesn't let it. Hiding to heal works until the gas comes.

### Cubes

Each is worth 400 health and 10% damage, and there is no limit. They come out of boxes with 4200
health and out of champions that fall. This is why a full-health fight beats a quiet corner.

### Super

It charges by damage dealt, 2600 to 3800 by champion. Nothing else charges it, so a player who
avoids fights never has one.

### The gas

It starts after 26 s and takes 140 s to close from 25 m to 4 m from the middle on each side.

### Cover

Walls and boxes stop shots; water stops feet but not shots; some supers break walls. Bushes hide
whoever is inside from anyone beyond 2.4 m.

### Bots

Seven alone, and every empty seat online. Easy ones deal half damage and one hunts at a time. Normal
deal 88% with three, and hard 95% with four.

**Skills:** `game-balance` → "Cost & power curves", `references/fair-fights.md`; `3d-action` →
`references/enemies.md`

## Content

| Champion | Weapon           | Health | Speed | Reload, s | Basic attack                    | Super, and the damage that charges it         |
| -------- | ---------------- | ------ | ----- | --------- | ------------------------------- | --------------------------------------------- |
| Briar    | Sword and shield | 4600   | 3.65  | 1.05      | A swing for 1420, 2.2 m         | Crowncleave: 2050 all round; 3500             |
| Wren     | Bow              | 3200   | 3.4   | 1.4       | 3 arrows of 470, 10 m           | Arrowstorm: 7 arrows of 490; 3300             |
| Ember    | Fire staff       | 3000   | 3.15  | 1.45      | A lob for 1100, 8 m, over walls | Falling Star: 2350 in an area; 3200           |
| Rook     | Hammer           | 6100   | 3.25  | 1.45      | A slam for 1950, 2.65 m         | Castlefall: a leap that lands for 1800; 3800  |
| Rowan    | Javelins         | 4100   | 3.5   | 1.2       | A spear for 1180, 9 m           | Sunlance: 2350 through everyone in line; 3400 |
| Nyx      | Daggers          | 3300   | 4.05  | 0.72      | Stabs for 890, 1.65 m           | Shadowstep: appears behind, 1650; 2800        |
| Moss     | Thorns           | 3850   | 3.2   | 1.15      | 3 thorns of 400, 7.2 m          | Brambleburst: 2000 in an area; 3100           |
| Flint    | Crossbow         | 3400   | 3.05  | 1.75      | A bolt for 1550, 11.5 m         | Iron Volley: 3 bolts of 950; 3500             |
| Pip      | Potions          | 3550   | 3.55  | 0.86      | A lob for 700, 5.8 m            | Grand Brew: 1900 in an area; 2600             |

| Arena     | What it tests                   | Contents                                                                     | Landmark            | Length              |
| --------- | ------------------------------- | ---------------------------------------------------------------------------- | ------------------- | ------------------- |
| The ruins | Boxes now or position for later | Laid out from a seed each match: walls, water, grass, lamps, boxes, 8 starts | The middle clearing | About 3 min at most |

**Skills:** `level-design` → "Waves & arenas"

## Progression

| Time in a match | What is new                               | Light         |
| --------------- | ----------------------------------------- | ------------- |
| 0 to 26 s       | Boxes, first cubes                        | 15:24, bright |
| 26 to 90 s      | The gas moves; the first supers           | Golden        |
| 90 to 166 s     | Everyone near the middle with their cubes | Sunset, lamps |
| After 166 s     | A square of 8 m and no way round a fight  | Night         |

- Two matches differ by the arena, the starts, and the bots' champions.
- A first-time player has met every rule in one match, and every champion in nine.
- The best run, the name and the settings are kept in the browser. Nothing is unlocked.

**Skills:** `game-balance` → "Feedback loops & prestige", "Reasons to come back"; `onboarding` →
"Difficulty curve"

## The first minute

1. The menu shows nine champions as figures, with their weapon and a line on each. Practice is one
   press.
2. A count of 3, and a box stands close to every start: the first target can't shoot back.
3. Breaking it drops a cube, and the health bar grows on picking it up.
4. The bar of three shots empties above the champion's own head, where the eyes are.
5. At 26 s the gas appears with a sound and an edge on the ground.

**Skills:** `onboarding`

## Look

- **Style**: Low-poly, with rich light: soft shadows, bloom, lamps.
- **Place and hour**: a meadow among castle ruins, from half past three in the afternoon to night, in
  one match.
- **View**: 3D from above, at a steep angle.
- **Palette**: pale stone and green turf; tall grass hides; the gas is a sick green that nothing else has;
  cubes glow.
- **Readable at a glance**: who is you, who is in reach, where the gas is, also at night.
- **Never**: a night so dark that a champion outside a bush can't be seen.

**Skills:** `art-style`, `art-direction`, `vfx`

## Assets

None to make: champions, arena and sounds are code. Ask before spending.

## Sound

There is no music.

| Event                   | Sound               | Priority |
| ----------------------- | ------------------- | -------- |
| Your shot and your hit  | By weapon           | 1        |
| Super ready, super used | A rise; a big one   | 1        |
| Gas starts              | A low hiss          | 1        |
| Champion down           | A fall              | 2        |
| Box breaks, cube taken  | Wood; a bright note | 2        |
| Count, go, win, lose    | Short phrases       | 2        |

**Skills:** `audio`

## Screens and HUD

Menu (champion, practice, online with an optional code, settings) → count → match → result → match.
In play: how many are left and the kill feed at the top, health, shots and cubes over each champion,
and super and evade by the right thumb.

The game starts muted, with a speaker on the title and in the pause menu and no mute key. Escape
pauses, and there is no pause button on screen during play
([library rules](../../README.md#conventions)).

**Skills:** `game-ui`

## Playing together

Eight for themselves, in the public room or a room with a code. Who arrives during a match watches and
gets a seat in the next, which starts 8 s after a result. A leaver becomes a bot. Without a server the
match is solo.

**Skills:** `multiplayer` → "Quick match, lobbies, private rooms", "Bots that fill a lobby"

## Technical

- **Engine**: three.js. Port 5195.
- **Devices**: a mid-range phone in landscape on the low tier, and a laptop. A start-up test picks
  the tier (default).
- **Test states**: `?seed=`, `?auto=`, `?time=`, `?bots=` and `?speed=` reach any moment.
- **Unusual**: light that moves through a whole evening in under four minutes.

**Skills:** `threejs`, `playtest` → "The diagnostics contract", `ship-ready`

## Scope

- **First release**: as above, live.
- **Later**: pairs _(change)_; music that follows the sunset _(change)_.
- **Not in this game**: upgrades between matches, loot chests, guns, respawns.

**Skills:** `finish-it` → "The cut list"

## Milestones

### M0: live today

- **Proof:** `pnpm --filter @repo/showdown test`, `test:seed` with Chromium, `test:online` with a
  party server.

### M1: a stranger tries a second champion

- **Build:** nothing new. Test the live build, then repair what the newcomer stumbles on.
- **Skills:** `game-review`, `onboarding`, `game-feel`.
- **Proof:** a fresh agent breaks a box in its first 20 s, can say what a cube does, and picks another
  champion without being asked within three matches.
- **If it fails:** the result screen offers a champion that plays the opposite way.

### M2: no champion is the answer

- **Build:** `tools/seed-check.mts --soak 90` with the nine champions dealt evenly.
- **Skills:** `game-balance`.
- **Proof:** each champion wins 6% to 18% of its matches (an even share is 12.5%), and a scripted
  player that hides in bushes until the gas comes wins less than an even share.

## Open questions

| Question                                                                                                | Default today               | Gets expensive after |
| ------------------------------------------------------------------------------------------------------- | --------------------------- | -------------------- |
| Should the game have music?                                                                             | No                          | M2                   |
| Everyone alone, or pairs too?                                                                           | Alone                       | M2                   |
| Should wins open anything?                                                                              | No, all nine from the start | M2                   |
| The share picture (`public/og.jpg`) shows guns in a desert; the game has swords in a meadow. Redraw it? | Kept                        | Any time             |
