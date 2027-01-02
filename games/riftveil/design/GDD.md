# Riftveil: game design document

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

- **Hook**: eight mages on a stone disc above a sea of lava, and the disc is shrinking: blast the
  others off and stay on.
- **Feeling**: the player feels one mistake from falling, because every hit pushes, because a hurt
  fighter is pushed further.
- **References**: _Warlock_ (the _Warcraft III_ map) for knockback, lava and rounds; _Super Smash
  Bros._ for growing knockback; _Spellscape_ for the camera and the light. Different here: you choose
  three of your mage's six spells before the match and make them stronger between rounds.
- **Player and place**: someone who likes aiming, at a laptop, or on a phone in landscape, for a match
  of five to ten minutes.
- **Pillars**: you aim everything yourself. Every strike on the ground is marked before it lands. A
  push matters more than damage.
- **Riskiest assumption**: that a newcomer can aim, move and read ground marks among eight fighters
  before the floor shrinks.
- Title: Riftveil. Slug: `riftveil.vibedgames.com`.

## Terms

| Term          | Meaning                                                                  |
| ------------- | ------------------------------------------------------------------------ |
| Primary       | The mage's basic shot                                                    |
| Mobility      | The mage's dash, on Shift                                                |
| Kit           | The three spells taken into a match                                      |
| Ground spell  | A spell that lands at a marked place: Storm, Meteor, Vortex              |
| Push          | The speed a hit gives; it grows by 1.2% for each point of health missing |
| Break         | Using mobility within 0.5 s of a hit to stop the push                    |
| Escape charge | One break while mobility recharges; back after 7 s                       |
| Rank          | One upgrade of a spell, taken between rounds                             |
| Grade         | A letter for hits in a row; for style alone                              |

## The loop

**Thirty seconds from the middle of a round.** 35 seconds are left, five mages stand, and the edge has
moved in by four metres. You are at 60 health, so a hit throws you half as far again as at the start.
Chevrons close in under your feet: a Meteor in 1.2 s. Jump over it and hang in the air for the lance
you see coming, or dash and have nothing left at the edge? You dash, toward the middle. The lance
passes. Its caster now stands with their back to the lava, and your Nova is ready.

**How a match ends.** The last mage standing wins a round, and the third round won wins the match. Two
falling together replay the round. After 60 s the lava drains almost four times as fast, so a round
always ends.

**Skills:** `game-balance` → "Core loop construction", `onboarding` → "Failure & retry",
"Session shape"

## Controls and feel

| Action      | Keys                 | Touch       | Gamepad     | What it does, with numbers                           | The feel it is after    |
| ----------- | -------------------- | ----------- | ----------- | ---------------------------------------------------- | ----------------------- |
| Move        | WASD                 | Left side   | Left stick  | 5.6 m/s                                              | Footwork                |
| Aim         | Mouse, arrows        | Right side  | Right stick | Turns, and sets how far ground spells land           | Mine to miss            |
| Precise aim | Right mouse button   | None        | None        | Held, it slows the aim                               | A breath                |
| Primary     | Hold F or left click | Icon        | RT          | A bolt at 18 to 34 m/s                               | A hand that throws      |
| Jump        | Space, twice         | Jump, twice | A           | Clears bolts, shockwaves and marked strikes          | Over it                 |
| Mobility    | Shift                | Icon        | B           | A dash, rush, glide or 5 m blink; also breaks a push | Saved at the edge       |
| Spells      | Q E R                | Three icons | X Y RB      | The kit                                              | Each with its own shape |
| Standings   | Tab                  | The flag    | Back        | Standings and radar                                  | None                    |

The camera is behind the shoulder. The wheel also sets the reach of a ground spell.

The moment that has to feel best is a hit that sends someone over the edge. The same bolt pushes 2.2
times as far at no health as at full.

**Skills:** `game-feel` with `references/movement-recipes.md` for the jump and the dash, `gamepad`

## Rules and systems

### Push and damage

Everyone has 100 health. Push is force × (1 + 1.2% for each missing point). Being safe and far away is
the lazy play, and the shrinking floor ends it.

### The floor and the lava

A disc of 14 m, smaller by 0.36 m a second from the 15th second on. Lava drains 14 health a second, 55
after the clock runs out. It can be left again.

### Burn, chill and shock

Burn takes 2 health a second for 1.5 or 2.5 s. Chill slows by 30% for 1.2 or 2 s. Shock halves the
recharge of attacks for 2 s. Ward clears all three.

### Cover

Four obelisks stop bolts and waves for good. Four crystals break on the third bolt. Ground spells
reach behind them.

### Between rounds

