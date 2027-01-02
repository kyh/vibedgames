# @vibedgames/multiplayer

Multiplayer for browser games: a framework-agnostic client plus React hooks.
Name a room and state syncs across its players in a few lines.

Rooms live on the Vibedgames party server, `party.vibedgames.com`, unless you
pass `host`, so there is no server to set up. A page opened with `?offline=1`
never dials: its client is a local room of one.

## Install

```sh
npm install @vibedgames/multiplayer
```

Two entry points — pick one:

| Import                          | For                                              |
| ------------------------------- | ------------------------------------------------ |
| `@vibedgames/multiplayer`       | `MultiplayerClient` — Phaser, Three.js, any loop |
| `@vibedgames/multiplayer/react` | `useMultiplayerRoom` and friends                 |

## React quickstart

```tsx
import {
  useMultiplayerRoom,
  useMultiplayerState,
  usePlayerState,
  useIsHost,
} from "@vibedgames/multiplayer/react";

const room = useMultiplayerRoom({
  room: "demo",
});

const [world, setWorld] = useMultiplayerState(room, { score: 0 });
const [me, setMe] = usePlayerState(room, { x: 0, y: 0 });
const isHost = useIsHost(room);
```

- `useMultiplayerRoom` — connect to a room, read players and shared state
- `useMultiplayerState` — sync shared game state (e.g. world, score)
- `usePlayerState` — sync per-player state (e.g. position, health)
- `useIsHost` — is this client the host

## Game-loop quickstart (no React)

The same client the hooks are built on. Read the snapshot each frame; nothing
re-renders.

```ts
import { MultiplayerClient } from "@vibedgames/multiplayer";

const client = new MultiplayerClient({
  room: "demo",
  onEvent: (event, payload, from) => queue.push({ event, payload, from }),
});

// each frame:
if (client.isHost) client.updateSharedState({ tick });
client.updateMyState({ x: player.x, y: player.y });
for (const p of Object.values(client.players)) draw(p);

client.destroy(); // on teardown
```

`subscribe(listener)` + `getSnapshot()` are there if you'd rather push than
poll. Only `/react` imports React, so a vanilla game pulls in no framework.

## Netcode helpers

Three small, framework-agnostic pieces for the parts every real-time game gets
wrong. All exported from `@vibedgames/multiplayer`.

**`FixedRate`** — a steady send clock driven by a variable frame loop. It keeps
the remainder instead of resetting to 0, so a 20 Hz clock fires 20 times a
second at any refresh rate instead of drifting to ~15 Hz with uneven gaps.

```ts
const net = new FixedRate(20);
// each frame:
if (net.due(deltaMs)) client.updateMyState({ t: Math.round(performance.now()), x, y });
```

