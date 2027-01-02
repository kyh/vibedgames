# Build a character in Blender code

You build the character yourself: measure pictures of it, write its parts as code, paint the pictures onto them, rig it. No 3D generator. The parts stay separate until the end, so a shoulder plate turns with the arm instead of bending, and one wrong size is one number to change.

Costs about $0.45, nearly all of it pictures. Expect 60 to 150 parts and three to five rounds of looking.

It suits people, robots, armour, uniforms, cartoon and stylised figures. Use `generate_3d` instead (`ai-models` → `references/3d.md`) for a realistic human face seen close up, fur, or big loose hair, when the person wants it quickly, or when three rounds haven't brought the likeness.

| Step        | MCP tool                                                     | Shell                                                                 |
| ----------- | ------------------------------------------------------------ | --------------------------------------------------------------------- |
| 1. Pictures | `generate_image`                                             | `vg generate image`                                                   |
| 2. Measure  | `blender_measure`                                            | `vg blender measure`                                                  |
| 3. Build    | `blender_execute_code`, `blender_preview`                    | your own Blender ([`local.md`](local.md))                             |
| 4. Compare  | `blender_export`, `blender_measure` with `model_url`, `fit`  | the same                                                              |
| 5. Finish   | `blender_decimate`, `blender_project_texture`, `blender_rig` | `vg blender decimate`, `vg blender project-texture`, `vg blender rig` |

## 1. Four pictures

When the person's picture is already a straight front view of the whole figure with the arms clear of the body, it is the front: use it unchanged. A redrawn front changes the face and the hat, and everything after copies the change.

The face is only a tenth of the front picture's height, and its paint is no sharper than that. So when the front is less than about 1500 pixels high, enlarge it: one `generate_image` call with the front as the only `image_urls`, `quality: high`, `options: {"image_size": {"width": 1536, "height": 2048}}` (keep its proportions, multiples of 16) and this prompt:

> Enlarge this picture. Keep everything exactly where it is: the same pose, outline, framing, proportions, face, expression, colours, marks, lighting and plain backdrop, with nothing added, moved or restyled. Only bring out finer detail where the small picture is soft: single hairs, crisp eyes with clear irises, pupils and lids, skin texture, and the weave, stitching and trim of the clothes.

Look at the two side by side, the face first. When they match, the enlarged one is the front from here on, for measuring and for painting. When anything moved or the face became someone else, keep the small one.

Draw the other views, one `generate_image` call each, started together, every one from the person's own picture and never from another drawn view. Ask for the same size, and: seen straight on with no perspective, standing in an A-pose with the arms away from the body and the legs apart, fingers visible, mouth closed, the whole figure in the frame, even light, plain light grey background, no shadow on the ground. Name every item, its colour and which side it is on.

A right view is only worth drawing when the two sides differ: without it, the painter in step 5 turns the left one round.

Put them side by side. The same item must sit at the same height in all of them. Redraw the one that disagrees. If the person's pictures are final, or are only a centimetre or two apart, build every height and width from the front picture and take only depths from the side ones.

When no picture can be drawn, go on with the front alone: every step takes one picture. Build the sides and the back from what the front implies, and still let step 5 paint it. A face, cloth or armour painted by hand in code looks far worse than the picture laid on the model.

## 2. Measure

`blender_measure` with every picture you have and `height_meters` lays a numbered grid in metres over them. x runs to the character's own left, so it is on the right of the front picture. In the side pictures the numbers across are y: the face is on the minus side. z goes up from the soles. A letter in the corner says which one runs across, and a number means the same place in every picture.

Then zoom in with `area` (`[from, bottom, to, top]`), a front and a side picture in separate calls since they cut x and y: the head from the front and from the left, the torso, one hand, one foot, and anything intricate. Read the numbers off the enlarged pictures. Guessing from the whole figure is what makes a face wrong.

Write the list of parts before any code: what each is made of, its colour, and which bones move it. No two drawn pictures agree exactly: where they differ by a few centimetres, the front decides heights and widths, and a side picture how far things reach forward and back and how an edge slants between.

## 3. Build

