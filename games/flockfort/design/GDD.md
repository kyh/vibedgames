# Flockfort: game design document

Online hide, build and rescue: a flock of sheep walls itself in, a pack of wolves breaks in.
An original game in the sheep-versus-wolves tag genre, with its own cast, map, pieces, interface and
sound.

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

What stood in this file before is carried into the sections below as it was.

## Pitch

- **Hook**: six sheep build a fort that only they fit through, and three wolves take it apart. Any
  friend can set a caught sheep free.
- **Feeling**: the player feels clever and hunted, because a gap one tile wide is a door for one side
  and a wall for the other, because going back for a friend is the bravest thing in the game.
- **References**: the sheep-versus-wolves tag maps of _Warcraft III_ for the sides and the building,
  _Dead by Daylight_ for the rescue under threat. Different here: rounds of five minutes, everyone
  plays both sides, and the best close call is shown again in slow motion at the end.
- **Player and place**: a group of friends, or one person and bots, on laptops and phones, for a few
  rounds.
- **Pillars**: one rule, and everything hangs on it: a sheep fits a one-tile gap, a wolf needs two.
  Being caught isn't the end. Nobody is ever beyond reach.
- **Riskiest assumption**: that a new sheep builds something useful in the 15 s before the wolves
  come.
- Title: Flockfort. Slug: `flockfort.vibedgames.com`.

## Terms

| Term       | Meaning                                            |
| ---------- | -------------------------------------------------- |
| Flock      | The six sheep                                      |
| Pack       | The three wolves                                   |
| Den        | Where the wolves start and shop                    |
| Pen        | The middle of the map, where caught sheep wait     |
| Piece      | Anything a sheep builds                            |
| Topper     | A piece that can sit on a wall and does more there |
| Acorns     | Money of both sides                                |
| Daze       | A wolf that can't act for a moment                 |
| Head start | The first 15 s, without wolves                     |
| Close call | A narrow escape that the host scores               |
| Enraged    | The wolves in the last 30 s                        |

## The loop

**Thirty seconds from the middle of a round.** Two friends are in the pen. You have 14 acorns and a small
fort of stone with one gap. A wolf bites at the far wall: two more bites. Spikes on that wall would hold
it, and cost 5. Or you slip out of the gap now, while it is busy, and run for the pen, where another wolf
may be waiting behind the trees. You put up the spikes, hear it yelp, leap the wall, and touch the first
friend. 16 acorns, and two of you run.

1. **Head start (15 s).** The wolves pace their den and shop. The flock spreads out and builds.
2. **Hunt (4 min 45 s).** With the head start, a round is 5 minutes. One bite catches a sheep, but a bite takes a quarter of a second to land: get out of reach, behind a tree or behind a wall first and it misses. The wolf hoists its catch, hurls it (0.65 s with full paws) and the sheep flies 1.15 s to the pen in the middle of the map, where it waits shorn.
3. **Rescue.** Any free sheep that touches a caught one frees it and earns acorns. A sheep must have been in the pen 0.3 s first. A friend is the only way out. Nothing stops a wolf from waiting at the pen. A sheep freed twice within 12 s pays nothing the second time and is safe for half a second only, so a flock can't stand in the pen freeing each other.
4. **Last one.** With one sheep free, the wolves smell where it is, on screen and on the map, until two are free again. No leaves, mist or oak hide it then. Bots showed why: rounds kept coming down to one or two hidden sheep nobody could find.
5. **Enraged.** For the last 30 s the wolves run 15% faster and bite 35% faster. A howl and a shout say so, and every wolf goes red-eyed and blows steam from its ears. The orange chevrons mean only Rally.
6. **Close calls.** The host scores every narrow escape (`src/sim/drama.ts`): a bite that misses by under 1.2 tiles, a friend freed with a wolf within 6 tiles, the last free sheep freeing someone, the last sheep holding out until the bell, and the catch that ends the round. A dodge is called out at most once in 5 s for each sheep. It counts once the sheep is still free 0.45 s later, and an escape is never replayed if the sheep is caught within the clip. Leaping, dodging again within 6 s, few sheep left and enraged wolves all raise the score. Each gets a gold ring, a chime and words where it happens. The whole table is told when one sheep is left standing.
7. **End.** The wolves win when no sheep is free. The flock wins when the clock runs out with one still free. The result is called at once, then the round's best close call plays again: about four seconds of it, close in, slowed to a quarter as the moment comes, with no fog (`src/replay/`). The camera keeps the wolf it was close to in the picture. Every screen records its own, so nothing extra is sent. A press skips it, and a screen that missed the moment goes straight to the bows. The next round starts 16 s after the end.
8. **Swap.** The next round moves the wolf seats on, so everyone hunts in turn.

