export const skills = ["flare", "dash", "nova", "storm"],
  cooldown = [0.62, 3.4, 5, 6];
export const perks = ["Overcharge", "Slipstream", "Ironhide"];
export function fresh(n = 8) {
  return {
    t: 0,
    round: 1,
    score: Array(n).fill(0),
    id: 0,
    events: [],
    ...start(Array.from({ length: n }, () => [])),
  };
}
function start(up) {
  const n = up.length,
    radius = n === 2 ? 6 : 9;
  return {
    phase: "ready",
    time: 2.5,
    r: 12,
    shots: [],
    marks: [],
    p: up.map((_, i) => {
      const angle = (2 * Math.PI * i) / n,
        d = Math.cos(angle),
        f = Math.sin(angle);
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
        up: up[i],
        pick: -1,
      };
    }),
  };
}
const len = Math.hypot;
function event(s, k, p, i) {
  s.events.push({ id: ++s.id, k, x: p.x, z: p.z, i, t: s.t });
  if (s.events.length > 24) s.events.shift();
}
function hit(s, i, x, z, d, power, owner) {
  const a = s.p[i],
    b = s.p[owner];
  if (a.dash > 0) return;
  let l = len(x, z) || 1;
  power *=
    ((1 + (100 - a.h) * 0.012) * (1 + 0.14 * b.up.filter((v) => v === 0).length)) /
    (1 + 0.21 * a.up.filter((v) => v === 2).length);
  a.vx += (x / l) * power;
  a.vz += (z / l) * power;
  a.h = Math.max(0, a.h - d);
  event(s, "hit", a, i);
}
function closest(s, i) {
  const a = s.p[i];
  let best = -1,
    min = Infinity;
  s.p.forEach((b, j) => {
    if (j === i || !b.h) return;
    const d = len(a.x - b.x, a.z - b.z);
    if (d < min) {
      best = j;
      min = d;
    }
  });
  return best;
}
export function ai(s, i = 1) {
  const target = closest(s, i);
  if (target < 0 || !s.p[i].h) return { pick: (s.round + i) % 3 };
  let a = s.p[i],
    b = s.p[target],
    x = b.x - a.x,
    z = b.z - a.z,
    l = len(x, z) || 1,
    edge = len(a.x, a.z) > s.r - 2;
  let side = Math.sin(s.t * 1.9 + i * 2) > 0.25 ? 1 : -1;
  let near = s.shots.some((q) => q.i !== i && len(q.x - a.x, q.z - a.z) < 3);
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
}
export function step(s, inputs, dt = 1 / 60) {
  if (s.phase === "end") return;
  s.t += dt;
  s.time -= dt;
  if (s.phase === "draw") {
    if (s.time < 0) Object.assign(s, start(s.p.map((a) => a.up)));
    return;
  }
  if (s.phase === "pick") {
    s.p.forEach((a, i) => {
      let n = inputs[i]?.pick;
      if ([0, 1, 2].includes(n)) a.pick = n;
    });
    if (s.time < 0 || (s.time < 6.5 && s.p.every((a) => a.pick >= 0))) {
      s.round++;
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
  // Resolve both players’ escapes before any offense, then move both.
  const moves = [],
    alive = s.p.map((a) => a.h > 0);
  for (let i = 0; i < s.p.length; i++) {
    let a = s.p[i],
      input = inputs[i] ?? {};
    if (!alive[i]) continue;
    if (Number.isInteger(input.target) && alive[input.target] && input.target !== i)
      a.target = input.target;
    if (Number.isInteger(input.cycle) && input.cycle !== a.cycle) {
      a.cycle = input.cycle;
      for (let j = 1; j < s.p.length; j++) {
        const k = (a.target + j) % s.p.length;
        if (k !== i && alive[k]) {
          a.target = k;
          break;
        }
      }
    }
    if (!alive[a.target]) a.target = closest(s, i);
  }
  for (let i = 0; i < s.p.length; i++) {
    if (!alive[i]) continue;
    let a = s.p[i],
      b = s.p[a.target] ?? a,
      u = inputs[i] || {},
      x = Number.isFinite(u.x) ? u.x : 0,
      z = Number.isFinite(u.z) ? u.z : 0,
      l = Math.max(1, len(x, z));
    x /= l;
    z /= l;
    let dx = b.x - a.x,
      dz = b.z - a.z,
      L = len(dx, dz) || 1;
    a.fx = dx / L;
    a.fz = dz / L;
    a.cd = a.cd.map((c) => Math.max(0, c - dt));
    a.dash = Math.max(0, a.dash - dt);
    moves[i] = { x, z };
    if (!a.cd[1] && u.keys?.[1]) {
      a.cd[1] = cooldown[1] / (1 + 0.28 * a.up.filter((v) => v === 1).length);
      event(s, "dash", a, i);
      a.dash = 0.17;
      a.vx = a.vz = 0;
      a.dx = x || z ? x : a.fx;
      a.dz = x || z ? z : a.fz;
    }
  }
  const reflected = new Set();
  for (let i = 0; i < s.p.length; i++) {
    if (!alive[i]) continue;
    const a = s.p[i],
      b = s.p[a.target] ?? a,
      u = inputs[i] || {},
      dx = b.x - a.x,
      dz = b.z - a.z,
      L = len(dx, dz) || 1;
    for (let k of [2, 3, 0]) {
      if (a.cd[k] || !u.keys?.[k] || a.dash > 0) continue;
      a.cd[k] = cooldown[k];
      event(s, skills[k], a, i);

      if (k === 0) {
        let lead = Math.min(0.28, L / 34),
          X = dx + lead * b.dx,
          Z = dz + lead * b.dz,
          D = len(X, Z) || 1;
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
        s.p.forEach((p, j) => {
          if (j !== i && alive[j] && len(p.x - a.x, p.z - a.z) < 5)
            hit(s, j, p.x - a.x, p.z - a.z, 14, 24, i);
        });
        reflected.add(i);
      }
      if (k === 3)
        s.marks.push({ id: s.id, i, x: b.x + 0.24 * b.dx, z: b.z + 0.24 * b.dz, life: 0.84 });
      break;
    }
  }
  for (const q of s.shots) {
    let i = -1,
      d = 5;
    for (const j of reflected) {
      const p = s.p[j],
        dist = len(q.x - p.x, q.z - p.z);
      if (j !== q.i && dist < d) {
        i = j;
        d = dist;
      }
    }
    if (i < 0) continue;
    const a = s.p[i];
    if (reflected.has(i) && len(q.x - a.x, q.z - a.z) < 5) {
      event(s, "return", q, i);
      q.i = i;
      q.vx = a.fx * 26;
      q.vz = a.fz * 26;
    }
  }
  for (let i = 0; i < s.p.length; i++) {
    if (!alive[i]) continue;
    let a = s.p[i],
      { x, z } = moves[i];
    if (!a.dash) {
      a.dx += (x * 5.6 - a.dx) * 0.24;
      a.dz += (z * 5.6 - a.dz) * 0.24;
    }
    let v = a.dash ? 27 : 1;
    a.x += (a.dx * v + a.vx) * dt;
    a.z += (a.dz * v + a.vz) * dt;
    a.vx *= 0.923;
    a.vz *= 0.923;
    if (len(a.x, a.z) > s.r && !a.dash) a.h = Math.max(0, a.h - dt * (s.time <= 0 ? 55 : 14));
  }
  for (let i = 0; i < s.p.length; i++)
    for (let j = 0; j < i; j++) {
      if (!alive[i] || !alive[j]) continue;
      let a = s.p[i],
        b = s.p[j],
        dx = b.x - a.x,
        dz = b.z - a.z,
        l = len(dx, dz) || 0.001;
      if (l < 1.6 && !a.dash && !b.dash) {
        let f = (1.6 - l) / 2 / l;
        a.x -= dx * f;
        a.z -= dz * f;
        b.x += dx * f;
        b.z += dz * f;
      }
    }
  s.shots = s.shots.filter((q) => {
    q.x += q.vx * dt;
    q.z += q.vz * dt;
    q.life -= dt;
    for (const [j, a] of s.p.entries()) {
      if (j === q.i || !alive[j]) continue;
      if (len(a.x - q.x, a.z - q.z) < 0.89 && !a.dash) {
        hit(s, j, q.vx, q.vz, 9, 11, q.i);
        return false;
      }
    }
    return q.life > 0;
  });
  s.marks = s.marks.filter((q) => {
    if ((q.life -= dt) > 0) return true;
    event(s, "strike", q, q.i);
    let b = s.p[q.i];
    s.p.forEach((a, j) => {
      if (j !== q.i && alive[j] && len(a.x - q.x, a.z - q.z) < 3.25)
        hit(s, j, a.x - b.x, a.z - b.z, 21, 28, q.i);
    });
    return false;
  });
  let remaining = 0,
    winner = -1;
  s.p.forEach((a, i) => {
    if (a.h) {
      remaining++;
      winner = i;
    } else if (alive[i]) event(s, "ko", a, i);
  });
  for (const [i, a] of s.p.entries()) if (!s.p[a.target]?.h) a.target = closest(s, i);
  if (remaining <= 1) {
    s.win = winner;
    if (winner >= 0) s.score[winner]++;
    s.phase = winner < 0 ? "draw" : s.score.includes(3) ? "end" : "pick";
    s.time = winner < 0 ? 2.5 : 8;
  }
}
