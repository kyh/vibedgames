import { floor, move } from "./sim.ts";
import { neutral } from "./types.ts";
import type { Fighter, Input, Level, Match, Platform, Player } from "./types.ts";

const levels = {
  easy: { attack: 0.57, dodge: 0.07, margin: 65, reaction: 21 },
  hard: { attack: 0.96, dodge: 0.61, margin: 24, reaction: 7 },
  normal: { attack: 0.83, dodge: 0.25, margin: 45, reaction: 13 },
};

const roll = (frame: number, player: Player) => {
  const n = Math.sin(frame * 73.861 + player * 613.221) * 9137.3;

  return n - Math.floor(n);
};

const recover = (f: Fighter, arena: Platform, level: Level, input: Input) => {
  input.left = f.x > arena.x + arena.w / 2;
  input.right = !input.left;

  if (f.vy < 0 || f.frame < move(f.hero, f.action).duration - 3) {
    return;
  }

  const offset = f.y - arena.y;

  if (f.jumps && offset > -levels[level].margin) {
    input.jump = true;
  } else if (f.canRecover && offset > -12) {
    input.up = true;
    input.special = true;
  }
};

const canReach = (f: Fighter, distance: number, dy: number) => {
  if (f.specialCooldown || Math.abs(dy) > 53) {
    return false;
  }

  switch (f.hero) {
    case "kiro": {
      return distance <= 253;
    }

    case "kage": {
      return distance <= 630;
    }

    case "bao": {
      return distance <= 167;
    }

    case "yuna": {
      return distance <= 145;
    }

    default: {
      return false;
    }
  }
};

const chooseAttack = (input: Input, f: Fighter, enemy: Fighter, chance: number) => {
  const dx = Math.abs(enemy.x - f.x);
  const dy = enemy.y - f.y;

  if (canReach(f, dx, dy) && (chance < 0.43 || dx > 120)) {
    input.special = true;
  } else if (Math.abs(dy) < 138 && dy < -51 && dx < 75) {
    input.attack = true;
    input.up = true;
  } else if (dx < move(f.hero, "attack").reach + 12 && dy > -64 && dy < 98) {
    input.attack = true;
    input.up = dx < 73 && chance < 0.23;
    input.down = dy > 47 || (chance > 0.83 && dy > -22);
  }
};

const threatened = (m: Match, p: Player, enemy: Fighter) => {
  const f = m.fighters[p];
  const data = move(enemy.hero, enemy.action);

  if (
    data.active > 0 &&
    enemy.frame < data.startup + data.active &&
    Math.abs(enemy.x - f.x) < data.reach + 30 &&
    Math.abs(enemy.y - f.y) < 75
  ) {
    return true;
  }

  return m.shots.some(
    (s) =>
      s.player !== p &&
      Math.abs(s.y - f.y + 45) < 60 &&
      Math.abs(s.x - f.x) < 135 &&
      (s.x - f.x) * s.vx > 0,
  );
};

const chaseInAir = (f: Fighter, enemy: Fighter, delta: number) =>
  enemy.y < f.y - 115 &&
  Math.abs(delta) < 240 &&
  f.vy >= 0 &&
  f.jumps > 0 &&
  (enemy.grounded || enemy.vy > 1);

const offstage = (f: Fighter, arena: Platform) =>
  f.x < arena.x || f.x > arena.x + arena.w || f.y > arena.y + 4;

export const cpuInput = (m: Match, level: Level, player: Player = 1) => {
  const f = m.fighters[player];
  const enemy = m.fighters[player === 0 ? 1 : 0];
  const input = { ...neutral };

  if (f.action === "ko" || f.stun > 0 || m.winner !== null) {
    return input;
  }

  const arena = floor(m.stage);
  const edge = arena.x + arena.w;

  if (offstage(f, arena)) {
    recover(f, arena, level, input);

    return input;
  }

  const skill = levels[level];
  const waiting = enemy.action === "ko";

  const goal = waiting
    ? 640
    : Math.min(edge - skill.margin, Math.max(arena.x + skill.margin, enemy.x));

  const delta = goal - f.x;
  input.left = delta < -57;
  input.right = delta > 57;

  if (waiting) {
    return input;
  }

  const dy = enemy.y - f.y;

  if (dy > 90 && f.grounded && f.y < arena.y) {
    input.down = true;
  }

  if ((m.tick + player * 3) % skill.reaction !== 0) {
    return input;
  }

  if (f.dodgeCooldown === 0 && threatened(m, player, enemy) && roll(m.tick, player) < skill.dodge) {
    input.dodge = true;

    return input;
  }

  if (chaseInAir(f, enemy, delta) && roll(m.tick + 3, player) < 0.69) {
    input.jump = true;
  } else if (!enemy.invuln && roll(m.tick + 1, player) < skill.attack) {
    chooseAttack(input, f, enemy, roll(m.tick + 2, player));
  }

  return input;
};
