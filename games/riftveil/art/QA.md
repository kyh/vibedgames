# Eight-player test results

## Automated combat

The suite now includes 186 tests covering combat, motion, presentation, shoulder deformation and rendering. Across six fighters the tests equip all 720 ordered kits and exercise each of the 2,160 possible Q, E and R casts, including their cooldowns and effects. The simulation tests cover manual aim, grazing hits, projectile impact order, misses, stationary dash, ground targeting and spectator handoff. They cover simultaneous dash priority, reflection, knockback and recovery, round and match progression, draw replay, eight independent seats, multi-target Nova, all possible winners, bot leading and upgrade persistence. A reviewer also ran a 17-round progression and verified bystander interception.

## Elemental effects

| Effect | Spells                                                   | Result                                                                            |
| ------ | -------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Burn   | Salvo and Sunburst for 1.5 s, Blast and Meteor for 2.5 s | Lose 1 HP every 0.5 s. A dodge can avoid a tick.                                  |
| Chill  | Shard and Vortex for 1.2 s, Frost for 2 s                | Movement speed falls by 30%. Dash and knockback keep their normal speed.          |
| Shock  | Storm for 2 s                                            | Attacks recharge at half speed. Movement and support abilities recharge normally. |

Separate effects can coexist. A second application of the same effect refreshes the duration up to the longer of the two timers. Burn keeps its tick schedule. Ward clears all three. Knockouts and new rounds reset the timers.

The simulation tests check actual hits, overlapping burns, reflected damage, lethal ticks, immunity, cleansing, guest prediction, host transfer and round resets. A separate run completed five eight-bot matches over 27 rounds with 145 simulated host transfers through serialized game state. The three-slot build uses room version 6. Clients send five input buttons and can choose one of four upgrades. The host computes cooldowns and sends them to clients in world snapshots.

Chromium tests verified that the three HUD countdowns appeared together and cleared at 960 × 540, 390 × 844 and 844 × 390. The eight-fighter render check starts a practice match and captures the page with all three conditions active and the Meteor timer halfway through its countdown. It checks that the bar tracks fractional health while the label rounds up, the countdown stays anchored at its left edge and expired effects disappear.

## Fighter motion

The grounding test measures toe and heel height in world space for all six rigs, including partial corrections and facing changes. The shoulder tests measure edges with any nonzero shoulder, upper arm or forearm influence at either endpoint. A dodge test checks that the elbow bends relative to its animated pose.

Three checks exercise the casting pass. All six rigs hold the hand above the head and finish the swing on each of the three mark timers. The palm light follows a moving hand, dims with reduced motion and clears on interruption. The overhead arc keeps its release point when the fighter blinks. Two independent frame reviews covered the side view, the player camera and wide attacks. They led to a tighter throw, a shorter wrist trail, synchronized overhead impacts and a brighter contact burst at range.

A separate run sampled the first stationary shot of each fighter at 30, 60, 120 and 144 Hz. Between the frames nearest 117 ms and 190 ms, the wrist pulled back by at least 11 cm along the aim line and the throwing shoulder moved back by at least 5.8 cm. The rear toe moved less than 1 cm across the floor over the first 400 ms. On all three overhead attacks, the hand was at least 36 cm above the head roughly 215 ms before impact and at least 25 cm below it on the first frame at or after impact.

Animation Lab covers 102 actions across the roster, including double jumps, two Blink users and four Ward users. Release tests check the reach of the hand on all six rigs and during running and strafing.

The latest Animation Lab sweep recorded 10,183 passing checks across those 102 actions and zero failures. The lab marked 131 foot contact or loop checks unavailable. A separate test samples both toes at 240 Hz to catch short contacts, including fast retreats. During each contact, the planted toe stays within two centimetres of its starting position. Additional tests cover running into cover, landing compression, chaining casts and the raised arm on a two-handed blast.

At 30 and 144 Hz, each rig fires again at its base cooldown. The tests check rear toe drift below two centimetres, the palm on the shot line at 101 ms, a difference of at least 33 centimetres between the follow-through heights and a return to the opening motion after a pause. The directional dodge test checks the width of the split stance, hip compression and recovery in four directions. A recoil test checks for a rising wrist and a retreating shoulder after release at 30, 60 and 144 Hz. A second test compares the offensive burst with the same gesture used for Mend, including their return to the same pose. Two fresh reviewers used 60 fps frame sequences to assess the transitions. Their observations led to opposite follow-throughs, a crescent linked to the hand and a less obstructed view of the face during guard and blast poses.

The knee speed test samples forward, diagonal, lateral and backward movement plus jumps at 120 Hz. It keeps both knees below 1,440 degrees per second. Each fighter tests both wrists and all 30 finger joints during running, casting and recovery. In a sampled running stride, the tests measure edges near the knees against the bind mesh, check for stray triangles and flag excessive stretching. The roster must stay below 4 MiB with no more than 30,000 triangles per fighter.

