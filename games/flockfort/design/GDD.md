# Flockfort

Online hide, build and rescue: a flock of sheep walls itself in, a pack of wolves breaks in.
An original game in the sheep-versus-wolves tag genre, with its own cast, map, pieces, interface and sound.

## Loop

1. **Head start (15 s).** The wolves pace their den and shop. The flock spreads out and builds.
2. **Hunt (4 min 45 s).** With the head start, a round is 5 minutes. One bite catches a sheep, and it is hard to shake off: the teeth close after 0.14 s and reach 1.1 tiles further than where the bite began. A leap, a tree or a wall in between still saves a sheep. The wolf hoists its catch, hurls it (0.65 s with full paws) and the sheep flies 1.15 s to the pen in the middle of the map, where it waits shorn.
3. **Rescue.** Any free sheep that touches a caught one frees it and earns acorns. A sheep must have been in the pen 0.3 s first. A friend is the only way out. Nothing stops a wolf from waiting at the pen. A sheep freed twice within 12 s pays nothing the second time and is safe for half a second only, so a flock can't stand in the pen freeing each other.
4. **Last one.** With one sheep free, the wolves smell where it is, on screen and on the map, until two are free again. No bush, mist or oak hides it then. Bots showed why: rounds kept coming down to one or two hidden sheep nobody could find.
5. **Enraged.** For the last 30 s the wolves run 15% faster and bite 35% faster. A howl and a shout say so, and every wolf goes red-eyed and blows steam from its ears. The orange chevrons mean only Rally.
6. **Close calls.** The host scores every narrow escape (`src/sim/drama.ts`): a bite that misses by under 1.2 tiles, a friend freed with a wolf within 6 tiles, the last free sheep freeing someone, the last sheep holding out until the bell, and the catch that ends the round. A dodge is called out at most once in 5 s for each sheep. It counts once the sheep is still free 0.45 s later, and an escape is never replayed if the sheep is caught within the clip. Leaping, dodging again within 6 s, few sheep left and enraged wolves all raise the score. Each gets a gold ring, a chime and words where it happens. The whole table is told when one sheep is left standing.
7. **End.** The wolves win when no sheep is free. The flock wins when the clock runs out with one still free. The result is called at once, then the round's best close call plays again: about four seconds of it, close in, slowed to a quarter as the moment comes, with no fog (`src/replay/`). The camera keeps the wolf it was close to in the picture. Every screen records its own, so nothing extra is sent. A press skips it, and a screen that missed the moment goes straight to the bows. The next round starts 16 s after the end.
8. **Swap.** The next round moves the wolf seats on, so everyone hunts in turn.

**The first minute.** One tip at a time, held long enough to read and never repeated (`src/ui/coach.ts`). The wolves' den is red on the minimap from the start, so a new sheep knows which way not to run. On phones a ring shows where to drag.

Nine seats: six sheep, three wolves. Bots hold every seat without a person, and hunt for a wolf whose player has touched nothing for 15 s, until they do.

## The one rule everything hangs on

A sheep fits a gap one tile wide. A wolf needs two. Every fort is a grid of gaps, and every hunt is a choice between going round and biting through.

## Types

Everyone picks a sheep, a wolf and a colour for each before the first round, because sides swap. Sheep types differ only in what they build, wolf types only in what they cast. Shape says the type and colour says the player. The numbers live in `src/shared/breeds.ts` and `src/shared/constants.ts`.

### Sheep: four buildings each

Cheap, medium, expensive and an ultimate. The cheap one is always a wall. Nothing limits how much a sheep builds but acorns and ground.

**Bites.** A building breaks after one to four bites:

| Bites | Buildings                                                 |
| ----- | --------------------------------------------------------- |
| 1     | Crate, hedge, hollow, clover, decoy, lantern              |
| 2     | Stone, spikes, hive, bellows, burrow                      |
| 3     | Storm coil, mist pot                                      |
| 4     | Keep, bell tower, great oak, and stone stacked three high |

Each layer of a wall adds one bite. The bar over a hurt building has a notch for each.

