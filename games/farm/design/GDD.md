# Farm: game design document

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

- **Hook**: a farm of your own in a browser tab, with friends, and six lanterns in the valley that
  light up as you get to know it.
- **Feeling**: the player feels at home, because every morning something has grown, because three
  neighbours remember what they were given.
- **References**: _Stardew Valley_ for nearly all of it: the day, the seasons, the mine, the gifts.
  Different here: it opens with one tap, a friend walks in without a download, and a day takes seven
  minutes.
- **Player and place**: someone who wants to wind down, on a laptop, a phone or a controller, for
  fifteen minutes or an evening.
- **Pillars**: nothing is ever lost for good. Every day has a plan. The valley is worth walking.
- **Riskiest assumption**: that a newcomer gets from the first seed to the first sale, which needs four
  days, without leaving.
- Title: Farm. Slug: `farm.vibedgames.com`.

## Terms

| Term     | Meaning                                            |
| -------- | -------------------------------------------------- |
| Day      | 6 in the morning to 2 at night, about 7 minutes    |
| Season   | 28 days                                            |
| Energy   | What tools use, 100 in the morning                 |
| Lantern  | One of six stops on the trail; lit by an offering  |
| Offering | The item that a letter asks for                    |
| Request  | A letter from Willow, Finn or Hazel                |
| Journal  | The record of crops and fish found in their season |
| Stamp    | The seasonal task of a lantern, done               |
| Heart    | Friendship, 0 to 10                                |
| Gold     | Money, shown as g                                  |

## The loop

**Thirty seconds from the middle of a day.** Four in the afternoon, 38 energy. The cauliflower needs a
day more. Finn's letter asks for a bass, and the lake is a minute away; there, a trout would bring 55.
In the mine copper waits for Hazel, and it also costs energy. You take the rod, pass the mill, pet the
cow on the way, and fish until dusk. The bass comes on the third cast. Now: give it to Finn's lantern and
travel there for free from now on, or sell it?

**How a day ends.** In bed, or at 2 at night, when you faint and lose 8% of your gold; the next day then starts with 55 energy. Then the new
morning: what grew, what was sold. The game has no end and can't be lost.

**Skills:** `game-balance` → "Core loop construction", `onboarding` → "Failure & retry",
"Session shape"

## Controls and feel

| Action          | Keys            | Touch        | Gamepad    | What it does, with numbers                         | The feel it is after |
| --------------- | --------------- | ------------ | ---------- | -------------------------------------------------- | -------------------- |
| Move            | WASD, arrows    | Stick        | Left stick | 62 px/s, 104 running with Shift                    | Strolling            |
| Use, talk       | E, Space, click | Tap a square | A          | The tool in hand, on the square in front; 2 energy | Thunk                |
| Change tools    | 1 to 9, wheel   | Tap the bar  | LB, RB     | 12 places                                          | None                 |
| Bag, journal    | I               | Button       | Y          | 24 places, 99 in each                              | None                 |
| Map, walk there | V               | Button       | Select     | Shows the way, and walks it                        | Let it take me       |
| Requests        | Q               | Button       | X          | Letters, and what each wants                       | Post                 |
| Reel            | Hold Space      | Hold         | Hold A     | Keeps the bar on the fish                          | It pulls             |

The moment that has to feel best is the harvest: a pop, a hop into the bag, and a number. There is no
skill in it. In fishing there is: a level-5 pufferfish sells for 160, a sardine for 18.

**Skills:** `game-feel`, `gamepad`

## Rules and systems

### The day

Sleeping starts the next one. Energy comes back, watered crops grow by a day, and the rain waters for you.

### Energy

100, and 2 for a swing. Chopping all day is the lazy way, and wood sells for 4.

### Seasons

Four of 28 days. A crop grows only in its own, and dies with it. Carrots and kale grow in winter.

### Friends

A gift a day. Loved 25, liked 12, otherwise 5, disliked minus 8. At one heart each teaches a craft; at
four, seven and ten hearts come more.

### Lanterns

Each stop wants one offering, and the board names it before you give it. A lit stop is free to travel to.
All six light the whole map, and each then has one task a season.

### Skills

Five, up to level 10, and each grows by doing it.

**Skills:** `game-balance` → "Cost & power curves"

**Skills:** `game-balance` → "Cost & power curves"

## Content