**`Interpolator`** — snapshot interpolation for remote entities. Senders stamp
every update with the room's server clock (`client.serverNow()`, see [Server
time](#server-time)); receivers render each entity ~100 ms behind the moment its
updates arrive, blending the two updates around it. Motion is as smooth as the
sender's, however unevenly the packets arrive. Keep sending while idle — an
unchanged position costs only the `t` key, since unchanged primitives never ride
the wire.

```ts
import { Interpolator, lerp, lerpAngle } from "@vibedgames/multiplayer";

const remote = new Interpolator<{ x: number; y: number; a: number }>({
  lerp: (p, q, k) => ({ x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k), a: lerpAngle(p.a, q.a, k) }),
});
// sender, at its send rate:
client.updateMyState({ t: Math.round(client.serverNow()), x, y, a });
// receiver, each frame (duplicate stamps are ignored):
const s = player.state;
remote.push(s.t, { x: s.x, y: s.y, a: s.a });
const pose = remote.sample();
// on a teleport or respawn: remote.clear()
```

An `Interpolator` reads stamps through a `RemoteClock`, which learns from
arrivals how long one sender's updates take to reach you — sender to server to
you — so the delay only has to cover jitter. The clock also measures that
jitter: each update must stay the newest until the next one lands, so it tracks
each send interval plus how late the next update arrives (`hold()`, covering 95%
of the last five seconds, by time rather than by update, so bursts count in full). An outage is not jitter: a burst landing over half
a second later than the rest is left out, unless bursts keep coming, so one
stall doesn't double the delay for the next ten seconds. The `Interpolator` renders at the larger of that and
`delayMs`, and the buffer grows on a jittery route, or on a device busy enough
to read its messages a frame late, instead of running dry. Changes slew, the
first measurement included, so playback slows or speeds a little rather than
jumping. After a long gap (a sender idle, or a stall) the entity holds where
it was until one send interval before the next update, and never extrapolates
from that bridged pair, so it cuts to where the sender is instead of
overshooting it. Draw anything else from that sender (its shots, its effects) at
`interp.renderTime()`, so it stays on the same timeline, and keep their stamps
out of the clock: it sizes the buffer from the gaps between the stamps it sees,
so a shot stamped between two poses reads as one more pose and shrinks it.
Entities from one sender (a host's world snapshot) share one clock:
`new Interpolator({ clock: client.hostClock, lerp })`. `client.hostClock`
relearns itself when the host changes: the new host's route differs, while its
stamps carry straight on, so the clock eases onto the new route instead of
jumping (a route over 250 ms slower or faster is taken at once: easing onto one
much slower would freeze remotes for seconds). Every `RemoteClock` relearns
itself when your own connection comes back (`connectionStatus` from
`reconnecting` to `connected`): every sender's route to you is new, and a clock
timed by the old, quicker one would run remotes past their newest update until
its window forgot it, about 2 s of freeze on a route 400 ms slower. A stamp more
than an hour past the previous one (a sender that stamped `serverNow()` before
its clock synced) restarts the clock and buffer rather than skewing them.
Stamps in server time stay continuous across reloads and host changes and mean
the same instant to every client.

Don't render on `client.serverClock` directly: a stamp reaches you a whole relay
(sender → server → you, often 100–200 ms) after it was taken, so ~100 ms behind
server time is usually past the newest update, and remotes stall.

**`Reconciler`** — for a guest's own body in a host-simulated game. The guest
moves its body the frame input happens, and corrects it against the host's copy.
That copy is about one round trip old, so it is compared with where the body
_was_ at the matching time, never with where it is now.

```ts
const reconciler = new Reconciler({ deadZone: 2, snapDistance: 96 });
// guest: tag inputs, remember when they left
sentAt.set(++seq, performance.now());
client.sendEvent("input", { seq, mx, my }, { to: client.hostId ?? [] });
// host: each guest body's row carries the newest seq applied and for how long
// guest, on a snapshot:
reconciler.reconcile(row.x, row.y, (sentAt.get(row.ack) ?? 0) + row.ackAge);
// guest, every frame after moving the body:
const fix = reconciler.step(me.x, me.y, deltaMs);
me.x += fix.x;
me.y += fix.y;
```

Errors inside `deadZone` are ignored, mid-size ones ease out over ~100 ms, and
ones past `snapDistance` (knockback, a missed collision) apply at once.
Teleports are not errors: place the body, then call `clear()`.

**Net stats** — how often remotes ran out of data. Every frame an
`Interpolator` renders is counted; one drawn past the newest update (the next
came too late, so it extrapolated or held) is _starved_, and one held still past
`maxExtrapolateMs` is _stalled_ — a visible freeze — and `delayMs` gives the
median and 95th percentile of how far behind server time remotes were drawn:
the latency a player sees on everyone else. `netStats()` returns the page's
totals. Tooling reads the same numbers, and each live client's room, host flag
and round trip, from `window.__VG_NET__`: `vg check net` plays two clients
under injected latency and resend stalls and judges a game by them, and by
where each page drew the other player (`__GAME_DIAGNOSTICS__.net`, typed in
`@vibedgames/playtest`).

## Model: host-authoritative, last-write-wins

The first player is the host and is the only writer of shared state. Intents go
up (`sendEvent`), state comes down (`state_patch`). The server runs no game
simulation — so keep authority in one place: guests send input, the host
mutates the world. The server does provide what a game cannot do fairly from any
one client: one clock ([server time](#server-time)), first-come arbitration
([claims](#claims)), an ordered input stream ([tick rooms](#tick-rooms)),
[interest management](#interest-management) and [bounds on player
state](#player-state-limits).

If the host leaves (or its tab is backgrounded long enough to stop
heartbeating), the server elects a new one. Design for that: state must live in
`sharedState`, not in the current host's local variables. The room's world and
claims also survive the server restarting mid-session (a deploy): the server
restores them, and a host that kept the role re-sends anything newer.

## Shared state

One object synced to everyone. The object form replaces each key it names and
keeps the rest; the function form returns the whole next state, so a key it
leaves out is deleted for everyone. A key set to `undefined` is deleted too.

```tsx
const room = useMultiplayerRoom({ room, initialState: { started: false } });
const [game, setGame] = useMultiplayerState(room);

if (isHost) setGame({ started: true });
```

Only what changed travels, down to the leaf. The client diffs each write
against its copy of the room's state and sends path ops, so a host that moves
one unit of two hundred sends that unit's `x`, not the map. Applying ops copies
only the objects along each changed path: every untouched subtree keeps its
identity, so a memoized view of it skips the update. Two consequences for how
you shape state:

- Keep a collection that grows and shrinks in an object keyed by id
  (`units: { u7: { x, y } }`). An array diffs element by element only while its
  length holds; any other change re-sends it whole.
- Mutating in place still syncs (the client diffs against a private copy), but
  a new object per change is what keeps identities meaningful for views.
- What `sharedState` holds is the room's copy, never yours to edit: clone what
  you read before changing it. A patch touches only the leaves that changed, so
  nothing overwrites an edit made there; it outlives the next patch, and that
  client's copy drifts from the room's.

The server refuses a write that would nest deeper than `MAX_STATE_DEPTH`, holds
a prototype key, or exceeds `MAX_MESSAGE_BYTES`. The client checks first: such
a write stays unsent and warns once, and the keys it wrote go back to what the
room holds, as the server rewinds a guest's refused write, so the writer never
sees a state nobody else has.

`initialState` is applied once, by the first host of a still-empty room, and is
never re-applied on host migration — so a host leaving mid-game cannot reset the
round.

## Player state

Per-player data visible to everyone.

```tsx
const [player, setPlayer] = usePlayerState(room, { x: 0, y: 0 });

useEffect(() => {
  const onMove = (e: PointerEvent) => setPlayer({ x: e.clientX, y: e.clientY });
  window.addEventListener("pointermove", onMove);
  return () => window.removeEventListener("pointermove", onMove);
}, [setPlayer]);
```

Writes batch per task. However many `updateSharedState` and `updateMyState`
calls one frame makes, the shared state leaves as one diff and this player's
state as one merged patch, on a microtask. Batching never reorders: an event, a
claim or an input sent at once flushes pending writes first, and a coalesced
event never overtakes a state write, nor a state write a coalesced event.

A write is read when the batch leaves, not when you call it, and the client
keeps what you passed as its shared state. So never hand it an object you go on
changing: a world your sim steps after the write leaves as it stands after the
step, under the stamp you wrote before it, and a host back from a drop re-sends
it as it stands then. Write a copy of a live world (`structuredClone`), or
build fresh objects each time.

## Events

Fire-and-forget messages. Handled by the `onEvent` callback in the room config.

```ts
room.sendEvent("explosion", { x: 100, y: 200 });
client.sendToHost("move", { dir: "left" }); // an intent: the host's onEvent applies it

room.sendEvent("hit", dmg, { to: victimId }); // one player
room.sendEvent("spawn", data, { except: room.playerId }); // everyone else
room.sendEvent("cursor", pos, { coalesce: true }); // latest-wins, flushed per microtask
```

`to`/`except` are enforced by the server; `coalesce` is client-side and collapses
rapid same-type events into one wire message without reordering them against
state patches. Events are not buffered — a player who is away misses them, so
anything that must survive a reconnect belongs in state.

`sendToHost` is how a player asks the host to change shared state. A guest's
intent goes to the host alone; the host's own is handed to its `onEvent` at
once rather than bounced off the server. So one `onEvent` branch validates and
applies every player's intents, the host's included.

## Room metadata

```tsx
const status = room.connectionStatus; // "connecting" | "connected" | "reconnecting" | "offline" | "removed"
const players = Object.values(room.players);
const myId = room.playerId;
const actualRoom = room.room; // may be an overflow sibling — see below
```

Each `Player` carries `id`, an auto-assigned `color`/`hue`, its state, and
`connected` — `false` while a dropped player's seat is being held. Render that
as "reconnecting…", not as a leave.

## Capacity and overflow

```ts
useMultiplayerRoom({ room, maxPlayers: 8 });
```

At capacity the client is transparently reconnected into a sibling room
(`{room}~2`, `{room}~3`, …) — an independent world with its own host and shared
state. Read `room.room` to show players which instance they landed in. Omit
`maxPlayers` for no cap (the server still clamps to `MAX_ROOM_CAP`).

## Lobbies and quick match

A room created with `lobby` lists itself there; `listRooms` reads the list and
`quickMatch` picks a room from it.

```ts
import { listRooms, quickMatch } from "@vibedgames/multiplayer";

const lobby = "my-game"; // one lobby per game, or per mode
const room = await quickMatch({ lobby, maxPlayers: 4 });
const client = new MultiplayerClient({ room, lobby, maxPlayers: 4 });

const rooms = await listRooms({ lobby }); // fullest first, for a lobby screen
// [{ room, players: 3, capacity: 4, locked: false, meta: { mode: "ffa" } }, …]
```

`quickMatch` sends a player to the fullest unlocked room with a free seat, or
names a new one. The lobby holds each seat it hands out for a few seconds, so
players matching at once fill one room rather than each opening their own; a
room that still overfills sends the extra player to an overflow sibling, which
lists itself too.

The host publishes the room's lock and meta. Locked, the room takes no new
players (they go on to an overflow sibling, as from a full room) and no quick
match picks it, while a dropped player still reclaims its seat; meta (at most
`MAX_ROOM_META_CHARS` of JSON) is what the lobby lists. Meta is whatever a host
wrote: show it, don't trust it.

```ts
client.setRoomInfo({ locked: true, meta: { mode: "ffa", round: 2 } }); // host only
client.roomInfo; // { locked: true, meta: { mode: "ffa", round: 2 } }, for everyone
```

A room takes its lobby from its first player and keeps it until it empties, like
`maxPlayers`. Omit `lobby` for a private room: it lists nowhere, so only its id
reaches it — make that id unguessable (`crypto.randomUUID()`) and share a link.

## Offline mode

```ts
new MultiplayerClient({ room, fallbackMs: 6000 }); // no room in 6 s → offline
new MultiplayerClient({ room, offline: true }); // never dial (?offline=1, trailers)
client.goOffline(); // leave the room and play on alone ("play solo")
```

Offline, the client is a local room of one with the same API, so a game runs
one code path for online and solo play. `connectionStatus` is `"offline"` and
the player id is `OFFLINE_PLAYER_ID`; this client is the host. State updates
apply locally, events and host intents loop back to `onEvent` (honouring
`to`/`except`), claims are granted at once and lapse on their TTL, and
`serverNow()` reads the local clock (`performance.now()`, unless a time probe
returned before the client went offline). Tick rooms don't tick offline: run
the sim locally.

Offline, `onEvent` and `onClaim` run inside the call that caused them:
`sendEvent`, `sendToHost` and `claim` return after the handler has. A handler
that writes the world runs in the middle of its caller, so a caller that holds
a copy of the world to write back afterwards (a sim step) must not let the
handler write it too; settle such grants on the next step instead.

`fallbackMs` counts rendered frames from the first one after the client is
created, each worth at most 100 ms, so loading time, a hidden tab and a stalled
main thread don't count against it. Once a room has admitted the client, a drop
is `"reconnecting"`, never a fallback.
`goOffline()` leaves deliberately, so the room frees the seat at once; shared
state and this player's state carry over. A new client is the way back online.

## Reconnection

A dropped connection holds the player's seat, identity and state for 30s
(`RECONNECT_GRACE_MS`) against a client-secret token, so a network blip is a
pause rather than a leave + rejoin. A deliberate `destroy()` skips the grace
window and leaves immediately, and so does closing or reloading the page, unless
the game sets `keepSeat`.

### Keep a seat through a reload

```ts
const client = new MultiplayerClient({ room, keepSeat: true });

if (client.resumed) spawnAt(client.players[client.playerId].state); // same player, mid-match
client.startMatch(); // host only, as a new match begins
```

With `keepSeat`, the room holds the seat for `SEAT_HOLD_MS` (60 s) after the page
goes away. The same tab, back in time, gets its player id, color, state and
claims; `resumed` says so once it is connected. If it was the host, another
player has taken over by then. After the minute, or in another tab, it joins as
a new player. `quickMatch` returns to the held seat's room while it is held.

A seat belongs to one match. `startMatch()` frees the seats of pages that are
away, so nobody comes back into a game they never started; a player whose
connection only dropped keeps theirs.

It is off by default because the page that comes back remembers nothing. Turn it
on once the game goes on from `players[playerId].state`, and starts any counter
it sends (a life, an input number) from the value it left there. A closed tab
holds its seat too, so leave through `destroy()` where a player chooses to quit.
`connected` is `false` while a seat is held: take that body out of play rather
than leaving it standing as a target.

## Kick and ban

```ts
client.kick(id); // host only: out, but may come back
client.kick(id, { ban: true, reason: "Team killing" });

// in the removed player's client:
client.connectionStatus; // "removed": it stops dialing
client.removal; // { banned: true, reason: "Team killing" }
```

A ban lasts until the room empties and holds through a reload or a new tab: the
room remembers a random id the browser keeps for the game. Players have no
account here, so clearing site data or switching browser gets around it.
`quickMatch` doesn't send a removed tab back to that room. In a quick-match room
the host is whichever stranger came first, so offer these buttons only where
players chose each other, such as a private room.

The socket redials 250–500 ms after a drop, backing off 1.5× to at most 5 s.
A link that goes silent without closing (a phone changing networks) is probed
after 1.5 s and redialed after 4 s with nothing heard from the server.

While the connection is down (`"reconnecting"`), state updates and inputs apply
locally but are not queued: on reconnect the client sends its latest player state and held
input. A host nobody replaced meanwhile also re-sends whatever of its world the
server holds differently, keys it deleted included; anyone else takes the room's
world whole. If the room emptied, or a restart lost its world, the first player
back becomes host and brings theirs.
Peers never get a burst of stale frames. Events and claims do queue, and go out
on reconnect.

## Lost packets: the relay

A WebSocket delivers in order, so one lost packet holds up everything behind it until it
is resent: about a round trip during which other players stop moving. The relay gets round
that, and a game does nothing for it.

Every shared-state write, player-state write and event goes over the WebSocket as always,
and a compressed copy goes through Cloudflare's Realtime SFU on a WebRTC channel that
neither orders nor resends. Each packet repeats the last two messages, so a single loss
costs nothing. Messages are numbered: a page applies each one once, in the order it was
sent, from whichever path brings it first.

- It opens by itself when a second player is in the room, a second or so after. Until
  then, and whenever it can't open (no WebRTC, a firewall, a server without the keys), the
  WebSocket carries the game alone.
- `relay: false` in the options keeps a game off it.
- On `party.vibedgames.com` each game has a monthly relay allowance. Past it, the relay
  closes mid-match and the WebSocket plays on: nobody reconnects, and lost packets cost
  a wait again.
- Players never learn each other's address: both ends talk to Cloudflare.
- A private event (`to`) goes only to the host's own channel, or stays on the WebSocket.
- Copies skip the server, so the receiving page checks them itself: who the host is, the
  shape, `limits` and `interest`. With `interest`, a modified client could still read the
  positions of players out of its range.
- It doesn't help what waits for the server's answer: claims, and the inputs of a tick
  room.
- It costs upload: in our games a guest sends 6-9 KB/s instead of 1-3, and a host 9-30
  instead of 3-10. A message over `MAX_RELAY_ITEM_CHARS` goes by WebSocket only.

## Server time

```ts
client.serverNow(); // ms since the epoch, by the server's clock
client.rtt; // fastest recent round trip (ms)
client.serverClock; // the clock itself
```

The SDK probes the server when it joins and every 5 s (`TIME_PROBE_INTERVAL_MS`):
the fastest recent probe defines the offset, and later revisions are slewed in
rather than jumped. Stamp anything time-based with it — snapshots, spawns, a
round's deadline — and every client agrees on what the stamp means. Render
remotes on a per-sender `RemoteClock`, not on this clock (see `Interpolator`).

## Claims

First come, first served, decided by the server in one hop — no host round trip
and no host advantage. For anything two players can race for: a pellet, a
pickup, a harvest, a seat.

```ts
const client = new MultiplayerClient({
  room,
  onClaim: (key, owner) => {
    if (owner !== client.playerId && eatenLocally.has(key)) undoEat(key); // lost the race
  },
});

client.claim(`pellet:${i}`); // act on it at once; undo if onClaim names someone else
client.ownerOf(`pellet:${i}`); // who holds it, or null
client.claim("door", { ttlMs: 2000 }); // released automatically
client.release("door"); // its owner, or the host, may release a key
client.clearClaims("pellet:"); // host only: a new round
```

Everyone hears a grant; a refused claimer alone hears who already holds the key.
Claims outlive their owner leaving (an eaten pellet stays eaten) and arrive in
the join `sync` (`client.claims`), reported through `onClaim` like any other
change — as is whatever moved while a client was disconnected. A room holds up to `MAX_CLAIMS` keys;
`RESERVED_CLAIM_KEYS` (`__proto__`, `constructor`, `prototype`) can't be claimed.

## Tick rooms

For deterministic lockstep or rollback games: the server stamps every input into
a numbered tick and broadcasts each tick's changes to everyone, in order. The
simulation runs on the clients; the server only keeps time and orders inputs.

```ts
const client = new MultiplayerClient({
  room,
  tickRate: 30,
  onTick: ({ n, inputs, changed }) => sim.step(n, inputs), // every tick, in order, no gaps
});

client.sendInput({ up: true }); // held from the next tick until the next sendInput
client.sendInput(input, client.serverTick() + 2); // or from a chosen tick (input delay)
client.tickClock; // { epoch, ms, n }: tick n starts at server time epoch + n * ms
client.tickInputs(); // every player's held input as of tickClock.n
client.tickInputs(n); // ...or as of any tick in the recent history
```

Send inputs on change, not per frame: they are held. An input for a tick that
has passed lands on the next one (a rollback game re-simulates). A player who
leaves or drops gets `null` on the next tick. Back from a network blip, the
ticks missed meanwhile replay through `onTick`, and the player's held input is
re-sent. A joiner starts from `tickClock` and `tickInputs()`; to join a match
in progress, have the host publish the world with the tick it belongs to in
shared state, and replay forward with `tickInputs(t)` (the room keeps
`MAX_TICK_HISTORY` ticks). Inputs are small (`MAX_INPUT_BYTES`).

## Interest management

```ts
new MultiplayerClient({ room, interest: { radius: 800 } });
```

Players farther apart than `radius` (measured on the player-state keys `x`/`y`,
or the ones the rule names) stop receiving each other's player state; such a
player reads `visible: false` — hide it. Coming back into range delivers the
whole state, then `visible: true`. The host always receives everyone, since it
may simulate players far from its own avatar.

## Player-state limits

```ts
new MultiplayerClient({ room, limits: { hp: { min: 0, max: 100 } } });
```

The server drops any player-state patch that sets a listed key outside its range
(or to a non-number) before anyone sees it.

Room rules — `tickRate`, `interest`, `limits` — are adopted from the first
client admitted to an empty room and kept until it empties, like `maxPlayers`:
ship them in shared config so every client passes the same ones.

## Validation (core client)

`MultiplayerClient` accepts optional [Standard
Schema](https://standardschema.dev) validators — Zod, Valibot, ArkType — applied
to the full merged state, so invalid patches are dropped before they reach the
wire:

```ts
new MultiplayerClient({
  room,
  schemas: {
    sharedState: z.object({ tick: z.number() }),
    onViolation: (v) => console.warn(v.issues),
  },
});
```

Without a schema library, check an event's payload with the small guards:
`isJsonObject`, `isJsonString`, `isJsonNumber` (finite), `isJsonBoolean` and
`isJsonValue`.

```ts
import { isJsonNumber, isJsonObject } from "@vibedgames/multiplayer";

if (isJsonObject(payload) && isJsonNumber(payload.x)) moveTo(payload.x);
```

The server enforces game-agnostic structural limits regardless
(`MAX_MESSAGE_BYTES`, `MAX_STATE_DEPTH`, no cycles or functions).

## Server

To run your own, pass `host` (and `party`, if its room worker isn't called
`vg-server`) to the client, the hook, `quickMatch` and `listRooms`. In a Vite
game, setting `VITE_PARTY_HOST` changes the default for all of them.

Speaks the Vibedgames party server's protocol
([`apps/party`](https://github.com/kyh/vibedgames/tree/main/apps/party)), which
handles shared state, player state, events, the relay, capacity, reconnection, host
election, server time, claims, ticks, interest, limits, locks and lobbies
generically — it never knows a game's shape.

## License

MIT
