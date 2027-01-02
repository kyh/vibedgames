import "./runtime.js";
var F = {
    who: ["Person", "People", "\u{1F464}"],
    place: ["Place", "Places", "\u{1F3E0}"],
    thing: ["Thing", "Things", "\u{1F527}"],
    event: ["Event", "Events", "\u2728"],
    idea: ["Custom or belief", "Customs and beliefs", "\u{1F4AC}"],
    creature: ["Creature", "Creatures", "\u{1F43E}"],
    law: ["Law", "Laws", "\u{1F4DC}"],
    bond: ["Bond", "Bonds", "\u{1F91D}"],
  },
  _ = (o) =>
    String(o)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[’']/g, "");
function re(o) {
  let i = new Map(o.nodes.map((d) => [d.id, d])),
    s = new Map(o.nodes.map((d) => [d.id, []])),
    f = new Map(),
    a = new Map(),
    t = new Map(o.nodes.map((d) => [d.id, [_(d.name), _(d.say)]])),
    g = new Map(),
    C = (d, k, y) => (d.has(k) ? d.get(k).push(y) : d.set(k, [y]));
  for (let [d, k, y] of o.edges)
    !i.has(d) ||
      !i.has(y) ||
      (k === "causes"
        ? (C(a, d, y), C(f, y, d))
        : (s.get(d).push({ rel: k, other: y, out: !0 }),
          s.get(y).push({ rel: k, other: d, out: !1 })));
  for (let d of o.open || []) C(g, d.on, d);
  let r = (d) =>
    [
      ...new Set([...(f.get(d) || []), ...(a.get(d) || []), ...s.get(d).map((k) => k.other)]),
    ].filter((k) => k !== d);
  return {
    world: o,
    by: i,
    ties: s,
    up: f,
    down: a,
    text: t,
    asks: g,
    near: r,
    weight: new Map(o.nodes.map((d) => [d.id, r(d.id).length])),
  };
}
function X(o, i, { region: s = null, kind: f = null } = {}) {
  let a = _(i || "")
      .split(/\s+/)
      .filter(Boolean),
    t = [];
  for (let g of o.world.nodes) {
    if ((s && g.region !== s) || (f && g.kind !== f)) continue;
    let [C, r] = o.text.get(g.id),
      d = 0;
    for (let k of a) {
      let y = C.startsWith(k)
        ? 9
        : C.includes(` ${k}`)
          ? 6
          : C.includes(k)
            ? 4
            : r.includes(k)
              ? 1
              : 0;
      if (!y) {
        d = -1;
        break;
      }
      d += y;
    }
    d >= 0 && t.push([g, d]);
  }
  return t
    .sort(
      (g, C) =>
        C[1] - g[1] ||
        o.weight.get(C[0].id) - o.weight.get(g[0].id) ||
        g[0].name.localeCompare(C[0].name),
    )
    .map(([g]) => g);
}
function ie(o, i, s = 8) {
  let f = o.by.get(i),
    a = new Set([...(o.up.get(i) || []), ...(o.down.get(i) || [])]);
  return o
    .near(i)
    .map((t) => [
      t,
      (a.has(t) ? 2 : 0) +
        (o.by.get(t).region !== f.region ? 2 : 0) +
        Math.min(3, Math.log2(1 + o.weight.get(t)) / 2),
    ])
    .sort((t, g) => g[1] - t[1] || (t[0] < g[0] ? -1 : 1))
    .slice(0, s)
    .map(([t]) => t);
}
var ae = (o, i) => {
    let s = new Set([i]),
      f = [i];
    for (; f.length;) for (let a of o.get(f.pop()) || []) s.has(a) || (s.add(a), f.push(a));
    return (s.delete(i), s);
  },
  se = (o, i) => ae(o.up, i),
  le = (o, i) => ae(o.down, i);
function pe(o, i) {
  let s = new Map(),
    f = new Set(),
    a = (t) => {
      if (s.has(t)) return s.get(t);
      if (f.has(t)) return [t];
      f.add(t);
      let g = [];
      for (let r of o.up.get(t) || []) {
        let d = a(r);
        d.length > g.length && (g = d);
      }
      f.delete(t);
      let C = [...g, t];
      return (s.set(t, C), C);
    };
  return a(i);
}
var $e = [
    ["Before everything", -1 / 0, -1e3],
    ["1,000 to 800 years ago", -1e3, -800],
    ["800 to 600 years ago", -800, -600],
    ["600 to 400 years ago", -600, -400],
    ["400 to 200 years ago", -400, -200],
    ["200 to 50 years ago", -200, -50],
    ["The last 50 years", -50, -7],
    ["The last seven years", -7, 0.01],
    ["Still to come", 0.01, 1 / 0],
  ],
  de = (o) =>
    $e.map(([i, s, f]) => ({
      name: i,
      list: o.world.nodes
        .filter((a) => a.at !== void 0 && a.at >= s && a.at < f)
        .sort((a, t) => a.at - t.at),
    }));
function ce(o) {
  if (o === void 0) return "";
  if (o > 0) return "Still to come";
  let i = -o;
  if (i < 0.05) return "Now";
  if (i < 1) return "Less than a year ago";
  let s = Math.round(i);
  return s === 1 ? "A year ago" : `${s.toLocaleString("en-US")} years ago`;
}
function fe(o) {
  let i = new Map();
  for (let [s, , f] of o.world.edges) {
    let a = o.by.get(s)?.region,
      t = o.by.get(f)?.region;
    if (!a || !t || a === t) continue;
    let g = [a, t].sort().join("|");
    i.set(g, (i.get(g) || 0) + 1);
  }
  return [...i].map(([s, f]) => [...s.split("|"), f]);
}
function he(o, i, s = null) {
  let f = o.world.nodes.filter((t) => t.id !== s && o.weight.get(t.id) >= 4),
    a = f.length ? f : o.world.nodes.filter((t) => t.id !== s);
  return a[Math.min(a.length - 1, Math.floor(i * a.length))]?.id ?? null;
}
var ue = (o, i, s) => {
  let f = o.by.get(i).name,
    a = o.by.get(s.other).name;
  return s.out ? [f, s.rel, a] : [a, s.rel, f];
};
function ge(o, i, s, f, a = 8) {
  let t = o.length,
    g = Math.max(...o.map(($) => $.w), 1),
    C = Math.max(...o.map(($) => $.h), 1),
    r = ($, q, b, M) => [
      (q.w + M.w) / 2 + a - Math.abs($[0] - b[0]),
      (q.h + M.h) / 2 + a - Math.abs($[1] - b[1]),
    ],
    d = ($, q) => {
      (($[0] = Math.min(i - a - q.w / 2, Math.max(a + q.w / 2, $[0]))),
        ($[1] = Math.min(s - a - q.h / 2, Math.max(a + q.h / 2, $[1]))));
    },
    k = [i / 2, s / 2],
    y = o.map(($, q) => {
      let b = (q / t) * 2 * Math.PI - Math.PI / 2,
        M = [k[0] + (i / 2 - a - g / 2) * Math.cos(b), k[1] + (s / 2 - a - C / 2) * Math.sin(b)];
      return (d(M, $), M);
    });
  for (let $ = 0; $ < 300; $++) {
    let q = !1;
    for (let b = 0; b < t; b++) {
      for (let M = b + 1; M <= t; M++) {
        let W = M < t ? y[M] : k,
          [j, R] = r(y[b], o[b], W, M < t ? o[M] : f);
        if (j <= 0.01 || R <= 0.01) continue;
        q = !0;
        let P = j < R ? 0 : 1,
          U = (P ? R : j) * (M < t ? 0.5 : 1) + 0.05,
          J = y[b][P] < W[P] || (y[b][P] === W[P] && b % 2) ? -1 : 1;
        ((y[b][P] += J * U), M < t && ((y[M][P] -= J * U), d(y[M], o[M])));
      }
      d(y[b], o[b]);
    }
    if (!q) return { spots: y, h: s };
  }
  let H = Math.max(1, Math.floor((i - a) / (g + a))),
    I = (i - a) / H,
    K = C + a;
  for (let $ = 1; ; $++) {
    let q = Math.max(s, $ * K + a),
      b = (q - a) / $,
      M = [];
    for (let W = 0; W < $; W++)
      for (let j = 0; j < H; j++) {
        let R = [a / 2 + (j + 0.5) * I, a / 2 + (W + 0.5) * b],
          [P, U] = r(R, { w: g, h: C }, [i / 2, q / 2], f);
        (P <= 0 || U <= 0) && M.push(R);
      }
    if (M.length >= t) return { spots: M.slice(0, t), h: q };
  }
}
var l = (o, i, s) => {
    let f = document.createElement(o);
    return (i && (f.className = i), s !== void 0 && (f.textContent = s), f);
  },
  Z = (o, i) => {
    let s = document.createElementNS("http://www.w3.org/2000/svg", o);
    for (let [f, a] of Object.entries(i)) s.setAttribute(f, a);
    return s;
  },
  O = (o, i, s, f) => {
    let a = l("button", o, i);
    return ((a.type = "button"), (a.onclick = s), f && a.setAttribute("aria-label", f), a);
  },
  B = (o) => o.toLocaleString("en-US"),
  G = 40,
  we = 12,
  me = [
    "#ff9a5c",
    "#6fd8cf",
    "#b79bff",
    "#7fc4ff",
    "#ff8fb1",
    "#8fe08a",
    "#d9a06b",
    "#9fb4ff",
    "#f0f3ff",
    "#c7a4e8",
    "#7fe0b8",
    "#ffb3a1",
    "#a8c0d8",
  ],
  Me = `
#loreroom .wtop{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}#loreroom .wtop input{flex:1 1 220px;min-width:0;font:inherit;font-size:17px;color:#fff;background:#141c40;border:2px solid #2d3873;border-radius:11px;padding:10px 14px}#loreroom .wtop input::placeholder{color:#b9c4f2}
#loreroom .wbtn{padding:10px 15px;border-radius:11px;background:#26326f;color:#fff;border:2px solid transparent;font-weight:600;font-size:16px}#loreroom .wbtn[aria-pressed=true]{background:#4457c9}
.wtrail{display:flex;gap:6px;overflow-x:auto;padding:3px 3px 9px;scrollbar-width:thin}#loreroom .wtrail button{flex:none;max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:5px 11px;border-radius:99px;background:#141c40;color:#dfe5ff;border:2px solid transparent;font-size:15px}
.wsky{position:relative;width:100%;height:clamp(440px,66vh,640px);border-radius:16px;overflow:hidden;background:radial-gradient(circle at 50% 50%,#2a3478 0,#0d1430 62%)}.wnear{height:clamp(350px,48vh,470px)}.wsky svg{position:absolute;inset:0;width:100%;height:100%}.wsky line{stroke:#8fa0ee;vector-effect:non-scaling-stroke}
#loreroom .wdot{position:absolute;transform:translate(-50%,-50%);background:none;border:0;padding:0;display:grid;justify-items:center;gap:3px;color:#fff;width:max-content;max-width:118px}.wdot i{display:grid;place-items:center;border-radius:50%;background:#18204a;border:3px solid var(--c);font-style:normal;color:#fff;font-weight:700}.wdot span{font-size:14px;font-weight:600;line-height:1.15;background:#0a1029;border-radius:7px;padding:3px 7px 4px;text-align:center;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
#shell #lorescreen #loreroom .wdot:is(.pad,:hover){background:none;color:#fff;outline:0!important}#loreroom .wdot.pad i{outline:4px solid #ffd23e;outline-offset:3px}#loreroom .wdot.pad span{background:#ffd23e;color:#12142a}#loreroom .wdot.me i{background:#4457c9;border-color:#fff}
.wmid{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);text-align:center;pointer-events:none}.wmid b{display:block;font-size:40px;line-height:1;color:#fff}.wmid span{font-size:15px;color:#d5dcff;display:block;margin-top:4px}
.wcols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px;align-items:start}.wmeta{display:flex;flex-wrap:wrap;gap:7px;align-items:center;margin:8px 0 2px}.wchip{font-size:15px;font-weight:600;border-radius:99px;padding:3px 11px;background:#1b2452;color:#dfe5ff}.wchip.draft{background:#4b2f7d;color:#eadcff}.wchip.known{background:#17553f;color:#d2ffe9}
#loreroom .wline{display:block;width:100%;text-align:left;padding:10px 13px;margin:0 0 7px;border-radius:11px;background:#161f47;color:#eef1ff;border:2px solid transparent;border-left:5px solid var(--c,#3a4680);font-weight:500;font-size:16px;line-height:1.35}.wline em{font-style:normal;color:#c3cdf5}.wline b{color:#fff}.wline small{display:block;color:#cdd6ff;font-size:15px;margin-top:3px}
.wdoor{background:#2e1f52;border-radius:12px;padding:12px 15px;margin:0 0 9px}.wdoor b{display:block;color:#e6d6ff;font-size:15px}
.wera{display:grid;grid-template-columns:minmax(0,210px) minmax(0,1fr);gap:10px;align-items:center}.wera i{display:block;height:20px;border-radius:7px;background:#6f86ff;min-width:4px}.wera+small{margin:0}
.wfilt{display:flex;gap:6px;overflow-x:auto;padding:3px 3px 10px;scrollbar-width:thin}#loreroom .wfilt button{flex:none;padding:7px 12px;border-radius:99px;background:#141c40;color:#dfe5ff;border:2px solid transparent;font-size:15px;font-weight:600}#loreroom .wfilt button[aria-pressed=true]{background:#4457c9;color:#fff}
#loreroom .wnone{font-weight:600;margin:0 0 12px}
#loreroom .wnote{width:100%;font:inherit;font-size:16px;color:#fff;background:#141c40;border:2px solid #2d3873;border-radius:10px;padding:9px 11px;resize:vertical}
@media(max-width:900px){.wroom{padding:0 12px}.wcols{grid-template-columns:minmax(0,1fr);gap:12px}#loreroom .wtop input{flex-basis:100%}#loreroom .wtop .wbtn{flex:1 1 auto;padding:9px 8px;font-size:15px}.wera{grid-template-columns:minmax(0,1fr)}#loreroom .wdot{max-width:98px}.wmid b{font-size:32px}}`;
function qe(o, { world: i, said: s = {} }, { say: f, random: a = Math.random }) {
  if (!document.getElementById("worldcss")) {
    let e = l("style");
    ((e.id = "worldcss"), (e.textContent = Me), document.head.append(e));
  }
  o.classList.add("wroom");
  let t = re(i),
    g = new Map(i.regions.map((e, n) => [e.id, { ...e, c: me[n % me.length], n: 0 }]));
  for (let e of i.nodes) g.get(e.region).n++;
  let C = {
      view: "home",
      region: null,
      kind: null,
      query: "",
      id: null,
      era: null,
      more: 1,
      way: !1,
      came: !1,
      ties: !1,
    },
    r = { ...C },
    d = [],
    k = (e) => g.get(t.by.get(e).region).c,
    y = (e) => F[e.kind] || ["Entry", "Entries", "\u2022"],
    H = (e) => {
      (d.push(r), d.length > 200 && d.shift(), (r = { ...C, ...e }), Q(!0));
    },
    I = (e, n) => {
      ((r = { ...r, ...e }), Q(!1, n));
    },
    K = (e) => H({ view: "entry", id: e }),
    $ = (e) =>
      String(e || "")
        .trim()
        .replace(/\.$/, "")
        .toLowerCase(),
    q = (e) => $(e.say) !== $(e.name),
    b = (e) => {
      let n = O("wline", void 0, () => K(e.id));
      return (
        n.style.setProperty("--c", k(e.id)),
        n.append(l("b", "", `${y(e)[2]} ${e.name}`)),
        q(e) && n.append(l("small", "", e.say)),
        n
      );
    },
    M = (e, n) => {
      let p = l("div");
      return (
        p.append(...e.slice(0, r.more * G).map(b)),
        e.length > r.more * G &&
          p.append(
            O("wbtn", `Show more (${B(e.length - r.more * G)} left)`, () =>
              I({ more: r.more + 1 }, `.wline:nth-of-type(${r.more * G + 1})`),
            ),
          ),
        e.length ||
          p.append(
            ...(n || [l("p", "lsmall wnone", "Nothing found. Try fewer or shorter words.")]),
          ),
        p
      );
    },
    W = (e, n, p, c, m, w, E, v, x) => {
      let h = O(`wdot ${e}`, void 0, v, x),
        L = l("i", "", w);
      return (
        (h.style.left = `${n}%`),
        (h.style.top = `${p}%`),
        h.style.setProperty("--c", m),
        (L.style.cssText = `width:${c}px;height:${c}px;font-size:${Math.max(14, Math.round(c * 0.34))}px`),
        h.append(L, l("span", "", E)),
        h
      );
    };
  function j(e) {
    let n = e.clientWidth,
      p = [...e.querySelectorAll(".wdot:not(.me)")],
      c = e.querySelector(".wmid, .wdot.me");
    if (!n || !p.length || !c) return;
    e.style.height = "";
    let m = (x) => ({ w: x.offsetWidth, h: x.offsetHeight }),
      { spots: w, h: E } = ge(p.map(m), n, e.clientHeight, m(c));
    (E > e.clientHeight && (e.style.height = `${Math.ceil(E)}px`),
      p.forEach((x, h) => {
        ((x.style.left = `${w[h][0]}px`), (x.style.top = `${w[h][1]}px`));
      }),
      e.querySelector("svg").setAttribute("viewBox", `0 0 ${n} ${E}`));
    let v = (x) => {
      let h = x < 0 ? c : p[x],
        [L, u] = x < 0 ? [n / 2, E / 2] : w[x],
        S = h.querySelector("i");
      return [L, S ? u - h.offsetHeight / 2 + S.offsetHeight / 2 : u];
    };
    for (let [x, h, L] of e.links) {
      let u = v(x),
        S = v(h);
      for (let [D, Y] of [
        ["x1", u[0]],
        ["y1", u[1]],
        ["x2", S[0]],
        ["y2", S[1]],
      ])
        L.setAttribute(D, Y);
    }
  }
  let R = globalThis.ResizeObserver
    ? new ResizeObserver((e) => {
        for (let n of e)
          n.target.isConnected &&
            n.target.was !== n.target.clientWidth &&
            ((n.target.was = n.target.clientWidth), j(n.target));
      })
    : null;
  function P() {
    let e = l("div", "wsky"),
      n = Z("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true" }),
      p = [...g.values()].filter((u) => u.n),
      c = new Map(p.map((u, S) => [u.id, S])),
      m = fe(t),
      w = Math.max(1, ...m.map((u) => u[2])),
      E = Math.max(1, ...p.map((u) => u.n)),
      v = innerWidth <= 900;
    ((e.links = m.map(([u, S, D]) => {
      let Y = Z("line", { "stroke-width": 0.6 + 6 * (D / w), opacity: 0.16 + 0.5 * (D / w) });
      return (n.append(Y), [c.get(u), c.get(S), Y]);
    })),
      e.append(n));
    let x = l("div", "wmid");
    (x.append(
      l("b", "", B(i.nodes.length)),
      l("span", "", "entries"),
      l("span", "", `${B(i.edges.length)} connections`),
    ),
      e.append(x));
    for (let u of p)
      e.append(
        W(
          "",
          50,
          50,
          Math.round((v ? 34 : 44) + (v ? 20 : 34) * Math.sqrt(u.n / E)),
          u.c,
          B(u.n),
          u.name,
          () => H({ view: "list", region: u.id }),
          `${u.name}: ${u.n} entries`,
        ),
      );
    let h = l("div", "lpanel"),
      L = l("div", "lrow");
    return (
      L.append(
        ...Object.keys(F)
          .map((u) => [u, i.nodes.filter((S) => S.kind === u).length])
          .filter(([, u]) => u)
          .map(([u, S]) =>
            O("wbtn", `${F[u][2]} ${F[u][1]} ${B(S)}`, () => H({ view: "list", kind: u })),
          ),
      ),
      h.append(
        l("p", "lsmall", "Tap a circle to go there. A thick line means many connections."),
        L,
      ),
      (h.style.marginTop = "12px"),
      [e, h]
    );
  }
  let U = () => {
    if (!r.region && !r.kind) return null;
    let e = `${r.kind ? `No ${y(r)[1].toLowerCase()}` : "Nothing"} found${r.region ? ` in ${g.get(r.region).name}` : ""}`;
    return X(t, r.query).length
      ? [
          l("p", "lsmall wnone", `${e}.`),
          O("wbtn weverything", "Search Everything", () =>
            I({ region: null, kind: null, more: 1 }, ".wline"),
          ),
        ]
      : [l("p", "lsmall wnone", `${e}, and nothing anywhere else. Try fewer or shorter words.`)];
  };
  function J() {
    let e = X(t, r.query, r),
      n = l("div", "wfilt"),
      p = {};
    for (let m of X(t, r.query, { region: r.region })) p[m.kind] = (p[m.kind] || 0) + 1;
    let c = (m, w, E) => {
      let v = O("", m, E);
      (v.setAttribute("aria-pressed", w), n.append(v));
    };
    (r.region &&
      c(`${g.get(r.region).name} \u2715`, !0, () =>
        I({ region: null, more: 1 }, ".wfilt [aria-pressed=true]"),
      ),
      c("Everything", !r.kind, () => I({ kind: null, more: 1 }, ".wfilt [aria-pressed=true]")));
    for (let m of Object.keys(F))
      p[m] &&
        c(`${F[m][2]} ${F[m][1]} ${p[m]}`, r.kind === m, () =>
          I({ kind: r.kind === m ? null : m, more: 1 }, ".wfilt [aria-pressed=true]:last-of-type"),
        );
    return [
      n,
      l("p", "lsmall", `${B(e.length)} ${e.length === 1 ? "entry" : "entries"}`),
      M(e, e.length ? null : U()),
    ];
  }
  let ee = (e, n, p) => {
    (e.append(...(r[n] ? p : p.slice(0, we))),
      p.length > we &&
        !r[n] &&
        e.append(
          O(`wbtn wall-${n}`, `Show all ${B(p.length)}`, () => I({ [n]: !0 }, `.w${n}-13`)),
        ));
  };
  function ye() {
    let e = t.by.get(r.id),
      n = e.id,
      p = l("div", "wsky wnear"),
      c = Z("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true" }),
      m = ie(t, n, innerWidth <= 900 ? 6 : 8);
    (p.append(c),
      (p.links = []),
      m.forEach((z, A) => {
        let T = t.by.get(z),
          N = Z("line", { "stroke-width": 2.5, opacity: 0.75 });
        (c.append(N),
          p.links.push([-1, A, N]),
          p.append(W("", 50, 50, 48, k(z), y(T)[2], T.name, () => K(z), `Go to ${T.name}`)));
      }),
      p.append(W("me", 50, 50, 66, k(n), y(e)[2], e.name, () => {}, `${e.name}, open now`)),
      (p.lastChild.tabIndex = -1));
    let w = l("div", "lpanel"),
      E = l("div", "wmeta"),
      v = (z, A = "") => E.append(l("span", `wchip ${A}`, z));
    (v(y(e)[0]),
      v(g.get(e.region).name),
      e.at !== void 0 && v(ce(e.at)),
      v(
        ...(e.tier === "shown"
          ? ["In the story now", "known"]
          : e.tier === "lore"
            ? ["Behind the story", "known"]
            : ["An idea", "draft"]),
      ),
      w.append(l("h3", "", e.name), E),
      q(e) && w.append(l("p", "lsay", e.say)));
    let x = t.up.get(n) || [],
      h = t.down.get(n) || [];
    if (x.length) {
      let z = se(t, n).size,
        A = pe(t, n);
      if (
        (w.append(l("h4", "", "Why?"), ...x.map((T) => b(t.by.get(T)))),
        A.length > 2 &&
          (w.append(
            O(
              "wbtn wway",
              r.way ? "Hide the way back" : `Go back to the very beginning (${A.length - 1} steps)`,
              () => I({ way: !r.way }, ".wway"),
            ),
          ),
          r.way))
      ) {
        let T = l("div");
        ((T.style.marginTop = "9px"),
          T.append(
            l(
              "p",
              "lsmall",
              `${B(z)} ${z === 1 ? "thing" : "things"} had to happen first. This is the longest way:`,
            ),
            ...A.slice(0, -1).map((N) => b(t.by.get(N))),
          ),
          w.append(T));
      }
    }
    if (h.length) {
      let z = le(t, n).size;
      (w.append(
        l(
          "h4",
          "",
          z > h.length
            ? `What came of it? ${B(z)} things in all, these first:`
            : "What came of it?",
        ),
      ),
        ee(
          w,
          "came",
          h.map((A, T) => {
            let N = b(t.by.get(A));
            return (N.classList.add(`wcame-${T + 1}`), N);
          }),
        ));
    }
    let L = t.asks.get(n) || [];
    L.length && w.append(l("h4", "", "Still open"), ...L.map(te));
    let u = `w/${n}`,
      S = l("textarea", "wnote"),
      D = l("span", "lsmall");
    ((D.dataset.say = u),
      D.setAttribute("aria-live", "polite"),
      (S.rows = 2),
      (S.maxLength = 600),
      (S.placeholder = "Write what you'd change, or an idea"),
      S.setAttribute("aria-label", `Your note on ${e.name}`),
      (S.value = s[n]?.note || ""));
    for (let z of [!0, !1])
      S[z ? "oninput" : "onchange"] = () => {
        let A = z ? S.value : S.value.trim();
        (A ? (s[n] = { note: A }) : delete s[n], z && (D.textContent = ""), f(u, A, z));
      };
    ((S.onkeydown = (z) => z.stopPropagation()), w.append(l("h4", "", "Your note"), S, D));
    let Y = t.ties.get(n);
    if (Y.length) {
      w.append(l("h4", "", `Connections (${Y.length})`));
      let z = new Set(),
        A = [];
      for (let T of Y) {
        let N = ue(t, n, T),
          oe = N.join("|");
        if (z.has(oe)) continue;
        z.add(oe);
        let V = O("wline", void 0, () => K(T.other));
        (V.style.setProperty("--c", k(T.other)),
          V.append(l(T.out ? "em" : "b", "", N[0]), ` ${N[1]} `, l(T.out ? "b" : "em", "", N[2])),
          A.push(V),
          V.classList.add(`wties-${A.length}`));
      }
      ee(w, "ties", A);
    }
    let ne = l("div", "wcols");
    return (ne.append(p, w), [ne]);
  }
  let te = (e) => {
    let n = l("div", "wdoor");
    return (
      n.append(
        l(
          "b",
          "",
          e.door
            ? `A door to another ${e.door === "story" ? "story" : e.door}`
            : "A question without an answer yet",
        ),
        l("span", "", e.ask),
      ),
      n
    );
  };
  function be() {
    let e = de(t),
      n = Math.max(1, ...e.map((c) => c.list.length));
    if (r.era !== null)
      return [
        l("h3", "", e[r.era].name),
        l("p", "lsmall", `${B(e[r.era].list.length)} entries, the oldest first`),
        M(e[r.era].list),
      ];
    let p = l("div", "lpanel");
    return (
      p.append(l("p", "lsmall", "How much happened when. Tap a time to go there.")),
      e.forEach((c, m) => {
        if (!c.list.length) return;
        let w = O(
            "wline",
            void 0,
            () => H({ view: "time", era: m }),
            `${c.name}, ${c.list.length} entries`,
          ),
          E = l("span", "wera"),
          v = l("i");
        ((v.style.width = `${(100 * c.list.length) / n}%`),
          E.append(l("b", "", `${c.name} \xB7 ${B(c.list.length)}`), v),
          w.append(E),
          p.append(w));
      }),
      [p]
    );
  }
  function xe() {
    let e = [...(i.open || [])]
        .sort(
          (p, c) => (c.door && c.door !== "story" ? 1 : 0) - (p.door && p.door !== "story" ? 1 : 0),
        )
        .filter((p) => t.by.has(p.on)),
      n = l("div");
    n.append(
      l(
        "p",
        "lsmall",
        `${B(e.length)} questions left open on purpose, or still waiting for an answer.`,
      ),
    );
    for (let p of e.slice(0, r.more * G)) {
      let c = te(p);
      (c.append(b(t.by.get(p.on))), (c.lastChild.style.margin = "9px 0 0"), n.append(c));
    }
    return (
      e.length > r.more * G &&
        n.append(
          O("wbtn", `Show more (${B(e.length - r.more * G)} left)`, () =>
            I({ more: r.more + 1 }, `.wdoor:nth-of-type(${r.more * G + 1}) .wline`),
          ),
        ),
      [n]
    );
  }
  function ke() {
    let e = Object.keys(s).filter((p) => t.by.has(p) && s[p].note),
      n = l("div");
    n.append(
      l(
        "p",
        "lsmall",
        e.length
          ? `${e.length} ${e.length === 1 ? "entry has" : "entries have"} a note from you.`
          : "No notes yet. You can write one on any entry.",
      ),
    );
    for (let p of e) {
      let c = b(t.by.get(p));
      ((c.lastChild.textContent = s[p].note), n.append(c));
    }
    return [n];
  }
  function Q(e, n) {
    let p = l("div", "wtop"),
      c = l("input");
    ((c.type = "search"),
      (c.placeholder = `Search ${B(i.nodes.length)} entries`),
      c.setAttribute("aria-label", "Search the lore"),
      (c.value = r.view === "list" ? r.query : ""),
      (c.onkeydown = (h) => {
        h.key !== "Escape" && h.stopPropagation();
      }),
      (c.oninput = () => {
        let h = c.value;
        (r.view === "list"
          ? (r = { ...r, query: h, more: 1 })
          : (d.push(r), (r = { ...C, view: "list", query: h })),
          v.replaceChildren(...J()),
          w.replaceChildren());
      }));
    let m = (h, L) => {
      let u = O("wbtn", L, () => {
        (r.view !== h || r.era !== null) && H({ view: h });
      });
      return (u.setAttribute("aria-pressed", r.view === h), u);
    };
    p.append(
      c,
      m("home", "World"),
      m("time", "Timeline"),
      m("doors", "Open Doors"),
      m("notes", "Notes"),
      O("wbtn", "Surprise Me", () => K(he(t, a(), r.id))),
    );
    let w = l("div", "wtrail"),
      E = d.filter((h) => h.view === "entry" && h.id !== r.id).slice(-6);
    if (r.view === "entry")
      for (let h of E)
        w.append(
          O(
            "",
            `${y(t.by.get(h.id))[2]} ${t.by.get(h.id).name}`,
            () => K(h.id),
            `Back to ${t.by.get(h.id).name}`,
          ),
        );
    let v = l("div");
    (v.append(...{ home: P, list: J, entry: ye, time: be, doors: xe, notes: ke }[r.view]()),
      o.replaceChildren(p, ...(w.childNodes.length ? [w] : []), v),
      (w.scrollLeft = w.scrollWidth));
    let x = v.querySelector(".wsky");
    if (
      (R?.disconnect(),
      x && ((x.was = x.clientWidth), j(x), R?.observe(x)),
      ((
        (n && v.querySelector(n)) ||
        v.querySelector(r.view === "entry" ? ".lpanel .wline" : ".wdot:not(.me), .wline") ||
        c
      ).dataset.first = ""),
      e)
    ) {
      let h = document.getElementById("shell");
      h && (h.scrollTop = 0);
    }
  }
  return {
    start: () => Q(!0),
    back() {
      let e = d.pop();
      return e ? ((r = e), Q(!0), !0) : !1;
    },
  };
}
export { qe as makeWorld };
