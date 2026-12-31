# Flockfort

Online hide, build and rescue: a flock of sheep walls itself in, a pack of wolves breaks in.
An original game in the sheep-versus-wolves tag genre, with its own cast, map, pieces, interface and sound.

## Loop

1. **Head start (15 s).** The wolves pace their den and shop. The flock spreads out and builds.
2. **Hunt (4 min 45 s).** With the head start, a round is 5 minutes. One bite catches a sheep, but a bite takes 0.2 s to land: get out of reach, behind a tree or behind a wall first and it misses. The wolf hoists its catch, hurls it (0.65 s with full paws) and the sheep flies 1.15 s to the pen in the middle of the map, where it waits shorn.
3. **Rescue.** Any free sheep that touches a caught one frees it and earns acorns. A sheep must have been in the pen 0.3 s first. A friend is the only way out. The pack can't sit by the pen: while a sheep is held, a ring round it (9.5 tiles) fills for as long as a wolf is inside, 8 s in all, or at a third of that pace while one waits within 14 tiles. It drains slowly once they leave; pups don't count. When it is full a hedge springs up on the ring, throws the wolves out (never into a closed fort) and keeps the whole pack out for 10 s: no charge gets through and no bite reaches a sheep inside. The hedge sinks and the line on the ground runs down as the time goes, and both teams are told, so that is the flock's opening. Without that rule one wolf in the pen won every bot round. A sheep freed twice within 12 s pays nothing the second time and is safe for half a second only, so a flock can't stand in the pen freeing each other.
4. **Last ones.** With two or fewer sheep free, the wolves smell where they are, on screen and on the map, until three are free again. No leaves, mist or oak hide them then. Bots showed why: rounds kept coming down to one or two hidden sheep nobody could find.
5. **Enraged.** For the last 30 s the wolves run 15% faster and bite 35% faster. A howl and a shout say so, and every wolf wears the roused badge.
6. **Close calls.** The host scores every narrow escape (`src/sim/drama.ts`): a bite that misses by under 1.6 tiles, a friend freed with a wolf within 5 tiles, the last free sheep freeing someone, the last sheep holding out until the bell, and the catch that ends the round. Leaping, dodging again within 6 s, few sheep left and enraged wolves all raise the score. Each gets a gold ring, a chime and words where it happens. The whole table is told when one sheep is left standing.
7. **End.** The wolves win when no sheep is free. The flock wins when the clock runs out with one still free. Then the round's best close call plays again: about four seconds of it, close in, slowed to a quarter as the moment comes, with no fog (`src/replay/`). Every screen records its own, so nothing extra is sent. A press skips it, and a screen that missed the moment goes straight to the bows. The next round starts 16 s after the end.
8. **Swap.** The next round moves the wolf seats on, so everyone hunts in turn.

**The first minute.** One tip at a time, held long enough to read and never repeated (`src/ui/coach.ts`). The wolves' den is red on the minimap from the start, so a new sheep knows which way not to run. On phones a ring shows where to drag.

Nine seats: six sheep, three wolves. Bots hold every seat without a person, and hunt for a wolf whose player has touched nothing for 15 s, until they do.

## The one rule everything hangs on

A sheep fits a gap one tile wide. A wolf needs two. Every fort is a grid of gaps, and every hunt is a choice between going round and biting through.

## Types

Everyone picks a sheep, a wolf and a colour for each before the first round, because sides swap. Sheep types differ only in what they build, wolf types only in what they cast. Shape says the type and colour says the player. The numbers live in `src/shared/breeds.ts` and `src/shared/constants.ts`.

### Sheep: four buildings each

Cheap, medium, expensive and one ultimate per sheep. The cheap one is always a wall.

| Sheep     | Wall (1)                         | Medium                                   | Expensive                                  | Ultimate                                              |
| --------- | -------------------------------- | ---------------------------------------- | ------------------------------------------ | ----------------------------------------------------- |
| Mason     | Stone: the toughest              | Spikes: daze a wolf that touches them    | Keep: a castle; sheep on its roof are safe | Bell tower: each toll mends the fort and dazes wolves |
| Gardener  | Hedge: grows back                | Clover: grows acorns                     | Hive: bees chase and slow wolf             | Great oak: mends what is near, hides sheep            |
| Tinker    | Crate: pays back when it breaks  | Lantern: sees far, spots cloaks          | Bellows: blow wolves back                  | Storm coil: zaps up to three, twice as long if slowed |
| Trickster | Hollow: sheep squeeze through it | Decoy: a straw sheep; dazes who bites it | Burrow: dig two, pop from one to the other | Mist pot: wolves outside its mist can't see in        |

