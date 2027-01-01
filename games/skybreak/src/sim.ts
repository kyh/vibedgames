import { stages } from "./types.ts";
import type { Action, CombatEvent, Fighter, Hero, Input, Match, Player, Stage } from "./types.ts";

const gravity = 0.73;
const intangible = 11;
const dodgeFrames = 19;
const respawnFrames = 52;
const airJumps = 1;
const fallingSpeed = 16;

export const stats = {
  bao: { cooldown: 115, jump: 17.1, speed: 6.3, weight: 1.13 },
  kage: { cooldown: 94, jump: 18.2, speed: 7.6, weight: 0.97 },
  kiro: { cooldown: 99, jump: 17.6, speed: 8.3, weight: 1 },
  yuna: { cooldown: 92, jump: 19.1, speed: 9, weight: 0.92 },
};

interface Move {
  startup: number;
  active: number;
  duration: number;
  reach: number;
  damage: number;
  launch: number;
}

const basic = {
  bao: { active: 7, damage: 16, duration: 30, launch: 1.14, reach: 115, startup: 8 },
  kage: { active: 6, damage: 12, duration: 23, launch: 1, reach: 108, startup: 5 },
  kiro: { active: 6, damage: 11, duration: 21, launch: 1, reach: 102, startup: 4 },
  yuna: { active: 6, damage: 10, duration: 17, launch: 0.98, reach: 102, startup: 3 },
};

const special = {
  bao: { active: 8, damage: 22, duration: 46, launch: 1.32, reach: 182, startup: 14 },
  kage: { active: 5, damage: 14, duration: 30, launch: 1.08, reach: 45, startup: 9 },
  kiro: { active: 11, damage: 15, duration: 33, launch: 1.16, reach: 93, startup: 6 },
  yuna: { active: 14, damage: 10, duration: 32, launch: 1.21, reach: 116, startup: 4 },
};

const uppercut = { active: 9, damage: 13, duration: 26, launch: 1.06, reach: 147, startup: 5 };
const sweep = { active: 9, damage: 14, duration: 29, launch: 1.05, reach: 121, startup: 7 };
const recovery = { active: 14, damage: 10, duration: 31, launch: 0.95, reach: 122, startup: 1 };
const throwMove = { active: 4, damage: 12, duration: 32, launch: 1.16, reach: 84, startup: 5 };
const heavy = { active: 8, damage: 21, duration: 42, launch: 1.29, reach: 138, startup: 13 };
const rest = { active: 0, damage: 0, duration: 0, launch: 0, reach: 0, startup: 0 };

/** Active on [startup, startup + active). Reach includes the target's hurtbox. */
export const move = (hero: Hero, action: Action) => {
  switch (action) {
    case "grab": {
      return throwMove;
    }

    case "smash": {
      return heavy;
    }

    case "attack": {
      return basic[hero];
    }

    case "up": {
      return uppercut;
    }

    case "down": {
      return sweep;
    }

    case "special": {
      return special[hero];
    }

    case "recovery": {
      return recovery;
    }

    case "dodge": {
      return { ...rest, duration: dodgeFrames };
    }

    default: {
      return rest;
    }
  }
};

export const floor = (stage: Stage) => {
  const [platform] = stages[stage];

  if (!platform) {
    throw new Error("Each arena needs a main platform");
  }

  return platform;
};

const makeFighter: (hero: Hero, player: Player, stage: Stage) => Fighter = (
  hero,
  player,
  stage,
) => ({
  action: "idle",
  buffer: 0,
  canRecover: true,
  coyote: 0,
  damage: 0,
  dodgeCooldown: 0,
  facing: player === 0 ? 1 : -1,
  fastFall: false,
  frame: 0,
  grounded: true,
  guard: 100,
  guardDelay: 0,
  held: 0,
  hero,
  hit: false,
  invuln: 0,
  jumpCut: false,
  jumps: airJumps + 1,
  queued: null,
  queuedAttack: 0,
  respawnHeld: false,
  smashDir: 0,
  specialCooldown: 0,
  stocks: 3,
  stun: 0,
  vx: 0,
  vy: 0,
  x: player === 0 ? 430 : 850,
  y: floor(stage).y,
});