12 s to add a rank to one spell. Waiting picks the primary. Ranks last until the match ends.

### Bots

They take every empty seat and the place of anyone who leaves.

**Skills:** `game-balance` → "Cost & power curves", `references/fair-fights.md`; `3d-action` →
`references/enemies.md`

## Content

| Mage | Title         | Primary  | Mobility | The six spells to choose three from       |
| ---- | ------------- | -------- | -------- | ----------------------------------------- |
| Cael | Rift duelist  | Flare    | Dash     | Nova, Storm, Mend, Frost, Vortex, Ward    |
| Varr | Ember knight  | Salvo    | Rush     | Blast, Meteor, Recoil, Nova, Vortex, Ward |
| Iria | Winter oracle | Shard    | Blink    | Vortex, Frost, Ward, Blast, Meteor, Mend  |
| Sola | Sun breaker   | Sunburst | Glide    | Blast, Mend, Meteor, Nova, Storm, Recoil  |
| Ren  | Gale monk     | Gale     | Rush     | Vortex, Nova, Recoil, Frost, Storm, Mend  |
| Nyx  | Dusk reaper   | Eclipse  | Blink    | Storm, Ward, Frost, Blast, Meteor, Recoil |

| Primary  | Damage | Push | Recharge, s | Speed, m/s | Also                        | A rank adds |
| -------- | ------ | ---- | ----------- | ---------- | --------------------------- | ----------- |
| Flare    | 9      | 11   | 0.62        | 22         | None                        | 2 damage    |
| Salvo    | 5 each | 6    | 1.1         | 22         | Three bolts, burn 1.5 s     | 1 damage    |
| Shard    | 11     | 17   | 0.9         | 30         | Chill 1.2 s                 | 2 damage    |
| Sunburst | 6      | 7    | 0.45        | 24         | Burn 1.5 s                  | 1 damage    |
| Gale     | 8      | 23   | 1.06        | 18         | The hardest push of the six | 2 damage    |
| Eclipse  | 17     | 11   | 1.18        | 34         | None                        | 3 damage    |

| Spell  | Does                                      | Damage | Push | Reach, m | Recharge, s | A rank adds          |
| ------ | ----------------------------------------- | ------ | ---- | -------- | ----------- | -------------------- |
| Nova   | A wave round you that throws bolts back   | 14     | 24   | 5        | 5           | 3 damage             |
| Blast  | A wave that burns for 2.5 s               | 23     | 27   | 4        | 5           | 4 damage             |
| Frost  | Chills for 2 s and wipes bolts            | 9      | 21   | 6        | 5.5         | 2 damage             |
| Storm  | Marked; lands after 0.84 s; shock         | 21     | 28   | 3.25     | 6           | 4 damage             |
| Meteor | Marked; lands after 1.2 s; burns 2.5 s    | 29     | 34   | 4.3      | 7.5         | 5 damage             |
| Vortex | Marked; lands after 0.65 s; pulls, chills | 12     | 23   | 4        | 6           | 3 damage             |
| Mend   | Heals 22                                  | None   | None | Self     | 10          | 5 health             |
| Ward   | Clears effects, blocks for 0.8 s          | None   | None | Self     | 7           | 0.2 s                |
| Recoil | A leap away from your aim                 | None   | None | Self     | 4.5         | Recharges 25% faster |

| Mobility | Recharge, s | Best for                          |
| -------- | ----------- | --------------------------------- |
| Dash     | 3.4         | Any direction                     |
| Glide    | 2.6         | Short and often                   |
| Blink    | 4           | 5 m through cover, in the air too |
| Rush     | 4.2         | A long gap                        |

| Arena       | What it tests                   | Contents                                                       | Landmark   | Length       |
| ----------- | ------------------------------- | -------------------------------------------------------------- | ---------- | ------------ |
| Sky Citadel | Push and footwork on less floor | A disc of 14 m, 4 obelisks at 8.1 m, 4 crystals at 5.4 m, lava | The spires | 60 s a round |

**Skills:** `level-design` → "Waves & arenas", `game-balance` → "Reward scheduling & loot"

## Progression

- In a round: 15 s on the whole floor, then less every second, and at 60 s deadly lava.
- In a match: each round everyone's kit grows by a rank, so later rounds are shorter and harder.
- Two matches differ by mage, by the three spells of six, and by which ranks are taken.
- A first-time player has met every rule in a match, and every mage in six.
- Ranks go with the match. Nothing else is unlocked.

**Skills:** `game-balance` → "Feedback loops & prestige", "Reasons to come back"; `onboarding` →
"Difficulty curve"

## The first minute

