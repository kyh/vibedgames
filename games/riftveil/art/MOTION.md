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

`public/roster.bin` contains six mesh GLBs in table order and one animation GLB. Each entry starts with a little-endian unsigned 32-bit byte length. The loader uses MeshoptDecoder and native WebP decoding. Seats share geometry, materials and animation clips. Each fighter instance has its own skeleton, gesture poses and mixer.

The Meshy T-pose exports use Mixamo names and finger joints. During asset preparation, merge static helper weights into the nearest animated joint, retain the matching inverse bind matrices and normalize the hip basis for the library. Scale the bind height to 1.8 game units and check floor contact in idle. Each prepared rig has 52 joints.

The knee weights spread the bend across the front of the knee and keep a tighter fold at the back. Sola and Ren use connected cloth regions to keep each trouser leg on its own side. Their waist panels follow the adjacent thigh at the hem and blend into the original waist weights at the belt. Two malformed triangles on Sola and nine on Iria connected distant parts of the mesh. Remove these faces and bind Sola’s headband tails to the head.

The pack uses glTF Transform 4.5.1, meshoptimizer 1.3.0 and Sharp 0.35.6. Remove occlusion and metallic-roughness textures, set metalness to 0.11 and roughness to 0.72, prune unused data, encode base color as WebP at up to 1024 pixels and quality 87, and apply high-level Meshopt compression. The selection atlas uses three columns and two rows of 512-pixel portraits.

## Shared animation library

The original 13-clip library from the animated [Istra Vesper of Observatory](https://opengame.io/gcd/istra-vesper-of-observatory) GLB remains unchanged. Ship these motions only inside the game under the [OpenGame license](https://github.com/opengamehq/game-character-database/blob/main/LICENSE.md). Keep the library out of standalone model downloads and asset packs.

The simulation controls position, aim and jump height. A 0.64-second jump uses the airborne middle 60% of the source clip and blends back into the stride on landing. A second lift samples a shorter section of that clip starting at the current height. The mixer limits sudden turns during transitions to 1,380 degrees per second. In `src/roster.ts`, lower-body tracks keep the stride while the upper body blends between locomotion, casting and hit reactions. The model turns into lateral movement while the spine turns back toward the aim direction. The 3D viewer uses the same fighter factory and follows the head in close-up.

In `src/reaction.ts`, an impact bends the spine in the knockback direction. The chest and head follow, then the fighter braces and settles over 0.36 seconds. The arm guard samples the shared hit clip. Recoil scales with the launch force and eases off during a cast so the spell hand can still reach its release point.

In `src/casting.ts`, each gesture samples its draw, extension, hold and recovery from the shared library. A planted cast uses its authored hip turn. A moving cast carries the missing hip turn into the spine and angles the arm outward so it stays visible. Bolts still fire on input. A short streak from the palm connects that instant launch to the arm reaching forward at about 100 ms. Sweeps have a wider ink arc. Both effects follow the animated skeleton.

Meshy rigs can use different finger axes and labels. At load time the shared tracks stop at the wrists. In `src/hands.ts`, each rig uses knuckle positions to order the digits and its own bind rotations to prepare open and curled poses. After each mixer update, wrist angles stay within limits and the fingers curl for running and open for casting.

Run `node src/motion.test.ts` to check geometry budgets, rig independence, floor contact, joint motion, knee deformation and casting. Run `node tools/render-check.mts` against the dev server to exercise all six fighters and two duplicate seats in the arena.