export const createMatch: (first: Hero, second: Hero, stage: Stage, training?: boolean) => Match = (
  first,
  second,
  stage,
  training = false,
) => ({
  events: [],
  fighters: [makeFighter(first, 0, stage), makeFighter(second, 1, stage)],
  freeze: 0,
  remaining: 180 * 60,
  shots: [],
  stage,
  tick: 0,
  training,
  winner: null,
});

const play = (f: Fighter, action: Action) => {
  f.action = action;
  f.frame = 0;
  f.hit = false;
};

const cue = (m: Match, player: Player, type: CombatEvent["type"]) => {
  const f = m.fighters[player];
  m.events.push({ dir: f.facing, player, type, x: f.x, y: f.y });
};

const jump = 1;
const attack = 2;
const signature = 4;
const dodge = 8;
const shield = 16;
const grab = 32;
const smash = 64;
const down = 128;
const up = 256;
const left = 512;
const right = 1024;

// oxlint-disable-next-line no-bitwise -- compact edge state is part of each network snapshot
const pressed = (buttons: number, button: number) => (buttons & button) !== 0;

const shieldRoll = (buttons: number, input: Input, grounded: boolean) =>
  input.shield &&
  ((pressed(buttons, shield) && !grounded) ||
    (input.left !== input.right && pressed(buttons, shield + left + right)));

const press = (buttons: number, input: Input, grounded: boolean) => {
  if (pressed(buttons, dodge) || shieldRoll(buttons, input, grounded)) {
    return "dodge";
  }

  if (pressed(buttons, grab)) {
    return "grab";
  }

  if (pressed(buttons, smash)) {
    return "smash";
  }

  if (pressed(buttons, signature)) {
    return input.up ? "recovery" : "special";
  }

  if (pressed(buttons, jump)) {
    return "jump";
  }

  if (pressed(buttons, attack)) {
    return aim(input);
  }

  if (pressed(buttons, down) && !input.attack && !input.shield && !input.smash) {
    return "fall";
  }

  return null;
};

const aim = (input: Pick<Input, "up" | "down">) => {
  if (input.up) {
    return "up";
  }

  return input.down ? "down" : "attack";
};

const readInput = (f: Fighter, input: Input) => {
  const held =
    Number(input.jump) * jump +
    Number(input.attack) * attack +
    Number(input.special) * signature +
    Number(input.dodge) * dodge +
    Number(input.shield) * shield +
    Number(input.grab) * grab +
    Number(input.smash) * smash +
    Number(input.down) * down +
    Number(input.up) * up +
    Number(input.left) * left +
    Number(input.right) * right;

  // oxlint-disable-next-line no-bitwise -- retain only newly pressed buttons
  const next = press(held & ~f.held, input, f.grounded);
  f.held = held;
  f.respawnHeld &&= input.attack;

  if (next === "fall") {
    if (f.stun === 0 && !f.grounded && f.vy >= 0) {
      f.fastFall = true;
    } else if (f.grounded && f.queued === null && f.frame >= move(f.hero, f.action).duration) {
      f.queued = next;
      f.buffer = 3;
    }
  } else if (next !== null) {
    f.queued = f.queued === "jump" && input.attack && next === aim(input) ? "jump" : next;
    f.queuedAttack = held;
    f.buffer = 7;
  }
};

const consume = (f: Fighter) => {
  f.queued = null;
  f.queuedAttack = 0;
  f.buffer = 0;
};

const available = (f: Fighter, action: Action) => {
  switch (action) {
    case "dodge": {
      return f.dodgeCooldown === 0;
    }

    case "special": {
      return f.specialCooldown === 0;
    }

    case "recovery": {
      return f.canRecover;
    }

    case "jump": {
      return f.jumps > 0;
    }

    default: {
      return true;
    }
  }
};

const aimY = (buttons: number) => {
  if (pressed(buttons, up)) {
    return -1;
  }

  return pressed(buttons, down) ? 1 : 0;
};

