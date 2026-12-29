# Eight-player test results

## Automated combat

The suite includes 50 simulation tests and 41 motion and roster tests. They cover the 36 ordered fighter kits and their different cooldowns and effects. The simulation tests cover manual aim, grazing hits, projectile impact order, misses, stationary dash, ground targeting and spectator handoff. They cover simultaneous dash priority, reflection, knockback and recovery, round and match progression, draw replay, eight independent seats, multi-target Nova, all possible winners, bot leading and upgrade persistence. A reviewer also ran a 17-round progression and verified bystander interception.

## Fighter motion

Animation Lab covers 100 actions across the roster, including double jumps and the two Blink and Ward users. Release tests check the reach of the hand on all six rigs and during running and strafing.

The knee speed test samples forward, diagonal, lateral and backward movement plus jumps at 120 Hz. It keeps both knees below 1,440 degrees per second. Each fighter tests both wrists and all 30 finger joints during running, casting and recovery. In a sampled running stride, the tests measure edges near the knees against the bind mesh, check for stray triangles and flag excessive stretching. The roster must stay below 4 MiB with no more than 30,000 triangles per fighter.

A separate check sampled 70 frames per fighter during running, lateral movement and jumping. It measured edges longer than one centimeter within 13 centimeters of knee height. The maximum sampled stretch on Varr fell from 2.40× to 1.61× the original edge length. Sola and Ren both finished below 1.81×. Their loose trousers can still stretch near the upper inseam during wide strides. The 483,084-byte shared animation GLB matched the earlier pack byte for byte.

## Impact feedback

Tests verify that Nova produces separate knockback directions for each target, that guest snapshots preserve the force and that protected fighters take no hit. The six rigs are checked for opposite flinches, force scaling, recovery and the ability to release a bolt while airborne and under attack.

A controlled Chromium fight showed Varr taking a light hit from the right and a heavier hit from the left. The directional marker changed sides, red damage values matched the health bar, and the marker cleared after recovery. A hit dealt to an opponent showed a gold number without triggering the incoming damage marker.

With reduced motion on in phone emulation, two simultaneous 9-point hits displayed a single −18 beside Varr at 390 × 844. At 844 × 390, Vortex pulled him toward the marked point. Both tests showed the direction marker without a red screen flash.

## Cover and mobility

Regression tests check air boosts, Blink across cover, delayed and fractional acknowledgements from the host, permanent cover, three-hit crystals, aimed strikes behind cover, dash prediction through debris, airborne dodges, landing vulnerability and bot reactions. They also check short analog inputs and guest escape taps when a press and release arrive together. A held key cannot spend the reserve charge until the player releases and presses again.

Chromium checks exercised a double jump and Blink with touch input, swapped Ward onto Q and verified a rank increase in the next round. The upgrade panel fit 360 × 780, 390 × 844 and 844 × 390 viewports. Additional checks exercised Space and Shift in practice and touch buttons in portrait and landscape emulation. Controlled combat frames showed the view behind a pillar, jump phases, crystal damage, shattering and the escape prompt.

## Manual aim and selection

A two-client relay match confirmed that a right-side touch drag changed facing without moving the guest, and the host received the guest’s ground cast at the indicated range. In Chromium, a standalone practice match with external requests blocked equipped Varr with Meteor and Recoil, then cast Meteor with Q. Eight live clients rendered the game at reduced pixel density and presentation rate. The tournament used all three fighters. Each client verified its own assigned kit and seat. All eight agreed on three scored rounds and reset for a rematch. Seat 6 held host authority at the rematch. An embedded browser match verified keyboard aim and casting after clicking Resume following a wrapper pause and after a second pause and resume via Escape.

## Earlier live relay checks

- Eight isolated clients with graphics stubbed agreed on all three scores and reset for a rematch. Seven guests moved backward into lava. This checks inputs and scoring rather than competitive balance.
- A rendered run reached the same 3–0 outcome on all eight clients at reduced test resolution and presentation rate. The original-host rematch locator then timed out. It was not established which client held authority when that happened.
- The game now updates round controls independently of WebGL presentation and follows current host ownership. The revised relay harness finds the current host. With graphics stubbed, all eight clients agreed on the winner, then the original host was deliberately closed. Seat 7 started a rematch and all seven remaining clients reset.
- Two rendered clients with six bots reached the results screen from a controlled final knockout. The current host clicked Rematch. Both clients verified a return to round one with zero scores.
- In a separate mid-match transfer, combat continued and the guest kept its active seat. A late join occupied slot 3 while slot 2 was disconnected.

## Visual and audio checks

The art review used 1280 × 720 sampled combat poses plus the 840 × 500 HUD. All ten MP3 files decoded. The isolated single-file build entered combat in Chromium with external media requests blocked. Managed Chromium blocks direct file navigation, so this test supplied the HTML as the navigation response.

## Limits

The cloud computer used software rendering. These runs do not establish target framerate on a gaming PC or phone, physical touch input, subjective speaker balance or performance across residential networks. No public deployment was made.