Put it in one script that starts with `from parts import *` and `clear()`, so every change is a number and a rerun. Build the whole figure in the first run, then correct it. A script takes about 3 seconds. Don't spend effort on a low triangle count: step 5 brings it down.

| Helper                                                                     | For                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `paint(name, "#rrggbb", rough, metal)`                                     | A flat colour. Use the real colour, one per material                                                                                                                                                                                                                                                                                 |
| `loft(name, cuts, material, square, ends, around, step, thick, gap, wave)` | A smooth skin through cross-sections: skull, torso, sleeve, trouser leg, boot, hat. `thick` makes it an open tube (skirt, collar), `gap=(70, 110)` leaves those degrees open (0 is their left, 90 the front), `wave=pleats(count, depth, at=…)` gathers it into folds, `wave=rolls((.35, .6))` makes the bands of a rolled-up sleeve |
| `flare(name, neck, rim, top, material, swell, wave, around)`               | A hat or cap that opens from its band in straight sides to a shoulder and turns over to a nearly flat top. `neck` and `rim` are the cuts at the band and the shoulder, `top` the height of its highest point. Its folds end at the shoulder                                                                                          |
| `block(name, cuts, material, corner, bevel)`                               | The same with hard edges: armour, robot limbs. `corner` 0 is a box, 1 a diamond                                                                                                                                                                                                                                                      |
| `box(name, (x0, x1), (y0, y1), (z0, z1), material)`                        | Pouches, buckles, packs                                                                                                                                                                                                                                                                                                              |
| `limb(name, [(x, y, z, radius), …], material, flat, wide, strands)`        | Fingers, locks of hair, eyebrows, straps, moustaches. `flat=0.3` makes a ribbon that stays broad along `wide`. `strands=5` splits a lock of fine, realistic hair into thin strands side by side along `wide`                                                                                                                         |
| `locks(name, root, edge, count, material, curl, between, on)`              | Smooth hair around a head: one sheet from the cut under the hat or the parting to the cut where the hair ends, in `count` tips that curl out by `curl`. `between` is the angles it fills: 90 is the front, `(190, 350)` the back, `(140, 400)` all but the face. `on` holds cuts in between, where the hair bulges                   |
| `collar(name, low, high, notch, material, over)`                           | A standing collar, open in front. `low` and `high` are the cuts along its edges, `notch=((x, x), (x, x))` its opening at the lower and the upper edge in the front picture, `over` the head and the neck                                                                                                                             |
| `ball(name, centre, radii, material, turn)`                                | Eyes, noses, cheeks, knots                                                                                                                                                                                                                                                                                                           |
| `ear(name, at, height, material, out, back, point)`                        | A whole ear with its rim, hollow and lobe, to fuse with the skull. `at` is where its front edge meets the head, half way up. `out=30` is the degrees it stands off, `point=.35` an elf's                                                                                                                                             |
| `plate(name, outline, onto, lift, material, view, bevel, dome)`            | A panel traced in one picture and laid on other parts: pockets, badges (`circle(x, z, radius)`), armour panels, stripes                                                                                                                                                                                                              |
| `button(name, (x, z), radius, onto, material, view)`                       | A round button with a raised rim, square on the cloth                                                                                                                                                                                                                                                                                |
| `fuse(name, parts, material, voxel, soften)`                               | One skin from overlapping parts: skull with nose and ears; palm with fingers                                                                                                                                                                                                                                                         |
| `joint(name, (x, y, z))`                                                   | Where a joint is, for the rig                                                                                                                                                                                                                                                                                                        |

A cut is one of these, with its edges read straight off the grid:

- `level(z, left, right, front, back)`: flat, at one height. Torso, head, legs, skirt.
- `slant(left, right, front, back)`: tilted. The first two are (x, z) in the front picture, the last two (y, z) in the side one. Collars, hat brims, hems. The cut is flat, half way between the four heights: where the pictures disagree, give all four as the front picture has them.
- `across((x, z), (x, z), front, back)`: through an arm, between its two edges in the front picture.
- `upright(y, left, right, low, high)`: standing across the body. Snouts, visors, feet that point straight ahead.
- `turned((x, y), (dx, dy), half_width, low, high)`: the same for a foot that points outward.

What makes it good:

