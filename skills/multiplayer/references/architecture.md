# Architecture patterns

## Adapter layer (recommended for any game past a prototype)

Don't put `MultiplayerClient` directly inside a Phaser scene or Three.js
component. Wrap it in a thin renderer-agnostic adapter so single-player
logic stays untouched and the network surface is one file.

```
src/
  game/         # rendering, input, single-player simulation
  net/
    client.ts   # constructs MultiplayerClient; one place to swap the room
    session.ts  # game-shaped API: setScore, requestSpawn, onPlayerHit
    registry.ts # local entity ↔ remote player id mapping
```

`net/client.ts` — connection only:

```ts
import { MultiplayerClient } from "@vibedgames/multiplayer";

export const client = new MultiplayerClient({
  // No room within 6 s of play: a local room of one (see Offline fallback).
  fallbackMs: 6000,
  onEvent: (event, payload, from) => applyIntent(event, payload, from),
  room: "my-game-room",
});
```

`net/session.ts` — domain verbs, host-only enforcement lives here, not in scenes:

```ts
import { client } from "./client.ts";

export const session = {
  get isHost() {
    return client.isHost;
  },
  get players() {
    return client.players;
  },
  get world() {
    return client.sharedState as { score: number; phase: string };
  },

  // Host-owned writes go through the host: it applies its own intents at
  // once, and a guest's reach it alone. `applyIntent` (the client's onEvent)
  // validates each one and writes the result.
  setScore(score: number) {
    client.sendToHost("set_score", { score });
  },

  // Player-owned writes pass straight through.
  setPosition(x: number, y: number) {
    client.updateMyState({ x, y });
  },
};
```

`net/registry.ts` — bidirectional mapping if your renderer uses local
sprite ids that aren't `player.id`. Lets game code work in renderer-native
ids while the network sees `player.id`.

Why this matters:

- **Single-player keeps working.** Stripping multiplayer = deleting `net/`.
- **One place to fix bugs.** Throttling, reconnection UI, intent validation — all in `session.ts`.
- **Renderer doesn't change.** The Phaser scene calls `session.setScore(10)`, not `client.updateSharedState({...})`.

## Seeding host-side

`initialState` is applied once, by the first host of a still-empty room, and
never re-applied on host migration (`@vibedgames/multiplayer` ≥ 0.2.0). Reach
for host-side seeding instead when the opening world can't be a static literal
— a random map, a `startedAt` timestamp, anything computed at runtime. Guard on
"already seeded?" so a promoted guest, who already holds the live state, never
re-seeds:

```ts
const client = new MultiplayerClient({ host, party, room /* no initialState */ });

const emptyWorld = () => ({
  grid: newGrid(),
  scores: {},
  winner: null,
  startedAt: client.serverNow(),
});
const seeded = (s) => Array.isArray(s.grid); // any reliable "is populated" check

const onChange = () => {
  // First host seeds — an offline client too, as it hosts its room of one. A
  // guest promoted later already holds the live state, so `seeded` is true
  // and the round survives the migration. No client is host before `sync`
  // has delivered the room's state, so a host never seeds over it.
  if (client.isHost && !seeded(client.sharedState)) {
    client.updateSharedState(emptyWorld());
  }
  render();
};
client.subscribe(onChange);
onChange(); // a client created offline has nothing to notify about yet
```

## Offline ≠ solo

Offline (`connectionStatus === "offline"`) means a local room of one, with no
server: the connect fallback below fired, or the game asked for it. A connected
player alone in a room is **online, solo**. Bots, start-screen holds,
"waiting for players" copy and any solo-only rule must gate on the human count,
`Object.keys(client.players).length <= 1`, never on an `offline` flag. Gating
on `offline` gives a connected solo host no bots and an offline player a
"waiting for players" screen nobody can join.

## Throttling