A separate check sampled 70 frames per fighter during running, lateral movement and jumping. It measured edges longer than one centimeter within 13 centimeters of knee height. The maximum sampled stretch on Varr fell from 2.40× to 1.61× the original edge length. Sola and Ren both finished below 1.81×. Their loose trousers can still stretch near the upper inseam during wide strides. The 483,084-byte shared animation GLB matched the earlier pack byte for byte.

Fresh reviewers compared rendered motion with the reference in several passes. Their feedback led to a push through the supporting foot at takeoff, a deeper landing, a wider recovery step, a planted pivot and a longer overhead charge. In a final blind comparison, the reviewer preferred the wider recovery step on both pairs sampled.

The presentation tests sample fixed-rate motion on simulated 90, 120 and 144 Hz displays, as well as playback from 25 Hz network packets. Rendered positions interpolate between simulation ticks. This can add up to one 60 Hz tick of visual latency locally. Aim and combat events remain current.

## Impact feedback

A turning cast must keep its palm streak connected to the moving projectile until contact. A separate test checks the trail at high refresh rates and verifies that it breaks on teleport. The eight-fighter render check also fails if Three.js reports a shader error.

Tests verify that Nova produces separate knockback directions for each target, that guest snapshots preserve the force and that protected fighters take no hit. The six rigs are checked for opposite flinches, force scaling, recovery and the ability to release a bolt while airborne and under attack.

A controlled Chromium fight showed Varr taking a light hit from the right and a heavier hit from the left. The directional marker changed sides, red damage values matched the health bar, and the marker cleared after recovery. A hit dealt to an opponent showed a gold number without triggering the incoming damage marker.

With reduced motion on in phone emulation, two simultaneous 9-point hits displayed a single −18 beside Varr at 390 × 844. At 844 × 390, Vortex pulled him toward the marked point. Both tests showed the direction marker without a red screen flash.

## Cover and mobility

Regression tests check air boosts, Blink across cover, delayed and fractional acknowledgements from the host, permanent cover, three-hit crystals, aimed strikes behind cover, dash prediction through debris, airborne dodges, landing vulnerability and bot reactions. They also check short analog inputs and guest escape taps when a press and release arrive together. A held key cannot spend the reserve charge until the player releases and presses again.

Chromium checks exercised a double jump and Blink with touch input, swapped Ward onto Q and verified a rank increase in the next round. The upgrade panel fit 360 × 780, 390 × 844 and 844 × 390 viewports. Additional checks exercised Space and Shift in practice and touch buttons in portrait and landscape emulation. Controlled combat frames showed the view behind a pillar, jump phases, crystal damage, shattering and the escape prompt.

## Three-spell selection

Chromium showed all six heroes, all six of the active hero’s spell cards and the lock-in action on one screen at 13 viewport sizes from 320 × 568 to 1920 × 1080, including landscape phones. The picker remembers unfinished choices per fighter. The third slot uses R, the right bumper or the fifth touch icon. Jump has a separate button. Offline Chromium checks exercised Nyx’s Meteor and Jump independently on touch, plus Cael’s Ward from R and its upgrade with the 4 key. The pause test verifies that the first Resume click removes the overlay.

A local two-client match verified the room protocol, the roster and both custom kits. The host used Varr with Ward on R and the guest used Nyx with Meteor on R. Both clients recorded both casts and the matching cooldowns. The first test isolated the network logic with drawing disabled. Fully rendered attempts under load timed out, including one during a host switch. A separate run at reduced pixel density and display rate passed with WebGL enabled and the correct cooldown visible on each client.

## Earlier manual aim and selection

A two-client relay match confirmed that a right-side touch drag changed facing without moving the guest, and the host received the guest’s ground cast at the indicated range. In Chromium, a standalone practice match with external requests blocked equipped Varr with Meteor and Recoil, then cast Meteor with Q. Eight live clients rendered the game at reduced pixel density and presentation rate. The tournament used all three fighters. Each client verified its own assigned kit and seat. All eight agreed on three scored rounds and reset for a rematch. Seat 6 held host authority at the rematch. An embedded browser match verified keyboard aim and casting after clicking Resume following a wrapper pause and after a second pause and resume via Escape.

## Earlier live relay checks

- Eight isolated clients with graphics stubbed agreed on all three scores and reset for a rematch. Seven guests moved backward into lava. This checks inputs and scoring rather than competitive balance.
- A rendered run reached the same 3–0 outcome on all eight clients at reduced test resolution and presentation rate. The original-host rematch locator then timed out. It was not established which client held authority when that happened.
- The game now updates round controls independently of WebGL presentation and follows current host ownership. The revised relay harness finds the current host. With graphics stubbed, all eight clients agreed on the winner, then the original host was deliberately closed. Seat 7 started a rematch and all seven remaining clients reset.
- Two rendered clients with six bots reached the results screen from a controlled final knockout. The current host clicked Rematch. Both clients verified a return to round one with zero scores.
- In a separate mid-match transfer, combat continued and the guest kept its active seat. A late join occupied slot 3 while slot 2 was disconnected.

## Visual and audio checks