- **The outline is most of the likeness.** Give the torso and the head 8 to 12 cuts, and add one wherever the outline changes direction.
- **Model what sticks out, and leave what is flat to the pictures.** Buttons, straps, lapels, eyebrows, cuffs, soles and armour panels are parts. Stains, weave, stitching, panel lines, shading and eyelids and pupils are paint, and the paint comes from the pictures: don't draw them in code or bake shadows into the colours. Cloth of one colour that lies flat on itself is paint too: the overlap of a double-breasted jacket, a button strip, a seam. As a part it ends in a hard edge below the collar and looks like a bib. Put the buttons straight on the jacket.
- **A face is 15 to 25 parts**: skull, nose tip, nostrils, bridge, cheeks, chin, lips and two `ear`s, all fused at `voxel=.003`. An eye is one plain ball that shows 1 to 3 mm out of the skin, with no lids, iris, pupil or glint: the front picture paints those, and paints over small things set in the face, where it drew them. A modelled lid puts a second shadow on the eye and makes it look tired. Then eyebrows, and hair as a cap with 20 to 50 `limb` locks over it, their ends thin.
- **Put the eyes, brows, nose and mouth on the picture's own numbers**, and give the jaw and the cheeks a cut each: a jaw as wide as the cheeks turns a young or soft face hard. A feature 1 cm off loses the likeness that a perfect outline can't bring back.
- **Cheeks are a broad, soft swell of the face.** Widen the skull's own cuts first, then fuse in a flat `ball` at least three times as wide as it stands out. Round balls read as lumps, and a crease around them as a pinch.
- **A moustache is two halves that taper outward from a gap under the nose**, each of three or more locks, lying on the lip. One thick bar hides the mouth and makes a kind face stern.
- **An open collar shows the neck.** A standing one is a `collar`, whose two ends stand in front of the throat with a clear notch between them. When it says that the throat sticks out through its ends, take that much off the front of the skull's and the neck's lowest cuts, as the side picture shows: the chin turns back under itself there. End the torso below the opening, or its flat top fills the gap like a plug.
- **The jaw turns under into the neck.** Below the chin give the skull two or three more cuts that narrow to the neck's width. A skull that stops at full width is a box on a post.
- **What hides something in the picture must hide it in the model**: a collar over the jaw's corners, a brim over the forehead, a fringe over the brows. Read the slant of its edge from the side picture, where it is rarely level.
- **Hair that hangs down around the head is one `locks` sheet**, long or short, straight or wavy, over a cap of the same colour, with a `count` of 11 to 15: the pictures paint its strands, and rows of modelled locks look like lumps of clay or roof tiles. Read its outline as cuts from the front and the side picture, and use `curl=0` where its tips don't turn out. Let `between` reach as far forward as the sideburns: as parts of their own, they leave skin showing behind them. Add by hand only what breaks the outline, such as a curl at the temple.
- **A beard, a ponytail or loose curls are many locks, never one solid.** First see which kind the picture has. Cartoon and stylised hair is thick, smooth locks that end in a clear curl: leave `strands` out, `flat=.6`, five to seven points each, widest in the middle, the last two or three turning back on themselves. Split into strands, it looks torn. Realistic hair is fine and loose: `strands=5` and `flat=.4`, since one solid ribbon reads as a plank there. Either way `wide` points along the head or the chin, never out of it. It lies in two or three layers, overlapping, in different lengths, each bending the way the picture's do, with thin ends that stand clear of the outline. A curl that flicks out at the side of the head in the picture has to break the model's outline just as far. Keep the ring or band that ties it thicker than the locks it holds. Cover all of the cap or the chin: where the locks stop halfway, a smooth patch shows. A ponytail or a beard takes 12 to 25. A long beard also hangs in front of the chest, so straps show on both sides of it.
- **Armour is `block`, not `loft`.** Edges stay straight and crisp with a low `bevel` (.003 to .005) and a cut only where the surface turns. Make each panel its own part, standing 5 to 10 mm off what is under it. Helmets too: flat faces for the brow, cheeks and jaw, not a ball.
- **A wide sleeve, a skirt or a sash is an open tube with a `thick` rim** of 1 cm or more, that widens up to its last cut, with `wave` for its folds. Thinner cloth looks like paper. A rolled-up sleeve is one `loft` with `wave=rolls(…)` and `step=.004`, its creases where the pictures draw them. A loft for each band leaves the drawn creases beside the modelled ones, which look like torn slits.
- **A hat gets a cut at every change of its outline**, like the torso: brim, band, where it swells, its widest point, the top. An arched top edge doesn't make it a dome. Follow its folds upward: where they meet at one point it is a dome, a `loft`. Where they fan out right up to the top edge, as on a chef's hat, it is a `flare`: `neck` is the cut along the band's top edge, 3 mm wider than the band, and `top` the height of its highest point. `rim` is a `slant` through its shoulder, where the sides turn in over the top: as wide as the drawn hat is at its widest, and as high as the shoulder, not as the widest point. A hat leans back more than its band does: in the side picture the front shoulder is close to the top, and the back one well below. Gather it with `wave=pleats(count, .2, at=…)`. Leave it at that, even where `sticks_out` asks for a centimetre or two at its sides: a hat cut to follow every number becomes a mushroom or a balloon, the most common loss.
- **A shoe is read from the side picture**: a cut at the heel, the arch, the ball and the tip, each with its own `low` and `high`. The sole lifts off the ground at the arch and under the toe, and the tip has its own shape: round, square, pointed or curled up. A flat slab under a round cap is the most common loss. A foot that points outward looks shorter in both pictures than it is. With `a` the angle it is turned by, the front picture shows `length * sin(a) + width * cos(a)` and the side one `length * cos(a) + width * sin(a)`: work out the angle and the length from those two widths instead of guessing them, usually 15 to 35 degrees.
- **Gathered cloth is folds, not shading.** A puffed hat, a full skirt, a bloused sleeve, a cushion: count the folds the front picture shows, double that, and pass `wave=pleats(count, depth, at=…)` with `around` at 20 or more per fold. `depth` of about 1.5 / count makes broad panels with a narrow crease, .05 a light ripple; only a cushion or a pumpkin has round rolls, `flat=2` and a depth of 3 / count. Put the creases where they are drawn, `at={"front": (-.64, -.15, .3, .68), "left": (…)}`, each read at the part's widest height from -1 at its left edge in that picture to 1 at its right edge: the picture is painted on, so a crease beside the drawn one shows twice. Leave out those past .75, which the next picture sees better.
- **A hand is a palm, a thumb and the right number of fingers**, each a `limb` with a slight curl, fused at `voxel=.003`. Match the side picture for how thick it is.
- **Parts overlap.** Push a sleeve's top well inside the torso, a neck into the collar, a leg up inside the skirt. Then nothing opens when it moves. Poses uncover what the standing figure hides, so put a neck under the head and hips under a long apron, each in its own colour. Every foot gets an ankle: a `limb` from well inside the trouser leg down into the shoe. Without it the hem floats above the shoe, which the front picture hides and any other angle shows. Legs hidden under a skirt, a robe or an apron stay whole: the rig keeps them behind the cloth.
- **Neighbours need clearly different colours**, also where the picture has two shades of one: the painter tells parts apart by colour. Two parts of one material share a colour.

