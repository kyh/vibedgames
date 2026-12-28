import assert from "node:assert/strict";

import { parseJson } from "@vibedgames/multiplayer";
import type { JsonValue } from "@vibedgames/multiplayer";

import { BEAT, APART, TILE } from "../src/config.ts";
import { ENEMIES } from "../src/data/enemies.ts";
import { HEROES } from "../src/data/heroes.ts";
import {
  bank,
  buyUpgrade,
  isUnlocked,
  runBonuses,
  unlockHero,
  upgradeLevel,
} from "../src/data/meta.ts";
import { bankSoFar, payFor, settleRun } from "../src/data/run-recap.ts";
import { baseMods, pickOffers, pickRelics, RELICS } from "../src/data/relics.ts";
import type { Omen } from "../src/data/omens.ts";
import { BAR, scoreStep } from "../src/audio/score.ts";
import type { Mood } from "../src/audio/score.ts";
import { VersusMatch, VS_HEARTS, VS_HIT_CAP, VS_WIN_SCORE } from "../src/sys/versus.ts";
import { BossBody, HUNT_END } from "../src/entities/boss-body.ts";
import { EnemyBody, reachesAcross } from "../src/entities/enemy-body.ts";
import type { Projectile } from "../src/entities/enemy-body.ts";
import {
  onEnemyHead,
  PlayerBody,
  PLAYER_BODY_H,
  PLAYER_HALF_W,
  rectsOverlap,
} from "../src/entities/player-body.ts";
import type { BodyInput } from "../src/entities/player-body.ts";
import {
  arrivalGap,
  bossHarm,
  eliteHarm,
  enemyHarm,
  enemyVigor,
  CALM,
  Director,
  isBossNight,
  nightLength,
  pressure,
  spawnSpot,
} from "../src/sys/director.ts";
import type { Cue } from "../src/sys/director.ts";
import { CELL, ROWS } from "../src/sys/grid.ts";
import { canReach, Navigator, surfacesOf } from "../src/sys/nav.ts";
import { Pilot } from "../src/sys/pilot.ts";
import { DISTRICT_KINDS, duelWorld, genWorld } from "../src/sys/world.ts";
import type { Spot, World } from "../src/sys/world.ts";
import { testGrid } from "./test-grid.mts";
import { BossActing, enemyPose } from "../src/data/actor-presentation.ts";
import { BOSS_KINDS } from "../src/data/bosses.ts";
import { FOE_REELS } from "../src/data/reels.ts";
import { newRunState } from "../src/state/run-state.ts";
import { specialReadiness } from "../src/data/special-readiness.ts";
import { parseRoomCode, partyLink } from "../src/hub/party-link.ts";
import { readCheckpoint } from "../src/net/checkpoint.ts";
import type { ExpeditionCheckpoint } from "../src/net/checkpoint.ts";
import { lerpPlayer } from "../src/net/interp.ts";
import { readNetInputs, readSnapshot } from "../src/net/parse.ts";
import { decodeEdge, decodePlayer, encodeEdge, encodePlayer, runTag } from "../src/net/snapshot.ts";
import type { NetRoom } from "../src/net/snapshot.ts";
import { heldBits, mergePresses, pressBits, unpackInput } from "../src/net/uplink.ts";
import { checkpointRng, rand, reseed, restoreRng } from "../src/sys/rng.ts";
import { Spring } from "../src/sys/spring.ts";

const STEP = BEAT;
const FLOOR_Y = (ROWS - 2) * TILE;

let pass = 0;
let fail = 0;

const check = (name: string, cond: boolean, detail = "") => {
  if (cond) {
    pass += 1;
    console.log(`  ok   ${name}${detail ? `  (${detail})` : ""}`);
  } else {
    fail += 1;
    console.log(`  FAIL ${name}${detail ? `  (${detail})` : ""}`);
  }
};

const NEUTRAL: BodyInput = {
  attackPressed: false,
  dashPressed: false,
  down: false,
  jumpHeld: false,
  jumpPressed: false,
  left: false,
  right: false,
  specialPressed: false,
  up: false,
};

const inp = (o: Partial<BodyInput>) => ({ ...NEUTRAL, ...o });

const wire = <T,>(v: T) => {
  assert.deepStrictEqual(parseJson(JSON.stringify(v)), v, "the value survives JSON as it is");

  return structuredClone(v);
};

const spawn = (x = 240, y = FLOOR_Y, hero: keyof typeof HEROES = "axion") => {
  const b = new PlayerBody(testGrid(), x, y, HEROES[hero].kit);

  for (let i = 0; i < 5; i += 1) {
    b.buffer(NEUTRAL);
    b.step(STEP);
  }

  return b;
};

const run = (
  b: PlayerBody,
  frames: number,
  held: Partial<BodyInput>,
  pressOn: Record<number, Partial<BodyInput>> = {},
) => {
  for (let f = 0; f < frames; f += 1) {
    b.buffer(inp({ ...held, ...pressOn[f] }));
    b.step(STEP);
  }
};

const parsed = (players: number[][]) =>
  readSnapshot({
    acks: [],
    boss: null,
    enemies: [],
    lastStand: null,
    players,
    proj: [],
    room: 1,
    run: runTag("host:1"),
    t: 10,
    term: 0,
    vs: null,
  });

const embedded = (g: World["grid"], b: PlayerBody) =>
  g.solidInRect(b.x - PLAYER_HALF_W, b.y - PLAYER_BODY_H, b.x + PLAYER_HALF_W, b.y);

console.log("lunerfall physics sim\n");

{
  const b = spawn();
  check("rests on floor", b.grounded && Math.abs(b.y - FLOOR_Y) < 1, `y=${b.y.toFixed(1)}`);
  check("no residual velocity", Math.abs(b.vy) < 1 && Math.abs(b.vx) < 1);
}

{
  const b = spawn();
  let apex = b.y;
  b.buffer(inp({ jumpHeld: true, jumpPressed: true }));
  b.step(STEP);

  for (let f = 0; f < 120; f += 1) {
    b.buffer(inp({ jumpHeld: b.vy < 0 }));
    b.step(STEP);
    apex = Math.min(apex, b.y);
  }

  const height = FLOOR_Y - apex;
  check("jump apex height 40–72px", height > 40 && height < 72, `${height.toFixed(1)}px`);
  check("lands back on floor", b.grounded && Math.abs(b.y - FLOOR_Y) < 1);
}

{
  const tap = spawn();
  tap.buffer(inp({ jumpHeld: true, jumpPressed: true }));
  tap.step(STEP);
  let tapApex = tap.y;

  for (let f = 0; f < 120; f += 1) {
    tap.buffer(NEUTRAL);
    tap.step(STEP);
    tapApex = Math.min(tapApex, tap.y);
  }

  const hold = spawn();
  hold.buffer(inp({ jumpHeld: true, jumpPressed: true }));
  hold.step(STEP);
  let holdApex = hold.y;

  for (let f = 0; f < 120; f += 1) {
    hold.buffer(inp({ jumpHeld: hold.vy < 0 }));
    hold.step(STEP);
    holdApex = Math.min(holdApex, hold.y);
  }

  check(
    "tap jumps lower than hold",
    FLOOR_Y - tapApex < FLOOR_Y - holdApex - 8,
    `tap=${(FLOOR_Y - tapApex).toFixed(0)} hold=${(FLOOR_Y - holdApex).toFixed(0)}`,
  );
}

{
  const ledgeY = 10 * TILE;
  const b = spawn(172, ledgeY);
  check("on ledge grounded", b.grounded, `y=${b.y.toFixed(1)}`);
  let airborneAt = -1;
  let jumpFrame = -1;
  let jumpedUp = false;

  for (let f = 0; f < 30; f += 1) {
    if (!b.grounded && airborneAt < 0) {
      airborneAt = f;
    }

    const press = airborneAt >= 0 && f === airborneAt + 2;

    if (press) {
      jumpFrame = f;
    }

    b.buffer(inp({ jumpHeld: jumpFrame >= 0, jumpPressed: press, right: true }));
    b.step(STEP);

    if (jumpFrame >= 0 && f >= jumpFrame && b.vy < 0) {
      jumpedUp = true;
    }
  }

  check("coyote jump after leaving ledge", jumpedUp, `airborne@${airborneAt}`);
}

{
  const eye = new Spring();
  const slow = new Spring();
  let past = 0;

  for (let t = 0; t < 1; t += 1 / 120) {
    eye.chase(100, 11, 1 / 120);
    past = Math.max(past, eye.at);
  }

  for (let t = 0; t < 1; t += 1 / 30) {
    slow.chase(100, 11, 1 / 30);
  }

  check(
    "the camera settles without overshooting, the same at any frame rate",
    past <= 100 && eye.at > 99 && Math.abs(eye.at - slow.at) < 0.1,
    `${past.toFixed(2)} ${slow.at.toFixed(2)}`,
  );
}

{
  const b = spawn();
  const x0 = b.x;
  b.buffer(inp({ dashPressed: true, right: true }));
  b.step(STEP);
  check("i-frames active during dash", b.iframes > 0 && b.dashing);

  for (let f = 0; f < 20 && b.dashing; f += 1) {
    run(b, 1, { right: true });
  }

  const dist = b.x - x0;
  check("dash covers 78–95px", dist > 78 && dist < 95, `${dist.toFixed(1)}px`);
}

{
  const b = new PlayerBody(testGrid(), (testGrid().cols - 1) * TILE - 7, 60, HEROES.axion.kit);
  let maxFall = 0;

  for (let f = 0; f < 40; f += 1) {
    b.buffer(inp({ right: true }));
    b.step(STEP);

    if (b.wallDir === 1) {
      maxFall = Math.max(maxFall, b.vy);
    }
  }

  check("touches right wall", b.wallDir === 1 || b.grounded);
  check(
    "wall slide caps fall speed <90",
    maxFall > 0 && maxFall < 90,
    `maxVy=${maxFall.toFixed(1)}`,
  );
}

{
  const owY = 12 * TILE;
  const b = new PlayerBody(testGrid(), 5 * TILE, owY - 20, HEROES.axion.kit);
  run(b, 30, {});
  check("lands on one-way", b.grounded && Math.abs(b.y - owY) < 1, `y=${b.y.toFixed(1)}`);
  run(b, 20, { down: true });
  check("drops through on down", b.y > owY + 4, `y=${b.y.toFixed(1)}`);
}

{
  const b = spawn();
  let maxStep = 0;

  for (let f = 0; f < 150; f += 1) {
    b.buffer(inp({ attackPressed: true }));
    b.step(STEP);
    maxStep = Math.max(maxStep, b.attackStep);
  }

  check(
    "combo reaches step 3",
    maxStep === 3 && b.swingId >= 3,
    `maxStep=${maxStep} swings=${b.swingId}`,
  );
}

