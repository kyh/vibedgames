# Fighter assets and motion

All six fighters use custom Meshy models built from Riftveil character art. Varr uses a new reference with red hair, an orange scarf, layered shoulder armor and separate knee guards. The illustrated selection portraits use the six in-game model renders as their reference. The 3D view shows the game meshes directly.

| Fighter | Triangles | Meshy model task                     | Meshy rig task                       |
| ------- | --------: | ------------------------------------ | ------------------------------------ |
| Cael    |    27,613 | 01a2be5a-6923-7153-81ae-37b48f7b8b0e | 01a2be5c-13d3-7294-ae10-b577c6dfcf22 |
| Varr    |    28,890 | 01a2c1a1-446d-7481-afe3-3789b9f4acc8 | 01a2c1a2-615d-7038-a519-2507e340ed29 |
| Iria    |    28,962 | 01a2c19f-1030-745a-9451-a244dfe0d006 | 01a2c1a0-a24e-703e-bc3b-a12e534ceee7 |
| Sola    |    29,173 | 01a2c19f-2fc9-76ea-b76b-c7e415ed74e2 | 01a2c1a0-ac95-72c4-b70e-efef6a65d9ba |
| Ren     |    29,324 | 01a2c19f-3f58-7339-ae6a-c2fbd0c1bc1c | 01a2c1a1-2e06-715c-be0c-0e2743dc8e37 |
| Nyx     |    29,359 | 01a2c19f-1fc0-7361-8cd3-d1435af05c07 | 01a2c1a1-23a4-776d-b0b3-fab2aa9c38f0 |

## Runtime data

`public/roster.bin` contains six mesh GLBs in table order and one animation GLB. Each entry starts with a little-endian unsigned 32-bit byte length. The loader uses MeshoptDecoder and native WebP decoding. Seats share geometry, textures and animation clips. Each fighter instance has its own skeleton, gesture poses, material and mixer. Duplicate fighters keep their own palm light, damage tint and elemental effects.

The Meshy T-pose exports use Mixamo names and finger joints. During asset preparation, merge static helper weights into the nearest animated joint, retain the matching inverse bind matrices and normalize the hip basis for the library. Scale the bind height to 1.8 game units and check floor contact in idle. Each prepared rig has 52 joints.

The knee weights spread the bend across the front of the knee and keep a tighter fold at the back. Sola and Ren use connected cloth regions to keep each trouser leg on its own side. Their waist panels follow the adjacent thigh at the hem and blend into the original waist weights at the belt. Two malformed triangles on Sola and nine on Iria connected distant parts of the mesh. Remove these faces and bind Sola’s headband tails to the head.

The pack uses glTF Transform 4.5.1, meshoptimizer 1.3.0 and Sharp 0.35.6. Remove occlusion and metallic-roughness textures, set metalness to 0.11 and roughness to 0.72, prune unused data, encode base color as WebP at up to 1024 pixels and quality 87, and apply high-level Meshopt compression. The selection atlas uses three columns and two rows of 512-pixel portraits.

## Motion capture and rig transfer

