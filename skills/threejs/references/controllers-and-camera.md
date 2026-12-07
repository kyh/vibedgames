# Controllers & Camera

Responsive movement and a camera that always shows the next decision are most of 3D game feel. Tune the numbers here with the `game-feel` skill.

> **Copy the controller, generate the camera:** `modules/character-movement.md` ships a grounded `CharacterController` + Y-up frame helpers, and `modules/kinematic-resolver.md` wraps Rapier character collision — copy those rather than re-deriving them (see `modules/summary.md`). Camera rigs and input schemes are game-specific; build them live from this guide.

## Input → intent

The controller never reads the keyboard. `input.js` translates raw events into an `intent` object; the controller consumes it. This lets touch controls (`gamepad` skill) and AI feed the same controller, and makes movement testable.

```javascript
// core/input.js
export const intent = { moveX: 0, moveZ: 0, jump: false, jumpHeld: false };
const keys = new Set();

addEventListener("keydown", (e) => keys.add(e.code));
addEventListener("keyup", (e) => keys.delete(e.code));

export function updateInput() {
  intent.moveX = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
  intent.moveZ = (keys.has("KeyS") ? 1 : 0) - (keys.has("KeyW") ? 1 : 0);
  const jumpDown = keys.has("Space");
  intent.jump = jumpDown && !intent.jumpHeld; // edge: true only on the frame pressed
  intent.jumpHeld = jumpDown;
}
```

`intent.jump` as an _edge_ (true once per press) is what lets you add jump buffering / coyote time later — see `game-feel`.

---

## Transform-based controller (no physics engine)

For arcade movement where you want exact authored feel. Movement is camera-relative so "forward" means "away from camera," which is what players expect.

```javascript
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();
const SPEED = 6;

function updateController(dt) {
  // camera-relative basis, flattened to the ground plane
  camera.getWorldDirection(_forward);
  _forward.y = 0;
  _forward.normalize();
  _right.crossVectors(_forward, camera.up).normalize();

  _move.set(0, 0, 0).addScaledVector(_right, intent.moveX).addScaledVector(_forward, -intent.moveZ);
  if (_move.lengthSq() > 1) _move.normalize(); // no diagonal speed boost

  player.position.addScaledVector(_move, SPEED * dt);

  // face movement direction (smoothed)
  if (_move.lengthSq() > 0.0001) {
    const targetYaw = Math.atan2(_move.x, _move.z);
    player.rotation.y = dampAngle(player.rotation.y, targetYaw, 0.001, dt);
  }
}
```

Diagonal normalization (`if lengthSq > 1`) matters — without it, holding two keys moves √2× faster. Players notice.

---

## Rapier kinematic character controller

Pairs with [`physics.md`](physics.md). Builds a per-step desired movement, then lets Rapier resolve it against the world (walls, stairs, slopes).

```javascript
const SPEED = 6,
  GRAVITY = -25,
  JUMP_V = 9;
let vy = 0;
const desired = new THREE.Vector3();

function updateKinematic(dt) {
  // horizontal from intent (camera-relative, as above)
  computeHorizontal(desired, SPEED * dt); // fills desired.x / desired.z

  const grounded = controller.computedGrounded();
  if (grounded && vy < 0) vy = 0;
  if (intent.jump && grounded) vy = JUMP_V;
  vy += GRAVITY * dt;
  desired.y = vy * dt;

  controller.computeColliderMovement(playerCollider, desired);
  const m = controller.computedMovement();
  const p = playerBody.translation();
  playerBody.setNextKinematicTranslation({
    x: p.x + m.x,
    y: p.y + m.y,
    z: p.z + m.z,
  });
}
```

Read `computedGrounded()` _before_ applying the next move — it reflects the previous step's resolution, which is what you want for the jump check.

---

## Follow / third-person camera

Frame-rate-independent smoothing is non-negotiable: a constant `lerp` factor makes the camera feel different on a 144Hz monitor than a 60Hz one.

```javascript
const camOffset = new THREE.Vector3(0, 4, 8); // behind & above
const _targetPos = new THREE.Vector3();
const _lookAt = new THREE.Vector3();

// smoothing = fraction of distance REMAINING after 1s. 0.001 ≈ snappy, 0.2 ≈ floaty.
function updateCamera(dt, smoothing = 0.0015) {
  // desired position = player position + offset rotated by player yaw
  _targetPos
    .copy(camOffset)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), player.rotation.y)
    .add(player.position);

  const t = 1 - Math.pow(smoothing, dt); // frame-rate independent
  camera.position.lerp(_targetPos, t);

  // look slightly ahead/up so the player isn't centered on their own feet
  _lookAt.copy(player.position).add(new THREE.Vector3(0, 1.2, 0));
  camera.lookAt(_lookAt);
}
```

Two rules the code assumes: `updateCamera` runs at the tail of the update, after the physics step and before the draw — a camera placed in a later rAF callback frames the previous pose and square-waves at 120 Hz (see `gameplay-systems.md` § Fixed-timestep loop). And `camera.up` must be the world up axis (`camera.up.set(0, 0, 1)` in a Z-up world) when `lookAt` runs per frame while the camera moves laterally — any other up vector rolls the view.

