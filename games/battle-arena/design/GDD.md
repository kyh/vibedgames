# Battle Arena: game design document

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

- **Hook**: six champions fight over one throne: stand on it and you get rich, and everybody knows
  where you are.
- **Feeling**: the player feels greedy and exposed, because gold makes them stronger, because the
  best gold is in the one place all six can reach.
- **References**: _Dota 2_'s Overthrow for the throne, the coins and the deliveries; _League of
  Legends_ for a kit on four keys; _Scramble Knights_ for the clay mood. Different here: a jump and a
  dash on every champion, no minions to farm, and a match of eight minutes at most.
- **Player and place**: someone who likes MOBAs, at a laptop or on a phone, for one match.
- **Pillars**: the middle is always worth it. No mana, so the cooldown is the only cost of a spell.
  Cover that looks solid is solid.
- **Riskiest assumption**: that a newcomer with six abilities and a shop understands why to walk to
  the middle within the first minute.
- Title: Battle Arena. Slug: `battle-arena.vibedgames.com`.

## Terms

| Term     | Meaning                                                   |
| -------- | --------------------------------------------------------- |
| Throne   | The circle in the middle, 11 m across from centre to edge |
| Coin     | 300 gold thrown from the middle every 12 s                |
| Delivery | An item or gold that lands on one of four pads every 20 s |
| Camp     | Skeletons, or a golem, that guard gold                    |
| Bounty   | The extra gold on the player in the lead                  |
| Fountain | Your corner: heals, sells, and burns intruders            |
| Mobility | The dash every champion has, in its own form              |
| Leap     | The jump attack of each champion                          |

## The loop

**Thirty seconds from the middle of a match.** You have 11 kills and the leader has 15. A coin goes up
over the throne, and the crown shows the leader standing on it. You are at two thirds of your health
with your big ability ready in four seconds. The green pad to the east is about to get a delivery and
nobody is near. Take the item in peace, or wait behind the stone until the mage opens on the leader
and take the 650 bounty? You wait. Cinderfall lands, the leader dashes toward you, and you step out.

**How a match ends.** First to 20 kills, or the most after 8 minutes. Level means sudden death: one
more kill. Death costs 3 to 7 s. The result offers a rematch and another champion.

**Skills:** `game-balance` → "Core loop construction", `onboarding` → "Failure & retry",
"Session shape"

## Controls and feel

| Action      | Keys       | Touch             | Gamepad     | What it does, with numbers                   | The feel it is after |
| ----------- | ---------- | ----------------- | ----------- | -------------------------------------------- | -------------------- |
| Move        | WASD       | Left stick        | Left stick  | 5.9 to 6.5 m/s by champion                   | Weight in the turn   |
| Look        | Mouse      | Right stick       | Right stick | Turns the camera and the aim                 | None                 |
| Attack      | Left click | Right stick held  | RT          | Basic attack, 2.2 to 11 m by champion        | Steady rhythm        |
| Jump        | Space      | LEAP, with attack | A           | 0.88 s in the air; attack in it is the leap  | Up, pause, crash     |
| Mobility    | Shift      | DASH, HOP or LEAP | B           | A dash, roll or blink that a hit can't catch | Just got away        |
| Abilities   | 1 to 4     | Round buttons     | X Y LB RB   | Four spells on cooldowns                     | Each one readable    |
| Items       | 5 to 0     | Item buttons      | D-pad, LT   | Uses an item that has a button               | None                 |
| Shop        | B          | SHOP              | Select      | Opens at the fountain                        | A breath             |
| Scores, kit | Tab, H     | None              | R3, L3      | The table, and what the kit does             | None                 |

The camera stands 13.5 m behind and above the champion.

The moment that has to feel best is the leap landing on someone. An ability that hits also counts
where it lands: spells on the ground reach over cover, and shots stop at it.

**Skills:** `game-feel` with `references/movement-recipes.md` for the jump and the dash, `gamepad`

## Rules and systems

### Gold and experience

A champion starts with 600 gold and earns 2 a second. Standing on the throne adds 30% to gold and
experience. A kill is 150 gold, 25 more for each kill in the victim's streak (150 at most) and 6 for
each level, and 120 experience. An assist within 6 s is 55%. The leader's death pays 650 more.
Camping a fountain is the lazy way, and it earns 2 a second.

### Levels

Level 12 is the top. Each level costs 100 experience and 45 more for each level so far.

### Death

You return after 2.5 s and 0.55 s a level, at most 7. The fountain heals 18% a second within 5.5 m.
An enemy within 7 m of it loses 120 health a second.

### Cover

Trees, hedges, stones and cliffs stop shots. Ground spells go over them.

### Bots

They fill the six seats. Alone, a player who keeps dying meets bots that deal 7% less for each step of
mercy, three steps at most.

