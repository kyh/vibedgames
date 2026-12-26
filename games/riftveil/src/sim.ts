interface Point {
  x: number;
  z: number;
}

interface Mark extends Point {
  id: number;
  i: number;
  life: number;
}

interface Shot extends Mark {
  vx: number;
  vz: number;
}

interface CombatEvent extends Point {
  id: number;
  k: string;
  i: number;
  t: number;
}

export interface Fighter extends Point {
  target: number;
  cycle: number;
  h: number;
  vx: number;
  vz: number;
  dx: number;
  dz: number;
  fx: number;
  fz: number;
  cd: number[];
  dash: number;
  up: number[];
  pick: number;
}

export interface Input {
  x?: number;
  z?: number;
  target?: number;
  cycle?: number;
  pick?: number;
  keys?: boolean[];
}

interface Round {
  phase: "ready" | "draw" | "pick" | "fight" | "end";
  time: number;
  r: number;
  shots: Shot[];
  marks: Mark[];
  p: Fighter[];
}

export interface Game extends Round {
  t: number;
  round: number;
  score: number[];
  id: number;
  events: CombatEvent[];
  win?: number;
}

export const at = <T>(items: readonly T[], index: number) => {
  const value = items[index];

  if (value === undefined) {
    throw new RangeError(`Missing item at ${index}`);
  }

  return value;
};

export const skills = ["flare", "dash", "nova", "storm"];
export const cooldown = [0.62, 3.4, 5, 6];
export const perks = ["Overcharge", "Slipstream", "Ironhide"];

export const fresh: (n?: number) => Game = (n = 8) => ({
  t: 0,
  round: 1,
  score: Array.from({ length: n }, () => 0),
  id: 0,
  events: [],
  ...start(Array.from({ length: n }, () => [])),
});

const start: (up: number[][]) => Round = (up) => {
  const n = up.length;
  const radius = n === 2 ? 6 : 9;

  return {
    phase: "ready",
    time: 2.5,
    r: 12,
    shots: [],
    marks: [],
    p: up.map((upgrades, i) => {
      const angle = (2 * Math.PI * i) / n;
      const d = Math.cos(angle);
      const f = Math.sin(angle);

      return {
        x: f * radius,
        z: d * radius,
        target: (i + Math.floor(n / 2)) % n,
        cycle: 0,
        h: 100,
        vx: 0,
        vz: 0,
        dx: 0,
        dz: 0,
        fx: -f,
        fz: -d,
        cd: [0, 0, 0, 0],
        dash: 0,
        up: upgrades,
        pick: -1,
      };
    }),
  };
};

const len = Math.hypot;

const event = (s: Game, k: string, p: Point, i: number) => {
  s.id += 1;
  s.events.push({ id: s.id, k, x: p.x, z: p.z, i, t: s.t });

  if (s.events.length > 24) {
    s.events.shift();
  }
};

const hit = (s: Game, i: number, x: number, z: number, d: number, force: number, owner: number) => {
  const a = at(s.p, i);
  const b = at(s.p, owner);

  if (a.dash > 0) {
    return;
  }

  const l = len(x, z) || 1;

  const power =
    force *
    (((1 + (100 - a.h) * 0.012) * (1 + 0.14 * b.up.filter((v) => v === 0).length)) /
      (1 + 0.21 * a.up.filter((v) => v === 2).length));

  a.vx += (x / l) * power;
  a.vz += (z / l) * power;
  a.h = Math.max(0, a.h - d);
  event(s, "hit", a, i);
};

const closest = (s: Game, i: number) => {
  const a = at(s.p, i);
  let best = -1;
  let min = Infinity;

  for (const [j, b] of s.p.entries()) {
    if (j === i || !b.h) {
      continue;
    }

    const d = len(a.x - b.x, a.z - b.z);

    if (d < min) {
      best = j;
      min = d;
    }
  }

  return best;
};

export const ai = (s: Game, i = 1) => {
  const target = closest(s, i);

  if (target < 0 || !at(s.p, i).h) {
    return { pick: (s.round + i) % 3 };
  }

  const a = at(s.p, i);
  const b = at(s.p, target);
  const x = b.x - a.x;
  const z = b.z - a.z;
  const l = len(x, z) || 1;
  const edge = len(a.x, a.z) > s.r - 2;
  const side = Math.sin(s.t * 1.9 + i * 2) > 0.25 ? 1 : -1;
  const near = s.shots.some((q) => q.i !== i && len(q.x - a.x, q.z - a.z) < 3);

  return {
    x: edge ? -a.x : (x / l) * (l > 6 ? 1 : -0.45) + (z / l) * side,
    z: edge ? -a.z : (z / l) * (l > 6 ? 1 : -0.45) - (x / l) * side,
    keys: [
      Math.sin(s.t * 2.6 + i * 5) > 0.28,
      edge || (near && Math.sin(s.t * 5) > 0.5),
      l < 4.5 || near,
      Math.cos(s.t * 1.1 + i * 1.7) > 0.87,
    ],
    target,
    pick: (s.round + i) % 3,
  };
};

