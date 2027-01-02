# QA notes

How this game is checked, and what the checks cannot tell. Numbers from a run belong in the pull request, not here.

## Automated

`pnpm test` runs in Node, without a browser:

- **Rules** (`sim.test.ts`, `armed.test.ts`, `arena.test.ts`): every ability of every fighter, aim and range, cover, heavy blows and escapes, burn, chill and shock, draws, upgrades, whole matches of bots, prediction for guests and validation of what comes over the network.
- **Motion** (`motion.test.ts`, `shoulders.test.ts`): described in the [motion notes](MOTION.md#check-it).
- **Picture** (`presentation.test.ts`, `pacing.test.ts`): what is shown between two steps of the simulation, and when quality drops and returns.

## In a browser

The [README](../README.md#build-and-check) lists the scripts. Run `check.mts` and `results-check.mts` before every release, `relay`, `handoff` and `migration` after any change to `main.ts`, `wire.ts`, `prediction.ts` or `presentation.ts`, and `lighting-check.mts` after any change to what is drawn.

## Budgets

With eight fighters in a fight, 95 frames in 100 stay under these:

|                                         | Desktop   | Touch   |
| --------------------------------------- | --------- | ------- |
| Draw calls                              | 300       | 120     |
| Triangles                               | 1,500,000 | 300,000 |
| Shaders compiled after the match starts | 0         | 0       |

Triangles count the shadow pass and the mirror too. If touch goes over, look at the effects first. Ruins and fighters already thin out with distance, and a slab that casts a shadow counts twice.

Memory is flat after the first half minute of a match.

## By hand

- Every key at once, pause, blur, rotate and resize with a spell in hand, and quitting in the middle of a cast: no error, nothing stuck.
- Two thumbs on a real phone: walk with one, arm and cast with the other, then open the pause menu with the first still down.
- Two machines on different networks: a whole match, the results on both, a rematch, and the host closing the tab in mid-cast.
- Ears: your own action is the loudest, and nothing hurts.

## What the scripts cannot tell

Cloud computers draw in software. Their frame times say nothing about a real GPU, and a hitch from a shader only shows on one. Real phones, controllers, loudspeakers and home networks need a person.