1. The roster shows the mages large; three spells are already chosen, so START is always ready.
2. A short ready phase with a count, in which you can already move.
3. Seven opponents stand in sight, so firing is the first thing anyone does.
4. The first hit taken throws you, and your mobility icon lights gold: that is how to stop it.
5. The first ground mark has a count inside, long enough to walk out of.
6. At 15 s the edge starts to glow and comes in.

**Skills:** `onboarding`

## Story and characters

Six mages meet above the lava for a title nobody explains. Each is told by title, hand movement and
colour. There are no cutscenes; the winner gets a pose.

## Look

- **Style**: Cel, with painted menus. Everything is in [`art/LOOK.md`](../art/LOOK.md), motion in
  [`art/MOTION.md`](../art/MOTION.md), and [`art/BAR.md`](../art/BAR.md) is what reviewers score.
- **Place and hour**: a citadel in the clouds over lava, in the evening.
- **View**: 3D, behind the shoulder.
- **Palette**: a colour for each spell. Chevrons and a warm rim are an enemy's strike; diamonds and a
  cyan rim are yours.
- **Readable at a glance**: strikes underfoot, the edge, your crosshair.
- **Never**: an effect in front of the fighter that hides the floor.

**Skills:** `art-style`, `art-direction`, `vfx`

## Assets

All made: six rigged mages, 13 clips, painted portraits and title, two typefaces, ten sound clips.
Sources and licences are in [`art/MOTION.md`](../art/MOTION.md). Ask before spending on more.

## Sound

There is no music; a bed of wind carries the place.

| Event               | Sound                        | Priority |
| ------------------- | ---------------------------- | -------- |
| Your bolt, your hit | By element; deeper when hard | 1        |
| You are hit         | An impact, from its side     | 1        |
| Strike under you    | A warning                    | 1        |
| Lava                | A burn                       | 2        |
| Break, ward         | A bright ring                | 2        |
| Round won           | A swell                      | 3        |

**Skills:** `audio`

## Screens and HUD

Title, mage and kit, practice or lobby, rounds with a choice of rank between them, result, rematch. In
play: health and the escape charge lower left, who is left and the clock on top, spells by the right
hand, the grade lower right. The middle stays empty.

The game starts muted, with a speaker on the title and in the pause menu and no mute key. Escape
pauses, and there is no pause button on screen during play
([library rules](../../README.md#conventions)).

**Skills:** `game-ui`

## Playing together

Eight for themselves. A player makes a room and sends its link; bots fill the rest, and someone can
take an open seat in the middle of a match. A leaver becomes a bot, and the match survives its host.
There is no list of open rooms and no quick match.

**Skills:** `multiplayer` → "Quick match, lobbies, private rooms", "Bots that fill a lobby"

## Technical

- **Engine**: three.js. Port 5201. It also builds to one portable HTML file.
- **Devices**: a laptop, and a mid-range phone in landscape (default).
- **Test states**: `menu`, `active-play`.
- **Unusual**: a reflecting floor, and light that drops its quality in steps under load.

**Skills:** `threejs`, `playtest` → "The diagnostics contract", `ship-ready`

## Scope

- **First release**: as above, live.
- **Later**: a quick match that finds strangers _(change)_; a second arena _(change)_.
- **Not in this game**: teams, mana, auto-aim, ranks that outlast a match.

**Skills:** `finish-it` → "The cut list"

## Milestones

### M0: live today

- **Proof:** `pnpm --filter @repo/riftveil test`, and `node tools/check.mts relay` with a party server
  running.

### M1: a stranger survives the first 30 seconds

- **Build:** nothing new. Test the live build, then repair what the newcomer stumbles on.
- **Skills:** `game-review`, `onboarding`, `game-feel`.
- **Proof:** a fresh agent says within 30 seconds that the edge is the danger, breaks a push in its
  first three rounds, and can name the strike that hit it.
- **If it fails:** bots hold their ground spells for the first round of a first match.

### M2: strangers find each other _(change)_

- **Build:** PLAY ONLINE joins the fullest open room, and bots leave as people come.
- **Skills:** `multiplayer`, `game-ui`.
- **Proof:** two browsers that only press PLAY ONLINE meet in one match within 10 s.

## Open questions

| Question                                            | Default today                      | Gets expensive after |
| --------------------------------------------------- | ---------------------------------- | -------------------- |
| Invite links only, or quick match too?              | Invite links only                  | M2                   |
| No help with aiming, on a phone as well?            | None anywhere                      | M1                   |
| Should the game have music?                         | No, only wind                      | M2                   |
| Is choosing three spells too much before match one? | The first three are chosen for you | M1                   |