## Names tell the rig what moves

`name@Bones` lists the bones that may move a part. A part without it follows whatever is nearest, which is wrong for a skirt beside a hand.

| Part                                    | Name                                                                                                                    |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Head, eyes, hair, hat, helmet           | `head@Head`                                                                                                             |
| Torso and what lies on it               | `tunic@Hips,Spine,Spine01,Spine02`                                                                                      |
| Rigid chest plate, backpack             | `chest@Spine02`                                                                                                         |
| Collar                                  | `collar@Spine02,neck`                                                                                                   |
| Sleeve                                  | `sleeve@LeftArm,LeftForeArm`                                                                                            |
| Rolled-up cuff                          | `cuff@LeftForeArm`, never with `LeftArm` too, or the elbow comes through it. End the arm inside it just under the cloth |
| Bare forearm and hand in one piece      | `arm@LeftForeArm,LeftHand`                                                                                              |
| Shoulder pad, bracer, gauntlet          | `pad@LeftArm`, `bracer@LeftForeArm`, `gauntlet@LeftHand`                                                                |
| Belt, pouches, codpiece                 | `belt@Hips`                                                                                                             |
| Skirt, apron, coat below the belt       | `skirt@Hips,LeftUpLeg,RightUpLeg`, plus `,LeftLeg,RightLeg` below the knee                                              |
| Trouser leg; thigh, knee and shin plate | `leg@LeftUpLeg,LeftLeg`; `thigh@LeftUpLeg`, `knee@LeftLeg`, `shin@LeftLeg`                                              |
| Boot, sole                              | `boot@LeftFoot,LeftToeBase`                                                                                             |