Calls batch per frame: however many `updateMyState` / `updateSharedState` calls
one task makes, each kind leaves as one message, so write state where the code
changes it. A write is read when the batch leaves, not at the call: never write
an object your sim goes on mutating that frame (a live world, an encoder view
over the sim's own objects). It would leave as it stands after the mutation,
under the stamp written before it. Write `structuredClone(world)` or freshly
built objects. The reverse holds for reading: what `client.sharedState` holds
is the room's copy, and a patch touches only the leaves that changed, so an
edit made there (a guest adopting the host's world and stepping it) is never
overwritten and the copy drifts from the room's. Clone what you read before
you edit it.

What costs is the rate. Don't send state every frame. 20–30 Hz is plenty, on a
clock that ignores the frame rate. `frame % 3` sends 48 times a second on a 144 Hz monitor. The other
usual throttle, `acc += dt; if (acc >= 1 / 20) { acc = 0; send(); }`, throws away
the remainder: at 60 fps it fires every 4th frame (~15 Hz) with uneven gaps, and
receivers see the unevenness as stutter. `FixedRate` keeps the remainder:

```ts
import { FixedRate } from "@vibedgames/multiplayer";

const net = new FixedRate(20);
function update(deltaMs: number) {
  if (net.due(deltaMs)) {
    // stamp every send with server time — receivers interpolate on it (see Latency)
    client.updateMyState({ t: Math.round(client.serverNow()), x, y });
  }
}
```

Keep ticking while the player stands still. Unchanged primitives never ride
the wire, so an idle tick costs only the `t` key, and the receiver gets a final
resting sample. Never put a big array or object in a per-tick `updateMyState`:
player state diffs only primitive keys and re-sends every object or array value
whole. Shared state diffs to the leaf — a host writing its whole world each tick
sends only what changed — except that an array which changes length is re-sent
whole, so key growing collections by id.

For input intents (`sendEvent`), prefer **send-on-change**: only emit when the
held-button state flips, never every frame. Send them with
`client.sendToHost(event, payload)`: a guest's reaches the host alone, and the
host's own is handled at once, without the server round trip.

## Reconnection UX

Surface `client.connectionStatus` somewhere visible. A frozen game with
no overlay reads as a bug:

```ts
client.subscribe(() => {
  // "connecting" (first dial) | "connected" | "reconnecting" (seat held) | "offline" | "removed"
  const status = client.connectionStatus;
  showOverlay(status === "connecting" || status === "reconnecting", status);
});
```

**Other players dropping:** a peer whose transport dies keeps their seat for
~30s while the server waits for them to reconnect. During that window
`player.connected === false` — render a "reconnecting…" treatment (dim the
avatar, badge the name), don't remove them; `player_left` firing (the id
vanishing from `client.players`) is the real removal. Treat a missing
`connected` field as connected. Events fired during the window are **not**
buffered or replayed to the dropped player — only their seat and state
survive. A deliberate `client.destroy()` leaves immediately, no grace window,
and so does a tab that closes or reloads (the browser closes its socket with
1001), unless the client set `keepSeat`.

**A reload (`keepSeat: true`, 0.5.0 and later):** the room holds the seat for
60 s (`SEAT_HOLD_MS`) and the same tab gets its player id, state and claims
back. The page itself remembers nothing, so wire all of this before turning it
on:

- On the first connected frame read `client.resumed`. If true, place the player
  from `client.players[client.playerId].state` instead of spawning. Read it
  before your first `updateMyState`, which overwrites it.
- Start every counter you send (life, warp, input number) from the value left in
  that state. Peers and the host ignore numbers they have already passed.
- The page may come back as the host of its own room: read the match from
  `sharedState` before making a new one.
- Hide and stop hitting a body whose `connected` is false. A closed tab holds its
  seat for the minute too.
- The host calls `client.startMatch()` as each match begins. It frees the seats
  of pages that are away, so nobody returns into a match they never started.

**Removing a player:** the host calls `client.kick(id, { ban, reason })`. The
removed client's status is `"removed"` and `client.removal` says why: show it
with a way to another match. A ban lasts until the room empties and is tied to
the browser, so clearing site data gets around it. In a quick-match room the
host is a stranger; show the buttons only in private rooms.

**Your own drop:** keep the game loop running. While the socket is down the
SDK sends no state patches or inputs; on reconnect it sends this player's
latest state and held input. A host nobody replaced meanwhile also re-sends
whatever of its world the server holds differently (keys it deleted included);
anyone else takes the room's world whole, so a host gone long enough to lose
the role loses what it wrote while away. Events and claims made while away do
queue and go out on reconnect, so never stream per-frame state as events.

### Offline fallback

Pass `fallbackMs` and the SDK plays solo when no server answers. If no room
admits the client within that long, it goes offline: a local room of one with
the same API. It is the host, writes apply locally, events and `sendToHost`
loop back to `onEvent`, claims are granted at once, and `serverNow()` reads
the local clock. Don't write stand-ins for an offline game: the client is one.
The example games use 4–8 s.

- **The deadline counts rendered frames**, from the first one after the client
  is created, each worth at most 100 ms. Loading time, a hidden tab and a
  stalled main thread don't count, so a slow boot isn't dropped to solo before
  its socket ever connects. Still, create the client when the game can play,
  not before a long load.
- **Once admitted, a drop is `"reconnecting"`, never a fallback.** The seat is
  held for `RECONNECT_GRACE_MS` while the socket redials; show the overlay.
- **Offline by intent** (a trailer, a solo mode): `offline: true` never dials.
  A page opened with `?offline=1` starts offline without it;
  `isOfflineRequested()` tells a menu to hide its online choices.
- **"Play solo"**: `client.goOffline()` leaves the room (the seat frees at once)
  and plays on from the room's world. Subscribers see `"offline"`.

A new client is the way back online (a page refresh). Tick rooms don't tick
offline: run the sim locally.

### Stale host

The server demotes a host only when its heartbeats stop: they're rAF-driven,
so a **hidden** tab stops pinging and loses host within
`HOST_LIVENESS_TIMEOUT_MS` (6 s). A tab that is throttled but still ticking —
an occluded window, a low-power laptop, a heavy page at 1–4 fps — keeps
heartbeating and stays WS-connected, so the server never migrates: its sim
crawls, guests freeze on the last snapshot, and new players join as guests of a
host that is effectively dead.

Detect it guest-side from the snapshot's own clock. Sample `snap.gameTime`
over ~2 s windows; if the host advanced less than 0.5× real time for 2
consecutive windows, take over: run the sim locally from the last snapshot so
play continues (shared-state writes stay rejected until `hostId` is you). Once
the server promotes you, fold into the normal host path — you're already
simulating; if it promotes someone else, drop back to guest and re-adopt their
snapshots. The cheap variant, when the game has no local sim to fall back to:
surface "HOST CONNECTION LOST — WAITING FOR A NEW HOST" once `snap.seq` stops
advancing for ~4 s, so the freeze reads as a network state, not a crash.

## Pause in an online game

Never freeze a sim whose timers are raw `Date.now()`: sleeping the update loop
stops nothing, every stored fuse/deadline keeps counting against real time, and
on resume they all expire at once. Pause through an offset sim clock instead:

```ts
// simNow() = Date.now() − pausedTotal; holds still while paused, resumes where it stopped.
export const simNow = () => (pausedAt !== 0 ? pausedAt : Date.now()) - pausedTotal;
```

Every sim timestamp (`placedAt`, `nextMoveAt`, round timers, AI cadence) reads
`simNow()`; net heartbeats, connect deadlines and logging stay on real
`Date.now()` — pausing those breaks reconnection. Only the offline sim ever
freezes. Online, pause is **spectator**: the overlay hides input and the local
player parks, but the shared arena keeps running — a host must never stall a
room for everyone because one player opened a menu.

## Latency

Localhost hides latency; a 200 ms room shows it. The rule is **interpolate
remotes, predict yourself**. Make the driver explicit per body, so exactly one
thing advances each body per frame:
`bodyDrive = "sim" | "predict" | "puppet"`.

- `sim` is a body this page simulates: the host's or solo player's own, and on
  the host the units its sim moves. Drawn between its last two fixed steps by
  the accumulator's alpha.
- `predict` is a guest's own body.
- `puppet` is every body this page does not simulate, **on the host too**: a
  client-authoritative game's other players, and every host-simulated unit on
  a guest.

A host that runs every guest's body from its packets still has puppets: it
holds each guest at its newest packet, so drawing that body steps it at the
send rate and freezes it between packets. Kapow!'s host drew guests that way
and froze them in 73% of their moving frames; interpolating them brought that
to 0.1%. Simulate and judge on the newest values; draw through `Interpolator`.

**Remotes (puppets): `Interpolator`.** Never chase the newest value. An
exponential lerp toward it surges on every packet and stalls on every gap, and
snapping or tweening per packet is worse. Every sender stamps its updates with
the room's server clock, `t: Math.round(client.serverNow())`. Receivers push
each update and render about 100 ms behind the moment updates arrive, blending
the two updates that bracket it:

```ts
import { Interpolator, lerp, lerpAngle } from "@vibedgames/multiplayer";

const lerpPose = (a: Pose, b: Pose, k: number): Pose => ({
  x: lerp(a.x, b.x, k),
  y: lerp(a.y, b.y, k),
  angle: lerpAngle(a.angle, b.angle, k),
});
const remotes = new Map<string, Interpolator<Pose>>();
// each frame, per remote player (duplicate stamps are dropped):
let interp = remotes.get(id);
if (!interp) {
  interp = new Interpolator({ lerp: lerpPose });
  remotes.set(id, interp);
}
interp.push(s.t, { x: s.x, y: s.y, angle: s.angle });
const pose = interp.sample(); // undefined until the first update
```

- **Delay.** `delayMs` is the least delay: 100 ms suits 20–30 Hz senders, ~150
  ms 10–15 Hz. The `RemoteClock` measures what the stream needs (each send
  interval plus how late the next update lands) and the buffer grows past
  `delayMs` when that is more: a jittery route, or a device too busy to read its
  messages on time. Never hand-tune the delay up for one bad network.
- **One timeline per sender.** Anything else you draw or apply from a sender —
  its shots, its effects, a hit flash, an hp bar, a death, a status — goes at
  `interp.renderTime()`: queue it by stamp and apply it once render time
  reaches the stamp, never on arrival (battle-arena's guests saw shots spawn
  metres ahead of their casters and hits land before contact). Never at
  `clock.now() - DELAY`: the delay grows with the stream, and a hand-computed
  one drifts off the bodies it belongs to. With no Interpolator to ask, use
  `clock.now(t) - Math.max(DELAY, clock.hold(t, DELAY))`: passing your floor
  lets a new stream's first estimate ease in from where you draw it. Keep those events' stamps out of
  the clock (`observe`): it sizes the buffer from the gaps between the stamps
  it sees, and a shot stamped between two poses reads as one more pose, so the
  buffer comes out too small.
- **Discontinuities.** Call `clear()` on a respawn or teleport, so the entity
  snaps instead of gliding through walls. Name them in the wire: a life or
  warp counter the sender bumps, which the receiver clears on. A distance
  threshold alone also fires on a sender's hitch (300 ms of running is several
  tiles) and pops a body that should glide; if you keep one, set it past what
  a hitch covers. To snap at the right moment rather than early, start a fresh
  `Interpolator` and swap it in when render time reaches the warp's stamp.
