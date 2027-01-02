---
name: multiplayer
description: "Add online multiplayer — shared state, per-player state, events, host authority — to a browser game with @vibedgames/multiplayer. Use when people should play together online, or when an online game lags, jitters or drifts apart."
---

# Add multiplayer

Add real-time multiplayer to any browser game with `@vibedgames/multiplayer`.

## Install

```sh
npm install @vibedgames/multiplayer@latest
```

Run it on an existing game too, then deploy again: 0.5.0 and later keep players moving through lost packets (the relay, below), with no code change.

## Two entry points

- `@vibedgames/multiplayer` — framework-agnostic `MultiplayerClient` class (Phaser, Three.js, vanilla JS)
- `@vibedgames/multiplayer/react` — React hooks wrapping the client

## Party host

There is no server to set up or name: a room lives on `party.vibedgames.com` unless the game passes `host`. A page opened with `?offline=1` never dials. That is 0.4.0 and later. On an older version, update it, or pass `host: "https://party.vibedgames.com"` and `party: "vg-server"` to every client and hook, and `host` to every lobby call.

## Core concepts

1. **Shared state** — one copy, all players see the same (game world, score, phase). **Host-only writes.**
2. **Player state** — per-player, owned by that player (position, health, intent flags).
3. **Events** — fire-and-forget messages, broadcast to everyone (explosions, kills, pings).

The **host** (first player) runs authoritative game logic: it is this platform's **authoritative server**, a player's page rather than a server process. If the host leaves, the server promotes another connected player (not by join order); never assume who.

The SDK also ships the netcode pieces every real-time game needs. Use them rather than hand-rolling a throttle or a lerp:

- `FixedRate` — a steady send clock (the **tick rate** of your sends: 20–30 Hz).
- `client.serverNow()` / `client.serverClock` — one clock every client shares (**clock synchronization**); stamp sends with it.
- `Interpolator` — **entity interpolation**: render remote players ~100 ms in the past from those stamps; its `RemoteClock` is the **jitter buffer**, learning each sender's relay delay. Every clock relearns itself when your own connection comes back; `client.hostClock` is the one clock for everything a host snapshot carries, and relearns itself when the host changes.
- `Reconciler` — **server reconciliation** for **client-side prediction**: correct a guest's own predicted body against the host's copy, so it never **rubber-bands**.
- `vg check net` — two clients through a lagged, lossy socket; it measures the **latency** and **jitter** of what each page actually drew for the other, from `__GAME_DIAGNOSTICS__.net`.

The client handles **packet loss** itself. Positions, shared state and events also travel through a **relay** (WebRTC **data channels** through Cloudflare, unordered and never resent), so one lost packet no longer freezes everyone behind it. It is on by default on `party.vibedgames.com` and falls back to the WebSocket where it can't open. Add no WebRTC or **UDP** transport, peer-to-peer library or resend scheme of your own. It is no substitute for `Interpolator`: packets still land unevenly.

And the party server runs the services no single client can do fairly:

- **Claims** — `client.claim(key)`: first come, first served, one hop (pellets, pickups, harvests): the fix for **race conditions** over one item, applied optimistically (**optimistic UI**: eat it now, undo on refusal).
- **Tick rooms** — `tickRate` + `sendInput` + `onTick`: ordered inputs for lockstep and **rollback netcode** (needs **determinism** and a **fixed timestep**).
- **Interest** — `interest: { radius }`: **interest management**; far players stop receiving each other's state.
- **Limits** — `limits: { hp: { min, max } }`: the server drops out-of-range player state (a floor for **cheat resistance**, not a substitute for the host validating intents).

See [references/architecture.md](references/architecture.md) → Throttling, Latency, Races, Lockstep and rollback, Wire budget, Correctness.

## No jitter: the rules

Every online game follows all of these; each one is a bug found in a shipped
example game, and each shows as stutter, rubber-banding or a body that freezes
between packets.

1. **Every body you don't simulate is drawn through an `Interpolator`, on every
   page, the host's included.** The host's sim holds each guest at its newest
   packet; drawing that steps the guest at the send rate and freezes it
   between packets (Kapow! froze guests on the host's screen in 73% of moving
   frames until it interpolated them). Never snap to the newest state, chase it
   with `x += (target - x) * k`, or tween per packet.
2. **A body you do simulate on a fixed step is drawn between its last two
   steps** by the accumulator's alpha, never at the step and never through a
   chase-lerp.