const resetAirControl = (f: Fighter) => {
  f.fastFall = false;
  f.jumpCut = false;
};

const startAction = (m: Match, player: Player, action: Action, dx: number) => {
  const f = m.fighters[player];

  if (!available(f, action)) {
    return;
  }

  const buttons = f.queuedAttack;
  consume(f);
  play(f, action);

  switch (action) {
    case "jump": {
      f.fastFall = false;
      f.jumpCut = true;
      f.jumps -= 1;
      f.coyote = 0;
      f.vy = -stats[f.hero].jump * (f.jumps === 0 ? 0.92 : 1);
      f.grounded = false;
      cue(m, player, "jump");

      return;
    }

    case "dodge": {
      resetAirControl(f);
      const direction = Number(pressed(buttons, right)) - Number(pressed(buttons, left));
      f.vx = (direction || dx) * 14;
      f.vy = 0;
      f.invuln = Math.max(intangible, f.invuln);
      f.dodgeCooldown = 47;
      cue(m, player, "dodge");

      return;
    }

    case "recovery": {
      resetAirControl(f);
      f.vy = -21;
      f.vx = dx * 7;
      f.jumps = 0;
      f.canRecover = false;
      f.coyote = 0;
      f.grounded = false;
      cue(m, player, "recovery");
      break;
    }

    case "special": {
      f.specialCooldown = stats[f.hero].cooldown;
      cue(m, player, "special");
      break;
    }

    case "grab": {
      cue(m, player, "grab");
      break;
    }

    case "smash": {
      f.smashDir = aimY(buttons);
      cue(m, player, "smash");
      break;
    }

    default: {
      cue(m, player, "swing");
    }
  }

  f.invuln = 0;
};

const spendGuard = (m: Match, player: Player, amount: number) => {
  const f = m.fighters[player];
  f.guard = Math.max(0, f.guard - amount);
  f.guardDelay = 36;

  if (f.guard === 0) {
    play(f, "hurt");
    f.stun = 67;
    f.guardDelay = f.stun;
    f.invuln = 0;
    f.vx = 0;
    cue(m, player, "break");
  }
};

const brace = (m: Match, player: Player) => {
  const f = m.fighters[player];

  if (f.action !== "shield") {
    play(f, "shield");
  }

  f.vx = 0;
  spendGuard(m, player, 0.52);
};

const drop = (m: Match, f: Fighter) => {
  if (f.buffer === 3) {
    return;
  }

  consume(f);

  if (f.grounded && f.y < floor(m.stage).y) {
    f.y += 1;
    f.grounded = false;
    f.coyote = 0;
    f.jumps = airJumps;
  }
};

const fromBuffer = (m: Match, player: Player, action: Action, dx: number) => {
  const f = m.fighters[player];

  if (action === "fall") {
    drop(m, f);

    return;
  }

  const buttons = f.queuedAttack;
  startAction(m, player, action, dx);

  if (action === "jump" && pressed(buttons, attack) && !f.respawnHeld) {
    const attackDirection = aim({ down: pressed(buttons, down), up: pressed(buttons, up) });
    startAction(m, player, attackDirection, dx);
  }
};

const steer = (f: Fighter, dx: number, factor = 1) => {
  const dv = dx * stats[f.hero].speed - f.vx;
  const acceleration = factor * (f.grounded ? 2.6 : 0.79);
  f.vx += Math.max(-acceleration, Math.min(acceleration, dv));
};

const drive = (m: Match, player: Player, input: Input, dx: number) => {
  const f = m.fighters[player];

  if (!f.queued && input.shield && f.grounded && (f.action === "shield" || f.guard >= 12)) {
    brace(m, player);

    return;
  }

  if (f.action === "shield") {
    play(f, "idle");
  }

  if (dx === 0) {
    const opponent = m.fighters[1 - player];

    if (opponent && opponent.action !== "ko" && Math.abs(opponent.x - f.x) > 5) {
      f.facing = opponent.x > f.x ? 1 : -1;
    }
  } else {
    f.facing = dx > 0 ? 1 : -1;
  }

  steer(f, dx);

  if (f.queued) {
    fromBuffer(m, player, f.queued, dx);
  } else if (input.attack && !f.respawnHeld) {
    startAction(m, player, aim(input), dx);
  }
};