{
  const b = spawn(100, FLOOR_Y);
  run(b, 3, { right: true });
  let boxSeen = false;
  b.buffer(inp({ attackPressed: true, right: true }));
  b.step(STEP);

  for (let f = 0; f < 12; f += 1) {
    const box = b.attackBox();

    if (box && box.right > b.x && box.left >= b.x - 10) {
      boxSeen = true;
    }

    b.buffer(inp({ right: true }));
    b.step(STEP);
  }

  check("attack hitbox live in front", boxSeen);
}

{
  const b = spawn();
  const first = b.applyHurt(1);
  const second = b.applyHurt(1);
  check("hurt lands once, then invuln", first && !second);
}

{
  const b = spawn();
  b.bounce();
  check("stomp bounce is upward", b.vy < -100 && !b.grounded, `vy=${b.vy.toFixed(0)}`);
}

{
  const b = spawn();
  const x0 = b.x;
  b.down();
  run(
    b,
    30,
    { jumpHeld: true, right: true },
    { 0: { jumpPressed: true }, 10: { attackPressed: true } },
  );
  check(
    "downed body ignores input",
    Math.abs(b.x - x0) < 1 && b.attackStep === 0,
    `dx=${(b.x - x0).toFixed(1)}`,
  );
  check("downed body is invulnerable", !b.applyHurt(1));
  const air = new PlayerBody(testGrid(), 240, FLOOR_Y - 60, HEROES.axion.kit);
  air.down();

  for (let f = 0; f < 90; f += 1) {
    air.step(STEP);
  }

  check(
    "downed body still falls to the floor",
    air.grounded && Math.abs(air.y - FLOOR_Y) < 1,
    `y=${air.y.toFixed(1)}`,
  );
  b.revive();
  check("revive grants mercy i-frames", !b.downed && b.iframes > 0);
  run(b, 30, { right: true });
  check("revived body moves again", b.x - x0 > 10, `dx=${(b.x - x0).toFixed(1)}`);
}

{
  const g = testGrid();
  const w = new EnemyBody(ENEMIES.warrior, g, 300, FLOOR_Y);
  const tx = 210;
  let sawAttack = false;
  let minDist = 999;

  for (let f = 0; f < 180; f += 1) {
    w.step(STEP, tx, FLOOR_Y);
    minDist = Math.min(minDist, Math.abs(w.x - tx));

    if (w.attackBox()) {
      sawAttack = true;
    }
  }

  check("warrior closes on target", minDist < 30, `minDist=${minDist.toFixed(0)}`);
  check("warrior swings in range", sawAttack);
}

{
  const g = testGrid();
  const w = new EnemyBody(ENEMIES.warrior, g, 200, FLOOR_Y);

  for (let f = 0; f < 30; f += 1) {
    w.step(STEP, 200, FLOOR_Y);
  }

  w.takeHit(1, 100, 1);
  const aliveMid = !w.dead;

  for (let f = 0; f < 12; f += 1) {
    w.step(STEP, 200, FLOOR_Y);
  }

  w.takeHit(1, 100, 1);
  check("warrior dies after 2 hits", aliveMid && w.dead);
}

{
  const g = testGrid();
  const a = new EnemyBody(ENEMIES.archer, g, 120, FLOOR_Y);
  const tx = 260;
  let proj: Projectile | null = null;

  for (let f = 0; f < 120 && !proj; f += 1) {
    a.step(STEP, tx, FLOOR_Y);

    if (a.pendingProjectile) {
      proj = a.pendingProjectile;
    }
  }

  check("archer fires toward target", proj !== null && proj.vx > 0);
}

{
  const g = testGrid();
  const bomber = new EnemyBody(ENEMIES.bomber, g, 240, FLOOR_Y);
  let blast = false;

  for (let f = 0; f < 240 && !blast; f += 1) {
    bomber.step(STEP, 250, FLOOR_Y);

    if (bomber.pendingBlast) {
      blast = true;
    }
  }

  check("bomber explodes near target", blast && bomber.dead && (bomber.pendingBlast?.dmg ?? 0) > 0);

  const held = new EnemyBody(ENEMIES.bomber, g, 240, FLOOR_Y);

  for (let f = 0; f < 120; f += 1) {
    held.step(STEP, 250, FLOOR_Y, false);
  }

  check("a bomber waits its turn to light the fuse", held.state === "chase");

  const cut = new EnemyBody(ENEMIES.bomber, g, 240, FLOOR_Y);

  for (let f = 0; f < 60; f += 1) {
    cut.step(STEP, 800, FLOOR_Y);
  }

  cut.takeHit(9, 120, 1);
  const from = cut.x;
  const atOnce = cut.pendingBlast !== null;
  let wait = 0;

  while (cut.pendingBlast === null && wait < 120) {
    cut.step(STEP, 800, FLOOR_Y);
    wait += 1;
  }

  check(
    "a slain bomber is thrown, burns, and spares the players",
    !atOnce && wait > 20 && cut.x - from > 40 && cut.pendingBlast?.dmg === 0,
    `${wait} frames, ${(cut.x - from).toFixed(0)}px`,
  );
}

check(
  "rectsOverlap basic",
  rectsOverlap(
    { bottom: 10, left: 0, right: 10, top: 0 },
    { bottom: 15, left: 5, right: 15, top: 5 },
  ),
);

{
  const b = spawn(240, FLOOR_Y - 90);
  b.buffer(inp({ attackPressed: true, down: true }));
  b.step(STEP);
  const dove = b.diving;
  let slam: number | null = null;

  for (let f = 0; f < 60 && slam === null; f += 1) {
    b.buffer(inp({ down: true }));
    b.step(STEP);
    slam = b.pendingSlam;
  }

  check("down and attack in the air dives into a slam", dove && slam !== null && b.grounded);
}

{
  const g = testGrid();
  g.set(11, ROWS - 2, CELL.pad);
  const b = new PlayerBody(g, 11 * TILE + 8, FLOOR_Y, HEROES.axion.kit);
  let apex = b.y;

  for (let f = 0; f < 90; f += 1) {
    b.buffer(NEUTRAL);
    b.step(STEP);
    apex = Math.min(apex, b.y);
  }

  check("a spring pad throws higher than a jump", FLOOR_Y - apex > 80, `${FLOOR_Y - apex}px`);

  let least = Infinity;

  for (let after = 0; after < 14; after += 1) {
    const m = new PlayerBody(g, 11 * TILE + 8, FLOOR_Y, HEROES.axion.kit);
    let thrown = m.y;

    for (let f = 0; f < 90; f += 1) {
      m.buffer(inp({ jumpHeld: f >= after && f < after + 6, jumpPressed: f === after }));
      m.step(STEP);
      thrown = Math.min(thrown, m.y);
    }

    least = Math.min(least, FLOOR_Y - thrown);
  }

  check("a jump pressed on a spring pad never cuts the throw short", least > 100, `${least}px`);
}

{
  let sprung = 0;
  let clean = 0;

  for (let i = 0; i < 60; i += 1) {
    const g = testGrid();
    const padded = i % 2 === 0;

    if (padded) {
      g.set(11, ROWS - 2, CELL.pad);
    }

    let pads = 0;
    let lands = 0;

    const b = new PlayerBody(g, 11 * TILE + 8, FLOOR_Y - 30 - i * 1.37, HEROES.axion.kit, {
      onLand: () => {
        lands += 1;
      },
      onPad: () => {
        pads += 1;
      },
    });

    for (let f = 0; f < 60; f += 1) {
      b.buffer(NEUTRAL);
      b.step(STEP);
    }

    sprung += Math.min(1, pads);
    clean += !padded && lands === 1 && Math.abs(b.y - FLOOR_Y) < 0.01 ? 1 : 0;
  }

  check("a pad throws whoever falls on it, from any height", sprung === 30, `${sprung}/30`);
  check("every fall lands once, feet on the ground", clean === 30, `${clean}/30`);
}

{
  const b = spawn(240, FLOOR_Y);
  run(b, 6, {}, { 0: { attackPressed: true } });
  const mash = Object.fromEntries([0, 8, 16, 24, 32].map((f) => [f, { attackPressed: true }]));
  run(b, 40, { left: true }, mash);
  check("mashing attack still turns to face the way you hold", b.facing === -1);
}

{
  const b = spawn(240, FLOOR_Y - 120);
  run(b, 6, { down: true }, { 0: { attackPressed: true } });
  const dove = b.diving;
  run(b, 3, {}, { 0: { dashPressed: true, right: true } });
  check("a dash breaks out of a dive", dove && !b.diving && b.vx > 300);
}

{
  const g = testGrid();
  const strong = new BossBody(g, 240, FLOOR_Y, 2, 3);
  const plain = new BossBody(g, 240, FLOOR_Y, 2);
  strong.iframes = 0;
  let t = 0;

  while (!strong.dead && t < 60) {
    strong.takeHit(8, 0, 1);

    for (let f = 0; f < 8; f += 1) {
      strong.step(STEP, 400, FLOOR_Y);
    }

    t += STEP * 8;
  }

  check("a boss grows with the build that meets it", strong.maxHp > plain.maxHp * 2.9);
  check("no build melts a boss", t > 5 && t < 40, `${t.toFixed(1)}s`);
}

{
  const g = testGrid();
  const e = new EnemyBody(ENEMIES.warrior, g, 200, FLOOR_Y);
  const ledge = { x: 8 * TILE + 8, y: 10 * TILE };
  let up = false;

  for (let f = 0; f < 60 * 8 && !up; f += 1) {
    e.step(STEP, ledge.x, ledge.y);
    up = e.grounded && Math.abs(e.y - ledge.y) < 2;
  }

  check("an enemy climbs to a player on a ledge", up, `y=${e.y.toFixed(0)}`);
}