What is sewn or tied onto cloth (a pocket, a patch, a button, a badge) takes the same list as that cloth, or it floats off when the cloth moves. One bone keeps a part rigid, except that a glove or hand on `LeftHand` still closes its fingers. Place these joints on both sides, in the middle of the limb: `Arm` (shoulder), `ForeArm` (elbow), `Hand` (wrist), `HandEnd` (fingertips), `UpLeg` (hip), `Leg` (knee), `Foot` (ankle).

## A whole figure

Runs as it is. Change its numbers to your measurements, and add the parts yours has.

```python
from parts import *

clear()
SKIN, HAIR, TUNIC = paint("skin", "#d9a07a"), paint("hair", "#5a3620"), paint("tunic", "#3f6b4a")
BELT, LEGS, BOOT = paint("belt", "#7a4a22"), paint("trousers", "#4a4658"), paint("boot", "#2e211a")
EYE, STEEL = paint("eye", "#f1ece4", 0.2), paint("steel", "#9aa1a8", 0.4)
TORSO = "Hips,Spine,Spine01,Spine02"

# Head: the cuts of the skull, then what sticks out of it, fused into one skin.
skull = [(1.45, -.05, .05, -.04, .06), (1.50, -.07, .07, -.095, .07), (1.56, -.092, .092, -.115, .095),
         (1.64, -.104, .104, -.112, .112), (1.71, -.096, .096, -.095, .105), (1.75, -.06, .06, -.05, .07)]
face = [loft("skull", [level(*cut) for cut in skull], square=2.3, ends=(.3, .6)),
        limb("neck", [(0, .025, 1.40, .055), (0, .02, 1.50, .052)]),
        ball("nose", (0, -.122, 1.60), (.017, .022, .02)),
        limb("lip", [(-.028, -.108, 1.545, .004), (0, -.117, 1.543, .007), (.028, -.108, 1.545, .004)])]
for s in (1, -1):
    face.append(ear("ear", (s * .102, -.005, 1.61), .068))
    ball("eye@Head", (s * .041, -.094, 1.630), .021, EYE)
    limb("brow@Head", [(s * .016, -.112, 1.664, .006), (s * .042, -.112, 1.672, .008), (s * .072, -.094, 1.660, .003)], HAIR, flat=.7)
fuse("head@Head", face, SKIN, voxel=.003)
loft("hair@Head", [slant((-.106, z), (.106, z), (front, z + up), (.122, z - .03)) for z, front, up in
                   [(1.62, .02, 0), (1.67, -.07, .03), (1.71, -.112, .02), (1.75, -.08, .01)]], HAIR, square=2.3, ends=(0, .6))
# One sheet of hair over the cap, from ear to ear around the back: the pictures paint its strands.
locks("locks@Head", level(1.74, -.098, .098, -.06, .112), level(1.575, -.112, .112, -.07, .135), 13, HAIR, curl=.012,
      between=(165, 375), on=[level(1.70, -.105, .105, -.07, .124), level(1.64, -.113, .113, -.075, .137)])

# Body: soft cloth is one loft, and what lies on it is a plate.
body = loft(f"tunic@{TORSO}", [level(*cut) for cut in [
    (.92, -.175, .175, -.12, .125), (1.02, -.16, .16, -.115, .115), (1.15, -.175, .175, -.125, .12),
    (1.28, -.195, .195, -.135, .13), (1.38, -.17, .17, -.10, .12), (1.44, -.08, .08, -.055, .085)]], TUNIC, square=2.5, ends=(0, .2))
loft("skirt@Hips,LeftUpLeg,RightUpLeg", [level(1.0, -.165, .165, -.12, .12), level(.85, -.20, .20, -.15, .15), level(.74, -.225, .225, -.17, .17)],
     TUNIC, square=2.4, thick=.01, around=220, wave=pleats(18, .07))
loft("collar@Spine02,neck", [level(1.41, -.085, .085, -.075, .085), level(1.455, -.078, .078, -.068, .082)], BELT, thick=.01, gap=(70, 110))
loft("belt@Hips", [level(.985, -.172, .172, -.128, .128), level(1.03, -.170, .170, -.126, .126)], BELT, square=2.5, ends=(0, 0))
box("buckle@Hips", (-.03, .03), (-.142, -.12), (.98, 1.035), STEEL)
plate(f"patch@{TORSO}", [(-.12, 1.30), (-.05, 1.30), (-.05, 1.22), (-.12, 1.22)], body, .005, BELT, bevel=.003)

for s, E in ((1, "Left"), (-1, "Right")):  # their left is +x
    at = lambda x, y, z, *r: (s * x, y, z, *r)
    cut = lambda a, b, front, back: across((s * a[0], a[1]), (s * b[0], b[1]), front, back)
    for name, x, y, z in [("Arm", .18, .01, 1.36), ("ForeArm", .315, .015, 1.13), ("Hand", .43, -.01, .93), ("HandEnd", .50, -.02, .77),
                          ("UpLeg", .09, 0, .92), ("Leg", .105, .0, .50), ("Foot", .115, .02, .10)]:
        joint(E + name, at(x, y, z))
    # The sleeve starts inside the tunic, so the shoulder stays closed when the arm lifts.
    loft(f"sleeve@{E}Arm,{E}ForeArm", [cut((.10, 1.40), (.10, 1.24), -.07, .09), cut((.20, 1.385), (.155, 1.24), -.07, .085),
                                       cut((.30, 1.25), (.21, 1.18), -.06, .075), cut((.375, 1.13), (.285, 1.07), -.05, .06)], TUNIC, ends=(.3, 0))
    pad = block(f"shoulder pad@{E}Arm", [cut((.17, 1.43), (.13, 1.40), -.05, .07), cut((.25, 1.40), (.17, 1.31), -.085, .10),
                                         cut((.305, 1.30), (.22, 1.24), -.07, .085)], STEEL, corner=.35, bevel=.004)
    hand = [loft("arm", [cut((.36, 1.12), (.30, 1.08), -.035, .045), cut((.42, 1.0), (.365, .97), -.035, .035),
                         cut((.455, .935), (.41, .915), -.035, .022), cut((.485, .88), (.435, .86), -.052, .03), cut((.505, .835), (.46, .82), -.05, .028)]),
            limb("thumb", [at(.435, -.035, .90, .016), at(.425, -.065, .87, .014), at(.43, -.078, .835, .012)])]
    for y, long in ((-.04, .9), (-.017, 1), (.004, .95), (.022, .8)):
        hand.append(limb("finger", [at(.482, y, .84, .0125), at(.497, y, .84 - .05 * long, .012), at(.492, y, .84 - .09 * long, .010)]))
    fuse(f"arm@{E}ForeArm,{E}Hand", hand, SKIN, voxel=.0035, soften=3)

    leg = lambda z, inner, outer, front, back: level(z, *sorted((s * inner, s * outer)), front, back)
    loft(f"leg@{E}UpLeg,{E}Leg", [leg(.95, .01, .16, -.10, .11), leg(.75, .025, .175, -.095, .10), leg(.52, .05, .165, -.07, .07),
                                  leg(.35, .055, .175, -.055, .085), leg(.2, .065, .165, -.045, .065)], LEGS, square=2.2)
    shoe = lambda along, wide, low, high: turned((s * (.115 + along * .3), .03 - along), (s * .3, -1), wide, low, high)
    loft(f"boot shaft@{E}Leg", [leg(.33, .045, .185, -.07, .09), leg(.2, .055, .175, -.055, .08), leg(.09, .06, .172, -.05, .085)], BOOT, ends=(0, .3))
    loft(f"boot@{E}Foot,{E}ToeBase", [shoe(-.045, .045, .005, .11), shoe(.03, .052, 0, .13), shoe(.11, .058, 0, .09), shoe(.19, .045, .005, .06)], BOOT, square=2.6)
```