The art review used 1280 × 720 sampled combat poses plus the 840 × 500 HUD. All ten MP3 files decoded. The isolated single-file build entered combat in Chromium with external media requests blocked. The single-file build also ran an eight-fighter practice match with touch emulation and reduced motion at 844 × 390. Tapping Nova triggered the cast and started its cooldown. Managed Chromium blocks direct file navigation, so these tests supplied the HTML as the navigation response.

## Lighting and performance

Use `node tools/lighting-check.mts desktop 6` and `node tools/lighting-check.mts mobile 3` against the development server. Set `TEST_URL` if the server runs on another port. The eight-fighter scenario samples the opening formation, crossfire, spell targeting, Nova and an impact. The simulation advances to a fixed tick, then the renderer draws two warm-up frames before sampling. Each draw includes shadows, the mirror, the main camera and any finishing passes. Reading one pixel waits for GPU completion. The test reports shader errors.

These figures compare the previous combat build and the lighting pass in Chromium with SwiftShader. Each entry averages the five scene medians. Mobile uses a touch viewport with a device scale factor of one. Floating rock positions, particles and the number of live transients can vary with the creation of rendering objects. Compare at the same viewport and round count.

| View              | Draw calls before → after | Triangles before → after | Frame time with readback before → after |
| ----------------- | ------------------------: | -----------------------: | --------------------------------------: |
| Desktop 960 × 540 |             488.5 → 324.7 |        797,884 → 426,516 |                        1,872 → 1,345 ms |
| Touch 412 × 780   |             293.2 → 231.2 |        788,414 → 421,274 |                            634 → 475 ms |

The impact scene still costs the most. Its desktop median dropped from 735 to 580 draws, with 638,151 triangles remaining. The mobile median dropped from 440 to 382 draws. These short software-rendered runs indicate submission cost and the direction of the timing change. They cannot establish hardware frame rates.

## Combat visibility and frame pacing

Run `node tools/lighting-check.mts desktop pace` and `node tools/lighting-check.mts mobile pace` separately with a fresh development server. Close other rendering tests first. Each run warms up for five draws and then records 46 consecutive animation frame intervals. Every measured draw advances the same eight-player fight by three simulation ticks. Animation deltas use the normal 180 ms cap. The harness measures time between callbacks without screenshots or pixel readback. It exercises the arena renderer and projected labels, while the menu and normal input loop remain inactive.

These single-run results compare the lighting build with the combat visibility pass on Chromium SwiftShader. The median absolute difference between adjacent intervals measures frame-to-frame variation. The 95th percentile tracks long frames. Lower values are better for both. Software rendering forced the most aggressive quality setting. The desktop drawing buffer dropped from 960 to 720 pixels wide and touch from 412 to 338. The HUD stayed at native viewport size.

| View              | Median interval |  95th percentile | Median adjacent difference |  Median draws |  Median triangles |
| ----------------- | --------------: | ---------------: | -------------------------: | ------------: | ----------------: |
| Desktop 960 × 540 |  1,334 → 745 ms | 1,956 → 1,256 ms |             98.1 → 60.6 ms |     226 → 129 | 361,775 → 189,417 |
| Touch 412 × 780   |    425 → 249 ms |   1,001 → 606 ms |             47.9 → 39.4 ms | 183.5 → 102.5 | 357,168 → 184,735 |

### Review follow-up

The follow-up compared commit `857978940` with the updated renderer on Chromium SwiftShader. The 46-frame runs above include the transition into the lowest quality tier. Median draws fell from 129 to 122 on desktop and from 102.5 to 97 on touch. Frame intervals were mixed. The desktop median went from 801 to 767 ms and its 95th percentile from 1,465 to 1,986 ms. Touch went from 277 to 345 ms at the median and from 738 to 844 ms at the 95th percentile.

A second test isolated rendering cost after the transition. It ran both builds in one browser with the same seeded inputs as `lighting-check.mts`. Each build warmed up for nine draws at tick 142. The test then alternated which build drew first for 24 pairs at ticks 148 through 286, stepping by six. Each draw used a fixed 180 ms animation delta and ended with a one-pixel readback. The drawing buffers were the same size in each pair.

| View              | Median render time with readback | Median draws | Faster frames |
| ----------------- | -------------------------------: | -----------: | ------------: |
| Desktop 960 × 540 |                     790 → 454 ms |  125 → 116.5 |      24 of 24 |
| Touch 412 × 780   |                     305 → 216 ms |   101.5 → 95 |      23 of 24 |

The lowest desktop tier disables multisampling on the HDR target while preserving bloom and grading. Higher tiers restore four samples. Stone uses fourfold anisotropic filtering on desktop and standard mipmaps on touch. Check thin edges and distant floor details on physical devices before drawing conclusions about visual quality or frame rate.

The practice replay uses a separate input sequence and fixed time steps. Check Cael’s foot ring during Nova, then the opposing Meteor countdown, Dash availability and the warning clearing before impact. The clip demonstrates combat timing and visibility. Use the live test above for performance.

## Limits

The cloud computer used software rendering. These runs do not establish target framerate on a gaming PC or phone, physical touch input, subjective speaker balance or performance across residential networks. No public deployment was made.