[Magic Animations Pack Vol. 1](https://www.fab.com/listings/75f0d9dd-50e9-4d7a-8cf1-45b785f1a095) by Kolopow Studios is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Riftveil converts, retargets and compresses all eight recordings, then excerpts, blends and retimes them for gameplay. The original GLBs are available separately from Fab. To reproduce `public/magic.bin`, download the GLB version and run `node tools/bake-magic.mts /path/to/extracted/folder` from this directory.

The baker maps the mannequin's anatomical axes into the 52-joint rigs, shares palm roll with the forearm and measures finger closure. Each take in `src/captures.ts` starts with an Int16 frame count. Each 30 Hz frame stores 73 normalized Int16 values. Ten quaternions describe the chest and head relative to the actor and each arm joint relative to its parent. Five scalars store pelvis drop, both grip amounts and horizontal travel. Seven quaternions describe the pelvis and legs. The runtime interpolates the rotations on the shortest arc.

Select **Motion study** in **3D view** to play a complete take. The solver distributes chest rotation across three spine bones, shares head rotation across neck and skull, and aligns the feet to each model's soles. Running and jumping hand control of the legs back to locomotion. In a match, the same solver blends shorter excerpts with the original gestures and leaves foot placement, targeting, hit timing and recoil to the combat system.

| Motion study          | Combat use                          |
| --------------------- | ----------------------------------- |
| Spear throw and Fling | Straight and sweeping bolts         |
| High cast             | Overhead reach before the downswing |
| Explode               | Two-handed slam                     |
| Siphon                | Leading-hand burst                  |
| Blast                 | Two-handed beam                     |
| Raise & hold          | Ward                                |
| Pull inward           | Blink                               |

The shoulder pass in `src/shoulders.ts` shares arm and clavicle loads across adjoining triangles. It solves matching positions across UV seams together, limits smoothing at the elbow and repacks the four strongest local influences on each affected vertex. Cael’s inner tunic uses one-way links to the outer sleeve so the lining follows the cloth on high reaches. Recheck the vertex pairs in `caelLining` after repacking his mesh. The pass runs once per shared mesh and keeps bind positions and the skeleton intact. Boot pitch follows the heel height, toe clearance and arch of the rig when a cast plants a foot. Tests check actual deformed boot vertices and shoulder stretch in addition to joint positions.

## Shared animation library

The original 13-clip library from the animated [Istra Vesper of Observatory](https://opengame.io/gcd/istra-vesper-of-observatory) GLB remains unchanged. Ship these motions only inside the game under the [OpenGame license](https://github.com/opengamehq/game-character-database/blob/main/LICENSE.md). Keep the library out of standalone model downloads and asset packs.

At load time `src/interpolation.ts` aligns the signs of adjacent quaternion samples in the five looping animations. It resamples each loop with periodic cubic interpolation at 120 samples per second and normalizes the rotations. This smooths the change of velocity across the first and last keys while keeping the animation library unchanged on disk.

The simulation controls position, aim and jump height. In `src/locomotion.ts`, the feet advance by ground distance. Walk, run and retreat share a stride phase with a small timing offset for the backward clip. Each rig's stride lengths come from the speed of its toes near their lowest point in each source clip, averaged across both feet. The 3D preview uses speed times elapsed time to run in place. In combat a fighter pushing against cover settles into a stance once movement stops. Sharp deceleration lowers the hips as the feet step outward one after the other. The model turns through the shortest arc on a sudden aim change. Small changes around a sideways stride preserve the previous direction until forward or backward motion exceeds 24% of the fighter’s speed.

During a 0.64-second running jump the lower boot pushes off before the legs tuck. A second lift blends from the current airborne pose. Around the apex the stride lines up the left foot for contact. On landing the torso folds forward and the hips drop over the supporting leg. The free foot swings wide of the planted leg during the first recovery step. A standing jump keeps the clip’s original knee compression. A physical dodge starts from the nearest split stride. The hips drop and the torso folds into the direction of travel over 85 ms. Both arms trail behind with the head close to level. On exit the front hand sweeps down to brace, then the hips rise as the feet return to the stride over 240 ms. An airborne dodge keeps the upper body action and leaves elevation to the jump.

In `src/footwork.ts`, two-bone inverse kinematics adjusts each thigh and shin while preserving the boot angle. The floor offsets use the distance from each rig’s toe and ankle joints to its skinned soles. During a planted ground cast, slam or blast, the rear toe anchors in the fighter’s local space. The leading foot lifts and steps out. Both knees turn outward as the hips move over the front leg. Starting a run releases the anchors.

In `src/roster.ts`, lower-body tracks keep the stride while the upper body blends between locomotion, casting and hit reactions. The model turns into lateral movement while the spine turns back toward the aim direction. The mixer limits sudden turns during transitions to 1,380 degrees per second.

In `src/posture.ts`, each fighter has a distinct guard height, shoulder turn and breathing rhythm. The neck and head share the correction that keeps the eyes on the aim line as the body turns. A change of direction shifts weight through the spine. The shoulders counter the running stride and the arms split at the apex of a jump. The source rigs have no independent hair or clothing joints. Cael and Varr each have a separate scarf end in `src/scarf.ts`. Its root follows the neck. Eight sections of fixed length follow the neck with damped angular springs. The hem responds more slowly than the collar. Turning, accelerating, jumping and casting change the pitch and twist. The fabric is free to cross other geometry. The animation lab records the section transforms along with the pose. The flutter has its own clock and can change slightly when a recorded loop wraps.

In `src/reaction.ts`, an impact bends the spine in the knockback direction. The chest and head follow, then the fighter braces and settles over 0.36 seconds. The arm guard samples the shared hit clip. Recoil scales with the launch force and eases off during a cast so the spell hand can still reach its release point. A chilled fighter hunches and shivers. Burn ticks pull the shoulder back and shock lifts the hands in short jolts. The status animations leave the legs free to follow movement and ease out during a cast.

In `src/casting.ts`, each gesture samples its draw, extension, hold and recovery from the shared library. Slams and blasts gather longer before release. Cael and Sola hold a lower stance through the blast, turning into the raised right palm while the left hand trails behind. Beams sustain the extended pose longer. The overhead cast eases into a slow reach near its apex. The isolated preview adds 170 ms. In combat the downswing and recoil land at the mark’s expiry, at 650 ms for Vortex, 840 ms for Storm or 1,200 ms for Meteor. The free arm trails behind, then the raised palm sweeps across the body as the knees bend. The slam spends slightly longer winding up and reaches its low pose at 27% of the gesture. Chaining casts captures the current joint angles and hip position and blends into the next gesture over its first 17%. A planted cast uses its authored hip turn. A moving cast carries the missing hip turn into the spine. At release the right shoulder turns by the angle needed to bring the wrist close to the shot line, limited to 35 degrees. The free elbow bends as a counterweight while the casting hand rises and settles after release. A short streak connects the release point to the center bolt through the first part of its flight. The sweep traces a rising crescent from the palm. The crescent grows as the elbow extends and tapers before recovery. Each palm leaves up to 111 ms of motion in world space. The primary wrist trail narrows after the throw so the projectile remains easy to follow. Teleports and new gestures break the trail.

A primary attack lasts 580 ms. The first 100 ms include a quick shoulder turn, an elbow tuck and a forward snap. The extra 140 ms go into recovery. The palm reaches its release pose at 101 ms. The rear foot pivots in place while the leading boot lifts and steps outward. Varr and Nyx open with a low stance and a rising sweep. The other four open with a forward palm that pulls down and back. A second shot within 410 ms of the base cooldown uses the opposite motion. An intervening spell pose resets the pair. This sequence affects the rig and palm effects only. It has no damage bonus, input lock or cooldown changes.

After release the firing elbow bends first, followed by the upper chest and spine. The neck compensates to keep the face on target. Two-handed bursts have a stronger impulse, and a slam rebounds upward. Overhead spells kick on the downswing. Ward, Mend, Blink and physical dodges skip this effect. Recoil only moves the upper skeleton and leaves aim, camera, movement, damage and cooldowns unchanged.

Meshy rigs can use different finger axes and labels. At load time the shared tracks stop at the wrists. In `src/hands.ts`, each rig uses knuckle positions to order the digits and its own bind rotations to prepare open and curled poses. After each mixer update, wrist angles stay within limits and the fingers curl for running and open for casting.

Run `node src/motion.test.ts` to check geometry budgets, rig independence, floor contact, joint motion, knee deformation, running jumps, aim reversals and planted casts at 30 and 144 Hz. Run `node tools/render-check.mts` against the dev server to exercise all six fighters and two duplicate seats in the arena.

## Casting references and timing

These public examples informed the timing and staging. All new poses and effects use Riftveil’s existing skeletons, code and shaders. The build includes no footage, textures or clips from the studies.

- [Last Epoch’s animation breakdown](https://forum.lastepoch.com/t/making-skills-feel-more-responsive/17085) shows how a shorter anticipation and a longer follow-through preserve the gesture of a quick skill. The front hand sights the target, the rear elbow folds and the chest unwinds as the lead knee bends.
- [DeepShallow’s eight-direction magic study](https://deepshallow.itch.io/8-directional-isometric-magic-animation) shows why the hands need separate silhouettes. Riftveil uses a raised throwing hand and a lower guide hand for a two-handed gather. The guide arm opens away from the release.
- [Kurtis Paddock’s Mage Attack](https://www.thebrokentangent.com/process/2019/9/17/d3ouga1i2zj1gfpxy7nyjs6cw7wqp8) helped shape the high reach and the drop through the hips. [Animation Mentor’s spell tutorial](https://www.animationmentor.com/blog/tutorial-how-to-magic-spells-power-ups/) informed the wrist arc and the change from a cupped hand to splayed fingers.
- [Kevin Leroy’s VFX breakdown](https://80.lv/articles/constructing-vfx-worthy-of-league-of-legends), [Real Time VFX’s projectile study](https://realtimevfx.com/t/anatomy-of-a-league-of-legends-missile-part-1-creating-areas-of-focus/11614) and [Riot’s visual effects lessons](https://www.riotgames.com/en/artedu/visual-effects) informed the hierarchy of a bright leading shape, a thinner directional wake and a short impact accent.

## Hand, flight and impact

The simulation starts shots on input. A hand position measured in millimetres in each rig’s wrist space drives the palm glow, hand trail, flash and projectile source. Iria and Nyx gather their beam between both hands. Other bursts use the leading hand. Area damage stays centered on the caster or the selected target.

`src/launch.ts` records the posed hand in world space at release, including jump height. A primary’s projectile grows from this point and catches the simulated trajectory over 105 ms. During this transition the trail points back to the release and stops there. The three Salvo lanes share one origin. Reflections begin fresh trails, and a new cast, teleport or turn leaves existing shots in place. A close hit or block can occur before the projectile travels visibly. Its event includes the original bolt ID so the renderer can draw an 88 ms streak to the contact even when a guest never received a frame with that shot.

Each primary uses a distinct core, orbit and wake. On contact the solid core disappears and the remaining wake contracts and fades over 135 ms. Gale has its own wider dissipation. At longer viewing distances the first impact shards spread farther and the central spark grows briefly.

A single mesh per fighter draws the floor seal, converging strands, sparks and release ring. The light on the skin follows the palm. The floor seal fades as the caster leaves the ground. Reduced motion dims the light and slows the rotation. Overhead attacks send a spark from the raised palm to the ground mark. Its starting point stays fixed when the caster moves away. The mark’s center brightens as its timer expires. Movement, cooldowns and target selection remain under simulation control.
