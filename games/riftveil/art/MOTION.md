# Fighter assets and motion

All six fighters use custom Meshy models built from Riftveil character art. Varr uses a new reference with red hair, an orange scarf, layered shoulder armor and separate knee guards. The illustrated selection portraits use the six in-game model renders as their reference. The [Animation Lab](../README.md#animation-viewer) shows the game meshes themselves.

| Fighter | Triangles | Meshy model task                     | Meshy rig task                       |
| ------- | --------: | ------------------------------------ | ------------------------------------ |
| Cael    |    27,613 | 01a2be5a-6923-7153-81ae-37b48f7b8b0e | 01a2be5c-13d3-7294-ae10-b577c6dfcf22 |
| Varr    |    28,890 | 01a2c1a1-446d-7481-afe3-3789b9f4acc8 | 01a2c1a2-615d-7038-a519-2507e340ed29 |
| Iria    |    28,962 | 01a2c19f-1030-745a-9451-a244dfe0d006 | 01a2c1a0-a24e-703e-bc3b-a12e534ceee7 |
| Sola    |    29,173 | 01a2c19f-2fc9-76ea-b76b-c7e415ed74e2 | 01a2c1a0-ac95-72c4-b70e-efef6a65d9ba |
| Ren     |    29,324 | 01a2c19f-3f58-7339-ae6a-c2fbd0c1bc1c | 01a2c1a1-2e06-715c-be0c-0e2743dc8e37 |
| Nyx     |    29,359 | 01a2c19f-1fc0-7361-8cd3-d1435af05c07 | 01a2c1a1-23a4-776d-b0b3-fab2aa9c38f0 |

## Runtime data

`public/roster.bin` holds the six mesh GLBs in table order, each after its byte length as a little-endian unsigned 32-bit number. The loader uses MeshoptDecoder and native WebP decoding. Copies of a fighter share geometry, textures and motion. Each has its own skeleton, material and state.

The Meshy T-pose exports use Mixamo names and finger joints. During asset preparation, merge static helper weights into the nearest animated joint, retain the matching inverse bind matrices and normalize the hip basis for the library. Scale the bind height to 1.8 game units and check floor contact in idle. Each prepared rig has 52 joints.

The knee weights spread the bend across the front of the knee and keep a tighter fold at the back. Sola and Ren use connected cloth regions to keep each trouser leg on its own side. Their waist panels follow the adjacent thigh at the hem and blend into the original waist weights at the belt. Two malformed triangles on Sola and nine on Iria connected distant parts of the mesh. Remove these faces and bind Sola’s headband tails to the head.

The pack uses glTF Transform 4.5.1, meshoptimizer 1.3.0 and Sharp 0.35.6. Remove occlusion and metallic-roughness textures, set metalness to 0.11 and roughness to 0.72, prune unused data, encode base color as WebP at up to 1024 pixels and quality 87, and apply high-level Meshopt compression. The selection atlas uses three columns and two rows of 512-pixel portraits.

The shoulder pass in `src/shoulders.ts` shares arm and clavicle loads across adjoining triangles. It solves matching positions across UV seams together, limits smoothing at the elbow and repacks the four strongest local influences on each affected vertex. Cael’s inner tunic uses one-way links to the outer sleeve so the lining follows the cloth on high reaches. Recheck the vertex pairs in `caelLining` after repacking his mesh. The pass runs once per shared mesh and keeps bind positions and the skeleton intact.

## Where the motion comes from

Most of it is drawn by hand for this game as key poses in `src/motion/moves/`, one file for each fighter, `shared.ts` for jumps, dodges and tumbles, and `deaths.ts` for the ways to die. Five clips, all for walking and running, come from the CC0 libraries of [Quaternius](https://quaternius.com) and [Mesh2Motion](https://mesh2motion.org), which `packages/recipes/src/blender/rig_clips.json` holds.

`node tools/bake-motion.mts` writes them to `public/motion.bin` (13 KB). It turns the clips into the pose space below, closes each loop on its first pose and stores how high each sole is. Steps between frames at 30 Hz are packed as 16-bit numbers and deflated. `--all` bakes the whole library, to try other clips in the lab.

A pose (`src/motion/skeleton.ts`) is 22 joints, each turned from its parent in the axes of a T-pose: x to the character's left, y up, z ahead. The hips' place counts in leg lengths. `src/motion/rig.ts` measures a model once, so the same pose fits all six.

## Key poses

A move is a few keys (`Key` in `src/motion/track.ts`). Time runs from -1 at the start of a cast to 0 at its release, then in seconds. So a changed windup only squeezes what comes before the release. A key says where hips, hands and feet are, and how the spine bends. It can leave out whatever passes through it. Hands count in arm lengths from the shoulder, feet in leg lengths from the middle of the body. `src/motion/stance.ts` and `limbs.ts` solve the rest of the body.

- Draw the release first, then the coil before it, then the overshoot just after and the hold. Dark clothes seen from behind need arms clear of the body and a wide stance.
- Keep a hand's path in front of or around the shoulder. A path through it makes the elbow change sides: add a key that goes round.
- Attacks have two or three variants and take them in turn while the trigger is held.

## Layers

`src/motion/body.ts` decides what plays and passes each frame through these, in this order:

1. **Base**: the stance, the run (`gait.ts`), a jump, a dodge or a fall (`falls.ts`). The run advances by the ground covered. The hips turn towards where it goes and the chest turns back to the aim. Backwards it plays in reverse. Walk and run never mix: below about 2 m/s the fighter walks, above it runs, and the handover hides the change.
2. **Cast**: the whole body when standing, the upper body on the run, everything again for moves that leave the ground, such as Skybreaker and Storm Dragon.
3. **Handover** (`inertia.ts`): a new motion starts at its first frame, and what is left of the old one, with its speed, dies away on top. Nothing waits for a crossfade. An attack gets there in 0.06 s.
4. **Wrists** (`wrists.ts`): hands that would flip between two frames turn at a speed the eye can follow.
5. **Weight** (`sway.ts`): springs for leaning into starts, stops and turns, for flinching along the push (chest and head first, hips after them) and for landings. Breathing at rest. Burn, chill and shock each change how the fighter carries the body.
6. **Gaze**: the head turns to the aim.
7. **Feet** (`feet.ts`): a foot that bears weight stays where it stands in the arena. Left too far behind, it steps over. While a blow pushes the fighter faster than 3 m/s, both feet scrape along, braced on the line of the push. Soles and toes stay above the floor.
8. **Fingers** (`src/hands.ts`) and **scarves** (`src/scarf.ts`).

A heavy blow throws the body along the push, over the back, over the face or spinning. It lands by the lowest point of its skin and is on its feet when `reel` ends. Deaths (`pickDeath` in `falls.ts`) depend on direction and force: crumpling on the spot, knees giving way, whipped round by one shoulder, toppled sideways, felled from behind, or blown off the feet. Each can be mirrored. The body topples within 0.15 s: at first it stays behind where the push takes it, then it goes along. Once a corpse lies, its limbs sink to the floor by themselves. Blows in a row take different ways down.

With `dt` 0, or while `root` lasts, the pose holds exactly. A fighter who is rooted in the air first comes down to stand on both feet.

## Use it

`loadRoster` in `src/roster.ts` returns a factory for each fighter. It makes an avatar:

| Call                                   | What it does                                                                             |
| -------------------------------------- | ---------------------------------------------------------------------------------------- |
| `cast(kind, windup)`                   | Starts an ability. Its release pose lands `windup` seconds later.                        |
| `hurt({ pushX, pushZ, force, heavy })` | Flinches. A heavy one also needs `reel` and `hop` on the fighter.                        |
| `die({ pushX, pushZ, force, spell })`  | Falls and lies still until `revive()`.                                                   |
| `victory()`                            | Celebrates until `revive()` or the next cast.                                            |
| `draw(fighter, dt, time, lift)`        | Moves on by `dt`. It reads the fields of `Mover` in `body.ts`, and `lift` is the height. |
| `hand(side, out)`, `chest`, `head`     | Where they are in the world, for effects.                                                |
| `light`                                | Place and color of the light that a spell throws on its caster.                          |

## Check it

Open `/?viewer=1` for the Animation Lab. It plays every move of each fighter standing and on the run, every way to be hit, thrown and killed, and finds turns that snap. `src/motion/rehearsal.ts` moves a fighter as a match would, for the lab and for the tests.

`node --test src/motion.test.ts src/shoulders.test.ts` holds each fighter to this: every ability is at its release on time at 30, 60 and 144 Hz, feet neither slide nor sink at half, full and 1.5 times speed, no joint jumps or flips from any motion to the next, a thrown body is up in time, the dead topple at once and lie still on the floor, a bolt does not sit the body down, no foot snaps in a stop, a fighter frozen in the air ends up standing, and no cast tears skin at the shoulder.