| Crop        | Days | Seasons                | Seed, g | Sells for, g | How many |
| ----------- | ---- | ---------------------- | ------- | ------------ | -------- |
| Wheat       | 3    | Summer, fall           | 12      | 18           | 1 to 3   |
| Carrot      | 3    | Spring, fall, winter   | 18      | 30           | 1        |
| Parsnip     | 4    | Spring                 | 20      | 35           | 1        |
| Radish      | 4    | Summer                 | 24      | 45           | 1        |
| Beetroot    | 4    | Fall                   | 25      | 45           | 1        |
| Potato      | 5    | Spring                 | 30      | 50           | 1 or 2   |
| Sunflower   | 5    | Summer, fall           | 35      | 70           | 1        |
| Kale        | 5    | Spring, summer, winter | 40      | 80           | 1        |
| Cabbage     | 5    | Summer                 | 40      | 85           | 1        |
| Cauliflower | 6    | Spring                 | 50      | 110          | 1        |
| Pumpkin     | 7    | Fall                   | 60      | 160          | 1        |

| Animal  | Price, g | Gives   | Worth, g |
| ------- | -------- | ------- | -------- |
| Chicken | 120      | Egg     | 22       |
| Duck    | 180      | Egg     | 22       |
| Sheep   | 360      | Wool    | 120      |
| Cow     | 400      | Milk    | 55       |
| Pig     | 480      | Truffle | 180      |

| Fish       | How hard, 1 to 5 | Sells for, g | Seasons        |
| ---------- | ---------------- | ------------ | -------------- |
| Sardine    | 1                | 18           | All            |
| Carp       | 1                | 22           | All            |
| Bream      | 2                | 32           | Spring, summer |
| Bass       | 2                | 45           | Spring, fall   |
| Trout      | 3                | 55           | Summer         |
| Pike       | 3                | 70           | Fall, winter   |
| Salmon     | 3                | 85           | Fall           |
| Catfish    | 4                | 110          | Spring, fall   |
| Tuna       | 4                | 130          | Summer, winter |
| Pufferfish | 5                | 160          | Summer         |
| Legend     | 5                | 600          | All            |

| Found or made | Worth, g | Where                             |
| ------------- | -------- | --------------------------------- |
| Wood          | 4        | Trees                             |
| Stone         | 6        | Rocks, mine                       |
| Coal          | 16       | Mine                              |
| Copper        | 28       | Mine                              |
| Crystal       | 75       | Mine, and rarest                  |
| Red mushroom  | 45       | Woods                             |
| Blue mushroom | 70       | Woods                             |
| Loaf          | 28       | Bakery, from wheat; 18 energy     |
| Roast carrot  | 42       | Bakery, from a carrot; 25 energy  |
| Willow's cake | 95       | Bakery, carrot and egg; 55 energy |

| Skill    | Each level gives                   |
| -------- | ---------------------------------- |
| Farming  | 7% more chance of a double harvest |
| Mining   | 6% more ore                        |
| Fishing  | An easier reel                     |
| Foraging | 8% more                            |
| Combat   | 2 more damage and 6 more health    |

| Neighbour | Who, and where            | Loves                 | At 1 heart  | At 4, 7 and 10 hearts                         |
| --------- | ------------------------- | --------------------- | ----------- | --------------------------------------------- |
| Willow    | Gardener, Windmill Fields | What grows            | The cake    | More double harvests, farming XP, daily seeds |
| Finn      | Angler, Pine Lake         | Fish                  | Reeling     | Faster bites, fishing XP, a daily fish        |
| Hazel     | Miner, Copper Quarry      | Crystal, copper, coal | Prospecting | Easier mining, mining XP, daily copper        |

The mine is the one place with a fight. Each floor is 32 × 24 tiles.

| Enemy    | What it asks of the player | Health          | Damage          | Seen from |
| -------- | -------------------------- | --------------- | --------------- | --------- |
| Skeleton | Swing first, or walk round | 4 and 2 a floor | 8 and 1 a floor | 110 px    |

There are two, and about 1.3 more with each floor.

| Lantern         | Spring           | Summer                | Fall                     | Winter           |
| --------------- | ---------------- | --------------------- | ------------------------ | ---------------- |
| Porch           | Ship 100g        | Pet animals on 3 days | Gifts for all three      | Ship 250g        |
| Pine Lake       | Two fish         | A fish after 8 PM     | Three species            | A carp or pike   |
| Copper Quarry   | Four minerals    | Floor 3 and back      | Three skeletons and back | Floor 6 and back |
| Windmill Fields | One crop         | Wheat                 | A pumpkin                | Two winter crops |
| Shell Cove      | A sardine        | Three species         | A fish before 10 AM      | Three fish       |
| Memorial Garden | Visit after 6 PM | Three glowing pages   | Three maple pages        | Visit after 4 PM |

An offering pays 50g on top of what the item is worth.

**Skills:** `level-design` → "Exploration"

## Progression