const isActive = (f: Fighter, data: Move) =>
  f.frame >= data.startup && f.frame < data.startup + data.active;

const signatureMotion = (m: Match, player: Player) => {
  const f = m.fighters[player];
  const data = special[f.hero];

  if (!isActive(f, data)) {
    f.vx *= 0.7;

    return;
  }

  switch (f.hero) {
    case "kiro": {
      f.vx = f.facing * 17;
      f.vy = 0;
      break;
    }

    case "yuna": {
      f.vx = f.facing * (f.frame < data.startup + 5 ? 8 : 4);

      if ((f.frame - data.startup) % 5 === 0) {
        f.hit = false;
      }

      break;
    }

    case "kage": {
      if (f.frame === data.startup) {
        m.shots.push({ player, vx: f.facing * 13, x: f.x + f.facing * 45, y: f.y - 49 });
      }

      break;
    }

    case "bao": {
      f.vx = 0;
      break;
    }

    default: {
      break;
    }
  }
};

const animate = (m: Match, player: Player, input: Input) => {
  const f = m.fighters[player];
  const dx = Number(input.right) - Number(input.left);

  if (f.stun > 0) {
    f.stun -= 1;
    f.vx *= 0.985;

    return;
  }

  if (f.frame >= move(f.hero, f.action).duration) {
    drive(m, player, input, dx);
  }

  switch (f.action) {
    case "dodge": {
      f.vx *= f.frame < 10 ? 0.98 : 0.63;
      break;
    }

    case "special": {
      signatureMotion(m, player);
      break;
    }

    case "recovery": {
      steer(f, dx, 0.7);
      break;
    }

    case "attack":
    case "grab":
    case "smash":
    case "up":
    case "down": {
      if (!f.grounded) {
        steer(f, dx, 0.65);
      } else if (f.action === "attack" && f.frame < basic[f.hero].startup) {
        steer(f, dx, 0.55);
      } else {
        f.vx *= 0.77;
      }

      break;
    }

    default: {
      break;
    }
  }
};

const pose = (f: Fighter) => {
  if (!f.grounded) {
    return f.vy < 0 ? "jump" : "fall";
  }

  if (f.action === "shield") {
    return "shield";
  }

  return Math.abs(f.vx) > 0.5 ? "run" : "idle";
};

const land = (m: Match, player: Player, y: number) => {
  const f = m.fighters[player];

  if (!f.grounded && f.vy > 5) {
    cue(m, player, "land");
  }

  f.y = y;
  f.vy = 0;
  f.grounded = true;
  resetAirControl(f);
  f.canRecover = true;
  f.jumps = airJumps + 1;
  f.coyote = 5;
};

const verticalSpeed = (f: Fighter, input: Input) => {
  if (f.jumpCut && (!input.jump || f.vy >= -10)) {
    f.jumpCut = false;
    f.vy = Math.max(f.vy, -10);
  }

  const fast = f.fastFall && f.vy >= 0 && f.stun === 0;

  return Math.min(fast ? 23 : fallingSpeed, f.vy + gravity + (fast ? 2.3 : 0));
};

const integrate = (m: Match, player: Player, input: Input) => {
  const f = m.fighters[player];
  const before = f.y;
  f.x += f.vx;

  if (f.grounded && (f.action === "special" || f.action === "dodge")) {
    const base = floor(m.stage);

    if (before === base.y) {
      f.x = Math.max(base.x, Math.min(f.x, base.x + base.w));
    }
  }

  f.vy = verticalSpeed(f, input);
  f.y += f.vy;

  if (f.action !== "hurt" && f.vy < 0 && f.y < 85) {
    f.vy = 0;
  }

  for (const p of stages[m.stage]) {
    if (before <= p.y && f.y >= p.y && f.x > p.x - 8 && f.x < p.x + p.w + 8) {
      land(m, player, p.y);

      return;
    }
  }

  f.grounded = false;
  f.coyote = Math.max(0, f.coyote - 1);

  if (!f.coyote) {
    f.jumps = Math.min(airJumps, f.jumps);
  }
};