**Skills:** `game-balance` → "Cost & power curves", `references/fair-fights.md`; `3d-action` →
`references/enemies.md`

## Content

Abilities are listed in the order of keys 1 to 4, then the leap and the mobility.

| Champion               | Role, difficulty | Health | Damage | Range, m | Speed | Abilities                                                          | Leap           | Mobility    |
| ---------------------- | ---------------- | ------ | ------ | -------- | ----- | ------------------------------------------------------------------ | -------------- | ----------- |
| Garran the Bulwark     | Knight, 1        | 640    | 46     | 2.3      | 6.0   | Cleaving Blow, Seismic Slam, Iron Stance, Whirlwind                | Skyfall Cleave | Charge      |
| Sylva the Keen         | Ranger, 2        | 490    | 44     | 11       | 6.5   | Multishot, Hunter's Focus, Snare Trap, Rain of Arrows              | Tempest Volley | Roll        |
| V-yx the Emberhex      | Mage, 2          | 450    | 44     | 11       | 6.2   | Fireball, Frost Nova, Cinderfall, Meteor                           | Emberburst     | Blink       |
| Vesper the Veiled      | Rogue, 3         | 580    | 44     | 2.2      | 6.5   | Poison Lunge, Rupture, Smoke, Execute                              | Deathfall      | Shadowstep  |
| Aurelius the Dawnward  | Black knight, 1  | 720    | 64     | 2.6      | 5.9   | Executioner's Arc, Consecrating Smite, Iron Bastion, Oblivion Slam | Dawnbreaker    | Dread March |
| Grimelda the Bog Witch | Witch, 3         | 540    | 46     | 8.5      | 6.0   | Hex Bolt, Cauldron Brew, Bog Grasp, Grand Hex                      | Hexfall        | Broom Surge |

Every champion has 30% magic resistance. Each ability's numbers live in the champion's file in
`src/`, and the kit guide (H) shows them.

| Creature         | What it asks of the player | Health | Damage | Gold | Experience | Where                      |
| ---------------- | -------------------------- | ------ | ------ | ---- | ---------- | -------------------------- |
| Skeleton minion  | Fight several at once      | 200    | 24     | 35   | 32         | 6 camps                    |
| Skeleton warrior | Step out of its swing      | 340    | 34     | 55   | 50         | 6 camps                    |
| Skeleton mage    | Close in; it shoots 8 m    | 230    | 30     | 70   | 60         | 6 camps                    |
| Frost Golem      | Patience, or a friend      | 2400   | 95     | 500  | 350        | 2 glades, back after 120 s |

Six items can be held. Cheap ones give one number; dear ones a button or a style.

| Item             | Cost | Effect                                      |
| ---------------- | ---- | ------------------------------------------- |
| Sprinters        | 450  | +0.8 speed                                  |
| Vital Stone      | 550  | +260 health, +3 health a second             |
| Ringmail         | 650  | +6 armour                                   |
| Whetstone        | 700  | +18 damage                                  |
| Elixir Flask     | 700  | Button: heals 320, every 35 s               |
| Wardstone        | 800  | +20% magic resistance                       |
| Swift Quiver     | 900  | +0.30 attack speed, +8 damage               |
| Cleanse Talisman | 900  | Button: removes what holds you, every 24 s  |
| Arcane Tome      | 950  | +18% ability power, +150 health             |
| Phase Sandals    | 1100 | Button: 40% faster for 3 s, every 30 s      |
| Vampiric Edge    | 1300 | 15% life steal, +12 damage                  |
| Aegis Bulwark    | 1500 | Button: a shield of 350 for 4 s, every 45 s |
| Phaseband        | 1600 | Button: blink 9 m, every 14 s               |
| Arcane Orb       | 1700 | +30% ability power, +180 health             |
| Reaver's Edge    | 1700 | +38 damage                                  |

| Arena      | What it tests            | Contents                                                             | Landmark       | Length        |
| ---------- | ------------------------ | -------------------------------------------------------------------- | -------------- | ------------- |
| The forest | When to go to the middle | 62 m to each side: rivers, bridges, hills, 6 camps, 2 glades, 4 pads | The gold crown | 8 min at most |

**Skills:** `level-design` → "Waves & arenas", `game-balance` → "Reward scheduling & loot"

## Progression

| Part of a match | What is new                                                         |
| --------------- | ------------------------------------------------------------------- |
| 0 to 2 min      | First item from the starting gold, one camp, the first coin at 12 s |
| 2 to 4 min      | All four abilities, the first item with a button                    |
| 4 to 6 min      | Golems, and a leader with 650 on their head                         |
| 6 to 8 min      | Full kits; the last kills                                           |

- Two matches differ by the champion, the five others, and what is delivered.
- A first-time player has met everything but the other champions in one match, and those in six.
- Name, champion and your most kills in a match are kept in the browser. Nothing is unlocked.