3. **One timeline per sender.** A sender's shots, hit flashes, hp and deaths
   are applied at `interp.renderTime()`, not on arrival, or they land 100–300 ms
   ahead of the bodies they belong to. Host-simulated units, projectiles and
   pickups on a guest share `client.hostClock`.
4. **The host sim runs on a fixed step over wall-clock time** (capped
   catch-up), and a host-simulated guest's inputs are applied at the step they
   were predicted for (a tick number in each intent, buffered on the host).
   A variable step, or inputs applied on arrival, disagree with the guest's
   prediction and show as constant small corrections.
5. **Send on `FixedRate` fed wall-clock elapsed ms**, stamped
   `t: Math.round(client.serverNow())`, and only once
   `client.serverClock.synced` (or offline). An engine's clamped delta loses
   time on a slow page.
6. **Teleports are named, not guessed.** Bump a life/warp counter in the wire
   on respawn and teleport, and `clear()` on it. A distance threshold alone also
   fires on a sender's 300 ms hitch and pops the body.
7. **Push every arrival.** Subscribe to the client and push each update into
   the `Interpolator` as it lands. Reading the newest state once per frame
   drops the rest of a burst, leaving holes the buffer then coasts across
   (flappy-dragons popped 50–190 px until it pushed every update).
8. **A starved body stops.** The host stops a guest's body after ~450–750 ms
   without its inputs, and a guest stops predicting its own after as long
   without the host. A held direction walked through a 3 s outage snaps the
   body hundreds of pixels when the link comes back (moba: 508 px → 10 px).
   Count ticks against the wall clock too: an engine's frame-delta cap ate 55
   ticks on a 2 s host freeze in battle-arena, and every guest input landed
   1.8 s late for the rest of the match.
9. **A new host takes over from what it drew.** On promotion keep your own body
   where you predicted it and ease every other body out from where it was on
   screen; never restart them from stale or extrapolated state.
10. **Measure it, with the network misbehaving.** Publish
    `__GAME_DIAGNOSTICS__.net` and run `vg check net` (Local dev loop, step 4),
    then drop a guest for 3 s, freeze the host's page for 2 s and close the
    host, and watch for snaps and freezes after each. Steady lag alone passed
    games that broke on the first hiccup.

## Room caps (overflow to new rooms)

By default a room is unlimited. Pass `maxPlayers` to cap it; when full, the next player overflows into a sibling room (`{room}~2`, `{room}~3`, …) and the SDK reconnects them there transparently — extra players get a parallel match instead of being turned away.

```ts
const client = new MultiplayerClient({
  room: "arena",
  maxPlayers: 8, // 9th player lands in "arena~2", 17th in "arena~3", …
});
client.room; // the room you actually landed in — "arena" or an overflow sibling
```

`useMultiplayerRoom` takes the same `maxPlayers` option; read the live id off `room.room` for "Room #2"-style UI. Enforced server-side and clamped to `MAX_ROOM_CAP` (64). All clients must pass the **same** `maxPlayers` (ship it in shared config). Overflow rooms are independent worlds (separate host, separate `sharedState`). Omit `maxPlayers` for unlimited.

## Quick match, lobbies, private rooms

For "Play online" without a room code, list rooms in a lobby and quick-match into one:

```ts
import { MultiplayerClient, quickMatch } from "@vibedgames/multiplayer";

const lobby = "bomberman"; // one per game, or per mode
const room = await quickMatch({ lobby, maxPlayers: 4 });
const client = new MultiplayerClient({
  room,
  lobby,
  maxPlayers: 4,
});
```

- `quickMatch` returns the fullest unlocked room with a free seat, or a new room id. Players matching at the same moment land together.
- `listRooms({ lobby })` returns `{ room, players, capacity, locked, meta }[]`, fullest first, for a room browser.
- The host publishes with `client.setRoomInfo({ locked, meta })`; everyone reads `client.roomInfo`. Lock when a round starts, so latecomers get a fresh room instead of joining mid-round, and unlock when it ends. `meta` (≤ `MAX_ROOM_META_CHARS` of JSON) is what a room browser shows; it is host-written, so display it, never trust it.
- Private room ("play with friends"): omit `lobby` and use an unguessable id (`crypto.randomUUID()`) shared as a link. A room takes its lobby from its first player, so a friend joining with `lobby` set doesn't list it.

## Host-only writes (important)