- **Which clock.** Each `Interpolator` reads stamps through a `RemoteClock`
  (a private one by default), which learns from arrivals how long a sender's
  updates take to reach you, so the delay only covers jitter. Never render on
  `client.serverClock` with a fixed delay: a server-time stamp arrives a whole
  relay (sender → server → you, often 100–200 ms) after it was taken.
- **Host snapshots.** The host stamps each snapshot with `client.serverNow()`
  too; the units in it share `client.hostClock`
  (`new Interpolator({ clock: client.hostClock, lerp })`), which relearns
  itself when `hostId` changes: the new host's route differs, while its stamps
  carry straight on, so the clock eases onto the new route instead of jumping.
  Don't dead-reckon host units and bleed each snapshot's error in: a steering
  unit rubber-bands on every packet. Only an exact straight-line mover (a
  bullet) may be drawn from its stamp along its line, at render time, and it
  stops once the stream has been quiet ~250 ms.
- **Reconnects relearn themselves.** When this page's connection comes back
  (`reconnecting` → `connected`), the client relearns every live
  `RemoteClock`, since every route to you is new; a clock timed by the old,
  quicker route would run remotes past their newest update until its window
  forgot it (pacman froze rivals about 2 s on a route 400 ms slower). A peer
  coming back from its own drop is a new route only from that peer: relearn its
  clock when its `connected` goes false → true.