{
  const w = genWorld(1);
  let ledges = 0;
  let unreached = 0;
  const seen = new Set<string>();

  const unseen = Array.from({ length: 30 }, (_, n) => genWorld(n + 1)).filter((m) => {
    const fresh = m.districts.filter((d) => !seen.has(d.kind)).length > 1;

    for (const d of fresh ? m.districts : []) {
      seen.add(d.kind);
    }

    return fresh;
  });

  for (const [map, s] of unseen.flatMap((m) => surfacesOf(m.grid).map((f) => [m, f] as const))) {
    const { grid, spawn: home } = map;
    const prey = { x: ((s.x0 + s.x1 + 1) / 2) * TILE, y: (s.r + 1) * TILE };
    const start = spawnSpot(grid, prey, 1) ?? spawnSpot(grid, prey, -1) ?? home;
    const e = new EnemyBody(ENEMIES.warrior, grid, start.x, start.y);
    let near = false;

    for (let f = 0; f < 60 * 12 && !near; f += 1) {
      e.step(STEP, prey.x, prey.y);
      near = Math.abs(e.x - prey.x) < 40 && Math.abs(e.y - prey.y) < 20;
    }

    ledges += 1;
    unreached += near ? 0 : 1;
  }

  check("the reach test walks every district", seen.size === DISTRICT_KINDS.length + 1);
  check("no ledge is a safe spot", unreached / ledges < 0.05, `${unreached}/${ledges} unreached`);

  const g = testGrid();
  const wall = { x: 0, y: 0 };

  for (let r = ROWS - 5; r < ROWS - 2; r += 1) {
    g.cells[r * g.cols + 12] = CELL.solid;
    wall.x = 12 * TILE;
  }

  wall.y = FLOOR_Y;
  check(
    "a blade does not reach through a wall",
    !reachesAcross(g, { x: wall.x - 8, y: wall.y }, wall.x + TILE + 8) &&
      reachesAcross(g, { x: wall.x - 40, y: wall.y }, wall.x - 8),
  );

  const climber = new PlayerBody(w.grid, w.grid.rim * TILE + 12, w.spawn.y, HEROES.axion.kit);
  run(
    climber,
    240,
    { jumpHeld: true, left: true },
    Object.fromEntries(Array.from({ length: 24 }, (_, i) => [i * 10, { jumpPressed: true }])),
  );
  check("the edge of the world cannot be clung to", climber.wallDir === 0);
}

{
  const b = spawn();
  run(b, 30, { down: true });
  const held = b.kneel;
  run(b, 1, {});
  const runner = spawn();
  run(runner, 40, { down: true, right: true });
  check("holding down on the run does not", runner.kneel === 0);
  check("holding down on the ground kneels", held > 0.4 && b.kneel === 0, `${held.toFixed(2)}s`);
}

{
  const g = testGrid();
  const guard = new EnemyBody(ENEMIES.spearman, g, 200, FLOOR_Y);
  const above = { x: 204, y: FLOOR_Y - 70 };

  const watch = (seconds: number, airborne: boolean) => {
    for (let t = 0; t < seconds; t += STEP) {
      guard.watchAbove(STEP, above, airborne, 0.3);
      guard.step(STEP, above.x, above.y, false);
    }
  };

  watch(0.8, false);
  check("a foe minds its own business under someone standing above", guard.state === "chase");
  watch(0.2, true);
  check("a quick hop overhead goes unanswered", !guard.raised);
  watch(0.45, true);
  const box = guard.attackBox();
  check(
    "hanging overhead turns its point up",
    guard.raised && box !== null && box.bottom < guard.y,
  );
  watch(2.5, false);
  check("…and it comes down again", !guard.raised);
  const wary = new EnemyBody(ENEMIES.warrior, g, 200, FLOOR_Y);
  const far = { x: 320, y: FLOOR_Y - 60 };

  for (let i = 0; i < 30; i += 1) {
    wary.watchAbove(STEP, far, true, 0);
    wary.step(STEP, far.x, FLOOR_Y, false);
  }

  check("a wary foe with nobody overhead keeps its blade down", wary.state === "chase", wary.state);
}

{
  const g = testGrid();
  const floor = FLOOR_Y / TILE;

  for (let c = 12; c < 16; c += 1) {
    g.set(c, floor - 1, CELL.spike);
  }

  const b = new PlayerBody(g, 13.5 * TILE, FLOOR_Y - 60, HEROES.axion.kit);
  let pricks = 0;

  for (let f = 0; f < 120; f += 1) {
    b.buffer(NEUTRAL);
    b.step(STEP);

    if (b.pendingPrick) {
      b.pendingPrick = false;
      pricks += 1;
    }
  }

  check(
    "spikes hurt once and throw the hero clear",
    pricks === 1 && b.grounded && !g.spikesInRect(b.x - 6, b.y - 6, b.x + 6, b.y),
    `${pricks} pricks, x=${b.x.toFixed(0)}`,
  );
}

{
  const g = testGrid();
  const floor = FLOOR_Y / TILE;

  for (let c = 8; c < 20; c += 1) {
    g.set(c, floor - 1, c >= 12 && c < 16 ? CELL.spike : CELL.solid);
  }

  const b = new PlayerBody(g, 12 * TILE + 6, FLOOR_Y - 12, HEROES.axion.kit);
  let pricks = 0;

  for (let f = 0; f < 180; f += 1) {
    b.buffer(NEUTRAL);
    b.step(STEP);
    pricks += b.pendingPrick ? 1 : 0;
    b.pendingPrick = false;
  }

  check(
    "a hero pressed to the wall of a spike pit is thrown over its edge, not back in",
    pricks === 1 && b.grounded && b.y <= FLOOR_Y - TILE,
    `${pricks} pricks, x=${b.x.toFixed(0)} y=${b.y.toFixed(0)}`,
  );
}

{
  const g = testGrid();
  const lid = FLOOR_Y / TILE - 4;
  const guard = new EnemyBody(ENEMIES.spearman, g, 200, FLOOR_Y);
  const above = { x: 200, y: FLOOR_Y - 70 };
  guard.step(STEP, above.x, above.y, false);

  for (let c = 8; c < 18; c += 1) {
    g.set(c, lid, CELL.solid);
  }

  for (let t = 0; t < 2.5; t += STEP) {
    guard.watchAbove(STEP, above, true, 0.3);
    guard.step(STEP, above.x, above.y, false);
  }

  check("stone overhead keeps a point down", !guard.raised);
  const { h, hw } = ENEMIES.spearman;
  check(
    "a foe is stood on where its head is",
    onEnemyHead(200, FLOOR_Y - h, 200, FLOOR_Y, { h, hw }),
  );
}

{
  const g = testGrid();

  for (let c = 14; c < 20; c += 1) {
    for (let r = FLOOR_Y / TILE; r < g.rows; r += 1) {
      g.set(c, r, CELL.empty);
    }
  }

  const boss = new BossBody(g, 12 * TILE, FLOOR_Y, 4);
  boss.restore({ ...boss.checkpoint(), grounded: true, state: "burrow", stateT: 0 });

  for (let t = 0; t < HUNT_END; t += STEP) {
    boss.step(STEP, 23 * TILE, FLOOR_Y);
  }

  check("a burrow goes under a gap after its prey", boss.x > 20 * TILE, `x=${boss.x.toFixed(0)}`);
}

{
  const g = testGrid();
  const boss = new BossBody(g, 200, FLOOR_Y, 2);
  boss.restore({
    ...boss.checkpoint(),
    slamAt: { x: 260, y: FLOOR_Y },
    state: "jump",
    y: FLOOR_Y + 24,
  });
  boss.takeHit(boss.maxHp * 9, 0, 1);
  check(
    "a boss cut down in mid leap is never left inside the rock",
    boss.dead && boss.y <= FLOOR_Y,
    `y=${boss.y.toFixed(0)}, floor ${FLOOR_Y}`,
  );
}

{
  const boss = new BossBody(testGrid(), 200, FLOOR_Y, 3);
  const { half, lance = 0, prow = 0 } = boss.kind;
  boss.restore({ ...boss.checkpoint(), facing: 1, state: "wave", stateT: 0.5 });
  const burst = boss.attackBox();
  check(
    "ice that bursts both ways strikes both ways",
    burst?.left === 200 - lance && burst.right === 200 + lance,
    `${burst?.left}..${burst?.right}`,
  );
  boss.restore({ ...boss.checkpoint(), facing: -1, state: "charge", stateT: 0.5 });
  const dash = boss.attackBox();
  check(
    "a charge strikes as far ahead as its blade is drawn",
    dash?.left === 200 - prow && dash.right === 200 + half + 6,
    `${dash?.left}..${dash?.right}`,
  );
}

{
  const boss = new BossBody(testGrid(), 200, FLOOR_Y, 5);
  const [near, far] = boss.kind.fists ?? [0, 0];
  const at = 200 + (near + far) / 2;
  boss.restore({ ...boss.checkpoint(), facing: 1, state: "punch", stateT: 0.1 });
  const held = boss.within(at, FLOOR_Y - 6, 4);
  boss.restore({ ...boss.checkpoint(), stateT: 0.5 });
  check(
    "a hand on the ground can be struck, and one in the air cannot",
    boss.within(at, FLOOR_Y - 6, 4) && !held,
  );
  check(
    "a blast on a tall boss's skull reaches it",
    boss.within(200, FLOOR_Y - boss.kind.tall, 10),
  );
  boss.restore({ ...boss.checkpoint(), state: "slam", stateT: 0.1 });
  check(
    "the air under a floating boss does not hurt",
    boss.bodyBox().bottom < FLOOR_Y && boss.harmful,
  );
  boss.restore({ ...boss.checkpoint(), state: "jump", stateT: 0 });

  for (let t = 0; t < 3 && boss.state !== "idle"; t += STEP) {
    boss.step(STEP, 260, FLOOR_Y);
  }

  const beside = boss.x - 50;
  const wound = boss.woundFrom(beside - 30);
  check(
    "after a leap both hands lie open to a blow, which lands on the hand",
    boss.within(beside, FLOOR_Y - 6, 4) &&
      boss.within(boss.x + 50, FLOOR_Y - 6, 4) &&
      Math.abs(wound.x - beside) < 8,
    `${boss.state} ${wound.x - boss.x}`,
  );

  const heir = new BossBody(testGrid(), 0, 0, 5);
  heir.restore(wire(boss.checkpoint()));
  check(
    "a host who takes over as it lands finds the hands still open",
    heir.within(beside, FLOOR_Y - 6, 4),
  );
}

{
  const thrust = (high: number) => {
    const g = testGrid();

    for (let k = 1; k <= high; k += 1) {
      g.set(15, FLOOR_Y / TILE - k, CELL.solid);
      g.set(16, FLOOR_Y / TILE - k, CELL.solid);
    }

    const boss = new BossBody(g, 200, FLOOR_Y, 3);
    boss.restore({ ...boss.checkpoint(), facing: 1, grounded: true, state: "wave", stateT: 0 });

    while (boss.pendingWaves.length === 0 && boss.state === "wave") {
      boss.step(STEP, 290, FLOOR_Y);
    }

    return { blade: boss.attackBox()?.right ?? 0, wave: boss.pendingWaves[0]?.x ?? 0 };
  };

  const shut = thrust(2);
  const over = thrust(1);
  check(
    "a boss's blade and its wave stop at a pillar, not at a step",
    shut.blade <= 15 * TILE && shut.wave <= 15 * TILE && over.blade > 17 * TILE,
    `pillar ${shut.blade}/${shut.wave}, step ${over.blade}`,
  );
}