Nine seats: six sheep, three wolves. Bots hold every seat without a person, and hunt for a wolf whose player has touched nothing for 15 s, until they do.

**Skills:** `game-balance` → "Core loop construction", `onboarding` → "Failure & retry",
"Session shape"

## Controls and feel

| Action          | Keys          | Touch                   | Gamepad    | What it does, with numbers                                                | The feel it is after  |
| --------------- | ------------- | ----------------------- | ---------- | ------------------------------------------------------------------------- | --------------------- |
| Run             | WASD, arrows  | Drag                    | Left stick | Sheep 6.75 tiles a second, wolf 6.9                                       | Nearly caught, always |
| Build, or bite  | Left click, F | Tap, or a second finger | A          | Build within 5 tiles; a bite lands after 0.25 s, 31 damage                | Thump; snap           |
| Pick, or shop   | 1 to 4        | Tap                     | None       | One of four pieces, or an upgrade                                         | None                  |
| Leap, or pounce | Space         | Button                  | B          | Sheep 3.6 tiles, again after 10.5 s; wolf 4.4, after 10 s                 | Over!                 |
| Q               | Q             | Button                  | X          | Sheep: brace, 4.5 s within 6 tiles, again after 21 s; wolf: first ability | None                  |
| Abilities       | E, C, R       | Buttons                 | Y, LB, LT  | Wolves only; Shift with the key gives it a level                          | None                  |
| Take back       | X             | Button                  | None       | The last thing built, for half its price                                  | Oops                  |

Desktop: the mouse aims, and clicking a wall again adds a layer or a topper. Phone: one thumb moves, and a
second finger taps to build or bite at that spot; a quick single tap does too. Escape pauses.

The moment that has to feel best is a bite that closes on nothing: the gold ring, the chime, and the sheep
already through the gap. A clean dodge misses the teeth by under 1.2 tiles.

**Skills:** `game-feel` with `references/movement-recipes.md` for the jump and the dash, `gamepad`

## Rules and systems

### The one rule everything hangs on

A sheep fits a gap one tile wide. A wolf needs two. Every fort is a grid of gaps, and every hunt is a choice between going round and biting through.

### Types

Everyone picks a sheep, a wolf and a colour for each before the first round, because sides swap. Sheep types differ only in what they build, wolf types only in what they cast. Shape says the type and colour says the player. The numbers live in `src/shared/breeds.ts` and `src/shared/constants.ts`.

### Stacking, walls and being caught

**Stacking.** A wall on a wall makes it a layer higher, up to three. One medium or expensive piece can sit on top of any wall, a friend's too, and does more there: spikes also throw wolves back, clover pays half as much again, hives and bellows reach further, a lantern sees over trees and up hills, a decoy bursts and dazes the whole pack. Keeps, burrows and ultimates stand alone.

**Walls cost 1 acorn, a hollow 3**, because a fort of doors only sheep can use is worth more. Pushing through one is slow (60% speed), and teeth reach a sheep that sits inside it. Your own sheep shows a shut eye while wolves can't see it.

**When a sheep is caught** its walls drop to half their strength, and it is told so. **X** takes back the last thing done, a topper, a layer or a piece, for half its price, rounded down.

### Levels and rests

Bites, broken walls, catches and time bring levels. Each level gives a point. An ability has three ranks, the ultimate two, from level 5 and 9. Points nobody spends go in by themselves.

No wolf can be dazed again until 1.6 s after the last daze ends, or thrown again within 4 s. Without those rests three Tinkers could keep a pack out all round.

### Skills everyone has

- Sheep: **Leap** (Space) over a wall, **Brace** (Q) halves bites on nearby pieces, **X** takes back the last thing built.
- Wolf: **Pounce** (Space) over a wall.

### Wolf shop

Biting pieces and catching sheep pays acorns. Fangs, Frenzy and Paws last the round. Watch is a stone that keeps an eye on a spot.

### Day and night