## 4. Compare, then correct

Stay in this step until the shape is right. Every round is the script, an export and `blender_measure` on the whole figure and on the head, front and side: under two minutes. Decimating, painting and rigging take longer than that and have to be done again after every change, so they come once, at the end.

1. `blender_preview` with `mode: "angles"`, and once more with `target` on the head. Look for parts that float, sink in or point the wrong way.
2. `blender_export` as GLB. Its URL is the `model_url` of the next steps.
3. `blender_measure` with the pictures and that `model_url`. Under the pictures, or beside a single tall one, it draws the model on the same grid. In the pictures red is where the model sticks out, blue where it falls short, and `sticks_out` lists `[height, left edge, right edge]` in metres at 20 heights, as the picture shows left and right, minus where it falls short. Correct the cuts by those numbers.
4. Then work down `differs`: the largest patches the model has too much of (`extra`) or lacks (`missing`), each with its place and how thick it is. Every one is a cut, a lock or a sole in the wrong place, and a silhouette lost there is a likeness lost. Two drawn views can disagree, so leave a patch that only one side picture asks for and the front contradicts. Stop when every part is there, sits in the right place and has the right kind of shape, and the front overlaps by about 0.92.
5. Do the same on the head with `area`, front and side in separate calls. Now cyan lines draw the model's own edges over the picture (brow, lids, nose, lips, hairline, collar), and `sticks_out` and `differs` cover the area. Every line must lie on the thing it stands for: move the part by the distance you read off the grid. On the head no entry of `sticks_out` may stay above .005, and a patch of blue is a part that is missing or too small. Check the side as closely as the front, since a part can look right from the front and sit 2 cm too far forward. Then the chest, one hand and one foot. An outline says nothing about any of these, and this is where most of the likeness is won.
6. `blender_measure` once more, with the front and side pictures and `fit: true`. It bends the parts the last few centimetres by itself: a crown that flares, a toe that curls, a waist. It moves and sizes the head only as a whole, so a jaw that is too wide stays too wide: get the face right in step 5 first. It returns the bent parts as `model.glb`: use that URL from here on, for `blender_decimate` and as `parts_url`. Look at the sheet it draws. Where a part came out crooked its shape was too far off, so correct the script, export and `fit` again. Do that after every later change to the script too.