{
  const rush = (high: number) => {
    const g = testGrid();

    for (let c = 16; c < g.cols; c += 1) {
      for (let k = 1; k <= high; k += 1) {
        g.set(c, FLOOR_Y / TILE - k, CELL.solid);
      }
    }

    const boss = new BossBody(g, 200, FLOOR_Y, 2);
    boss.restore({ ...boss.checkpoint(), facing: 1, grounded: true, state: "charge", stateT: 0 });
    let ran = 0;

    while (boss.state === "charge" && ran < 2) {
      boss.step(STEP, 400, FLOOR_Y);
      ran += STEP;
    }

    return { ran, x: boss.x, y: boss.y };
  };

  const step = rush(1);
  const wall = rush(4);
  check(
    "a charge runs up a step",
    step.x > 16 * TILE && step.y === FLOOR_Y - TILE,
    `x=${step.x.toFixed(0)} y=${step.y.toFixed(0)}`,
  );
  check(
    "a charge is over once it meets a wall",
    wall.x < 16 * TILE && wall.ran < step.ran - 0.1,
    `${wall.ran.toFixed(2)}s, ${step.ran.toFixed(2)}s in the open`,
  );
}

{
  const boss = new BossBody(testGrid(), 200, FLOOR_Y, 2);
  const alone = boss.maxHp;
  boss.face(2);
  boss.hp *= 0.5;
  const pair = boss.maxHp;
  boss.face(1);
  check(
    "a boss is as big as its fight is crowded, and keeps its share of life",
    pair > alone * 1.5 && Math.abs(boss.maxHp - alone) < 0.01 && Math.abs(boss.hpFrac - 0.5) < 0.01,
    `${alone} alone, ${pair.toFixed(0)} for two`,
  );
}

const peak = (n: number, players = 1) => pressure(n, 9, players);

const nightOf = (night: number, seconds: number, at: Spot, world: World) => {
  const d = new Director();
  d.begin(night);
  const cues: { t: number; cue: Cue }[] = [];

  for (let t = 0; t < seconds; t += STEP) {
    for (const cue of d.step(STEP, {
      alive: 0,
      beacon: false,
      count: () => 0,
      grid: world.grid,
      players: [at],
    })) {
      cues.push({ cue, t });
    }
  }

  return { cues, d };
};

{
  const world = genWorld(5);
  const { cues, d } = nightOf(2, CALM + nightLength(2) + 1, world.spawn, world);
  const kinds = cues.map((c) => c.cue.kind);
  check(
    "a night falls, sends enemies and a moonfall, and ends at dawn",
    kinds[0] === "nightfall" &&
      kinds.at(-1) === "dawn" &&
      kinds.includes("spawn") &&
      kinds.includes("meteor") &&
      d.night === 3 &&
      d.phase === "calm",
  );
  const spawns = cues.flatMap((c) => (c.cue.kind === "spawn" ? c.cue.spawns : []));
  check(
    "enemies arrive near the player but never on top",
    spawns.length > 10 &&
      spawns.every((s) => {
        const gap = Math.abs(s.x - world.spawn.x);

        return gap > 90 && gap < 240;
      }),
    `${spawns.length} spawns`,
  );
  const early = new Director();
  early.begin(3);
  early.callNight();
  early.step(STEP, {
    alive: 0,
    beacon: false,
    count: () => 0,
    grid: world.grid,
    players: [world.spawn],
  });
  check("a calm ends when the night is called", early.phase === "night" && early.night === 3);
  const boss = nightOf(5, 200, world.spawn, world);
  check(
    "a boss night holds until the boss falls",
    isBossNight(5) && boss.d.phase === "night" && boss.d.night === 5,
  );
  boss.d.bossSlain();
  check("…and then turns to the next biome", boss.d.night === 6 && boss.d.biome === 2);
  check(
    "each night presses harder, and harder on two",
    [1, 2, 3, 6, 9].every((n) => peak(n + (isBossNight(n + 1) ? 2 : 1)) > peak(n)) &&
      peak(3, 2) > peak(3),
  );
  const copy = new Director();
  copy.restore(wire(d.checkpoint()));
  check(
    "the director survives the wire",
    JSON.stringify(copy.checkpoint()) === JSON.stringify(d.checkpoint()),
  );
}

{
  const riven = spawn(120, FLOOR_Y, "riven");
  run(riven, 3, { right: true });
  const x0 = riven.x;
  riven.buffer(inp({ right: true, specialPressed: true }));
  riven.step(STEP);
  check(
    "riven blink teleports forward",
    riven.x - x0 > 40 && riven.iframes > 0,
    `dx=${(riven.x - x0).toFixed(0)}`,
  );

  const mooni = spawn(240, FLOOR_Y, "mooni");
  mooni.buffer(inp({ specialPressed: true }));
  mooni.step(STEP);
  check("mooni heal queues HP", mooni.pendingHeal > 0);

  const sal = spawn(120, FLOOR_Y, "salamander");
  run(sal, 3, { right: true });
  let shot = false;
  sal.buffer(inp({ specialPressed: true }));
  sal.step(STEP);

  for (let f = 0; f < 40 && !shot; f += 1) {
    if (sal.pendingShot && sal.pendingShot.vx > 0) {
      shot = true;
    }

    sal.buffer(NEUTRAL);
    sal.step(STEP);
  }

  check("salamander flame-wave fires forward", shot);
}

{
  const g = testGrid();
  const boss = new BossBody(g, 240, FLOOR_Y, 1);
  const { maxHp } = boss;
  let sawAttack = false;
  let sawWave = false;
  const volleys: number[] = [];

  for (let f = 0; f < 3000 && volleys.length < 3; f += 1) {
    boss.step(STEP, 200, FLOOR_Y);

    if (
      boss.state === "wave" ||
      boss.state === "jump" ||
      boss.state === "punch" ||
      boss.state === "slam"
    ) {
      sawAttack = true;
    }

    if (boss.pendingWaves.length > 0) {
      volleys.push(f);
      sawWave = true;
      boss.pendingWaves.length = 0;
    }
  }

  check("boss attacks the player", sawAttack);
  check(
    "one wave attack is one volley",
    volleys.every((f, i) => i === 0 || f - (volleys[i - 1] ?? 0) > 20),
    volleys.join(","),
  );
  check("boss can fire a flame wave", sawWave);

  while (boss.hp > maxHp / 2) {
    boss.step(STEP, 200, FLOOR_Y);
    boss.takeHit(2, 0, 1);
  }

  boss.takeHit(2, 0, 1);
  check("boss enters phase 2 at half HP", boss.phase === 2, `hp=${boss.hp}/${maxHp}`);
  let guard = 0;

  while (!boss.dead && guard < 400) {
    guard += 1;
    boss.step(STEP, 200, FLOOR_Y);
    boss.takeHit(3, 0, 1);
  }

  check("boss dies at 0 HP", boss.dead && boss.state === "dead");
}

{
  const m = baseMods();
  const d0 = m.dmg;
  const h0 = m.maxHearts;
  const edge = RELICS.find((r) => r.id === "edge");
  edge?.apply(m);
  const vigor = RELICS.find((r) => r.id === "vigor");
  vigor?.apply(m);
  check(
    "relics stack onto mods",
    m.dmg > d0 && m.maxHearts === h0 + 1,
    `dmg=${m.dmg} hp=${m.maxHearts}`,
  );
  const picks = pickRelics(3, new Set());
  const ids = new Set(picks.map((r) => r.id));
  check("shop offers 3 distinct relics", picks.length === 3 && ids.size === 3);
  const excl = new Set(RELICS.slice(0, -1).map((r) => r.id));
  check("shop respects owned exclusions", pickRelics(3, excl).length === 1);
}

{
  const m = { bestNight: 0, runs: 0, shards: 0, unlocked: ["axion", "reaper"], upgrades: {} };
  check(
    "giving up on the first night pays nothing",
    payFor(m, { night: 1, since: { night: 1, taken: 0 }, taken: 0 }) === 0,
  );
  check("free warriors start unlocked", isUnlocked(m, "axion") && isUnlocked(m, "reaper"));
  check("paid warriors start locked", !isUnlocked(m, "riven") && !isUnlocked(m, "mooni"));
  const earned = payFor(m, { night: 5, since: { night: 1, taken: 0 }, taken: 40 });
  bank(m, { earned, ended: true, night: 5 });
  check(
    "run banks shards + best night",
    earned === 30 && m.shards === 30 && m.bestNight === 5 && m.runs === 1,
    `earned=${earned}`,
  );
  check(
    "a guest is paid only for the nights they were there",
    payFor(m, { night: 9, since: { night: 9, taken: 500 }, taken: 500 }) === 0 &&
      payFor(m, { night: 9, since: { night: 8, taken: 0 }, taken: 0 }) > 0,
  );

  const pay = [2, 3, 4, 5].map((night) =>
    payFor(m, { night, since: { night: 1, taken: 0 }, taken: 0 }),
  );

  check(
    "each night survived pays more than the last",
    pay.every((p, i) => i < 2 || p - (pay[i - 1] ?? 0) > (pay[i - 1] ?? 0) - (pay[i - 2] ?? 0)),
    pay.join(", "),
  );
  check(
    "affordable unlock spends shards",
    unlockHero(m, "riven") && isUnlocked(m, "riven") && m.shards === 10,
  );
  check(
    "unaffordable unlock is refused",
    !unlockHero(m, "mooni") && !isUnlocked(m, "mooni") && m.shards === 10,
  );
}

{
  const m = { bestNight: 0, runs: 0, shards: 300, unlocked: ["axion"], upgrades: {} };
  check(
    "buy upgrade spends shards",
    buyUpgrade(m, "vitality") && upgradeLevel(m, "vitality") === 1 && m.shards === 270,
  );
  check("run bonus reflects level", runBonuses(m).hearts === 1);
  buyUpgrade(m, "vitality");
  buyUpgrade(m, "vitality");
  check("upgrade caps at max", !buyUpgrade(m, "vitality") && upgradeLevel(m, "vitality") === 3);
  const poor = { bestNight: 0, runs: 0, shards: 0, unlocked: ["axion"], upgrades: {} };
  check(
    "unaffordable upgrade refused",
    !buyUpgrade(poor, "edge") && upgradeLevel(poor, "edge") === 0,
  );
}

