# Characters, rigs and motion in 3D

Generating, remeshing and rigging the mesh and clips: `ai-models` →
`references/3d.md`. Identity and reference sheets: `character-design`.
Loading and skinning: `threejs` → `references/gltf-loading-guide.md`.

## Prepare before you rig

- **Generate from a clean, rig-ready image**: A-pose or T-pose, arms clear of
  the body, simple hands, no props in hand, the outfit the game uses.
- **Reduce before rigging, on the mesh you ship.** A rig binds to the mesh it
  was given, so decimate or remesh first (`ai-models` → `references/3d.md`),
  keeping face and hands intact.
- **One canon sheet per character** (turnarounds, proportions, colours), and
  every round compares the build against it.
- **Prove the pipeline on two different bodies** (say a slight human and a
  bulky creature) before running it for the rest.
- **Bend every new rig before using it.** The `blender` skill's
  `modules/rig-check.md` poses it and names the bones where the mesh
  stretches; `modules/clothes.md` frees a coat or skirt from the legs, and
  `modules/creature-rig.md` rigs and walks animals.
- **Inspect each stage before paying for the next**: reference → mesh →
  remesh → rig → skin check → clips → sockets → in-game.

## Rigs and clips

- **No pinching, tearing or bending wrong** at waist, hips, shoulders or neck
  in any clip at any LOD. Check on import and again in motion.
- **Each clip plays on the rig it was made for.** Retargeting between
  skeletons is checked joint by joint; a clip for a slight body on a hunched
  creature reads wrong.
- **Joints stay inside human limits** on every frame (wrists, elbows,
  shoulders, knees), and inside a narrower natural band at rest. Log an error
  in dev builds when a frame leaves the band.
- **Every character has idle, locomotion and its signature action** before it
  appears. Never seen in bind pose.

## Weight

A move that looks light, like a puppet or like rubber is out of order, not too
fast. Check the five causes in `game-feel` → `references/body-weight.md`:
wind-up, hips before hands, weight over the standing foot, late arms and cloth,
uneven spacing. It has the numbers, code for a swing keyed by hand and a check
that reads any clip.

- **Keep a good clip's timing.** Smoothing it, resampling it to a few keys or a
  fade longer than half of its wind-up takes the weight out again.
- **Layering an attack on moving legs** cuts the chain at the waist. Let the
  hips take a share of the turn (a third is a start), and use the whole-body
  clip when the character stands still.

## Locomotion

- **Authored or captured clips blended by speed** (a 1D blend of idle, walk,
  run), with feet planted and legs still at idle. Motion matching (picking
  each pose from a large mocap database) is too heavy for a web download;
  the blend is the browser's answer. Procedural animation (lean into turns,
  head look-at, tail and cloth springs) adds small corrections, never
  replaces a limb's pose. Active ragdoll (physics driven toward the animated
  pose) only for games whose fun is floppy bodies.
- **Ease gait and layer weights** over 0.15–0.3 s (attacks faster: Weight, above), so the body never pops,
  flips or jitters while starting, strafing or stopping.
- **Feet don't slide**: stride phase follows ground covered, a new gait starts
  where the old one's feet were, and foot IK only closes the last few
  centimetres ([limb-ik.md](../modules/limb-ik.md)). Use it wherever ground
  slopes, steps, tilts or moves, such as decks, ice floes and lifts, and for
  skates and skis too.
- **Nothing hangs stiff.** Capes, coats, hair, tails, straps and antennas get
  spring bones from the same file. Bones for a cape:
  the `blender` skill's `modules/clothes.md`.
- **The controller moves the root; animation never does.** Strip root motion
  (or read it as a velocity hint) so body, capsule and equipment stay
  together.

## Held items and first-person bodies

- A held item follows the animated hand socket, both hands sit on its real
  grips through movement, aim, recoil and reload, and shots leave from its
  real muzzle.
- When an IK target can't be reached inside joint limits, move the item,
  never the anatomy.
- How a character holds and aims a weapon or tool comes from footage of
  trained people doing it, one grip per hold.
- A first-person body is opaque and whole at every view angle; mitten or
  simple closed hands rig and pose more reliably than generated fingers.

## Accept in play

A character is accepted on how it looks in play, from the player's camera and
every side another player sees. Hitboxes stay fair across characters, and each
fits the frame budget. Customisation choices show on the next frame, never a
half-built character while loading.
