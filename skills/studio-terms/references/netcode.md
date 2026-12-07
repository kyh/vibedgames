# Multiplayer and correctness terms

Owner: `multiplayer` (→ `references/architecture.md`). Our model is
**host-authoritative**: one player's page (the host) runs the game and
decides outcomes; the party server relays, keeps time, and runs room services
(claims, tick rooms, interest, limits). Map every term below onto that model;
never build a separate game server.

## Netcode

- **Authoritative server**: one place decides what really happened. Here that
  is the host's page, not a server process. Guests send intents
  (`sendToHost`); the host validates and writes shared state.
- **Client-side prediction**: your own actions apply on your page the frame
  you press, without waiting for the host. Target: zero added input lag on
  your own movement and shots.
- **Server reconciliation**: correct your predicted body against the host's
  copy, compared with where you were at the matching time, never where you
  are now. `Reconciler`: dead zone → nothing, small error → eased over
  ~100 ms, large error → snapped.
- **Rubber-banding (network)**: the visible yank when prediction and the
  authority disagree. Cause: the two sims differ (hitstop, pushes, debuffs the
  guest didn't predict). Fix: run the same rule on both, or deliver it as a
  state edge the guest applies.
- **Entity interpolation**: draw other players slightly in the past, blending
  between the two updates around the render time. `Interpolator`, ~100 ms
  behind for 20–30 Hz senders. Never chase the newest value.
- **Extrapolation / dead reckoning**: guess forward from the last position and
  velocity when updates are late. Keep it short (`maxExtrapolateMs`, ≤ one
  send interval) and off for grid movers (`maxExtrapolateMs: 0`).
- **Jitter buffer**: hold incoming updates long enough to even out uneven
  arrival. `RemoteClock` sizes it from the stream; never hand-tune the delay
  for one bad network.
- **Clock synchronization**: all clients share one time base. Stamp every send
  with `client.serverNow()`; `relearn()` clocks after a reconnect or host
  change.
- **Tick rate**: how often the simulation steps and how often state is sent.
  Targets: sim at a fixed 60 Hz; state sends 20–30 Hz (`FixedRate`); a tick
  room's `tickRate` for lockstep/rollback.
- **Lag compensation / rewind**: the host judges a guest's shot against where
  targets were on that guest's screen (rewind by the guest's interpolation
  delay plus latency), so hitting what you see counts. Cap the rewind at
  ~200 ms so high-ping players can't shoot around corners.
- **Rollback netcode**: simulate ahead on predicted inputs, and when a real
  input differs, rewind to that tick and re-simulate. Needs a deterministic
  sim. Our tick rooms (`tickRate`, `sendInput`, `onTick`) provide the ordered
  inputs. For fighting, pong and other twitch 1v1 games.
- **Snapshot compression / delta encoding**: send only what changed.
  `updateSharedState` patches leaves already; key growing collections by id
  (arrays that change length re-send whole); keep per-tick player state to
  flat primitives; quantise floats you send (positions to cm, angles to
  ~0.5°).
- **Interest management / relevancy**: a player only receives state for what
  can matter to them. `interest: { radius }`, set past the screen edge so
  nothing pops.
- **Bandwidth budget**: written cap per player. Target ≤ ~10 KB/s down per
  player at 20 Hz for an action game; measure in DevTools → Network → WS.
- **Input-to-photon latency**: time from a press to the pixel that shows it.
  Target ≤ ~50 ms locally (≤ 3 frames at 60 fps); remote players add network
  delay plus the interpolation buffer, which is why your own body is
  predicted. Measure with a high-speed camera recording or a timestamped
  frame log.
- **Cheat resistance**: never trust a client about outcomes. The host
  validates every intent (range, cooldown, line of sight); `limits` bound
  player-state fields; private data goes `{ to: playerId }`, never broadcast
  and filtered.

## Correctness

- **Systems correctness**: the game never reaches a state its rules forbid,
  whatever order events arrive in.
- **Invariants**: facts that must hold every tick (HP in [0, max], one owner
  per pickup, score never decreases, a player is in exactly one room state).
  Write them as asserts that run in dev builds and in sim tests.
- **Vacuously true**: a check that passes because it examined nothing (an
  empty list, a selector that matched zero nodes, a bot that never moved).
  Every check also asserts it saw something: plant the fault and see it fail.
- **Race conditions**: the result depends on which message arrives first
  (two players take one pickup). Resolve with one decider: `client.claim`,
  or the host.
- **Atomicity**: a multi-field change lands all at once or not at all (a
  round reset writes every field in one `updateSharedState`, from one
  `emptyState()`).
- **Idempotency**: applying the same message twice changes nothing more
  (events carry an id; "set HP to 40", not "subtract 10"). Needed because
  reconnects replay.
- **Linearizability**: every reader sees one order of writes that matches real
  time. Our relay gives one host's writes in order; don't assume it across
  hosts.
- **Serializability**: concurrent changes end as if applied one at a time in
  some order. The host, applying intents one by one, is the serializer.
- **Eventual consistency**: every client converges to the same state once
  messages stop. Test: after a burst of play, freeze inputs and diff every
  client's shared state.
- **Liveness**: something good eventually happens (a round always ends, a
  match always starts). Every wait has a timeout and a fallback.
- **Deadlock freedom**: no two parties wait on each other forever (host waits
  for all ready, a guest waits for the host's start). Countdowns ignore
  players gone longer than a grace period.
- **Livelock**: parties keep reacting to each other without progress (two
  hosts each handing over to the other). Break ties by a fixed rule (lowest
  id).
- **Starvation**: one player's actions never get served (always loses ties).
  Claims are first come, first served; rotate any other tie-break.
- **Determinism**: same inputs and seed → same result on every machine.
  Required for lockstep, rollback, replays and sim tests.
- **Fixed timestep**: the simulation steps in constant increments (1/60 s)
  from an accumulator, decoupled from render rate; render interpolates
  between steps. Never integrate raw frame `dt` in a deterministic sim.
- **Floating-point determinism**: the same float ops can differ across
  engines and CPUs (`Math.sin`, `Math.pow`, fused ops). For lockstep, keep
  the sim in integers or fixed-point, or use your own trig tables.
- **Large-world coordinates / origin rebasing**: 32-bit GPU floats lose
  precision far from the origin, so close-up geometry and the camera jitter a
  few kilometres out. Keep the camera near (0,0,0): shift the world back when
  the player passes a threshold (~1–2 km).

## Tests

- **Fuzzing**: random or mutated inputs (mashing, random intents, malformed
  messages) run for minutes, failing on any crash, invariant break or stuck
  state. Owner: `game-review` breaker, `playtest`.
- **Property-based testing**: assert a property over many generated cases
  (for any spawn seed, every spawn is on the navmesh; for any input sequence,
  replay equals live). Write as a loop over seeded cases in `node:test`.
- **Golden / snapshot tests**: save a known-good output (a sim's end state, a
  frame capture) and fail on any unexplained diff. Owner: `playtest` → visual
  diffs.
- **Regression gates**: a check that blocks a build when a metric gets worse
  (p99 frame time, bytes before title, a golden diff). Every bug fixed twice
  gets one.