| Sheep     | Wall (1)                         | Medium                                   | Expensive                                  | Ultimate                                              |
| --------- | -------------------------------- | ---------------------------------------- | ------------------------------------------ | ----------------------------------------------------- |
| Mason     | Stone: the toughest              | Spikes: daze a wolf that touches them    | Keep: a castle; sheep on its roof are safe | Bell tower: each toll mends the fort and dazes wolves |
| Gardener  | Hedge: grows back                | Clover: grows acorns                     | Hive: bees chase and slow wolf             | Great oak: mends what is near, hides sheep            |
| Tinker    | Crate: pays back when it breaks  | Lantern: sees far, spots cloaks          | Bellows: blow wolves back                  | Storm coil: zaps up to three, twice as long if slowed |
| Trickster | Hollow: sheep squeeze through it | Decoy: a straw sheep; dazes who bites it | Burrow: dig two or more, pop to the next   | Mist pot: wolves outside its mist can't see in        |

**Stacking.** A wall on a wall makes it a layer higher, up to three. One medium or expensive piece can sit on top of any wall, a friend's too, and does more there: spikes also throw wolves back, clover pays half as much again, hives and bellows reach further, a lantern sees over trees and up hills, a decoy bursts and dazes the whole pack. Keeps, burrows and ultimates stand alone.

**Walls cost 1 acorn, a hollow 3**, because a fort of doors only sheep can use is worth more. Pushing through one is slow (60% speed), and teeth reach a sheep that sits inside it. Your own sheep shows a shut eye while wolves can't see it.

**When a sheep is caught** its walls drop to half their strength, and it is told so. **X** takes back the last thing done, a topper, a layer or a piece, for half its price, rounded down.

### Wolves: three abilities and an ultimate

Bites, broken walls, catches and time bring levels. Each level gives a point. An ability has three ranks, the ultimate two, from level 5 and 9. Points nobody spends go in by themselves.

| Wolf       | Q                             | E                                             | C                              | R, the ultimate                      | Combo                                                                 |
| ---------- | ----------------------------- | --------------------------------------------- | ------------------------------ | ------------------------------------ | --------------------------------------------------------------------- |
| Brute      | Slam: cracks walls, slows     | Charge: runs straight through walls           | Rally: wolves near bite faster | Quake: boulders rain and crack walls | Cracked walls take twice as much, so a charge goes further            |
| Stalker    | Bola: slows and marks a sheep | Cloak: unseen; the bite out of it tears walls | Scent: shows and marks sheep   | Nightfall: sheep see less            | Near a marked sheep, pounces reach further and a bite counts as three |
| Packmaster | Pup: hunts beside you         | Howl: shows sheep, drives pups wild           | Fetch: throws the pups         | Wild hunt: a litter, and a fast pack | Howl shows the sheep, then fetch throws wild pups at it               |

No wolf can be dazed again until 1.6 s after the last daze ends, or thrown again within 4 s. Without those rests three Tinkers could keep a pack out all round.

## Skills everyone has

- Sheep: **Leap** (Space) over a wall, **Brace** (Q) halves bites on nearby pieces, **X** takes back the last thing built.
- Wolf: **Pounce** (Space) over a wall.

## Wolf shop

Biting pieces and catching sheep pays acorns. Fangs (bought once: each bite on a building counts as two), Frenzy and Paws last the round. Watch is a stone that keeps an eye on a spot.

## Day and night

Each day lasts 54 s, then dusk falls for 27 s: sheep see less far and wolves bite a quarter faster.

## Fog of war

It works as in real-time strategy games. A team sees only what its own bodies, lanterns and watch stones see: 10.5 tiles for a body by day, 7.5 for a sheep at night. Trees and rocks block sight, and so does higher ground.

- **In sight:** full colour, and live.
- **Seen before:** dim and drained of colour. Wolves see buildings there as they last saw them, even ones that have gone since. Sheep always see their own fort.
- **Never seen:** almost black, on screen and on the small map.

The fog on screen uses the same rule as the game (`src/sim/sight.ts`), so what looks hidden is hidden.

## Map

Every round is drawn afresh from its seed (`src/sim/lands.ts`): there is no list of maps. The seed rolls how much water, wood, hedge, boulder and hill there is, lays roads between the pen, the den and the corners, and names the place. The pen stays in the middle; the wolves' den takes one of four corners. Neither the corner nor the season is ever the last round's. Four seasons (spring, autumn, blossom, highland) repaint the lawn, leaves and minimap.