Each day lasts 54 s, then dusk falls for 27 s: sheep see less far and wolves bite a quarter harder.

### Fog and trees

A team sees only what its own bodies, lanterns and watch stones see. Trees and rocks block sight. Sheep slip between trees and wolves have to go round, or bite a tree down (90 health); it grows back after 30 s. A wall takes a bite meant for a sheep behind it. A tree makes it miss.

### Acorns

Sheep start with 24 and get 1.25 a second; wolves start with 14 and get 0.95. A catch pays a wolf 12 and a
rescue pays a sheep 16. Waiting in a fort for acorns is the lazy way, and the pack's levels and the night
end it.

### Balance

Bots against bots should split close to even. Judge on 64 or more, since runs of 32 swing from 8 to 21. Two tests matter, because bots rarely share a fort: rounds where all six sheep, or all three wolves, are one type; and how long three sheep of one type hold a fort against a pack that knows where they are (about 15 to 60 s; Trickster forts are for slipping away from, and hold about 7). Maps are tuned by how many trees they have. A still sheep must be caught early, and a fort of upgraded walls must beat running. The levers are `WOLF_SPEED`, `BITE_DAMAGE`, `HEAD_START` and the wall `hp` in `src/shared/constants.ts`; `node tools/match.mts 12` plays rounds without drawing.

**Skills:** `game-balance` → "Cost & power curves", `references/fair-fights.md`

## Content

### Sheep: four buildings each

Cheap, medium, expensive and one ultimate per sheep. The cheap one is always a wall.

| Sheep     | Wall (1)                         | Medium                                   | Expensive                                  | Ultimate                                              |
| --------- | -------------------------------- | ---------------------------------------- | ------------------------------------------ | ----------------------------------------------------- |
| Mason     | Stone: the toughest              | Spikes: daze a wolf that touches them    | Keep: a castle; sheep on its roof are safe | Bell tower: each toll mends the fort and dazes wolves |
| Gardener  | Hedge: grows back                | Clover: grows acorns                     | Hive: bees chase and slow wolf             | Great oak: mends what is near, hides sheep            |
| Tinker    | Crate: pays back when it breaks  | Lantern: sees far, spots cloaks          | Bellows: blow wolves back                  | Storm coil: zaps up to three, twice as long if slowed |
| Trickster | Hollow: sheep squeeze through it | Decoy: a straw sheep; dazes who bites it | Burrow: dig two, pop from one to the other | Mist pot: wolves outside its mist can't see in        |

Price in acorns, then health:

| Sheep     | Wall          | Medium         | Expensive      | Ultimate            |
| --------- | ------------- | -------------- | -------------- | ------------------- |
| Mason     | Stone: 1, 114 | Spikes: 5, 80  | Keep: 14, 950  | Bell tower: 34, 260 |
| Gardener  | Hedge: 1, 95  | Clover: 11, 40 | Hive: 13, 90   | Great oak: 36, 300  |
| Tinker    | Crate: 1, 98  | Lantern: 6, 50 | Bellows: 9, 90 | Storm coil: 30, 220 |
| Trickster | Hollow: 3, 72 | Decoy: 5, 20   | Burrow: 9, 110 | Mist pot: 36, 170   |

### Wolves: three abilities and an ultimate

| Wolf       | Q                             | E                                             | C                              | R, the ultimate                      | Combo                                                                   |
| ---------- | ----------------------------- | --------------------------------------------- | ------------------------------ | ------------------------------------ | ----------------------------------------------------------------------- |
| Brute      | Slam: cracks walls, slows     | Charge: runs straight through walls           | Rally: wolves near bite faster | Quake: boulders rain and crack walls | Cracked walls take twice as much, so a charge goes further              |
| Stalker    | Bola: slows and marks a sheep | Cloak: unseen; the bite out of it tears walls | Scent: shows and marks sheep   | Nightfall: sheep see less            | Near a marked sheep, pounces reach further and bites come twice as hard |
| Packmaster | Pup: hunts beside you         | Howl: shows sheep, drives pups wild           | Fetch: throws the pups         | Wild hunt: a litter, and a fast pack | Howl shows the sheep, then fetch throws wild pups at it                 |

Seconds until it can be used again, for each rank:

| Wolf       | Q                 | E                    | C                 | R                 |
| ---------- | ----------------- | -------------------- | ----------------- | ----------------- |
| Brute      | Slam: 10, 9, 8    | Charge: 13, 11.5, 10 | Rally: 22, 20, 18 | Quake: 70, 58     |
| Stalker    | Bola: 11, 9.5, 8  | Cloak: 18, 16, 14    | Scent: 18, 16, 14 | Nightfall: 75, 62 |
| Packmaster | Pup: 13, 11.5, 10 | Howl: 24, 21, 18     | Fetch: 11, 9.5, 8 | Wild hunt: 75, 62 |

| Ware   | Price | How often |
| ------ | ----- | --------- |
| Fangs  | 14    | 6 times   |
| Frenzy | 14    | 5 times   |
| Paws   | 18    | 4 times   |
| Watch  | 8     | Any       |

### Map

Every round is drawn afresh from its seed (`src/sim/lands.ts`): there is no list of maps. The seed rolls how much water, wood, hedge, boulder and hill there is, lays roads between the pen, the den and the corners, and names the place. The pen stays in the middle; the wolves' den takes one of four corners. Neither the corner nor the season is ever the last round's. Four seasons (spring, autumn, blossom, highland) repaint the lawn, leaves and minimap.

#### Rules every map must pass

`src/sim/rules.ts` checks each draw, mends small faults by moving a tree, and draws again if any rule is still broken. The tests hold 150 maps to them.

1. A road wide enough for a wolf runs from the den to the pen, and the den is clear.
2. A sheep can walk to every patch of grass. A wolf can get within a bite of every patch too: there is no perfect hiding hole.
3. Every map has hills, over 3% to 34% of it, and every hill has at least two open ramps set well apart, each reached without crossing the hill: there is no dead end on top.
4. At least 60% of the map is grass, and no open field is so wide that a sheep has nothing to hide behind within 9 tiles.
5. Shallows are only paint: anyone can wade and build there.

#### Hills

- Walk up by a ramp. A leap goes down off a cliff and never up one.
- Two kinds, never mixed on one hill, and every map has both: stone (cut cliffs, bare rock on top, stairs) and grass (earth cliffs, sunlit turf on top, dirt slopes with a mossy boulder each side). They play the same. Each level has its own ground, also on the small map: grass tops stand out from the season's lawn, the first level of stone is cool grey with moss, the second warm and bare.
- They follow the pattern of real-time strategy games: flat steps, a ground colour for each level on the field and on the minimap, an unbroken rim along every edge, and broad ramps that are the only way up. No road ends on a cliff.
- From below nobody sees onto a hill, except straight up an open ramp. From the top you see down, and over the trees at its foot.
- Bites do not cross a cliff. Nothing can be built on a ramp or over an edge.
- The far side of a hill is drawn banked down, so it hides nobody from the player.

#### Trees

Trunks and boulders block sight. The leaves where trees meet hide whoever stands under them from more than 3 tiles away. The mist on screen uses the same rule as the game.

**Skills:** `level-design` → "Waves & arenas", "Build procedure"

## Progression

| Part of a round | What is new                                                         |
| --------------- | ------------------------------------------------------------------- |
| First 15 s      | The flock alone: where, and the first walls                         |
| To 1:30         | The first bites and catches, abilities, the first dusk at 0:54      |
| To 4:30         | Toppers, keeps, ultimates; wolves reach level 5 and then 9; rescues |
| Last 30 s       | Enraged wolves, and the bell                                        |

- Rounds differ by map, season, den, types and side.
- A first-time player has played both sides after a few rounds, and met every type after about ten.
- Nothing is unlocked, and nothing but choices and settings is kept.

**Skills:** `game-balance` → "Feedback loops & prestige", "Reasons to come back"; `onboarding` →
"Difficulty curve"

## The first minute

One tip at a time, held long enough to read and never repeated (`src/ui/coach.ts`). The wolves' den is red on the minimap from the start, so a new sheep knows which way not to run. On phones a ring shows where to drag.

1. The title asks for a sheep, a wolf and two colours, all chosen already, and Play.
2. The round is on with bots in every other seat. 15 s without wolves: the first tip is about building.
3. Walls cost one acorn and 24 are there, so the first wall can't be a mistake.
4. The first bite at a wall shows what walls are for, and the gap shows itself as the way out.
5. Caught: the pen is where friends come from, and a tip says so.

**Skills:** `onboarding`

## Look

