# The look

Low-poly toy cars fighting on a dark checkered board, drawn at low resolution with hard pixels: flat facets, no outlines, a few tones a colour, halftone smoke. The direction is a designer's short clip of a low-poly car with playful animation (`refs/SOURCES.md`); the models, palette and code here are this repo's own.

## What makes a frame read right

1. **Hard pixels on a fixed grid.** 360 rows of art pixels, scaled by a whole number. Nothing is drawn at screen resolution over the scene except the HUD.
2. **Facets, not lines.** Nothing is outlined. A solid reads by the tone of each face: one flat tone a facet, a step up its ramp where it is square to the sun, level where it catches it, one or two steps down where it turns away. Edges are where two tones meet.
3. **Low-poly solids.** Everything is built from a handful of flat faces: boxes, slabs whose tops are pulled in or dropped at one end (a bonnet, a raked screen, a roof), eight-sided wheels. A circle is an octagon before it is a circle, and never has more than sixteen sides; each side is lit as one facet.
4. **Ramps of eight.** `src/pixel/palette.ts` grows every ramp from one seed colour: shadows drift cool and gain colour, highlights drift warm and lose it, so the dark side of a red car is crimson and its bonnet is orange-red. A material names a ramp and a step; light moves it up or down the ramp. No colour is ever mixed outside the table.
5. **Dark ground, bright things.** The board and the desk are the darkest things in the frame, a quiet checker two steps apart. Everything you need to see (cars, hazards, pickups, the edge) is brighter and more saturated than the floor under it.
6. **Dither only on the ground.** A face of a car or a hazard is one flat tone. Only the board and the desk blend between tones, in a narrow band of 4x4 ordered dither fixed to the world so it does not swim.
7. **Solid shadows.** The sun casts real shadows. On the board and the desk they are one solid dark tone with a hard edge. Things that stand still catch them on their level tops. Cars throw shadows and never catch them, so a body keeps its clean facets.
8. **Halftone smoke.** Smoke and dust are discs screened to dots on the same world-fixed grid: half the pixels when fresh, then a quarter, then one in sixteen. Tyre smoke is white; dust takes the colour of what raised it. They thin out; they never fade or blur.
9. **Detail is painted, not modelled.** Glass, pillars, wheel arches, grilles, stripes and chevrons are tones picked per face cell or per board texel, at the art grid's scale.

## The world

- A dark desk in a wide checker. On it, the board: a wide checkered slab with rounded corners and a slate kerb, standing proud of the desk on banded sides. Holes are cut through it, square and round, rimmed in hazard stripes and black at the bottom. Rails are low striped bars with red end posts, and ramps are wedges with chevrons painted up their slope. There are six boards, each a different outline of the same slab with a floor tint of its own (plum, rust, navy, olive, pine, dusk), so a glance says which one you are on. Its rim is a paler mauve checker, scored off from the middle along a red and cream dashed line: that is where it drops away.
- Round the board lies desk clutter (cones, dice, a pencil, cards, paint pots), all north or beside it. Nothing tall stands on the board's edge, because the camera comes at it from every side.
- Stripes mean danger and nothing else wears them: the holes' rims, the sweeper arm, the piston heads and their housings. Their lanes and reach are painted on the board (rails and chevrons, a red ring). Pop bumpers are pink with a cream cap.
- Six cars, each a silhouette of its own built from the same parts: a low hull from sill to belt with dark wheel arches and a slate sill, a bonnet that slopes to a grille, a tall glasshouse of teal glass between body-colour pillars with a thin pale glint down each screen, a butter-cream roof, white headlamps with amber corners, red tail lamps, slate bumper bars, cube door mirrors, four small eight-sided tyres with pale hubs tucked under the body, and a black whip aerial with an orange tip on the roof. The Bumper is a hatchback with a spring plate on its nose, the Dart a low wedge with a rear wing and a splitter, the Brick a tall truck with a bull bar and a rack on a body-colour roof, the Popper a pickup with a turret and barrel on its deck, the Scoop a dozer with a blade on two arms, the Twister a short coupe inside a round ring, which stays level while the body leans, with a beacon on top. A car is one ramp, so kind reads from shape and player from colour. Whatever the car attacks with goes bright when it is ready. Cars are drawn a fifth larger and taller than they collide.
- Eight car colours, apart in value as well as hue, all far brighter than any floor. A player picks theirs; the bots wear what is left. Yours has an arrow in its colour bobbing over it.
- Power cubes are bright cubes with cream edges and a cream question mark, under a column of light before they land. Their colour says nothing: what is inside is dealt when one is taken. Each of the twelve specials has a colour of its own, which its icon, its name when it pops and everything it puts on the board wear (a red rocket, an orange seeker, a striped mine with a blinking lamp, a purple slick, a blue shield bubble, and so on).
- On the title the camera faces a turntable on the desk in front of the board's south wall, roped off by four cones; the car you have picked turns on it and shows its attack, and it is drawn larger the more room the page leaves it.

## Light