### Rules every map must pass

`src/sim/rules.ts` checks each draw, mends small faults by moving a tree, and draws again if any rule is still broken. The tests hold 150 maps to them.

1. A road wide enough for a wolf runs from the den to the pen, and the den is clear.
2. A sheep can walk to every patch of grass. A wolf can get within a bite of every patch too: there is no perfect hiding hole.
3. Every map has hills, over 3% to 34% of it, and every hill has at least two open ramps set well apart, each reached without crossing the hill: there is no dead end on top.
4. At least 60% of the map is grass, and no open field is so wide that a sheep has nothing to hide behind within 9 tiles.
5. Shallows are only paint: anyone can wade and build there.

### Hills

- Walk up by a ramp. A leap goes down off a cliff and never up one.
- Two kinds, never mixed on one hill, and every map has both: stone (cut cliffs, bare rock on top, stairs) and grass (earth cliffs, sunlit turf on top, dirt slopes with a mossy boulder each side). They play the same. Each level has its own ground, also on the small map: grass tops stand out from the season's lawn, the first level of stone is cool grey with moss, the second warm and bare.
- They follow the pattern of real-time strategy games: flat steps, a ground colour for each level on the field and on the minimap, an unbroken rim along every edge, and broad ramps that are the only way up. No road ends on a cliff.
- From below nobody sees onto a hill, except for 3 tiles straight up an open ramp. From the top you see down, and over the trees at its foot.
- Bites do not cross a cliff. Nothing can be built on a ramp or over an edge.
- The far side of a hill is drawn banked down, so it hides nobody from the player.

### Trees and bushes

Trees and boulders block sight and a bite. Sheep slip between trees; wolves go round, or bite a tree down (3 bites), and it grows back after 30 s.

Bushes (`src/sim/brush.ts`) are low: anyone walks through one, and sees past it. They hide whoever is inside from more than 3 tiles away, and look the same with someone in them. Building on a bush flattens it. They grow in thickets in the open and under the edges of woods, never on a road or a ramp, or by the pen or the den.

## Look

A hand-painted storybook meadow, in full in [`LOOK.md`](./LOOK.md); [`BAR.md`](./BAR.md) is what reviewers score it against. Everything drawn and heard is made in code: there are no model or picture files.

- **Cast.** One round body with a big face. A body faces the way it runs, even straight away from the viewer; it only turns to the camera when it stands. A body never stretches more than 14%, never trembles, and every hop starts and lands on the ground. Free sheep are woolly with a scarf bow on the back, caught ones shorn. Each wolf has its own fur colour and jumper, each sheep its own scarf. Rings under the feet say whose side: white you, green friend, red foe.
- **Nothing hides the player.** Behind a tree a body shows as an outline: white you, teal friend, red foe, and only a foe you can see. Bushes shrink round whoever is in them, front walls bow, and cards, names and words make way when someone stands behind them.
- **A hollow must look like a bale to a wolf.** Any change to hay goes to both.
- **The end.** The winners take a curtain call on the plaza.

## Controls

Desktop: WASD moves, the mouse aims, left click (or F) builds or bites, number keys pick, Escape pauses.
Phone: one thumb moves, a second finger tap builds or bites at that spot. A quick single tap does too.

## Balance

The one-to-four-bite rules are tuned by people playing, and bot wolves win most rounds under them. What follows is how bots were judged before. Bots against bots should split close to even. Judge on 64 or more, since runs of 32 swing from 8 to 21. Two tests matter, because bots rarely share a fort: rounds where all six sheep, or all three wolves, are one type; and how long three sheep of one type hold a fort against a pack that knows where they are (about 15 to 60 s; Trickster forts are for slipping away from, and hold about 7). Maps are tuned by how many trees they have. A still sheep must be caught early, and a fort of upgraded walls must beat running. The levers are `WOLF_SPEED`, `BITE_GAP`, `BITE_SLACK`, `HEAD_START`, `RAISE_COST` and the `hp` of each piece, in bites, in `src/shared/constants.ts`; `node tools/match.mts 12` plays rounds without drawing.
