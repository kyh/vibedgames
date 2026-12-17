# Bonk Derby

A car battle on a table top, in low-poly pixel art, on real rigid-body physics. Pick one of six toy cars, each with its own attack, and knock the others off one of six big boards full of holes, ramps and rails. Every blow adds damage, and a damaged car flies further. Power cubes hand out one of twelve specials, one at a time. The board fights too (a sweeper arm, pistons, pop bumpers), and for the last stretch of a round its rim drops away. Free-for-all, two minute rounds, respawns. Online through `@vibedgames/multiplayer`, with bots that fill the board and step out as players join. Deployed at `bonk-derby.vibedgames.com`.

## Develop

```bash
pnpm dev:bonk-derby                        # http://localhost:5197
pnpm --filter @repo/bonk-derby test        # headless: boards, driving, ramps and rails, every attack and special, juggles and rebounds, falls, hazards, cubes, bot rounds, balance, wire format, the replay tape
pnpm --filter @repo/bonk-derby typecheck
pnpm --filter @repo/bonk-derby build
node tools/balance.mts 48                      # in the game folder: bot rounds, a line of numbers per car
```

## Routes

| URL           | What                                               |
| ------------- | -------------------------------------------------- |
| `/`           | the game                                           |
| `/?offline=1` | never dial the party server: solo against bots     |
| `/?test=1`    | playtest manifest + hooks (always offline)         |
| `/?sun=0`     | no shadow pass, for software renderers             |
| `/?room=<id>` | dev only: join that room instead of the shared one |
| `/?play`      | dev only: skip the title and drive at once         |

Test states (`__GAME_TEST_HOOKS__.setState`): `title`, `garage`, `paint` and `controls` (the title's screens), `active-play` (the count before a round), `cubes` (the first cubes are down), `shrink` (just before the rim starts to blink), `finale` (six seconds left), `results`, `special-<name>` (puts that special in your slot), `hurt` (87 % damage on your car), `bonk` (a blow's effects on your car), `replay` (a bot knocks your car off the board, so the replay runs) and `next-map` (the host starts a round on the next board). `sun` and `sun-off` switch the shadow pass.

## Controls

