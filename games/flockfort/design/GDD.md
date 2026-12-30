# Flockfort

Online hide, build and rescue: a flock of sheep walls itself in, a pack of wolves breaks in.
An original game in the sheep-versus-wolves tag genre, with its own cast, map, pieces, interface and sound.

## Loop

1. **Head start (15 s).** The wolves pace their den and shop. The flock spreads out and builds.
2. **Hunt (4 min 45 s).** With the head start, a round is 5 minutes. One bite catches a sheep, but a bite takes 0.2 s to land: get out of reach, behind a tree or behind a wall first and it misses. The wolf hoists its catch, hurls it (0.65 s with full paws) and the sheep flies 1.15 s to the pen in the middle of the map, where it waits shorn.
3. **Rescue.** Any free sheep that touches a caught one frees it and earns acorns. A sheep must have been in the pen 0.3 s first.
4. **End.** The wolves win when no sheep is free. The flock wins when the clock runs out with one still free.
5. **Swap.** The next round moves the wolf seats on, so everyone hunts in turn.

Nine seats: six sheep, three wolves. Bots hold every seat without a person.

## The one rule everything hangs on

A sheep fits a gap one tile wide. A wolf needs two. Every fort is a grid of gaps, and every hunt is a choice between going round and biting through.

## Fort pieces

| Key | Piece   | Tiles | Acorns | Job                                     |
| --- | ------- | ----- | ------ | --------------------------------------- |
| 1   | Bale    | 2x2   | 1      | the everyday wall                       |
| 2   | Post    | 1x1   | 1      | plugs a one-tile gap                    |
| 3   | Barn    | 4x4   | 12     | blocks a lane in one go                 |
| 4   | Cobble  | 2x2   | 8      | slow to bite through                    |
| 5   | Hollow  | 2x2   | 4      | looks like a bale; sheep walk through   |
| 6   | Lantern | 1x1   | 7      | sees far, and sees cloaked wolves       |
| 7   | Clover  | 2x2   | 12     | grows acorns                            |
| 8   | Chime   | 2x2   | 15     | mends pieces near it and quickens sheep |
| 9   | Honey   | 2x2   | 14     | slings honey that slows wolves          |

E improves the nearest own piece (bale, timber, cobble). X takes the last one down.
Building on your own spot nudges you out the shortest way, and never gains ground over running.

## Skills

- Sheep: **Leap** (Space) over a wall, **Brace** (Q) halves bites on nearby pieces.
- Wolf: **Pounce** (Space) over a wall, **Howl** (Q) shows every sheep. The howl roots the wolf for 0.8 s, and there is none before the hunt starts.

## Wolf shop

Biting pieces and catching sheep pays acorns. Fangs, Frenzy and Paws last the round; Boulder, Cloak, Gallop, Pup and Watch (a stone that keeps an eye on a spot) act at once.

## Day and night

Dusk falls every 54 s for 27 s: sheep see less far and wolves bite a quarter harder.

## Fog and trees

A team sees only what its own bodies, lanterns and watch stones see. Trees and rocks block sight. Sheep slip between trees and wolves have to go round, or bite a tree down (90 health); it grows back after 30 s. Walls and trees also take a bite meant for a sheep behind them.

## Look

A hand-painted storybook meadow, in full in [`LOOK.md`](./LOOK.md); [`BAR.md`](./BAR.md) is what reviewers score it against. Everything drawn and heard is made in code: there are no model or picture files.

- **Cast.** One round body with a big face. A body faces the way it runs, even straight away from the viewer; it only turns to the camera when it stands. Free sheep are woolly with a scarf bow on the back, caught ones shorn. Each wolf has its own fur colour and jumper, each sheep its own scarf. Rings under the feet say whose side: white you, green friend, red foe.
- **Nothing hides the player.** Trees and front walls bow, and cards, names and words make way when someone stands behind them.
- **A hollow must look like a bale to a wolf.** Any change to hay goes to both.
- **The end.** The winners take a curtain call on the plaza.

## Controls

Desktop: WASD moves, the mouse aims, left click (or F) builds or bites, number keys pick, Escape pauses.
Phone: one thumb moves, a second finger tap builds or bites at that spot. A quick single tap does too.

## Balance

Bots against bots should split close to even: 104 flock wins in 192 rounds at the last tuning. Judge on 128 or more, since runs of 32 swing from 8 to 21. A still sheep must be caught early, and a fort of upgraded walls must beat running. The levers are `WOLF_SPEED`, `BITE_DAMAGE`, `HEAD_START` and the wall `hp` in `src/shared/constants.ts`; `node tools/match.mts 12` plays rounds without drawing.