A hand-painted storybook meadow, in full in [`LOOK.md`](./LOOK.md); [`BAR.md`](./BAR.md) is what reviewers score it against. Everything drawn and heard is made in code: there are no model or picture files.

- **Style**: Hand-painted storybook.
- **View**: 3D from above, at a slant.
- **Palette**: by season. Rings say whose side: white you, green friend, red foe.

- **Cast.** One round body with a big face. A body faces the way it runs, even straight away from the viewer; it only turns to the camera when it stands. A body never stretches more than 14%, never trembles, and every hop starts and lands on the ground. Free sheep are woolly with a scarf bow on the back, caught ones shorn. Each wolf has its own fur colour and jumper, each sheep its own scarf. Rings under the feet say whose side: white you, green friend, red foe.
- **Nothing hides the player.** Trees and front walls bow, and cards, names and words make way when someone stands behind them.
- **A hollow must look like a bale to a wolf.** Any change to hay goes to both.
- **The end.** The winners take a curtain call on the plaza.

**Skills:** `art-style`, `art-direction`, `vfx`

## Assets

None to make: everything drawn and heard is code.

## Sound

- **Music**: one pasture tune, which thickens and quickens with danger.

| Event                    | Sound                      | Priority |
| ------------------------ | -------------------------- | -------- |
| Bite: hit, miss          | Crunch; snap in the air    | 1        |
| Caught, freed            | A bleat each, unlike       | 1        |
| Howl, enraged, last one  | A howl; a call             | 1        |
| Close call               | A chime with the gold ring | 1        |
| Build, topper, take back | Thump; click; pop          | 2        |
| Abilities                | One for each               | 2        |

**Skills:** `audio`

## Screens and HUD

Title → round → replay and bows → round. In play: sheep left and the clock on top, acorns and the four
pieces or abilities at the bottom, the minimap, the names of those in the pen, one tip at a time.

The game starts muted, with a speaker on the title and in the pause menu and no mute key. Escape
pauses, and there is no pause button on screen during play
([library rules](../../README.md#conventions)).

**Skills:** `game-ui`

## Playing together

Nine seats in one room, for anyone who comes; bots hold every other seat. A person takes over a bot's
seat, and a bot takes over whoever leaves; coming back in the same tab gives the seat back. Sides swap
each round. Offline it is the same with eight bots. More in the [README](../README.md#netcode).

**Skills:** `multiplayer` → "Quick match, lobbies, private rooms", "Bots that fill a lobby"

## Technical

- **Engine**: three.js. Port 5189.
- **Devices**: a laptop and a mid-range phone (default).
- **Test states**: `active-play` as a sheep, `wolf`, `?offline=1`.
- **Unusual**: a map made anew each round that has to be fair every time.

**Skills:** `threejs`, `playtest` → "The diagnostics contract", `ship-ready`

## Scope

- **First release**: as above, live.
- **Later**: a room for friends by link _(change)_; a board of the evening's best close calls _(change)_.
- **Not in this game**: unlocks, more than three wolves, forts that stay after the round.

**Skills:** `finish-it` → "The cut list"

## Milestones

### M0: live today

- **Proof:** `pnpm --filter @repo/flockfort test`.

### M1: a stranger builds a fort that holds

- **Build:** nothing new. Test the live build, then repair what the newcomer stumbles on.
- **Skills:** `game-review`, `onboarding`, `game-ui`.
- **Proof:** a fresh agent places three walls in its first 15 s, uses a gap to get away from a wolf, and
  frees a friend within two rounds. It can say why the wolf didn't fit.
- **If it fails:** the first round starts beside a half-built fort with one gap.

### M2: no type wins by itself

- **Build:** `node tools/match.mts 64` for each sheep and each wolf type alone, and a repair of the levers
  named under Balance.
- **Skills:** `game-balance`.
- **Proof:** over 64 rounds the flock wins 40 to 60%, and no single type gets outside 30 to 70%.

## Open questions

| Question                                       | Default today        | Gets expensive after |
| ---------------------------------------------- | -------------------- | -------------------- |
| Should sides swap every round?                 | Yes                  | M2                   |
| A room for friends by link?                    | No, one room for all | M2                   |
| Six against three for two or three people too? | Yes, with bots       | M2                   |
| A wolf may wait at the pen: leave it?          | Yes                  | M2                   |