const respawn = (m: Match, player: Player) => {
  const old = m.fighters[player];
  const f = makeFighter(old.hero, player, m.stage);
  f.stocks = old.stocks;
  f.held = old.held;
  f.respawnHeld = pressed(old.held, attack);
  f.invuln = m.training ? 0 : 105;
  m.fighters[player] = f;
  cue(m, player, "respawn");
};

const advance = (m: Match, player: Player, input: Input) => {
  const f = m.fighters[player];
  f.frame += 1;

  if (f.action === "ko") {
    if (f.frame >= respawnFrames) {
      respawn(m, player);
    }

    return;
  }

  f.invuln = Math.max(0, f.invuln - 1);
  f.specialCooldown = Math.max(0, f.specialCooldown - 1);
  f.dodgeCooldown = Math.max(0, f.dodgeCooldown - 1);

  if (f.guardDelay > 0) {
    f.guardDelay -= 1;
  } else {
    f.guard = Math.min(100, f.guard + 0.62);
  }

  animate(m, player, input);
  integrate(m, player, input);

  if (f.stun === 0 && f.frame >= move(f.hero, f.action).duration && f.action !== pose(f)) {
    play(f, pose(f));
  }

  if (f.buffer > 0) {
    f.buffer -= 1;

    if (f.buffer === 0) {
      consume(f);
    }
  }
};

const separate = (a: Fighter, b: Fighter) => {
  if (a.invuln || b.invuln || a.stun || b.stun || !a.grounded || !b.grounded || a.y !== b.y) {
    return;
  }

  const gap = Math.abs(a.x - b.x);

  if (gap < 50) {
    const half = (50 - gap) * (a.x < b.x ? 0.5 : -0.5);
    a.x -= half;
    b.x += half;
  }
};

const out = (f: Fighter) => f.x < -34 || f.x > 1314 || f.y < -65 || f.y > 782;

const checkKO = (m: Match, player: Player) => {
  const f = m.fighters[player];

  if (f.action === "ko" || !out(f)) {
    return;
  }

  if (!m.training) {
    f.stocks -= 1;
  }

  play(f, "ko");
  f.grounded = false;
  f.vx = 0;
  f.vy = 0;
  cue(m, player, "ko");
};

const finish = (m: Match) => {
  const [a, b] = m.fighters;

  if (m.training || (a.stocks && b.stocks && m.remaining > 0)) {
    return;
  }

  const score =
    a.stocks - b.stocks || (b.action === "ko" ? 0 : b.damage) - (a.action === "ko" ? 0 : a.damage);

  if (score === 0) {
    m.winner = "draw";

    return;
  }

  m.winner = score > 0 ? 0 : 1;
};

const hittable = (f: Fighter) => !f.invuln && f.action !== "ko";

const smashRange = (dir: number, x: number, y: number) => {
  if (dir < 0) {
    return Math.abs(x) <= 99 && y >= -40 && y <= heavy.reach;
  }

  if (dir > 0) {
    return Math.abs(x) <= heavy.reach && y >= -112 && y <= 52;
  }

  return x >= -22 && x <= heavy.reach && Math.abs(y) <= 74;
};

const inRange = (a: Fighter, b: Fighter, reach: number) => {
  const x = (b.x - a.x) * a.facing;
  const y = a.y - b.y;

  switch (a.action) {
    case "smash": {
      return smashRange(a.smashDir, x, y);
    }

    case "grab": {
      return x >= -10 && x <= reach && Math.abs(y) <= 52;
    }

    case "up":
    case "recovery": {
      return Math.abs(x) <= 76 && y <= reach && y >= -41;
    }

    case "down": {
      return x >= -22 && x <= reach && y >= -105 && y <= 40;
    }

    case "special": {
      if (a.hero === "bao") {
        return Math.abs(x) <= reach && y >= -76 && y <= 50;
      }

      if (a.hero === "kage") {
        return false;
      }

      break;
    }

    default: {
      break;
    }
  }

  return x >= -22 && x <= reach && Math.abs(y) <= 64;
};