- **Stamps before sync.** `serverNow()` reads the local clock until the first
  probe returns. A clock that sees a stamp jump more than an hour ahead takes it
  as a new timebase and restarts, so a sender's early stamps cost only a
  restart; gate sends, deadlines and host timers on `client.serverClock.synced`
  anyway.
- **Grid or step movers.** Stamp each step when it starts, like any other
  update. Never stamp a future arrival time: the clock reads every stamp as send
  time, so a shifted stamp skews every entity from that sender. Set `delayMs` to
  at least one stride plus jitter and `maxExtrapolateMs: 0`. The mover then walks
  each step evenly and never overshoots a tile.

**Own body (predict): `Reconciler`.** The guest runs the real movement code on
local input the frame a key goes down. The host's authoritative copy lags local
time by about one round trip. Comparing it with the body's position _now_
reports a phantom error of speed × latency, which drags a running player
backwards forever. Compare it with where the body was at the matching time
instead:

1. The guest tags each input with a `seq` and remembers when it was sent.
2. The host reports, per guest body, the newest seq it applied and how long it
   has applied it (`ack`, `ackAge`).
3. The guest calls `reconciler.reconcile(x, y, sentAt[ack] + ackAge)`.

Without timing, the host's copy is matched to the nearest point of the recent
path instead. That needs no extra wire data, but it can't see along-track
error until the body stops. Every frame, apply `reconciler.step(...)`'s
correction to the body.