| Part            | What is new                                              |
| --------------- | -------------------------------------------------------- |
| Day 1           | Hoe, seed, water; the valley and the letters             |
| Days 2 to 7     | First parsnips, first lanterns, first fish, first hearts |
| Spring          | Potatoes, cauliflower, animals, the mine                 |
| Each new season | New crops and fish, six new tasks                        |
| After a year    | The journal, the Legend, ten hearts                      |

- A first-time player meets something new in each of the first 28 days, which is over three hours.
- The save is in the browser: farm, bag, gold, skills, hearts, journal and lanterns.
- Nothing is sold for real money.

**Skills:** `game-balance` → "Feedback loops & prestige", "Reasons to come back"; `onboarding` →
"Difficulty curve"

## The first minute

1. The title offers the shared farm and Solo Farm. You wake on the porch on a sunny morning.
2. The step faces a bed. The hoe is in hand, with the words of one action.
3. Hoe, seed, can: three squares, three sounds. That is the first minute.
4. A letter lies there. Tending a crop lights the first lantern.
5. Rain on some morning shows that the can isn't always needed.

**Skills:** `onboarding`

## Story and characters

Three neighbours, two or three lines each, in plain warm words. There is no plot, and a garden for
remembering whose story is only hinted at.

## Look

- **Style**: Pixel art, soft and bright.
- **Place and hour**: a valley through the day and four seasons.
- **View**: from above, at a slant.
- **Palette**: green by spring, gold by fall, blue by winter; warm windows by night.
- **Readable at a glance**: what is ripe, what is dry, which square the tool will hit.
- **Never**: an effect that hides a crop.

**Skills:** `art-style`, `pixel-art-direction`, `vfx`

## Assets

None to make: characters, crops, tiles, animals and the interface are in `public/assets`. Anything new must
match their pixel size and palette.

## Sound

- **Music**: one quiet loop for the farm and one for the mine, made in code.

| Event                  | Sound                         | Priority |
| ---------------------- | ----------------------------- | -------- |
| Hoe, axe, pickaxe, can | A thunk each, by what it hits | 1        |
| Plant, harvest         | A tap; a pop                  | 1        |
| Coins                  | A jingle                      | 1        |
| Footsteps              | By ground                     | 3        |
| Morning                | One phrase                    | 2        |

**Skills:** `audio`

## Screens and HUD

Title → farm, with panels over it: bag, journal, map, letters, shop, bakery, and the fishing bar. In play:
day, time, weather and gold top right, energy, the tool bar at the bottom, one line of help.

The game starts muted, with a speaker on the title and in the pause menu and no mute key. Escape
pauses, and there is no pause button on screen during play
([library rules](../../README.md#conventions)).

**Skills:** `game-ui`

## Playing together

One to four on one farm. The land, clock and crops are shared and follow the host; the bag, gold, skills,
letters and lanterns are your own. Anyone can come and go. Solo Farm never connects.

**Skills:** `multiplayer` → "Quick match, lobbies, private rooms", "Bots that fill a lobby"

## Technical

- **Engine**: Phaser. Port 5191.
- **Devices**: a laptop and a phone (default).
- **Test states**: `active-play`, `?gallery=1`, `?online&room=` on the dev server.
- **Unusual**: a save that must survive every release.

**Skills:** `phaser`, `playtest` → "The diagnostics contract", `ship-ready`

## Scope

- **First release**: as above, live.
- **Later**: better tools from the forge _(change)_; a second house to build _(change)_.
- **Not in this game**: marriage, real money, a fight above ground, a clock that runs while you are away.

**Skills:** `finish-it` → "The cut list"

## Milestones

### M0: live today

- **Proof:** `pnpm --filter @repo/farm test`, and `test:online` with a party server running.

### M1: a stranger sells the first parsnip

- **Build:** nothing new. Test the live build, then repair what the newcomer stumbles on.
- **Skills:** `game-review`, `onboarding`, `game-ui`.
- **Proof:** a fresh agent plants within its first two minutes, lights two lanterns, and sells a parsnip
  on day 5 without help.
- **If it fails:** the first seeds are already half grown, so the first harvest comes on day 2.

### M2: gold has somewhere to go _(change)_

- **Build:** each tool gets two better versions at Hazel's forge, for copper, crystal and gold: a can that
  waters three squares, an axe that fells in one blow.
- **Skills:** `game-balance`, `pixel-art`.
- **Proof:** a scripted farmer who buys them earns more in a season than one who doesn't, and can't
  afford all of them before summer.

## Open questions

| Question                                        | Default today      | Gets expensive after |
| ----------------------------------------------- | ------------------ | -------------------- |
| Should days last longer?                        | About 7 minutes    | M2                   |
| One shared farm for strangers, or only friends? | Anyone, up to four | M2                   |
| What is late gold for?                          | Seeds and animals  | M2                   |
| A save that moves between devices?              | In one browser     | M2                   |