{
  const m = new VersusMatch();
  check("versus starts in the lobby", m.phase === "waiting" && !m.frozen);
  m.beginMatch();
  check(
    "round 1 opens as a frozen countdown",
    m.phase === "countdown" && m.round === 1 && m.frozen,
  );
  check("no damage lands during the countdown", !m.damage("guest", 2) && m.hp.guest === VS_HEARTS);
  let t: string | null = null;

  for (let f = 0; f < 180 && t !== "fight"; f += 1) {
    t = m.step(STEP);
  }

  check("countdown releases into fighting", t === "fight" && m.phase === "fighting" && !m.frozen);
  check(
    "a hit takes the victim's OWN hearts",
    !m.damage("guest", 1) && m.hp.guest === VS_HEARTS - 1 && m.hp.host === VS_HEARTS,
  );
  check(
    "per-hit damage is capped",
    !m.damage("guest", 99) && m.hp.guest === VS_HEARTS - 1 - VS_HIT_CAP,
  );
  let ended = false;

  for (let i = 0; i < 9 && !ended; i += 1) {
    ended = m.damage("guest", 2);
  }

  check(
    "a KO ends the round for the survivor",
    ended && m.phase === "roundEnd" && m.winner === "host" && m.score.host === 1,
  );
  t = null;

  for (let f = 0; f < 300 && t === null; f += 1) {
    t = m.step(STEP);
  }

  check(
    "round end resets a fresh round",
    t === "respawn" && m.round === 2 && m.hp.guest === VS_HEARTS && m.phase === "countdown",
  );
  let sawEnd: string | null = null;

  for (let r = 0; r < 8 && m.phase !== "matchEnd"; r += 1) {
    while (m.phase === "countdown") {
      m.step(STEP);
    }

    while (m.phase === "fighting") {
      m.damage("guest", VS_HIT_CAP);
    }

    while (m.phase === "roundEnd") {
      const x = m.step(STEP);

      if (x) {
        sawEnd = x;
      }
    }
  }

  check(
    "first to 3 rounds takes the match",
    sawEnd === "matchEnd" && m.winner === "host" && m.score.host === VS_WIN_SCORE,
  );
  check("rematch waits out the end hold", !m.canRematch);

  for (let f = 0; f < 180; f += 1) {
    m.step(STEP);
  }

  check("rematch arms after the hold", m.canRematch);
  m.beginMatch();
  check(
    "rematch wipes the score",
    m.round === 1 && m.score.host === 0 && m.score.guest === 0 && m.phase === "countdown",
  );
  m.reset();
  check(
    "opponent leaving resets to the lobby",
    m.phase === "waiting" && m.round === 0 && m.hp.host === VS_HEARTS,
  );
  const h = new VersusMatch();
  h.beginMatch();

  while (h.phase === "countdown") {
    h.step(STEP);
  }

  h.damage("host", 1);
  h.heal("host", 5);
  check("self-heal restores own hearts, capped", h.hp.host === VS_HEARTS);
}

{
  const buried = Array.from({ length: 40 }, (_, seed) => genWorld(seed + 1)).filter(
    ({ grid, spawn: at }) =>
      [at.x, at.x + APART].some(
        (x) =>
          grid.solidInRect(x - PLAYER_HALF_W, at.y - PLAYER_BODY_H, x + PLAYER_HALF_W, at.y - 1) ||
          !grid.solidInRect(x - 1, at.y, x + 1, at.y + TILE * 2),
      ),
  );

  check("two heroes both start on open ground", buried.length === 0, `${buried.length} of 40 maps`);
}

{
  const a = duelWorld();
  const { cells, cols, rows } = a.grid;
  let sym = true;

  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      if (cells[y * cols + x] !== cells[y * cols + (cols - 1 - x)]) {
        sym = false;
      }
    }
  }

  check("versus arena is mirror-symmetric", sym);
  const sp = a.spawn;
  const mid = (cols * TILE) / 2;
  check(
    "versus spawn is on the left half with footing",
    sp.x < mid && a.grid.solidInRect(sp.x - 4, sp.y, sp.x + 4, sp.y + 2),
    `spawn=(${sp.x},${sp.y})`,
  );

  const clear = (x: number) =>
    !a.grid.solidInRect(x - PLAYER_HALF_W, sp.y - PLAYER_BODY_H + 2, x + PLAYER_HALF_W, sp.y - 2);

  check(
    "versus spawn boxes are clear of geometry",
    clear(sp.x) && clear(cols * TILE - sp.x),
    `spawn=(${sp.x},${sp.y})`,
  );
  {
    const mirrorX = cols * TILE - sp.x;
    const host = new PlayerBody(a.grid, sp.x, sp.y, HEROES.axion.kit);
    let lastX = Number.NaN;
    let movingSince = 0;
    let lastJump = -1e9;
    let closest = Infinity;

    for (let f = 0; f < 180; f += 1) {
      const t = (f / 60) * 1000;
      const dx = mirrorX - host.x;
      closest = Math.min(closest, Math.abs(dx));
      const moved = Math.abs(host.x - lastX) > 0.5;
      lastX = host.x;

      if (moved || Math.abs(dx) <= 30) {
        movingSince = t;
      }

      const stalled = t - movingSince > 120 && t - lastJump > 500;

      if (stalled) {
        lastJump = t;
      }

      host.buffer(inp({ jumpHeld: true, jumpPressed: stalled, left: dx < -30, right: dx > 30 }));
      host.step(1 / 60);
    }

    check(
      "a duelist can cross the arena to the opposing spawn",
      closest <= 30,
      `closest=${closest.toFixed(0)}px of ${Math.abs(mirrorX - sp.x)}px`,
    );
  }
}

const script = (f: number) => ({
  attackPressed: f === 20,
  dashPressed: f === 70,
  jumpHeld: f % 50 < 10,
  jumpPressed: f % 50 === 0,
  left: f >= 40 && f <= 90,
  right: f < 40 || f > 90,
});

{
  const a = spawn();
  const b = spawn();

  for (let f = 0; f < 120; f += 1) {
    a.buffer(inp(script(f)));
    a.step(STEP);
    b.buffer(inp(script(f)));
    b.step(STEP);
  }

  check(
    "prediction determinism: same input → same trajectory",
    Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9 && a.swingId === b.swingId,
    `dx=${Math.abs(a.x - b.x)}`,
  );
}

{
  const hands: Partial<BodyInput>[] = [
    {},
    { jumpHeld: true, jumpPressed: true, right: true },
    { attackPressed: true, down: true, left: true },
    { dashPressed: true, specialPressed: true, up: true },
  ];

  const keys = [
    "left",
    "right",
    "up",
    "down",
    "jumpHeld",
    "jumpPressed",
    "dashPressed",
    "attackPressed",
    "specialPressed",
  ] as const;

  check(
    "a packed input tick unpacks to the same input",
    hands.every((h) => {
      const i = inp(h);
      const back = unpackInput(heldBits(i) + pressBits(i));

      return keys.every((k) => back[k] === (i[k] ?? false));
    }),
  );

  const both = unpackInput(
    mergePresses(
      pressBits(inp({ jumpPressed: true })),
      pressBits(inp({ dashPressed: true, jumpPressed: true })),
    ),
  );

  check(
    "presses from two frames before one step merge",
    both.jumpPressed && both.dashPressed && !both.attackPressed,
  );
  const b = spawn(120, FLOOR_Y, "reaper");
  run(b, 20, { right: true }, { 3: { jumpPressed: true }, 9: { attackPressed: true } });
  const row = decodePlayer(wire(encodePlayer(b)));
  check(
    "a player row keeps position to 0.1 px and every clip flag",
    Math.abs(row.x - b.x) <= 0.05 &&
      Math.abs(row.y - b.y) <= 0.05 &&
      row.grounded === b.grounded &&
      row.facing === b.facing &&
      row.swingId === b.swingId &&
      row.attackStep === b.attackStep,
  );
  const hurt = decodeEdge(wire(encodeEdge(4, 120, { dir: -1, kind: "hurt" })));
  const spawned = decodeEdge(wire(encodeEdge(5, 130, { kind: "spawn", x: 40, y: 200 })));
  const freeze = decodeEdge(wire(encodeEdge(6, 131, null)));
  check(
    "host edges round-trip with their tick",
    hurt?.edge?.kind === "hurt" &&
      hurt.edge.dir === -1 &&
      hurt.tick === 120 &&
      spawned?.edge?.kind === "spawn" &&
      spawned.edge.x === 40 &&
      freeze !== null &&
      freeze.edge === null,
  );
  check(
    "the input parser rejects junk bits, empty and unstamped sends",
    readNetInputs({ room: 1, seq: 9, t: 1e12, ticks: [3, 4] }) !== null &&
      readNetInputs({ room: 1, seq: 9, t: 1e12, ticks: [] }) === null &&
      readNetInputs({ room: 1, seq: 9, t: 1e12, ticks: [99_999] }) === null &&
      readNetInputs({ room: 1, seq: 9.5, t: 1e12, ticks: [1] }) === null &&
      readNetInputs({ room: 1, seq: 9, ticks: [3, 4] }) === null,
  );

  check("the snapshot parser takes the row a hero sends", parsed([encodePlayer(b)]) !== null);
  check("the snapshot parser rejects a short player row", parsed([[1, 2, 3]]) === null);
  const tag = runTag("host:1:x");
  check(
    "run tags are stable and distinct",
    tag === runTag(["host", "1", "x"].join(":")) && tag !== runTag("host:2:x"),
  );
  const pose = decodePlayer(encodePlayer(b));
  const far = { ...pose, x: pose.x + 300 };
  check(
    "a puppet holds, then steps across a teleport instead of gliding",
    lerpPlayer(pose, far, 0.6).x === pose.x && lerpPlayer(pose, far, 1.2).x === far.x,
  );
  const near = { ...pose, x: pose.x + 4 };
  check(
    "…and blends ordinary motion",
    Math.abs(lerpPlayer(pose, near, 0.5).x - (pose.x + 2)) < 1e-9,
  );
  const dashed = { ...pose, x: pose.x + 96, y: pose.y + 60 };
  check(
    "…and a dash across a late snapshot",
    Math.abs(lerpPlayer(pose, dashed, 0.5).x - (pose.x + 48)) < 1e-9,
  );
}

{
  const N = 200;
  let stranded = 0;
  let surfaces = 0;
  const layouts = new Set<string>();

  for (let seed = 1; seed <= N; seed += 1) {
    const w = genWorld(seed);
    layouts.add(w.districts.map((d) => d.kind).join(","));

    for (const s of surfacesOf(w.grid)) {
      const at = { x: ((s.x0 + s.x1 + 1) / 2) * TILE, y: (s.r + 1) * TILE };
      surfaces += 1;
      stranded += canReach(w.grid, w.spawn, at) && canReach(w.grid, at, w.spawn) ? 0 : 1;
    }
  }

  check(
    "every ledge of every map can be reached and left",
    stranded === 0,
    `${stranded}/${surfaces} stranded`,
  );
  check("seeds shuffle the districts", layouts.size > 60, `${layouts.size} layouts`);
  const [a, b] = [genWorld(9), genWorld(9)];
  check(
    "a map is rebuilt from its seed alone",
    a.grid.cells.every((v, i) => v === b.grid.cells[i]),
  );
}