| Input                                        | Action                          |
| -------------------------------------------- | ------------------------------- |
| W S / up down (pad stick, touch drag)        | the pedal: go, and back up      |
| A D / left right (pad stick, touch drag)     | the wheel                       |
| Space / J / X (pad A / X / RT, big button)   | your car's attack               |
| E / L / C (pad Y / LB, item button)          | use the special you are holding |
| Shift / K / Z (pad B / RB / LT, ring button) | boost, while held               |
| 🔊 button (title screen, pause)              | mute                            |
| Escape (touch: the page's Pause)             | pause                           |

The camera sits behind your car and turns with it, so the stick is the car's: up the screen is ahead, across is the wheel, and pulling back backs the car up. Braking with the wheel turned at speed breaks the back end loose into a slide. The title is a menu (PLAY, GARAGE, CONTROLS, SOUND) beside the car you have picked on its turntable. Arrows or the stick walk the menu and left and right swap the car; Enter, Space or pad A selects, Escape goes back. GARAGE has two tabs, CAR (six cars with their attack, stats and a line on each) and PAINT (eight colours); CONTROLS lists the keys or the touch buttons. CHANGE CAR on the results sheet opens the garage.

## How it plays

- **Six cars.** Picked on the title with one of eight colours, and kept between visits. Stats and attacks are a table in `src/sim/kinds.ts`.

  | Car     | Attack   | What it does                                                              | Drives               |
  | ------- | -------- | ------------------------------------------------------------------------- | -------------------- |
  | Bumper  | Punch    | a spring bumper straight ahead; kicks back, lunges out of a boost         | even                 |
  | Dart    | Dash     | throws itself three car lengths into whoever is in the way                | fastest, light       |
  | Brick   | Slam     | hops and comes down: everyone round it flies outwards, near ones furthest | slowest, heaviest    |
  | Popper  | Pop shot | fires a puck seven car lengths down the board; quickest to reload         | light                |
  | Scoop   | Flip     | lobs the car in front up and ahead, over rails, toys and other cars       | heavy                |
  | Twister | Whirl    | spins and bats away everything close, out and round                       | best steering, light |

- **Physics.** Every car is a rigid body on four sprung wheels in a Rapier world (`src/sim/vehicle.ts`, `src/sim/physics.ts`): it pulls away, corners on a radius that widens with speed, brakes, slides, takes ramps, lands, rolls over and rights itself. A blow is an impulse and a spin, not an animation, so a thrown car tumbles and bounces off whatever it meets. Cars push and stack; rails stop them; the sweeper arm is a solid thing.
- **Six boards.** Pinball (side pits with ramps over them, the sweeper in the middle), Crossroads (a round plaza ringed by rails with a drain in the middle guarded by pop bumpers, four railed roads off it, and a piston that sweeps each long road into its pit), Ring Road (a track round an island, crossed by two slots and guarded by two sweepers), Hole Punch (a sheet punched full of pits, a binder row down each long edge, bumpers and short rails between the pits, two ramps over them and a cube behind each end pit in a piston's lane), Twin Decks (two decks joined by three bridges, pistons across the outer two) and Clockwork (a small clock face: two hands on one pivot turning opposite ways, a cube on every hour, railed pits at three and nine). A round is played on the next one in turn, the same for everyone in the room.
- **Damage.** Every blow adds to a car's damage, shown as a percentage over every car, and a car flies 1.6 % further per point: twice as far by 63 %. A heavy car is thrown less. A fall wipes it. The first blow you take says so on screen.
- **The start.** Every car starts at the head of a lane that stays clear of holes and toys for as long as it takes to find the pedal, and no bot swings at a person in the first six seconds.
- **Reload.** Attacks come back fast: about a second for the light cars, two for the Brick and the Twister. One that touches nobody takes a little longer than one that lands. The attack button is swept round like a clock hand as it comes back, and the light on the car shows it.
- **Stun.** A hit takes the wheel away for 0.7 s at most, less than the quickest reload (0.9 s), so nobody is hit twice by the same car without a moment to drive, dodge or hit back. A thrown car flips once in the air and comes down on its wheels; one that ends up on its side or its roof rights itself at once, and one that comes down on another car slides off it, so nobody is carried about on a roof.
- **Juggles.** Nothing stops a second blow landing on a car that is still in the air: timing does. Every blow on a car that has not had its wheels down for a second since the one before is one more link of a juggle, and each link stuns for three quarters of the one before and lifts three quarters as high (down to what three links leave), so a car that is being chained is driving again sooner each time. Two cars on one, a bump then a hit, or a special then a hit all chain; one car's attack alone does not come back in time.
- **Rebounds.** Throw a car into a rail, a ramp, a bumper, the sweeper or a piston with your attack and it comes off as a rebound: your attack is back after a beat, for another hit while the car is still stunned. It counts from the blow itself, so a car pinned against a rail when it is hit pays too, and it has 0.9 s from the blow to get there. There is no cap on the chain, but the beat doubles each link (0.1 s, 0.2, 0.4, 0.8), so against a rail three or four hits come quickly and then the chain runs out. A special's throw, a car bouncing off another car or off the floor, a car bumped by another since the blow, and a car already below the board pay nothing.
- **Knock-offs.** Over the edge or into a hole is a fall. Whoever hit the car in the last three and a half seconds scores a point and gets half a boost meter back. A car that falls on its own loses a point (never below zero).
- **Clash.** Two punches that meet nose to nose cancel: both cars bounce back and nobody is thrown.
- **Boost.** A second of 1.5 times speed, five seconds to refill.
- **Ramming.** Only a boosted car rams: it shoves what it drives into and takes the credit. Without boost, cars just push, and a car pushed over the edge is the pusher's point.
- **Replay.** Your own fall is played back before you drop in: the second before the blow, the blow at a third of the speed, and the flight off the edge, from a closer camera, with who did it named under it. Attack or special (or SKIP) cuts it short. The round runs on underneath, and your car waits for the replay to end.
- **Back in.** A fallen car drops back onto the middle of the board after a second, on the drop point furthest from everyone, untouchable for 1.5 s, and shoves aside whatever it lands on. Attacking, using a special or driving into a car ends that early.
- **Hazards.** The sweeper turns in the middle and bats what it touches along its swing. Pistons blink their lane for 0.9 s, then fire across it. Pop bumpers kick cars straight back out. A hazard's hit keeps the credit of whoever knocked the car into it.
- **Power cubes.** Sixteen or so pads a board, each with a cube every 11 s under a beam that shows where it lands. Drive over one to take it. A car holds one special at a time and cannot pick up another until it has used it. What a cube holds is dealt when it is taken, and the cars at the back of the field are dealt more of the hard hitters. Picking one up names it and says in a line what it does. A press of the button a moment before the car can use it still counts.
  - _Rocket_: fast and straight, bursts on the first car and splashes those beside it.
  - _Seeker_: slower, turns after the car it was let go at.
  - _Mine_: dropped behind, arms in a moment, goes off under the next car. Never its owner.
  - _Oil slick_: dropped behind; a car that crosses it slides straight on with no wheel, and a fall off it is its owner's point. Never its owner.
  - _Shockwave_: throws everyone round you outwards.
  - _Magnet_: yanks everyone in reach to your nose, with a beat for them to answer before your own attack can land.
  - _Zap_: stalls everyone in reach where they stand.
  - _Shield_: takes the next blow, whatever it is.
  - _Giant_: a bigger, far heavier, harder-hitting car for 7 s.
  - _Turbo_: 4 s of boost that does not run down.
  - _Wrench_: mends all your damage.
  - _Spring_: hops you over anything, and stomps where you land.
- **The rim.** With 35 s left the rim of the board blinks for three seconds and drops off the table, taking its pads, pistons, any mine or slick left on it, and anyone on it. A point is a point all round: the rim makes the board smaller, not the scoring bigger.
- **Debris.** A blow knocks bits off the car it lands on (panels and shards in its colour, a nut, a strip of trim, glass): they tumble, bounce on the board and lie a moment before they go. A harder blow and a more damaged car shed more.
- **Radar.** A round map of the board about your car, turned the way the camera is: the floor, the holes, the rim in red while it is going, every car in its colour and the cubes.

Balance is measured, not guessed: `tools/balance.mts` plays bot rounds on all six boards with every car in every seat. Over 96 rounds every car scores within 12 % of the mean per seat (the Scoop 12 % over, the Popper 8 % under, and the leader changes from run to run), a round sees 17 to 20 falls depending on the board, and about one in six of those is a car going off with nobody to thank. Real physics makes a round chaotic, so a car's score moves about that much from one run to the next with no change to it: only a car that leads run after run is tuned (the Scoop was, and came down). Bots and people wind up the same. The test suite holds a looser band over more rounds so a change that breaks it fails.

## Multiplayer

Auto-joins the shared `bonk-derby-v3` room (8 players, overflow into sibling rooms), solo fallback when the party server is unreachable. Bots make the board up to eight, and each player who joins takes a bot's seat: the bot steps out in a puff of confetti, mid-round if need be.

- Every player simulates their own car in their own physics world and reports it 20 times a second (place, full orientation, velocity and wheels on the floor), stamped in server time; everybody else's car stands in that world as a body of its own weight, held to where its owner last reported it by a stiff spring. Drive into one and it gives, your car slows, and on its owner's screen your car arrives and shoves theirs: a push crosses the wire as the two springs, not as an event. Only a car's owner throws it. What is drawn plays back through an `Interpolator` on a clock per sender. The host simulates the bots the same way, and owns the round clock and the scores in shared state.
- Hits are the attacker's call. The client whose attack or shot connected sends the blow to the room; the client that owns the car that was hit applies it (or refuses it: just back in, shielded, already hit by that blow, a clash). The attacker shows the throw at once and blends into the reports when they arrive. A blow off the wire is only taken from the client that simulates the car that dealt it (the host, for a bot), and is held to what the hardest real blow of its kind could carry.
- Rockets, seekers, pucks, mines and slicks belong to the client that let them go: it alone decides what they hit, sweeping each along the way it came so a jump of the clock cannot carry it through a car, and their rows ride its car's report so everyone else draws them in step, on the owner's timeline: a puck or rocket where it was at the moment its owner's car is drawn, a seeker played back through an `Interpolator` on the owner's clock. A slick is the one exception: the car that crosses it slips on its own client, so a new mine or slick is only believed beside its owner and not one straight after another.
- A rebound is the thrown car's to call: its client counts the times a blow has thrown it into something solid, the count rides its report with the name of the car whose attack threw it and how many blows into a juggle it is, and the client that simulates that car hands it its attack back after the beat that link earns. Stun and the juggle count are the hit car's own too, so they hold at any lag.
- A fall is counted where it happens: each car carries a count of its own falls and who knocked it off, and the host turns a count that went up into a point, one a car every two seconds at most. Knock-offs still in the air at the horn count for a moment after it.
- Hazards, cubes and the rim are functions of the round clock, so every client sees the same board. Taking a cube is a first-come claim on the server; what it holds is a function of the round, the cube and the taker's place.
- Cars report their kind and colour. Two players who picked the same colour do not both wear it: the one who joined later gets the next one free, the same on every client. The host gives the bots the colours no player is wearing, and a bot keeps its colour while it is free.
- A new host adopts the bots and what they had let go from their last reports and carries on. Joining mid-round drops you onto the board of the round in progress.
- A host whose tab is hidden keeps the round and its bots going on a timer, and a player who stops reporting has their seat filled by a bot until they are back.

## Look

Low-poly toy cars on a dark checkered board, drawn at low resolution with hard pixels: flat facets and no outlines, eight-tone ramps, solid shadows, halftone smoke, and car bodies that lean on their wheels. `art/LOOK.md` has the rules.

There are no model or image files. Every solid is built in code from boxes, eight-cornered slabs, cylinders and balls (`src/pixel/mesh-builder.ts`), each face carrying a palette ramp and a step on it, with glass, arches and stripes picked per face cell. The stage (`src/pixel/stage.ts`) renders them at art resolution (360 rows), once from the sun for shadows and once from the camera, into a buffer of ramp and step: each facet moves whole steps along its ramp by how it faces the sun, shadows on the ground are one solid tone, and smoke is screened to halftone dots. A last pass looks every pixel up in the ramp table (`src/pixel/palette.ts`, grown from seed colours in OKLCH). A car is a body and four wheels drawn apart (`src/render/car-mesh.ts`): the wheels follow the physics, and the body leans over them on springs driven by how the car is turning, pulling and stopping. The browser scales the result up by a whole number. The HUD is DOM, sized in the same art pixels (never fewer than two screen pixels each), so its type and panels sit on the scene's grid at every window size. The style follows the references credited in `refs/SOURCES.md`; the code is this repo's own.

One camera, tipped 42 degrees. In a round it follows your car, looks a little way down its nose and swings round to sit behind it, and is already facing the way you will drive while you drop in; while you tumble or spin it holds still. On the title it faces the turntable your car stands on, in front of the board's south wall. A replay sits closer, on your car and a little towards whoever hit it.

## Layout

```
src/sim/       the fight, no three.js: boards, the vehicle and the physics world, car kinds, car, specials and shots, hazards, cubes, field (hits, falls, credit), bots
src/physics/   Rapier, loaded for the browser or for node
src/net/       room session, car and blow wire formats, playback of cars simulated elsewhere
src/pixel/     the renderer: palette, mesh builder, shaders, stage
src/render/    what is drawn: board and desk, cars, hazards, cubes and shots, sparks, debris, flashes, glow, radar, the DOM HUD and the action buttons
src/scenes/    game-scene.ts: rounds, host duties, hit relay, camera, HUD wiring; effects.ts: what a hit, an attack and a special look and sound like; replay.ts: the tape of the last few seconds and its playback
tools/         headless bot rounds, the balance run and the tests
art/           the look
```

Tuning lives in `src/shared/constants.ts`; boards are data in `src/sim/arena.ts` (the tests hold each one to having every start, drop and cube pad on the board, and the drops on what is left once the rim has gone). Car kinds are in `src/sim/kinds.ts` and specials in `src/sim/specials.ts`.