## 5. Finish

1. `blender_decimate` with the bent GLB, `triangles: 30000` (or a tenth under its own count, when that is lower), `size: 2048`, `matte: true`, `drop_hidden: true`.
2. `blender_project_texture` with that result, the same pictures and `by_part: true`. Parts named `@Head` get extra texture for the face. Call the one that carries the face's skin `head@Head`: it is painted as one piece from the front picture, with the eyes and brows set in it, so they end up where they were drawn. Look at `fit.png` and at close renders of the face from the front and at three-quarters.
3. A part that took the wrong paint has too similar a colour to its neighbour, or sits too far from its place in the picture: a hem that ends above the drawn one leaves the trousers' pattern on the shoe. Fix the script and run steps 1 and 2 again. A small smear goes away with `only_changes`.
4. `blender_rig` with the painted GLB, `parts_url`, `height_meters` and the clips. Look at `preview.png`: a gap or a stretch is a wrong `@` list or a part that doesn't reach far enough inside its neighbour. Keep the clips' own poses: arms held out further to miss a wide body look like a mannequin's. For a wide body pick `death_back` over `death`. In `roll` the hem of a long apron or robe dips under the floor for two or three frames. Leave that: lifting the body to avoid it makes the character float.
5. `asset_optimize` for the game.

When a long robe or coat wraps or stiffly follows the legs in `preview.png`, [`clothes.md`](../modules/clothes.md) gives the cloth its own bones.

The `uploadUrl` from `generate_upload` takes a file for 15 minutes. Check that the PUT succeeded before you use the `fileUrl`, and ask for a new pair for every new version of a script.