{
  const p = spawn(120, FLOOR_Y, "reaper");
  run(p, 30, { right: true }, { 12: { dashPressed: true }, 3: { jumpPressed: true } });
  p.buffer(inp({ attackPressed: true }));
  p.step(STEP);
  const twin = new PlayerBody(testGrid(), 0, 0, HEROES.reaper.kit);
  twin.restore(wire(p.checkpoint()));
  check(
    "player checkpoint survives the wire",
    JSON.stringify(twin.checkpoint()) === JSON.stringify(p.checkpoint()),
  );
  run(p, 40, { left: true }, { 20: { jumpPressed: true }, 5: { specialPressed: true } });
  run(twin, 40, { left: true }, { 20: { jumpPressed: true }, 5: { specialPressed: true } });
  check(
    "restored player body replays identically",
    JSON.stringify(twin.checkpoint()) === JSON.stringify(p.checkpoint()),
  );
  const g = testGrid();

  for (const kind of [ENEMIES.warrior, ENEMIES.archer, ENEMIES.bomber, ENEMIES.spearman]) {
    const e = new EnemyBody(kind, g, 300, FLOOR_Y);

    for (let i = 0; i < 50; i += 1) {
      e.step(STEP, 200, FLOOR_Y);
    }

    const copy = new EnemyBody(kind, g, 0, 0);
    copy.restore(wire(e.checkpoint()));

    for (let i = 0; i < 90; i += 1) {
      e.step(STEP, 200 + i, FLOOR_Y);
      copy.step(STEP, 200 + i, FLOOR_Y);
    }

    check(
      `restored ${kind.name} replays identically`,
      JSON.stringify(copy.checkpoint()) === JSON.stringify(e.checkpoint()),
      e.state,
    );
  }

  const boss = new BossBody(g, 240, FLOOR_Y, 2);

  for (let i = 0; i < 200; i += 1) {
    boss.step(STEP, 120, FLOOR_Y);
  }

  const bossCopy = new BossBody(g, 0, 0, 2);
  bossCopy.restore(wire(boss.checkpoint()));

  const dice = checkpointRng();

  for (const twinned of [boss, bossCopy]) {
    restoreRng(dice);

    for (let i = 0; i < 120; i += 1) {
      twinned.step(STEP, 120 + i, FLOOR_Y);
    }
  }

  check(
    "restored boss replays identically",
    JSON.stringify(bossCopy.checkpoint()) === JSON.stringify(boss.checkpoint()),
    boss.state,
  );

  const vs = new VersusMatch();
  vs.beginMatch();
  vs.step(5);
  vs.damage("guest", 2);
  const vsCopy = new VersusMatch();
  vsCopy.restore(wire(vs.checkpoint()));
  check(
    "versus match checkpoint round-trips",
    JSON.stringify(vsCopy.checkpoint()) === JSON.stringify(vs.checkpoint()) &&
      vsCopy.encode().guestHp === VS_HEARTS - 2,
  );

  reseed(7);
  rand();
  rand();
  const word = checkpointRng();
  const expected = [rand(), rand(), rand()];
  restoreRng(word);
  check(
    "rng checkpoint resumes the exact stream without a draw",
    expected.every((v) => v === rand()),
  );

  const readiness = p.checkpoint();
  check(
    "special readiness: idle body is ready",
    specialReadiness({
      ...readiness,
      striking: false,
      dashTime: 0,
      dead: false,
      downed: false,
      hurtStun: 0,
      specialActive: false,
      specialCd: 0,
    }).kind === "ready",
  );
  check(
    "special readiness: cooldown reports remaining",
    specialReadiness({
      ...readiness,
      striking: false,
      dashTime: 0,
      dead: false,
      downed: false,
      hurtStun: 0,
      specialActive: false,
      specialCd: 1.5,
    }).kind === "cooldown",
  );
  check(
    "special readiness: a downed body is busy",
    specialReadiness({ ...readiness, downed: true, specialCd: 0, striking: false }).kind === "busy",
  );

  const room: NetRoom = { mode: "coop", seed: 77, seq: 3 };

  const checkpoint: ExpeditionCheckpoint = {
    accumulator: 0,
    arrows: [],
    beacon: { fill: 0.4, x: 80, y: 60 },
    bolts: [{ biome: 0, dmg: 1, left: 0.5, x: 70, y: 60 }],
    boss: boss.checkpoint(),
    bossDeathAge: 0,
    combo: 0,
    comboTime: 0,
    director: {
      bag: ["hunt", "storm"],
      calls: 1,
      held: 3,
      meteors: 1,
      night: 3,
      omen: "vigil",
      omenT: 0,
      phase: "night",
      spawnT: 0.4,
      t: 12,
    },
    dry: 4,
    taken: 30,
    bare: 1,
    tally: { bestCombo: 3, by: "", foes: 9 },
    embers: 1,
    enemies: [
      {
        body: new EnemyBody(ENEMIES.warrior, g, 300, FLOOR_Y).checkpoint(),
        deathAge: null,
        id: 1,
        name: "warrior",
        tint: 0xff_ff_ff,
      },
    ],
    fountain: null,
    freeze: 0,
    gold: 12,
    hazards: [],
    hearts: 3,
    lastStand: { bleed: 4, id: "guest", revive: 0.5 },
    maxHearts: 3,
    merchant: [],
    mode: "coop",
    mods: baseMods(),
    moonfalls: [{ fall: "relic", landed: false, left: 1, x: 90, y: 60 }],
    nextEnemyId: 2,
    phase: { kind: "active" },
    pickups: [{ age: 1, kind: "shard", vx: 0, vy: 0, x: 40, y: 60 }],
    players: [
      {
        body: p.checkpoint(),
        combat: {
          bossSpecial: -1,
          bossSwing: -1,
          hitSpecial: [],
          hitSwing: [1],
          lastSpecial: -1,
          lastSwing: 2,
        },
        hero: "reaper",
        id: "host",
        versusHits: { special: 0, swing: 0 },
      },
      {
        body: twin.checkpoint(),
        combat: {
          bossSpecial: -1,
          bossSwing: -1,
          hitSpecial: [],
          hitSwing: [],
          lastSpecial: -1,
          lastSwing: -1,
        },
        hero: "axion",
        id: "guest",
        versusHits: { special: 0, swing: 0 },
      },
    ],
    relics: [RELICS[0]?.id ?? ""],
    rifts: [{ affix: null, left: 0.4, name: "archer", x: 50, y: 60 }],
    rng: word,
    room: 3,
    runId: "host:1",
    score: 40,
    seats: { guest: "guest", host: "host" },
    shots: [
      {
        dmg: 1,
        hit: [1],
        hitBoss: false,
        hitP: [],
        life: 1,
        look: "crescent",
        owner: "host",
        vx: 3,
        vy: 0,
        x: 1,
        y: 2,
      },
    ],
    t: 400,
    term: 0,
    version: 1,
    versus: null,
    writer: "host",
  };

  const ok = readCheckpoint(wire({ checkpoint, room }));
  check("validator admits a host-shaped checkpoint", ok.kind === "ready");
  check(
    "absent shared state is absent, not invalid",
    readCheckpoint(null).kind === "absent" && readCheckpoint({}).kind === "absent",
  );

  const reject = (label: string, patch: Readonly<Record<string, JsonValue>>, r: NetRoom = room) => {
    check(
      `validator rejects ${label}`,
      readCheckpoint(wire({ checkpoint: { ...checkpoint, ...patch }, room: r })).kind === "invalid",
    );
  };

  reject("a room seq mismatch", { room: 4 });
  const [first] = checkpoint.players;

  if (first) {
    reject("a swing hit on an unknown enemy", {
      players: [{ ...first, combat: { ...first.combat, hitSwing: [9] } }],
    });
  }

  reject("a last stand on a missing seat", { lastStand: { bleed: 1, id: "ghost", revive: 0 } });
  reject("an enemy id past the allocator", { nextEnemyId: 1 });
  reject("night zero", { director: { meteors: 0, night: 0, phase: "night", spawnT: 0, t: 0 } });
  reject("a rift for an enemy that does not exist", {
    rifts: [{ affix: null, left: 0.4, name: "ghost", x: 50, y: 60 }],
  });
  reject("a versus checkpoint carrying last stand", {
    lastStand: { bleed: 1, id: "host", revive: 0 },
    mode: "versus",
    versus: vs.checkpoint(),
  });
  reject("a coop checkpoint on a versus room", {}, { ...room, mode: "vs" });
}

{
  check("room code parses case-insensitively", parseRoomCode(" ab3z ") === "AB3Z");
  check(
    "room code rejects the wrong length",
    parseRoomCode("ABC") === null && parseRoomCode("ABCDE") === null,
  );
  const link = partyLink("https://lunerfall.vibedgames.com/?hero=axion&debug=1#x", "AB3Z", "vs");
  check(
    "invite link carries only room + mode",
    link === "https://lunerfall.vibedgames.com/?party=AB3Z&mode=vs",
  );
  check("coop invite omits mode", !partyLink("https://x.test/", "AB3Z", "coop").includes("mode"));

  const ended = newRunState(baseMods());
  ended.gold = 60;
  ended.score = 90;
  Object.assign(ended.tally, { bestCombo: 4, by: "THE WARDEN", foes: 12 });
  const banked = settleRun(ended, 3, true);
  check(
    "a finished run is banked with what it did",
    banked.earned > 0 && banked.record && banked.foes === 12 && banked.by === "THE WARDEN",
  );
  const kept = newRunState(baseMods());
  bankSoFar(kept, 2);
  const early = kept.banked;
  bankSoFar(kept, 3);
  check(
    "each dawn puts the pay away, and the end adds only what is left",
    early > 0 && settleRun(kept, 3, true).earned === kept.banked && kept.banked === banked.earned,
    `${early} then ${kept.banked}`,
  );
  const looked = settleRun(newRunState(baseMods()), 3, false);
  check("a run that does not count earns nothing", looked.earned === 0 && !looked.record);

  const strike = enemyPose(ENEMIES.warrior, { elapsed: 0, state: "attack" });
  const { active } = ENEMIES.warrior;
  const { blow } = FOE_REELS.warrior;
  const spent = enemyPose(ENEMIES.warrior, { elapsed: active, state: "attack" });
  check(
    "a blow is drawn for exactly as long as it can hurt",
    strike?.clip === blow.clip &&
      strike.frame === blow.at &&
      spent?.clip === blow.clip &&
      spent.frame === blow.to,
  );
  check(
    "locomotion keeps the authored loop",
    enemyPose(ENEMIES.warrior, { elapsed: 1, state: "chase" }) === null,
  );
  const acting = new BossActing("pyrelord");
  acting.pose({ elapsed: 0.1, state: "slam" });
  const landing = acting.pose({ elapsed: 0.05, state: "idle" });
  check(
    "boss slam landing finishes its drawing after touchdown",
    landing?.clip === "leap" && landing.frame > 5,
  );
  check(
    "boss idle without a slam has no pose",
    new BossActing("pyrelord").pose({ elapsed: 0.05, state: "idle" }) === null,
  );

  const undrawn = BOSS_KINDS.flatMap(({ moves, name, sheet }) => {
    const seeks = moves.burrow === undefined ? (["jump", "slam"] as const) : (["burrow"] as const);

    const known = (["punch", "wave", "charge", "cast"] as const).filter(
      (move) => moves[move] !== undefined,
    );

    return [...seeks, ...known].flatMap((state) =>
      new BossActing(sheet).pose({ elapsed: 0.1, state }) === null ? [`${name} ${state}`] : [],
    );
  });

  check("every move a boss can reach is drawn", undrawn.length === 0, undrawn.join(", "));
}