**Stacking.** A wall on a wall makes it a layer higher, up to three. One medium or expensive piece can sit on top of any wall, a friend's too, and does more there: spikes also throw wolves back, clover pays half as much again, hives and bellows reach further, a lantern sees over trees and up hills, a decoy bursts and dazes the whole pack. Keeps, burrows and ultimates stand alone.

**Walls cost 1 acorn, a hollow 3**, because a fort of doors only sheep can use is worth more. Pushing through one is slow (60% speed), and teeth reach a sheep that sits inside it. Your own sheep shows a shut eye while wolves can't see it.

**When a sheep is caught** its walls drop to half their strength, and it is told so. **X** takes back the last thing done, a topper, a layer or a piece, for half its price, rounded down.

### Wolves: three abilities and an ultimate

Bites, broken walls, catches and time bring levels. Each level gives a point. An ability has three ranks, the ultimate two, from level 5 and 9. Points nobody spends go in by themselves.

| Wolf       | Q                             | E                                             | C                              | R, the ultimate                      | Combo                                                                   |
| ---------- | ----------------------------- | --------------------------------------------- | ------------------------------ | ------------------------------------ | ----------------------------------------------------------------------- |
| Brute      | Slam: cracks walls, slows     | Charge: runs straight through walls           | Rally: wolves near bite faster | Quake: boulders rain and crack walls | Cracked walls take twice as much, so a charge goes further              |
| Stalker    | Bola: slows and marks a sheep | Cloak: unseen; the bite out of it tears walls | Scent: shows and marks sheep   | Nightfall: sheep see less            | Near a marked sheep, pounces reach further and bites come twice as hard |
| Packmaster | Pup: hunts beside you         | Howl: shows sheep, drives pups wild           | Fetch: throws the pups         | Wild hunt: a litter, and a fast pack | Howl shows the sheep, then fetch throws wild pups at it                 |

No wolf can be dazed again until 1.6 s after the last daze ends, or thrown again within 4 s. Without those rests three Tinkers could keep a pack out all round.

## Skills everyone has

- Sheep: **Leap** (Space) over a wall, **Brace** (Q) halves bites on nearby pieces, **X** takes back the last thing built.
- Wolf: **Pounce** (Space) over a wall.

## Wolf shop

Biting pieces and catching sheep pays acorns. Fangs, Frenzy and Paws last the round. Watch is a stone that keeps an eye on a spot.

## Day and night

Each day lasts 54 s, then dusk falls for 27 s: sheep see less far and wolves bite a quarter harder.

## Fog and trees

A team sees only what its own bodies, lanterns and watch stones see. Trees and rocks block sight. Sheep slip between trees and wolves have to go round, or bite a tree down (90 health); it grows back after 30 s. A wall takes a bite meant for a sheep behind it. A tree makes it miss.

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
- From below nobody sees onto a hill, except straight up an open ramp. From the top you see down, and over the trees at its foot.
- Bites do not cross a cliff. Nothing can be built on a ramp or over an edge.
- The far side of a hill is drawn banked down, so it hides nobody from the player.

### Trees

Trunks and boulders block sight. The leaves where trees meet hide whoever stands under them from more than 3 tiles away. The mist on screen uses the same rule as the game.

## Look

A hand-painted storybook meadow, in full in [`LOOK.md`](./LOOK.md); [`BAR.md`](./BAR.md) is what reviewers score it against. Everything drawn and heard is made in code: there are no model or picture files.

- **Cast.** One round body with a big face. A body faces the way it runs, even straight away from the viewer; it only turns to the camera when it stands. A body never stretches more than 14%, never trembles, and every hop starts and lands on the ground. Free sheep are woolly with a scarf bow on the back, caught ones shorn. Each wolf has its own fur colour and jumper, each sheep its own scarf. Rings under the feet say whose side: white you, green friend, red foe.
- **Nothing hides the player.** Trees and front walls bow, and cards, names and words make way when someone stands behind them.
- **A hollow must look like a bale to a wolf.** Any change to hay goes to both.
- **The end.** The winners take a curtain call on the plaza.

## Controls

Desktop: WASD moves, the mouse aims, left click (or F) builds or bites, number keys pick, Escape pauses.
Phone: one thumb moves, a second finger tap builds or bites at that spot. A quick single tap does too.

## Balance

Bots against bots should split close to even. Judge on 64 or more, since runs of 32 swing from 8 to 21. Two tests matter, because bots rarely share a fort: rounds where all six sheep, or all three wolves, are one type; and how long three sheep of one type hold a fort against a pack that knows where they are (about 15 to 60 s; Trickster forts are for slipping away from, and hold about 7). Maps are tuned by how many trees they have. A still sheep must be caught early, and a fort of upgraded walls must beat running. The levers are `WOLF_SPEED`, `BITE_DAMAGE`, `HEAD_START` and the wall `hp` in `src/shared/constants.ts`; `node tools/match.mts 12` plays rounds without drawing.
