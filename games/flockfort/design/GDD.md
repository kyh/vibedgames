# Flockfort

Online hide, build and rescue: a flock of sheep walls itself in, a pack of wolves breaks in.
An original game in the sheep-versus-wolves tag genre, with its own cast, map, pieces, interface and sound.

## Loop

1. **Head start (12 s).** The wolves are held in their den. The flock spreads out and builds.
2. **Hunt (4 min).** One bite catches a sheep. A caught sheep becomes a puff, drifting in the pen in the middle of the map.
3. **Rescue.** Any free sheep that touches a puff frees it and earns acorns.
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
| 4   | Cobble  | 2x2   | 9      | slow to bite through                    |
| 5   | Hollow  | 2x2   | 4      | looks like a bale; sheep walk through   |
| 6   | Lantern | 1x1   | 7      | sees far, and sees cloaked wolves       |
| 7   | Clover  | 2x2   | 12     | grows acorns                            |
| 8   | Chime   | 2x2   | 15     | mends pieces near it and quickens sheep |
| 9   | Honey   | 2x2   | 14     | slings honey that slows wolves          |

E improves the nearest own piece (bale, timber, cobble). X takes the last one down.
Building on your own spot nudges you out the way you face, which is how a cornered sheep slips a wall.

## Skills

- Sheep: **Leap** (Space) over a wall, **Brace** (Q) halves bites on nearby pieces.
- Wolf: **Pounce** (Space) over a wall, **Howl** (Q) shows every sheep.

## Wolf shop

Biting pieces and catching sheep pays acorns. Fangs, Frenzy and Paws last the round; Boulder, Cloak, Gallop, Pup and Watchstone act at once.

## Day and night

Dusk falls every 70 s for 35 s: sheep see less far and wolves bite harder.

## Look

Bright, chunky and rounded, like painted wooden toys on a picnic blanket. Everything is modelled in code.
Grass is mint, paths are biscuit, forts are apricot and cream, wolves are plum with a coloured cape. Teams must be told apart by silhouette alone.

## Controls

Desktop: WASD moves, the mouse aims, left click builds or bites, number keys pick.
Phone: one thumb moves, a second finger tap builds or bites at that spot.
