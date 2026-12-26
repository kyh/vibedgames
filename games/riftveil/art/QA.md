# Eight-player test results

## Automated combat

All ten simulation tests passed. They cover simultaneous dash priority, reflection, knockback and recovery, round and match progression, draw replay, eight independent seats, multi-target Nova, all possible winners, target cycling and upgrade persistence. A reviewer also ran a 17-round progression and verified bystander interception.

## Live relay

- Eight isolated clients with graphics stubbed agreed on all three scores and reset for a rematch. Seven guests moved backward into lava. This checks inputs and scoring rather than competitive balance.
- A rendered run reached the same 3–0 outcome on all eight clients at reduced test resolution and presentation rate. The original-host rematch locator then timed out. It was not established which client held authority when that happened.
- The game now updates round controls independently of WebGL presentation and follows current host ownership. The revised relay harness finds the current host. With graphics stubbed, all eight clients agreed on the winner, then the original host was deliberately closed. Seat 7 started a rematch and all seven remaining clients reset.
- Two rendered clients with six bots reached the results screen from a controlled final knockout. The current host clicked Rematch. Both clients verified a return to round one with zero scores.
- In a separate mid-match transfer, combat continued and the guest kept its active seat. A late join occupied slot 3 while slot 2 was disconnected.

## Visual and audio checks

The art review used 1280 × 720 sampled combat poses plus the 840 × 500 HUD. All ten MP3 files decoded. The isolated single-file build entered combat in Chromium with external media requests blocked. Managed Chromium blocks direct file navigation, so this test supplied the HTML as the navigation response.

## Limits

The cloud computer used software rendering. These runs do not establish target framerate on a gaming PC or phone, physical touch input, subjective speaker balance or performance across residential networks. No public deployment was made.