### Lookahead (show where you're going)

Bias the look target toward velocity so the camera reveals what's ahead in the direction of travel — the single biggest readability win for fast games:

```javascript
_lookAt
  .copy(player.position)
  .add(new THREE.Vector3(0, 1.2, 0))
  .addScaledVector(playerVelocity, 0.25); // 0.25s of lead
```

### Dead zone and platform snapping (stop copying every tiny move)

A camera that tracks the player exactly turns every sidestep, hop and landing
bounce into screen motion. Track a **focus point** that only moves when the
player leaves a window around it, and whose height changes only on landing
(numbers in `game-feel` → Camera). Feed `focus` to `updateCamera` in place of
`player.position`.

```javascript
const focus = new THREE.Vector3().copy(player.position);
const _goal = new THREE.Vector3();
let groundY = player.position.y;

// radius: horizontal dead zone in metres (~0.3–0.6 for a 1.8 m character)
function updateFocus(dt, grounded, radius = 0.45, settle = 0.12) {
  // settle: time constant in s; ~3× it (≈0.36 s) to reach a new floor height
  _goal.set(player.position.x - focus.x, 0, player.position.z - focus.z);
  const out = _goal.length() - radius;
  if (out > 0) focus.addScaledVector(_goal.normalize(), out); // move by the overshoot only

  if (grounded) groundY = player.position.y; // re-target height on landing
  const below = player.position.y < groundY - 1.0; // fell off: follow at once
  const targetY = below ? player.position.y : groundY;
  focus.y += (targetY - focus.y) * (1 - Math.exp(-dt / (below ? 0.05 : settle)));
}
```

The horizontal step needs no smoothing of its own: `updateCamera`'s
frame-rate-independent lerp already damps it. Call `updateFocus` before
`updateCamera`, after the physics step.

### Camera collision (don't clip through walls)

Clamp the **desired** position (`_targetPos`), not the already-lerped `camera.position` — the ray must cover the full player→target segment, then you smooth toward the clamped point. Clamping after the lerp rays along a shorter segment and can miss a wall the camera is sliding into.

```javascript
const _dir = new THREE.Vector3();
// mutates `desired` in place; call BEFORE the lerp
function clampToWalls(desired) {
  _dir.subVectors(desired, player.position);
  const dist = _dir.length();
  if (dist < 1e-4) return;
  _dir.divideScalar(dist); // normalize
  raycaster.set(player.position, _dir);
  const hit = raycaster.intersectObjects(walls, true)[0];
  if (hit && hit.distance < dist) {
    desired.copy(player.position).addScaledVector(_dir, hit.distance * 0.9);
  }
}
```

Wire it into `updateCamera`, right after `_targetPos` is computed and before the lerp:

```javascript
clampToWalls(_targetPos); // pull the target in if a wall is between player and camera
camera.position.lerp(_targetPos, t);
```

---

## Vehicles (arcade feel on a physics engine)

Tie every number to world geometry — a slider that feels right in isolation is wrong at the first corner:

- **Corner-makeable speed ≈ 0.75–0.8× top speed.** Turn radius is `R = v / (turnRate × authority)`; check it against the track/street corner radius.
- **Steering radius ≫ one tile, drift radius ≈ one tile.** Plain steering is for lane-following and sweeping curves; a right-angle corner needs the drift, and drift is a committed state that owns the car while active, not emergent tyre slip.
- **Drive angular velocity and shape the velocity vector directly.** Keyboard steering has no sweet spot in pure tyre friction — parameter-tweaking it never converges.
- **Brake in velocity space.** Rapier `DynamicRayCastVehicleController` wheel brakes are bang-bang and load-limited; scale `linvel` toward zero instead. Keep gas commanded while braking so releasing the brake relaunches instead of coasting.
- **Launch/airtime checks in acceleration space** — `groundAccel < -(g + 8)`. Position-gap thresholds are frame-rate dependent and never fire at 120 fps.
- **Never snap orientation to per-frame terrain normals** — slerp the chassis toward the slope target; snapping is the jiggle.

---

## Helpers

Frame-rate-independent angle damping. `player.rotation.y` accumulates without bound, so take the _shortest_ signed turn to the target — `atan2(sin, cos)` always returns it in `(-π, π]` regardless of how large either angle has grown:

```javascript
function dampAngle(current, target, smoothing, dt) {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + diff * (1 - Math.pow(smoothing, dt));
}
```

## Tuning starting points

| Feel               | SPEED | GRAVITY | JUMP_V | cam smoothing |
| ------------------ | ----- | ------- | ------ | ------------- |
| Snappy arcade      | 8–10  | −30     | 11     | 0.0005        |
| Grounded/realistic | 4–6   | −20     | 8      | 0.005         |
| Floaty/space       | 3–5   | −8      | 6      | 0.05          |

These are starting points — open them in `lil-gui` and feel them. See `game-feel` for coyote time, jump buffering, and input forgiveness windows.