{
  const fly = (def: World, target: Spot) => {
    const b = new PlayerBody(def.grid, def.spawn.x, def.spawn.y, HEROES.axion.kit);
    const nav = new Navigator();
    const pilot = new Pilot();
    let prev = { dash: false, jump: false, up: false };

    for (let f = 0; f < 60 * 40; f += 1) {
      const grounded = b.grounded && b.vy >= 0;
      const step = nav.step(def.grid, { grounded, x: b.x, y: b.y }, target);
      const pickup = { dx: target.x - b.x, dy: target.y - b.y, step };

      const it = pilot.loot({
        dashReady: b.dashReady,
        frame: f,
        grounded,
        home: null,
        nearestEnemy: null,
        onWall: b.wallDir,
        pickup,
        player: { facing: b.facing, vy: b.vy },
      });

      b.buffer(
        inp({
          dashPressed: it.dash && !prev.dash,
          down: it.down,
          jumpHeld: it.jump || it.up,
          jumpPressed: (it.jump && !prev.jump) || (it.up && !prev.up),
          left: it.left,
          right: it.right,
          up: it.up,
        }),
      );
      prev = it;
      b.step(STEP);

      if (Math.abs(b.x - target.x) < 12 && Math.abs(b.y - target.y) < 20) {
        return true;
      }
    }

    return false;
  };

  let reached = 0;
  let total = 0;

  for (let seed = 1; seed <= 12; seed += 1) {
    const def = genWorld(seed);

    for (const [i, s] of surfacesOf(def.grid).entries()) {
      if (i % 5 === seed % 5) {
        total += 1;
        reached += fly(def, { x: ((s.x0 + s.x1 + 1) / 2) * TILE, y: (s.r + 1) * TILE }) ? 1 : 0;
      }
    }
  }

  check(
    "the pilot crosses the map to >=90% of ledges",
    reached / total >= 0.9,
    `${reached}/${total}`,
  );
}

{
  const arena = testGrid();
  const lipX = 11 * TILE + PLAYER_HALF_W - 1;
  {
    const b = spawn(lipX);
    let worst = false;
    let apex = b.y;

    for (let f = 0; f < 70; f += 1) {
      b.buffer(inp({ jumpHeld: true, jumpPressed: f === 0, left: f > 12 }));
      b.step(STEP);
      worst ||= embedded(arena, b);
      apex = Math.min(apex, b.y);
    }

    check("a jump that clips a lip by 1px never embeds the shoulder", !worst);
    check(
      "…and is nudged round the lip instead of losing the jump",
      FLOOR_Y - apex > 40,
      `${(FLOOR_Y - apex).toFixed(1)}px`,
    );
  }

  {
    const b = spawn(8 * TILE + 8);
    const x0 = b.x;
    run(b, 40, { jumpHeld: true }, { 0: { jumpPressed: true } });
    check("a square head-bonk still stops the jump without shifting x", b.x === x0 && b.grounded);
  }

  {
    const b = spawn(lipX + 8);
    b.shift(-10, -(FLOOR_Y - 11 * TILE) + 4);
    check("a reconcile shift into a tile is pushed back out", !embedded(arena, b));
    run(b, 30, { left: true });
    check("…and the body walks on from there without embedding", !embedded(arena, b));
  }

  {
    const { grid, spawn: at } = genWorld(3);
    const b = new PlayerBody(grid, at.x, at.y, HEROES.axion.kit);
    b.shift(0, 90);
    check("a shift deep into the earth comes back up to the surface", !embedded(grid, b));
    run(b, 30, {});
    check("…and stands there", b.grounded && Math.abs(b.y - at.y) < 1, `y=${b.y.toFixed(0)}`);
  }

  const owTop = 12 * TILE;
  {
    const b = spawn(5 * TILE);
    let groundedRising = false;
    let apex = b.y;

    for (let f = 0; f < 40; f += 1) {
      b.buffer(inp({ jumpHeld: true, jumpPressed: f === 0 }));
      b.step(STEP);
      groundedRising ||= b.grounded && b.vy < 0;
      apex = Math.min(apex, b.y);
    }

    check("rising through a one-way never reads grounded", !groundedRising);
    check(
      "jump height through a one-way matches open air",
      FLOOR_Y - apex > 40 && FLOOR_Y - apex < 72,
      `${(FLOOR_Y - apex).toFixed(1)}px`,
    );
    run(b, 60, {});
    check(
      "…and lands on top of it on the way down",
      b.grounded && b.y <= owTop && owTop - b.y < 2,
      `y=${b.y.toFixed(2)}`,
    );
  }

  {
    const b = new PlayerBody(testGrid(), 5 * TILE, owTop + 1, HEROES.axion.kit);
    run(b, 3, {});
    check("feet 1px inside a one-way do not rest there", !b.grounded && b.y > owTop + 1);
  }

  let seed = 5_371_230;

  const roll = () => {
    seed = (seed * 48_271) % 2_147_483_647;

    return seed / 2_147_483_647;
  };

  const maps = [duelWorld()];

  for (let n = 1; n <= 40; n += 1) {
    maps.push(genWorld(n));
  }

  let steps = 0;
  let firstEmbed = "";
  let firstBadGround = "";

  for (const [ri, def] of maps.entries()) {
    const b = new PlayerBody(def.grid, def.spawn.x, def.spawn.y, HEROES.axion.kit);
    let held: Partial<BodyInput> = {};
    let hold = 0;

    for (let f = 0; f < 1500; f += 1) {
      if (hold <= 0) {
        const dir = roll();
        held = {
          down: roll() < 0.15,
          jumpHeld: roll() < 0.6,
          left: dir < 0.4,
          right: dir > 0.6,
          up: roll() < 0.25,
        };
        hold = 2 + Math.floor(roll() * 30);
      }

      hold -= 1;
      b.buffer(inp({ ...held, dashPressed: roll() < 0.06, jumpPressed: roll() < 0.12 }));
      b.step(STEP);
      steps += 1;

      if (!firstEmbed && embedded(def.grid, b)) {
        firstEmbed = `map ${ri} f${f} x=${b.x.toFixed(2)} y=${b.y.toFixed(2)}`;
      }

      const onSolid = def.grid.solidInRect(b.x - PLAYER_HALF_W, b.y, b.x + PLAYER_HALF_W, b.y + 2);

      if (
        !firstBadGround &&
        b.grounded &&
        !onSolid &&
        (b.vy < 0 || (TILE - (b.y % TILE)) % TILE >= 2)
      ) {
        firstBadGround = `map ${ri} f${f} y=${b.y.toFixed(2)} vy=${b.vy.toFixed(1)}`;
      }
    }
  }

  check(`fuzz: body never overlaps a solid tile (${steps} steps)`, !firstEmbed, firstEmbed);
  check("fuzz: a one-way only grounds a falling body at its top", !firstBadGround, firstBadGround);
}

{
  const g = testGrid();
  const e = new EnemyBody(ENEMIES.warden, g, 200, FLOOR_Y);

  for (let f = 0; f < 60; f += 1) {
    e.step(STEP, 320, FLOOR_Y, false);
  }

  const front = e.guards(-1);
  const back = e.guards(1);
  let gave = 0;

  for (let i = 1; i <= 6 && gave === 0; i += 1) {
    gave = e.block(1, -1) ? i : 0;

    for (let f = 0; f < 8; f += 1) {
      e.step(STEP, e.x + 100, FLOOR_Y, false);
    }
  }

  check("a warden guards its front and not its back", front && !back);
  check(
    "enough blows break the guard and leave it open",
    gave > 1 && gave <= 4 && e.state === "stagger" && !e.guards(-1),
    `${gave} blows`,
  );
}

{
  const g = testGrid();
  const e = new EnemyBody(ENEMIES.moth, g, 200, FLOOR_Y - 60);
  const prey = { x: 320, y: FLOOR_Y };
  const states = new Set<string>();
  const body = { bottom: prey.y, left: prey.x - 7, right: prey.x + 7, top: prey.y - 26 };
  let hits = 0;
  let touching = false;

  for (let f = 0; f < 60 * 16; f += 1) {
    e.step(STEP, prey.x, prey.y);
    states.add(e.state);
    const now = e.contactDamage() > 0 && rectsOverlap(e.hurtBox(), body);
    hits += now && !touching ? 1 : 0;
    touching = now;
  }

  check(
    "a moth hovers, warns, then swoops, even past a ledge in its way",
    hits >= 3 && states.has("windup") && states.has("recover"),
    `${hits} hits`,
  );
}

{
  const e = new EnemyBody(ENEMIES.stormcaller, testGrid(), 200, FLOOR_Y);
  let bolts = 0;

  for (let f = 0; f < 60 * 8; f += 1) {
    e.step(STEP, 320, FLOOR_Y);
    bolts += e.pendingBolts.splice(0).length;
  }

  check("a stormcaller calls three bolts at a time", bolts >= 3 && bolts % 3 === 0, `${bolts}`);
}

{
  const e = new EnemyBody(ENEMIES.fallen, testGrid(), 200, FLOOR_Y);
  let blasts = 0;
  const states = new Set<string>();

  for (let f = 0; f < 60 * 14; f += 1) {
    const high = f > 60 * 6;
    e.step(STEP, high ? 8 * TILE + 8 : 300, high ? 10 * TILE : FLOOR_Y);
    states.add(e.state);
    blasts += e.pendingBlast ? 1 : 0;
    e.pendingBlast = null;
  }

  check(
    "the Fallen cuts along the ground and drops on whoever climbs away",
    states.has("charge") && states.has("plunge") && blasts > 0,
    `${blasts} plunges`,
  );
}