**Skills:** `game-balance` → "Feedback loops & prestige", "Reasons to come back"; `onboarding` →
"Difficulty curve"

## The first minute

1. The lobby shows all six champions as figures; clicking one shows its kit. A match is one button
   away, online or against bots.
2. Hints come one at a time when they fit: moving, attacking, the shop with its 600 gold, then the
   throne when you are near it.
3. The first coin goes up at 12 s, in sight, with the crown above it.
4. A skeleton camp stands between every fountain and the middle, so the first fight is an easy one.
5. The first death plays out for 0.7 s, then says who did it.

**Skills:** `onboarding`

## Look

- **Style**: none of the nine in `art-style`; a clay toy diorama, held to
  [`art/LOOK.md`](../art/LOOK.md).
- **Place and hour**: a forest clearing under one low, warm sun.
- **View**: 3D, high behind the champion.
- **Palette**: six player colours, one a seat. Grey and blue creatures never borrow one. Red and
  orange rings are threats.
- **Readable at a glance**: your own champion, also behind a cliff; the crown; threat rings.
- **Never**: dark glass panels, see-through smoke, monospace type.

**Skills:** `art-style`, `art-direction`, `vfx`

## Assets

All made and in `public/models`: 20 character files, 11 of animation, 56 weapons, 31 kit pieces, 9
props, and 6 portraits. Nothing new to make for M1. Ask before spending.

## Sound

- **Music**: 96 beats a minute in four layers of intensity, which fights bring in. It resolves one
  way on a win and another on a loss.
- **Place**: forest ambience.

| Event                    | Sound                    | Priority |
| ------------------------ | ------------------------ | -------- |
| Your hit, your kill      | Hit by weapon; a confirm | 1        |
| Low health               | Heartbeat                | 1        |
| Ability ready            | A chime                  | 2        |
| Leader slain, level up   | Stingers                 | 2        |
| Delivery, coin           | A horn, a ring           | 2        |
| Shop: open, buy, refused | Small sounds             | 4        |

**Skills:** `audio`

## Screens and HUD

Lobby → match → end screen → rematch or lobby. In play: the champion's health, level, abilities and
items at the bottom, kills and time at the top, the minimap, and the scoreboard on demand. The sticks
and round buttons take the bottom corners on a phone.

The game starts muted, with a speaker on the title and in the pause menu and no mute key. Escape
pauses, and there is no pause button on screen during play
([library rules](../../README.md#conventions)).

**Skills:** `game-ui`

## Playing together

Six seats, everyone for themselves. People play in one public room, or in a room with a code. Bots
fill the rest and take over a leaver. Without a server the match goes on against bots after 8 s.

**Skills:** `multiplayer` → "Quick match, lobbies, private rooms", "Bots that fill a lobby"

## Technical

- **Engine**: three.js. Port 5194.
- **Devices**: a laptop and a mid-range phone in landscape, without bloom (default).
- **Test state**: `active-play`, with `?champ=`.
- **Unusual**: the map has its own editor at `?editor=1`.

**Skills:** `threejs`, `playtest` → "The diagnostics contract", `ship-ready`

## Scope

- **First release**: as above, live.
- **Later**: teams of two _(change)_; a first match that hides the shop until the first coin
  _(change)_.
- **Not in this game**: lanes, towers, mana, item recipes, ranked play.

**Skills:** `finish-it` → "The cut list"

## Milestones

### M0: live today

- **Proof:** `pnpm --filter @repo/battle-arena test`, and `test:online` with a party server running.

### M1: a stranger goes to the throne on purpose

- **Build:** nothing new. Test the live build, then repair what the newcomer stumbles on.
- **Skills:** `game-review`, `onboarding`, `game-balance`.
- **Proof:** a fresh agent says within 30 seconds of play that the goal is kills, and within two
  minutes why the middle pays. It buys an item before its second life ends.
- **If it fails:** the first match starts with one item owned and a path of light to the throne.

### M2: no champion wins by being itself

- **Build:** a run of bot matches with every champion in every seat, kept in `tools/`.
- **Skills:** `game-balance`.
- **Proof:** over 60 matches each champion wins between 10% and 25%. A scripted player that farms
  camps alone finishes in the lower half.

## Open questions

| Question                                                       | Default today                                  | Gets expensive after            |
| -------------------------------------------------------------- | ---------------------------------------------- | ------------------------------- |
| Six alone, or teams?                                           | Six alone                                      | M2                              |
| How does this differ from Ancients of Eldermoor for a visitor? | One throne for six against lanes for two teams | Before either gets more content |
| Is a shop needed in an eight-minute match?                     | Yes, 15 items                                  | M2                              |
| Should more than a best score be kept?                         | No                                             | M2                              |
