End every playtest by scoring the build. Play it first: a score you did not earn by playing is worth nothing. Score each part from 1 to 5, where 1 is broken, 2 is poor, 3 is ordinary, 4 holds up next to a polished indie game and 5 beats most of them.

- `start`: a new player understands the goal and is having fun within 30 seconds, with nobody to explain it
- `core`: the main mechanic is fair, has depth, and makes you want another go
- `feel`: input answers at once, and hits, jumps, pickups and deaths land with weight
- `look`: it matches visual.md in a quiet moment and at peak action, with no placeholder art
- `sound`: every action you take is heard, and nothing grates
- `stability`: no crash, softlock or stuck state, on desktop and on touch

`--blockers` counts the blocker and major issues still open, including ones from earlier playtests that you did not see fixed.

```sh
.vgzero/bin/vgz verdict --start 3 --core 4 --feel 2 --look 4 --sound 3 --stability 5 --blockers 1 --reason "One sentence: what holds it back most."
```

Your copy of the game is thrown away after your turn, so report what to change and change nothing yourself.

Zero lets a build go live only when every score is 4 or more and there are no blockers. Don't aim for a pass. Your job is to find what a harsh player would. In your report, list what to fix, worst first, each with how to reproduce it and what it should do instead.