{
  let clean = true;
  let gentle = true;
  let whole = true;

  for (let n = 1; n <= 60; n += 1) {
    reseed(n);
    const d = new Director();
    d.begin(1);
    const world = genWorld(1);
    const seen: string[] = [];

    for (let night = 1; night <= 11; night += 1) {
      clean &&= (night === 1 || isBossNight(night)) === (d.omen === "none");
      gentle &&= night > 3 || (d.omen !== "hunt" && d.omen !== "storm");
      seen.push(d.omen);
      const at = d.checkpoint();
      const twin = new Director();
      twin.restore(wire(at));
      whole &&= JSON.stringify(twin.checkpoint()) === JSON.stringify(at);
      d.bossSlain();
    }

    const five = seen.filter((o) => o !== "none").slice(0, 5);
    clean &&= new Set(five).size === 5 && world.grid.cols > 0;
  }

  check("five nights bring five different omens, never on the first or a boss's", clean);
  check("the second and third nights bring gentle omens", gentle);
  check("a director's omen and bag survive the wire", whole);
}

{
  const cuesOf = (omen: Omen, unlit = false, extra = 1) => {
    const d = new Director();
    const world = genWorld(5);
    d.begin(6);
    d.restore({ ...d.checkpoint(), omen });
    const kinds: string[] = [];

    for (let t = 0; t < CALM + nightLength(6) + extra; t += STEP) {
      const at = {
        alive: 99,
        beacon: unlit,
        count: () => 0,
        grid: world.grid,
        players: [world.spawn],
      };

      kinds.push(...d.step(STEP, at).map((c) => c.kind));
    }

    return (kind: string) => kinds.filter((k) => k === kind).length;
  };

  check("a vigil raises one beacon", cuesOf("vigil")("beacon") === 1);
  check(
    "the moon hangs until the beacon burns",
    cuesOf("vigil")("dawn") === 1 && cuesOf("vigil", true, 20)("dawn") === 0,
  );
  check("…but not forever", cuesOf("vigil", true, 27)("dawn") === 1);
  check("a hunt sends one rival", cuesOf("hunt")("rival") === 1);
  check("a storm keeps striking", cuesOf("storm")("bolts") > 12);
  check("a shower keeps falling", cuesOf("shower")("meteor") > 10);
}

{
  let kept = true;
  const verbs = RELICS.filter((r) => r.verb).map((r) => r.id);

  for (let n = 0; n < 200; n += 1) {
    reseed(n + 1);
    kept &&= pickOffers(3, new Set()).some((r) => r.verb);
  }

  check("every calm offers a relic that changes a move", kept);
  check(
    "at least a third of the relics change a move",
    verbs.length * 3 >= RELICS.length,
    `${verbs.length}/${RELICS.length}`,
  );
}

{
  const arc = (presses: number[], hold: number, jumps = 1) => {
    const b = spawn(8 * TILE + 8 + 90);
    b.airJumps = jumps;
    run(b, 1, {});
    let apex = b.y;
    let air = 0;

    for (let f = 0; f < 200 && (f === 0 || !b.grounded); f += 1) {
      const last = presses.findLast((at) => at <= f) ?? 0;
      b.buffer(inp({ jumpHeld: f - last < hold, jumpPressed: presses.includes(f) }));
      b.step(STEP);
      apex = Math.min(apex, b.y);
      air = f + 1;
    }

    return { air: air / 60, leaps: b.leaps, up: FLOOR_Y - apex };
  };

  const once = arc([0], 60);
  const twice = arc([0, 25], 60);
  const thrice = arc([0, 25, 50, 75], 60);
  const fed = arc([0, 25, 50, 75], 60, 2);
  check(
    "a held jump hangs for most of a second",
    once.air > 0.75 && once.air < 0.95,
    `${once.air.toFixed(2)} s`,
  );
  check(
    "a tap is a hop, a hold is a jump",
    arc([0], 2).up < once.up / 2,
    `${arc([0], 2).up.toFixed(0)} and ${once.up.toFixed(0)}px`,
  );
  check(
    "every hero jumps twice, and only twice",
    twice.up > once.up + 40 && twice.leaps === 1 && thrice.leaps === 1,
    `${once.up.toFixed(0)}, ${twice.up.toFixed(0)}px`,
  );
  check(
    "a feather buys a third jump, and only that",
    fed.up > twice.up + 20 && fed.leaps === 2,
    `${fed.up.toFixed(0)}px`,
  );
  check("a tapped second jump is lower than a held one", arc([0, 25], 3).up < twice.up - 20);

  const gaps = Array.from({ length: 12 }, (_, i) => i + 2);
  const dropped = gaps.filter((gap) => [1, 4, 60].some((hold) => arc([0, gap], hold).leaps !== 1));
  check(
    "a second press jumps again however soon it comes",
    dropped.length === 0,
    `lost ${dropped.join(" ")}`,
  );
}

{
  const early = spawn(8 * TILE + 8 + 90, FLOOR_Y - 60);
  let asked = false;
  let again = false;

  for (let f = 0; f < 90 && !again; f += 1) {
    const press: boolean = !asked && early.vy > 0 && FLOOR_Y - early.y < 12;
    asked ||= press;
    early.buffer(inp({ jumpHeld: asked, jumpPressed: press }));
    early.step(STEP);
    again = asked && early.vy < 0;
  }

  check(
    "a jump asked for just above the ground waits for it and keeps the second one",
    again && early.leaps === 0 && FLOOR_Y - early.y < 6,
  );
}

{
  let lost = 0;

  for (let up = 40; up < 100; up += 1) {
    for (let at = 1; at < 40; at += 1) {
      const b = spawn(8 * TILE + 8 + 90, FLOOR_Y);
      b.y -= up;
      b.grounded = false;
      b.vy = 0;
      let rose = false;

      for (let f = 0; f < 60; f += 1) {
        b.buffer(inp({ jumpHeld: f >= at, jumpPressed: f === at }));
        b.step(STEP);
        rose ||= f >= at && b.vy < -100;
      }

      lost += rose ? 0 : 1;
    }
  }

  check("no jump press on the way down is ever swallowed", lost === 0, `${lost} lost`);
}

{
  let spent = 0;

  for (let up = 40; up < 100; up += 1) {
    const g = testGrid();
    const top = (ROWS - 6) * TILE;

    for (let col = 14; col < 22; col += 1) {
      g.set(col, ROWS - 6, CELL.oneWay);
    }

    const b = new PlayerBody(g, 17 * TILE, top - up, HEROES.axion.kit);
    let asked = false;

    for (let f = 0; f < 90 && (!asked || !b.grounded) && b.leaps === 0; f += 1) {
      const press: boolean = !asked && b.vy > 0 && top - b.y < b.vy * 0.08;
      asked ||= press;
      b.buffer(inp({ jumpHeld: asked, jumpPressed: press }));
      b.step(STEP);

      if (asked && b.vy < 0) {
        break;
      }
    }

    spent += b.leaps;
  }

  check(
    "a jump asked for just above a platform keeps the second one too",
    spent === 0,
    `${spent} spent`,
  );
}

{
  const b = spawn();
  b.buffer(inp({ jumpHeld: true, jumpPressed: true }));
  b.step(STEP);
  run(b, 2, { jumpHeld: true });
  const from = b.y;
  b.applyHurt(1);
  let apex = b.y;

  for (let f = 0; f < 30; f += 1) {
    run(b, 1, { jumpHeld: true });
    apex = Math.min(apex, b.y);
  }

  check(
    "a hit at the start of a jump ends the jump",
    from - apex < 12,
    `${(from - apex).toFixed(0)}px`,
  );
}

{
  let sane = true;

  const notes = (mood: Mood, heat: number) => {
    let n = 0;

    for (let step = 0; step < BAR * 8; step += 1) {
      for (const note of scoreStep(step, mood, heat)) {
        sane &&= note.dur > 0 && note.gain > 0 && note.gain <= 1;
        n += 1;
      }
    }

    return n;
  };

  check(
    "the night's music thickens with danger",
    notes("night", 1) > notes("night", 0.4) && notes("night", 0.4) > notes("night", 0),
    `${notes("night", 0)}, ${notes("night", 0.4)}, ${notes("night", 1)} notes`,
  );
  check("every note of the score is playable", sane);
}

{
  let pits = 0;
  let stuck = 0;

  for (let seed = 1; seed <= 12; seed += 1) {
    const { grid } = genWorld(seed);

    for (let cx = 1; cx < grid.cols - 1; cx += 1) {
      for (let cy = 2; cy < grid.rows; cy += 1) {
        if (grid.cell(cx, cy) === CELL.spike) {
          const b = new PlayerBody(grid, cx * TILE + 8, cy * TILE, HEROES.axion.kit);
          pits += 1;
          b.down();
          run(b, 10, {});
          stuck += grid.spikesInRect(b.x - 6, b.y - 8, b.x + 6, b.y + 2) || !b.grounded ? 1 : 0;
        }
      }
    }
  }

  check(
    "a hero who falls over spikes lies where a rescuer can stand",
    pits > 20 && stuck === 0,
    `${stuck} of ${pits} spots`,
  );
}

{
  const worlds = [1, 5, 6, 10, 11, 15, 16, 20, 21];
  const costs = worlds.map((night) => enemyHarm(night) + 1);
  const elites = worlds.map((night) => enemyHarm(night) + eliteHarm(night) + 1);
  const bosses = worlds.map((night) => enemyHarm(night) + bossHarm(night) + 1);
  check(
    "a blow only costs more when the world turns: elites first, then bosses, then all",
    costs.join(",") === "1,1,1,1,1,1,2,2,3" &&
      elites.join(",") === "1,1,2,2,2,2,3,3,4" &&
      bosses.join(",") === "1,1,1,1,2,2,3,3,4",
    `${costs.join(",")}; ${elites.join(",")}; ${bosses.join(",")}`,
  );
  const gaps = Array.from({ length: 20 }, (_, i) => arrivalGap(i + 1));
  check(
    "the dark never sends them slower as the nights go on",
    gaps.every((gap, i) => i === 0 || gap <= (gaps[i - 1] ?? 0)),
    gaps.map((gap) => gap.toFixed(2)).join(","),
  );
  const steps = Array.from({ length: 19 }, (_, i) => enemyVigor(i + 2) - enemyVigor(i + 1));
  check(
    "enemies toughen night by night, never by more than two hits at once",
    steps.every((step) => step >= 0 && step <= 2),
    steps.join(","),
  );
}

{
  const archer = new EnemyBody(ENEMIES.archer, testGrid(), 200, FLOOR_Y);
  const plain = archer.blow(ENEMIES.archer.attackDmg);
  archer.dmgOutMult = 1.5;
  const brutal = archer.blow(ENEMIES.archer.attackDmg);
  archer.dmgOutMult += eliteHarm(6);
  const late = archer.blow(ENEMIES.archer.attackDmg);
  check(
    "a brutal blow costs one heart more, on any night",
    plain === 1 && brutal === 2 && late === 3,
    `${plain}, ${brutal}, ${late}`,
  );
}

console.log(`\n${pass} passed, ${fail} failed`);

process.exit(fail === 0 ? 0 : 1);