What happens to the remaining error depends on its size:

- **Inside the dead zone:** nothing.
- **Small:** eased out over about 100 ms.
- **Large** (a hit's knockback, a missed collision): applied at once. The jerk
  _is_ the feedback.

Respawns and teleports are not errors: place the body and call `clear()`.

**The host steps on a fixed tick, and applies inputs at the tick they were
predicted for.** Step the host sim from an accumulator over wall-clock time
(1/60 or 1/30 s, catch-up capped at ~0.25 s) and the guest's prediction on the
same step with the same code. Tag each intent with the guest's prediction tick
and apply it on the host at `tick + offset`, where the offset is a small
measured input buffer (a high percentile of lateness, a step of slack),
rather than on arrival: arrival jitter otherwise starts and stops the guest's
copy at different steps from its prediction. Showdown's guests corrected 15%
of snapshot rows with a variable host step and inputs on arrival, and 0.8%
with both fixed.

**The two sims must agree.** Anything the host does to the guest's copy that
the guest doesn't predict becomes a correction the player feels as
rubber-banding. Examples are hitstop freezing every body, a separation push,
a speed debuff, or a stomp bounce. Either run it on the guest too, or deliver
it as a state edge (a `hitSeq` in the row) that the guest applies locally.

**Lag compensation (rewind).** A guest aims at puppets drawn about 100 ms or
more in the past, so a host that tests the guest's shot against where bodies
are now makes the guest miss what they saw. Stamp each shot intent with the
guest's `interp.renderTime()` for the target's sender; the host keeps ~250 ms
of each body's stamped positions and tests the shot against the positions at
that stamp. Cap the rewind at ~200 ms, so a high-ping player cannot hit
someone already behind cover on everyone else's screen.

## Races: claims

Two players reach the same pellet, pickup or harvest in the same frame. Asking
the host to decide costs the guest a round trip and hands the host every tie.
Claim it instead: the server decides first come, first served, in one hop.

```ts
client.claim(`pellet:${i}`); // eat it now, optimistically
// onClaim option: (key, owner) => { if (owner !== client.playerId) undoEat(key) }
client.clearClaims("pellet:"); // host, on a new level
```

A refused claimer alone hears who holds the key; everyone hears a grant. Claims
outlive their owner (an eaten pellet stays eaten) and arrive in the join sync;
`ttlMs` releases a short hold automatically. The host still applies the effect
(score, respawn timer) when it hears the grant: the claim settles who, not what.

## Lost packets: the relay

On a lossy connection a WebSocket holds everything behind a lost packet until
the resend lands. The client gets round this by itself: what players send each
other also goes through Cloudflare on a channel that never waits, and the first
copy to land is applied, once and in order. Write no code for it, and don't add
WebRTC of your own.

- Keep sending positions as state at 15-20 Hz, small. Messages over 12,000
  characters take the WebSocket alone.
- It doesn't speed up claims or tick rooms, which wait for the server's answer.
- With `interest`, a modified client can read positions out of its range.
- Each game has a monthly relay allowance; past it the WebSocket plays on,
  mid-match. So a game must hold up without the relay: keep `Interpolator`, and
  keep passing `vg check net`.
- `relay: false` turns it off, to compare or to save upload.

## Lockstep and rollback: tick rooms

A deterministic game (fighting, pong, RTS) can skip the host entirely: pass
`tickRate`, send inputs on change with `sendInput`, and step the sim from
`onTick({ n, inputs })` — every client gets the same inputs on the same ticks.
The server only keeps time and orders inputs. For rollback, simulate ahead on
predicted inputs (each player's held one) and re-simulate from tick `n` when
`onTick` reports a change you didn't predict. `sendInput(input,
client.serverTick() + delay)` schedules a few ticks ahead to hide latency. A
blip replays the missed ticks through `onTick`; a joiner starts from
`tickClock` and `tickInputs()`, or from a world the host published with its
tick, replayed forward with `tickInputs(t)`. The sim must be deterministic:
a fixed timestep (1/60 s from an accumulator, render interpolating between
steps), no `Math.random()` without a shared seed, no frame-time integration.
Floating-point results can differ across browsers and CPUs (`Math.sin`,
`Math.pow`), so a lockstep sim keeps its state in integers or fixed-point,
or uses its own trig tables; test it by running two copies on the same input
log and diffing every tick.

An input that reaches the server after its tick is moved to the next one, and
a later input from the same player for that tick replaces it: after a stall a
burst of late inputs collapses onto one tick, so a remote body whose input is
its position holds, then jumps. When the path matters, put the tick the input
was meant for (and the gap since the sender's last one) inside the input, and
draw the remote from that rebuilt timeline through an `Interpolator`, as pong
does in `src/net/rival-track.ts`.

## Big worlds: interest

`interest: { radius }` stops the server sending a player the state of anyone
farther away; such players read `visible: false` (hide them, and drop their
`Interpolator`), and come back with their whole state. The host always sees
everyone. Pick the radius past the edge of the screen, so nobody pops in view.

## Bounds: limits

`limits: { hp: { min: 0, max: 100 } }` makes the server drop player-state
patches outside the range. It is a cheap guard against a hacked client writing
nonsense into its own slot, not a substitute for the host validating intents.

Room rules (`tickRate`, `interest`, `limits`, `lobby`, like `maxPlayers`) come
from the first client into an empty room, so every client must pass the same
ones.

## Wire budget

- **Bandwidth budget**: write a cap per player and measure it in DevTools →
  Network → WS. Start at ≤ ~10 KB/s down per player at 20 Hz for an action
  game.
- **Delta encoding and quantisation**: patches already send only changed
  leaves; also round what you send (positions to cm, angles to ~0.5°) so
  idle jitter doesn't count as change.
- **Extrapolation (dead reckoning)** covers late updates only briefly:
  `maxExtrapolateMs` at most one send interval, `0` for grid movers.
- **Input-to-photon latency**: your own press reaches the screen in ≤ ~50 ms
  (≤ 3 frames); remotes add network delay plus the interpolation buffer,
  which is why your own body is predicted. Measure from a frame-stamped
  recording, never by feel.

## Correctness

The host is the one serializer: it applies intents one at a time, so
shared state ends as if every intent ran in some order. These keep that true
under reconnects, migrations and lag:

- **Invariants**: facts that hold every tick (HP in [0, max], one owner per
  pickup, score never decreases, each player in exactly one phase). Assert
  them in dev builds and in the sim tests. A check that saw nothing (an empty
  player list) fails rather than passes.
- **Idempotency**: applying a message twice changes nothing more. Events carry
  an id the host remembers; prefer "set HP to 40" over "subtract 10".
  Reconnects replay.
- **Atomicity**: a multi-field change lands whole: one `updateSharedState`
  from one `emptyState()`, never several writes a reader can see between.
- **Eventual consistency**: freeze inputs after a burst of play and diff every
  client's shared state; they must match. One host's writes arrive in order
  (linearizable for that host), but never assume an order across a host
  change.
- **Liveness**: a round always ends and a match always starts. Every wait has
  a timeout and a fallback.
- **No deadlock**: nobody waits on someone who waits on them (the host waiting
  for "ready" from a guest who left). Countdowns drop players gone past a
  grace period.
- **No livelock**: two clients reacting to each other forever (each handing
  host to the other) break ties by a fixed rule, such as lowest id.
- **No starvation**: no player loses every tie. Claims are first come, first
  served; rotate any other tie-break.

## Automated two-client check

For lag, start with `vg check net` (SKILL.md → Local dev loop): it
already runs two clients in a fresh room with lag and resend stalls on the
party socket (Playwright WebSocket routing, frames delayed but never
reordered), drives both from your playtest moves, and judges each two ways:
what the page drew for the other player (from `__GAME_DIAGNOSTICS__.net`,
lined up against the other page's own position frame by frame: latency, path
error, uneven and frozen frames), and `window.__VG_NET__` — the SDK's count of
`Interpolator` frames drawn past the newest update (starved) or frozen
(stalled), and how far behind server time remotes were drawn. The first catches
a body drawn without an `Interpolator`, which the SDK cannot see. It reports
each page's frame rate and calls a page under 20 fps "too slow" rather than
blaming the netcode; run it with a real GPU when you can. Runs vary: a run where
the players fight, die and respawn has fewer moving frames to judge, so repeat
a surprising result before acting on it.
`--set-state <name>` calls a `__GAME_TEST_HOOKS__` state first, for a game whose
menu stands between load and the room (`active-play` usually starts a solo run,
so it isn't the default).

For everything else, write a harness: two headless browsers in one room, driven
by Playwright. The traps, in the order they bite:

- **Run suites one at a time.** Two headless Chromes starve each other's rAF —
  the host looks frozen and every timing assertion lies.
- **Heavy games need a real GPU and no throttling:**
  `--use-angle=metal --ignore-gpu-blocklist` (SwiftShader runs at ~4 fps) plus
  `--disable-background-timer-throttling --disable-backgrounding-occluded-windows --disable-renderer-backgrounding`.
- **Closing a page or a context is a leave.** The browser closes its sockets
  with 1001, which the server takes as a leave, as when a player closes the
  tab: the seat frees and a new host is elected at once (with `keepSeat`, a new
  host is elected at once and the seat stays for 60 s). To test a drop that
  holds the seat (`RECONNECT_GRACE_MS`, 30 s), blip the socket instead.
- **A "blip" is `client.dropConnection()` then `client.redial()`**: the seat
  is held for `RECONNECT_GRACE_MS`. Close codes `1000` (`destroy()`) and `1001`
  (a page unloading, without `keepSeat`) are leaves and elect a new host
  immediately.
- **Playwright does not throttle background tabs.** To test host migration,
  silence the host explicitly: blip it and keep it away past the 6 s liveness
  window, or close its page, which leaves at once.
- **Concurrent QA agents join each other's rooms.** Use a unique room id per
  run (`arena-${Date.now()}`).
- **`--virtual-time-budget` fast-forwards `performance.now()`**, so the
  connect-fallback deadline expires before the socket connects and the client
  drops to solo. Don't use it against a game with an offline fallback.

## Schema-shape discipline

`sharedState` is the wire format. Keep it minimal:

- ✅ `{ score: 42, phase: "playing", winnerId: null }`
- ❌ `{ explosionVfx: ParticleEmitter, sprite: PhaserSprite, animFrame: 7 }`

VFX, sprite refs, and per-frame animation indices are render concerns —
derive them locally from state changes, don't sync them.

One server-side rule: keys named `__proto__`, `constructor`, or `prototype`
anywhere in a patch get the **whole patch dropped** (prototype-pollution
guard) — don't key state by raw user strings without prefixing.

## Schema validation (optional)

Pass `schemas` to the `MultiplayerClient` constructor to validate state
against a [Standard Schema](https://standardschema.dev) (zod v3.24+/v4,
valibot, arktype…). Outgoing failures block the send (fail fast on your own bugs);
incoming failures drop the patch (other clients' malformed data).

```ts
import { z } from "zod";

const client = new MultiplayerClient({
  room: "arena",
  schemas: {
    sharedState: z.object({ score: z.number(), phase: z.string() }),
    playerState: z.object({ x: z.number(), y: z.number() }),
    onViolation: (v) => console.warn(v.channel, v.direction, v.issues),
  },
});
```

Two rules: schemas describe the **full merged state**, never a partial patch
(validation always runs post-merge — a schema requiring `{x, y}` still passes
when a patch carries only `{x}`), and **empty states bypass** (rooms and
players start `{}` by protocol — model required fields accordingly or seed
via the host). Schemas must be synchronous; async ones warn once and pass.

Event payloads have no schema: check them in `onEvent`. The package exports
small guards for it (0.4.0 and later), so the game needs no schema library:

```ts
import { isJsonNumber, isJsonObject } from "@vibedgames/multiplayer";

if (type === "move" && isJsonObject(payload) && isJsonNumber(payload.x)) {
  moveTo(from, payload.x); // isJsonNumber refuses NaN and infinities
}
```