export const step = (s: Game, inputs: Input[], dt = 1 / 60) => {
  if (s.phase === "end") {
    return;
  }

  s.t += dt;
  s.time -= dt;

  if (s.phase === "draw") {
    if (s.time < 0) {
      Object.assign(s, start(s.p.map((a) => a.up)));
    }

    return;
  }

  if (s.phase === "pick") {
    for (const [i, a] of s.p.entries()) {
      const n = inputs[i]?.pick;

      if (n !== undefined && [0, 1, 2].includes(n)) {
        a.pick = n;
      }
    }

    if (s.time < 0 || (s.time < 6.5 && s.p.every((a) => a.pick >= 0))) {
      s.round += 1;
      Object.assign(s, start(s.p.map((a) => [...a.up, Math.max(0, a.pick)])));
    }

    return;
  }

  if (s.phase === "ready") {
    if (s.time <= 0) {
      s.phase = "fight";
      s.time = 60;
    }

    return;
  }

  s.r = Math.max(0.01, 12 - Math.max(0, 45 - s.time) * 0.31);
  const alive = s.p.map((a) => a.h > 0);
  targetPlayers(s, alive, inputs);
  const moves = escapePlayers(s, alive, inputs, dt);
  const reflected = cast(s, alive, inputs);
  reflect(s, reflected);
  movePlayers(s, alive, moves, dt);
  separate(s, alive);
  projectiles(s, alive, dt);
  results(s, alive);
};

const targetPlayers = (s: Game, alive: boolean[], inputs: Input[]) => {
  for (let i = 0; i < s.p.length; i += 1) {
    const a = at(s.p, i);
    const input = inputs[i] ?? {};

    if (alive[i] !== true) {
      continue;
    }

    if (
      input.target !== undefined &&
      Number.isInteger(input.target) &&
      alive[input.target] === true &&
      input.target !== i
    ) {
      a.target = input.target;
    }

    if (input.cycle !== undefined && Number.isInteger(input.cycle) && input.cycle !== a.cycle) {
      a.cycle = input.cycle;

      for (let j = 1; j < s.p.length; j += 1) {
        const k = (a.target + j) % s.p.length;

        if (k !== i && alive[k] === true) {
          a.target = k;
          break;
        }
      }
    }

    if (alive[a.target] !== true) {
      a.target = closest(s, i);
    }
  }
};

const escapePlayers = (s: Game, alive: boolean[], inputs: Input[], dt: number) => {
  const moves: Point[] = [];

  for (let i = 0; i < s.p.length; i += 1) {
    if (alive[i] !== true) {
      continue;
    }

    const a = at(s.p, i);
    const b = s.p[a.target] ?? a;
    const u = inputs[i] ?? {};
    let x = u.x !== undefined && Number.isFinite(u.x) ? u.x : 0;
    let z = u.z !== undefined && Number.isFinite(u.z) ? u.z : 0;
    const l = Math.max(1, len(x, z));
    x /= l;
    z /= l;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const L = len(dx, dz) || 1;
    a.fx = dx / L;
    a.fz = dz / L;
    a.cd = a.cd.map((c) => Math.max(0, c - dt));
    a.dash = Math.max(0, a.dash - dt);
    moves[i] = { x, z };

    if (a.cd[1] === 0 && u.keys?.[1] === true) {
      a.cd[1] = at(cooldown, 1) / (1 + 0.28 * a.up.filter((v) => v === 1).length);
      event(s, "dash", a, i);
      a.dash = 0.17;
      a.vx = 0;
      a.vz = 0;
      a.dx = x || z ? x : a.fx;
      a.dz = x || z ? z : a.fz;
    }
  }

  return moves;
};

const cast = (s: Game, alive: boolean[], inputs: Input[]) => {
  const reflected = new Set<number>();

  for (let i = 0; i < s.p.length; i += 1) {
    if (alive[i] !== true) {
      continue;
    }

    const a = at(s.p, i);
    const b = s.p[a.target] ?? a;
    const u = inputs[i] ?? {};
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const L = len(dx, dz) || 1;

    for (const k of [2, 3, 0]) {
      if (a.cd[k] !== 0 || u.keys?.[k] !== true || a.dash > 0) {
        continue;
      }

      a.cd[k] = at(cooldown, k);
      event(s, at(skills, k), a, i);

      if (k === 0) {
        const lead = Math.min(0.28, L / 34);
        const X = dx + lead * b.dx;
        const Z = dz + lead * b.dz;
        const D = len(X, Z) || 1;
        s.shots.push({
          id: s.id,
          i,
          x: a.x,
          z: a.z,
          vx: (22 * X) / D,
          vz: (22 * Z) / D,
          life: 1.65,
        });
      }

      if (k === 2) {
        for (const [j, p] of s.p.entries()) {
          if (j !== i && alive[j] === true && len(p.x - a.x, p.z - a.z) < 5) {
            hit(s, j, p.x - a.x, p.z - a.z, 14, 24, i);
          }
        }

        reflected.add(i);
      }

      if (k === 3) {
        s.marks.push({ id: s.id, i, x: b.x + 0.24 * b.dx, z: b.z + 0.24 * b.dz, life: 0.84 });
      }

      break;
    }
  }

  return reflected;
};