- One sun, high and from the north-east. It never moves.
- Every event lights the floor for a moment: a hit, a clash, a landing, a piston firing, a cube, a burst.
- A piston's lane pulses, faster as it is about to fire.

## Motion and effects

- The camera follows your car and swings round to sit behind it, looking a little way down its nose from 42 degrees up, low enough to see the side of a car and how it leans. It holds still while you are thrown or sliding, and jolts on a hit. A car's heading turns in 64 steps so its edges land on the same pixels each time; its lean on top of that is smooth.
- A car's body is sprung on its wheels. It rolls to the outside of a turn, about a hinge at its sill (up to about 14 degrees, a little more as it rocks), and rocks back as it straightens, squats on its tail pulling away, dives on its nose under braking, and drops and bounces on a hit or a landing. The wheels stay flat on the board and the front pair turn with the steering. In the air or on its side the body sits still on its chassis: the physics is already tumbling it.
- The whip aerial is a spring: it trails at speed, lashes when the car is hit and waves itself still after.
- Tyres smoke when they have a reason to: pulling away hard, braking hard, sliding sideways, boosting, and off the outside rear wheel in a hard corner. Smoke is laid by distance, a puff every half unit, and hangs near where it was made for about a second.
- Effects are pixel discs in ramp tones that step down the ramp as they age: nothing fades. Sparks and confetti are solid discs; smoke and dust are halftone.
- A hit is a white ring where the blow met the car, sparks in the attacker's colour thrown along the blow, a flash on the floor, a few frames of freeze and a camera jolt if you were part of it. The car that was hit blinks cream for a moment, shaded like any other car so it keeps its shape, and flips backwards off the blow: once round in the air on a hard hit, a rock on a light one, down on its wheels either way.
- Always on: tyre tracks in the car's colour while it boosts, dark skid marks under a car that slides, smoke off a badly damaged one.
- A blow knocks bits off the car: flat panels and shards in its own colour, a grey nut, a strip of trim, a square of glass. They are solids like everything else, lit a flat tone a face, and they tumble, bounce and lie on the board before they blink out. They never fade.
- On events: a ring and a thump on landing, puffs along an attack's stroke, a column of light over a car dropping back in, confetti in the car's colour when it is out or when a bot steps out for a player, the rim of the board blinking before it falls.
- Every attack and every special has its own mark at the moment it goes off: a ring that grows for a slam or a shockwave, an arc for a whirl, a streak for a dash, a bolt for a zap, lines drawn in for a magnet, a ring where a mine is set and a splat where a slick is laid.
- What flies leaves something behind it: flame and pale smoke off a rocket, puffs in its owner's colour off a seeker, a thin white line off a puck, flame out of the back of a car on turbo.
- A shielded car flickers between solid and every other pixel, and casts no shadow.
- Words pop where things happen: POW!, SMASH!, BLOCKED, the name of a special as it is used.
- Sounds from the board are only heard near where the camera is looking.

## HUD

As little as a round needs, in pixel type and palette tones, all sized in art pixels: one HUD pixel is one pixel of the scene (and never fewer than two of the screen), so nothing on it is blurred or off the grid. The radar top left, the clock top centre, the three leaders and your own row top right with the knock-off feed under them. Nothing says what a button does during play: the title does that.

Title type sits on slanted plates: every slant is a 1-in-2 stair of whole art pixels (never a skew), plates are bevelled with a one-pixel lip and a darker foot, yellow is the way in (PLAY), cream is where the cursor is, dark is everything else.

A replay is letterboxed: two flat ink bars slide in, top and bottom, and the HUD steps back behind them. REPLAY stands top left in hazard yellow beside a blinking red square, the seconds to the fall count to zero top right, and the lower bar names who did it beside a chip of their colour, with a yellow SKIP key at its end and a hazard line along its top that fills as the replay runs. The camera sits closer than in play, on your car and a little towards whoever hit it. A white cut opens it.

The three actions are round pixel buttons painted on small canvases. The attack wears its car's own icon; after a swing its face goes dark and is swept back in clockwise behind a cream hand, with an amber ring round the rim growing along with it, and it flashes when it is whole again. No number is ever shown. The boost carries its tank as a ring in your colour. The special's button is a hollow socket with a grey question mark until you hold one, then shows that special's icon in its colour, with a pop: the item lives on the control that uses it, and nowhere else on screen. On a phone these are the buttons under your thumb; with keys or a pad they dock small at the foot of the screen.

A triangle in your colour hangs over your own car with your damage above it. Every other car carries its damage over its roof, going from cream to red as it climbs. Words that would pop off screen are not shown. The clock pulses through the last five seconds. A new round names its board on a plate over the start count, and nothing else covers the cars while it runs.

## Not yet

- No authored models: everything is boxes, slabs, cylinders and balls with painted faces.
- One level of detail. The clip the look follows swaps a 300-triangle car for a 1,500-triangle one as the camera closes in; this camera keeps its distance, so every car is drawn at one detail.
- No music.
