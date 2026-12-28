# Fighter movement

Each fighter uses the same contact solver with a different tempo. The rig blends walk into run as input increases and blends the forward or retreat profile into strafe as the direction changes. This keeps a short diagonal step from inheriting the full stride of a sprint.

| Movement           | Base steps/min | Stride at example speed | Torso pitch bias | Stance per foot |
| ------------------ | -------------: | ----------------------: | ---------------: | --------------: |
| Walk at 1.18 m/s   |            132 |                  1.07 m |     4.3° forward |             59% |
| Run at 5.6 m/s     |            206 |                  3.26 m |    14.0° forward |           20.5% |
| Retreat at 5.6 m/s |            224 |                  3.00 m |        5.8° back |           21.8% |
| Strafe at 5.6 m/s  |            236 |                  2.85 m |     5.0° forward |           20.8% |

A stride runs from one contact to the next contact of the same foot. Its length is speed times 120 divided by cadence. Cael uses the base tempo. Varr, Iria, Sola, Ren and Nyx use factors of 0.962, 1.045, 1.063, 1.019 and 1.035. Pitch scales with speed and blends with the captured animation. Reach limits shorten stance to avoid straightening a knee beyond its range. Jump and dash use the combat clock, independent of cadence.

## Anatomy and timing

- [Souza's running analysis](https://pmc.ncbi.nlm.nih.gov/articles/PMC4714754/) describes cadence, knee flexion in stance, hip extension and trunk lean. The foot solver fixes a world contact, solves the thigh and shin with two-link inverse kinematics, then blends toward a hip swing and knee fold during recovery. The boot returns to its landing angle before support.
- [Pontzer and colleagues](https://pubmed.ncbi.nlm.nih.gov/19181900/) describe coupling and phase lag between the pelvis, shoulders and arms. Pelvis yaw drives counter-rotation in the trunk. The head compensates for the combined rotation. The elbow oscillator trails the shoulder by 40 ms. Shoulder, forearm and hand filters use progressively slower responses.
- [Shoulder motion](https://doi.org/10.1186/s12891-020-03665-9), [elbow motion](https://pmc.ncbi.nlm.nih.gov/articles/PMC6555111/) and [wrist deviation](https://doi.org/10.1177/147323000403200315) informed the rig limits. The 158° shoulder rotation envelope, 143° elbow flexion, 145° knee bend, 32° wrist flexion and 15° wrist deviation are animation choices. Cadences and timing are tuned to the arena speed and stylized proportions.

## Regression checks

Run `node src/motion.test.ts` from the game directory. The tests exercise the imported clips and the actual runtime bones across all six characters. They measure support-foot travel in world space, head rotation, frame-to-frame quaternion change, shin clearance during lateral travel, ankle continuity on sudden stops, matching poses one complete cycle apart, and joint limits during casts. Stop and reversal tests cover 24, 60 and 120 Hz motion sampling. The full rig loop checks use 80 samples per stride.