interface Hit {
  player: Player;
  data: Move;
  action: Action;
  dir: number;
  flurry: boolean;
}

const melee = (m: Match, player: Player) => {
  const a = m.fighters[player];
  const b = m.fighters[player === 0 ? 1 : 0];
  const data = move(a.hero, a.action);

  if (a.hit || !isActive(a, data) || !hittable(b) || !inRange(a, b, data.reach)) {
    return null;
  }

  a.hit = true;

  return {
    action: a.action,
    data,
    dir: Math.sign(b.x - a.x) || a.facing,
    flurry: a.action === "special" && a.hero === "yuna" && a.frame < data.startup + 10,
    player,
  };
};

const strike = (m: Match, hit: Hit) => {
  const target = hit.player === 0 ? 1 : 0;
  const b = m.fighters[target];
  const damage = hit.flurry ? 5 : hit.data.damage;

  if (b.action === "shield" && hit.action !== "grab") {
    cue(m, target, "block");
    spendGuard(m, target, damage * 1.65);
    m.freeze = Math.max(m.freeze, 3);

    return;
  }

  const direction = hit.action === "smash" ? m.fighters[hit.player].smashDir : 0;
  const high = hit.action === "up" || hit.action === "recovery" || direction < 0;
  const spike = (hit.action === "down" || direction > 0) && !b.grounded;
  b.damage += damage;

  const force =
    ((4.7 + 0.12 * b.damage + 0.00042 * b.damage ** 2) * hit.data.launch) / stats[b.hero].weight;

  b.vx = hit.dir * (hit.flurry ? 2.7 : force * (high ? 0.32 : 1));
  b.vy = hit.flurry ? -1 : -3.1 - force * 0.5;

  if (high) {
    b.vy = -6.5 - force * 0.93;
  } else if (spike) {
    b.vy = Math.min(16, force);
  } else if (hit.action === "grab") {
    b.vx += hit.dir * 2.5;
    b.vy -= 1.8;
  } else if (direction > 0) {
    b.vy *= 0.66;
  }

  b.stun = hit.flurry ? 8 : Math.round(5 + 1.35 * force);
  b.grounded = false;
  resetAirControl(b);
  play(b, "hurt");
  const power = hit.flurry ? 0.25 : Math.min(1, force / 24);
  m.freeze = Math.max(m.freeze, hit.flurry ? 2 : 3 + Math.round(power * 4));
  m.events.push({ dir: hit.dir, player: hit.player, power, type: "hit", x: b.x, y: b.y - 45 });
};

const resolveHits = (m: Match) => {
  const hits = [melee(m, 0), melee(m, 1)];
  m.shots = m.shots.filter((shot) => {
    shot.x += shot.vx;
    const b = m.fighters[shot.player === 0 ? 1 : 0];

    if (hittable(b) && Math.abs(b.x - shot.x) <= 37 && Math.abs(b.y - 45 - shot.y) <= 56) {
      hits.push({
        action: "special",
        data: special.kage,
        dir: Math.sign(shot.vx),
        flurry: false,
        player: shot.player,
      });

      return false;
    }

    return shot.x > -30 && shot.x < 1310;
  });

  for (const hit of hits) {
    if (hit) {
      strike(m, hit);
    }
  }
};

/** Advances a match by one 60 Hz frame, replacing the events for the previous frame. */
export const step = (m: Match, a: Input, b: Input) => {
  m.events.length = 0;

  if (m.winner !== null) {
    return;
  }

  m.tick += 1;

  if (!m.training) {
    m.remaining -= 1;
  }

  readInput(m.fighters[0], a);
  readInput(m.fighters[1], b);

  if (m.freeze) {
    m.freeze -= 1;
  } else {
    advance(m, 0, a);
    advance(m, 1, b);
    separate(...m.fighters);
    checkKO(m, 0);
    checkKO(m, 1);
    resolveHits(m);
  }

  finish(m);
};