`updateSharedState` is rejected on the server unless the sender is the host. A non-host call is silently swallowed and the server echoes the authoritative `sharedState` back so the optimistic local mirror gets corrected. **Always gate writes behind `client.isHost` / `useIsHost(room)`.**

```ts
// Wrong — non-host's mutation gets reverted, the UI flickers.
client.updateSharedState({ score: client.sharedState.score + 10 });

// Right — every player, the host included, asks; the host's onEvent applies it.
client.sendToHost("score_request", { delta: 10 });

// in the client's onEvent:
if (event === "score_request" && client.isHost) {
  client.updateSharedState({ score: client.sharedState.score + payload.delta });
}
```

The pattern: **intents go up via `sendToHost`, state comes down via `sharedState` patches**. The host validates each intent and writes the result. A guest's intent reaches the host alone; the host's own is handled at once, without a server round trip.

`updateMyState` is _not_ host-gated — players always own their own slot. **The corollary bites: the host cannot use `updateMyState` to mark _other_ players dead/disabled either, because that call only ever writes the caller's own slot.** Cross-player flags (deaths, scores, banned-from-round) belong in `sharedState`.

- **The host sim owes wall-clock time.** Phaser clamps `update()`'s `delta` when the tab is unfocused; a host that integrates `delta` crawls for every guest. Step the host sim from real elapsed time (a fixed-step loop over `performance.now()` deltas), not the engine's delta.
- **Offline (no server) ≠ solo.** A connected host alone in a room is not `connectionStatus === "offline"`; gate bots and start-screen holds on `Object.keys(client.players).length <= 1`, never on being offline.

### `updateSharedState` merges — your "reset" patch must include every field

`updateSharedState(patch)` does `{ ...prev, ...patch }` on the client and the same on the server. Any field you don't mention is carried over from the previous state. This bites hardest on round-restart logic, where you intend to wipe everything but forget one field:

```ts
// Wrong — `deaths`, `winner`, anything else that exists on prev survives.
client.updateSharedState({ grid: newGrid(), bombs: {}, blasts: {} });

// Right — list every resettable field with its empty value.
client.updateSharedState({
  grid: newGrid(),
  bombs: {},
  blasts: {},
  deaths: {},
  scores: {},
  winner: null,
  startedAt: Date.now(),
});
```

Keep a single `emptyState()` factory whose result is pinned with `satisfies SharedState` (so TS errors when you add a field). The function form replaces the whole state instead: `updateSharedState(() => emptyState())` resets cleanly, and any key it leaves out is deleted for everyone.

### Don't read player order before the first sync arrives

`Object.keys(client.players).indexOf(client.playerId)` returns `-1` between `connecting` and the first `sync` message — your local connection has opened but the server hasn't told you who else is in the room (including yourself). If you use the index to assign a spawn point, color, or team slot, both clients race to slot 0 and overlap. Wait for `client.playerId` to appear in `client.players` before deriving anything from order:

```ts
// Wrong — fires on every state change, including before sync.
useEffect(() => {
  const idx = Object.keys(room.players).indexOf(room.playerId!);
  setSpawn(SPAWNS[idx]); // idx is -1 on first tick; you spawn at SPAWNS[-1] = undefined
}, [room]);

// Right — wait until the server has confirmed our membership.
if (!room.playerId) return;
const idx = Object.keys(room.players).indexOf(room.playerId);
if (idx < 0) return; // sync hasn't arrived yet
setSpawn(SPAWNS[idx]);
```

### `initialState` seeds once — runtime-computed worlds seed host-side

`initialState` is applied by the first host of a still-empty room and never re-applied on host migration (≥ 0.2.0), so a promoted guest can't wipe the live round. It must be a static literal, though: a random map or `startedAt: Date.now()` is seeded by the host behind an "already seeded?" guard — see [references/architecture.md](references/architecture.md) → Seeding host-side.

## References

- [references/react.md](references/react.md) — React hooks: `useMultiplayerRoom`/`useMultiplayerState`/`usePlayerState`, targeted + coalesced events, room metadata. Open for a React game.
- [references/engines.md](references/engines.md) — `MultiplayerClient` in a game loop, read-vs-subscribe rule, Phaser and Three.js examples. Open for any non-React game.
- [references/architecture.md](references/architecture.md) — `net/` adapter layer, host-side seeding, offline ≠ solo, throttling (`FixedRate`), reconnection UX (offline fallback, stale host), pause in an online game, latency (`Interpolator` for remotes, `Reconciler` for your own predicted body, `bodyDrive`), lost packets (the relay), claims, tick rooms (lockstep/rollback), interest, limits, the automated two-client check, schema discipline + validation. Open before writing `net/`, and whenever a room freezes, rubber-bands, lags, or resets.