const reflect = (s: Game, reflected: Set<number>) => {
  for (const q of s.shots) {
    let i = -1;
    let d = 5;

    for (const j of reflected) {
      const p = at(s.p, j);
      const dist = len(q.x - p.x, q.z - p.z);

      if (j !== q.i && dist < d) {
        i = j;
        d = dist;
      }
    }

    if (i < 0) {
      continue;
    }

    const a = at(s.p, i);

    if (reflected.has(i) && len(q.x - a.x, q.z - a.z) < 5) {
      event(s, "return", q, i);
      q.i = i;
      q.vx = a.fx * 26;
      q.vz = a.fz * 26;
    }
  }
};

const movePlayers = (s: Game, alive: boolean[], moves: Point[], dt: number) => {
  for (let i = 0; i < s.p.length; i += 1) {
    if (alive[i] !== true) {
      continue;
    }

    const a = at(s.p, i);
    const { x, z } = at(moves, i);

    if (!a.dash) {
      a.dx += (x * 5.6 - a.dx) * 0.24;
      a.dz += (z * 5.6 - a.dz) * 0.24;
    }

    const v = a.dash ? 27 : 1;
    a.x += (a.dx * v + a.vx) * dt;
    a.z += (a.dz * v + a.vz) * dt;
    a.vx *= 0.923;
    a.vz *= 0.923;

    if (len(a.x, a.z) > s.r && !a.dash) {
      a.h = Math.max(0, a.h - dt * (s.time <= 0 ? 55 : 14));
    }
  }
};

const separate = (s: Game, alive: boolean[]) => {
  for (let i = 0; i < s.p.length; i += 1) {
    for (let j = 0; j < i; j += 1) {
      if (alive[i] !== true || alive[j] !== true) {
        continue;
      }

      const a = at(s.p, i);
      const b = at(s.p, j);
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const l = len(dx, dz) || 0.001;

      if (l < 1.6 && !a.dash && !b.dash) {
        const f = (1.6 - l) / 2 / l;
        a.x -= dx * f;
        a.z -= dz * f;
        b.x += dx * f;
        b.z += dz * f;
      }
    }
  }
};

const projectiles = (s: Game, alive: boolean[], dt: number) => {
  s.shots = s.shots.filter((q) => {
    q.x += q.vx * dt;
    q.z += q.vz * dt;
    q.life -= dt;

    for (const [j, a] of s.p.entries()) {
      if (j === q.i || alive[j] !== true) {
        continue;
      }

      if (len(a.x - q.x, a.z - q.z) < 0.89 && !a.dash) {
        hit(s, j, q.vx, q.vz, 9, 11, q.i);

        return false;
      }
    }

    return q.life > 0;
  });
  s.marks = s.marks.filter((q) => {
    q.life -= dt;

    if (q.life > 0) {
      return true;
    }

    event(s, "strike", q, q.i);
    const b = at(s.p, q.i);

    for (const [j, a] of s.p.entries()) {
      if (j !== q.i && alive[j] === true && len(a.x - q.x, a.z - q.z) < 3.25) {
        hit(s, j, a.x - b.x, a.z - b.z, 21, 28, q.i);
      }
    }

    return false;
  });
};

const results = (s: Game, alive: boolean[]) => {
  let remaining = 0;
  let winner = -1;

  for (const [i, a] of s.p.entries()) {
    if (a.h) {
      remaining += 1;
      winner = i;
    } else if (alive[i] === true) {
      event(s, "ko", a, i);
    }
  }

  for (const [i, a] of s.p.entries()) {
    if (!(s.p[a.target]?.h ?? 0)) {
      a.target = closest(s, i);
    }
  }

  if (remaining <= 1) {
    s.win = winner;

    if (winner >= 0) {
      s.score[winner] = at(s.score, winner) + 1;
    }

    if (winner < 0) {
      s.phase = "draw";
    } else {
      s.phase = s.score.includes(3) ? "end" : "pick";
    }

    s.time = winner < 0 ? 2.5 : 8;
  }
};