## Local dev loop (two tabs, one room)

1. Run the game's dev server, open it in **two browser tabs** with the same room id (use an incognito window for tab 2 if the game reads per-browser storage). Tab 1 is host.
2. Smoke both directions: move in tab 2, confirm tab 1 renders it; trigger a host write in tab 1, confirm tab 2 receives the patch.
3. **Host migration:** close tab 1. Tab 2 must promote to host and the round must survive (if the world resets here, you're re-seeding on promotion — see Seeding host-side).
4. **Latency pass:** run the net check against the dev server. It opens two headless clients in a fresh room with 40–120 ms of one-way lag on the party socket and 2% of messages held 200 ms (a TCP resend), moves both, and judges what each page drew for the other:

   ```bash
   vg check net http://localhost:5173 --json        # add --loss 0 for a clean network
   ```

   Publish what it compares in `__GAME_DIAGNOSTICS__` (type `NetDiagnostics` from `@vibedgames/playtest`):

   ```ts
   net: {
     id: client.playerId,
     self: me.alive ? { x: me.x, y: me.y } : null, // your own body this frame
     drawn: { [otherId]: { x, y } }, // every other human as you rendered them this frame, off screen too
   }
   ```

   The check turns the relay off, so it judges the harder case: a player whose browser or network can't open it.

   Per page it reports how late the other player's body was drawn, how far off its path, and the share of moving frames drawn **uneven** (speed off by over half) or **frozen**, plus `Interpolator` starvation and how far behind server time remotes were drawn. Smooth is frozen ≤ 5% and uneven ≤ 20%, with the other body **missing** (alive, not drawn) in ≤ 2% of frames; a body that never moved is not judged, so drive it. Exit 0 is smooth; 1 is choppy, stalling or never connected; 3 means it couldn't judge (no `net` diagnostics and nothing drawn through `Interpolator`, or the machine ran a page under 20 fps; with no GPU, as in most containers, add `--no-draw` for a WebGL game: its draws become no-ops and everything else runs). It needs `playwright` in the game project, a `?room=` query param (rename with `--room-param`), play that starts without clicks, and keys from your `window.__GAME_PLAYTEST__` moves (else arrows + WASD). Expect about 300 ms of latency on a clean 80 ms route (two relay hops plus the buffer) and 400–450 ms at 2% loss, where the buffer grows to ride out resends instead of freezing. By hand, the same pass is DevTools → Network → a custom ~200 ms latency profile in one of two tabs, with `relay: false` in the client's options for the test (the profile slows WebSockets, not the relay). Localhost's ~0 ms round trip hides jitter, rubber-banding and event/state races; this is where they show.

5. **Automated two-client check:** a Playwright harness with two headless contexts in one room — run one suite at a time, unique room id per run, `client.destroy()` before closing a context, assert on both clients' state. The full trap list — GPU flags, grace/eviction timing, blips vs leaves, virtual time — is in [references/architecture.md](references/architecture.md) → Automated two-client check.

## Matches that hold up

- **Own actions never wait on the network.** A player's movement and shots
  answer on their own page at once (prediction + `Reconciler`); outcomes that
  matter (damage, kills, pickups, score, doors) are decided by the host.
- **Losing the host keeps the world moving.** Host reassignment is automatic;
  make sure the new host can carry on from shared state alone (no state that
  lived only in the old host's locals), and test it by closing the host tab
  mid-match.
- **Reload rejoins your seat.** Set `keepSeat: true`, go on from
  `client.players[client.playerId].state` when `client.resumed`, and have the
  host call `client.startMatch()` as each match begins, so a seat never carries
  into a new one. Steps in
  [references/architecture.md](references/architecture.md) → Reconnection UX.
- **The host can remove a player** from a private room:
  `client.kick(id, { ban: true })`. Leave it out of quick-match rooms, where the
  host is a stranger.
- **The match never pauses.** A player's menu, settings or idle tab never
  stops other players, timers or spawns. A player in the menu stays in the
  world (spectator or immune), with the world's sound ducked.
- **Count down only when everyone is loaded.** Hold the start until every
  seated player reports the map and every other player's model and gear are
  resident, so nobody appears late or as a stand-in.
- **Fair spawns**: no player spawns in a rival's line of sight, and the seat
  count fits the map's area and the frame budget.

## Bots that fill a lobby

When bots stand in for missing players, they behave like a lobby, not a
script: the room fills gradually and not always to the cap, some leave during
and after the match, names look like real handles, and they move, aim and
miss like people (`3d-action` → `references/enemies.md`). They never fake
speech. Run bots on the host only, as ordinary players written through the
same state paths, so a human joining can take a bot's seat.

## Report what nobody has proven

Multiplayer claims come from real game pages, several at once, through a
throttled network (the 200 ms pass in "Local dev loop"). Every multiplayer
report starts by naming what has **not** been done yet: the deployed URL
played from two devices on different networks, a host dropping mid-match, a
phone in the room. Until then, the feature is "works locally".

## Anti-patterns

- ❌ **Mutating the local mirror directly.** `client.sharedState.score = 100` (or pushing into an array read from it) is never sent, and nothing overwrites it: a patch touches only the leaves that changed, so the edit outlives it and this client's copy drifts from the room's. Write through `updateSharedState`; `structuredClone` anything read from shared state before editing it.
- ❌ **Sending positions as events.** Position belongs in `updateMyState`. Events are for things that _happened_.
- ❌ **Drawing remotes at their newest value.** Snapping, per-packet tweens and exponential "chase the latest" lerps all show network jitter as stutter. Stamp sends with `t: client.serverNow()` and render through `Interpolator` (never on `client.serverClock` with a fixed delay — a stamp arrives a whole relay late). This includes the host: its sim holds guests at their newest packet, so the host draws guests through `Interpolator` too.
- ❌ **Correcting host-simulated units toward each snapshot.** Dead-reckoning a steering enemy and bleeding the error in at a rate rubber-bands it on every packet. Interpolate it on `client.hostClock`; only an exact straight-line mover may be drawn from its stamp.
- ❌ **Applying a frame's hp, deaths, shots and fx on arrival** while bodies are drawn 100+ ms back. Queue them by stamp and apply at `renderTime()`.
- ❌ **Letting the host settle races.** A guest's pickup waits a round trip and the host wins every tie. Use `client.claim(key)`.
- ❌ **Making a guest wait for the host to move its own character.** That is a full round trip of input lag. Predict locally and correct with `Reconciler` — against where the body _was_, never where it is now.
- ❌ **`acc = 0` or `frame % n` send throttles.** They drift, alternate gap lengths, or scale with refresh rate. Use `FixedRate`.
- ❌ **Bolting on WebRTC or a peer-to-peer library to beat lag.** The client already sends through a relay that skips lost packets; a second transport brings a second order of events, and peer-to-peer shows players each other's IP address.
- ❌ **Arrays for collections that grow and shrink.** Shared state diffs to the leaf, so a world written every tick sends only what moved — but an array that changes length is re-sent whole. Key collections by id (`units: { u7: {...} }`). Player state is coarser still: `updateMyState` re-sends any object or array key in full on every call, so keep it to flat primitives.
- ❌ **Welding multiplayer into Phaser scene `update()`.** Use the adapter pattern. Single-player should still work after `rm -rf net/`.
- ❌ **No connection-state UI.** A disconnected game looks identical to a frozen one. Render the status.
- ❌ **Freezing a sim whose timers are raw `Date.now()`.** Resume mass-expires every fuse. Pause via an offset sim clock; online, pause = spectator.
- ❌ **Treating broadcast and send-to-one as interchangeable.** `sendEvent("secret_role", …)` + filtering in `onEvent` means every client still _receives_ the payload — anyone can read it in DevTools. Deliver private data with `{ to: playerId }`; the server never sends it elsewhere.
- ❌ **Treating a working local room as proof production works.** localhost is ~0ms RTT on one machine — it hides jitter, races, and reconnection paths. Run the 200ms-throttled pass and play the deployed URL from two devices before calling it done.

## Deploy

`vg deploy ./dist --slug my-game` → live at `https://my-game.vibedgames.com`; the party server is shared infrastructure. See the `deploy` skill for the full flow (use `npx -y vibedgames@latest deploy` if `vg` isn't on PATH).

## Related skills

- `gamepad` (`@vibedgames/gamepad`) — on-screen touch controls (virtual joystick + buttons) so the multiplayer game is playable on phones, not just desktop.
