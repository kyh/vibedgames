import {
  quantize,
  sameInput,
  INPUT_BYTES,
  writeInput,
  readInput,
  withActionEvents,
} from "./rollback.js";
import { controllers } from "../rift/pads.ts";
import { RiftTouchButtons } from "../rift/touch.ts";
import "../rift/pads.css";
// The supplied engine reads local resources only. Party uses its own SDK.
function fetch(input, options) {
  const url = new URL(typeof input === "string" ? input : input.url || input, document.baseURI);
  if (
    url.protocol === "data:" ||
    url.protocol === "blob:" ||
    (url.origin === location.origin &&
      !/(^|\/)api(\/|$)/i.test(url.pathname) &&
      (options?.method || input.method || "GET") === "GET")
  ) {
    return globalThis.fetch(input, options);
  }
  return Promise.resolve(
    new Response('{"offline":true}', {
      status: 404,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

import {
  $a as Gt,
  $b as ic,
  A as co,
  Ac as hs,
  B as ve,
  Bc as Nd,
  Cb as bd,
  Cc as pn,
  Db as sc,
  Dc as Bd,
  E as U0,
  Eb as ka,
  F as K0,
  Fb as Gi,
  G as ts,
  Gb as kd,
  Gc as jd,
  Ha as ec,
  Hb as xd,
  Ia as id,
  Ib as vd,
  Ic as qd,
  J as Y0,
  Ja as ld,
  Jc as Pd,
  K as rr,
  Ka as ya,
  Kc as uc,
  L as ed,
  La as tc,
  Lc as dc,
  M as ns,
  Ma as cd,
  Mc as _o,
  N as _0,
  Nc as Yi,
  P as td,
  Pc as Fd,
  Qc as _i,
  R as qi,
  Rc as Wd,
  S as tn,
  Sc as Gd,
  T as ga,
  Tb as Ee,
  Tc as Vi,
  U as nd,
  Ua as ce,
  Uc as Hd,
  V as Pi,
  Vb as ho,
  Vc as Ji,
  W as V0,
  Wa as Fi,
  Wc as Ud,
  Xa as wa,
  Xb as xa,
  Ya as qe,
  Yb as is,
  Za as rs,
  Zb as ls,
  _a as nc,
  aa as od,
  ab as zn,
  ac as Hi,
  b as Ku,
  bb as Wi,
  bc as Ui,
  ca as ad,
  cc as ir,
  db as oc,
  dc as va,
  e as Yu,
  ec as lc,
  f as _u,
  fb as hd,
  fc as cc,
  g as Vu,
  gb as Zt,
  gc as lr,
  hb as cn,
  hc as Sd,
  ib as ud,
  ic as hc,
  j as Ju,
  ja as sr,
  jb as rt,
  jc as Td,
  k as Ri,
  ka as J0,
  kb as ac,
  kc as Mo,
  la as os,
  lc as Cd,
  ma as z0,
  mb as ba,
  mc as Ki,
  n as zu,
  na as rd,
  nb as rc,
  nc as Ad,
  o as Xu,
  oa as sd,
  ob as dd,
  p as Vn,
  pa as X0,
  pb as fd,
  q as Be,
  qa as Jn,
  qc as Md,
  r as es,
  ra as Z0,
  rc as Ed,
  s as Zu,
  sb as pd,
  sc as $d,
  t as Ni,
  ta as as,
  u as Qu,
  ub as md,
  uc as Od,
  vb as ss,
  vc as Ld,
  wb as gd,
  wc as cs,
  xb as yd,
  xc as Id,
  y as Bi,
  ya as Q0,
  yb as wd,
  yc as Dd,
  z as ji,
  zc as Rd,
} from "./combat.js";
import { a as Uu } from "./runtime.js";
var kw = {
    jab1: "jab",
    jab2: "jab",
    jab3: "jab",
    rapid: "jab",
    rapidend: "jab",
    dashattack: "dashattack",
    ftilt: "ftilt",
    utilt: "utilt",
    dtilt: "dtilt",
    fsmash: "fsmash",
    fsmash2: "fsmash",
    usmash: "usmash",
    dsmash: "dsmash",
    nair: "nair",
    fair: "fair",
    bair: "bair",
    uair: "uair",
    dair: "dair",
    grab: "grab",
    dashgrab: "grab",
    pummel: "grab",
    fthrow: "fthrow",
    bthrow: "bthrow",
    uthrow: "uthrow",
    dthrow: "dthrow",
  },
  pc = {
    thorn: {
      bow: "bow",
      bowfire: "bow",
      arrow: "bow",
      boomer: "boomer",
      boomerang: "boomer",
      spin: "spin",
      airspin: "airspin",
      bombpull: "bomb",
      toss: "bomb",
      dashtoss: "bomb",
      bomb: "bomb",
      hookair: "hookair",
    },
    bolt: {
      spool: "spool",
      spooldown: "spool",
      bullet: "spool",
      saw: "saw",
      disc: "saw",
      blastoff: "blastoff",
      meltdown: "meltdown",
    },
    vesper: {
      bomb: "bomb",
      fire: "bomb",
      flame: "bomb",
      hook: "hook",
      hookpull: "hook",
      hookledge: "hook",
      batrise: "batrise",
      thirst: "thirst",
      dive: "dive",
    },
    kira: {
      daggerthrow: "dagger",
      blink: "dagger",
      seek: "dagger",
      dagger: "dagger",
      smoke: "smoke",
      decoy: "smoke",
      leap: "leap",
      counter: "counter",
      counterhit: "counter",
    },
    drakkar: {
      breath: "breath",
      breathend: "breath",
      ember: "breath",
      rush: "rush",
      rushair: "rush",
      slam: "rush",
      wings: "wings",
      plant: "plant",
      erupt: "plant",
      hot: "plant",
      axedrop: "axedrop",
    },
    nova: {
      wellhold: "well",
      wellfire: "well",
      well: "well",
      pullpunch: "pullpunch",
      pullhit: "pullpunch",
      rocket: "rocket",
      lowgrav: "lowgrav",
    },
    crank: {
      junktoss: "junk",
      junk: "junk",
      junktrip: "junk",
      ballswing: "ball",
      ballspin: "ballspin",
      balldrop: "ball",
      chimney: "chimney",
      trapset: "trap",
      trap: "trap",
      bolton: "bolton",
      clawdrop: "clawdrop",
    },
    gloop: {
      swallow: "swallow",
      inhale: "swallow",
      inhaleend: "swallow",
      gulp: "swallow",
      eat: "swallow",
      copy: "copy",
      arrow: "copy",
      bullet: "copy",
      fire: "copy",
      flame: "copy",
      dagger: "copy",
      ember: "copy",
      well: "copy",
      junk: "copy",
      junktrip: "copy",
      spit: "spit",
      slime: "spit",
      slimeroll: "slimeroll",
      bounce: "bounce",
      puddle: "puddle",
      unpuddle: "puddle",
    },
  };
Gt((e, t) => {
  t.states && (pc[e] = t.states);
});
for (let [e, t] of Object.entries(tn))
  for (let n of [...Object.keys(t.moves), ...Object.keys(t.items || {})]) (pc[e] ||= {})[n] = t.st;
var Kd = new Set([
    "jab2",
    "jab3",
    "rapid",
    "rapidend",
    "fsmash2",
    "pummel",
    "bowfire",
    "pickup",
    "toss",
    "dashtoss",
    "spooldown",
    "hookpull",
    "hookledge",
    "blink",
    "seek",
    "counterhit",
    "breathend",
    "rushair",
    "erupt",
    "wellfire",
    "pullhit",
    "balldrop",
    "unpuddle",
    "gulp",
    "eat",
    "inhale",
    "inhaleend",
    "lastbite",
    "lanterncut",
  ]),
  fc = (e, t) => pc[e]?.[t] || kw[t] || null;
function Yd(e) {
  let t = [{}, {}],
    n = [null, null],
    o = [{}, {}],
    a = [null, null],
    r = (s, l) => (t[s][l] ||= [0, 0, 0, 0, 0, 0, 0]),
    i = (s, l, u) => {
      let c = (o[s][l] ||= { landed: !1, blocked: !1 }),
        h = r(s, l);
      (u === 1 ? c.landed : c.blocked) ||
        (h[0] && (u === 1 ? (c.landed = !0) : (c.blocked = !0), h[u]++));
    };
  return {
    note(s) {
      for (let l of s) {
        let u = l.who;
        if (l.type === "act") {
          let d = fc(e[u], l.st);
          (d &&
            !(Kd.has(l.st) && (n[u]?.id === d || o[u][d])) &&
            (r(u, d)[0]++, (o[u][d] = { landed: !1, blocked: !1 })),
            (n[u] = d ? { id: d, hurt: n[u]?.id === d && Kd.has(l.st) ? n[u].hurt : !1 } : null));
          continue;
        }
        if (l.type === "ko") {
          let d = a[u] || (l.st === "gulp" ? "swallow" : null);
          (d && r(1 - u, d) && r(1 - u, d)[6]++, (a[u] = null), (n[u] = null));
          continue;
        }
        if (l.type === "chip" || l.type === "swallow") {
          let d = 1 - u,
            f = l.type === "swallow" ? "swallow" : fc(e[d], l.st);
          f &&
            (l.type === "chip" || e[d] === "gloop") &&
            r(d, f)[0] &&
            (l.saved ? i(d, f, 2) : (i(d, f, 1), (r(d, f)[3] += l.dmg || 0), l.dmg && (a[u] = f)));
          continue;
        }
        if (
          (l.type !== "hit" &&
            l.type !== "blocked" &&
            l.type !== "powershield" &&
            l.type !== "grab") ||
          l.self ||
          !(u >= 0)
        )
          continue;
        let c = l.type === "grab" ? (n[u]?.id === "swallow" ? "swallow" : "grab") : fc(e[u], l.st),
          h = 1 - u;
        if (l.type === "blocked" || l.type === "powershield") {
          c && i(u, c, 2);
          continue;
        }
        if (
          (c
            ? (i(u, c, 1), l.type === "hit" && ((r(u, c)[3] += l.dmg || 0), (a[h] = c)))
            : l.type === "hit" && (a[h] = null),
          n[h] && !l.armor)
        ) {
          let d = r(h, n[h].id);
          (n[h].hurt || (d[4]++, (n[h].hurt = !0)), (d[5] += l.dmg || 0));
        }
      }
    },
    rows: () =>
      t.map((s) =>
        Object.fromEntries(
          Object.entries(s)
            .filter(([, l]) => l.some((u) => u))
            .map(([l, u]) => [l, u.map((c) => Math.round(c))]),
        ),
      ),
  };
}
function us(e = null) {
  let t = [null, null],
    n = [],
    o = e && Yd(e);
  return {
    note(a) {
      o?.note(a);
      for (let r of a)
        r.type === "hit" && !r.self && r.who >= 0
          ? (t[1 - r.who] = String(r.st || "thrown"))
          : r.type === "ko" && (n.push([r.who, t[r.who] || r.st || ""]), (t[r.who] = null));
    },
    game: (a, r, i) => ({ c: [...a], s: r, w: i, k: n, ...(o ? { u: o.rows() } : {}) }),
  };
}
var mc = {};
Uu(mc, {
  COUNTERS: () => xw,
  LEAD: () => uo,
  LEGAL: () => hr,
  NEED: () => Jd,
  RULES: () => _d,
  SCRAP_RANKED: () => zd,
  STARTERS: () => Vd,
  apply: () => Qd,
  auto: () => vw,
  finish: () => ef,
  newSet: () => Zd,
  open: () => ur,
  quirksOf: () => Xd,
  turn: () => dr,
});
var uo = 210,
  _d = { stocks: 4, time: 8 * 3600, lead: uo, scrap: !0 },
  Vd = [2, 3, 5, 6, 7],
  xw = [4, 8, 9],
  hr = [2, 3, 4, 5, 6, 7, 8, 9],
  Jd = 2,
  zd = !0,
  Xd = (e, t, n = !1) =>
    e.ranked
      ? zd
        ? {}
        : { scrap: !1 }
      : {
          ...(t ? {} : { quirks: ds(`${e.id}/quirk/${e.game}`) }),
          ...(n ? { ultimates: !0 } : {}),
        },
  ds = (e) => [...String(e)].reduce((t, n) => (t * 31 + n.charCodeAt(0)) % 9973, 7);
function Zd({ id: e, mode: t, chars: n, heroes: o = !1 }) {
  let a = {
    id: e,
    mode: t,
    ranked: t === "ranked",
    game: 1,
    score: [0, 0],
    chars: [...n],
    may: wa(o && t !== "ranked"),
    struck: [],
    stage: null,
    wonOn: [null, null],
    lost: null,
    steps: [],
    ready: [!1, !1],
    over: !1,
  };
  if (a.ranked) {
    let r = ds(e) % 2,
      i = 1 - r;
    a.steps = [
      [r, "strike"],
      [i, "strike"],
      [i, "strike"],
      [r, "stage"],
    ];
  } else a.stage = hr[ds(e) % hr.length];
  return a;
}
var dr = (e) => (e.steps.length ? { side: e.steps[0][0], what: e.steps[0][1] } : null);
function ur(e) {
  let t = dr(e);
  return !t || !["strike", "stage"].includes(t.what)
    ? []
    : (e.ranked && e.game === 1 ? Vd : hr).filter(
        (n) => !e.struck.includes(n) && !(e.ranked && t.what === "stage" && e.wonOn[t.side] === n),
      );
}
function Qd(e, t, n) {
  let o = dr(e);
  if (!o || !n || (o.side !== null && o.side !== t)) return !1;
  if (o.what === "strike" || o.what === "stage") {
    if (!ur(e).includes(n.stage)) return !1;
    o.what === "strike" ? e.struck.push(n.stage) : (e.stage = n.stage);
  } else {
    if (!e.may.includes(n.ch) || (o.what === "ready" && e.ready[t])) return !1;
    if (((e.chars[t] = n.ch), o.what === "ready" && ((e.ready[t] = !0), !e.ready[1 - t])))
      return !0;
  }
  return (e.steps.shift(), !0);
}
function ef(e, t) {
  return e.over
    ? e
    : (t !== null && (e.score[t]++, (e.wonOn[t] = e.stage), (e.lost = 1 - t)),
      e.ranked && t !== null && e.score[t] >= Jd
        ? ((e.over = !0), (e.steps = []), e)
        : (e.game++,
          (e.struck = []),
          e.ranked
            ? (e.steps =
                t === null
                  ? []
                  : [
                      [t, "strike"],
                      [e.lost, "stage"],
                      [t, "fighter"],
                      [e.lost, "fighter"],
                    ])
            : ((e.ready = [!1, !1]),
              (e.steps = [[null, "ready"]]),
              e.mode === "direct" && e.lost !== null
                ? e.steps.push([e.lost, "stage"])
                : (e.stage = hr[ds(`${e.id}/${e.game}`) % hr.length])),
          e));
}
function vw(e, t) {
  let n = dr(e);
  return n.what === "strike" || n.what === "stage"
    ? { stage: ur(e)[ds(`${e.id}${e.game}${e.struck.length}`) % ur(e).length] }
    : { ch: e.chars[t] };
}
const hn = false;
var $o = "",
  Oo = (e) => ($o ? `${$o}/${e.replace(/^\//, "")}` : e),
  of = () => $o || location.origin,
  af = () => ($o ? new URL($o).host : location.host);
var An = 16.666666666666668,
  gc = An / 2;
function rf(e) {
  if (Math.abs(e - An) < 1.5) return An;
  let t = Math.round(e / gc);
  return t > 0 && t < 7 && Math.abs(e - t * gc) < 1.2 ? t * gc : e;
}
var sf = "skybreak.rift.pf.callout",
  Xi = ["on", "quiet", "off"],
  Cw = { on: "On", quiet: "No Sound", off: "Off" },
  Lo,
  fr = () => {
    if (Lo === void 0)
      try {
        Lo = localStorage.getItem(sf);
      } catch {
        Lo = null;
      }
    return Xi.includes(Lo) ? Lo : "on";
  },
  lf = () => {
    Lo = Xi[(Xi.indexOf(fr()) + 1) % Xi.length];
    try {
      localStorage.setItem(sf, Lo);
    } catch {}
    return Lo;
  },
  cf = () => {
    Lo = void 0;
  },
  hf = () => `Challenger Alert: ${Cw[fr()]}`;
var ps = [
  "ACORN",
  "AMBER",
  "ARCADE",
  "BADGER",
  "BAMBOO",
  "BANJO",
  "BEACON",
  "BREEZE",
  "BUBBLE",
  "CACTUS",
  "CANYON",
  "CEDAR",
  "CINDER",
  "CLOVER",
  "COMET",
  "CORAL",
  "COSMO",
  "CRICKET",
  "DOLPHIN",
  "DRIZZLE",
  "EMBER",
  "FALCON",
  "FOSSIL",
  "FROST",
  "GADGET",
  "GALAXY",
  "GECKO",
  "GLACIER",
  "HAZEL",
  "JIGSAW",
  "KOALA",
  "LAGOON",
  "LEMON",
  "LYNX",
  "MANGO",
  "MAPLE",
  "METEOR",
  "MOONBEAM",
  "NEBULA",
  "NIMBUS",
  "NUTMEG",
  "ORBIT",
  "PANDA",
  "PEPPER",
  "PINECONE",
  "PIXEL",
  "PLANET",
  "PUFFIN",
  "QUARTZ",
  "RACCOON",
  "RIPPLE",
  "ROCKET",
  "SEQUOIA",
  "SHADOW",
  "SPARK",
  "SUNBEAM",
  "THUNDER",
  "TOPAZ",
  "TURTLE",
  "WAFFLE",
  "WALNUT",
  "WILLOW",
  "ZEPHYR",
];
var pr = (e, t) => (e > 0 ? 1 : e < 0 ? -1 : t),
  Xn = { b: ve.L },
  uf = {
    rain: (e, t) =>
      t.st !== "mark" || Math.abs(e.x - t.x) > Ni.r + 7
        ? null
        : t.t > Ni.wait - 6
          ? Xn
          : { x: pr(e.x - t.x, e.x > 0 ? -1 : 1) },
    lantern: (e, t) => {
      let n = e.x - t.x;
      return n * t.vx > 0 && Math.abs(n) < 46 && e.y < 40 ? Xn : null;
    },
    firedragon: (e, t) => {
      let n = (e.x - t.x) * t.face;
      return t.st === "sweep" && e.y < 20 && n > -4 && n < 60 ? Xn : null;
    },
    darkstar: (e, t, n, o) => {
      let a = Math.abs(e.x),
        r = ed(o);
      return t.st === "burst" || a > r + 25
        ? null
        : a > r + 6
          ? {}
          : t.t > rr.burst - 10
            ? Xn
            : { x: pr(e.x, e.face) };
    },
    scrapfall: (e, t) => {
      let n = t.wait + ns.warn + ns.fall - t.t;
      return n <= 0 || Math.abs(e.x - t.x) > t.r + 7 ? null : n < 12 ? Xn : { x: pr(e.x, e.face) };
    },
  },
  df = {
    fullburn: (e, t) => {
      let n = (e.x - t.x) * t.face;
      return t.t > Bi.at + Bi.live || n < -2 || Math.abs(e.y - t.y) > 22
        ? null
        : n < 22 && t.t < 18
          ? { x: -t.face }
          : t.t > 14
            ? Xn
            : null;
    },
    losthour: (e, t) =>
      t.t < ts.gone && !(t.prey || []).length
        ? Math.abs(e.x - t.x) < ts.reach + 14
          ? { x: pr(e.x - t.x, 1) }
          : null
        : Xn,
    lastbite: () => Xn,
    lanterncut: (e, t) => (t.t < 8 && Math.abs(e.x - t.x) < 24 ? Xn : null),
    biggulp(e, t, n, o) {
      if (t.t > _0.until || !td(t, o)) return null;
      let a = e.x - t.x,
        r = pr(a, e.face),
        i = -pr(e.x, 1),
        s = e.pb & ve.X ? 0 : ve.X;
      return e.air && e.y > 6 && Math.abs(a) < 46 && r !== i
        ? { x: i, b: e.vy < 0.6 && e.jumps > 0 ? s : 0 }
        : Math.abs(a) > 56
          ? null
          : n.half - Math.abs(e.x) < 14 && r !== i
            ? Math.abs(a) < 48
              ? { x: e.air ? i : 0, b: s }
              : {}
            : { x: r };
    },
  },
  ff = {
    rain: (e, t) => Ni.wait - t.t,
    lantern: (e, t) => Math.abs((e.x - t.x) / t.vx),
    firedragon: (e, t) => ((e.x - t.x) * t.face - Y0.r) / Y0.v,
    darkstar: (e, t) => rr.burst - t.t,
    scrapfall: (e, t) => t.wait + ns.warn + ns.fall - t.t,
    fullburn: (e, t) => Bi.at - t.t,
    losthour: (e, t) => ts.gone + ts.away + 16 - t.t,
    lastbite: (e, t) => 16 - t.t,
    lanterncut: (e, t) => 5 - t.t,
    biggulp: (e, t) => (Math.abs(e.x - t.x) - 16) / _0.walk,
  };
function pf(e, t, n, o, a, r = 1 / 0) {
  let i = Be[n.map];
  if (Math.abs(e.x) > i.half || e.y < -4) return null;
  let s = null;
  for (let l of n.items)
    if (uf[l.type] && l.who !== o && l.t >= a) {
      let u = uf[l.type](e, l, i, n.map);
      u && ff[l.type](e, l) < r && (!s || u === Xn) && (s = u);
    }
  return (
    (s ||= df[t.st] && !t.out && ff[t.st](e, t) < r ? df[t.st](e, t, i, o) : null),
    s === Xn && (e.air || e.shield < 12) ? null : s
  );
}
var gf = [62, 48, 24, 1],
  Aw = 30,
  Zi = ["thorn", "bolt", "vesper", "kira", "drakkar", "nova", "crank", "gloop"],
  mf = (e, t, n) => {
    let o = Zi.indexOf(n);
    if (o >= 0) e[t + o] = 1;
    else for (let a = 0; a < Zi.length; a++) e[t + a] = 1 / Zi.length;
  },
  Io = (e) => (e > 3 ? 3 : e < -3 ? -3 : e);
function yf(e, t, n, o = new Float64Array(gf[0])) {
  let a = e.f[t],
    r = e.f[1 - t],
    i = Be[e.map].half,
    s = r.x >= a.x ? 1 : -1,
    l = 0;
  for (let [u, c] of [a, r].entries()) {
    let h = Math.abs(c.x) - i;
    ((o[l++] = Io((c.x * s) / i)),
      (o[l++] = h > 0 ? Io(h / 40) : 0),
      (o[l++] = Io(c.y / 50)),
      (o[l++] = c.y < -5 ? 1 : 0),
      (o[l++] = Io(((c.vx + c.kx + (c.air ? 0 : c.gx)) * s) / 3)),
      (o[l++] = Io((c.vy + c.ky) / 3)),
      (o[l++] = c.face * s),
      (o[l++] = c.air ? 1 : 0),
      (o[l++] = c.jumps > 0 ? 1 : 0),
      (o[l++] = Io(c.pct / 80)),
      (o[l++] = c.shield / 60),
      (o[l++] = Io(n[u] / 20)),
      (o[l++] = c.st === "hurt" || c.tumble ? 1 : 0),
      (o[l++] = Jn.has(c.st) ? 1 : 0),
      (o[l++] = co.has(c.st) ? 1 : 0),
      (o[l++] = c.st === "helpless" ? 1 : 0),
      (o[l++] = c.out > 0 ? 1 : 0),
      (o[l++] = c.safe > 0 ? 1 : 0),
      (o[l++] = c.st === "guard" || c.st === "guardstun" ? 1 : 0),
      (o[l++] = c.st === "held" || c.st === "dazed" ? 1 : 0));
  }
  return (
    (o[l++] = Io(Math.abs(r.x - a.x) / 40)),
    (o[l++] = Io((r.y - a.y) / 30)),
    (o[l++] = e.stocks ? (e.stocks[t] - e.stocks[1 - t]) / 2 : 0),
    (o[l++] = i / 80),
    (o[l++] = 1),
    (o[l++] = 0),
    mf(o, l, a.ch),
    mf(o, l + Zi.length, r.ch),
    o
  );
}
function wf(e, t, n = gf) {
  let o = t,
    a = 0;
  for (let r = 1; r < n.length; r++) {
    let i = n[r - 1],
      s = n[r],
      l = new Float64Array(s),
      u = a + i * s;
    for (let c = 0; c < s; c++) {
      let h = e[u + c];
      for (let d = 0; d < i; d++) h += e[a + d] * o[d];
      ((a += i), (l[c] = r === n.length - 1 || h > 0 ? h : h * 0.1));
    }
    ((a += s), (o = l));
  }
  return o[0] * Aw;
}
var { A: yc, X: bf, Z: u6, L: ms } = ve;
function kf(e, t, n) {
  let o = t.f[n],
    a = t.f[1 - n],
    r = a.x >= o.x ? 1 : -1,
    i = { x: 0, y: 0, cx: 0, cy: 0, b: 0 },
    s = (l) => ((o.pb & l) === l ? 0 : l);
  if (o.st === "ledge" && e.ledge) {
    let l = o.x > 0 ? 1 : -1,
      u = Math.abs(o.px) < 0.2 && Math.abs(o.py) < 0.2,
      c = e.ledge;
    return {
      ...i,
      ...(c === "attack"
        ? { b: s(yc) }
        : c === "roll"
          ? { b: s(ms) }
          : c === "leap"
            ? { b: s(bf) }
            : c === "climb"
              ? { x: u ? -0.5 * l : 0 }
              : { x: u ? 0.6 * l : 0 }),
    };
  }
  if (Jn.has(o.st) && e.floor) {
    let l = e.floor;
    return o.st === "down"
      ? i
      : {
          ...i,
          ...(l === "attack"
            ? { b: s(yc) }
            : l === "stand"
              ? { y: 1 }
              : { x: l === "in" ? r : -r }),
        };
  }
  if (
    (o.tumble || o.st === "tumble") &&
    e.landing &&
    o.y < 20 &&
    o.vy + o.ky < 0 &&
    o.hitlag <= 0
  ) {
    let l = e.landing;
    return l === "miss"
      ? i
      : { ...i, b: o.tech < 12 ? ms : s(ms), x: l === "in" ? r : l === "out" ? -r : 0 };
  }
  if (o.st === "guard" && e.shield) {
    let l = e.shield;
    return {
      ...i,
      b: ms,
      ...(l === "grab"
        ? { b: ms | s(yc) }
        : l === "jump"
          ? { b: s(bf) }
          : l === "spot"
            ? { y: o.py > -0.3 ? -1 : 0 }
            : { x: Math.abs(o.px) < 0.3 ? (l === "in" ? r : -r) : 0 }),
    };
  }
  return null;
}
var wc = {
  ledge: {
    climb: "climb straight up from the ledge",
    attack: "attack from the ledge",
    roll: "roll up from the ledge",
    leap: "jump up from the ledge",
    drop: "let go of the ledge",
  },
  landing: {
    stay: "land on your feet and stay",
    in: "roll in when you land",
    out: "roll away when you land",
  },
  floor: {
    stand: "stand straight up",
    attack: "attack from the floor",
    in: "roll in from the floor",
    out: "roll away from the floor",
  },
  shield: {
    grab: "grab out of your shield",
    jump: "jump out of your shield",
    in: "roll in from your shield",
    out: "roll away from your shield",
    spot: "dodge on the spot from your shield",
  },
};
function xf(e) {
  let t = Object.keys(wc)
    .filter((n) => e?.[n] && wc[n][e[n]])
    .map((n) => wc[n][e[n]]);
  return t.length
    ? `It remembers you! You like to ${t.length > 1 ? `${t[0]} and ${t[1]}` : t[0]}. `
    : "";
}
var Ke = ve.A,
  Oe = ve.B,
  tt = ve.X,
  Bn = ve.Z,
  ze = ve.L,
  Rt = () => ({ x: 0, y: 0, cx: 0, cy: 0, b: 0 }),
  Vo = (e) => (e > 0 ? 1 : e < 0 ? -1 : 0),
  nl = [
    null,
    {
      eyes: 30,
      guess: 0,
      b: 0.1,
      rolls: 0,
      feet: 0.2,
      delay: 18,
      every: 24,
      knows: 1,
      slop: 10,
      fumble: 0.4,
      tech: 0,
      shield: 0,
      di: 0,
      recover: 1,
      verify: !1,
      edge: !1,
      grab: !1,
      punish: !1,
      lcancel: !1,
      dodgeGrab: !1,
      combo: !1,
      ff: 0,
      shoot: 0.05,
      jumpIn: 0.15,
    },
    {
      eyes: 27,
      guess: 0.12,
      b: 0.2,
      rolls: 0.1,
      feet: 0.4,
      delay: 16,
      every: 20,
      knows: 1,
      slop: 8,
      fumble: 0.34,
      tech: 0,
      shield: 0,
      di: 0,
      recover: 1,
      verify: !1,
      edge: !1,
      grab: !1,
      punish: !1,
      lcancel: !1,
      dodgeGrab: !1,
      combo: !1,
      ff: 0,
      shoot: 0.1,
      jumpIn: 0.2,
    },
    {
      eyes: 24,
      guess: 0.25,
      b: 0.35,
      rolls: 0.2,
      feet: 0.6,
      delay: 14,
      every: 16,
      knows: 1,
      slop: 6,
      fumble: 0.28,
      tech: 0,
      shield: 0,
      di: 0.3,
      recover: 2,
      verify: !1,
      edge: !1,
      grab: !0,
      punish: !1,
      lcancel: !1,
      dodgeGrab: !1,
      combo: !1,
      ff: 0,
      shoot: 0.15,
      jumpIn: 0.25,
    },
    {
      eyes: 22,
      guess: 0.35,
      b: 0.5,
      rolls: 0.3,
      feet: 0.7,
      delay: 12,
      every: 12,
      knows: 2,
      slop: 4,
      fumble: 0.22,
      tech: 0.3,
      shield: 0.5,
      di: 0.5,
      recover: 2,
      verify: !1,
      edge: !1,
      grab: !0,
      punish: !1,
      lcancel: !1,
      dodgeGrab: !1,
      combo: !1,
      ff: 0,
      shoot: 0.2,
      jumpIn: 0.3,
    },
    {
      eyes: 20,
      guess: 0.45,
      b: 0.55,
      rolls: 0.35,
      feet: 0.8,
      delay: 10,
      every: 10,
      knows: 2,
      slop: 3,
      fumble: 0.15,
      tech: 0.4,
      shield: 0.7,
      di: 0.7,
      recover: 3,
      verify: !0,
      edge: !1,
      grab: !0,
      punish: !1,
      lcancel: !1,
      dodgeGrab: !1,
      combo: !1,
      ff: 0.5,
      shoot: 0.2,
      jumpIn: 0.35,
    },
    {
      eyes: 18,
      guess: 0.5,
      b: 0.55,
      rolls: 0.35,
      feet: 0.9,
      delay: 8,
      every: 8,
      knows: 2,
      slop: 2,
      fumble: 0.1,
      tech: 0.5,
      shield: 0.85,
      di: 0.85,
      recover: 3,
      verify: !0,
      edge: !0,
      grab: !0,
      punish: !1,
      lcancel: !1,
      dodgeGrab: !1,
      combo: !1,
      ff: 0.7,
      shoot: 0.2,
      jumpIn: 0.4,
    },
    {
      eyes: 16,
      guess: 0.6,
      b: 0.35,
      rolls: 0.35,
      feet: 1,
      delay: 6,
      every: 6,
      knows: 3,
      slop: 1,
      fumble: 0.06,
      tech: 0.55,
      shield: 0.95,
      di: 0.95,
      recover: 3,
      verify: !0,
      edge: !0,
      grab: !0,
      punish: !0,
      likes: { air: 2, shield: 4 },
      lcancel: !0,
      dodgeGrab: !1,
      combo: !1,
      ff: 0.9,
      shoot: 0.2,
      jumpIn: 0.4,
      plan: { every: 14, look: 26, miss: 0.45, noise: 9 },
    },
    {
      eyes: 14,
      guess: 0.7,
      b: 0.25,
      rolls: 0.32,
      feet: 1,
      delay: 4,
      every: 4,
      knows: 3,
      slop: 0,
      fumble: 0.03,
      tech: 0.62,
      shield: 1,
      di: 1,
      recover: 3,
      verify: !0,
      edge: !0,
      grab: !0,
      punish: !0,
      likes: { air: 2, shield: 4 },
      lcancel: !0,
      dodgeGrab: !0,
      combo: !1,
      ff: 1,
      shoot: 0.2,
      jumpIn: 0.45,
      plan: { every: 9, look: 32, miss: 0.25, noise: 5 },
    },
    {
      eyes: 12,
      guess: 0.7,
      b: 0.2,
      rolls: 0.3,
      feet: 1,
      delay: 2,
      every: 2,
      knows: 3,
      slop: 0,
      fumble: 0,
      tech: 0.7,
      shield: 1,
      di: 1,
      recover: 3,
      verify: !0,
      edge: !0,
      grab: !0,
      punish: !0,
      likes: { air: 2, shield: 4 },
      lcancel: !0,
      dodgeGrab: !0,
      combo: !0,
      ff: 1,
      shoot: 0.2,
      jumpIn: 0.5,
      plan: { every: 5, look: 44, miss: 0, noise: 0 },
    },
  ];
function jt(e, t, n, o) {
  let a =
    Math.imul(e | 0, 2654435761) ^
    Math.imul((t | 0) + 1, 2246822519) ^
    Math.imul((n | 0) + 7, 3266489917) ^
    Math.imul((o | 0) + 13, 668265263);
  return (
    (a = Math.imul(a ^ (a >>> 15), 739982445)),
    (a = Math.imul(a ^ (a >>> 12), 695872825)),
    (a ^= a >>> 15),
    (a >>> 0) / 4294967296
  );
}
var Mw = {
    jab1: () => ({ b: Ke }),
    ftilt: (e) => ({ x: 0.5 * e, b: Ke }),
    utilt: () => ({ y: 0.5, b: Ke }),
    dtilt: () => ({ y: -0.5, b: Ke }),
    fsmash: (e) => ({ cx: e }),
    usmash: () => ({ cy: 1 }),
    dsmash: () => ({ cy: -1 }),
    dashattack: (e) => ({ x: e, b: Ke }),
    nair: () => ({ b: Ke }),
    fair: (e) => ({ cx: e }),
    bair: (e) => ({ cx: -e }),
    uair: () => ({ cy: 1 }),
    dair: () => ({ cy: -1 }),
  },
  Ew = new Set(["ftilt", "fsmash", "dashattack"]),
  xc = new Set(["jump", "airjump", "fall", "tumble"]),
  Jo = new Set(["wait", "walk", "teeter", "crouch", "rise", "squat", "turn"]),
  vf = new Map();
function Ma(e) {
  let t = vf.get(e);
  if (t) return t;
  let n = ce[e],
    o = hd(0, 1, e, 0),
    a = [],
    r = {};
  for (let [g, w] of Object.entries(n.MOVES)) {
    if (!w.hits || !w.hits.length || w.frames > 1e8) continue;
    let S = { ...o, st: g, t: 1, air: !!w.air, airT: 20 },
      m = [],
      T = 0;
    for (let A = 1; A <= Math.min(w.frames, 100); A++) {
      ((S.t = A), w.step && A <= w.step.length && (T += w.step[A - 1]));
      let j = ba(S);
      if (!j.length) continue;
      let M = { t: A, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, dmg: 0, kb: 0 };
      for (let E of j)
        ((M.x0 = Math.min(M.x0, E.x - E.r + T)),
          (M.x1 = Math.max(M.x1, E.x + E.r + T)),
          (M.y0 = Math.min(M.y0, E.y - E.r)),
          (M.y1 = Math.max(M.y1, E.y + E.r)),
          (M.dmg = Math.max(M.dmg, E.dmg)),
          (M.kb = Math.max(M.kb, pd(100, E.dmg, 100, E.bk, E.ks, E.fkv))));
      m.push(M);
    }
    if (!m.length) continue;
    let x = 0,
      k = 0,
      b = -1e9;
    for (let A of m)
      ((x = Math.max(x, A.dmg)),
        (k = Math.max(k, A.kb)),
        (b = Math.max(b, g === "bair" ? -A.x0 : A.x1)));
    let v = {
      name: g,
      air: !!w.air,
      from: m[0].t,
      to: m[m.length - 1].t,
      free: Math.min(w.free, w.frames + 1),
      frames: m,
      dmg: x,
      kb: k,
      reach: b,
      start: Mw[g] || null,
      quick: g === "dashattack",
    };
    ((r[g] = v), v.start && a.push(v));
  }
  let i = (g) =>
      g
        ? {
            from: Math.min(...g.map((w) => w[0])),
            to: Math.max(...g.map((w) => w[1])),
            reach: Math.max(...g.map((w) => w[2] + w[4])),
          }
        : null,
    s = a.filter((g) => !g.air && !g.quick),
    l = 20,
    u = -1e9;
  for (let g of s) {
    let w = g.dmg - g.from * 0.25;
    w > u && ((u = w), (l = g.reach));
  }
  let c = Zt([e, "dummy"], 3, null),
    h = c.f[0];
  (Object.assign(h, { x: 150, y: -20, air: !0, airT: 20, st: "fall", jumps: 0 }), (c.f[1].x = -80));
  let d = h.y,
    f = h.x;
  for (
    let g = 0;
    g < 90 &&
    h.out === 0 &&
    (rt(c, [
      { x: -0.6, y: g === 0 ? 0.6 : 0, cx: 0, cy: 0, b: g === 0 ? Oe : 0 },
      { x: 0, y: 0, cx: 0, cy: 0, b: 0 },
    ]),
    (d = Math.max(d, h.y)),
    (f = Math.min(f, h.x)),
    !(h.y < -20 && g > 24));
    g++
  );
  let p = Wi(o);
  return (
    (t = {
      moves: a,
      byName: r,
      grab: i(n.GRABS.grab),
      dashgrab: i(n.GRABS.dashgrab),
      pref: Math.max(10, l - 3),
      upRise: d + 20,
      upDrift: 150 - f,
      jumpRise: (p.airJump * p.airJump) / (2 * p.gravity),
    }),
    vf.set(e, t),
    t
  );
}
function Aa(e) {
  return {
    ...e,
    f: e.f.map((t) => ({ ...t, stale: t.stale.slice(), now: t.now.slice() })),
    items: e.items.map((t) => ({ ...t })),
    events: [],
    stocks: e.stocks ? e.stocks.slice() : e.stocks,
  };
}
function vc(e, t = e.x, n = e.y) {
  let o = Be[e.map],
    a = Math.abs(t) <= o.half && n >= -0.01 ? 0 : -1 / 0;
  for (let r of o.plats) t >= r.l && t <= r.r && n >= r.y - 0.01 && r.y > a && (a = r.y);
  return a;
}
var Ta = (e, t, n, o) => t >= n && e <= o;
function fo(e, t) {
  let n = zn(e)[e.st],
    o = t.byName[e.st];
  return e.st === "land" || e.st === "guardstun" || e.st === "rebound"
    ? Math.max(0, e.lag - e.t)
    : n
      ? n.frames > 1e8
        ? 10
        : o && e.t <= o.to
          ? e.charging
            ? 20
            : o.from - e.t - 1 > 6
              ? o.from - e.t - 1
              : -2
          : Math.max(0, Math.min(n.free, n.frames + 1) - e.t)
      : Jn.has(e.st) || e.st === "dazed"
        ? 20
        : Z0.has(e.st)
          ? e.safe > 0
            ? -3
            : Math.max(0, sd[e.st].frames - e.t)
          : ji[e.st]
            ? e.safe > 0
              ? -3
              : Math.max(0, ji[e.st].path.length - e.t)
            : e.st === "rollf" || e.st === "rollb"
              ? e.t > U0.safe[1]
                ? U0.frames - e.t
                : -3
              : e.st === "spot"
                ? e.t > K0.safe[1]
                  ? K0.frames - e.t
                  : -3
                : e.st === "airdodge"
                  ? e.t > 29
                    ? 49 - e.t
                    : -3
                  : e.st === "helpless"
                    ? 30
                    : e.st === "hurt"
                      ? Math.max(0, e.stun - e.t)
                      : e.safe > 0
                        ? -3
                        : -1;
}
function Tc(e, t, n, o, a, r) {
  let i = a.eyes ? 0 : a.delay,
    s = rc(n),
    l = 4,
    u = s.x - s.r - l,
    c = s.x + s.r + l,
    h = s.y0 - s.r - l,
    d = s.top + l;
  if (a.knows >= 2 && o.t >= i) {
    for (let f of ba(o))
      if (Ta(f.x - f.r, f.x + f.r, u, c) && Ta(f.y - f.r, f.y + f.r, h, d)) return 0;
  }
  for (let f of e.items) {
    if (
      f.who === t ||
      f.by === t ||
      !(f.st === "fly" || f.st === "back") ||
      f.age < (a.eyes || a.delay) / 2
    )
      continue;
    let p = f.x - s.x;
    if (Math.abs(p) < 20 && p * f.vx <= 0 && Ta(f.y - 3, f.y + 3, h, d)) return 1;
  }
  if (a.knows >= 3 && o.t >= i) {
    let f = r.byName[o.st];
    if (f && !o.charging) {
      let p = o.air ? o.vx + o.kx : o.gx;
      for (let g of f.frames) {
        let w = g.t - o.t;
        if (w < 0 || w > 12) continue;
        let S = o.x + p * w,
          m = o.face > 0 ? S + g.x0 : S - g.x1,
          T = o.face > 0 ? S + g.x1 : S - g.x0;
        if (Ta(m, T, u, c) && Ta(o.y + g.y0, o.y + g.y1, h, d)) return w;
      }
    }
  }
  return -1;
}
function Af(e, t, n, o, a, r, i = a) {
  let s = rc(n),
    l = s.y0 - n.y - s.r - i,
    u = s.top - n.y + i,
    c = Wi(n).gravity,
    h = Wi(t).gravity,
    d = n.air ? n.vx + n.kx : n.gx,
    f = n.air ? n.vy + n.ky : 0,
    p = t.air ? t.vx : 0,
    g = t.air ? t.vy + t.ky : 0,
    w = n.air ? vc(n) : n.y,
    S = t.air ? vc(t) : t.y;
  for (let m of e.frames) {
    let T = m.t;
    if (T > r) break;
    let x = n.air ? Math.max(w, n.y + f * T - 0.5 * c * T * T) : n.y,
      k = t.air ? Math.max(S, t.y + g * T - 0.5 * h * T * T) : t.y,
      b = (n.x + d * T - (t.x + p * T)) * o,
      v = x - k;
    if (Ta(m.x0, m.x1, b - s.r - a, b + s.r + a) && Ta(m.y0, m.y1, v + l, v + u)) return T;
  }
  return 0;
}
function Qi(e, t, n, o, a = "hit") {
  let r = Aa(e),
    i = 1 - t;
  for (let s = 0; s < o; s++) {
    let l = r.f[i],
      u = { x: l.px, y: l.py, cx: 0, cy: 0, b: l.pb & (ve.L | ve.R) },
      c = { ...Rt(), ...n(s) };
    rt(r, t === 0 ? [c, u] : [u, c]);
    for (let h of r.events) {
      if (
        (h.who === i && (h.type === "hit" || h.type === "grab" || h.type === "counter")) ||
        (h.who === t && (h.type === "blocked" || h.type === "powershield" || h.type === "clank"))
      )
        return !1;
      if (h.who === t && h.type === a && !h.self) return !0;
    }
    if (r.over) return !1;
  }
  return !1;
}
function $w(e, t, n) {
  let o = Aa(e);
  for (let a = 0; a < 3; a++) {
    let r = { ...Rt(), ...(a ? {} : n) };
    if ((rt(o, t === 0 ? [r, Rt()] : [Rt(), r]), o.f[t].st === "land")) return !0;
  }
  return !1;
}
function Ow(e, t, n, o) {
  let a = n >= 0 ? 0.15 : 0.15 + 0.5 * (o / 9);
  return e.dmg + (t.pct >= 70 ? e.kb * 0.25 : 0) - e.from * a - (e.free - e.to) * 0.08;
}
var Lw = 0.75,
  mr = { frames: 3, keep: 0.5, hold: 44, more: 4 },
  Iw = new Set(["eyes", "delay", "every", "knows", "recover", "look"]);
function Dw(e) {
  let t = nl[Math.floor(e)],
    n = nl[Math.ceil(e)],
    o = e - Math.floor(e),
    a = o < 0.5 ? t : n,
    r = (s, l, u) => {
      let c = { ...u };
      for (let h in c)
        if (typeof c[h] == "number" && typeof s[h] == "number" && typeof l[h] == "number") {
          let d = s[h] + (l[h] - s[h]) * o;
          c[h] = Iw.has(h) ? Math.round(d) : d;
        }
      return c;
    },
    i = r(t, n, a);
  return (a.plan && (i.plan = t.plan && n.plan ? r(t.plan, n.plan, a.plan) : { ...a.plan }), i);
}
function mn(e, t = 1) {
  let n = e && typeof e == "object" ? e : null,
    o = Math.max(1, Math.min(9, Number(n ? (n.skill ?? n.level) : e) || 1)),
    a = Math.round(o),
    r = n?.style || {},
    i = n ? Dw(o) : nl[a];
  if (n) {
    t = n.seed ?? t;
    for (let c of ["shoot", "jumpIn", "shield"])
      r[c] !== void 0 && (i[c] = Math.min(1, i[c] * r[c]));
    for (let c of ["space", "care", "near", "likes", "trust", "moves"])
      r[c] !== void 0 && (i[c] = r[c]);
    if (
      (n.brain && (i.brain = n.brain),
      n.habits && (i.habits = n.habits),
      r.plans && !i.plan && (i.plan = { every: 18, look: 24, miss: 0.6, noise: 14 }),
      n.noise !== void 0 && i.plan && (i.plan.noise = n.noise),
      n.tune)
    ) {
      let { plan: c, ...h } = n.tune;
      (Object.assign(i, h), c && (i.plan = { ...i.plan, ...c }));
    }
  }
  let s = Rw(i.eyes),
    l = (c, h) => {
      let d = c.f[h],
        f = c.f[1 - h];
      if (
        !i.plan ||
        !i.guess ||
        d.air ||
        d.out ||
        f.out ||
        d.on >= 0 ||
        d.shield < 15 ||
        !(
          Jo.has(d.st) ||
          d.st === "run" ||
          d.st === "runbrake" ||
          d.st === "dash" ||
          d.st === "guard"
        ) ||
        jt(c.frame - f.t, t | 0, a, 41) >= i.guess
      )
        return null;
      let p = Tc(c, h, d, f, Nw, Ma(f.ch));
      return p < 0 || (d.st !== "guard" && p <= mr.frames) ? null : { ...Rt(), b: ze };
    },
    u = (c, h) => {
      es(c.map, c.frame, c.quirk);
      let d = s(c, h),
        f = l(c, h) || gr(d, h, Ww(i, c.f[h].ch), a, t | 0);
      return (s.saw(c, f), es(c.map, c.frame, c.quirk), f);
    };
  return ((u.saw = s.saw), u);
}
function Rw(e) {
  let t = [],
    n = (a) => {
      let r = t.length ? t[t.length - 1].s.frame : -1;
      r !== a.frame &&
        (r !== a.frame - 1 && (t = []),
        t.push({ s: Aa(a), inp: null }),
        t.length > e + 1 && t.shift());
    },
    o = (a, r) => {
      let i = 1 - r,
        s = a.f[i],
        l = a.f[r];
      if (
        !e ||
        (n(a),
        t.length <= e ||
          s.out ||
          l.out ||
          s.st === "hurt" ||
          s.st === "held" ||
          s.st === "revive" ||
          l.st === "hold" ||
          l.st === "held" ||
          co.has(s.st))
      )
        return a;
      let u = Aa(t[0].s),
        c = u.f[i];
      if (c.out) return a;
      let h = { ...Rt(), x: c.px, y: c.py, b: c.pb & ve.L };
      for (let f = 0; f < e; f++) {
        u.events = [];
        let p = t[f].inp || Rt();
        if ((rt(u, r === 0 ? [p, h] : [h, p]), u.over || u.f[i].out)) return a;
      }
      let d = Aa(a);
      return ((d.f[i] = { ...u.f[i], pct: s.pct, shield: s.shield }), (d.events = a.events), d);
    };
  return (
    (o.saw = (a, r) => {
      e && (n(a), (t[t.length - 1].inp = r));
    }),
    o
  );
}
var Nw = { knows: 3, eyes: 1, delay: 0 },
  Qn = {
    ...nl[6],
    eyes: 0,
    guess: 0,
    b: 0,
    feet: 0,
    fumble: 0,
    every: 4,
    delay: 6,
    knows: 3,
    verify: !1,
    punish: !1,
    lcancel: !0,
  },
  Mf = new Set([
    ...Jo,
    "dash",
    "run",
    "runbrake",
    "guard",
    "jumpsquat",
    "jump",
    "airjump",
    "fall",
    "tumble",
  ]),
  ut = (e) => (t) => (t === 0 ? e : null),
  Zn = (e, t, n) => {
    let o = !1;
    return (a, r) =>
      a === 0
        ? { b: tt, x: e }
        : o
          ? a < 40 && r.air
            ? { x: e }
            : null
          : r.air
            ? ((o = !0), t)
            : { b: n ? tt : 0, x: e };
  },
  bc = (e, t, n) => {
    let o = 0,
      a = !1;
    return (r, i) =>
      r === 0
        ? { b: tt, x: e }
        : i.air
          ? (o++,
            a ? (r < 48 ? { x: e, y: i.vy < 0 ? -1 : 0 } : null) : o < n ? { x: e } : ((a = !0), t))
          : a || r > 40
            ? null
            : { x: e };
  },
  Sf = (e) => (t) => (t === 0 ? { b: tt } : t === 1 ? e : null),
  kc = (e, t, n) => (o) => (o < n ? { x: e } : o === n ? t : null);
function Bw(e, t, n) {
  let o = -t,
    a = [null],
    r = [{ b: Oe }, { b: Oe, x: t }, { b: Oe, y: -1 }, { b: Oe, y: 1, x: 0.3 * t }];
  if (e.st === "jumpsquat")
    return [
      null,
      ut({ b: Bn }),
      ut({ cy: 1 }),
      (s, l) => (l.air ? null : { b: tt, x: t }),
      (s, l) => (l.air ? null : { x: t }),
      (s, l) => (l.air ? null : { x: o }),
      (s, l) => (l.air ? { b: ze, x: t * 0.9, y: -0.4 } : { x: t }),
    ];
  if (e.st === "guard")
    return [
      null,
      (s) => (s < 12 ? { b: ze } : null),
      ut({ b: Ke | ze }),
      ut({ b: tt }),
      ut({ b: ze, x: o }),
      ut({ b: ze, x: t }),
      ut({ b: ze, y: -1 }),
      Zn(0, { cy: 1 }, !1),
    ];
  if (e.air) {
    (a.push(
      ut({ b: Ke }),
      ut({ cx: 1 }),
      ut({ cx: -1 }),
      ut({ cy: 1 }),
      ut({ cy: -1 }),
      (s) => (s < 14 ? { x: o } : null),
      (s) => (s < 14 ? { x: t } : null),
      ut({ y: -1 }),
      ut({ b: ze, x: o * 0.8, y: -0.6 }),
    ),
      e.jumps > 0 && a.push(ut({ b: tt, x: t }), ut({ b: tt, x: o })));
    for (let s of r) a.push(ut(s));
    return a;
  }
  e.st === "dash" || e.st === "run" || e.st === "runbrake"
    ? a.push(
        ut({ b: Ke, x: e.face }),
        ut({ b: Bn, x: e.face }),
        Sf({ b: Bn }),
        Sf({ cy: 1 }),
        (s) => (s < 10 ? { x: o } : null),
        (s) => (s < 10 ? { b: ze } : null),
      )
    : a.push(
        ut({ b: Ke }),
        ut({ b: Ke, x: 0.5 * t }),
        ut({ b: Ke, y: 0.5 }),
        ut({ b: Ke, y: -0.5 }),
        ut({ cx: t }),
        ut({ cy: 1 }),
        ut({ cy: -1 }),
        ut({ b: Bn }),
        (s) => (s < 10 ? { x: t } : null),
        (s) => (s < 12 ? { x: o } : null),
        (s) => (s < 10 ? { b: ze } : null),
      );
  let i = e.face === t ? { cx: t } : { cx: -e.face };
  (a.push(
    Zn(t * 0.8, i, !1),
    Zn(t * 0.8, { b: Ke }, !1),
    Zn(o * 0.8, i, !1),
    Zn(t * 0.5, { cy: 1 }, !0),
    Zn(t, { cy: -1 }, !1),
    Zn(t, { b: ze, x: t * 0.9, y: -0.4 }, !1),
    Zn(o, { b: ze, x: o * 0.9, y: -0.4 }, !1),
  ),
    a.push(
      bc(t * 0.7, i, 13),
      bc(t * 0.7, { b: Ke }, 13),
      bc(t * 0.5, { cy: -1 }, 9),
      kc(t, { b: Ke, x: t }, 5),
      kc(t, { b: Bn, x: t }, 7),
      (s) => (s < 7 ? null : s === 7 ? { cx: t } : null),
    ));
  for (let s of r) a.push(ut(s));
  return (
    a.push(
      Zn(t * 0.5, { b: Oe, x: t }, !1),
      Zn(o * 0.8, { b: Oe, x: t }, !1),
      Zn(o * 0.6, { b: Oe }, !1),
      kc(o, { x: t }, 8),
    ),
    a
  );
}
var jw = {
    middle: 0.05,
    off: 8,
    far: 0.25,
    low: 0.5,
    helpless: 40,
    nojump: 8,
    down: 8,
    worn: 0.12,
    late: 0.25,
    open: 0.25,
  },
  qw = 14,
  Ef = (e) => e.type === "hit" && !e.self && (!e.armor || e.plate);
function Pw(e, t, n = 0.05, o = jw) {
  let a = e.f[t],
    r = e.f[1 - t],
    i = Be[e.map],
    s = 0,
    l = (u) => {
      if (u.out > 0) return 0;
      let c = Math.abs(u.x) - i.half,
        h = -o.middle * Math.abs(u.x);
      return (
        c > 0 &&
          ((h -= o.off + o.far * c),
          u.y < -10 && (h -= o.low * (-10 - u.y)),
          u.st === "helpless" || u.st === "airdodge"
            ? (h -= o.helpless)
            : u.jumps === 0 && (h -= o.nojump)),
        (Jn.has(u.st) || u.st === "dazed") && (h -= o.down),
        u.plate && (h += o.plate ?? qw),
        h - (60 - Math.min(60, u.shield)) * o.worn
      );
    };
  if (((s += l(a) - l(r)), a.out === 0 && r.out === 0)) {
    s -= n * Math.abs(a.x - r.x);
    let u = fo(a, Ma(a.ch)),
      c = fo(r, Ma(r.ch));
    ((s -= o.late * Math.max(0, Math.min(30, u))), (s += o.open * Math.max(0, Math.min(30, c))));
  }
  return s;
}
var Fw = (e, t, n) => yf(e, t, [fo(e.f[t], Ma(e.f[t].ch)), fo(e.f[1 - t], Ma(e.f[1 - t].ch))], n),
  el = {
    thorn: {
      near: 0.02,
      moves: {
        nair: 6,
        boomer: 9,
        bombpull: 9,
        bow: 3,
        dair: -14,
        usmash: -10,
        ftilt: -6,
        uair: -6,
        spin: -9,
        dsmash: -5,
        jab1: 6,
        fair: 4,
        bair: 4,
        airspin: -2,
      },
    },
    gloop: { moves: { swallow: -4 } },
  };
Gt((e, t) => {
  t.way && (el[e] = t.way);
});
var Ww = (e, t) =>
  !el[t] || e === Qn || e.moves ? e : { ...e, moves: el[t].moves, near: e.near ?? el[t].near };
function Gw(e, t, n, o) {
  let a = t.f[n],
    r = t.f[1 - n].x >= a.x ? 1 : -1;
  return e === 4 || a.out || a.st === "hurt" || a.tumble || a.hitlag > 0
    ? null
    : e === 1
      ? !a.air && o < 24
        ? { ...Rt(), b: ze }
        : null
      : e === 2
        ? o === 0
          ? { ...Rt(), ...(a.air ? { cx: r } : { b: Ke, x: 0.5 * r }) }
          : o < 8
            ? Rt()
            : null
        : e === 3
          ? o < 16
            ? { ...Rt(), x: -r }
            : null
          : e === 5
            ? a.air
              ? o < 12
                ? { ...Rt(), b: Ke, x: r }
                : null
              : o < 2
                ? { ...Rt(), b: tt, x: r }
                : o < 6
                  ? { ...Rt(), x: r }
                  : null
            : null;
}
function Hw(e, t, n, o, a) {
  let r = e.f[t],
    i = e.f[1 - t],
    s = i.x >= r.x ? 1 : -1,
    l = Bw(r, s),
    u = n.plan;
  if (e.scrap && r.ch === "crank" && !r.plate && !r.air && Jo.has(r.st) && !tc(e, t)) {
    let g = e.items.find(
        (S) =>
          S.type === "junk" &&
          S.who === t &&
          S.st === "lie" &&
          S.lie < as.lie - 60 &&
          Math.abs(S.y - as.r - r.y) < 1 &&
          Math.abs(S.x - r.x) < 40,
      ),
      w = !1;
    g &&
      l.push((S, m) =>
        w || m.air || S > 36
          ? null
          : Math.abs(g.x - m.x) > 10
            ? { x: 0.75 * Vo(g.x - m.x) }
            : ((w = !0), { b: Oe, y: -1 }),
      );
  }
  let c =
      !r.air &&
      Math.abs(i.y - r.y) < 38 &&
      (Math.abs(i.x - r.x) < 24 || (Math.abs(i.x - r.x) < 46 && Ca(i, s))),
    h = null,
    d = -1e9,
    f = [],
    p = (g, w) => {
      let S = l[g],
        m = Aa(e),
        T = m.f[t].pct,
        x = m.f[1 - t].pct,
        k = 0,
        b = u.look,
        v = !0,
        A = null,
        j = null;
      m.events = [];
      for (let M = 0; M < b; M++) {
        let E = null;
        (S && v && ((E = S(M, m.f[t])), E ? (E = { ...Rt(), ...E }) : (v = !1)),
          (E ||= gr(m, t, Qn, 6, a)),
          M === 0 && (A = E));
        let D =
          (w && M >= 2 ? Gw(w, m, 1 - t, M - 2) : null) ||
          (n.habits && kf(n.habits, m, 1 - t)) ||
          gr(m, 1 - t, Qn, 6, a + 1 + (w === 4 ? 77 : 0));
        rt(m, t === 0 ? [E, D] : [D, E]);
        for (let R of m.events) {
          if (
            (Ef(R) &&
              ((k += (R.who === t ? (n.give ?? 1.1) : -(n.care ?? 1)) * R.dmg),
              R.kb > 80 && (b = Math.min(75, Math.max(b, M + 35)))),
            R.type === "grab" && m.f[R.who].kind === "gulp" && (k += R.who === t ? 9 : -9),
            (R.type === "zap" || R.type === "burn") && (k += (R.who === t ? -1 : 1) * R.dmg),
            R.type === "ko")
          ) {
            let I = R.who === t;
            ((k += I ? -90 : 90), (b = M));
          }
          if (R.type === "ultimate" && R.who === t) return [-1e6, A];
        }
        if (
          (n.moves &&
            j === null &&
            m.f[t].st !== r.st &&
            n.moves[m.f[t].st] !== void 0 &&
            (j = m.f[t].st),
          m.over)
        )
          break;
      }
      return (
        n.likes &&
          g &&
          A &&
          (k +=
            (A.b & Oe
              ? n.likes.special
              : A.b & Bn
                ? n.likes.grab
                : A.b & tt
                  ? n.likes.air
                  : A.b & ze
                    ? c
                      ? n.likes.shield
                      : r.air
                        ? 0
                        : -1
                    : 0) || 0),
        j && (k += n.moves[j]),
        n.brain && !m.over && (k += wf(n.brain, Fw(m, t)) * (n.trust ?? 1)),
        !m.over && $f(m.f[t]) && m.f[t].out === 0 && !Sc(m, t, null, a) && (k -= 90),
        (k +=
          Pw(m, t, n.near, n.counts) +
          (u.noise ? (jt(e.frame, a, o, 80 + g) - 0.5) * u.noise : 0) +
          (g === 0 ? 0.5 : 0)),
        [k, A]
      );
    };
  for (let g = 0; g < l.length; g++) {
    if (g && u.miss && jt(e.frame, a, o, 40 + g) < u.miss) continue;
    let [w, S] = p(g, 0);
    (f.push({ n: g, v: w, first: S }), w > d && ((d = w), (h = S)));
  }
  if (u.foes && f.length > 1) {
    (f.sort((g, w) => w.v - g.v || g.n - w.n), (d = -1e9));
    for (let g of f.slice(0, u.keep || 5)) {
      let w = g.v * (u.first ?? 1),
        S = u.first ?? 1,
        m = g.v;
      for (let x of u.foes) {
        let k = u.odds?.[x - 1] ?? 1;
        if (k < 0.05) continue;
        let [b] = p(g.n, x);
        ((w += k * b), (S += k), b < m && (m = b));
      }
      let T = (w / S) * (1 - (u.fear || 0)) + m * (u.fear || 0);
      T > d && ((d = T), (h = g.first));
    }
  }
  return h;
}
var Do = {
  gain: 14,
  hurry: 0.08,
  surprise: 0.6,
  least: 5,
  foes: [1, 2, 3],
  alert: 1,
  ko: 40,
  look: 260,
};
function Uw(e, t, n, o, a) {
  let r = e.f[t],
    i = e.f[1 - t],
    s = n.plan;
  if (
    e.still > 0 ||
    i.out ||
    i.st === "revive" ||
    r.pb & Oe ||
    !Mf.has(r.st) ||
    (s.miss && jt(Math.floor(e.frame / s.every), a, o, 72) < s.miss)
  )
    return !1;
  let l = Math.max(
      Do.least,
      (Do.gain - r.pct * Do.hurry) *
        (jt(Math.floor(e.frame / 120), a, o, 73) < 1 / 6 ? Do.surprise : 1),
    ),
    u = Do.foes[Math.max(0, o - 7)],
    c = Tf(e, t, !1, a, 1);
  if (c === null || c < l) return !1;
  let h = c + (s.noise ? (jt(e.frame, a, o, 74) - 0.5) * s.noise : 0);
  for (let d = 1; d <= u; d++) h += Tf(e, t, !0, a, 1 + d * 19);
  return h / (u + 1) >= l;
}
function Tf(e, t, n, o, a) {
  let r = Aa(e),
    i = { ...Qn, shield: Do.alert },
    s = new Set(Object.keys(tn[e.f[t].ch].moves)),
    l = tn[e.f[t].ch].items || {},
    u = 0,
    c = !1;
  for (let h = 0; h < Do.look; h++) {
    let d = h ? gr(r, t, Qn, 6, o) : { ...Rt(), b: Oe },
      f = r.still > 0 ? Rt() : gr(r, 1 - t, i, 6, o + a);
    ((r.events = []), rt(r, t === 0 ? [d, f] : [f, d]));
    for (let w of r.events)
      if (
        (w.type === "ultimate" && w.who === t && (c = !0),
        Ef(w) && (u += w.who === t ? w.dmg : -w.dmg),
        w.type === "ko")
      )
        return u + (w.who === t ? -Do.ko : Do.ko);
    if (!c) return null;
    if ((n || (r.ults = !1), r.over)) return u;
    let p = r.f[t],
      g = r.f[1 - t];
    if (
      !s.has(p.st) &&
      !r.items.some((w) => l[w.type] && w.who === t) &&
      g.st !== "hurt" &&
      g.st !== "tumble" &&
      !g.hitlag
    )
      return u;
  }
  return u;
}
function Sc(e, t, n, o, a = 150) {
  let r = e,
    i = r.f[t].out,
    s = !!n;
  for (let l = 0; l < a; l++) {
    let u = null;
    (s && ((u = n(l)), u ? (u = { ...Rt(), ...u }) : (s = !1)),
      (u ||= gr(r, t, Qn, 6, o)),
      (r.events = []),
      rt(r, t === 0 ? [u, Rt()] : [Rt(), u]));
    let c = r.f[t];
    if (c.out > i || r.over) return !1;
    if (c.st === "ledge" || (!c.air && Math.abs(c.x) <= Be[r.map].half)) return !0;
  }
  return !1;
}
var $f = (e) => e.air && !e.out && (Math.abs(e.x) > Be[e.map].half || e.y < -6);
function Kw(e, t, n) {
  let o = e.f[t],
    a = o.x >= 0 ? -1 : 1,
    r = (s) => (o.pb & s ? 1 : 0);
  if (Sc(cn(e), t, null, n)) return null;
  let i = [];
  for (let s of [0, 6, 12, 20, 30])
    i.push([s, { b: Bn, x: a }], [s, { b: Oe, x: 0.6 * a, y: 0.6 }]);
  o.jumps > 0 && i.push([0, { b: tt, x: a }], [10, { b: tt, x: a }]);
  for (let [s, l] of i) {
    let u = Math.max(s, r(l.b));
    if (Sc(cn(e), t, (c) => (c < u ? { x: a } : c === u ? l : null), n))
      return { ...Rt(), ...(u === 0 ? l : { x: a }) };
  }
  return null;
}
function gr(e, t, n, o, a) {
  let r = e.f[t],
    i = e.f[1 - t],
    s = Rt();
  if (r.out > 0 || e.over) return s;
  let l = Be[e.map],
    u = Ma(r.ch),
    c = Ma(i.ch),
    h = zn(r)[r.st],
    d = i.x >= r.x ? 1 : -1,
    f = Math.abs(i.x - r.x),
    p = i.y - r.y,
    g = r.x > 0 ? -1 : 1,
    w = (v) => jt(Math.floor(e.frame / n.every), a, o, v),
    S = (v) => jt(Math.floor((e.frame + 37 * t) / 70), a, o, v),
    m = (v) => jt(e.frame - r.t, a, o, v),
    T = e.frame % n.every === 0,
    x = w(1) < n.fumble;
  if (r.st === "revive") return (r.t > 30 + (9 - o) * 8 && (s.x = g), s);
  if (
    i.out > Zu.gone - 24 &&
    !r.air &&
    Jo.has(r.st) &&
    !h &&
    jt(Math.floor(e.frame / 90), a, o, 61) < 0.3
  )
    return (r.pb & ve.T || (s.b = ve.T), s);
  if (r.hitlag > 0) {
    if (r.launch && m(2) < n.di) {
      let v = r.launch;
      if (Math.abs(v.y) >= 0.75 || v.y < 0) s.x = g;
      else {
        let A = v.x >= 0 ? 1 : -1,
          j = -v.y * A,
          M = v.x * A,
          E = Math.sqrt(j * j + M * M) || 1;
        ((s.x = j / E), (s.y = M / E));
      }
    }
    return s;
  }
  if (tn[r.ch]?.steer && r.st === tn[r.ch].st) return tn[r.ch].steer(r, i, e, s);
  if (r.st === "held" || r.st === "dazed") {
    let v = o >= 7 ? 5 : o >= 4 ? 7 : 12;
    return ((s.x = Math.floor(e.frame / v) % 2 ? 1 : -1), (s.b = e.frame % v === 0 ? Ke : 0), s);
  }
  if (Jn.has(r.st)) {
    if (r.t < (o <= 3 ? 50 : o <= 6 ? 30 : 2)) return s;
    let v = f < 30 && Math.abs(p) < 20,
      A = m(3);
    return (v && A < 0.4 ? (s.b = Ke) : v || A < 0.3 ? (s.x = A < 0.65 ? -d : g) : (s.y = 1), s);
  }
  if (r.st === "swallow" || r.st === "inhale") {
    let v = (i.x - r.x) * r.face;
    return (
      (r.learned && r.st === "swallow" && r.t <= 8 && v > 13) ||
        (o >= 3 &&
          !r.belly &&
          v > 2 &&
          v < 34 &&
          Math.abs(p) < 14 &&
          !i.out &&
          !(i.st === "guard" && r.t > 24) &&
          (s.b = Oe)),
      s
    );
  }
  if (r.st === "grapple")
    return (r.t >= 3 + Math.floor(m(15) * 26) && !(r.pb & Ke) && (s.b = Ke), s);
  if (r.st === "hookjump") return ((s.x = g), s);
  if (
    Z0.has(r.st) ||
    (co.has(r.st) && r.st !== "ledge") ||
    [
      "rollf",
      "rollb",
      "spot",
      "land",
      "rebound",
      "shatter",
      "guardoff",
      "runturn",
      "guardstun",
      "pummel",
      "fthrow",
      "bthrow",
      "uthrow",
      "dthrow",
      "reel",
      "grapple",
      "walltech",
      "walljump",
      "rooftech",
      "hookjump",
      "blink",
    ].includes(r.st)
  )
    return s;
  if (r.st === "ledge") {
    if (
      r.t < (o <= 2 ? 40 : o <= 5 ? 16 : 6) ||
      Math.abs(r.px) >= Vn.walk ||
      Math.abs(r.py) >= Vn.walk
    )
      return s;
    let v = Vo(r.x) * l.half,
      A = !i.air && Math.abs(i.x - v) < 32,
      j = m(4);
    return o >= 8 && j > (A ? 0.55 : 0.45)
      ? ((s.y = -1), s)
      : (A && o >= 5
          ? j < 0.4
            ? (s.b = tt)
            : j < 0.7
              ? (s.b = ze)
              : (s.b = Ke)
          : j < 0.75 || o < 4
            ? (s.x = -Vo(r.x))
            : (s.b = tt),
        s);
  }
  if (r.st === "hold") {
    if (r.kind === "gulp") {
      if (r.t < (o <= 4 ? 34 : 20) || r.aim) return s;
      let A = Vo(r.x) || r.face,
        j = l.half - Math.abs(r.x);
      if (r.air && j < 3 && r.y < 12) {
        let M = r.y < -l.thick - 2 && j > 1;
        return r.y < -l.thick - 12 || M || r.grabT < 12 || o < 7
          ? (r.pb & Ke || (s.b = Ke), s)
          : ((s.x = j > -3 ? A : -A), r.y < -l.thick + 6 && (s.x = -A), s);
      }
      return o >= 7 &&
        r.learned &&
        !r.air &&
        i.pct > 60 &&
        j < 30 &&
        r.grabT > 70 + 6 * j &&
        m(14) < 0.6
        ? ((s.x = A), s)
        : !r.learned &&
            j > 0 &&
            (i.ch !== "gloop" || i.learned) &&
            i.ch !== "dummy" &&
            m(13) < (i.pct > 90 ? 0.35 : 0.8)
          ? (r.pb & Oe || (s.b = Oe), s)
          : r.face !== A
            ? ((s.x = A), s)
            : j < 16 || r.grabT < 50 || o <= 2
              ? (r.pb & Ke || (s.b = Ke), s)
              : ((s.x = A), s);
    }
    if (r.t <= 6 + (o <= 4 ? 14 : 0)) return s;
    let v;
    if (n.combo) v = i.pct < 55 ? "u" : r.face === (r.x >= 0 ? 1 : -1) ? "f" : "b";
    else {
      let A = m(12);
      v = A < 0.25 ? "f" : A < 0.5 ? "b" : A < 0.75 ? "u" : "d";
    }
    return (
      v === "u" ? (s.y = 1) : v === "d" ? (s.y = -1) : (s.x = v === "f" ? r.face : -r.face), s
    );
  }
  if (e.ults && jt(Math.floor(e.frame / 90), a, o, 71) < Math.max(0.25, n.shield * Lw)) {
    let v = e.quirk && n.knows >= 2 && r.on >= 0 ? os(e) : null,
      A = pf(r, i, e, t, n.eyes || n.delay, v && z0(e, v, r) ? -v.t : 1 / 0);
    if (A) return { ...s, ...A };
  }
  if (o >= 8 && r.air && r.grabWait > 0 && r.safe > 0 && (r.st === "fall" || r.st === "airjump")) {
    let v = -Vo(r.x);
    if (r.st === "fall") {
      if (r.jumps > 0) return ((s.b = r.pb & tt ? 0 : tt), (s.x = v), s);
    } else if (r.t < 24) {
      let A = 0.94 * v,
        j = -0.35;
      return (
        !(r.pb & ze) && $w(e, t, { b: ze, x: A, y: j })
          ? ((s.b = ze), (s.x = A), (s.y = j))
          : (s.x = v),
        s
      );
    }
  }
  if (
    n.plan &&
    (r.st !== "tumble" || r.t >= n.delay) &&
    $f(r) &&
    (xc.has(r.st) || (h && h.air && r.t >= Math.min(h.free, h.frames + 1))) &&
    e.frame % 3 === 0
  ) {
    let v = Kw(e, t, a);
    if (v) return v;
  }
  if (
    n.plan &&
    e.ults &&
    ga(e, r) &&
    e.frame % 5 === 2 &&
    Math.abs(r.x) < l.half &&
    Uw(e, t, n, o, a)
  )
    return ((s.b = Oe), s);
  if (
    n.guess &&
    !r.air &&
    r.on < 0 &&
    (Jo.has(r.st) || r.st === "run" || r.st === "runbrake") &&
    r.shield > 25 &&
    Ca(i, d) &&
    f < 58 &&
    Math.abs(p) < 38 &&
    (i.air || fo(i, c) < 0) &&
    jt(Math.floor((e.frame + 11 * t) / 26), a, o, 31) < n.guess * mr.more
  )
    return ((s.b = ze), s);
  let k = i.out > 0 || i.st === "revive";
  if (
    e.scrap &&
    r.ch === "crank" &&
    n.b &&
    !r.plate &&
    !r.air &&
    Jo.has(r.st) &&
    (k || f > 62 || (Jn.has(i.st) && f > 24) || (i.air && i.tumble && f > 40))
  ) {
    if (cd(e, t)) {
      if (!(r.pb & Oe) && w(47) < n.b * 1.6) return ((s.b = Oe), (s.y = -1), s);
    } else if (jt(Math.floor((e.frame + 29 * t) / 60), a, o, 48) < n.b * 1.6) {
      let v = e.items.find(
        (A) =>
          A.type === "junk" &&
          A.who === t &&
          A.st === "lie" &&
          A.lie < as.lie - 60 &&
          Math.abs(A.y - as.r - r.y) < 1 &&
          Math.abs(A.x - r.x) < (k || f > 85 ? 42 : 24),
      );
      if (v && !tc(e, t)) return ((s.x = 0.8 * Vo(v.x - r.x)), s);
      if (
        !v &&
        !(e.ults && ga(e, r)) &&
        (i.out > 0 || (k && i.t < 20)) &&
        !(r.pb & Oe) &&
        !e.items.some((A) => A.type === "junk" && A.who === t) &&
        Math.abs(r.x + 30 * r.face) < l.half - 6
      )
        return r.face !== g && Math.abs(r.x) > 12 ? ((s.x = 0.5 * g), s) : ((s.b = Oe), s);
    }
  }
  let b =
    n.feet &&
    !r.air &&
    r.on < 0 &&
    i.pct < 200 &&
    f > u.pref * 0.8 &&
    fo(i, c) < 4 &&
    r.st !== "guard" &&
    r.st !== "jumpsquat" &&
    jt(Math.floor((e.frame + 23 * t) / 38), a, o, 36) < 0.8 * n.feet;
  if (
    n.plan &&
    !b &&
    !(n.guess && r.st === "guard" && r.t < mr.hold && Ca(i, d) && f < 54 && r.shield > 25) &&
    Mf.has(r.st) &&
    !(r.air && (Math.abs(r.x) > l.half + 30 || r.y < -6)) &&
    f < 90 &&
    (e.frame % n.plan.every === 0 || (r.st === "jumpsquat" && r.t === 1))
  )
    return Hw(e, t, n, o, a);
  if (r.st === "jumpsquat")
    return (
      (p > 10 || Math.abs(r.x) > l.half || m(5) < 0.3) && (s.b = tt), (s.x = f > 8 ? d : 0), s
    );
  if (
    r.ch === "kira" &&
    r.st === "daggerthrow" &&
    r.rush >= 0 &&
    i.mark > 0 &&
    i.st !== "guard" &&
    (fo(i, c) >= 1 || (f > 16 && f <= 60))
  )
    return ((s.b = Oe), s);
  if (r.st === "wellhold" && n.b && r.t >= ya.at) {
    let v = r.t - ya.at - r.well - 1 >= ya.hold,
      A = f < 46 && Ca(i, d);
    return ((s.b = v ? (f < 40 && !A ? 0 : ze) : A || f < 26 ? ze : Oe), s);
  }
  if (r.st === "wellhold" && n.b) return ((s.b = Oe), s);
  if (r.st === "plant" && n.b) {
    let v = Math.max(0, -r.heat - 1),
      A = r.t + 1,
      j = f < 21 && p > -6 && p < 30 && i.st !== "guard";
    return ((s.b = A < id(v) ? Oe : j ? 0 : ld(v, A) >= tl || (f < 46 && Ca(i, d)) ? ze : Oe), s);
  }
  return h && h.frames > 1e8
    ? ((s.b = r.t < 20 ? Oe : 0), s)
    : r.air
      ? Yw(e, t, r, i, s, n, o, l, u, c, h, d, f, p, g, w, m, S, T, x)
      : _w(e, t, r, i, s, n, o, l, u, c, h, d, f, p, g, w, m, S, T, x, a);
}
function Yw(e, t, n, o, a, r, i, s, l, u, c, h, d, f, p, g, w, S, m, T) {
  let x = n.vy + n.ky,
    k = n.x >= 0 ? 1 : -1,
    b = Math.abs(n.x) - s.half,
    v = b <= 0 && n.y < -6,
    A = b > 0 || v,
    j = xc.has(n.st) || (c && c.air && n.t >= Math.min(c.free, c.frames + 1)),
    M = vc(n),
    E = n.y + n.low - M,
    D = x < 0 && E >= 0 && Number.isFinite(E) ? E / -x : 99,
    R = n.pressed >= X0.locked && n.tech >= X0.tech && !(n.pb & ze);
  if ((n.tumble || n.st === "tumble") && w(7) < r.tech) {
    let te = A && n.y < 0 && n.y > -s.thick && b < 7 && (n.vx + n.kx) * k < 0;
    if (
      (R && ((D <= 12 && D >= 0) || te) && (a.b = ze),
      !A && ((a.x = d < 26 ? -h * 0.75 : 0), D <= 12))
    )
      return a;
  }
  if (n.st === "hurt" && n.meteor && n.t > Xu.meteorFrom && n.jumps > 0 && i >= 7)
    return ((a.b = tt), a);
  if (A) {
    a.x = -k;
    let te = n.st !== "tumble" || n.t >= Math.ceil(r.delay / 2);
    if (!j || n.st === "helpless" || !te) return a;
    let V = n.y <= -10.4 && n.y >= -24.5 && b <= 10 && x < 0 && n.face * n.x < 0;
    if (((v || n.y < (s.rim ? s.rim[1][1] - Qu : -s.thick)) && b < 4 && (a.x = k), v))
      return (
        n.jumps > 0 && n.y < -45 && !(n.pb & tt)
          ? (a.b = tt)
          : n.jumps === 0 &&
            n.y < -60 &&
            !(n.pb & Oe) &&
            ((a.b = Oe), (a.x = k * 0.6), (a.y = 0.6)),
        a
      );
    if (V) return a;
    let re = r.recover,
      ne = !1,
      Q = !1;
    if (re === 1) ((ne = n.y < -25), (Q = n.jumps === 0 && n.y < -50));
    else if (re === 2) ((ne = n.y < -12 || (n.y < 5 && b > 20)), (Q = n.jumps === 0 && n.y < -25));
    else {
      ne = n.y < -8 || (n.y < 8 && b > 15) || (x < -1.5 && n.y < 10);
      let Te = b < l.upDrift + 8 && n.y + l.upRise > -12;
      Q =
        n.jumps === 0 &&
        x < 0 &&
        ((n.y < -12 && (b < 40 || Te)) || n.y < -35 || (n.y < 0 && b < 12 && n.face * n.x > 0));
    }
    if (re >= 2 && x < 0 && (ne || Q) && S(16) < 0.5 && bd(e, t)) {
      if (n.ch === "thorn" && !(n.pb & (Bn | Ke))) return ((a.b = Bn), (a.x = 0), a);
      if (n.ch === "vesper" && !(n.pb & Oe)) return ((a.b = Oe), (a.x = -k), a);
    }
    return ne && n.jumps > 0 && !(n.pb & tt)
      ? ((a.b = tt), a)
      : (Q && !(n.pb & Oe) && ((a.b = Oe), (a.x = -k * 0.6), (a.y = 0.6)), a);
  }
  let I = Tc(e, t, n, o, r, u);
  if (
    I >= 0 &&
    I <= 8 &&
    i >= 7 &&
    j &&
    n.st !== "tumble" &&
    E > 6 &&
    E < 40 &&
    g(13) < r.shield &&
    !(n.pb & ze)
  ) {
    let te = Math.abs(n.x - h * 24) > s.half ? -k : -h;
    return ((a.b = ze), (a.x = te * 0.7), (a.y = -0.7), a);
  }
  if ((m || (r.feet && e.frame % 6 === 0)) && !T && j) {
    let te = fo(o, u),
      V = [];
    if (te !== -3)
      for (let ne of l.moves) {
        if (!ne.air) continue;
        let Q = Af(ne, n, o, n.face, r.slop, Math.min(ne.to, 24));
        Q &&
          V.push({
            sm: ne,
            t: Q,
            v: ne.dmg + (o.pct >= 70 ? ne.kb * 0.2 : 0) - ne.from * 0.3 + (r.moves?.[ne.name] || 0),
          });
      }
    V.sort((ne, Q) => Q.v - ne.v);
    let re = i < 8 && V.length > 1 && g(14) < 0.3 ? 1 : 0;
    for (let ne = 0; ne < Math.min(V.length, r.verify ? 2 : 1); ne++) {
      let Q = V[(ne + re) % V.length],
        Te = Q.sm.start(n.face);
      if ("cx" in Te || "cy" in Te) {
        if (n.pcx !== 0 || n.pcy !== 0) break;
      } else if (n.pb & Ke) break;
      let Ce = Q.sm.name === "nair" ? { x: 0, y: 0 } : { x: d > 6 ? h * 0.6 : 0 };
      if (!(r.verify && !Qi(e, t, (Z) => (Z === 0 ? { ...Ce, ...Te } : Ce), Math.min(28, Q.t + 5))))
        return (Object.assign(a, Ce, Te), a);
    }
  }
  r.lcancel && c && c.air && n.t < c.free && D <= 4 && D >= 1 && !(n.pb & ze) && (a.b = ze);
  let q = c && c.air && n.t > (l.byName[n.st] ? l.byName[n.st].to : 0),
    H = M > 0;
  x < 0 &&
    E > 10 &&
    (xc.has(n.st) || q) &&
    n.st !== "tumble" &&
    n.py > Vn.fastFall &&
    g(15) < r.ff &&
    !(o.air && f < -12) &&
    (!H || o.y <= M + 1) &&
    (a.y = -1);
  let ie = I >= 0 ? -h : d > 10 ? h : 0;
  return (
    Math.abs(n.x + ie * 12) > s.half - 4 && (ie = p * (Math.abs(n.x) > s.half - 8 ? 1 : 0)),
    (a.b === 0 || a.b === ze) && (a.x = ie),
    a
  );
}
var tl = ec.max - ec.min - 1,
  Ca = (e, t) => (e.air ? e.vx + e.kx : e.gx) * t < -0.4;
function _w(e, t, n, o, a, r, i, s, l, u, c, h, d, f, p, g, w, S, m, T, x) {
  let k = r.slop && r !== Qn ? S(21) : 1,
    b = r.slop * k,
    v = r.slop && r !== Qn ? 0.5 + 0.5 * k : 1,
    A = c ? Math.min(c.free, c.frames + 1) : 0,
    j = c
      ? n.t >= A
        ? "idle"
        : null
      : Jo.has(n.st)
        ? "idle"
        : (n.st === "dash" && n.t > 3) || n.st === "run" || n.st === "runbrake"
          ? "quick"
          : n.st === "guard"
            ? "guard"
            : n.st === "dash"
              ? "early"
              : null,
    M = Tc(e, t, n, o, r, u),
    E = fo(o, u),
    D = (te) => te && !o.air && Math.abs(f) < 5 && d >= 3 && d <= te.reach + 1 && n.face === h;
  if (j === "guard")
    return (M >= 0 && M <= 10) ||
      n.t <= zu.minHold ||
      (r.guess && n.t < mr.hold && d < 54 && n.shield > 25 && (o.air || E < 0) && Ca(o, h))
      ? ((a.b = ze), a)
      : r.punish &&
          E >= 0 &&
          D(l.grab) &&
          !(n.pb & Ke) &&
          Qi(e, t, (te) => (te === 0 ? { b: Ke } : {}), l.grab.to + 1, "grab")
        ? ((a.b = Ke), a)
        : n.shield < 18 && n.sx >= Vn.fallWindow
          ? ((a.x = -h), (a.b = ze), a)
          : r.rolls && d < 26 && E < 4 && n.sx >= Vn.fallWindow && w(9) < r.rolls
            ? ((a.x = (w(10) < 0.55 ? 1 : -1) * h), (a.b = ze), a)
            : (i >= 7 && d < 24 && E >= 4 && !(n.pb & tt) && (a.b = tt), a);
  if (i >= 3 && c && zn(n).rapid) {
    let te = (o.st === "hurt" || o.hitlag > 0) && !o.air && d < 18;
    if (n.st === "rapid") return ((te || n.rush < 1) && (a.b = Ke), a);
    if (
      n.st === "jab2" &&
      n.landed > 0 &&
      te &&
      o.pct < 70 &&
      jt(e.frame - n.t - n.hitlag, x, i, 61) < 0.6
    )
      return ((a.b = Ke), a);
  }
  if (j === null) return a;
  let R = o.st === "grab" ? u.grab : o.st === "dashgrab" ? u.dashgrab : null;
  if (r.dodgeGrab && R && o.t <= R.to && d < R.reach + 6 && !o.air && !(n.pb & tt))
    return ((a.b = tt), (a.x = h), a);
  if (
    M >= 0 &&
    M <= 10 &&
    r.knows >= 2 &&
    (r.eyes
      ? jt(e.frame - o.t, x, i, 6) < r.shield * 0.75 &&
        (M > mr.frames || jt(e.frame - o.t, x, i, 8) < mr.keep)
      : g(6) < r.shield) &&
    j !== "early"
  )
    return ((a.b = ze), a);
  if (
    i >= 2 &&
    (n.st === "jab1" || n.st === "jab2") &&
    n.landed > 0 &&
    c.next &&
    n.t >= c.next[1] &&
    !(n.pb & Ke)
  )
    return ((a.b = Ke), a);
  let I = e.ults && ga(e, n);
  if (
    I &&
    !r.plan &&
    r.b &&
    !T &&
    E !== -3 &&
    j === "idle" &&
    !(n.pb & Oe) &&
    !o.out &&
    o.st !== "revive" &&
    n.face === h &&
    tn[n.ch].wants(n, o, e, d, f)
  ) {
    let te =
      E >= 8 ||
      o.hitlag > 0 ||
      o.st === "hurt" ||
      o.st === "tumble" ||
      o.st === "helpless" ||
      o.st === "land";
    if (g(45) < (i <= 3 ? 0.15 : te ? 0.7 : 0.03 + n.pct * 5e-4)) return ((a.b = Oe), a);
  }
  if (m && !T && E !== -3 && j !== "early") {
    if (
      r.grab &&
      (o.st === "guard" ||
        o.st === "guardstun" ||
        ((r.combo || r.guess) && g(7) < 0.15 && Jo.has(o.st)))
    ) {
      let Q = j === "quick" ? l.dashgrab : l.grab;
      if (
        D(Q) &&
        !(n.pb & Bn) &&
        (!r.verify ||
          Qi(
            e,
            t,
            (Te) =>
              Te === 0
                ? { b: Bn, x: j === "quick" ? n.face : 0 }
                : { x: j === "quick" ? n.face : 0 },
            Q.to + 1,
            "grab",
          ))
      )
        return n.ch === "gloop" &&
          j === "idle" &&
          !n.learned &&
          !n.belly &&
          !(e.ults && ga(e, n)) &&
          !(n.pb & Oe) &&
          g(42) < 0.65
          ? ((a.b = Oe), a)
          : ((a.b = Bn), j === "quick" && (a.x = n.face), a);
    }
    if (
      n.ch === "drakkar" &&
      n.heat >= tl / 2 &&
      r.b &&
      j === "idle" &&
      d < 21 &&
      f > -6 &&
      f < 28 &&
      o.st !== "guard" &&
      !(n.pb & Oe) &&
      g(44) < r.b * (E >= 12 ? 1.5 : 0.4)
    )
      return ((a.b = Oe), (a.y = -1), a);
    if (
      n.hungry > 0 &&
      r.b &&
      j === "idle" &&
      Math.abs(f) < 10 &&
      n.face === h &&
      !o.air &&
      o.st !== "guard" &&
      !(n.pb & Oe) &&
      g(46) < r.b * (E >= 14 ? 1.5 : 0.5)
    ) {
      if (d < 13) return ((a.b = Oe), (a.y = -1), a);
      if (d > 13 && d < 27) return ((a.b = Oe), (a.x = h), a);
      if (d > 32 && d < 58 && !I && !e.items.some((Q) => Q.who === t && Q.st !== "gone"))
        return ((a.b = Oe), a);
    }
    let te = o.st === "guard" || o.st === "guardstun",
      V = [],
      re = r.slop && r !== Qn && o.on >= 0 && f > 14 && S(22) < 0.5;
    if (!re && !(te && r.grab))
      for (let Q of l.moves) {
        if (Q.air || (j === "quick") !== Q.quick) continue;
        let Te = Ew.has(Q.name) ? (Q.quick ? n.face : h) : n.face,
          Ce = Af(
            Q,
            n,
            o,
            Te,
            b,
            E >= 0 ? Math.min(Q.to, E + 3) : Q.to,
            r !== Qn && o.on >= 0 && n.on < 0 ? b * 0.2 : b,
          );
        Ce && V.push({ sm: Q, t: Ce, face: Te, v: Ow(Q, o, E, i) + (r.moves?.[Q.name] || 0) });
      }
    V.sort((Q, Te) => Te.v - Q.v);
    let ne = i < 8 && V.length > 1 && g(8) < 0.35 ? 1 : 0;
    for (let Q = 0; Q < Math.min(V.length, r.verify ? 2 : 1); Q++) {
      let Te = V[(Q + ne) % V.length],
        Ce = Te.sm.start(Te.face);
      if ("cx" in Ce || "cy" in Ce) {
        if (n.pcx !== 0 || n.pcy !== 0) break;
      } else if (n.pb & Ke) break;
      let Z = Te.sm.quick ? { x: n.face } : {};
      if (!(r.verify && !Qi(e, t, (ae) => (ae === 0 ? Ce : Z), Math.min(30, Te.t + 5))))
        return (Object.assign(a, Ce), a);
    }
    if (!I) {
      if (
        n.ch === "kira" &&
        o.mark > 14 &&
        r.b &&
        j === "idle" &&
        d > 16 &&
        Math.abs(o.x) < s.half &&
        o.y > -1 &&
        o.st !== "guard" &&
        !(n.pb & Oe) &&
        !e.items.some((Q) => Q.by === t && Q.type === "dagger" && Q.st !== "gone") &&
        (E >= 12 || g(43) < r.b * 0.08)
      )
        return ((a.b = Oe), a);
      if (
        n.ch === "drakkar" &&
        n.heat < tl &&
        r.b &&
        j === "idle" &&
        d > 50 &&
        !Ca(o, h) &&
        !(n.pb & Oe) &&
        g(47) < r.b * 0.4
      )
        return ((a.b = Oe), (a.y = -1), a);
      if (
        j === "idle" &&
        d > 55 &&
        g(9) < r.shoot &&
        !(n.pb & Oe) &&
        n.well < ya.hold &&
        !e.items.some((Q) => (Q.who === t || Q.by === t) && Q.st !== "gone")
      )
        return ((a.b = Oe), a);
    }
    if (
      (!I &&
        n.ch === "nova" &&
        n.well >= ya.hold &&
        r.b &&
        j === "idle" &&
        d > 12 &&
        d < 40 &&
        n.face === h &&
        g(44) < r.b * 1.5 &&
        !(n.pb & Oe) &&
        !e.items.some((Q) => Q.type === "well" && Q.who === t)) ||
      (!I &&
        n.ch === "gloop" &&
        r.b &&
        j === "idle" &&
        !n.belly &&
        d > 9 &&
        d < 27 &&
        Math.abs(f) < 12 &&
        o.st !== "guard" &&
        n.face === h &&
        g(40) < r.b * 1.5 &&
        !(n.pb & Oe)) ||
      (!I &&
        n.learned &&
        r.b &&
        j === "idle" &&
        !n.belly &&
        d > 18 &&
        d < 62 &&
        Math.abs(f) < 12 &&
        n.face === h &&
        g(41) < Math.max(0.3, r.b) &&
        !(n.pb & Oe))
    )
      return ((a.b = Oe), a);
    if (
      r.b &&
      j === "idle" &&
      d > 16 &&
      d < 70 &&
      E < 6 &&
      Math.abs(o.x) < s.half &&
      g(37) < r.b &&
      !(n.pb & Oe)
    ) {
      let Q = g(38);
      return (
        (a.b = Oe),
        Q < 0.45 || (Q <= 0.8 && ((n.ch === "gloop" && !n.belly) || (n.well >= ya.hold && d >= 40)))
          ? (a.x = h)
          : Q > 0.8
            ? n.heat >= tl
              ? (a.x = h)
              : (a.y = -1)
            : I && (a.x = h),
        a
      );
    }
    if (j !== "early" && !(n.pb & tt)) {
      if (f > 14 && d < 28 && g(10) < Math.max(r.jumpIn, i >= 3 ? 0.4 : re ? 0.3 : 0))
        return ((a.b = tt), (a.x = d > 6 ? h : 0), a);
      if (
        r.jumpIn &&
        d < 40 &&
        d > 14 &&
        Math.abs(f) < 10 &&
        g(11) < r.jumpIn * (r.feet ? 1.1 : 0.4)
      )
        return ((a.b = tt), (a.x = h), a);
    }
  }
  let q = e.quirk && r.knows >= 2 ? os(e) : null;
  if (q && n.on >= 0 && j === "idle" && z0(e, q, n))
    return ((n.st === "squat" ? n.dropping : n.py > -Vn.walk) && (a.y = -1), a);
  if (
    n.on >= 0 &&
    f < -8 &&
    d < 34 &&
    j === "idle" &&
    (n.st === "squat" ? n.dropping : n.py > -Vn.walk)
  )
    return ((a.y = -1), a);
  let H;
  r.edge && o.air && Math.abs(o.x) > s.half + 2 && n.on < 0
    ? (H = Vo(o.x) * (s.half - 10))
    : r.edge && co.has(o.st)
      ? (H = Vo(o.x) * (s.half - 26))
      : !o.air && Math.abs(f) < 6
        ? (H = o.x - h * (l.pref * (r.space ?? 1) * v + b * 0.5))
        : (H = o.x - h * Math.min(l.pref, 12));
  let ie = q ? rd(q, n, H, d < 30) : H;
  if (ie !== H) return (Cf(a, n, o, i, r, h, ie, j), a);
  if (
    r.feet &&
    j !== null &&
    n.on < 0 &&
    !co.has(o.st) &&
    Math.abs(o.x) < s.half &&
    d < l.pref + 75
  ) {
    let te = Math.floor((e.frame + 23 * t) / 19),
      V = jt(te, x, i, 33);
    jt(Math.floor(te / 4), x, i, 34) < r.feet &&
      (H = o.x - h * (l.pref + (V < 0.4 ? 0 : V < 0.75 ? 26 : 44)));
  }
  if (
    r.plan &&
    n.on < 0 &&
    fo(o, u) < 4 &&
    (j === "idle" || j === "quick" || j === "early") &&
    !co.has(o.st) &&
    d < l.pref + 52 &&
    Math.abs(n.x) < s.half - 22 &&
    jt(Math.floor((e.frame + 23 * t) / 38), x, i, 39) < r.feet
  ) {
    let te = 8 + Math.floor(5 * jt(Math.floor((e.frame + 23 * t) / 38), x, i, 35)),
      V = (Math.floor((e.frame + 7 * t) / te) & 1) === (d > l.pref + 26 ? 0 : 1) ? h : -h;
    return n.st === "run" ? ((a.x = 0), a) : (n.st === "walk" || (a.x = V), a);
  }
  if (n.on >= 0 && j === "idle" && r !== Qn) {
    let te = ac(n);
    if ((H > te.r + 2 ? te.r - n.x : H < te.l - 2 ? n.x - te.l : 1e9) < 9)
      return ((n.st === "squat" ? n.dropping : n.py > -Vn.walk) && (a.y = -1), a);
  }
  return (Cf(a, n, o, i, r, h, H, j), a);
}
function Cf(e, t, n, o, a, r, i, s) {
  let l = ac(t),
    u = Math.max(l.l + 5, Math.min(l.r - 5, i)),
    c = u - t.x,
    h = Math.abs(c),
    d = c > 0 ? 1 : -1;
  if (s === "quick" || s === "early") {
    if (h > 12 || s === "early") {
      e.x = d;
      return;
    }
    if ((o >= 5 || a.feet) && !(t.pb & tt) && Math.abs(n.y - t.y) < 24) {
      ((e.b = tt), (e.x = r));
      return;
    }
    e.x = 0;
    return;
  }
  if (h < 3) {
    t.face !== r && (t.st === "wait" || t.st === "walk" || t.st === "teeter") && (e.x = r * 0.5);
    return;
  }
  if (h > 34 - 22 * (a.feet || 0) && (o >= 2 || a.feet)) {
    if (t.st === "walk" || (Math.abs(t.px) >= Vn.walk && t.sx >= Vn.dashWindow)) {
      e.x = 0;
      return;
    }
    e.x = d;
    return;
  }
  e.x = d * 0.5;
}
var gs = {
  round: 1001,
  w: [
    0.1227, -0.1924, 0.0926, 0.1342, -0.1101, 5e-4, -0.2634, 0.1141, 0.066, 0.0706, -0.1335, 0.0962,
    -0.0126, -0.0257, 0.0151, 0.0766, 0, 0.0454, 0.1199, 0.054, 0.2479, 0.3889, 0.1194, -0.1564,
    -0.124, -0.2075, 0.1038, 0.0408, 0.1103, -0.0808, -0.1597, 0.0178, 0.0848, 0.0754, 0.0539,
    -0.1198, 0, 0.1103, 0.0312, -0.0156, -0.0507, -0.1171, 0.0194, 0.1181, -0.0277, 0, 0.0926,
    0.0513, 0.0038, 0.0282, -0.1933, 0.0748, -0.1389, 0.0623, 0.0635, -0.0687, -0.126, 0.1596,
    -0.0527, -0.0643, -0.0898, 0.0596, 0.1136, -0.0035, -0.1506, 0.2293, -0.0217, -0.1671, -0.0649,
    0.0302, 0.0916, -0.0024, -0.095, -0.001, -0.0531, -0.0435, -0.0099, 0.0296, 0, -0.1928, -0.0932,
    0.0318, 0.1173, -1.2413, -0.167, 0.2938, 0.0363, -0.0315, 0.0202, 0.0132, -0.2329, 0.0443,
    0.0277, 0.1384, 0.0165, -0.0077, -0.08, 0.0624, 0, -0.1135, 0.0692, 0.0756, -0.0505, -0.0656,
    -0.0678, -0.1684, 0.0676, 0, 0.0808, 0.0832, 0.0117, 0.0653, -0.0175, -0.1371, 0.1145, 0.0343,
    -0.0315, 0.003, -0.0675, 0.0728, 0.0201, -0.0472, 0.0305, -0.1224, -0.0114, 0.0058, -0.1159,
    -0.0134, 0.0164, -0.0565, -0.0146, 0.0052, -0.1051, 0.1889, -0.1326, 0.1114, -0.0908, 0.106,
    0.1281, 0.2797, 0, -0.0675, 0.1535, -0.3689, -0.1563, -0.2913, 0.088, 0.0996, -0.0724, -0.0042,
    -0.0718, 0.0137, -0.0186, 0.1137, -9e-4, -0.1323, 0.0482, 0.0206, -0.1871, 0.078, 0, 0.0627,
    0.0679, 0.1989, 0.2583, -0.0492, -0.1354, 0.1532, -0.1749, 0, 0.0335, -0.1767, -0.1429, -0.0295,
    0.0335, -0.1162, 0.2452, -0.0833, -0.0793, -0.1291, 0.1314, -0.1302, 0.189, 0.0252, -0.3186,
    0.0995, -0.2098, -0.3464, 0.037, 0.1116, -0.1345, 0.1984, -0.1209, 0.0812, 0.0514, 0.1182,
    0.0094, 0.1253, 0.1117, -0.0406, 0.0198, 0.251, 0, 0.0097, -0.0297, 0.0772, 0.0464, -0.0796,
    0.0743, -0.2565, -0.0951, -0.0562, -0.1413, -0.1234, 0.2447, 0.0076, -0.0284, 0.035, 0.0288,
    -0.0431, -0.0249, 0.2036, 0, -0.0779, 0.0257, -0.0452, 0.1058, -0.1189, 0.0528, -0.0484,
    -0.0241, 0, -0.1545, -0.1101, -1e-4, 0.0299, 0.0589, -0.0985, -0.0463, 0.1442, -0.0519, 0.0229,
    -0.1945, -0.0758, 0.0262, -0.0609, -0.0914, 0.0588, 0.1182, -1.0025, -0.4172, 0.2529, -7e-4,
    0.0144, -0.0595, 0.0772, -0.135, -0.0109, -0.0351, 0.0903, -0.0694, -0.027, -0.1504, -0.0427, 0,
    -0.0419, 0.015, -0.0365, 0.1435, -0.189, 0.0052, -8e-4, -0.0984, -0.2345, -0.0155, 0.0725,
    -0.0124, -0.0715, -0.0062, 0.0191, -0.0609, -0.0644, -0.0121, -0.0196, 0, 0.2089, -0.0043,
    -0.0412, -0.0256, 0.064, -0.0169, -0.1048, -0.0316, 0, -0.1106, -0.0105, -0.0858, -0.1107,
    0.0171, -0.1214, 0.0168, -0.0653, 0.0059, 0.071, -0.0526, -0.0324, 0.038, -0.1202, 0.0046,
    0.0229, 0.0468, -0.196, 0.0205, 0.1567, -0.0402, -0.0638, 0.1449, -0.0764, -0.0257, 0.0862,
    -0.1021, 0.0239, -0.0949, -0.0036, -0.0429, -0.1606, 0, -0.2258, 0.0918, 0.0801, 0.1096,
    -0.2811, 0.0239, -0.1387, -0.0283, 0.0545, -0.0699, -0.0547, -0.2037, -0.0587, 0.0661, -0.0271,
    -0.0968, 0.0544, -0.0776, 0.2053, 0, 0.0267, -0.0144, 0.1119, 0.0893, -0.0298, 0.2386, -0.0163,
    0.0553, 0, -0.0646, 0.0798, 0.147, 0.0777, 0.1165, -0.0275, 0.0057, -0.1972, 0.037, 0.1171,
    0.1399, 0.0044, 0.1158, 0.1379, -0.0752, 0.1001, 0.0133, -0.1355, -0.1321, 0.105, -0.0044,
    -0.0119, -0.0012, -0.0048, -0.048, -0.0255, -0.4958, -0.048, 0.0181, 0.0504, 0.0241, -0.0023, 0,
    -0.0051, -0.0041, -0.0177, 0.1383, 0.3785, 0.4096, -0.2203, 0.4914, 0.8402, 0.1359, -0.5414,
    -0.0218, 0.0705, -0.3666, 0.3399, -0.2528, -0.083, -0.0456, -0.1136, 0, 0.0837, 0.0024, 0.0268,
    0.054, 0.0357, 0, -0.3972, -0.2043, 0, 0.0034, -0.0731, -0.1348, -0.1027, -0.1353, -0.0959,
    -0.1748, -0.1717, -0.2883, -0.0343, -0.1618, -0.075, -0.2204, -0.1804, -0.3307, -0.0463,
    -0.1247, -0.0026, 0.3293, -0.0983, -0.2569, 0.4505, 0.024, -0.1769, 0.0256, 0.1142, -0.1856,
    0.1582, 0.0052, -0.0847, 0.0169, 0.167, 0, 0.0989, -0.0307, 0.02, -0.1137, -0.0398, 0.1322,
    0.1876, 0.1804, 0.251, 0.0398, 0.0235, -0.1401, -0.0867, -0.074, 0.2104, -0.0595, 0.0193,
    -0.0042, 0.0549, 0, 0.0197, 0.0246, 0.0018, 0.2137, 0.1144, 0.0672, -0.2499, -0.1349, 0, -0.09,
    -0.0097, -0.1183, -0.1025, -0.2226, -0.024, -0.2427, -0.0011, 0.0504, -0.0542, -0.1276, -0.0719,
    -0.2956, -0.0248, -0.0813, 0.1212, 0.1205, -0.1151, 0.0224, -0.1021, -0.0189, -0.0738, -0.0953,
    0.0421, 0.1211, -0.0631, -0.0349, -0.1491, 0.0524, -0.0137, 0.01, 0.0166, 0, 0.1547, 0.0486,
    0.0281, 0.0152, 0.2938, -0.0981, -0.3612, 0.0127, -0.2062, -0.0164, -0.066, 0.0153, 0.0698,
    -0.0134, 0.1777, -0.1247, 0.0498, 0.0012, 0.1373, 0, -0.1985, 0.1372, -0.2909, -0.0862, 0.0289,
    -0.0085, 0.1643, 0.0109, 0, 0.1308, 0.0601, 0.0614, -0.1101, 0.1444, 0.0013, -0.0532, -0.0894,
    0.0044, -0.0167, 0.0096, -0.0563, 0.17, 0.2107, 0.1689, -0.0134, 0.1357, 0.2199, -0.2993,
    -0.2567, 0.0445, 0.3119, -0.0514, -0.137, -0.0095, 0.0335, -0.075, -0.1299, -0.0824, -0.1119,
    -0.1029, -0.1002, 0, -0.2828, 0.001, -0.4269, 0.115, -0.2109, -0.1363, 0.2048, -0.2751, -0.0678,
    0.0651, 0.1345, -0.0107, 0.1068, 0.0528, -0.0177, 0.0868, 0.1211, -0.0848, -0.038, 0, -0.4274,
    -0.0721, 0.2156, -0.1289, 0.1356, 0.0913, 0.1221, 0.0133, 0, 0.027, 0.0542, -0.0584, 0.0414,
    0.1395, -0.1368, 0.136, -0.0763, 0.0908, 0.0078, -0.0223, -0.0033, 0.1349, -0.0668, 0.0444,
    0.0454, -0.0735, -0.7402, 0.0225, -0.4651, -0.13, 0.0984, -0.0146, -0.0332, 0.1321, -0.1232,
    0.1834, -0.0761, -0.0788, -0.0776, 0.1333, 0.1132, 0, 0.006, -0.1457, -0.0037, -0.2665, 0.2523,
    -0.0405, 0.1206, 0.0152, -0.0898, 0.0574, 0.0405, 0.0764, -0.1452, 0.0414, 0.0159, -0.0103,
    0.1356, -0.1323, -0.2226, 0, 0.1958, -0.0342, -0.0654, -0.3268, -0.0254, 0.0965, 0.0545, 0.0324,
    0, 0.0453, 0.111, -0.013, -0.0421, -0.0368, -0.1591, 0.1315, -0.1756, -0.018, 0.0312, -0.0672,
    -0.0251, -6e-4, 0.1928, -0.1405, -0.042, 0.0234, -0.2379, -0.0505, 0.0735, 0.1372, -0.2794,
    0.1423, 0.2203, 0.0387, 0.0146, 0.2131, -0.2434, 0.1305, -0.1404, -0.1071, 0.0092, 0, 0.0336,
    -0.014, 0.1735, -0.0595, 0.1507, -0.0681, -0.1358, -0.0362, -0.0403, -0.0625, 0.1387, -0.0639,
    -0.0038, -0.0807, 0.0875, 0.073, 0.113, 0.0975, -0.0075, 0, -0.089, 0.0097, -0.2335, -0.0265,
    0.0156, -0.0362, 0.162, 0.1404, 0, 0.1198, 0.0381, 0.0412, 0.0479, 0.0168, 0.1194, 0.0474,
    0.0574, -0.0198, 0.0468, 0.1184, -0.0493, 0.037, 0.2022, 0.0987, 0.1582, 0.4102, -0.8129,
    0.0423, -0.0498, -0.0817, 0.0107, -0.0253, 0.1326, -0.1922, -0.066, 0.1871, 0.0931, 0.0416,
    -0.2033, 0.0505, 0.1824, 0, -0.0563, -0.068, 0.0022, 0.273, 0.7048, -0.0557, -0.3906, 8e-4,
    -0.0336, -0.0911, -0.1008, -0.0961, -0.033, 0.1933, -0.0747, -0.0734, 0.1006, 0.1028, 0.117, 0,
    -0.1674, -0.1428, 0.1004, -0.0352, 0.001, -0.0226, 0.2554, 0.0779, 0, 0.1177, 0.036, 0.0279,
    0.0402, -0.05, 0.1218, 0.089, -0.0028, -0.0844, 0.0159, 0.1114, 0.0333, -0.0195, 0.1182,
    -0.1708, 0.0338, 0.0781, 0.0942, 0.0827, -0.0842, -0.164, -0.0923, 0.0298, 0.0638, 0.0332,
    -0.1656, 0.1294, 0.0886, 0.0773, 0.0919, 0.0333, 0.005, 0, -0.0027, 0.0933, -0.1796, 0.0094,
    -0.3546, -0.0673, 0.0374, -0.0639, -0.271, 0.003, 0.0497, 0.1254, 0.0325, 0.1806, -0.415,
    -0.082, -0.2656, -0.16, 0.2271, 0, 0.111, -0.0454, 0.1974, -0.0106, 0.1232, 0.0092, 0.0475,
    0.136, 0, -0.0716, 0.1957, 0.0615, 0.0631, -0.0254, 0.0911, 0.0331, 0.0146, 0.126, 0.0073,
    -0.0064, -0.008, -0.0126, 0.1366, 0.1735, 0.0877, -0.0315, -0.1485, -0.0395, 0.0193, 0.0743,
    0.0601, -0.0145, -0.0084, 0.0059, 0.0536, -0.1084, 0.0197, -0.0682, -0.0092, 0.0045, 0.0583, 0,
    -0.0476, -0.0655, -0.0068, 0.0321, -1.0313, -0.4681, 0.2374, -0.0199, 0.0455, 0.0084, 0.1117,
    -0.1451, -0.0075, 0.0418, 0.0988, -0.0408, -0.0255, -0.043, -0.0306, 0, -0.0955, 0.0213, 0.0635,
    -0.143, -0.0729, -0.0703, -0.2078, -0.0181, 0, -0.0543, 0.0824, -0.043, 0.0055, 0.0172, -0.0052,
    0.0131, -0.0021, 0.0012, 0.0482, -0.074, 0.032, 0.0066, -0.1551, -0.0409, -0.1062, -0.115,
    -0.1127, 0.1513, 0.1277, 0.0532, 0.3441, 0.1298, -0.0823, -0.1742, -0.0933, -0.2077, -0.017,
    -0.2047, 0.0167, 0.0104, 0.227, 0, 0.1019, -0.0471, 0.021, -0.1141, -0.128, 0.1887, 0.0136,
    -0.0829, 0.0748, 0.0614, -0.0912, 0.1514, 0.0637, -0.0186, -0.0177, 0.0864, 0.006, 0.0098,
    0.137, 0, -0.0053, -0.0732, 0.0766, 0.1508, -0.0133, -0.1899, 0.0074, -0.0762, 0, -0.1718,
    0.1279, -0.132, 0.1065, -0.2259, -0.1395, 0.0713, 0.1123, -0.0949, 0.0227, -0.008, -0.1568,
    0.0064, 0.1345, 0.0594, -0.0183, -0.0374, -1.2339, -0.4436, 0.2638, 0.097, 0.0226, -0.0216,
    0.049, -0.2932, -0.043, -0.0153, 0.056, -0.0117, -0.0613, -0.0385, -0.03, 0, -0.0808, 0.0184,
    0.0372, 0.0753, -0.1396, -0.1455, 0.115, 0.0646, -0.0366, 0.0861, -0.0122, 0.0156, 0.0506,
    0.0905, 0.1002, -0.0451, -0.027, 0.0434, 0.0038, 0, 0.0033, -0.0854, -0.0678, -0.175, 0.2009,
    -0.0155, -0.1225, -0.1468, 0, 0.0193, 0.097, -0.0054, 0.0434, -0.0393, -0.0861, 0.1042, -0.0807,
    -0.0808, 0.0654, -0.0469, -0.0274, -0.0611, -0.0833, -0.0479, -0.0669, 7e-4, -0.2147, -0.3494,
    0.2389, -0.0609, 0.0573, 0.0905, 0.0743, -0.3517, 0.0964, -0.1656, -0.0293, 0.1738, 0.0082,
    0.0638, 0.5861, 0, -0.0101, 0.0745, 0.047, 0.0077, 0.3372, 0.0958, -0.0205, 0.2913, 0.4812,
    -0.0425, -0.2654, 0.1043, -0.0648, -0.2297, 0.1429, -0.1865, 0.0393, -0.024, 0.1423, 0, -0.1123,
    0.0628, 0.018, 0.0347, 0.2089, -0.0529, 0.0798, -0.0816, 0, 0.153, 0.1284, -0.1135, -0.1364,
    -0.2032, -0.11, -0.0359, 0.103, 0.0318, -0.1724, -0.0306, -0.1477, -0.2433, 0.1612, 0.0251,
    -0.0429, 0.2491, -1.1547, -0.1844, 0.3094, 0.0757, 0.0724, -0.0468, 3e-4, -0.1279, -0.0438,
    -0.1142, -0.0416, -0.13, -0.0817, -0.1993, 0.0327, 0, -0.0427, -0.04, -0.0069, 0.0641, -0.1475,
    -0.1106, -2e-4, -0.07, 0.0875, 0.1149, 0.0915, -0.0986, 0.0266, 0.0199, 0.0319, 0.0132, -0.0158,
    0.014, 0.1169, 0, -0.0436, -0.0767, -0.073, -0.0209, 0.26, -0.0279, 0.0648, -0.1, 0, 0.0153,
    0.1514, 0.0676, 0.0692, 0.0859, -0.0223, -0.0064, -0.1194, -0.0929, -0.0458, 0.1469, 0.0036,
    0.0062, 0.1208, -0.0062, 0.0069, -0.1246, -0.13, -0.0972, -0.0881, -0.0012, -0.0321, 0.0014,
    0.0353, 0.1204, 0.0128, 0.0047, -0.1324, -0.0973, -0.019, 0.0575, 0.1421, 0, -0.0852, 0.0817,
    -0.0155, 0.0871, -0.2603, 0.2875, -0.2919, -0.0521, 0.0534, -0.0082, -0.0678, 0.0379, 0.1218,
    -0.1461, 0.0292, 0.0903, -0.169, -0.062, 0.3262, 0, 0.0498, 0.0413, 0.2735, 0.1271, 0.0731,
    0.0242, 0.1756, -0.0619, 0, -0.0559, -0.1138, 0.0313, -0.0464, -0.0545, 0.0098, -0.1538,
    -0.1322, -0.1179, 0.1179, 0.0859, -0.037, -0.0108, -0.0608, -0.1327, 0.0271, 0.0243, -1.5326,
    -0.1682, 0.2412, 0.2428, 0.0724, -0.0171, 0.0109, -0.1288, -0.0851, 0.1645, 0.0579, -0.0178,
    -0.0131, -0.1047, 0.0886, 0, -0.2807, 0.0861, 0.1529, 0.0257, -0.1234, -0.0652, 0.0796, -0.1206,
    0.1524, 0.0259, -0.1236, -0.0114, 0.176, -0.0973, -0.0903, -0.2227, -0.0545, 0.0704, 0.3536, 0,
    -0.279, -0.1116, 0.1372, 0.0044, -0.0037, -0.139, 0.056, 0.0643, 0, -0.0233, 0.0237, 0.1292,
    -0.0329, -0.1014, 0.0737, 0.0201, -7e-4, 0.0586, -0.1855, -0.0249, 0.0579, 0.0786, 0.1388,
    -0.1029, -0.0516, -0.1673, 0.2659, -0.1965, 0.3729, -0.0525, -0.1757, -0.0347, 0.0221, -0.1145,
    0.1546, -0.0181, 0.1663, 0.0703, 0.1536, -0.1493, -0.0035, 0, -0.1221, -0.0772, 0.2944, -0.1114,
    0.0904, -0.232, 0.1112, -0.0522, 0.1023, -0.0507, -0.0743, 0.0629, -0.0014, 0.032, -0.0786,
    -0.1595, -0.2048, 0.1081, 0.005, 0, -0.2422, -0.1829, -0.317, -0.1429, 0.0512, -0.0929, -0.2,
    -0.0466, 0, 0.0976, -0.0525, -0.2552, 0.0852, 0.1442, -0.1877, 0.0544, -0.2207, 0.1151, 0.1396,
    -0.0275, 0.0145, 0.0585, -0.129, 0.1098, -0.044, -0.0063, 0.0079, 0.1409, -0.1436, 0.0889,
    -0.311, 0.0475, 0.126, -0.061, -0.0311, -0.1063, -0.0252, 0.1403, 0.0427, 0.0621, 0.1124, 0,
    -0.0143, -0.093, -0.1302, -0.133, -0.3961, 0.1156, 0.1171, -0.0954, 0.1232, 0.0441, -0.0875,
    -0.0189, 0.0587, 0.1119, 0.1631, 0.0087, -0.0314, 0.0038, -0.0632, 0, 0.1865, 0.0315, 0.1553,
    0.0517, -0.1326, 0.0393, 0.0395, -0.0093, 0, -0.0276, -0.0282, 0.0971, 0.0699, 0.1251, -0.093,
    0.0485, 0.0124, -0.0852, 0.029, 0.142, 0.0676, 0.1156, -0.0398, 0.0591, 0.0604, -0.0329,
    -0.1037, -0.019, 0.0246, 0.1392, 0.0394, -0.0672, 0.0722, -0.1642, -0.055, 0.0897, 0.029,
    0.1026, 0.067, 0.0779, 0.0553, 0, 0.1537, -0.23, 0.0502, -0.0859, -1.0602, -0.0081, 0.2065,
    -0.2462, -0.1039, -0.016, 0.0395, -0.1342, -0.1879, 0.1793, -0.1575, 0.0163, -0.0852, -0.1707,
    0.0175, 0, -0.242, 0.0521, -0.1599, 0.025, -0.2501, 0.0083, 0.0533, 0.0382, 0, 0.0757, -0.0467,
    -0.0281, -0.0314, 0.0095, 0.4187, -0.0978, 0.0225, 0.0155, -0.0942, 0.1677, 0.0186, -0.0139,
    0.0298, 0.0098, -0.0459, -0.0317, 0.1014, -0.0772, -0.2983, 0.0047, -0.1406, 0.0515, 0.1158,
    -0.0359, -0.0158, 0.1172, 0.1452, 0.2077, -0.086, 0.0789, 0.061, 0, 0.2318, 0.0791, -0.0239,
    -0.087, 0.0074, 0.0042, 0.0738, 0.1646, -0.0785, 0.0315, 0.1445, -0.2093, -0.1728, 0.0496,
    -0.0397, -0.0344, 0.0848, 0.0147, 0.0893, 0, -0.2508, 0.0085, 0.1725, 0.0536, 0.017, 0.0291,
    0.0493, -0.0283, 0, -0.0904, -0.0234, 0.1126, -0.0303, 0.1608, 9e-4, -0.0987, -0.0483, -0.2196,
    -0.0067, -0.1032, -0.0215, 0.1257, 0.0157, -0.0255, -0.0674, 0.1115, -0.1991, 0.2386, -0.1522,
    -0.1362, 0.469, 0.0336, -0.4222, 0.0455, 0.0387, -0.16, 0.1706, -0.254, -0.1495, -0.0228,
    0.1106, 0, 0.0021, 0.0544, 0.26, 0.1282, -0.0558, 0.0041, -0.0686, -0.191, 0.0624, -0.0535,
    -0.0482, -0.1607, 0.0645, -0.1705, -0.035, 0.0406, -0.0062, 0.1459, 0.4035, 0, -0.0872, -0.0891,
    -0.1775, 0.082, -0.0687, 0.0296, -0.1007, -0.101, 0, -0.121, -0.1287, -0.0166, -0.2075, -0.1145,
    -0.0664, -0.1391, -0.0435, -0.132, -0.0324, -0.1922, -0.0457, -0.0573, -0.1033, -0.0283, 0.0408,
    0.0777, 0.1207, 0.1502, 0.1492, 0.1341, -0.0095, -0.0199, 0.0733, -0.0185, -0.0291, -0.0434,
    -0.077, -0.052, -0.0681, 0.0346, -0.0641, 0, 0.2073, -0.048, -0.1806, 0.1058, -1.5449, -0.0568,
    0.1147, -0.0346, -0.0399, 0.0322, -0.0717, -0.1247, 0.1611, -0.0738, 0.0661, -0.0229, -0.0037,
    -0.1078, 0.2714, 0, 0.1031, -0.1084, 0.0394, -0.2261, 0.1116, -0.0783, 0.1552, -0.103, 0,
    0.1128, 0.0512, -0.183, 0.0201, 0.0541, 0.0069, 0.2098, 0.1066, 0.1846, -0.0023, 0.0625,
    -0.1234, 0.092, 0.1076, -0.1139, 0.0613, -0.0432, -0.0179, 0.122, 0.3945, 0.0698, -0.1777,
    -0.0253, 0.2178, 0.1071, -0.2351, -0.0722, 0.0138, -0.0672, 0.0027, -0.0397, -0.0751, 0, 0.4839,
    -0.0467, 0.1312, -0.0148, -0.3575, -0.1786, -0.0256, -0.0828, -0.0489, -0.0564, 0.0861, -0.001,
    -0.0485, 0.0295, -0.1423, -0.1286, -0.0104, -0.2039, -0.073, 0, -0.1475, -0.0306, 0.0075,
    -0.0023, -0.0414, -0.2002, -0.1635, -0.0877, 0, -0.0305, 0.1728, -0.1011, -0.0372, 0.0281,
    0.0681, -0.014, -0.0097, 0.0838, -0.059, -0.0096, -0.0826, -0.0066, -0.0276, 0.1071, -0.091,
    0.0164, 0.0402, -0.0901, 0.035, 0.1948, 0.3098, -0.0899, 0.1546, -0.0724, 0.0574, 0.0097,
    0.0438, -0.1758, -0.0345, 0.0189, 0.1148, 0, -0.0132, -0.1043, -0.0639, -0.0388, -0.6662,
    -0.0497, 0.1742, -0.1909, 0.0349, -0.0611, 0.1124, -0.0395, 0.0312, -0.0447, -0.1166, -0.131,
    0.0101, -0.2238, 0.0108, 0, -0.1474, -0.0925, 0.2816, -0.1603, -0.2072, 0.2048, -0.1652, 0.0204,
    0, -0.1149, -0.1543, 0.2577, 0.0621, 0.0669, 0.2077, 0.0897, -0.1111, 0.0916, 0.2293, 0.0767,
    -0.0192, 0.0362, 0.1391, -0.1956, -0.1368, 0.0875, -0.9272, 0.1188, 0.2358, 0.164, 7e-4,
    -0.0378, -0.0533, -0.1215, 0.2071, -0.0256, 0.0462, 0.0773, -0.2181, -0.0067, 0.1972, 0,
    -0.0285, 0.0745, 0.0922, -0.066, 0.0737, 0.0114, -0.2535, -0.1312, 0.0411, 0.037, 0.01, 0.0699,
    -0.0245, -0.1318, -0.1259, -0.0133, 0.0255, -0.0407, -0.0028, 0, 0.1364, -0.0206, -0.2832,
    -0.1268, -1e-4, 0.2569, -0.0322, -0.1125, 0, 0.0268, -0.0079, 0.0943, -0.1277, 0.0029, 0.1231,
    -0.2418, 0.0761, 0.1419, -0.0878, -0.3509, 0.0248, -0.0766, -0.0759, 0.339, 0.058, 0.2215,
    -1.0728, 0.0308, -0.1293, -0.0143, -0.1643, 0.0024, 0.0341, -0.071, -0.0438, 0.143, -0.0514,
    -0.0416, -0.2413, -0.0939, 0.2698, 0, -0.0621, -0.1226, 0.1527, -0.0316, 0.0355, 0.0289, 0.0568,
    -0.1333, -0.0576, -0.0391, -0.0136, -0.0324, -0.1606, 0.1217, 0.0349, 0.04, 0.1292, 0.0838,
    0.0994, 0, 0.0536, -0.0023, 0.1203, -0.0805, 0.1461, 0.0395, 0.002, 0.2076, 0, -0.0332, 0.0741,
    -0.0827, 0.097, -0.2703, -0.0704, 0.0534, 0.0753, 0.1254, 0.0122, 0.0793, 0.1396, 0.0367,
    0.0652, -0.2809, 0.0624, -0.0422, -0.0898, -0.0892, 0.1654, 0.0805, -0.2731, 0.0485, 0.1377,
    0.1122, -0.0423, -0.0578, 0.0394, 0.0514, 8e-4, 0.086, 0.1315, 0, 0.0051, -0.1423, -0.1283,
    0.0674, -1.0274, -0.1686, -0.0123, -0.2335, -0.2529, 0.0154, 0.2006, 0.0864, -0.1257, 0.1661,
    -0.0049, 0.0195, -0.1403, -0.0045, 0.0674, 0, -0.2269, 0.0119, 0.0893, -0.1294, -0.0044, 0.0717,
    0.1291, 0.0566, 0, 0.1471, 0.0054, 0.0276, 0.029, 0.0407, 0.0367, 0.0368, 0.0559, -0.0998,
    0.0227, -0.0155, 0.0404, 0.1297, 0.0526, 0.1261, -0.0995, -0.0728, -0.0286, -0.0059, -0.0349,
    0.0084, 0.052, 0.008, 0.1545, -0.1618, -0.2059, 0.031, 0.1575, 0.0967, 0.1249, -0.028, 0.0307,
    0, 0.1022, 0.1152, -0.2787, 0.1121, -0.1709, 0.0968, -0.4082, 0.1058, 0.1753, -0.1006, 0.0484,
    -0.0207, 0.0456, -0.0355, -0.0692, 0.0746, 0.0468, -0.086, 0.3111, 0, 0.2567, -0.0188, 0.3431,
    0.0327, 0.0827, -0.1338, 0.1339, 0, 0, 0.0092, 0.0833, -0.1342, -0.0673, 0.046, -0.043, 0.0363,
    0.1406, 0.0277, -0.0776, -0.2636, 0.0964, -0.1996, 0.0164, 0.1126, 0.1761, -0.1248, 0.1334,
    -0.0356, 0.0318, 0.1012, -0.0729, 0.0548, -0.0678, -0.0825, -0.0325, 0.0178, 0.0265, -0.2209,
    0.0788, 0.071, 0.0446, 0, -0.1285, -0.1323, -0.0371, 0.0253, -0.5846, -0.0453, -0.0298, -0.0399,
    -0.0342, 0.0167, -0.1003, -0.0593, 0.0163, 0.0964, 0.0551, -0.0545, -0.1245, -0.0925, 0.0357, 0,
    -0.003, -0.1153, 0.1632, 0.0274, 0.0127, 0.2688, 0.0982, 0.0117, 0, -0.1628, 0.1321, -0.1084,
    0.0371, 0.0275, 0.1103, -0.1941, -0.3381, 0.2918, -0.0799, -0.1264, 0.1827, 0.0677, -0.0202,
    0.0454, 0.0211, -0.0316, -0.0619, -0.0597, 0.1961, -7e-4, 0.0376, -0.0425, -0.085, -0.0152,
    -0.0197, -0.1226, -0.0336, -0.0485, -0.0287, 0.0465, 0.2159, 0, -0.1325, -0.0871, 0.0132,
    -0.0356, -1.2329, -0.4816, 0.2418, -0.1264, 0.0283, 0.0205, 0.162, -0.235, -0.0176, 0.0449,
    0.1005, -0.1266, -0.0411, -0.0358, 0.0528, 0, -0.129, -0.0233, 0.1106, -0.1223, -0.0897, 0.0272,
    0.0112, -0.0552, 0, 0.0241, 0.0703, 0.0147, 0.0458, -0.0021, -0.0827, 0.0085, -0.014, -0.0288,
    0.0734, -0.018, 0.0616, 0.0797, -0.1064, 0.0204, -0.0944, 0.0623, -0.267, 0.0947, -0.1461,
    -0.0632, 0.0827, 0.0892, 0.0246, -0.048, 0.0248, -0.0746, -0.1503, 0.0046, -0.0638, -0.0374,
    0.5989, 0, 0.0189, 0.1096, 0.1363, -0.055, -0.1839, 0.2154, 0.2439, 0.0228, 0.193, 0.041,
    0.0481, -0.2837, -0.1323, 0.013, 0.1349, 0.0287, 0.0937, 0.0844, 0.299, 0, 0.2628, 0.1974,
    0.1321, 0.2042, -0.0886, 0.0999, 0.1101, 0.1608, 0, 0.0293, -0.0486, -0.0164, -0.014, -0.1159,
    0.1655, -0.027, 0.0162, -0.0428, 0.0766, -0.1594, -0.0284, 0.1042, 0.2445, 0.0281, 0.0035,
    0.1378, 0.3189, -0.0564, -0.1964, -0.0398, 0.1282, 0.1773, -0.052, 0.0416, -0.0195, -0.105,
    0.2346, -0.0557, 0.0174, 0.106, -0.4239, 0, -0.0388, -0.0102, -0.5242, 0.2258, 0.2512, -0.1983,
    0.1394, -0.0832, -0.1433, -0.0232, -0.0851, 0.0296, 0.1288, -0.0325, 0.0552, 0.2031, 0.046,
    0.0758, -0.6509, 0, 0.1588, -0.0413, 0.059, -0.1662, -0.037, -0.0363, -0.164, -0.0735, 0,
    -0.0631, 0.1166, 0.0514, -0.1444, 0.0772, -0.2695, -0.0495, -0.037, -0.0471, 0.033, -0.1311,
    0.1826, 0.3049, -0.3004, 0.0356, -0.1024, -0.096, 0.3428, 0.189, 0.0964, -0.298, 0.5819,
    -0.0778, -0.2331, -0.0379, 0.0169, -0.2721, 0.3034, -0.2246, -0.0313, -0.0087, -0.0384, 0,
    0.0627, 0.0957, -0.0421, 0.0546, 0.1556, -0.0643, 0.1514, -0.0416, -0.1126, 0.0061, 0.0621,
    -0.0839, -0.0294, -0.2118, -0.0609, 0.0395, 0.0392, 0.0812, 0.1751, 0, 0.0056, 0.0287, -0.0951,
    0.0943, -0.0602, 4e-4, -0.3121, -0.4471, 0, -0.1431, -0.0222, -0.0226, 0.0389, -0.1217, -0.0189,
    -0.1118, 0.0166, -0.0212, -0.0617, -0.0472, -0.0642, -0.1055, 0.0017, -0.1341, -0.1365, -0.1337,
    0.1719, 0.0194, -0.1899, -0.0091, 0.122, 0.0127, -0.0684, 0.0333, 0.0297, 0.0129, 0.1106, 6e-4,
    0.2177, -0.0189, 0.0535, 0, -0.1291, 0.0127, -0.0991, -0.0821, -1.438, -0.0516, -9e-4, -0.0453,
    -0.0219, -0.062, 0.033, -0.0811, -0.0166, 0.1595, -0.0602, 0.016, -0.2715, -0.1017, 0.226, 0,
    -0.1999, -0.0138, 0.1645, -0.1039, -0.0033, 0.0332, 0.0616, 0.1333, 0, 0.0127, -0.039, 0.0572,
    0.0303, 0.0081, 0.0939, -0.1208, 0.0982, 0.0533, 0.1959, 0.0672, 0.0981, -0.1639, 0.1065,
    0.1161, 0.1005, -0.149, 0.0853, 0.128, 0.1245, -0.0603, 0.1437, -0.0345, -0.0477, -0.0077,
    0.1968, 0.0076, 0.0396, -0.0476, -0.0777, 0.1044, 0.1224, 0, 0.0971, -0.1412, -0.0412, -0.0795,
    0.0095, -0.2945, -0.051, 0.073, 0.2357, -0.098, -0.1061, -0.0691, 0.0219, 0.0852, 0.0734,
    -0.0256, -0.1471, 0.0963, 0.2307, 0, -0.3631, 0.1496, -0.1537, -0.1002, -0.1159, -0.1002,
    -0.0066, -0.0595, 0, 0.0066, 0.1489, -0.1802, 0.0098, 0.1104, -0.0724, -0.1832, 0.1538, 0.0278,
    0.15, 0.1829, 0.0021, 0.1285, -0.59, 0.1239, 0.021, 0.131, -0.138, -0.1325, 0.1944, -0.0196,
    0.021, 0.0372, -0.1097, -0.0187, 0.0812, -0.0549, -0.0488, -0.0878, -0.0833, 0.016, 0.1287, 0,
    -0.1302, -0.0935, -0.0085, 0.032, -1.1162, -0.3411, 0.3437, -0.0976, 0.0303, -0.0201, 0.086,
    -0.3333, -0.0252, -0.0924, 0.1581, 0.0618, -0.0233, -0.0579, 0.1452, 0, -0.1315, 0.0024, 0.0355,
    -0.1241, -0.1331, -0.0611, 0.0204, 0.0961, 0, 0.0597, 0.0548, 0.0529, 0, 0.0485, -0.1275,
    0.0022, 0.0044, -0.0274, 0.0304, -0.0304, -0.0267, 0.0051, -0.1027, -0.0707, -0.1878, 0.0504,
    -0.144, -0.0849, -0.1178, 0.2498, -0.3402, 0.0139, 0.184, 0.0997, 0.2017, 0.0538, -0.2516,
    0.1708, -0.0949, -0.063, -0.0874, 0, 0.0978, 0.0395, -0.0043, -0.0156, 0.3945, -0.0835, 0.1619,
    -0.0415, -0.0488, -0.0102, 0.0194, 0.0203, 0.0126, 0.1033, -0.0654, -0.0908, 0.084, 0.1213,
    -0.0474, 0, -0.0052, -0.0857, -0.2239, -0.1074, 0.0518, 0.0667, 0.0234, 0.193, 0, 0.0399,
    -0.0452, 0.0358, -0.0726, 0.0604, 0.0488, 0.1545, 0.0655, -0.0115, 0.0294, -0.037, 0.023,
    0.0505, 0.0295, -0.0026, 0.0124, -0.0396, -0.3216, -0.1052, 0.1081, 0.0229, -0.04, 0.118, 0.019,
    -0.0134, 0.1077, -0.0686, 0.1085, 0.1982, -0.0695, 0.0092, 0.1067, 0, -0.0947, 0.0127, 0.1791,
    0.0029, 0.1891, -0.0871, -0.1833, -0.0409, -0.1473, -0.0187, 0.0055, 0.1316, -0.0673, -0.0014,
    -0.0557, -0.1257, 0.0816, -0.0485, 0.1188, 0, -0.0327, -0.0246, -0.1998, 0.1079, -4e-4, 0.033,
    -0.0585, 0.0648, 0, 0.0038, -0.0625, -0.0364, 0.0152, -0.0275, -0.0094, 0.0936, 0.0486, -0.0755,
    0.022, 0.0207, -0.0388, 0.0934, 0.0162, -0.036, -0.1663, 0.2223, -0.3276, 0.0371, -0.3419,
    -0.0032, 0.1329, 0.0708, -0.0639, 0.1141, -0.0908, 0.0039, -0.2058, -0.125, -0.2768, -0.0301,
    0.1826, 0, -0.041, -0.002, 0.1321, 0.2937, 0.1619, 0.0333, -0.0526, -0.0837, -0.2568, -0.2116,
    -0.0404, 0.0057, -0.0826, -0.0504, 0.0729, 0.0221, 0.1556, 0.1326, -0.0343, 0, -0.0038, -0.0541,
    -0.2596, 0.142, 0.0141, 0.0618, -0.062, -0.0126, 0, -0.1303, -0.057, -0.1317, 0.0541, 0.0579,
    0.1203, 0.1186, -0.093, -0.1528, 0.1737, 0.0787, 0.0651, 0.1102, 0.0172, -0.0404, -0.0585,
    -0.3571, 0.0605, -0.0285, -0.0988, -0.1139, -0.0871, 0.1808, 0.1476, -0.2111, 0.0109, -0.1875,
    -0.0922, -0.0244, -0.0334, 0.1052, 0.3592, 0, -0.1202, -0.0933, 0.0956, -0.3006, -0.576,
    -0.0679, 0.2811, -0.0033, -0.1359, -4e-4, -0.0759, -0.0474, 0.0506, 0.0554, -0.0984, -0.1322,
    -0.1266, 0.0023, 0.2919, 0, -0.1101, -0.0583, 0.1593, 0.1139, -0.1241, -0.0203, 0.0111, -0.0386,
    0, 0.1078, 0.0952, 0.1, -0.1366, -0.0265, 0.0729, -8e-4, -0.0031, -0.0293, -0.0046, 0.0518,
    0.0988, 0.061, -0.0055, 0.1639, -0.0694, 0.0057, 0.0246, -0.1003, -0.1002, 0.2396, -0.0735,
    0.042, -0.0171, 0.0545, 0.028, 0.0578, -0.1484, -0.0564, -0.0448, -0.1166, 0.1526, 0, -0.3075,
    0.102, 0.0543, -0.0192, 0.0644, 0.0085, -0.2319, 0.1808, 0.1183, 0.0738, 0.019, 0.0096, 0.0599,
    -0.1452, 0.0882, 0.1049, -0.0023, -0.0101, 0.0779, 0, 0.0582, -0.1244, 0.1023, 0.1203, 0.317,
    -4e-4, 0.0858, -0.0137, 0, -0.1094, -0.0263, 0.1242, 0.0145, 0.0735, 0.0642, 0.0241, 0.029,
    0.0915, 0.0693, -0.0084, -0.072, 0.0677, 0.0088, 0.0689, -0.0555, 0.178, -0.8559, -0.1043,
    0.2473, -0.0054, -0.0475, 0.0128, 0.1194, -0.146, 0.0363, 0.0057, -0.1386, -0.1751, 0.0729,
    -0.103, 0.3786, 0, -0.2739, -0.2572, 0.1311, -0.0283, 0.2034, 0.0474, -0.2302, 0.0342, 0.2187,
    0.0069, 0.0576, -0.0514, 0.0318, 0.0024, -0.0205, 0.0065, -0.0659, 0.0868, 0.2502, 0, -0.0292,
    0.2219, -0.0835, 0.0211, -0.1459, -0.1086, 0.0927, -0.0551, 0, 0.0608, 0.0298, -0.0276, 0.004,
    0.0387, 0.1236, -0.0276, 0.0903, 0.1301, 0.0814, -0.0565, 0.0028, 0.0589, 0.0147, -0.0231,
    -0.0073, -0.0786, 0.4829, -0.0079, 0.0344, -0.0167, -0.124, -0.0476, 0.036, -0.0741, -0.1579,
    0.1449, 0.2123, -0.1746, 0.1213, -0.0736, -0.3673, 0, 0.3215, -0.0317, -0.0694, -0.0457,
    -0.2284, 0.0453, -0.178, 0.2082, 0.1531, 0.1442, -0.0085, 0.0376, -0.0155, 0.1269, 0.3014,
    -0.1629, -0.1508, 0.0244, 0.1801, 0, 0.2201, 0.0866, -0.1049, -0.2008, 0.2079, 0.0321, -0.0504,
    -0.0364, 0, -0.0582, -0.0929, 0.0564, 0.1543, 0.1245, 0.0274, 0.0088, -0.0896, 0.0922, 0.0675,
    0.119, -0.0773, 0.1657, -0.051, -0.0263, -0.0029, -0.0219, -0.0345, -0.0181, -0.0552, 0.0194,
    0.0168, -0.3328, -0.1874, 0.0846, 0.0621, 0.0496, 0.1299, 0.0828, 0.0793, 0.0155, -0.0371,
    -0.0173, -0.1524, 0.0073, -0.0101, 0.0265, 0.0299, 0.0313, 0.0074, 0.0041, -0.1924, 0.0196,
    0.0274, -0.0325, -0.0321, 0.0525, 0.0713, -0.0032, 0.0067, -0.0293, -0.0019, -0.0553, -0.2131,
    0.0208, -0.0403, -0.0134, 0.108, -0.0214, 0.0194, 0.0195, 0.0373, 0.0122, -0.0238, 0.0198,
    0.0442, 0.1539, 0.0032, -0.0753, 0.1304, 0.2564, 0.0586, -0.0324, -0.1043, -0.0938, 0.0701,
    -0.0382, -0.0664, 0.1152, -0.1663, 0.0072, -0.1363, -0.006, 0.0365, -0.0697, -0.2123, 0.0689,
    0.0417, -0.0018, -0.1143, 0.0621, 0.0147, 0.0927, -0.0868, -0.0174, 0.1963, 0.1455, 0.0302,
    0.2297, 0.0061, -0.086, -0.1897, 0.104, 0.026, 0.175, -0.0943, -0.033, -0.147, -0.1494, 0.0792,
    -0.185, 0.0416, 0.1774, 0.1864, 0.0293, -0.0621, -0.1823, 0.0787, 0.6564, 0.0429, -0.0023,
    -0.0439, -0.1441, -0.1692, -0.0092, 0.143, 0.1252, -0.0673, -0.1042, 0.3646, -0.1144, -0.0469,
    -0.1026, -0.0271, -0.0703, 0.1657, -0.0998, -0.094, 0.1282, 0.184, 0.2112, -0.0172, -0.0948,
    -0.0184, 0.0609, -0.2392, 0.1579, 0.0732, 0.028, -0.6886, -4e-4, 0.2095, 0.1851, -0.1118,
    0.0536, -0.0944, 0.1057, 0.1234, -0.1719, -0.1026, -0.0954, 0.2351, 0.2249, 0.2653, -0.1503,
    0.1489, 0.3678, 0.0906, -0.034, -0.0578, -0.0563, 0.0405, -0.1981, 0.0192, 0.0701, 0.0728,
    -0.0448, -0.0544, -0.1389, 0.2328, -0.0036, -0.2328, -0.0022, 0.14, 0.1485, -0.2345, 0.1945,
    0.1386, 0.0286, -0.4514, 0.0308, 0.2149, 0.0824, 0.0284, 0.2339, 0.0759, -0.0862, -0.427,
    0.2825, -0.2322, 0.1327, -0.2267, -0.1154, -0.0922, -0.1009, -0.0224, -0.2158, 0.1058, -0.0102,
    0.3797, 0.1219, 0.0716, -0.1353, -0.1119, 0.4911, 0.152, -0.1219, -0.0496, -0.121, -0.0119,
    -0.5454, 0.0592, 0.2177, 0.1431, 0.0709, 0.2032, 0.0373, 0.1075, -0.0665, -0.0487, 0.0033,
    0.0204, 0.0355, -0.0813, 0.2521, 0.0163, 0.323, -0.1521, 0.0936, 0.0162, 0.1905, -0.0825,
    0.3253, 0.1613, -0.0445, -0.346, 0.0201, -0.0716, 0.353, -0.1628, 0.0358, -0.0943, 0.3129,
    -0.0305, -0.2841, -0.2132, -0.0875, 0.2721, -0.1716, 0.0913, 0.2642, 0.2204, -0.1776, 0.1438,
    0.0314, -0.0193, -0.122, 0.0705, 0.0271, -0.1847, 0.2787, -0.3702, 0.3226, 0.2447, 0.2631,
    -0.0176, 0.3639, 0.0972, -0.2205, -0.1449, -0.082, 0.2923, -0.246, 0.0302, 0.162, 0.0124,
    0.1593, -0.0314, 0.168, -0.143, 0.1899, 0.2165, -0.3991, -0.0465, -0.319, 0.0732, 0.298,
    -0.0923, 0.0313, 0.1364, -0.2687, -0.0232, 0.142, -0.1085, 0.0943, -0.1093, 0.1878, 0.099,
    0.2482, -0.0299, -0.5851, 0.2615, -0.0886, -0.1286, 0.1205, 0.066, 0.0699, -0.1671, -0.0826,
    -0.0367, 0.0716, -0.0878, 0.0424, -0.0524, 0.0899, 0.2917, 0.1198, -0.1696, -0.0836, 0.3765,
    -0.1908, -0.0216, -0.0726, 0.2066, 0.1104, 0.1516, 0.0291, -0.0389, -0.1039, 0.2743, -0.0474,
    0.192, 0.0519, 0.2831, 0.157, 0.0161, 0.0461, 0.0891, 0.2089, -0.0601, 0.1158, 0.051, -0.2401,
    0.1018, -0.1307, 0.0828, 0.2413, 0.1346, -0.2771, 0.2628, 0.0731, -0.0699, -0.0409, 0.1151,
    -0.0601, -0.1249, 0.1042, -0.1503, 0.3004, 0.1192, 0.2629, 0.0785, 0.4774, 0.1832, -0.2114,
    0.1251, -0.4087, 0.5947, -0.1881, 0.0524, 0.0315, 0.2241, 0.0999, -0.1514, -0.0027, -0.0819,
    0.1067, 0.0722, 0.0145, 0.3275, -0.2086, 0.2284, 0.2076, -0.0148, 0.1988, -0.1016, -0.3713,
    0.0136, -0.0045, -0.1556, 0.0594, -0.139, -0.0667, 0.2062, 0.0957, 0.1079, -0.7255, 0.2019,
    -0.0173, -0.1487, 0.0865, 0.0068, -0.0201, 0.0226, -0.2552, 0.023, 0.2109, -0.322, 0.111,
    0.0668, 0.1743, 0.2816, 0.0178, 0.0285, 0.1613, 0.2921, -0.1304, -0.2496, -0.0935, 0.148,
    0.2393, 0.1101, 0.1516, -0.1118, -0.329, 0.0867, -0.1128, 0.152, 0.0348, 0.0581, -0.0036,
    0.0609, 0.1043, -0.0739, -0.0206, 0.1391, 0.1183, 0.0214, -0.0556, 0.0535, 0.0504, -0.0027,
    -0.0757, 0.2003, -0.2026, -0.114, 0.0346, 0.1674, -0.2271, 0.2207, 0.0422, 0.1571, 0.1134,
    -8e-4, -0.1647, -0.3931, 0.0467, -0.1679, -0.0217, -0.2765, -0.1255, -0.0288, -0.0466, -0.1332,
    0.3031, 0.1584, 0.1492, -0.0867, 0.0386, -0.0948, 0.082, 0.2262, 0.0398, -0.1185, 0.1671,
    0.2604, 0.1021, -0.1121, -0.0092, 0.0536, -0.0765, 0.0324, -0.0017, 0.0769, 0.0651, -0.0299,
    0.1826, -0.1789, 0.1181, 0.2217, 0.0347, 0.1174, -0.8698, 0.0643, -0.0269, -0.1019, 0.0706,
    0.0677, -0.151, 0.0445, -0.3769, -0.0303, 0.1878, -0.201, -0.0716, 0.0299, -0.1176, 0.3384,
    -0.0035, -0.0342, 0.0087, 0.0973, -0.153, -0.2902, -0.1523, 0.1762, 0.242, 0.093, 5e-4, -0.1809,
    -0.2913, 0.0862, -0.1979, 0.1781, 0.085, 0.157, -0.1317, 0.1672, 0.1624, 0.0055, -0.0218, 0.137,
    0.031, 0.1417, 0.1176, 0.1909, 0.0674, 0.0721, -0.0926, 0.1411, 0.6988, -0.0829, -0.1945,
    -0.1605, -0.1832, -0.1628, 0.0413, 0.2788, 0.1564, -0.0754, -0.2131, 0.1814, -0.0821, -0.0292,
    -0.1417, -0.0556, -0.0249, 0.0927, 0.1229, -0.3792, 0.0374, -0.2115, 0.0812, -0.1323, -0.2749,
    0.0234, 0.1582, -0.0134, 0.3572, 0.1415, -0.0165, -0.6348, 0.0119, -0.0146, 0.0724, -0.1234,
    0.1585, -0.1431, -0.0849, 0.0926, -0.045, -0.1152, -0.0507, 0.2792, -0.1034, -0.0874, -0.0489,
    0.097, 0.2719, -0.0368, -0.1187, 0.0629, -0.2748, -0.0749, -0.2117, 0.0119, 0.2536, -0.023,
    -0.0296, -0.0711, -0.0827, 0.0243, -0.1615, -0.1537, -0.0758, 0.2109, -0.1133, -0.1071, 0.2217,
    0.1024, -0.0052, -0.0359, -0.0955, 0.0574, -0.0235, 0.1266, 0.1939, -0.0482, 0.1106, -0.2399,
    0.0612, -0.1337, 0.2712, -0.0259, 0.0206, -0.1591, -0.0216, 0.0104, -0.208, -0.0681, 0.2803,
    -0.0483, 0.0319, 0.1265, 0.0645, -0.1649, -0.1245, 0.4775, -0.2211, 0.0285, 0.1202, -0.3316,
    -0.3693, -0.0457, 0.0468, 0.1856, 0.1351, -0.1964, 0.1427, -0.0867, 0.0645, 0.1619, -0.2155,
    -0.1897, -0.2465, 0.8159, -0.1605, 0.009, 0.0065, 0.3038, -0.1468, -0.3652, -0.1218, -0.0092,
    0.0377, 0.0887, 0.0872, 0.7918, -0.096, 0.2264, 0.031, -0.1856, -0.1168, -0.1804, -0.0084,
    -0.2506, -0.1098, -0.187, -0.3642, 0.0192, 0.0543, 0.073, 0.3645, -0.0172, -0.2907, 0.0334,
    -0.2421, -0.3166, -0.0934, 0.0177, -0.1563, -0.1403, 0.0545, -0.1924, 0.537, -0.0792, 0.3816,
    -0.1003, 0.379, 0.1714, -0.2974, -0.0554, -0.1366, 0.0991, -0.1478, -0.0637, 0.1063, 0.1066,
    0.1875, 0.1448, 5e-4, -0.1593, -0.1165, 6e-4, -0.1861, 0.0388, -0.3078, 0.0551, 0.0561, -0.0585,
    -0.0095, -0.1654, -0.3128, -0.0767, 0.0836, -0.0845, 0.1617, 0.0113, 0.1143, 0.0483, -0.2346,
    -0.0562, 0.7337, -0.0331, -0.0183, 0.0187, -0.1992, -0.0401, 0.0093, 0.2977, 0.1024, -0.0424,
    -0.0718, 0.1301, -0.2231, 0.2463, -0.059, -0.1643, 0.0862, 0.1314, -0.0999, -0.2375, 0.2518,
    0.2899, -0.0582, -0.117, -0.0685, 0.0847, 0.1584, 0.0347, 0.0329, 0.0186, -0.1332, -0.5048,
    0.1233, 0.0032, 0.1387, -0.2107, -0.018, 0.0473, -0.0471, 0.0402, -0.114, 0.1388, 0.0341,
    -0.0536, 0.0587, -0.032, -0.0076, 0.0686, -0.1494, -0.0583, -0.1371, 0.0408, -0.2086, 0.1052,
    0.0323, 0.0551, 0.0986, 0.0067, -0.1647, -0.2032, 0.0023, -0.0299, -0.0673, -0.0946, -0.1273,
    0.1978, -0.0397, -0.1546, 0.231, 0.1305, 0.0864, 0.0092, 0.0262, -0.064, 0.1646, 0.1812, 0.0465,
    -0.1195, 0.195, -0.0652, 0.0492, -0.0287, -0.0233, 0.1473, -0.1988, 0.1647, -0.0386, -0.1378,
    0.0344, -0.0016, -0.0021, 0.0743, 0.0058, 0.2121, -0.278, 0.063, 0.7765, 0.0602, -0.0442,
    0.1507, -0.0588, 0.0428, -0.1674, 0.157, 0.0814, -0.0723, -0.3027, 0.0798, -0.1094, 0.1362,
    -0.0427, -0.2431, 0.0198, 0.0164, 0.0144, -0.2663, 0.2437, 0.1026, -0.0842, -0.352, 0.0496,
    0.1314, 0.0405, -0.0063, 0.1385, -0.0166, 0.0461, -0.5324, -0.0014, -0.1187, -0.0219, -0.1192,
    0.215, 0.0053, -0.0274, 0.1936, -0.0755, 0.0422, -0.1207, 0.1151, 0.0024, -0.2163, 0.1199,
    0.1009, -0.0678, -0.202, -0.0555, 0.3454, -0.1912, -0.0029, -0.0243, 0.0419, 0.1049, -0.1657,
    0.047, -0.1809, 0.1693, -0.0306, 0.0828, -0.1319, -0.1055, 0.0329, -0.0225, -0.048, -0.0913,
    -0.0245, 0.1033, -0.1111, 0.2245, -0.1837, 0.0302, 0.2377, 0.2218, 0.064, 0.2352, 0.0617,
    0.2406, -0.0378, 0.0784, 0.1318, 0.071, 0.0648, -0.2492, 0.1303, -0.0026, -0.0941, 0.0401,
    0.3704, 0.0467, 0.0739, -0.1281, -0.0307, 0.1431, -0.0266, -0.2492, 0.2242, -0.1283, -0.1701,
    -0.5326, -0.0925, 0.2722, 0.1817, 0.1865, 0.4173, -0.0784, 0.187, 0.0998, 0.0736, 0.0813, 0.233,
    -0.045, -0.1139, 0.0752, -0.0949, 0.1835, -0.2122, -0.0942, 0.1549, 0.1344, -0.0537, 0.3123,
    0.2257, -0.2342, -0.8141, 0.0102, -0.0034, 0.2642, -0.2644, 0.0573, -0.2234, 0.0905, -0.0728,
    -0.2363, -0.1909, -0.1938, -0.2275, -0.277, -0.0481, 0.1103, 0.0659, -1.033, -0.1291, 0.0073,
    -0.1363, -0.0164, 0.1777, -0.1748, -0.2751, -0.1684, -0.1388, 0.2334, -0.0164, 0.1616, 0.1848,
    0.2014, 0.1402, -0.1102, -0.2282, -0.1444, 0.0669, -0.1268, 0.098, -0.2846, 0.1356, 0.0631,
    -0.173, 0.1647, 0.0223, -0.1598, 0.0742, -0.2869, -0.099, -0.4434, -0.0116, -0.0879, -0.1178,
    0.0352, 0.1403, -0.3329, 0.1527, -0.0922, 0.0799, -0.2036, 0.0765, 0.3029, -0.102, -0.1885,
    0.1423, 0.1345, 0.1888, 0.0287, 0.1481, -0.1195, -0.0161, -0.1769, 0.2511, 0.1738, 0.0709,
    -0.2824, 0.0753, -0.3591, 0.3164, -0.0146, -0.0717, 0.0174, 0.0637, 0.1748, -0.1294, 0.3856,
    0.1149, -0.0491, -0.261, -0.0119, 0.0068, 0.21, 0.2226, 0.2452, 0.1065, -0.1799, -0.2256,
    0.1487, -0.0955, 0.2333, -0.1689, -0.0525, -0.3534, -0.0036, 0.0289, -0.2697, 0.2443, -0.068,
    0.3673, 0.2399, 0.1397, -0.2238, 0.0844, 0.4148, 0.2149, -0.1619, 0.2763, -0.3442, -0.1543,
    -0.4287, -0.0089, 0.319, 0.1281, 0.0717, 0.4541, -0.1567, 0.1015, 0.0627, -0.1867, 0.1028,
    0.1196, -0.1518, -0.3053, 0.1672, -0.0375, 0.1551, -0.289, -0.1614, 0.124, 0.1638, 0.178,
    0.4215, -0.0098, -0.1728, -0.445, 0.0269, 0.0286, 0.1814, -0.1173, 0.1111, -0.1869, 0.118,
    -0.0546, -0.3986, -0.2231, -0.0044, 0.0824, -0.2326, -0.047, 0.1042, 0.0785, -0.4574, 0.0205,
    0.0846, -0.1992, 0.1203, 0.1535, 0.138, -0.1061, -0.0768, -0.0842, 0.133, -0.0143, 0.2004,
    0.1056, 0.2712, -0.0337, 0.1407, 0.1696, -0.122, 0.1181, -0.178, -0.2157, 0.0762, 0.2452,
    0.0954, 0.0423, -0.0039, -0.1245, 0.0954, 0.3566, -0.4946, -0.0568, -0.2659, 0.0912, 0.1853,
    0.1538, -0.1954, 0.0346, 0.2334, -0.1472, 0.0052, -0.0994, 0.1127, 0.2414, 0.054, 0.0825,
    0.1595, 0.074, 0.2281, -0.236, -0.2991, -0.1197, -0.1483, -0.1403, -0.3365, 0.027, 0.3664,
    -0.0205, -0.042, -0.0815, -0.032, 0.012, -0.1507, -0.2864, 0.1071, 0.1435, -0.0352, -0.1371,
    2e-4, 0.1166, 0.1665, 0.0066, -0.1221, 0.1718, 0.0918, -0.0227, 0.3466, -2e-4, -0.1014, -0.6183,
    0.002, 0.0401, 0.2407, 0.0037, -0.0813, -0.2253, 0.1772, -0.1965, -0.3064, -0.1688, 0.0038,
    0.0378, 0.0568, -0.0015, -0.0013, 0.0283, 0.0335, 0.0319, 0.0278, 0.0477, 0.0465, 0.0226,
    -0.2636, -0.0202, 0.0531, 0.0275, 0.0544, 0.0311, 0.0611, 0.0513, 0.074, 0.0992, 0.0177, 0.0295,
    0.0452, 0.2807, 0.1455, 0.239, -0.2953, -0.1986, -0.4017, -0.1438, 0.1329, -0.1525, 0.3312,
    0.1709, -0.5612, -0.3106, 0.1489, 0.0434, 0.194, 0.1046, 0.3235, -0.4974, 0.1137, 0.293,
    -0.1521, 0.1845, 0.0097,
  ],
  styles: {
    "VIOLET#318": {
      space: 1.206,
      near: 0,
      care: 1.35,
      jumpIn: 0.232,
      shield: 1.338,
      trust: 0.951,
      likes: { special: 1.071, grab: 0, air: 0, shield: 3 },
    },
  },
};
var Of = {
  3: {
    likes: { air: 2, shield: 4, grab: 0.1802, special: -2.2158 },
    counts: {
      middle: 0.05,
      off: 7.7091,
      far: 0.25,
      low: 0.5,
      helpless: 36.7692,
      nojump: 8,
      down: 11.7866,
      worn: 0.1674,
      late: 0.1476,
      open: 0.25,
    },
    plan: {
      foes: [1, 2, 3, 4, 5],
      keep: 5,
      odds: [1.114, 0.4602, 0.7334, 1.1033, 1],
      look: 35,
      first: 0.6153,
      fear: 0,
    },
    space: 0.803,
    care: 0.826,
    give: 1.5234,
    near: 0.0385,
    shoot: 0.1306,
    jumpIn: 0.3934,
    guess: 0.5658,
  },
  28: {
    likes: { air: 0.2841, shield: 4.1534, grab: 1.3157, special: -2.458 },
    counts: {
      middle: 0.0437,
      off: 6.0815,
      far: 0.44,
      low: 0.2042,
      helpless: 12.5343,
      nojump: 6.4611,
      down: 6.6013,
      worn: 0.1779,
      late: 0.4521,
      open: 0.0345,
    },
    plan: {
      foes: [1, 2, 3, 4, 5],
      keep: 5,
      odds: [2.0232, 0.5136, 1.1507, 0.9627, 0.5918],
      look: 38,
      first: 1.1053,
      fear: 0.1484,
    },
    space: 0.8453,
    care: 1.0512,
    give: 1.5787,
    near: 0.006,
    shoot: 0.3422,
    jumpIn: 0.4894,
    guess: 0.6336,
  },
  52: {
    likes: { air: -3.1464, shield: 4.3717, grab: -3.0677, special: -3.7602 },
    counts: {
      middle: 0.028,
      off: 6.629,
      far: 0.5673,
      low: 0.1828,
      helpless: 6.1951,
      nojump: 8.7498,
      down: 9.4386,
      worn: 0.1294,
      late: 0.7275,
      open: 0.0041,
    },
    plan: {
      foes: [1, 2, 3, 4, 5],
      keep: 5,
      odds: [1.9884, 1.2002, 2.0036, 0.3518, 0.4351],
      look: 35,
      first: 1.7601,
      fear: 0.1159,
    },
    space: 0.4541,
    care: 1.178,
    give: 1.7532,
    near: 0.0128,
    shoot: 0.296,
    jumpIn: 0.3449,
    guess: 0.8724,
  },
  56: {
    likes: { air: -2.5549, shield: 4.0755, grab: -2.6165, special: -3.2523 },
    counts: {
      middle: 0.0202,
      off: 8.5408,
      far: 0.4962,
      low: 0.1739,
      helpless: 8.556,
      nojump: 8.6323,
      down: 9.2315,
      worn: 0.1106,
      late: 0.7747,
      open: 0.0125,
    },
    plan: {
      foes: [1, 2, 3, 4, 5],
      keep: 5,
      odds: [2.0058, 1.2761, 2.3374, 0.2678, 0.353],
      look: 35,
      first: 1.7574,
      fear: 0.1402,
    },
    space: 0.491,
    care: 1.0745,
    give: 1.8716,
    near: -9e-4,
    shoot: 0.2838,
    jumpIn: 0.2619,
    guess: 0.9364,
  },
  64: {
    likes: { air: -2.6233, shield: 3.8556, grab: -4.0714, special: -3.4138 },
    counts: {
      middle: 0.0093,
      off: 8.5748,
      far: 0.44,
      low: 0,
      helpless: 22.6247,
      nojump: 9.5859,
      down: 6.8958,
      worn: 0.0973,
      late: 0.7239,
      open: 0.0853,
    },
    plan: {
      foes: [1, 2, 3, 4, 5],
      keep: 5,
      odds: [2.2036, 1.0363, 2.6748, 0.0156, 0.4703],
      look: 36,
      first: 2.1036,
      fear: 0.1636,
    },
    space: 0.5289,
    care: 0.9575,
    give: 1.9397,
    near: -0.006,
    shoot: 0.1555,
    jumpIn: 0.0115,
    guess: 0.9683,
  },
  68: {
    likes: { air: -2.7624, shield: 3.8996, grab: -4.5617, special: -3.3134 },
    counts: {
      middle: 0.0168,
      off: 8.384,
      far: 0.432,
      low: 0,
      helpless: 24.1304,
      nojump: 7.592,
      down: 6.1831,
      worn: 0.0436,
      late: 0.6563,
      open: 0.0625,
    },
    plan: {
      foes: [1, 2, 3, 4, 5],
      keep: 5,
      odds: [2.3276, 1.1282, 2.7299, 0, 0.5313],
      look: 39,
      first: 2.1133,
      fear: 0.1451,
    },
    space: 0.4917,
    care: 0.9285,
    give: 1.9277,
    near: -0.0144,
    shoot: 0.1081,
    jumpIn: 0,
    guess: 1,
  },
};
var yr = { bred: !0, train: !0 };
var Cc = {
  thorn: {
    acts: {
      bombpull: 0.0567,
      guard: 0.0788,
      dodge: 0.0344,
      dsmash: 0.0219,
      jump: 0.3188,
      bow: 0.023,
      bowfire: 0.0199,
      airspin: 0.026,
      nair: 0.1126,
      grab: 0.0242,
      bair: 0.0313,
      fsmash: 0.0221,
      dashattack: 0.0057,
      fair: 0.0367,
      boomer: 0.0902,
      jab1: 0.0167,
      dashtoss: 0.0045,
      dair: 0.0221,
      hookair: 0.0087,
      hookjump: 0.0035,
      usmash: 0.0067,
      spin: 0.0129,
      utilt: 0.0084,
      uair: 0.0096,
      ftilt: 0.0021,
      dtilt: 0.0015,
      taunt: 0.001,
    },
    near: 26.8,
  },
  bolt: {
    acts: {
      jump: 0.2869,
      fsmash: 0.0583,
      spool: 0.0343,
      spooldown: 0.0331,
      guard: 0.1283,
      meltdown: 0.0538,
      bair: 0.0388,
      dodge: 0.0631,
      usmash: 0.011,
      dtilt: 0.0037,
      fair: 0.0409,
      nair: 0.0474,
      dair: 0.0283,
      blastoff: 0.0501,
      uair: 0.0215,
      dsmash: 0.0169,
      dashattack: 0.0071,
      saw: 0.0328,
      grab: 0.0246,
      taunt: 0.0012,
      ftilt: 0.0105,
      utilt: 0.0039,
      jab1: 0.0037,
    },
    near: 28.9,
  },
  vesper: {
    acts: {
      bomb: 0.0477,
      jump: 0.2929,
      dair: 0.0538,
      fsmash: 0.0435,
      hook: 0.047,
      grab: 0.0177,
      dodge: 0.0858,
      guard: 0.0904,
      batrise: 0.0354,
      hookledge: 0.0073,
      ftilt: 0.0127,
      thirst: 0.0075,
      fair: 0.0323,
      nair: 0.0471,
      hookpull: 0.0188,
      uair: 0.0291,
      dive: 0.0243,
      bair: 0.0271,
      usmash: 0.0331,
      dsmash: 0.0274,
      taunt: 0.0017,
      jab1: 0.005,
      dashattack: 9e-4,
      utilt: 0.0081,
      dtilt: 0.0037,
    },
    near: 27.6,
  },
  kira: {
    acts: {
      jump: 0.3349,
      nair: 0.0643,
      daggerthrow: 0.0491,
      dsmash: 0.013,
      grab: 0.0327,
      fsmash: 0.0523,
      guard: 0.1167,
      ftilt: 0.0105,
      counter: 0.0363,
      dair: 0.039,
      bair: 0.0431,
      fair: 0.0127,
      smoke: 0.0504,
      dodge: 0.0655,
      usmash: 0.0254,
      blink: 0.001,
      jab1: 0.0079,
      leap: 0.0147,
      uair: 0.019,
      utilt: 0.0047,
      dashattack: 0.0048,
      dtilt: 9e-4,
      taunt: 9e-4,
    },
    near: 26.2,
  },
  drakkar: {
    acts: {
      jump: 0.3105,
      fsmash: 0.0585,
      guard: 0.1213,
      rush: 0.0387,
      dodge: 0.0834,
      dair: 0.0299,
      breath: 0.0316,
      breathend: 0.0273,
      fair: 0.0286,
      nair: 0.0829,
      usmash: 0.0336,
      grab: 0.0217,
      rushair: 0.0205,
      bair: 0.0181,
      wings: 0.0201,
      plant: 0.009,
      erupt: 0.0081,
      uair: 0.018,
      axedrop: 0.0095,
      ftilt: 0.0103,
      utilt: 0.0054,
      dsmash: 0.0046,
      jab1: 0.0028,
      dashattack: 0.0033,
      dtilt: 0.0019,
      taunt: 6e-4,
    },
    near: 29.1,
  },
  nova: {
    acts: {
      jump: 0.2808,
      pullpunch: 0.0713,
      pullhit: 0.0391,
      ftilt: 0.011,
      guard: 0.0737,
      lowgrav: 0.0335,
      uair: 0.0397,
      dair: 0.0525,
      nair: 0.0544,
      bair: 0.0473,
      dtilt: 0.0029,
      dodge: 0.1082,
      grab: 0.0281,
      fair: 0.0211,
      wellhold: 0.0258,
      wellfire: 0.0235,
      fsmash: 0.0268,
      jab1: 0.0089,
      usmash: 0.0135,
      dsmash: 0.0137,
      dashattack: 0.0074,
      rocket: 0.0152,
      utilt: 0.0013,
      taunt: 4e-4,
    },
    near: 26.9,
  },
  crank: {
    acts: {
      jump: 0.3251,
      ballswing: 0.0907,
      guard: 0.1098,
      grab: 0.0195,
      fair: 0.0265,
      ftilt: 0.0269,
      usmash: 0.0206,
      trapset: 0.0126,
      nair: 0.0639,
      dair: 0.0298,
      chimney: 0.0273,
      fsmash: 0.048,
      dodge: 0.0705,
      clawdrop: 0.0175,
      dashattack: 0.0059,
      junktoss: 0.0421,
      utilt: 0.0014,
      dsmash: 0.0145,
      uair: 0.02,
      dtilt: 0.003,
      bair: 0.0187,
      taunt: 0.0024,
      jab1: 0.0035,
    },
    near: 29.8,
  },
  gloop: {
    acts: {
      jump: 0.3203,
      dodge: 0.1143,
      bair: 0.0494,
      slimeroll: 0.0532,
      unroll: 0.049,
      guard: 0.064,
      usmash: 0.0141,
      grab: 0.0168,
      puddle: 0.0227,
      unpuddle: 0.0202,
      nair: 0.0479,
      fsmash: 0.0328,
      fair: 0.0462,
      swallow: 0.0301,
      bounce: 0.0262,
      ftilt: 0.0102,
      taunt: 0.0029,
      uair: 0.0262,
      dair: 0.0317,
      dsmash: 0.0113,
      utilt: 0.0041,
      jab1: 0.0021,
      dashattack: 0.0023,
      dtilt: 0.0015,
      gulp: 4e-4,
    },
    near: 26.5,
  },
};
var Vw = /^(uphit|downhit|ledge|jab[23]|rapid|toss|counterhit)/,
  Jw = new Set(["rollf", "rollb", "spot", "airdodge"]),
  zw = (e, t) =>
    t === "dashgrab"
      ? "grab"
      : t === "guard"
        ? "guard"
        : t === "jumpsquat" || t === "airjump"
          ? "jump"
          : Jw.has(t)
            ? "dodge"
            : ce[e].MOVES[t] && !Vw.test(t)
              ? t
              : null,
  Lf = (e) => !(e.hitlag > 0) && !Xw.has(e.st) && !Jn.has(e.st),
  Xw = new Set(["hurt", "tumble", "held", "grabbed", "thrown", "dazed", "ledge", "helpless"]);
function If(e, t) {
  let n = { ch: t, acts: {}, near: 0, frames: 0 },
    o = null,
    a = -1;
  return {
    out: n,
    note(r) {
      for (let i of r)
        if (i.type === "act" && i.who === e) {
          let s = zw(t, i.st);
          (s && !(s === "guard" && o === "guardstun") && (n.acts[s] = (n.acts[s] || 0) + 1),
            (o = i.st));
        } else i.type === "ko" && i.who === e && (o = null);
    },
    see(r) {
      let i = r.f[e],
        s = r.f[1 - e];
      r.frame <= a ||
        ((a = r.frame),
        !i.out &&
          !s.out &&
          Lf(i) &&
          Lf(s) &&
          ((n.near += Math.min(160, Math.abs(i.x - s.x))), n.frames++));
    },
  };
}
var Zw = (() => {
  let e = Object.values(Cc),
    t = {};
  for (let o of Object.keys(e[0].acts))
    e.every((a) => a.acts[o]) && (t[o] = e.reduce((a, r) => a + r.acts[o], 0) / e.length);
  let n = Object.values(t).reduce((o, a) => o + a, 0);
  for (let o in t) t[o] /= n;
  return { acts: t, near: e.reduce((o, a) => o + a.near, 0) / e.length };
})();
Gt((e, t) => {
  Cc[e] ??= t.usual || Zw;
});
var Oa = "bf90a34a";
var Qw = {
    rush: {
      says: "Charges in and never lets up.",
      space: 0.6,
      near: 0.14,
      care: 0.8,
      jumpIn: 1.5,
      shoot: 0.3,
      likes: { grab: 2 },
    },
    wall: {
      says: "Waits, shields, and strikes back.",
      space: 1.5,
      near: 0,
      care: 1.35,
      jumpIn: 0.5,
      shield: 1.2,
      likes: { shield: 3 },
    },
    zone: {
      says: "Keeps you away with projectiles.",
      space: 2.4,
      near: -0.04,
      care: 1.2,
      shoot: 4,
      likes: { special: 3 },
    },
    sky: {
      says: "Hardly ever touches the ground.",
      space: 0.9,
      near: 0.06,
      jumpIn: 2.2,
      likes: { air: 3.5 },
    },
    grab: {
      says: "Grabs first and asks questions later.",
      space: 0.7,
      near: 0.1,
      care: 0.95,
      likes: { grab: 5 },
    },
    even: { says: "Good at a bit of everything.", space: 1 },
    bred: { says: "Got this good by playing against itself." },
  },
  eb = [
    680, 680, 730, 560, 820, 790, 930, 990, 1160, 1300, 1570, 1640, 1360, 1720, 1630, 1740, 1940,
    2180, 2100, 2280, 2240, 2330, 2500, 2460, 2640, 2720, 2780, 2940, 2760, 2630,
  ],
  tb = [
    ["MOSS#101", "gloop", "even", 1],
    ["PEBBLE#214", "crank drakkar", "wall", 1.4],
    ["FERN#330", "thorn", "rush", 2],
    ["BISCUIT#077", "nova", "zone", 2.4],
    ["TUGBOAT#512", "drakkar", "grab", 3],
    ["KITE#246", "kira nova", "sky", 3.3],
    ["MARBLE#808", "gloop crank", "grab", 3.7],
    ["LANTERN#419", "vesper", "even", 4],
    ["RADISH#163", "bolt", "zone", 4.4],
    ["OTTER#925", "kira", "rush", 4.7],
    ["QUILL#371", "thorn vesper", "wall", 5],
    ["COPPER#640", "crank", "rush", 5.3],
    ["SPARROW#288", "nova", "sky", 5.6],
    ["HARBOR#154", "drakkar thorn", "wall", 5.9],
    ["SAFFRON#736", "vesper bolt", "zone", 6.2],
    ["JUNIPER#592", "gloop", "sky", 6.5],
    ["FLINT#403", "bolt crank", "even", 6.8],
    ["MAGPIE#867", "kira", "grab", 7.1],
    ["ONYX#129", "thorn", "rush", 7.4],
    ["TEMPEST#955", "nova kira", "rush", 7.7],
    ["VIOLET#318", "vesper", "wall", 8, 1],
    ["ORACLE#771", "drakkar bolt", "even", 8.4, 1],
    ["ECLIPSE#606", "kira thorn", "sky", 8.8, 1],
    ["ZENITH#999", "nova vesper", "even", 9, 1],
    ["PRISM#303", "gloop kira", "bred", 9, 0, 3],
    ["VORTEX#728", "bolt nova", "bred", 9, 0, 28],
    ["TALON#452", "crank vesper", "bred", 9, 0, 52],
    ["WARDEN#556", "drakkar thorn", "bred", 9, 0, 56],
    ["HALCYON#264", "vesper gloop", "bred", 9, 0, 64],
    ["PARAGON#868", "thorn kira", "bred", 9, 0, 68],
  ]
    .map(([e, t, n, o, a, r], i) => ({
      code: e,
      chars: t.split(" "),
      style: n,
      skill: o,
      free: !!a,
      ...(r ? { bred: r } : {}),
      seed: 1e3 + i * 17,
      start: eb[i],
    }))
    .filter((e) => yr.bred || !e.bred);
var Nf = (e) => tb.find((t) => t.code === e) || null;
var nb = (e) =>
    e.style && typeof e.style == "object"
      ? e.style
      : (e.learned && e.learned === gs.round && gs.styles?.[e.code]) || Qw[e.style] || {},
  Bf = (e) => {
    let t = mn({
        skill: e.skill,
        seed: e.seed,
        style: nb(e),
        ...(e.bred ? { tune: Of[e.bred] } : {}),
        ...(e.learned && e.learned === gs.round ? { brain: gs.w } : {}),
        ...(e.habits ? { habits: e.habits } : {}),
      }),
      n = (o, a) => {
        let r = quantize(t(o, a));
        return (t.saw(o, r), r);
      };
    return ((n.saw = t.saw), n);
  },
  jf = (e) => {
    let t = 2166136261;
    for (let n of String(e)) t = Math.imul(t ^ n.charCodeAt(0), 16777619);
    return ((t ^= t >>> 13), (t = Math.imul(t, 1540483477)), (t ^ (t >>> 15)) >>> 0);
  },
  Ec = (e, t) => (e.chars.length > 1 && jf(`${t}/pick`) % 3 === 0 ? e.chars[1] : e.chars[0]);
function qf(e, t, n) {
  let o = dr(e),
    a = jf(`${e.id}/${e.game}/${e.struck.length}/${n.code}`);
  if (o.what === "strike" || o.what === "stage") {
    let s = ur(e);
    return { stage: s[a % s.length] };
  }
  let r = e.chars[t],
    i = n.chars.find((s) => s !== r);
  return { ch: e.lost === t && i && a % 2 ? i : r };
}
function Pf({ state: e, side: t, bot: n }) {
  let o = e,
    a = [],
    r = [],
    i = 0,
    s = quantize(null);
  return {
    local: (l, u) => ((s = quantize(u)), !0),
    asks: () => !0,
    remote: () => !1,
    tick() {
      let l = n(o, 1 - t);
      (a.push(s), r.push(l), rt(o, t === 0 ? [s, l] : [l, s]));
      let u = (o.events || []).map((c) => ({ frame: i, ...c }));
      return (i++, { state: o, stall: null, advanced: !0, events: u, send: [], desync: null });
    },
    state: () => o,
    frame: () => i,
    confirmed: () => i,
    hashAt: () => null,
    stats: () => ({ frame: i, confirmed: i, delay: 0, rollbacks: 0 }),
    inputs: () => (t === 0 ? [a, r] : [r, a]),
    log: () => ({ mine: ys(a), its: ys(r) }),
  };
}
function ys(e) {
  let t = [];
  for (let r of e) {
    let i = t[t.length - 1];
    i && i.n < 255 && sameInput(i.inp, r) ? i.n++ : t.push({ n: 1, inp: r });
  }
  let n = new Uint8Array(t.length * (INPUT_BYTES + 1)),
    o = new DataView(n.buffer);
  t.forEach((r, i) => {
    ((n[i * (INPUT_BYTES + 1)] = r.n), writeInput(r.inp, o, i * (INPUT_BYTES + 1) + 1));
  });
  let a = "";
  for (let r of n) a += String.fromCharCode(r);
  return btoa(a);
}
function $c(e, t = 4e4) {
  let n = atob(e),
    o = Uint8Array.from(n, (i) => i.charCodeAt(0)),
    a = new DataView(o.buffer),
    r = [];
  for (let i = 0; i + INPUT_BYTES < o.length; i += INPUT_BYTES + 1) {
    let s = readInput(a, i + 1);
    for (let l = 0; l < o[i] && r.length < t; l++) r.push(s);
  }
  return r;
}
var hx = withActionEvents(rt);
var Ff = [
    ["iphone", "iPhone and iPad"],
    ["android", "Android"],
    ["mac", "Mac"],
    ["windows", "Windows and Linux"],
  ],
  Oc = "Scroll down and tap Add to Home Screen [plus]",
  ob = "Tap Add. That's it!",
  Zo = {
    "iphone.safari": {
      in: "Safari",
      steps: [
        "Tap Share [share]. Can't see it? Tap the three dots [dots] first.",
        Oc,
        "Leave Open as Web App on, then tap Add.",
      ],
    },
    "iphone.chrome": {
      in: "Chrome",
      steps: ["Tap Share [share], to the right of the address bar.", Oc, ob],
    },
    "iphone.other": {
      in: "Safari",
      steps: [
        "Open playworldfall.com in Safari.",
        "Tap Share [share]. Can't see it? Tap the three dots [dots] first.",
        Oc,
        "Leave Open as Web App on, then tap Add.",
      ],
    },
    "android.chrome": {
      in: "Chrome",
      steps: [
        "Tap More [more], to the right of the address bar.",
        "Tap Install and create shortcut, or Add to Home screen.",
        "Tap Install.",
      ],
    },
    "android.samsung": {
      in: "Samsung Internet",
      steps: [
        "Open the menu at the bottom right.",
        "Tap Add page to, then Home screen.",
        "Tap Add.",
      ],
    },
    "android.firefox": {
      in: "Firefox",
      steps: ["Tap the menu button [more].", "Tap Add to Home screen.", "Tap Add."],
    },
    "android.other": {
      in: "Chrome",
      steps: [
        "Open playworldfall.com in Chrome.",
        "Tap More [more], to the right of the address bar.",
        "Tap Install and create shortcut, or Add to Home screen, then Install.",
      ],
    },
    "mac.safari": {
      in: "Safari",
      steps: [
        "Click Share [share] in the toolbar, or open the File menu.",
        "Choose Add to Dock.",
        "Click Add. You'll find Worldfall in your Dock.",
      ],
    },
    "mac.chrome": {
      in: "Chrome",
      steps: [
        "Click More [more] at the top right.",
        "Choose Cast, save, and share, then Install page as app.",
        "Click Install.",
      ],
    },
    "mac.edge": {
      in: "Edge",
      steps: [
        "Click the three dots [dots] at the top right.",
        "Choose Apps, then Install this site as an app.",
        "Click Install.",
      ],
    },
    "mac.other": {
      in: "Safari",
      steps: [
        "Open playworldfall.com in Safari.",
        "Click Share [share] in the toolbar, or open the File menu.",
        "Choose Add to Dock, then click Add.",
      ],
    },
    "windows.firefox": {
      in: "Firefox",
      steps: [
        "Click the web apps icon in the address bar.",
        "Choose Add to taskbar.",
        "No icon there? Open playworldfall.com in Chrome or Edge.",
      ],
    },
  };
Zo["windows.chrome"] = Zo["mac.chrome"];
Zo["windows.edge"] = Zo["mac.edge"];
Zo["windows.other"] = {
  in: "Chrome",
  steps: ["Open playworldfall.com in Chrome or Edge.", ...Zo["mac.chrome"].steps.slice(0, 2)],
};
var ab = { iphone: "safari", android: "chrome", mac: "safari", windows: "chrome" };
function rl(e, t = 0) {
  let n =
      /iPhone|iPad|iPod/.test(e) || (/Macintosh/.test(e) && t > 1)
        ? "iphone"
        : /Android/.test(e)
          ? "android"
          : /Macintosh/.test(e)
            ? "mac"
            : "windows",
    a =
      /FBAN|FBAV|FB_IAB|Instagram|musical_ly|BytedanceWebview|TikTok|Snapchat|Line\/|MicroMessenger|Twitter|GSA\/|; wv\)/.test(
        e,
      )
        ? "other"
        : n === "iphone"
          ? /CriOS/.test(e)
            ? "chrome"
            : /FxiOS|EdgiOS|OPT\/|OPiOS|DuckDuckGo|Brave/.test(e)
              ? "other"
              : "safari"
          : /SamsungBrowser/.test(e)
            ? "samsung"
            : /Firefox\//.test(e)
              ? /Linux(?!; Android)|X11/.test(e)
                ? "other"
                : "firefox"
              : /Edg(A)?\//.test(e)
                ? "edge"
                : /OPR\//.test(e)
                  ? "other"
                  : /Chrome\//.test(e)
                    ? "chrome"
                    : /Safari\//.test(e)
                      ? "safari"
                      : "other";
  return { device: n, browser: Zo[`${n}.${a}`] ? a : "other" };
}
var Wf = (e, t) => Zo[`${t}.${e.device === t ? e.browser : ab[t]}`];
var Gf = ka ? "keep phone" : "keep",
  rb = ka ? "tidy phone" : "tidy",
  Uf = "skybreak.rift.pf.app",
  sb = ({
    standalone: e = !1,
    mode: t,
    page: n = !1,
    phone: o = !1,
    opened: a = !1,
    wrapped: r = !1,
  }) => !!e || r || t("standalone") || (t("fullscreen") && !n && (o || a)),
  wr = () => hn || /\bWorldfallApp\//.test(globalThis.navigator?.userAgent || ""),
  Kf = (e) => !!globalThis.matchMedia?.(`(display-mode: ${e})`).matches,
  ib = () => {
    try {
      return sessionStorage.getItem(Uf) === "1";
    } catch {
      return !1;
    }
  },
  Lc = () => {
    try {
      sessionStorage.setItem(Uf, "1");
    } catch {}
  };
globalThis.location?.hash === "#app"
  ? (Lc(), history.replaceState(null, "", location.pathname + location.search))
  : globalThis.matchMedia && Kf("standalone") && Lc();
var Hf = () =>
    sb({
      standalone: globalThis.navigator?.standalone,
      mode: Kf,
      page: !!globalThis.document?.fullscreenElement,
      phone: ka,
      opened: ib(),
      wrapped: wr(),
    }),
  lb = {
    share: '<path d="M12 15V3M8 6.5 12 2.5l4 4M7 10H5v11h14V10h-2"/>',
    plus: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>',
    dots: '<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/></g>',
    more: '<g fill="currentColor" stroke="none"><circle cx="12" cy="5" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="12" cy="19" r="2.2"/></g>',
  },
  cb = (e) =>
    e
      .split(/(\[\w+\])/)
      .filter(Boolean)
      .map((t) => {
        let n = t.match(/^\[(\w+)\]$/)?.[1];
        if (!n) return document.createTextNode(t);
        let o = document.createElement("i");
        return (
          (o.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${lb[n]}</svg>`),
          o
        );
      });
function Yf(e, t) {
  let n = (h) => document.getElementById(h),
    o = rl(navigator.userAgent, navigator.maxTouchPoints),
    a = null,
    r = o.device,
    i = !1,
    s = () => {
      n("addhome").hidden = !!document.fullscreenElement || (!a && Hf()) || i;
    };
  function l() {
    let h = r === o.device,
      d = Wf(o, r),
      f = h && !!a;
    ((n("appsay").textContent = i
      ? "Worldfall is on your device. Open it like any other app!"
      : r === "iphone" || r === "android"
        ? "Play full screen, right from your home screen. It even works offline!"
        : "Play in its own window, right from your desktop. It even works offline!"),
      n("appdevices").replaceChildren(
        ...Ff.map(([p, g]) => {
          let w = document.createElement("button");
          return (
            (w.textContent = g),
            (w.className = p === r ? "chosen" : ""),
            w.setAttribute("aria-pressed", p === r),
            (w.onclick = () => {
              ((r = p), l());
            }),
            w
          );
        }),
      ),
      (n("appgo").hidden = !f || i),
      (n("appin").textContent = f || i ? "" : `In ${d.in}`),
      (n("appsteps").hidden = f || i),
      n("appsteps").replaceChildren(
        ...d.steps.map((p) => {
          let g = document.createElement("li"),
            w = document.createElement("span");
          return (w.append(...cb(p)), g.append(w), g);
        }),
      ));
  }
  (globalThis.launchQueue?.setConsumer?.(() => {
    (Lc(), s());
  }),
    s());
  for (let h of ["standalone", "fullscreen"])
    globalThis.matchMedia?.(`(display-mode: ${h})`).addEventListener?.("change", s);
  (addEventListener("beforeinstallprompt", (h) => {
    (h.preventDefault(), (a = h), s(), l());
  }),
    addEventListener("appinstalled", () => {
      ((a = null), (i = !0), (n("addhome").hidden = !0), l(), c(Gf));
    }));
  let u = hn && /\bElectron\//.test(navigator.userAgent);
  ((n("quitgame").hidden = !u),
    (n("quitgame").onclick = () => {
      u && close();
    }),
    (n("addhome").onclick = () => {
      ((r = o.device), l(), t("appscreen"));
    }),
    (n("appback").onclick = () => {
      (s(), t("title"));
    }),
    (n("appgo").onclick = async () => {
      let h = a;
      h && ((a = null), h.prompt(), await h.userChoice, l());
    }));
  let c = (h) =>
    navigator.serviceWorker?.ready.then((d) => d.active?.postMessage(h)).catch(() => {});
  e &&
    !hn &&
    "serviceWorker" in navigator &&
    (navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {}),
    setTimeout(() => c(Hf() ? Gf : rb), 3e4));
}
var mo = () => wr(),
  sl = (e = Math.random) => ps[Math.floor(e() * ps.length)];
function hb(e) {
  if (!e || Nf(e)) return e;
  let [t, n = ""] = String(e).split("#"),
    o = 7;
  for (let a of e.replace(/-AI$/, "")) o = (o * 31 + a.charCodeAt(0)) >>> 0;
  return t ? `${ps[o % ps.length]}#${n}` : e;
}
var br = (e, t, n = mo() || !!globalThis.document?.body?.classList.contains("kid")) =>
  !n || (t && (e === t || e === `${t}-AI`)) ? e : hb(e);
var Ic = {
  "thorn drakkar": [
    ["thorn", "This is the third time we've fought. You never say a word."],
    ["drakkar", "You never ask me anything."],
    ["thorn", "Fine. Why are you doing this?"],
    ["drakkar", "Somebody has to keep a fire going. Come on."],
  ],
  "thorn kira": [
    ["thorn", "You stole from your own shrine?"],
    ["kira", "You make it sound planned."],
    ["thorn", "You could try saying sorry."],
    ["kira", "I could. They'd have to catch me first."],
  ],
  "thorn bolt": [
    ["bolt", "Hey! Do you have trains in your forest?"],
    ["thorn", "No. We have trees."],
    ["bolt", "Oh no. I'm so sorry."],
    ["thorn", "Can we just fight?"],
  ],
  "thorn vesper": [
    ["thorn", "You look tired."],
    ["vesper", "My village gets one hour of sun a day. What's your excuse?"],
    ["thorn", "I've been guarding a door for seven years."],
    ["vesper", "All right. You win that one."],
  ],
  "thorn nova": [
    ["thorn", "My brother would have found a way to share the light."],
    ["nova", "Where is he now?"],
    ["thorn", "I don't know."],
    ["nova", "I hope you find him. After this."],
  ],
  "thorn crank": [
    ["crank", "That sword has lightning in it. Want to sell it?"],
    ["thorn", "No."],
    ["crank", "Rent it?"],
    ["thorn", "Crank."],
  ],
  "thorn gloop": [
    ["gloop", "What does your sword taste like?"],
    ["thorn", "Don't eat my sword."],
    ["gloop", "What about the shield?"],
  ],
  "bolt vesper": [
    ["bolt", "Do you really hunt monsters?"],
    ["vesper", "Every night."],
    ["bolt", "Cool! Can I come?"],
    ["vesper", "Beat me, and I'll think about it."],
  ],
  "bolt kira": [
    ["bolt", "You're that thief! There's a poster of you at my station."],
    ["kira", "Is it a good picture?"],
    ["bolt", "They got your nose wrong."],
    ["kira", "Then I'm safe."],
  ],
  "bolt drakkar": [
    ["bolt", "Do you ever take that helmet off?"],
    ["drakkar", "No."],
    ["bolt", "I never take my hood off. I made it myself!"],
    ["drakkar", "It's a good hood."],
  ],
  "bolt nova": [
    ["bolt", "Is everybody on your ships really asleep?"],
    ["nova", "All eleven thousand."],
    ["bolt", "I'll wave when they go by. Just in case."],
    ["nova", "They'd like that."],
  ],
  "bolt crank": [
    ["bolt", "I know you! I lost my chest plate when we fought."],
    ["crank", "Did you? What a shame."],
    ["bolt", "Have you seen it anywhere?"],
    ["crank", "There's a lot of junk on the Heap, kid."],
  ],
  "bolt gloop": [
    ["gloop", "Are you food?"],
    ["bolt", "I'm a robot."],
    ["gloop", "I ate a boot once."],
    ["bolt", "How was it?"],
  ],
  "vesper kira": [
    ["vesper", "I can hear your heart from here."],
    ["kira", "That's a strange way to say hello."],
    ["vesper", "It's beating fast."],
    ["kira", "I just stole something. Check your belt."],
  ],
  "vesper drakkar": [
    ["vesper", "What's it like in that armor?"],
    ["drakkar", "Loud."],
    ["vesper", "My nights are quiet. That's worse."],
    ["drakkar", "Then let's make some noise."],
  ],
  "vesper nova": [
    ["vesper", "All that dark out there. How do you stand it?"],
    ["nova", "I count the windows on the ships. You?"],
    ["vesper", "I try not to listen to it."],
  ],
  "vesper crank": [
    ["crank", "Want that whip fixed? Half price."],
    ["vesper", "It's a chain, and it works."],
    ["crank", "Everything works until it meets me."],
  ],
  "vesper gloop": [
    ["gloop", "You smell like fog."],
    ["vesper", "And you're very bright."],
    ["gloop", "Thank you. I ate a book."],
    ["vesper", "That isn't what I meant."],
  ],
  "kira drakkar": [
    ["kira", "What's under all that armor?"],
    ["drakkar", "Nothing worth stealing."],
    ["kira", "People only say that about the good stuff."],
  ],
  "kira nova": [
    ["kira", "Hi, Nova. Miss me?"],
    ["nova", "You still owe me for the fuel."],
    ["kira", "We had a good year, didn't we?"],
    ["nova", "We did. Hands where I can see them."],
  ],
  "kira crank": [
    ["crank", "Whatever you steal, I'll buy it. No questions."],
    ["kira", "I took your wallet when you said hello."],
    ["crank", "How much for the wallet?"],
  ],
  "kira gloop": [
    ["kira", "You swallowed your shard? That's a great hiding place."],
    ["gloop", "Do you want to look inside?"],
    ["kira", "No. No, I'm good."],
  ],
  "drakkar nova": [
    ["nova", "Who are you fighting for?"],
    ["drakkar", "Something small. It's still asleep."],
    ["nova", "So are mine."],
    ["drakkar", "Then you know why I can't lose."],
  ],
  "drakkar crank": [
    ["crank", "That's good iron. How old is it?"],
    ["drakkar", "Older than your junkyard."],
    ["crank", "Does it come off?"],
    ["drakkar", "Keep your hands to yourself."],
  ],
  "drakkar gloop": [
    ["gloop", "Are you a dragon?"],
    ["drakkar", "No."],
    ["gloop", "Do you have any dragons?"],
    ["drakkar", "Stay away from my mountain."],
  ],
  "nova crank": [
    ["crank", "Your ship's making a noise. Left engine."],
    ["nova", "It's done that for six years."],
    ["crank", "I could fix it for free."],
    ["nova", "You've never done anything for free."],
  ],
  "nova gloop": [
    ["nova", "Your shard hasn't faded at all. How do you do it?"],
    ["gloop", "I ate it."],
    ["nova", "I'm not eating mine."],
    ["gloop", "Have you tried?"],
  ],
  "crank gloop": [
    ["gloop", "You live on a hill of food!"],
    ["crank", "That's my house."],
    ["gloop", "It looks delicious."],
    ["crank", "Don't you dare."],
  ],
};
Gt((e, t) => {
  for (let [n, o] of Object.entries(t.talks || {})) Ic[`${e} ${n}`] = o;
});
var ub = (e) => Math.round(66 + e.length * 1.9),
  _f = (e, t) => {
    let n = e === t ? null : Ic[`${e} ${t}`] || Ic[`${t} ${e}`];
    return n ? n.map(([o, a]) => [o === e ? 0 : 1, o, a, ub(a)]) : null;
  },
  Vf = (e, t, n) => {
    let o = Math.floor((t * 60) / 1e3) - e;
    return o > 12 ? Math.min(o - 5, Math.max(0, n)) : 0;
  };
var Jf = "skybreak.rift.pf.quirks",
  un = () => {
    try {
      return localStorage.getItem(Jf) !== "off";
    } catch {
      return !0;
    }
  },
  kr = (e) => {
    try {
      localStorage.setItem(Jf, e ? "on" : "off");
    } catch {}
  },
  Dc = () => (un() ? { quirks: 1 + ((performance.now() | 0) % 9999) } : {}),
  Rc = () => `Stage Quirks: ${un() ? "On" : "Off"}`,
  zf = "skybreak.rift.pf.ultimates",
  En = () => {
    try {
      return localStorage.getItem(zf) === "on";
    } catch {
      return !1;
    }
  },
  xr = (e) => {
    try {
      localStorage.setItem(zf, e ? "on" : "off");
    } catch {}
  },
  Nc = () => (En() ? { ultimates: !0 } : {});
var ws = () => ({ scrap: !0 }),
  Bc = () => `Ultimates: ${En() ? "On" : "Off"}`;
var bs = [
    "linkcord",
    "20xx",
    "projectplus",
    "tessera",
    "discord",
    "friends",
    "reddit",
    "aigamedev",
    "sideproject",
    "hackernews",
    "youtube",
    "tiktok",
    "x",
    "bluesky",
    "instagram",
    "clip",
    "itch",
    "crazygames",
    "poki",
    "newgrounds",
    "smashboards",
    "press",
    "creator",
    "tablet",
  ],
  La = (e) => `from:${e}`,
  Qo = (e) => `played:${e}`;
function Xf(e) {
  let t = "";
  try {
    t = String(new URLSearchParams(e).get("from") || "")
      .trim()
      .toLowerCase();
  } catch {}
  return bs.includes(t) ? t : "";
}
function Zf(e) {
  let t = String(e)
    .replace(/^\?/, "")
    .split("&")
    .filter((n) => !/^from(=|$)/.test(n));
  return t.some(Boolean) ? `?${t.join("&")}` : "";
}
var ks = {
    firstfight: {
      name: "Fight First",
      sides: { new: "Fight first", old: "Age question first" },
      need: 160,
    },
  },
  il = ["in", "play", "again", "stay5", "stay15", "back", "online"],
  ll = (e, t, n) => `ab:${e}:${t}:${n}`,
  Qf = Object.entries(ks).flatMap(([e, { sides: t }]) =>
    Object.keys(t).flatMap((n) => il.map((o) => ll(e, n, o))),
  );
function ep(e) {
  let t = (n) => e.reduce((o, a) => o + (Number(a?.[n]) || 0), 0);
  return Object.entries(ks)
    .map(([n, o]) => {
      let a = Object.entries(o.sides).map(([u, c]) => ({
          side: u,
          name: c,
          ...Object.fromEntries(il.map((h) => [h, t(ll(n, u, h))])),
        })),
        [r, i] = a,
        s = a.every((u) => u.in >= o.need),
        l = null;
      if (s) {
        let u = (r.play + i.play) / (r.in + i.in),
          c =
            Math.abs(r.play / r.in - i.play / i.in) /
            (Math.sqrt(u * (1 - u) * (1 / r.in + 1 / i.in)) || 1);
        l = db(c);
      }
      return { id: n, name: o.name, need: o.need, sides: a, chance: l };
    })
    .filter((n) => n.sides.some((o) => o.in));
}
function db(e) {
  let t = e / Math.SQRT2,
    n = 1 / (1 + 0.3275911 * t);
  return (
    ((((1.061405429 * n - 1.453152027) * n + 1.421413741) * n - 0.284496736) * n + 0.254829592) *
    n *
    Math.exp(-t * t)
  );
}
var jc = [
    "ranked",
    "unranked",
    "direct",
    "duel",
    "crowd",
    "night",
    "crystal",
    "launch",
    "trial",
    "light",
    "squad",
    "run",
    "rival",
    "practice",
  ],
  qc = ["thorn", "bolt", "vesper", "kira", "drakkar", "nova", "crank", "gloop"],
  xs = (e) => `mode:${e}`,
  vs = (e) => `hero:${e}`,
  vr = [1, 5, 15, 30, 60],
  Pc = ["title", "first", "age", "choosing", "fight", "results", "online", "solo", "other"],
  fb = [
    ...vr.map((e) => `stay:${e}`),
    ...Pc.map((e) => `left:${e}`),
    "after:won",
    "after:lost",
    "again:won",
    "again:lost",
    "back:day",
    "back:week",
    "look:start",
    "look:found",
    "look:short",
    "look:long",
    "look:seen",
    "look:taken",
  ],
  pb = ["bot", "friend", "solo", "practice", "person", "house"],
  cl = ["offered", "fight", "asked", "pressed", "drawn", "play"],
  Sr = (e) => `first:${e}`,
  Bx = new Set([
    "visit",
    "new",
    "week",
    "month",
    "phone",
    "computer",
    "app",
    "player",
    "beat",
    "crash",
    "age:over",
    "age:under",
    "kid:joined",
    "kid:lost",
    "kid:direct",
    ...cl.map(Sr),
    ...pb.flatMap((e) => [`start:${e}`, `end:${e}`]),
    ...jc.map(xs),
    ...qc.map(vs),
    ...fb,
    ...Qf,
    ...bs.flatMap((e) => [La(e), Qo(e)]),
  ]),
  jx = 5 * 6e4;
var qx = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
var tp = "skybreak.rift.pf.count",
  mb = 5 * 6e4,
  Tr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }),
  Fc = (e) => {
    let t = new Date(`${e}T12:00:00Z`);
    return (t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)), t.toISOString().slice(0, 10));
  },
  op = (e) => {
    try {
      for (let t = 0; t < e.length; t++) if (/^pf[.-]/.test(e.key(t))) return !1;
      return !0;
    } catch {
      return !1;
    }
  },
  np = {
    title: ["pressscreen", "title"],
    first: ["fightscreen"],
    age: ["agescreen"],
    choosing: ["select", "stagescreen", "matchscreen", "warnscreen"],
    results: ["results"],
    online: ["onlinescreen", "rivalscreen"],
    solo: [
      "soloscreen",
      "coursescreen",
      "swarmscreen",
      "farscreen",
      "trialscreen",
      "lightscreen",
      "squadscreen",
      "runscreen",
    ],
    fight: ["pausemenu", "replaybar"],
  },
  gb = (e) => (e ? Object.keys(np).find((t) => np[t].includes(e)) || "other" : "fight"),
  yb = (e, t) => Math.round((Date.parse(`${t}T12:00:00Z`) - Date.parse(`${e}T12:00:00Z`)) / 864e5);
function ap({
  send: e,
  storage: t,
  first: n = !1,
  now: o = Date.now,
  phone: a = !1,
  app: r = !1,
  from: i = "",
  child: s = () => !1,
  open: l = () => !1,
  admin: u = () => !1,
}) {
  let c = {};
  try {
    c = JSON.parse(t().getItem(tp)) || {};
  } catch {}
  let h = () => {
      try {
        t().setItem(tp, JSON.stringify(c));
      } catch {}
    },
    d = (v, A) => (c[v] === A ? !1 : ((c[v] = A), h(), !0)),
    f = () => {
      ((i = ""), "from" in c && (delete c.from, h()));
    },
    p = () => {
      (s() || c.d !== Tr.format(o())) && f();
    },
    g = (v) => {
      let A = s() ? "" : i;
      (f(), A && (v.push(La(A)), (c.from = A), h()));
    },
    w = () => {
      let v = Tr.format(o()),
        A = [];
      if (!d("d", v)) return A;
      if ((A.push("visit", a ? "phone" : "computer"), r && A.push("app"), n && d("n", 1)))
        (A.push("new"), (c.f = v), h());
      else if (c.f && !s()) {
        let j = yb(c.f, v);
        (j === 1 && A.push("back:day"),
          j >= 1 && j <= 7 && d("r", 1) && A.push("back:week", ...x("back")));
      }
      return (d("w", Fc(v)) && A.push("week"), d("m", v.slice(0, 7)) && A.push("month"), g(A), A);
    },
    S = () => (!c.o && u() && ((c.o = 1), h()), !!c.o),
    m = (v) => {
      v.length && e(v, S());
    },
    T = (v) => (n && !s() && d(`w:${v}`, 1) ? [Sr(v)] : []),
    x = (v, A = !1) =>
      s() && !A
        ? []
        : Object.entries(c.ab || {})
            .filter(([j, M]) => ks[j] && d(`ab:${j}:${v}`, 1))
            .map(([j, M]) => ll(j, M, v)),
    k = "",
    b = 0;
  return {
    side(v, A = "", j = Math.random) {
      let M = Object.keys(ks[v].sides),
        E = c.ab?.[v],
        D = M.includes(A) ? A : E || M[j() < 0.5 ? 0 : 1];
      return (D !== E && ((c.ab = { ...c.ab, [v]: D }), h()), m(x("in")), D);
    },
    opened: () => {
      (m(w()), (i = ""));
    },
    started(v, A = !0, j = "", M = []) {
      let E = w();
      (d("p", Tr.format(o())) && (E.push("player"), c.from && !s() && !l() && E.push(Qo(c.from))),
        l() || f(),
        E.push(
          ...T("play"),
          ...x("play", !0),
          ...(c.g ? x("again") : []),
          ...(v === "person" || v === "house" ? x("online") : []),
        ),
        c.ab && ((c.g = 1), h()),
        A && (E.push(`start:${v}`), j && E.push(xs(j))),
        E.push(...new Set(M.map(vs))),
        k && !s() && E.push(`again:${k}`),
        (k = ""),
        m(E));
    },
    came: (v) => m(T(v)),
    crashed: () => m(["crash"]),
    forget: f,
    word: (v) => {
      let A = [v];
      (v === "age:over" && c.from && c.p === Tr.format(o()) && (A.push(Qo(c.from)), f()), m(A));
    },
    ended(v, A = !0, j = "") {
      let M = A ? [`end:${v}`] : [];
      ((k = j), j && !s() && M.push(`after:${j}`), m(M));
    },
    left(v) {
      !s() && c.d === Tr.format(o()) && d("l", c.d) && m([`left:${gb(v)}`]);
    },
    looked(v, A = 0) {
      s() ||
        m([
          ...(v === "start" ? x("online") : []),
          `look:${v === "quit" ? (A < 3e4 ? "short" : "long") : v}`,
        ]);
    },
    tick(v, A = !1) {
      (c.from && p(), v && d("b", Math.floor(o() / mb)) && m(["beat"]));
      let j = o(),
        M = Tr.format(j),
        E = j - b;
      if (((b = A ? j : 0), !A || s() || E > 2e4 || c.d !== M)) return;
      c.s?.[0] !== M && (c.s = [M, 0]);
      let D = c.s[1];
      ((c.s[1] += E),
        h(),
        m(
          vr
            .filter((R) => D < R * 6e4 && c.s[1] >= R * 6e4)
            .flatMap((R) => [`stay:${R}`, ...(R === 5 || R === 15 ? x(`stay${R}`) : [])]),
        ));
    },
  };
}
var it = (e, t) => e?.[t] || 0;
function wb(e) {
  let t = Math.max(it(e, "start:person"), it(e, "kept:person")),
    n = Math.max(it(e, "start:house"), it(e, "kept:house")),
    o = it(e, "start:bot") + it(e, "start:friend") + it(e, "start:solo");
  return {
    day: e?.day,
    visitors: it(e, "visit"),
    fresh: it(e, "new"),
    back: Math.max(0, it(e, "visit") - it(e, "new")),
    players: it(e, "player"),
    people: t,
    house: n,
    offline: o,
    matches: t + n + o,
    practice: it(e, "start:practice"),
    signups: it(e, "signup:google") + it(e, "signup:email"),
    minutes: it(e, "beat") * 5,
    phone: it(e, "phone"),
    computer: it(e, "computer"),
    app: it(e, "app"),
    crashes: it(e, "crash"),
  };
}
function rp(e) {
  let t = new Map((e.own?.days || []).map((o) => [o.day, o])),
    n = [
      ["start:person", "kept:person"],
      ["start:house", "kept:house"],
    ];
  return {
    ...e,
    now: Math.max(0, e.now - (e.own?.now || 0)),
    days: e.days.map((o) => {
      let a = t.get(o.day) || {},
        r = Object.fromEntries(
          Object.entries(o).map(([i, s]) => [i, i === "day" ? s : Math.max(0, s - it(a, i))]),
        );
      for (let [i, s] of n) {
        let l = Math.max(it(o, i), it(o, s)) - Math.max(it(a, i), it(a, s));
        (i in o || s in o) && ((r[i] = Math.max(0, l)), delete r[s]);
      }
      return r;
    }),
  };
}
var sp = (e) => e.own?.days.find((t) => Object.keys(t).length > 1)?.day || null,
  Ht = (e, t) => e.reduce((n, o) => n + it(o, t), 0),
  bb = (e) => {
    let t = e.slice(-1);
    return bs
      .map((n) => ({
        word: n,
        today: Ht(t, La(n)),
        playedToday: Ht(t, Qo(n)),
        visits: Ht(e, La(n)),
        players: Ht(e, Qo(n)),
      }))
      .filter((n) => n.visits || n.players)
      .sort((n, o) => o.visits - n.visits || o.players - n.players);
  },
  ip = (e, t, n) => {
    let o = e.slice(-1);
    return t
      .map((a) => ({ word: a, today: Ht(o, n(a)), all: Ht(e, n(a)) }))
      .filter((a) => a.all)
      .sort((a, r) => r.all - a.all);
  },
  kb = (e) => ip(e, jc, xs),
  xb = (e) => ip(e, qc, vs);
function vb(e) {
  let t = e.findIndex((a) => cl.some((r) => it(a, Sr(r))));
  if (t < 0) return null;
  let n = e.slice(t + 1).length ? e.slice(t + 1) : e.slice(t),
    o = Ht(n, "new");
  return o
    ? { since: n[0].day, came: o, steps: cl.map((a) => ({ step: a, n: Ht(n, Sr(a)) })) }
    : null;
}
function Sb(e) {
  let t = e.findIndex((a) => vr.some((r) => it(a, `stay:${r}`)) || it(a, "left:title"));
  if (t < 0) return null;
  let n = e.slice(t + 1).length ? e.slice(t + 1) : e.slice(t),
    o = (a) => Ht(n, a);
  return {
    since: n[0].day,
    visits: o("visit"),
    fresh: o("new"),
    stay: vr.map((a) => ({ min: a, n: o(`stay:${a}`) })),
    left: Pc.map((a) => ({ word: a, n: o(`left:${a}`) }))
      .filter((a) => a.n)
      .sort((a, r) => r.n - a.n),
    won: [o("after:won"), o("again:won")],
    lost: [o("after:lost"), o("again:lost")],
    day: o("back:day"),
    week: o("back:week"),
    look: {
      start: o("look:start"),
      found: o("look:found"),
      short: o("look:short"),
      long: o("look:long"),
      seen: o("look:seen"),
      taken: o("look:taken"),
    },
  };
}
function lp(e) {
  let t = e.days.map(wb),
    n = t[t.length - 1],
    o = t[t.length - 2] || null,
    a = e.days[e.days.length - 1].day,
    r = e.days.filter((h) => h.day >= Fc(a)),
    i = e.days.filter((h) => h.day.slice(0, 7) === a.slice(0, 7)),
    s = e.days.find((h) => h.visit)?.day || null,
    l = Ht(t, "visitors"),
    u = Ht(i, "age:over") + Ht(i, "age:under");
  return {
    kids: u
      ? {
          asked: u,
          under: Ht(i, "age:under"),
          joined: Ht(i, "kid:joined"),
          lost: Ht(i, "kid:lost"),
          refused: Ht(i, "kid:refused"),
          broken: Ht(i, "kid:direct"),
        }
      : null,
    first: vb(e.days),
    keeps: Sb(e.days),
    tests: ep(e.days),
    modes: kb(e.days),
    heroes: xb(e.days),
    sources: bb(e.days),
    days: t,
    today: n,
    before: o && s && o.day >= s ? o : null,
    now: e.now,
    began: s,
    week: Ht(r, "week"),
    month: Ht(i, "month"),
    phones: l ? Math.round((100 * Ht(t, "phone")) / l) : null,
    codes: e.codes,
  };
}
function cp(e) {
  if (e <= 4) return 4;
  let t = 10 ** Math.floor(Math.log10(e));
  for (let n of [1, 2, 4, 5, 10]) if (n * t >= e && Number.isInteger((n * t) / 2)) return n * t;
  return 10 * t;
}
var Ro = (e, t) =>
  new Date(`${e}T12:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    ...(t ? { weekday: "long" } : {}),
  });
var jn = (e) => document.getElementById(e),
  hp = "skybreak.rift.pf.lore",
  hl = (e) => /#\d{1,2}$/.test(e || "");
function up({ show: e, call: t, asked: n, me: o = () => null }) {
  let a = () => {
      if (hl(o()?.code)) return !0;
      try {
        return (
          localStorage.getItem(hp) === "1" || localStorage.getItem("skybreak.rift.pf.stats") === "1"
        );
      } catch {
        return !1;
      }
    },
    r = null,
    i = !1,
    s = () => {
      jn("loreopen").hidden = !a();
    };
  (s(),
    new MutationObserver(() => {
      jn("title").hidden || s();
    }).observe(jn("title"), { attributes: !0, attributeFilter: ["hidden"] }));
  async function l() {
    if (!i) {
      ((i = !0),
        e("lorescreen"),
        (jn("loresay").textContent = "Loading..."),
        (jn("loreroom").hidden = !0));
      try {
        let [{ makeRoom: u }, c] = await Promise.all([import("./stories.js"), t({ op: "get" })]);
        ((r = u(jn("loreroom"), c, {
          save: (h) => t({ op: "say", ...h }),
          world: () => t({ op: "world" }),
        })),
          (jn("loresay").textContent = ""),
          (jn("loreroom").hidden = !1),
          r.start());
        try {
          localStorage.setItem(hp, "1");
        } catch {}
        jn("loreopen").hidden = !1;
      } catch (u) {
        jn("loresay").textContent = [
          "no-identity",
          "not-allowed",
          "unknown-code",
          "bad-signature",
        ].includes(u.error)
          ? "Only the owner's account can see this page. Sign in on the Online screen, then open it again."
          : "The story didn't load. Try again in a moment.";
      } finally {
        i = !1;
      }
    }
  }
  return (
    (jn("loreopen").onclick = l),
    (jn("loreback").onclick = () => {
      r?.back?.() || e("title");
    }),
    n && l(),
    { open: l }
  );
}
var Nt = (e) => document.getElementById(e),
  Wc = "skybreak.rift.pf.stats",
  dp = "skybreak.rift.pf.stats.whose",
  et = (e, t, n) => {
    let o = document.createElement(e);
    return (t && (o.className = t), n !== void 0 && (o.textContent = n), o);
  },
  _t = (e) => Number(e).toLocaleString("en-US"),
  fp = (e) => {
    if (e?.admin || hl(e?.code)) return !0;
    try {
      return localStorage.getItem(Wc) === "1";
    } catch {
      return !1;
    }
  },
  Tb = [
    ["all", "Everyone"],
    ["others", "Without Admins"],
  ],
  Cb = [
    {
      title: "Visitors a Day",
      parts: [
        ["back", "Returning", 1],
        ["fresh", "New", 2],
      ],
    },
    { title: "Players a Day", parts: [["players", "Played something", 1]] },
    {
      title: "Matches a Day",
      parts: [
        ["people", "Online, against people", 1],
        ["house", "Online, against AI", 2],
        ["offline", "Offline", 3],
      ],
    },
    { title: "Sign-ups a Day", parts: [["signups", "New accounts", 1]] },
  ],
  Ab = {
    offered: "Saw the Fight button",
    fight: "Pressed it",
    asked: "Saw the age question",
    pressed: "Answered it",
    play: "Began a fight or practice",
  },
  Mb = {
    ranked: "Ranked",
    unranked: "Unranked",
    direct: "Direct",
    duel: "Duel, offline",
    crowd: "Free for All and Teams",
    night: "Night Watch",
    crystal: "Crystal Break",
    launch: "Star Launch",
    trial: "Trials",
    light: "Last Light",
    squad: "Squad Battle",
    run: "Shard Run",
    rival: "A visiting hero",
    practice: "Practice and lessons",
  };
function No(e, t, n, o = Math.max(...t.map((a) => a[1]))) {
  let a = et("section", "stchart stbars");
  a.append(et("h3", "", e));
  for (let [r, i, s] of t) {
    let l = et("div"),
      u = et("i"),
      c = et("u");
    ((c.style.width = `${o ? 100 * Math.min(1, i / o) : 0}%`),
      u.append(c),
      l.append(et("span", "", r), u, et("b", "", _t(i)), et("small", "", s)),
      a.append(l));
  }
  return (n && a.append(et("p", "", n)), a);
}
var qn = (e, t) => (t ? `${Math.round((100 * e) / t)}%` : ""),
  Eb = {
    title: "On the title screen",
    first: "At the first Fight button",
    age: "At the age question",
    choosing: "While choosing",
    fight: "In a fight",
    results: "On the results",
    online: "On the Online screen",
    solo: "In the Solo menus",
    other: "Somewhere else",
  },
  $b = {
    in: "Newcomers",
    play: "Began a match",
    again: "Began a second match",
    stay5: "Stayed 5 minutes",
    stay15: "Stayed 15 minutes",
    back: "Back within a week",
    online: "Looked for a match online",
  };
function Ob(e) {
  return e.flatMap((t) =>
    t.sides.map((n) =>
      No(
        `Test: ${n.name}`,
        il.map((o) => [$b[o], n[o], qn(n[o], n.in)]),
        t.chance === null
          ? `Too early to compare. Each side needs ${t.need} newcomers.`
          : t.chance < 0.05
            ? "The gap in who began a match is unlikely to be chance."
            : "The gap in who began a match could be chance.",
        n.in,
      ),
    ),
  );
}
function Lb(e) {
  if (!e) return [];
  let t = `Since ${Ro(e.since)}.`,
    n = [];
  e.visits &&
    n.push(
      No(
        "How Long They Stay",
        [
          ["All visits", e.visits, "100%"],
          ...e.stay.map((r) => [
            `${r.min} ${r.min === 1 ? "minute" : "minutes"} or more`,
            r.n,
            qn(r.n, e.visits),
          ]),
        ],
        t,
        e.visits,
      ),
    );
  let o = e.left.reduce((r, i) => r + i.n, 0);
  o &&
    n.push(
      No(
        "Where Visits End",
        e.left.map((r) => [Eb[r.word], r.n, qn(r.n, o)]),
        `The first time each day. ${t}`,
      ),
    );
  let a = [
    ["After a win", ...e.won],
    ["After a loss", ...e.lost],
  ].filter((r) => r[1]);
  return (
    a.length &&
      n.push(
        No(
          "They Play Another Match",
          a.map(([r, i, s]) => [r, s, qn(s, i)]),
          `Out of ${_t(e.won[0])} wins and ${_t(e.lost[0])} losses. ${t}`,
          Math.max(e.won[0], e.lost[0]),
        ),
      ),
    e.fresh &&
      n.push(
        No(
          "They Come Back",
          [
            ["Came for the first time", e.fresh, "100%"],
            ["Back the next day", e.day, qn(e.day, e.fresh)],
            ["Back within a week", e.week, qn(e.week, e.fresh)],
          ],
          `${t} The newest visitors still have time to come back.`,
          e.fresh,
        ),
      ),
    e.look.start &&
      n.push(
        No(
          "Searches Online",
          [
            ["Began a search", e.look.start, "100%"],
            ["Found somebody", e.look.found, qn(e.look.found, e.look.start)],
            ["Gave up within 30 seconds", e.look.short, qn(e.look.short, e.look.start)],
            ["Gave up later", e.look.long, qn(e.look.long, e.look.start)],
          ],
          `AI players count as somebody. ${t}`,
          e.look.start,
        ),
      ),
    e.look.seen &&
      n.push(
        No(
          "Called Over From a Match Offline",
          [
            ["Saw that somebody is searching", e.look.seen, "100%"],
            ["Went to battle them", e.look.taken, qn(e.look.taken, e.look.seen)],
          ],
          t,
          e.look.seen,
        ),
      ),
    n
  );
}
function Ib({ title: e, parts: t }, n) {
  let o = et("section", "stchart"),
    a = cp(Math.max(...n.map((c) => t.reduce((h, [d]) => h + c[d], 0)))),
    r = et("div", "stplot"),
    i = et("div", "sttip");
  if (((i.hidden = !0), o.append(et("h3", "", e)), t.length > 1)) {
    let c = et("p", "stlegend");
    for (let [, h, d] of t) {
      let f = et("span", "", h);
      ((f.dataset.c = d), c.append(f));
    }
    o.append(c);
  }
  for (let c of [a, a / 2, 0]) {
    let h = et("i", "stgrid", _t(c));
    ((h.style.bottom = `${(100 * c) / a}%`), r.append(h));
  }
  let s = et("div", "stcols"),
    l = (c, h) => {
      (i.replaceChildren(
        et("b", "", Ro(c.day, !0)),
        ...t.map(([p, g]) => {
          let w = et("span", "", g);
          return (w.append(et("strong", "", _t(c[p]))), w);
        }),
      ),
        (i.hidden = !1));
      let d = h.offsetLeft + h.offsetWidth / 2,
        f = i.offsetWidth;
      i.style.left = `${Math.max(0, Math.min(s.offsetWidth - f, d - f / 2))}px`;
    };
  (n.forEach((c) => {
    let h = et("button", "stcol");
    h.setAttribute(
      "aria-label",
      `${Ro(c.day, !0)}: ${t.map(([d, f]) => `${f} ${c[d]}`).join(", ")}`,
    );
    for (let [d, , f] of t)
      if (c[d]) {
        let p = et("i");
        ((p.dataset.c = f), (p.style.height = `${(100 * c[d]) / a}%`), h.append(p));
      }
    ((h.onpointerenter = h.onfocus = h.onclick = () => l(c, h)), s.append(h));
  }),
    (s.onpointerleave = () => {
      i.hidden = !0;
    }),
    r.append(s, i));
  let u = et("p", "stends");
  return (u.append(et("span", "", Ro(n[0].day)), et("span", "", "Today")), o.append(r, u), o);
}
function pp({ show: e, load: t, asked: n, me: o = () => null }) {
  let a = !1,
    r = null,
    i = "all";
  try {
    localStorage.getItem(dp) === "others" && (i = "others");
  } catch {}
  Nt("statswhose").replaceChildren(
    ...Tb.map(([h, d]) => {
      let f = et("button", "", d);
      return (
        (f.type = "button"),
        (f.dataset.whose = h),
        (f.onclick = () => {
          i = h;
          try {
            localStorage.setItem(dp, h);
          } catch {}
          r && u(r);
        }),
        f
      );
    }),
  );
  let s = () => {
      if (hl(o()?.code)) return !0;
      try {
        return localStorage.getItem(Wc) === "1";
      } catch {
        return !1;
      }
    },
    l = () => {
      Nt("statsopen").hidden = !s();
    };
  (l(),
    new MutationObserver(() => {
      Nt("title").hidden || l();
    }).observe(Nt("title"), { attributes: !0, attributeFilter: ["hidden"] }));
  function u(h) {
    r = h;
    for (let b of Nt("statswhose").children)
      (b.classList.toggle("on", b.dataset.whose === i),
        b.setAttribute("aria-pressed", String(b.dataset.whose === i)));
    let d = sp(h);
    ((Nt("statsapart").textContent =
      i === "all"
        ? ""
        : d
          ? `Admins are left out from ${Ro(d)} on. Before that, their visits can't be told apart and are still in these numbers.`
          : "No Admin has been counted apart yet, so these are the numbers of everyone."),
      (Nt("statsapart").hidden = i === "all"));
    let f = lp(i === "all" ? h : rp(h)),
      p = f.today,
      g = f.before,
      w = (b, v, A, j) => {
        let M = et("div");
        return (
          M.append(
            et("small", "", b),
            et("b", "", _t(v)),
            et("span", "", A !== void 0 && g ? `${_t(A)} yesterday` : j || ""),
          ),
          M
        );
      };
    (Nt("statstiles").replaceChildren(
      w("Playing Now", f.now, void 0, "last 5 to 10 minutes"),
      w("Visitors Today", p.visitors, g?.visitors),
      w("New Visitors", p.fresh, g?.fresh),
      w("Players", p.players, g?.players),
      w("Matches", p.matches, g?.matches),
      w("Sign-ups", p.signups, g?.signups),
    ),
      (Nt("statsmore").textContent = [
        `This week: ${_t(f.week)} visitors`,
        `This month: ${_t(f.month)}`,
        `Played today: about ${_t(p.minutes)} minutes`,
        `Crashes today: ${_t(p.crashes)}`,
        ...(f.phones === null ? [] : [`${f.phones}% on phones`]),
        ...(f.kids
          ? [
              `Under 13 this month: ${_t(f.kids.under)} of ${_t(f.kids.asked)} asked, ${_t(f.kids.joined)} of ${_t(f.kids.joined + f.kids.lost)} online matches connected, ${_t(f.kids.refused)} requests refused`,
            ]
          : []),
        ...(f.kids?.broken
          ? [`CHECK NOW: ${_t(f.kids.broken)} matches under 13 went around the relay`]
          : []),
      ].join("  \xB7  ")));
    let S = (b, v, A) =>
        v.length
          ? [
              No(
                b,
                v.map((j) => [A(j.word), j.all, `${_t(j.today)} today`]),
                "Matches begun, last 30 days.",
              ),
            ]
          : [],
      m = f.first,
      T = (b) => m.steps.find((v) => v.step === b)?.n || 0;
    Nt("statscharts").replaceChildren(
      ...Ob(f.tests),
      ...(m
        ? [
            No(
              "First Visits, Step by Step",
              [
                ["Came for the first time", m.came, "100%"],
                ...Object.entries(Ab).map(([b, v]) => [v, T(b), qn(T(b), m.came)]),
              ],
              `Since ${Ro(m.since)}. The 3D picture was ready for ${qn(T("drawn"), m.came)}.`,
              m.came,
            ),
          ]
        : []),
      ...Cb.map((b) => Ib(b, f.days)),
      ...Lb(f.keeps),
      ...S("What They Play", f.modes, (b) => Mb[b]),
      ...S("Heroes They Pick", f.heroes, (b) => ce[b].name),
    );
    let x = [
        "Day",
        "Visitors",
        "New",
        "Players",
        "Matches",
        "People",
        "AI",
        "Offline",
        "Practice",
        "Sign-ups",
        "Minutes",
        "Crashes",
      ],
      k = (b, v) => {
        let A = et("tr");
        return (A.append(...b.map((j) => et(v, "", typeof j == "number" ? _t(j) : j))), A);
      };
    (Nt("statstable").replaceChildren(
      k(x, "th"),
      ...[...f.days]
        .reverse()
        .map((b) =>
          k(
            [
              Ro(b.day),
              b.visitors,
              b.fresh,
              b.players,
              b.matches,
              b.people,
              b.house,
              b.offline,
              b.practice,
              b.signups,
              b.minutes,
              b.crashes,
            ],
            "td",
          ),
        ),
    ),
      (Nt("statsfrom").hidden = !f.sources.length),
      Nt("statssources").replaceChildren(
        k(
          ["Source", "Visitors Today", "Players Today", "Visitors, 30 Days", "Players, 30 Days"],
          "th",
        ),
        ...f.sources.map((b) => k([b.word, b.today, b.playedToday, b.visits, b.players], "td")),
      ),
      (Nt("statssay").textContent = f.began
        ? `Counted since ${Ro(f.began)}. Online matches go back further. Days change at midnight Pacific time.`
        : "Counting has just begun."));
  }
  async function c() {
    if (!a) {
      ((a = !0),
        e("statsscreen"),
        (Nt("statssay").textContent = "Loading..."),
        (Nt("statsbody").hidden = !0));
      try {
        let h = await t();
        ((Nt("statsbody").hidden = !1), u(h));
        try {
          localStorage.setItem(Wc, "1");
        } catch {}
        Nt("statsopen").hidden = !1;
      } catch (h) {
        Nt("statssay").textContent = [
          "no-identity",
          "not-allowed",
          "unknown-code",
          "bad-signature",
        ].includes(h.error)
          ? "Only the owner's account can see this page. Sign in on the Online screen, then open it again."
          : "The numbers didn't load. Try again in a moment.";
      } finally {
        a = !1;
      }
    }
  }
  return (
    (Nt("statsopen").onclick = c),
    (Nt("statsback").onclick = () => e("title")),
    (Nt("statsagain").onclick = c),
    n && c(),
    { open: c }
  );
}
var Gc = ["Stand", "Shield", "Jump", "Attack", "Shoot"],
  Hc = ["None", "Toward You", "Away", "Random"];
function ul(e, t, n) {
  let o = e.f[1],
    a = e.f[0],
    r = { x: 0, y: 0, cx: 0, cy: 0, b: 0 },
    i = a.x < o.x ? -1 : 1;
  if (o.st === "revive") return (o.t > 40 && (r.y = -1), r);
  if (o.st === "down" || o.st === "lying") {
    if (o.t > 26) {
      let s = Math.floor(e.frame / 40) % 4;
      s === 0 ? (r.y = 1) : s === 1 ? (r.b = ve.A) : (r.x = s === 2 ? i : -i);
    }
    return r;
  }
  if (
    (o.tumble &&
      o.air &&
      o.vy + o.ky < 0 &&
      o.y < 10 &&
      Math.floor(e.frame / 60) % 2 === 0 &&
      (r.b = ve.L),
    o.st === "hurt" || o.hitlag > 0)
  ) {
    let s = [0, 1, -1][(Math.floor(o.pct) * 7 + Math.floor(e.frame / 40)) % 3];
    return ((r.x = n === 1 ? i : n === 2 ? -i : n === 3 ? s : 0), r);
  }
  if (o.st === "ledge") {
    if (o.t > 24) {
      let s = Math.floor(e.frame / 40) % 4;
      s === 0 ? (r.x = -Math.sign(o.x)) : (r.b = [0, ve.L, ve.A, ve.X][s]);
    }
    return r;
  }
  if (o.air && Math.abs(o.x) > 60 && (o.st === "tumble" || o.st === "fall" || o.st === "airjump"))
    return (
      (r.x = o.x > 0 ? -1 : 1),
      o.vy < 0 &&
        e.frame % 2 &&
        (o.y < -20 || (o.y < 5 && Math.abs(o.x) > Be[e.map].half + 14)) &&
        (r.b = ve.X),
      r
    );
  if (
    (t === 1 && !o.air && (r.b = ve.L),
    t === 2 && e.frame % 90 < 3 && (r.b = ve.X),
    t === 4 &&
      !o.air &&
      (o.st === "bow" || o.st === "spool"
        ? (r.b = o.t < 60 ? ve.B : 0)
        : o.st === "wait" &&
          ((a.x - o.x) * o.face < 0 ? (r.x = i * 0.5) : e.frame % 80 === 0 && (r.b = ve.B))),
    t === 3)
  ) {
    let s = Math.abs(a.x - o.x),
      l = e.frame % 50;
    if (o.on >= 0 && !a.air && a.y < o.y - 5) return (e.frame % 20 < 6 && (r.y = -1), r);
    if (o.on !== a.on && !a.air && a.y > o.y + 5 && s < 16)
      return ((o.air ? o.vy < 0.4 && o.jumps : e.frame % 30 < 8) && (r.b = ve.X), r);
    o.st === "wait" && (a.x - o.x) * o.face < 0
      ? (r.x = i * 0.5)
      : s > 14 && !o.air
        ? (r.x = i * 0.6625)
        : l === 0 && (r.b = ve.A);
  }
  return r;
}
var Db = [
    ["dashdance", "Dash Dance", "Flick left and right while dashing."],
    ["pivot", "Pivot Attack", "Dash, flick back for an instant, then attack or grab."],
    ["moonwalk", "Moonwalk", "Dash, then roll the stick to the other side to glide backward."],
    ["shieldstop", "Shield Stop", "Shield while running to stop on the spot."],
    ["jcgrab", "Jump-Canceled Grab", "Dash, jump, then grab right away."],
    ["jcusmash", "Jump-Canceled Up Smash", "Dash, jump, then up smash right away."],
    ["boostgrab", "Boost Grab", "Dash attack, then grab right away for extra reach."],
    ["wavedash", "Wavedash", "Jump, then air dodge diagonally into the ground."],
    ["wavesmash", "Wavesmash", "Wavedash, then use a smash attack while sliding."],
    ["waveland", "Waveland", "Air dodge into the floor or a platform as you come down."],
    ["lcancel", "L-cancel", "Press shield just before landing an air attack."],
    ["shffl", "SHFFL", "Short hop, air attack, fast fall, then L-cancel."],
    ["autocancel", "Auto-Cancel", "Land at the very start or end of an air attack."],
    ["softland", "No-Impact Landing", "Reach a platform at the very top of your jump."],
    ["edgecancel", "Edge Cancel", "Slide off an edge as you land."],
    ["shielddrop", "Shield Drop", "On a platform, shield, then tilt down slightly."],
    ["oos", "Out of Shield", "Shield, jump, then up smash or air attack."],
    ["powershield", "Powershield", "Raise your shield just as an attack arrives."],
    ["ledgehop", "Ledge Hop", "Let go of the ledge, jump, then attack."],
    ["ledgedash", "Ledgedash", "Let go of the ledge, jump, then air dodge onto the stage."],
    ["haxdash", "Haxdash", "Ledgedash, then slide off and grab the ledge again."],
    ["tech", "Tech", "Press shield just before you hit the floor or a wall."],
    ["jabreset", "Jab Reset", "Hit a downed opponent with a weak attack."],
    ["jcthrow", "Jump-Canceled Throw", "Dash, jump, then throw the bomb right away.", "thorn"],
    ["shieldthrow", "Shield Throw", "While holding a bomb, shield, then attack.", "thorn"],
    [
      "dodgethrow",
      "Air Dodge Throw",
      "While holding a bomb, air dodge, then attack right away.",
      "thorn",
    ],
    ["bombdrop", "Bomb Drop", "While holding a bomb in midair, press grab.", "thorn"],
    ["bombsmash", "Bomb Smash", "Hit a bomb with a weak attack.", "thorn"],
    ["zair", "Air Dodge Hookshot", "Air dodge, then grab right away.", "thorn"],
    ["walljump", "Wall Jump", "Touch the side of the stage, then flick away from it.", "kira"],
    [
      "floatcancel",
      "Float Cancel",
      "Hold down and jump to hover, attack, then let go to land.",
      "nova",
    ],
  ],
  dl = (e) => Db.filter((t) => !t[3] || t[3] === e),
  Uc = new Set(["dash", "run", "runbrake"]),
  Rb = new Set(["nair", "fair", "bair", "uair", "dair"]),
  gp = new Set(["fsmash", "usmash", "dsmash"]),
  Nb = new Set([...gp, "jab1", "ftilt", "utilt", "dtilt", "grab"]),
  mp = {
    lcancel: "lcancel",
    autocancel: "autocancel",
    softland: "softland",
    slipped: "edgecancel",
    tech: "tech",
    walljump: "walljump",
  };
function yp() {
  let e = null,
    t = [],
    n = [],
    o = 0,
    a = -99,
    r = !1,
    i = !1,
    s = -99,
    l = !1,
    u = -99;
  return (c) => {
    let h = c.f[0],
      d = c.f[1],
      f = [];
    o++;
    let p = { st: h.st, t: h.t, face: h.face, foe: d.st, soft: h.soft };
    if (e) {
      let S = h.st !== e.st || h.t < e.t,
        m = t.length > 1 ? t[t.length - 2] : "";
      if (S) {
        let T = e.st;
        (T === "jumpsquat" &&
          ((u = o),
          h.st === "grab" && Uc.has(m) && f.push("jcgrab"),
          h.st === "usmash" &&
            f.push(m === "guard" || m === "guardoff" ? "oos" : Uc.has(m) ? "jcusmash" : ""),
          h.st === "toss" && Uc.has(m) && f.push("jcthrow")),
          T === "turn" && e.t <= 3 && m === "dash" && Nb.has(h.st) && f.push("pivot"),
          h.st === "dash" &&
            ((n = [...n.filter((x) => o - x[0] < 40), [o, h.face]]),
            n.length > 2 &&
              n.slice(-3).every((x, k, b) => !k || x[1] !== b[k - 1][1]) &&
              f.push("dashdance")),
          h.st === "guard" && (T === "dash" || T === "run") && f.push("shieldstop"),
          h.st === "dashgrab" && T === "dashattack" && f.push("boostgrab"),
          (T === "guard" || T === "guardstun") && h.air && h.st === "fall" && f.push("shielddrop"),
          h.st === "toss" &&
            ((T === "guard" || T === "guardoff") && f.push("shieldthrow"),
            T === "airdodge" && f.push("dodgethrow")),
          h.st === "hookair" && T === "airdodge" && f.push("zair"),
          gp.has(h.st) && o - a < 14 && f.push("wavesmash"),
          Rb.has(h.st) &&
            ((i = !1),
            t.includes("guard") && t.slice(-4).includes("jumpsquat") && f.push("oos"),
            t.slice(-3).includes("ledge") && f.push("ledgehop")),
          h.st === "ledge" && ((s = o), (l = !1)),
          h.st === "catch" && l && o - s < 60 && f.push("haxdash"),
          t.push(h.st),
          t.length > 6 && t.shift(),
          ["wait", "land", "walk"].includes(h.st) && (t = [h.st]));
      }
      (h.st === "dash" && h.gx * h.face < -0.25 && f.push("moonwalk"),
        d.st === "reset" && e.foe !== "reset" && f.push("jabreset"));
    } else t.push(h.st);
    for (let S of c.events)
      if ((S.type === "powershield" && S.who === 1 && f.push("powershield"), S.who === 0)) {
        if (
          (S.type === "hop" && (r = !S.full),
          S.type === "fastfall" && (i = !0),
          S.type === "knock" && f.push("bombsmash"),
          S.type === "wavedash" &&
            ((a = o),
            (l = o - s < 60),
            f.push(
              S.safe ? "ledgedash" : o - u < 7 && !t.includes("airjump") ? "wavedash" : "waveland",
            )),
          S.type === "lcancel")
        ) {
          if (!S.ok) continue;
          r && i && f.push("shffl");
        }
        (S.type === "autocancel" && e?.soft && f.push("floatcancel"),
          mp[S.type] && f.push(mp[S.type]));
      }
    let g = c.items.find((S) => S.type === "bomb" && S.who === 0);
    (g &&
      p.air !== !1 &&
      h.air &&
      e &&
      e.held &&
      g.st === "fly" &&
      h.st !== "toss" &&
      !g.still &&
      f.push("bombdrop"),
      (p.held = !!g && g.st === "held"),
      (e = p));
    let w = dl(h.ch);
    return [...new Set(f)].filter((S) => S && w.some((m) => m[0] === S));
  };
}
var wp = {
    l: "Tab",
    left: "Digit2",
    down: "Digit3",
    right: "Digit4",
    modx: "KeyC",
    mody: "KeyV",
    r: "Digit8",
    y: "Digit9",
    b: "KeyI",
    x: "KeyO",
    z: "KeyP",
    up: "BracketLeft",
    a: "KeyM",
    cup: "KeyJ",
    cleft: "KeyN",
    cright: "Comma",
    cdown: "Space",
    ls: "KeyL",
    t: "Digit1",
  },
  ea = {
    l: "L",
    left: "\u25C0",
    down: "\u25BC",
    right: "\u25B6",
    modx: "ModX",
    mody: "ModY",
    r: "R",
    y: "Y",
    b: "B",
    x: "X",
    z: "Z",
    up: "\u25B2",
    a: "A",
    cup: "C\u25B2",
    cleft: "C\u25C0",
    cright: "C\u25B6",
    cdown: "C\u25BC",
    ls: "LS",
    t: "Taunt",
  },
  Cr = (e) => (e.code === "MetaLeft" || e.code === "MetaRight" ? "Meta" : e.code),
  rn = (e) =>
    ({
      Meta: "Cmd",
      Backquote: "`",
      CapsLock: "Caps",
      Tab: "Tab",
      Space: "Space",
      BracketLeft: "[",
      BracketRight: "]",
      Comma: ",",
      Period: ".",
      Slash: "/",
      Semicolon: ";",
      Quote: "'",
      Minus: "-",
      Equal: "=",
      Backslash: "\\",
      ShiftLeft: "L Shift",
      ShiftRight: "R Shift",
      AltLeft: "L Alt",
      AltRight: "R Alt",
      ControlLeft: "L Ctrl",
      ControlRight: "R Ctrl",
      ArrowUp: "\u2191",
      ArrowDown: "\u2193",
      ArrowLeft: "\u2190",
      ArrowRight: "\u2192",
    })[e] || e.replace(/^Key|^Digit/, "").replace(/^Numpad/, "Num "),
  Bb = new Set(["left", "right", "up", "down", "modx", "mody", "l", "r", "ls"]);
function bp() {
  let e = new Set(),
    t = new Set(),
    n = [],
    o = "up",
    a = "right",
    r = !1,
    i = 4,
    s = (u, c) => {
      n.push([u, c]);
      let h = n.filter((d) => d[0] === u);
      h.length > i && (n = n.filter((d) => d !== h[0] && d !== h[1]));
    };
  function l(u, c) {
    if (c) {
      (t.add(u),
        (u === "up" || u === "down") && (o = u),
        (u === "left" || u === "right") && ((a = u), t.has("left") && t.has("right") && (r = !0)),
        u === "modx" && (r = !1));
      return;
    }
    (t.delete(u), (u === "left" || u === "right" || u === "modx") && (r = !1));
  }
  return {
    held: e,
    press(u) {
      (e.has(u) && s(u, !1), e.add(u), s(u, !0));
    },
    release(u) {
      e.delete(u) && s(u, !1);
    },
    clear() {
      (e.clear(), t.clear(), (n = []), (r = !1));
    },
    commandUp(u) {
      for (let c of [...e]) (u > 200 || !Bb.has(c)) && this.release(c);
    },
    read() {
      let u = new Set(),
        c = [];
      for (let v of n) {
        if (u.has(v[0])) {
          c.push(v);
          continue;
        }
        (u.add(v[0]), l(...v));
      }
      n = c;
      let h = (v) => t.has(v),
        d = h(o) ? o : null,
        f = h(a) ? a : null,
        p = !(r && !d),
        g = h("modx") && !h("mody") && p,
        w = h("mody") && !h("modx") && p,
        S = h("l") || h("r") || h("ls"),
        m = 0,
        T = 0;
      (d && f
        ? S
          ? ([m, T] = g
              ? [0.6375, 0.375]
              : w
                ? d === "up"
                  ? [0.475, 0.875]
                  : [0.5, 0.85]
                : [0.7, d === "up" ? 0.7 : 0.6875])
          : ([m, T] = g ? [0.7375, 0.3125] : w ? [0.3125, 0.7375] : [0.7, 0.7])
        : d
          ? (T = g ? 0.5375 : w ? 0.7375 : 1)
          : f && (m = g ? 0.6625 : w ? 0.3375 : 1),
        f === "left" && (m = -m),
        d === "down" && (T = -T));
      let x = (h("cright") ? 1 : 0) - (h("cleft") ? 1 : 0),
        k = (h("cup") ? 1 : 0) - (h("cdown") ? 1 : 0),
        b =
          (h("a") ? ve.A : 0) |
          (h("b") ? ve.B : 0) |
          (h("x") ? ve.X : 0) |
          (h("y") ? ve.Y : 0) |
          (h("z") ? ve.Z : 0) |
          (h("l") ? ve.L : 0) |
          (h("r") ? ve.R : 0) |
          (h("ls") ? ve.LS : 0) |
          (h("t") ? ve.T : 0);
      return { x: m, y: T, cx: x, cy: k, b };
    },
  };
}
var Ar = (() => {
  try {
    return !Object.keys(localStorage).some((e) => e.startsWith("pf"));
  } catch {
    return !1;
  }
})();
var kp = {},
  Mr = (e, t, ...n) => {
    for (let o of n) {
      let [a, r] = Array.isArray(o) ? o : [o, 1];
      ((kp[a] = [t, e, r]), (t += r));
    }
  },
  Kc = (e) => [...e].map((t) => `Key${t}`);
Mr(0, 0, "Backquote", ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((e) => `Digit${e}`), "Minus", "Equal", [
  "Backspace",
  2,
]);
Mr(1, 0, ["Tab", 1.5], ...Kc("QWERTYUIOP"), "BracketLeft", "BracketRight", ["Backslash", 1.5]);
Mr(2, 0, ["CapsLock", 1.75], ...Kc("ASDFGHJKL"), "Semicolon", "Quote", ["Enter", 2.25]);
Mr(3, 0, ["ShiftLeft", 2.25], ...Kc("ZXCVBNM"), "Comma", "Period", "Slash", ["ShiftRight", 2.75]);
Mr(3, 16.5, "ArrowUp");
Mr(4, 15.5, "ArrowLeft", "ArrowDown", "ArrowRight");
var xp = 18.5,
  vp = 5,
  jb = (e) =>
    e
      ? [
          ["ControlLeft", 0, 1.25],
          ["AltLeft", 1.25, 1.25],
          ["Meta", 2.5, 1.25],
          ["Space", 3.75, 5.75],
          ["Meta", 9.5, 1.25],
          ["AltRight", 10.75, 1.25],
        ]
      : [
          ["ControlLeft", 0, 1.25],
          ["Meta", 1.25, 1.25],
          ["AltLeft", 2.5, 1.25],
          ["Space", 3.75, 6.25],
          ["AltRight", 10, 1.25],
          ["ControlRight", 11.25, 1.25],
        ],
  fl = new Set(["Escape", "CapsLock", "ControlLeft", "ControlRight", "Backspace", "Fn"]);
function Sp(e, t) {
  let n = [
      ...Object.entries(kp).map(([a, [r, i, s]]) => [a, r, i, s]),
      ...jb(t).map(([a, r, i]) => [a, r, 4, i]),
    ],
    o = new Set(n.map((a) => a[0]));
  return (
    Object.values(e)
      .filter((a) => !o.has(a))
      .forEach((a, r) => n.push([a, r * 1.5, 5.25, 1.5])),
    n
  );
}
var Er = {
    l: "Shield",
    left: "Left",
    down: "Down",
    right: "Right",
    modx: "Tilt",
    mody: "Tilt Up",
    r: "Shield",
    y: "Jump",
    b: "Special",
    x: "Jump",
    z: "Grab",
    up: "Up",
    a: "Attack",
    cup: "Smash Up",
    cleft: "Smash Left",
    cright: "Smash Right",
    cdown: "Smash Down",
    ls: "Light Shield",
    t: "Taunt",
  },
  Tp = { ...Er, cup: "Smash", cleft: "Smash", cright: "Smash", cdown: "Smash", ls: "Light" },
  Cp = {
    left: "move",
    right: "move",
    up: "move",
    down: "move",
    modx: "tilt",
    mody: "tilt",
    a: "hit",
    b: "hit",
    z: "hit",
    x: "jump",
    y: "jump",
    l: "guard",
    r: "guard",
    ls: "guard",
    t: "other",
    cup: "smash",
    cdown: "smash",
    cleft: "smash",
    cright: "smash",
  },
  ta = [
    {
      id: "wasd",
      name: "WASD",
      say: "Move with W, A, S, and D, attack with your right hand, and jump with the space bar.",
      keys: {
        up: "KeyW",
        left: "KeyA",
        down: "KeyS",
        right: "KeyD",
        modx: "ShiftLeft",
        mody: "KeyQ",
        a: "KeyJ",
        b: "KeyK",
        z: "KeyL",
        l: "Semicolon",
        x: "Space",
        y: "KeyI",
        r: "KeyO",
        ls: "KeyP",
        t: "Digit1",
        cup: "ArrowUp",
        cleft: "ArrowLeft",
        cdown: "ArrowDown",
        cright: "ArrowRight",
      },
    },
    {
      id: "b0xx",
      name: "Leverless",
      say: "All buttons, no stick, like a box or rectangle controller. The most precise layout, but it takes practice!",
      keys: wp,
    },
    {
      id: "arrows",
      name: "Arrow Keys",
      say: "Move with the arrow keys, and do everything else with your left hand.",
      keys: {
        up: "ArrowUp",
        left: "ArrowLeft",
        down: "ArrowDown",
        right: "ArrowRight",
        modx: "ShiftLeft",
        mody: "KeyQ",
        x: "KeyZ",
        a: "KeyX",
        b: "KeyC",
        z: "KeyV",
        l: "KeyA",
        r: "KeyS",
        y: "KeyD",
        ls: "KeyW",
        t: "Digit1",
        cup: "KeyI",
        cleft: "KeyJ",
        cdown: "KeyK",
        cright: "KeyL",
      },
    },
  ],
  Yc = "wasd",
  Ia = (e, t = !0) => {
    let n = { ...ta.find((o) => o.id === e).keys };
    if (!t) for (let o of Object.keys(n)) n[o] === "Meta" && (n[o] = "Space");
    return n;
  },
  qb = {
    l: "Tab",
    left: "Digit2",
    down: "Digit3",
    right: "Digit4",
    modx: "KeyC",
    mody: "KeyV",
    r: "Digit9",
    y: "Digit0",
    b: "KeyO",
    x: "KeyP",
    z: "BracketLeft",
    up: "BracketRight",
    a: "Comma",
    cup: "KeyK",
    cleft: "KeyN",
    cright: "Period",
    cdown: "Meta",
    ls: "Semicolon",
    t: "Digit1",
  };
function Ss(e, t = !0) {
  if (!e) return Ia(Yc, t);
  let n = { ...qb, ...(t ? {} : { cdown: "Space" }) },
    o = { ...n, ...e };
  return (
    e.t ||
      (o.t =
        ["Digit1", "KeyT", "KeyG", "KeyB", "Digit6", "Digit7"].find(
          (a) => !Object.keys(o).some((r) => r !== "t" && o[r] === a),
        ) || "Numpad0"),
    Object.keys(n).every((a) => o[a] === n[a]) ? Ia("b0xx", t) : o
  );
}
var Da = (e, t = !0) =>
  ta.find((n) => Object.entries(Ia(n.id, t)).every(([o, a]) => e[o] === a))?.id ?? null;
function Ap(e, t, n) {
  if (fl.has(n)) return e;
  let o = { ...e },
    a = Object.keys(e).find((r) => e[r] === n);
  return (a && a !== t && (o[a] = e[t]), (o[t] = n), o);
}
var na = (e) => document.getElementById(e),
  Ts = "skybreak.rift.pf-keys",
  pl = "skybreak.rift.pf-keys-own",
  $n = /Mac|iP(hone|ad|od)/.test(navigator.platform || navigator.userAgent),
  Cs = (e) => {
    try {
      return JSON.parse(localStorage.getItem(e) || "null");
    } catch {
      return null;
    }
  },
  ml = (e, t) => {
    try {
      localStorage.setItem(e, JSON.stringify(t));
    } catch {}
  };
function Mp({ show: e, changed: t }) {
  Cs(Ts) || ml(Ts, Ia(Ar ? Yc : "b0xx", $n));
  let n = Ss(Cs(Ts), $n),
    o = {},
    a = null,
    r = "title",
    i = "",
    s = new Set();
  !Da(n, $n) && !Cs(pl) && ml(pl, n);
  let l = () => {
    o = Object.fromEntries(Object.entries(n).map(([w, S]) => [S, w]));
  };
  l();
  let u = (w) => {
      ((n = w), (a = null), l(), ml(Ts, n), Da(n, $n) || ml(pl, n), f(), t());
    },
    c = (w) => {
      if (fl.has(w)) {
        ((i = `${rn(w)} is reserved by your computer. Choose another key.`), f());
        return;
      }
      let S = o[w];
      ((i = `${Er[a]} (${ea[a]}) is now on ${rn(w)}.${S && S !== a ? ` ${Er[S]} (${ea[S]}) moved to ${rn(n[a])}.` : ""}`),
        u(Ap(n, a, w)));
    },
    h = (w) => {
      ((a = a === w ? null : w), (i = ""), f(), t());
    };
  function d(w, S) {
    let m = Sp(n, $n).filter(([v]) => S || o[v]),
      T = S ? 0 : Math.min(...m.map((v) => v[1])),
      x = S ? xp : Math.max(...m.map((v) => v[1] + v[3])),
      k = S ? 0 : Math.min(...m.map((v) => v[2])),
      b = Math.max(S ? vp : 0, ...m.map((v) => v[2] + 1));
    (w.style.setProperty("--w", x - T),
      w.style.setProperty("--h", b - k),
      w.replaceChildren(
        ...m.map(([v, A, j, M]) => {
          let E = o[v],
            D = document.createElement("button"),
            R = fl.has(v);
          ((D.type = "button"),
            (D.tabIndex = S && (E || a) && !R ? 0 : -1),
            (D.dataset.code = v),
            D.style.setProperty("--x", A - T),
            D.style.setProperty("--y", j - k),
            D.style.setProperty("--k", M),
            (D.className = E ? `used ${Cp[E]}${a === E ? " wait" : ""}` : R ? "taken" : ""),
            s.has(v) && D.classList.add("on"));
          let I = document.createElement("i");
          if (((I.textContent = rn(v)), D.append(I), E)) {
            let q = document.createElement("b"),
              H = document.createElement("small");
            ((q.textContent = a === E ? "?" : ea[E]),
              (H.textContent = Tp[E]),
              ea[E].length > 2 &&
                ((q.className = "long"),
                (q.dataset.short = { modx: "MX", mody: "MY", t: "T" }[E] || ea[E].slice(0, 2))),
              D.append(q, H));
          }
          return (
            D.setAttribute("aria-label", E ? `${Er[E]}, ${ea[E]}, is on ${rn(v)}` : rn(v)),
            (D.disabled = R),
            (D.onclick = () => {
              (D.blur(), a && E !== a ? c(v) : E && h(E));
            }),
            D
          );
        }),
      ));
  }
  function f() {
    if (na("keyscreen").hidden) return;
    d(na("deck"), !0);
    let w = Da(n, $n),
      S = Cs(pl),
      m = S && !Da(Ss(S, $n), $n) ? S : null;
    (na("layouts").replaceChildren(
      ...[...ta, ...(m ? [{ id: null, name: "Custom" }] : [])].map((T) => {
        let x = document.createElement("button");
        return (
          (x.className = "big" + (T.id === w ? " go" : "")),
          (x.textContent = T.name),
          x.setAttribute("aria-pressed", T.id === w),
          (x.onclick = () => {
            (x.blur(), (i = ""), u(T.id ? Ia(T.id, $n) : Ss(m, $n)));
          }),
          x
        );
      }),
    ),
      (na("keysay").textContent = a
        ? `${Er[a]} (${ea[a]}): press a new key, or click one below. Press Escape to cancel.`
        : i || ta.find((T) => T.id === w)?.say || "Your custom layout."));
  }
  let p = () => {
      ((a = null), (i = ""), s.clear(), e(r), t());
    },
    g = (w) => {
      ((r = w), (a = null), (i = ""), s.clear(), e("keyscreen"), f());
    };
  return (
    (na("keyboard").onclick = () => g("title")),
    (na("pausekeys").onclick = () => g("pausemenu")),
    (na("keyback").onclick = p),
    {
      reload() {
        ((n = Ss(Cs(Ts), $n)), l(), f(), t());
      },
      board: d,
      pick: h,
      open: g,
      mac: $n,
      choose(w) {
        ((i = ""), u(Ia(w, $n)));
      },
      map: () => o,
      get picked() {
        return a;
      },
      get shown() {
        return !na("keyscreen").hidden;
      },
      down(w) {
        w === "Escape" ? (a ? ((a = null), f(), t()) : p()) : a ? c(w) : (s.add(w), f());
      },
      up(w) {
        (w === "Meta" ? s.clear() : s.delete(w), f());
      },
      clear() {
        (s.clear(), f());
      },
      moved(w) {
        !w && s.has("Meta") && (s.clear(), f());
      },
    }
  );
}
var oa = (e, t) => ({ i: e, c: 0, k: 1 / t }),
  Vc = {
    lx: oa(0, 1),
    ly: oa(1, -1),
    cx: oa(2, 1),
    cy: oa(3, -1),
    a: { b: 0 },
    b: { b: 1 },
    x: { b: 2 },
    y: { b: 3 },
    z: { b: 5 },
    l: { b: 6 },
    l2: { b: 4 },
    r: { b: 7 },
    start: { b: 9 },
  },
  Pb = {
    lx: oa(0, 0.75),
    ly: oa(1, -0.75),
    cx: oa(5, 0.75),
    cy: oa(2, -0.75),
    a: { b: 1 },
    b: { b: 2 },
    x: { b: 0 },
    y: { b: 3 },
    z: { b: 7 },
    l: { b: 4 },
    r: { b: 5 },
    start: { b: 9 },
    softl: { i: 3, rest: -0.867, sign: 1 },
    softr: { i: 4, rest: -0.867, sign: 1 },
  },
  Fb = {
    ...Vc,
    a: { b: 1 },
    b: { b: 0 },
    x: { b: 3 },
    y: { b: 2 },
    z2: { b: 4 },
    l: void 0,
    l2: void 0,
    softl: { b: 6 },
  },
  Dp = {
    ...Vc,
    a: { b: 1 },
    b: { b: 0 },
    z: { b: 4 },
    l: { b: 5 },
    l2: void 0,
    r: void 0,
    softl: { b: 6 },
    softr: { b: 7 },
    t: { b: 8 },
  },
  _c = {
    ...Dp,
    lx: { b: 15, b2: 14 },
    ly: { b: 12, b2: 13 },
    cx: void 0,
    cy: void 0,
    a: { b: 2 },
    x: { b: 1 },
  },
  Wb = (e) => e.mapping !== "standard" && wl(e) && e.buttons.length > 15,
  Gb = [[/mayflash|nexilux|gamecube controller adapter|0079.*184[356]|1a34.*f705/i, Pb]],
  $r = [
    ["lx", "Push the left stick all the way right, then let go"],
    ["ly", "Push the left stick all the way up, then let go"],
    ["cx", "Push the C-stick all the way right, then let go"],
    ["cy", "Push the C-stick all the way up, then let go"],
    ["a", "Press A (Attack)"],
    ["b", "Press B (Special)"],
    ["x", "Press X (Jump)"],
    ["y", "Press Y (Jump)"],
    ["z", "Press Z (Grab)"],
    ["l", "Press L all the way (Shield)"],
    ["r", "Press R all the way (Shield)"],
    ["ls", "Press a button for Light Shield, or choose Skip"],
    ["t", "Press the D-pad, any way (Taunt)"],
    ["start", "Press Start"],
  ],
  Ep = new Map();
function Hb(e, t, n) {
  if (t.t) return dn(e, t.t);
  if (
    (e.mapping === "standard" || n === "known") &&
    [12, 13, 14, 15].some((a) => e.buttons[a]?.pressed)
  )
    return !0;
  if (e.mapping === "standard") return !1;
  let o = e.axes[9];
  return o === void 0 || Object.values(t).some((a) => a.i === 9)
    ? !1
    : Math.abs(o) > 1.05
      ? (Ep.set(e.id, !0), !1)
      : !!Ep.get(e.id) && Math.abs((o + 1) * 3.5 - Math.round((o + 1) * 3.5)) < 0.06;
}
var Rp = "skybreak.rift.pf.pads",
  Np = () => {
    try {
      return globalThis.localStorage;
    } catch {
      return null;
    }
  },
  As,
  Bp = () => {
    if (!As)
      try {
        As = JSON.parse(Np()?.getItem(Rp)) || {};
      } catch {
        As = {};
      }
    return As;
  },
  jp = () => {
    As = null;
  };
function Jc(e, t) {
  let n = Bp();
  t ? (n[e] = t) : delete n[e];
  try {
    Np()?.setItem(Rp, JSON.stringify(n));
  } catch {}
}
function eo(e) {
  let t = Bp()[e.id],
    n = Wb(e);
  if (t) return { map: n && !t.lx && !t.ly ? { ...t, lx: _c.lx, ly: _c.ly } : t, from: "taught" };
  if (n) return { map: _c, from: "standard" };
  for (let [o, a] of Gb)
    if (e.mapping !== "standard" && o.test(e.id)) return { map: a, from: "known" };
  return e.mapping === "standard" && wl(e)
    ? { map: Dp, from: "standard" }
    : e.mapping === "standard" && yl(e)
      ? { map: Fb, from: "standard" }
      : { map: Vc, from: e.mapping === "standard" ? "standard" : "guess" };
}
var dn = (e, t, n = 0.35) =>
    t
      ? t.b !== void 0
        ? !!e.buttons[t.b]?.pressed
        : ((e.axes[t.i] ?? t.rest) - t.rest) * t.sign > n
      : !1,
  $p = (e) => (e?.pressed ? e.value || 1 : 0),
  gl = (e, t) => {
    if (!t) return 0;
    let n =
        t.b !== void 0
          ? $p(e.buttons[t.b]) - $p(e.buttons[t.b2])
          : ((e.axes[t.i] ?? t.c) - t.c) * t.k,
      o = Math.round(n * 80) / 80;
    return Math.abs(o) < 0.2875 ? 0 : Math.max(-1, Math.min(1, o));
  };
function go(e, t = eo(e).map, n = eo(e).from) {
  let o = dn(e, t.l) || dn(e, t.l2),
    a = dn(e, t.r),
    r = !o && !a && (dn(e, t.ls) || dn(e, t.softl) || dn(e, t.softr));
  return {
    x: gl(e, t.lx),
    y: gl(e, t.ly),
    cx: gl(e, t.cx),
    cy: gl(e, t.cy),
    b:
      (dn(e, t.a) ? ve.A : 0) |
      (dn(e, t.b) ? ve.B : 0) |
      (dn(e, t.x) ? ve.X : 0) |
      (dn(e, t.y) ? ve.Y : 0) |
      (dn(e, t.z) || dn(e, t.z2) ? ve.Z : 0) |
      (o ? ve.L : 0) |
      (a ? ve.R : 0) |
      (r ? ve.LS : 0) |
      (Hb(e, t, n) ? ve.T : 0),
  };
}
var qp = (e, t) => dn(e, t),
  Op = (e) => /joy-?con/i.test(e.id),
  Lp = (e) => yl(e),
  Ub = (e) => (e.some((t) => Op(t) && Lp(t)) ? e.filter((t) => !Op(t) || Lp(t)) : e),
  pt = () => Ub(controllers.read()),
  yl = (e) => /vendor: 057e/i.test(e.id),
  wl = (e) => /joy-?con \((l|r)\)|057e.*200[67]/i.test(e.id),
  Ra = (e) =>
    e.mapping === "standard" && /joy-?con (l\+r|\(l\/r\))/i.test(e.id) && e.buttons.length > 15,
  aa = new Set(),
  Ms = {
    L: {
      id: "Joy-Con (L)",
      b: { 0: 14, 1: 13, 2: 12, 3: 15, 4: 18, 5: 19, 6: 6, 8: 4, 9: 8 },
      at: (e) => [e[1], -e[0]],
    },
    R: {
      id: "Joy-Con (R)",
      b: { 0: 1, 1: 3, 2: 0, 3: 2, 4: 20, 5: 21, 7: 7, 8: 5, 9: 9 },
      at: (e) => [-e[3], e[2]],
    },
  },
  Kb = { pressed: !1, value: 0 },
  Yb = { L: { ...Ms.L.b, 4: 6, 5: 4, 6: -1, 8: -1 }, R: { ...Ms.R.b, 4: 7, 5: 5, 7: -1, 8: -1 } },
  Pp = (e) => e.buttons.length > 21,
  Fp = (e) => Pp(e) && [18, 19, 20, 21].some((t) => e.buttons[t].pressed),
  Ip = (e, t) => ({
    id: Ms[t].id,
    index: `${e.index}${t}`,
    mapping: "standard",
    connected: !0,
    axes: [...Ms[t].at(e.axes), 0, 0],
    buttons: Array.from({ length: 17 }, (n, o) => e.buttons[(Pp(e) ? Ms[t].b : Yb[t])[o]] || Kb),
    vibrationActuator: e.vibrationActuator,
  }),
  yo = () => pt().flatMap((e) => (aa.has(e.index) && Ra(e) ? [Ip(e, "L"), Ip(e, "R")] : [e]));
function Na(e = 0) {
  let t = pt()[e];
  if (!t) return null;
  let { map: n, from: o } = eo(t);
  return { id: t.id, from: o, input: go(t, n, o), start: dn(t, n.start) };
}
function Wp() {
  let e = {},
    t = new Set(),
    n = 0,
    o = null,
    a = null,
    r = {},
    i = null,
    s = 0,
    l = (c) => ({ a: [...c.axes], b: c.buttons.map((h) => h.pressed) }),
    u = () => {
      (n++, (a = null), (r = {}), (o = null), (s = 0));
    };
  return {
    get step() {
      return n < $r.length ? { n: n + 1, of: $r.length, name: $r[n][0], say: $r[n][1] } : null;
    },
    map: e,
    skip: u,
    see(c) {
      if (n >= $r.length) return !1;
      let h = l(c);
      if (((s = i && h.a.every((S, m) => Math.abs(S - i[m]) < 0.03) ? s + 1 : 0), (i = h.a), !o))
        return (s >= 4 && !h.b.includes(!0) && (o = h), !1);
      if (s > 90 && !h.b.includes(!0) && h.a.some((S, m) => Math.abs(S - o.a[m]) >= 0.2))
        return ((o = h), (a = null), (r = {}), !1);
      let d = $r[n][0],
        f = d === "lx" || d === "ly" || d === "cx" || d === "cy";
      h.a.forEach((S, m) => {
        let T = S - o.a[m];
        Math.abs(T) > Math.abs(r[m] ?? 0) && (r[m] = T);
      });
      let p = h.b.findIndex((S, m) => S && !o.b[m] && !t.has(`b${m}`));
      p >= 0 && (a ??= p);
      let g = Object.entries(r)
        .filter(([S, m]) => Math.abs(m) > 0.45 && !t.has(`a${S}`))
        .sort((S, m) => Math.abs(m[1]) - Math.abs(S[1]))[0];
      if (
        !(
          h.b.every((S, m) => !S || o.b[m]) &&
          h.a.every(
            (S, m) =>
              Math.abs(S - o.a[m]) < 0.2 || (s > 12 && Math.abs(r[m] - (S - o.a[m])) > 0.45),
          )
        ) ||
        (a === null && !g)
      )
        return !1;
      if (f && !g && a >= 12 && a <= 15 && c.mapping !== "standard") {
        let S = a ^ 1;
        ((e[d] = { b: a, b2: S }), t.add(`b${a}`).add(`b${S}`));
      } else if (f) {
        if (!g) return ((a = null), !1);
        let S = +g[0];
        ((e[d] = { i: S, c: o.a[S], k: 1 / g[1] }), t.add(`a${S}`));
      } else if (a !== null) {
        if (((e[d] = { b: a }), t.add(`b${a}`), g && (d === "l" || d === "r"))) {
          let S = +g[0];
          ((e[`soft${d}`] = { i: S, rest: h.a[S], sign: Math.sign(g[1]) }), t.add(`a${S}`));
        }
      } else {
        let S = +g[0];
        ((e[d] = { i: S, rest: h.a[S], sign: Math.sign(g[1]) }), t.add(`a${S}`));
      }
      return (u(), !0);
    },
  };
}
var Or = (e, t, n) => {
    let o = document.createElement(e);
    return (t && (o.className = t), n !== void 0 && (o.textContent = n), o);
  },
  zc = { "\u2192": [1, 0], "\u2190": [-1, 0], "\u2191": [0, -1], "\u2193": [0, 1] },
  _b = { A: "A", B: "B", Z: "Z", jump: "X", shield: "L" },
  Gp = {
    xbox: { X: "X", Z: "RB", L: "LT", R: "RT" },
    sony: { A: "\u2715", B: "\u25CB", X: "\u25A1", Y: "\u25B3", Z: "R1", L: "L2", R: "R2" },
    switch: { A: "A", B: "B", X: "X", Y: "Y", Z: "R", L: "ZR", R: "ZR" },
    switchpro: { A: "B", B: "A", X: "Y", Y: "X", Z: "R", L: "ZL", R: "ZR" },
    joyl: { A: "\u25BC", B: "\u25C0", X: "\u25B2", Y: "\u25B6", Z: "SL", L: "SR", R: "SR" },
    joyr: { A: "X", B: "A", X: "B", Y: "Y", Z: "SL", L: "SR", R: "SR" },
  };
function Bo(e) {
  return !e || eo(e).from !== "standard"
    ? {}
    : wl(e)
      ? Gp[/\(l\)|2006/i.test(e.id) ? "joyl" : "joyr"]
      : Gp[
          /054c|dualsense|dualshock|playstation/i.test(e.id)
            ? "sony"
            : yl(e)
              ? "switch"
              : /057e|pro controller|joy-?con/i.test(e.id)
                ? "switchpro"
                : "xbox"
        ];
}
function Vb(e, t = !1) {
  let n = [],
    o = "",
    a = !1,
    r = 0,
    i = (u) => n.push({ word: u }),
    s = (u, c, h, d = !1) =>
      n.push({ stick: d ? "c" : "left", x: zc[u][0], y: zc[u][1], how: c, say: h, step: r }),
    l = (u, c, h) => n.push({ button: _b[u], how: c, say: h, step: r });
  for (let u of e) {
    if (u === "air") {
      (i("Midair:"), (a = !0), (o = ""));
      continue;
    }
    if (u === "junk") {
      (i("Beside his junk:"), (o = ""));
      continue;
    }
    if (u === "full") {
      (i("Shard glowing:"), (o = ""));
      continue;
    }
    if (u === "run") {
      (i("Running:"), s("\u2192", "hold", "Hold"), (o = u));
      continue;
    }
    if (o) {
      let d =
        o === "\u2190" || o === "B" || o === "hold B" || o === "Z" || (o === u && u === "jump");
      (d && (r = 1), i(d ? (o === "\u2190" ? "and" : "then") : "+"));
    }
    o = u;
    let c = u.startsWith("hold "),
      h = u.startsWith("tap ");
    (c ? u.slice(5) : h ? u.slice(4) : u).split(" + ").forEach((d, f) => {
      (f && i("+"),
        d.startsWith("C")
          ? (s(d[1], a ? "push" : "smash", a ? "Push" : "Flick"),
            i("+"),
            l("A", "tap", ""),
            t || (i("or"), s(d[1], a ? "push" : "smash", "C-Stick", !0)))
          : d.startsWith("tilt")
            ? s(d[4], "tilt", "Tilt gently")
            : zc[d]
              ? s(d, c ? "hold" : "push", c ? "Hold" : "")
              : l(d, c && !f ? "hold" : "tap", c && !f ? "Hold" : h ? "Tap" : ""));
    });
  }
  return n;
}
function bl(e, t = Bo(pt()[0]), n = !1) {
  return Vb(e, n).map((o) => {
    if (o.word) return Or("span", "padword", o.word);
    let a = Or("span", "padpart"),
      r = Or(
        "i",
        `${o.button ? "padbtn" : `padstick ${o.stick}`} ${o.how}${o.step ? " later" : ""}`,
      );
    o.button
      ? ((r.textContent = t[o.button] || o.button), (r.dataset.b = o.button))
      : (r.style.setProperty("--x", o.x),
        r.style.setProperty("--y", o.y),
        r.append(Or("b"), Or("i", "", o.stick === "c" ? "C" : "")));
    let i = o.say === "C-Stick" && Object.keys(t).length ? "Right Stick" : o.say;
    return (a.append(r), i && a.append(Or("small", "", i)), a);
  });
}
var kl =
  '<svg viewBox="0 0 48 32" aria-hidden="true"><path d="M14 3h20c7 0 11 7 13 17 1 7-1 10-4 10-4 0-6-8-10-8H15c-4 0-6 8-10 8-3 0-5-3-4-10C3 10 7 3 14 3z" fill="currentColor"/><g fill="#0b1020"><circle cx="15" cy="13" r="4.5"/><circle cx="33" cy="9" r="2"/><circle cx="33" cy="17" r="2"/><circle cx="29" cy="13" r="2"/><circle cx="37" cy="13" r="2"/></g></svg>';
var dt = (e) => document.getElementById(e),
  Es = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
function Zc(e, t, n) {
  let [o, a] = Es[n],
    r = e.x + e.w / 2,
    i = e.y + e.h / 2,
    s = -1,
    l = 1 / 0,
    u = !1;
  return (
    t.forEach((c, h) => {
      let d = o
        ? o > 0
          ? c.x - (e.x + e.w)
          : e.x - (c.x + c.w)
        : a > 0
          ? c.y - (e.y + e.h)
          : e.y - (c.y + c.h);
      if (d < -Math.min(o ? c.w : c.h, o ? e.w : e.h) * 0.4) return;
      let f = c.x + c.w / 2,
        p = c.y + c.h / 2;
      if (o ? (f - r) * o <= 1 : (p - i) * a <= 1) return;
      let g = o
          ? Math.max(0, c.y - (e.y + e.h), e.y - (c.y + c.h))
          : Math.max(0, c.x - (e.x + e.w), e.x - (c.x + c.w)),
        w = Math.abs(o ? p - i : f - r),
        S = o !== 0 && Math.min(c.y + c.h, e.y + e.h) - Math.max(c.y, e.y) > Math.min(c.h, e.h) / 2;
      if (u && !S) return;
      let m = Math.max(0, d) + g * 3 + w * 0.3;
      (m < l || (S && !u)) && ((l = m), (s = h), (u = S));
    }),
    s
  );
}
function Qc(e = 22, t = 7) {
  let n = null,
    o = 0;
  return (a) =>
    a !== n ? ((n = a), (o = 0), a) : a ? (o++, o >= e && (o - e) % t === 0 ? a : null) : null;
}
function eh() {
  let e = new Set();
  return (t) => {
    let n = { dir: null, a: !1, b: !1, start: !1, scroll: 0 };
    for (let o of t) {
      let a = eo(o).map,
        r = go(o, a),
        i = o.mapping === "standard" ? [12, 13, 14, 15].map((c) => o.buttons[c]?.pressed) : [],
        s = Math.max(Math.abs(r.x), Math.abs(r.y)) > 0.5;
      !s && !r.cy && e.add(o.id);
      let l = e.has(o.id),
        u = i[0]
          ? "up"
          : i[1]
            ? "down"
            : i[2]
              ? "left"
              : i[3]
                ? "right"
                : l && s
                  ? Math.abs(r.x) > Math.abs(r.y)
                    ? r.x > 0
                      ? "right"
                      : "left"
                    : r.y > 0
                      ? "up"
                      : "down"
                  : null;
      ((n.dir ||= u),
        (n.a ||= !!(r.b & ve.A)),
        (n.b ||= !!(r.b & ve.B)),
        (n.start ||= !!o.buttons[a.start?.b]?.pressed),
        l && (n.scroll ||= r.cy));
    }
    return n;
  };
}
var xl = {
    "duel-room": "duel-close",
    title: "#tour:not([hidden]) #tourdone",
    warnscreen: "warnok",
    agescreen: "ageback",
    welcome: "#wback, #wskip",
    soundscreen: "soundback",
    select: "back",
    stagescreen: "stageback",
    onlinescreen: "onlineback",
    optscreen: "optback",
    seasonscreen: "seasonback",
    newsscreen: "newsback",
    statsscreen: "statsback",
    lorescreen: "loreback",
    profilescreen: "profileback",
    feedbackscreen: "feedbackback",
    guide: "guideback",
    storyscreen: "storyback",
    comicscreen: "#comicscreen .cquit",
    padscreen: "padback",
    pausemenu: "resume",
    results: "totitle",
    soloscreen: "soloback",
    coursescreen: "courseback",
    farscreen: "farback",
    swarmscreen: "swarmback",
    trialscreen: "trialback",
    squadscreen: "squadback",
    lightscreen: "lightback",
    appscreen: "appback",
    rivalscreen: "rivalno",
    matchscreen: "matchcancel",
    hallscreen: "hallback",
    replayscreen: "replayback",
    replaybar: "repquit",
    runscreen: "runback",
    aboutscreen: "aboutback",
  },
  Hp = {
    "duel-room": "#duel-picks [aria-pressed=true]",
    lorescreen: "[data-first]",
    title: "#tournav .go",
    soundscreen: "#musicmore",
    soloscreen: "#shardrun",
    coursescreen: "#coursego",
    farscreen: "#fargo",
    swarmscreen: "#swarmgo",
    trialscreen: "#trialgo",
    rivalscreen: "#rivalgo",
    matchscreen: "#matchagain",
    replayscreen: "#replaylist button",
    replaybar: "#reppause",
    welcome: "#wnav .go",
    aboutscreen: "#abouttry",
    select: "#tostage",
    runscreen: "#rungo",
    stagescreen: "#pickstage .chosen",
    onlinescreen: "#ready",
    optscreen: "#optlist label:not([hidden]) input",
    guide: "#guidemoves .chosen",
    setscreen: "#setstay",
    storyscreen: "#storywho button",
    comicscreen: ".cnext",
    pausemenu: "#resume",
    keyscreen: "#layouts .go",
    letters: "div:nth-of-type(3) button",
  },
  Jb = {
    warnscreen: "warnok",
    fightscreen: "fightnow",
    title: "duel",
    select: "tostage",
    stagescreen: "start",
    onlinescreen: "ready",
    setscreen: "setready",
    results: "again",
    runscreen: "rungo",
    coursescreen: "coursego",
    farscreen: "fargo",
    swarmscreen: "swarmgo",
    trialscreen: "trialgo",
    replaybar: "reppause",
    rivalscreen: "rivalgo",
    matchscreen: "matchagain",
  },
  Up = ["1234567890", "QWERTYUIOP", "ASDFGHJKL#", "ZXCVBNM@._-"],
  Xc = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" },
  zb = {
    replaybar: new Set([
      "Space",
      "ArrowLeft",
      "ArrowRight",
      "Period",
      "KeyH",
      "KeyC",
      "KeyP",
      "Escape",
    ]),
    comicscreen: new Set(["ArrowLeft", "ArrowRight", "Enter", "Escape"]),
  };
function th(e, t, n = "") {
  if (zb[n]?.has(e)) return null;
  if (Xc[e]) return Xc[e];
  if (e === "Enter" || e === "NumpadEnter") return "a";
  if (n === "keyscreen") return null;
  if (e === "Escape") return "b";
  let o = t[e];
  return o in Es || o === "a" || o === "b"
    ? o
    : o === "cup"
      ? "less"
      : o === "cdown"
        ? "more"
        : null;
}
var vl = (e) => e?.id === "select" && e.classList.contains("joining");
function Kp({ map: e = () => ({}), online: t = () => !1 } = {}) {
  let n = eh(),
    o = Qc(),
    a = document.createElement("p"),
    r = document.createElement("div");
  ((a.id = "padhint"),
    (a.hidden = !0),
    (r.id = "letters"),
    (r.hidden = !0),
    document.body.append(a, r));
  let i = null,
    s = null,
    l = "",
    u = { a: !0, b: !0, start: !0 },
    c = 0,
    h = 0,
    d = null,
    f = !1,
    p = !1,
    g = !1,
    w = !1,
    S = !1,
    m = () =>
      d
        ? r
        : dt("duel-room").open
          ? dt("duel-room")
          : dt("shell").hidden
            ? null
            : [...document.querySelectorAll("#shell > .screen")].find((C) => !C.hidden) || null,
    T = (C) => (C ? C.id + (C.dataset.step ? `:${C.dataset.step}` : "") : ""),
    x = () => !dt("setscreen").hidden && !dt("setstay").hidden,
    k = (C, $ = document.getElementById("tour")) => {
      if (!$ || $.hidden || $.contains(C)) return !1;
      let B = $.getBoundingClientRect(),
        L = C.getBoundingClientRect(),
        P = L.x + L.width / 2,
        W = L.y + L.height / 2;
      return P > B.left && P < B.right && W > B.top && W < B.bottom;
    },
    b = () =>
      ["challenger", "searching"]
        .map(dt)
        .filter((C) => C && !C.hidden && C.classList.contains("inmenu")),
    v = (C, $) => !!C && (C.contains($) || b().includes($)),
    A = (C) =>
      (C.id === "setscreen" && x()
        ? [dt("setstay"), dt("setquit")]
        : [
            ...C.querySelectorAll(
              "button, input, #duel-map, textarea, summary, a[href], [role=button]",
            ),
            ...b(),
          ]
      ).filter(
        ($) =>
          !$.disabled &&
          $.tabIndex !== -1 &&
          $.getClientRects().length &&
          getComputedStyle($).visibility !== "hidden" &&
          ($.checkVisibility?.() ?? !0) &&
          !k($),
      ),
    j = (C) => {
      let $ = ((C.type === "checkbox" && C.closest("label")) || C).getBoundingClientRect();
      return { x: $.x, y: $.y, w: $.width, h: $.height };
    },
    M = (C) =>
      C.id
        ? [C.id]
        : C.dataset.code
          ? [null, `[data-code="${C.dataset.code}"]`]
          : [C.parentElement?.id || null, [...(C.parentElement?.children || [])].indexOf(C)],
    E = (C, $) => {
      let B = C
        ? C.length === 1
          ? dt(C[0])
          : typeof C[1] == "string"
            ? $.querySelector(C[1])
            : dt(C[0])?.children[C[1]]
        : null;
      return B && v($, B) ? B : null;
    },
    D = (C, $ = !1) => {
      C !== i &&
        (i?.classList.remove("pad"),
        (i = C),
        C &&
          ((s = M(C)),
          C.classList.add("pad"),
          C.closest("#title") &&
            (document
              .querySelectorAll("#title .cur")
              .forEach((B) => B.classList.toggle("cur", B === C)),
            C.matches("nav.stack button, .shelf button") && C.classList.add("cur")),
          !$ &&
            (C.onpad?.(),
            C.dispatchEvent(new Event("padon", { bubbles: !0 })),
            C.scrollIntoView({ block: "nearest", inline: "nearest" }))));
    },
    R = (C, $ = !1) => {
      ((p = C),
        (w = C && $),
        document.body.classList.toggle("padded", C),
        C || (D(null), (a.hidden = !0)));
    },
    I = null,
    q = matchMedia("(pointer: coarse)").matches,
    H = "button, input, #duel-map, textarea, summary, a[href], [role=button]",
    ie = (C) => {
      let $ = m(),
        B = C?.closest?.(H) || C?.closest?.("label")?.querySelector("input");
      return $ && B && v($, B) && !B.disabled && !(B.id === "matchcancel" && B.tabIndex < 0)
        ? B
        : null;
    },
    te = (C) => {
      let $ = ie(C);
      $ && $.id !== "pressany" && D($, !0);
    },
    V = new Set(["pressscreen", "comicscreen", "padscreen"]),
    re = (C) => i && i.isConnected && !i.disabled && i.getClientRects().length && v(C, i),
    ne = () => {
      if ((requestAnimationFrame(ne), p)) return;
      let C = m();
      if (re(C)) return;
      let $ = C && T(C) === l;
      ($ || ((s = null), (l = T(C))),
        D(null),
        !(
          !C ||
          q ||
          d ||
          vl(C) ||
          V.has(C.id) ||
          (C.id === "results" && C.classList.contains("showing"))
        ) && (I && !$ && te(document.elementFromPoint(...I)), i || O(C, !0)));
    },
    Q = (C) => {
      ((a.hidden = !C),
        a.textContent !== C &&
          a.replaceChildren(
            ...C.split(/(   )/).flatMap(($) => {
              let [B, L] = $.split(": ");
              if (!L) return [$];
              let P = document.createElement("b"),
                W = document.createElement("s");
              return ((P.textContent = B), (W.textContent = ": "), [P, W, L]);
            }),
          ),
        a.classList.toggle("side", ["guide", "welcome", "onlinescreen"].includes(m()?.id)),
        C && Ce());
    },
    Te = 0;
  globalThis.addEventListener?.("resize", () => {
    Te = 0;
  });
  let Ce = () => {
      let C = performance.now();
      if (C - Te < 250) return;
      ((Te = C), (a.style.cssText = ""));
      let $ = [
          ...A(m() || document.body),
          ...(m()?.querySelectorAll(".bar h2, #matchhead, .cdots, .cbar button, #padsay") || []),
        ].map(j),
        B = () => {
          let P = a.getBoundingClientRect();
          return $.some(
            (W) =>
              W.x < P.right + 4 &&
              W.x + W.w > P.left - 4 &&
              W.y < P.bottom + 4 &&
              W.y + W.h > P.top - 4,
          );
        },
        L =
          m()?.id === "padscreen"
            ? m().querySelector(".bar").getBoundingClientRect().bottom + 5
            : 0;
      for (let P of [
        "",
        "left:14px;transform:none",
        "left:auto;right:14px;transform:none",
        "left:14px;top:14px;bottom:auto;transform:none",
        "left:auto;right:14px;top:14px;bottom:auto;transform:none",
        ...(L
          ? [
              `left:14px;top:${L}px;bottom:auto;transform:none`,
              `left:auto;right:14px;top:${L}px;bottom:auto;transform:none`,
              "top:0;bottom:auto",
            ]
          : []),
      ])
        if (((a.style.cssText = P), !B())) return;
      a.style.cssText = "visibility:hidden";
    },
    Z = (C) => {
      ((d.value = C.slice(0, d.maxLength > 0 ? d.maxLength : 200)),
        d.dispatchEvent(new Event("input", { bubbles: !0 })),
        ae());
    },
    ae = () => {
      r.querySelector("output").textContent =
        (d.type === "password"
          ? "\u2022".repeat(d.value.length)
          : d.value.length > 60
            ? `...${d.value.slice(-57)}`
            : d.value) ||
        d.placeholder ||
        "";
    },
    ge = () => {
      let C = d;
      if (r.parentElement !== document.body) document.body.append(r);
      ((d = null), (r.hidden = !0), (l = T(m())), (s = null), (c = 6), D(C));
    },
    ue = (C) => {
      d = C;
      C.closest("dialog")?.append(r);
      let $ = C.type === "email" || C.type === "password" || C.tagName === "TEXTAREA";
      ((f = $), (r.hidden = !1));
      let B = () => {
        let L = (W, K, Y = "") => {
            let le = document.createElement("button");
            return (
              (le.type = "button"), (le.className = Y), (le.textContent = W), (le.onclick = K), le
            );
          },
          P = (...W) => {
            let K = document.createElement("div");
            return (K.append(...W), K);
          };
        (r.replaceChildren(
          document.createElement("output"),
          ...(C.tagName === "TEXTAREA" ? [...Up, ",!?'():/"] : Up).map((W) =>
            P(
              ...[...W].map((K) => {
                let Y = f ? K.toLowerCase() : K;
                return L(Y, () => Z(d.value + Y));
              }),
            ),
          ),
          P(
            ...($
              ? [
                  L(
                    f ? "ABC" : "abc",
                    () => {
                      ((f = !f), B(), D(r.querySelector("div:last-child button")));
                    },
                    "wide",
                  ),
                ]
              : []),
            ...(C.tagName === "TEXTAREA" ? [L("Space", () => Z(`${d.value} `), "wide")] : []),
            L("Delete", () => Z(d.value.slice(0, -1)), "wide"),
            L("Done", ge, "wide go"),
          ),
        ),
          ae());
      };
      (B(), D(null));
    },
    pe = "input:not([type=checkbox]):not([type=range]), textarea",
    xe = (C) => {
      if (C.id === "duel-map") {
        C.selectedIndex = (C.selectedIndex + 1) % C.options.length;
        C.dispatchEvent(new Event("change"));
        return;
      }
      C.matches(pe) ? (w ? C.focus() : ue(C)) : C.click();
    },
    be = (C, $) => {
      let B = A(C).filter((P) => P !== i),
        L = Zc(j(i), B.map(j), $);
      L >= 0 ? D(B[L]) : Es[$][1] && (dt("shell").scrollTop += Es[$][1] * 90);
    },
    G = (C) => {
      C === "setscreen"
        ? dt(dt("setstay").hidden ? "setleave" : "setstay").click()
        : C === "keyscreen"
          ? dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", cancelable: !0 }))
          : xl[C] && (xl[C][0] === "#" ? document.querySelector(xl[C]) : dt(xl[C]))?.click();
    },
    se = (C) => {
      if (d) return "A: type   B: delete   Start: done";
      let $ = "A",
        B = "B",
        L = "Start";
      if (w) {
        let P = (Y) => Object.entries(e()).find(([, le]) => le === Y)?.[0],
          W = (Y, le) => (Y ? `${rn(Y)} or ${le}` : le),
          K = C === "keyscreen";
        (($ = K ? "Enter" : W(P("a"), "Enter")), (B = K ? "Esc" : W(P("b"), "Esc")), (L = ""));
      } else {
        let P = Bo(pt()[0]);
        (($ = P.A || $), (B = P.B || B));
      }
      return C === "matchscreen" && !i
        ? dt("matchcancel").getClientRects().length
          ? `${B}: cancel`
          : ""
        : C === "setscreen" && !i
          ? `${B}: ${dt("setleave").textContent.toLowerCase()}`
          : `${$}: ${i?.dataset.move && i.classList.contains("chosen") ? "play again" : "choose"}${C === "title" ? "" : C === "setscreen" ? `   ${B}: ${dt("setstay").hidden ? dt("setleave").textContent.toLowerCase() : "keep playing"}${L && !dt("setready").hidden ? `   ${L}: ready` : ""}` : `   ${B}: ${["search", "found"].includes(m()?.dataset.step) ? "cancel" : "back"}`}`;
    };
  function fe(C) {
    if (!C.isTrusted || C.ctrlKey || C.altKey || (C.metaKey && Cr(C) !== "Meta")) return;
    let $ = m(),
      B = $?.id || "";
    if (B === "duel-room") return;
    if (C.code === "Tab") {
      S = !!$;
      return;
    }
    if (
      !$ ||
      d ||
      vl($) ||
      B === "pressscreen" ||
      (B === "results" && $.classList.contains("showing")) ||
      (B === "keyscreen" && $.querySelector("#deck .wait"))
    )
      return;
    let L = Cr(C),
      P = document.activeElement,
      W = P?.matches?.(pe) && $.contains(P),
      K = () => {
        (C.preventDefault(), C.stopImmediatePropagation());
      };
    if (W) {
      (L === "Escape" || (P.tagName !== "TEXTAREA" && (L === "ArrowUp" || L === "ArrowDown"))) &&
        (K(), P.blur(), R(!0, !0), D(P), L !== "Escape" && be($, Xc[L]));
      return;
    }
    if (L === "Escape" && B === "pausemenu" && t()) return;
    let Y = th(L, e(), B);
    if (!Y) {
      B === "pausemenu" && e()[L] && K();
      return;
    }
    if (
      (Y === "a" && !p && !i && L === "Enter" && P && P !== document.body && $.contains(P)) ||
      (K(), C.repeat && !(Y in Es) && Y !== "more" && Y !== "less")
    )
      return;
    if (B === "comicscreen") {
      dispatchEvent(
        new KeyboardEvent("keydown", {
          key: Y === "b" ? "Escape" : Y === "left" || Y === "up" ? "ArrowLeft" : "ArrowRight",
          cancelable: !0,
        }),
      );
      return;
    }
    T($) !== l && ((l = T($)), (s = null), D(null));
    let le = !p && !i;
    if ((R(!0, !0), !O($))) {
      Y === "b" && G(B);
      return;
    }
    Y === "b"
      ? G(B)
      : Y === "more" || Y === "less"
        ? (dt("shell").scrollTop += Y === "more" ? 90 : -90)
        : le || (Y === "a" ? xe(i) : be($, Y));
  }
  (addEventListener("keydown", fe, !0),
    addEventListener("focusin", (C) => {
      if (!S) return;
      S = !1;
      let $ = m();
      $ && A($).includes(C.target) && (R(!0, !0), (l = T($)), D(C.target));
    }));
  function he() {
    let C = m(),
      $ = C?.id || "";
    (T(C) !== l && ((l = T(C)), (s = null), D(null)),
      !C ||
      vl(C) ||
      $ === "pressscreen" ||
      $ === "comicscreen" ||
      ($ === "results" && C.classList.contains("showing")) ||
      (!O(C) && !["setscreen", "matchscreen"].includes($))
        ? Q("")
        : Q(se($)));
  }
  dt("duel-room").addEventListener("close", () => {
    if (d?.closest("#duel-room")) ge();
  });
  function y() {
    requestAnimationFrame(y);
    controllers.update();
    let C = yo().filter((Y) => !lr.has(Y.index));
    if (!C.length) {
      ((g = !1), p && w && !d ? he() : p && R(!1));
      return;
    }
    let $ = n(C),
      B = m(),
      L = d ? "letters" : B?.id || "";
    g = !!B || (g && ($.start || C.some((Y) => go(Y).b)));
    let P = d ? L : T(B);
    P !== l &&
      ((l = P),
      (s = null),
      D(null),
      (c = L === "results" ? 40 : 6),
      (h = 0),
      (u = { a: !0, b: !0, start: !0 }));
    let W = { a: $.a && !u.a, b: $.b && !u.b, start: $.start && !u.start },
      K = o($.dir);
    if (((u = $), c > 0)) {
      (c--, (u = { a: !0, b: !0, start: !0 }), B || Q(""));
      return;
    }
    if (!B) {
      Q("");
      return;
    }
    if (vl(B)) {
      (Q(""), p && D(null), (K || W.a) && R(!0));
      return;
    }
    if ((w && (K || W.a || W.b || W.start) && (w = !1), w)) {
      he();
      return;
    }
    if (L === "pressscreen") {
      (Q(""),
        (K || W.a || W.b || W.start || C.some((Y) => go(Y).b)) && (R(!0), dt("pressany").click()));
      return;
    }
    if (!p) {
      if (!(K || W.a || W.b || W.start || $.scroll)) return;
      let Y = !i || L === "padscreen";
      if ((R(!0), Y)) {
        L !== "padscreen" && O(B);
        return;
      }
    }
    if (L === "padscreen") {
      let Y = !dt("padskip").hidden;
      (D(null),
        (h = !Y && ($.a || $.b) ? h + 1 : 0),
        Q(Y ? "" : "Hold A: Set Up   Hold B: Back"),
        h === 50 && ((h = 0), (c = 6), dt($.b ? "padback" : "padteach").click()));
      return;
    }
    if (L === "results" && B.classList.contains("showing")) {
      (Q("A: skip"), (W.a || W.b || W.start) && dispatchEvent(new Event("skipshow")));
      return;
    }
    if (!O(B)) {
      (["setscreen", "matchscreen"].includes(L) && Q(se(L)), W.b && G(L));
      return;
    }
    if ((Q(se(L)), $.scroll)) {
      let Y = dt("shell");
      Y.scrollTop -= $.scroll * 14;
    }
    if ((K && be(B, K), W.a)) xe(i);
    else if (W.b) d ? (d.value ? Z(d.value.slice(0, -1)) : ge()) : G(L);
    else if (W.start)
      if (d) ge();
      else if (L === "pausemenu") dt("resume").click();
      else {
        let Y = L === "title" && dt("duel").hidden ? dt("online") : dt(Jb[L]);
        Y && !Y.disabled && Y.getClientRects().length && Y.click();
      }
  }
  function O(C, $ = !1) {
    if (C.id === "setscreen" && x() && i !== dt("setstay") && i !== dt("setquit"))
      return (D(dt("setstay")), !0);
    if (i && i.isConnected && !i.disabled && i.getClientRects().length && v(C, i)) return !0;
    let B = A(C).filter((Y) => Y.id !== "setleave"),
      L = E(s, C),
      P = s?.length === 2 && typeof s[1] == "number" ? [...(dt(s[0])?.children || [])] : [],
      W = P.filter((Y) => B.includes(Y)).sort(
        (Y, le) => Math.abs(P.indexOf(Y) - s[1]) - Math.abs(P.indexOf(le) - s[1]),
      )[0],
      K = Hp[C.id] && C.querySelector(Hp[C.id]);
    return (
      i?.classList.remove("pad"),
      (i = null),
      D(
        L && B.includes(L)
          ? L
          : W ||
              (K && B.includes(K)
                ? K
                : B.find((Y) => Y.classList.contains("go")) ||
                  B.find((Y) => !Y.closest(".bar")) ||
                  B[0] ||
                  null),
        $,
      ),
      !!i
    );
  }
  return (
    addEventListener("pointermove", (C) => {
      if (!(!C.isTrusted || C.pointerType !== "mouse")) {
        if (p) {
          if (C.movementX ** 2 + C.movementY ** 2 <= 9) return;
          R(!1);
        }
        ((q = !1), (I = [C.clientX, C.clientY]), d || te(C.target));
      }
    }),
    addEventListener(
      "pointerdown",
      (C) => {
        ((q = C.pointerType !== "mouse"),
          q && ((I = null), p || D(null)),
          p && C.isTrusted && (d && ge(), R(!1)));
      },
      !0,
    ),
    requestAnimationFrame(y),
    requestAnimationFrame(ne),
    {
      get open() {
        return g || !!(d || m());
      },
    }
  );
}
var xt = (e) => document.getElementById(e),
  ft = (e, t, n) => {
    let o = document.createElement(e);
    return (t && (o.className = t), n !== void 0 && (o.textContent = n), o);
  },
  Yp = 0.17,
  _p = (e, t) =>
    e.length > 2 && e.every((n) => n.team === 0 || n.team === 1)
      ? { teams: e.map((n) => n.team), friendly: !!t.friendly }
      : {},
  Xb = (e) =>
    e.bots || [
      e.foe === "dummy"
        ? { ch: e.foeFighter, level: 0 }
        : {
            ch: e.foeFighter,
            alt: (e.foeAlt || []).includes(e.foeFighter),
            level: +(/^bot(\d)$/.exec(e.foe)?.[1] || 3),
          },
    ];
function Vp(e, t, n) {
  let o = Sd();
  (t.places || []).forEach((y, O) => {
    O < Hi && (y === 0 || y === 1) && (o.team[O] = y);
  });
  let a = () => !!t.teams && o.canTeam,
    r = (y) => Ui[a() ? o.team[y] : y],
    i = () => a() && !o.split,
    s = new Set(),
    l = xt("select"),
    u = new Map(),
    c = 0,
    h = null,
    d = "",
    f = null,
    p = () => o.people().length === 1,
    g = (y) => {
      let O = E.findIndex((C) => C.h.contains(y));
      return O < 0 ? null : (o.seats[O]?.by ?? null);
    },
    w = () =>
      [
        ...l.querySelectorAll("button"),
        ...(p()
          ? document.querySelectorAll(":is(#challenger, #searching).inmenu:not([hidden])")
          : []),
      ].filter(
        (y) =>
          !y.disabled &&
          !y.closest("#pickme") &&
          y.getClientRects().length &&
          (p() || !["back", "tostage", "learn"].includes(y.id)) &&
          [null, "bot", f?.by].includes(g(y)),
      ),
    S = (y) => {
      let O = y.getBoundingClientRect();
      return { x: O.x, y: O.y, w: O.width, h: O.height };
    },
    m = (y) => (y.id ? [y.id] : [y.parentElement.id, [...y.parentElement.children].indexOf(y)]),
    T = () => {
      let y = w(),
        [O, C] = f.key,
        $ = C === void 0 ? [] : [...(xt(O)?.children || [])],
        B = C === void 0 ? xt(O) : $[C];
      return y.includes(B) ? B : $.filter((L) => y.includes(L)).pop() || xt("stocks");
    };
  function x(y) {
    if (!f) return;
    l.querySelectorAll(".pad").forEach(($) => $.classList.remove("pad"));
    let O = o.seats[o.at(f.by)];
    if (!v() || !O || O.ready) {
      f = null;
      return;
    }
    let C = T();
    ((f.key = m(C)),
      C.classList.add("pad"),
      y && C.dispatchEvent(new Event("padon", { bubbles: !0 })));
  }
  let k = () => {
    f && ((f = null), l.querySelectorAll(".pad").forEach((y) => y.classList.remove("pad")), H());
  };
  function b(y) {
    if (y === "b") {
      k();
      return;
    }
    if (y === "start") {
      let { by: B } = f;
      (k(), Ce(B, "start"));
      return;
    }
    if (y === "a") {
      T().click();
      return;
    }
    let O = T(),
      C = w().filter((B) => B !== O),
      $ = Zc(S(O), C.map(S), y);
    $ >= 0 ? ((f.key = m(C[$])), x(!0)) : y === "down" && k();
  }
  let v = () => l.classList.contains("joining"),
    A = () => !l.hidden && !xt("shell").hidden,
    j = (y) => (t.alt || []).includes(y),
    M = (y, O, C, $) => {
      let B = ft("button", y, O);
      return (
        $ && B.setAttribute("aria-label", $),
        (B.onclick = (L) => {
          (L.stopPropagation(), C());
        }),
        B
      );
    },
    E = [0, 1, 2, 3].map((y) => {
      let O = ft("div", "hero place"),
        C = ft("img"),
        $ = ft("div"),
        B = ft("small"),
        L = ft("b"),
        P = ft("p"),
        W = ft("span", "wear"),
        K = ft("span", "tools"),
        Y = ft("span", "lock"),
        le = ft("span", "any", "?"),
        Le = M("side", "", () => {
          ((c = y), o.swap(y), Q(), H());
        }),
        Re = M(
          "add",
          "",
          () => {
            (o.add(y), (c = y), Q(), H());
          },
          "Add Bot",
        );
      ((O.id = `place${y + 1}`),
        (W.id = `wear${y + 1}`),
        (K.id = `tools${y + 1}`),
        (Re.id = `add${y + 1}`),
        (C.alt = ""),
        (Le.id = `team${y + 1}`),
        $.append(B, Le, L, P),
        O.append(C, le, $, W, K, Y, Re));
      for (let Ge of [0, 1]) {
        let Ve = M("", "", () => {
            (o.put(y, { alt: !!Ge }), Q(), H());
          }),
          He = ft("img");
        ((He.alt = ""), Ve.append(He), W.append(Ve));
      }
      return (
        (O.onclick = () => {
          o.seats[y] && ((c = y), H());
        }),
        xt("places").append(O),
        {
          h: O,
          img: C,
          any: le,
          text: $,
          tag: B,
          side: Le,
          name: L,
          line2: P,
          wear: W,
          tools: K,
          lock: Y,
          add: Re,
        }
      );
    }),
    D = (y, O, C) =>
      y.by === "bot"
        ? y.level
          ? `Bot, Level ${y.level}`
          : "Dummy"
        : C && o.people().length === 1
          ? "You"
          : `Player ${O + 1}`,
    R = () => document.body.classList.contains("touch") || matchMedia("(pointer: coarse)").matches,
    I = (y) =>
      y === "keys"
        ? R()
          ? "Touch"
          : "Keyboard"
        : /L$/.test(y)
          ? "Left Joy-Con"
          : /R$/.test(y)
            ? "Right Joy-Con"
            : "Controller",
    q = () => {
      let y = o.seats.map(($) => ($ ? 1 : o.taken().length > 2 ? Yp * 1.9 : Yp)),
        O = y.reduce(($, B) => $ + B, 0),
        C = 0;
      return y.map(($) => {
        let B = [(C / O) * 100, ($ / O) * 100];
        return ((C += $), B);
      });
    };
  function H() {
    let y = o.two,
      O = q(),
      C = o.taken().length;
    (o.seats[c] ||
      (c = Math.max(
        0,
        o.seats.findIndex((K) => K?.by !== "bot" && K),
      )),
      (l.dataset.places = C),
      l.classList.toggle("crowd", o.people().length > 1));
    let $ = 0;
    (o.seats.forEach((K, Y) => {
      let le = E[Y],
        Le = K?.ch,
        Re = Le === "random",
        Ge = K?.by === "bot" && !K.level,
        Ve = K?.by === "bot";
      if (
        ((le.h.className = `hero place${K ? "" : " free"}${Ve ? " bot" : ""}${K?.ready ? " ready" : ""}${K && c === Y ? " edit" : ""}${K && ++$ > C / 2 ? " right" : ""}`),
        (le.h.dataset.k = $),
        le.h.style.setProperty("--x", O[Y][0]),
        le.h.style.setProperty("--w", O[Y][1]),
        le.h.style.setProperty(
          "--c",
          K ? (y ? (Ge ? Ee.dummy : Re ? "#a5b4fc" : (K.alt ? ho : Ee)[Le]) : r(Y)) : "#1b2146",
        ),
        (le.side.hidden = !K || !a()),
        le.side.hidden ||
          ((le.side.textContent = ir[o.team[Y]]),
          le.side.setAttribute("aria-label", `${D(K, Y, y)}: ${ir[o.team[Y]]}, Change Team`)),
        (le.add.hidden = !!K),
        (le.any.hidden = !Re || Ge),
        (le.add.tabIndex = K ? -1 : 0),
        !K)
      ) {
        (le.add.replaceChildren(ft("i", "", "+"), ft("span", "", "Add Bot")), (le.img.hidden = !0));
        for (let gt of [le.tag, le.name, le.line2]) gt.textContent = "";
        le.wear.hidden = le.tools.hidden = le.lock.hidden = !0;
        return;
      }
      let He = Ge || Re ? "" : `assets/cast/figure/${Le}-${K.alt ? 2 : 1}.webp`;
      ((le.img.hidden = !He),
        He &&
          !le.img.src.endsWith(`/${He}`) &&
          ((le.img.src = He), le.h.classList.remove("in"), le.h.offsetWidth),
        He && le.h.classList.add("in"),
        (le.tag.textContent = D(K, Y, y)),
        (le.name.textContent = Ge ? "Dummy" : Re ? "Random" : ce[Le].name),
        (le.line2.textContent = Ge
          ? "Stands there and takes it."
          : Re
            ? "A surprise fighter!"
            : e.blurb(Le)));
      let Ue = hc(o, Y);
      ((le.wear.hidden = !He || !Ue.wear),
        He &&
          [...le.wear.children].forEach((gt, At) => {
            ((gt.className = !!At === K.alt ? "chosen" : ""),
              gt.style.setProperty("--c", (At ? ho : Ee)[Le]),
              (gt.firstChild.src = `assets/cast/costume/${Le}-${At + 1}.jpg`),
              (gt.title = `Costume ${At + 1}`),
              gt.setAttribute("aria-label", `${ce[Le].name}, Costume ${At + 1}`));
          }),
        te(le, K, Y, y),
        ie(le.lock, K, Ue.state));
    }),
      V(),
      l.classList.toggle("teams", a()),
      l.classList.toggle("lopsided", i()),
      (xt("selectsay").textContent = i()
        ? "One Team Is Empty!"
        : v()
          ? o.people().length > 1
            ? "Choose Your Fighters"
            : "Choose Your Fighter"
          : "Ready to Battle!"));
    let B = (K, Y, le, Le) => {
      let Re = xt(K);
      (Re.replaceChildren(ft("small", "", Y), ft("b", "", le)),
        Re.setAttribute("aria-label", `${Y}: ${le}`),
        Re.classList.toggle("off", Le));
    };
    (B("stocks", "Stocks", `${t.stocks}`, !1),
      B("time", "Time", t.time ? `${t.time}:00` : "Off", !t.time),
      B("quirks", "Stage Quirks", un() ? "On" : "Off", !un()),
      B("ults", "Ultimates", En() ? "On" : "Off", !En()),
      (xt("mode").hidden = !o.canTeam),
      (xt("friendly").hidden = !a()),
      B("mode", "Battle", a() ? "Teams" : "Free for All", !1),
      B("friendly", "Friendly Fire", t.friendly ? "On" : "Off", !t.friendly));
    let L = pt(),
      P = v() && L.find(Ra),
      W = P && aa.has(P.index);
    ((xt("ffapair").hidden = !P),
      P &&
        ((xt("ffasplit").textContent = W ? "Use Them as One" : "Split the Joy-Cons"),
        (xt("ffapairsay").textContent = W
          ? "One Joy-Con each: hold it sideways and press any button."
          : "Two players? Each of you can play with one Joy-Con.")),
      (xt("ffatouch").hidden =
        !v() || !R() || !L.length || o.at("keys") >= 0 || o.people().length === Hi),
      x(),
      Z());
  }
  function ie(y, O, C) {
    y.hidden = !C;
    let $ = o.people().length > 1 || (typeof O.by == "string" && O.by !== "keys") ? I(O.by) : "",
      B = `${C} ${$}`;
    if (y.dataset.key !== B) {
      if (((y.dataset.key = B), !C)) return y.replaceChildren();
      y.replaceChildren(
        ...(C === "ready"
          ? [ft("span", "check"), ft("strong", "", "Ready!")]
          : [...($ ? [ft("span", "by", $)] : []), ft("span", "wait", "Choosing...")]),
      );
    }
  }
  function te(y, O, C, $) {
    let B = (W) => () => {
      ((c = C), o.put(C, { level: W }), Q(), H());
    };
    if (((y.tools.hidden = !1), O.by !== "bot")) {
      y.tools.hidden = !0;
      return;
    }
    let L = o.canDrop
        ? [
            M(
              "off",
              "\xD7",
              () => {
                (o.drop(C), Q(), H());
              },
              "Remove Bot",
            ),
          ]
        : [],
      P = [
        M("less", "\u2212", B(O.level - 1), "Lower Level"),
        ft("em", "", `${O.level}`),
        M("more", "+", B(O.level + 1), "Higher Level"),
      ];
    $
      ? y.tools.replaceChildren(
          M(`dum${O.level ? "" : " chosen"}`, "Dummy", B(0)),
          ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((W) =>
            M(
              `lv${W <= O.level ? " lit" : ""}${W === O.level ? " chosen" : ""}`,
              `${W}`,
              B(W),
              `Level ${W}`,
            ),
          ),
          ...P,
          ...L,
        )
      : y.tools.replaceChildren(...P, ...L);
  }
  function V() {
    let y = xt("pickme"),
      O = [...qe, "random"],
      C = O.length,
      $ = C <= 12 ? 1 : C <= 28 ? 2 : 3,
      B = C <= 9 ? Math.ceil(C / 2) : C <= 15 ? 5 : C <= 24 ? 6 : 8;
    for (let [L, P] of [
      ["--n", Math.ceil(C / $)],
      ["--r", $],
      ["--pn", B],
      ["--pr", Math.ceil(C / B)],
    ])
      y.style.setProperty(L, P);
    [...y.children].map((L) => L.dataset.ch).join() !== O.join() &&
      y.replaceChildren(
        ...O.map((L) => {
          let P = M("tile", "", () => re(L));
          if (
            ((P.dataset.ch = L), (P.title = L === "random" ? "Random" : ce[L].name), L === "random")
          )
            P.append(ft("span", "any", "?"));
          else {
            let W = ft("img");
            ((W.src = `assets/cast/${L}.jpg`), (W.alt = ""), P.append(W));
          }
          return (P.append(ft("b", "", P.title), ft("span", "marks")), P);
        }),
      );
    for (let L of y.children) {
      let P = o.seats
        .map((W, K) => [W, K])
        .filter(([W]) => W?.ch === L.dataset.ch && !(W.by === "bot" && !W.level));
      (L.classList.toggle(
        "chosen",
        P.some(([, W]) => W === c),
      ),
        L.classList.toggle("mine", v() && P.some(([W]) => W.by !== "bot" && !W.ready)),
        L.style.setProperty("--c", Ee[L.dataset.ch] || "#a5b4fc"),
        L.lastChild.replaceChildren(
          ...P.map(([W, K]) => {
            let Y = ft(
              "i",
              hc(o, K).state === "ready" ? "in" : "",
              W.by === "bot" ? "Bot" : `P${K + 1}`,
            );
            return (Y.style.setProperty("--s", r(K)), Y);
          }),
        ));
    }
  }
  function re(y) {
    let O = o.seats[c];
    if (!O) return;
    let C = O.by !== "bot";
    if (
      (C && y === "random" && (y = qe[Math.floor(Math.random() * qe.length)]),
      !C && !O.level && o.put(c, { level: O.awake || 3 }),
      o.put(c, { ch: y }),
      y !== "random" && e.say(y),
      C)
    ) {
      O.ready = !0;
      let $ = o.seats.findIndex((B) => B?.by === "bot");
      ($ >= 0 && (c = $), ne());
    }
    (Q(), H());
  }
  let ne = () => {
    if (o.ready) {
      if ((l.classList.remove("joining"), o.seats[c]?.by !== "bot")) {
        let y = o.seats.findIndex((O) => O?.by === "bot");
        y >= 0 && (c = y);
      }
    } else l.classList.add("joining");
  };
  function Q() {
    let y = o.people()[0];
    y &&
      ((t.me = y.ch),
      (t.alt = (t.alt || []).filter((C) => C !== y.ch).concat(y.alt ? [y.ch] : [])));
    let O = o.bots();
    (O.length && (t.bots = O.map((C) => ({ ch: C.ch, alt: C.alt, level: C.slept ? 0 : C.level }))),
      (t.places = [...o.team]),
      n(),
      Te());
  }
  function Te() {
    let y = [...o.people(), ...o.bots()];
    e.expect?.(
      o
        .line(() => 0, a())
        .map((O, C) => ({
          i: C,
          ch: y[C].ch === "random" ? "random" : O.by === "dummy" ? "dummy" : O.ch,
          other: !!O.alt,
        })),
    );
  }
  function Ce(y, O) {
    if (f && f.by === y) {
      b(O);
      return;
    }
    let C = o.people().length,
      $ = o.press(y, O),
      B = o.seats[o.at(y)];
    if ($) {
      if ($ === "back") {
        e.show("title");
        return;
      }
      if ($ === "top") {
        f || ((f = { by: y, key: ["stocks"] }), H(), x(!0));
        return;
      }
      if (
        ($ === "join" && (c = o.at(y)),
        $ === "turn" && (c = o.at(y)),
        $ === "ready" && e.say(B.ch),
        $ === "go")
      ) {
        xt("tostage").click();
        return;
      }
      (ne(), Q(), C !== o.people().length && !v() && l.classList.toggle("joining", !o.ready), H());
    }
  }
  function Z() {
    let y = xt("ffasay");
    if (((y.hidden = !v()), y.hidden)) return;
    let O = f?.by ?? o.people().find((B) => !B.ready)?.by,
      C =
        O === "keys"
          ? { A: "Enter", B: "Esc" }
          : { A: "A", B: "B", ...Bo(yo().find((B) => B.index === O)) },
      $ = f
        ? [
            ["\u25C0 \u25B2 \u25BC \u25B6", "Move", "spare"],
            [C.A, "Choose"],
            [C.B, "Back to Fighters"],
          ]
        : [
            ["\u25C0 \u25B6", "Fighter", "spare"],
            ["\u25BC", "Costume"],
            ["\u25B2", "Options"],
            [C.A, "Ready"],
            ...(o.taken().length < Hi || o.bots().length
              ? [["Any Button", "Join a Friend", "spare"]]
              : []),
          ];
    y.replaceChildren(...$.flatMap(([B, L, P = ""]) => [ft("b", P, B), ft("span", P, L)]));
  }
  addEventListener(
    "keydown",
    (y) => {
      if (!A() || !v() || !y.isTrusted || y.ctrlKey || y.altKey || y.metaKey) return;
      let O = th(y.code, e.map(), "select");
      O &&
        (y.preventDefault(),
        y.stopImmediatePropagation(),
        !(y.repeat && !["left", "right"].includes(O)) && Ce("keys", O));
    },
    !0,
  );
  let ae = (y) => {
      (o.gone(y), u.delete(y), aa.add(y));
    },
    ge = (y) => {
      for (let O of [`${y}L`, `${y}R`].sort((C, $) => o.at($) - o.at(C))) {
        let C = o.seats[o.at(O)];
        (o.gone(O), u.delete(O), C?.fresh && (C.by = y));
      }
      (s.delete(y), aa.delete(y));
    };
  ((xt("ffasplit").onclick = () => {
    let y = pt().find(Ra);
    y &&
      (aa.has(y.index) ? ge(y.index) : (s.add(y.index), ae(y.index)),
      xt("ffasplit").blur(),
      ne(),
      H());
  }),
    (xt("ffatouch").onclick = () => {
      xt("ffatouch").blur();
      let y = o.people();
      (y.length === 1 && yo().some((O) => O.index === y[0].by) && (y[0].fresh = !1),
        Ce("keys", "a"));
    }));
  function ue() {
    for (let y of pt())
      Ra(y) &&
        (aa.has(y.index)
          ? !s.has(y.index) &&
            o.at(`${y.index}L`) < 0 &&
            o.at(`${y.index}R`) < 0 &&
            !y.buttons.some((O) => O.pressed) &&
            (aa.delete(y.index), H())
          : v() && !o.seats[o.at(y.index)]?.ready && Fp(y) && (ae(y.index), ne(), H()));
  }
  function pe() {
    if (!A()) {
      (u.clear(), lr.clear(), (xe = !1));
      return;
    }
    (requestAnimationFrame(pe), ue());
    let y = yo(),
      O = y.map((C) => C.index).join();
    if (O !== d) {
      d = O;
      for (let C of o.people()) C.by !== "keys" && !y.some(($) => $.index === C.by) && o.gone(C.by);
      (ne(), H());
    }
    lr.clear();
    for (let C of y) o.at(C.index) < 0 && lr.add(C.index);
    for (let C of y) {
      let $ = u.get(C.index) || {
          ask: eh(),
          again: Qc(),
          any: typeof C.index == "string" ? !1 : void 0,
          was: { a: !0, b: !0, start: !0 },
        },
        B = $.ask([C]),
        L = $.again(B.dir),
        P = (Le) => B[Le] && !$.was[Le],
        W = [L, P("a") && "a", P("b") && "b", P("start") && "start"].filter(Boolean),
        K = C.buttons.some((Le) => Le.pressed),
        Y = o.at(C.index) >= 0,
        le = o.people().length === 1 && o.people()[0].fresh;
      if (
        (!Y && (!le || !W.length) && W.splice(0, 9, ...(K && $.any === !1 ? ["a"] : [])),
        ($.any = K),
        ($.was = B),
        u.set(C.index, $),
        (v() && be) || !Y)
      )
        for (let Le of W) Ce(C.index, Le);
    }
    be = v();
  }
  addEventListener("pointermove", (y) => {
    f && y.isTrusted && y.pointerType === "mouse" && y.movementX ** 2 + y.movementY ** 2 > 9 && k();
  });
  let xe = !1,
    be = !0,
    G = () => {
      ((d = "?"), e.show("select"));
    },
    se = () => {
      for (let y of o.taken())
        y.ch !== "random" && !qe.includes(y.ch) && (y.ch = y.by === "bot" ? "random" : qe[0]);
      (k(), ne(), H(), Te(), xe || ((xe = !0), requestAnimationFrame(pe)));
    },
    fe = () => {
      let y = yo().find((C) => C.buttons.some(($) => $.pressed)),
        O = y ? y.index : "keys";
      (o.open(O, { ch: t.me, alt: j(t.me) }, Xb(t)), o.again(), (c = Math.max(0, o.at(O))), G());
    };
  xt("back").onclick = () => {
    v()
      ? e.show("title")
      : (o.again(),
        (c = Math.max(
          0,
          o.seats.findIndex((y) => y && y.by !== "bot"),
        )),
        ne(),
        H());
  };
  let he = (y, O) => {
    xt(y).onclick = () => {
      (O(), n(), H());
    };
  };
  return (
    he("stocks", () => {
      t.stocks = (t.stocks % 5) + 1;
    }),
    he("ults", () => xr(!En())),
    he("quirks", () => kr(!un())),
    he("time", () => {
      t.time = t.time >= 8 ? 0 : t.time + 2;
    }),
    he("mode", () => {
      t.teams = !t.teams;
    }),
    he("friendly", () => {
      t.friendly = !t.friendly;
    }),
    (xt("tostage").onclick = () => {
      if (i()) {
        let y = xt("selectsay");
        (H(), y.classList.remove("no"), y.offsetWidth, y.classList.add("no"));
        return;
      }
      for (let y of o.people()) y.ready = !0;
      (ne(),
        Q(),
        (h = o.line(Math.random, a())),
        e.expect?.(
          h.map((y, O) => ({ i: O, ch: y.by === "dummy" ? "dummy" : y.ch, other: !!y.alt })),
          !0,
        ),
        e.stage(h));
    }),
    {
      open: fe,
      room: o,
      wake: se,
      get line() {
        return h;
      },
      rules() {
        G();
      },
    }
  );
}
var Zb = ve.A | ve.B | ve.Z,
  Qb = 14,
  e5 = 8,
  t5 = 14,
  n5 = 45;
function o5(e, t, n) {
  let o = e.f[t],
    a = e.f[n],
    r = a.x - o.x;
  return e.f.findIndex((i, s) => {
    if (!Ku(e, t, s) || i.out || (e.stocks && e.stocks[s] <= 0)) return !1;
    let l = (i.x - o.x) * (r < 0 ? -1 : 1),
      u = Math.max(0, Math.min(1, l / (Math.abs(r) || 1)));
    return l > -e5 && l < Math.abs(r) + t5 && Math.abs(i.y - (o.y + (a.y - o.y) * u)) < Qb;
  });
}
function Jp(e, t, n, o) {
  if (!e.teams || !e.friendly) return o;
  let a = e.f[t],
    r = o.b & ~a.pb & Zb,
    i = Math.abs(o.cx) > 0.5 || Math.abs(o.cy) > 0.5;
  if (
    (!r && !i) ||
    zn(a)[a.st] ||
    co.has(a.st) ||
    a.y < 0 ||
    Math.abs(a.x) > Be[e.map].half ||
    o5(e, t, n) < 0
  )
    return o;
  let s = !a.air && e.frame % n5 === t * 7;
  return {
    ...o,
    cx: 0,
    cy: 0,
    b: (o.b & ~r) | (s ? ve.X : 0),
    ...(s ? { x: e.f[n].x > a.x ? 1 : -1, y: 0 } : {}),
  };
}
var Xp = [
    ["joycon", "Joy-Cons"],
    ["pro", "Switch Pro"],
    ["xbox", "Xbox"],
    ["ps", "PlayStation"],
    ["backbone", "Backbone"],
    ["gc", "GameCube"],
  ],
  zp = {
    mac: "On the Mac, open System Settings, then Bluetooth.",
    windows:
      "In Windows, open Settings, then Bluetooth & devices. Choose Add device, then Bluetooth.",
    iphone: "Open Settings, then Bluetooth.",
    android: "Open Settings, then Connected devices. Tap Pair new device.",
    other: "Open your Bluetooth settings.",
  },
  Zp = (e, t = 0) => {
    let { device: n } = rl(e, t);
    return n === "windows" && !/Windows/.test(e) ? "other" : n;
  };
function Qp(e, t) {
  let n = (i) =>
      t === "mac"
        ? `Click Connect next to ${i}.`
        : t === "iphone" || t === "android"
          ? `Tap ${i}.`
          : `Choose ${i}.`,
    o = zp[t] || zp.other,
    a = "Come back here and press any button on it.",
    r = t !== "iphone" && t !== "android";
  return e === "joycon"
    ? {
        steps: [
          "Slide the Joy-Con off the Switch, and turn the Switch off.",
          o,
          "Hold the small round button on its flat side, between SL and SR, until the lights run back and forth.",
          n("Joy-Con (L) or Joy-Con (R)"),
          `Do the same with the other one${t === "android" ? "" : ". Together they work as one controller"}.`,
          "Come back here and press any button on them.",
        ],
        note: "One Joy-Con each? Split them under Offline. These steps are for Switch 1; no Joy-Con 2 yet.",
      }
    : e === "pro"
      ? {
          steps: [
            "Turn the Switch off.",
            o,
            "Hold the small round button on top, next to the USB port, until the lights run back and forth.",
            n("Pro Controller"),
            a,
          ],
          note: `${t === "windows" ? "A USB cable works, too. " : ""}The Switch 2 Pro Controller is not supported yet.`,
        }
      : e === "xbox"
        ? {
            steps: [
              "Press the Xbox button to turn the controller on.",
              o,
              "Hold the small Pair button on top, next to the USB port, until the Xbox button flashes fast.",
              n("Xbox Wireless Controller"),
              a,
            ],
            note: `${t === "windows" ? "A USB cable works, too. " : ""}The first Xbox One controllers have no Bluetooth.`,
          }
        : e === "ps"
          ? {
              steps: [
                "If the controller is on, hold the PS button until its lights go out.",
                o,
                "Hold Create (PS5) or Share (PS4). Then hold the PS button, too, until the light bar flashes.",
                n("the controller in the list"),
                a,
              ],
              note: "A USB cable works, too.",
            }
          : e === "backbone"
            ? {
                steps: [
                  "Pull the Backbone open.",
                  "Slide your phone in, so the plug goes into its port.",
                  r
                    ? "Open playworldfall.com on the phone and press any button on the Backbone."
                    : "Come back here and press any button on it.",
                ],
                note: "It plugs in, so there is nothing to pair over Bluetooth.",
              }
            : {
                steps: [
                  `Plug a GameCube adapter into ${r ? "a USB port" : "a computer. Phones and tablets can't use one"}.`,
                  "If the adapter has a switch, set it to PC.",
                  "Plug in the controller and press any button on it.",
                ],
                note: "If a button feels wrong, choose Set Up Controller.",
              };
}
var e1 = (e) =>
    /joy-?con l\+r|joy-?con \(l\/r\)/i.test(e.id)
      ? "Joy-Cons, Left + Right"
      : e.id
          .replace(/\s*\((?!L\)|R\)).*$/, "")
          .replace(
            /^joy-?con \((l|r)\)(?: gamepad)?$/i,
            (t, n) => `${/l/i.test(n) ? "Left" : "Right"} Joy-Con`,
          ) || "Controller",
  Xe = (e) => document.getElementById(e),
  t1 = ["A", "B", "X", "Y", "Z", "L", "R", "LS", "T"],
  a5 = { LS: "Light Shield", T: "Taunt" },
  r5 = {
    taught: "Your controller is set up. Press the buttons to test them.",
    known: "Adapter detected! Press the buttons to test them.",
    standard: "Controller detected! Press the buttons to test them.",
    guess: "This is a new kind of controller. Set it up once, and the game will remember it.",
  };
function n1({ show: e, rumble: t }) {
  let n = null,
    o = null,
    a = null,
    r = "",
    i = "",
    s = null,
    l = "joycon",
    u = Zp(navigator.userAgent, navigator.maxTouchPoints);
  function c() {
    let g = Qp(l, u);
    (Xe("pairkinds").replaceChildren(
      ...Xp.map(([w, S]) => {
        let m = document.createElement("button");
        return (
          (m.textContent = S),
          (m.className = w === l ? "chosen" : ""),
          m.setAttribute("aria-pressed", w === l),
          (m.onclick = () => {
            ((l = w),
              (s = !0),
              c(),
              [...Xe("pairkinds").children].find((T) => T.className)?.focus({ preventScroll: !0 }));
          }),
          m
        );
      }),
    ),
      Xe("pairsteps").replaceChildren(
        ...g.steps.map((w) => {
          let S = document.createElement("li");
          return ((S.textContent = w), S);
        }),
      ),
      (Xe("pairnote").textContent = g.note));
  }
  (c(),
    (Xe("padpair").onclick = (g) => {
      ((s = Xe("pairguide").hidden), g.target.blur());
    }));
  function h(g) {
    if (!n) {
      let m = g.find((T) => T.index !== a && T.buttons.some((x) => x.pressed));
      m &&
        !g.some((T) => T.index === a && T.buttons.some((x) => x.pressed)) &&
        ((a = m.index), (r = ""));
    }
    let w = g.find((m) => m.index === a) || g[0];
    a = w?.index ?? null;
    let S = g.map((m) => m.index + m.id).join("|") + a;
    return (
      S !== i &&
        ((i = S),
        (Xe("padlist").hidden = g.length < 2),
        Xe("padlist").replaceChildren(
          ...g.map((m, T) => {
            let x = document.createElement("button");
            return (
              (x.textContent = `${T + 1}. ${e1(m)}`),
              x.classList.toggle("chosen", m === w),
              (x.onclick = () => {
                (n || ((a = m.index), (r = "")), x.blur());
              }),
              x
            );
          }),
        )),
      w
    );
  }
  Xe("padlights").replaceChildren(
    ...t1.map((g) => {
      let w = document.createElement("b");
      return ((w.textContent = a5[g] || g), w);
    }),
  );
  let d = (g, w, S) => {
    let m = g.clientWidth * 0.36;
    g.firstElementChild.style.transform = `translate(${w * m}px, ${-S * m}px)`;
  };
  ((Xe("controller").onclick = () => {
    ((n = null), (r = ""), (s = null), e("padscreen"), p());
  }),
    (Xe("padback").onclick = () => {
      ((n = null), e("title"));
    }),
    (Xe("padteach").onclick = (g) => {
      ((n = n ? null : Wp()), (r = ""), g.target.blur());
    }),
    (Xe("padskip").onclick = (g) => {
      (n?.skip(), g.target.blur());
    }),
    (Xe("padforget").onclick = () => {
      Jc(o, null);
    }),
    (Xe("padrumble").onclick = (g) => {
      (t.set(!t.on), t.on && t.test(pt().find((w) => w.index === a)), g.target.blur());
    }));
  let f = (g, w) => {
    Xe(g).textContent !== w && (Xe(g).textContent = w);
  };
  function p() {
    if (Xe("padscreen").hidden) return;
    requestAnimationFrame(p);
    let g = pt(),
      w = a,
      S = h(g);
    (n && a !== w && (n = null), (o = S?.id ?? null));
    let m = !n && (s ?? !S);
    if (
      (Xe("pairguide").hidden === m &&
        ((Xe("pairguide").hidden = !m),
        (Xe("padrow").hidden = m),
        f("padpair", m ? "Hide Pairing Steps" : "How to Pair")),
      (Xe("padpair").hidden = !!n),
      f("padname", S ? e1(S) : ""),
      (Xe("padteach").disabled = !S),
      (Xe("padrumble").hidden = !!n || !t?.can(S)),
      f("padrumble", `Rumble: ${t?.on ? "On" : "Off"}`),
      !S)
    ) {
      ((n = null),
        f("padsay", "Plug in a controller or pair it, then press any button on it."),
        (Xe("padskip").hidden = Xe("padforget").hidden = Xe("padmore").hidden = !0));
      return;
    }
    n && (n.see(S), n.step || (Jc(o, n.map), (n = null), (r = "All set! ")));
    let { map: T, from: x } = eo(S),
      k = go(S, n ? n.map : T),
      b = n?.step;
    ((Xe("padmore").hidden = g.length < 2 || !!n),
      f(
        "padsay",
        b
          ? `${b.n} of ${b.of}. ${b.say}.`
          : r +
              r5[x] +
              (Ra(S)
                ? " Two Joy-Cons work as one controller. To split them, choose Offline, then Split the Joy-Cons."
                : ""),
      ),
      f("padteach", n ? "Cancel" : "Set Up Controller"),
      (Xe("padskip").hidden = !n),
      (Xe("padforget").hidden = !!n || x !== "taught"),
      d(Xe("gate1"), k.x, k.y),
      d(Xe("gate2"), k.cx, k.cy),
      t1.forEach((v, A) => Xe("padlights").children[A].classList.toggle("on", !!(k.b & ve[v]))));
  }
}
var r1 = "skybreak.rift.pf.inputs",
  o1 = "skybreak.rift.pf.inputs.new",
  gn = (e) => document.getElementById(e),
  s1 = [
    ["L", "L", "guard", 2, 0, 24, 15],
    ["R", "R", "guard", 74, 0, 24, 15],
    ["LS", "Light", "guard", 28, 0, 18, 15],
    ["Z", "Z", "hit", 54, 0, 18, 15],
    ["T", "Taunt", "other", 28, 72, 19, 19],
    ["A", "A", "hit", 75, 38, 15, 27],
    ["B", "B", "hit", 63, 55, 11, 20],
    ["X", "X", "jump", 91, 36, 9, 26],
    ["Y", "Y", "jump", 74, 20, 17, 15],
  ],
  s5 = (e) => ({
    on: new Set(s1.map(([t]) => t).filter((t) => e.b & ve[t])),
    move: [e.x, -e.y || 0],
    smash: [e.cx, -e.cy || 0],
  });
function a1(e) {
  let t = (i, s, l, u, c, h = "b") => {
    let d = document.createElement(h);
    return (
      (d.className = i),
      (d.style.cssText = `left:${s}%;top:${l}%;width:${u}%;height:${c}%`),
      e.append(d),
      d
    );
  };
  (e.classList.add("padpic"), e.setAttribute("aria-hidden", "true"));
  let n = (i, s, l, u, c) => {
      let h = t(`gatepic ${i}`, s, l, u, c, "span");
      return (h.append(document.createElement("i")), h.firstChild);
    },
    o = n("move", 4, 24, 22, 52),
    a = n("smash", 50, 62, 14, 34),
    r = s1.map(([i, s, l, ...u]) => {
      let c = t(l, ...u);
      return ((c.textContent = s), [i, c]);
    });
  return (i) => {
    let s = s5(i);
    for (let [l, u] of r) u.classList.toggle("on", s.on.has(l));
    for (let [l, [u, c]] of [
      [o, s.move],
      [a, s.smash],
    ])
      ((l.style.transform = `translate(${(u * 62).toFixed(0)}%,${(c * 62).toFixed(0)}%)`),
        l.classList.toggle("on", !!(u || c)));
  };
}
var Sl = [
    ["off", "Off"],
    ["on", "Small"],
    ["large", "Large"],
    ["words", "Words"],
  ],
  i1 = 3;
function i5(e) {
  let t = (n) => Object.keys(e).find((o) => e[o] === n);
  return [
    [["left", "right"], "Move"],
    [["x"], "Jump", "y"],
    [["a"], "Attack"],
    [["cleft", "cright"], "Smash"],
    [["b"], "Special"],
    [["l"], "Shield", "r"],
    [["z"], "Grab"],
  ]
    .map(([n, o, a]) => [n.map((r) => t(r) ?? (a && t(a))), o])
    .filter(([n]) => n.every(Boolean));
}
var l5 = (e) =>
    Math.max(
      0,
      Sl.findIndex(([t]) => t === e),
    ),
  c5 = (e, t) => {
    let n = e.getItem(r1);
    return (n === null && t && e.setItem(o1, "1"), n === null && e.getItem(o1) ? i1 : l5(n));
  },
  h5 = 2500;
function l1({ box: e, map: t, changed: n = () => {} }) {
  let o = () => {
      try {
        return c5(localStorage, Ar);
      } catch {
        return 0;
      }
    },
    a = { x: 0, y: 0, cx: 0, cy: 0, b: 0 },
    r = [a1(gn("padpic")), a1(gn("matchpad"))],
    i = ["padinputs", "keyinputs", "pauseinputs"].map(gn),
    s = o(),
    l = !1,
    u = a,
    c = 0,
    h = "",
    d = () => {
      let p = t(),
        g = JSON.stringify(p);
      g !== h &&
        ((h = g),
        gn("matchwords").replaceChildren(
          ...i5(p).map(([w, S]) => {
            let m = document.createElement("span");
            return (
              m.append(
                ...w.map((T) => {
                  let x = document.createElement("kbd");
                  return ((x.dataset.code = T), (x.textContent = rn(T)), x);
                }),
                S,
              ),
              m
            );
          }),
        ));
    },
    f = () => {
      (i.forEach((p) => {
        p.textContent = `Show Inputs in Matches: ${Sl[s][1]}`;
      }),
        gn("inputs").classList.toggle("large", s === 2));
    };
  return (
    i.forEach((p) => {
      p.onclick = () => {
        s = (s + 1) % Sl.length;
        try {
          localStorage.setItem(r1, Sl[s][0]);
        } catch {}
        (f(), n(), (c = performance.now() + h5), p.blur());
      };
    }),
    f(),
    {
      get on() {
        return s > 0;
      },
      reload() {
        ((s = o()), f());
      },
      note(p, g) {
        ((u = p), g ? (l = !0) : e.held.size && (l = !1));
      },
      draw(p) {
        let g = s > 0 && (p || performance.now() < c) && !document.body.classList.contains("touch");
        if (((gn("inputs").hidden = !g), !g && gn("box").hidden)) return;
        let w = g && s === i1 && !l;
        (w && d(),
          (gn("keys").hidden = l),
          (gn("matchkeys").hidden = l || w),
          (gn("matchwords").hidden = !w),
          gn("inputs").classList.toggle("words", w));
        for (let S of ["padpic", "matchpad"]) gn(S).hidden = !l;
        if (l) r[g ? 1 : 0](u);
        else
          for (let S of w
            ? gn("matchwords").querySelectorAll("kbd")
            : gn(g ? "matchkeys" : "keys").children)
            S.classList.toggle("on", e.held.has(t()[S.dataset.code]));
      },
    }
  );
}
var u5 = {
  none: ["Play With a Controller!", "Plug one in, or see how to pair yours."],
  on: ["Controller Connected!", "It works in every menu, too."],
};
function c1(e, t) {
  let n = document.getElementById("padcall"),
    o = null;
  ((n.querySelector("i").innerHTML = kl), (n.onclick = e));
  let a = () => {
    let r = pt()[0]?.id ?? "";
    if (r === o) return;
    let i = o === null;
    o = r;
    let [s, l] = u5[r ? "on" : "none"];
    ((n.querySelector("b").textContent = s),
      (n.querySelector("span").textContent = l),
      n.classList.toggle("on", !!r),
      i || t());
  };
  a();
  for (let r of ["gamepadconnected", "gamepaddisconnected"]) addEventListener(r, a);
  setInterval(a, 1e3);
}
var h1 = "skybreak.rift.pf.rumble",
  Lr = (e, t = 1) => Math.min(t, e);
function d5(e, t) {
  let n = e.who === t,
    o = e.kb || 0;
  switch (e.type) {
    case "hit":
      return e.armor
        ? n
          ? { ms: 70, low: 0.2, high: 0.3 }
          : { ms: 110, low: 0.45, high: 0.3 }
        : n && !e.self
          ? { ms: Lr(50 + o * 0.7, 160), low: Lr(o / 260, 0.5), high: Lr(0.15 + o / 200, 0.6) }
          : e.self && !n
            ? null
            : { ms: Lr(80 + o * 2, 380), low: Lr(0.2 + o / 130), high: Lr(0.3 + o / 160) };
    case "ko":
      return n ? { ms: 520, low: 1, high: 0.8 } : { ms: 200, low: 0.35, high: 0.4 };
    case "blocked":
      return n ? { ms: 45, low: 0, high: 0.25 } : { ms: 70, low: 0.15, high: 0.35 };
    case "powershield":
      return n ? { ms: 60, low: 0.3, high: 0.3 } : { ms: 45, low: 0, high: 1 };
    case "break":
      return n ? { ms: 420, low: 0.9, high: 0.6 } : null;
    case "clank":
      return n ? { ms: 80, low: 0.3, high: 0.6 } : null;
    case "tech":
      return n ? { ms: 50, low: 0.1, high: 0.55 } : null;
    default:
      return null;
  }
}
function u1({ padOf: e, storage: t = globalThis.localStorage, now: n = () => performance.now() }) {
  let o = !0;
  try {
    o = t?.getItem(h1) !== "off";
  } catch {}
  let a = [null, null],
    r = (i, s) => {
      try {
        i?.vibrationActuator
          ?.playEffect?.("dual-rumble", {
            startDelay: 0,
            duration: Math.round(s.ms),
            strongMagnitude: s.low,
            weakMagnitude: s.high,
          })
          ?.catch?.(() => {});
      } catch {}
    };
  return {
    get on() {
      return o;
    },
    set(i) {
      o = i;
      try {
        t?.setItem(h1, i ? "on" : "off");
      } catch {}
    },
    can: (i) => typeof i?.vibrationActuator?.playEffect == "function",
    event(i, s = [0]) {
      if (o)
        for (let l of s) {
          let u = d5(i, l);
          if (!u) continue;
          let c = n(),
            h = u.low + u.high,
            d = a[l];
          if (d && d.until > c && d.force > h) continue;
          let f = e(l);
          f && ((a[l] = { until: c + u.ms, force: h }), r(f, u));
        }
    },
    test(i) {
      r(i, { ms: 220, low: 0.7, high: 0.6 });
    },
  };
}
var f5 = 0.2875,
  d1 = 80;
function p5(e, t, n) {
  let o = Math.hypot(e, t),
    a = o > n ? 1 / o : 1 / n,
    r = (i) => {
      let s = Math.round(i * a * d1) / d1;
      return Math.abs(s) < f5 ? 0 : s;
    };
  return { x: r(e) || 0, y: r(-t) || 0 };
}
var m5 = (e, t, n, o, a = !1) =>
  a && Math.hypot(t - e.x, n - e.y) <= o * 1.35 ? { x: e.x, y: e.y } : { x: t, y: n };
function g5(e, t, n, o) {
  let a = t - e.x,
    r = n - e.y,
    i = Math.hypot(a, r),
    s = o * 1.3;
  return i <= s ? e : { x: t - (a * s) / i, y: n - (r * s) / i };
}
function y5(e, t, n, o, a, r) {
  let i = (s, l, u) => (s * o) / Math.min(o, Math.max(o * 0.45, (s < 0 ? l : u) - 6));
  return { x: i(t - e.x, e.x, a - e.x), y: i(n - e.y, e.y, r - e.y) };
}
function w5(e = 3, t = 8, n = 14) {
  let o = { x: 0, y: 0 },
    a = { x: 0, y: 0 },
    r = { x: 0, y: 0 },
    i = { x: 0, y: 0 },
    s = { x: 0, y: 0 };
  return (l, u = !1) => {
    let c = Math.hypot(l.x, l.y);
    for (let h of ["x", "y"]) {
      let d = l[h];
      if (!d) {
        o[h] = a[h] = r[h] = i[h] = s[h] = 0;
        continue;
      }
      if (
        d * o[h] <= 0 &&
        (c > r[h] + 0.04 && ((r[h] = c), (a[h] = 0)), c < 0.92 && !u && ++a[h] < e && ++i[h] < t)
      ) {
        o[h] = 0;
        continue;
      }
      if (s[h] && ++s[h] <= n && Math.abs(d) >= 0.92 && Math.abs(o[h]) < 0.8 && d * o[h] > 0) {
        o[h] = a[h] = r[h] = i[h] = s[h] = 0;
        continue;
      }
      (d * o[h] <= 0 ? (s[h] = Math.abs(d) < 0.92 && !u ? 1 : 0) : s[h] > n && (s[h] = 0),
        (o[h] = d),
        (a[h] = r[h] = i[h] = 0));
    }
    return { ...o };
  };
}
function f1(e, t, n, o) {
  let a = null,
    r = o;
  for (let i of e) {
    let s = Math.abs(t - i.x) / (i.w / 2),
      l = Math.abs(n - i.y) / (i.h / 2),
      u = Math.hypot(s, l),
      c = u <= 1 ? (u - 1) * 0.001 : Math.hypot(t - i.x, n - i.y) * (1 - 1 / u);
    c < r && ((r = c), (a = i.k));
  }
  return a;
}
var p1 = "skybreak.rift.pf.touch",
  b5 = () => {
    try {
      return localStorage.getItem(p1) === "fixed";
    } catch {
      return !1;
    }
  },
  k5 = ["A", "B", "X", "Y", "Z", "L", "R"];
function m1({ playing: e, start: t }) {
  let n = document.getElementById("touch"),
    o = {},
    a = new Map(),
    r = new RiftTouchButtons(k5),
    i = {},
    s = w5();
  for (let x of [...k5, "start"]) {
    let k = document.createElement("i");
    ((k.className = `tb t${x}`),
      (k.textContent = x === "start" ? "" : x),
      RiftTouchButtons.label(k, x),
      n.append(k),
      (o[x] = k));
  }
  for (let x of ["move", "c"]) {
    let k = document.createElement("i"),
      b = document.createElement("i");
    ((k.className = `ts ts-${x}`),
      (b.textContent = x === "c" ? "C" : ""),
      k.append(b),
      n.append(k),
      (i[x] = { g: k, n: b, x: 0, y: 0 }));
  }
  let l = [],
    u = 4,
    c = {},
    h = !1,
    d = b5(),
    f = (x) => y5(x.mid, x.x, x.y, g(x.stick), innerWidth, innerHeight),
    p = () => {
      let x = (k) => {
        let b = k.getBoundingClientRect();
        return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height };
      };
      for (let k of Object.values(i)) k.g.style.transform = "";
      ((l = Object.entries(o)
        .map(([k, b]) => ({ k, ...x(b) }))
        .filter((k) => k.w)),
        r.layout(l),
        (c = Object.fromEntries(Object.entries(i).map(([k, b]) => [k, x(b.g)]))),
        (u = (c.move.w || 130) / 34));
    },
    g = (x) => c[x].w * 0.42,
    w = () => {
      let x = new Set([...a.values()].map((k) => k.button));
      for (let [k, b] of Object.entries(o)) b.classList.toggle("on", x.has(k));
      for (let [k, b] of Object.entries(i)) {
        let v = [...a.values()].find((D) => D.stick === k),
          A = c[k];
        if (!A) continue;
        (b.g.classList.toggle("on", !!v),
          (b.g.style.transform = v ? `translate(${v.mid.x - A.x}px, ${v.mid.y - A.y}px)` : ""));
        let j = g(k),
          M = v && f(v),
          E = v ? Math.min(1, j / (Math.hypot(M.x, M.y) || 1)) : 0;
        b.n.style.transform = v ? `translate(${M.x * E}px, ${M.y * E}px)` : "";
      }
    },
    S = (x) => {
      r.release(x);
      a.delete(x) && w();
    },
    m = () => {
      (a.clear(), r.clear(), w());
    },
    T = (x) => {
      h !== x &&
        ((h = x),
        document.body.classList.toggle("touch", x),
        m(),
        dispatchEvent(new Event("resize")));
    };
  (n.addEventListener("pointerdown", (x) => {
    if ((x.preventDefault(), T(!0), !e())) return;
    [...a.keys()].length || p();
    try {
      n.setPointerCapture(x.pointerId);
    } catch {}
    let k = x.clientX,
      b = x.clientY,
      v = f1(l, k, b, u * 3.5);
    if (v === "start") {
      (m(), t());
      return;
    }
    let A = { x: k, y: b, button: v, stick: null };
    if (v) r.press(x.pointerId, v);
    else {
      let j = k < innerWidth / 2 ? "move" : "c",
        M = [...a.values()].some((D) => D.stick === j),
        E = innerHeight - b > u * (j === "c" ? 38 : 76);
      if (M || E) return;
      ((A.stick = j), (A.mid = m5(c[j], k, b, g(j), d)));
    }
    (a.set(x.pointerId, A), w());
  }),
    n.addEventListener("pointermove", (x) => {
      let k = a.get(x.pointerId);
      if (k) {
        if (((k.x = x.clientX), (k.y = x.clientY), k.stick))
          k.mid = g5(k.mid, k.x, k.y, g(k.stick));
        else {
          let b = f1(l, k.x, k.y, u * 2);
          b && b !== k.button && b !== "start" && ((k.button = b), r.press(x.pointerId, b));
        }
        w();
      }
    }));
  for (let x of ["pointerup", "pointercancel", "lostpointercapture"])
    n.addEventListener(x, (k) => S(k.pointerId));
  for (let x of ["contextmenu", "touchstart", "touchmove", "touchend"])
    n.addEventListener(x, (k) => k.preventDefault(), { passive: !1 });
  return (
    document.addEventListener("gesturestart", (x) => x.preventDefault()),
    addEventListener("resize", () => {
      (a.size && m(), p());
    }),
    addEventListener(
      "pointerdown",
      (x) => {
        x.pointerType === "touch" && T(!0);
      },
      !0,
    ),
    addEventListener(
      "keydown",
      (x) => {
        x.isTrusted && !/INPUT|TEXTAREA/.test(x.target?.tagName || "") && T(!1);
      },
      !0,
    ),
    globalThis.matchMedia?.("(hover: none) and (pointer: coarse)").matches && T(!0),
    {
      clear: m,
      wear: T,
      get on() {
        return h;
      },
      get fixed() {
        return d;
      },
      fix(x) {
        d = x;
        try {
          localStorage.setItem(p1, x ? "fixed" : "floating");
        } catch {}
      },
      read() {
        let buttons = r.read(ve);
        if (!a.size && !buttons) return (s({ x: 0, y: 0 }), null);
        let x = { x: 0, y: 0, cx: 0, cy: 0, b: buttons };
        for (let k of a.values())
          if (k.stick) {
            let b = f(k),
              v = p5(b.x, b.y, g(k.stick));
            k.stick === "c" ? ((x.cx = v.x), (x.cy = v.y)) : ((x.x = v.x), (x.y = v.y));
          }
        return (Object.assign(x, s(x, !!(x.b & ~(ve.L | ve.R)))), x);
      },
    }
  );
}
var Ba = { on: !1 },
  x5 = 25,
  Tl = {},
  w1 = ["ranked", "unranked", "direct", "offline"],
  nh = (e) => typeof e == "string" && /^\w+$/.test(e),
  Ls = (e) => Number.isInteger(e) && e >= 0,
  $s = (e, t) => [e].flat().length > 0 && [e].flat().every(t),
  Os = (e, t) => [e].flat().includes(t),
  oh = {
    won: [(e, t, n) => !e || t.w === n, (e) => typeof e == "boolean"],
    as: [(e, t, n) => Os(e, t.c[n]), (e) => $s(e, nh)],
    against: [(e, t, n) => Os(e, t.c[1 - n]), (e) => $s(e, nh)],
    stage: [(e, t) => Os(e, t.s), (e) => $s(e, Ls)],
    mode: [(e, t, n, o) => Os(e, o.mode), (e) => $s(e, (t) => w1.includes(t))],
    skill: [(e, t, n, o) => (o.skill || 0) >= e, (e) => e >= 1 && e <= 9],
    lost: [(e, t, n) => t.k.filter(([o]) => o === n).length <= e, Ls],
    finish: [
      (e, t, n) => {
        let o = t.k.filter(([a]) => a === 1 - n).at(-1);
        return !!o && Os(e, o[1]);
      },
      (e) => $s(e, nh),
    ],
    lands: [
      (e, t, n) => Object.entries(e).every(([o, a]) => (t.u?.[n][o]?.[1] || 0) >= a),
      (e) => !!e && Object.keys(e).length > 0 && Object.values(e).every(Ls),
    ],
  },
  v5 = {
    times: (e) => Ls(e) && e > 0,
    matches: (e) => Ls(e) && e > 0,
    challenger: (e) => e >= 1 && e <= 9,
    say: (e) => typeof e == "string" && e.length > 0,
  };
function S5(e, t) {
  for (let [n, o] of Object.entries(t))
    if (!(oh[n]?.[1] || v5[n])?.(o)) throw new Error(`the challenge of ${e}: ${n}`);
  if (!t.say) throw new Error(`the challenge of ${e}: say`);
  Tl[e] = t;
}
Gt((e, t) => {
  t.challenge && S5(e, t.challenge);
});
var T5 = (e, t, n, o = {}) =>
    t.c.length === 2 &&
    Object.entries({ won: !0, mode: w1, ...e }).every(([a, r]) => !oh[a] || oh[a][0](r, t, n, o)),
  Cl = () => ({ matches: 0, count: {}, due: {}, got: [] }),
  ah = () => (Ba.on ? Object.keys(Tl).filter((e) => !Fi.has(e)) : []),
  rh = (e, t) => !ah().includes(t) || !!e?.got.includes(t);
function b1(e, t, n, o) {
  let a = e || Cl(),
    r = ah();
  if (!r.length || !t?.length) return a;
  let i = a.matches + t.length,
    s = { ...a.count },
    l = { ...a.due };
  return (
    r.forEach((u, c) => {
      if (a.got.includes(u)) return;
      let h = Tl[u],
        d = t.filter((f) => T5(h, f, n, o)).length;
      (d && (s[u] = (s[u] || 0) + d),
        l[u]
          ? (l[u] = { ...l[u], here: !0 })
          : ((s[u] || 0) >= (h.times || 1) || i >= (h.matches || x5 * (c + 1))) &&
            (l[u] = { here: !0, tries: 0 }));
    }),
    { ...a, matches: i, count: s, due: l }
  );
}
function sh(e) {
  let t = ah().find((n) => e?.due[n]?.here && !e.got.includes(n));
  return t ? { ch: t, skill: Math.max(2, (Tl[t].challenger || 6) - 0.7 * e.due[t].tries) } : null;
}
var k1 = (e, t) => ({ ...e, due: { ...e.due, [t]: { here: !1, tries: e.due[t].tries + 1 } } }),
  x1 = (e, t) => {
    if (!e?.due[t] || e.got.includes(t)) return e;
    let { [t]: n, ...o } = e.due;
    return { ...e, due: o, got: [...e.got, t] };
  };
var S1 = "skybreak.rift.pf.unlocks",
  C5 = (e) => e && Number.isInteger(e.matches) && Array.isArray(e.got) && e.due && e.count,
  Is = () => {
    try {
      let e = JSON.parse(localStorage.getItem(S1));
      return C5(e) ? e : Cl();
    } catch {
      return Cl();
    }
  },
  lh = (e) => {
    try {
      localStorage.setItem(S1, JSON.stringify(e));
    } catch {}
  },
  v1 = null,
  ih = new Set(),
  T1 = (e) => (e?.email ? e.unlocks?.got || [] : [...Is().got, ...(e?.unlocks?.got || [])]);
function Ds(e) {
  if (!Ba.on) {
    nc(!!e?.admin);
    return;
  }
  let t = T1(e);
  (nc(!!e?.admin, (n) => rh({ got: t }, n)),
    v1 !== (e?.code || "") && ((v1 = e?.code || ""), (ih = new Set(t))));
}
var ch = (e, t) => rh(e?.unlocks, t);
function C1(e, t, n, o = !1) {
  Ba.on && !e?.email && lh(b1(Is(), [t], 0, { mode: o ? "solo" : "offline", skill: n }));
}
function A1(e) {
  if (!Ba.on) return null;
  Ds(e);
  let t = T1(e).find((a) => !ih.has(a));
  if (t) return (ih.add(t), { ch: t, joined: !0 });
  let n = e?.email ? null : sh(Is()),
    o = n ? null : sh(e?.unlocks);
  return n ? { ...n, online: !1 } : o ? { ...o, online: !0 } : null;
}
var M1 = (e) => lh(k1(Is(), e)),
  E1 = (e) => lh(x1(Is(), e));
function $1(e, t, { w: n, h: o, size: a, edge: r = 62 }) {
  let i = [];
  return e.map((s) => {
    if (!s) return null;
    let l = s.x <= r || s.x >= n - r,
      u = l ? o : n,
      c = (d, f) =>
        i.some((p) => Math.abs(p.x - d) < a && Math.abs(p.y - f) < a) ||
        t.some((p) => Math.abs(p.x - d) < (p.w + a) / 2 && Math.abs(p.y - f) < (p.h + a) / 2),
      h = s;
    for (let d = 0; d < u; d += 2) {
      let f = [d, -d]
        .map((p) => (l ? { x: s.x, y: s.y + p } : { x: s.x + p, y: s.y }))
        .find((p) => p.x >= r && p.x <= n - r && p.y >= r && p.y <= o - r && !c(p.x, p.y));
      if (f) {
        h = f;
        break;
      }
    }
    return (i.push(h), h);
  });
}
function O1(e, t, n = 0, o = 4) {
  if (
    !t ||
    e.y + e.h / 2 <= t.top - o ||
    e.y - e.h / 2 >= t.bottom + o ||
    e.x + e.w / 2 <= t.left - o ||
    e.x - e.w / 2 >= t.right + o
  )
    return [0, 0];
  let a = n || (e.x < (t.left + t.right) / 2 ? -1 : 1);
  return [a < 0 ? t.left - o - e.w / 2 - e.x : t.right + o + e.w / 2 - e.x, a];
}
var L1 = (e, t, n = 9) => (t === null ? e : Math.min(e, t - n));
function I1(
  e,
  t = [],
  { keep: n = null, floor: o = null, step: a = 9, stay: r = 64, near: i = 24, back: s = 34 } = {},
) {
  let l = [],
    u = (h, d, f, p) =>
      Math.abs(h.x - f.x) < (h.w + f.w) / 2 + p && Math.abs(d - f.y) < (h.h + f.h) / 2,
    c = e.map(() => 0);
  for (let h of [...e.keys()].sort((d, f) => !!e[d]?.bot - !!e[f]?.bot || d - f)) {
    let d = e[h];
    if (!d) continue;
    let f = t[h] || 0,
      p = f ? s : i,
      g = (v) => {
        let A = d.y;
        for (let E = 0; E < l.length; E++) {
          let D = l.find((I) => u(d, A, I, p));
          if (!D) break;
          let R = D.y + (v * (D.h + d.h)) / 2;
          A = v < 0 ? Math.min(A, R) : Math.max(A, R);
        }
        let j = A - d.h / 2,
          M = A + d.h / 2;
        return A !== d.y &&
          (j < 2 ||
            M > (o ?? 1 / 0) ||
            (n &&
              j < n.bottom + 4 &&
              M > n.top - 4 &&
              d.x + d.w / 2 > n.left - 4 &&
              d.x - d.w / 2 < n.right + 4))
          ? null
          : A;
      },
      w = g(-1),
      S = g(1),
      m = (v, A) => (v === null ? 1 / 0 : Math.abs(v - d.y) - (Math.sign(f) === A ? r : 0)),
      T = (m(w, 1) <= m(S, -1) ? w : S) ?? d.y,
      x = d.y - T,
      k = f + Math.max(-a, Math.min(a, x - f)),
      b = l.some((v) => u(d, d.y - k, v, 0));
    ((c[h] = b ? x : k), l.push({ ...d, y: d.y - c[h] }));
  }
  return c;
}
function M5(e, t = "") {
  let [, n, o] = /^(.*?)(?: \((.*)\))?$/.exec(e),
    a = (s, l = "") => {
      let [u, c] = s.split("#");
      return { who: u, tag: [c && `#${c}`, l].filter(Boolean).join(" "), fighter: n };
    };
  if (!o) return t ? a(t) : { who: n, tag: "", fighter: "" };
  let r = /^P(\d)$/.exec(o);
  if (r) return { who: `Player ${r[1]}`, tag: "", fighter: n };
  if (o === "player two") return { who: "Player 2", tag: "", fighter: n };
  let i = /^bot (\d+)$/.exec(o);
  return i
    ? { who: "Bot", tag: `Level ${i[1]}`, fighter: n }
    : o.endsWith(", AI")
      ? a(o.slice(0, -4), "AI")
      : a(o);
}
var Al = (e, t) =>
  e.map((n, o) =>
    M5(n, o === 0 && t !== void 0 ? t || (e[1].endsWith("(player two)") ? "Player 1" : "You") : ""),
  );
function Rs(e, t) {
  let n = `${t.who}|${t.tag}|${t.fighter}`;
  if (e.dataset.of === n) return;
  ((e.dataset.of = n), e.classList.toggle("long", t.who.length + t.fighter.length > 13));
  let o = (a, r) => {
    let i = document.createElement(a);
    return ((i.textContent = r), i);
  };
  e.replaceChildren(
    o("b", t.who),
    ...(t.tag
      ? t.tag.split(/ (?=AI$)/).map((a) => {
          let r = o("small", a);
          return (a[0] === "#" && (r.className = "num"), r);
        })
      : []),
    ...(t.fighter ? [o("i", t.fighter)] : []),
  );
}
var Ns = { thorn: 2, vesper: 3, bolt: 4, kira: 5, drakkar: 6, nova: 7, crank: 8, gloop: 9 },
  El = {
    2: {
      short: "When the bell rings, lightning strikes a platform.",
      sign: "The big bell rings, and one platform starts to spark.",
      then: "Lightning strikes it. Whoever is still up there takes 7% and is thrown into the air.",
      use: "Get off in time, or keep your opponent up there.",
      why: "Galewood has always had big storms. The temple stands on top of the hill, so the lightning finds it first.",
    },
    3: {
      short: "Sometimes a thick mist hides everything but the fighters.",
      sign: "The candles flicker, and mist creeps in from the hills and along the floor.",
      then: "For five seconds thick mist hides the whole stage. You only see the fighters and what they throw.",
      use: "You move and hit as always, so remember where the edges are.",
      why: "After sunset the mist creeps in from the hills and swallows everything. Only the light of the shards still shines through.",
    },
    4: {
      short: "A passing train pushes everyone along.",
      sign: "A warm light grows on the side the train comes from.",
      then: "A train rushes past, and its wind pushes everyone the same way. It never pushes you off the edge.",
      use: "Chase with the wind, or let it carry you out of trouble.",
      why: "These are Halogen's freight yards. The freight has to get through, and nobody stops a train for a fight.",
    },
    5: {
      short: "Roof tiles come loose, and that part gets slick.",
      sign: "A row of roof tiles starts to rattle.",
      then: "They slip away, and for eight seconds that part of the roof is slick. You can hardly stop on it.",
      use: "Fight from the platforms, or catch whoever slides.",
      why: "Somebody filled the lanterns up here and spilled some of the oil. Now the tiles won't stay where they are.",
    },
    6: {
      short: "Half the floor heats up and burns.",
      sign: "One half of the floor starts to glow.",
      then: "For six seconds it burns whoever stands on it, a little at a time. A shield doesn't help.",
      use: "Hold the cool half. The platforms are safe too.",
      why: "Everybody has left Cindermaw. But something under it is still warm, and now and then the floor gets hot.",
    },
    7: {
      short: "Gravity drops: you jump higher and fall slower.",
      sign: "Stones and dust float up from the ground.",
      then: "For six seconds everyone jumps higher and falls slower. Hits still send you just as far.",
      use: "Go for attacks in the air. You stay up longer.",
      why: "When Farring's shard was gone, Farring lost its weight. Up here, whoever jumps takes their time coming down.",
    },
    8: {
      short: "A crane picks up the platform and carries it across.",
      sign: "The crane's warning lights blink.",
      then: "It lifts the platform with everyone on it, and sets it down somewhere else.",
      use: "Ride along, or wait where it comes down.",
      why: "Everything Halogen throws away lands here, and somebody has to sort it. The crane doesn't check whether you're garbage.",
    },
    9: {
      short: "Big caps swell up at both ends and throw you high.",
      sign: "The big caps at both ends begin to swell.",
      then: "For eight seconds, whoever lands on one flies high into the air and gets their jumps back.",
      use: "Use them to escape, or to reach someone high up.",
      why: "The marsh is alive. Sometimes it takes a deep breath, and the caps swell up.",
    },
  },
  to = { x: 0, y: 0, cx: 0, cy: 0, b: 0 },
  hh = sr.warn + 30,
  E5 = 50,
  { X: D1 } = ve,
  wo = (e) => ({ ...to, ...e }),
  Ml = (e) => {
    for (let t = 1; t < 400; t++) if (e(Ju(t, 7777))) return t;
    return 1;
  },
  $5 = {
    2: {
      seed: Ml((e) => e % 3 === 1),
      me: { x: 30, up: 1 },
      foe: { x: 46, up: 1 },
      run: (e, t) => (e > -70 && t.x > 6 ? wo({ x: -1 }) : to),
    },
    3: { me: { x: -8 }, foe: { x: 6 }, run: (e) => (e === 60 || e === 170 ? wo({ cx: 1 }) : to) },
    4: { seed: Ml((e) => e % 2 === 1), me: { x: -34 }, foe: { x: -4 }, run: () => to },
    5: {
      seed: Ml((e) => e % 3 === 1),
      me: { x: -40 },
      foe: { x: 40 },
      run: (e, t) =>
        e > 20 && e < 100 && t.x < -8
          ? wo({ x: 1 })
          : e > 190 && e < 280 && t.x > 8
            ? wo({ x: -1 })
            : to,
    },
    6: {
      seed: Ml((e) => e % 2 === 1),
      me: { x: 22 },
      foe: { x: 40 },
      run: (e, t) => (e > -60 && t.x > -14 ? wo({ x: -1 }) : to),
    },
    7: {
      me: { x: -19 },
      foe: { x: 19 },
      run: (e) =>
        (e > -110 && e < -98) || (e > 40 && e < 52) || (e > 180 && e < 192) ? wo({ b: D1 }) : to,
    },
    8: { me: { x: -8, up: 0 }, foe: { x: 8, up: 0 }, run: () => to },
    9: {
      me: { x: 34 },
      foe: { x: 0 },
      run: (e, t) =>
        e < 40 || e > 420
          ? to
          : t.y > 24
            ? wo({ x: t.x > 44 ? -0.7 : 0 })
            : t.air
              ? wo({ x: t.x < 58 ? 0.6 : t.x > 62 ? -0.6 : 0 })
              : e < 130
                ? t.x < 46
                  ? wo({ x: 1 })
                  : wo({ x: 0.4, b: e % 2 ? D1 : 0 })
                : to,
    },
  };
function R1(e, t = Ns[e]) {
  let n = Be[t],
    o = $5[t],
    a = hh + J0[t].frames + E5,
    r,
    i,
    s = (c, h, d) => {
      (Object.assign(c, { x: h.x, face: d }),
        h.up !== void 0 && Object.assign(c, { y: n.plats[h.up].y, on: h.up }));
    },
    l = () => {
      ((r = Zt([e, "dummy"], t, null)),
        (r.lead = 0),
        (r.quirk = { seed: o.seed || 1, n: 0, at: hh }),
        s(r.f[0], o.me, 1),
        s(r.f[1], o.foe, -1),
        (i = 0));
    };
  l();
  let u = Math.max(30, ...n.plats.map((c) => c.y + 26), t === 9 ? 78 : t === 7 ? 106 : 0);
  return {
    box: { l: -n.half - 4, r: n.half + 4, t: u },
    end: a,
    get s() {
      return r;
    },
    get t() {
      return i;
    },
    frame() {
      return i >= a
        ? (l(), !0)
        : (i++, (r.events = []), rt(r, [o.run(r.frame - hh, r.f[0]), to]), !1);
    },
  };
}
var N1 = (e) => ({
  every: [sr.least / 60, (sr.least + sr.more) / 60],
  warn: sr.warn / 60,
  lasts: Math.round(J0[e].frames / 60),
});
var no = [
    ["Bronze 1", 0],
    ["Bronze 2", 766],
    ["Bronze 3", 914],
    ["Silver 1", 1055],
    ["Silver 2", 1189],
    ["Silver 3", 1316],
    ["Gold 1", 1436],
    ["Gold 2", 1549],
    ["Gold 3", 1654],
    ["Platinum 1", 1752],
    ["Platinum 2", 1843],
    ["Platinum 3", 1928],
    ["Diamond 1", 2004],
    ["Diamond 2", 2074],
    ["Diamond 3", 2137],
    ["Master 1", 2192],
    ["Master 2", 2275],
    ["Master 3", 2350],
  ].map(([e, t]) => ({ name: e, min: t })),
  B1 = { name: "Grandmaster", top: 10, min: 2350 };
function Ir(e) {
  let t = 0;
  for (let n = 1; n < no.length; n++) e >= no[n].min && (t = n);
  return t;
}
var O5 = (e) => e.wins + e.losses,
  Dr = (e) => (e.ai ? 0 : Math.max(0, 5 - O5(e)));
function $l(e, t) {
  let n = e ? Dr(e) : 5;
  return n
    ? {
        left: n,
        done: 5 - n,
        more:
          n === 5
            ? `Play ${n} matches to earn your rank!`
            : `${n} more ${n === 1 ? "match" : "matches"} to earn your rank!`,
      }
    : { left: 0, rank: e.tier, more: `${t ? `#${t} on the ladder. ` : ""}Rating: ${e.rating}` };
}
function uh(e, t, n = 50) {
  let o = t ? e.ai || [] : [],
    a = [...e.top, ...o]
      .filter((s) => !Dr(s))
      .sort((s, l) => l.rating - s.rating || s.wins - l.wins),
    r = e.you,
    i = a.slice(0, n).map((s, l) => ({ ...s, n: l + 1, you: s.code === r?.code }));
  return (
    r?.place &&
      !Dr(r) &&
      !i.some((s) => s.you) &&
      i.push({ ...r, n: r.place + o.filter((s) => s.rating > r.rating).length, you: !0, gap: !0 }),
    i
  );
}
var j1 = (e, t, n = 50) =>
    uh({ ...e, you: null }, t, n).map((o) => ({
      ...o,
      you: o.code === e.you?.code,
      wins: o.as.wins,
      losses: o.as.games - o.as.wins,
    })),
  q1 = (e, t) =>
    t
      ? `${t < 5 ? `Only ${t} here so far! ` : ""}W-L counts battles as ${e}. To join: a rank and 5 battles as ${e}.`
      : `Nobody has a rank and 5 battles as ${e} yet. Be the first!`,
  P1 = (e, t, n) =>
    [
      ...(e || []).map((o) => ({ code: o.code, rating: o.rating, owned: !1 })),
      ...(t || []).map((o) => ({ ...o, owned: !0 })),
    ]
      .sort((o, a) => a.rating - o.rating || (o.code < a.code ? -1 : 1))
      .map((o, a) => ({ ...o, n: a + 1, you: o.code === n }));
function dh(e) {
  let t = e ? Dr(e) : 0;
  return t
    ? `Play ${t}${t === 5 ? "" : " more"} ranked ${t === 1 ? "match" : "matches"} to join the ladder!`
    : "The strongest players in ranked matches.";
}
var Bs = (e) => e.split(" ")[0].toLowerCase();
var L5 = 1300,
  F1 = 620,
  W1 = (e) => Math.max(0, Math.min(1, e)),
  I5 = (e) => e * e * (3 - 2 * e),
  D5 = (e) => no[Ir(e) + 1] || null;
function R5(e, t = Ir(e)) {
  let n = t ? no[t].min : 566,
    o = no[t + 1]?.min ?? no[t].min + 250;
  return W1((e - n) / (o - n));
}
function fh(e, t) {
  let n = t >= e,
    o = [],
    a = e,
    r = Ir(e),
    i = 0,
    s = Ir(t),
    l = Math.abs(t - e) || 1;
  for (;;) {
    let u = n ? no[r + 1]?.min : no[r].min,
      c = r !== s,
      h = c ? u : t,
      d = Math.max(260, (L5 * Math.abs(h - a)) / l);
    if (
      (o.push({ k: r, from: a, to: h, t: i, long: d, end: c ? (n ? "up" : "down") : null }),
      (i += d),
      !c)
    )
      break;
    ((i += F1), (a = h), (r += n ? 1 : -1));
  }
  return { up: n, legs: o, long: i };
}
function js(e, t) {
  let n = 0;
  for (let o of e.legs) {
    if (o.end && t >= o.t + o.long + F1 * 0.35) {
      n++;
      continue;
    }
    let a = o.from + (o.to - o.from) * I5(W1((t - o.t) / o.long)),
      r = o.end && t >= o.t + o.long;
    return {
      rating: Math.round(a),
      tier: no[o.k].name,
      fill: r ? (e.up ? 1 : 0) : R5(a, o.k),
      changed: n,
      edge: !!r,
      done: t >= e.long,
    };
  }
  return null;
}
function G1(e) {
  if (!e || !Number.isFinite(e.before) || !Number.isFinite(e.after)) return null;
  let t = e.shown ? $l(e.shown) : null,
    n = e.after - e.before;
  if (t?.left)
    return {
      kind: "placing",
      done: t.done,
      of: 5,
      more: t.more,
      before: e.before,
      after: e.after,
      by: n,
    };
  let o = D5(e.after),
    a = t?.rank || no[Ir(e.after)].name;
  return {
    kind: !!t && !e.shown.ai && e.shown.wins + e.shown.losses === 5 ? "first" : "rank",
    rank: a,
    before: e.before,
    after: e.after,
    by: n,
    more:
      a === B1.name
        ? `#${e.shown?.place || 1} in the world`
        : o
          ? `${o.min - e.after} ${o.min - e.after === 1 ? "point" : "points"} to ${o.name}`
          : "The highest rank there is",
  };
}
var H1 = (e) =>
    e.map(([t, n, o]) => {
      let a = [n, o].map((i) => parseFloat(i) || 0),
        r = /^(Falls|Self)/.test(t);
      return {
        label: t,
        a: a[0],
        b: a[1],
        unit: /%/.test(n) ? "%" : "",
        best: a[0] === a[1] ? null : a[0] > a[1] !== r ? 0 : 1,
      };
    }),
  N5 = { bronze: 4, silver: 5, gold: 6, platinum: 7, diamond: 8, master: 10, grandmaster: 12 };
function ra(e) {
  let [t, n] = e.toLowerCase().split(" "),
    o = N5[t] || 4,
    a = 44,
    r = o < 6 ? 19 : 25,
    i = (u) => {
      let c = (Math.PI * u) / o - Math.PI / 2,
        h = u % 2 ? r : a;
      return [50 + h * Math.cos(c), 48 + h * Math.sin(c)].map((d) => d.toFixed(1)).join();
    },
    s = Array.from(
      { length: 2 * o },
      (u, c) =>
        `<path d="M50,48L${i(c)}L${i(c + 1)}z" fill="${c % 2 ? "#fff" : "#000"}" fill-opacity="${c % 2 ? 0.34 : 0.2}"/>`,
    ).join(""),
    l = n
      ? Array.from(
          { length: +n },
          (u, c) =>
            `<path d="M${50 + (c - (n - 1) / 2) * 17},86l6,7l-6,7l-6,-7z" fill="var(--b)" stroke="#0b1020" stroke-width="2"/>`,
        ).join("")
      : "";
  return `<svg viewBox="0 0 100 104" class="${t}" aria-hidden="true"><polygon points="${Array.from({ length: 2 * o }, (u, c) => i(c)).join(" ")}" fill="var(--b)" stroke="#0b1020" stroke-width="3" stroke-linejoin="round"/>${s}${l}</svg>`;
}
var yn = (e) => document.getElementById(e),
  Qt = (e, t, n) => {
    let o = document.createElement(e);
    return (t && (o.className = t), n !== void 0 && (o.textContent = n), o);
  },
  B5 = 520,
  U1 = 850,
  K1 = 260,
  j5 = 480,
  Y1 = (e) => 1 - (1 - Math.min(1, Math.max(0, e))) ** 3;
function _1({ sound: e, say: t }) {
  let n = yn("results"),
    o = yn("sparks"),
    a = o.getContext("2d"),
    r = () => matchMedia("(prefers-reduced-motion:reduce)").matches,
    i = null,
    s = [],
    l = 0,
    u = 0;
  function c(M, E, D, R, I = 1) {
    if (!r())
      for (let q = 0; q < D; q++) {
        let H = Math.random() * 7,
          ie = (0.25 + Math.random()) * 620 * I;
        s.push({
          x: M,
          y: E,
          vx: Math.cos(H) * ie,
          vy: Math.sin(H) * ie - 260 * I,
          r: 3 + Math.random() * 7,
          a: H,
          w: (Math.random() - 0.5) * 14,
          c: R[q % R.length],
          t: 0,
          life: 1 + Math.random() * 1.1,
        });
      }
  }
  function h(M) {
    let E = innerWidth,
      D = innerHeight;
    if (!s.length) {
      o.hidden || (o.hidden = !0);
      return;
    }
    ((o.hidden = !1),
      (o.width !== E || o.height !== D) && ((o.width = E), (o.height = D)),
      a.clearRect(0, 0, E, D),
      (s = s.filter((R) => (R.t += M) < R.life && R.y < D + 20)));
    for (let R of s) {
      let I = Math.exp(-1.9 * M);
      ((R.vx *= I),
        (R.vy = R.vy * I + 900 * M),
        (R.x += R.vx * M),
        (R.y += R.vy * M),
        (R.a += R.w * M),
        (a.globalAlpha = Math.min(1, (R.life - R.t) * 3)),
        (a.fillStyle = R.c),
        a.save(),
        a.translate(R.x, R.y),
        a.rotate(R.a),
        a.beginPath(),
        a.moveTo(0, -R.r * 1.5),
        a.lineTo(R.r * 0.62, 0),
        a.lineTo(0, R.r * 1.5),
        a.lineTo(-R.r * 0.62, 0),
        a.fill(),
        a.restore());
    }
    a.globalAlpha = 1;
  }
  let d = (M, E, D, R) => {
      let I = M.getBoundingClientRect();
      c(I.left + I.width / 2, I.top + I.height / 2, E, D, R);
    },
    f = (M, E) => {
      (M.classList.remove(E), M.offsetWidth, M.classList.add(E));
    },
    p = yn("rankshow");
  function g(M, E, D) {
    let R = p.querySelector(".rname");
    (R.textContent !== M &&
      ((R.textContent = M),
      (p.className = M.split(" ")[0].toLowerCase()),
      (p.querySelector(".emblem").innerHTML = ra(M))),
      (p.querySelector(".rbar i").style.width = `${(E * 100).toFixed(1)}%`),
      (p.querySelector(".rnum").textContent = D));
  }
  function w(M) {
    p.hidden = !1;
    let E = p.querySelector(".rdelta"),
      D = p.querySelector(".rmore"),
      R = p.querySelector(".rpips"),
      I = p.querySelector(".rbar");
    if (
      ((p.className = ""),
      (E.hidden = !0),
      (E.textContent = ""),
      (D.textContent = ""),
      R.replaceChildren(),
      (p.querySelector(".rname").textContent = ""),
      (p.querySelector(".rnum").textContent = ""),
      (I.hidden = !1),
      I.classList.toggle("waits", M === "wait"),
      (I.querySelector("i").style.width = ""),
      M === "wait" || M.kind === "note")
    ) {
      ((p.className = "unplaced"),
        (p.querySelector(".emblem").innerHTML = ra("Bronze")),
        (I.hidden = M !== "wait"),
        (D.textContent = M === "wait" ? "Checking the result..." : M.text));
      return;
    }
    if (M.kind === "rank") {
      i.climb = fh(M.before, M.after);
      let H = js(i.climb, 0);
      g(H.tier, H.fill, M.before);
      return;
    }
    ((I.hidden = !0),
      (p.className = "unplaced"),
      (p.querySelector(".emblem").innerHTML = ra("Bronze")),
      (p.querySelector(".rname").textContent = "Unranked"),
      (p.querySelector(".rnum").textContent = M.before));
    let q = M.kind === "first" ? 5 : M.done;
    for (let H = 0; H < (M.of || 5); H++) R.append(Qt("i", H < q - 1 ? "on" : ""));
  }
  let S = ["#fff", "#ffd83d"],
    m = () => [getComputedStyle(p).getPropertyValue("--b").trim() || "#ffd83d", "#fff"];
  function T(M) {
    let E = p.querySelector(".rdelta");
    E.hidden &&
      ((E.hidden = !1),
      (E.textContent = M.by > 0 ? `+${M.by}` : String(M.by)),
      E.classList.toggle("less", M.by < 0),
      f(E, "pop"));
  }
  function x(M) {
    let E = i.rank,
      D = p.querySelector(".rmore");
    if (E.kind === "rank") {
      let R = js(i.climb, M),
        I = i.p;
      (T(E),
        g(R.done ? E.rank : R.tier, R.fill, R.rating),
        I && R.rating !== I.rating && b(R.fill, i.climb.up),
        R.edge && !I?.edge && f(p, i.climb.up ? "full" : "empty"),
        I && R.changed > I.changed && k(i.climb.up, R.tier),
        (i.p = R),
        R.done && !i.settled && ((i.settled = !0), (D.textContent = E.more)));
    } else {
      let R = [...p.querySelectorAll(".rpips i")],
        I = (E.kind === "first" ? 5 : E.done) - 1;
      !i.pip &&
        M > 120 &&
        ((i.pip = !0),
        R[I]?.classList.add("on", "new"),
        e({ type: "rankpip", n: I }),
        R[I] && d(R[I], 14, S, 0.35));
      let q = Y1((M - 250) / 800);
      if (
        ((p.querySelector(".rnum").textContent = Math.round(E.before + (E.after - E.before) * q)),
        M > 250 && T(E),
        q > 0 && q < 1 && b(q, E.by >= 0),
        E.kind === "placing")
      ) {
        M > 1050 && !i.settled && ((i.settled = !0), (D.textContent = E.more));
        return;
      }
      if (
        (M > 1050 && !i.drum && ((i.drum = !0), p.classList.add("drum"), e({ type: "rankroll" })),
        M > 2350 && !i.settled)
      ) {
        ((i.settled = !0),
          p.querySelector(".rpips").replaceChildren(),
          (p.querySelector(".rbar").hidden = !1));
        let H = fh(E.after, E.after),
          ie = js(H, 9e9) || js(H, 0);
        ((p.querySelector(".rname").textContent = ""),
          g(E.rank, ie.fill, E.after),
          (D.textContent = `Your first rank! ${E.more}`),
          k(!0, E.rank));
      }
    }
  }
  function k(M, E) {
    let D = yn("rankword");
    (p.classList.remove("full", "empty"),
      f(p, M ? "rankup" : "rankdown"),
      (D.textContent = M ? "Rank Up!" : "Rank Down"),
      (D.className = M ? "up" : "down"),
      (D.hidden = !1),
      !i.still &&
        (e({ type: M ? "rankup" : "rankdown", rank: E }),
        M && (t(["rankup"]), d(p.querySelector(".emblem"), 90, m(), 0.9))));
  }
  function b(M, E) {
    if (i.still) return;
    let D = performance.now();
    D - l < 42 || ((l = D), e({ type: "ranktick", u: M, up: E }));
  }
  function v(M) {
    if (!i) return;
    if (n.hidden) {
      A();
      return;
    }
    u = requestAnimationFrame(v);
    let E = Math.min(0.05, (M - (i.now ?? M)) / 1e3);
    ((i.now = M), (i.start ??= M));
    let D = i.quick ? 9e9 : M - i.start;
    (h(E),
      !i.hit &&
        D > 230 &&
        ((i.hit = !0),
        ss() || f(n, "shake"),
        i.quick ||
          (e({ type: "slam", tone: i.tone }),
          i.tone === "win" &&
            d(yn("winner"), innerWidth < 900 ? 60 : 130, [i.colour, "#fff", "#ffd83d"]))),
      D > B5 && n.classList.add("facts"),
      i.rows.forEach((I, q) => {
        let H = (D - U1 - q * K1) / j5;
        if (
          H <= 0 ||
          (I.seen ||
            ((I.seen = !0), I.e.classList.add("in"), i.quick || e({ type: "statrow", n: q })),
          I.done)
        )
          return;
        let ie = Y1(H);
        (I.n.forEach((te, V) => {
          te.textContent = `${Math.round((V ? I.b : I.a) * ie)}${I.unit}`;
        }),
          I.bar.forEach((te, V) => {
            te.style.width = `${((V ? I.b : I.a) / Math.max(1, I.a + I.b)) * 100 * ie}%`;
          }),
          H >= 1 && ((I.done = !0), I.best !== null && I.n[I.best].classList.add("best")));
      }));
    let R = U1 + i.rows.length * K1 + 350;
    (D > R && n.classList.contains("showing") && n.classList.remove("showing"),
      i.rank &&
        i.rank !== "wait" &&
        (!i.moving && D > R - 200 && ((i.moving = M), i.rank.kind === "note" && (i.settled = !0)),
        i.moving &&
          i.rank.kind !== "note" &&
          !(i.settled && i.ended) &&
          (i.settled && (i.ended = !0), x(i.still ? 9e6 : M - i.moving))));
  }
  function A() {
    (cancelAnimationFrame(u),
      (i = null),
      (s = []),
      (o.hidden = !0),
      (yn("flash").hidden = !0),
      n.classList.remove("showing", "facts", "shake"));
  }
  let j = () => {
    i?.start && i.now - i.start > 700 && n.classList.contains("showing") && (i.quick = !0);
  };
  return (
    yn("shell").addEventListener("pointerdown", j),
    addEventListener(
      "keydown",
      (M) => {
        i &&
          !M.metaKey &&
          !M.ctrlKey &&
          n.classList.contains("showing") &&
          (M.repeat || j(), M.preventDefault());
      },
      !0,
    ),
    addEventListener("skipshow", j),
    {
      open(M) {
        (A(), (n.className = `screen showing ${M.tone}`), n.style.setProperty("--c", M.colour));
        let E = yn("winner"),
          D = 0;
        (E.setAttribute("aria-label", M.word),
          E.replaceChildren(
            ...M.word
              .split(" ")
              .map((H) => {
                let ie = Qt("span", "w");
                return (
                  ie.append(
                    ...[...H].map((te) => {
                      let V = Qt("span", "l", te);
                      return (V.style.setProperty("--n", D++), V);
                    }),
                  ),
                  ie
                );
              })
              .flatMap((H, ie) => (ie ? [" ", H] : [H])),
          ),
          (yn("matchline").textContent = M.line || ""),
          (yn("matchline").hidden = !M.line),
          yn("how").replaceChildren(
            ...(M.note ? [Qt("span", "said", M.note)] : []),
            ...M.facts.map(([H, ie]) => {
              let te = Qt("span", "fact");
              return (te.append(Qt("small", "", H), " ", Qt("b", "", ie)), te);
            }),
          ));
        let R = Qt("div", "srow head");
        M.names.forEach((H, ie) => {
          let te = Qt("span", "who");
          if ((te.style.setProperty("--c", M.colours[ie]), M.faces[ie])) {
            let re = Qt("img");
            ((re.src = `assets/cast/${M.faces[ie]}.jpg`), (re.alt = ""), te.append(re));
          }
          let V = Qt("span", "pl");
          (Rs(V, M.plates?.[ie] || { who: H, tag: "", fighter: "" }), te.append(V), R.append(te));
        });
        let I = H1(M.rows).map((H) => {
          let ie = Qt("div", "srow"),
            te = Qt("b", "", "0"),
            V = Qt("b", "", "0"),
            re = Qt("div", "bars"),
            ne = Qt("i"),
            Q = Qt("i");
          return (
            (ne.style.background = M.colours[0]),
            (Q.style.background = M.colours[1]),
            re.append(ne, Q),
            ie.append(te, Qt("span", "", H.label), V, re),
            { ...H, e: ie, n: [te, V], bar: [ne, Q] }
          );
        });
        (yn("stats").replaceChildren(...(M.places ? [M.places] : [R, ...I.map((H) => H.e)])),
          (yn("rankword").hidden = !0),
          (p.hidden = !0),
          (i = { ...M, rows: I, quick: r(), still: r(), rank: null }),
          M.ranked && ((i.rank = "wait"), w("wait")));
        let q = yn("flash");
        ((q.hidden = ss()),
          q.style.setProperty("--c", M.colour),
          (q.className = ""),
          q.offsetWidth,
          (q.className = M.tone),
          t(M.voice),
          (u = requestAnimationFrame(v)));
      },
      rank(M) {
        if (!i || (!M?.rating && !M?.text)) {
          i?.rank === "wait" && ((p.hidden = !0), (i.rank = null));
          return;
        }
        ((i.rank = G1(M.rating) || { kind: "note", text: M.text.trim() }),
          (i.moving = 0),
          (i.settled = i.ended = i.pip = i.drum = !1),
          (i.p = null),
          w(i.rank));
      },
      get running() {
        return !!i && n.classList.contains("showing");
      },
      skip: j,
      get state() {
        return i && { rank: i.rank, settled: !!i.settled };
      },
    }
  );
}
var bo = {
    thorn: "Galewood",
    bolt: "Halogen",
    vesper: "Mournvale",
    kira: "Lantern Mountain",
    drakkar: "Cindermaw",
    nova: "Farring",
    crank: "The Heap",
    gloop: "Glowcap Marsh",
  },
  ph = {
    thorn: "His brother carried the shard first. It came back without him.",
    bolt: "A city built him to win its star. The man who built him is gone.",
    vesper: "Her shard is slowly making her one of the things she hunts.",
    kira: "She stole her world's shard, and the lanterns went out behind her.",
    drakkar: "If he takes the armor off, the last fire in Cindermaw goes out.",
    nova: "Her world is already dark. Eleven thousand people sleep until she finds them a sun.",
    crank: "His shard keeps the lights on in four hundred homes.",
    gloop: "It swallowed a shard and had its first thought. It would like another.",
  },
  Ll = {
    thorn:
      "Galewood lives on rain, and its storm watch calls the rain down. The watch gave the shard to its captain, Thorn's older brother, who set out to talk with the other worlds. Three weeks later the shard came back alone. Thorn had been left behind to hold the door. Now the shard is his, and he's sure his brother would have done it better.",
    bolt: "Halogen argued for forty days about who should carry its shard, then asked its best engineer to build someone. Bolt grew up small and cheerful above the rail yards. On the day the city came for its hero, his maker was gone. The shard burned through his body, so the city rebuilt him as a weapon. He made the hood himself.",
    vesper:
      "Mournvale had one hour of daylight, and that hour kept its people human. The village gave its shard to Maren, its best hunter, who had raised Vesper. It gave Maren the strength of the mist, and the mist changes people. She could have kept some daylight for herself, but the village got it all. Now Vesper carries it, and she can feel it starting.",
    kira: "The shrine locked its shard away while the keepers decided who deserved it. Then the best thief in town got a letter with no name on it, offering a fortune for the shard. It woke in her hand, and she kept it. She never collected the money. Every month, a barrel of lamp oil turns up at the shrine.",
    drakkar:
      "He found Cindermaw empty. All that was left was a suit of armor with a shard inside, and under the mountain, the last dragon eggs, still warm. Nobody else was going to fight for them, so he put the armor on. It remembers everyone who ever wore it, and they're loud. He hasn't told anyone who he was before.",
    nova: "Farring's shard was the smallest, and it lasted a year. Nova carried it from city to city until it was too dim to light even one. Eleven thousand people got away, and they're asleep on dark ships. Her shard's power is gravity, and the last spark in it is enough to fight with.",
    crank:
      "Everything Halogen throws away lands on the Heap, and Crank's people live on it. Their shard came down a garbage chute. It burned through every engine he tried until he found the right part to hold it: a chest plate that came off Bolt in a fight. He hasn't mentioned it to Bolt.",
    gloop:
      "The shard sank into the marsh, and the smallest thing in the water swallowed it. Then it had its first thought. Gloop learns by eating, and it's learning fast. Every other shard is fading. Nobody has worked out why this one isn't.",
  },
  qs = {
    thorn: [
      "The rain comes back to Galewood, and nobody has to call it.",
      "Thorn has held the temple door for seven years. He leaves it open, and goes to look for his brother.",
    ],
    bolt: [
      "Halogen lights up from the rail yards to the roofs, and people lean out of every window to shout his name.",
      "Bolt waves until his arm gives out. Then he climbs the stairs to an empty workshop and turns on the lamp, in case somebody comes home.",
    ],
    vesper: [
      "The sun comes up over Mournvale and stays up. People stand in the road, not sure what to do with a whole afternoon.",
      "At dusk Vesper hears the hunters' old signal from the mist, two short and one long. This time she answers.",
    ],
    kira: [
      "On Lantern Mountain every lamp is lit, and there is no oil burning in any of them.",
      "The keepers want to know who to thank. Kira is three towns away by then, with a letter that has no name on it, and a few questions.",
    ],
    drakkar: [
      "Under the mountain, the first egg cracks.",
      "He could take the armor off now. He gets as far as one glove. Something very small climbs into it and goes to sleep.",
    ],
    nova: [
      "One after another the dark ships light up, until there are eleven thousand windows in the sky.",
      "The first voice on the radio asks what year it is. Nova has to sit down before she can answer.",
    ],
    crank: [
      "The Heap has never been this bright. Up in Halogen, people come to their windows to look down at it.",
      "Crank does the numbers twice. There is light left over. He unbolts an old chest plate from his engine and goes to give it back.",
    ],
    gloop: [
      "The marsh shines so brightly that night does not come back.",
      "Gloop sits in the middle of it and has a new thought. It is larger than all the others. It wonders whether the others are cold.",
    ],
  },
  Rr = new Set(["thorn", "bolt", "vesper", "kira", "drakkar", "nova", "crank", "gloop"]);
Gt((e, t) => {
  for (let [n, o] of [
    [bo, t.world],
    [ph, t.stake],
    [Ll, t.tale],
    [qs, t.ending],
  ])
    o && (n[e] = o);
  t.comic && Rr.add(e);
});
var Il = [
  "A flat stage with no platforms. Nowhere to hide!",
  "Three platforms, and nothing in the way.",
  "Galewood's storm watch calls the rain from here. Somebody has to hold the door.",
  "Mournvale used to get an hour of sun. The keep never did.",
  "Halogen's freight yards. The trains won't stop for you.",
  "Someone keeps leaving oil for Lantern Mountain's lamps.",
  "Cindermaw is empty. Something under it is still warm.",
  "The sleeping ships of Farring drift past. Try not to wake anyone.",
  "Everything Halogen throws away lands here. Some of it was worth keeping.",
  "Everything here glows. Try not to eat it.",
];
var Se = (e) => document.getElementById(e),
  Et = (e, t, n) => {
    let o = document.createElement(e);
    return (t && (o.className = t), n !== void 0 && (o.textContent = n), o);
  },
  q5 = {
    thorn: "The swordsman of the storm. A weapon for every distance.",
    bolt: "The runaway weapon. His arm heats up with every shot.",
    vesper: "The hunter in the mist. Keeps everyone at whip's length.",
    kira: "The fox of the rooftops. Wherever her dagger is, she is.",
    drakkar: "The knight inside the dragon armor. Slow, and in no hurry.",
    nova: "The bounty hunter. Gravity works for her.",
    crank: "The king of the scrapheap. Watch your step.",
    gloop: "The slime who learned to think. Mostly about lunch.",
  },
  V1 = {
    solo: "Take on challenges made for one player!",
    duel: "Find a rival or battle a friend with a room code.",
    online: "One stock each. Start at 80% and race the clock.",
    play: "Battle bots and friends, up to four at once!",
    season: "Help choose who joins the battle!",
    fighters: "Check out every fighter's moves.",
    stories: "Read the comic behind every hero.",
    practice: "Learn techniques at your own pace.",
    controller: "Set up and test your controller.",
    keyboard: "Choose a layout or change your keys.",
    news: "See what's changed in the latest update.",
    howto: "Learn the basics in two minutes.",
    about: "Find out what this game is all about.",
    volume: "Set the volume and play every song!",
  },
  mh = [
    { id: "dummy", name: "Dummy" },
    { id: "p2", name: "Player 2", human: !0 },
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((e) => ({ id: `bot${e}`, name: `Bot Lv. ${e}`, level: e })),
  ],
  P5 = (e, t) => {
    e.textContent !== t && (e.textContent = t);
  };
function J1(e) {
  let t = !1,
    n = !1,
    o = null,
    a = !1,
    r = { me: "thorn", foe: "bot3", foeFighter: "bolt", stage: 2, stocks: 4, time: 8 },
    i = () => {
      for (let [y, O] of [
        ["me", "thorn"],
        ["foeFighter", "bolt"],
      ])
        qe.includes(r[y]) || (r[y] = O);
    },
    s = () => {
      try {
        Object.assign(r, JSON.parse(localStorage.getItem("skybreak.rift.pf.pick") || "{}"));
      } catch {}
      (i(), (o = r.me), (a = !1));
    };
  s();
  let l = () => {
      try {
        localStorage.setItem("skybreak.rift.pf.pick", JSON.stringify(r));
      } catch {}
    },
    u = Et("div");
  ((u.id = "wipe"), u.setAttribute("aria-hidden", "true"), document.body.append(u));
  let c = () => {
      ((u.className = ""), u.offsetWidth, (u.className = "go"));
    },
    h = [
      "title",
      "pressscreen",
      "soundscreen",
      "farscreen",
      "swarmscreen",
      "select",
      "stagescreen",
      "results",
      "pausemenu",
      "guide",
      "storyscreen",
      "comicscreen",
      "onlinescreen",
      "optscreen",
      "seasonscreen",
      "newsscreen",
      "statsscreen",
      "lorescreen",
      "setscreen",
      "padscreen",
      "keyscreen",
      "runscreen",
      "warnscreen",
      "fightscreen",
      "agescreen",
      "welcome",
      "aboutscreen",
      "soloscreen",
      "coursescreen",
      "trialscreen",
      "squadscreen",
      "lightscreen",
      "appscreen",
      "rivalscreen",
      "matchscreen",
      "hallscreen",
      "replayscreen",
      "replaybar",
      "profilescreen",
      "feedbackscreen",
    ],
    d = () => {
      let y = Se("replaybar").getBoundingClientRect();
      y.height && document.body.style.setProperty("--bar", `${Math.ceil(innerHeight - y.top)}px`);
    };
  (new ResizeObserver(d).observe(Se("replaybar")), addEventListener("resize", d));
  let f = ["select", "stagescreen", "setscreen", "pausemenu", "replaybar"],
    p = ["onlinescreen", "optscreen", "matchscreen"],
    g = null,
    w = (y) => {
      (y && g && y !== g && c(),
        (g = y),
        y && !f.includes(y) && e.expect?.([], !1, p.includes(y) ? [r.me] : []));
      for (let O of h) Se(O).hidden = O !== y;
      ((Se("shell").hidden = !y),
        (Se("shell").dataset.on = y || ""),
        (Se("match").hidden = y !== null && y !== "pausemenu" && y !== "replaybar"),
        y === "select" && te.wake());
    };
  function S(y) {
    w("pressscreen");
    let O = Se("pressany"),
      C = () => {
        (removeEventListener("keydown", $, !0),
          clearInterval(B),
          (O.onclick = null),
          Se("pressscreen").hidden || w("title"));
      },
      $ = (L) => {
        if (Se("pressscreen").hidden) {
          C();
          return;
        }
        L.metaKey ||
          L.ctrlKey ||
          L.altKey ||
          /^(Meta|Control|Alt|Shift|Tab|F\d+)/.test(L.key) ||
          (L.preventDefault(), L.stopImmediatePropagation(), O.click());
      };
    (addEventListener("keydown", $, !0), (O.onclick = C));
    let B = setInterval(() => {
      y() && C();
    }, 60);
  }
  let m = (y) => {
    let O = V1[y.target.closest?.("button")?.id];
    O && (Se("menuhint").textContent = O);
  };
  for (let y of ["pointerover", "focusin"]) Se("title").addEventListener(y, m);
  let T = (y) => {
    for (let O of Se("title").querySelectorAll("nav.stack button, .shelf button"))
      O.classList.toggle("cur", O === y);
    m({ target: y });
  };
  for (let y of Se("title").querySelectorAll("nav.stack button, .shelf button"))
    ((y.onpad = () => T(y)),
      (y.onfocus = () => T(y)),
      (y.onpointerenter = (O) => {
        O.pointerType === "mouse" && T(y);
      }));
  (T(Se("duel")),
    (Se("menuhint").textContent = V1.duel),
    (Se("play").onclick = () => te.open()),
    (Se("practice").onclick = () => {
      (w(null), (Se("match").hidden = !0), e.practice());
    }),
    (Se("online").onclick = () => Se("play").click()),
    (Se("matchopts").onclick = () => w("optscreen")),
    (Se("optback").onclick = () => w("onlinescreen")),
    (Se("playmeanwhile").onclick = () => Se("onlineback").click()),
    (Se("onlineback").onclick = () => {
      e.giveUp?.() || (w("title"), e.leave());
    }));
  let x = (y, O, C, $) => {
      y.replaceChildren(
        ...O.map((B) => {
          let L = Et("button", "tile" + (C() === B.id ? " chosen" : ""));
          if ((L.style.setProperty("--c", Ee[B.id] || "#a5b4fc"), B.portrait)) {
            let P = Et("img");
            ((P.src = `assets/cast/${B.id}.jpg`), (P.alt = ""), L.append(P));
          }
          return (
            B.draw && L.append(B.draw()),
            (L.title = B.name),
            L.append(Et("b", "", B.name)),
            B.sub && L.append(Et("small", "", B.sub)),
            (L.onclick = () => {
              ($(B), B.portrait && e.say?.(B.id), l(), Q(), L.blur());
            }),
            L
          );
        }),
      );
    },
    k = (y) => q5[y] || ce[y].own?.blurb || "",
    b = [],
    v = () => {
      (i(), (b = qe.map((y) => ({ id: y, name: ce[y].name, sub: k(y), portrait: !0 }))));
    },
    A = (y, O, C, $ = null) => {
      let B = Se(y),
        L = B.querySelector("img"),
        P = $ === null ? `${O}.jpg` : `figure/${O}-${$ ? 2 : 1}.webp`;
      ((B.dataset.on = `${O}`),
        B.style.setProperty("--c", ($ ? ho : Ee)[O || "dummy"]),
        (L.hidden = !O),
        O &&
          !L.src.endsWith(`/${P}`) &&
          ((L.src = `assets/cast/${P}`),
          B.classList.remove("in"),
          B.offsetWidth,
          B.classList.add("in")),
        (B.querySelector("small").textContent = C),
        (B.querySelector("b").textContent = O ? ce[O].name : "Dummy"),
        (B.querySelector("p").textContent = O ? k(O) : "Stands there and takes it."));
      let W = B.querySelector("i");
      W && (W.textContent = ph[O] || "");
    },
    j = (y, O, C) => {
      let $ = Se(y);
      if (!O) {
        $.querySelector(".wear")?.remove();
        return;
      }
      let B = $.querySelector(".wear"),
        L = B || Et("span", "wear"),
        P = (r[C] || []).includes(O);
      for (let W of [0, 1]) {
        let K = B?.children[W] || Et("button"),
          Y = K.firstChild || Et("img");
        ((K.className = !!W === P ? "chosen" : ""),
          K.style.setProperty("--c", (W ? ho : Ee)[O]),
          (Y.src = `assets/cast/costume/${O}-${W + 1}.jpg`),
          (Y.alt = ""),
          (K.title = `Costume ${W + 1}`),
          K.setAttribute("aria-label", `${ce[O].name}, Costume ${W + 1}`),
          B || K.append(Y),
          (K.onclick = () => {
            ((r[C] = (r[C] || []).filter((le) => le !== O).concat(W ? [O] : [])),
              l(),
              Q(),
              Se(y).querySelectorAll(".wear button")[W].focus());
          }),
          B || L.append(K));
      }
      B || $.append(L);
    },
    M = (y) => () => {
      if (y > 1) {
        let W = Et("img");
        return ((W.src = `assets/stages/${y}.jpg`), (W.alt = ""), W);
      }
      let O = Be[y],
        C = Et("canvas");
      ((C.width = 160), (C.height = 90));
      let $ = C.getContext("2d"),
        B = 150 / (O.blastX * 2),
        L = (W) => 80 + W * B,
        P = (W) => 62 - W * B * 1.1;
      (($.fillStyle = "#0b1020"),
        $.fillRect(0, 0, 160, 90),
        ($.strokeStyle = "#3b4a86"),
        $.setLineDash([3, 3]),
        $.strokeRect(
          L(-O.blastX),
          P(O.blastTop),
          O.blastX * 2 * B,
          (O.blastTop - O.blastBottom) * B * 1.1,
        ),
        $.setLineDash([]),
        ($.fillStyle = "#c7d2fe"),
        $.fillRect(L(-O.half), P(0), O.half * 2 * B, 3));
      for (let W of O.plats) $.fillRect(L(W.l), P(W.y), (W.r - W.l) * B, 2);
      return C;
    },
    E = Be.map((y, O) => ({
      id: O,
      name: y.name[0].toUpperCase() + y.name.slice(1),
      sub: Il[O] || "",
      draw: M(O),
    })).filter((y) => !Be[y.id].course),
    D = null,
    R = 0,
    I = (y) => {
      let O = E[y];
      (e.placed?.(y),
        (Se("stagename").textContent = O ? O.name : "Random"),
        (Se("stagesub").textContent = O ? O.sub : "Leave it to fate!"));
      let C = un() ? El[y]?.short : "";
      ((Se("stagequirk").textContent = C || ""),
        (Se("stagequirk").hidden = !C),
        Se("pickstage")
          .querySelectorAll(".tile")
          .forEach(($) => $.classList.toggle("chosen", $.dataset.stage === String(y))));
    },
    q = (y, O = !1) => {
      (y === D && !O) ||
        ((D = y),
        I(y),
        clearTimeout(R),
        y !== "random" &&
          (R = setTimeout(
            () => {
              !Se("stagescreen").hidden && D === y && e.preview(y);
            },
            O ? 0 : 90,
          )));
    },
    H = () => {
      (Se("pickstage").replaceChildren(
        ...[
          ...E.slice(2),
          ...E.slice(0, 2),
          { id: "random", name: "Random", draw: () => Et("span", "any", "?") },
        ].map((y) => {
          let O = Et("button", "tile");
          ((O.dataset.stage = y.id),
            O.style.setProperty("--c", "#ffd83d"),
            O.append(y.draw(), Et("b", "", y.name)),
            (O.onpointerenter = ($) => {
              $.pointerType === "mouse" && q(y.id);
            }),
            (O.onfocus = () => q(y.id)),
            (O.onpad = () => q(y.id)));
          let C = null;
          return (
            (O.onpointerdown = () => {
              C = D;
            }),
            (O.onclick = ($) => {
              let B = $.detail && C !== null ? C === y.id : D === y.id;
              ((C = null), q(y.id), (r.stage = y.id), l(), B && re());
            }),
            O
          );
        }),
      ),
        I(D ?? r.stage));
    },
    ie = null,
    te = Vp(
      {
        show: w,
        map: () => e.map?.() || {},
        say: (y) => e.say?.(y),
        blurb: k,
        expect: (y, O) => e.expect?.(y, O),
        stage(y) {
          ((ie = y), w("stagescreen"), (D = null), q(r.stage, !0));
        },
      },
      r,
      () => l(),
    ),
    V = (y) => ({
      ...r,
      stage: y === "random" ? 2 + Math.floor(Math.random() * 8) : y,
      ...(ie ? { crowd: ie } : {}),
    }),
    re = () => {
      clearTimeout(R);
      let y = D ?? r.stage;
      ((r.stage = y),
        l(),
        document.body.classList.contains("touch") &&
          document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {}),
        w(null),
        e.match(V(y)));
    },
    ne = (y, O) => (r[y] || []).includes(O),
    Q = () => {
      (v(),
        x(
          Se("pickonline"),
          b,
          () => r.me,
          (y) => {
            ((r.me = y.id), (a = !0));
          },
        ),
        A("heroonline", r.me, "You play"),
        j("heroonline", r.me, "alt"),
        H());
    };
  ((Se("stageback").onclick = () => {
    (te.rules(), e.preview(null));
  }),
    (Se("start").onclick = re));
  let Te = !1,
    Ce = _1({ sound: (y) => e.sound?.(y), say: (y) => y.some((O) => e.say?.(O)) });
  ((Se("again").onclick = () => {
    if (!(e.onward?.() || e.rival?.(() => Se("again").click()))) {
      if (Te) return;
      (w(null), e.match(V(r.stage)));
    }
  }),
    (Se("tomenu").onclick = () => {
      e.rival?.(() => Se("tomenu").click()) ||
        (Te ? Se("totitle").click() : (e.leave(), te.rules()));
    }),
    (Se("totitle").onclick = () => {
      (w("title"), e.leave());
    }),
    (Se("goon").onclick = () => {
      (w("title"), e.leave(), e.leftFirst?.());
    }),
    (Se("resume").onclick = () => {
      (w(null), e.resume());
    }),
    (Se("quit").onclick = () => {
      (w("title"), e.leave(), e.leftFirst?.());
    }));
  function Z(y, O, C) {
    let $ = Al(O),
      B = y.teams ? C.order(y) : y.over.order || (y.over.winner === 1 ? [1, 0] : [0, 1]),
      L = y.teams && y.over.winner !== null ? B[0] : y.over.winner,
      P = Et("div", "places"),
      W = `${Math.floor(y.frame / 3600)}:${String(Math.floor((y.frame % 3600) / 60)).padStart(2, "0")}`;
    ((Se("again").textContent = "Rematch"),
      (Se("tomenu").textContent = "Reselect Fighters"),
      (Se("tomenu").hidden = !1),
      B.forEach((K, Y) => {
        let le = C.p[K],
          Le = Et("div", "place"),
          Re = Et("img"),
          Ge = Et("span", "pl"),
          Ve = (He, Ue) => {
            let gt = Et("span", "num");
            return (gt.append(Et("b", "", He), Et("small", "", Ue)), gt);
          };
        if (
          (Le.style.setProperty("--c", va(y, K)),
          Le.style.setProperty("--n", Y),
          (Re.src = `assets/cast/${y.f[K].ch}.jpg`),
          (Re.alt = ""),
          Rs(Ge, $[K]),
          y.teams && (!Y || y.teams[B[Y - 1]] !== y.teams[K]))
        ) {
          let He = Et("b", "squad", ir[y.teams[K]]);
          (He.style.setProperty("--c", va(y, K)), P.append(He));
        }
        (Le.append(
          Et(
            "b",
            "rank",
            y.teams ? /\((P\d)\)$/.exec(O[K])?.[1] || "Bot" : ["1st", "2nd", "3rd", "4th"][Y],
          ),
          Re,
          Ge,
          Ve(le.kos, "KOs"),
          Ve(le.falls, "Falls"),
          Ve(`${Math.round(le.dealt)}%`, "Damage"),
        ),
          P.append(Le));
      }),
      w("results"),
      Ce.open({
        word:
          L === null
            ? "Draw"
            : y.teams
              ? `${ir[y.over.team]} Wins!`
              : ["AI", "Bot"].includes($[L].who)
                ? `${$[L].fighter} Wins!`
                : `${$[L].who} Wins!`,
        tone: L === null ? "draw" : "win",
        colour: L === null ? Ee.dummy : va(y, L),
        line: "",
        note: y.over.why === "time" ? "Time!" : "",
        facts: [["Time", W]],
        names: [],
        faces: [],
        colours: Ui,
        rows: [],
        places: P,
        voice: L === null ? ["draw"] : [`win-${y.f[L].ch}`],
      }));
  }
  (Q(), w("title"));
  let ae = [0, 0, 0, 0],
    ge = [],
    ue = [],
    pe = null,
    xe = "",
    be = null,
    G = "",
    se = (y, O) => {
      let C = Se("clock"),
        $ = C.textContent,
        B = `${y} ${O} ${$.length} ${Se("match").className} ${document.body.className}`;
      if (!$) return null;
      if (B !== xe) {
        let L = C.getBoundingClientRect();
        ((xe = L.width ? B : ""), (pe = L.width ? L : null));
      }
      return pe;
    },
    fe = (y, O, C) => {
      let $ = `${y} ${O} ${C} ${Se("match").className} ${document.body.className}`;
      if ($ !== G) {
        let B = [...document.querySelectorAll("#match .side")]
          .map((P) => P.getBoundingClientRect())
          .filter((P) => P.height);
        G = B.length ? $ : "";
        let L = Math.min(...B.map((P) => P.top));
        be = L > O / 2 && L < O ? L : null;
      }
      return be;
    },
    he = (y, O, C) => {
      let $ = `${C} ${O.textContent} ${Se("match").className}`;
      if (ge[y]?.key !== $) {
        let B = O.offsetWidth,
          L = O.offsetHeight;
        ge[y] = { key: B ? $ : "", is: [B || 60, L || 26] };
      }
      return ge[y].is;
    };
  return {
    opening: S,
    crowd: te,
    show: w,
    pick: r,
    expect: (y, O) => e.expect?.(y, O),
    reload() {
      (s(), Q());
    },
    draw: () => Q(),
    chosen: {
      now: () => (a || r.me !== o ? r.me : null),
      done() {
        ((o = r.me), (a = !1));
      },
    },
    battle(y) {
      (w(null), e.match(y));
    },
    away(y, O) {
      let C = innerWidth,
        $ = Se("view").clientHeight || innerHeight,
        B = [],
        L = se(C, $),
        P = fe(C, $, y.f.length),
        W = [0, 1, 2, 3].map((Y) => {
          let le = y.f[Y] || { out: 1 },
            Le = Se(`tag${Y}`),
            Re = n && O && !le.out ? O({ x: le.x, y: le.y + 15 }) : null;
          if (Re) {
            let Ge = L1(Re.y * $, P) / $,
              Ve = Ge < Re.y && le.st !== "revive" ? O(le) : null;
            Ve && Ve.y > 1.005 ? (Re.y = 2) : (Re.y = Ge);
          }
          if (((Le.hidden = !Re || Re.y > 1.5), Re)) {
            let [Ge, Ve] = he(Y, Le, C),
              [He, Ue] = O1(
                { x: Re.x * C, y: Re.y * $ - (Ve - 6) / 2, w: Ge, h: Ve + 6 },
                L,
                ae[Y],
              );
            if (((ae[Y] = Ue), (Re.x += He / C), !Le.hidden))
              return {
                x: Re.x * C,
                y: Re.y * $ - (Ve - 6) / 2,
                w: Ge,
                h: Ve + 6,
                foot: Re.y * $,
                bot: !Le.classList.contains("person"),
              };
          }
          return null;
        });
      ue = I1(W, ue, { keep: L, floor: P });
      let K = [0, 1, 2, 3].map((Y) => {
        let le = y.f[Y] || { out: 1 },
          Le = Se(`tag${Y}`),
          Re = W[Y];
        if (Re) {
          let He = Re.foot - ue[Y];
          ((Le.style.transform = `translate(${Re.x.toFixed(1)}px, ${He.toFixed(1)}px) translate(-50%, -100%)`),
            Le.style.setProperty("--c", va(y, Y)),
            Re.x > -0.1 * C &&
              Re.x < 1.1 * C &&
              B.push({ x: Re.x, y: He - 16, w: y.teams ? 92 : 52, h: 38 }));
        }
        let Ge = O && !le.out && le.st !== "revive" ? O(le) : null,
          Ve = Ge && (Ge.x < -0.005 || Ge.x > 1.005 || Ge.y < -0.005 || Ge.y > 1.005);
        if (((Se(`away${Y}`).hidden = !Ve), Ge && !Ve)) {
          let He = O({ x: le.x, y: le.y + 12 }).y,
            Ue = O({ x: le.x, y: le.y - 9 }).y,
            gt = (Ue - He) * $;
          B.push({ x: Ge.x * C, y: ((Ue + He) / 2) * $, w: gt * 0.6, h: gt });
        }
        return Ve ? Ge : null;
      });
      $1(
        K.map(
          (Y) =>
            Y && {
              x: Math.max(62, Math.min(C - 62, Y.x * C)),
              y: Math.max(62, Math.min($ - 62, Y.y * $)),
            },
        ),
        L
          ? [
              ...B,
              { x: (L.left + L.right) / 2, y: (L.top + L.bottom) / 2, w: L.width, h: L.height },
            ]
          : B,
        { w: C, h: $, size: document.body.classList.contains("touch") ? 56 : 84 },
      ).forEach((Y, le) => {
        if (!Y) return;
        let Le = y.f[le],
          Re = K[le],
          Ge = Se(`away${le}`);
        if (Ge.dataset.of !== Le.ch) {
          Ge.dataset.of = Le.ch;
          let Ve = Ge.querySelector("img");
          ((Ve.hidden = Le.ch === "dummy"), Ve.hidden || (Ve.src = `assets/cast/${Le.ch}.jpg`));
        }
        ((Ge.style.transform = `translate(${Y.x}px, ${Y.y}px)`),
          Ge.style.setProperty("--c", n ? va(y, le) : ls(y, le)),
          Ge.style.setProperty("--a", `${Math.atan2(Re.y * $ - Y.y, Re.x * C - Y.x)}rad`));
      });
    },
    hud(y, O, C) {
      let $ = Al(O, C);
      ((t = cc(O)),
        (n = t || O[1].endsWith("(player two)")),
        Se("match").classList.toggle("four", t));
      for (let L = 0; L < 4; L++) {
        let P = Se(`side${L}`),
          W = L >= y.f.length;
        if ((P.hidden !== W && (P.hidden = W), W)) continue;
        if (n) {
          let Ue = /\(P(\d)\)$/.exec(O[L]);
          (Se(`tag${L}`).classList.toggle("person", !!Ue || !t),
            P5(Se(`tag${L}`), `${Ue ? `P${Ue[1]}` : t ? "Bot" : `P${L + 1}`} ${lc(y, L)}`.trim()),
            y.teams && ($[L].tag = lc(y, L)));
        }
        let K = y.f[L],
          Y = Se(`side${L}`),
          le = Math.floor(K.pct),
          Le = Y.querySelector(".pct"),
          Re = Y.querySelector("img"),
          Ge = +Y.dataset.pct || 0;
        if (
          (Rs(Y.querySelector(".name"), $[L]),
          Re.dataset.of !== K.ch &&
            ((Re.dataset.of = K.ch),
            (Re.hidden = !Ee[K.ch] || K.ch === "dummy"),
            Re.hidden || (Re.src = `assets/cast/${K.ch}.jpg`)),
          Le.dataset.n !== String(le))
        ) {
          ((Le.dataset.n = le), (Le.innerHTML = `${le}<small>%</small>`));
          let Ue = Math.min(1, le / 150);
          ((Le.style.color =
            Ue < 0.5
              ? `hsl(${50 - Ue * 60} ${Ue * 200}% ${100 - Ue * 70}%)`
              : `hsl(${20 - (Ue - 0.5) * 40} 95% ${65 - (Ue - 0.5) * 34}%)`),
            le > Ge &&
              (Le.style.setProperty("--hit", `${Math.min(14, 3 + (le - Ge) * 0.6)}px`),
              Le.classList.remove("hit"),
              Le.offsetWidth,
              Le.classList.add("hit")));
        }
        ((Y.dataset.pct = le),
          Y.classList.toggle("gone", !!K.out && !(y.stocks && y.stocks[L] > 0)),
          Y.classList.toggle("last", !!y.stocks && y.stocks[L] === 1 && !y.over),
          Y.style.setProperty("--c", n ? va(y, L) : ls(y, L)));
        {
          let Ue = Y.querySelector(".shard"),
            gt = !!y.ults && !!tn[K.ch];
          if ((Ue.hidden === gt && (Ue.hidden = !gt), gt)) {
            let At = Math.round(K.shard);
            Ue.dataset.n !== String(At) &&
              ((Ue.dataset.n = At), Ue.style.setProperty("--full", `${At}%`));
            let er = K.shard >= qi.full && !K.out && !y.over;
            (Ue.classList.contains("full") !== er && Ue.classList.toggle("full", er),
              er &&
                Y.style.setProperty(
                  "--beat",
                  (matchMedia("(prefers-reduced-motion:reduce)").matches
                    ? 0.5
                    : Pi(y.frame)
                  ).toFixed(3),
                ));
          }
        }
        let Ve = Y.querySelector(".stocks"),
          He = y.stocks ? y.stocks[L] : 0;
        Ve.childElementCount !== He &&
          Ve.replaceChildren(...Array.from({ length: He }, () => Et("i")));
      }
      let B = y.rules && y.rules.time ? y.clock : 0;
      ((Se("clock").textContent = B
        ? `${Math.floor(B / 3600)}:${String(Math.floor((B % 3600) / 60)).padStart(2, "0")}`
        : ""),
        Se("clock").classList.toggle("low", B > 0 && B <= 1800));
    },
    line(y, O) {
      let C = Se("line");
      if (((C.hidden = !y), !y)) return;
      let [$, B, L] = y;
      ((C.className = O ? "high" : $ ? "right" : ""),
        C.style.setProperty("--c", Ee[B]),
        (C.querySelector("img").src = `assets/cast/${B}.jpg`),
        (C.querySelector("b").textContent = ce[B].name),
        (C.querySelector("span").textContent = L));
    },
    arriving(y) {
      let O = Se("arriving");
      ((O.textContent = y.replaceAll("stand-in", "stand\u2011in")), (O.hidden = !y));
    },
    banner(y, O = "") {
      let C = Se("banner");
      ((C.textContent = y),
        (C.className = O),
        (C.style.fontSize = y.length > 6 ? `min(120px, ${Math.floor(100 / y.length)}vw)` : ""),
        (C.hidden = !y));
    },
    results(
      y,
      O,
      C,
      { online: $ = !1, score: B = null, side: L = null, onRun: P = !1, me: W } = {},
    ) {
      if (y.f.length > 2 || cc(O)) {
        ((Te = !1), Z(y, O, C));
        return;
      }
      let K = Al(O, W);
      ((Te = $),
        (Se("again").textContent = $ ? "Next Match" : P ? "Continue" : "Rematch"),
        (Se("tomenu").textContent = $ ? "Online" : "Reselect Fighter"),
        (Se("tomenu").hidden = P));
      let Y = y.over.winner,
        le = B ? B[0] > B[1] : Y === L,
        Le = Y === null ? "draw" : L === null || le ? "win" : "lose",
        Re = C.line(y),
        Ge = y.over.why === "time",
        Ve = `${Math.floor(y.frame / 3600)}:${String(Math.floor((y.frame % 3600) / 60)).padStart(2, "0")}`,
        He = $ && Y !== null,
        Ue = L ?? (Y || 0),
        gt = (At) => `${At[Ue]} - ${At[1 - Ue]}`;
      (w("results"),
        Ce.open({
          word:
            Y === null
              ? "Draw"
              : He
                ? le
                  ? "Victory!"
                  : "Defeat"
                : K[Y].who === "You"
                  ? "You Win!"
                  : ["AI", "Bot"].includes(K[Y].who)
                    ? `${K[Y].fighter} Wins!`
                    : `${K[Y].who} Wins!`,
          tone: Le,
          colour: Y === null ? Ee.dummy : ls(y, Y),
          line: He && !le ? "" : Re,
          note: Ge
            ? Y === null
              ? "Time! Stocks and damage are even."
              : `Time! Damage: ${Math.floor(y.f[Y].pct)}% to ${Math.floor(y.f[1 - Y].pct)}%`
            : "",
          facts: [
            ...(B ? [["Games", `${B[0]} - ${B[1]}`]] : []),
            ["Stocks", gt(y.stocks)],
            ["Time", y.blitz ? Math.max(1 / 60, 90 - y.clock / 60).toFixed(2) + "s" : Ve],
          ],
          names: O.map((At) => At.replace(/ \(.*$/, "")),
          plates: K,
          faces: y.f.map((At) => (At.ch === "dummy" ? null : At.ch)),
          colours: [0, 1].map((At) => ls(y, At)),
          rows: C.rows(),
          ranked: !!B,
          voice:
            Y === null
              ? ["draw"]
              : He
                ? [le ? "victory" : "defeat", `win-${y.f[Y].ch}`]
                : [`win-${y.f[Y].ch}`],
        }));
    },
    ranked: (y) => Ce.rank(y),
    after: Ce,
  };
}
var Dl = {
  id: 1,
  name: "The First Winter",
  opens: 0,
  closes: 0,
  ideas: [
    {
      id: "maris",
      name: "Maris",
      world: "The Last Lighthouse",
      line: "She calls up a wave, then fights on the part of the floor it covers.",
      more: "Slow, long reach, throws an anchor. Whoever stands in her water moves the way she wants.",
    },
    {
      id: "tempo",
      name: "Tempo",
      world: "The Loud City",
      line: "He fights to a beat. Land your hits on it and each one is stronger.",
      more: "Fast and light, two drumsticks. Easy to start with, and very hard to keep perfect.",
    },
    {
      id: "barrow",
      name: "Barrow",
      world: "The Walking Hills",
      line: "He picks you up and takes you with him: he can run, jump and fall while he holds you.",
      more: "The biggest fighter yet, and a grappler. Slow to reach you. Trouble once he does.",
    },
  ],
};
function z1(e, t) {
  let n = Math.max(0, Math.floor((e - t) / 36e5)),
    o = Math.floor(n / 24);
  return o > 1 ? `${o} days left` : n > 1 ? `${n} hours left` : "less than two hours left";
}
function X1(e) {
  let t = Object.keys(e),
    n = t.reduce((i, s) => i + e[s], 0);
  if (!n) return null;
  let o = t.map((i) => (100 * e[i]) / n),
    a = o.map(Math.floor),
    r = 100 - a.reduce((i, s) => i + s, 0);
  for (let i of o
    .map((s, l) => [s - a[l], l])
    .sort((s, l) => l[0] - s[0] || s[1] - l[1])
    .map((s) => s[1]))
    r-- > 0 && a[i]++;
  return Object.fromEntries(t.map((i, s) => [i, a[s]]));
}
var Pn = (e) => document.getElementById(e),
  Vt = (e, t, n) => {
    let o = document.createElement(e);
    return (t && (o.className = t), n !== void 0 && (o.textContent = n), o);
  };
function Z1({ lobby: e, show: t, online: n }) {
  let o = null,
    a = null,
    r = {
      "needs-account": "Sign in to vote.",
      "needs-games": "Play three online matches to vote.",
      "not-open": "The vote is closed.",
    };
  async function i() {
    try {
      o = await e.season();
    } catch {
      return;
    }
    ((Pn("season").hidden = o.phase === "soon"), Pn("seasonscreen").hidden || s());
  }
  function s(u = "") {
    if (!o?.worlds) return;
    let c = o.phase === "over",
      { vote: h, why: d, games: f, need: p } = o.you,
      g = o.votes && X1(o.votes),
      w = g && Math.max(...Object.values(o.votes));
    ((Pn("seasonname").textContent = `Season ${Dl.id}: ${Dl.name}`),
      (Pn("seasonleft").textContent = c ? "Finished" : z1(o.closes, Date.now())),
      Pn("ideas").replaceChildren(
        ...Dl.ideas.map((T) => {
          let x = Vt(
              "article",
              `idea${h === T.id ? " mine" : ""}${c && o.votes[T.id] === w && w ? " won" : ""}`,
            ),
            k = Vt("img"),
            b = Vt("div");
          if (
            ((k.src = `assets/season/${T.id}.jpg`),
            (k.alt = ""),
            b.append(
              Vt("small", "", T.world),
              Vt("b", "", T.name),
              Vt("p", "", T.line),
              Vt("p", "more", T.more),
            ),
            x.append(k, b),
            g)
          ) {
            let v = Vt("div", "share"),
              A = Vt("i");
            ((A.style.width = `${g[T.id]}%`),
              v.append(A, Vt("span", "", `${g[T.id]}%`)),
              x.append(v));
          }
          if (!c && !d) {
            let v = Vt(
              "button",
              h ? "" : "go",
              h === T.id ? "Your Vote" : h ? "Change Vote" : "Vote",
            );
            ((v.disabled = h === T.id),
              (v.dataset.vote = T.id),
              (v.onclick = () => l(T.id)),
              x.append(v));
          }
          return x;
        }),
      ),
      (Pn("votesay").textContent =
        u ||
        (c
          ? "The vote is over. A new fighter is on the way!"
          : d === "account"
            ? "Sign in to vote!"
            : d === "games"
              ? `Play ${p} online matches to vote. Matches played: ${f}.`
              : h
                ? "Your vote is in! You can change it until the season ends."
                : "The winner joins the cast. Who it is stays a secret until the season ends.")),
      (Pn("voteplay").hidden = c || !d),
      (Pn("voteplay").textContent = d === "account" ? "Sign In" : "Daily Blitz"));
    let S = o.worlds.filter((T) => T.known),
      m = S.length === o.worlds.length ? o.worlds.at(-1).ch : null;
    Pn("worlds").replaceChildren(
      ...o.worlds.map((T) => {
        let x = Vt("li", `${T.known ? "" : "early"}${T.ch === m ? " low" : ""}`),
          k = Vt("img"),
          b = Vt("div", "light"),
          v = Vt("i"),
          A = Vt("div");
        return (
          x.style.setProperty("--c", Ee[T.ch]),
          (k.src = `assets/cast/${T.ch}.jpg`),
          (k.alt = ""),
          (v.style.width = `${T.light}%`),
          b.append(v),
          A.append(Vt("b", "", bo[T.ch]), Vt("small", "", ce[T.ch].name)),
          x.append(k, A, b, Vt("span", "", T.known ? `${Math.round(T.light)}%` : "too early")),
          x
        );
      }),
    );
  }
  async function l(u) {
    if (!a) {
      a = u;
      try {
        ((o = await e.voteFor(u)), s());
      } catch (c) {
        s(r[c.error] || "Couldn't send your vote. Please try again.");
      }
      a = null;
    }
  }
  return (
    (Pn("season").onclick = () => {
      (t("seasonscreen"), s(), i());
    }),
    (Pn("seasonback").onclick = () => t("title")),
    (Pn("voteplay").onclick = n),
    i(),
    { load: i }
  );
}
var Ps = [
    {
      id: "line-0101",
      date: "January 1, 2027",
      title: "Fairer When the Connection Is Bad!",
      lines: [
        "If the connection to your opponent gets bad, a small sign now tells you. It also tells you when your own device is the slow one.",
        "If it stays bad in a ranked match, the match ends and nobody's rating changes.",
        "No escaping a loss that way: if it keeps happening in your matches, it counts as a loss. Leaving a match works as before.",
      ],
    },
    {
      id: "bombs-0101",
      date: "January 1, 2027",
      title: "Gloop Eats Everything!",
      lines: [
        "Hold B as Gloop to swallow whatever lies in front of it: bombs, stuck arrows, junk, traps, even flames. Press B again to spit it back out. A bomb is still a bomb!",
        "Big Gulp can now swallow the same opponent more than once.",
        "Thorn's bombs can be hit by anything that flies. A strong shot sets one off, a weak one knocks it away.",
        "Two bombs that touch bounce apart.",
        "Throw something behind you and your fighter turns around with it.",
        "There is now a limit on catching the stage with a chain before you touch the ground again: twice for Thorn's hookshot and twice for Vesper's hook. Her hook also reaches much farther when she throws it back at the stage from outside.",
        "The choices for online matches have a place of their own: press Match Options next to Find Match.",
      ],
    },
    {
      id: "away-0101",
      date: "January 1, 2027",
      title: "Play While You Wait!",
      lines: [
        "Looking for an online match? You can now leave the screen and play anything offline while the search goes on. A small sign shows how long you've been searching.",
        "When another player is found, you go straight into the match, with the fighter you were searching with.",
        "While you're away, only real players count. An AI player never pulls you out of a game. To stop, press the sign in a menu, or pause and choose Cancel Search.",
      ],
    },
    {
      id: "kinds-0101",
      date: "January 1, 2027",
      title: "See Your Ranked Stats!",
      lines: [
        "On a profile you can now choose Ranked, Unranked, Direct or All. Fighters, favorite moves, KOs and battles all follow. It opens on Ranked.",
      ],
    },
    {
      id: "chime-1231",
      date: "December 31, 2026",
      title: "Hear the Challenge!",
      lines: [
        "When someone is searching for a match, you now hear a chime of its own along with the button.",
        "You decide how it reaches you. On the Sounds screen, set Challenger Alert to On, No Sound or Off.",
        "You also get into online fights faster: both fighters start loading the moment you're matched.",
      ],
    },
    {
      id: "pickup-1231",
      date: "December 31, 2026",
      title: "Quick Hands!",
      lines: [
        "Picking up a bomb is much faster now. Every fighter bends down for it in their own way, and you can hear them grab it.",
        "If you're hit while you reach for it, it stays on the ground.",
        "Fixed: picking up another player's bomb sounded as if a new one had been pulled out.",
      ],
    },
    {
      id: "panels-1231",
      date: "December 31, 2026",
      title: "New Pictures for Bolt and Crank!",
      lines: [
        "In their stories, Bolt and Crank now look the way they do in a fight: Bolt with his chest open, and Crank wearing the plate.",
        "Thorn has a new pose on the fighter screen.",
      ],
    },
    {
      id: "callout-1231",
      date: "December 31, 2026",
      title: "Somebody Is Looking for You!",
      lines: [
        "Playing offline? The game now tells you when a real player is searching for an unranked match. Pause to battle them!",
        "The match you leave won't count.",
        'New here? Your keys now stand at the top during a fight, with what each one does. Change it in the pause menu under "Show Inputs in Matches".',
        "The camera is calmer still: it waits a moment before it comes closer again, and no longer goes up and down with every hop.",
      ],
    },
    {
      id: "band-1231",
      date: "December 31, 2026",
      title: "A Calmer Camera!",
      lines: [
        "The camera now follows the fight as if it hung on an elastic band. It gathers speed and slows down softly, also when somebody is sent flying.",
        "On wide screens it stands a little farther back while things get fast.",
      ],
    },
    {
      id: "firstwin-1231",
      date: "December 31, 2026",
      title: "An Easier Start Online!",
      asked: "Ranked AI players are too hard to beat.",
      from: ["first-ranked"],
      lines: [
        "New to online matches? Until your first win, the AI players you meet come from well below the middle of the ladder.",
        "After that you meet AI players near your own rating, as before.",
      ],
    },
    {
      id: "join-1231",
      date: "December 31, 2026",
      title: "One Press and You're In!",
      lines: [
        "Playing online no longer needs an account! Press Find Match, the game gives you a name, and you're in. Only Ranked asks for one, to save your rank.",
        "When someone is searching for a match, a button now shows up wherever you are in the game. One press takes you straight into the fight with them.",
        "Already played without an account? Make one whenever you like. You choose your own name, and your record comes along.",
      ],
    },
    {
      id: "crank-1231",
      date: "December 31, 2026",
      title: "Crank Wears It Properly!",
      lines: [
        "The plate on Crank's chest is now exactly as big as the hole in Bolt's, with layers of scrap armor around it. Put the two side by side!",
        'When you find an online match, "Ready!" now stays up long enough to see.',
        "Too much shaking and flashing? On the Sounds screen you can now set Shake & Flashes to Less.",
        "Fixed: if you changed your password or made an account on another device, feedback and searches failed without saying why. Now feedback always goes through, and the game asks you to sign in again.",
        "Fixed: if Practice was your very first fight, dark bars covered the damage.",
        "Fixed: on a phone, the months of the birthday question ran off the edge of the screen.",
      ],
    },
    {
      id: "night-1231",
      date: "December 31, 2026",
      title: "Night Watch!",
      lines: [
        "Mist monsters are coming to Blood Moon Keep. Hold out until morning, or see how long you can last in Endless!",
        "Watch the eyes! They flash red right before a dive.",
        "You'll find it in Solo, where Moth Swarm used to be. The records start fresh.",
      ],
    },
    {
      id: "ultcam-1230",
      date: "December 30, 2026",
      title: "Closer to the Action!",
      lines: [
        "When Kira or Vesper uses an ultimate, the camera now moves in and goes with them to the place where they strike. It works in duels and in Free for All.",
      ],
    },
    {
      id: "found-1230",
      date: "December 30, 2026",
      title: "Match Found!",
      lines: [
        "When you look for an online match, the whole screen now shows what is happening: searching, Match Found!, connecting, and ready to fight. If a connection fails, you see that just as clearly.",
        "When your shard is full, you now hear one deep, soft gong instead of a chime.",
      ],
    },
    {
      id: "poses-1230",
      date: "December 30, 2026",
      title: "More New Poses, and Bombs for Everyone!",
      lines: [
        "Fixed: every fighter can now pick up Thorn's bombs and throw them back. Before, they stuck to the hand of most fighters.",
        "Bolt's chest plate is gone, so now you can look inside. A small yellow light is flickering in there, in the middle of teal mist.",
        "Many more moves have new poses, from Thorn's dash attack to Gloop's slams, and Drakkar's free hand is a real claw now.",
        "The new poses hit just as hard and just as fast as before.",
        "Fixed: when somebody was knocked far to the side, you could see where the painted background ended on five stages. Now it goes on.",
      ],
    },
    {
      id: "poses-1229",
      date: "December 29, 2026",
      title: "Five Moves Look Better!",
      lines: [
        "Bolt's strong up attack and neutral air, Drakkar's back air and up air, and Kira's forward air have new poses.",
        "They hit just as hard and just as fast as before.",
      ],
    },
    {
      id: "mist-1229",
      date: "December 29, 2026",
      title: "The Mist Rolls In!",
      lines: [
        "Blood Moon Keep doesn't just go dark anymore: thick mist hides the whole stage for five seconds. You only see the fighters and what they throw, so remember where the edges are!",
        "The candles flicker and mist creeps in two seconds before. Never in ranked.",
        "The Home tab in Fighters now tells you why each stage does what it does.",
        "Fixed: the Home and Story buttons no longer cover the fighter.",
      ],
    },
    {
      id: "crane-1229",
      date: "December 29, 2026",
      title: "See Where the Crane Goes!",
      lines: [
        "On The Heap, bright arrows light up on the crane and along the platform before it moves. They point the way it will go.",
        "It moves exactly as before, and never in ranked.",
        "Fixed: Bolt, Kira and Vesper showed their backs when they faced left. Now you see them from the front on both sides.",
      ],
    },
    {
      id: "clear-1229",
      date: "December 29, 2026",
      title: "Easier to Read!",
      lines: [
        "Fixed: on a phone, with four fighters, a portrait covered half of the clock. It now stands above them.",
        "On a phone held upright, the clock and the fighters' names can be read on every stage.",
        "The letters on the touch buttons have a dark outline, and the replay bar is brighter.",
      ],
    },
    {
      id: "alive-1229",
      date: "December 29, 2026",
      title: "The Fighters Come Alive!",
      lines: [
        "Faces move now! Thorn, Nova, Vesper, Kira, Drakkar, Bolt and Crank's goblin yell when they attack, wince when they're hit and grin when they win.",
        "Charged attacks carry the whole body, and the longer you charge, the stronger it looks. Thorn's bow kicks back when he lets go.",
        "Every fighter has new poses. Thorn now aims like a real archer.",
        "Softer smoke behind a launched fighter, wings of stone for Drakkar, and a tongue for Gloop's big gulp.",
        "Damage and speed are the same as before.",
      ],
    },
    {
      id: "train-1229",
      over: !0,
      date: "December 29, 2026",
      title: "Help Train the AI Players!",
      lines: [
        "If you are 13 or older, your online matches against AI players can now help them learn. The training itself comes later.",
        "We keep which buttons were pressed, not who you are, and delete each match after 90 days at the latest.",
        `Don't want that? Turn off "Help train the AI players" on the Online screen.`,
        "The privacy page says exactly what we keep.",
      ],
    },
    {
      id: "rivals-1229",
      date: "December 29, 2026",
      title: "New AI Players on the Ladder!",
      lines: [
        "Six more AI players join ranked. They learned by playing against each other.",
        "Want to fight one? Open its profile from the ladder and press Battle.",
      ],
    },
    {
      id: "home-1228",
      date: "December 28, 2026",
      title: "Every Stage Explained!",
      lines: [
        "On the Fighters screen, every fighter now has a Home tab. It shows their stage, the surprise it has in store, and how to make use of it.",
        "When you choose a stage, one sentence tells you what can happen there.",
      ],
    },
    {
      id: "ready-1228",
      date: "December 28, 2026",
      title: "Everyone Can See Who's Ready!",
      lines: [
        "With several players on one screen, a big white READY! now shows who has chosen. Everyone else stays dark until they have.",
      ],
    },
    {
      id: "battle-1228",
      date: "December 28, 2026",
      title: "Battle Right From a Profile!",
      lines: [
        "Open a profile, a friend's or an AI player's, and press Battle. The code is filled in for you.",
        "Fixed: with a controller, the cursor jumped away from a text field when you were done typing.",
      ],
    },
    {
      id: "signs-1228",
      date: "December 28, 2026",
      title: "See the Surprise Coming!",
      lines: [
        "Neon Yards: a warm light grows on the side the train comes from.",
        "Blood Moon Keep: the dark creeps in from the hills before the lights go out.",
        "Ring Drift: stones and dust float up before gravity drops.",
      ],
    },
    {
      id: "read-1228",
      date: "December 28, 2026",
      title: "Yellow You Can Read!",
      lines: [
        "Fixed: in many menus, the button you were on turned yellow and hid part of what it said.",
        "Fixed: in Practice, the music stayed the same when you changed the stage.",
        "On a phone, the title screen needs less memory now.",
      ],
    },
    {
      id: "checks-1228",
      date: "December 28, 2026",
      title: "Checks and X's!",
      lines: [
        "On the Online screen, the boxes now show a check when they're on and an X when they're off.",
      ],
    },
    {
      id: "onejoy-1228",
      date: "December 28, 2026",
      title: "One Joy-Con Is Enough!",
      lines: [
        "Fixed: on an iPhone or iPad, a single Joy-Con's stick did nothing, and some of its buttons were mixed up. Hold it sideways and play. No setup needed.",
      ],
    },
    {
      id: "title-1228",
      date: "December 28, 2026",
      title: "Back to Fighting!",
      lines: [
        "Fixed: on the title screen, the two fighters turned back and forth instead of fighting.",
        "Fixed: if you chose a fighter and then signed in, the game could switch you back to your old one.",
        "Fixed: on phones held sideways, the Direct button could cover the ranked ladder.",
        "Fixed: in small windows and on tablets, the ladder left out the players' names.",
      ],
    },
    {
      id: "armor-1228",
      date: "December 28, 2026",
      title: "Crank Builds His Own Armor!",
      lines: [
        "Throw junk with B, stand next to it, then hold down and press B. Crank bolts a car door to his chest!",
        "The door takes one hit for him: he still takes the damage, but he isn't knocked back. Then it flies off. Really strong hits still send him flying.",
        "It works in every mode, ranked too.",
        "Ultimates start with a new sound, a different one for each fighter.",
        "When a stage has a surprise coming, its name no longer shows on the screen. Watch the stage!",
      ],
    },
    {
      id: "warning-1228",
      date: "December 28, 2026",
      title: "Flashing Lights",
      lines: [
        "The game now warns you about flashing lights before your first fight. With an account, you only see it once, on every device.",
        "The light is softer when a move lands several hits in a row, like Crank's up smash.",
      ],
    },
    {
      id: "teams-1228",
      date: "December 28, 2026",
      title: "Team Battles!",
      lines: [
        "Two on two is here! Add a third and a fourth fighter in Offline, then switch Battle to Teams.",
        "Friends and bots can mix any way you like. One against two or three works, too.",
        "You can't hurt your teammate, unless you turn on Friendly Fire.",
        "The last team standing wins!",
      ],
    },
    {
      id: "ultimates-1228",
      date: "December 28, 2026",
      title: "Every Hero Has an Ultimate!",
      lines: [
        "One huge move for each fighter! Turn on Ultimates when you set up a match. When your shard glows, press B without a direction.",
        "Thorn calls down lightning, Bolt fires one huge beam, and Vesper turns into bats and comes back for a bite.",
        "Kira blinks to everyone her daggers hit, Drakkar calls a dragon made of fire, and Nova opens a black star that pulls everyone in.",
        "Crank drops a pile of junk on the stage, and Gloop grows giant and swallows anyone it touches!",
        "Want to see them first? Open Fighters and choose Ultimate.",
        "Never in ranked.",
      ],
    },
    {
      id: "tricks-1228",
      date: "December 28, 2026",
      title: "New Tricks for Vesper and Drakkar!",
      lines: [
        "Vesper gets hungry! Whip hits and bites fill her up. When her eyes glow, her next special is half as strong again.",
        "Drakkar can put his axe away while it's hot: press shield while he charges Eruption. Next time it goes on from that heat.",
      ],
    },
    {
      id: "looks-1228",
      date: "December 28, 2026",
      title: "The Fighters Look Better!",
      lines: [
        "Vesper has a new look, with a coat that swings along.",
        "Crank stands and walks like the heavy machine he is, and Thorn's cape moves better.",
        "Fixed: arms, hands and feet that bent the wrong way in some moves.",
        "Where a fighter can be hit now matches the new bodies, in ranked too.",
      ],
    },
    {
      id: "quirks-1228",
      date: "December 28, 2026",
      title: "Every Stage Has a Surprise!",
      lines: [
        "Lightning strikes a platform at Storm Temple, the lights go out at Blood Moon Keep, and a train rushes past Neon Yards and pushes everyone along.",
        "Roof tiles come loose at Shrine Rooftops, half the floor heats up at Cinder Throat, and a crane carries the platform across The Heap.",
        "You always get two seconds of warning. Never in ranked.",
        "Don't want them? Turn Stage Quirks off when you set up a match, or in the Online menu.",
      ],
    },
    {
      id: "solid-1228",
      date: "December 28, 2026",
      title: "Stages You Can Hook Onto!",
      lines: [
        "The rock under a stage is solid now. Tethers catch on it, and a move that carries you up slides along it instead of getting stuck.",
        "With three or four players, everyone's face stays visible when you choose your fighters.",
        "Fixed: the damage display could hide your feet when somebody jumped high.",
        "Fixed: on a phone held upright with a controller, fighters could leave the picture.",
      ],
    },
    {
      id: "seen-1228",
      date: "December 28, 2026",
      title: "Easier to See!",
      lines: [
        "When a shield breaks, stars circle over the dazed fighter's head.",
        "Gloop's dodges are easy to see now.",
        "When a hit lands, the weapon shows right where it hit.",
        "On phones, menu text is bigger, and the buttons for a bot's level are easy to tap.",
        "Fixed: Drakkar's axe stuck out of the front of the stage, Vesper's braid stood straight up, and some arms swung around when one move led into the next.",
      ],
    },
    {
      id: "boomerang-1228",
      date: "December 28, 2026",
      title: "Thorn's Boomerang Has Its Colors Back!",
      lines: [
        "Fixed: the boomerang in Thorn's hand could turn solid black when he stood near a platform.",
      ],
    },
    {
      id: "rules-1228",
      date: "December 28, 2026",
      title: "Set Up a Match Without a Mouse!",
      lines: [
        "Offline, press up while you choose your fighter. Now you can change Stocks, Time and all the other options with a keyboard or a controller.",
        "Down changes your costume.",
        "With three or four fighters, everyone starts much farther apart.",
        "The picture no longer freezes after a match with three or four fighters.",
        "Bright hits glow more softly now, so fast fights flash less.",
      ],
    },
    {
      id: "keys-1228",
      date: "December 28, 2026",
      title: "Every Key Press Counts!",
      lines: [
        "Fixed: when a computer was busy, some key presses got lost, and some keys stayed on after you let go.",
        "Fixed: quick presses could get lost online while the game waited for the other player.",
      ],
    },
    {
      id: "lesson-1228",
      date: "December 28, 2026",
      title: "Set Up Any Controller!",
      lines: [
        "Fixed: setting up a new controller could get stuck on the first step if you were already pushing the stick. Now you just let go and push again.",
      ],
    },
    {
      id: "offline-1227",
      date: "December 27, 2026",
      title: "One Offline Menu!",
      lines: [
        "Play against bots, a friend next to you or a practice dummy, all from one screen.",
        "Add up to four fighters, and give each bot its own level.",
        "Fixed: Press Any Button was a plain yellow page for a while. Now you see the fight behind it again.",
      ],
    },
    {
      id: "together-1227",
      date: "December 27, 2026",
      title: "Two Players, One Phone!",
      lines: [
        "Free for All: one of you can play with the touch controls and the other with a controller. Before, the touch buttons did nothing there.",
        "Got a pair of Joy-Cons? Press Split the Joy-Cons under Offline, and each of you plays with one.",
      ],
    },
    {
      id: "menus-1227",
      date: "December 27, 2026",
      title: "Brand-New Menus!",
      lines: [
        "Every menu has a bold new look, with your fighter front and center. It works on a phone, a computer and a TV.",
        "Yellow always marks the button you're on, whether you use a mouse, a keyboard or a controller.",
        "After a ranked match, your new rating shows up sooner.",
        "Fixed: the words on the Google sign-in button were missing for a while.",
        "Fixed: in Free for All, very quick taps on the keyboard sometimes got lost.",
        "Fixed: in Free for All, the picture froze during every grab.",
      ],
    },
    {
      id: "ready-1227",
      date: "December 27, 2026",
      title: "You'll Know When Your Ultimate Is Ready!",
      lines: [
        "When the shard is full, light bursts out of your fighter and a melody rings out.",
        "From then on, the shard and your fighter glow and pulse together, to the sound of a heartbeat. It works the same for your opponent, so watch out!",
        "The shard is bigger now, and a sign above your damage says Ultimate Ready.",
        "Fixed: changing Show Inputs in the pause menu now shows the new size right away.",
        "Fixed: Kira could appear under the stage when she teleported to someone who was just landing. Now she arrives on the stage.",
      ],
    },
    {
      id: "steps-1227",
      date: "December 27, 2026",
      title: "Better Footwork!",
      lines: [
        "Seven fighters run, land and turn with their feet and knees the way they should be. Heels lift instead of ankles folding flat.",
        "Thorn holds his sword with both hands in his two-handed moves.",
        "The hose on Crank's claw arm stays attached at both ends.",
        "The ring when the tip of a blade lands is softer and lower.",
        "While fighters are still downloading, the title screen shows a real fight right away, even if one hero has to fight himself.",
        "Where you can be hit follows the new motion.",
      ],
    },
    {
      id: "privacy-1227",
      date: "December 27, 2026",
      title: "We Keep Less About You!",
      lines: [
        "A daily cleanup now deletes old accounts, old feedback, and players who never told us their age.",
        "Open the game once and answer the age question, and your rating stays.",
        "If a player under 13 has an account, we delete it. They keep their rating and wins on that device, under a new name.",
        "The privacy page says how long we keep everything.",
      ],
    },
    {
      id: "kidsay-1227",
      date: "December 27, 2026",
      title: "Under 13? Tell Us Your Ideas!",
      lines: [
        "The feedback form is back for younger players. Write in your own words, no account needed.",
        "The game takes out names, places and numbers before anything leaves your device, and shows you what is left.",
        "You can press Me Too on other players' requests as well.",
      ],
    },
    {
      id: "slow-1227",
      date: "December 27, 2026",
      title: "Better on Slow Connections!",
      lines: [
        "If a fighter is still downloading, the game now tells you.",
        "Meanwhile you may see a simple stand-in. The full fighter replaces it as soon as the download is done, even in the middle of a match.",
        "New on the Controller page: how to use a Backbone with your phone.",
        "Fixed: after a few failed tries, a fighter stayed a stand-in until you reloaded the page.",
        "Fixed: after an update, a fighter could stand alone on the title screen.",
      ],
    },
    {
      id: "ultpage-1227",
      date: "December 27, 2026",
      title: "See Thorn's Ultimate Up Close!",
      lines: [
        "Open Fighters, choose Thorn, then Ultimate. Watch Call the Rain, see how to do it, and turn Ultimates on right there.",
      ],
    },
    {
      id: "ultimate-1227",
      date: "December 27, 2026",
      title: "Thorn Calls the Rain!",
      lines: [
        "Ultimates are coming, one huge move for each hero, and Thorn is first! Turn on Ultimates when you set up a match.",
        "The shard beside your damage fills as you fight, and faster when you're the one getting hit. When it glows, press B without a direction.",
        "Three bolts of lightning strike where your opponent stood a moment ago. So keep moving!",
        "Off at first, and never in ranked.",
      ],
    },
    {
      id: "quirks-1227",
      date: "December 27, 2026",
      title: "Stages Come Alive!",
      lines: [
        "Every 30 to 45 seconds, two stages do something special. You get two seconds of warning.",
        "Glowcap Marsh: big caps swell up at both ends. Land on one, and it throws you high into the air with your jumps back!",
        "Ring Drift: gravity drops for six seconds. Jump higher and fall slower!",
        "Never in ranked. Don't want them? Turn Stage Quirks off when you set up a match, or in the Online menu.",
      ],
    },
    {
      id: "voice-1227",
      date: "December 27, 2026",
      title: "The Announcer, Pitched Just Right!",
      lines: [
        "All 32 announcer lines are recorded again, in the deeper voice he was meant to have.",
        "Fixed: on phones with an older browser, the title screen could break.",
        "Fixed: the line under the game's name on the title screen had slipped into the corner.",
        "Fixed: on a Mac, two Joy-Cons could show up as three controllers and take an extra place in Free for All.",
        "Joy-Cons and the Switch Pro Controller now use the button layout Smash players know, with a light shield on ZL.",
        "Setting up a controller has a new step: pick your own light shield button.",
        "New to pairing? The Controller page now shows the steps for Joy-Cons, Switch Pro, Xbox, PlayStation, and GameCube controllers.",
        "The About page has a Stories button, next to How to Play.",
      ],
    },
    {
      id: "motion-1227",
      date: "December 27, 2026",
      title: "Smoother Moves All Around!",
      lines: [
        "Thorn has a brand-new victory pose.",
        "Crank's goblin has proper hands and a new wrench.",
        "Kira's hand now closes around her dagger.",
        "Kira, Drakkar and Thorn now hold their weapons with their hands turned the right way.",
        "After a respawn, a fighter glows in slow pulses for as long as nothing can hurt them.",
        "The handle and hook of Vesper's whip no longer turn black.",
        "Vesper's jacket no longer opens at her side when she raises an arm.",
        "Thorn, Nova and Vesper dash with better form. Kira, Bolt and Crank have several redrawn attacks.",
        "Where you can be hit follows the new motion.",
        "Kira's mark makes its sound only when it is new, not each time she renews it.",
      ],
    },
    {
      id: "pocket-1227",
      date: "December 27, 2026",
      title: "Nova Saves Her Gravity Well!",
      lines: [
        "Hold B to grow the well, then press shield to put it away. It circles her glove until you need it.",
        "The next B goes on from where you stopped. Saved at full size, it comes out big right away!",
        "Your opponent can see it too. She loses it when she loses a stock, or when she is hit while growing it.",
      ],
    },
    {
      id: "crowd-1228",
      date: "December 26, 2026",
      title: "Free for All: Up to Four Players!",
      lines: [
        "Two to four players on one screen, all against all! Choose Offline, then Free for All. AI players can fill the empty spots.",
        "Everyone picks a fighter at the same time, each with their own controller. One player can use the keyboard.",
        "Short on controllers? One pair of Joy-Cons is enough for two. Hold one each, sideways, and press SL or SR.",
        "The Controller page now lists every connected controller, so you can test and set up each one.",
      ],
    },
    {
      id: "talk-1226",
      date: "December 26, 2026",
      title: "They're Talking Again!",
      lines: [
        "The two heroes have a few words before an offline match. All 28 pairs have something new to say to each other.",
        "In a hurry? Any button skips it.",
      ],
    },
    {
      id: "kids-1227",
      date: "December 26, 2026",
      title: "Kids Can Daily Blitz!",
      lines: [
        "The game now asks everyone once when they were born. Your birthday never leaves your device.",
        "Players under 13 can play everything, online too, without an account. They get a made-up name, and their opponents' devices never see their internet address.",
        "Under 13, there is no sign-in, no feedback form and no replay sharing. Already have an account? You can delete it and keep playing.",
      ],
    },
    {
      id: "forfeit-1226",
      date: "December 26, 2026",
      title: "No More Accidental Forfeits!",
      lines: [
        "After you strike a stage, the cursor moves to the next open one and never to Forfeit.",
        "Forfeit and Leave ask you once more first.",
      ],
    },
    {
      id: "names-1228",
      date: "December 26, 2026",
      title: "Your Name in Every Match!",
      asked: "Show player names instead of fighter names, and the top players for each fighter.",
      from: ["names-in-match", "top-by-fighter"],
      lines: [
        "Your name now stands beside your damage in every match, with your fighter next to it. If you win, the results say so!",
        "Pick a fighter above the Ranked Ladder to see its top players. You need a rank and 5 battles as that fighter to get on the list.",
      ],
    },
    {
      id: "mark-1228",
      date: "December 26, 2026",
      title: "Kira Leaves Her Mark!",
      lines: [
        "Cut someone with Kira's dagger, and a fox mark burns above them for four seconds. Hold B, and she appears right behind them! A quick press still throws another dagger.",
        "She gathers for a moment first, so watch and listen. Hit her then, and she stays where she is.",
        "A shield or a parry keeps the mark off you.",
        "Vesper dives stretched out in her air down B, and Thorn has new motion for his boomerang and his lantern.",
        "On phones, the drums in every song are easier to hear.",
      ],
    },
    {
      id: "bounce-1227",
      date: "December 26, 2026",
      title: "Thorn's Blade Bounces!",
      lines: [
        "Throw the Cyclone Blade down, and it bounces off floors and platforms at full speed. Off the side of the stage, it comes straight home.",
        "On its way back, it still flies through everything.",
        "Drakkar's Eruption is far bigger and stronger, even without a charge, and much harder to stop. Most hits no longer interrupt the charge. Once he lets go, he takes half damage, and only a grab stops him. It takes a moment longer to come out, so watch for it.",
        "Before a ranked game, a big headline now tells you when to strike or choose a stage.",
      ],
    },
    {
      id: "worlds-1227",
      date: "December 26, 2026",
      title: "Every World, Repainted!",
      lines: [
        "Every stage is repainted, and their backgrounds move: rain, lava, falling petals, passing ships, and a few surprises. Look for the giant turtle in Gloop's marsh!",
        "Costume colors still take over your home stage. Green Kira gets a calmer jade.",
        "The game needs less memory on phones.",
      ],
    },
    {
      id: "beat-1226",
      date: "December 26, 2026",
      title: "Steadier on Fast Screens!",
      lines: [
        "On screens that refresh 120 times a second, your moves now land at an even pace. Before, some came a moment early or late.",
        "Matches also take less work to draw on those screens.",
        "Fixed on phones: in online fights, the buttons in the pause menu now work.",
      ],
    },
    {
      id: "arcs-1226",
      date: "December 26, 2026",
      title: "Hit Through the Whole Swing!",
      lines: [
        "Fast swings now hit along the whole arc, not only at the end. Vesper, Thorn, Drakkar, and Crank changed the most.",
        "Both edges of Drakkar's axe now hit.",
        "Show Inputs in Matches has a Large size. It shows the key you press and the button it stands for.",
        "Fixed: running with a bomb, then tapping up and A, now throws it hard, straight up.",
        "On phones, there's more room between A and X.",
        "You can delete your account in your profile.",
        "Fixed: the numbers after a match, like KOs and damage, are back.",
      ],
    },
    {
      id: "flurry-1226",
      date: "December 26, 2026",
      title: "Flurry Strikes!",
      lines: [
        "Hold A on your second jab, or keep tapping it, and Thorn, Kira, or Gloop lets loose a storm of quick hits.",
        "It keeps going while you hold or tap A, up to 16 rounds. Let go, and one last strike knocks them away.",
        "Caught in one? Hold away to slip out. A shield blocks most of it.",
        "Thorn's sword now stays closer to his hits in both spins. Crank sits up straighter when he ducks, so he's a bit easier to hit.",
      ],
    },
    {
      id: "carry-1226",
      date: "December 26, 2026",
      title: "Gloop Takes You for a Ride!",
      lines: [
        "Swallow an opponent, then walk and hop around with them in your belly. Press A to spit them out, or B to eat them and learn their B move.",
        "You can even carry them off the edge and spit them out under the stage.",
        "Be quick! Fall all the way down together, and you both lose a stock. Gloop's counts first.",
        "Swallowed? Mash to get out sooner.",
        "Fixed: Gloop's Learned Move opens on the Fighters page again.",
      ],
    },
    {
      id: "controller-1226",
      date: "December 26, 2026",
      title: "Grab a Controller!",
      lines: [
        "Plug in an Xbox, PlayStation, Switch Pro, or GameCube controller and play, right here in your browser.",
        "Every move on the Fighters page now shows a moving stick and the button to press. A tilt moves gently and a smash flicks!",
        "No mouse needed: your controller or your own game keys now work in every menu. The line at the bottom shows which button does what.",
        "Taunt with the D-pad.",
      ],
    },
    {
      id: "inputs-1226",
      date: "December 26, 2026",
      title: "Show Your Inputs!",
      lines: [
        "Turn on Show Inputs in Matches on the Controller or Keyboard page, or in the pause menu. You see your keys or a controller, whichever you're using.",
        "Fixed: picking a song under Sounds played the menu song along with it. Now you hear only the one you picked.",
        "Fixed: Get the App is back on the title screen when your browser is in full screen.",
        "Cleaner arms and hands for Crank, Nova, Thorn, Vesper, and Drakkar. The Stories page is centered on every screen.",
      ],
    },
    {
      id: "fastreplay-1226",
      date: "December 26, 2026",
      title: "Replays, Four Times as Fast!",
      asked: "Let me speed up a replay.",
      from: ["replay-fast"],
      lines: [
        "Tap Speed while you watch a replay: it now goes to 2x and 4x, then down to the slow speeds.",
        "Crank has a cleaner mask, and Vesper's braid swings round with her when she turns.",
        "Gloop's slime matches the costume he wears.",
      ],
    },
    {
      id: "smoke-1225",
      date: "December 25, 2026",
      title: "Smoke Follows the Cannon!",
      lines: [
        "Bolt's smoke now rises from his barrels and moves with them. Everyone else's flames, sparks and glows stay on the spot they come from too.",
        "Thorn's shoulder guard has a sharper lightning bolt.",
      ],
    },
    {
      id: "sticks-1225",
      date: "December 25, 2026",
      title: "Sticks That Find Your Thumb!",
      lines: [
        "On phones, each stick now centers wherever your thumb lands and tilts the way you slide. No need to look down!",
        "Liked it the old way? Pause and tap Thumb Sticks to keep them fixed in place.",
      ],
    },
    {
      id: "homecolors-1225",
      date: "December 25, 2026",
      title: "Your Costume, Your Stage!",
      asked: "Make the stage match the costume I wear.",
      from: ["stage-colors"],
      lines: [
        "Wear your second costume on your home stage, and the whole stage takes on its colors. Pink Gloop gets a pink marsh!",
        "Every hero has one. If both players bring the same hero, player one's costume decides.",
      ],
    },
    {
      id: "meal-1225",
      date: "December 25, 2026",
      title: "Gloop Learns by Eating!",
      lines: [
        "Swallow an opponent as Gloop, and he learns their B move. Tap B to fire it from his mouth, a little weaker than the original.",
        "The shard in his belly shows whose move he knows. He forgets it when he loses a stock.",
        "Hold B to inhale, just like before. His mouth catches a little farther out, too.",
        "Fixed: pushing the stick while someone was in his belly threw them right away. Now they stay in until he spits them out.",
        "Fixed: feedback sent twice on a slow connection now arrives only once.",
      ],
    },
    {
      id: "tip-1225",
      date: "December 25, 2026",
      title: "Sweet Spots!",
      lines: [
        "Vesper has a true sweet spot now. Hit with only the blade at the end of her chain, and it deals 30% more damage, freezes the action longer, and rings out in gold.",
        "Up close, the rest of the chain takes over. Distance is everything!",
        "Nova's back air has one too, in time instead of distance: land her boot right at the start of the kick.",
        "Vesper, Nova, Thorn, Crank, Drakkar, and Gloop look cleaner. Thorn's cape hangs properly when he stands still, and Crank's victory pose shows off both arms.",
      ],
    },
    {
      id: "stories-1225",
      date: "December 25, 2026",
      title: "Stories, Front and Center!",
      lines: [
        "The comics now have their own spot on the title screen. Choose Stories and pick a hero.",
        "Fixed: two of the three hits in Kira's forward air landed behind her. Now all three strike in front.",
        "Fixed: on a slow connection the game could stay on an old version. An open game now updates itself on the title screen as soon as the new version arrives.",
      ],
    },
    {
      id: "bite-1225",
      date: "December 25, 2026",
      title: "Fangs, Wards, and Welding Sparks!",
      lines: [
        "Vesper's down B now shows the bite.",
        "Kira's counter shows a crescent ward for exactly as long as it can answer a hit.",
        "Crank's trap lands with a flash and a ring.",
        "Nova's down B sends rings and stones floating up around her.",
        "Thorn's spin passes through other attacks.",
        "Thorn's grab chain only catches fighters on the ground.",
      ],
    },
    {
      id: "aligned-1225",
      date: "December 25, 2026",
      title: "What You See Is What Hits!",
      lines: [
        "Attacks now hit where you see the weapon, claw, or steam. Vesper and Drakkar changed the most.",
        "Grab and hit at the same moment? The grab wins.",
        "A fighter lying on the floor can't be grabbed, and a hand or foot held out isn't enough to grab.",
        "Hit someone who just came back and your attack stops short. It does no damage.",
        "New victory poses for Vesper and Nova, and better arms for Thorn, Vesper, and Nova in the air.",
        "Skin and cloth look smoother up close.",
      ],
    },
    {
      id: "evened-1225",
      date: "December 25, 2026",
      title: "Balance Update",
      lines: [
        "Attacks reach differently now, so bots played 784 matches to even things out. Launch strength changed for seven fighters.",
      ],
      fighters: [
        {
          ch: "bolt",
          up: !0,
          why: "Launches 12% stronger. He won only 30% of his matches after the change.",
        },
        { ch: "gloop", up: !0, why: "Launches 4% stronger." },
        {
          ch: "crank",
          up: !0,
          why: "Launches 3% stronger. His steam now hits only where you see it.",
        },
        { ch: "kira", up: !0, why: "Launches 2% stronger." },
        { ch: "nova", up: !0, why: "Launches 2% stronger." },
        {
          ch: "drakkar",
          up: !1,
          why: "Launches 5% weaker. His axe now reaches as far as it looks.",
        },
        {
          ch: "vesper",
          up: !1,
          why: "Launches 11% weaker. Her chain now hits along its whole length, and she won 70% of her matches.",
        },
      ],
    },
    {
      id: "comics-1225",
      date: "December 25, 2026",
      title: "Every Hero Has a Comic!",
      lines: [
        "Find out what each hero is fighting for. Open Fighters, choose Story, and read the comic.",
      ],
    },
    {
      id: "storm-1225",
      date: "December 25, 2026",
      title: "Feel the Lightning!",
      lines: [
        "Lightning now crackles along Thorn's blade and jumps from his hits. His arrows and bombs sound like a storm, too.",
        "A new announcer calls the fights, brighter and more excited.",
        "Matches switch to their real song as soon as it loads.",
        "Leave the game open and it updates itself on the title screen, never during a match.",
      ],
    },
    {
      id: "costume-1225",
      date: "December 25, 2026",
      title: "Pick Your Costume!",
      lines: [
        "Every fighter has two costumes. Choose yours on the fighter select screen, online or offline.",
      ],
    },
    {
      id: "skyward-1225",
      date: "December 25, 2026",
      title: "Straight Up and Gone!",
      lines: [
        "Fighters launched off the top now fly right out of the picture. All that's left is a star.",
      ],
    },
    {
      id: "balance-1225",
      date: "December 25, 2026",
      title: "Balance Update",
      lines: ["Bots played 448 matches with the new looks. Seven fighters came out even."],
      fighters: [
        {
          ch: "vesper",
          up: !1,
          why: "Launches 3% weaker. Her new up smash won her 63% of her matches.",
        },
      ],
    },
    {
      id: "challenger-1225",
      date: "December 25, 2026",
      title: "A Challenger Is Searching!",
      lines: [
        "Battling an AI player in Unranked? You'll now see when a real player starts searching. Pause to take them on. The match you leave won't count.",
        "Unranked now finds you a real player first, whatever their rating, before an AI player steps in.",
      ],
    },
    {
      id: "poses-1225",
      date: "December 25, 2026",
      title: "Strike a Pose!",
      lines: [
        "Winners finish their victory pose and catch their breath instead of starting over.",
        "Vesper, Nova, Thorn, Drakkar, and Crank have new looks. Watch Thorn's cape and Vesper's coat!",
        "Look inside Gloop: a boot, a fish skeleton, a spoon, and a glowing crystal.",
        "Fixed: when two Gloops battle, the second one wears his own color.",
      ],
    },
    {
      id: "announcer-1224-b",
      date: "December 24, 2026",
      title: "A New Voice in the Arena!",
      lines: [
        "A new announcer with a deeper, bigger voice calls every fighter, every countdown, and every winner.",
      ],
    },
    {
      id: "balance-1224-d",
      date: "December 24, 2026",
      title: "Balance Update",
      lines: ["Bots played another 448 matches."],
      fighters: [
        { ch: "crank", up: !0, why: "Launches 2% harder. He won only 38% of his matches." },
        { ch: "gloop", up: !1, why: "Launches 2% weaker. He won 63% of his matches." },
        {
          ch: "vesper",
          up: !0,
          why: "Up tilt and up smash hit sooner, so nobody stands inside the whip anymore.",
        },
      ],
    },
    {
      id: "charge-1224",
      date: "December 24, 2026",
      title: "Charge It Up!",
      lines: [
        "Fighters wind up further and further while they charge a smash attack. Watch how low they sink before you walk in!",
        "Fixed: the last winner no longer stands in front of the next stage while you choose.",
        "Rivals no longer step in between matches.",
        "Vesper's up tilt and up smash now hit everyone the whip swings through, right up close too.",
        "Fixed: a fighter knocked against the screen no longer comes back as a giant.",
      ],
    },
    {
      id: "app-1224",
      date: "December 24, 2026",
      title: "Get the App!",
      lines: [
        "Put Worldfall on your phone or computer. Get the App on the title screen shows you how, step by step, for the browser you're using.",
        "It opens full screen or in its own window, and plays offline too.",
      ],
    },
    {
      id: "light-1224",
      date: "December 24, 2026",
      title: "Last Light!",
      lines: [
        "New in Solo: bring every hero, and each fights only once. You and a bot take turns choosing from the same heroes.",
        "The loser chooses first and fights at home. Who do you save for last?",
        "Crystal Break: race the light of your own best run, and see how far ahead you are at every crystal.",
      ],
    },
    {
      id: "inhale-1224",
      date: "December 24, 2026",
      title: "Deep Breath!",
      lines: [
        "Hold B as Gloop to inhale. Opponents a few steps in front of him are pulled in and swallowed whole.",
        "Run or shield to resist. If he misses, he is wide open.",
      ],
    },
    {
      id: "ready-1224",
      date: "December 24, 2026",
      title: "Everyone's Here!",
      lines: [
        "Fights wait until both fighters have loaded. No more invisible fighters or stand-in bodies.",
        "The opening loads faster on slow connections.",
        "Bots dash dance, read some of your attacks, and stop shielding from across the stage.",
      ],
    },
    {
      id: "bodies-1224",
      date: "December 24, 2026",
      title: "New Looks for Nova, Vesper, and Thorn",
      lines: [
        "Nova and Vesper have new bodies, built to match their portraits. Thorn has new boots, bracers, and belt.",
        "New victory poses and taunts for Nova, Thorn, and Crank, and a new victory pose for Bolt.",
      ],
    },
    {
      id: "rumble-1224",
      date: "December 24, 2026",
      title: "Feel Every Hit!",
      lines: [
        "Controllers rumble now. The harder you're launched, the longer it shakes.",
        "Turn it off on the Controller screen.",
      ],
    },
    {
      id: "balance-1224-c",
      date: "December 24, 2026",
      title: "Everyone Hits Harder",
      lines: [
        "Bots played 448 matches, and Thorn won 63% of his. So the other seven launch harder now. In the rematch, Thorn won 50%.",
      ],
      fighters: [
        {
          ch: "vesper",
          up: !0,
          why: "Launches 10% harder. She gained the most, because she fell behind in the rematch.",
        },
        { ch: "gloop", up: !0, why: "Launches 9% harder. He was winning too little." },
        { ch: "nova", up: !0, why: "Launches 8% harder. She lost to Thorn most of the time." },
        { ch: "bolt", up: !0, why: "Launches 6% harder." },
        { ch: "kira", up: !0, why: "Launches 5% harder." },
        { ch: "drakkar", up: !0, why: "Launches 5% harder." },
        { ch: "crank", up: !0, why: "Launches 3% harder. He was already close." },
      ],
    },
    {
      id: "open-1224",
      date: "December 24, 2026",
      title: "Press Any Button!",
      lines: [
        "The menu song is ready the moment you open the game, and your first press starts it.",
        "Fighters hang from the ledge by a stretched arm and pull themselves up.",
        "Getting up off the floor has new animations for seven fighters.",
      ],
    },
    {
      id: "learn-1224",
      date: "December 24, 2026",
      title: "Your AI Is Always Watching",
      lines: [
        "Your own AI now learns from your matches against other players, too. Three online games and it's ready.",
        "Bots shield more, roll out of trouble, and miss a tech now and then.",
      ],
    },
    {
      id: "moths-1224",
      date: "December 24, 2026",
      title: "Moth Swarm!",
      lines: [
        "New in Solo: they're hungry for your shard's light. Beat 100 moths against the clock, or see how long you can last in Endless.",
        "Watch the eyes! They flash red right before a dive.",
      ],
    },
    {
      id: "band-1224",
      date: "December 24, 2026",
      title: "All-New Music!",
      lines: [
        "Nine new songs, one for the title and one for every world.",
        "The drums come in when the fight starts, and everything speeds up on the last stock.",
        "Hear them all under Sounds, or pick your favorite on the stage select screen.",
      ],
    },
    {
      id: "voices-1224",
      date: "December 24, 2026",
      title: "Tell Us What to Build!",
      lines: [
        "Got an idea? Found a bug? Is some move just too strong? Hit Feedback on the title screen, in the pause menu, or after a match.",
        "See what other players ask for, and hit Me Too on the ones you want.",
        "Each request shows how far along it is, from gathering votes to live in the game.",
        "Every player has a profile now: rank, win rate, fighters, favorite moves, and latest battles. Pick any name on the ladder to open it.",
        "The game now keeps count of every move, so balance changes can go after the one move that is too strong instead of the whole fighter.",
      ],
    },
    {
      id: "after-1224",
      date: "December 24, 2026",
      title: "Victory Has a Stage!",
      lines: [
        "The end of a match is an event now: the winner's moment, then the numbers, counted up one by one.",
        "After a ranked match your rating moves right before your eyes. Fill the bar and rank up!",
        "Your first rank comes with a drum roll.",
        "In a hurry? Press anything to skip ahead.",
        "The AI Ladder is here: every AI player by rating, the ones you trained and the game's own. Find it under Your AI, and battle any of them.",
      ],
    },
    {
      id: "announcer-1224",
      date: "December 24, 2026",
      title: "The Announcer Knows Your Name!",
      lines: ["Hear every fighter called as you pick, and every winner crowned."],
    },
    {
      id: "balance-1224-b",
      date: "December 24, 2026",
      title: "Balance Update",
      fighters: [
        { ch: "nova", up: !0, why: "Launches 5% harder. She was winning least often." },
        { ch: "vesper", up: !1, why: "Launches 1% weaker. She was winning too often." },
      ],
    },
    {
      id: "models-1224",
      date: "December 24, 2026",
      title: "Looking Sharp!",
      lines: [
        "Vesper, Nova, Thorn, and Bolt have new, more detailed bodies.",
        "Techs and rolls have new animations for the whole cast.",
        "Bots block more like real players now, with far fewer perfect shields.",
      ],
    },
    {
      id: "story-1224",
      date: "December 24, 2026",
      title: "The Last Star",
      lines: [
        "The worlds and their heroes have a new story. Read each hero's part on the Fighters screen, under Story.",
        "Every Shard Run has a new ending.",
        "About tells how the star was lost, and why nobody would share it.",
      ],
    },
    {
      id: "chain-1224",
      date: "December 24, 2026",
      title: "Hook Up!",
      lines: [
        "Thorn's hookshot and Vesper's chain catch the stage from many more spots. A ring shows exactly where you'll attach.",
        "Techs hit harder: new sounds, a flash, and a quick spring back to your feet.",
        "Drakkar's Flame Breath now interrupts opponents up close. From farther away it only chips.",
        "Take photos in a replay! Pause, move the camera, and hit Photo.",
      ],
    },
    {
      id: "lip-1224",
      date: "December 24, 2026",
      title: "Cleaner Edges",
      lines: [
        "Air dodging back right after you slip off the stage no longer sinks you into the wall and throws you out.",
        "Drift in just over the edge and you land, every time.",
        "Gloop keeps hold of anyone he swallows in midair, even when he lands.",
        "Break out of Gloop in midair and you both stay up there, with your jumps back.",
      ],
    },
    {
      id: "share-1224",
      date: "December 24, 2026",
      title: "Share Your Replays!",
      lines: [
        "Hit Share while you watch a replay and send the link to anyone. It opens in their browser, right at the moment you were watching.",
        "Move the camera in a replay: drag to turn, scroll or pinch to zoom.",
        "A link lasts two weeks and shows the fighters, not your name.",
        "Replays are easier to use on a phone.",
        "Updates no longer clear the replays on your device.",
        "The story films are gone for now. A richer story is being written.",
        "Crank is rebuilt from the ground up, and he finally shows you his face.",
        "Vesper has a new coat and a long plait, and both swing with every move. Kira's and Thorn's colors run deeper.",
      ],
      fighters: [
        { ch: "gloop", up: !0, why: "Launches 2% harder. Was winning too little." },
        { ch: "crank", up: !1, why: "Launches 6% weaker. Was winning most often." },
      ],
    },
    {
      id: "look-1224",
      date: "December 24, 2026",
      title: "New Clothes!",
      lines: [
        "Thorn wears a split tunic, Kira a jacket skirt, sash and scarf, and Bolt a long torn cape. All of it swings as they move.",
        "Light from behind picks each fighter out in their own color.",
        "Launched fighters and rockets trail thick smoke, and a knockout over the top can crack the glass.",
      ],
    },
    {
      id: "squad-1224",
      date: "December 24, 2026",
      title: "Squad Battle!",
      lines: [
        "Pick three heroes and take on a squad of three. One stock each, and the winner stays on with the damage they took.",
        "Whoever comes in next fights at home.",
        "Choose the bot level, and try to win with your whole squad standing. Find it under Solo.",
      ],
    },
    {
      id: "voice-1224",
      date: "December 24, 2026",
      title: "Now With an Announcer!",
      lines: [
        "An announcer calls the countdown, the end of the match, and the big moments of the solo modes. Set the volume under Sounds.",
        "KOs now go out in a blast of the fighter's own color.",
        "Crank holds his claw out in front, ready to grab.",
        "Practice starts with a clear screen. Turn on Keys or Techniques when you want them.",
        "Retuned the Trials medals.",
      ],
      fighters: [
        { ch: "vesper", up: !0, why: "Launches 2% harder. Was winning too little." },
        { ch: "bolt", up: !1, why: "Launches 3% weaker. Was winning most often." },
      ],
    },
    {
      id: "welcome-1224",
      date: "December 24, 2026",
      title: "Welcome to Worldfall",
      lines: [
        "New players get a short welcome: how to win, the controls, eight quick lessons, and a tour of the menu. Find it any time under How to Play.",
        "About explains the last star, and what this game is trying to become.",
        "New players start with the WASD keyboard layout. If you already play with another one, yours stays as it is.",
        "Attacks leave a trail that follows the weapon, the fist, or the tail that strikes.",
      ],
    },
    {
      id: "songs-1224",
      date: "December 24, 2026",
      title: "Pick Your Song",
      lines: [
        "Choose the song for every stage on the stage select screen.",
        "Sounds in the menu sets the music, the effects, and the crowd, and plays every song.",
        "A crowd now watches every match. Give them something to cheer about!",
        "Every fighter can taunt! Press 1 on the keyboard, or the D-pad on a controller.",
        "Fighters show off before the match, and seven have a second victory pose.",
      ],
    },
    {
      id: "practice-1224",
      date: "December 24, 2026",
      title: "Practice Tools and Replays",
      lines: [
        "Practice: see how far a hit launches, slow the game down, step frame by frame, and find out if your combo is real.",
        "Replays: watch your last six matches again, slow them down, and jump in from any moment to practice it.",
      ],
    },
    {
      id: "run-1224",
      date: "December 24, 2026",
      title: "Solo Challenges",
      lines: [
        "Shard Run: win seven battles and bring home the star. The better you fight, the hotter it gets!",
        "Trials: twelve battles, each with a twist, and medals to win.",
        "Crystal Break: ten crystals, one clock, and a course made for each hero. How fast can you clear yours?",
        "Star Launch: ten seconds to warm up, one hit to send it past the worlds.",
        "Hall of Heroes: complete challenges to uncover every hero's portrait.",
        "Win enough matches offline, and a rival may drop by.",
      ],
    },
    {
      id: "balance-1224",
      date: "December 24, 2026",
      title: "Balance Changes",
      lines: [
        "The new tricks changed who wins, so launch power changes with them.",
        "Crank's wrecking ball now hits where you see it, farther out than before.",
      ],
      fighters: [
        { ch: "nova", up: !0, why: "Launches 18% harder. She was winning too little." },
        { ch: "drakkar", up: !0, why: "Launches 10% harder." },
        { ch: "gloop", up: !0, why: "Launches 9% harder." },
        { ch: "vesper", up: !0, why: "Launches 5% harder." },
        { ch: "kira", up: !1, why: "Launches 5% weaker. Her smoke copy already protects her." },
        { ch: "crank", up: !1, why: "Launches 12% weaker, because his ball reaches farther." },
      ],
    },
    {
      id: "words-1224",
      date: "December 24, 2026",
      title: "Fresh Words",
      lines: [
        "Rewrote the text for every menu, move, and message.",
        "Tips now appear while you search for a match.",
      ],
    },
    {
      id: "star-1224",
      date: "December 24, 2026",
      title: "Going, Going, Gone!",
      lines: [
        "Fighters launched off the top now vanish into the sky.",
        "The results screen shows KOs, falls, damage, and your best combo.",
        "Struck fighters shake harder, and most of all at the moment of impact.",
      ],
    },
    {
      id: "extras-1224",
      date: "December 24, 2026",
      title: "New Tricks for Everyone!",
      lines: [
        "Kira: Leaves a smoke copy when she blinks. It takes one hit for her.",
        "Vesper: Swinging the chain through her flame sets it on fire for 4% more damage.",
        "Bolt: Shooting his own saw sends it flying.",
        "Crank: The wrecking ball knocks his junk at opponents.",
        "Gloop: Slime Roll leaves a trail that makes everyone else slip.",
        "Drakkar: Eruption leaves the floor hot.",
        "Nova: Her well flings arrows, daggers, and junk.",
      ],
    },
    {
      id: "arrows-1224",
      date: "December 24, 2026",
      title: "Arrows That Stick Around",
      lines: [
        "Thorn's arrows stay where they land for almost six seconds. They block shots and make swings catch for a moment.",
        "Shots that collide cancel each other out. A swing can knock one out of the air, too.",
        "You'll join the ranked ladder after five ranked matches.",
      ],
    },
    {
      id: "shape-1224",
      date: "December 24, 2026",
      title: "What You See Is What You Hit",
      lines: [
        "Every fighter can now be hit exactly where they're drawn, from head to toe.",
        "Turn on Hitboxes in Practice or on a fighter's page to see it for yourself.",
        "Meteor effects have a new flash and sound.",
        "Gloop swallows opponents whole. You can see them in there!",
      ],
    },
    {
      id: "human-1224",
      date: "December 24, 2026",
      title: "AI Players Loosen Up",
      lines: [
        "AI players and bots now react at human speed, so you can catch them off guard.",
        "They'll dash around, jump in, and guess wrong sometimes, just like the rest of us.",
        "Every bot level is a bit easier than before. Try one or two levels higher!",
      ],
    },
    {
      id: "counts-1224",
      date: "December 24, 2026",
      title: "Every Match Counts",
      lines: [
        "Finished matches now count, even if the game was updated partway through.",
        "The game updates itself when you search for a match, then keeps searching.",
        "Adjusted the size of Nova's head.",
      ],
    },
    {
      id: "pages-1224",
      date: "December 24, 2026",
      title: "Meet the Fighters",
      lines: [
        "Choose Fighters in the menu to see every move for every hero, with your own controls.",
        "Watch any move in slow motion, or with hitboxes on.",
        "Move List opens the same page from the fighter select screen.",
      ],
    },
    {
      id: "armor-1224",
      date: "December 24, 2026",
      title: "Armor Up!",
      lines: [
        "Some slow, strong moves won't flinch when they're hit. Look for the pale ring!",
        "Added new sounds for hits, shields, grabs, and landings.",
        "Thorn can charge Thunder Wheel on the ground.",
        "Added a stage select screen with a live preview.",
        "Dodging fighters leave ghosts behind and glow while they can't be hit.",
        "The Ranked button now shows your rank.",
      ],
    },
    {
      id: "pad-1223",
      date: "December 23, 2026",
      title: "Put Down the Mouse",
      lines: [
        "Every menu now works with a controller.",
        "Online matches start with a countdown. 3, 2, 1, GO!",
      ],
    },
    {
      id: "bodies-1223",
      date: "December 23, 2026",
      title: "New Looks and Balance Changes",
      lines: [
        "Vesper, Bolt, and Kira have new looks. Vesper and Bolt have new attacks, too.",
        "Special moves have new effects and animations.",
        "Adjusted launch power. In matches between the strongest bots, every fighter now wins 45 to 57% of the time. It was 35 to 69%.",
      ],
      fighters: [
        { ch: "thorn", up: !0, why: "Launches 22% harder. He was winning least often." },
        { ch: "gloop", up: !0, why: "Launches 10% harder." },
        { ch: "drakkar", up: !0, why: "Launches 13% harder." },
        { ch: "crank", up: !0, why: "Launches 7% harder." },
        { ch: "kira", up: !1, why: "Launches 11% weaker. She was winning most often." },
      ],
    },
    {
      id: "online-1223",
      date: "December 23, 2026",
      title: "Your Own AI Player!",
      lines: [
        "Play three matches against AI players, and yours will learn to fight like you. Find it next to the ranked ladder.",
        "Play now takes you straight online. Battle bots under Offline.",
        "Thorn and Nova have new looks.",
      ],
    },
  ],
  Q1 = (e, t = Ps) => !!e && t.length > 0 && t[0].id !== e;
var Fs = (e) => document.getElementById(e),
  tm = "skybreak.rift.pf.news",
  wn = (e, t, n) => {
    let o = document.createElement(e);
    return (t && (o.className = t), n !== void 0 && (o.textContent = n), o);
  },
  F5 = () => {
    try {
      return localStorage.getItem(tm);
    } catch {
      return Ps[0]?.id;
    }
  },
  em = () => {
    try {
      localStorage.setItem(tm, Ps[0].id);
    } catch {}
  };
function nm({ show: e }) {
  let t = F5();
  (Fs("news").classList.toggle("dot", Q1(t)),
    t || em(),
    Fs("newslist").replaceChildren(
      ...Ps.map((n) => {
        let o = wn("article", n.over ? "over13" : "");
        if (
          (n.asked && o.append(wn("span", "askedbadge", "You Asked, We Built It")),
          o.append(wn("small", "", n.date), wn("h3", "", n.title)),
          n.asked && o.append(wn("p", "askedfor", `You asked: ${n.asked}`)),
          n.lines)
        ) {
          let a = wn("ul");
          (a.append(...n.lines.map((r) => wn("li", "", r))), o.append(a));
        }
        if (n.fighters) {
          let a = wn("div", "moves");
          (a.append(
            ...n.fighters.map((r) => {
              let i = wn("div", `moved ${r.up ? "up" : "down"}`),
                s = wn("img"),
                l = wn("div");
              return (
                i.style.setProperty("--c", Ee[r.ch]),
                (s.src = `assets/cast/${r.ch}.jpg`),
                (s.alt = ""),
                l.append(
                  wn("b", "", ce[r.ch].name),
                  wn("span", "way", r.up ? "\u25B2 Stronger" : "\u25BC Weaker"),
                  wn("p", "", r.why),
                ),
                i.append(s, l),
                i
              );
            }),
          ),
            o.append(a));
        }
        return o;
      }),
    ),
    (Fs("news").onclick = () => {
      (em(), Fs("news").classList.remove("dot"), e("newsscreen"));
    }),
    (Fs("newsback").onclick = () => e("title")));
}
var gh = {
  thorn: {
    tag: "Thorn Strikes Twice!",
    trick:
      "Arrows, a throwing blade and bombs: Thorn has a weapon for every distance. Landed arrows stay in the floor and stop incoming shots, so plant a few before you go in.",
    plan: "His hookshot catches ledges from far away. Even a bad launch isn't the end of the world!",
    feel: ["Heavyweight", "Long reach", "Slow windups"],
    moves: {
      bow: [
        "Storm Bow",
        "Fires an arrow. Hold to draw it back for more speed and power. Arrows that land stay in the floor and block shots.",
      ],
      boomer: [
        "Cyclone Blade",
        "Throws a blade that bounces off floors and walls, then flies back through everything. Can be angled up or down.",
      ],
      spin: ["Thunder Wheel", "Spins with sword out, hitting on both sides. Hold to charge."],
      airspin: [
        "Rising Wheel",
        "Spins upward, hitting all the way. Leaves him helpless until he lands.",
      ],
      bomb: [
        "Bottled Storm",
        "Pulls out a bomb with a short fuse. Throw it before it goes off in his hand!",
      ],
      hookair: ["Hookshot", "Fires a hook straight ahead. Catches ledges and reels him in."],
      callrain: [
        "Call the Rain",
        "Calls down three bolts of lightning. Each one strikes where the nearest opponent stood a moment ago.",
      ],
      jab: ["Triple Stab", "Stabs up to three times. Keep pressing to continue."],
      dashattack: ["Running Slash", "Slashes on the run. Reaches opponents who back away."],
      ftilt: ["Overhead Slash", "Swings the sword down from overhead. Slow, but launches hard."],
      utilt: ["Arc Slash", "Swings in an arc overhead. Knocks opponents up for another hit."],
      dtilt: [
        "Low Sweep",
        "Sweeps along the floor. Up close, it has a meteor effect on airborne opponents.",
      ],
      fsmash: [
        "Double Cleave",
        "Swings the sword with both hands. Press again for a second, stronger swing.",
      ],
      usmash: ["Rising Trio", "Slashes upward three times. The last one launches."],
      dsmash: ["Twin Sweep", "Sweeps in front, then behind."],
      nair: ["Flying Kick", "Holds out a kick. Comes out fast and stays out."],
      fair: ["Double Spin", "Spins forward twice. The first swing hits harder."],
      bair: ["Double Kick", "Kicks behind twice in a row."],
      uair: ["Skyward Stab", "Points the sword straight up and keeps it there."],
      dair: [
        "Plunge",
        "Drops sword first with all his weight. Hits very hard, but leaves him open if it misses.",
      ],
      grab: [
        "Hook Grab",
        "Grabs with the hookshot. Reaches farther than any other grab, but a miss leaves him open.",
      ],
      fthrow: ["Boot Out", "Kicks the opponent forward."],
      bthrow: ["Boot Back", "Kicks the opponent backward. Handy with the edge behind him."],
      uthrow: ["Lift and Slash", "Tosses the opponent up into a slash."],
      dthrow: ["Elbow Drop", "Drops an elbow on the opponent. Launches them close by."],
    },
  },
  bolt: {
    tag: "Bolt Breaks Loose!",
    trick:
      "Bolt's arm gun keeps firing for as long as you hold it. Let go before it overheats, or he'll have to stand there and cool off.",
    plan: "Shoot his own saw with the arm gun, and it takes off across the stage. Opponents who jumped it once won't expect it twice!",
    feel: ["Heavyweight", "Fights from range", "Can overheat"],
    moves: {
      spool: [
        "Arm Gun",
        "Fires a stream of shots for as long as you hold it. Tilt to aim. Overheats if used too long.",
      ],
      saw: [
        "Loose Saw",
        "Launches a saw that rolls along the floor. Shoot it with the arm gun to send it flying.",
      ],
      blastoff: ["Blast Off", "Rises on three blasts from the arm gun."],
      meltdown: ["Meltdown", "Lets his reactor blow. Won't flinch while it builds."],
      fullburn: [
        "Full Burn",
        "Plants his feet and fires one wide beam straight ahead. Jump over it, or get behind him.",
      ],
      jab: ["Claw Combo", "Claws twice, then swings the barrel. Keep pressing to continue."],
      dashattack: ["Battering Run", "Charges in with the gun arm in front."],
      ftilt: ["Barrel Swing", "Swings the barrel forward. Keeps opponents at arm's length."],
      utilt: ["Barrel Lift", "Swings the barrel upward. Quick enough to stop a jump-in."],
      dtilt: ["Low Claw", "Claws along the floor."],
      fsmash: ["Cleaver", "Chops with a cleaver as long as he is. A strong finisher."],
      usmash: ["Flak Shot", "Fires a burst straight up."],
      dsmash: ["Barrel Sweep", "Sweeps the barrel in front, then behind."],
      nair: ["Gyro Spin", "Spins in midair, hitting on both sides."],
      fair: ["Overhead Claw", "Brings the claw down from overhead. Slow, but strong."],
      bair: ["Back Barrel", "Rams the barrel backward. Strong enough to KO near the edge."],
      uair: ["Upshot", "Fires a blast straight up."],
      dair: ["Downblast", "Fires a blast straight down. Has a meteor effect."],
      grab: ["Claw Grab", "Grabs with the claw. Quick, but short."],
      fthrow: ["Point Blank", "Holds the opponent up and fires."],
      bthrow: ["Heave", "Hurls the opponent over his shoulder. His strongest throw."],
      uthrow: ["Lift and Fire", "Lifts the opponent and fires upward."],
      dthrow: ["Floor Press", "Presses the opponent into the floor."],
    },
  },
  vesper: {
    tag: "Vesper Cracks Down!",
    trick:
      "The tip of Vesper's whip hits much harder than the rest of it. Keep opponents right at the end of the chain!",
    plan: "Swing the chain through her own flame, and it catches fire for extra damage. Just don't let anyone get close, because that's where she struggles.",
    feel: ["Floaty", "Very long reach", "Weak up close"],
    moves: {
      bomb: [
        "Alchemy Flask",
        "Throws a flask that leaves a flame on the floor. Swing the whip through the flame to set it alight.",
      ],
      hook: ["Hook Pull", "Hooks an opponent and reels her toward them. Also catches ledges."],
      batrise: ["Bat Rise", "Turns into bats and flies upward. Can't be hit at the start."],
      thirst: [
        "Bloodthirst",
        "Bites and heals her. Whip hits and bites fill her hunger. When her eyes glow, her next special is stronger.",
      ],
      dive: ["Claw Dive", "Dives at an angle, claw first."],
      losthour: [
        "The Lost Hour",
        "Turns day into night, vanishes into bats, and comes back beside each opponent nearby for one bite.",
      ],
      jab: ["Claw Crack", "Claws twice, then cracks the whip. Keep pressing to continue."],
      dashattack: ["Sliding Slash", "Slides in low with the blade out."],
      ftilt: ["Whip Crack", "Cracks the whip straight ahead. Strongest at the tip."],
      utilt: ["Whip Flick", "Swings the whip up from in front of her and over her head."],
      dtilt: ["Floor Lash", "Lashes along the floor."],
      fsmash: [
        "Full Crack",
        "Winds up and cracks the whip at full length. A strong finisher at the tip.",
      ],
      usmash: ["Chain Whirl", "Whirls the chain overhead. Hits up to three times."],
      dsmash: ["Double Lash", "Lashes in front, then behind."],
      nair: ["Whip Circle", "Swings the whip all the way around her."],
      fair: ["Forward Crack", "Cracks the whip forward in midair. Strongest at the tip."],
      bair: ["Backhand Crack", "Cracks the whip behind her. Her strongest air attack."],
      uair: ["Moon Arc", "Swings the whip in an arc above her."],
      dair: ["Blade Drop", "Drives the blade downward. The tip has a meteor effect."],
      grab: ["Dark Hand", "Grabs with her cursed hand."],
      fthrow: ["Whip Toss", "Throws the opponent forward, right to where the whip hurts."],
      bthrow: ["Spin Toss", "Spins and throws the opponent backward. Her strongest throw."],
      uthrow: ["Up Toss", "Throws the opponent upward."],
      dthrow: ["Slam", "Slams the opponent into the floor."],
    },
  },
  kira: {
    tag: "Kira Gets the Point!",
    trick:
      "Throw Kira's dagger, then press the special-move button again to appear right where it is. It works even when the dagger is stuck in the floor!",
    plan: "The smoke she leaves behind takes one hit for her. Blink away as the opponent swings, and they'll be left punching a cloud.",
    feel: ["Fastest runner", "Lightweight", "Short reach"],
    moves: {
      dagger: [
        "Blink Dagger",
        "Throws a dagger. Press again to appear where it is. Hold to appear behind whoever wears her fox mark.",
      ],
      smoke: ["Smoke Step", "Dashes forward in a puff of smoke. Can't be hit partway through."],
      leap: ["Rooftop Leap", "Leaps high into the air. Can be steered."],
      counter: ["Fox Counter", "Braces for an attack. If hit, vanishes and strikes from behind."],
      everylantern: [
        "Every Lantern",
        "Throws a fan of daggers, then blinks to each opponent they hit and cuts once.",
      ],
      jab: ["Quick Claws", "Claws twice, then stabs. The fastest jab in the game."],
      dashattack: ["Sliding Kick", "Slides in feet first."],
      ftilt: ["Snap Kick", "Kicks straight ahead."],
      utilt: ["Tail Flick", "Flicks her tail overhead. Also hits opponents behind her."],
      dtilt: ["Low Sweep", "Sweeps at the ankles. Very quick."],
      fsmash: ["Dagger Thrust", "Lunges with the dagger. A strong finisher."],
      usmash: ["Flip Kick", "Kicks upward in a backflip."],
      dsmash: ["Pinwheel", "Spins low, kicking on both sides."],
      nair: ["Flying Kick", "Holds out a kick. Strongest at the start."],
      fair: ["Claw Flurry", "Claws three times in midair."],
      bair: ["Backflip Kick", "Kicks behind her in a backflip. Her strongest air attack."],
      uair: ["Tail Flip", "Flips and strikes upward with her tail."],
      dair: ["Dagger Dive", "Stabs straight down. The point has a meteor effect."],
      grab: ["Snatch", "Grabs an opponent. Fast, but very short."],
      fthrow: ["Kick Off", "Kicks the opponent forward."],
      bthrow: ["Somersault", "Rolls back and tosses the opponent behind her. Her strongest throw."],
      uthrow: ["Toss and Slash", "Tosses the opponent up with a cut on the way."],
      dthrow: ["Slam", "Slams the opponent down. They bounce up for more."],
    },
  },
  drakkar: {
    tag: "Drakkar Turns Up the Heat!",
    trick:
      "Drakkar won't flinch from weak hits during his big swings. If a pale ring appears, his armor held!",
    plan: "The floor stays hot after his eruption and burns anyone else who stands there. He's slow, so make opponents come to him.",
    feel: ["Super heavyweight", "Hits hardest", "Slow swings"],
    moves: {
      breath: [
        "Flame Breath",
        "Breathes fire. Interrupts opponents up close. Hold to keep it going, and tilt to aim. Needs time to recover after a long one.",
      ],
      rush: ["Dragon Rush", "Lunges forward, grabs, and slams. Won't flinch from weak hits."],
      wings: [
        "Molten Wings",
        "Rises on wings of fire. The start hits hardest. Doesn't travel far sideways.",
      ],
      plant: [
        "Eruption",
        "Plants his axe for a huge blast. Hold to charge, then shield to save it. Most hits can't stop it. Heats the floor.",
      ],
      axedrop: ["Axe Drop", "Drops straight down, axe first."],
      lastfire: [
        "The Last Fire",
        "Calls a dragon made of fire that sweeps low across the stage. The high platforms are safe.",
      ],
      jab: ["Gauntlet Punch", "Throws one heavy punch."],
      dashattack: ["Shoulder Charge", "Slams in shoulder first."],
      ftilt: ["Axe Swing", "Swings the axe forward. Won't flinch from weak hits."],
      utilt: ["Rising Cut", "Swings the axe upward. Won't flinch from weak hits."],
      dtilt: ["Claw Sweep", "Rakes a claw along the floor. Quick, for him."],
      fsmash: [
        "Mountain Splitter",
        "Brings the axe down with everything he has. The strongest single swing in the game.",
      ],
      usmash: ["Sky Cleaver", "Swings the axe up and over. Hits above and in front."],
      dsmash: ["Axe Quake", "Slams the axe down, shaking the floor on both sides."],
      nair: ["Axe Wheel", "Spins once with the axe out."],
      fair: ["Axe Chop", "Chops downward. The end of the blade has a meteor effect."],
      bair: ["Back Elbow", "Throws an elbow behind him. His fastest air attack."],
      uair: ["Axe Arc", "Swings the axe in a wide arc overhead."],
      dair: ["Stomp", "Stomps down with his full weight. Has a meteor effect."],
      grab: ["Gauntlet Grab", "Grabs with an armored hand."],
      fthrow: ["Shove", "Shoves the opponent forward."],
      bthrow: ["Turn and Slam", "Turns around and slams the opponent. His strongest throw."],
      uthrow: ["Flame Toss", "Tosses the opponent up into a burst of fire."],
      dthrow: ["Floor Slam", "Slams the opponent flat."],
    },
  },
  nova: {
    tag: "Nova Pulls You In!",
    trick:
      "Nova's gravity well drags opponents toward it. Place one where they want to stand, then hover nearby and wait.",
    plan: "Hold the jump button after a midair jump to hover, and attack from there. Arrows and junk on the floor? Her well will throw those too!",
    feel: ["Heavy but floaty", "Controls space", "Can hover"],
    moves: {
      well: [
        "Gravity Well",
        "Launches a slow sphere that pulls opponents in. Hold B to grow it, then shield to save it. Flings arrows and junk.",
      ],
      pullpunch: ["Pull Punch", "Pulls an opponent in from a distance, then punches."],
      rocket: ["Rocket Boots", "Rockets straight up. The flames hit on the way."],
      lowgrav: [
        "Half Gravity",
        "Cuts her weight in half for a moment. Jumps higher and falls slower.",
      ],
      hover: ["Hover", "Floats in place. Can attack while floating."],
      darkstar: [
        "Dark Star",
        "Opens a black star above the stage that pulls everyone up, then bursts. Run for the edge to get away.",
      ],
      jab: ["One-Two", "Punches twice."],
      dashattack: ["Boot Slide", "Slides in boots first."],
      ftilt: ["Straight Punch", "Punches straight ahead."],
      utilt: ["Flame Kick", "Kicks upward with a burst from her boots."],
      dtilt: ["Low Punch", "Punches low. Her quickest attack."],
      fsmash: [
        "Gravity Punch",
        "Throws a punch with the weight of a world behind it. A strong finisher.",
      ],
      usmash: ["Boot Burner", "Fires her boots straight up. Can hit twice."],
      dsmash: ["Boot Blast", "Fires both boots, hitting on both sides."],
      nair: ["Orbit Punch", "Spins with a fist out. Her fastest air attack."],
      fair: ["Punch Flurry", "Punches three times in midair."],
      bair: [
        "Rocket Kick",
        "Kicks behind her with a burst from her boots. Land her foot right at the start for a much stronger hit.",
      ],
      uair: ["Boot Flare", "Fires a flame straight up."],
      dair: ["Meteor Punch", "Punches straight down. Has a meteor effect, as advertised."],
      grab: ["Grab", "Grabs an opponent. Easier when the well has already brought them over."],
      fthrow: ["Gravity Shove", "Shoves the opponent forward."],
      bthrow: ["Slingshot", "Swings the opponent around and lets go. Her strongest throw."],
      uthrow: ["Lift and Blast", "Lifts the opponent into a burst from her boots."],
      dthrow: ["Slam", "Slams the opponent into the floor."],
    },
  },
  crank: {
    tag: "Crank Has a Ball!",
    trick:
      "Crank fills the floor with traps and junk. When opponents jump over it all, the wrecking ball is waiting.",
    plan: "The ball sends his own junk flying, too. One man's trash is another man's projectile!",
    feel: ["Heaviest of all", "Long reach", "Sets traps"],
    moves: {
      junk: [
        "Junk Toss",
        "Throws junk that stays on the floor and trips opponents. Knock it away with the ball to use it again.",
      ],
      ball: ["Wrecking Ball", "Swings the ball in a wide arc. Won't flinch from weak hits."],
      ballspin: ["Ball Spin", "Spins the ball overhead for as long as it's held, then drops it."],
      chimney: ["Chimney Launch", "Launches the whole mech upward. Barely steers."],
      trap: [
        "Claw Trap",
        "Sets a trap that snaps shut on opponents. Use again beside it to pick it up.",
      ],
      bolton: [
        "Scrap Armor",
        "Bolts his own junk to his chest. The car door takes one hit for him, then flies off.",
      ],
      clawdrop: ["Claw Drop", "Drops straight down, claw first."],
      bringdown: [
        "Bring It Down",
        "Whistles for a pile of junk that drops on the middle of the stage. Shadows show where.",
      ],
      jab: ["Claw Snap", "Snaps the claw twice."],
      dashattack: ["Stomp March", "Marches right over the opponent."],
      ftilt: ["Ball Poke", "Pokes with the ball. Won't flinch from weak hits."],
      utilt: ["Traffic Light", "Headbutts upward with the traffic light. Quick, for a mech."],
      dtilt: ["Low Claw", "Sweeps the claw along the floor."],
      fsmash: [
        "Demolition",
        "Swings the ball with the whole mech behind it. Armor covers the windup.",
      ],
      usmash: ["Steam Vent", "Vents steam from both chimneys. Hits several times."],
      dsmash: ["Arm Slam", "Slams both arms down, one on each side."],
      nair: ["Ball Whirl", "Swings the ball once around the mech."],
      fair: ["Claw Swipe", "Swipes forward with the claw. Strong, but short."],
      bair: ["Back Swing", "Swings the ball behind him. His strongest air attack."],
      uair: ["Steam Jet", "Shoots steam straight up."],
      dair: ["Two-Ton Stomp", "Stomps with both feet. Has a meteor effect."],
      grab: ["Claw Grab", "Grabs with the claw. The trap makes it easier."],
      fthrow: ["Claw Fling", "Flings the opponent forward, over the junk."],
      bthrow: ["Ball Knock", "Knocks the opponent backward with the ball. His strongest throw."],
      uthrow: ["Steam Toss", "Blasts the opponent upward with steam."],
      dthrow: ["Trample", "Drops the opponent and steps on them."],
    },
  },
  gloop: {
    tag: "Gloop Eats It Up!",
    trick:
      "Gloop swallows shots, bombs and anything on the floor, and spits it back. Swallow an opponent and eat them, and Gloop learns their B move!",
    plan: "With three midair jumps, Gloop can chase far off the stage and still make it home. It's the lightest fighter, though, so don't get hit out there.",
    feel: ["Featherweight", "Three midair jumps", "Eats anything"],
    moves: {
      swallow: [
        "Swallow",
        "Hold to pull in opponents, shots, bombs, traps, or anything on the floor. Then press A to spit or B to eat.",
      ],
      copy: [
        "Learned Move",
        "Uses the B move of the opponent Gloop ate. Tap B after the meal. Gloop forgets it when it loses a stock.",
      ],
      spit: [
        "Spit Back",
        "Spits out whatever is in its belly. Shots hit harder than the first time, and a bomb is still a bomb.",
      ],
      slimeroll: [
        "Slime Roll",
        "Rolls forward and bounces off edges. Leaves a trail that makes everyone else slip.",
      ],
      bounce: ["Bounce", "Squashes down, then springs high into the air."],
      puddle: [
        "Puddle",
        "Melts into a puddle that many attacks miss. Let go to pop back up with a small hit.",
      ],
      biggulp: [
        "Big Gulp",
        "Grows to three times its size for five seconds and swallows anyone it touches, again and again.",
      ],
      jab: ["Tongue Slap", "Slaps twice with its tongue."],
      dashattack: ["Tumble", "Tumbles into the opponent."],
      ftilt: ["Stretch Punch", "Stretches out a punch. Reaches farther than it looks."],
      utilt: ["Body Bounce", "Bumps the opponent upward."],
      dtilt: ["Floor Splash", "Splashes along the floor."],
      fsmash: ["Big Slap", "Grows an arm and slams it down. A strong finisher."],
      usmash: ["Stretch Up", "Stretches skyward. Its upper half can't be hit while stretching."],
      dsmash: ["Splash", "Splashes on both sides at once."],
      nair: ["Wobble", "Wobbles in midair. Weak, but lasts a long time."],
      fair: ["Tongue Whip", "Whips its tongue forward."],
      bair: ["Body Bump", "Bumps the opponent behind it. Its strongest air attack."],
      uair: ["Tongue Flick", "Flicks its tongue upward."],
      dair: ["Belly Flop", "Flattens out and drops. Has a meteor effect."],
      grab: ["Goo Grab", "Grabs an opponent. Sticky, but short."],
      fthrow: ["Spit Out", "Spits the opponent forward."],
      bthrow: ["Spit Behind", "Spits the opponent backward. Its strongest throw."],
      uthrow: ["Trampoline", "Bounces the opponent into the air."],
      dthrow: ["Sit", "Sits on the opponent. That's the whole move."],
    },
  },
};
var yh = {
  thorn: {
    bow: { x: 46, y: 0 },
    boomer: { x: 38, y: 0 },
    spin: { x: 16, y: 0 },
    airspin: { x: 16, y: 36, wait: 14 },
    bomb: { x: 40, y: 0 },
    hookair: { x: 42, y: 0, wait: 26 },
    callrain: { x: 26, y: 0 },
    jab: { x: 12, y: 0 },
    dashattack: { x: 30, y: 0 },
    ftilt: { x: 8, y: 0 },
    utilt: { x: 12, y: 0 },
    dtilt: { x: 16, y: 0 },
    fsmash: { x: 12, y: 0 },
    usmash: { x: 8, y: 0 },
    dsmash: { x: 8, y: 0 },
    nair: { x: 14, y: 0, wait: 26 },
    fair: { x: 16, y: 0, wait: 14 },
    bair: { x: 8, y: 0, wait: 14 },
    uair: { x: 8, y: 28, wait: 50 },
    dair: { x: 12, y: 0, wait: 14 },
    grab: { x: 40, y: 0 },
    fthrow: { x: 22, y: 0 },
    bthrow: { x: 22, y: 0 },
    uthrow: { x: 22, y: 0 },
    dthrow: { x: 22, y: 0 },
  },
  bolt: {
    spool: { x: 46, y: 0 },
    saw: { x: 44, y: 0 },
    blastoff: { x: 8, y: 0 },
    meltdown: { x: 12, y: 0 },
    fullburn: { x: 26, y: 0 },
    jab: { x: 12, y: 0 },
    dashattack: { x: 32, y: 0 },
    ftilt: { x: 16, y: 0 },
    utilt: { x: 10, y: 0 },
    dtilt: { x: 12, y: 0 },
    fsmash: { x: 28, y: 0 },
    usmash: { x: 8, y: 0 },
    dsmash: { x: 6, y: 0 },
    nair: { x: 14, y: 0, wait: 26 },
    fair: { x: 12, y: 0, wait: 20 },
    bair: { x: 22, y: 0, wait: 20 },
    uair: { x: 8, y: 28, wait: 50 },
    dair: { x: 6, y: 0, wait: 14 },
    grab: { x: 40, y: 0 },
    fthrow: { x: 10, y: 0 },
    bthrow: { x: 10, y: 0 },
    uthrow: { x: 10, y: 0 },
    dthrow: { x: 10, y: 0 },
  },
  vesper: {
    bomb: { x: 40, y: 0 },
    hook: { x: 24, y: 0 },
    batrise: { x: 40, y: 0 },
    thirst: { x: 10, y: 0 },
    dive: { x: 36, y: 0, wait: 20 },
    losthour: { x: 26, y: 0 },
    jab: { x: 10, y: 0 },
    dashattack: { x: 32, y: 0 },
    ftilt: { x: 34, y: 0 },
    utilt: { x: 26, y: 0 },
    dtilt: { x: 28, y: 0 },
    fsmash: { x: 36, y: 0 },
    usmash: { x: 6, y: 0 },
    dsmash: { x: 18, y: 0 },
    nair: { x: 10, y: 0, wait: 29 },
    fair: { x: 24, y: 0, wait: 38 },
    bair: { x: 26, y: 0, wait: 44 },
    uair: { x: 8, y: 52, wait: 14 },
    dair: { x: 6, y: 0, wait: 29 },
    grab: { x: 40, y: 0 },
    fthrow: { x: 10, y: 0 },
    bthrow: { x: 10, y: 0 },
    uthrow: { x: 10, y: 0 },
    dthrow: { x: 10, y: 0 },
  },
  kira: {
    dagger: { x: 40, y: 0 },
    smoke: { x: 10, y: 0 },
    leap: { x: 8, y: 0 },
    counter: { x: 11, y: 0 },
    everylantern: { x: 26, y: 0 },
    jab: { x: 10, y: 0 },
    dashattack: { x: 36, y: 0 },
    ftilt: { x: 12, y: 0 },
    utilt: { x: 6, y: 0 },
    dtilt: { x: 10, y: 0 },
    fsmash: { x: 22, y: 0 },
    usmash: { x: 8, y: 0 },
    dsmash: { x: 12, y: 0 },
    nair: { x: 12, y: 0, wait: 20 },
    fair: { x: 4, y: 0, wait: 14 },
    bair: { x: 8, y: 0, wait: 20 },
    uair: { x: 4, y: 28, wait: 50 },
    dair: { x: 8, y: 0, wait: 14 },
    grab: { x: 40, y: 0 },
    fthrow: { x: 10, y: 0 },
    bthrow: { x: 10, y: 0 },
    uthrow: { x: 10, y: 0 },
    dthrow: { x: 10, y: 0 },
  },
  drakkar: {
    breath: { x: 24, y: 0 },
    rush: { x: 26, y: 0 },
    wings: { x: 6, y: 0 },
    plant: { x: 6, y: 0 },
    axedrop: { x: 4, y: 0, wait: 35 },
    lastfire: { x: 26, y: 0 },
    jab: { x: 16, y: 0 },
    dashattack: { x: 34, y: 0 },
    ftilt: { x: 20, y: 0 },
    utilt: { x: 12, y: 0 },
    dtilt: { x: 10, y: 0 },
    fsmash: { x: 30, y: 0 },
    usmash: { x: 14, y: 0 },
    dsmash: { x: 8, y: 0 },
    nair: { x: 6, y: 0, wait: 29 },
    fair: { x: 28, y: 0, wait: 20 },
    bair: { x: 14, y: 0, wait: 26 },
    uair: { x: 8, y: 52, wait: 14 },
    dair: { x: 4, y: 0, wait: 20 },
    grab: { x: 40, y: 0 },
    fthrow: { x: 10, y: 0 },
    bthrow: { x: 10, y: 0 },
    uthrow: { x: 10, y: 0 },
    dthrow: { x: 10, y: 0 },
  },
  nova: {
    well: { x: 26, y: 0 },
    pullpunch: { x: 24, y: 0 },
    rocket: { x: 4, y: 0 },
    lowgrav: { x: 40, y: 0 },
    hover: { x: 40, y: 0 },
    darkstar: { x: 26, y: 0 },
    jab: { x: 12, y: 0 },
    dashattack: { x: 32, y: 0 },
    ftilt: { x: 14, y: 0 },
    utilt: { x: 8, y: 0 },
    dtilt: { x: 10, y: 0 },
    fsmash: { x: 14, y: 0 },
    usmash: { x: 6, y: 0 },
    dsmash: { x: 8, y: 0 },
    nair: { x: 12, y: 0, wait: 38 },
    fair: { x: 4, y: 0, wait: 38 },
    bair: { x: 16, y: 0, wait: 35 },
    uair: { x: 6, y: 44, wait: 14 },
    dair: { x: 12, y: 0, wait: 29 },
    grab: { x: 40, y: 0 },
    fthrow: { x: 10, y: 0 },
    bthrow: { x: 10, y: 0 },
    uthrow: { x: 10, y: 0 },
    dthrow: { x: 10, y: 0 },
  },
  crank: {
    junk: { x: 30, y: 0 },
    ball: { x: 22, y: 0 },
    ballspin: { x: 16, y: 0 },
    chimney: { x: 8, y: 0 },
    trap: { x: 34, y: 0 },
    bolton: { x: 44, y: 0 },
    clawdrop: { x: 10, y: 0, wait: 32 },
    bringdown: { x: 26, y: 0 },
    jab: { x: 12, y: 0 },
    dashattack: { x: 30, y: 0 },
    ftilt: { x: 18, y: 0 },
    utilt: { x: 6, y: 20 },
    dtilt: { x: 14, y: 0 },
    fsmash: { x: 22, y: 0 },
    usmash: { x: 8, y: 0 },
    dsmash: { x: 12, y: 0 },
    nair: { x: 12, y: 0, wait: 29 },
    fair: { x: 8, y: 0, wait: 26 },
    bair: { x: 16, y: 0, wait: 26 },
    uair: { x: 6, y: 28, wait: 44 },
    dair: { x: 6, y: 0, wait: 20 },
    grab: { x: 40, y: 0 },
    fthrow: { x: 12, y: 0 },
    bthrow: { x: 12, y: 0 },
    uthrow: { x: 12, y: 0 },
    dthrow: { x: 12, y: 0 },
  },
  gloop: {
    swallow: { x: 26, y: 0 },
    copy: { x: 40, y: 0 },
    spit: { x: 30, y: 0 },
    slimeroll: { x: 24, y: 0 },
    bounce: { x: 6, y: 0 },
    puddle: { x: 14, y: 0 },
    biggulp: { x: 18, y: 0 },
    jab: { x: 10, y: 0 },
    dashattack: { x: 28, y: 0 },
    ftilt: { x: 12, y: 0 },
    utilt: { x: 8, y: 0 },
    dtilt: { x: 10, y: 0 },
    fsmash: { x: 20, y: 0 },
    usmash: { x: 8, y: 0 },
    dsmash: { x: 8, y: 0 },
    nair: { x: 6, y: 0, wait: 44 },
    fair: { x: 18, y: 0, wait: 44 },
    bair: { x: 14, y: 0, wait: 38 },
    uair: { x: 8, y: 52, wait: 14 },
    dair: { x: 8, y: 0, wait: 32 },
    grab: { x: 40, y: 0 },
    fthrow: { x: 10, y: 0 },
    bthrow: { x: 10, y: 0 },
    uthrow: { x: 10, y: 0 },
    dthrow: { x: 10, y: 0 },
  },
};
var { A: On, B: je, X: Gs, Z: kh, L: z7 } = ve,
  wh = { x: 0, y: 0, cx: 0, cy: 0, b: 0 },
  W5 = 0,
  Ut =
    (...e) =>
    (t) => {
      let n = e.find(([o, a]) => t >= o && t <= a);
      return n ? { ...wh, ...n[2] } : wh;
    },
  st = (e) => Ut([4, 4, e]),
  Ws =
    (e) =>
    (t, n = 14) =>
      Ut([2, 3, { b: Gs }], [n, n, e])(t),
  am =
    (e) =>
    (t, n = 22) =>
      Ut([2, 12, { b: Gs }], [n, n, e])(t),
  Rl = (e) => Ut([4, 4, { b: kh }], [38, 39, e]),
  G5 = {
    jab: {
      group: "ground",
      how: ["A"],
      run: Ut([4, 4, { b: On }], [13, 13, { b: On }], [22, 22, { b: On }], [31, 31, { b: On }]),
      st: ["jab1"],
    },
    dashattack: {
      group: "ground",
      how: ["run", "A"],
      run: Ut([4, 11, { x: 1 }], [12, 12, { x: 1, b: On }]),
      st: ["dashattack"],
      run0: !0,
    },
    ftilt: { group: "ground", how: ["tilt\u2192", "A"], run: st({ x: 0.5, b: On }), st: ["ftilt"] },
    utilt: { group: "ground", how: ["tilt\u2191", "A"], run: st({ y: 0.5, b: On }), st: ["utilt"] },
    dtilt: {
      group: "ground",
      how: ["tilt\u2193", "A"],
      run: st({ y: -0.5, b: On }),
      st: ["dtilt"],
    },
    fsmash: { group: "ground", how: ["C\u2192"], run: st({ cx: 1 }), st: ["fsmash"] },
    usmash: { group: "ground", how: ["C\u2191"], run: st({ cy: 1 }), st: ["usmash"] },
    dsmash: { group: "ground", how: ["C\u2193"], run: st({ cy: -1 }), st: ["dsmash"] },
    nair: { group: "air", how: ["air", "A"], run: Ws({ b: On }), st: ["nair"] },
    fair: { group: "air", how: ["air", "C\u2192"], run: Ws({ cx: 1 }), st: ["fair"] },
    bair: { group: "air", how: ["air", "C\u2190"], run: Ws({ cx: 1 }), st: ["bair"], turned: !0 },
    uair: { group: "air", how: ["air", "C\u2191"], run: am({ cy: 1 }), st: ["uair"], high: !0 },
    dair: { group: "air", how: ["air", "C\u2193"], run: Ws({ cy: -1 }), st: ["dair"] },
    grab: { group: "throws", how: ["Z"], run: st({ b: kh }), st: ["grab"], still: !0 },
    fthrow: { group: "throws", how: ["Z", "\u2192"], run: Rl({ x: 1 }), st: ["fthrow"] },
    bthrow: { group: "throws", how: ["Z", "\u2190"], run: Rl({ x: -1 }), st: ["bthrow"] },
    uthrow: { group: "throws", how: ["Z", "\u2191"], run: Rl({ y: 1 }), st: ["uthrow"] },
    dthrow: { group: "throws", how: ["Z", "\u2193"], run: Rl({ y: -1 }), st: ["dthrow"] },
  },
  Pe = (e, t, n, o = {}) => ({ group: "special", how: e, run: t, st: [].concat(n), ...o }),
  ja = (e, t, n) => Ut([e, t, n]),
  Nl = (e) => am(e),
  rm = {
    thorn: {
      bow: Pe(["hold B"], ja(4, 44, { b: je }), "bow", { far: 60 }),
      boomer: Pe(["\u2192", "B"], st({ x: 1, b: je }), "boomer", { far: 40 }),
      spin: Pe(["\u2191", "B"], Ut([4, 34, { y: 1, b: je }]), "spin"),
      airspin: Pe(["air", "\u2191", "B"], Nl({ y: 1, b: je }), "airspin", { high: !0 }),
      bomb: Pe(
        ["\u2193", "B"],
        Ut([4, 4, { y: -1, b: je }], [50, 50, { x: 1, b: On }]),
        "bombpull",
        { far: 40 },
      ),
      hookair: Pe(["air", "Z"], Ws({ b: kh }), "hookair"),
    },
    bolt: {
      spool: Pe(["hold B"], ja(4, 70, { b: je }), "spool", { far: 50 }),
      saw: Pe(["\u2192", "B"], st({ x: 1, b: je }), "saw", { far: 44 }),
      blastoff: Pe(["\u2191", "B"], st({ y: 1, b: je }), "blastoff"),
      meltdown: Pe(["\u2193", "B"], st({ y: -1, b: je }), "meltdown"),
    },
    vesper: {
      bomb: Pe(["B"], st({ b: je }), "bomb", { far: 40 }),
      hook: Pe(["\u2192", "B"], st({ x: 1, b: je }), "hook", { far: 24 }),
      batrise: Pe(["\u2191", "B"], st({ y: 1, b: je }), "batrise", { still: !0 }),
      thirst: Pe(["\u2193", "B"], st({ y: -1, b: je }), "thirst", { hurt: 40 }),
      dive: Pe(["air", "\u2193", "B"], Nl({ y: -1, b: je }), "dive"),
    },
    kira: {
      dagger: Pe(["B", "B"], Ut([4, 4, { b: je }], [20, 20, { b: je }]), "daggerthrow", {
        far: 40,
      }),
      smoke: Pe(["\u2192", "B"], st({ x: 1, b: je }), "smoke", { still: !0, far: 10 }),
      leap: Pe(["\u2191", "B"], st({ y: 1, b: je }), "leap"),
      counter: Pe(["\u2193", "B"], st({ y: -1, b: je }), "counter", {
        foe: Ut([6, 6, { b: On }]),
        foeAt: 11,
      }),
    },
    drakkar: {
      breath: Pe(["hold B"], ja(4, 60, { b: je }), "breath", { far: 24 }),
      rush: Pe(["\u2192", "B"], st({ x: 1, b: je }), "rush"),
      wings: Pe(["\u2191", "B"], st({ y: 1, b: je }), "wings"),
      plant: Pe(["\u2193", "B"], Ut([4, 40, { y: -1, b: je }]), "plant"),
      axedrop: Pe(["air", "\u2193", "B"], Nl({ y: -1, b: je }), "axedrop"),
    },
    nova: {
      well: Pe(["hold B"], ja(4, 44, { b: je }), "wellhold", { far: 30 }),
      pullpunch: Pe(["\u2192", "B"], st({ x: 1, b: je }), "pullpunch", { far: 24 }),
      rocket: Pe(["\u2191", "B"], st({ y: 1, b: je }), "rocket"),
      lowgrav: Pe(
        ["\u2193", "B"],
        Ut([4, 4, { y: -1, b: je }], [24, 34, { b: Gs, x: 0.6 }]),
        "lowgrav",
        { still: !0 },
      ),
      hover: Pe(
        ["air", "hold \u2193 + jump"],
        Ut([2, 12, { b: Gs }], [20, 64, { b: Gs, y: -1, x: 0 }]),
        "hover",
        { still: !0 },
      ),
    },
    crank: {
      junk: Pe(["B"], st({ b: je }), "junktoss", { far: 30 }),
      ball: Pe(["\u2192", "B"], st({ x: 1, b: je }), "ballswing"),
      ballspin: Pe(["\u2192", "hold B"], ja(4, 70, { x: 1, b: je }), "ballspin", { loops: !0 }),
      chimney: Pe(["\u2191", "B"], st({ y: 1, b: je }), "chimney"),
      trap: Pe(["\u2193", "B"], st({ y: -1, b: je }), "trapset", {
        foe: Ut([40, 70, { x: -0.6 }]),
        foeAt: 34,
      }),
      bolton: Pe(
        ["junk", "\u2193", "B"],
        Ut(
          [4, 4, { b: je }],
          [38, 52, { x: 1 }],
          [56, 56, { y: -1, b: je }],
          [108, 128, { x: -1 }],
          [132, 132, { y: -1, b: je }],
        ),
        "bolton",
        { still: !0, foe: Ut([60, 84, { x: -0.6 }], [88, 88, { b: On }]), foeAt: 44 },
      ),
      clawdrop: Pe(["air", "\u2193", "B"], Nl({ y: -1, b: je }), "clawdrop"),
    },
    gloop: {
      swallow: Pe(
        ["hold B", "A"],
        Ut([4, 40, { b: je }], [70, 110, { x: 1 }], [111, 112, { b: On }]),
        ["swallow", "inhale"],
        { still: !0, foeAt: 26 },
      ),
      copy: Pe(["tap B"], st({ b: je }), "copy", { far: 40, learned: "thorn" }),
      spit: Pe(["B", "B"], Ut([4, 4, { b: je }], [60, 60, { b: je }]), "spit", {
        far: 30,
        belly: { type: "arrow", dmg: 8 },
        run1: st({ b: je }),
      }),
      slimeroll: Pe(["\u2192", "hold B"], ja(4, 40, { x: 1, b: je }), "slimeroll", { far: 24 }),
      bounce: Pe(["\u2191", "B"], st({ y: 1, b: je }), "bounce"),
      puddle: Pe(["hold \u2193", "B"], ja(4, 44, { y: -1, b: je }), "puddle", {
        foe: Ut([12, 12, { x: -1, b: je }]),
        foeAt: 14,
      }),
    },
  };
Gt((e, t) => {
  (t.words && (gh[e] = t.words), t.specials && (rm[e] = t.specials), t.spots && (yh[e] = t.spots));
});
var H5 = {
    jab: "Jab",
    dashattack: "Dash Attack",
    ftilt: "Forward Tilt",
    utilt: "Up Tilt",
    dtilt: "Down Tilt",
    fsmash: "Forward Smash",
    usmash: "Up Smash",
    dsmash: "Down Smash",
    nair: "Neutral Air",
    fair: "Forward Air",
    bair: "Back Air",
    uair: "Up Air",
    dair: "Down Air",
    grab: "Grab",
    fthrow: "Forward Throw",
    bthrow: "Back Throw",
    uthrow: "Up Throw",
    dthrow: "Down Throw",
  },
  U5 = (e, t, n) => ce[e].NAMES[n[0]] || H5[t] || t,
  K5 = (e) =>
    tn[e]
      ? {
          [tn[e].st]: {
            group: "ultimate",
            how: ["full", "B"],
            run: st({ b: je }),
            st: [tn[e].st],
            ult: !0,
            foeAt: 26,
          },
        }
      : {},
  sm = [
    ["special", "Special Moves"],
    ["ultimate", "Ultimate"],
    ["ground", "Ground Attacks"],
    ["air", "Air Attacks"],
    ["throws", "Grabs & Throws"],
  ],
  bh = (e) => gh[e] || { tag: "", trick: "", plan: "", feel: [], moves: {} },
  im = (e) =>
    Object.entries({ ...rm[e], ...K5(e), ...G5 }).map(([t, n]) => ({
      id: t,
      ...n,
      name: bh(e).moves[t]?.[0] || U5(e, t, n.st),
      say: bh(e).moves[t]?.[1] || "",
    })),
  jl = bh;
function Bl(e, t, n, o = 20) {
  let a = Zt([e, "dummy"], W5, null),
    [r, i] = a.f;
  return (
    (a.lead = 0),
    t.id === "bolton" && (a.scrap = !0),
    Object.assign(r, { x: -14, face: t.turned ? -1 : 1, pct: t.hurt || 0 }),
    t.ult && ((a.ults = !0), (r.shard = qi.full)),
    t.turned && (r.x = -4),
    t.belly && (r.belly = { ...t.belly }),
    t.learned && (r.learned = t.learned),
    Object.assign(i, { x: r.x + n.x, face: n.x >= 0 ? -1 : 1, pct: o }),
    n.y && Object.assign(i, { y: n.y, air: !0, airT: 20, st: "fall" }),
    a
  );
}
var lm = (e, t, n) => [(e.run1 || e.run)(t, n?.wait), e.foe ? e.foe(t) : wh];
function om(e, t, n, o = 20, a = 130, r = !1) {
  let i = Bl(e, t, n, o),
    s = { dmg: 0, hit: 0, began: 0, ko: !1 },
    l = o;
  if (r) {
    let u = -(i.f[0].x + i.f[1].x) / 2;
    for (let c of i.f) c.x += u;
  }
  for (let u = 1; u <= a; u++) {
    ((i.events = []), rt(i, lm(t, u, n)));
    let c = i.f[0],
      h = i.f[1];
    if ((!s.began && t.st.includes(c.st) && (s.began = u), h.out && !s.ko)) {
      s.ko = !0;
      break;
    }
    (h.pct > l && ((s.dmg += h.pct - l), (s.hit ||= u)), (l = h.pct));
  }
  return s;
}
var cm = (e, t) => yh[e]?.[t.id] || { x: t.foeAt || t.far || 40, y: 0 };
function hm(e, t) {
  let n = ce[e],
    o = cm(e, t),
    a = om(e, t, o),
    r = n.MOVES[t.st[0]],
    i = [].concat(r?.armor || []),
    s = !t.still && a.dmg > 0,
    l = 0;
  if (s && a.dmg > 1) {
    let c = (h) => om(e, t, o, h, 260, !0).ko;
    if (c(200)) {
      let h = 0,
        d = 200;
      for (; d - h > 5;) {
        let f = (h + d) / 2;
        c(f) ? (d = f) : (h = f);
      }
      l = Math.ceil(d / 5) * 5;
    }
  }
  let u = r?.hits?.length && !t.loops ? Math.min(...r.hits.map((c) => c.from ?? c[0])) : 0;
  return {
    at: o,
    dmg: s ? Math.round(a.dmg) : 0,
    first: u,
    ko: l,
    armor: i.length > 0,
    began: a.began,
  };
}
var Y5 = 34,
  _5 = 80,
  V5 = 210;
function um(e, t, n = cm(e, t)) {
  let o = Bl(e, t, n),
    a = 0,
    r = 0,
    i = () => (
      a++,
      (o.events = []),
      rt(o, lm(t, a, n)),
      (r =
        o.f[0].st === "wait" && !o.items.some((c) => c.st !== "stuck" && c.st !== "lying") && a > 20
          ? r + 1
          : 0),
      (r > Y5 && a > _5) || a >= V5
    ),
    s = { l: -16, r: o.f[1].x + 4, t: 24 },
    l = 0;
  for (let u = !1; !u;) {
    ((u = i()), (l = a));
    let [c, h] = o.f;
    ((s.l = Math.min(s.l, c.x - 9)),
      (s.r = Math.max(s.r, c.x + 9, Math.min(h.x + 5, 58))),
      (s.t = Math.max(s.t, Math.min(c.y + 20, 92))));
  }
  return (
    (o = Bl(e, t, n)),
    (a = r = 0),
    {
      box: s,
      end: l,
      get s() {
        return o;
      },
      get t() {
        return a;
      },
      frame() {
        return a >= l ? ((o = Bl(e, t, n)), (a = 0), !0) : (i(), !1);
      },
    }
  );
}
var Ye = (e) => document.getElementById(e),
  qt = (e, t, n) => {
    let o = document.createElement(e);
    return (t && (o.className = t), n !== void 0 && (o.textContent = n), o);
  },
  vh = (e, t) => (t ? Math.round((100 * e) / t) : 0),
  xh = (e, t = "") => {
    let n = qt("img", t);
    return ((n.src = `assets/cast/${e}.jpg`), (n.alt = ce[e].name), n);
  },
  J5 = [
    ["ranked", "Ranked"],
    ["unranked", "Unranked"],
    ["direct", "Direct"],
    ["all", "All"],
  ],
  dm = (e, t) => (t === "all" || !e.parts ? e : { ...e, ...e.parts[t] });
function z5(e, t, n) {
  let o = dm(e, t),
    a = t !== "all" && e.split !== void 0,
    r = e.split
      ? `since ${new Date(e.split).toLocaleDateString("en-US", { month: "long", day: "numeric" })}`
      : `from ${n ? "your" : "their"} next match on`;
  return a && e.split && !o.counted && !o.recent.length
    ? `No ${t} battles ${r}. Everything from before is under All.`
    : a
      ? `Fighters, moves, and KOs are counted for each match type ${r}. Everything from before is under All.`
      : o.counted || o.recent.length
        ? ""
        : t === "all" || !e.counted
          ? `No battles counted yet. Fighter stats start with ${n ? "your" : "their"} next online match!`
          : `No ${t} battles yet.`;
}
function X5(e, t = "ranked") {
  let n = e.fighters?.reduce((r, i) => r + i.wins, 0) || 0,
    o = [];
  t !== "ranked" &&
    e.counted &&
    o.push(["Wins", `${n}-${e.counted - n}`], ["Win Rate", `${vh(n, e.counted)}%`]);
  let a = t === "ranked" ? e.wins + e.losses : 0;
  return (
    a && o.push(["Ranked Wins", `${e.wins}-${e.losses}`], ["Win Rate", `${vh(e.wins, a)}%`]),
    a && e.peak && o.push(["Highest Rating", String(e.peak)]),
    e.counted && o.push(["KOs", String(e.kos)], ["Falls", String(e.falls)]),
    e.best > 1 && o.push(["Best Win Streak", String(e.best)]),
    o
  );
}
var Z5 = (e) => `${e.won ? "Beat" : "Lost to"} ${e.ai ? e.against : `a ${e.against} player`}`;
function fm({
  show: e,
  get: t,
  mine: n = () => null,
  remove: o = () => {},
  battle: a = () => {},
  me: r = () => "thorn",
}) {
  let i = "onlinescreen",
    s = null,
    l = "ranked",
    u = null;
  (Ye("profkinds").replaceChildren(
    ...J5.map(([d, f]) => {
      let p = qt("button", "", f);
      return (
        (p.type = "button"),
        (p.dataset.kind = d),
        (p.onclick = () => {
          ((l = d), h(u));
        }),
        p
      );
    }),
  ),
    (Ye("profileback").onclick = () => e(i)),
    (Ye("profdelete").onclick = () => o()),
    (Ye("profgo").onclick = () => e("onlinescreen")),
    (Ye("profbattle").onclick = () => a(s)));
  function c(d) {
    Ye("profmovesname").textContent = `${ce[d.ch].name}'s Favorite Moves`;
    let f = d.moves[0]?.uses || 1;
    (Ye("profmoves").style.setProperty("--c", Ee[d.ch]),
      Ye("profmoves").replaceChildren(
        ...d.moves.map((p) => {
          let g = qt("div", "pmove"),
            w = qt("i");
          return (
            (w.style.width = `${Math.max(3, (100 * p.uses) / f)}%`),
            g.append(
              qt("b", "", jl(d.ch).moves[p.id]?.[0] || p.id),
              qt("small", "", `Lands ${p.lands}%`),
              w,
            ),
            g
          );
        }),
      ));
    for (let p of Ye("proffighters").children) p.classList.toggle("on", p.dataset.ch === d.ch);
  }
  function h(d) {
    u = d;
    let f = n() === s,
      p = dm(d, l),
      g = z5(d, l, f);
    for (let m of Ye("profkinds").children)
      (m.classList.toggle("on", m.dataset.kind === l),
        m.setAttribute("aria-pressed", String(m.dataset.kind === l)));
    Ye("profkinds").hidden = !d.parts || !(d.counted || d.recent.length);
    let w = !Dr(p);
    (Ye("profname").replaceChildren(br(p.code, n()), ...(p.ai ? [qt("span", "ai", "AI")] : [])),
      (Ye("profrank").className = w ? Bs(p.tier) : "unranked"),
      (Ye("profstar").innerHTML = ra(w ? p.tier : "Bronze")),
      Ye("profstar").classList.toggle("dim", !w),
      (Ye("proftier").textContent = w ? p.tier : "Unranked"),
      (Ye("profrating").textContent = w ? String(p.rating) : ""),
      (Ye("profplace").textContent = w && p.place ? `#${p.place} on the ranked ladder` : ""),
      Ye("proffacts").replaceChildren(
        ...X5(p, d.parts ? l : "ranked").map(([m, T]) => {
          let x = qt("div");
          return (x.append(qt("b", "", T), qt("small", "", m)), x);
        }),
      ),
      (Ye("profnone").hidden = !g),
      (Ye("profnone").textContent = g),
      (Ye("profbody").hidden = !p.counted));
    let S = !d.counted && !p.ai && f;
    ((Ye("profstart").hidden = !S),
      S && (Ye("profart").src = `assets/cast/figure/${r()}-1.webp`),
      p.counted &&
        (Ye("proffighters").replaceChildren(
          ...p.fighters.map((m) => {
            let T = qt("button", "pfight"),
              x = qt("div"),
              k = qt("i");
            return (
              (T.dataset.ch = m.ch),
              T.style.setProperty("--c", Ee[m.ch]),
              (k.style.width = `${Math.max(2, m.share)}%`),
              x.append(
                qt("b", "", ce[m.ch].name),
                qt("span", "part", `${m.share}%`),
                qt(
                  "small",
                  "",
                  `${m.games} ${m.games === 1 ? "battle" : "battles"}, ${vh(m.wins, m.games)}% won`,
                ),
                k,
              ),
              T.append(xh(m.ch), x),
              (T.onclick = () => c(m)),
              T
            );
          }),
        ),
        c(p.fighters[0])),
      (Ye("profrecent").hidden = !p.recent.length),
      Ye("profbattles").replaceChildren(
        ...p.recent.map((m) => {
          let T = qt("div", `pbattle ${m.won ? "won" : "lost"}`);
          return (
            T.append(qt("b", "wl", m.won ? "W" : "L")),
            m.ch && T.append(xh(m.ch)),
            m.foe && T.append(qt("small", "", "vs"), xh(m.foe)),
            T.append(qt("span", "", Z5(m))),
            m.by !== void 0 &&
              T.append(qt("b", m.by >= 0 ? "up" : "down", m.by >= 0 ? `+${m.by}` : String(m.by))),
            T
          );
        }),
      ));
  }
  return {
    async open(d, f = "onlinescreen") {
      ((i = f),
        (s = d),
        (l = "ranked"),
        (Ye("profname").textContent = br(d, n())),
        (Ye("profcard").hidden = Ye("profbattle").hidden = !0),
        (Ye("profsay").textContent = "Loading..."),
        e("profilescreen"));
      try {
        let p = await t(d);
        if (s !== d) return;
        ((Ye("profsay").textContent = ""),
          (Ye("profcard").hidden = !1),
          h(p),
          (Ye("profdelete").hidden = n() !== d),
          (Ye("profbattle").hidden = n() === d),
          Ye("profbattle").setAttribute("aria-label", `Battle ${br(d, n())}`));
      } catch {
        s === d && (Ye("profsay").textContent = "This profile didn't load. Go back and try again.");
      }
    },
  };
}
var lt = (e) => document.getElementById(e),
  ko = (e, t, n) => {
    let o = document.createElement(e);
    return (t && (o.className = t), n !== void 0 && (o.textContent = n), o);
  },
  pm = {
    idea: ["Idea", "I wish I could..."],
    balance: ["Balance", "Which move or fighter feels too strong or too weak?"],
    bug: ["Bug", "What happened? What did you do right before?"],
    other: ["Other", "What's on your mind?"],
  },
  Q5 = {
    collecting: "Gathering Votes",
    planned: "Planned",
    building: "In the Works",
    live: "Live Now!",
  },
  e3 = (e, t) =>
    [
      [
        e.fighter && t.fighter(e.fighter),
        e.foe && `against ${t.fighter(e.foe)}`,
        e.stage && `on ${e.stage}`,
      ]
        .filter(Boolean)
        .join(" "),
      e.smooth && "how smoothly the game ran",
    ]
      .filter(Boolean)
      .join(", and "),
  Hs = () => document.body.classList.contains("kid");
function mm({ show: e, lobby: t, about: n, names: o, signedIn: a }) {
  let r = "title",
    i = "idea",
    s = {},
    l = !1,
    u = [],
    c = (f) => {
      i = f;
      for (let p of lt("fbkinds").children) {
        let g = p.dataset.k === f;
        (p.classList.toggle("on", g), p.setAttribute("aria-checked", String(g)));
      }
      lt("fbtext").placeholder = pm[f][1];
    };
  (lt("fbkinds").replaceChildren(
    ...Object.entries(pm).map(([f, [p]]) => {
      let g = ko("button", `k-${f}`, p);
      return (
        (g.type = "button"),
        (g.dataset.k = f),
        g.setAttribute("role", "radio"),
        (g.onclick = () => c(f)),
        g
      );
    }),
  ),
    c("idea"));
  function h() {
    lt("fbasks").replaceChildren(
      ...(u.length
        ? u.map((f) => {
            let p = ko("article", `fbask s-${f.state}`),
              g = ko("button", `metoo${f.you ? " on" : ""}`),
              w = ko("div"),
              S = f.state !== "live";
            return (
              g.append(ko("b", "", String(f.votes)), ko("small", "", S ? "Me Too" : "Asked")),
              (g.disabled = !S),
              g.setAttribute("aria-pressed", String(f.you)),
              (g.onclick = async () => {
                if (
                  (Hs() && !t.identity() && (await t.chooseName().catch(() => {})),
                  !a() && !(Hs() && t.identity()))
                ) {
                  lt("fbhow").textContent = "Sign in under Play to vote on requests.";
                  return;
                }
                g.disabled = !0;
                try {
                  u = (await t.meToo(f.id, !f.you)).asks;
                } catch {
                  lt("fbhow").textContent =
                    a() || Hs()
                      ? "Your vote didn't go through. Try again."
                      : "You were signed out on this device. Sign in again under Play to vote.";
                }
                h();
              }),
              w.append(ko("span", "state", Q5[f.state]), ko("b", "what", f.title)),
              f.say && w.append(ko("p", "", f.say)),
              p.append(g, w),
              p
            );
          })
        : [ko("p", "fbnone", "No requests yet. Send the first one!")]),
    );
  }
  ((lt("fbform").onsubmit = async (f) => {
    f.preventDefault();
    let p = lt("fbtext").value.trim();
    if (!l) {
      if (p.length < 3) {
        ((lt("fbsay").textContent = "Write a few words first."), lt("fbtext").focus());
        return;
      }
      if (Hs()) {
        let g;
        try {
          g = (await import("./filter.js")).plain(p);
        } catch {
          lt("fbsay").textContent = "That didn't send. Your text is still here, so try again.";
          return;
        }
        if (g.out.length) {
          ((lt("fbtext").value = g.text),
            (lt("fbsay").textContent =
              g.text.length < 3
                ? "The game doesn't know those words. Try others!"
                : `Taken out: ${g.out.slice(0, 6).join(", ")}. Does it still say what you mean? Then press Send.`),
            lt("fbtext").focus());
          return;
        }
        p = g.text;
      }
      ((l = !0), (lt("fbgo").disabled = !0), (lt("fbsay").textContent = "Sending..."));
      try {
        (await t.sendFeedback({ kind: i, text: p, about: s }),
          (lt("fbtext").value = ""),
          (lt("fbsay").textContent =
            `Got it! Thanks for making Worldfall better.${t.outdated?.() && !Hs() ? " You were signed out on this device, so sign in again under Play." : ""}`));
      } catch (g) {
        lt("fbsay").textContent =
          g?.status === 429 || g?.error === "too-many"
            ? "That's a lot of ideas for one day! Come back tomorrow."
            : "That didn't send. Your text is still here, so try again.";
      }
      ((l = !1), (lt("fbgo").disabled = !1));
    }
  }),
    (lt("fbtext").onkeydown = (f) => f.stopPropagation()),
    (lt("feedbackback").onclick = () => e(r)));
  let d = async (f) => {
    ((r = f), (s = n(f)), (lt("fbsay").textContent = ""));
    let p = e3(s, o);
    ((lt("fbabout").textContent = p ? `We'll add: ${p}` : ""), e("feedbackscreen"), h());
    try {
      ((u = (await t.asks()).asks || []), h());
    } catch {}
  };
  return (
    (lt("feedback").onclick = lt("playtest").onclick = () => d("title")),
    (lt("aboutfeedback").onclick = () => d("aboutscreen")),
    (lt("tofeedback").onclick = () => d("results")),
    (lt("pausefeedback").onclick = () => d("pausemenu")),
    { open: d }
  );
}
var t3 = [
    "online: desync",
    "online: too bad to count",
    "online: match lost",
    "online: match lost, unclear",
    "online: never connected",
    "online: never connected, unclear",
    "online: search failed",
  ],
  n3 =
    /ResizeObserver|AbortError|NotAllowedError|Failed to fetch|Load failed|NetworkError|The play\(\) request/;
function o3(e, { origin: t, build: n, mode: o, device: a }) {
  let r = `${e?.name && e?.message ? `${e.name}: ${e.message}` : e?.message || e || ""}`
      .replace(/\?[^\s)]*/g, "")
      .slice(0, 200),
    i = String(e?.stack || "")
      .split(`
`)
      .filter((s) => s.includes(`${t}/`) && !/extension:/.test(s))
      .slice(0, 4);
  return !r || n3.test(r) || (e?.stack !== void 0 && !i.length)
    ? null
    : {
        what: r,
        where: i
          .map((s) =>
            s
              .replaceAll(t, "")
              .replace(/\?[^:\s)]*/g, "")
              .trim(),
          )
          .join(" < ")
          .slice(0, 300),
        build: n,
        mode: o,
        device: a,
      };
}
function gm({ send: e, about: t }) {
  let n = new Set(),
    o = (r) => {
      try {
        let i = o3(r, { origin: location.origin, ...t() });
        if (!i || n.size >= 3 || n.has(i.what)) return;
        (n.add(i.what), e(i));
      } catch {}
    };
  (addEventListener("error", (r) => r.error && o(r.error)),
    addEventListener("unhandledrejection", (r) => o(r.reason)));
  let a = new Set();
  return (
    (o.word = (r, i = "") => {
      try {
        if (!t3.includes(r) || a.has(r)) return;
        a.add(r);
        let { build: s, device: l } = t();
        e({
          build: s,
          device: l,
          what: r,
          where: String(i)
            .replace(/[^\w ,.:-]/g, "")
            .slice(0, 200),
          mode: "online",
        });
      } catch {}
    }),
    o
  );
}
function ym(e = 3600) {
  let t = new Float32Array(e),
    n = 0,
    o = 0;
  return {
    note(a, r) {
      let i = a - o;
      ((o = r ? a : 0), r && i > 0 && i < 334 && (t[n++ % e] = i));
    },
    read() {
      let a = Math.min(n, e);
      if (a < 300) return null;
      let r = t.slice(0, a).sort();
      return {
        middle: Math.round(1e3 / r[a >> 1]),
        slow: Math.round(1e3 / r[Math.floor(a * 0.95)]),
      };
    },
    say(a = "") {
      let r = this.read();
      return r ? `${r.middle} fps slow ${r.slow}${a ? ` ${a}` : ""}` : "";
    },
  };
}
function wm() {
  let e,
    t,
    n,
    o,
    a,
    r,
    i,
    s,
    l,
    u,
    c,
    h,
    d = 0,
    f = [],
    p = [],
    g = new Set(),
    w = () => {
      ((e = []),
        (t = []),
        (n = []),
        (o = a = r = i = s = l = u = c = h = 0),
        (d = 0),
        (f = []),
        (p = []),
        g.clear());
    };
  w();
  let S = (m, T) => {
    if (!m.length) return 0;
    let x = [...m].sort((k, b) => k - b);
    return Math.round(x[Math.min(x.length - 1, Math.floor(x.length * T))]);
  };
  return {
    reset: w,
    picture(m, T) {
      if (!T) {
        ((d = 0), (f = []), (p = []));
        return;
      }
      if (d) {
        let x = m - d;
        (e.length < 6e3 && e.push(x),
          (h = Math.max(h, x)),
          x > 50 && (r++, (i += p.filter((k) => k > 50).length)));
      }
      ((d = m), (p = []));
    },
    key(m, T, x, k = !1) {
      if (!d) return;
      let b = Math.max(0, x - T);
      (t.length < 6e3 && t.push(b), p.push(b), b > 50 && o++, k && l++, f.push([m, x]));
    },
    repeat(m, T) {
      d && !T && !g.has(m) && (g.add(m), u++);
    },
    up(m, T = 0, x = 0) {
      (g.delete(m), d && x - T > 50 && a++);
    },
    read(m) {
      let T = new Set();
      for (let [x, k] of f) (n.length < 6e3 && n.push(m - k), T.has(x) && s++, T.add(x));
      f = [];
    },
    cut(m) {
      d && m > 1 && (c += m);
    },
    say() {
      return e.length < 600 || t.length < 10
        ? ""
        : `Timing: ${t.length} presses, to page ${S(t, 0.5)}/${S(t, 0.95)}/${S(t, 1)} ms, to step ${S(n, 0.5)}/${S(n, 0.95)}/${S(n, 1)}, late ${o} (${i} frozen), let go late ${a}, merged ${s}, stuck ${l}, lost ${u}; pictures ${S(e, 0.5)}/${S(e, 0.95)}/${Math.round(h)} ms, frozen ${r}, cut ${Math.round(c)}`.slice(
            0,
            200,
          );
    },
  };
}
var bm = [];
function a3(e, t = bm, n, o) {
  for (let a of t) {
    let r = Date.parse(a.start),
      i = r + a.hours * 36e5;
    if (e >= i || e < r - 7776e5) continue;
    return e >= r
      ? { on: !0, title: "Play Night Is On!", line: "Jump in and find a battle!" }
      : {
          on: !1,
          title: "Play Night",
          line: new Intl.DateTimeFormat(n, {
            weekday: "long",
            month: "long",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
            timeZone: o,
          })
            .format(r)
            .replace(/:00(?=\D|$)/, ""),
        };
  }
  return null;
}
function km(e, t, { clock: n = () => Date.now(), nights: o = bm, every: a = 3e4 } = {}) {
  let [r, i] = e.children,
    s = [r.textContent, i.textContent],
    l = e.onclick,
    u = () => {
      let c = a3(n(), o);
      ((r.textContent = c ? c.title : s[0]),
        (i.textContent = c ? c.line : s[1]),
        e.classList.toggle("night", !!c),
        (e.onclick = c?.on ? t : l));
    };
  return (u(), o.length && setInterval(u, a).unref?.(), u);
}
var Ln = (e, t, n) => {
  let o = document.createElement(e);
  return (t && (o.className = t), n !== void 0 && (o.textContent = n), o);
};
function xm(e, t, { sound: n = () => {}, done: o = () => {}, quit: a = null } = {}) {
  let r = matchMedia("(prefers-reduced-motion: reduce)").matches,
    i = Ln("div", "cview"),
    s = Ln("p", "csay"),
    l = Ln("div", "cdots"),
    u = Ln("button", "cback", "Back"),
    c = Ln("button", "cnext", "Next"),
    h = Ln("nav", "cbar");
  if ((h.append(u, l, c), e.replaceChildren(i, s, h), a)) {
    let x = Ln("button", "cquit", "Close");
    ((x.onclick = a), e.append(x));
  }
  e.classList.add("comic");
  let d = t.pages.flatMap((x, k) => [
      ...x.panels.map((b, v) => ({ page: k, i: v, q: b })),
      { page: k, i: -1 },
    ]),
    f = t.pages.map((x) => {
      let k = Ln("div", "cpage");
      [k.style.width, k.style.height] = x.size.map((v) => `${v}px`);
      let b = x.panels.map((v) => {
        let A = Ln("figure", "cpanel"),
          j = Ln("img"),
          [M, E, D, R] = v.box;
        (Object.assign(A.style, {
          left: `${M}px`,
          top: `${E}px`,
          width: `${D}px`,
          height: `${R}px`,
        }),
          (j.src = v.src),
          (j.alt = v.alt || ""),
          (j.draggable = !1),
          v.at && (j.style.objectPosition = v.at));
        let I = Ln("div", "cpic");
        if ((I.append(j), A.append(I), v.light)) {
          let q = Ln("i", "clight");
          ((q.style.cssText = `left:${v.light[0] * 100}%;top:${v.light[1] * 100}%;--g:${v.light[2]};width:${v.light[3] * 100}%`),
            I.append(q));
        }
        return (k.append(A), A);
      });
      return (i.append(k), { d: k, cells: b });
    });
  l.append(...d.filter((x) => x.i >= 0).map(() => Ln("i")));
  let p = -1,
    g = 0;
  function w(x) {
    let k = d[p],
      b = t.pages[k.page],
      [v, A, j, M] = k.i < 0 ? [0, 0, ...b.size] : k.q.box,
      E = i.clientWidth,
      D = i.clientHeight,
      R = k.i < 0 ? 0.94 : 0.97,
      I = Math.min((E * R) / j, (D * R) / M),
      q = f[k.page].d;
    ((q.style.transition = x && !r ? "" : "none"),
      (q.style.transform = `translate(${E / 2 - (v + j / 2) * I}px, ${(k.i >= 0 && D > E * 1.2 ? D * 0.42 : D / 2) - (A + M / 2) * I}px) scale(${I})`));
  }
  function S(x) {
    if (x < 0) return;
    if (x >= d.length) return o();
    let k = d[p],
      b = d[x],
      v = x > p;
    if (
      ((p = x),
      clearTimeout(g),
      f.forEach((M, E) => M.d.classList.toggle("on", E === b.page)),
      f[b.page].cells.forEach((M, E) => {
        (M.classList.toggle("seen", b.i < 0 || E <= b.i),
          M.classList.toggle("now", E === b.i),
          M.classList.toggle("whole", b.i < 0));
      }),
      b.i >= 0)
    ) {
      let M = f[b.page].cells[b.i].firstChild,
        E = ([D, R, I]) => `scale(${D}) translate(${-R * 100}%, ${-I * 100}%)`;
      (M.getAnimations().forEach((D) => D.cancel()),
        r ||
          M.animate([{ transform: E(b.q.from) }, { transform: E(b.q.to) }], {
            duration: b.q.time || 9e3,
            easing: "cubic-bezier(.3,.1,.3,1)",
            fill: "both",
          }));
    }
    (s.classList.remove("in"),
      (g = setTimeout(
        () => {
          ((s.textContent = b.q?.say || ""), b.q?.say && s.classList.add("in"));
        },
        r ? 0 : k?.page === b.page ? 420 : 250,
      )));
    let A = 0,
      j = d.slice(0, x + 1).filter((M) => M.i >= 0).length;
    for (let M of l.children) M.classList.toggle("on", A++ < j);
    ((u.disabled = x === 0),
      (c.textContent = x === d.length - 1 ? "Done" : "Next"),
      w(k?.page === b.page),
      v && n(b.q?.cue || (b.i < 0 ? "page" : "panel"), x));
  }
  ((i.onclick = s.onclick = () => S(p + 1)),
    (c.onclick = () => S(p + 1)),
    (u.onclick = () => S(p - 1)));
  let m = (x) => {
      ["ArrowRight", " ", "Enter"].includes(x.key)
        ? (x.preventDefault(), S(p + 1))
        : x.key === "ArrowLeft"
          ? (x.preventDefault(), S(p - 1))
          : x.key === "Escape" && a && (x.preventDefault(), a());
    },
    T = () => p >= 0 && w(!1);
  return (
    addEventListener("keydown", m),
    addEventListener("resize", T),
    {
      go: S,
      get at() {
        return p;
      },
      count: d.length,
      close() {
        (removeEventListener("keydown", m),
          removeEventListener("resize", T),
          clearTimeout(g),
          e.replaceChildren());
      },
    }
  );
}
var Sh = "assets/comics",
  ql = (e) => `${Sh}/${e}/cover.webp`,
  vm = { dark: "calm", warm: "fight" };
function Sm({
  show: e,
  music: t,
  get: n = (o) =>
    fetch(o).then((a) => {
      if (!a.ok) throw new Error(o);
      return a.json();
    }),
}) {
  let o = null,
    a = 0;
  return async function (i, s) {
    let l = ++a,
      u = document.getElementById("comicscreen"),
      c;
    try {
      c = await n(`${Sh}/${i}/story.json`);
    } catch {
      l === a && s();
      return;
    }
    if (l !== a) return;
    let h = () => {
      o && (o.close(), (o = null), t("menu", "calm"), s());
    };
    for (let d of c.pages)
      for (let f of d.panels) ((f.src = `${Sh}/${i}/${f.src}`), (new Image().src = f.src));
    (o?.close(),
      e("comicscreen"),
      t(c.song, "fight"),
      (o = xm(u, c, {
        sound: (d) => {
          vm[d] && t(c.song, vm[d]);
        },
        done: h,
        quit: h,
      })),
      o.go(0));
  };
}
var Je = (e) => document.getElementById(e),
  vt = (e, t, n) => {
    let o = document.createElement(e);
    return (t && (o.className = t), n !== void 0 && (o.textContent = n), o);
  },
  r3 = {
    A: ["A", "a"],
    B: ["B", "b"],
    Z: ["Z", "z"],
    shield: ["L", "l"],
    jump: ["X", "x"],
    "\u2192": ["\u25B6", "right"],
    "\u2190": ["\u25C0", "left"],
    "\u2191": ["\u25B2", "up"],
    "\u2193": ["\u25BC", "down"],
    "tilt\u2192": ["\u25B6", "modx", "right"],
    "tilt\u2191": ["\u25B2", "modx", "up"],
    "tilt\u2193": ["\u25BC", "modx", "down"],
    "C\u2192": ["C \u25B6", "cright"],
    "C\u2190": ["C \u25C0", "cleft"],
    "C\u2191": ["C \u25B2", "cup"],
    "C\u2193": ["C \u25BC", "cdown"],
  },
  s3 = { ",": "Comma", ".": "Period", "'": "Quote", "`": "Backtick" },
  Th = { run: "Running:", air: "Midair:", full: "Shard glowing:", junk: "Beside his junk:" };
function Tm(e, t) {
  let n = [],
    o = "";
  for (let a of e) {
    if (
      (o &&
        n.push({
          word:
            o === "\u2190"
              ? "and"
              : o === "B" || o === "hold B" || o === "Z" || (o === a && a === "jump")
                ? "then"
                : "+",
        }),
      (o = Th[a] ? "" : a),
      Th[a])
    ) {
      n.push({ word: Th[a] });
      continue;
    }
    let r = a;
    (r.startsWith("hold ")
      ? (n.push({ word: "hold" }), (r = r.slice(5)))
      : r.startsWith("tap ") && (n.push({ word: "tap" }), (r = r.slice(4))),
      r.split(" + ").forEach((i, s) => {
        let [l, ...u] = r3[i];
        (s ? n.push({ word: "+" }) : i.startsWith("tilt") && !t && n.push({ word: "lightly" }),
          t
            ? u.forEach((c, h) => {
                (h && n.push({ word: "+" }),
                  n.push({
                    cap: s3[rn(t[c] || "?")] || rn(t[c] || "?"),
                    sub: c === "modx" ? "ModX" : l,
                  }));
              })
            : n.push({ cap: l }));
      }));
  }
  return n;
}
function Ch(e, t, n) {
  let o = (i, s) => {
      let l = vt("div", i);
      return (l.append(...s), l);
    },
    a = (i) =>
      Tm(t, i).map((s) => {
        if (s.word) return vt("span", "", s.word);
        let l = vt("kbd", "", s.cap);
        return (s.sub && s.sub !== s.cap && l.append(vt("small", "", s.sub)), l);
      }),
    r = o("padway", bl(t));
  (r.setAttribute("role", "img"),
    r.setAttribute(
      "aria-label",
      `Controller: ${Tm(t, null)
        .map((i) => i.word || i.cap)
        .join(" ")}`,
    ),
    e.replaceChildren(...(n ? [o("keyway", a(n))] : []), r),
    e.classList.toggle("both", !!n));
}
var i3 = (e) => (e <= 6 ? "Very Fast" : e <= 10 ? "Fast" : e <= 15 ? "Medium" : "Slow");
function Cm({ show: e, play: t, keys: n, comic: o = null }) {
  let a = "thorn",
    r = "special",
    i = null,
    s = "title",
    l = !1,
    u = !1,
    c = new Map(),
    h = () => im(a),
    d = () => r === "home",
    f = () =>
      t(
        d()
          ? R1(a)
          : um(
              a,
              h().find((k) => k.id === i),
            ),
        d() ? {} : { slow: l, boxes: u },
      ),
    p = (k, b, v) => {
      let A = vt("div");
      return (A.append(vt("small", "", k), vt("b", "", b)), v && A.append(vt("small", "", v)), A);
    };
  function g() {
    let k = Ns[a],
      b = N1(k);
    ((Je("guidename").textContent = Be[k].name),
      (Je("guidesay").textContent = Il[k]),
      Je("guideway").replaceChildren(),
      Je("guideway").classList.remove("both"),
      Je("guidefacts").replaceChildren(
        p("Happens", `Every ${b.every[0]}-${b.every[1]} s`),
        p("Warning", `${b.warn} seconds`),
        p("In ranked", "Never"),
      ));
  }
  function w() {
    if (d()) return g();
    let k = h().find((A) => A.id === i),
      b = `${a} ${i}`;
    c.has(b) || c.set(b, hm(a, k));
    let v = c.get(b);
    ((Je("guidename").textContent = k.name),
      (Je("guidesay").textContent = k.say),
      Ch(Je("guideway"), k.how, n()),
      Je("guidefacts").replaceChildren(
        ...[
          v.dmg && p("Damage", `${v.dmg}%`),
          v.first && p("Speed", i3(v.first), `hits on frame ${v.first}`),
          v.ko && p("KOs at", `${v.ko}%`, "from center stage"),
          v.armor && p("Armor", "Yes", "won't flinch"),
        ].filter(Boolean),
      ));
  }
  let S = (k, b = !1) => {
    (k === i && !b) ||
      ((i = k),
      Je("guidemoves")
        .querySelectorAll("button")
        .forEach((v) => v.classList.toggle("chosen", v.dataset.move === i)),
      w(),
      f());
  };
  function m() {
    let k = sm.filter(([v]) => h().some((A) => A.group === v));
    if (
      (r !== "story" && !d() && !k.some(([v]) => v === r) && (r = k[0][0]),
      Je("guidetabs").replaceChildren(
        ...[
          ...k,
          ...(Ns[a] ? [["home", "Home"]] : []),
          ...(Ll[a] || Rr.has(a) ? [["story", "Story"]] : []),
        ].map(([v, A]) => {
          let j = vt("button", v === r ? "on" : "", A);
          return (
            (j.onclick = () => {
              ((r = v), (i = null), m());
            }),
            j
          );
        }),
      ),
      Je("guide").classList.toggle("athome", d()),
      (Je("guidequirks").hidden = !d()),
      (Je("guideslow").hidden = Je("guideboxes").hidden = d()),
      x(),
      d())
    ) {
      let v = El[Ns[a]],
        A = vt("div", "tale homestage"),
        j = Je("guidequirks");
      for (let [M, E] of [
        ["Watch for", v.sign],
        ["What happens", v.then],
        ["Make use of it", v.use],
        ["Why it happens", v.why],
      ])
        A.append(vt("b", "", M), vt("p", "", E));
      return (
        (j.textContent = Rc()),
        (j.onclick = () => {
          (kr(!un()), (j.textContent = Rc()));
        }),
        Je("guidemoves").replaceChildren(A),
        (i = null),
        w(),
        f()
      );
    }
    if (r === "story") {
      let v = vt("div", "tale");
      if (
        (v.append(
          vt("b", "", bo[a] ? `From ${bo[a] === "The Heap" ? "the Heap" : bo[a]}` : ""),
          vt("p", "", Ll[a] || ""),
        ),
        o && Rr.has(a))
      ) {
        let A = vt("button", "comicgo"),
          j = vt("img");
        ((j.src = ql(a)),
          (j.alt = ""),
          A.append(j, vt("span", "", "Read the Comic")),
          (A.onclick = () => {
            (t(null),
              o(a, () => {
                (e("guide"), f());
              }));
          }),
          v.append(A));
      }
      return (Je("guidemoves").replaceChildren(v), S(h()[0].id, !0));
    }
    let b = h().filter((v) => v.group === r);
    if (
      (Je("guidemoves").replaceChildren(
        ...b.map((v) => {
          let A = vt("button", "", v.name);
          return (
            (A.dataset.move = v.id), (A.onclick = () => S(v.id, !0)), (A.onpad = () => S(v.id)), A
          );
        }),
      ),
      r === "ultimate")
    ) {
      let v = vt("button", "ultswitch", Bc());
      ((v.onclick = () => {
        (xr(!En()), (v.textContent = Bc()));
      }),
        Je("guidemoves").append(
          v,
          vt(
            "p",
            "ultsay",
            "The shard beside your damage fills as you fight. Online, both players need Ultimates on. Never in ranked.",
          ),
        ));
    }
    S(i && b.some((v) => v.id === i) ? i : b[0].id, !0);
  }
  function T() {
    let k = jl(a);
    (Je("guide").style.setProperty("--c", Ee[a]),
      (Je("guidefighter").textContent = ce[a].name),
      (Je("guidetag").textContent = k.tag),
      (Je("guidetrick").textContent = k.trick),
      (Je("guideplan").textContent = k.plan),
      Je("guidefeel").replaceChildren(...k.feel.map((b) => vt("span", "", b))),
      Je("guidewho").replaceChildren(
        ...qe.map((b) => {
          let v = vt("button", "tile" + (b === a ? " chosen" : "")),
            A = vt("img");
          return (
            v.style.setProperty("--c", Ee[b]),
            (A.src = `assets/cast/${b}.jpg`),
            (A.alt = ""),
            (v.title = ce[b].name),
            v.append(A, vt("b", "", ce[b].name)),
            (v.onclick = () => {
              ((a = b), d() || (r = "special"), (i = null), T());
            }),
            v
          );
        }),
      ),
      m());
  }
  let x = () => {
    (Je("guideslow").setAttribute("aria-pressed", l),
      Je("guideboxes").setAttribute("aria-pressed", u),
      (Je("guidelegend").hidden = !u || d()));
  };
  return (
    (Je("guideslow").onclick = () => {
      ((l = !l), x(), f());
    }),
    (Je("guideboxes").onclick = () => {
      ((u = !u), x(), f());
    }),
    (Je("guideback").onclick = () => {
      (t(null), e(s));
    }),
    {
      open(k, b = "title") {
        ((a = qe.includes(k) ? k : a), (s = b), (r = "special"), (i = null), e("guide"), x(), T());
      },
      redraw() {
        Je("guide").hidden || w();
      },
    }
  );
}
function Am({ show: e, read: t }) {
  let n = (i) => document.getElementById(i),
    o = () =>
      qe
        .filter((i) => Rr.has(i))
        .map((i) => {
          let s = document.createElement("button"),
            l = document.createElement("img"),
            u = document.createElement("b"),
            c = document.createElement("small");
          return (
            (s.dataset.ch = i),
            s.style.setProperty("--c", Ee[i]),
            (l.alt = ""),
            (u.textContent = ce[i].name),
            (c.textContent = bo[i] || ""),
            (l.src = ql(i)),
            s.append(l, u, c),
            (s.onclick = () =>
              t(i, () => {
                (e("storyscreen"), s.focus({ preventScroll: !0 }));
              })),
            s
          );
        }),
    a = "title",
    r = (i) => {
      ((a = i), n("storywho").replaceChildren(...o()), e("storyscreen"));
    };
  ((n("stories").onclick = () => r("title")),
    (n("aboutstories").onclick = () => r("aboutscreen")),
    (n("storyback").onclick = () => {
      (e(a), a === "aboutscreen" && n("aboutstories").focus({ preventScroll: !0 }));
    }));
}
var Ah = "skybreak.rift.pf.next",
  Mm = "skybreak.rift.pf.renewed",
  Em = "skybreak.rift.pf.tries",
  $m = 6e4,
  l3 = 3;
function Mh({
  build: e,
  packed: t = hn,
  session: n,
  fetch: o,
  reload: a,
  now: r = Date.now,
  wait: i = 2500,
  idle: s = () => !0,
}) {
  let l = (d) => {
      try {
        return n.getItem(d);
      } catch {
        return null;
      }
    },
    u = (d, f) => {
      try {
        return (n.setItem(d, f), !0);
      } catch {
        return !1;
      }
    },
    c = (d) => {
      try {
        n.removeItem(d);
      } catch {}
    };
  async function h(d = i) {
    if (e === "dev" || t) return null;
    try {
      let f = await Promise.race([
          o("/version.json", { cache: "no-store" }),
          new Promise((g, w) => setTimeout(() => w(new Error("slow")), d)),
        ]),
        { commit: p } = await f.json();
      return p && p !== e ? p : null;
    } catch {
      return;
    }
  }
  return {
    newer: h,
    async renew(d, f) {
      let p = await (f || h());
      return !p || l(Mm) === p || !u(Mm, p) || !u(Ah, JSON.stringify({ ...d, at: r() }))
        ? !1
        : (a(), !0);
    },
    quietly(d) {
      let f = null;
      try {
        f = JSON.parse(l(Em));
      } catch {}
      let p = f?.to === d ? f.n : 0;
      return !d ||
        p >= l3 ||
        (p && r() - f.at < $m) ||
        !s() ||
        !u(Em, JSON.stringify({ to: d, n: p + 1, at: r() }))
        ? !1
        : (a(), !0);
    },
    next() {
      let d = l(Ah);
      c(Ah);
      try {
        let f = JSON.parse(d);
        return f && r() - f.at < $m ? f : null;
      } catch {
        return null;
      }
    },
  };
}
var c3 = 2e4,
  h3 = 5e3;
function Om({
  build: e,
  title: t,
  session: n = globalThis.sessionStorage,
  fetch: o = (...u) => fetch(...u),
  reload: a,
  on: r = globalThis,
  page: i = globalThis.document,
  now: s = Date.now,
  every: l = 6e4,
}) {
  let u = -1 / 0,
    c = s(),
    h = !1,
    d = null,
    f = !1,
    p = !1,
    g = () => t() && !i.hidden,
    w = Mh({ build: e, session: n, fetch: o, reload: a, now: s, idle: g }),
    S = async () => {
      if (e === "dev" || f || !g()) return !1;
      if (d && w.quietly(d)) return !0;
      if (s() - u < l) return !1;
      ((u = s()), (f = !0));
      let m = await w.newer(c3);
      return ((f = !1), (p = m === void 0), p && (u = s() - l + h3), (d = m || d), w.quietly(d));
    };
  for (let m of ["pointerdown", "keydown"])
    r.addEventListener(
      m,
      () => {
        c = s();
      },
      !0,
    );
  return (
    i.addEventListener("visibilitychange", S),
    r.addEventListener("focus", S),
    {
      look: S,
      tick() {
        let m = t(),
          T = m && !h;
        return (
          (h = m), m && (T || d || s() - c > l || (p && s() - u >= l)) ? S() : Promise.resolve(!1)
        );
      },
    }
  );
}
var Lm = "skybreak.rift.pf.age";
var Pl = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
function u3(e, t, n) {
  let o = new Date(n),
    a = e * 12 + t + 156;
  return o.getFullYear() * 12 + o.getMonth() + 1 > a
    ? { over: !0 }
    : { until: [Math.floor(a / 12), (a % 12) + 1] };
}
var Im = (e) => [...new Uint8Array(e)].map((t) => t.toString(16).padStart(2, "0")).join(""),
  Dm = (e) => `${e[0]}-${String(e[1]).padStart(2, "0")}`;
function d3({ storage: e = () => globalThis.localStorage, now: t = Date.now, robot: n = !1 } = {}) {
  let o = null,
    a = () => {
      try {
        o = JSON.parse(e().getItem(Lm)) || o;
      } catch {}
      return o;
    };
  return {
    get() {
      let r = a();
      if (r?.over === !0) return "over";
      if (Array.isArray(r?.until)) {
        let i = new Date(t());
        return i.getFullYear() * 12 + i.getMonth() + 1 >= r.until[0] * 12 + r.until[1]
          ? null
          : "under";
      }
      return n ? "over" : null;
    },
    set(r, i) {
      let s = a(),
        l = s?.until ? { until: s.until, word: s.word } : s?.was;
      ((o = u3(r, i, t())),
        o.until && (o.word = Im(crypto.getRandomValues(new Uint8Array(16)))),
        l && (o.was = l));
      try {
        e().setItem(Lm, JSON.stringify(o));
      } catch {}
      return this.get();
    },
    async sealed() {
      let r = a();
      return r?.until && r.word
        ? Im(
            await crypto.subtle.digest(
              "SHA-256",
              new TextEncoder().encode(`${Dm(r.until)} ${r.word}`),
            ),
          )
        : null;
    },
    proof() {
      let r = a()?.was;
      return r ? { until: Dm(r.until), word: r.word } : {};
    },
  };
}
var Rm = (e) => {
    let t = [];
    for (let n = Math.floor((e - 110) / 10) * 10 + 10; n <= e; n += 10) t.push(n);
    return t;
  },
  Nm = (e, t) => Array.from({ length: 10 }, (n, o) => e + o).filter((n) => n <= t),
  f3 = d3({ robot: typeof navigator < "u" && !!navigator.webdriver }),
  Kt = f3;
var Nh = 1 / 60,
  Ul = (e, t, n) => Math.min(n, Math.max(t, e));
async function Nr(e, t, n = "cues") {
  let [o, a] = await Promise.all([
      fetch(`${t}${n}.json`).then((l) => {
        if (!l.ok) throw new Error("no cues");
        return l.json();
      }),
      fetch(`${t}${n}.m4a`).then((l) => {
        if (!l.ok) throw new Error("no cues");
        return l.arrayBuffer();
      }),
    ]),
    r = await e.decodeAudioData(a),
    i = r.getChannelData(0),
    s = 0;
  for (; s < r.sampleRate * 0.24 && Math.abs(i[s]) < 0.3;) s++;
  return { index: o, buf: r, shift: s < r.sampleRate * 0.24 ? s / r.sampleRate - o.blip : 0 };
}
var D3 = 8,
  jh = (e) => e.ctx.currentTime - (e.ultAt ?? -99) < D3;
function wt(
  e,
  t,
  {
    at: n = null,
    gain: o = 1,
    rate: a = 1,
    send: r = 0.1,
    prio: i = 1,
    pan: s = 0,
    lp: l = null,
    rnd: u = Math.random,
    late: c = 0,
  } = {},
) {
  let h = e.cues,
    d = h?.index[t];
  if (!d) return !1;
  let f = Math.floor(u() * d.length);
  (d.length > 1 && f === (h.last ||= {})[t] && (f = (f + 1) % d.length), ((h.last ||= {})[t] = f));
  let [p, g, w] = d[f],
    S = a * (0.97 + 0.06 * u()),
    m = e.now(),
    T = (n === null ? m : n - w / S) + c,
    x = 0;
  if ((T < m && ((x = (m - T) * S), (T = m)), x > g * 0.8)) return !0;
  j3.test(t) ? (e.blowAt = m) : B3.test(t) && m - (e.blowAt ?? -9) < 0.3 && (o *= 0.63);
  let k = (g - x) / S,
    b = e.voice(T, T + k, e.sfx, { prio: i, send: r, pan: s });
  if (!b) return !0;
  let v = e.ctx.createBufferSource();
  if (((v.buffer = h.buf), (v.playbackRate.value = S), l)) {
    let A = e.filter(b, "lowpass", l, 0.5);
    (v.connect(A), A.connect(b.g));
  } else v.connect(b.g);
  return (
    b.g.gain.setValueAtTime(x ? 0 : o, T),
    x && b.g.gain.linearRampToValueAtTime(o, T + 0.006),
    b.src(v, T, T + k, p + h.shift + x),
    b.done(),
    !0
  );
}
var R3 = new Set(["thorn", "kira"]),
  N3 = (e, t) => (e >= 13 || t >= 95 ? "hithard" : e >= 7 ? "hitmid" : "hitlight"),
  Ze =
    (e, t = {}) =>
    (n, o, a) =>
      wt(n, e, { ...t }),
  ag = {
    hit(e, t, n) {
      let o = Ul(t.dmg ?? 5, 0, 40),
        a = t.kb ?? 0,
        r = N3(o, a),
        i = n?.f?.[t.who]?.ch,
        s = 0.75 + Math.min(0.4, o / 50);
      return wt(e, r, { gain: s, prio: 2, rate: Ul(1.1 - o * 0.008, 0.85, 1.08), send: 0.1 })
        ? (R3.has(i) && o >= 4 && wt(e, "blade", { gain: 0.5 + o / 45, prio: 2 }),
          t.sweet && wt(e, "ring", { gain: 0.35, rate: 0.8, prio: 2, send: 0.3 }),
          a >= 150 && wt(e, "kill", { gain: 0.9, prio: 2, send: 0.25 }),
          !0)
        : !1;
    },
    blocked: (e, t) =>
      wt(e, "block", {
        gain: 0.65 + Ul((t.dmg ?? 8) / 40, 0, 0.35),
        rate: Ul(1.12 - (t.dmg ?? 8) * 0.012, 0.85, 1.1),
      }),
    powershield: Ze("power", { gain: 1.1, prio: 2, send: 0.35 }),
    reflect: Ze("reflect", { gain: 0.9, prio: 2, send: 0.3 }),
    parry: Ze("parry", { gain: 0.8, send: 0.2 }),
    clank: Ze("clank", { gain: 0.65, prio: 2, send: 0.3 }),
    break: Ze("break", { gain: 1.1, prio: 2, send: 0.35 }),
    grab: Ze("grab", { gain: 0.8 }),
    tech: (e, t) =>
      wt(e, /wall|roof/.test(t.st) ? "techwall" : "tech", { gain: 1, prio: 2, send: 0.2 }),
    down: (e, t) => wt(e, "down", { gain: 0.9 }),
    bounce: Ze("down", { gain: 0.8, rate: 1.1 }),
    ledge: Ze("ledge", { gain: 0.6 }),
    hooked: Ze("chain", { gain: 0.8, at: null }),
    boom: (e, t, n) => {
      let o = { gain: 1.1, prio: 2, send: 0.3 };
      return (n?.f?.[t.who]?.ch === "thorn" && wt(e, "stormboom", o)) || wt(e, "boom", o);
    },
    ko: (e) =>
      wt(
        e,
        "ko",
        jh(e) ? { gain: 0.9, lp: 3e3, prio: 2, send: 0.15 } : { gain: 1.2, prio: 2, send: 0.4 },
      ),
    arrowshot: (e, t, n) =>
      (n?.f?.[t.who]?.ch === "thorn" && wt(e, "stormarrow", { gain: 0.8 })) ||
      wt(e, "arrow", { gain: 0.8 }),
    bullet: Ze("pellet", { gain: 0.45, prio: 0 }),
    shotgun: Ze("shot", { gain: 0.9, rate: 0.85, send: 0.2 }),
    blast: Ze("shot", { gain: 0.8, send: 0.2 }),
    dagger: Ze("swinglight", { gain: 0.6, rate: 1.2 }),
    counter: Ze("parry", { gain: 0.6, rate: 0.84, prio: 2, send: 0.25 }),
    hookpull: Ze("chain", { gain: 0.8 }),
    firebomb: Ze("swingmid", { gain: 0.6, rate: 0.9 }),
    fireburst: Ze("boom", { gain: 0.8, rate: 1.25, prio: 2, send: 0.25 }),
    dragonslam: Ze("boom", { gain: 1, rate: 0.85, prio: 2, send: 0.25 }),
    eruption: Ze("boom", { gain: 1.1, rate: 0.75, prio: 2, send: 0.3 }),
    dragonrush: Ze("roar", { gain: 0.7, rate: 1.1, send: 0.2 }),
    moltenwings: Ze("huff", { gain: 0.9, rate: 0.9 }),
    armor: Ze("iron", { gain: 0.6, rate: 1.3 }),
    junkland: Ze("rock", { gain: 0.7 }),
    wreckingball: Ze("chain", { gain: 0.8, rate: 0.8 }),
    trapset: Ze("servo", { gain: 0.8 }),
    trapsnap: Ze("iron", { gain: 0.9, rate: 1.4, prio: 2 }),
    splat: Ze("splat", { gain: 0.7 }),
    mothdown: (e, t) => wt(e, t.big || t.struck ? "hitmid" : "hitlight", { gain: 0.7, prio: 2 }),
    hop: (e, t) =>
      wt(e, "step", { gain: t.full ? 0.45 : 0.32, prio: 0 }) &&
      wt(e, "swinglight", { gain: 0.14, rate: t.full ? 0.7 : 0.8, prio: 0 }),
    airdodge: Ze("swingmid", { gain: 0.28, rate: 1.05, prio: 0 }),
    wavedash: (e, t) =>
      wt(e, "step", { gain: 0.45 + Math.min(0.25, (t.speed || 1) * 0.08), rate: 0.8, prio: 0 }),
    fastfall: Ze("swinglight", { gain: 0.16, rate: 0.75, prio: 0 }),
    slipped: Ze("step", { gain: 0.35, rate: 1.1, prio: 0 }),
    softland: Ze("landsoft", { gain: 0.3, prio: 0 }),
    autocancel: Ze("step", { gain: 0.35, prio: 0 }),
    knock: Ze("hitlight", { gain: 0.6 }),
  },
  B3 = /^(step|landsoft|landhard|swing)/,
  j3 = /^(hit|kill|power|clank|break|boom|ko)/,
  rg = new Set([
    "ko",
    "break",
    "moltenwings",
    "eruption",
    "dragonrush",
    "blast",
    "firebomb",
    "wreckingball",
    "mothdown",
  ]),
  Bh = new Map();
function q3(e) {
  let t = zn(e)[e.st];
  if (!t?.hits?.length) return null;
  if (Bh.has(t)) return Bh.get(t);
  let n = [],
    o = -9;
  for (let a of t.hits) {
    if (a.from - o < 5 || !a.circles?.length) {
      o = a.from;
      continue;
    }
    o = a.from;
    let r = Math.max(...a.circles.map((i) => i.dmg));
    n.push({
      from: a.from,
      cue: r >= 13 ? "swinghard" : r >= 7 ? "swingmid" : "swinglight",
      gain: 0.24 + Math.min(0.24, r / 60),
    });
  }
  return (Bh.set(t, n), n);
}
var sg = {
  thorn: 1,
  kira: 1.18,
  vesper: 1.12,
  bolt: 0.92,
  drakkar: 0.76,
  nova: 1.06,
  crank: 0.82,
  gloop: 0.9,
};
Gt((e, t) => {
  t.pitch && (sg[e] = t.pitch);
});
function ig(e, t, n, o = 0) {
  let a = e.cues,
    r = a && q3(t);
  if (r && !(t.hitlag > 0 || t.charging))
    for (let i = 0; i < r.length; i++) {
      let s = r[i],
        l = s.from - t.t;
      if (!a.index[s.cue] || n.has(i) || l > 9 || l < 0) continue;
      let u = sg[t.ch] || 1,
        c = Math.max(...a.index[s.cue].map((h) => h[2])) / u;
      l * Nh > c + Nh ||
        (n.add(i),
        wt(e, s.cue, { at: e.now() + l * Nh, gain: s.gain, rate: u, prio: 1, send: 0.05, pan: o }));
    }
}
var Kl = { now: "hero" },
  mt = Math.random,
  P3 = (e, t) => Array.from({ length: e }, (n, o) => t(o)),
  In = (e) => 440 * 2 ** ((e - 69) / 12),
  lg = {
    ultimatesoft: {
      prio: 2,
      play(e) {
        let t = e.now();
        e.thump(t, 88, { to: 36, tau: 0.45, gain: 0.8, prio: 2, send: 0.3 });
        for (let [n, o, a] of [
          [38, 0, 0.34],
          [45, 0.06, 0.24],
          [50, 0.12, 0.2],
          [57, 0.18, 0.1],
        ])
          for (let r of [-4, 4])
            e.tone(t + o, In(n), {
              type: "triangle",
              dur: 0.4,
              detune: r,
              env: { a: 0.14, r: 0.7 },
              gain: a / 2,
              lp: 900,
              prio: 2,
              send: 0.5,
            });
        e.whoosh(t, {
          dir: 1,
          dur: 0.6,
          f: 200,
          span: 6,
          gain: 0.42,
          kind: "pink",
          q: 0.7,
          a: 0.25,
          prio: 2,
          send: 0.1,
        });
      },
    },
    fullburn: {
      prio: 2,
      play(e) {
        let t = e.now();
        (e.burst(t, { kind: "pink", f: 2400, q: 0.5, tau: 0.03, gain: 0.7, prio: 2, send: 0.05 }),
          e.thump(t, 150, { to: 38, tau: 0.34, gain: 1, prio: 2, hard: !0, send: 0.3 }));
        for (let n of [38, 45, 50, 57])
          e.tone(t, In(n + 5), {
            type: "sawtooth",
            to: In(n),
            tau: 0.09,
            dur: 0.32,
            env: { a: 0.006, r: 0.24 },
            gain: 0.11,
            lp: 3400,
            prio: 2,
            send: 0.5,
          });
        for (let n = 0; n < 8; n++)
          e.fm(t + 0.03 + n * 0.035, 2400 + mt() * 2600, {
            ratio: 1.41,
            index: 3,
            tau: 0.03,
            gain: 0.08,
            send: 0.4,
          });
      },
    },
    intobats: {
      prio: 2,
      play(e) {
        let t = e.now();
        e.whoosh(t, {
          dir: -1,
          dur: 0.5,
          f: 260,
          span: 5,
          gain: 0.5,
          kind: "pink",
          q: 0.8,
          a: 0.12,
          send: 0.1,
        });
        for (let n = 0; n < 15; n++) {
          let o = t + n * 0.036 + mt() * 0.014,
            a = Math.sin(((n + 1) / 16) * Math.PI),
            r = (mt() * 2 - 1) * Math.min(1, 0.2 + n / 10);
          (e.burst(o, {
            kind: "pink",
            f: 520 + mt() * 420,
            to: 300,
            q: 0.6,
            tau: 0.02,
            attack: 0.012,
            gain: (1 + mt() * 0.5) * a,
            pan: r,
            send: 0.05,
          }),
            e.thump(o, 150 + mt() * 60, { to: 90, tau: 0.018, gain: 0.3 * a, send: 0 }));
        }
        for (let n = 0; n < 5; n++)
          e.tone(t + 0.08 + mt() * 0.36, 4300 + mt() * 900, {
            type: "sine",
            to: 3300,
            tau: 0.02,
            dur: 0.02,
            env: { a: 0.004, r: 0.02 },
            gain: 0.13,
            send: 0.4,
          });
        e.tone(t, In(50), {
          type: "triangle",
          to: In(43),
          tau: 0.3,
          dur: 0.4,
          env: { a: 0.08, r: 0.3 },
          gain: 0.3,
          lp: 700,
          send: 0.4,
        });
      },
    },
    outofbats: {
      prio: 2,
      play(e) {
        let t = e.now();
        (e.whoosh(t, {
          dir: 1,
          dur: 0.15,
          f: 400,
          span: 5,
          gain: 0.7,
          kind: "pink",
          q: 1,
          send: 0.1,
        }),
          e.burst(t + 0.12, {
            kind: "pink",
            f: 700,
            to: 240,
            q: 0.7,
            tau: 0.04,
            attack: 0.008,
            gain: 1.2,
            send: 0.05,
          }));
        for (let [n, o] of [
          [0.2, 1],
          [0.235, 0.8],
        ])
          (e.burst(t + n, {
            kind: "pink",
            f: 1500,
            to: 700,
            q: 0.9,
            tau: 0.012,
            gain: 1.7 * o,
            prio: 2,
            send: 0.03,
          }),
            e.thump(t + n, 420, {
              to: 130,
              tau: 0.028,
              gain: 0.8 * o,
              type: "triangle",
              prio: 2,
              send: 0.03,
            }));
        for (let n = 0; n < 6; n++)
          e.burst(t + 0.25 + n * 0.014 + mt() * 0.008, {
            kind: "pink",
            f: 700 + mt() * 900,
            q: 1.4,
            tau: 0.007,
            gain: 0.8 - n * 0.1,
            send: 0,
          });
        e.tone(t + 0.05, In(41), {
          type: "triangle",
          to: In(38),
          tau: 0.2,
          dur: 0.2,
          env: { a: 0.04, r: 0.15 },
          gain: 0.34,
          lp: 600,
          send: 0.3,
        });
      },
    },
    lanterns: {
      prio: 2,
      play(e) {
        let t = e.now();
        ([74, 77, 81, 84, 89].forEach((n, o) => {
          (e.fm(t + o * 0.026, In(n), {
            ratio: 3.5,
            index: 1.1,
            tau: 0.24,
            gain: 0.15,
            send: 0.6,
            prio: 2,
          }),
            e.burst(t + o * 0.02, {
              f: 4400 + o * 500,
              to: 8e3,
              q: 4,
              tau: 0.045,
              attack: 0.005,
              gain: 0.34,
              pan: (o - 2) * 0.3,
              send: 0.25,
            }));
        }),
          e.whoosh(t, { dir: 1, dur: 0.24, f: 900, span: 5, gain: 0.32, kind: "white", q: 1.6 }));
      },
    },
    lanternstep: {
      prio: 2,
      play(e) {
        let t = e.now();
        (e.whoosh(t, {
          dir: -1,
          dur: 0.12,
          f: 700,
          span: 7,
          gain: 0.7,
          kind: "white",
          q: 1.4,
          prio: 2,
          send: 0.3,
        }),
          e.tone(t, In(74), {
            type: "triangle",
            to: In(86),
            tau: 0.05,
            dur: 0.07,
            env: { a: 0.05, r: 0.03 },
            gain: 0.34,
            prio: 2,
            send: 0.5,
          }),
          e.thump(t + 0.06, 240, { to: 110, tau: 0.03, gain: 0.45 }));
      },
    },
    dragonrises: {
      prio: 2,
      play(e) {
        let t = e.now();
        e.thump(t, 80, { to: 30, tau: 0.3, gain: 0.76, prio: 2, pitchTau: 0.2, send: 0.4 });
        let n = 0.05;
        for (let o = 0; o < 15; o++)
          (e.burst(t + n, {
            kind: "pink",
            f: 250 + o * 16,
            q: 2.2,
            tau: 0.02,
            attack: 0.004,
            gain: 1 + o * 0.05,
            prio: 2,
            send: 0.3,
          }),
            e.thump(t + n, 96 + o * 4, { to: 58, tau: 0.02, gain: 0.34 }),
            (n += 0.05 - o * 0.0018));
        e.whoosh(t + 0.1, { dir: 1, dur: 0.45, f: 300, span: 6, gain: 0.26, kind: "pink", q: 0.9 });
        for (let o = 0; o < 9; o++)
          e.burst(t + 0.05 + o * 0.05 + mt() * 0.02, {
            f: 900 + mt() * 1800,
            q: 1.6,
            tau: 0.01,
            gain: 0.3,
          });
      },
    },
    dragonsweeps: {
      prio: 2,
      play(e) {
        let t = e.now();
        for (let [n, o] of [
          [150, 0.2],
          [158, 0.18],
          [75, 0.2],
          [231, 0.09],
        ])
          (e.tone(t, n, {
            type: "sawtooth",
            to: n * 1.7,
            tau: 0.06,
            dur: 0.1,
            env: { a: 0.02, r: 0.05 },
            gain: o,
            lp: 1500,
            prio: 2,
            send: 0.4,
          }),
            e.tone(t + 0.11, n * 1.7, {
              type: "sawtooth",
              to: n * 0.5,
              tau: 0.36,
              dur: 0.5,
              env: { a: 0.03, r: 0.34 },
              gain: o,
              lp: 1300,
              prio: 2,
              send: 0.5,
            }));
        for (let n = 0; n < 24; n++) {
          let o = n / 24,
            a = Math.sin(((n + 2) / 26) * 3.1);
          (e.burst(t + n * 0.029, {
            kind: "pink",
            f: 820 - 430 * o,
            q: 3,
            tau: 0.013,
            attack: 0.003,
            gain: 1.3 * a,
            prio: 2,
            send: 0.35,
          }),
            e.burst(t + n * 0.029, {
              kind: "pink",
              f: 1900 - 900 * o,
              q: 3.4,
              tau: 0.01,
              attack: 0.003,
              gain: 0.8 * a,
              send: 0.3,
            }));
        }
        (e.burst(t, {
          kind: "pink",
          f: 900,
          to: 2600,
          q: 0.7,
          tau: 0.3,
          attack: 0.05,
          gain: 0.4,
          send: 0.4,
        }),
          e.thump(t + 0.08, 100, { to: 34, tau: 0.26, gain: 0.7, prio: 2 }));
      },
    },
    darkstar: {
      prio: 2,
      play(e) {
        let t = e.now();
        e.whoosh(t, {
          dir: -1,
          dur: 0.75,
          f: 200,
          span: 6,
          gain: 0.5,
          kind: "pink",
          q: 1,
          a: 0.2,
          prio: 2,
          send: 0.3,
        });
        for (let n of [-9, 9])
          e.tone(t, 130, {
            type: "triangle",
            to: 41,
            tau: 0.6,
            dur: 0.6,
            detune: n,
            env: { a: 0.12, r: 0.4 },
            gain: 0.3,
            lp: 700,
            prio: 2,
            send: 0.3,
          });
        for (let [n, o] of [
          [50, 0.06],
          [56, 0.2],
        ])
          e.tone(t + o, In(n), {
            type: "triangle",
            to: In(n - 1),
            tau: 0.6,
            dur: 0.5,
            env: { a: 0.2, r: 0.6 },
            gain: 0.13,
            lp: 1400,
            send: 0.7,
          });
      },
    },
    starburst: {
      prio: 2,
      play(e) {
        let t = e.now();
        (e.burst(t, {
          kind: "pink",
          f: 2200,
          q: 0.5,
          tau: 0.05,
          attack: 0.004,
          gain: 0.6,
          prio: 2,
          send: 0.1,
        }),
          e.thump(t, 135, {
            to: 26,
            tau: 0.7,
            gain: 1,
            prio: 2,
            hard: !0,
            pitchTau: 0.14,
            send: 0.2,
          }),
          e.burst(t, {
            kind: "pink",
            type: "lowpass",
            f: 2600,
            to: 180,
            tau: 0.5,
            gain: 0.8,
            prio: 2,
            send: 0.2,
          }),
          [86, 81, 78, 74, 69, 62].forEach((n, o) =>
            e.fm(t + 0.03 + o * 0.045, In(n), {
              ratio: 2.76,
              index: 2,
              tau: 0.3,
              gain: 0.1,
              send: 0.8,
            }),
          ));
      },
    },
    whistle: {
      prio: 2,
      play(e) {
        let t = e.now();
        for (let [n, o] of [
          [116.5, 0.2],
          [174.6, 0.2],
          [233, 0.16],
          [277.2, 0.13],
          [349.2, 0.08],
        ])
          for (let a of [-6, 6])
            e.tone(t, n, {
              type: "sawtooth",
              dur: 0.24,
              detune: a,
              env: { a: 0.03, r: 0.16 },
              gain: o * 0.6,
              lp: 950,
              prio: 2,
              send: 0.12,
            });
        e.burst(t, {
          kind: "pink",
          f: 700,
          q: 0.5,
          tau: 0.13,
          attack: 0.03,
          gain: 0.4,
          prio: 2,
          send: 0,
        });
        for (let [n, o] of [
          [0.3, 1],
          [0.37, 0.7],
        ])
          (e.thump(t + n, 190, { to: 70, tau: 0.045, gain: 0.7 * o, prio: 2, send: 0.03 }),
            e.burst(t + n, {
              kind: "pink",
              f: 1300,
              q: 0.7,
              tau: 0.014,
              gain: 1.1 * o,
              prio: 2,
              send: 0.02,
            }),
            e.fm(t + n, 310, { ratio: 2.76, index: 5, tau: 0.05, gain: 0.16 * o, send: 0.05 }));
        (e.grains(
          t,
          P3(7, (n) => [0.42 + n * 0.036 + mt() * 0.012, 0.6, 1500 + mt() * 900, 0.008]),
          { q: 1.6, prio: 2 },
        ),
          e.burst(t + 0.34, {
            kind: "pink",
            f: 1500,
            to: 420,
            q: 0.6,
            tau: 0.05,
            attack: 0.33,
            gain: 0.8,
            prio: 2,
            send: 0,
          }));
      },
    },
    scraplands: {
      prio: 2,
      play(e, t = {}) {
        let n = e.now(),
          o = t.big ? 1 : 0;
        (e.thump(n, 165 - 55 * o, {
          to: 60 - 30 * o,
          tau: 0.075 + 0.32 * o,
          gain: 0.8 + 0.15 * o,
          hard: !0,
          prio: 1 + o,
          send: 0.05 + 0.25 * o,
        }),
          e.burst(n, {
            kind: "pink",
            type: "lowpass",
            f: 1500 + 900 * o,
            to: 240,
            tau: 0.045 + 0.18 * o,
            gain: 0.7,
            send: 0.08,
          }));
        let a = o ? 0.7 : 0.85 + mt() * 0.5;
        for (let [r, i] of [
          [212, 2.76],
          [347, 3.89],
          [571, 2.13],
        ])
          e.fm(n + mt() * 0.012, r * a, {
            ratio: i,
            index: 7,
            tau: 0.09 + 0.2 * o,
            indexTau: 0.05,
            gain: 0.21 + 0.04 * o,
            send: 0.12 + 0.1 * o,
          });
        for (let r = 0; r < 5 + 6 * o; r++)
          e.fm(n + 0.06 + r * 0.045 + mt() * 0.03, 700 + mt() * 1300, {
            ratio: 2.3 + mt(),
            index: 4,
            tau: 0.02,
            gain: 0.13 * (1 - r / 14),
            send: 0.1,
          });
      },
    },
    biggrow: {
      prio: 2,
      play(e) {
        let t = e.now();
        [0, 0.12, 0.24].forEach((n, o) =>
          e.tone(t + n, 70 + o * 28, {
            type: "sawtooth",
            to: 130 + o * 55,
            tau: 0.07,
            dur: 0.1,
            env: { a: 0.01, r: 0.03 },
            gain: 0.22,
            lp: 520 + o * 240,
            prio: 2,
            send: 0.2,
          }),
        );
        for (let n = 0; n < 10; n++)
          e.tone(t + 0.05 + n * 0.032, 240 + n * 55 + mt() * 90, {
            type: "sine",
            to: 420 + n * 75,
            tau: 0.02,
            dur: 0.02,
            env: { a: 0.002, r: 0.02 },
            gain: 0.16,
            send: 0.3,
          });
        (e.thump(t + 0.36, 95, { to: 36, tau: 0.24, gain: 0.87, prio: 2, send: 0.3 }),
          e.burst(t + 0.36, { kind: "pink", f: 500, to: 220, q: 0.9, tau: 0.09, gain: 0.74 }));
      },
    },
    biggulp: {
      prio: 2,
      play(e) {
        let t = e.now();
        (e.burst(t, { kind: "pink", f: 1100, to: 300, q: 1.6, tau: 0.06, gain: 0.7 }),
          e.tone(t + 0.02, 300, {
            type: "sine",
            to: 62,
            tau: 0.13,
            dur: 0.15,
            env: { a: 0.004, r: 0.05 },
            gain: 0.6,
            lp: 800,
            prio: 2,
          }),
          e.tone(t + 0.2, 66, {
            type: "triangle",
            to: 180,
            tau: 0.09,
            dur: 0.09,
            env: { a: 0.006, r: 0.05 },
            gain: 0.6,
            lp: 700,
            prio: 2,
          }),
          e.burst(t + 0.19, { kind: "pink", f: 260, to: 620, q: 3.4, tau: 0.05, gain: 0.8 }),
          e.thump(t + 0.33, 82, { to: 34, tau: 0.17, gain: 0.9, prio: 2, send: 0.25 }));
      },
    },
    bigshrink: {
      prio: 1,
      play(e) {
        let t = e.now();
        for (let n = 0; n < 9; n++)
          e.tone(t + n * 0.034, 330 - n * 27, {
            type: "sawtooth",
            to: 250 - n * 21,
            tau: 0.016,
            dur: 0.018,
            env: { a: 0.004, r: 0.016 },
            gain: 0.3 - n * 0.012,
            lp: 900,
            send: 0.15,
          });
        (e.burst(t, { kind: "pink", f: 900, to: 260, q: 0.9, tau: 0.16, attack: 0.03, gain: 0.5 }),
          e.tone(t + 0.34, 180, {
            type: "sine",
            to: 520,
            tau: 0.03,
            dur: 0.03,
            env: { a: 0.003, r: 0.03 },
            gain: 0.4,
          }));
      },
    },
    bigspit: {
      prio: 2,
      play(e) {
        let t = e.now();
        (wt(e, "splat", { gain: 0.7, rate: 0.75, prio: 2, late: 0.05 }),
          e.thump(t, 175, { to: 33, tau: 0.3, gain: 1, prio: 2, hard: !0, send: 0.3 }),
          e.thump(t + 0.07, 110, { to: 27, tau: 0.42, gain: 0.9, prio: 2, hard: !0, send: 0.4 }),
          e.burst(t, {
            kind: "pink",
            type: "lowpass",
            f: 1500,
            to: 190,
            tau: 0.26,
            gain: 1,
            prio: 2,
            send: 0.35,
          }),
          e.tone(t, 120, {
            type: "sine",
            to: 420,
            tau: 0.07,
            dur: 0.08,
            env: { a: 0.003, r: 0.05 },
            gain: 0.42,
            send: 0.25,
          }),
          e.burst(t + 0.01, { f: 380, to: 1500, q: 1.2, tau: 0.2, gain: 0.8, send: 0.35 }),
          e.whoosh(t + 0.06, {
            dir: -1,
            dur: 0.7,
            f: 260,
            span: 6,
            gain: 0.55,
            kind: "pink",
            q: 1.1,
            send: 0.5,
          }));
        for (let n = 0; n < 9; n++)
          e.tone(t + 0.06 + n * 0.024 + mt() * 0.012, 400 + mt() * 700, {
            type: "sine",
            to: 950 + mt() * 600,
            tau: 0.02,
            dur: 0.012,
            env: { a: 0.002, r: 0.015 },
            gain: 0.2 - n * 0.015,
          });
      },
    },
  },
  cg = {
    beam(e, t, n) {
      let o = e.filter(t, "lowpass", 2200, 1.2),
        a = e.noiseSrc("white"),
        r = e.filter(t, "bandpass", 3e3, 0.8),
        i = t.node(e.ctx.createGain());
      ((i.gain.value = 0.5), (n.gain.value = 0));
      for (let d of [73.4, 73.9, 110.2, 146.8]) {
        let f = e.osc(t, "sawtooth", d),
          p = t.node(e.ctx.createGain());
        ((p.gain.value = 0.3), f.connect(p), p.connect(o), t.src(f));
      }
      (o.connect(n), a.connect(r), r.connect(i), i.connect(n), t.src(a));
      let s = e.noiseSrc("pink"),
        l = e.filter(t, "lowpass", 420, 1.4),
        u = t.node(e.ctx.createGain()),
        c = e.osc(t, "sine", 27),
        h = t.node(e.ctx.createGain());
      return (
        (u.gain.value = 2.2),
        (h.gain.value = 0.8),
        s.connect(l),
        l.connect(u),
        c.connect(h),
        h.connect(u.gain),
        u.connect(n),
        t.src(s),
        t.src(c),
        (d, f) => {
          (n.gain.setTargetAtTime(d.gain ?? 0.2, f, 0.02),
            !(f < (t.pop || 0)) &&
              ((t.pop = f + 0.018 + 0.03 * mt()),
              e.burst(f + 0.003, {
                f: 1500 + 2e3 * mt(),
                q: 1,
                tau: 0.009,
                gain: 0.6,
                pan: mt() - 0.5,
                send: 0,
              }),
              e.tone(f + 0.003, 90 + 60 * mt(), {
                type: "sawtooth",
                dur: 0.012,
                env: { a: 0.001, r: 0.02 },
                gain: 0.22,
                lp: 2400,
                send: 0,
              })));
        }
      );
    },
    pull(e, t, n) {
      let o = e.osc(t, "sawtooth", 36),
        a = e.osc(t, "sine", 54),
        r = e.filter(t, "lowpass", 180, 2),
        i = e.noiseSrc("pink"),
        s = e.filter(t, "bandpass", 300, 1.8),
        l = t.node(e.ctx.createGain()),
        u = e.osc(t, "sine", 7),
        c = t.node(e.ctx.createGain()),
        h = t.node(e.ctx.createGain());
      ((l.gain.value = 2),
        (c.gain.value = 0.3),
        (h.gain.value = 0.7),
        (n.gain.value = 0),
        o.connect(r),
        a.connect(r),
        r.connect(h),
        u.connect(c),
        c.connect(h.gain),
        h.connect(n),
        i.connect(s),
        s.connect(l),
        l.connect(n));
      for (let d of [o, a, i, u]) t.src(d);
      return (d, f) => {
        let p = d.far ?? 0;
        (n.gain.setTargetAtTime((d.gain ?? 0.3) * (0.35 + 0.65 * p), f, 0.05),
          o.frequency.setTargetAtTime(36 + 30 * p, f, 0.05),
          a.frequency.setTargetAtTime(54 + 45 * p, f, 0.05),
          r.frequency.setTargetAtTime(180 + 420 * p, f, 0.05),
          s.frequency.setTargetAtTime(300 + 1500 * p * p, f, 0.05),
          u.frequency.setTargetAtTime(7 + 9 * p, f, 0.05));
      };
    },
  },
  hg = {
    burn: ["beam", () => ({ gain: 0.36 })],
    firedragon: ["flame", (e) => ({ gain: e.st === "sweep" ? 0.36 : 0.2, big: !0 })],
    darkstar: [
      "pull",
      (e) => ({ far: Math.min(1, e.t / rr.burst), gain: e.t < rr.burst ? 0.3 : 0 }),
    ],
  };
var ug = 0.467,
  F3 = 5;
function dg(e, t, n, o = Nr) {
  let a = (e.openings ||= {}),
    r = e.ctx.currentTime;
  return Promise.all(
    [...new Set(n)].map((i) => {
      let s = a[i];
      if (s && !(s.lost !== void 0 && r - s.lost > F3)) return s.asked;
      let l = (a[i] = {});
      return (l.asked = o(e.ctx, t, `opening-${i}`).then(
        (u) => {
          l.pack = u;
        },
        () => {
          l.lost = e.ctx.currentTime;
        },
      ));
    }),
  );
}
function fg(e, t, n) {
  let o = e.openings?.[t]?.pack,
    a = o?.index.opening;
  if (!a) return !1;
  let { ctx: r } = e,
    i = r.currentTime,
    s = r.createBufferSource(),
    l = r.createGain();
  ((s.buffer = o.buf),
    (l.gain.value = n.sfx * 1.3),
    s.connect(l),
    l.connect(e.front),
    s.start(i, Math.max(0, a[0] + o.shift), a[1]),
    (s.onended = () => l.disconnect()));
  let u = (c, h, d, f, p) => {
    (c.cancelScheduledValues(i),
      c.setTargetAtTime(h * d, i, 0.018),
      c.setTargetAtTime(h, i + f, p));
  };
  return (
    u(e.bed.gain, 1, 0.04, ug + 0.1, 0.09), u(e.music.gain, n.music * 0.8, 0.2, ug + 0.45, 0.4), !0
  );
}
var qh = [0, 3, 7, 10, 5];
var W3 = [0, 2, 3, 5, 7, 9, 10],
  pg = [0, 2, 3, 5, 7, 8, 10],
  G3 = [0, 2, 3, 5, 7, 8, 11],
  mg = [0, 1, 3, 5, 7, 8, 10],
  H3 = [0, 3, 5, 7, 10],
  U3 = [0, 2, 4, 6, 7, 9, 11],
  K3 = [0, 2, 4, 5, 7, 9, 10];
var jo = {
  temple: {
    name: "Storm Temple",
    tempo: 138,
    root: 62,
    scale: W3,
    bars: [
      { chord: [0, 3, 7] },
      { chord: [0, 3, 7] },
      { chord: [5, 9, 12] },
      { chord: [0, 3, 7] },
      { chord: [10, 14, 17] },
      { chord: [5, 9, 12] },
      { chord: [7, 10, 14] },
      { chord: [0, 3, 7, 10] },
    ],
    leadBeats: 16,
    lift: 0,
    lead: [
      [0, 0, 1],
      [1, 3, 1],
      [2, 7, 1],
      [3, 10, 1],
      [4, 5, 2],
      [6, 3, 0.5],
      [6.5, 5, 0.5],
      [7, 7, 1],
      [8, 9, 1.5],
      [9.5, 7, 0.5],
      [10, 5, 1],
      [11, 3, 1],
      [12, 2, 2],
      [14, 0, 1],
      [15, -2, 0.5],
      [15.5, -3, 0.5],
    ],
    counter: [
      [4.5, 12, 0.5],
      [5, 10, 0.5],
      [5.5, 12, 1],
      [8.5, 14, 0.5],
      [9, 12, 0.5],
      [12.5, 10, 0.5],
      [13, 9, 0.5],
      [13.5, 7, 1.5],
    ],
    riff: "r.rr.rr.r.rr.f.o",
    mix: { lead: 1.2, riff: 0.85, pad: 1.35 },
    bass: "r---..r-f---t-o-",
    drums: {
      kit: "storm",
      lanes: {
        k: "1...1...1...1...",
        s: "....2.......2...",
        h: "1.1.1.1.1.1.1.1.",
        t: "..-...1...-...1-",
      },
      fill: { t: "1.1.1-1-11111-2-", s: "....2...2...2.2." },
      last: { k: "1...1..11...1..1", s: "....2..-....2.--", t: "1.-1..1.1.-1.111" },
    },
    arp: { pattern: "1...1...1...1...", octave: 0 },
    high: { pattern: "1.111.111.111.11", octave: 12 },
    banks: ["bigdrum", "tenor", "tenorhigh", "crash", "gong", "timpani", "horn"],
    inst: {
      pad: {
        type: "strings",
        bank: "cellos",
        attack: 0.12,
        release: 0.5,
        gain: 0.42,
        detune: 9,
        octave: -12,
        send: 0.5,
      },
      lead: {
        type: "solo",
        bank: "fiddle",
        legato: !0,
        soften: 3,
        gain: 0.95,
        octave: 0,
        send: 0.4,
        double: [
          {
            type: "strings",
            bank: "violins",
            legato: !0,
            detune: 6,
            octave: 0,
            send: 0.45,
            gain: 0.8,
            pan: -0.3,
          },
          {
            type: "strings",
            bank: "violins",
            legato: !0,
            last: !0,
            octave: 12,
            send: 0.5,
            gain: 0.85,
            pan: -0.15,
          },
          { type: "brass", bank: "horn", last: !0, octave: -12, send: 0.4, gain: 1, pan: 0.3 },
          { type: "brass", bank: "trumpet", octave: 0, send: 0.4, gain: 0.5, pan: 0.2 },
        ],
      },
      counter: { type: "flute", bank: "flute", octave: 12, send: 0.45, pan: 0.35 },
      bass: { type: "fbass", octave: -24 },
      riff: { type: "distsaw", bank: "cellspic", gain: 1.15, release: 0.1, octave: -12, send: 0.2 },
      arp: { type: "brass", bank: "trombone", gain: 0.9, octave: -12, send: 0.3, pan: 0.25 },
      high: {
        type: "violin",
        bank: "violspic",
        gain: 0.8,
        release: 0.1,
        octave: 12,
        send: 0.3,
        pan: -0.35,
      },
    },
  },
  castle: {
    name: "Blood Moon Keep",
    tempo: 138,
    root: 57,
    scale: G3,
    bars: [
      { chord: [0, 3, 7], beats: 3 },
      { chord: [5, 8, 12], beats: 3 },
      { chord: [7, 11, 14], beats: 3 },
      { chord: [0, 3, 7], beats: 3 },
      { chord: [0, 3, 7] },
      { chord: [8, 12, 15] },
      { chord: [7, 11, 14] },
      { chord: [0, 3, 7] },
    ],
    lift: 0,
    lead: [
      [0, 0, 1],
      [1, 3, 1],
      [2, 7, 1],
      [3, 11, 1],
      [4, 5, 1],
      [5, 3, 1],
      [6, 0, 2],
      [8, -1, 1],
      [9, 0, 3],
      [12, 0, 1],
      [13, 3, 1],
      [14, 7, 2],
      [16, 8, 1.5],
      [17.5, 7, 0.5],
      [18, 5, 2],
      [20, 11, 2],
    ],
    riff: "r.o.f.o.r.o.f.o.",
    mix: { bass: 0.65, riff: 0.72, lead: 1.25 },
    bass: "r---f---f---r---",
    drums: {
      kit: "gothic",
      lanes: {
        k: "1.....1.1...1...",
        o: "2...............",
        h: "....1...1.......",
        t: "........1.1.....",
      },
      fill: { t: "1...1.1.1.111111", k: "1.......1...1..." },
      last: { k: "1..1..1.1..1..1.", h: "1.1.2.1.1.1.2.1.", t: "......11......11" },
    },
    arp: { pattern: "1.1.1.1.1.1.1.1.", octave: 0 },
    high: { pattern: "1.11..1.1.11..1.", octave: 0 },
    banks: ["bigdrum", "tenor", "tenorhigh", "crash", "gong", "timpani", "horn"],
    inst: {
      pad: { type: "organ", octave: -12, send: 0.45 },
      lead: {
        type: "violin",
        bank: "violins",
        legato: !0,
        soften: 6,
        octave: 12,
        send: 0.5,
        double: [
          {
            type: "strings",
            bank: "fiddle",
            legato: !0,
            soften: 4,
            octave: 0,
            send: 0.45,
            gain: 0.7,
            pan: -0.3,
          },
          { type: "brass", bank: "horn", last: !0, octave: 0, send: 0.4, gain: 0.9, pan: 0.3 },
        ],
      },
      counter: { type: "choir", octave: 12, send: 0.35 },
      bass: { type: "sub", octave: -24 },
      riff: { type: "clav", octave: 0 },
      arp: {
        type: "organ",
        bank: "cellspic",
        gain: 0.9,
        release: 0.1,
        octave: -12,
        send: 0.3,
        pan: 0.25,
      },
      high: {
        type: "violin",
        bank: "violspic",
        gain: 0.75,
        release: 0.1,
        octave: 12,
        send: 0.3,
        pan: -0.35,
      },
    },
  },
  neon: {
    name: "Neon Yards",
    tempo: 132,
    root: 66,
    scale: pg,
    bars: [
      { chord: [0, 3, 7] },
      { chord: [0, 3, 7] },
      { chord: [8, 12, 15] },
      { chord: [8, 12, 15] },
      { chord: [3, 7, 10] },
      { chord: [3, 7, 10] },
      { chord: [10, 14, 17] },
      { chord: [10, 14, 17] },
    ],
    leadBeats: 16,
    lift: 12,
    lead: [
      [0, 0, 0.5],
      [0.5, 3, 0.5],
      [1, 7, 0.5],
      [1.5, 10, 0.5],
      [2, 5, 1.5],
      [3.5, 3, 0.5],
      [4, 0, 2],
      [6, -2, 1],
      [7, 0, 1],
      [8, 3, 1.5],
      [9.5, 5, 0.5],
      [10, 7, 2],
      [12, 8, 1],
      [13, 7, 1],
      [14, 5, 1],
      [15, 3, 1],
    ],
    riff: "rr.rr.rrrr.rr.oo",
    mix: { arp: 0.45, high: 0.35, riff: 0.75, lead: 1.25 },
    bass: "r-r-r-r-r-r-r-o-",
    drums: {
      kit: "electronic",
      lanes: {
        k: "1...1...1...1...",
        s: "....2.......2...",
        h: "1-1-1-1-1-1-1-1-",
        o: "..1...1...1...1.",
      },
      fill: { s: "....2.....2.2.22", h: "1-1-1-1-11111111" },
      last: { k: "1.1.1..11.1.1.11", s: "....2..-....2.-2" },
    },
    arp: { pattern: "1.1.1.1.1.1.1.1.", octave: 0 },
    high: { pattern: "1..1..1.1..1..1.", octave: 12 },
    inst: {
      pad: { type: "pad", detune: 12, octave: -12, duck: 0.45, send: 0.4 },
      lead: {
        type: "square",
        glide: 0.012,
        octave: 0,
        send: 0.25,
        double: [
          {
            type: "strings",
            bank: "violins",
            legato: !0,
            octave: 0,
            gain: 0.8,
            send: 0.45,
            pan: -0.3,
          },
          { type: "distsaw", octave: -12, gain: 0.4, send: 0.2 },
          { type: "brass", bank: "trumpet", last: !0, octave: 0, gain: 0.6, send: 0.35, pan: 0.25 },
        ],
      },
      counter: { type: "pluck", octave: 12, send: 0.35 },
      bass: { type: "fbass", octave: -24 },
      riff: { type: "distsaw", octave: -24 },
      arp: { type: "square", octave: 12, send: 0.2 },
      high: { type: "glass", octave: 12, send: 0.3 },
    },
  },
  rooftops: {
    name: "Shrine Rooftops",
    tempo: 140,
    root: 64,
    scale: H3,
    bars: [
      { chord: [0, 3, 7] },
      { chord: [0, 3, 7] },
      { chord: [3, 7, 10] },
      { chord: [5, 10, 12] },
      { chord: [0, 3, 7] },
      { chord: [3, 7, 10] },
      { chord: [10, 17, 22] },
      { chord: [0, 3, 7, 10] },
    ],
    leadBeats: 16,
    lift: 0,
    lead: [
      [0, 0, 0.75],
      [0.75, 3, 0.25],
      [1, 7, 0.5],
      [1.5, 10, 0.5],
      [2, 5, 1.5],
      [3.5, 3, 0.5],
      [4, 0, 1],
      [6, 7, 0.5],
      [6.5, 10, 0.5],
      [7, 12, 1],
      [8, 15, 0.75],
      [8.75, 12, 0.25],
      [9, 10, 1],
      [10, 7, 1.5],
      [12, 5, 1],
      [13, 3, 2],
    ],
    riff: "r.rrr.r.f.ffo.r.",
    mix: { pad: 0.5, lead: 1.45, high: 0.7, riff: 1.25, drums: 1.05 },
    bass: "r--.r-..f--.f-r-",
    drums: {
      kit: "taiko",
      lanes: {
        k: "1.1-1.1-1.1-1.1-",
        h: "..1...1...1...1.",
        s: "....2.......2..1",
        o: "2...............",
      },
      fill: { k: "1.1.1.1.11111111", s: "....2...2.2.2222" },
      last: { k: "2-1-2-1-2-1-2-11", s: "....2..1....2.12" },
    },
    arp: { pattern: "1..1..1.1..1..1.", octave: 0 },
    high: { pattern: "1..1..1.1..1..1.", octave: 12 },
    banks: ["bigdrum", "tenor", "tenorhigh", "crash", "gong", "timpani", "horn"],
    inst: {
      pad: { type: "soft", octave: -12, send: 0.5 },
      lead: {
        type: "shamisen",
        decay: 0.34,
        bank: "harp",
        release: 0.5,
        gain: 1.25,
        octave: 0,
        send: 0.35,
        double: [
          {
            type: "flute",
            bank: "flute",
            legato: !0,
            octave: 12,
            gain: 0.7,
            send: 0.45,
            pan: 0.25,
          },
          {
            type: "strings",
            bank: "violins",
            legato: !0,
            last: !0,
            octave: 12,
            gain: 0.7,
            send: 0.45,
            pan: -0.25,
          },
        ],
      },
      bass: { type: "fbass", octave: -24 },
      riff: {
        type: "shamisen",
        bank: "cellspic",
        release: 0.1,
        decay: 0.1,
        octave: -12,
        send: 0.2,
      },
      arp: { type: "pluck", decay: 0.2, octave: 12, send: 0.3 },
      high: { type: "stab", octave: 12, send: 0.3 },
    },
  },
  volcano: {
    name: "Cinder Throat",
    tempo: 124,
    root: 48,
    scale: mg,
    bars: [
      { chord: [0, 3, 7] },
      { chord: [0, 3, 7] },
      { chord: [1, 5, 8] },
      { chord: [0, 3, 7] },
      { chord: [5, 8, 12] },
      { chord: [1, 5, 8] },
      { chord: [10, 13, 17] },
      { chord: [1, 5, 8, 12] },
    ],
    leadBeats: 32,
    lift: 0,
    lead: [
      [0, 0, 1.5],
      [1.5, 3, 0.5],
      [2, 7, 1],
      [3, 10, 1],
      [4, 5, 3.5],
      [8, 8, 2],
      [10, 7, 1],
      [11, 5, 1],
      [12, 7, 3.5],
      [16, 12, 1.5],
      [17.5, 10, 0.5],
      [18, 8, 2],
      [20, 8, 2],
      [22, 5, 2],
      [24, 10, 3.5],
      [28, 13, 3.5],
    ],
    riff: "rrr.rrr.rrr.f.s.",
    mix: { pad: 0.55, bass: 0.95, riff: 0.7, lead: 1.8, arp: 0.75, drums: 0.95 },
    bass: "r---r-r-r---r-r-",
    drums: {
      kit: "cinder",
      lanes: {
        k: "1.111.1.1.111.11",
        s: "....2.......2...",
        h: "1...1...1...1...",
        t: "..............11",
      },
      fill: { s: "....2...2.2.2222", t: "1.1.1.1.11111111" },
      last: {
        k: "111.1...111.1.1.",
        s: "....2.......2..2",
        t: "......11......11",
        o: "2...............",
      },
    },
    arp: { pattern: "1.....1...1.....", octave: 0 },
    high: { pattern: "1.11..1.1.11..1.", octave: 12 },
    banks: ["bigdrum", "tenor", "tenorhigh", "crash", "gong", "timpani", "horn"],
    inst: {
      pad: { type: "choir", octave: 12, send: 0.6 },
      lead: {
        type: "horn",
        bank: "horn",
        legato: !0,
        octave: 12,
        send: 0.4,
        double: [
          { type: "brass", bank: "trombone", octave: 0, gain: 0.95, send: 0.35, pan: 0.2 },
          {
            type: "strings",
            bank: "cellos",
            legato: !0,
            octave: 0,
            gain: 0.8,
            send: 0.35,
            pan: -0.25,
          },
          { type: "distsaw", octave: 0, gain: 0.35, send: 0.15 },
          {
            type: "brass",
            bank: "trumpet",
            last: !0,
            octave: 12,
            gain: 0.7,
            send: 0.35,
            pan: -0.15,
          },
          {
            type: "strings",
            bank: "violins",
            legato: !0,
            last: !0,
            octave: 24,
            gain: 0.8,
            send: 0.5,
            pan: -0.3,
          },
        ],
      },
      bass: { type: "fbass", octave: -12 },
      riff: { type: "distsaw", octave: -12 },
      arp: { type: "stab", bank: "trombone", gain: 1, octave: 0, send: 0.3, pan: 0.25 },
      high: {
        type: "stab",
        bank: "violspic",
        gain: 0.85,
        release: 0.1,
        octave: 24,
        send: 0.3,
        pan: -0.35,
      },
    },
  },
  asteroids: {
    name: "Ring Drift",
    tempo: 136,
    root: 67,
    scale: U3,
    bars: [
      { chord: [0, 4, 7, 11] },
      { chord: [2, 6, 9] },
      { chord: [0, 4, 7, 11] },
      { chord: [7, 11, 14] },
      { chord: [9, 12, 16] },
      { chord: [2, 6, 9] },
      { chord: [7, 11, 14] },
      { chord: [0, 4, 7, 11] },
    ],
    leadBeats: 16,
    lift: 0,
    lead: [
      [0, 0, 1],
      [1, 4, 1],
      [2, 7, 1],
      [3, 11, 1],
      [4, 6, 2],
      [6, 4, 1],
      [7, 2, 1],
      [8, 0, 2],
      [10, 7, 1],
      [11, 9, 1],
      [12, 11, 2],
      [14, 9, 1],
      [15, 7, 1],
    ],
    riff: "rrorrrorrrorfrfo",
    mix: { arp: 0.5, riff: 0.85, high: 0.5, lead: 1.35 },
    bass: "r-.r-.r-..r-.o-.",
    drums: {
      kit: "orbit",
      lanes: { k: "1...1...1...1...", h: "..1...1...1...1.", s: "....2.......2..." },
      fill: { h: "....1...1...1.1.", s: "........1...1.1." },
      last: { k: "1.1.1..11.1.1.11", s: "....2..-....2-22", h: "1-1-1-1-1-1-1-1-" },
    },
    arp: { pattern: "1..1..1.........", octave: 0 },
    high: { pattern: "1..1..1.1..1..1.", octave: 12 },
    inst: {
      pad: { type: "pad", detune: 7, octave: -12, send: 0.6 },
      lead: {
        type: "square",
        bank: "oboe",
        legato: !0,
        soften: 4,
        octave: 0,
        send: 0.5,
        double: [
          {
            type: "strings",
            bank: "violins",
            legato: !0,
            octave: 0,
            gain: 0.8,
            send: 0.55,
            pan: -0.3,
          },
          {
            type: "brass",
            bank: "horn",
            legato: !0,
            last: !0,
            octave: -12,
            gain: 0.9,
            send: 0.45,
            pan: 0.3,
          },
        ],
      },
      counter: { type: "marimba", octave: 12, send: 0.35 },
      bass: { type: "fbass", octave: -24 },
      riff: { type: "distsaw", octave: -24 },
      arp: { type: "fmbell", octave: 12, send: 0.5 },
      high: { type: "glass", octave: 12, send: 0.5 },
    },
  },
  scrapyard: {
    name: "The Heap",
    tempo: 122,
    root: 58,
    scale: K3,
    bars: [
      { chord: [0, 4, 7, 10] },
      { chord: [0, 4, 7, 10] },
      { chord: [10, 14, 17] },
      { chord: [5, 9, 12] },
      { chord: [0, 4, 7, 10] },
      { chord: [7, 10, 14] },
      { chord: [10, 14, 17] },
      { chord: [0, 4, 7, 10] },
    ],
    leadBeats: 16,
    lift: 0,
    lead: [
      [0, 0, 0.5],
      [0.75, 4, 0.25],
      [1, 7, 0.5],
      [1.5, 10, 0.5],
      [2, 5, 1],
      [3.5, 4, 0.5],
      [4, 0, 1],
      [5.5, -2, 0.5],
      [6, 0, 1.5],
      [8, 4, 0.5],
      [8.5, 5, 0.5],
      [9, 7, 1],
      [10, 9, 0.5],
      [10.5, 7, 0.5],
      [11, 5, 1],
      [12, 0, 2],
    ],
    swing: 0.16,
    riff: "r..r..s.o..r.sf.",
    mix: { drums: 0.8, lead: 1.15 },
    bass: "r-.r..o-.r-s..f-",
    drums: {
      kit: "metal",
      lanes: {
        k: "1..1..1...1..1..",
        s: "....2.......2...",
        h: "1.1-1.1-1.1-1.1-",
        t: ".......1.......1",
      },
      fill: { t: "1.1.1.1.11111111", s: "....2...2.2.2..." },
      last: { k: "1..11.1.1.11.1.1", s: "....2..-..-.2.-2" },
    },
    arp: { pattern: "1..1..1...1..1..", octave: 0 },
    high: { pattern: "1.1.1.1.1.1.1.1.", octave: 12 },
    inst: {
      pad: { type: "horn", octave: -12, send: 0.35 },
      lead: {
        type: "clav",
        bank: "clarinet",
        attack: 0.006,
        octave: 0,
        send: 0.25,
        double: [
          {
            type: "brass",
            bank: "trumpetvib",
            soften: 4,
            octave: 0,
            gain: 0.7,
            send: 0.25,
            pan: 0.2,
          },
          { type: "brass", bank: "trombone", octave: -12, gain: 0.75, send: 0.25, pan: -0.25 },
        ],
      },
      bass: { type: "fbass", octave: -24 },
      riff: { type: "distsaw", octave: -12 },
      arp: { type: "stab", octave: 0, send: 0.2 },
      high: { type: "horn", octave: 12, send: 0.3 },
    },
  },
  swamp: {
    name: "Glowcap Marsh",
    tempo: 128,
    root: 56,
    scale: mg,
    bars: [
      { chord: [0, 3, 7] },
      { chord: [1, 5, 8] },
      { chord: [0, 3, 7] },
      { chord: [10, 13, 17] },
      { chord: [5, 8, 12] },
      { chord: [0, 3, 7] },
      { chord: [1, 5, 8] },
      { chord: [0, 3, 7, 10] },
    ],
    leadBeats: 16,
    lift: 0,
    lead: [
      [0, 0, 0.75],
      [0.75, 3, 0.25],
      [1, 7, 0.75],
      [1.75, 10, 0.75],
      [2.5, 5, 1],
      [4, 3, 0.5],
      [4.5, 1, 0.5],
      [5, 0, 1.5],
      [8, 7, 0.75],
      [8.75, 8, 0.25],
      [9, 10, 1],
      [10, 8, 0.5],
      [10.5, 7, 1],
      [12, 5, 0.75],
      [12.75, 3, 0.75],
      [13.5, 0, 1.5],
    ],
    swing: 0.24,
    riff: "r..r..f.r..s.rf.",
    mix: { arp: 0.75, high: 0.7, lead: 1.5, riff: 1.05, pad: 0.6 },
    bass: "r-.r..f-r-.r..s-",
    drums: {
      kit: "marsh",
      lanes: {
        k: "1..1..1...1..1..",
        s: "....2.......2...",
        h: "..-...-...-...-.",
        o: ".......1........",
        t: "......1..1....11",
      },
      fill: { t: "1..1..1.1.1.1111", s: "....2...2...2.2." },
      last: {
        k: "1.11..1.1.11..11",
        s: "....2..1....2.12",
        t: "..1..1.1..1..1.1",
        o: "...1.......1....",
      },
    },
    arp: { pattern: "....1.1.....1.11", octave: 0 },
    high: { pattern: "1..1..1.1..1..1.", octave: 12 },
    inst: {
      pad: { type: "pad", detune: 14, octave: -12, send: 0.5 },
      lead: {
        type: "reed",
        bank: "clarinet",
        legato: !0,
        octave: 0,
        send: 0.3,
        double: [
          {
            type: "brass",
            bank: "bassoon",
            legato: !0,
            octave: -12,
            gain: 0.8,
            send: 0.4,
            pan: -0.25,
          },
          {
            type: "strings",
            bank: "cellos",
            legato: !0,
            octave: -12,
            gain: 0.75,
            send: 0.35,
            pan: 0.25,
          },
        ],
      },
      bass: { type: "fbass", octave: -24 },
      riff: { type: "croakbass", octave: -12 },
      arp: { type: "marimba", octave: 12, send: 0.35 },
      high: { type: "stab", octave: 12, send: 0.35 },
    },
  },
  menu: {
    name: "Title",
    tempo: 92,
    root: 62,
    scale: pg,
    bars: [
      { chord: [0, 7, 12, 15] },
      { chord: [8, 12, 15] },
      { chord: [3, 10, 15] },
      { chord: [10, 14, 17] },
      { chord: [0, 7, 12, 15] },
      { chord: [8, 12, 15] },
      { chord: [5, 12, 15, 20] },
      { chord: [7, 10, 14] },
      { chord: [8, 12, 15] },
      { chord: [10, 14, 17] },
      { chord: [0, 7, 12, 15] },
      { chord: [3, 10, 15] },
      { chord: [8, 12, 15] },
      { chord: [5, 12, 15] },
      { chord: [10, 14, 17] },
      { chord: [0, 7, 12] },
    ],
    lift: 0,
    layers: {
      calm: { pad: 0.9, lead: 1, counter: 0.7, bass: 0.55, drums: 0.8, arp: 0.5, high: 0.4 },
    },
    enter: { bass: 4, arp: 4, high: 8, drums: 7, double: 8 },
    lead: [
      [0, 0, 1],
      [1, 3, 1],
      [2, 7, 1.5],
      [3.5, 10, 0.5],
      [4, 5, 1.5],
      [5.5, 3, 0.5],
      [6, 5, 1],
      [7, 7, 1],
      [8, 10, 2],
      [10, 7, 1],
      [11, 3, 1],
      [12, 2, 3],
      [15, -2, 1],
      [16, 0, 1],
      [17, 3, 1],
      [18, 7, 1],
      [19, 12, 1],
      [20, 10, 1.5],
      [21.5, 8, 0.5],
      [22, 7, 1],
      [23, 8, 1],
      [24, 5, 2],
      [26, 8, 1],
      [27, 7, 0.5],
      [27.5, 5, 0.5],
      [28, 7, 3.5],
      [32, 12, 1.5],
      [33.5, 10, 0.5],
      [34, 12, 1],
      [35, 15, 1],
      [36, 14, 2],
      [38, 10, 1],
      [39, 14, 1],
      [40, 12, 1.5],
      [41.5, 10, 0.5],
      [42, 7, 2],
      [44, 10, 1],
      [45, 7, 1],
      [46, 3, 1],
      [47, 7, 1],
      [48, 8, 1.5],
      [49.5, 7, 0.5],
      [50, 8, 1],
      [51, 10, 1],
      [52, 12, 2],
      [54, 10, 1],
      [55, 8, 1],
      [56, 7, 1],
      [57, 10, 1],
      [58, 5, 1],
      [59, 2, 1],
      [60, 0, 3.5],
    ],
    counter: [
      [13, 5, 0.5],
      [13.5, 7, 0.5],
      [14, 10, 1],
      [29, 2, 0.5],
      [29.5, 5, 0.5],
      [30, 7, 0.5],
      [30.5, 10, 0.5],
      [31, 14, 1],
      [32, 3, 2],
      [34, 8, 2],
      [36, 5, 2],
      [38, 2, 2],
      [40, 3, 2],
      [42, 0, 2],
      [44, 3, 2],
      [46, 7, 2],
      [48, 3, 2],
      [50, 0, 2],
      [52, 5, 2],
      [54, 8, 2],
      [56, 5, 2],
      [58, 10, 2],
      [61, 3, 0.5],
      [61.5, 7, 0.5],
      [62, 12, 2],
    ],
    riff: "r.f.o.f.r.f.o.f.",
    mix: { lead: 1.35, pad: 0.85 },
    bass: "r-------f---r---",
    drums: {
      kit: "storm",
      lanes: { k: "1.......-.1.....", t: "........1.....--" },
      fill: { k: "1.......1.......", t: "....-.-.1.1.1111", o: "2..............." },
    },
    arp: { pattern: "1.1.1.1.1.1.1.1.", octave: 0 },
    high: { pattern: "1.1.1.1.1.1.1.1.", octave: 0 },
    banks: ["bigdrum", "crash", "timpani", "gong", "tenor", "tenorhigh"],
    inst: {
      pad: {
        type: "strings",
        bank: "cellos",
        attack: 0.3,
        release: 0.7,
        gain: 0.5,
        detune: 10,
        octave: -12,
        send: 0.6,
      },
      lead: {
        type: "horn",
        bank: "horn",
        legato: !0,
        soften: 4,
        gain: 0.85,
        octave: -12,
        send: 0.65,
        double: [
          {
            type: "strings",
            bank: "violins",
            legato: !0,
            octave: 12,
            gain: 0.95,
            send: 0.5,
            pan: -0.25,
          },
          {
            type: "strings",
            bank: "fiddle",
            legato: !0,
            octave: 0,
            gain: 0.6,
            send: 0.45,
            pan: 0.15,
          },
        ],
      },
      counter: {
        type: "flute",
        bank: "trombone",
        legato: !0,
        octave: -12,
        send: 0.5,
        pan: 0.3,
        gain: 0.7,
      },
      bass: { type: "strings", bank: "cellos", octave: -24, gain: 0.8, send: 0.3 },
      riff: { type: "pluck", decay: 0.2, octave: 0 },
      arp: { type: "soft", bank: "cellspic", gain: 0.6, octave: -12, send: 0.4, pan: 0.25 },
      high: {
        type: "violin",
        bank: "violspic",
        gain: 0.55,
        release: 0.1,
        octave: 0,
        send: 0.45,
        pan: -0.35,
      },
    },
  },
};
var Y3 = { ooh: 360, cheer: 420, chant: 1500 };
function gg() {
  let e = {},
    t = [0, 0, 0, 0],
    n = [3, 3],
    o = null,
    a = !1,
    r = -1,
    i = (l, u) => u - (e[l] ?? -1e9) >= Y3[l],
    s = () => {
      ((e = {}), (t = [0, 0, 0, 0]), (n = [3, 3]), (a = !1));
    };
  return {
    note(l, u) {
      if (!u?.stocks || u.film) return [];
      let c = u.frame,
        h = Math.max(...u.stocks) === 1;
      if (l.type === "hit" && (l.kb ?? 0) >= 150 && !h && !u.over && i("ooh", c))
        return ((e.ooh = c), [{ name: "ooh" }]);
      if (l.type !== "ko") return [];
      let d = 1 - l.who,
        f = [{ name: "roar" }];
      return (
        (o = l.who),
        (t[l.who] = 0),
        u.f.length > 2 ||
          (n[d] < 0 &&
            u.stocks[d] === u.stocks[l.who] &&
            !u.over &&
            i("chant", c) &&
            ((e.chant = c), f.push({ name: "chant", late: 1.7, who: d })),
          (n[d] = Math.min(0, u.stocks[d] - u.stocks[l.who])),
          (n[l.who] = Math.min(0, u.stocks[l.who] - u.stocks[d]))),
        f
      );
    },
    look(l) {
      if (!l?.stocks || l.film) return [];
      (l.frame < r && s(), (r = l.frame));
      let u = [];
      return l.over && !a
        ? ((a = !0), [{ name: "win" }])
        : (l.over ||
            ((a = !1),
            l.f.forEach((c, h) => {
              c.air && c.y < -14
                ? t[h]++
                : (!c.air || c.st === "catch" || c.st === "ledge") &&
                  (t[h] >= 25 &&
                    c.pct >= 50 &&
                    c.st !== "revive" &&
                    i("cheer", l.frame) &&
                    ((e.cheer = l.frame), u.push({ name: "cheer" })),
                  (t[h] = 0));
            })),
          u);
    },
    get hush() {
      let l = o;
      return ((o = null), l);
    },
  };
}
var Ph = 30,
  ct = Math.random,
  yg = (e, t) => {
    for (let n = 0; n < e; n++) t(n);
  },
  Yl = (e, t) => Array.from({ length: e }, (n, o) => t(o)),
  _3 = {
    bolt: [{ type: "templebell" }, { type: "thunder", stage: !0 }],
    dark: [{ type: "gutter" }, { type: "snuff" }],
    train: [{ type: "trainhorn" }],
    tiles: [null, { type: "tileslide" }],
    heat: [{ type: "floorcrack" }, { type: "floorburst" }],
    crane: [{ type: "cranealarm" }],
    light: [{ type: "lifting" }, { type: "afloat" }],
    springs: [{ type: "capswell" }, { type: "captaut" }],
  };
function wg(e) {
  if (e.type === "zap") return { type: e.saved ? "blocked" : "knock", who: e.who, dmg: 7 };
  if (e.type === "burn") return { type: "scorch", who: e.who };
  let t = e.type === "quirk" && _3[e.id]?.[e.on ? 1 : 0];
  return t ? { who: -1, x: 0, y: 0, ...t } : null;
}
function bg(e) {
  let t = e.quirk && !e.over ? os(e) : null;
  return t
    ? t.id === "tiles" && t.t < 0
      ? { type: "tilerattle", who: -1, k: 1 + t.t / V0.warn }
      : t.id === "bolt" && t.t < 0
        ? { type: "stormgather", who: -1, k: 1 + t.t / V0.warn }
        : t.id === "train" && t.t >= 0 && t.left > Ph
          ? {
              type: "trainpass",
              who: -1,
              k: Math.min(ad(t), (t.left - Ph) / 45),
              u: t.t / (od.frames - Ph),
            }
          : t.id === "crane" && t.t >= 0
            ? {
                type: "cranemotor",
                who: -1,
                u: t.t / Ri.frames,
                lifting: t.t < Ri.lift || t.left < Ri.lift,
                left: t.left,
              }
            : t.id === "light" && t.left <= 60
              ? { type: "settling", who: -1 }
              : t.id === "springs" && t.left <= 24
                ? { type: "capsink", who: -1 }
                : null
    : null;
}
function Fh(e, t, n, { gain: o, send: a = 0.4, prio: r = 1, attack: i = 0.002 }) {
  let s = Math.max(...n.map((u) => u[2])) * 5,
    l = e.voice(t, t + s, e.sfx, { prio: r, send: a });
  if (l) {
    l.g.gain.value = o;
    for (let [u, c, h] of n) {
      let d = e.osc(l, "sine", u),
        f = l.node(e.ctx.createGain());
      (e.decay(f.gain, t, c, h, i), d.connect(f), f.connect(l.g), l.src(d));
    }
    l.done();
  }
}
var kg = (e, t, n) => {
    let o = 0.7 + ct() * 0.6,
      a = ct() - 0.5;
    (e.burst(t, { kind: "pink", f: 1900 * o, q: 0.7, tau: 0.009, gain: 0.9 * n, pan: a, send: 0 }),
      e.burst(t + 0.004, {
        kind: "pink",
        f: 850 * o,
        q: 0.6,
        tau: 0.022,
        attack: 0.004,
        gain: 0.9 * n,
        pan: a,
        send: 0,
      }));
  },
  xg = (e, t, n, o = 0.12) =>
    e.burst(t, {
      kind: "pink",
      f: 480 + ct() * 300,
      to: 340,
      q: 0.6,
      tau: o / 2,
      attack: o,
      gain: 0.8 * n,
      pan: ct() - 0.5,
      send: 0,
    }),
  vg = (e, t, n) => {
    let o = 0.85 + ct() * 0.3;
    (e.burst(t, { f: 1750 * o, q: 3, tau: 0.013, gain: 0.5 * n, prio: 0, send: 0.15 }),
      e.burst(t + 0.006, {
        kind: "pink",
        f: 520 * o,
        q: 1.4,
        tau: 0.018,
        gain: 0.55 * n,
        prio: 0,
      }));
  },
  V3 = (e, t, n) => {
    (Fh(
      e,
      t,
      [
        [233, 0.7, 0.1],
        [371, 0.6, 0.12],
        [642, 0.5, 0.09],
        [1033, 0.32, 0.05],
        [1570, 0.16, 0.03],
      ],
      { gain: 0.3 * n, send: 0.25, attack: 0.001 },
    ),
      e.burst(t, { kind: "pink", f: 900, q: 0.8, tau: 0.016, gain: 0.7 * n }));
  },
  J3 = (e, t, n) => {
    (e.burst(t, { type: "highpass", f: 1900, tau: 0.01, gain: 0.55 * n, send: 0.25 }),
      e.burst(t + 0.004, {
        kind: "pink",
        f: 620,
        to: 260,
        q: 0.9,
        tau: 0.05,
        gain: 0.9 * n,
        send: 0.2,
      }),
      e.thump(t, 125, { to: 52, tau: 0.07, gain: 0.55 * n }));
  },
  Sg = {
    templebell: {
      prio: 1,
      play(e) {
        let t = e.now();
        [
          [0, 147, 0.8],
          [0.8, 175, 0.95],
          [1.34, 220, 1.1],
        ].forEach(([n, o, a]) => {
          (Fh(
            e,
            t + n,
            [
              [o / 2, 0.5, 0.34],
              [o, 0.8, 0.32],
              [o * 1.006, 0.5, 0.32],
              [o * 1.2, 0.5, 0.26],
              [o * 1.5, 0.3, 0.2],
              [o * 2, 0.8, 0.22],
              [o * 2.67, 0.36, 0.14],
              [o * 3.01, 0.3, 0.11],
              [o * 4.17, 0.26, 0.07],
              [o * 5.43, 0.18, 0.05],
            ],
            { gain: 0.19 * a, send: 0.25 },
          ),
            e.burst(t + n, {
              kind: "pink",
              f: 760,
              q: 0.8,
              tau: 0.028,
              gain: 0.55 * a,
              send: 0.2,
            }));
        });
      },
    },
    stormgather: { prio: 1, held: !0, play() {} },
    gutter: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.swell(t, { dur: 1.3, f: 240, to: 420, q: 0.5, gain: 0.24, send: 0.02 }),
          [0.55, 0.95, 1.28, 1.54, 1.75].forEach((n, o) => {
            let a = (o % 2 ? 1 : -1) * (0.7 - 0.13 * o);
            (e.burst(t + n, {
              kind: "pink",
              f: 900 - 90 * o,
              to: 330,
              q: 0.45,
              tau: 0.07,
              attack: 0.05,
              gain: 0.85,
              pan: a,
              send: 0,
            }),
              e.thump(t + n + 0.05, 150 - 12 * o, {
                to: 62,
                tau: 0.06,
                gain: 0.15 + 0.02 * o,
                send: 0,
              }));
          }),
          e.burst(t + 1.35, {
            kind: "pink",
            f: 220,
            to: 520,
            q: 0.5,
            tau: 0.03,
            attack: 0.58,
            gain: 0.45,
            send: 0,
          }));
      },
    },
    snuff: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.thump(t, 104, { to: 38, tau: 0.26, gain: 0.56, send: 0.1, pitchTau: 0.1 }),
          e.thump(t, 205, { to: 96, tau: 0.06, gain: 0.3, type: "triangle", send: 0 }),
          e.burst(t, {
            kind: "pink",
            f: 560,
            to: 180,
            q: 0.5,
            tau: 0.14,
            attack: 0.006,
            gain: 0.6,
            send: 0.04,
          }));
      },
    },
    relight: {
      prio: 1,
      play(e) {
        let t = e.now();
        [0, 0.2, 0.36].forEach((n, o) =>
          e.burst(t + n, {
            kind: "pink",
            type: "lowpass",
            f: 420 + 90 * o,
            q: 0.5,
            tau: 0.16,
            attack: 0.12,
            gain: 0.5,
            pan: (o - 1) * 0.4,
            send: 0,
          }),
        );
        for (let [n, o, a] of [
          [220, 0.05, 0.13],
          [329.6, 0.22, 0.1],
          [440, 0.38, 0.06],
        ])
          e.tone(t + o, n, {
            type: "sine",
            dur: 0.2,
            env: { a: 0.25, r: 0.9 },
            gain: a * 0.6,
            send: 0.3,
          });
      },
    },
    trainhorn: {
      prio: 1,
      play(e) {
        let t = e.now();
        for (let [n, o, a] of [
          [0, 0.24, 0.8],
          [0.4, 0.85, 1],
        ]) {
          let r = e.voice(t + n, t + n + o + 0.7, e.sfx, { send: 0.6 });
          if (!r) continue;
          let i = e.filter(r, "lowpass", 600, 0.5, { to: 900, tau: 0.15 });
          for (let s of [185, 277.2, 349.2])
            for (let l of [-3, 3]) {
              let u = e.osc(r, "triangle", s * 0.985, { to: s, tau: 0.06, detune: l });
              (u.connect(i), r.src(u));
            }
          (i.connect(r.g), e.adsr(r.g.gain, t + n, 0.066 * a, { a: 0.07, r: 0.45 }, o), r.done());
        }
      },
    },
    trainpass: {
      prio: 1,
      held: !0,
      play(e) {
        e.whoosh(e.now(), { dir: 1, dur: 0.7, f: 260, span: 4, gain: 0.26, a: 0.35, send: 0.3 });
      },
    },
    tilerattle: {
      prio: 1,
      held: !0,
      play(e) {
        (kg(e, e.now(), 0.7), xg(e, e.now() + 0.03, 0.5, 0.12));
      },
    },
    tileslide: {
      prio: 1,
      play(e) {
        let t = e.now(),
          n = Yl(9, (a) => 0.03 + a * 0.06 + ct() * 0.04),
          o = Yl(6, (a) => 0.62 + a * 0.08 + ct() * 0.03);
        (e.burst(t, {
          kind: "pink",
          f: 900,
          to: 420,
          q: 0.6,
          tau: 0.2,
          attack: 0.14,
          gain: 0.6,
          send: 0,
        }),
          e.grains(
            t,
            n.map((a, r) => [a, 0.63 - 0.03 * r, 1500 + ct() * 1e3, 0.009]),
            { q: 0.7, pan: -0.3 },
          ),
          e.grains(
            t,
            n.map((a, r) => [a + 0.004, 0.63 - 0.03 * r, 650 + ct() * 450, 0.02]),
            { q: 0.6, pan: 0.2 },
          ),
          e.grains(
            t,
            o.map((a, r) => [a, 0.75 - 0.09 * r, 1700 + ct() * 700, 0.02]),
            { q: 0.6, pan: 0.2, send: 0.02 },
          ),
          e.grains(
            t,
            o.map((a, r) => [a, 0.65 - 0.08 * r, 500, 0.034]),
            { q: 0.6, rise: 0.5, pan: -0.2, send: 0.02 },
          ));
        for (let a of [0, 2, 4])
          e.thump(t + o[a], 150 - 8 * a, { to: 80, tau: 0.03, gain: 0.32 - 0.05 * a, send: 0 });
        e.grains(
          t,
          Yl(14, (a) => [
            0.65 + a * 0.045 + ct() * 0.02,
            0.4 - 0.025 * a,
            1300 + ct() * 1200,
            0.007,
          ]),
          { q: 0.8 },
        );
      },
    },
    floorcrack: {
      prio: 1,
      play(e) {
        let t = e.now();
        ([
          [0, 0.62],
          [0.42, 0.5],
          [0.5, 0.62],
          [0.95, 0.68],
          [1.02, 0.5],
          [1.42, 0.8],
          [1.49, 0.6],
          [1.57, 0.7],
        ].forEach(([n, o]) => J3(e, t + n, o)),
          e.burst(t, {
            kind: "white",
            f: 1900,
            to: 4300,
            q: 0.9,
            tau: 0.45,
            attack: 1.3,
            gain: 0.13,
          }));
      },
    },
    floorburst: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.burst(t, { kind: "pink", f: 760, to: 300, q: 0.8, tau: 0.05, gain: 0.75 }),
          e.thump(t, 92, { to: 36, tau: 0.27, gain: 0.52, send: 0.25 }),
          e.burst(t + 0.02, {
            kind: "pink",
            type: "lowpass",
            f: 900,
            to: 260,
            q: 0.7,
            tau: 0.2,
            attack: 0.03,
            gain: 0.46,
          }),
          e.burst(t + 0.03, {
            kind: "white",
            f: 2200,
            to: 1e3,
            q: 0.7,
            tau: 0.32,
            attack: 0.07,
            gain: 0.12,
            send: 0.25,
          }),
          yg(8, (n) =>
            e.burst(t + 0.14 + n * 0.075 + ct() * 0.04, {
              kind: "pink",
              f: 1100 + ct() * 800,
              q: 0.9,
              tau: 0.01,
              gain: 0.34 - 0.03 * n,
            }),
          ));
      },
    },
    cranealarm: {
      prio: 1,
      play(e) {
        let t = e.now();
        yg(4, (a) => V3(e, t + a * 0.48, 0.9 + 0.07 * a));
        let n = Yl(8, (a) => 0.15 + a * 0.22 + ct() * 0.04),
          o = 0.9 + ct() * 0.2;
        (e.grains(
          t,
          n.map((a, r) => [a, 0.13 + 0.02 * r, 1750 * o, 0.013]),
          { kind: "white", q: 3 },
        ),
          e.grains(
            t,
            n.map((a, r) => [a + 0.006, 0.14 + 0.02 * r, 520 * o, 0.018]),
            { q: 1.4 },
          ));
      },
    },
    cranemotor: {
      prio: 1,
      held: !0,
      play(e) {
        let t = e.now();
        (Tg(e, t, 1.1), [0.1, 0.15, 0.22].forEach((n, o) => vg(e, t + n, 0.8 - 0.2 * o)));
      },
    },
    lifting: {
      prio: 1,
      play(e) {
        let t = e.now();
        for (let [n, o, a] of [
          [146.8, 0, 0.14],
          [220, 0.4, 0.12],
          [293.7, 0.8, 0.1],
          [440, 1.2, 0.065],
        ])
          for (let r of [-6, 6])
            e.tone(t + o, n * 0.97, {
              type: "sine",
              to: n,
              tau: 0.5,
              dur: 1.75 - o,
              detune: r,
              env: { a: 0.3, r: 0.5 },
              gain: a * 0.7,
              send: 0.35,
            });
      },
    },
    afloat: {
      prio: 1,
      play(e) {
        let t = e.now();
        e.thump(t, 84, { to: 118, tau: 0.13, gain: 0.34, pitchTau: 0.25, send: 0.05 });
        for (let n of [220, 293.7, 440, 587.3])
          e.tone(t, n * 0.94, {
            type: "sine",
            to: n,
            tau: 0.18,
            dur: 0.25,
            env: { a: 0.05, r: 1 },
            gain: 0.1,
            send: 0.4,
          });
      },
    },
    settling: {
      prio: 1,
      held: !0,
      play(e) {
        let t = e.now();
        for (let [n, o] of [
          [440, 0.07],
          [293.7, 0.11],
          [220, 0.13],
        ])
          e.tone(t, n, {
            type: "sine",
            to: n / 2,
            tau: 0.95,
            dur: 0.75,
            env: { a: 0.2, r: 0.25 },
            gain: o,
            send: 0.3,
          });
        e.thump(t + 0.95, 96, { to: 48, tau: 0.09, gain: 0.45, send: 0.03 });
      },
    },
    capswell: {
      prio: 1,
      play(e) {
        let t = e.now(),
          n = [];
        for (let o = 0; o < 1.85;) {
          let a = o / 1.85;
          (n.push([o, (0.9 + 0.2 * a) * (0.6 + 0.4 * ct()), 420 + 420 * a + ct() * 90, 0.011]),
            (o += (0.115 - 0.075 * a) * (0.7 + 0.6 * ct())));
        }
        (e.grains(t, n, { q: 2.4, send: 0.02 }),
          e.burst(t, {
            kind: "pink",
            type: "lowpass",
            f: 160,
            to: 380,
            q: 0.8,
            tau: 0.06,
            attack: 1.85,
            gain: 1.1,
            send: 0,
          }));
      },
    },
    captaut: {
      prio: 1,
      play(e) {
        let t = e.now();
        for (let [n, o] of [
          [0, 1],
          [0.09, 0.7],
        ])
          (e.thump(t + n, 235 - 300 * n, {
            to: 128,
            tau: 0.075,
            gain: 0.55 * o,
            type: "triangle",
            send: 0.05,
          }),
            e.burst(t + n, {
              kind: "pink",
              f: 620,
              q: 0.8,
              tau: 0.018,
              gain: 0.7 * o,
              send: 0.02,
            }));
      },
    },
    capsink: {
      prio: 1,
      held: !0,
      play(e) {
        let t = e.now();
        (e.tone(t, 210, {
          type: "triangle",
          to: 110,
          tau: 0.38,
          dur: 0.3,
          env: { a: 0.05, r: 0.12 },
          gain: 0.14,
          lp: 500,
          send: 0.05,
        }),
          e.burst(t, {
            kind: "pink",
            f: 800,
            to: 300,
            q: 0.6,
            tau: 0.13,
            attack: 0.05,
            gain: 0.55,
            send: 0,
          }));
      },
    },
  };
function Tg(e, t, n) {
  (Fh(
    e,
    t,
    [
      [196, 0.8, 0.1],
      [311, 0.6, 0.13],
      [523, 0.5, 0.1],
      [881, 0.4, 0.07],
      [1430, 0.3, 0.05],
    ],
    { gain: 0.26 * n, send: 0.35, attack: 0.001 },
  ),
    e.thump(t, 120, { to: 48, tau: 0.11, gain: 0.46 * n, send: 0.2 }),
    e.burst(t, { f: 2100, q: 0.8, tau: 0.02, gain: 0.34 * n }));
}
var Cg = {
    tilerattle(e, t, n) {
      let o = e.noiseSrc("pink"),
        a = e.filter(t, "lowpass", 120, 0.8);
      return (
        o.connect(a),
        a.connect(n),
        t.src(o),
        (r, i) => {
          if (
            (n.gain.setTargetAtTime(0.08 + 0.42 * r.k * r.k, i, 0.06),
            a.frequency.setTargetAtTime(110 + 130 * r.k, i, 0.06),
            i < (t.pop || 0))
          )
            return;
          let s = !t.two && ct() < 0.4;
          ((t.two = s),
            (t.pop = i + (s ? 0.045 : (0.24 - 0.16 * r.k) * (0.6 + 0.9 * ct()))),
            ct() < 0.4
              ? xg(e, i + 0.003, 0.5 + 0.6 * r.k, 0.07 + 0.08 * ct())
              : kg(e, i + 0.003, (0.45 + 0.55 * r.k) * (0.6 + 0.4 * ct())));
        }
      );
    },
    trainpass(e, t, n) {
      let o = e.noiseSrc("pink"),
        a = e.filter(t, "lowpass", 210, 0.9),
        r = e.filter(t, "bandpass", 700, 0.7),
        i = t.node(e.ctx.createGain()),
        s = t.node(e.ctx.createGain()),
        l = e.osc(t, "triangle", 61),
        u = t.node(e.ctx.createGain());
      return (
        (i.gain.value = 1.5),
        (s.gain.value = 0.8),
        (u.gain.value = 0.35),
        o.connect(a),
        a.connect(i),
        i.connect(n),
        o.connect(r),
        r.connect(s),
        s.connect(n),
        l.connect(u),
        u.connect(n),
        t.src(l),
        t.src(o),
        (c, h) => {
          let d = 1 - Math.abs(2 * c.u - 1),
            f = 1.08 - 0.16 * c.u;
          if (
            (n.gain.setTargetAtTime(c.k * (0.15 + 0.16 * d), h, 0.06),
            r.frequency.setTargetAtTime((520 + 620 * d) * f, h, 0.08),
            l.frequency.setTargetAtTime(61 * f, h, 0.08),
            h > (t.pop || 0) && c.k > 0.15)
          ) {
            let p = c.k * (0.28 + 0.28 * d);
            t.pop = h + 0.34;
            for (let g of [0.003, 0.088])
              (e.burst(h + g, { kind: "pink", f: 950 * f, q: 1, tau: 0.022, gain: 0.95 * p }),
                e.thump(h + g, 135 * f, { to: 72, tau: 0.045, gain: 0.75 * p }));
          }
        }
      );
    },
    cranemotor(e, t, n) {
      let o = e.osc(t, "triangle", 58),
        a = e.osc(t, "triangle", 87.4),
        r = e.filter(t, "lowpass", 260, 0.8),
        i = e.noiseSrc("pink"),
        s = e.filter(t, "bandpass", 420, 0.9),
        l = t.node(e.ctx.createGain());
      ((l.gain.value = 0),
        o.connect(r),
        a.connect(r),
        r.connect(n),
        i.connect(s),
        s.connect(l),
        l.connect(t.g));
      for (let u of [o, a, i]) t.src(u);
      return (u, c) => {
        (n.gain.setTargetAtTime(u.lifting ? 0.085 : 0.04, c, 0.1), (t.t ??= c));
        let h = c - t.t,
          d = Math.sin(h * 4.4),
          f = Math.abs(Math.cos(h * 4.4)),
          p = Math.exp(-h * 0.35),
          g = Math.cos(h * 4.4) > 0 ? 1 : 0.7;
        if (
          (l.gain.setTargetAtTime(0.07 * f * f * p * g, c, 0.06),
          s.frequency.setTargetAtTime(280 + 260 * f * g * p, c, 0.06),
          t.was !== void 0 && Math.abs(d) > 0.9 !== t.was && !t.was && h < 1.3 && u.left > 25)
        )
          for (let w of [0.003, 0.09]) vg(e, c + w + ct() * 0.03, 0.34 - 2 * w);
        ((t.was = Math.abs(d) > 0.9),
          u.left <= 4 && !t.set && ((t.set = !0), Tg(e, c + 0.003, 0.85)));
      };
    },
    once: () => () => {},
    stormgather(e, t, n) {
      let o = e.noiseSrc("pink"),
        a = e.filter(t, "lowpass", 150, 0.8);
      return (
        o.connect(a),
        a.connect(n),
        t.src(o),
        (r, i) => {
          if (
            (n.gain.setTargetAtTime(0.75 * r.k * r.k, i, 0.06),
            a.frequency.setTargetAtTime(150 + 230 * r.k, i, 0.06),
            i < (t.pop || 0))
          )
            return;
          t.pop = i + (0.24 - 0.205 * r.k) * (0.5 + ct());
          let s = 0.1 + 0.42 * r.k * r.k;
          (e.burst(i + 0.003, {
            f: 1300 + 1300 * ct(),
            q: 0.8,
            tau: 0.007,
            gain: s,
            pan: ct() - 0.5,
            send: 0.2,
          }),
            e.burst(i + 0.01 + 0.01 * ct(), {
              kind: "pink",
              f: 700,
              q: 1,
              tau: 0.018,
              gain: s * 0.8,
            }));
        }
      );
    },
  },
  Ag = {
    settling: ["once", () => ({})],
    capsink: ["once", () => ({})],
    stormgather: ["stormgather", (e) => ({ k: e.k ?? 0.7 })],
    tilerattle: ["tilerattle", (e) => ({ k: e.k ?? 0.6 })],
    trainpass: ["trainpass", (e) => ({ k: e.k ?? 1, u: e.u ?? 0.5 })],
    cranemotor: ["cranemotor", (e) => ({ lifting: e.lifting ?? !0, left: e.left ?? 99 })],
  };
var Mg = {
    calm: { rest: 0.75, drums: 0 },
    fight: { rest: 1, drums: 1 },
    last: { rest: 1, drums: 1.35 },
  },
  z3 = 1.06,
  X3 = 2,
  Eg = 4e3,
  Z3 = 2;
function $g(e, t = !1, n = (o) => fetch(o)) {
  let o = null,
    a = null,
    r = new Map(),
    i = () =>
      (o ||= n(`${e}songs.json`)
        .then((s) => (s.ok ? s.json() : {}))
        .then((s) => (a = s))
        .catch(() => ((o = null), {})));
  return {
    has: (s) => (a ? !!a[s] : null),
    list: i,
    async load(s, l) {
      let u = (await i())[l];
      if (!u) return null;
      if (!r.has(l)) {
        let h = async (d) => {
          let f = await n(e + d);
          if (!f.ok) throw new Error(d);
          return s.decodeAudioData(await f.arrayBuffer());
        };
        r.set(
          l,
          Promise.all([h(u.rest), h(u.drums)]).then(([d, f]) => ({ ...u, rest: d, drums: f })),
        );
      }
      let c = r.get(l);
      for (r.delete(l), r.set(l, c); r.size > (t ? 1 : Z3);) r.delete(r.keys().next().value);
      try {
        return await c;
      } catch {
        return (r.delete(l), null);
      }
    },
  };
}
function Q3(e, t) {
  let n = (c, h, d = 0, f = 0.7) => {
      let p = e.createBiquadFilter();
      return ((p.type = c), (p.frequency.value = h), (p.gain.value = d), (p.Q.value = f), p);
    },
    o = (c) => {
      let h = e.createWaveShaper(),
        d = new Float32Array(2049);
      for (let f = 0; f < 2049; f++) d[f] = c(f / 1024 - 1);
      return ((h.curve = d), h);
    },
    a = n("peaking", 480, 6, 0.8),
    r = e.createGain(),
    i = e.createGain(),
    s = n("lowpass", 170),
    l = e.createGain(),
    u = (...c) => c.reduce((h, d) => (h.connect(d), d));
  return (
    (i.gain.value = 1),
    (l.gain.value = 0.3),
    u(a, t),
    u(r, i, t),
    u(a, s),
    u(
      s,
      o(Math.abs),
      n("lowpass", 14),
      o((c) => -0.45 * Math.min(1, Math.max(0, c) / 0.12)),
    ).connect(i.gain),
    u(
      s,
      o((c) => Math.tanh(5 * c + 0.6) - Math.tanh(0.6)),
      n("highpass", 240),
      n("lowpass", 600),
      l,
      t,
    ),
    {
      drums: a,
      rest: r,
      off() {
        for (let c of [a, i, l]) c.disconnect();
      },
    }
  );
}
function Og(e, t, n, o = !1) {
  let { ctx: a } = e,
    r = { rest: a.createGain(), drums: a.createGain() },
    i = [],
    s = o ? Q3(a, n) : null,
    l = !1,
    u = !1;
  for (let c of ["rest", "drums"]) {
    ((r[c].gain.value = 0), r[c].connect(s ? s[c] : n));
    let h = a.createBufferSource();
    ((h.buffer = t[c]),
      (h.loop = !0),
      ([h.loopStart, h.loopEnd] = t.loop),
      h.connect(r[c]),
      i.push(h));
  }
  return {
    song: t,
    layers: r,
    start(c) {
      u = !0;
      for (let h of i) h.start(c, 0);
    },
    get surged() {
      return l;
    },
    mood(c, h, d = !1) {
      let f = Mg[c] || Mg.fight;
      l = c === "last";
      for (let p of ["rest", "drums"]) {
        let g = r[p].gain,
          w = f[p] * (t.gain ?? 1);
        (g.cancelScheduledValues(h),
          d
            ? g.setValueAtTime(w, h)
            : (g.setValueAtTime(g.value, h), g.linearRampToValueAtTime(w, h + X3)));
      }
      for (let p of i) {
        let g = p.playbackRate,
          w = l ? z3 : 1;
        (g.cancelScheduledValues(h),
          d
            ? g.setValueAtTime(w, h)
            : (g.setValueAtTime(g.value, h), g.linearRampToValueAtTime(w, h + 0.5)));
      }
    },
    tick() {},
    stop() {
      if (u) for (let c of i) c.stop(a.currentTime);
      u = !1;
      for (let c of ["rest", "drums"])
        try {
          r[c].disconnect();
        } catch {}
      s?.off();
    },
    get running() {
      return u;
    },
  };
}
var St = (e, t, n) => Math.min(n, Math.max(t, e)),
  _l = (e, t) => ((e % t) + t) % t,
  nt = (e) => 440 * 2 ** ((e - 69) / 12),
  Wh = ["pad", "lead", "bass", "drums", "arp", "high", "riff", "counter"],
  Jl = {
    calm: { pad: 1, lead: 1, counter: 0.55 },
    fight: { pad: 0.7, lead: 1, bass: 1, drums: 1.15, arp: 0.7, riff: 1, counter: 0.7 },
    last: {
      pad: 0.45,
      lead: 1.18,
      bass: 1.1,
      drums: 1.36,
      arp: 0.5,
      high: 0.5,
      riff: 1.25,
      counter: 0.42,
    },
  },
  e4 = { bank: "horn", gain: 0.75, attack: 0.03, send: 0.45, pan: 0.3 },
  Fn = {
    up: 2,
    speed: 1.08,
    double: "distsaw",
    gain: 0.55,
    dread: [0, null, 0, 1, 0, null, 0, -1],
    dreadGain: 0.75,
  },
  Gh = 2,
  Lg = 0.25,
  t4 = 0.1,
  n4 = 25,
  o4 = 24,
  a4 = 104,
  Ig = "skybreak.rift.pf.volume";
var r4 = (e, t) =>
  ({ r: t[0], t: t[1] ?? t[0], f: t[2] ?? t[0], s: t[t.length - 1], o: t[0] + 12 })[e];
function Vl(e, t, n) {
  let o = e.flatMap((i, s) => i[t].map((l) => ({ l, i: s }))),
    a = e.flatMap((i, s) => (i.chord ? [s] : [])),
    r = 0;
  o.length &&
    o.forEach(({ l: i, i: s }, l) => {
      let u = o[l + 1],
        c = u ? u.i - s - i.steps : 9;
      if (u && c < 2 && !(i.steps >= 6 && u.i - o[r].i >= 24)) return;
      let h = o.slice(r, l + 1),
        d = h.reduce((f, p, g) => (p.l.n >= h[f].l.n ? g : f), 0);
      ((r = l + 1),
        h.forEach((f, p) => {
          let g = a.filter((k) => k <= f.i).pop() ?? 0,
            w = (f.i - g) % 16,
            S = d ? Math.min(1, p / d) : 1,
            m = p > d ? (p - d) / (h.length - d) : 0,
            T = p ? f.l.n - h[p - 1].l.n : 0,
            x = p === h.length - 1;
          ((f.l.say = Math.max(
            0.62,
            Math.min(
              1.18,
              0.8 +
                0.24 * S -
                0.2 * m +
                (w === 0 ? 0.09 : w % 4 === 0 ? 0.03 : w % 2 ? -0.09 : -0.03) +
                (T >= 5 ? 0.06 : 0) -
                (f.l.steps === 1 ? 0.06 : 0),
            ),
          )),
            (f.l.late =
              f.l.steps <= 2 && w % 4 && !x
                ? -0.005
                : f.l.steps >= 6
                  ? 0.014
                  : T >= 5
                    ? 0.01
                    : 0.003),
            (f.l.hold = x ? 0.86 : f.l.steps === 1 && Math.abs(T) > 4 ? 0.7 : 0.97));
        }));
    });
}
function s4(e) {
  let t = e.bars.map((c) => ({ chord: c.chord, beats: c.beats ?? 4 })),
    n = t.reduce((c, h) => c + h.beats, 0),
    o = n * 4,
    a = Array.from({ length: o }, () => ({
      chord: null,
      now: null,
      beats: 0,
      bar: 0,
      bass: [],
      drums: [],
      drumsLast: [],
      lead: [],
      leadLast: [],
      answer: [],
      counter: [],
      arp: [],
      high: [],
      riff: [],
      leadOn: !1,
    })),
    r = 0;
  t.forEach((c, h) => {
    let d = c.beats * 4,
      f = e.drums.fill && h % 4 === 3,
      p = f ? { ...e.drums.lanes, ...e.drums.fill } : e.drums.lanes;
    ((a[r].chord = c.chord), (a[r].beats = c.beats));
    for (let w = 0; w < d; w++) ((a[r + w].now = c.chord), (a[r + w].bar = h));
    for (let [w, S] of Object.entries(p))
      for (let m = 0; m < d; m++) {
        let T = S[m % S.length];
        T &&
          T !== "." &&
          a[r + m].drums.push({ lane: w, vel: T === "2" ? 1 : T === "-" ? 0.4 : 0.75 });
      }
    let g = { ...p, ...(e.drums.last || {}), ...(f ? e.drums.fill : {}) };
    for (let [w, S] of Object.entries(g))
      for (let m = 0; m < d; m++) {
        let T = S[m % S.length];
        T &&
          T !== "." &&
          a[r + m].drumsLast.push({ lane: w, vel: T === "2" ? 1 : T === "-" ? 0.4 : 0.75 });
      }
    for (let w of ["bass", "riff"]) {
      let S = w === "bass" ? e.bass : e.riff;
      if (S)
        for (let m = 0; m < d; m++) {
          let T = S[m % S.length];
          if (!T || T === "." || T === "-") continue;
          let x = 1;
          for (; m + x < d && S[(m + x) % S.length] === "-";) x++;
          a[r + m][w].push({ n: r4(T, c.chord), steps: x });
        }
    }
    for (let w of ["arp", "high"]) {
      let S = e[w];
      if (!S) continue;
      let m = 0;
      for (let T = 0; T < d; T++)
        S.pattern[T % S.pattern.length] === "1" &&
          (a[r + T][w].push({ n: c.chord[m % c.chord.length] + (S.octave ?? 0), steps: 1 }), m++);
    }
    r += d;
  });
  let i = e.leadBeats ?? n;
  for (let c = 0, h = 0; h < n; c++, h += i)
    for (let [d, f, p] of e.lead) {
      let g = Math.round((h + d) * 4);
      if (!(g >= o)) {
        for (let w = 0; w < Math.max(1, Math.round(p * 4)) && g + w < o; w++) a[g + w].leadOn = !0;
        a[g].lead.push({
          n: f + (c % 2 ? (e.lift ?? 0) : 0),
          steps: Math.max(1, Math.min(Math.round(p * 4), o - g)),
        });
      }
    }
  let s = a.flatMap((c, h) => c.lead.map((d) => ({ i: h, ...d }))),
    l = [];
  for (let c = -3; c <= 4; c++) for (let h of e.scale) l.push(h + 12 * c);
  s.forEach((c, h) => {
    let d = s[(h + 1) % s.length].n,
      f = c.steps >= 8 ? 4 : c.steps >= 6 ? 2 : 0;
    if ((a[c.i].leadLast.push({ n: c.n, steps: c.steps - f }), !f)) return;
    let p = d >= c.n ? 1 : -1,
      g = l.reduce((w, S, m) => (Math.abs(S - d) < Math.abs(l[w] - d) ? m : w), 0);
    for (let w = 0; w < f; w++)
      a[c.i + c.steps - f + w].leadLast.push({ n: l[g - p * (f - w)], steps: 1 });
  });
  for (let c = 0; c < o; c++)
    if (a[c].chord) {
      let h = a[c].chord,
        d = a[c].beats * 2;
      (a[c].answer.push({ n: h[2] ?? h[0], steps: d }),
        a[c + d].answer.push({ n: h[1] ?? h[0], steps: d }));
    }
  (Vl(a, "lead", e), Vl(a, "leadLast", e), Vl(a, "answer", e));
  let u = e.counterBeats ?? i;
  for (let c = 0; e.counter && c < n; c += u)
    for (let [h, d, f] of e.counter) {
      let p = Math.round((c + h) * 4);
      p >= o || a[p].counter.push({ n: d, steps: Math.max(1, Math.min(Math.round(f * 4), o - p)) });
    }
  return (Vl(a, "counter", e), { tempo: e.tempo, loopBeats: n, loopSteps: o, steps: a });
}
var i4 = (e, t, n) => e + (t * (60 / n)) / 4,
  Dg = 12345,
  ye = () => (Dg = (Math.imul(Dg, 1103515245) + 12345) >>> 0) / 4294967296;
function Rg(e, t) {
  let n = Math.max(1, Math.floor(e.sampleRate * 1.5)),
    o = e.createBuffer(1, n, e.sampleRate),
    a = o.getChannelData(0),
    r = 2654435769,
    i = 0,
    s = 0,
    l = 0;
  for (let u = 0; u < n; u++) {
    r = (Math.imul(r, 1664525) + 1013904223) >>> 0;
    let c = r / 2147483648 - 1;
    t === "white"
      ? (a[u] = c)
      : ((i = 0.99765 * i + c * 0.099),
        (s = 0.963 * s + c * 0.2965),
        (l = 0.57 * l + c * 1.0526),
        (a[u] = (i + s + l + c * 0.1848) * 0.18));
  }
  return o;
}
function Ng(e) {
  let t = new Float32Array(1024);
  for (let n = 0; n < 1024; n++) {
    let o = n / 511.5 - 1;
    t[n] = ((1 + e) * o) / (1 + e * Math.abs(o));
  }
  return t;
}
function l4(e) {
  let t = e.createDynamicsCompressor();
  ((t.threshold.value = -14),
    (t.knee.value = 18),
    (t.ratio.value = 4),
    (t.attack.value = 0.003),
    (t.release.value = 0.15));
  let n = e.createGain(),
    o = e.createWaveShaper(),
    a = new Float32Array(4097);
  n.gain.value = 0.5;
  for (let Z = 0; Z <= 4096; Z++) {
    let ae = (Z / 2048 - 1) * 2,
      ge = Math.abs(ae);
    a[Z] = ge <= 0.7 ? ae : Math.sign(ae) * (0.7 + 0.22 * (1 - Math.exp(-(ge - 0.7) / 0.22)));
  }
  let r = e.createGain();
  ((o.curve = a),
    (o.oversample = "2x"),
    t.connect(r),
    r.connect(n),
    n.connect(o),
    o.connect(e.destination));
  let i = e.createGain(),
    s = e.createGain();
  i.connect(t);
  let l = e.createGain();
  ((l.gain.value = 0.7), s.connect(l), l.connect(t));
  let u = e.createGain(),
    c = e.createGain(),
    h = e.createBiquadFilter();
  ((h.type = "highpass"), (h.frequency.value = 260), (c.gain.value = 0.32), u.connect(h));
  let d = e.createGain(),
    f = !1;
  if (e.createConvolver)
    try {
      let Z = Math.floor(e.sampleRate * 2.4),
        ae = e.createBuffer(2, Z, e.sampleRate),
        ge = e.createConvolver(),
        ue = e.createGain(),
        pe = 625341585;
      for (let be = 0; be < 2; be++) {
        let G = ae.getChannelData(be),
          se = 0;
        for (let fe = 0; fe < Z; fe++) {
          pe = (Math.imul(pe, 1664525) + 1013904223) >>> 0;
          let he = pe / 2147483648 - 1,
            y = fe / Z,
            O = 0.62 * (1 - y) + 0.05;
          ((se += (he - se) * O),
            (G[fe] = fe < e.sampleRate * 0.012 ? 0 : se * Math.exp(-5.2 * y) * (1 - y)));
        }
      }
      ge.buffer = ae;
      let xe = e.createBiquadFilter();
      ((xe.type = "highpass"),
        (xe.frequency.value = 180),
        (ue.gain.value = 0.5),
        d.connect(xe),
        xe.connect(ge),
        ge.connect(ue),
        ue.connect(t),
        (f = !0));
    } catch {}
  for (let [Z, ae] of [
    [0.0297, 0.6],
    [0.0371, 0.58],
    [0.0491, 0.55],
    [0.0617, 0.5],
  ]) {
    let ge = e.createDelay(1),
      ue = e.createGain(),
      pe = e.createBiquadFilter();
    ((ge.delayTime.value = Z),
      (ue.gain.value = ae),
      (pe.type = "lowpass"),
      (pe.frequency.value = 3200),
      h.connect(ge),
      ge.connect(pe),
      pe.connect(ue),
      ue.connect(ge),
      pe.connect(c));
  }
  c.connect(t);
  let p = e.createDelay(1),
    g = e.createGain();
  ((p.delayTime.value = 0.09), (g.gain.value = 0.25), p.connect(g), g.connect(i));
  let w = { white: Rg(e, "white"), pink: Rg(e, "pink") },
    S = Ng(28),
    m = Ng(8),
    T = { sfx: [], music: [] },
    x = (Z, ae) => {
      for (let ge = Z.length - 1; ge >= 0; ge--) Z[ge].end <= ae && Z.splice(ge, 1);
    };
  function k(
    Z,
    ae,
    ge,
    { prio: ue = 1, send: pe = 0, echo: xe = 0, open: be = !1, pan: G = 0 } = {},
  ) {
    let se = T[Ce.pool] || T.sfx;
    if ((x(se, e.currentTime), se.length >= (Ce.pool === "music" ? a4 : o4) && ue < 2)) return null;
    let fe = { end: ae };
    se.push(fe);
    let he = e.createGain(),
      y = [he],
      O = [];
    if (G && e.createStereoPanner) {
      let $ = e.createStereoPanner();
      (($.pan.value = G), he.connect($), $.connect(ge), y.push($));
    } else he.connect(ge);
    if (pe > 0) {
      let $ = e.createGain();
      (($.gain.value = pe), he.connect($), $.connect(f && Ce.pool === "music" ? d : u), y.push($));
    }
    if (xe > 0) {
      let $ = e.createGain();
      (($.gain.value = xe), he.connect($), $.connect(p), y.push($));
    }
    let C = {
      g: he,
      t0: Z,
      t1: ae,
      slot: fe,
      node($) {
        return (y.push($), $);
      },
      src($, B = Z, L = ae, P = 0) {
        return (O.push($), y.push($), P ? $.start(B, P) : $.start(B), be || $.stop(L), $);
      },
      done() {
        let $ = O[O.length - 1];
        return (
          $ &&
            ($.onended = () => {
              for (let B of y)
                try {
                  B.disconnect();
                } catch {}
            }),
          C
        );
      },
      release($) {
        if (((fe.end = $), !!be))
          for (let B of O)
            try {
              B.stop($);
            } catch {}
      },
    };
    return C;
  }
  let b = (Z, ae, ge, { detune: ue = 0, to: pe = null, tau: xe = 0.05, at: be = Z.t0 } = {}) => {
      let G = e.createOscillator();
      return (
        (G.type = ae),
        G.frequency.setValueAtTime(Math.min(2e4, Math.max(1, ge)), be),
        pe !== null && G.frequency.exponentialRampToValueAtTime(Math.max(1, pe), be + xe),
        ue && (G.detune.value = ue),
        G
      );
    },
    v = (Z = "white") => {
      let ae = e.createBufferSource();
      return (
        (ae.buffer = w[Z]),
        (ae.loop = !0),
        (ae.loopStart = ye() * 0.9),
        (ae.loopEnd = ae.loopStart + 0.5),
        ae
      );
    },
    A = (Z, ae, ge, ue = 1, { to: pe = null, tau: xe = 0.1, at: be = Z.t0 } = {}) => {
      let G = e.createBiquadFilter();
      return (
        (G.type = ae),
        G.frequency.setValueAtTime(Math.max(10, ge), be),
        (G.Q.value = ue),
        pe !== null && G.frequency.exponentialRampToValueAtTime(Math.max(10, pe), be + xe),
        Z.node(G)
      );
    },
    j = (Z, ae, ge, ue, pe = 0.002) => {
      (Z.setValueAtTime(0, ae),
        Z.linearRampToValueAtTime(ge, ae + pe),
        Z.setTargetAtTime(0, ae + pe, ue));
    },
    M = (Z, ae, ge, { a: ue = 0.005, d: pe = 0, s: xe = 1, r: be = 0.05 }, G) => {
      (Z.setValueAtTime(0, ae), Z.linearRampToValueAtTime(ge, ae + ue));
      let se = ge * (pe > 0 ? xe : 1),
        fe = Math.max(ae + ue + pe, ae + G);
      return (
        pe > 0 && Z.linearRampToValueAtTime(se, ae + ue + pe),
        Z.setValueAtTime(se, fe),
        Z.linearRampToValueAtTime(0, fe + be),
        fe + be
      );
    },
    E = (Z, ae, ge, ue, pe = 0.1) => {
      let xe = e.createOscillator(),
        be = e.createGain();
      ((xe.frequency.value = ge),
        be.gain.setValueAtTime(0, Z.t0),
        be.gain.linearRampToValueAtTime(ue, Z.t0 + pe),
        xe.connect(be),
        be.connect(ae),
        Z.node(be),
        Z.src(xe));
    };
  function D(
    Z,
    ae,
    {
      to: ge = ae * 0.4,
      tau: ue = 0.12,
      gain: pe = 0.5,
      type: xe = "sine",
      dest: be = i,
      prio: G = 1,
      pitchTau: se = 0.06,
      send: fe = 0.1,
      hard: he = !1,
    } = {},
  ) {
    let y = k(Z, Z + ue * 6 + 0.05, be, { prio: G, send: fe });
    if (!y) return;
    let O = b(y, xe, ae, { to: ge, tau: se });
    if (he) {
      let C = y.node(e.createWaveShaper()),
        $ = y.node(e.createGain());
      ((C.curve = m),
        j($.gain, Z, 0.9, ue),
        O.connect($),
        $.connect(C),
        C.connect(y.g),
        (y.g.gain.value = pe * 0.58));
    } else (O.connect(y.g), j(y.g.gain, Z, pe, ue));
    (y.src(O), y.done());
  }
  function R(
    Z,
    {
      kind: ae = "white",
      type: ge = "bandpass",
      f: ue = 2e3,
      to: pe = null,
      q: xe = 1,
      tau: be = 0.05,
      attack: G = 0.002,
      gain: se = 0.3,
      dest: fe = i,
      prio: he = 1,
      send: y = 0.15,
      echo: O = 0,
      pan: C = 0,
    } = {},
  ) {
    let $ = k(Z, Z + G + be * 6 + 0.05, fe, { prio: he, send: y, echo: O, pan: C });
    if (!$) return;
    let B = v(ae),
      L = A($, ge, ue, xe, { to: pe, tau: G + be * 2 });
    (B.connect(L), L.connect($.g), j($.g.gain, Z, se, be, G), $.src(B), $.done());
  }
  function I(
    Z,
    ae,
    {
      ratio: ge = 2,
      index: ue = 3,
      tau: pe = 0.3,
      indexTau: xe = pe * 0.6,
      gain: be = 0.3,
      dest: G = i,
      prio: se = 1,
      send: fe = 0.3,
      to: he = null,
    } = {},
  ) {
    let y = k(Z, Z + pe * 6 + 0.05, G, { prio: se, send: fe });
    if (!y) return;
    let O = b(y, "sine", ae, { to: he, tau: pe }),
      C = b(y, "sine", ae * ge, { to: he === null ? null : he * ge, tau: pe }),
      $ = y.node(e.createGain());
    (j($.gain, Z, ae * ue, xe, 0.001),
      C.connect($),
      $.connect(O.frequency),
      O.connect(y.g),
      j(y.g.gain, Z, be, pe),
      y.src(C),
      y.src(O),
      y.done());
  }
  function q(
    Z,
    {
      dur: ae = 0.25,
      dir: ge = 1,
      f: ue = 500,
      span: pe = 4,
      gain: xe = 0.25,
      kind: be = "pink",
      q: G = 1.2,
      dest: se = i,
      prio: fe = 1,
      send: he = 0.2,
      a: y = 0.08,
    } = {},
  ) {
    let O = k(Z, Z + ae + 0.1, se, { prio: fe, send: he });
    if (!O) return;
    let C = v(be),
      $ = A(O, "bandpass", ge > 0 ? ue : ue * pe, G, { to: ge > 0 ? ue * pe : ue, tau: ae });
    (C.connect($),
      $.connect(O.g),
      M(O.g.gain, Z, xe, { a: Math.min(y, ae / 2), r: ae * 0.4 }, ae * 0.6),
      O.src(C),
      O.done());
  }
  function H(
    Z,
    ae,
    {
      type: ge = "sine",
      dur: ue = 0.1,
      env: pe = { a: 0.005, r: 0.08 },
      gain: xe = 0.25,
      to: be = null,
      tau: G = ue,
      detune: se = 0,
      lp: fe = null,
      dest: he = i,
      prio: y = 1,
      send: O = 0.2,
      echo: C = 0,
    } = {},
  ) {
    let $ = Z + ue + (pe.r ?? 0.08) + 0.05,
      B = k(Z, $, he, { prio: y, send: O, echo: C });
    if (!B) return;
    let L = b(B, ge, ae, { to: be, tau: G, detune: se });
    if (fe) {
      let P = A(B, "lowpass", fe, 0.7);
      (L.connect(P), P.connect(B.g));
    } else L.connect(B.g);
    (M(B.g.gain, Z, xe, pe, ue), B.src(L), B.done());
  }
  function ie(
    Z,
    {
      dur: ae = 1.6,
      f: ge = 600,
      to: ue = 1100,
      q: pe = 0.6,
      gain: xe = 0.3,
      kind: be = "pink",
      dest: G = i,
      prio: se = 1,
      send: fe = 0.5,
    } = {},
  ) {
    let he = k(Z, Z + ae + 0.6, G, { prio: se, send: fe });
    if (!he) return;
    let y = v(be),
      O = A(he, "bandpass", ge, pe, { to: ue, tau: ae * 0.7 }),
      C = A(he, "bandpass", ge * 1.6, pe + 1, { to: ue * 1.3, tau: ae * 0.7 });
    (y.connect(O),
      O.connect(he.g),
      y.connect(C),
      C.connect(he.g),
      M(he.g.gain, Z, xe, { a: ae * 0.45, r: ae * 0.5 }, ae * 0.5),
      he.src(y),
      he.done());
  }
  function te(
    Z,
    ae,
    {
      kind: ge = "pink",
      q: ue = 1,
      attack: pe = 0.003,
      rise: xe = 1,
      dest: be = i,
      prio: G = 1,
      send: se = 0,
      pan: fe = 0,
    } = {},
  ) {
    if (!ae.length) return;
    let [he, , , y] = ae[ae.length - 1],
      O = k(Z, Z + he + pe + y * 6 + 0.05, be, { prio: G, send: se, pan: fe });
    if (!O) return;
    let C = v(ge),
      $ = A(O, "bandpass", ae[0][2], ue);
    (C.connect($), $.connect(O.g), O.g.gain.setValueAtTime(0, Z));
    for (let [B, L, P, W] of ae) {
      let K = Z + B;
      ($.frequency.setValueAtTime(P, K),
        xe !== 1 && $.frequency.exponentialRampToValueAtTime(P * xe, K + pe + W),
        O.g.gain.setTargetAtTime(L, K, pe / 2),
        O.g.gain.setTargetAtTime(0, K + pe, W));
    }
    (O.src(C), O.done());
  }
  let V = new Map();
  function re(Z, ae, ge, ue) {
    let pe = V.get(Z),
      xe = !1;
    if (!pe) {
      let be = k(ue, ue + 3600, i, { prio: 1, send: 0.15, open: !0 });
      if (!be) return !1;
      (be.g.gain.setValueAtTime(0, ue), be.g.gain.linearRampToValueAtTime(1, ue + 0.06));
      let G = be.node(e.createGain());
      ((G.gain.value = 0), G.connect(be.g));
      let se = ae(be, G) || (() => {});
      ((pe = { v: be, set: se }), V.set(Z, pe), (xe = !0));
    }
    return ((pe.seen = ue), pe.set(ge || {}, ue), xe);
  }
  function ne(Z, ae = 0.1) {
    for (let [ge, ue] of V)
      Z - ue.seen > ae &&
        (ue.v.g.gain.cancelScheduledValues(Z),
        ue.v.g.gain.setValueAtTime(ue.v.g.gain.value, Z),
        ue.v.g.gain.linearRampToValueAtTime(0, Z + 0.08),
        ue.v.release(Z + 0.1),
        ue.v.done(),
        V.delete(ge));
  }
  function Q(Z) {
    for (let [, ae] of V) (ae.v.release(Z + 0.02), ae.v.done());
    V.clear();
  }
  let Ce = {
    pool: "sfx",
    bank: {},
    hit: (Z, ae, ge, ue, pe) => {
      let xe = Ce.bank[Z];
      if (!xe) return !1;
      let be = xe[pe === void 0 ? Math.floor(ye() * xe.length) : Math.min(pe, xe.length - 1)].buf,
        G = k(ae, ae + be.duration, ue, { send: 0.22 });
      if (!G) return !0;
      let se = e.createBufferSource();
      return (
        (se.buffer = be),
        (se.playbackRate.value = 0.985 + 0.03 * ye()),
        se.connect(G.g),
        G.g.gain.setValueAtTime(ge, ae),
        G.src(se),
        G.done(),
        !0
      );
    },
    ctx: e,
    master: t,
    bed: r,
    front: n,
    sfx: i,
    music: s,
    verb: u,
    noise: w,
    drive: S,
    drive2: m,
    voices: T.sfx,
    musicVoices: T.music,
    voice: k,
    osc: b,
    noiseSrc: v,
    filter: A,
    decay: j,
    adsr: M,
    vib: E,
    thump: D,
    burst: R,
    fm: I,
    whoosh: q,
    tone: H,
    swell: ie,
    grains: te,
    hold: re,
    reap: ne,
    stopLoops: Q,
    loops: V,
    now: () => e.currentTime + 0.003,
  };
  return Ce;
}
var sn = {
    kick: (e, t, n, o) => {
      (e.thump(t, 175, {
        to: 50,
        tau: 0.17,
        gain: 0.88 * n,
        dest: o,
        send: 0.03,
        pitchTau: 0.045,
        hard: !0,
      }),
        e.burst(t, {
          type: "bandpass",
          f: 3400,
          q: 0.7,
          tau: 0.009,
          gain: 0.85 * n,
          dest: o,
          send: 0,
        }),
        e.burst(t, {
          kind: "pink",
          type: "lowpass",
          f: 260,
          tau: 0.04,
          gain: 0.35 * n,
          dest: o,
          send: 0.05,
        }));
    },
    kick808: (e, t, n, o) => {
      (e.thump(t, 165, {
        to: 46,
        tau: 0.27,
        gain: 0.82 * n,
        dest: o,
        pitchTau: 0.04,
        send: 0,
        hard: !0,
      }),
        e.burst(t, {
          type: "bandpass",
          f: 4200,
          q: 0.7,
          tau: 0.007,
          gain: 0.7 * n,
          dest: o,
          send: 0,
        }));
    },
    kickbig: (e, t, n, o) => {
      (e.thump(t, 120, {
        to: 36,
        tau: 0.38,
        gain: 0.95 * n,
        dest: o,
        pitchTau: 0.07,
        send: 0.12,
        hard: !0,
      }),
        e.burst(t, {
          kind: "pink",
          type: "lowpass",
          f: 480,
          tau: 0.09,
          gain: 0.55 * n,
          dest: o,
          send: 0.3,
        }),
        e.burst(t, { f: 2600, q: 0.6, tau: 0.007, gain: 0.35 * n, dest: o, send: 0 }));
    },
    kicksoft: (e, t, n, o) => {
      (e.thump(t, 135, { to: 50, tau: 0.17, gain: 0.7 * n, dest: o, send: 0.08, hard: !0 }),
        e.burst(t, { f: 2400, q: 0.7, tau: 0.005, gain: 0.25 * n, dest: o, send: 0 }));
    },
    bigdrum: (e, t, n, o) => {
      (e.thump(t, 105, {
        to: 44,
        tau: 0.36,
        gain: 0.95 * n,
        dest: o,
        pitchTau: 0.08,
        send: 0.35,
        hard: !0,
      }),
        e.burst(t, {
          kind: "pink",
          type: "lowpass",
          f: 420,
          tau: 0.13,
          gain: 0.6 * n,
          dest: o,
          send: 0.45,
        }),
        e.burst(t, { f: 1500, q: 0.7, tau: 0.012, gain: 0.35 * n, dest: o, send: 0.2 }));
    },
    taiko: (e, t, n, o) => {
      (e.thump(t, 125, { to: 62, tau: 0.22, gain: 0.9 * n, dest: o, send: 0.25 }),
        e.burst(t, { f: 320, q: 0.8, tau: 0.07, gain: 0.45 * n, dest: o, send: 0.25 }));
    },
    taikohi: (e, t, n, o) => {
      (e.thump(t, 250, { to: 125, tau: 0.12, gain: 0.6 * n, dest: o, send: 0.25 }),
        e.burst(t, { f: 900, q: 0.8, tau: 0.04, gain: 0.4 * n, dest: o, send: 0.2 }));
    },
    barrel: (e, t, n, o) => {
      (e.thump(t, 115, { to: 55, tau: 0.16, gain: 0.8 * n, dest: o, send: 0.1 }),
        e.fm(t, 210, { ratio: 2.9, index: 4, tau: 0.09, gain: 0.3 * n, dest: o, send: 0.2 }));
    },
    blub: (e, t, n, o) => {
      (e.thump(t, 75, { to: 42, tau: 0.14, gain: 0.8 * n, dest: o, send: 0.1 }),
        e.tone(t, 90, {
          to: 220,
          tau: 0.09,
          dur: 0.07,
          env: { a: 0.01, r: 0.03 },
          gain: 0.3 * n,
          dest: o,
          send: 0.2,
        }));
    },
    snare: (e, t, n, o) => {
      (e.thump(t, 238, {
        to: 182,
        tau: 0.075,
        gain: 0.62 * n,
        type: "triangle",
        dest: o,
        send: 0.2,
        pitchTau: 0.025,
      }),
        e.thump(t, 345, {
          to: 290,
          tau: 0.04,
          gain: 0.28 * n,
          dest: o,
          send: 0.15,
          pitchTau: 0.02,
        }),
        e.burst(t + 0.002, {
          f: 1750,
          to: 1150,
          q: 0.45,
          tau: 0.095,
          gain: 0.5 * n,
          dest: o,
          send: 0.45,
          pan: 0.08,
        }),
        e.burst(t, {
          type: "highpass",
          f: 4300,
          tau: 0.035,
          gain: 0.17 * n,
          dest: o,
          send: 0.25,
          pan: -0.08,
        }),
        e.burst(t, { f: 2600, q: 1.2, tau: 0.007, gain: 0.6 * n, dest: o, send: 0 }));
    },
    clap: (e, t, n, o) => {
      for (let [a, r] of [
        [0, -0.25],
        [0.009, 0.25],
        [0.019, -0.1],
        [0.028, 0.1],
      ])
        e.burst(t + a, {
          f: 1250 + a * 9e3,
          q: 0.9,
          tau: a > 0.02 ? 0.1 : 0.009,
          gain: 0.42 * n,
          dest: o,
          send: 0.5,
          pan: r,
        });
      e.thump(t, 205, { to: 165, tau: 0.06, gain: 0.4 * n, type: "triangle", dest: o, send: 0.15 });
    },
    rim: (e, t, n, o) => {
      (e.tone(t, 820, {
        type: "triangle",
        dur: 0.015,
        env: { a: 0.001, r: 0.025 },
        gain: 0.34 * n,
        dest: o,
        send: 0.35,
      }),
        e.thump(t, 310, {
          to: 240,
          tau: 0.045,
          gain: 0.4 * n,
          type: "triangle",
          dest: o,
          send: 0.3,
        }),
        e.burst(t, { f: 2600, q: 0.6, tau: 0.03, gain: 0.3 * n, dest: o, send: 0.45 }));
    },
    anvil: (e, t, n, o) => {
      (e.fm(t, 1120, { ratio: 2.76, index: 6, tau: 0.3, gain: 0.45 * n, dest: o, send: 0.45 }),
        e.burst(t, { type: "highpass", f: 4e3, tau: 0.02, gain: 0.35 * n, dest: o, send: 0.3 }));
    },
    clank: (e, t, n, o) => {
      (e.fm(t, 560 + ye() * 160, {
        ratio: 3.17,
        index: 3.4,
        tau: 0.065,
        gain: 0.19 * n,
        dest: o,
        send: 0.35,
      }),
        e.burst(t, { f: 2600, q: 0.6, tau: 0.03, gain: 0.3 * n, dest: o, send: 0.3 }));
    },
    squelch: (e, t, n, o) => {
      (e.burst(t, { f: 600, to: 180, q: 2.5, tau: 0.1, gain: 0.5 * n, dest: o, send: 0.3 }),
        e.thump(t, 220, { to: 70, tau: 0.08, gain: 0.35 * n, dest: o, send: 0.1 }));
    },
    forgesnare: (e, t, n, o) => {
      (sn.snare(e, t, n, o),
        n > 0.9 &&
          e.fm(t, 1120, { ratio: 2.76, index: 5, tau: 0.12, gain: 0.13 * n, dest: o, send: 0.3 }));
    },
    squelchsnare: (e, t, n, o) => {
      (sn.squelch(e, t, n * 0.45, o), sn.snare(e, t, n, o));
    },
    hat: (e, t, n, o) => {
      e.burst(t, {
        type: "bandpass",
        f: 8200 + ye() * 900,
        q: 0.8,
        tau: 0.024 + ye() * 0.012,
        gain: 0.24 * n,
        dest: o,
        send: 0.06,
        pan: 0.28,
      });
    },
    hattight: (e, t, n, o) =>
      e.burst(t, {
        type: "bandpass",
        f: 9e3 + ye() * 900,
        q: 0.9,
        tau: 0.014 + ye() * 0.008,
        gain: 0.25 * n,
        dest: o,
        send: 0.04,
        pan: 0.3,
      }),
    hatopen: (e, t, n, o) =>
      e.burst(t, { type: "highpass", f: 6500, tau: 0.22, gain: 0.22 * n, dest: o, send: 0.15 }),
    hatdark: (e, t, n, o) =>
      e.burst(t, { f: 4500, q: 1, tau: 0.045, gain: 0.28 * n, dest: o, send: 0.15 }),
    block: (e, t, n, o) =>
      e.tone(t, 1050, {
        type: "triangle",
        to: 900,
        tau: 0.03,
        dur: 0.012,
        env: { a: 0.001, r: 0.03 },
        gain: 0.26 * n,
        dest: o,
        send: 0.2,
      }),
    brush: (e, t, n, o) =>
      e.burst(t, { f: 4e3, q: 0.3, tau: 0.1, attack: 0.03, gain: 0.2 * n, dest: o, send: 0.2 }),
    click: (e, t, n, o) =>
      e.burst(t, { type: "highpass", f: 9e3, tau: 0.008, gain: 0.3 * n, dest: o, send: 0.1 }),
    trash: (e, t, n, o) => {
      (e.burst(t, { f: 3600, q: 0.5, tau: 0.06, gain: 0.3 * n, dest: o, send: 0.2 }),
        e.fm(t, 2400, { ratio: 1.41, index: 3, tau: 0.03, gain: 0.15 * n, dest: o, send: 0.2 }));
    },
    pop: (e, t, n, o) =>
      e.tone(t, 900, {
        to: 280,
        tau: 0.03,
        dur: 0.025,
        env: { a: 0.002, r: 0.02 },
        gain: 0.35 * n,
        dest: o,
        send: 0.25,
      }),
    crash: (e, t, n, o) => {
      (e.burst(t, {
        type: "bandpass",
        f: 5200,
        to: 3400,
        q: 0.4,
        tau: 0.55,
        gain: 0.2 * n,
        dest: o,
        send: 0.6,
        pan: -0.3,
      }),
        e.burst(t, {
          type: "highpass",
          f: 7600,
          tau: 0.3,
          gain: 0.09 * n,
          dest: o,
          send: 0.4,
          pan: 0.3,
        }));
    },
    bell: (e, t, n, o) =>
      e.fm(t, 880, { ratio: 1.4, index: 2.5, tau: 0.8, gain: 0.3 * n, dest: o, send: 0.5 }),
    gong: (e, t, n, o) =>
      e.fm(t, 180, { ratio: 1.5, index: 4, tau: 1.2, gain: 0.4 * n, dest: o, send: 0.6 }),
    shimmer: (e, t, n, o) => {
      (e.burst(t, { f: 8e3, q: 1.5, tau: 0.4, gain: 0.15 * n, dest: o, send: 0.5 }),
        e.fm(t, 2200, { ratio: 2.01, index: 1.5, tau: 0.5, gain: 0.12 * n, dest: o, send: 0.6 }));
    },
    pipe: (e, t, n, o) =>
      e.fm(t, 440, { ratio: 2, index: 2, tau: 0.4, gain: 0.3 * n, dest: o, send: 0.4 }),
    croak: (e, t, n, o) => {
      let a = e.voice(t, t + 0.3, o, { send: 0.2 });
      if (!a) return;
      let r = e.osc(a, "sawtooth", 80, { to: 60, tau: 0.18 }),
        i = e.osc(a, "square", 24),
        s = a.node(e.ctx.createGain()),
        l = a.node(e.ctx.createGain()),
        u = e.filter(a, "lowpass", 420, 2);
      ((s.gain.value = 0.5),
        (l.gain.value = 0.5),
        i.connect(s),
        s.connect(l.gain),
        r.connect(l),
        l.connect(u),
        u.connect(a.g),
        e.adsr(a.g.gain, t, 0.5 * n, { a: 0.01, r: 0.05 }, 0.18),
        a.src(i),
        a.src(r),
        a.done());
    },
    stormkick: (e, t, n, o) => {
      sn.kick(e, t, n * (e.hit("bigdrum", t, 0.75 * n, o) ? 0.75 : 1), o);
    },
    stormsnare: (e, t, n, o) => {
      sn.snare(e, t, n * (e.hit("tenorhigh", t, 0.6 * n, o) ? 0.7 : 1), o);
    },
    gothickick: (e, t, n, o) => {
      e.hit("bigdrum", t, 0.95 * n, o)
        ? e.hit("timpani", t, 0.45 * n, o, 1)
        : sn.bigdrum(e, t, n, o);
    },
    gothicbell: (e, t, n, o) => sn.bell(e, t, 0.5 * n, o),
    cindersnare: (e, t, n, o) => {
      sn.forgesnare(e, t, n * (e.hit("tenorhigh", t, 0.6 * n, o) ? 0.75 : 1), o);
    },
    stormtom: (e, t, n, o) => {
      e.hit("tenor", t, 0.95 * n, o) || sn.tom(e, t, n, o);
    },
    stormcrash: (e, t, n, o) => {
      e.hit("crash", t, 0.45 * n, o) || sn.crash(e, t, n, o);
    },
    tom: (e, t, n, o) => {
      (e.thump(t, 215, { to: 118, tau: 0.19, gain: 0.72 * n, dest: o, send: 0.3, hard: !0 }),
        e.burst(t, { f: 900, q: 0.6, tau: 0.02, gain: 0.25 * n, dest: o, send: 0.2, pan: -0.2 }));
    },
    tomlow: (e, t, n, o) => {
      (e.thump(t, 132, { to: 68, tau: 0.3, gain: 0.85 * n, dest: o, send: 0.35, hard: !0 }),
        e.burst(t, { f: 520, q: 0.6, tau: 0.035, gain: 0.35 * n, dest: o, send: 0.3, pan: 0.2 }));
    },
    tomelec: (e, t, n, o) =>
      e.thump(t, 320, { to: 150, tau: 0.12, gain: 0.6 * n, dest: o, send: 0.2 }),
  },
  Bg = {
    gothic: { k: "gothickick", s: "stormsnare", h: "hat", o: "gothicbell", t: "stormtom" },
    cinder: { k: "stormkick", s: "cindersnare", h: "hatdark", o: "stormcrash", t: "stormtom" },
    storm: { k: "stormkick", s: "stormsnare", h: "hat", o: "stormcrash", t: "stormtom" },
    toms: { k: "kick", s: "snare", h: "hat", o: "crash", t: "tom" },
    orchestral: { k: "bigdrum", s: "rim", h: "hat", o: "bell", t: "tom" },
    electronic: { k: "kick808", s: "clap", h: "hattight", o: "hatopen", t: "tomelec" },
    taiko: { k: "taiko", s: "taikohi", h: "block", o: "gong", t: "taiko" },
    doom: { k: "kickbig", s: "anvil", h: "hatdark", o: "anvil", t: "tomlow" },
    space: { k: "kicksoft", s: "rim", h: "click", o: "shimmer", t: "tomelec" },
    forge: { k: "kick", s: "forgesnare", h: "hatdark", o: "crash", t: "tomlow" },
    orbit: { k: "kick808", s: "clap", h: "hattight", o: "shimmer", t: "tomelec" },
    metal: { k: "barrel", s: "clank", h: "trash", o: "pipe", t: "barrel" },
    marsh: { k: "kick808", s: "squelchsnare", h: "pop", o: "croak", t: "tomlow" },
    bubbles: { k: "blub", s: "squelch", h: "pop", o: "croak", t: "blub" },
  },
  qo = {
    recorded(e, t, n, o, a, r, i, s = {}) {
      let l = o + (a < 0.2 ? 0.006 : 0.014) * ye(),
        u = 69 + 12 * Math.log2(n / 440),
        c = e.bank[t.bank],
        h = c[0];
      for (let k of c) Math.abs(k.midi - u) < Math.abs(h.midi - u) && (h = k);
      let d = n / nt(h.midi),
        f = t.release ?? 0.16,
        p = t.legato && l - (s.end ?? -9) < 0.09,
        g = p ? 0.09 : 0,
        w = Math.min(a + (t.legato ? 0.05 : 0), (h.buf.duration - g) / d - f - 0.02),
        S = e.voice(l, l + w + f + 0.03, i, { send: t.send ?? 0.35, pan: t.pan ?? 0 });
      if (!S) return;
      let m = e.ctx.createBufferSource(),
        T = e.filter(S, "lowpass", Math.min(16e3, 5200 + 9e3 * r), 0.5);
      ((m.buffer = h.buf), (m.playbackRate.value = d), m.connect(T));
      let x = T;
      if (w > 0.45) {
        let k = S.node(e.ctx.createGain());
        (k.gain.setValueAtTime(0.78, l),
          k.gain.linearRampToValueAtTime(1.08, l + w * 0.45),
          k.gain.linearRampToValueAtTime(0.85, l + w + f),
          x.connect(k),
          (x = k));
      }
      if (t.soften) {
        let k = e.filter(S, "peaking", 3400, 0.9);
        ((k.gain.value = -t.soften), x.connect(k), (x = k));
      }
      (x.connect(S.g),
        e.adsr(
          S.g.gain,
          l,
          (t.gain ?? 1) * 0.8 * r * (p ? 0.86 + 0.1 * ye() : 0.98 + 0.14 * ye()),
          { a: p ? 0.045 : (t.attack ?? 0.008), r: f },
          w,
        ),
        S.src(m, l, l + w + f + 0.03, g),
        S.done(),
        (s.end = l + a));
    },
    strings(e, t, n, o, a, r, i) {
      let s = t.detune ?? 8,
        l = Math.min(0.1, 0.03 + a * 0.07);
      [
        [-0.55, [-s, s * 0.35], 0],
        [0.55, [s, -s * 0.4], 0.009],
      ].forEach(([u, c, h], d) => {
        let f = e.voice(o + h, o + a + 0.6, i, { send: (t.send ?? 0.4) * 0.9, pan: u });
        if (!f) return;
        let p = Math.min(6500, n * 4.6) * (0.8 + 0.35 * r),
          g = e.filter(f, "lowpass", Math.max(300, p * 0.42), 0.6, {
            to: p,
            tau: Math.max(0.12, Math.min(0.7, a * 0.6)),
          }),
          w = e.filter(f, "peaking", 480, 1.1);
        w.gain.value = 3.5;
        for (let S of c) {
          let m = e.osc(f, "sawtooth", n, { detune: S + (ye() - 0.5) * 4 });
          (m.connect(g), a > 0.35 && e.vib(f, m.detune, 5 + ye() * 0.8, 7 + d * 2, 0.35), f.src(m));
        }
        (g.connect(w),
          w.connect(f.g),
          e.adsr(f.g.gain, o + h, 0.098 * r, { a: l, d: 0.18, s: 0.82, r: 0.3 }, a),
          f.done());
      });
    },
    brass(e, t, n, o, a, r, i) {
      let s = e.voice(o, o + a + 0.3, i, { send: t.send ?? 0.25 });
      if (!s) return;
      let l = s.node(e.ctx.createWaveShaper()),
        u = s.node(e.ctx.createGain());
      ((l.curve = e.drive2), (u.gain.value = 0.5));
      let c = e.filter(s, "lowpass", n * 1.4, 1.1, {
        to: Math.min(8e3, n * (4 + 4 * r)),
        tau: 0.07,
      });
      for (let [h, d] of [
        [-6, "sawtooth"],
        [5, "sawtooth"],
        [0, "triangle"],
      ]) {
        let f = e.osc(s, d, n * 0.975, { to: n, tau: 0.045, detune: h });
        (f.connect(c), s.src(f));
      }
      (c.connect(u),
        u.connect(l),
        l.connect(s.g),
        e.adsr(s.g.gain, o, 0.13 * r, { a: 0.02, d: 0.14, s: 0.68, r: 0.14 }, a),
        s.done());
    },
    organ(e, t, n, o, a, r, i) {
      let s = e.voice(o, o + a + 0.2, i, { send: t.send ?? 0.4 });
      if (!s) return;
      let l = e.filter(s, "lowpass", 4500, 0.5);
      ([
        [1, 1],
        [2, 0.55],
        [3, 0.28],
        [4, 0.35],
        [6, 0.12],
      ].forEach(([u, c]) => {
        let h = e.osc(s, "sine", n * u),
          d = s.node(e.ctx.createGain());
        ((d.gain.value = c),
          h.connect(d),
          d.connect(l),
          s.src(h),
          u === 1 && e.vib(s, h.detune, 6, 5, 0.3));
      }),
        l.connect(s.g),
        e.adsr(s.g.gain, o, 0.09 * r, { a: 0.012, r: 0.09 }, a),
        s.done());
    },
    violin(e, t, n, o, a, r, i) {
      let s = e.voice(o, o + a + 0.4, i, { send: t.send ?? 0.35 });
      if (!s) return;
      let l = e.filter(s, "lowpass", Math.min(7e3, n * 5), 1),
        u = e.filter(s, "peaking", 2800, 2),
        c = e.osc(s, "sawtooth", n);
      ((u.gain.value = 5),
        c.connect(l),
        l.connect(u),
        u.connect(s.g),
        e.vib(s, c.detune, 5.6, 14, 0.25),
        e.adsr(s.g.gain, o, 0.1 * r, { a: 0.09, r: 0.28 }, a),
        s.src(c),
        s.done());
    },
    solo(e, t, n, o, a, r, i, s) {
      let l = e.voice(o, o + a + 0.45, i, { send: t.send ?? 0.35 });
      if (!l) return;
      let u = s.hz && o - (s.end ?? -9) < 0.12 && Math.abs(Math.log2(n / s.hz)) < 0.45,
        c = u ? s.hz : n * 0.982,
        h = u ? 0.026 : 0.018,
        d = e.filter(l, "lowpass", Math.min(4200, n * 3), 0.7, {
          to: Math.min(8200, n * (4.6 + 2.6 * r)),
          tau: 0.09,
        }),
        f = d;
      for (let [p, g, w] of [
        [430, 1.6, 4],
        [900, 1.8, -3.5],
        [1350, 2.2, 3],
        [3e3, 1.1, 5.5],
      ]) {
        let S = e.filter(l, "peaking", p, g);
        ((S.gain.value = w), f.connect(S), (f = S));
      }
      for (let p of [-3, 4]) {
        let g = e.osc(l, "sawtooth", c, { to: n, tau: h, detune: p });
        (g.connect(d), a > 0.22 && e.vib(l, g.detune, 5.2 + ye() * 0.4, 11, 0.18), l.src(g));
      }
      (f.connect(l.g),
        e.adsr(l.g.gain, o, 0.088 * r, { a: 0.012 + ye() * 0.023, d: 0.16, s: 0.84, r: 0.2 }, a),
        l.done(),
        (!u || r > 1) &&
          e.burst(o, { type: "bandpass", f: 3400, q: 0.7, tau: 0.028, gain: 0.05 * r, dest: i }),
        (s.hz = n),
        (s.end = o + a));
    },
    square(e, t, n, o, a, r, i, s) {
      let l = e.voice(o, o + a + 0.25, i, { send: t.send ?? 0.25 });
      if (!l) return;
      let u = t.glide && s.hz ? s.hz : n,
        c = e.osc(l, "square", u, { to: n, tau: t.glide ?? 0.01 }),
        h = e.filter(l, "lowpass", Math.min(5200, n * 6), 0.9, {
          to: n * (1.7 + 1.1 * r),
          tau: 0.14,
        }),
        d = e.osc(l, "triangle", u, { to: n, tau: t.glide ?? 0.01, detune: 6 });
      if (a > 0.28) for (let f of [c, d]) e.vib(l, f.detune, 5.2, 11, 0.18);
      (d.connect(h),
        l.src(d),
        c.connect(h),
        h.connect(l.g),
        e.adsr(l.g.gain, o, 0.098 * r, { a: 0.016, d: 0.1, s: 0.8, r: 0.14 }, a),
        l.src(c),
        l.done(),
        (s.hz = n));
    },
    pad(e, t, n, o, a, r, i) {
      let s = e.voice(o, o + a + 1.3, i, { send: t.send ?? 0.5 });
      if (!s) return;
      let l = e.filter(s, "lowpass", 700, 0.7, { to: 1400, tau: 1.2 });
      for (let c of [-(t.detune ?? 10), t.detune ?? 10]) {
        let h = e.osc(s, "sawtooth", n, { detune: c });
        (h.connect(l), s.src(h));
      }
      let u = e.osc(s, "triangle", n / 2);
      (u.connect(l),
        s.src(u),
        l.connect(s.g),
        e.adsr(s.g.gain, o, 0.08 * r, { a: 0.5, r: 1.1 }, a),
        s.done());
    },
    pluck(e, t, n, o, a, r, i) {
      let s = t.decay ?? 0.35,
        l = e.voice(o, o + s * 6 + 0.05, i, { send: t.send ?? 0.35 });
      if (!l) return;
      let u = e.filter(l, "highpass", 180, 0.7),
        c = e.osc(l, "triangle", n * 1.01, { to: n, tau: 0.02 }),
        h = l.node(e.ctx.createGain());
      (e.decay(h.gain, o, 1, s), c.connect(h), h.connect(u));
      let d = e.noiseSrc("white"),
        f = e.filter(l, "bandpass", n * 2.5, 2),
        p = l.node(e.ctx.createGain());
      (e.decay(p.gain, o, 0.5, 0.012),
        d.connect(f),
        f.connect(p),
        p.connect(u),
        u.connect(l.g),
        (l.g.gain.value = 0.22 * r),
        l.src(d, o, o + 0.1),
        l.src(c),
        l.done());
    },
    flute(e, t, n, o, a, r, i) {
      let s = e.voice(o, o + a + 0.3, i, { send: t.send ?? 0.45 });
      if (!s) return;
      let l = e.osc(s, "sine", n),
        u = e.osc(s, "sine", n * 2),
        c = s.node(e.ctx.createGain());
      ((c.gain.value = 0.18), l.connect(s.g), u.connect(c), c.connect(s.g));
      let h = e.noiseSrc("white"),
        d = e.filter(s, "bandpass", n * 2, 3),
        f = s.node(e.ctx.createGain());
      ((f.gain.value = 0.05),
        h.connect(d),
        d.connect(f),
        f.connect(s.g),
        e.vib(s, l.detune, 5, 11, 0.3),
        e.adsr(s.g.gain, o, 0.15 * r, { a: 0.07, r: 0.16 }, a),
        s.src(h),
        s.src(u),
        s.src(l),
        s.done());
    },
    distsaw(e, t, n, o, a, r, i) {
      let s = e.voice(o, o + a + 0.2, i, { send: t.send ?? 0.2 });
      if (!s) return;
      let l = s.node(e.ctx.createWaveShaper());
      l.curve = e.drive;
      let u = e.filter(s, "lowpass", 1300, 1.2, { to: 900, tau: 0.3 }),
        c = s.node(e.ctx.createGain());
      c.gain.value = 0.6;
      for (let h of [-9, 9]) {
        let d = e.osc(s, "sawtooth", n, { detune: h });
        (d.connect(c), s.src(d));
      }
      (c.connect(l),
        l.connect(u),
        u.connect(s.g),
        e.adsr(s.g.gain, o, 0.13 * r, { a: 0.012, r: 0.12 }, a),
        s.done());
    },
    choir(e, t, n, o, a, r, i) {
      let s = e.voice(o, o + a + 1.4, i, { send: t.send ?? 0.6 });
      if (!s) return;
      let l = e.filter(s, "bandpass", 720, 6),
        u = e.filter(s, "bandpass", 1180, 7),
        c = e.filter(s, "lowpass", 3200, 0.5),
        h = s.node(e.ctx.createGain());
      h.gain.value = 0.7;
      for (let d of [-19, -7, 7, 19]) {
        let f = e.osc(s, "sawtooth", n, { detune: d });
        (f.connect(l), f.connect(u), f.connect(h), s.src(f));
      }
      (l.connect(s.g),
        u.connect(s.g),
        h.connect(c),
        c.connect(s.g),
        e.adsr(s.g.gain, o, 0.045 * r, { a: 0.6, r: 1.2 }, a),
        s.done());
    },
    fmbell(e, t, n, o, a, r, i) {
      e.fm(o, n, {
        ratio: 2,
        index: 2.2 * (0.6 + 0.45 * r),
        tau: Math.max(0.5, a * 0.8) * (0.85 + 0.2 * r),
        indexTau: 0.3,
        gain: 0.14 * r,
        dest: i,
        send: t.send ?? 0.5,
      });
    },
    glass(e, t, n, o, a, r, i) {
      e.fm(o, n, {
        ratio: 5.07,
        index: 1.1 * (0.6 + 0.45 * r),
        tau: 0.22 * (0.85 + 0.2 * r),
        indexTau: 0.12,
        gain: 0.09 * r,
        dest: i,
        send: t.send ?? 0.4,
      });
    },
    bell(e, t, n, o, a, r, i) {
      e.fm(o, n, {
        ratio: 1.4,
        index: 2.5 * (0.6 + 0.45 * r),
        tau: 0.6 * (0.85 + 0.2 * r),
        gain: 0.1 * r,
        dest: i,
        send: t.send ?? 0.5,
      });
    },
    soft(e, t, n, o, a, r, i) {
      let s = e.voice(o, o + a + 0.4, i, { send: t.send ?? 0.45 });
      if (!s) return;
      let l = e.filter(s, "lowpass", 1300 + 650 * r, 0.7),
        u = e.osc(s, "triangle", n),
        c = e.osc(s, "sine", n),
        h = s.node(e.ctx.createGain());
      ((h.gain.value = 0.6),
        u.connect(l),
        c.connect(h),
        h.connect(l),
        l.connect(s.g),
        e.adsr(s.g.gain, o, 0.13 * r, { a: 0.05, r: 0.3 }, a),
        s.src(c),
        s.src(u),
        s.done());
    },
    clav(e, t, n, o, a, r, i) {
      let s = e.voice(o, o + Math.min(a, 0.6) + 0.2, i, { send: t.send ?? 0.2 });
      if (!s) return;
      let l = e.filter(s, "highpass", 380, 0.7),
        u = e.filter(s, "lowpass", 3400, 1.1, { to: 1e3, tau: 0.06 }),
        c = e.osc(s, "square", n);
      (c.connect(l),
        l.connect(u),
        u.connect(s.g),
        e.adsr(s.g.gain, o, 0.15 * r, { a: 0.005, d: 0.18, s: 0.35, r: 0.05 }, Math.min(a, 0.5)),
        s.src(c),
        s.done());
    },
    horn(e, t, n, o, a, r, i) {
      let s = e.voice(o, o + a + 0.3, i, { send: t.send ?? 0.35 });
      if (!s) return;
      let l = e.filter(s, "lowpass", n * 1.8, 1.2, { to: Math.min(6e3, n * 4), tau: 0.12 }),
        u = e.osc(s, "sawtooth", n),
        c = e.osc(s, "square", n, { detune: 5 }),
        h = s.node(e.ctx.createGain());
      ((h.gain.value = 0.4),
        u.connect(l),
        c.connect(h),
        h.connect(l),
        l.connect(s.g),
        e.adsr(s.g.gain, o, 0.13 * r, { a: 0.05, d: 0.1, s: 0.85, r: 0.18 }, a),
        s.src(c),
        s.src(u),
        s.done());
    },
    wobble(e, t, n, o, a, r, i) {
      let s = e.voice(o, o + a + 0.3, i, { send: t.send ?? 0.3 });
      if (!s) return;
      let l = e.osc(s, "sine", n),
        u = e.osc(s, "triangle", n * 2, { detune: 3 }),
        c = s.node(e.ctx.createGain());
      c.gain.value = 0.2;
      let h = e.filter(s, "lowpass", 2600, 0.7);
      e.vib(s, l.detune, 6.5, 35, 0.05);
      let d = e.osc(s, "sine", 7),
        f = s.node(e.ctx.createGain()),
        p = s.node(e.ctx.createGain());
      ((f.gain.value = 0.35),
        (p.gain.value = 0.65),
        d.connect(f),
        f.connect(p.gain),
        l.connect(p),
        u.connect(c),
        c.connect(p),
        p.connect(h),
        h.connect(s.g),
        e.adsr(s.g.gain, o, 0.17 * r, { a: 0.02, r: 0.15 }, a),
        s.src(d),
        s.src(u),
        s.src(l),
        s.done());
    },
    marimba(e, t, n, o, a, r, i) {
      let s = e.voice(o, o + 1.2, i, { send: t.send ?? 0.35 });
      if (!s) return;
      let l = e.osc(s, "sine", n),
        u = e.osc(s, "sine", n * 4),
        c = s.node(e.ctx.createGain()),
        h = s.node(e.ctx.createGain());
      (e.decay(c.gain, o, 1, 0.28),
        e.decay(h.gain, o, 0.35, 0.045),
        l.connect(c),
        u.connect(h),
        c.connect(s.g),
        h.connect(s.g),
        (s.g.gain.value = 0.2 * r),
        s.src(u),
        s.src(l),
        s.done());
    },
    sub(e, t, n, o, a, r, i) {
      let s = e.voice(o, o + a + 0.15, i, { send: 0 });
      if (!s) return;
      let l = e.filter(s, "lowpass", 320, 0.8),
        u = e.osc(s, "sine", n * 1.06, { to: n, tau: 0.04 }),
        c = e.osc(s, "triangle", n),
        h = s.node(e.ctx.createGain());
      ((h.gain.value = 0.35),
        u.connect(l),
        c.connect(h),
        h.connect(l),
        l.connect(s.g),
        e.adsr(s.g.gain, o, 0.3 * r, { a: 0.006, r: 0.07 }, a),
        s.src(c),
        s.src(u),
        s.done());
    },
    fbass(e, t, n, o, a, r, i) {
      let s = e.voice(o, o + a + 0.1, i, { send: 0.05 });
      if (!s) return;
      let l = e.filter(s, "lowpass", Math.min(5e3, n * 9), 4, { to: n * 1.6, tau: 0.09 }),
        u = e.osc(s, "sawtooth", n),
        c = e.osc(s, "sine", n),
        h = s.node(e.ctx.createGain());
      ((h.gain.value = 0.5),
        u.connect(l),
        c.connect(h),
        h.connect(s.g),
        l.connect(s.g),
        e.adsr(s.g.gain, o, 0.2 * r, { a: 0.004, r: 0.06 }, a),
        s.src(c),
        s.src(u),
        s.done());
    },
    stab(e, t, n, o, a, r, i) {
      let s = e.voice(o, o + a + 0.25, i, { send: t.send ?? 0.25 });
      if (!s) return;
      let l = e.filter(s, "lowpass", Math.min(7e3, n * 14), 1, {
        to: Math.max(300, n * 3.5),
        tau: 0.12,
      });
      for (let u of [-11, 0, 11]) {
        let c = e.osc(s, "sawtooth", n, { detune: u });
        (c.connect(l), s.src(c));
      }
      (l.connect(s.g),
        e.adsr(s.g.gain, o, 0.13 * r, { a: 0.008, d: 0.09, s: 0.55, r: 0.09 }, a),
        s.done());
    },
    shamisen(e, t, n, o, a, r, i) {
      let s = t.decay ?? 0.22,
        l = e.voice(o, o + s * 6 + 0.05, i, { send: t.send ?? 0.25 });
      if (!l) return;
      let u = l.node(e.ctx.createWaveShaper());
      u.curve = e.drive2;
      let c = e.filter(l, "peaking", 1900, 1.4),
        h = e.filter(l, "highpass", 240, 0.7),
        d = l.node(e.ctx.createGain());
      c.gain.value = 4.5;
      let f = e.osc(l, "sawtooth", n * 1.025, { to: n, tau: 0.035 }),
        p = e.filter(l, "lowpass", Math.min(6500, n * 8), 0.8, { to: n * 2.6, tau: s });
      (a > 0.25 && e.vib(l, f.detune, 5.5, 16, 0.12),
        e.decay(d.gain, o, 0.8, s, 0.001),
        f.connect(p),
        p.connect(d),
        d.connect(u),
        u.connect(c),
        c.connect(h));
      let g = e.noiseSrc("white"),
        w = e.filter(l, "bandpass", 1500, 0.8),
        S = l.node(e.ctx.createGain());
      (e.decay(S.gain, o, 0.6, 0.014, 0.001),
        g.connect(w),
        w.connect(S),
        S.connect(h),
        h.connect(l.g),
        (l.g.gain.value = 0.19 * r),
        l.src(g, o, o + 0.1),
        l.src(f),
        l.done());
    },
    reed(e, t, n, o, a, r, i) {
      let s = e.voice(o, o + a + 0.2, i, { send: t.send ?? 0.25 });
      if (!s) return;
      let l = s.node(e.ctx.createWaveShaper());
      l.curve = e.drive2;
      let u = e.filter(s, "peaking", 520, 2.5),
        c = e.filter(s, "peaking", 1250, 3),
        h = e.filter(s, "lowpass", 3e3, 0.7);
      ((u.gain.value = 6), (c.gain.value = 2.5));
      let d = e.osc(s, "sawtooth", n * 0.97, { to: n, tau: 0.05 }),
        f = e.osc(s, "square", n, { detune: -7 }),
        p = s.node(e.ctx.createGain()),
        g = s.node(e.ctx.createGain()),
        w = e.osc(s, "sine", 27),
        S = s.node(e.ctx.createGain());
      ((p.gain.value = 0.35),
        (g.gain.value = 0.92),
        (S.gain.value = 0.08),
        w.connect(S),
        S.connect(g.gain),
        d.connect(g),
        f.connect(p),
        p.connect(g),
        g.connect(l),
        l.connect(u),
        u.connect(c),
        c.connect(h),
        h.connect(s.g),
        e.vib(s, d.detune, 5, 12, 0.2),
        e.adsr(s.g.gain, o, 0.085 * r, { a: 0.025, d: 0.08, s: 0.8, r: 0.08 }, a),
        s.src(w),
        s.src(f),
        s.src(d),
        s.done());
    },
    croakbass(e, t, n, o, a, r, i) {
      let s = e.voice(o, o + a + 0.12, i, { send: 0.1 });
      if (!s) return;
      let l = e.filter(s, "lowpass", 380, 2.5),
        u = e.osc(s, "sawtooth", n * 1.08, { to: n, tau: 0.08 }),
        c = e.osc(s, "square", 18),
        h = s.node(e.ctx.createGain()),
        d = s.node(e.ctx.createGain());
      ((h.gain.value = 0.45),
        (d.gain.value = 0.55),
        c.connect(h),
        h.connect(d.gain),
        u.connect(d),
        d.connect(l),
        l.connect(s.g),
        e.adsr(s.g.gain, o, 0.22 * r, { a: 0.01, r: 0.08 }, a),
        s.src(c),
        s.src(u),
        s.done());
    },
  };
function c4(e, t, n) {
  let o = s4(t),
    a = e.ctx,
    r = Bg[t.drums.kit] || Bg.toms,
    i = {},
    s = {},
    l = [],
    u = null;
  for (let I of Wh) {
    ((i[I] = a.createGain()), (i[I].gain.value = 0), (s[I] = {}));
    let q =
        I === "drums"
          ? [
              ["peaking", 330, 0.9, -3],
              ["peaking", 3600, 0.7, 4.5],
            ]
          : I === "lead"
            ? [["peaking", 2400, 0.8, 2.5]]
            : I === "counter"
              ? [
                  ["highpass", 220, 0.7, 0],
                  ["peaking", 1800, 1.2, -3],
                ]
              : I === "bass"
                ? [["peaking", 280, 0.9, -3.5]]
                : ["pad", "arp", "riff"].includes(I)
                  ? [["peaking", 310, 0.8, I === "pad" ? -5.5 : -4]]
                  : [],
      H = i[I];
    if (["bass", "riff", "lead"].includes(I)) {
      let ie = a.createGain(),
        te = a.createWaveShaper(),
        V = a.createBiquadFilter(),
        re = a.createBiquadFilter(),
        ne = a.createGain();
      ((ie.gain.value = I === "lead" ? 2.2 : 4),
        (te.curve = e.drive2),
        (V.type = "highpass"),
        (V.frequency.value = I === "lead" ? 500 : 170),
        (re.type = "lowpass"),
        (re.frequency.value = 2600),
        (ne.gain.value = I === "bass" ? 0.012 : 0),
        H.connect(ie),
        ie.connect(te),
        te.connect(V),
        V.connect(re),
        re.connect(ne),
        ne.connect(n),
        l.push([ne.gain, I === "lead" ? 0.02 : 0.045, I === "bass" ? 0.012 : 0]));
    }
    for (let [ie, te, V, re] of q) {
      let ne = a.createBiquadFilter();
      ((ne.type = ie),
        (ne.frequency.value = te),
        (ne.Q.value = V),
        (ne.gain.value = re),
        H.connect(ne),
        (H = ne));
    }
    H.connect(n);
  }
  t.inst.pad.duck && ((u = a.createGain()), (u.gain.value = 1), u.connect(i.pad));
  let c = { ...Jl.calm },
    h = t.mix || {},
    d = t.swing || 0,
    f = t.tempo,
    p = 60 / f,
    g = p / 4,
    w = 0,
    S = !1,
    m = !1,
    T = 0,
    x = 0,
    k = 0,
    b = !1,
    v = 0,
    A = (I, q) => v >= (t.enter?.[I] ?? 0) && ((c[I] || 0) > 0 || q < T),
    j = () => t.enter?.double !== void 0 && v >= t.enter.double,
    M = (I, q, H, ie, te = 1, V = !1) => {
      let re = t.inst[I];
      if (!re) return;
      let ne = re.bank && e.bank[re.bank],
        Q = nt(t.root + (S ? Fn.up : 0) + (re.octave ?? 0) + q),
        Te = ne ? qo.recorded : qo[re.type] || qo.soft,
        Ce = I === "bass" || I === "riff" ? 0.004 : 0.009,
        Z = I === "pad" ? 1 : V ? 0.97 + 0.06 * ye() : 0.88 + 0.2 * ye();
      Te(
        e,
        re,
        Q * (1 + (ye() - 0.5) * 0.0024),
        H + ye() * (V ? 0.004 : Ce),
        ie * (I === "pad" || V ? 1 : 0.92 + 0.12 * ye()),
        te * Z,
        I === "pad" && u ? u : i[I],
        s[I],
      );
    },
    E = (I) => i4(x, I - w, f);
  function D(I, q) {
    ((x = q), (w = k), (S = I), (f = t.tempo * (I ? Fn.speed : 1)), (p = 60 / f), (g = p / 4));
    for (let [H, ie, te] of l)
      (H.cancelScheduledValues(q),
        H.setValueAtTime(H.value, q),
        I
          ? (H.linearRampToValueAtTime(ie * 3.2, q + 0.02), H.linearRampToValueAtTime(ie, q + 2.2))
          : H.linearRampToValueAtTime(te, q + 0.02));
    if (I) {
      e.pool = "music";
      try {
        (sn.crash(e, q, 1.9, i.drums),
          sn.crash(e, q + 0.02, 1.1, i.drums),
          sn.kickbig(e, q, 1.25, i.drums),
          sn.snare(e, q, 1.1, i.drums),
          e.hit("gong", q, 0.5, i.drums, 1),
          e.hit("timpani", q, 0.9, i.drums, 0));
        for (let H of [24, 36])
          qo.stab(e, { send: 0.3 }, nt(H + _l(t.root + Fn.up, 12)), q, p * 1.4, 1.3, i.riff);
      } finally {
        e.pool = "sfx";
      }
    }
  }
  function R(I, q) {
    let H = o.steps[I % o.loopSteps];
    v = H.bar;
    let ie = c.drums || 1;
    I % 2 && (q += d * g);
    let te = m && !S && [1, 2].some((V) => o.steps[(I + V) % o.loopSteps].chord);
    e.pool = "music";
    try {
      if (H.chord && A("pad", q))
        for (let V of H.chord) M("pad", V, q, H.beats * p - 0.05, H.chord.length > 3 ? 0.8 : 1);
      if (S && I % 2 === 0) {
        let V = Fn.dread[(I / 2) % 8];
        V !== null &&
          qo.stab(
            e,
            { send: 0.12 },
            nt(
              36 +
                _l(t.root + Fn.up, 12) +
                V +
                (H.now ? (_l(H.now[0], 12) > 6 ? (H.now[0] % 12) - 12 : H.now[0] % 12) : 0),
            ),
            q,
            g * 1.2,
            Fn.dreadGain,
            i.riff,
          );
      }
      if (S && e.bank.horn)
        for (let V of H.answer)
          qo.recorded(
            e,
            e4,
            nt(48 + _l(t.root + Fn.up + V.n, 12)),
            q,
            V.steps * g * 0.95,
            1,
            i.lead,
          );
      for (let V of S ? H.leadLast : H.lead)
        if (A("lead", q)) {
          let re = q + (V.late || 0) + 0.005,
            ne = V.steps * g * (V.hold ?? 0.95),
            Q = V.say ?? 1;
          M("lead", V.n, re, ne, Q, !0);
          for (let Te of [t.inst.lead.double || []].flat())
            (!S || e.bank[Te.bank]) &&
              (S || !Te.last) &&
              (j() || A("riff", q)) &&
              (e.bank[Te.bank] ? qo.recorded : qo[Te.type])(
                e,
                Te,
                nt(t.root + (S ? Fn.up : 0) + (Te.octave ?? -12) + V.n),
                re + 0.004 * ye(),
                ne * 0.96,
                (e.bank[Te.bank] ? 1 : (Te.gain ?? 0.6)) * Q,
                i.lead,
                (s[`double ${Te.bank}${Te.octave}`] ??= {}),
              );
          S &&
            qo[Fn.double](
              e,
              { send: 0.15 },
              nt(t.root + Fn.up + V.n - (t.root + (t.inst.lead.octave ?? 0) > 64 ? 12 : 0)),
              q,
              V.steps * g * 0.8,
              Fn.gain,
              i.lead,
            );
        }
      for (let V of H.counter)
        A("counter", q) &&
          M(
            "counter",
            V.n,
            q + (V.late || 0) + 0.005,
            V.steps * g * (V.hold ?? 0.9),
            (H.leadOn ? 0.62 : 0.84) * (V.say ?? 1),
            !0,
          );
      for (let V of H.bass) A("bass", q) && !te && M("bass", V.n, q, V.steps * g * 0.9, 1);
      for (let V of H.riff)
        A("riff", q) && !te && M("riff", V.n, q, V.steps * g * 0.7, 0.85 + 0.15 * ye());
      for (let V of H.arp)
        A("arp", q) && M("arp", V.n, q, g * 0.9, (H.leadOn ? 0.45 : 0.85) + 0.15 * ye());
      for (let V of H.high) A("high", q) && M("high", V.n, q, g * 0.8, 0.6 + 0.4 * ye());
      if (
        (S && H.now && (I - w) % 64 === 0 && I !== w && sn.crash(e, q, 1.3, i.drums), A("drums", q))
      )
        for (let V of m ? H.drumsLast : H.drums) {
          let re = r[V.lane],
            ne = sn[re];
          !ne ||
            (te && V.lane === "k") ||
            (ne(
              e,
              q + (V.lane === "h" ? ye() * 0.004 : 0),
              V.vel *
                ie *
                (V.lane === "h"
                  ? (I % 4 === 0 ? 1 : 0.62) * (0.8 + 0.3 * ye())
                  : 0.93 + 0.1 * ye()),
              i.drums,
            ),
            V.lane === "k" &&
              u &&
              (u.gain.cancelScheduledValues(q),
              u.gain.setValueAtTime(1, q),
              u.gain.linearRampToValueAtTime(t.inst.pad.duck, q + 0.015),
              u.gain.linearRampToValueAtTime(1, q + 0.3)));
        }
    } finally {
      e.pool = "sfx";
    }
  }
  return {
    theme: t,
    layers: i,
    compiled: o,
    start(I) {
      ((x = I),
        (k = 0),
        (w = 0),
        (b = !0),
        m && ((S = !0), (f = t.tempo * Fn.speed), (p = 60 / f), (g = p / 4)));
    },
    get surged() {
      return S;
    },
    mood(I, q, H = !1) {
      let ie = t.layers?.[I] || Jl[I] || Jl.fight;
      m = I === "last";
      for (let te of Wh) {
        let V = i[te].gain,
          re = (ie[te] || 0) * (h[te] ?? 1);
        (V.cancelScheduledValues(q),
          H
            ? V.setValueAtTime(re, q)
            : (V.setValueAtTime(V.value, q), V.linearRampToValueAtTime(re, q + Gh)),
          (c[te] = re));
      }
      T = H ? q : q + Gh;
    },
    tick(I) {
      for (; b && E(k) < I;) {
        let q = E(k);
        (m !== S && o.steps[k % o.loopSteps].chord && D(m, q), R(k, q), k++);
      }
    },
    stop() {
      b = !1;
      for (let I of Wh)
        try {
          i[I].disconnect();
        } catch {}
    },
    get next() {
      return k;
    },
    get running() {
      return b;
    },
  };
}
var h4 = new Set(["fthrow", "bthrow", "uthrow", "dthrow"]),
  u4 = (e, t, n, o = 0.2, a = 0.09, r) =>
    qh.forEach((i, s) =>
      e.tone(t + s * a, nt(n + i), {
        type: "triangle",
        dur: 0.12,
        env: { a: 0.005, r: 0.35 },
        gain: o,
        send: 0.6,
        dest: r,
        prio: 2,
      }),
    ),
  d4 = {
    glass: (e, t, { pitch: n = 1, loud: o = 1, ring: a = 1, long: r = 1 } = {}) => {
      for (let [i, s, l] of [
        [0, 1980 * n, 0.13 * o],
        [0.046, 2350 * n, 0.08 * o],
      ].slice(0, r < 1 ? 1 : 2)) {
        e.burst(t + i, { type: "highpass", f: 5200, tau: 0.003, attack: 5e-4, gain: l * 1.2 });
        for (let [u, c, h] of [
          [1, 1, 0.085 * r],
          [2.32, 0.55 * a, 0.05 * r],
          [4.25, 0.28 * a, 0.026 * r],
        ])
          e.tone(t + i, s * u, {
            type: "sine",
            tau: h,
            dur: 0.01,
            env: { a: 0.001, r: h * 2.5 },
            gain: l * c,
            send: 0.18,
          });
      }
      r >= 1 &&
        e.burst(t + 0.05, { f: 900, to: 1500, q: 2.4, tau: 0.05, attack: 0.02, gain: 0.16 * o });
    },
  },
  bn = {
    hit: {
      prio: 2,
      play(e, t) {
        let n = e.now(),
          o = St(t.dmg ?? 5, 0, 40),
          a = t.kb ?? 0,
          r = o / 40,
          i = 0.96 + ye() * 0.08,
          s = St((o - 8) / 12, 0, 1);
        (e.thump(n, St(205 - o * 5.6, 78, 200) * i, {
          to: 52,
          tau: 0.06 + o * 0.0065,
          gain: 0.5 + r * 0.6,
          prio: 2,
          send: 0.08 + r * 0.15,
        }),
          e.burst(n, {
            f: (2400 - o * 45) * i,
            q: 0.7,
            tau: 0.018 + o * 0.0016,
            gain: 0.42 + r * 0.3,
            prio: 2,
            send: 0.12,
          }),
          e.burst(n, {
            kind: "pink",
            f: 420 * i,
            q: 1.1,
            tau: 0.03 + o * 0.002,
            gain: 0.4 + s * 0.5,
            prio: 2,
            send: 0.1,
          }),
          s > 0 &&
            (e.burst(n, {
              type: "highpass",
              f: 2600,
              tau: 0.012,
              gain: 0.35 + s * 0.5,
              prio: 2,
              send: 0.15,
            }),
            e.burst(n + 0.015, {
              kind: "pink",
              f: 1600,
              to: 300,
              q: 0.6,
              tau: 0.05 + s * 0.1,
              gain: 0.75 * s,
              prio: 2,
              send: 0.2,
            }),
            e.tone(n, 130, {
              type: "sawtooth",
              to: 46,
              tau: 0.16,
              dur: 0.05 + s * 0.12,
              env: { a: 0.002, r: 0.12 },
              gain: 0.5 * s,
              lp: 900,
              prio: 2,
            }),
            e.thump(n, 150, {
              to: 58,
              tau: 0.1 + s * 0.12,
              gain: 0.7 * s,
              prio: 2,
              pitchTau: 0.13,
            })),
          a >= 60 &&
            (e.burst(n, { type: "highpass", f: 3500, tau: 0.015, gain: 0.5, prio: 2 }),
            e.thump(n + 0.01, 60, {
              to: 28,
              tau: 0.45,
              gain: 0.7 + Math.min(0.3, (a - 60) / 120),
              prio: 2,
              pitchTau: 0.2,
              send: 0.35,
            }),
            e.whoosh(n + 0.05, { dir: 1, dur: 0.3, f: 500, span: 5, gain: 0.16, prio: 2 })),
          h4.has(t.st) && e.whoosh(n - 0, { dir: 1, dur: 0.22, f: 400, gain: 0.25 }));
      },
    },
    blocked: {
      prio: 1,
      play(e, t) {
        let n = e.now(),
          o = St((t.dmg ?? 8) / 20, 0.3, 1);
        (e.thump(n, 170, { to: 78, tau: 0.075, gain: 0.8, send: 0.15 }),
          e.fm(n, 310, {
            ratio: 1.47,
            index: 2.2,
            tau: 0.08,
            indexTau: 0.03,
            gain: 0.2 + 0.15 * o,
            send: 0.3,
          }),
          e.burst(n, { f: 1500, q: 0.7, tau: 0.02, gain: 0.5 }),
          e.burst(n + 0.006, { kind: "pink", type: "lowpass", f: 700, tau: 0.06, gain: 0.35 }));
      },
    },
    powershield: {
      prio: 2,
      play(e) {
        let t = e.now();
        (e.thump(t, 215, { to: 140, tau: 0.05, gain: 0.6, prio: 2 }),
          e.fm(t, 420, { ratio: 2.41, index: 2, tau: 0.08, gain: 0.3, prio: 2 }),
          e.fm(t, 1397, { ratio: 2, index: 0.9, tau: 0.18, gain: 0.19, prio: 2, send: 0.5 }),
          e.fm(t + 0.05, 2093, {
            ratio: 2,
            index: 0.6,
            tau: 0.14,
            gain: 0.08,
            prio: 2,
            send: 0.5,
          }));
      },
    },
    break: {
      prio: 2,
      play(e) {
        let t = e.now();
        e.burst(t, { type: "highpass", f: 2500, tau: 0.12, gain: 0.5, prio: 2, send: 0.5 });
        for (let n = 0; n < 7; n++)
          e.fm(t + 0.01 + n * 0.023 + ye() * 0.01, 1400 + ye() * 2600, {
            ratio: 3.3 + ye(),
            index: 2,
            tau: 0.09 + ye() * 0.15,
            gain: 0.14,
            prio: 2,
            send: 0.6,
          });
        e.thump(t, 90, { to: 40, tau: 0.3, gain: 0.5, prio: 2 });
      },
    },
    knock: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.thump(t, 190, { to: 90, tau: 0.07, gain: 0.4 }),
          e.fm(t, 520, { ratio: 2.41, index: 3, tau: 0.09, gain: 0.2, send: 0.2 }));
      },
    },
    clink: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.fm(t, 1900 + ye() * 300, { ratio: 2.76, index: 2.6, tau: 0.09, gain: 0.3, send: 0.3 }),
          e.burst(t, { type: "highpass", f: 4200, tau: 0.012, gain: 0.3 }));
      },
    },
    decoypop: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.burst(t, {
          kind: "pink",
          f: 900,
          to: 300,
          q: 0.7,
          tau: 0.14,
          attack: 0.006,
          gain: 0.7,
          send: 0.35,
        }),
          e.fm(t, 1200, { ratio: 1.5, index: 1.4, tau: 0.16, gain: 0.12, send: 0.5 }));
      },
    },
    kindle: {
      prio: 1,
      play(e) {
        let t = e.now();
        e.burst(t, {
          kind: "pink",
          f: 600,
          to: 2200,
          q: 0.8,
          tau: 0.16,
          attack: 0.03,
          gain: 0.6,
          send: 0.25,
        });
      },
    },
    hungerfull: {
      prio: 1,
      play(e) {
        let t = e.now();
        for (let [n, o] of [
          [0, 1],
          [0.21, 0.8],
        ])
          (e.thump(t + n, 112, { to: 54, tau: 0.11, gain: 0.66 * o, send: 0.08, hard: !0 }),
            e.thump(t + n, 168, { to: 92, tau: 0.06, gain: 0.29 * o, type: "triangle" }));
        e.burst(t + 0.02, {
          kind: "pink",
          f: 420,
          to: 880,
          q: 0.7,
          tau: 0.13,
          attack: 0.2,
          gain: 0.32,
          send: 0.1,
        });
      },
    },
    axestowed: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.thump(t, 140, { to: 66, tau: 0.08, gain: 0.6 }),
          e.burst(t, { kind: "pink", f: 1200, q: 0.8, tau: 0.012, gain: 0.55 }));
        for (let [n, o, a] of [
          [311, 0.15, 0.16],
          [517, 0.12, 0.13],
          [853, 0.08, 0.09],
          [1387, 0.035, 0.05],
        ])
          e.tone(t, n, { dur: 0.005, env: { a: 0.002, r: a }, gain: o, send: 0.2 });
        e.burst(t + 0.05, {
          kind: "pink",
          f: 2e3,
          to: 1100,
          q: 0.5,
          tau: 0.13,
          attack: 0.09,
          gain: 0.34,
          send: 0.15,
        });
      },
    },
    scorch: {
      prio: 0,
      play(e) {
        let t = e.now();
        e.burst(t, {
          kind: "white",
          f: 5200,
          to: 2400,
          q: 0.8,
          tau: 0.13,
          attack: 0.01,
          gain: 0.3,
          send: 0.2,
        });
      },
    },
    lift: {
      prio: 0,
      play(e) {
        let t = e.now();
        e.thump(t, 90, { to: 210, tau: 0.16, gain: 0.35, send: 0.4, pitchTau: 0.09 });
      },
    },
    stuck: {
      prio: 0,
      play(e) {
        let t = e.now();
        (e.thump(t, 210, { to: 120, tau: 0.045, gain: 0.4, send: 0.1 }),
          e.burst(t, { f: 1500, q: 1.4, tau: 0.02, gain: 0.35 }),
          e.fm(t + 0.012, 170, { ratio: 1.4, index: 1.2, tau: 0.12, gain: 0.16 }));
      },
    },
    clank: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.fm(t, 980, { ratio: 2.41, index: 5, tau: 0.22, gain: 0.4, send: 0.4 }),
          e.burst(t, { type: "highpass", f: 3e3, tau: 0.02, gain: 0.3 }));
      },
    },
    grab: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.burst(t, { f: 1900, q: 0.9, tau: 0.014, gain: 0.45 }),
          e.thump(t, 170, { to: 100, tau: 0.05, gain: 0.4, type: "triangle" }),
          e.whoosh(t + 0.01, { dir: 1, dur: 0.08, f: 500, span: 4, gain: 0.3 }),
          e.burst(t + 0.085, { f: 2600, q: 1.2, tau: 0.012, gain: 0.55 }),
          e.fm(t + 0.085, 520, { ratio: 2.3, index: 2, tau: 0.03, gain: 0.22 }));
      },
    },
    hop: {
      prio: 0,
      play(e, t) {
        let n = e.now(),
          o = t.full ? 1 : 0.8;
        (e.thump(n, 150, { to: 90, tau: 0.03, gain: 0.3, send: 0 }),
          e.tone(n + 0.01, 250, {
            type: "sine",
            to: t.full ? 650 : 500,
            tau: 0.1,
            dur: 0.07,
            env: { a: 0.012, r: 0.05 },
            gain: 0.17 * o,
            lp: 1200,
            send: 0.1,
          }),
          e.whoosh(n, {
            dir: 1,
            dur: t.full ? 0.2 : 0.14,
            f: 450,
            span: 3,
            gain: 0.1 * o,
            send: 0.1,
          }));
      },
    },
    airdodge: {
      prio: 0,
      play(e) {
        e.whoosh(e.now(), { dir: -1, dur: 0.18, f: 600, span: 2.5, gain: 0.13, kind: "white" });
      },
    },
    wavedash: {
      prio: 0,
      play(e, t) {
        let n = e.now(),
          o = Math.min(0.06, (t.speed || 1) * 0.02);
        (e.burst(n, {
          kind: "white",
          f: 3200,
          to: 1050,
          q: 0.7,
          tau: 0.055 + o,
          attack: 0.003,
          gain: 0.34,
          send: 0.12,
        }),
          e.burst(n, {
            kind: "pink",
            f: 900,
            to: 420,
            q: 0.6,
            tau: 0.07 + o,
            attack: 0.006,
            gain: 0.28,
            send: 0.08,
          }),
          e.thump(n, 130, { to: 85, tau: 0.018, gain: 0.3 }));
      },
    },
    softland: {
      prio: 0,
      play(e) {
        (e.burst(e.now(), {
          kind: "pink",
          type: "lowpass",
          f: 900,
          tau: 0.035,
          gain: 0.26,
          send: 0,
        }),
          e.burst(e.now(), { kind: "pink", f: 2300, q: 0.8, tau: 0.02, gain: 0.14, send: 0 }));
      },
    },
    lcancel: {
      prio: 0,
      play(e, t) {
        if (t.ok) {
          let n = e.now();
          (e.burst(n, { f: 3400, q: 1, tau: 0.009, gain: 0.55, send: 0 }),
            e.thump(n, 340, { to: 190, tau: 0.018, gain: 0.45, send: 0 }),
            e.burst(n + 0.022, { f: 5200, q: 1.6, tau: 0.007, gain: 0.35, send: 0 }));
        }
      },
    },
    autocancel: {
      prio: 0,
      play(e) {
        let t = e.now();
        (e.burst(t, { kind: "pink", f: 1500, q: 0.8, tau: 0.02, gain: 0.3, send: 0 }),
          e.tone(t + 0.03, 1900, {
            type: "triangle",
            dur: 0.012,
            env: { a: 0.001, r: 0.03 },
            gain: 0.22,
            send: 0.05,
          }));
      },
    },
    slipped: {
      prio: 0,
      play(e) {
        let t = e.now();
        (e.burst(t, { kind: "pink", f: 1200, q: 0.8, tau: 0.05, gain: 0.2 }),
          e.tone(t, 760, {
            type: "triangle",
            to: 300,
            tau: 0.13,
            dur: 0.1,
            env: { a: 0.01, r: 0.05 },
            gain: 0.16,
            lp: 1500,
          }),
          e.thump(t + 0.12, 140, { to: 80, tau: 0.04, gain: 0.35 }));
      },
    },
    fastfall: {
      prio: 0,
      play(e) {
        (e.whoosh(e.now(), { dir: -1, dur: 0.12, f: 700, span: 3, gain: 0.1, kind: "white" }),
          e.tone(e.now(), 620, {
            to: 240,
            tau: 0.09,
            dur: 0.06,
            env: { a: 0.004, r: 0.04 },
            gain: 0.08,
            lp: 1200,
            send: 0,
          }));
      },
    },
    ledge: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.burst(t, { f: 3400, q: 1, tau: 0.008, gain: 0.5 }),
          e.burst(t + 0.026, { f: 1700, q: 1.4, tau: 0.014, gain: 0.5 }),
          e.thump(t + 0.024, 230, { to: 175, tau: 0.035, gain: 0.45, type: "triangle" }),
          e.burst(t + 0.05, {
            kind: "pink",
            f: 1100,
            q: 0.8,
            tau: 0.03,
            attack: 0.01,
            gain: 0.16,
          }));
      },
    },
    hooked: {
      prio: 1,
      play(e) {
        let t = e.now();
        e.burst(t, { type: "highpass", f: 3e3, tau: 0.01, gain: 0.5 });
        for (let [n, o, a] of [
          [480, 0.12, 0.3],
          [1130, 0.08, 0.2],
          [2050, 0.05, 0.14],
        ])
          e.tone(t, n, {
            type: "triangle",
            to: n * (n < 500 ? 0.85 : 0.97),
            tau: 0.1,
            dur: 0.01,
            env: { a: 0.001, r: o * 1.6 },
            gain: a,
            send: 0.25,
          });
        e.thump(t + 0.04, 190, { to: 90, tau: 0.05, gain: 0.6 });
        for (let n = 0; n < 3; n++)
          e.fm(t + 0.05 + n * 0.03, 1250 + n * 170, {
            ratio: 2.7,
            index: 4,
            tau: 0.018,
            gain: 0.13,
          });
      },
    },
    tech: {
      prio: 2,
      play(e, t) {
        let n = e.now(),
          o = t.st === "techf" || t.st === "techb" ? 1.12 : t.st === "tech" ? 1 : 0.89;
        (e.burst(n, { f: 1600, q: 0.6, tau: 0.03, gain: 0.4, prio: 2, send: 0.2 }),
          e.thump(n, 230, { to: 100, tau: 0.05, gain: 0.45, type: "triangle", prio: 2 }),
          e.fm(n + 0.012, 1175 * o, {
            ratio: 2,
            index: 1.1,
            tau: 0.09,
            gain: 0.17,
            prio: 2,
            send: 0.35,
          }),
          e.fm(n + 0.055, 1760 * o, {
            ratio: 2,
            index: 0.8,
            tau: 0.16,
            gain: 0.15,
            prio: 2,
            send: 0.45,
          }));
      },
    },
    down: {
      prio: 1,
      play(e, t) {
        let n = e.now(),
          o = St((t.speed ? Math.abs(t.speed) : 2) / 4, 0.3, 1);
        (e.thump(n, 130, { to: 50, tau: 0.14, gain: 0.5 * o + 0.2, send: 0.2 }),
          e.burst(n, { kind: "pink", type: "lowpass", f: 1500, tau: 0.09, gain: 0.55 * o }));
        for (let a = 0; a < 3; a++)
          e.burst(n + 0.05 + a * 0.03 + ye() * 0.01, {
            kind: "pink",
            f: 900 + ye() * 900,
            q: 1.6,
            tau: 0.014,
            gain: 0.22 * o,
          });
      },
    },
    bounce: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.thump(t, 165, { to: 48, tau: 0.13, gain: 0.8, send: 0.2 }),
          e.burst(t, { kind: "pink", f: 650, q: 0.7, tau: 0.06, gain: 0.5 }),
          e.tone(t + 0.05, 95, {
            type: "triangle",
            to: 190,
            tau: 0.09,
            dur: 0.07,
            env: { a: 0.01, r: 0.06 },
            gain: 0.3,
            lp: 900,
          }));
      },
    },
    ko: {
      prio: 2,
      play(e) {
        let t = e.now(),
          n = jh(e),
          o = n ? 0.8 : 1;
        (e.burst(t, {
          type: "highpass",
          f: 2600,
          tau: 0.02,
          gain: n ? 0.2 : 0.8,
          prio: 2,
          send: n ? 0 : 0.15,
        }),
          e.thump(t, 130, { to: 26, tau: 0.5, gain: o, prio: 2, pitchTau: 0.2, send: 0.4 * o }),
          e.thump(t + 0.02, 62, { to: 30, tau: 0.6, gain: 0.6 * o, prio: 2 }),
          e.burst(t, {
            kind: "white",
            type: "lowpass",
            f: n ? 2600 : 7e3,
            to: 260,
            q: 0.8,
            tau: 0.32,
            gain: 0.75 * o,
            prio: 2,
            send: n ? 0.15 : 0.5,
          }),
          e.whoosh(t + 0.04, {
            dir: -1,
            dur: 0.9,
            f: 140,
            span: n ? 8 : 14,
            gain: 0.45,
            kind: n ? "pink" : "white",
            q: 0.9,
            prio: 2,
            send: n ? 0.2 : 0.5,
            a: 0.02,
          }),
          n ||
            e.fm(t, 196, {
              ratio: 1.41,
              index: 7,
              tau: 0.5,
              indexTau: 0.12,
              gain: 0.3,
              prio: 2,
              to: 98,
              send: 0.6,
            }),
          e.swell(t + 0.25, { dur: 1.6, f: 500, to: 1e3, gain: 0.26 * o, prio: 2 }));
      },
    },
    crystal: {
      prio: 2,
      play(e, t) {
        let n = e.now(),
          o = nt(76 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 24][Math.min(9, (t.n || 1) - 1)]);
        (e.burst(n, { f: 5200, q: 0.9, tau: 0.05, gain: 0.34, prio: 2 }),
          e.fm(n, o, {
            ratio: 3,
            index: 1.4,
            tau: 0.42,
            indexTau: 0.06,
            gain: 0.22,
            prio: 2,
            send: 0.6,
          }),
          e.fm(n + 0.03, o * 2, {
            ratio: 2,
            index: 0.6,
            tau: 0.25,
            gain: 0.08,
            prio: 1,
            send: 0.7,
          }));
      },
    },
    mothwarn: {
      prio: 2,
      play(e, t) {
        let n = e.now(),
          o = 0.6 * (t.side || 0);
        for (let [a, r] of [
          [0, 1480],
          [0.075, 1860],
        ])
          (e.fm(n + a, r, {
            ratio: 1.5,
            index: 2.2,
            tau: 0.045,
            indexTau: 0.03,
            gain: 0.13,
            prio: 2,
            send: 0.15,
          }),
            e.burst(n + a, { f: r * 2, q: 3, tau: 0.02, gain: 0.16, prio: 2, pan: o }));
      },
    },
    mothdown: {
      prio: 1,
      play(e, t) {
        let n = e.now();
        if (!t.struck) {
          e.burst(n, { kind: "pink", f: 1900, to: 700, q: 0.8, tau: 0.11, gain: 0.34, send: 0.25 });
          for (let o = 0; o < 4; o++)
            e.burst(n + 0.03 + o * 0.032, {
              kind: "pink",
              f: 1300 - o * 170,
              q: 1.8,
              tau: 0.012,
              gain: 0.2 - o * 0.03,
            });
          t.big &&
            [0, 7, 12].forEach((o, a) =>
              e.fm(n + 0.05 + a * 0.07, nt(74 + o), {
                ratio: 3,
                index: 1.1,
                tau: 0.28,
                indexTau: 0.06,
                gain: 0.16,
                prio: 2,
                send: 0.6,
              }),
            );
        }
      },
    },
    rival: {
      prio: 2,
      play(e) {
        let t = e.now();
        for (let [n, o] of [
          [0, 45],
          [0.42, 45],
          [0.84, 51],
        ])
          (e.fm(t + n, nt(o), {
            ratio: 1,
            index: 3.2,
            tau: 0.5,
            indexTau: 0.25,
            gain: 0.3,
            prio: 2,
            send: 0.4,
          }),
            e.fm(t + n, nt(o + 7), {
              ratio: 1,
              index: 2.4,
              tau: 0.45,
              indexTau: 0.2,
              gain: 0.18,
              prio: 2,
              send: 0.4,
            }),
            e.thump(t + n, 120, { to: 45, tau: 0.16, gain: 0.8, prio: 2, send: 0.2 }));
      },
    },
    respawn: {
      prio: 2,
      play(e) {
        let t = e.now();
        (e.tone(t, 330, {
          type: "triangle",
          to: 660,
          tau: 0.18,
          dur: 0.2,
          env: { a: 0.006, r: 0.24 },
          gain: 0.28,
          prio: 2,
          send: 0.4,
        }),
          e.tone(t, 660, {
            type: "sine",
            to: 1320,
            tau: 0.18,
            dur: 0.2,
            env: { a: 0.006, r: 0.24 },
            gain: 0.12,
            prio: 2,
            send: 0.5,
          }),
          e.burst(t, { f: 2600, q: 0.8, tau: 0.01, gain: 0.25, prio: 2 }),
          e.burst(t + 0.05, {
            f: 2200,
            to: 5e3,
            q: 0.8,
            tau: 0.12,
            attack: 0.05,
            gain: 0.12,
            send: 0.5,
            prio: 2,
          }),
          e.fm(t + 0.2, 1320, { ratio: 3, index: 1, tau: 0.18, gain: 0.13, prio: 2, send: 0.6 }));
      },
    },
    revived: {
      prio: 2,
      play(e) {
        let t = e.now();
        ([0, 4, 7, 12, 16].forEach((n, o) =>
          e.fm(t + o * 0.055, nt(76 + n), {
            ratio: 3,
            index: 1.2,
            tau: 0.3,
            indexTau: 0.08,
            gain: 0.17,
            prio: 2,
            send: 0.7,
          }),
        ),
          e.whoosh(t, {
            dir: 1,
            dur: 0.35,
            f: 2e3,
            span: 3.5,
            gain: 0.14,
            kind: "white",
            prio: 2,
          }));
      },
    },
    challenger: {
      prio: 2,
      play(e) {
        let t = e.now();
        for (let [n, o, a] of [
          [0, 71, 0.24],
          [0.15, 78, 0.24],
          [0.56, 71, 0.22],
          [0.71, 83, 0.26],
        ])
          (e.fm(t + n, nt(o), {
            ratio: 3,
            index: 1.5,
            tau: 0.5,
            indexTau: 0.09,
            gain: a,
            prio: 2,
            send: 0.5,
          }),
            e.tone(t + n, nt(o - 12), {
              type: "triangle",
              dur: 0.05,
              env: { a: 0.003, r: 0.35 },
              gain: a * 0.6,
              prio: 2,
              send: 0.3,
            }));
        for (let n of [0, 0.56])
          e.thump(t + n, 147, { to: 123, tau: 0.22, gain: 0.35, prio: 2, send: 0.3 });
      },
    },
    count: {
      prio: 2,
      play(e) {
        let t = e.now();
        (e.tone(t, 392, {
          type: "triangle",
          dur: 0.12,
          env: { a: 0.004, r: 0.2 },
          gain: 0.34,
          prio: 2,
          send: 0.35,
        }),
          e.thump(t, 110, { to: 60, tau: 0.1, gain: 0.4, prio: 2 }));
      },
    },
    go: {
      prio: 2,
      play(e) {
        let t = e.now();
        for (let [n, o] of [
          [784, 0.3],
          [1175, 0.16],
        ])
          e.tone(t, n, {
            type: "triangle",
            dur: 0.32,
            env: { a: 0.004, r: 0.4 },
            gain: o,
            prio: 2,
            send: 0.5,
          });
        e.thump(t, 130, { to: 50, tau: 0.25, gain: 0.6, prio: 2, send: 0.3 });
      },
    },
    over: {
      prio: 2,
      play(e, t) {
        let n = e.now();
        (e.thump(n, 80, { to: 40, tau: 0.5, gain: 0.7, prio: 2, send: 0.4 }),
          u4(e, n + 0.15, t && t.winner === null ? 57 : 62, 0.22, 0.14),
          e.swell(n + 0.2, { dur: 2, f: 400, to: 1200, gain: 0.3, prio: 2 }));
      },
    },
    victory: {
      prio: 2,
      play(e, t) {
        let n = e.now() + 0.05,
          o = t?.tune || { root: 62, wave: "triangle", gap: 0.12 },
          a = o.wave === "sawtooth" || o.wave === "square" ? 0.1 : 0.2,
          r = n + 4 * o.gap + 0.06;
        (qh.forEach((i, s) => {
          (e.tone(n + s * o.gap, nt(o.root + i), {
            type: o.wave,
            dur: o.gap * 0.9,
            env: { a: 0.006, r: 0.12 },
            gain: a,
            prio: 2,
            send: 0.35,
          }),
            e.tone(n + s * o.gap, nt(o.root + i - 12), {
              type: "triangle",
              dur: o.gap,
              env: { a: 0.006, r: 0.12 },
              gain: 0.14,
              prio: 2,
              send: 0.2,
            }));
        }),
          [0, 7, 12, 16, 19].forEach((i, s) =>
            e.tone(r + s * 0.018, nt(o.root + i), {
              type: s < 2 ? "triangle" : o.wave,
              dur: 0.7,
              env: { a: 0.01, r: 1 },
              gain: s < 2 ? 0.17 : a * 0.6,
              prio: 2,
              send: 0.6,
            }),
          ),
          e.thump(r, 90, { to: 45, tau: 0.25, gain: 0.5, prio: 2, send: 0.3 }),
          e.burst(r, {
            kind: "white",
            type: "highpass",
            f: 5e3,
            tau: 0.4,
            gain: 0.1,
            prio: 2,
            send: 0.5,
          }));
      },
    },
    slam: {
      prio: 2,
      play(e, t) {
        let n = e.now(),
          o = t?.tone === "lose";
        (e.whoosh(n - 0.02, { dir: 1, dur: 0.12, f: 700, gain: 0.25 }),
          e.thump(n + 0.02, o ? 90 : 130, {
            to: 38,
            tau: o ? 0.4 : 0.24,
            gain: 1,
            prio: 2,
            send: 0.3,
          }),
          e.burst(n + 0.02, {
            f: o ? 500 : 1400,
            q: 0.6,
            tau: 0.06,
            gain: 0.6,
            prio: 2,
            send: 0.2,
          }),
          o
            ? [57, 53].forEach((a, r) =>
                e.tone(n + 0.12 + r * 0.3, nt(a), {
                  type: "triangle",
                  dur: 0.4,
                  env: { a: 0.02, r: 0.5 },
                  gain: 0.16,
                  prio: 2,
                  send: 0.5,
                }),
              )
            : e.burst(n + 0.02, {
                kind: "white",
                type: "highpass",
                f: 6e3,
                tau: 0.35,
                gain: 0.12,
                prio: 2,
                send: 0.5,
              }));
      },
    },
    statrow: {
      prio: 1,
      play(e, t) {
        let n = e.now();
        (e.thump(n, 210 + 18 * (t?.n || 0), { to: 95, tau: 0.05, gain: 0.45, prio: 1 }),
          e.burst(n, { f: 2600, q: 1, tau: 0.018, gain: 0.3, prio: 1 }));
      },
    },
    ranktick: {
      prio: 1,
      play(e, t) {
        let n = e.now(),
          o = 520 * 2 ** ((t?.u || 0) * 1.25);
        e.tone(n, o, {
          type: "triangle",
          dur: 0.022,
          env: { a: 0.001, r: 0.045 },
          gain: t?.up === !1 ? 0.1 : 0.15,
          prio: 1,
          send: 0.12,
        });
      },
    },
    rankpip: {
      prio: 2,
      play(e, t) {
        let n = e.now(),
          o = [0, 2, 4, 7, 12][t?.n || 0] ?? 0;
        for (let [a, r] of [
          [0, 72],
          [0.07, 79],
        ])
          e.fm(n + a, nt(r + o), {
            ratio: 3,
            index: 1.1,
            tau: 0.3,
            indexTau: 0.07,
            gain: 0.2,
            prio: 2,
            send: 0.5,
          });
      },
    },
    rankroll: {
      prio: 2,
      play(e) {
        let t = e.now();
        for (let n = 0; n < 26; n++) {
          let o = t + 1.24 * (1 - (1 - n / 26) ** 1.25);
          (e.thump(o, 170 + n * 3, { to: 110, tau: 0.03, gain: 0.12 + n * 0.012, prio: 1 }),
            e.burst(o, { f: 1900, q: 0.7, tau: 0.022, gain: 0.08 + n * 0.008, prio: 1 }));
        }
      },
    },
    rankup: {
      prio: 2,
      play(e) {
        let t = e.now();
        (e.thump(t, 120, { to: 42, tau: 0.3, gain: 1, prio: 2, send: 0.35 }),
          e.burst(t, {
            kind: "white",
            type: "highpass",
            f: 5200,
            tau: 0.6,
            gain: 0.16,
            prio: 2,
            send: 0.6,
          }),
          [0, 4, 7, 12, 16, 19].forEach((n, o) =>
            e.fm(t + o * 0.05, nt(74 + n), {
              ratio: 3,
              index: 1.2,
              tau: 0.4,
              indexTau: 0.1,
              gain: 0.17,
              prio: 2,
              send: 0.7,
            }),
          ),
          [50, 57, 62, 66, 69].forEach((n) =>
            e.tone(t + 0.02, nt(n), {
              type: "sawtooth",
              dur: 0.75,
              env: { a: 0.012, r: 0.8 },
              gain: 0.07,
              prio: 2,
              send: 0.5,
            }),
          ));
      },
    },
    rankdown: {
      prio: 2,
      play(e) {
        let t = e.now();
        (e.thump(t, 80, { to: 40, tau: 0.3, gain: 0.7, prio: 2, send: 0.2 }),
          [64, 60, 55].forEach((n, o) =>
            e.tone(t + o * 0.13, nt(n), {
              type: "triangle",
              dur: 0.16,
              env: { a: 0.01, r: 0.3 },
              gain: 0.2,
              prio: 2,
              send: 0.4,
            }),
          ));
      },
    },
    taunt: {
      prio: 1,
      play(e, t, n) {
        let o = e.now() + 0.12,
          a = (Mo[n?.f?.[t.who]?.ch] || Mo.thorn).tune;
        [0, 7, 12].forEach((r, i) =>
          e.tone(o + i * a.gap * 0.7, nt(a.root + r), {
            type: a.wave,
            dur: a.gap * (i === 2 ? 1.6 : 0.6),
            env: { a: 0.006, r: 0.14 },
            gain: a.wave === "sawtooth" || a.wave === "square" ? 0.07 : 0.14,
            prio: 1,
            send: 0.35,
          }),
        );
      },
    },
    parry: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.fm(t, 1300, { ratio: 2.2, index: 2.5, tau: 0.12, gain: 0.35, send: 0.35 }),
          e.tone(t, 500, {
            type: "triangle",
            to: 350,
            tau: 0.08,
            dur: 0.06,
            env: { a: 0.003, r: 0.08 },
            gain: 0.2,
          }));
      },
    },
    reflect: {
      prio: 1,
      play(e) {
        let t = e.now();
        e.burst(t, { type: "highpass", f: 3200, tau: 0.007, gain: 0.55 });
        for (let [n, o] of [
          [1400, 0.22],
          [2900, 0.13],
          [4130, 0.06],
        ])
          e.tone(t, n, {
            to: n * 1.35,
            tau: 0.07,
            dur: 0.02,
            env: { a: 0.001, r: 0.18 },
            gain: o,
            send: 0.45,
          });
        e.thump(t, 260, { to: 170, tau: 0.03, gain: 0.35 });
      },
    },
    chip: {
      prio: 0,
      play(e, t) {
        let n = e.now();
        t.saved
          ? (e.burst(n, { f: 2200, q: 1.5, tau: 0.012, gain: 0.25 }),
            e.tone(n, 420, {
              type: "triangle",
              to: 260,
              tau: 0.04,
              dur: 0.03,
              env: { a: 0.002, r: 0.05 },
              gain: 0.2,
              lp: 1500,
            }))
          : (e.burst(n, { type: "highpass", f: 3200, tau: 0.008, gain: 0.4 }),
            e.fm(n, 1900 + ye() * 500, { ratio: 1.71, index: 4, tau: 0.018, gain: 0.2, send: 0.1 }),
            e.burst(n + 0.018, { f: 2600, q: 2, tau: 0.01, gain: 0.22 }));
      },
    },
    pickup: {
      prio: 1,
      play(e, t) {
        let n = e.now(),
          o = 0.86 + ye() * 0.14;
        (e.burst(n, { kind: "pink", f: 1e3 * o, q: 0.7, tau: 0.018, attack: 0.002, gain: 0.7 }),
          e.thump(n + 0.004, 230 * o, { to: 120, tau: 0.03, gain: 0.36 }),
          d4[Q0[t?.item]?.made]?.(e, n + 0.022, { pitch: o, loud: 0.7, ring: 0.5, long: 0.8 }));
      },
    },
    caught: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.burst(t, { type: "highpass", f: 2600, tau: 0.007, gain: 0.6 }),
          e.thump(t, 260, { to: 95, tau: 0.04, gain: 0.75 }),
          e.burst(t + 0.018, { f: 1100, q: 1.2, tau: 0.02, gain: 0.55 }),
          e.burst(t + 0.04, { f: 1900, q: 2.5, tau: 0.012, gain: 0.4 }));
      },
    },
    meteor: {
      prio: 2,
      play(e) {
        let t = e.now();
        (e.thump(t + 0.02, 150, {
          to: 28,
          tau: 0.42,
          gain: 0.85,
          prio: 2,
          pitchTau: 0.16,
          send: 0.3,
        }),
          e.burst(t + 0.03, {
            kind: "white",
            f: 3800,
            to: 260,
            q: 1.1,
            tau: 0.26,
            attack: 0.02,
            gain: 0.55,
            prio: 2,
            send: 0.35,
          }));
      },
    },
    boom: {
      prio: 2,
      play(e) {
        let t = e.now();
        (e.thump(t, 110, { to: 30, tau: 0.4, gain: 0.9, prio: 2, pitchTau: 0.12, send: 0.4 }),
          e.burst(t, {
            kind: "white",
            type: "lowpass",
            f: 2500,
            to: 300,
            tau: 0.3,
            gain: 0.7,
            prio: 2,
            send: 0.4,
          }),
          e.burst(t, { type: "highpass", f: 2e3, tau: 0.03, gain: 0.5, prio: 2 }),
          e.burst(t + 0.25, {
            kind: "pink",
            f: 1500,
            q: 0.4,
            tau: 0.3,
            attack: 0.1,
            gain: 0.12,
            prio: 2,
            send: 0.5,
          }));
      },
    },
    blast: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.thump(t, 140, { to: 45, tau: 0.18, gain: 0.6, send: 0.25 }),
          e.whoosh(t, { dir: 1, dur: 0.35, f: 250, span: 6, gain: 0.3, kind: "white", q: 0.8 }),
          e.burst(t, { type: "highpass", f: 1800, tau: 0.04, gain: 0.3 }));
      },
    },
    vent: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.burst(t, {
          kind: "pink",
          f: 3400,
          to: 800,
          q: 0.7,
          tau: 0.17,
          attack: 0.012,
          gain: 0.5,
          send: 0.3,
        }),
          e.swell(t, { dur: 0.55, f: 1700, to: 750, q: 0.6, gain: 0.16 }),
          e.thump(t, 105, { to: 60, tau: 0.08, gain: 0.35 }));
      },
    },
    shotgun: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.thump(t, 150, { to: 46, tau: 0.12, gain: 0.75, pitchTau: 0.09, hard: !0, send: 0.2 }),
          e.burst(t, { type: "highpass", f: 1500, tau: 0.018, gain: 0.8 }),
          e.burst(t, {
            kind: "pink",
            type: "lowpass",
            f: 1900,
            to: 500,
            tau: 0.1,
            gain: 0.95,
            send: 0.4,
          }));
        for (let n = 0; n < 6; n++)
          e.burst(t + 0.015 + ye() * 0.07, { f: 2200 + ye() * 2600, q: 2, tau: 0.008, gain: 0.3 });
        (e.burst(t + 0.17, { f: 2400, q: 3, tau: 0.009, gain: 0.28 }),
          e.fm(t + 0.17, 900, { ratio: 2.7, index: 3, tau: 0.03, gain: 0.1 }));
      },
    },
    blink: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.whoosh(t, { dir: -1, dur: 0.14, f: 1200, span: 3, gain: 0.2, kind: "white" }),
          e.tone(t + 0.03, 1800, {
            to: 600,
            tau: 0.1,
            dur: 0.08,
            env: { a: 0.003, r: 0.1 },
            gain: 0.15,
            send: 0.5,
          }),
          e.burst(t + 0.05, {
            kind: "pink",
            f: 2e3,
            q: 0.8,
            tau: 0.07,
            attack: 0.02,
            gain: 0.15,
            send: 0.4,
          }));
      },
    },
    ultimate: {
      prio: 2,
      play(e) {
        let t = e.now();
        (e.whoosh(t, { dir: 1, dur: 0.5, f: 180, span: 9, gain: 0.4, kind: "pink", q: 1 }),
          e.thump(t + 0.02, 90, { to: 34, tau: 0.5, gain: 0.8, send: 0.6 }));
        for (let [n, o] of [
          [0, 0],
          [7, 0.05],
          [12, 0.1],
        ])
          e.tone(t + o, nt(50 + n), {
            type: "sawtooth",
            to: nt(50 + n),
            tau: 0.4,
            dur: 0.5,
            env: { a: 0.03, r: 0.6 },
            gain: 0.1,
            lp: 1800,
            send: 0.7,
          });
      },
    },
    brimful: {
      prio: 2,
      play(e) {
        let t = e.now() + 0.2,
          n = 146.8;
        for (let [o, a, r, i] of [
          [1, 0.7, 0.34, 0.4],
          [2, 0.4, 0.2, 0.4],
          [2.4, 0.3, 0.1, 0.4],
          [3.98, 0.12, 0.06, 0.3],
        ])
          e.thump(t, n * o, { to: n * o, pitchTau: 0.05, tau: a, gain: r, prio: 2, send: i });
        e.burst(t, {
          kind: "pink",
          type: "lowpass",
          f: 420,
          tau: 0.05,
          attack: 0.006,
          gain: 0.22,
          prio: 2,
          send: 0.2,
        });
      },
    },
    brimbeat: {
      prio: 2,
      play(e, t) {
        let n = e.now(),
          o = t.gain ?? 1;
        (e.thump(n, 118, { to: 52, tau: 0.17, gain: 1.2 * o, prio: 2, send: 0.2 }),
          e.thump(n + 13 / 60, 98, { to: 46, tau: 0.13, gain: 0.7 * o, prio: 2, send: 0.2 }));
      },
    },
    brimlost: {
      prio: 1,
      play(e) {
        let t = e.now();
        for (let [n, o] of [
          [12, 0],
          [7, 0.08],
          [0, 0.16],
        ])
          e.tone(t + o, nt(62 + n), {
            type: "triangle",
            to: nt(57 + n),
            tau: 0.2,
            dur: 0.12,
            env: { a: 0.004, r: 0.35 },
            gain: 0.15,
            lp: 2600,
            send: 0.6,
          });
        e.whoosh(t, { dir: -1, dur: 0.5, f: 1500, span: 6, gain: 0.16, kind: "pink" });
      },
    },
    thunder: {
      prio: 2,
      play(e, t) {
        let n = e.now(),
          o = t.last ? 1.2 : t.stage ? 0.62 : 0.8,
          a = t.stage ? 1 : t.last ? 0.8 : 0.9 + 0.35 * ye();
        (e.burst(n, {
          kind: "white",
          f: 3600 * a,
          q: 0.5,
          tau: 0.035,
          gain: (t.stage ? 0.8 : 0.45) * o,
          send: t.stage ? 0.4 : 0.1,
        }),
          e.burst(n + 0.02, {
            kind: "white",
            f: 1700 * a,
            q: 0.7,
            tau: 0.12,
            gain: (t.stage ? 0.5 : 0.4) * o,
            send: t.stage ? 0.5 : 0.1,
          }),
          e.thump(n, 120 * a, { to: 30, tau: 0.42 * o, gain: o, send: t.stage ? 0.2 : 0.6 }),
          e.burst(n + 0.08, {
            kind: "pink",
            type: "lowpass",
            f: 420,
            tau: (t.stage ? 0.35 : 0.5) * o,
            gain: 0.55 * o,
            send: t.stage ? 0.2 : 0.7,
          }));
      },
    },
    marked: {
      prio: 1,
      play(e) {
        let t = e.now() + 0.05;
        (e.tone(t, 740, {
          type: "triangle",
          to: 700,
          tau: 0.09,
          dur: 0.07,
          env: { a: 0.004, r: 0.12 },
          gain: 0.2,
          send: 0.5,
        }),
          e.tone(t + 0.09, 494, {
            type: "triangle",
            to: 460,
            tau: 0.16,
            dur: 0.1,
            env: { a: 0.004, r: 0.22 },
            gain: 0.24,
            send: 0.55,
          }),
          e.burst(t, {
            kind: "pink",
            f: 1100,
            q: 1.2,
            tau: 0.09,
            attack: 0.015,
            gain: 0.12,
            send: 0.4,
          }));
      },
    },
    seek: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.whoosh(t, { dir: 1, dur: 0.18, f: 420, span: 5, gain: 0.3, kind: "white", q: 1.4 }),
          e.tone(t, 370, {
            type: "triangle",
            to: 880,
            tau: 0.17,
            dur: 0.16,
            env: { a: 0.03, r: 0.05 },
            gain: 0.14,
            send: 0.4,
          }));
      },
    },
    dagger: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.burst(t, { f: 4200, to: 7800, q: 4, tau: 0.05, attack: 0.006, gain: 0.5, send: 0.25 }),
          e.fm(t, 3900, { ratio: 1.73, index: 1.6, tau: 0.09, gain: 0.12, send: 0.4 }),
          e.whoosh(t + 0.02, {
            dir: 1,
            dur: 0.14,
            f: 1400,
            span: 3,
            gain: 0.24,
            kind: "white",
            q: 2.4,
          }));
      },
    },
    smokestep: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.burst(t, {
          kind: "pink",
          f: 900,
          to: 400,
          q: 0.6,
          tau: 0.12,
          attack: 0.01,
          gain: 0.3,
          send: 0.4,
        }),
          e.whoosh(t, { dir: 1, dur: 0.16, f: 300, span: 4, gain: 0.12 }));
      },
    },
    rooftopleap: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.thump(t, 185, { to: 62, tau: 0.075, gain: 0.85, pitchTau: 0.07 }),
          e.burst(t, { f: 1500, q: 0.8, tau: 0.03, gain: 0.5 }),
          e.whoosh(t + 0.015, {
            dir: 1,
            dur: 0.26,
            f: 700,
            span: 5.7,
            gain: 0.5,
            kind: "white",
            q: 0.9,
            a: 0.02,
          }),
          e.whoosh(t + 0.02, { dir: 1, dur: 0.3, f: 260, span: 4, gain: 0.35 }));
      },
    },
    counter: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.burst(t, { type: "highpass", f: 4e3, tau: 0.012, gain: 0.45 }),
          e.fm(t, 1250, { ratio: 2.41, index: 7, tau: 0.22, gain: 0.3, send: 0.4 }),
          e.thump(t, 220, { to: 110, tau: 0.05, gain: 0.45 }),
          e.tone(t + 0.03, 520, {
            type: "sawtooth",
            to: 1500,
            tau: 0.22,
            dur: 0.2,
            env: { a: 0.04, r: 0.1 },
            gain: 0.09,
            lp: 3e3,
            send: 0.5,
          }));
      },
    },
    whipcrack: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.whoosh(t - 0, { dir: 1, dur: 0.1, f: 800, span: 5, gain: 0.2, kind: "white", q: 2 }),
          e.burst(t + 0.08, {
            type: "highpass",
            f: 2500,
            tau: 0.018,
            gain: 0.7,
            send: 0.35,
            echo: 0.3,
          }),
          e.thump(t + 0.08, 400, { to: 150, tau: 0.02, gain: 0.3 }));
      },
    },
    firebomb: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.thump(t, 140, { to: 42, tau: 0.16, gain: 0.8, send: 0.25 }),
          e.burst(t, {
            kind: "pink",
            f: 500,
            to: 1500,
            q: 0.6,
            tau: 0.16,
            attack: 0.012,
            gain: 0.5,
            send: 0.3,
          }));
        for (let n = 0; n < 13; n++)
          e.burst(t + 0.05 + n * 0.037 + ye() * 0.012, {
            kind: "pink",
            type: "lowpass",
            f: 520 + ye() * 700,
            tau: 0.028,
            attack: 0.008,
            gain: (0.45 + ye() * 0.3) * (1 - n / 15),
            send: 0.2,
          });
        for (let n = 0; n < 11; n++)
          e.burst(t + 0.06 + ye() * 0.5, {
            f: 2600 + ye() * 3600,
            q: 2,
            tau: 0.004 + ye() * 0.004,
            gain: 0.26,
          });
      },
    },
    fireburst: {
      prio: 2,
      play(e) {
        let t = e.now();
        (e.burst(t, { type: "highpass", f: 1500, tau: 0.05, gain: 0.5, prio: 2 }),
          e.burst(t, {
            kind: "pink",
            f: 700,
            to: 2500,
            q: 0.5,
            tau: 0.3,
            attack: 0.03,
            gain: 0.5,
            prio: 2,
            send: 0.4,
          }),
          e.thump(t, 120, { to: 50, tau: 0.2, gain: 0.5, prio: 2 }));
        for (let n = 0; n < 6; n++)
          e.fm(t + 0.02 + n * 0.03, 2e3 + ye() * 3e3, {
            ratio: 3.7,
            index: 1.5,
            tau: 0.05,
            gain: 0.08,
            send: 0.4,
          });
      },
    },
    hookpull: {
      prio: 1,
      play(e) {
        let t = e.now();
        e.whoosh(t, { dir: 1, dur: 0.12, f: 1e3, span: 3, gain: 0.2, kind: "white" });
        for (let n = 0; n < 5; n++)
          e.fm(t + n * 0.035, 1900 + (n % 2) * 300, {
            ratio: 2.7,
            index: 3,
            tau: 0.03,
            gain: 0.12,
            send: 0.2,
          });
        e.whoosh(t + 0.18, { dir: -1, dur: 0.3, f: 300, span: 4, gain: 0.22 });
      },
    },
    batrise: {
      prio: 1,
      play(e) {
        let t = e.now(),
          n = 0;
        for (let o = 0; o < 11; o++)
          (e.burst(t + n, {
            kind: "pink",
            f: 480 + o * 85 + ye() * 240,
            to: 300 + o * 40,
            q: 0.7 + ye() * 0.5,
            tau: 0.013 + ye() * 0.013,
            attack: 0.007 + ye() * 0.01,
            gain: 0.32 + ye() * 0.3,
            send: 0.3,
            pan: ye() * 1.4 - 0.7,
          }),
            (n += 0.018 + ye() * 0.045));
        for (let o = 0; o < 4; o++)
          e.tone(t + 0.05 + ye() * 0.3, 3900 + ye() * 1500, {
            to: 3300,
            tau: 0.03,
            dur: 0.015,
            env: { a: 0.002, r: 0.02 },
            gain: 0.05,
            send: 0.5,
          });
        e.whoosh(t, { dir: 1, dur: 0.45, f: 350, span: 5, gain: 0.2 });
      },
    },
    bloodthirst: {
      prio: 1,
      play(e) {
        let t = e.now();
        for (let [n, o, a] of [
          [88, 0.34, 0],
          [93, 0.3, 0.02],
        ])
          e.tone(t + a, n, {
            type: "sawtooth",
            to: n * 0.62,
            tau: 0.34,
            dur: 0.34,
            env: { a: 0.03, r: 0.12 },
            gain: o,
            lp: 700,
            send: 0.3,
          });
        for (let n = 0; n < 13; n++)
          e.burst(t + n * 0.027, {
            kind: "pink",
            f: 420 + (n % 3) * 140,
            to: 260,
            q: 2.8,
            tau: 0.013,
            gain: 0.7 * Math.sin(((n + 1) / 14) * 3.1),
            send: 0.2,
          });
        (e.thump(t + 0.36, 84, { to: 34, tau: 0.12, gain: 0.9 }),
          e.thump(t + 0.5, 84, { to: 34, tau: 0.12, gain: 0.7 }));
      },
    },
    flamebreath: {
      prio: 1,
      held: !0,
      play(e) {
        let t = e.now();
        (e.thump(t, 95, { to: 40, tau: 0.14, gain: 0.6 }),
          e.burst(t, {
            kind: "pink",
            type: "lowpass",
            f: 500,
            to: 3200,
            q: 0.6,
            tau: 0.22,
            attack: 0.05,
            gain: 0.7,
            send: 0.3,
          }));
      },
    },
    dragonrush: {
      prio: 1,
      play(e) {
        let t = e.now();
        for (let n of [92, 97])
          e.tone(t, n, {
            type: "sawtooth",
            to: n * 1.35,
            tau: 0.26,
            dur: 0.3,
            env: { a: 0.04, r: 0.16 },
            gain: 0.09,
            lp: 520,
            send: 0.2,
          });
        (e.thump(t, 118, { to: 66, tau: 0.2, gain: 0.6, pitchTau: 0.2, hard: !0 }),
          e.whoosh(t, { dir: 1, dur: 0.42, f: 190, span: 8, gain: 0.75, kind: "pink", q: 0.7 }),
          e.whoosh(t + 0.05, {
            dir: 1,
            dur: 0.3,
            f: 700,
            span: 5,
            gain: 0.38,
            kind: "white",
            q: 0.8,
          }));
        for (let n = 0; n < 8; n++)
          e.burst(t + 0.03 + n * 0.04 + ye() * 0.015, {
            kind: "pink",
            type: "lowpass",
            f: 420 + n * 90,
            tau: 0.025,
            attack: 0.006,
            gain: 0.5,
            send: 0.2,
          });
      },
    },
    dragonslam: {
      prio: 2,
      play(e) {
        let t = e.now();
        (e.burst(t, { type: "highpass", f: 2200, tau: 0.02, gain: 0.7, prio: 2 }),
          e.thump(t, 120, { to: 27, tau: 0.5, gain: 1, prio: 2, pitchTau: 0.16, send: 0.3 }),
          e.burst(t, {
            kind: "pink",
            type: "lowpass",
            f: 2600,
            to: 240,
            tau: 0.26,
            gain: 0.95,
            prio: 2,
            send: 0.3,
          }));
        for (let n = 0; n < 9; n++) {
          let o = 0.07 + n * 0.05 + ye() * 0.03;
          (e.burst(t + o, {
            f: 700 + ye() * 1700,
            q: 2.2,
            tau: 0.018,
            gain: 0.5 - n * 0.045,
            prio: 2,
            send: 0.25,
          }),
            n % 3 === 0 && e.thump(t + o, 180 + ye() * 80, { to: 80, tau: 0.03, gain: 0.35 }));
        }
      },
    },
    moltenwings: {
      prio: 1,
      play(e) {
        let t = e.now();
        for (let [n, o] of [
          [0, 1],
          [0.21, 0.8],
        ])
          (e.thump(t + n, 120, { to: 40, tau: 0.12, gain: 0.85 * o, pitchTau: 0.09 }),
            e.burst(t + n, {
              kind: "pink",
              f: 900,
              to: 220,
              q: 0.6,
              tau: 0.09,
              attack: 0.03,
              gain: 0.95 * o,
              send: 0.2,
            }));
        for (let n = 0; n < 7; n++)
          e.burst(t + 0.05 + n * 0.05, {
            type: "highpass",
            f: 2600 + ye() * 2e3,
            tau: 0.006,
            gain: 0.18,
          });
      },
    },
    eruption: {
      prio: 2,
      play(e) {
        let t = e.now();
        (e.thump(t, 70, { to: 25, tau: 0.6, gain: 1, prio: 2, pitchTau: 0.25, send: 0.4 }),
          e.burst(t, {
            kind: "pink",
            type: "lowpass",
            f: 2e3,
            to: 200,
            tau: 0.5,
            gain: 0.7,
            prio: 2,
            send: 0.4,
          }),
          e.swell(t + 0.05, { dur: 0.9, f: 300, to: 1800, gain: 0.4, prio: 2 }));
        for (let n = 0; n < 8; n++)
          e.burst(t + 0.1 + n * 0.06 + ye() * 0.03, {
            f: 2500 + ye() * 2e3,
            q: 2,
            tau: 0.03,
            gain: 0.15,
            send: 0.4,
          });
      },
    },
    armor: {
      prio: 1,
      play(e, { part: t = 1 } = {}) {
        let n = e.now();
        (e.burst(n, { type: "highpass", f: 2800, tau: 0.01, gain: t * 0.55 }),
          e.fm(n, 420, {
            ratio: 2.76,
            index: 8,
            tau: 0.22,
            indexTau: 0.07,
            gain: t * 0.42,
            send: 0.4,
          }),
          e.fm(n, 1130, { ratio: 1.41, index: 3, tau: 0.12, gain: t * 0.2, send: 0.4 }),
          e.thump(n, 170, { to: 70, tau: 0.07, gain: t * 0.7 }));
      },
    },
    gravitywell: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.tone(t, 400, {
          type: "sine",
          to: 55,
          tau: 0.5,
          dur: 0.5,
          env: { a: 0.02, r: 0.2 },
          gain: 0.35,
          send: 0.5,
        }),
          e.whoosh(t, { dir: -1, dur: 0.5, f: 200, span: 8, gain: 0.2, kind: "white", q: 2 }));
      },
    },
    pullpunch: {
      prio: 1,
      play(e) {
        let t = e.now();
        e.whoosh(t, { dir: -1, dur: 0.17, f: 260, span: 9, gain: 0.35, kind: "white", q: 1.6 });
        let n = t + 0.17;
        (e.burst(n, { type: "highpass", f: 1800, tau: 0.014, gain: 0.65 }),
          e.burst(n, { f: 700, q: 0.7, tau: 0.05, gain: 0.8 }),
          e.thump(n, 160, { to: 42, tau: 0.15, gain: 1, pitchTau: 0.07, send: 0.2 }));
      },
    },
    rocketboots: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.burst(t, {
          kind: "white",
          type: "lowpass",
          f: 3e3,
          to: 1200,
          q: 0.5,
          tau: 0.4,
          attack: 0.02,
          gain: 0.45,
          send: 0.3,
        }),
          e.thump(t, 110, { to: 70, tau: 0.3, gain: 0.35 }),
          e.whoosh(t, { dir: 1, dur: 0.5, f: 150, span: 5, gain: 0.15 }));
      },
    },
    hover: { prio: 0, held: !0, play() {} },
    lowgravity: {
      prio: 1,
      play(e) {
        let t = e.now();
        for (let [n, o] of [
          [0, 0],
          [7, 3],
          [14, -4],
        ])
          e.tone(t, nt(57 + n), {
            type: "triangle",
            to: nt(50 + n),
            tau: 0.8,
            dur: 0.7,
            detune: o,
            env: { a: 0.08, r: 0.7 },
            gain: 0.11,
            lp: 1600,
            send: 0.8,
          });
        (e.whoosh(t, { dir: -1, dur: 0.8, f: 200, span: 6, gain: 0.16 }),
          e.thump(t, 70, { to: 38, tau: 0.25, gain: 0.4 }));
      },
    },
    junktoss: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.whoosh(t, { dir: 1, dur: 0.22, f: 350, span: 3, gain: 0.18 }),
          e.fm(t, 700, { ratio: 2.9, index: 3, tau: 0.05, gain: 0.2 }),
          e.burst(t, { f: 1500, q: 1, tau: 0.02, gain: 0.2 }));
      },
    },
    junkland: {
      prio: 1,
      play(e, { part: t = 1 } = {}) {
        let n = e.now();
        (e.thump(n, 150, { to: 58, tau: 0.09, gain: t * 0.8, hard: !0 }),
          e.burst(n, { kind: "pink", type: "lowpass", f: 700, tau: 0.06, gain: t * 0.5 }),
          [0, 0.03, 0.07, 0.115, 0.18, 0.25].forEach((o, a) => {
            let r = o + ye() * 0.012;
            (e.fm(n + r, 330 + ye() * 620, {
              ratio: 2.13 + ye() * 1.9,
              index: 7,
              tau: 0.022,
              indexTau: 0.02,
              gain: t * (0.17 - a * 0.02),
              send: 0.15,
            }),
              e.burst(n + r, {
                f: 900 + ye() * 1900,
                q: 0.9,
                tau: 0.014,
                gain: t * (0.3 - a * 0.035),
              }));
          }));
      },
    },
    wreckingball: {
      prio: 1,
      play(e) {
        let t = e.now(),
          n = t + 0.12;
        e.whoosh(t, { dir: 1, dur: 0.2, f: 130, span: 6, gain: 0.4, q: 0.8 });
        for (let o = 0; o < 4; o++)
          e.fm(t + o * 0.03, 1700 + (o % 3) * 240, { ratio: 2.7, index: 4, tau: 0.02, gain: 0.12 });
        e.thump(n, 110, { to: 30, tau: 0.32, gain: 1, pitchTau: 0.1, send: 0.25 });
        for (let [o, a, r, i] of [
          [172, 2.76, 0.16, 0.24],
          [263, 3.89, 0.1, 0.2],
          [417, 1.83, 0.06, 0.16],
        ])
          e.fm(n, o, { ratio: a, index: 9, tau: r, indexTau: 0.05, gain: i, send: 0.35 });
        (e.burst(n, { kind: "pink", type: "lowpass", f: 900, tau: 0.07, gain: 0.7, send: 0.3 }),
          e.burst(n, { f: 1700, q: 0.6, tau: 0.03, gain: 0.7 }));
      },
    },
    wreckingspin: { prio: 0, held: !0, play() {} },
    chimney: {
      prio: 1,
      play(e) {
        let t = e.now();
        for (let n = 0; n < 4; n++)
          (e.burst(t + n * 0.085, {
            kind: "pink",
            f: 520 + n * 60,
            to: 240,
            q: 1.1,
            tau: 0.03,
            attack: 0.008,
            gain: 0.95 - n * 0.12,
            send: 0.35,
          }),
            e.thump(t + n * 0.085, 125, { to: 60, tau: 0.04, gain: 0.5 - n * 0.07 }));
      },
    },
    bolton: {
      prio: 1,
      play(e) {
        (bn.trapset.play(e, { part: 0.8 }), bn.armor.play(e, { part: 0.8 }));
      },
    },
    platebreak: {
      prio: 1,
      play(e) {
        (bn.armor.play(e, { part: 1.35 }), bn.junkland.play(e, { part: 0.9 }));
      },
    },
    trapset: {
      prio: 1,
      play(e, { part: t = 1 } = {}) {
        let n = e.now();
        for (let o = 0; o < 6; o++)
          (e.burst(n + o * 0.036, { f: 2400 + o * 160, q: 3, tau: 0.007, gain: t * 0.5 }),
            e.fm(n + o * 0.036, 900 + o * 50, {
              ratio: 2.1,
              index: 3,
              tau: 0.012,
              gain: t * 0.16,
            }));
        (e.thump(n + 0.24, 210, { to: 95, tau: 0.05, gain: t * 0.7 }),
          e.fm(n + 0.24, 640, { ratio: 3.41, index: 5, tau: 0.08, gain: t * 0.3 }));
      },
    },
    trapsnap: {
      prio: 2,
      play(e) {
        let t = e.now();
        e.fm(t, 2100, { ratio: 1.5, index: 2, tau: 0.02, gain: 0.25, prio: 2 });
        for (let [n, o] of [
          [0.03, 1],
          [0.048, 0.8],
        ])
          (e.burst(t + n, { type: "highpass", f: 1700, tau: 0.018, gain: 0.8 * o, prio: 2 }),
            e.fm(t + n, 610, {
              ratio: 3.41,
              index: 9,
              tau: 0.13,
              indexTau: 0.05,
              gain: 0.45 * o,
              prio: 2,
              send: 0.35,
            }));
        e.thump(t + 0.03, 210, { to: 52, tau: 0.1, gain: 0.85, prio: 2 });
      },
    },
    trip: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.tone(t, 750, {
          type: "triangle",
          to: 1700,
          tau: 0.1,
          dur: 0.09,
          env: { a: 0.005, r: 0.03 },
          gain: 0.2,
        }),
          e.burst(t, { f: 2600, to: 3800, q: 5, tau: 0.04, attack: 0.01, gain: 0.35 }),
          e.thump(t + 0.19, 130, { to: 50, tau: 0.1, gain: 0.85 }),
          e.burst(t + 0.19, { kind: "pink", f: 700, q: 0.7, tau: 0.05, gain: 0.55 }));
      },
    },
    swallow: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.tone(t, 420, {
          type: "sine",
          to: 130,
          tau: 0.09,
          dur: 0.08,
          env: { a: 0.004, r: 0.03 },
          gain: 0.45,
          lp: 900,
        }),
          e.tone(t + 0.12, 110, {
            type: "triangle",
            to: 330,
            tau: 0.08,
            dur: 0.07,
            env: { a: 0.006, r: 0.04 },
            gain: 0.5,
            lp: 900,
          }),
          e.burst(t + 0.1, { kind: "pink", f: 350, to: 800, q: 3.5, tau: 0.04, gain: 0.7 }),
          e.thump(t + 0.24, 95, { to: 48, tau: 0.09, gain: 0.7 }));
      },
    },
    learn: {
      prio: 2,
      play(e) {
        let t = e.now();
        (e.tone(t, 160, {
          type: "sine",
          to: 90,
          tau: 0.08,
          dur: 0.07,
          env: { a: 0.004, r: 0.04 },
          gain: 0.35,
          lp: 700,
        }),
          [330, 494, 740].forEach((n, o) => {
            let a = t + 0.09 + o * 0.085;
            e.tone(a, n * 0.8, {
              type: "sine",
              to: n,
              tau: 0.03,
              dur: 0.06,
              env: { a: 0.004, r: 0.07 + o * 0.06 },
              gain: 0.4 + o * 0.06,
              send: 0.35,
            });
          }),
          e.tone(t + 0.27, 1480, {
            type: "sine",
            to: 1480,
            tau: 0.2,
            dur: 0.05,
            env: { a: 0.004, r: 0.3 },
            gain: 0.16,
            send: 0.6,
          }));
      },
    },
    spit: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.burst(t, { f: 500, to: 2e3, q: 2, tau: 0.08, gain: 0.35, send: 0.3 }),
          e.tone(t, 150, {
            type: "sine",
            to: 500,
            tau: 0.08,
            dur: 0.07,
            env: { a: 0.005, r: 0.05 },
            gain: 0.3,
          }));
      },
    },
    slimeroll: { prio: 0, held: !0, play() {} },
    spring: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.burst(t, { f: 1500, q: 1.5, tau: 0.006, gain: 0.5 }),
          e.tone(t, 180, {
            type: "triangle",
            to: 850,
            tau: 0.09,
            dur: 0.09,
            env: { a: 0.004, r: 0.02 },
            gain: 0.5,
            send: 0.2,
          }));
        for (let n = 0; n < 6; n++)
          e.tone(t + 0.09 + n * 0.028, (780 - n * 65) * (n % 2 ? 0.84 : 1.12), {
            type: "triangle",
            to: 720 - n * 65,
            tau: 0.026,
            dur: 0.02,
            env: { a: 0.003, r: 0.02 },
            gain: 0.4 * (1 - n / 8),
            send: 0.25,
          });
        (e.thump(t, 120, { to: 70, tau: 0.05, gain: 0.5 }),
          e.burst(t + 0.01, { f: 600, to: 200, q: 2, tau: 0.06, gain: 0.35 }));
      },
    },
    puddle: { prio: 0, held: !0, play() {} },
    splat: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.burst(t, { kind: "pink", f: 900, to: 300, q: 1, tau: 0.05, gain: 1, send: 0.15 }),
          e.thump(t, 140, { to: 55, tau: 0.07, gain: 0.7 }));
        for (let n = 0; n < 8; n++)
          e.tone(t + 0.03 + n * 0.026 + ye() * 0.015, 380 + ye() * 700, {
            type: "sine",
            to: 900 + ye() * 700,
            tau: 0.02,
            dur: 0.012,
            env: { a: 0.002, r: 0.015 },
            gain: 0.24 - n * 0.02,
          });
      },
    },
    menutick: {
      prio: 1,
      play(e) {
        let t = e.now();
        (e.burst(t, { f: 3200, q: 1.2, tau: 0.008, gain: 0.35, send: 0.05 }),
          e.tone(t, 1180, {
            type: "triangle",
            dur: 0.015,
            env: { a: 0.001, r: 0.03 },
            gain: 0.16,
            send: 0.1,
          }));
      },
    },
    menuconfirm: {
      prio: 2,
      play(e) {
        let t = e.now();
        ([0, 7].forEach((n, o) =>
          e.tone(t + o * 0.06, nt(74 + n), {
            type: "triangle",
            dur: 0.05,
            env: { a: 0.003, r: 0.14 },
            gain: 0.24,
            prio: 2,
            send: 0.35,
          }),
        ),
          e.burst(t, { f: 2600, q: 1, tau: 0.01, gain: 0.25, prio: 2 }));
      },
    },
    menuback: {
      prio: 1,
      play(e) {
        e.tone(e.now(), 600, {
          type: "triangle",
          to: 300,
          tau: 0.08,
          dur: 0.06,
          env: { a: 0.002, r: 0.08 },
          gain: 0.15,
          send: 0.3,
        });
      },
    },
  },
  Pa = {
    brim(e, t, n) {
      let o = e.filter(t, "lowpass", 900, 1.5),
        a = [146.8, 220.2, 440.9].map((r, i) => {
          let s = e.osc(t, i < 2 ? "sawtooth" : "sine", r),
            l = t.node(e.ctx.createGain());
          return ((l.gain.value = i < 2 ? 0.5 : 0.7), s.connect(l), l.connect(o), t.src(s), s);
        });
      return (
        o.connect(n),
        (n.gain.value = 0),
        (r, i) => {
          (n.gain.setTargetAtTime(0.05 + 0.11 * r.beat, i, 0.03),
            o.frequency.setTargetAtTime(500 + 1500 * r.beat, i, 0.03));
        }
      );
    },
    shield(e, t, n) {
      let o = e.osc(t, "triangle", 110),
        a = e.osc(t, "sine", 165),
        r = e.filter(t, "lowpass", 600, 2),
        i = t.node(e.ctx.createGain());
      return (
        (i.gain.value = 0.4),
        o.connect(r),
        a.connect(i),
        i.connect(r),
        r.connect(n),
        (n.gain.value = 0),
        t.src(o),
        t.src(a),
        e.tone(t.t0, 260, {
          type: "triangle",
          to: 180,
          tau: 0.08,
          dur: 0.06,
          env: { a: 0.003, r: 0.1 },
          gain: 0.3,
          lp: 1500,
          send: 0.3,
        }),
        (s, l) => {
          let u = St((s.shield ?? 60) / 60, 0, 1);
          (o.frequency.setTargetAtTime(80 + 60 * u, l, 0.05),
            a.frequency.setTargetAtTime(120 + 90 * u, l, 0.05),
            n.gain.setTargetAtTime(0.05 + 0.05 * (1 - u), l, 0.05));
        }
      );
    },
    charge(e, t, n) {
      let o = e.osc(t, "sawtooth", 90),
        a = e.filter(t, "lowpass", 400, 3),
        r = e.osc(t, "square", 12),
        i = t.node(e.ctx.createGain()),
        s = t.node(e.ctx.createGain());
      return (
        (i.gain.value = 0.4),
        (s.gain.value = 0.6),
        r.connect(i),
        i.connect(s.gain),
        o.connect(s),
        s.connect(a),
        a.connect(n),
        t.src(r),
        t.src(o),
        (l, u) => {
          let c = St((l.charge ?? 0) / 60, 0, 1);
          (o.frequency.setTargetAtTime(90 + 140 * c, u, 0.04),
            a.frequency.setTargetAtTime(400 + 2200 * c, u, 0.04),
            r.frequency.setTargetAtTime(12 + 30 * c, u, 0.04),
            n.gain.setTargetAtTime(0.07 + 0.1 * c, u, 0.04));
        }
      );
    },
    dazed(e, t, n) {
      let o = e.osc(t, "sine", 55),
        a = e.osc(t, "sine", 55.7),
        r = e.osc(t, "sine", 3),
        i = t.node(e.ctx.createGain());
      return (
        (i.gain.value = 18),
        r.connect(i),
        i.connect(o.detune),
        i.connect(a.detune),
        o.connect(n),
        a.connect(n),
        t.src(r),
        t.src(o),
        t.src(a),
        (s, l) => {
          n.gain.setTargetAtTime(0.14, l, 0.1);
        }
      );
    },
    spool(e, t, n) {
      let o = e.osc(t, "sawtooth", 60),
        a = e.filter(t, "lowpass", 500, 2);
      return (
        o.connect(a),
        a.connect(n),
        t.src(o),
        (r, i) => {
          let s = St((r.t ?? 0) / 14, 0, 1);
          (o.frequency.setTargetAtTime(60 + 240 * s, i, 0.05),
            n.gain.setTargetAtTime(0.06 + 0.06 * s, i, 0.05));
        }
      );
    },
    bow(e, t, n) {
      let o = e.noiseSrc("pink"),
        a = e.filter(t, "bandpass", 400, 12),
        r = t.node(e.ctx.createGain()),
        i = e.osc(t, "square", 22),
        s = t.node(e.ctx.createGain());
      return (
        (s.gain.value = 0.5),
        (r.gain.value = 0.5),
        i.connect(s),
        s.connect(r.gain),
        o.connect(a),
        a.connect(r),
        r.connect(n),
        t.src(i),
        t.src(o),
        (l, u) => {
          let c = St((l.t ?? 0) / 58, 0, 1);
          (a.frequency.setTargetAtTime(400 + 900 * c, u, 0.08),
            i.frequency.setTargetAtTime(22 + 40 * c, u, 0.08),
            n.gain.setTargetAtTime(0.1 + 0.08 * c, u, 0.08));
        }
      );
    },
    boomerang(e, t, n) {
      let o = e.noiseSrc("white"),
        a = e.filter(t, "bandpass", 900, 8),
        r = t.node(e.ctx.createGain()),
        i = e.osc(t, "sine", 28),
        s = t.node(e.ctx.createGain());
      return (
        (s.gain.value = 0.5),
        (r.gain.value = 0.5),
        i.connect(s),
        s.connect(r.gain),
        o.connect(a),
        a.connect(r),
        r.connect(n),
        t.src(i),
        t.src(o),
        (l, u) => {
          let c = St((l.speed ?? 2) / 3, 0.2, 1);
          (i.frequency.setTargetAtTime(12 + 30 * c, u, 0.05),
            a.frequency.setTargetAtTime(600 + 900 * c, u, 0.05),
            n.gain.setTargetAtTime(0.12 + 0.1 * c, u, 0.05));
        }
      );
    },
    arrow(e, t, n) {
      let o = e.noiseSrc("white"),
        a = e.filter(t, "bandpass", 3e3, 15);
      return (
        o.connect(a),
        a.connect(n),
        t.src(o),
        (r, i) => {
          let s = St((r.speed ?? 2) / 5, 0.1, 1);
          (a.frequency.setTargetAtTime(2200 + 2200 * s, i, 0.03),
            n.gain.setTargetAtTime(0.08 * s, i, 0.03));
        }
      );
    },
    fuse(e, t, n) {
      let o = e.osc(t, "square", 1800),
        a = t.node(e.ctx.createGain()),
        r = e.osc(t, "square", 4),
        i = t.node(e.ctx.createGain()),
        s = e.filter(t, "highpass", 1200, 1);
      return (
        (i.gain.value = 0.5),
        (a.gain.value = 0.5),
        r.connect(i),
        i.connect(a.gain),
        o.connect(a),
        a.connect(s),
        s.connect(n),
        t.src(r),
        t.src(o),
        (l, u) => {
          let c = St(1 - (l.age ?? 0) / (l.fuse ?? 300), 0, 1);
          (r.frequency.setTargetAtTime(4 + 14 * (1 - c) ** 2, u, 0.05),
            n.gain.setTargetAtTime(0.025 + 0.02 * (1 - c), u, 0.05));
        }
      );
    },
    saw(e, t, n) {
      let o = e.osc(t, "sawtooth", 120),
        a = e.osc(t, "square", 121.5),
        r = e.filter(t, "lowpass", 1800, 1),
        i = t.node(e.ctx.createGain());
      return (
        (i.gain.value = 0.3),
        o.connect(r),
        a.connect(i),
        i.connect(r),
        r.connect(n),
        t.src(o),
        t.src(a),
        (s, l) => {
          let u = St((s.speed ?? 2) / 2.1, 0.15, 1);
          (o.frequency.setTargetAtTime(70 + 80 * u, l, 0.05),
            a.frequency.setTargetAtTime(71 + 81 * u, l, 0.05),
            n.gain.setTargetAtTime(0.06 + 0.08 * u, l, 0.05));
        }
      );
    },
    flame(e, t, n) {
      let o = e.noiseSrc("pink"),
        a = e.filter(t, "lowpass", 900, 0.8),
        r = e.noiseSrc("white"),
        i = e.filter(t, "bandpass", 3500, 3),
        s = t.node(e.ctx.createGain()),
        l = e.osc(t, "sine", 9),
        u = t.node(e.ctx.createGain()),
        c = e.filter(t, "bandpass", 260, 0.8),
        h = t.node(e.ctx.createGain());
      return (
        (h.gain.value = 1.6),
        o.connect(c),
        c.connect(h),
        h.connect(n),
        (s.gain.value = 0.35),
        (u.gain.value = 420),
        l.connect(u),
        u.connect(a.frequency),
        o.connect(a),
        a.connect(n),
        r.connect(i),
        i.connect(s),
        s.connect(n),
        t.src(l),
        t.src(r),
        t.src(o),
        (d, f) => {
          (n.gain.setTargetAtTime(d.gain ?? 0.18, f, 0.08),
            a.frequency.setTargetAtTime(d.big ? 1800 : 900, f, 0.1));
        }
      );
    },
    hiss(e, t, n) {
      let o = e.noiseSrc("white"),
        a = e.filter(t, "bandpass", 5e3, 2);
      return (
        o.connect(a),
        a.connect(n),
        t.src(o),
        (r, i) => {
          n.gain.setTargetAtTime(r.gain ?? 0.06, i, 0.05);
        }
      );
    },
    hum(e, t, n) {
      let o = e.osc(t, "sine", 48),
        a = e.osc(t, "sine", 48.6),
        r = e.osc(t, "triangle", 96),
        i = e.filter(t, "lowpass", 300, 1),
        s = t.node(e.ctx.createGain());
      return (
        (s.gain.value = 0.3),
        o.connect(i),
        a.connect(i),
        r.connect(s),
        s.connect(i),
        i.connect(n),
        t.src(o),
        t.src(a),
        t.src(r),
        (l, u) => {
          let c = l.big ? 1.3 : 1;
          (n.gain.setTargetAtTime(l.gain ?? 0.16 * c, u, 0.1),
            o.frequency.setTargetAtTime(48 / c, u, 0.1),
            a.frequency.setTargetAtTime(48.6 / c, u, 0.1));
        }
      );
    },
    jet(e, t, n) {
      let o = e.noiseSrc("pink"),
        a = e.filter(t, "bandpass", 1200, 0.7),
        r = e.filter(t, "lowpass", 2500, 0.5);
      (o.connect(a), a.connect(r), r.connect(n), t.src(o));
      let i = e.noiseSrc("pink"),
        s = e.osc(t, "sine", 58),
        l = e.filter(t, "lowpass", 210, 1.5),
        u = t.node(e.ctx.createGain());
      return (
        (u.gain.value = 1.8),
        i.connect(l),
        s.connect(l),
        l.connect(u),
        u.connect(n),
        t.src(i),
        t.src(s),
        (c, h) => {
          (n.gain.setTargetAtTime((c.gain ?? 0.12) * 1.7, h, 0.05),
            a.frequency.setTargetAtTime(c.hot ? 2e3 : 1200, h, 0.1));
        }
      );
    },
    chainspin(e, t, n) {
      let o = e.noiseSrc("pink"),
        a = e.filter(t, "bandpass", 700, 1.1),
        r = t.node(e.ctx.createGain()),
        i = e.osc(t, "sine", 4),
        s = t.node(e.ctx.createGain()),
        l = t.node(e.ctx.createGain()),
        u = e.osc(t, "triangle", 74),
        c = t.node(e.ctx.createGain()),
        h = e.noiseSrc("white"),
        d = e.filter(t, "bandpass", 3100, 6),
        f = t.node(e.ctx.createGain()),
        p = e.osc(t, "sawtooth", 23),
        g = t.node(e.ctx.createGain());
      ((s.gain.value = 0.5),
        (r.gain.value = 0.55),
        (l.gain.value = 520),
        (c.gain.value = 0.5),
        (f.gain.value = 0.1),
        (g.gain.value = 0.16),
        i.connect(s),
        s.connect(r.gain),
        i.connect(l),
        l.connect(a.frequency),
        o.connect(a),
        a.connect(r),
        u.connect(c),
        c.connect(r),
        h.connect(d),
        d.connect(f),
        p.connect(g),
        g.connect(f.gain),
        f.connect(r),
        r.connect(n));
      for (let w of [i, p, u, h, o]) t.src(w);
      return (w, S) => {
        let m = St((w.t ?? 0) / 30, 0.3, 1);
        (i.frequency.setTargetAtTime(3 + 5 * m, S, 0.1),
          p.frequency.setTargetAtTime(17 + 13 * m, S, 0.1),
          n.gain.setTargetAtTime(0.75 + 0.3 * m, S, 0.05));
      };
    },
    breathin(e, t, n) {
      let o = e.noiseSrc("pink"),
        a = e.filter(t, "bandpass", 500, 1.6),
        r = e.osc(t, "triangle", 90),
        i = t.node(e.ctx.createGain()),
        s = e.osc(t, "sine", 17),
        l = t.node(e.ctx.createGain());
      return (
        (i.gain.value = 0.18),
        (l.gain.value = 130),
        o.connect(a),
        a.connect(n),
        r.connect(i),
        i.connect(n),
        s.connect(l),
        l.connect(a.frequency),
        t.src(o),
        t.src(r),
        t.src(s),
        (u, c) => {
          let h = St((u.t ?? 20) / 60, 0, 1);
          (a.frequency.setTargetAtTime(520 + 900 * h, c, 0.08),
            r.frequency.setTargetAtTime(85 + 70 * h, c, 0.08),
            n.gain.setTargetAtTime(0.42, c, 0.05));
        }
      );
    },
    squelch(e, t, n) {
      let o = e.noiseSrc("pink"),
        a = e.filter(t, "bandpass", 500, 4),
        r = e.osc(t, "sine", 5),
        i = t.node(e.ctx.createGain()),
        s = e.osc(t, "sine", 90),
        l = t.node(e.ctx.createGain());
      ((i.gain.value = 250), (l.gain.value = 0.4), r.connect(i), i.connect(a.frequency));
      let u = t.node(e.ctx.createGain());
      ((u.gain.value = 25), r.connect(u), u.connect(s.frequency));
      let c = t.node(e.ctx.createGain()),
        h = t.node(e.ctx.createGain()),
        d = e.osc(t, "sawtooth", 5);
      return (
        (c.gain.value = 0.55),
        (h.gain.value = 0.6),
        d.connect(h),
        h.connect(c.gain),
        t.src(d),
        o.connect(a),
        a.connect(c),
        s.connect(l),
        l.connect(c),
        c.connect(n),
        (t.wet = d),
        t.src(r),
        t.src(s),
        t.src(o),
        (f, p) => {
          let g = f.flat ? 3 : 5 + (f.speed ?? 1) * 1.6;
          if (
            (r.frequency.setTargetAtTime(g, p, 0.1),
            t.wet.frequency.setTargetAtTime(g, p, 0.1),
            n.gain.setTargetAtTime(f.flat ? 0.32 : 0.8, p, 0.05),
            !f.flat && p > (t.pop || 0))
          ) {
            t.pop = p + 0.035 + ye() * 0.05;
            let w = 150 + ye() * 330;
            e.tone(p, w, {
              to: w * (1.5 + ye()),
              tau: 0.035,
              dur: 0.02,
              env: { a: 0.003, r: 0.03 },
              gain: 0.16 + ye() * 0.16,
              send: 0.1,
            });
          }
        }
      );
    },
  },
  f4 = {
    guard: ["shield", (e) => ({ shield: e.shield })],
    dazed: ["dazed", () => ({})],
    spool: ["spool", (e) => ({ t: e.t })],
    bow: ["bow", (e) => ({ t: e.t })],
    breath: ["flame", (e) => ({ gain: 0.3, big: !0, t: e.t })],
    flamebreath: ["flame", (e) => ({ gain: 0.3, big: !0, t: e.t })],
    hover: ["jet", () => ({ gain: 0.12 })],
    wreckspin: ["chainspin", (e) => ({ t: e.t })],
    wreckingspin: ["chainspin", (e) => ({ t: e.t })],
    slimeroll: ["squelch", (e) => ({ speed: Math.abs(e.gx || e.vx || 1) })],
    puddle: ["squelch", () => ({ flat: !0 })],
    inhale: ["breathin", (e) => ({ t: e.t })],
  },
  jg = {
    flamebreath: ["flame", () => ({ gain: 0.3, big: !0 })],
    hover: ["jet", () => ({ gain: 0.12 })],
    wreckingspin: ["chainspin", (e) => ({ t: e.t ?? 30 })],
    slimeroll: ["squelch", (e) => ({ speed: e.speed ?? 1.8 })],
    puddle: ["squelch", () => ({ flat: !0 })],
  },
  p4 = {
    boomerang: ["boomerang", (e) => ({ speed: Math.hypot(e.vx, e.vy) })],
    arrow: ["arrow", (e) => ({ speed: Math.hypot(e.vx, e.vy) })],
    bomb: ["fuse", (e) => ({ age: e.age, fuse: 300 })],
    disc: ["saw", (e) => ({ speed: Math.abs(e.vx) })],
    flame: ["flame", () => ({ gain: 0.16 })],
    fire: ["hiss", () => ({ gain: 0.06 })],
    well: ["hum", (e) => ({ big: !!e.big })],
    ...hg,
  },
  m4 = {
    arrow: "arrowshot",
    boomerang: "boomerangthrow",
    bomb: "bombpull",
    bullet: "bullet",
    disc: "sawthrow",
    dagger: "dagger",
    fire: "firebomb",
    well: "gravitywell",
    junk: "junktoss",
    trap: "trapset",
    spit: "spit",
    ember: "ember",
  };
Object.assign(bn, {
  arrowshot: {
    prio: 1,
    play(e) {
      let t = e.now();
      (e.fm(t, 294, { ratio: 1, index: 2.2, tau: 0.09, indexTau: 0.03, gain: 0.42, send: 0.2 }),
        e.fm(t, 588, { ratio: 2, index: 0.8, tau: 0.05, gain: 0.16 }),
        e.burst(t, { f: 2100, q: 1.2, tau: 0.01, gain: 0.55 }),
        e.whoosh(t + 0.02, {
          dir: -1,
          dur: 0.22,
          f: 1500,
          span: 3,
          gain: 0.32,
          kind: "white",
          q: 4,
          a: 0.01,
        }));
    },
  },
  boomerangthrow: {
    prio: 1,
    play(e) {
      let t = e.now();
      for (let n = 0; n < 6; n++)
        e.burst(t + n * 0.055, {
          kind: "white",
          f: 900 + n * 90,
          to: 1900 + n * 120,
          q: 2.2,
          tau: 0.018,
          attack: 0.012,
          gain: 0.55 - n * 0.05,
        });
    },
  },
  bombpull: {
    prio: 1,
    play(e) {
      let t = e.now();
      (e.burst(t, { f: 900, q: 1, tau: 0.025, gain: 0.45 }),
        e.burst(t + 0.05, { type: "highpass", f: 3e3, tau: 0.012, gain: 0.5 }),
        e.burst(t + 0.07, { type: "highpass", f: 5200, tau: 0.11, attack: 0.03, gain: 0.4 }));
      for (let n = 0; n < 9; n++)
        e.burst(t + 0.08 + n * 0.034 + ye() * 0.01, {
          f: 3600 + ye() * 2600,
          q: 3,
          tau: 0.005,
          gain: 0.38,
        });
    },
  },
  bullet: {
    prio: 0,
    play(e) {
      let t = e.now();
      (e.burst(t, { type: "highpass", f: 4200, tau: 0.005, attack: 5e-4, gain: 1, send: 0.1 }),
        e.burst(t, { f: 2100, to: 800, q: 0.6, tau: 0.018, attack: 5e-4, gain: 0.7, send: 0.25 }),
        e.thump(t, 190, { to: 85, tau: 0.022, gain: 0.4 }));
    },
  },
  sawthrow: {
    prio: 1,
    play(e) {
      let t = e.now();
      e.tone(t, 350, {
        type: "sawtooth",
        to: 130,
        tau: 0.26,
        dur: 0.24,
        env: { a: 0.006, r: 0.1 },
        gain: 0.2,
        lp: 2400,
        send: 0.2,
      });
      for (let n = 0; n < 17; n++)
        e.burst(t + n * 0.0165, {
          f: 3100 - n * 95 + (n % 2) * 500,
          q: 2.6,
          tau: 0.006,
          gain: 0.42 * (1 - n / 24),
          send: 0.1,
        });
      (e.burst(t, { type: "highpass", f: 4200, tau: 0.03, gain: 0.35 }),
        e.thump(t, 170, { to: 80, tau: 0.05, gain: 0.55 }),
        e.whoosh(t, { dir: -1, dur: 0.3, f: 500, span: 5, gain: 0.3, kind: "white" }));
    },
  },
  ember: {
    prio: 0,
    play(e) {
      let t = e.now();
      e.burst(t, {
        kind: "pink",
        f: 700,
        to: 2200,
        q: 0.8,
        tau: 0.05,
        attack: 0.012,
        gain: 0.3,
        send: 0.15,
      });
      for (let n = 0; n < 4; n++)
        e.burst(t + 0.015 + n * 0.022 + ye() * 0.012, {
          type: "highpass",
          f: 2600 + ye() * 2500,
          tau: 0.004,
          gain: 0.22,
        });
    },
  },
});
Object.assign(bn, lg);
Object.assign(Pa, cg);
Object.assign(bn, Sg);
Object.assign(Pa, Cg);
Object.assign(jg, Ag);
var g4 = Object.keys(bn),
  PT = g4.filter((e) => bn[e].held);
function qg(e = {}) {
  let t = e.AudioContext || globalThis.AudioContext || globalThis.webkitAudioContext || null,
    n =
      e.storage !== void 0
        ? e.storage
        : (() => {
            try {
              return globalThis.localStorage;
            } catch {
              return null;
            }
          })(),
    o = e.timer || { set: (G, se) => setInterval(G, se), clear: (G) => clearInterval(G) },
    a = !1,
    r = () => !a && i?.state !== "running",
    i = null,
    s = null,
    l = null,
    u = null,
    c = [],
    h = { world: null, mood: "calm" },
    d = { sfx: 0, music: 0, crowd: 0, voice: 0 },
    f = gg(),
    p = () => {
      try {
        let G = n && JSON.parse(n.getItem(Ig) || "null");
        G &&
          ((d.sfx = St(+G.sfx || 0, 0, 1)),
          (d.music = St(+G.music || 0, 0, 1)),
          (d.crowd = St(+(G.crowd ?? 0.6) || 0, 0, 1)),
          (d.voice = St(+(G.voice ?? 0.8) || 0, 0, 1)));
      } catch {}
    };
  p();
  let g = new Map(),
    w = 0,
    S = 0,
    m = [0, 1, 2, 3].map(() => ({ n: 0, on: !1 })),
    T = [{}, {}, {}, {}],
    x = T.map(() => new Set()),
    k = null,
    b = new Map(),
    v = e.samples ?? "assets/audio/",
    A = (G) => (
      b.has(G) ||
        b.set(
          G,
          (async () => {
            k ||= fetch(`${v}index.json`).then((he) => {
              if (!he.ok) throw new Error("no samples");
              return he.json();
            });
            let se = (await k)[G],
              fe = await Promise.all(
                se.map(async (he) => ({
                  midi: he.midi,
                  buf: await i.decodeAudioData(await (await fetch(he.file)).arrayBuffer()),
                })),
              );
            s.bank[G] = fe;
          })().catch(() => {
            (b.delete(G), (k = null));
          }),
        ),
      b.get(G)
    ),
    j = (G) => [
      ...new Set(
        [
          ...Object.values(G.inst).flatMap((se) => [
            se.bank,
            ...[se.double || []].flat().map((fe) => fe.bank),
          ]),
          ...(G.banks || []),
        ].filter(Boolean),
      ),
    ],
    M = (G) => (H() ? Promise.all(j(G).map(A)) : Promise.resolve());
  function E() {
    if (!s) return;
    let G = i.currentTime;
    (s.sfx.gain.setTargetAtTime(d.sfx, G, 0.02),
      s.music.gain.setTargetAtTime(d.music * 0.8, G, 0.02));
  }
  function D() {
    if (!s) return;
    let G = i.currentTime + t4;
    u && u.tick(G);
    for (let fe of c) fe.player.tick(G);
    let se = i.currentTime;
    c = c.filter((fe) => {
      if (se >= fe.until) {
        fe.player.stop();
        try {
          fe.out.disconnect();
        } catch {}
        return !1;
      }
      return !0;
    });
  }
  let R = !!globalThis.matchMedia?.("(pointer: coarse)").matches,
    I = $g(v, R),
    q = null,
    H = () => i && typeof i.decodeAudioData == "function" && typeof fetch == "function",
    ie = 0,
    te = null;
  function V(G, se, fe) {
    let he = jo[G];
    if (!he || te === G) return;
    let y = ++ie;
    te = null;
    let O = () => !H() || j(he).every((L) => s.bank[L]),
      C = (L) => new Promise((P) => setTimeout(P, L)),
      $ = Date.now();
    if (((q = null), !H() || (I.has(G) === !1 && O()))) {
      Q(G, se, fe);
      return;
    }
    let B = () =>
      y !== ie || ((te = null), !s || h.world !== G)
        ? !1
        : (Q(G, h.mood, i.currentTime + 0.02), !0);
    ((te = G),
      (async () => {
        if ((await Promise.race([I.list(), C(1500)]), I.has(G))) {
          let L = await Promise.race([I.load(i, G), C(Eg)]);
          if (y !== ie) return;
          if (L) {
            ((q = { world: G, song: L }), B());
            return;
          }
        }
        if (
          (O() || (await Promise.race([M(he), C(Math.max(0, 1500 - (Date.now() - $)))])), !!B())
        ) {
          {
            await I.list();
            let L = I.has(G) && (await I.load(i, G));
            if (L && y === ie && h.world === G) {
              ((q = { world: G, song: L }), Q(G, h.mood, i.currentTime + 0.02));
              return;
            }
          }
          {
            await M(he);
            for (let [L, P] of Object.entries(jo)) I.has(L) || (await M(P));
          }
        }
      })());
  }
  function re(G, se) {
    if (!u) return;
    let fe = u,
      he = fe.out;
    (he.gain.cancelScheduledValues(G),
      he.gain.setValueAtTime(he.gain.value, G),
      he.gain.linearRampToValueAtTime(0, G + se),
      c.push({ player: fe, out: he, until: G + se + 0.1 }),
      (u = null));
  }
  let ne = !1;
  function Q(G, se, fe) {
    let he = jo[G],
      y = ne ? Lg : Gh;
    ((ne = !1), re(fe, y));
    let O = i.createGain();
    (O.gain.setValueAtTime(0, fe),
      O.gain.linearRampToValueAtTime(1, fe + y),
      O.connect(s.music),
      (u = q?.world === G ? Og(s, q.song, O, R) : c4(s, he, O)),
      (u.out = O),
      (u.world = G),
      u.start(fe),
      u.mood(se, fe, !0));
  }
  let Te = [];
  function Ce(G) {
    let se = s?.crowd,
      fe = f.hush;
    if (fe !== null)
      for (let he of Te) he.who === fe && he.g.gain.setTargetAtTime(0, i.currentTime, 0.12);
    if (!(!se || !d.crowd || !d.sfx))
      for (let { name: he, late: y = 0, who: O } of G) {
        let [C, $] = se.index[he][Math.floor(Math.random() * se.index[he].length)],
          B = i.currentTime + 0.02 + y,
          L = i.createBufferSource(),
          P = i.createGain();
        ((L.buffer = se.buf),
          (P.gain.value = d.crowd * (he === "roar" || he === "win" ? 0.8 : 0.6)),
          L.connect(P),
          P.connect(s.sfx),
          L.start(B, C + se.shift, $),
          (L.onended = () => {
            (P.disconnect(), Te.splice(0, Te.length, ...Te.filter((W) => W.g !== P)));
          }),
          he === "chant" && Te.push({ g: P, who: O }));
      }
  }
  let Z = null,
    ae = e.patient
      ? new Promise((G) => {
          Z = G;
        })
      : Promise.resolve(),
    ge = null,
    ue = null;
  function pe(G, { cut: se = !1, late: fe = 0 } = {}) {
    if (!s || !d.voice || !d.sfx || r()) return !1;
    let he = s.said,
      y = he?.index[G];
    if (!y) return (he || (ue = { name: G, at: i.currentTime }), !1);
    let O = i.currentTime;
    se &&
      ge &&
      ge.until > O &&
      (ge.g.gain.cancelScheduledValues(O), ge.g.gain.setTargetAtTime(0, O, 0.03), (ge = null));
    let [C, $] = y[Math.floor(Math.random() * y.length)],
      B = Math.max(O + 0.01 + fe, ge ? ge.until + 0.06 : 0),
      L = i.createBufferSource(),
      P = i.createGain();
    if (B > O + 3) return !1;
    ((L.buffer = he.buf),
      (P.gain.value = d.voice),
      L.connect(P),
      P.connect(s.sfx),
      L.start(B, Math.max(0, C + he.shift), $),
      (L.onended = () => P.disconnect()),
      (ge = { g: P, until: B + $ }));
    let W = s.music.gain,
      K = d.music * 0.8;
    return (W.setTargetAtTime(K * 0.55, B, 0.04), W.setTargetAtTime(K, B + $, 0.25), !0);
  }
  let xe = (G, se, fe) => {
      let he = jg[G];
      return he
        ? s.hold(`held:${se.who ?? 0}:${G}`, (y, O) => Pa[he[0]](s, y, O), he[1](se), fe)
        : !0;
    },
    be = {
      ready(G) {
        return M(jo[G]);
      },
      get running() {
        return i?.state === "running";
      },
      more() {
        Z?.();
      },
      get silent() {
        return !d.music && !d.sfx;
      },
      get recorded() {
        return !!s?.cues;
      },
      unlock(G = !0) {
        if ((G && (a = !0), !i)) {
          if (!t) return !1;
          try {
            i = new t();
          } catch {
            return !1;
          }
          ((s = l4(i)),
            E(),
            H() &&
              Nr(i, v)
                .then(
                  (se) => {
                    s.cues = se;
                  },
                  () => {},
                )
                .then(() => ae)
                .then(() => Nr(i, v, "voice"))
                .then(
                  (se) => {
                    ((s.said = se), ue && i.currentTime - ue.at < 1.5 && pe(ue.name), (ue = null));
                  },
                  () => {},
                )
                .then(() => Nr(i, v, "crowd"))
                .then(
                  (se) => {
                    s.crowd = se;
                  },
                  () => {},
                ));
        }
        if (
          (l === null && (l = o.set(D, n4)),
          h.world && !u && V(h.world, h.mood, i.currentTime + 0.05),
          i.state !== "running" && i.resume)
        )
          try {
            i.resume()?.catch?.(() => {});
          } catch {}
        return i.state !== "suspended";
      },
      event(G, se) {
        if (!s || !G || !G.type || r() || (G.type === "marked" && G.again)) return;
        if (G.type === "ultimate") {
          if (((s.ultAt = i.currentTime), Kl.now === "soft"))
            return be.event({ ...G, type: "ultimatesoft" }, se);
          if (Kl.now === "hero" && fg(s, se?.f?.[G.who]?.ch, d)) return;
        }
        {
          let he = wg(G);
          if (he) return be.event(he, se);
        }
        (G.type === "hit" || G.type === "ko") && Ce(f.note(G, se));
        let fe = bn[G.type];
        if (fe && !(fe.held && !xe(G.type, G, i.currentTime)) && !(G.type === "ember" && S++ % 3))
          try {
            ((!(s.cues && ag[G.type]?.(s, G, se)) || rg.has(G.type)) && fe.play(s, G, se),
              G.type === "hit" && G.meteor && bn.meteor.play(s));
          } catch {}
      },
      frame(G) {
        if (!s || !G || !G.f || r()) return;
        let se = i.currentTime,
          fe = s.now();
        (Ce(f.look(G)),
          G.ults &&
            (!s.openings || (G.frame & 63) === 1) &&
            Kl.now === "hero" &&
            H() &&
            dg(
              s,
              v,
              G.f.map((y) => y.ch).filter((y) => tn[y]),
            ),
          G.f.forEach((y, O) => {
            let C = T[O];
            if (C.st !== void 0) {
              if (C.air && !y.air && y.st !== "catch") {
                let B = St(Math.abs(C.vy || 0) / 3, 0.15, 1);
                wt(s, B > 0.8 ? "landhard" : "landsoft", { gain: 0.4 + 0.45 * B }) ||
                  (s.thump(fe, 150, {
                    to: 60,
                    tau: 0.05 + 0.05 * B,
                    gain: 0.25 + 0.4 * B,
                    send: 0.1,
                  }),
                  s.burst(fe, {
                    kind: "pink",
                    type: "lowpass",
                    f: 1500,
                    tau: 0.03,
                    gain: 0.25 * B,
                  }));
              }
              if (
                (y.st !== C.st || y.t < C.t) &&
                !(y.st === "dash" && wt(s, "step", { gain: 0.4 }))
              ) {
                if (y.st === "dash")
                  s.burst(fe, {
                    kind: "pink",
                    f: 1600,
                    q: 0.6,
                    tau: 0.06,
                    attack: 0.008,
                    gain: 0.2,
                    send: 0.05,
                  });
                else if (
                  /^(rollf|rollb|ledgeroll|spot)$/.test(y.st) &&
                  wt(s, "swingmid", { gain: 0.26, rate: y.st === "spot" ? 1 : 0.75 })
                )
                  wt(s, "step", { gain: 0.3, late: 0.05 });
                else if (y.st === "rollf" || y.st === "rollb" || y.st === "ledgeroll")
                  s.whoosh(fe, {
                    dir: y.st === "rollb" ? -1 : 1,
                    dur: 0.3,
                    f: 350,
                    span: 3,
                    gain: 0.18,
                  });
                else if (y.st === "spot")
                  s.whoosh(fe, { dir: -1, dur: 0.14, f: 700, span: 2, gain: 0.12, kind: "white" });
                else if (!(
                  y.st === "airjump" && wt(s, "swingmid", { gain: 0.2, rate: 0.9, prio: 0 })
                ))
                  if (y.st === "airjump")
                    s.whoosh(fe, { dir: 1, dur: 0.2, f: 500, span: 3, gain: 0.14, kind: "white" });
                  else if (y.st === "walljump")
                    (s.burst(fe, { f: 1400, q: 0.8, tau: 0.03, gain: 0.35 }),
                      s.whoosh(fe + 0.02, { dir: 1, dur: 0.22, f: 400, span: 3, gain: 0.15 }));
                  else if (y.st === "hookair" || y.st === "hookshot") {
                    s.whoosh(fe, { dir: 1, dur: 0.12, f: 1e3, span: 3, gain: 0.2, kind: "white" });
                    for (let B = 0; B < 4; B++)
                      s.fm(fe + B * 0.04, 1800 + (B % 2) * 250, {
                        ratio: 2.7,
                        index: 3,
                        tau: 0.03,
                        gain: 0.1,
                      });
                  } else
                    y.st === "jumpsquat"
                      ? s.burst(fe, {
                          kind: "pink",
                          type: "lowpass",
                          f: 900,
                          tau: 0.02,
                          gain: 0.1,
                          send: 0,
                        })
                      : y.st;
              }
            }
            if (((y.st !== C.st || y.t < C.t) && x[O].clear(), C.st !== void 0))
              try {
                ig(s, y, x[O]);
              } catch {}
            let $ = f4[y.st];
            $ && s.hold(`st:${O}:${$[0]}`, (B, L) => Pa[$[0]](s, B, L), $[1](y), se);
            {
              let B = !G.over && !y.out && ga(G, y),
                L = m[O];
              (G.frame < 2 && (L.n = 0),
                (L.n = B ? L.n + 1 : 0),
                L.n === 3 && !L.on
                  ? ((L.on = !0), bn.brimful.play(s, {}))
                  : !B && L.on && ((L.on = !1), y.out && !G.over && bn.brimlost.play(s, {})),
                L.on &&
                  L.n > 56 &&
                  (s.hold(`brim:${O}`, (P, W) => Pa.brim(s, P, W), { beat: Pi(G.frame) }, se),
                  G.frame % nd === 0 && bn.brimbeat.play(s, {})));
            }
            (y.charging &&
              s.hold(`charge:${O}`, (B, L) => Pa.charge(s, B, L), { charge: y.charge }, se),
              (T[O] = { st: y.st, t: y.t, air: y.air, vy: (y.vy || 0) + (y.ky || 0) }));
          }));
        let he = {};
        if (G.items)
          for (let y of G.items) {
            let O = `${y.who}:${y.type}:${(G.frame ?? 0) - (y.age ?? 0)}`,
              C = `${O}:${(he[O] = (he[O] || 0) + 1)}`,
              $ = g.get(C),
              B = !$ || se - $.at > 0.5,
              L = B ? { id: ++w } : $;
            if (((L.at = se), g.set(C, L), B)) {
              if (g.size > 200) for (let [K, Y] of g) se - Y.at > 1 && g.delete(K);
              let W = y.st === "off" || (Q0[y.type] && y.age > 12) ? null : m4[y.type];
              W && be.event({ who: y.who, type: W }, G);
            }
            let P = p4[y.type];
            P &&
              y.st !== "held" &&
              s.hold(`item:${L.id}`, (W, K) => Pa[P[0]](s, W, K), P[1](y), se);
          }
        {
          let y = bg(G);
          y && be.event(y, G);
        }
        s.reap(se);
      },
      music(G, se = "fight", { cut: fe = !1 } = {}) {
        (jo[G] || (G = "menu"), Jl[se] || (se = "fight"));
        let he = h.world !== G;
        ((h = { world: G, mood: se }),
          s &&
            (he && (ne = fe),
            he && fe && u?.world !== G && re(i.currentTime, Lg),
            !u || he
              ? V(G, se, i.currentTime + 0.02)
              : u.world === G && u.mood(se, i.currentTime)));
      },
      stop() {
        if (((h.world = null), !s)) return;
        let G = i.currentTime;
        if (u) {
          u.stop();
          try {
            u.out.disconnect();
          } catch {}
          u = null;
        }
        for (let se of c) {
          se.player.stop();
          try {
            se.out.disconnect();
          } catch {}
        }
        ((c = []), s.stopLoops(G), l !== null && (o.clear(l), (l = null)));
      },
      say: pe,
      cheer() {
        s && Ce([{ name: "cheer" }]);
      },
      reload() {
        return (p(), E(), { ...d });
      },
      volume(G, se, fe, he) {
        (Number.isFinite(+G) && G !== null && (d.sfx = St(+G, 0, 1)),
          Number.isFinite(+se) && se !== null && (d.music = St(+se, 0, 1)),
          Number.isFinite(+fe) && fe !== null && (d.crowd = St(+fe, 0, 1)),
          Number.isFinite(+he) && he !== null && (d.voice = St(+he, 0, 1)),
          E());
        try {
          n && n.setItem(Ig, JSON.stringify(d));
        } catch {}
        return { ...d };
      },
      tick: D,
      get state() {
        return { ctx: i, kit: s, player: u, fading: c, want: h, vol: { ...d }, timer: l };
      },
    };
  return be;
}
function Vs(e = 2, t = null) {
  let n = () => ({ kos: 0, falls: 0, sds: 0, dealt: 0, taken: 0, best: 0, hits: 0 }),
    o = Array.from({ length: e }),
    a = o.map(n),
    r = o.map(() => ({ dmg: 0, n: 0, at: -999 })),
    i = o.map(() => !1),
    s = (c, h) => !!t && c !== h && t[c] === t[h],
    l = 0,
    u = [0, 0];
  return {
    p: a,
    note(c) {
      l++;
      for (let h of c)
        if (
          (h.type === "hit" && h.to >= 0 && a[h.to] && (a[h.to].taken += h.dmg || 0),
          h.type === "hit" && !h.self && h.who >= 0 && !s(h.who, h.to))
        ) {
          let d = a[h.who],
            f = r[h.who];
          ((d.dealt += h.dmg || 0),
            l - f.at > 45 && (f.dmg = f.n = 0),
            (f.dmg += h.dmg || 0),
            f.n++,
            (f.at = l),
            f.n > 1 && f.dmg > d.best && ((d.best = f.dmg), (d.hits = f.n)),
            (i[h.to ?? 1 - h.who] = !0));
        } else if (h.type === "ko" && e > 2)
          (a[h.who].falls++, h.by >= 0 && !s(h.by, h.who) ? a[h.by].kos++ : a[h.who].sds++);
        else if (h.type === "ko") {
          let d = a[h.who],
            f = a[1 - h.who];
          (d.falls++,
            i[h.who] || h.st === "gulp" ? f.kos++ : d.sds++,
            (i[h.who] = !1),
            (r[1 - h.who].at = -999));
          for (let p of [0, 1]) u[p] = Math.max(u[p], a[p].falls - a[1 - p].falls);
        }
    },
    line(c) {
      let h = c.over?.winner;
      if (h == null || e > 2) return "";
      let d = a[h],
        f = Math.floor(c.f[h].pct);
      return d.falls === 0 && f < 40 && d.kos > 1 && c.over.why !== "time"
        ? "Flawless!"
        : d.falls === 0 && c.over.why !== "time"
          ? "Not a single stock lost!"
          : u[h] >= 2
            ? "What a comeback!"
            : c.stocks[h] === 1 && f >= 120
              ? `Survived at ${f}%!`
              : d.best >= 60
                ? `A ${Math.round(d.best)}% combo!`
                : c.stocks[h] === 1
                  ? "Down to the last stock!"
                  : "";
    },
    order(c) {
      let h = (d) => (c.teams[d] === (c.over?.team ?? 0) ? 0 : 1);
      return c.teams
        .map((d, f) => f)
        .sort(
          (d, f) =>
            h(d) - h(f) ||
            a[f].kos - a[d].kos ||
            a[d].falls - a[f].falls ||
            a[d].taken - a[f].taken ||
            d - f,
        );
    },
    rows() {
      let c = (d, f = String) => [f(a[0][d]), f(a[1][d])],
        h = (d) => `${Math.round(d)}%`;
      return [
        ["KOs", ...c("kos")],
        ["Falls", ...c("falls")],
        ...(a[0].sds + a[1].sds ? [["Self-Destructs", ...c("sds")]] : []),
        ["Damage Given", ...c("dealt", h)],
        ["Best Combo", ...c("best", h)],
      ];
    },
  };
}
function Pg(e, t = [], n = []) {
  let o = t.length > 1 ? t : n.length > 1 ? n : t.length ? t : n.length ? n : ["bolt", "gloop"],
    a = o[e % o.length],
    r = o.filter((i) => i !== a);
  return r.length
    ? { who: [a, r[(e * 3 + 1) % r.length]], wear: [!1, !1] }
    : { who: [a, a], wear: [!1, !0] };
}
var Fg = (e, t = []) => t.length > 0 && e.some((n) => !t.includes(n));
var y4 = 90,
  Wg = (e) => (e.length > 2 ? `${e.slice(0, -1).join(", ")}, and ${e.at(-1)}` : e.join(" and "));
function w4(e, t = !1) {
  let n = (r) => [
      ...new Set(
        e
          .filter((i) => i.seen === r)
          .map((i) => ce[i.ch]?.name)
          .filter(Boolean),
      ),
    ],
    o = n(!0),
    a = n(!1);
  return t
    ? o.length + a.length
      ? "The fighters are still downloading. On a slow connection, this can take a few minutes."
      : ""
    : o.length
      ? `Slow connection: ${Wg(o)} ${o.length > 1 ? "are simple stand-ins" : "is a simple stand-in"} until the full ${o.length > 1 ? "fighters have" : "fighter has"} downloaded.`
      : a.length
        ? `Downloading ${Wg(a)}. On a slow connection, this can take a few minutes.`
        : "";
}
function Gg(e) {
  let t = 0,
    n = "";
  return (o, a) => {
    t = o.length ? t + 1 : 0;
    let r = t > y4 ? w4(o, a) : "";
    r !== n && e((n = r));
  };
}
var Po = (e) => document.getElementById(e);
function Hg({ show: e, age: t, account: n = () => !1, now: o = Date.now, pressed: a = () => {} }) {
  return {
    ask: () =>
      new Promise((r) => {
        let i = 0,
          s = 0,
          l = 0,
          u = new Date(o()).getFullYear(),
          c = () => {
            let d = l
              ? [
                  [
                    "Yes",
                    () => {
                      let f = t.set(l, i);
                      f === "under" && n() ? h(f) : r(f);
                    },
                  ],
                  [
                    "No, Change It",
                    () => {
                      ((i = s = l = 0), c());
                    },
                  ],
                ]
              : i
                ? s
                  ? Nm(s, u).map((f) => [
                      String(f),
                      () => {
                        ((l = f), c());
                      },
                    ])
                  : Rm(u).map((f) => [
                      `${f}s`,
                      () => {
                        ((s = f), c());
                      },
                    ])
                : Pl.map((f, p) => [
                    f,
                    () => {
                      ((i = p + 1), a(), c());
                    },
                  ]);
            ((Po("agesay").textContent = l
              ? `You were born in ${Pl[i - 1]} ${l}. Is that right?`
              : i
                ? `Born in ${Pl[i - 1]}. Which ${s ? "year" : "decade"}?`
                : "Which month were you born in?"),
              (Po("ageback").hidden = !i),
              Po("agepick").replaceChildren(
                ...d.map(([f, p]) => {
                  let g = document.createElement("button");
                  return (
                    (g.type = "button"),
                    (g.className = "big"),
                    (g.textContent = f),
                    (g.onclick = p),
                    g
                  );
                }),
              ),
              (Po("agepick").dataset.step = l ? "sure" : i ? (s ? "year" : "decade") : "month"));
          },
          h = (d) => {
            ((Po("agesay").textContent =
              "Players under 13 can't have an account, so we're deleting yours, with its email and password. On this device you keep your rating and wins, under a new name."),
              (Po("ageback").hidden = !0));
            let f = document.createElement("button");
            ((f.type = "button"),
              (f.className = "big"),
              (f.textContent = "OK"),
              (f.onclick = () => r(d)),
              Po("agepick").replaceChildren(f),
              (Po("agepick").dataset.step = "sure"),
              f.focus?.());
          };
        ((Po("ageback").onclick = () => {
          (l ? (l = 0) : s ? (s = 0) : (i = 0), c());
        }),
          c(),
          e("agescreen"));
      }),
  };
}
var Js = (e) => document.getElementById(e);
function b4(e) {
  let t = (o) => {
      let a = Object.entries(e)
        .filter(([, r]) => r === o)
        .map(([r]) => rn(r));
      return a.length ? a[0] : null;
    },
    n = ["left", "right"].map(t);
  return [
    ...(n.every(Boolean) ? [[n, "Move"]] : []),
    ...[
      ["x", "Jump"],
      ["a", "Attack"],
      ["b", "Special"],
      ["l", "Shield"],
    ].map(([o, a]) => [[t(o) ?? (o === "x" ? t("y") : o === "l" ? t("r") : null)], a]),
  ].filter(([o]) => o[0]);
}
var Ug = (e, t) => {
  let [n, o] =
    e?.length === 2 && e.every((a) => a && a !== "dummy") && e[0] !== e[1] ? e : ["thorn", "bolt"];
  return { ...t, me: n, foeFighter: o, foe: "bot1", stocks: 2, crowd: null, alt: [], foeAlt: [] };
};
function Kg({ show: e, touch: t = () => !1, map: n = () => ({}), pressed: o = () => {} }) {
  let a = null,
    r = () => document.body.classList.contains("firstfight");
  return {
    ask: () =>
      new Promise((i) => {
        let s = Js("fightkeys");
        if ((s.replaceChildren(), (s.hidden = t()), !t()))
          for (let [l, u] of b4(n())) {
            let c = document.createElement("div");
            for (let d of l) {
              let f = document.createElement("kbd");
              ((f.textContent = d), c.append(f));
            }
            let h = document.createElement("span");
            ((h.textContent = u), c.append(h), s.append(c));
          }
        (document.body.classList.add("firstfight"),
          e("fightscreen"),
          (Js("fightnow").onclick = () => {
            ((Js("fightnow").onclick = null),
              o(),
              (Js("fightnow").textContent = "Loading..."),
              i());
          }),
          Js("fightnow").focus?.({ preventScroll: !0 }));
      }),
    fight: (i) =>
      new Promise((s) => {
        ((a = () => {
          r() && ((a = null), document.body.classList.remove("firstfight"), s());
        }),
          i());
      }),
    left() {
      a?.();
    },
  };
}
function Yg({
  free: e,
  ask: t,
  draw: n,
  told: o,
  heard: a = () => {},
  menu: r = () => !1,
  idle: i = () => 0,
  hidden: s = () => !1,
  now: l = Date.now,
}) {
  let u = !1,
    c = 0,
    h = 0,
    d = -1 / 0,
    f = !1,
    p = "",
    g = () => {
      let S = r(),
        m = u && (S || l() < c),
        T = m || u ? `${m}/${u}/${S}` : "";
      T !== p && ((p = T), n(m, u, S));
    },
    w = () => {
      ((u = !1), (c = 0), g());
    };
  return {
    async tick() {
      if (!e()) {
        (u || p) && w();
        return;
      }
      if ((g(), f || s() || i() > 6e5 || l() - d < 1e4)) return;
      ((f = !0), (d = l()));
      let S = await Promise.resolve()
        .then(t)
        .catch(() => 0);
      if (((f = !1), !e())) return w();
      ((u = S > 0),
        u && l() >= h && l() >= c && ((c = l() + 12e3), (h = c + 6e4), o("seen"), g(), a()),
        g());
    },
    on: () => u,
    take() {
      return u ? (w(), o("taken"), !0) : !1;
    },
  };
}
var _g = "skybreak.rift.pf.warned",
  Hh = (e) => document.getElementById(e),
  k4 = () => {
    try {
      return localStorage.getItem(_g) === "1";
    } catch {
      return !1;
    }
  };
function Vg({
  show: e,
  asked: t = !1,
  driven: n = globalThis.navigator?.webdriver,
  account: o = () => null,
  read: a = () => {},
  patience: r = 1500,
}) {
  let i = !1,
    s = null,
    l = () => !i && (t || (!k4() && !n));
  async function u() {
    let h = t ? null : o();
    if (
      (h &&
        (await Promise.race([
          Promise.resolve(h).catch(() => {}),
          new Promise((p) => setTimeout(p, r)),
        ])),
      !l())
    )
      return;
    let d = Hh("shell"),
      f = d.hidden ? null : d.dataset.on;
    (e("warnscreen"),
      await new Promise((p) => {
        ((Hh("warnok").onclick = p), Hh("warnok").focus?.());
      }),
      (i = !0));
    try {
      localStorage.setItem(_g, "1");
    } catch {}
    (a(), e(f));
  }
  let c = async () => {
    l() &&
      (await (s ||= u().finally(() => {
        s = null;
      })));
  };
  return {
    due: l,
    settled: c,
    first(h) {
      return l() ? (c().then(h), !0) : !1;
    },
  };
}
var x4 = 1,
  Jg = 9,
  Xl = [1, 2, 3, 4, 5],
  Uh = {
    quick: { name: "Quick Battle", say: "One stock each.", stocks: [1, 1] },
    duel: { name: "Duel", say: "Two stocks each.", stocks: [2, 2] },
    brave: {
      name: "Uphill Battle",
      say: "You have one stock. They have two, and some bruises.",
      stocks: [1, 2],
      pct: [0, 60],
    },
    sudden: {
      name: "Sudden Death",
      say: "Both start at 120%. Don't blink!",
      stocks: [1, 1],
      pct: [120, 120],
    },
    clock: {
      name: "Beat the Clock",
      say: "Two minutes on the clock. Damage breaks a tie.",
      stocks: [2, 2],
      time: 120,
    },
    final: {
      name: "Final Battle",
      say: "Three stocks each. The brightest shard is waiting.",
      stocks: [3, 3],
      hot: 0.5,
    },
  },
  Br = {
    thorn: {
      title: "Against the Storm",
      fights: [
        ["gloop", 9, "quick"],
        ["crank", 8, "duel"],
        ["bolt", 4, "clock"],
        ["kira", 5, "sudden"],
        ["nova", 7, "brave"],
        ["vesper", 3, "duel"],
        ["drakkar", 2, "final"],
      ],
    },
    bolt: {
      title: "Factory Settings",
      fights: [
        ["crank", 8, "quick"],
        ["gloop", 9, "duel"],
        ["thorn", 2, "clock"],
        ["vesper", 3, "brave"],
        ["kira", 5, "sudden"],
        ["drakkar", 6, "duel"],
        ["nova", 4, "final"],
      ],
    },
    vesper: {
      title: "Long Night Ahead",
      fights: [
        ["kira", 5, "quick"],
        ["gloop", 9, "duel"],
        ["nova", 7, "clock"],
        ["crank", 8, "brave"],
        ["thorn", 2, "sudden"],
        ["bolt", 4, "duel"],
        ["drakkar", 3, "final"],
      ],
    },
    kira: {
      title: "Finders Keepers",
      fights: [
        ["bolt", 4, "quick"],
        ["crank", 8, "clock"],
        ["gloop", 9, "duel"],
        ["drakkar", 6, "brave"],
        ["nova", 7, "duel"],
        ["vesper", 3, "sudden"],
        ["thorn", 5, "final"],
      ],
    },
    drakkar: {
      title: "Trial by Fire",
      fights: [
        ["gloop", 9, "quick"],
        ["kira", 5, "duel"],
        ["bolt", 4, "brave"],
        ["crank", 8, "clock"],
        ["nova", 7, "sudden"],
        ["thorn", 2, "duel"],
        ["vesper", 6, "final"],
      ],
    },
    nova: {
      title: "Wake-Up Call",
      fights: [
        ["bolt", 4, "quick"],
        ["thorn", 2, "duel"],
        ["gloop", 9, "clock"],
        ["vesper", 3, "sudden"],
        ["drakkar", 6, "brave"],
        ["kira", 5, "duel"],
        ["crank", 7, "final"],
      ],
    },
    crank: {
      title: "King of the Heap",
      fights: [
        ["nova", 7, "quick"],
        ["kira", 5, "clock"],
        ["thorn", 2, "duel"],
        ["gloop", 9, "sudden"],
        ["vesper", 3, "brave"],
        ["drakkar", 6, "duel"],
        ["bolt", 8, "final"],
      ],
    },
    gloop: {
      title: "Food for Thought",
      fights: [
        ["thorn", 2, "quick"],
        ["nova", 7, "duel"],
        ["vesper", 3, "clock"],
        ["bolt", 4, "sudden"],
        ["kira", 5, "duel"],
        ["drakkar", 6, "brave"],
        ["crank", 9, "final"],
      ],
    },
  };
Gt((e, t) => {
  t.route && (Br[e] = t.route);
});
var jr = (e) => !!(Br[e] && qs[e]),
  Zl = (e) => Math.round(e * 10) / 10,
  zl = (e) => Zl(Math.max(x4, Math.min(Jg, e))),
  zg = (e, t = 2) => ({ ch: e, heat: zl(t), at: 0, from: zl(t), again: 0, over: !1 });
function Ql(e) {
  let [t, n, o] = Br[e.ch].fights[e.at],
    a = Uh[o];
  return {
    me: e.ch,
    foe: t,
    stage: n,
    rule: { id: o, ...a },
    stocks: a.stocks,
    pct: a.pct || [0, 0],
    time: (a.time || 0) * 60,
    skill: Math.min(Jg, Zl(e.heat + (a.hot || 0))),
  };
}
var v4 = (e, t, n) =>
  Zl(0.4 + 0.4 * (t > 1 ? (e - 1) / (t - 1) : n < 60 ? 1 : 0) + 0.4 * Math.max(0, 1 - n / 100));
function Xg(e, t, n, o, a) {
  if (!t) return { ...e, lost: !0, up: 0 };
  let r = v4(n, o, a),
    i = zl(e.heat + r),
    s = e.at + 1;
  return { ...e, lost: !1, up: Zl(i - e.heat), heat: i, at: s, over: s >= Br[e.ch].fights.length };
}
var Zg = (e) => ({ ...e, lost: !1, up: 0, heat: zl(e.heat - 0.7), again: e.again + 1 }),
  Qg = (e, t) => ({
    heat: Math.max(e?.heat || 0, t.heat),
    clean: !!e?.clean || t.again === 0,
    runs: (e?.runs || 0) + 1,
  });
var $t = (e) => document.getElementById(e),
  Dn = (e, t, n) => {
    let o = document.createElement(e);
    return (t && (o.className = t), n !== void 0 && (o.textContent = n), o);
  },
  t2 = "skybreak.rift.pf.run",
  e2 = () => {
    try {
      return JSON.parse(localStorage.getItem(t2)) || {};
    } catch {
      return {};
    }
  };
function n2({ show: e, fight: t, ready: n, pick: o }) {
  let { run: a = null, best: r = {}, heat: i = 2 } = e2(),
    s = () => {
      try {
        localStorage.setItem(t2, JSON.stringify({ run: a, best: r, heat: i }));
      } catch {}
    },
    l = () => (a ? a.ch : o.me);
  function u() {
    (a && !jr(a.ch) && (a = null), jr(o.me) || (o.me = "thorn"));
    let h = l(),
      d = Br[h],
      f = a && !a.over;
    ($t("runscreen").style.setProperty("--c", Ee[h]),
      ($t("runwho").hidden = !!a),
      ($t("runtitle").textContent = d.title),
      ($t("runname").textContent = ce[h].name),
      ($t("runart").src = `assets/cast/figure/${h}-1.webp`),
      $t("runwho").replaceChildren(
        ...qe.filter(jr).map((m) => {
          let T = Dn("button", `tile${m === h ? " chosen" : ""}${r[m] ? " lit" : ""}`),
            x = Dn("img");
          return (
            T.style.setProperty("--c", Ee[m]),
            (x.src = `assets/cast/${m}.jpg`),
            (x.alt = ""),
            (T.title = ce[m].name),
            T.append(x, Dn("b", "", ce[m].name)),
            (T.onclick = () => {
              ((o.me = m), u());
            }),
            T
          );
        }),
      ));
    let p = a ? a.at : -1;
    $t("runroad").replaceChildren(
      ...d.fights.map(([m, T, x], k) => {
        let b = Dn("li", k < p ? "won" : k === p && f ? "next" : ""),
          v = Dn("img");
        return (
          b.style.setProperty("--c", Ee[m]),
          (v.src = `assets/cast/${m}.jpg`),
          (v.alt = ""),
          b.append(v, Dn("b", "", ce[m].name), Dn("small", "", Uh[x].name)),
          b
        );
      }),
    );
    let g = a ? a.heat : i;
    (($t("runheat").textContent = g.toFixed(1)),
      $t("runbar").style.setProperty("--h", `${((g - 1) / 8) * 100}%`),
      ($t("runup").textContent = a?.up > 0 ? `+${a.up.toFixed(1)}` : ""),
      ($t("runless").hidden = $t("runmore").hidden = !!a));
    let w = r[h];
    $t("runbest").textContent = w
      ? `Best Heat: ${w.heat.toFixed(1)}${w.clean ? ". No continues!" : ""}`
      : "";
    let S = f ? Ql(a) : null;
    ($t("runsay").replaceChildren(
      ...(a
        ? a.over
          ? qs[h].map((m) => Dn("p", "", m))
          : a.lost
            ? [
                Dn("b", "", "Continue?"),
                Dn("p", "", "The heat drops, and you can try the same battle again."),
              ]
            : [
                Dn("b", "", `Battle ${a.at + 1}: ${ce[S.foe].name}`),
                Dn("p", "", `${Be[S.stage].name}. ${S.rule.say}`),
              ]
        : [
            Dn(
              "p",
              "",
              "Win seven battles and bring home the star. The better you fight, the hotter it gets!",
            ),
          ]),
    ),
      n?.(a?.over ? [null, null] : S ? [S.me, S.foe] : [h, d.fights[0][0]]),
      $t("runscreen").classList.toggle("over", !!a?.over),
      ($t("rungo").textContent = a
        ? a.over
          ? "New Run"
          : a.lost
            ? "Continue"
            : "Battle!"
        : "Start"),
      ($t("runquit").hidden = !a || !!a.over),
      ($t("runquit").textContent = "Give Up"));
  }
  let c = (h) => {
    let d = Xl.indexOf(i) + h;
    Xl[d] && ((i = Xl[d]), s(), u());
  };
  return (
    ($t("runless").onclick = () => c(-1)),
    ($t("runmore").onclick = () => c(1)),
    ($t("rungo").onclick = () => {
      if (!a) {
        ((a = zg(o.me, i)), s(), u());
        return;
      }
      if (a.over) {
        ((a = null), s(), u());
        return;
      }
      if (a.lost) {
        ((a = Zg(a)), s(), u());
        return;
      }
      (e(null), t(Ql(a)));
    }),
    ($t("runquit").onclick = () => {
      ((a = null), s(), u());
    }),
    ($t("runback").onclick = () => e("soloscreen")),
    {
      open() {
        (({ run: a = null, best: r = {}, heat: i = 2 } = e2()), e("runscreen"), u());
      },
      get run() {
        return a;
      },
      done(h) {
        if (!a) return;
        let d = h.over.winner === 0;
        ((a = Xg(a, d, h.stocks[0], Ql(a).stocks[0], h.f[0].pct)),
          a.over && (r[a.ch] = Qg(r[a.ch], a)),
          s());
      },
    }
  );
}
var S4 = (e) => Math.abs(e) < 0.4,
  T4 = /^(f|u|d)smash$/,
  zs = [
    {
      id: "move",
      title: "Move",
      say: "Run left and right.",
      how: ["\u2190", "\u2192"],
      done: (e, t, n) => {
        let o = e.f[0].x;
        return ((n.l = Math.min(n.l ?? o, o)), (n.r = Math.max(n.r ?? o, o)), n.r - n.l > 30);
      },
    },
    {
      id: "jump",
      title: "Jump",
      say: "Jump, then jump again in midair.",
      how: ["jump", "jump"],
      done: (e) => e.f[0].st === "airjump",
    },
    {
      id: "attack",
      title: "Attack",
      say: "Walk up to the dummy and hit it.",
      how: ["A"],
      done: (e) => e.events.some((t) => t.type === "hit" && t.who === 0 && t.dmg > 0),
    },
    {
      id: "special",
      title: "Special Moves",
      say: "Every direction has a different one. Try any of them!",
      how: ["B"],
      done: (e, t, n) => {
        let o = !!(t.b & ve.B),
          a = o && !n.on;
        return ((n.on = o), a && !e.f[0].hitlag);
      },
    },
    {
      id: "smash",
      title: "Smash Attacks",
      say: "Your strongest attacks. Hold the button down to charge one.",
      how: ["C\u2192"],
      done: (e) => T4.test(e.f[0].st),
    },
    {
      id: "shield",
      title: "Shield",
      say: "Blocks attacks, but shrinks while you hold it.",
      how: ["shield"],
      done: (e, t, n) => ((n.n = e.f[0].st === "guard" ? (n.n || 0) + 1 : 0), n.n > 12),
    },
    {
      id: "recover",
      title: "Recover",
      say: "Launched off the stage? This move flies you back up.",
      how: ["\u2191 + B"],
      done: (e, t, n) => {
        let o = !!(t.b & ve.B),
          a = o && !n.on && t.y > 0.5 && S4(t.x);
        return ((n.on = o), a);
      },
    },
    {
      id: "ko",
      title: "KO",
      say: "The higher the damage, the farther they fly. Launch the dummy off the screen!",
      how: ["C\u2192"],
      pct: 130,
      done: (e) => e.events.some((t) => t.type === "ko" && t.who === 1),
    },
  ];
function o2() {
  let e = 0,
    t = 0,
    n = {};
  return {
    get at() {
      return e;
    },
    get now() {
      return zs[e] || null;
    },
    get ticked() {
      return t > 0;
    },
    step(o, a) {
      let r = zs[e];
      return r
        ? t
          ? --t
            ? ""
            : (e++, (n = {}), zs[e] ? "next" : "end")
          : (r.pct && !o.f[1].out && o.f[1].pct < r.pct && (o.f[1].pct = r.pct),
            r.done(o, a, n) ? ((t = 50), "done") : "")
        : "";
    },
  };
}
var ot = (e) => document.getElementById(e),
  kn = (e, t, n) => {
    let o = document.createElement(e);
    return (t && (o.className = t), n !== void 0 && (o.textContent = n), o);
  },
  C4 = [
    ["online", "Try a fresh matchup each day and beat your fastest knockout."],
    ["play", "Battle bots of any level, or a friend beside you."],
    [
      "solo",
      "Challenges for one player: seven battles for the star, trials with medals, and a race against the clock.",
    ],
    ["fighters", "See every move each fighter has, and how to do it."],
    ["stories", "Every hero has a comic. Find out what they're fighting for."],
    ["practice", "A quiet place to learn. Every technique is listed there."],
    ["keyboard", "Pick another layout, or change any key."],
    ["controller", "Set up your controller and test every button."],
    ["about", "See the credits for Skybreak Rift."],
  ],
  A4 = [
    [["\u2192"], "Move"],
    [["jump"], "Jump"],
    [["A"], "Attack"],
    [["B"], "Special"],
    [["tilt\u2192", "A"], "Tilt Attack"],
    [["C\u2192"], "Smash Attack"],
    [["shield"], "Shield"],
    [["Z"], "Grab"],
  ],
  a2 =
    "Xbox, PlayStation, Switch Pro, and GameCube controllers all work, right here in your browser.";
function r2({ show: e, train: t, keyboard: n, keys: o, online: a }) {
  let r = 0,
    i = null,
    s = -1,
    l = null,
    u = () => document.body.classList.contains("touch"),
    c = (b) => {
      ((r = b), p());
    },
    h = () => {
      ((s = -1), m(), (ot("tour").hidden = !0), e("title"));
    },
    d = (b, v, A = "big", j = "") => {
      let M = kn("button", A, b);
      return (j && (M.id = j), (M.type = "button"), (M.onclick = v), M);
    };
  function f() {
    let b = pt().length > 0,
      v = ot("wcontrols");
    (v.replaceChildren(),
      u() &&
        !b &&
        v.append(
          kn("p", "", "Your left thumb moves the stick. Your right thumb has the buttons."),
        ));
    let A = () => {
      let te = kn("div", "padlist"),
        V = Bo(pt()[0]);
      for (let [re, ne] of A4) {
        let Q = kn("div"),
          Te = kn("div", "padway");
        (Te.append(...bl(re, V, !0)), Q.append(Te, kn("span", "", ne)), te.append(Q));
      }
      return te;
    };
    if (u() && !b) {
      v.append(A());
      return;
    }
    let j = l === null ? b : l === "pad",
      M = d(
        "Controller",
        () => {
          ((l = "pad"), f());
        },
        j ? "go" : "",
      );
    M.setAttribute("aria-pressed", j);
    let E = kn("p", `padnote${b ? " on" : ""}`),
      D = kn("i");
    ((D.innerHTML = kl),
      E.append(
        D,
        kn(
          "span",
          "",
          b
            ? "Controller connected! It works in every menu, too."
            : `Play with a controller! ${j ? "Plug one in or pair it, then press any button." : a2}`,
        ),
      ));
    let R = Object.fromEntries(Object.entries(n.map()).map(([te, V]) => [V, te])),
      I = n.mac,
      q = Da(R, I),
      H = kn("nav"),
      ie = kn("div");
    if (
      ((ie.id = "wdeck"),
      H.append(
        M,
        ...ta.map((te) => {
          let V = !j && te.id === q,
            re = d(
              te.name,
              () => {
                ((l = "keys"), n.choose(te.id), f());
              },
              V ? "go" : "",
            );
          return (re.setAttribute("aria-pressed", V), re);
        }),
      ),
      j)
    ) {
      v.append(E, H, A(), ...(b ? [] : [kn("p", "small", a2)]));
      return;
    }
    (n.board(ie, !0),
      ie.querySelectorAll("button").forEach((te) => {
        te.tabIndex = -1;
      }),
      v.append(E, H, kn("p", "", ta.find((te) => te.id === q)?.say || "Your custom layout."), ie));
  }
  function p() {
    (e("welcome"),
      (ot("welcome").dataset.page = r),
      document.querySelectorAll("#welcome > div").forEach((v, A) => {
        v.hidden = A !== r;
      }),
      ot("wdots").replaceChildren(...[0, 1, 2, 3].map((v) => kn("i", v === r ? "on" : ""))),
      r === 2 && f());
    let b = r === 3;
    ot("wnav").replaceChildren(
      d(
        ["Show Me", "Next", "Next", "Start Training"][r],
        () => (b ? w() : c(r + 1)),
        "big go",
        "wgo",
      ),
      ...(r ? [d("Back", () => c(r - 1), "big", "wback")] : []),
      d(b ? "Not Now" : "Skip", () => (b ? x() : h()), "big", "wskip"),
    );
  }
  function g() {
    let b = i.now;
    b &&
      ((ot("lessonat").textContent = `${i.at + 1} of ${zs.length}`),
      (ot("lessontitle").textContent = b.title),
      (ot("lessonsay").textContent = b.say),
      ot("lesson").classList.toggle("done", i.ticked),
      Ch(ot("lessonway"), b.how, o()));
  }
  function w() {
    ((i = o2()), e(null), t(), (ot("lesson").hidden = !1), g());
  }
  let S = () =>
    C4.filter(([b]) => {
      let v = ot(b);
      return v && !v.hidden && v.getClientRects().length;
    });
  function m() {
    (document.querySelectorAll("#title .lit").forEach((b) => b.classList.remove("lit")),
      ot("title").classList.toggle("touring", s >= 0),
      s >= 0 && ot(S()[s][0]).classList.add("lit"));
  }
  let T = null;
  globalThis.addEventListener?.("resize", () => {
    s >= 0 && T?.();
  });
  function x() {
    (e("title"), (s = 0));
    let b = (T = () => {
        let A = S();
        if (s >= A.length) {
          v();
          return;
        }
        m();
        let j = ot(A[s][0]),
          M = ot("tour"),
          E = j.getBoundingClientRect();
        ((M.hidden = !1),
          (ot("tourname").textContent = j.textContent),
          (ot("toursay").textContent = A[s][1]),
          ot("tournav").replaceChildren(
            d(
              "Next",
              () => {
                (s++, b());
              },
              "go",
            ),
            d("Done", h, "", "tourdone"),
          ),
          M.classList.remove("last"));
        let D = innerWidth > 760 && innerWidth - E.right > 380;
        (M.classList.toggle("low", !D),
          M.classList.toggle("high", !D && E.top + E.height / 2 > innerHeight * 0.62),
          (M.style.left = D ? `${E.right + 24}px` : ""));
        let R = document.querySelector("#title h1")?.getBoundingClientRect(),
          I = R && E.right + 24 < R.right ? R.bottom + 8 : 12;
        M.style.top = D
          ? `${Math.max(I, Math.min(innerHeight - M.offsetHeight - 12, E.top + E.height / 2 - M.offsetHeight / 2))}px`
          : "";
      }),
      v = () => {
        ((s = -1), m());
        let A = ot("tour");
        (A.classList.remove("low", "high"),
          A.classList.add("last"),
          (A.style.left = A.style.top = ""),
          (ot("tourname").textContent = "You're all set!"),
          (ot("toursay").textContent = "The star is waiting."),
          ot("tournav").replaceChildren(
            d(
              "Daily Blitz",
              () => {
                (h(), a());
              },
              "go",
            ),
            d("Title Screen", h, "", "tourdone"),
          ));
      };
    b();
  }
  return (
    (ot("howto").onclick = () => c(0)),
    (ot("about").onclick = () => {
      e("aboutscreen");
    }),
    (ot("aboutback").onclick = () => e("title")),
    (ot("abouttry").onclick = () => c(0)),
    (ot("lessonskip").onclick = (b) => {
      (b.target.blur(), ot("totitle").click(), x());
    }),
    {
      get teaching() {
        return !!i;
      },
      first: () => c(0),
      wanted: Ar,
      step(b, v) {
        let A = i?.step(b, v);
        return (A && g(), A);
      },
      over() {
        ((i = null), (ot("lesson").hidden = !0));
      },
      tour: x,
      redraw() {
        (!ot("welcome").hidden && r === 2 && f(), i && g());
      },
    }
  );
}
var s2 = () => ({ path: [], splits: [] });
function i2(e, t, n, o) {
  for (t % 3 === 1 && e.path.push(Math.round(n.x), Math.round(n.y)); e.splits.length < o;)
    e.splits.push(t);
}
var l2 = (e, t, n) => (e && e.at <= n ? e : { at: n, path: t.path, splits: t.splits });
function c2(e, t) {
  let n = e.path.length / 2;
  if (!n) return null;
  let o = Math.min(n - 1, Math.max(0, (t - 1) / 3)),
    a = Math.floor(o),
    r = Math.min(n - 1, a + 1),
    i = o - a,
    s = (l, u) => e.path[l * 2 + u];
  return Math.abs(s(r, 0) - s(a, 0)) + Math.abs(s(r, 1) - s(a, 1)) > 60
    ? { x: s(a, 0), y: s(a, 1) }
    : { x: s(a, 0) + (s(r, 0) - s(a, 0)) * i, y: s(a, 1) + (s(r, 1) - s(a, 1)) * i };
}
var h2 = (e, t, n) => (e?.splits[t - 1] ? n - e.splits[t - 1] : null),
  u2 = (e) => `${e < 0 ? "\u2212" : "+"}${(Math.abs(e) / 60).toFixed(2)}`;
var xn = (e) => document.getElementById(e),
  Fa = (e, t, n) => {
    let o = document.createElement(e);
    return (t && (o.className = t), n !== void 0 && (o.textContent = n), o);
  },
  p2 = "skybreak.rift.pf.coursepace",
  d2 = () => {
    try {
      return JSON.parse(localStorage.getItem(p2)) || {};
    } catch {
      return {};
    }
  },
  m2 = "skybreak.rift.pf.course",
  f2 = () => {
    try {
      return JSON.parse(localStorage.getItem(m2)) || {};
    } catch {
      return {};
    }
  };
function g2({ show: e, start: t, ready: n, pick: o }) {
  let a = f2(),
    r = null,
    i = null,
    s = null,
    l = null,
    u = null,
    c = () => {
      try {
        localStorage.setItem(m2, JSON.stringify(a));
      } catch {}
    },
    h = (p) => {
      let g = Nd(p.ch, p.at),
        w = Fa("i", `medal ${g || "none"}`);
      return ((w.title = g ? `${g[0].toUpperCase()}${g.slice(1)} Medal` : "No medal yet"), w);
    };
  function d() {
    cs(o.me) || (o.me = "thorn");
    let p = o.me,
      g = a[p],
      w = i?.ch === p ? i : null;
    (xn("coursescreen").style.setProperty("--c", Ee[p]),
      (xn("courseart").src = `assets/cast/figure/${p}-1.webp`),
      (xn("coursename").textContent = `${ce[p].name}'s Course`),
      xn("coursewho").replaceChildren(
        ...qe.filter(cs).map((m) => {
          let T = Fa("button", `tile${m === p ? " chosen" : ""}`),
            x = Fa("img");
          return (
            T.style.setProperty("--c", Ee[m]),
            (x.src = `assets/cast/${m}.jpg`),
            (x.alt = ""),
            (T.title = ce[m].name),
            T.append(x, Fa("b", "", ce[m].name)),
            a[m] && T.append(h({ ch: m, at: a[m] })),
            (T.onclick = () => {
              ((o.me = m), d());
            }),
            T
          );
        }),
      ),
      (xn("coursetime").textContent = w ? pn(w.at) : g ? pn(g) : "-:--.--"),
      (xn("coursesay").textContent = w
        ? w.record
          ? "New record!"
          : `Best Time: ${pn(g)}`
        : g
          ? "Best Time"
          : "Break all ten crystals as fast as you can!"),
      xn("coursetime").classList.toggle("record", !!w?.record));
    let S = w?.at || g;
    (xn("coursemedals").replaceChildren(
      ...["gold", "silver", "bronze"].map((m, T) => {
        let x = Fa("div", S && S <= hs[p][T] ? "won" : "");
        return (x.append(Fa("i", `medal ${m}`), Fa("span", "", pn(hs[p][T]))), x);
      }),
    ),
      n?.([p]),
      (xn("coursego").textContent = w ? "Try Again" : "Start"));
  }
  ((xn("coursego").onclick = () => {
    (e(null), t(o.me));
  }),
    (xn("courseback").onclick = () => {
      ((i = null), e("soloscreen"));
    }),
    (xn("solo").onclick = () => e("soloscreen")),
    (xn("soloback").onclick = () => e("title")),
    (xn("crystals").onclick = () => {
      ((i = null), f.open());
    }));
  let f = {
    open() {
      ((a = f2()), e("coursescreen"), d());
    },
    get running() {
      return !!r && !r.done;
    },
    get on() {
      return !!r;
    },
    stageOf: Ld,
    begin(p) {
      ((r = Dd(p)), (i = null), (s = s2()), (l = d2()[p] || null), (u = null));
    },
    stop() {
      r = null;
    },
    step(p) {
      let g = Rd(r, p).length,
        w = r.broken.filter((m) => m !== null).length;
      i2(s, r.t, p.f[0], w);
      let S = g ? h2(l, w, r.t) : null;
      return (S !== null && (u = { g: S, t: r.t }), { broke: g, all: w });
    },
    pace() {
      return !r || !l || r.done
        ? null
        : Array.from({ length: 13 }, (p, g) => r.t - g * 2)
            .filter((p) => p > 0)
            .map((p) => c2(l, p));
    },
    get split() {
      return r && u && (r.done || r.t - u.t < 100) ? { text: u2(u.g), ahead: u.g <= 0 } : null;
    },
    list: () =>
      Od[r.ch].at.map((p, g) => ({
        ...Id(p, r.broken[g] ?? r.t),
        t: r.t,
        since: r.broken[g] === null ? -1 : (r.after || r.t) - r.broken[g],
      })),
    late() {
      r.after = (r.after || r.t) + 1;
    },
    get left() {
      return r ? r.broken.filter((p) => p === null).length : 0;
    },
    get time() {
      return r ? pn(r.done || r.t) : "";
    },
    get done() {
      return r?.done || 0;
    },
    finish() {
      let p = r.done,
        g = a[r.ch],
        w = !g || p < g;
      w && ((a[r.ch] = p), c());
      let S = d2(),
        m = S[r.ch],
        T = l2(m, s, p);
      if (T !== m)
        try {
          localStorage.setItem(p2, JSON.stringify({ ...S, [r.ch]: T }));
        } catch {}
      ((i = { ch: r.ch, at: p, record: w }), (r = null), f.open());
    },
  };
  return f;
}
var t0 = 18,
  e0 = 30,
  Fo = 600,
  y2 = 300,
  n0 = 45;
Be[t0] = {
  name: "Star Launch",
  world: "temple",
  half: 62,
  thick: 30,
  blastX: 1e6,
  blastTop: 1e6,
  blastBottom: -1e6,
  spawn: 14,
  plats: [],
  course: "far",
};
var Xs = [
    "Storm Temple",
    "Blood Moon Keep",
    "Neon Yards",
    "Shrine Rooftops",
    "Cinder Throat",
    "Ring Drift",
    "The Heap",
    "Glowcap Marsh",
  ],
  w2 = () => ({ t: 0, far: 0, end: "", passed: [], flying: !1, left: Fo }),
  qr = (e) => Math.min(Xs.length, Math.floor(e / n0)),
  b2 = (e) => (qr(e) >= 7 ? "gold" : qr(e) >= 5 ? "silver" : qr(e) >= 3 ? "bronze" : null),
  Zs = (e) => `${(e / 10).toFixed(1)} m`;
function k2(e, t) {
  if (e.end) return null;
  let n = t.f[0],
    o = t.f[1];
  if (
    (e.t++,
    n.y < -90 &&
      ((n.x = 0),
      (n.y = 30),
      (n.vx = n.vy = 0),
      (n.st = "fall"),
      (n.t = 0),
      (n.air = !0),
      (n.jumps = 1)),
    e.t <= Fo)
  )
    return (
      (e.left = Fo - e.t),
      Math.abs(o.x) > e0 && ((o.x = Math.sign(o.x) * e0), (o.vx = o.kx = 0)),
      o.y > 44 && ((o.y = 44), (o.vy = o.ky = 0)),
      e.t === Fo ? "ring" : null
    );
  let a = Math.abs(o.x);
  if (
    ((e.left = Math.max(0, Fo + y2 - e.t)),
    !e.flying && o.air && (a > Be[t0].half || (o.tumble && o.y > 44)) && (e.flying = !0),
    e.flying)
  ) {
    e.far = Math.max(e.far, a);
    let r = qr(e.far),
      i = r > e.passed.length;
    for (; e.passed.length < r;) e.passed.push(e.t);
    return (!o.air && o.st !== "hurt") || o.y < 0 || e.t > Fo + y2 + 1500
      ? ((e.end = "landed"), "end")
      : i
        ? "pass"
        : null;
  }
  return e.left === 0 && !o.hitlag && o.st !== "hurt" ? ((e.end = "time"), "end") : null;
}
var Wn = (e) => document.getElementById(e),
  sa = (e, t, n) => {
    let o = document.createElement(e);
    return (t && (o.className = t), n !== void 0 && (o.textContent = n), o);
  },
  v2 = "skybreak.rift.pf.far",
  x2 = () => {
    try {
      return JSON.parse(localStorage.getItem(v2)) || {};
    } catch {
      return {};
    }
  };
function S2({ show: e, start: t, ready: n, pick: o }) {
  let a = x2(),
    r = null,
    i = null,
    s = () => {
      try {
        localStorage.setItem(v2, JSON.stringify(a));
      } catch {}
    },
    l = (h) => sa("i", `medal ${b2(h) || "none"}`);
  function u() {
    let h = o.me,
      d = a[h],
      f = i?.ch === h ? i : null,
      p = f ? f.far : d || 0;
    (Wn("farscreen").style.setProperty("--c", Ee[h]),
      (Wn("farart").src = `assets/cast/figure/${h}-1.webp`),
      (Wn("farname").textContent = ce[h].name),
      Wn("farwho").replaceChildren(
        ...qe.map((g) => {
          let w = sa("button", `tile${g === h ? " chosen" : ""}`),
            S = sa("img");
          return (
            w.style.setProperty("--c", Ee[g]),
            (S.src = `assets/cast/${g}.jpg`),
            (S.alt = ""),
            (w.title = ce[g].name),
            w.append(S, sa("b", "", ce[g].name)),
            a[g] && w.append(l(a[g])),
            (w.onclick = () => {
              ((o.me = g), u());
            }),
            w
          );
        }),
      ),
      (Wn("fartime").textContent = f || d ? Zs(p) : "0.0 m"),
      Wn("fartime").classList.toggle("record", !!f?.record),
      (Wn("farsay").textContent = f
        ? f.far === 0
          ? "No launch! Hit it once the ring drops."
          : f.record
            ? "New record!"
            : `Best Distance: ${Zs(d)}`
        : d
          ? "Best Distance"
          : "You have ten seconds to deal damage. When the ring drops, launch it!"),
      Wn("farroad").replaceChildren(
        ...Xs.map((g, w) => {
          let S = sa("li", w < qr(p) ? "won" : "");
          return (
            [2, 4, 6].includes(w) &&
              S.append(sa("i", `medal ${{ 2: "bronze", 4: "silver", 6: "gold" }[w]}`)),
            S.append(sa("span", "", g), sa("small", "", Zs((w + 1) * n0))),
            S
          );
        }),
      ),
      n?.([h]),
      (Wn("fargo").textContent = f ? "Try Again" : "Start"));
  }
  ((Wn("fargo").onclick = () => {
    (e(null), t(o.me));
  }),
    (Wn("farback").onclick = () => {
      ((i = null), e("soloscreen"));
    }),
    (Wn("starlaunch").onclick = () => {
      ((i = null), c.open());
    }));
  let c = {
    open() {
      ((a = x2()), e("farscreen"), u());
    },
    get on() {
      return !!r;
    },
    get end() {
      return r?.end || "";
    },
    get flying() {
      return !!r?.flying;
    },
    begin(h) {
      ((r = w2()), (r.ch = h), (i = null));
    },
    stop() {
      r = null;
    },
    step: (h) => k2(r, h),
    get worlds() {
      return r.passed.length;
    },
    shown: () =>
      r.flying
        ? [Zs(r.far), Xs[r.passed.length - 1] || ""]
        : [(r.left / 60).toFixed(1), r.t < Fo ? "Deal damage!" : "Launch it!"],
    ring: () => (r.t < Fo ? e0 + 7 : 0),
    list: (h, d) =>
      r.flying
        ? Xs.map((f, p) => ({
            x: h * (p + 1) * n0,
            y: r.passed[p] === void 0 ? d : ((r.at ||= [])[p] ??= d),
            t: r.t,
            since: r.passed[p] === void 0 ? -1 : r.t - r.passed[p],
          }))
        : [],
    finish() {
      let { ch: h, far: d } = r,
        f = d > (a[h] || 0);
      (f && ((a[h] = Math.round(d)), s()),
        (i = { ch: h, far: d, record: f }),
        (r = null),
        c.open());
    },
    stage: t0,
  };
  return c;
}
var nn = (e) => document.getElementById(e),
  Wa = (e, t, n) => {
    let o = document.createElement(e);
    return (t && (o.className = t), n !== void 0 && (o.textContent = n), o);
  },
  C2 = "skybreak.rift.pf.night",
  T2 = () => {
    try {
      return JSON.parse(localStorage.getItem(C2)) || {};
    } catch {
      return {};
    }
  };
function A2({ show: e, start: t, ready: n, pick: o }) {
  let a = T2(),
    r = null,
    i = null,
    s = !1,
    l = () => {
      try {
        localStorage.setItem(C2, JSON.stringify(a));
      } catch {}
    },
    u = (g) => g + (s ? "+" : ""),
    c = (g) => `${g} driven back`,
    h = (g) => (s ? String(g) : pn(g)),
    d = (g) => Wa("i", `medal ${dc(s, g) || "none"}`);
  function f() {
    let g = o.me,
      w = a[u(g)],
      S = i?.ch === g && i.endless === s ? i : null;
    (nn("swarmscreen").style.setProperty("--c", Ee[g]),
      (nn("swarmart").src = `assets/cast/figure/${g}-1.webp`),
      (nn("swarmname").textContent = ce[g].name));
    for (let [b, v] of [
      ["swarmhundred", !s],
      ["swarmendless", s],
    ])
      (nn(b).classList.toggle("on", v), nn(b).setAttribute("aria-pressed", v));
    nn("swarmwho").replaceChildren(
      ...qe.map((b) => {
        let v = Wa("button", `tile${b === g ? " chosen" : ""}`),
          A = Wa("img");
        return (
          v.style.setProperty("--c", Ee[b]),
          (A.src = `assets/cast/${b}.jpg`),
          (A.alt = ""),
          (v.title = ce[b].name),
          v.append(A, Wa("b", "", ce[b].name)),
          a[u(b)] && v.append(d(a[u(b)])),
          (v.onclick = () => {
            ((o.me = b), f());
          }),
          v
        );
      }),
    );
    let m = S && (S.done || s),
      T = m ? S.value : S ? null : w;
    ((nn("swarmtime").textContent = S && !m ? c(S.n) : T ? h(T) : s ? "0" : "-:--.--"),
      nn("swarmtime").classList.toggle("record", !!S?.record),
      (nn("swarmsay").textContent = S
        ? S.record
          ? "New record!"
          : S.done
            ? `Best Time: ${h(w)}`
            : s
              ? `Most Driven Back: ${w || 0}`
              : S.n >= 80
                ? "So close to morning! Drive back all 100 for a time."
                : "Morning didn't come this time. Drive back all 100 for a time."
        : w
          ? s
            ? "Most Driven Back"
            : "Best Time"
          : s
            ? "Drive back as many as you can!"
            : "Drive back 100 mist monsters, and morning comes!"),
      (nn("swarmwhy").textContent = S
        ? S.done
          ? "Morning. The village slept through it."
          : "The mist got you. Try again?"
        : "There are monsters in the mist around the village. Mournvale used to have hunters for that."));
    let x = T && dc(s, T),
      k = ["gold", "silver", "bronze"];
    (nn("swarmmedals").replaceChildren(
      ...k.map((b, v) => {
        let A = Wa("div", x && k.indexOf(x) <= v ? "won" : "");
        return (
          A.append(
            Wa("i", `medal ${b}`),
            Wa("span", "", s ? String(uc.endless[v]) : pn(uc.hundred[v])),
          ),
          A
        );
      }),
    ),
      n?.([g]),
      (nn("swarmgo").textContent = S ? "Try Again" : "Start"));
  }
  ((nn("swarmgo").onclick = () => {
    (e(null), t(o.me));
  }),
    (nn("swarmback").onclick = () => {
      ((i = null), e("soloscreen"));
    }),
    (nn("swarm").onclick = () => {
      ((i = null), p.open());
    }),
    (nn("swarmhundred").onclick = () => {
      ((s = !1), f());
    }),
    (nn("swarmendless").onclick = () => {
      ((s = !0), f());
    }));
  let p = {
    open() {
      ((a = T2()), e("swarmscreen"), f());
    },
    get on() {
      return !!r;
    },
    get end() {
      return r?.end || "";
    },
    get n() {
      return r?.n || 0;
    },
    stageOf: jd,
    begin(g) {
      ((r = qd(g, s, 1 + Math.floor(Math.random() * 1e6))), (i = null));
    },
    stop() {
      r = null;
    },
    step: (g) => Pd(r, g),
    list: () => r?.moths || null,
    shown: () =>
      r.endless ? [String(r.n), pn(r.t).slice(0, -3)] : [pn(r.t), `${Math.max(0, Bd - r.n)} left`],
    finish() {
      let { ch: g, n: w, t: S } = r,
        m = r.end === "clear",
        T = r.endless ? w : S,
        x = a[u(g)],
        k = r.endless ? w > (x || 0) : m && (!x || S < x);
      (k && ((a[u(g)] = T), l()),
        (i = { ch: g, endless: r.endless, n: w, done: m, value: T, record: k }),
        (r = null),
        p.open());
    },
  };
  return p;
}
var Kh = (e, t) => (n) => n.filter((o) => o.type === e && o.who === t).length,
  M4 = {
    win: { say: "Win!" },
    last: { say: "Stay in!" },
    combo: { say: "Best combo" },
    meteor: {
      say: "Meteors",
      count: (e) => e.filter((t) => t.type === "hit" && t.who === 0 && t.meteor).length,
    },
    perfect: { say: "Perfect Shields", count: Kh("powershield", 1) },
    back: { say: "Shots Returned", count: Kh("reflect", 1) },
    counter: { say: "Counters", count: Kh("counter", 0) },
    eat: {
      say: "Shots Eaten",
      count: (e) => e.filter((t) => t.type === "swallow" && t.who === 0 && t.what).length,
    },
  },
  Pr = [
    {
      id: "first",
      title: "First Light",
      me: "thorn",
      foe: "gloop",
      stage: 9,
      stocks: [1, 1],
      skill: 2,
      goal: "win",
      medals: [20, 35, 60],
      say: "Knock Gloop off the stage. Every hero starts somewhere!",
    },
    {
      id: "supper",
      title: "Marsh Supper",
      me: "gloop",
      foe: "thorn",
      stage: 9,
      stocks: [3, 9],
      skill: 3,
      goal: "eat",
      need: 4,
      medals: [25, 45, 80],
      say: "Swallow four of Thorn's shots. Arrows, bombs, anything he throws!",
    },
    {
      id: "ground",
      title: "Hit the Ground",
      me: "thorn",
      foe: "bolt",
      stage: 4,
      stocks: [3, 9],
      skill: 3,
      goal: "meteor",
      need: 3,
      medals: [25, 50, 90],
      say: "Land three meteors: hits that send a foe in the air straight down.",
    },
    {
      id: "rush",
      title: "Closing Time",
      me: "crank",
      foe: "bolt",
      stage: 8,
      stocks: [2, 3],
      skill: 3,
      goal: "win",
      time: 120,
      medals: [65, 90, 120],
      say: "Three stocks, two minutes. Clear the yard before the horn!",
    },
    {
      id: "behind",
      title: "Behind You",
      me: "kira",
      foe: "drakkar",
      stage: 5,
      stocks: [3, 9],
      skill: 4,
      goal: "counter",
      need: 3,
      medals: [20, 40, 75],
      say: "Counter Drakkar three times. Wait for the swing, then hold \u2193 and press B.",
    },
    {
      id: "shield",
      title: "Perfect Timing",
      me: "thorn",
      foe: "crank",
      stage: 2,
      stocks: [3, 9],
      skill: 4,
      goal: "perfect",
      need: 5,
      medals: [30, 60, 100],
      say: "Make five perfect shields. Raise your shield just as the hit lands!",
    },
    {
      id: "chain",
      title: "Don't Let Go",
      me: "vesper",
      foe: "crank",
      stage: 3,
      stocks: [3, 9],
      skill: 4,
      goal: "combo",
      need: 40,
      medals: [30, 60, 110],
      say: "Deal 40% in a single combo. Keep the hits coming!",
    },
    {
      id: "sender",
      title: "Return to Sender",
      me: "drakkar",
      foe: "bolt",
      stage: 0,
      stocks: [3, 9],
      skill: 4,
      goal: "back",
      need: 3,
      medals: [30, 60, 100],
      say: "Send three shots back at Bolt. A perfect shield is all it takes.",
    },
    {
      id: "brink",
      title: "On the Brink",
      me: "nova",
      foe: "kira",
      stage: 7,
      stocks: [1, 2],
      pct: [120, 0],
      skill: 4,
      goal: "win",
      medals: [60, 90, 150],
      say: "You have one stock and 120% damage. Kira has two. Turn it around!",
    },
    {
      id: "storm",
      title: "Weather the Storm",
      me: "vesper",
      foe: "drakkar",
      stage: 6,
      stocks: [1, 9],
      pct: [40, 0],
      skill: 7,
      goal: "last",
      time: 60,
      medals: [70, 120, 999],
      say: "Survive for one minute. You don't have to win. Just don't fall!",
    },
    {
      id: "giant",
      title: "The Bigger They Are",
      me: "bolt",
      foe: "drakkar",
      stage: 3,
      stocks: [2, 3],
      skill: 6,
      goal: "win",
      medals: [80, 120, 200],
      say: "Two stocks against three. Stay quick, and don't get caught!",
    },
    {
      id: "star",
      title: "Battle for the Last Star",
      me: "thorn",
      foe: "vesper",
      stage: 2,
      stocks: [3, 3],
      skill: 9,
      goal: "win",
      medals: [110, 150, 240],
      say: "Three stocks each, against the strongest Vesper there is. Good luck!",
    },
  ],
  E4 = ["gold", "silver", "bronze"],
  Yh = (e, t) => E4[e.medals.findIndex((n) => t <= (e.goal === "last" ? n : n * 60))] || "bronze",
  M2 = (e, t) => e == null || t < e;
function E2(e) {
  let t = M4[e.goal],
    n = { n: 0, t: 0, took: 0, end: "" };
  return (
    (n.step = (o, a = 0) => {
      if (n.end) return n.end;
      o.over || n.t++;
      for (let l of o.events) l.type === "hit" && l.who === 1 && !l.self && (n.took += l.dmg || 0);
      t.count ? (n.n += t.count(o.events)) : e.goal === "combo" && (n.n = Math.floor(a));
      let r = e.need && n.n >= e.need,
        i = e.goal === "last" && o.over && o.stocks[0] > 0,
        s = e.goal === "win" && o.over && o.over.why !== "time" && o.over.winner === 0;
      return (r || i || s ? (n.end = "done") : o.over && (n.end = "lost"), n.end);
    }),
    (n.value = () => (e.goal === "last" ? Math.floor(n.took) : n.t)),
    (n.shown = () =>
      e.need
        ? `${t.say}: ${Math.min(n.n, e.need)}${e.goal === "combo" ? "%" : ""} of ${e.need}${e.goal === "combo" ? "%" : ""}`
        : t.say),
    n
  );
}
var vn = (e) => document.getElementById(e),
  Ga = (e, t, n) => {
    let o = document.createElement(e);
    return (t && (o.className = t), n !== void 0 && (o.textContent = n), o);
  },
  L2 = "skybreak.rift.pf.trials",
  $2 = () => {
    try {
      return JSON.parse(localStorage.getItem(L2)) || {};
    } catch {
      return {};
    }
  },
  _h = (e, t) => (e.goal === "last" ? `${t}% taken` : pn(t)),
  O2 = (e) => Ga("i", `medal ${e || "none"}`);
function I2({ show: e, fight: t, ready: n }) {
  let o = $2(),
    a = Math.max(
      0,
      Pr.findIndex((c) => o[c.id] === void 0),
    ),
    r = null,
    i = null,
    s = () => {
      try {
        localStorage.setItem(L2, JSON.stringify(o));
      } catch {}
    };
  function l() {
    let c = Pr[a],
      h = o[c.id],
      d = i?.id === c.id ? i : null;
    (vn("trialscreen").style.setProperty("--c", Ee[c.me]),
      vn("triallist").replaceChildren(
        ...Pr.map((p, g) => {
          let w = Ga("button", `tile${g === a ? " chosen" : ""}`),
            S = Ga("img"),
            m = Ga("img", "them");
          return (
            w.style.setProperty("--c", Ee[p.me]),
            (S.src = `assets/cast/${p.me}.jpg`),
            (m.src = `assets/cast/${p.foe}.jpg`),
            (S.alt = m.alt = ""),
            w.append(S, m, Ga("b", "", p.title)),
            o[p.id] !== void 0 && w.append(O2(Yh(p, o[p.id]))),
            (w.onclick = () => {
              ((a = g), (i = null), l());
            }),
            w
          );
        }),
      ),
      (vn("trialtitle").textContent = c.title),
      (vn("trialwho").textContent = `${ce[c.me].name} vs. ${ce[c.foe].name}`),
      (vn("trialsay").textContent = c.say),
      (vn("trialresult").textContent = d
        ? d.end === "lost"
          ? "So close! Try again."
          : d.record
            ? `New record! ${_h(c, d.v)}`
            : `Clear! ${_h(c, d.v)}`
        : h !== void 0
          ? `Best: ${_h(c, h)}`
          : ""),
      (vn("trialresult").className = d && d.end !== "lost" ? "won" : ""));
    let f = d && d.end !== "lost" ? d.v : h;
    (vn("trialmedals").replaceChildren(
      ...["gold", "silver", "bronze"].map((p, g) => {
        let w = Ga(
          "div",
          f !== void 0 && ["gold", "silver", "bronze"].indexOf(Yh(c, f)) <= g ? "won" : "",
        );
        return (
          w.append(
            O2(p),
            Ga(
              "span",
              "",
              p === "bronze"
                ? "Clear"
                : c.goal === "last"
                  ? `${c.medals[g]}%`
                  : pn(c.medals[g] * 60),
            ),
          ),
          w
        );
      }),
    ),
      n?.([c.me, c.foe]),
      (vn("trialgo").textContent = d ? "Try Again" : "Start"),
      (vn("trialnext").hidden = !(d && d.end !== "lost" && a < Pr.length - 1)));
  }
  ((vn("trialgo").onclick = () => {
    (e(null), t(Pr[a]));
  }),
    (vn("trialnext").onclick = () => {
      (a++, (i = null), l());
    }),
    (vn("trialback").onclick = () => {
      ((i = null), e("soloscreen"));
    }),
    (vn("trials").onclick = () => {
      ((i = null), u.open());
    }));
  let u = {
    open() {
      ((o = $2()), e("trialscreen"), l());
    },
    begin(c) {
      ((r = E2(c)), (r.trial = c));
    },
    stop() {
      r = null;
    },
    get on() {
      return !!r;
    },
    get end() {
      return r?.end || "";
    },
    step: (c, h) => r.step(c, h),
    shown: () => r.shown(),
    finish() {
      let c = r.trial,
        h = r.value(),
        d = r.end === "done" && M2(o[c.id], h);
      (d && ((o[c.id] = h), s()),
        (i = { id: c.id, end: r.end, v: h, record: d }),
        (r = null),
        u.open());
    },
  };
  return u;
}
var Jt = (e) => document.getElementById(e),
  Wo = (e, t, n) => {
    let o = document.createElement(e);
    return (t && (o.className = t), n !== void 0 && (o.textContent = n), o);
  },
  R2 = "skybreak.rift.pf.squad",
  D2 = () => {
    try {
      return JSON.parse(localStorage.getItem(R2)) || {};
    } catch {
      return {};
    }
  };
function N2({ show: e, fight: t, ready: n, heroes: o = qe }) {
  let { mine: a = [], level: r = 4, best: i = {} } = D2(),
    s = _i(rs, Math.random),
    l = null,
    u = () => {
      try {
        localStorage.setItem(R2, JSON.stringify({ mine: a, level: r, best: i }));
      } catch {}
    };
  a = a.filter((g) => o.includes(g)).slice(0, _o);
  let c = (g, w, S) =>
    Jt(g).replaceChildren(
      ...Array.from({ length: _o }, (m, T) => {
        let x = w[T],
          k = l && T < l.at[S],
          b = l && !l.over && T === l.at[S],
          v = Wo("div", `card${k ? " out" : ""}${b ? " now" : ""}${x ? "" : " empty"}`);
        if (!x) return (v.append(Wo("b", "", String(T + 1))), v);
        v.style.setProperty("--c", Ee[x]);
        let A = Wo("img");
        return (
          (A.src = `assets/cast/${x}.jpg`),
          (A.alt = ""),
          v.append(A, Wo("b", "", ce[x].name)),
          b && l.pct[S] && v.append(Wo("small", "", `${Math.floor(l.pct[S])}%`)),
          v
        );
      }),
    );
  function h() {
    (l ||
      ((a = a.filter((T) => o.includes(T))),
      s.some((T) => !rs.includes(T)) && (s = _i(rs, Math.random))),
      c("squadmine", l ? l.mine : a, 0),
      c("squadtheirs", l ? l.theirs : s, 1),
      (Jt("squadwho").hidden = Jt("squadlevelbox").hidden = !!l),
      (Jt("squadlevel").textContent = r));
    let g = i[r];
    ((Jt("squadbest").textContent = g
      ? `Best on level ${r}: ${g === _o ? "a perfect sweep!" : `${g} left standing`}`
      : ""),
      Jt("squadwho").replaceChildren(
        ...o.map((T) => {
          let x = a.indexOf(T),
            k = Wo("button", `tile${x >= 0 ? " chosen" : ""}`),
            b = Wo("img");
          return (
            k.style.setProperty("--c", Ee[T]),
            (b.src = `assets/cast/${T}.jpg`),
            (b.alt = ""),
            (k.title = ce[T].name),
            k.append(b, Wo("b", "", ce[T].name)),
            x >= 0 && k.append(Wo("i", "nth", String(x + 1))),
            (k.onclick = () => {
              ((a = Wd(a, T)), u(), h());
            }),
            k
          );
        }),
      ));
    let w = l && !l.over ? Vi(l) : null,
      S = l?.log[l.log.length - 1],
      m = _o - a.length;
    ((Jt("squadtitle").textContent = l
      ? l.over
        ? l.tie
          ? "Draw!"
          : l.won
            ? Ji(l) === _o
              ? "Perfect Sweep!"
              : "Your Squad Wins!"
            : "Your Squad Is Out"
        : `${ce[w.me].name} vs. ${ce[w.foe].name}`
      : "Choose Three"),
      (Jt("squadsay").textContent = l
        ? l.over
          ? l.won
            ? `${Ji(l)} of your heroes still ${Ji(l) === 1 ? "stands" : "stand"}.`
            : l.tie
              ? "The last two went out together."
              : "So close! Try another order."
          : S.winner === null
            ? `Both are out! On to ${Be[w.stage].name}.`
            : `${ce[S.winner ? S.foe : S.me].name} stays on with ${Math.floor(l.pct[S.winner])}%. Next up: ${ce[S.winner ? w.me : w.foe].name}, at ${Be[w.stage].name}!`
        : m
          ? `One stock each, and the winner stays on. Pick ${m === _o ? "three heroes, in the order they fight" : `${m} more`}.`
          : `${ce[a[0]].name} goes first. The winner of each battle stays on, damage and all!`),
      n?.(w ? [w.me, w.foe] : [(l?.mine || a)[0], (l?.theirs || s)[0]]),
      (Jt("squadgo").textContent = l ? (l.over ? "Rematch" : "Battle!") : "Start"),
      (Jt("squadgo").disabled = !l && m > 0),
      (Jt("squadquit").hidden = !l),
      (Jt("squadquit").textContent = l?.over ? "New Squads" : "Give Up"),
      Jt("squadscreen").classList.toggle("won", !!l?.won));
  }
  let d = () => {
      ((l = Gd(a, s, r)), e(null), t(Vi(l)));
    },
    f = (g) => {
      let w = Yi.indexOf(r) + g;
      Yi[w] && ((r = Yi[w]), u(), h());
    };
  ((Jt("squadless").onclick = () => f(-1)),
    (Jt("squadmore").onclick = () => f(1)),
    (Jt("squadgo").onclick = () => {
      !l || l.over ? a.length === _o && d() : (e(null), t(Vi(l)));
    }),
    (Jt("squadquit").onclick = () => {
      ((l = null), (s = _i(rs, Math.random)), h());
    }),
    (Jt("squadback").onclick = () => e("soloscreen")));
  let p = {
    open() {
      ((i = D2().best || i), e("squadscreen"), h());
    },
    done(g) {
      l &&
        ((l = Hd(
          l,
          g.over.winner,
          g.f.map((w) => w.pct),
        )),
        l.over && ((i = Ud(i, l)), u()),
        p.open());
    },
  };
  return ((Jt("squad").onclick = () => p.open()), p);
}
var Qs = 4,
  B2 = 2,
  j2 = (e) => ({
    level: e,
    first: 0,
    pick: [null, null],
    log: [],
    score: [0, 0],
    over: !1,
    won: !1,
  }),
  Ha = (e) => e.log.length === Qs,
  o0 = (e, t) => {
    let n = new Set([...(Ha(e) ? [] : e.log.flatMap((o) => [o.me, o.foe])), ...e.pick]);
    return t.filter((o) => !n.has(o));
  },
  ei = (e) => (e.over || (e.pick[0] && e.pick[1]) ? null : e.pick[e.first] ? 1 - e.first : e.first);
function Vh(e, t, n, o) {
  if (ei(e) !== t || !o0(e, o).includes(n)) return e;
  let a = [...e.pick];
  return ((a[t] = n), { ...e, pick: a });
}
var q2 = (e, t, n) => {
    let o = o0(e, t);
    return o[Math.min(o.length - 1, Math.floor(n * o.length))];
  },
  Jh = (e) => ({
    me: e.pick[0],
    foe: e.pick[1],
    stage: Fd(e.pick[e.first]),
    stocks: Ha(e) ? [1, 1] : [B2, B2],
    pct: [0, 0],
    time: 0,
    skill: e.level,
    light: !0,
  });
function P2(e, t) {
  let n = Ha(e),
    o = [...e.log, { me: e.pick[0], foe: e.pick[1], winner: t }],
    a = [e.score[0] + (t === 0), e.score[1] + (t === 1)],
    r = Qs - o.length,
    i = n || Math.abs(a[0] - a[1]) > Math.max(0, r) || (r === 0 && a[0] !== a[1]);
  return {
    ...e,
    log: o,
    score: a,
    pick: [null, null],
    first: t === 0 ? 1 : t === 1 ? 0 : e.first,
    over: i,
    won: i && a[0] > a[1],
    tie: i && a[0] === a[1],
  };
}
var F2 = (e, t) => (t.won ? Math.max(e || 0, t.level) : e || 0);
var zt = (e) => document.getElementById(e),
  ti = (e, t, n) => {
    let o = document.createElement(e);
    return (t && (o.className = t), n !== void 0 && (o.textContent = n), o);
  },
  G2 = "skybreak.rift.pf.light",
  W2 = () => {
    try {
      return JSON.parse(localStorage.getItem(G2)) || {};
    } catch {
      return {};
    }
  };
function H2({ show: e, fight: t, ready: n }) {
  let { level: o = 4, best: a = 0 } = W2(),
    r = null,
    i = 0,
    s = () => {
      try {
        localStorage.setItem(G2, JSON.stringify({ level: o, best: a }));
      } catch {}
    },
    l = (f) => ce[f].name;
  function u() {
    let f = r ? ei(r) : null,
      p = r ? o0(r, qe) : qe,
      g =
        r && !Ha(r)
          ? r.log.flatMap((m) => [
              [m.me, m.winner === 0, 0],
              [m.foe, m.winner === 1, 1],
            ])
          : [];
    ((zt("lightbest").textContent = a ? `Best: level ${a}` : ""),
      (zt("lightlevelbox").hidden = !!r && !r.over),
      (zt("lightlevel").textContent = o),
      zt("lightscreen").classList.toggle("won", !!r?.won),
      (zt("lightscore").hidden = !r),
      r && ((zt("lightme").textContent = r.score[0]), (zt("lightfoe").textContent = r.score[1])),
      zt("lightwho").replaceChildren(
        ...qe.map((m) => {
          let T = ti("button", "tile"),
            x = ti("img"),
            k = g.find((A) => A[0] === m),
            b = r?.pick[0] === m,
            v = r?.pick[1] === m;
          return (
            T.style.setProperty("--c", Ee[m]),
            (x.src = `assets/cast/${m}.jpg`),
            (x.alt = ""),
            (T.title = l(m)),
            T.append(x, ti("b", "", l(m))),
            k &&
              (T.classList.add("spent"),
              T.append(ti("i", "tag", k[1] ? (k[2] ? "Bot won" : "You won") : "Fought"))),
            (b || v) && (T.classList.add("chosen"), T.append(ti("i", "tag on", b ? "You" : "Bot"))),
            (T.disabled = !!k || b || v || !!(r && (r.over || f !== 0 || !p.includes(m))) || !r),
            (T.onclick = () => {
              ((r = Vh(r, 0, m, qe)), c());
            }),
            T
          );
        }),
      ));
    let w = r?.log[r.log.length - 1],
      S = r && !r.over && f === null;
    ((zt("lighttitle").textContent = r
      ? r.over
        ? r.tie
          ? "Draw!"
          : r.won
            ? "Last Light Standing!"
            : "Lights Out"
        : S
          ? `${l(r.pick[0])} vs. ${l(r.pick[1])}`
          : Ha(r)
            ? "Tiebreaker!"
            : `Battle ${r.log.length + 1} of ${Qs}`
      : qe.length > Qs * 2
        ? "Nobody Fights Twice"
        : "Everyone Fights Once"),
      (zt("lightsay").textContent = r
        ? r.over
          ? `${r.score[0]} to ${r.score[1]}. ${r.won ? "You made every hero count!" : r.tie ? "Nobody takes it this time." : "Save a favorite for the end next time."}`
          : S
            ? `At ${Be[Jh(r).stage].name}.`
            : f === 1
              ? "The bot is choosing..."
              : `${w && !r.pick[1] ? (w.winner === null ? "A draw! " : w.winner === 0 ? "" : "You choose first, and fight at home. ") : ""}${Ha(r) ? "Everyone is back. One stock, and it's all over." : r.pick[1] ? `${l(r.pick[1])} is up. Who takes them on?` : "Choose your hero."}`
        : "Four battles, two stocks each. Whoever has fought is out for both of you!"),
      n?.(r && !r.over ? r.pick : [null, null]),
      (zt("lightgo").textContent = r ? (r.over ? "Rematch" : "Battle!") : "Start"),
      (zt("lightgo").disabled = !!r && !r.over && !S),
      (zt("lightquit").hidden = !r || r.over));
  }
  function c() {
    (clearTimeout(i),
      u(),
      r &&
        ei(r) === 1 &&
        (i = setTimeout(() => {
          ((r = Vh(r, 1, q2(r, qe, Math.random()), qe)), u());
        }, 900)));
  }
  let h = (f) => {
    let p = o + f;
    p >= 1 && p <= 9 && ((o = p), s(), u());
  };
  ((zt("lightless").onclick = () => h(-1)),
    (zt("lightmore").onclick = () => h(1)),
    (zt("lightquit").onclick = () => {
      (clearTimeout(i), (r = null), u());
    }),
    (zt("lightback").onclick = () => {
      (clearTimeout(i), e("soloscreen"));
    }),
    (zt("lightgo").onclick = () => {
      !r || r.over ? ((r = j2(o)), c()) : ei(r) === null && (e(null), t(Jh(r)));
    }));
  let d = {
    open() {
      (({ best: a = a } = W2()), e("lightscreen"), c());
    },
    done(f) {
      r && ((r = P2(r, f.over.winner)), r.over && ((a = F2(a, r)), s()), d.open());
    },
  };
  return ((zt("light").onclick = () => d.open()), d);
}
var $4 = 6,
  oi = 4e4,
  ni = 600,
  O4 = (e, t) => (t === 1 / 0 ? "\u221E" : t === -1 / 0 ? "-\u221E" : Object.is(t, -0) ? "-0" : t),
  L4 = (e, t) => (t === "\u221E" ? 1 / 0 : t === "-\u221E" ? -1 / 0 : t === "-0" ? -0 : t),
  a0 = quantize;
function zh(e, t) {
  let n = JSON.stringify(e, O4),
    o = [],
    a = [];
  return {
    set(r, i) {
      (o.push(...r.slice(0, oi)), a.push(...i.slice(0, oi)));
    },
    note(r, i) {
      o.length < oi && (o.push(r), a.push(i));
    },
    done: () => ({ ...t, first: n, a: ys(o), b: ys(a), n: o.length }),
  };
}
function U2(e, { save: t, step: n } = md) {
  let o = JSON.parse(e.first, L4),
    a = $c(e.a, oi),
    r = $c(e.b, oi),
    i = Math.min(a.length, r.length),
    s = [t(o)],
    l = t(o),
    u = 0,
    c = () => (u >= i ? !1 : (n(l, [a[u], r[u]]), u++, u % ni === 0 && (s[u / ni] ||= t(l)), !0));
  return {
    n: i,
    next: c,
    get s() {
      return l;
    },
    get at() {
      return u;
    },
    go(h) {
      let d = Math.max(0, Math.min(i, h | 0)),
        f = Math.floor(d / ni);
      for (; !s[f];) f--;
      for ((d < u || f * ni > u) && ((l = t(s[f])), (u = f * ni)); u < d;) c();
      return ((l.events = []), l);
    },
  };
}
function K2(e, t, n = "skybreak.rift.pf.replays") {
  let o = () => {
    try {
      return JSON.parse(e.getItem(n)) || [];
    } catch {
      return [];
    }
  };
  return {
    list: (a = []) => o().filter((r) => r.build === t || a.includes(r.build)),
    add(a) {
      let r = [{ ...a, build: a.build || t }, ...o()].slice(0, $4);
      for (; r.length;)
        try {
          return (e.setItem(n, JSON.stringify(r)), !0);
        } catch {
          r = r.slice(0, -1);
        }
      return !1;
    },
  };
}
var I4 = 3,
  D4 = [];
function R4(e, t, n, o = D4) {
  let a = e.met || [],
    r = o.find((s) => !a.includes(s) && s !== t && s !== n);
  if (!r) return [{ wins: 0, met: a }, null];
  let i = (e.wins || 0) + 1;
  return i < I4 ? [{ wins: i, met: a }, null] : [{ wins: 0, met: [...a, r] }, r];
}
var xo = (e) => document.getElementById(e),
  Y2 = "skybreak.rift.pf.arrival";
function _2({ show: e, fight: t, ready: n, siren: o, visitor: a = () => null, meet: r = null }) {
  let i = null,
    s = null,
    l = (c, h, d = "Bring It On!", f = !0) => {
      ((xo("rivalsmall").textContent = c),
        (xo("rivaltitle").textContent = h),
        (xo("rivalgo").textContent = d),
        (xo("rivalno").hidden = !f));
    },
    u = () => {
      try {
        return JSON.parse(localStorage.getItem(Y2)) || {};
      } catch {
        return {};
      }
    };
  return (
    (xo("rivalgo").onclick = () => {
      let c = i;
      ((i = null), c.joined ? s?.() : c.ch ? r(c) : t(c));
    }),
    (xo("rivalno").onclick = () => {
      ((i = null), s?.());
    }),
    {
      won(c, h, d) {
        let [f, p] = R4(u(), c, h);
        try {
          localStorage.setItem(Y2, JSON.stringify(f));
        } catch {}
        ((i = p ? { me: c, foe: p, skill: Math.min(9, d + 0.7) } : null),
          p && (xo("rivalart").src = `assets/cast/${p}.jpg`));
      },
      clear() {
        i = null;
      },
      enter(c) {
        let h = i ? null : a();
        return (
          h && (i = { ...h, foe: h.ch }),
          i
            ? (i.joined
                ? l("You can play this hero from now on.", "A new hero joins!", "Continue", !1)
                : i.ch
                  ? l(
                      `${i.online ? "" : "One stock. "}Win, and this hero joins you!`,
                      "A challenger appears!",
                    )
                  : l("One stock. Winner takes the bragging rights.", "A rival appears!"),
              (s = c),
              (xo("rivalart").src = `assets/cast/${i.foe}.jpg`),
              xo("rivalscreen").style.setProperty("--c", Ee[i.foe]),
              (xo("rivalname").textContent = ce[i.foe].name),
              e("rivalscreen"),
              !i.joined && !i.online && n?.([i.me, i.foe]),
              o(),
              !0)
            : !1
        );
      },
    }
  );
}
var Ua = Object.keys(jo),
  V2 = "skybreak.rift.pf.songs",
  s0 = 10,
  J2 = (e, t, n) => (Ua.includes(e?.[t]) ? e[t] : n);
function N4(e, t, n, o = 1) {
  let a = Ua.indexOf(J2(e, t, n)),
    r = Ua[(a + o + Ua.length) % Ua.length],
    i = { ...e };
  return (r === n ? delete i[t] : (i[t] = r), i);
}
var r0 = (e, t) => Math.max(0, Math.min(s0, Math.round(e * s0) + t)) / s0,
  Gn = (e) => document.getElementById(e);
function z2({ audio: e, show: t, stages: n }) {
  let o = () => {
      try {
        let d = JSON.parse(localStorage.getItem(V2));
        return d && typeof d == "object" ? d : {};
      } catch {
        return {};
      }
    },
    a = (d) => J2(o(), d, n[d].world),
    r = (d) => (d === "menu" ? "Title Theme" : jo[d].name),
    i = null,
    s = "menu",
    l = !1,
    u = 0,
    c = (d, f) => {
      ((s = d), e.music(d, f, { cut: !0 }));
    };
  function h() {
    let d = e.volume();
    for (let [f, p] of [
      ["music", d.music],
      ["sfx", d.sfx],
      ["crowd", d.crowd],
      ["voice", d.voice],
    ])
      (Gn(`${f}bar`).style.setProperty("--n", p),
        (Gn(`${f}say`).textContent = p ? Math.round(p * s0) : "Off"));
    (Gn("songlist").children.length ||
      Gn("songlist").replaceChildren(
        ...Ua.map((f) => {
          let p = document.createElement("button");
          return (
            (p.type = "button"),
            (p.textContent = r(f)),
            (p.onclick = () => {
              (c(f, f === "menu" ? "calm" : "fight"), h());
            }),
            p
          );
        }),
      ),
      [...Gn("songlist").children].forEach((f, p) => f.classList.toggle("chosen", Ua[p] === s)));
  }
  for (let [d, f, p, g = 0, w = 0] of [
    ["musicless", -1, 0],
    ["musicmore", 1, 0],
    ["sfxless", 0, -1],
    ["sfxmore", 0, 1],
    ["crowdless", 0, 0, -1],
    ["crowdmore", 0, 0, 1],
    ["voiceless", 0, 0, 0, -1],
    ["voicemore", 0, 0, 0, 1],
  ])
    Gn(d).onclick = () => {
      let S = e.volume();
      (e.volume(r0(S.sfx, p), r0(S.music, f), r0(S.crowd, g), r0(S.voice, w)),
        p && e.event({ type: "hit", dmg: 9, kb: 60, x: 0, y: 0 }),
        g && e.cheer(),
        w && e.say("go", { cut: !0 }),
        h());
    };
  return (
    (Gn("volume").onclick = () => {
      ((s = "menu"), h(), t("soundscreen"));
    }),
    (Gn("soundback").onclick = () => {
      (t("title"), e.music("menu", "calm", { cut: !0 }));
    }),
    (Gn("stagesong").onclick = () => {
      if (i === null) return;
      let d = N4(o(), i, n[i].world);
      try {
        localStorage.setItem(V2, JSON.stringify(d));
      } catch {}
      ((Gn("stagesong").textContent = `\u266A ${r(a(i))}`),
        e.music(a(i), "calm", { cut: !0 }),
        (l = !0));
    }),
    {
      play(d, f) {
        e.music(a(d), f);
      },
      soon(d, f) {
        (clearTimeout(u),
          (u = setTimeout(() => {
            let p = d();
            p !== null && e.music(a(p), f, { cut: !0 });
          }, 350)));
      },
      at(d) {
        ((i = typeof d == "number" ? d : null),
          l && ((l = !1), e.music("menu", "calm", { cut: !0 })),
          (Gn("stagesong").hidden = i === null),
          i !== null && (Gn("stagesong").textContent = `\u266A ${r(a(i))}`));
      },
      draw: h,
    }
  );
}
var l0 = [
    {
      id: "win",
      say: (e) => `Win a match as ${e}, against a bot of level 5 or higher or online.`,
      done: (e, t) => (e.wins[t] || 0) > 0,
    },
    {
      id: "course",
      say: (e) => `Earn a silver medal on ${e}'s Crystal Break course.`,
      done: (e, t) => e.course[t] > 0 && e.course[t] <= hs[t][1],
    },
    {
      id: "run",
      say: (e) => `Finish Shard Run as ${e}.`,
      done: (e, t) => (e.run[t]?.runs || 0) > 0,
    },
    {
      id: "heat",
      say: (e) => `Finish Shard Run as ${e} with the heat at 7 or higher.`,
      done: (e, t) => (e.run[t]?.heat || 0) >= 7 && (e.run[t]?.runs || 0) > 0,
    },
  ],
  i0 = (e, t) => {
    try {
      return JSON.parse(e.getItem(t)) || {};
    } catch {
      return {};
    }
  },
  Xh = (e) => ({
    wins: i0(e, "skybreak.rift.pf.wins"),
    course: i0(e, "skybreak.rift.pf.course"),
    run: i0(e, "skybreak.rift.pf.run").best || {},
  }),
  Zh = (e) =>
    qe.filter((t) => cs(t) && jr(t)).map((t) => ({ ch: t, feats: l0.map((n) => !!n.done(e, t)) }));
function Qh(e, t) {
  let n = i0(e, "skybreak.rift.pf.wins");
  n[t] = (n[t] || 0) + 1;
  try {
    e.setItem("skybreak.rift.pf.wins", JSON.stringify(n));
  } catch {}
}
var ai = (e) => document.getElementById(e),
  ri = (e, t, n) => {
    let o = document.createElement(e);
    return (t && (o.className = t), n !== void 0 && (o.textContent = n), o);
  },
  B4 = "Every part of a portrait is a challenge. Uncover them all!";
function X2({ show: e }) {
  let t = null,
    n = (a) => {
      ai("hallsay").textContent = a;
    };
  function o() {
    let a = Zh(Xh(localStorage)),
      r = a.flatMap((i) => i.feats).filter(Boolean).length;
    ((ai("hallcount").textContent = `${r} of ${a.length * l0.length}`),
      n(B4),
      ai("hallwall").replaceChildren(
        ...a.map(({ ch: i, feats: s }) => {
          let l = ri("div", `bust${s.every(Boolean) ? " whole" : ""}`),
            u = ri("div", "frame");
          return (
            l.style.setProperty("--c", Ee[i]),
            (u.style.backgroundImage = `url(assets/cast/${i}.jpg)`),
            s.forEach((c, h) => {
              let d = ri("button", c ? "on" : ""),
                f = `${c ? "Done! " : ""}${l0[h].say(ce[i].name)}`;
              (d.setAttribute("aria-label", f),
                c || d.append(ri("span", "", "?")),
                c && t && !t.has(`${i}${h}`) && d.classList.add("new"),
                (d.onpointerenter = d.onfocus = d.onclick = () => n(f)),
                (d.onpad = () => n(f)),
                u.append(d));
            }),
            l.append(u, ri("b", "", ce[i].name)),
            l
          );
        }),
      ),
      (t = new Set(
        a.flatMap((i) => i.feats.map((s, l) => (s ? `${i.ch}${l}` : null)).filter(Boolean)),
      )));
  }
  ((ai("hall").onclick = () => {
    (e("hallscreen"), o());
  }),
    (ai("hallback").onclick = () => e("soloscreen")),
    (t = new Set(
      Zh(Xh(localStorage)).flatMap((a) =>
        a.feats.map((r, i) => (r ? `${a.ch}${i}` : null)).filter(Boolean),
      ),
    )));
}
const eu = async () => ({ [Oa]: true });
const Q2 = async (build) => (build === Oa ? { save: cn, step: rt } : null);
var Ka = (e, t, n) => Math.max(t, Math.min(n, e)),
  Hn = { yaw: 1, up: 0.95, down: -0.12, near: 45, far: 330, off: 110 },
  j4 = (e, t, n) => ({
    ...e,
    yaw: Ka(e.yaw - t * 0.005, -Hn.yaw, Hn.yaw),
    pitch: Ka(e.pitch + n * 0.004, Hn.down, Hn.up),
  }),
  ey = (e, t) => ({ ...e, d: Ka(e.d * t, Hn.near, Hn.far) }),
  ty = (e, t, n, o) => {
    let a = (e.d * 0.5) / o;
    return { ...e, ox: Ka(e.ox - t * a, -Hn.off, Hn.off), oy: Ka(e.oy + n * a, -Hn.off, Hn.off) };
  };
function q4(e, t, n) {
  let o = t.filter((r) => !r.out),
    a = o.length
      ? {
          x: o.reduce((r, i) => r + i.x, 0) / o.length,
          y: o.reduce((r, i) => r + i.y, 0) / o.length + 9,
        }
      : n;
  return { at: a, x: a.x + e.ox, y: a.y + e.oy, d: e.d, yaw: e.yaw, pitch: e.pitch };
}
function ny({ on: e, view: t, said: n }) {
  let o = null,
    a = { x: 0, y: 12 },
    r = new Map(),
    i = () => (
      (o ||= { yaw: 0, pitch: 0.12, d: Ka(t().looking().d, Hn.near, Hn.far), ox: 0, oy: 0 }),
      n(!0)
    ),
    s = (c) => e() && !c.target.closest?.("button,input,#replaybar,#mute"),
    l = () => {
      let [c, h] = [...r.values()];
      return {
        x: (c.x + h.x) / 2,
        y: (c.y + h.y) / 2,
        r: Math.max(20, Math.hypot(c.x - h.x, c.y - h.y)),
      };
    };
  (addEventListener("pointerdown", (c) => {
    s(c) && r.set(c.pointerId, { x: c.clientX, y: c.clientY });
  }),
    addEventListener("pointermove", (c) => {
      let h = r.get(c.pointerId);
      if (!h) return;
      if (!e()) return r.clear();
      let d = c.clientX - h.x,
        f = c.clientY - h.y;
      if (!(!o && Math.hypot(d, f) < 6)) {
        if ((i(), r.size > 1)) {
          let p = l();
          ((h.x = c.clientX), (h.y = c.clientY));
          let g = l();
          o = ty(ey(o, p.r / g.r), g.x - p.x, g.y - p.y, innerHeight);
          return;
        }
        ((h.x = c.clientX),
          (h.y = c.clientY),
          (o = c.buttons & 2 || c.shiftKey ? ty(o, d, f, innerHeight) : j4(o, d, f)));
      }
    }));
  for (let c of ["pointerup", "pointercancel"]) addEventListener(c, (h) => r.delete(h.pointerId));
  (addEventListener("contextmenu", (c) => {
    s(c) && c.preventDefault();
  }),
    addEventListener(
      "wheel",
      (c) => {
        s(c) && (i(), (o = ey(o, Math.exp(Ka(c.deltaY, -120, 120) * 0.0016))));
      },
      { passive: !0 },
    ));
  let u = () => {
    (o && t().camera?.(null), (o = null), r.clear(), n(!1));
  };
  return {
    off: u,
    toggle() {
      o ? u() : i();
    },
    frame(c) {
      if (!o) return;
      let h = q4(o, c.f, a);
      ((a = h.at), t().camera({ x: h.x, y: h.y, d: h.d, yaw: h.yaw, pitch: h.pitch, hand: !0 }));
    },
  };
}
var _e = (e) => document.getElementById(e),
  si = (e, t, n) => {
    let o = document.createElement(e);
    return (t && (o.className = t), n !== void 0 && (o.textContent = n), o);
  },
  tu = (e) => `${Math.floor(e / 3600)}:${String(Math.floor(e / 60) % 60).padStart(2, "0")}`,
  oy = [1, 2, 4, 0.5, 0.25],
  P4 = ["1x", "2x", "4x", "1/2x", "1/4x"],
  F4 = (e) => {
    let t = Math.max(0, Math.round((Date.now() - e) / 6e4));
    return t < 1
      ? "Just now"
      : t < 60
        ? `${t} min ago`
        : t < 1440
          ? `${Math.round(t / 60)} h ago`
          : `${Math.round(t / 1440)} d ago`;
  };
function ay({ show: e, before: t = () => {}, watch: n, leave: o, take: a, boxes: r, view: i }) {
  let s = K2(localStorage, Oa),
    l = null,
    u = null,
    c = null,
    h = 0,
    d = !1,
    f = !1,
    p = 0,
    g = "replayscreen",
    w = () => {
      ((_e("reppause").textContent = f ? "Play" : "Pause"),
        (_e("repspeed").textContent = `Speed: ${P4[h]}`),
        c &&
          ((_e("repat").textContent = `${tu(c.at)} / ${tu(c.n)}`),
          (document.activeElement !== _e("repline") || !S) && (_e("repline").value = c.at)));
    },
    S = !1,
    m = !1,
    T = (M) => {
      (c.go(M), i()?.settle?.(c.s));
    },
    x = ny({
      on: () => !!c,
      view: i,
      said: (M) => {
        _e("repcam").textContent = `Camera: ${M ? "Free" : "Auto"}`;
      },
    });
  _e("repcam").onclick = () => x.toggle();
  async function k(M, E, D = 0) {
    await t();
    let R = await Q2(M.build),
      I;
    try {
      ((I = R && U2(M, R)), I && D && I.go(D));
    } catch {
      I = null;
    }
    return I
      ? ((_e("reptake").hidden = M.build !== Oa),
        (_e("repshare").textContent = "Share"),
        (u = M),
        (c = I),
        (g = E),
        (f = !1),
        (p = 0),
        (_e("repline").max = I.n),
        e("replaybar"),
        w(),
        x.off(),
        n(I.s, M),
        !0)
      : !1;
  }
  async function b() {
    let M = u,
      E = c.at < c.n ? Math.floor(c.at / 60) : 0,
      D = (I) => {
        u === M && (_e("repshare").textContent = I);
      };
    if (!M.id) {
      D("Sending...");
      try {
        let { who: I, stage: q, first: H, a: ie, b: te, n: V, won: re, wear: ne } = M,
          Q = await fetch(Oo("api/replay"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              age: Kt.get(),
              who: I,
              stage: q,
              build: M.build || Oa,
              first: H,
              a: ie,
              b: te,
              n: V,
              won: re,
              wear: ne,
            }),
          });
        if (!Q.ok) throw new Error(Q.status);
        M.id = (await Q.json()).id;
      } catch {
        return D("Try Again");
      }
    }
    let R = `${of()}/?replay=${M.id}${E ? `&at=${E}` : ""}`;
    if (matchMedia("(pointer: coarse)").matches && navigator.share)
      try {
        return (await navigator.share({ url: R }), D("Share"));
      } catch (I) {
        if (I.name === "AbortError") return D("Share");
      }
    try {
      (await navigator.clipboard.writeText(R), D("Link Copied!"));
    } catch {
      (prompt("Copy this link:", R), D("Share"));
    }
  }
  async function v() {
    let M = (I) => {
        ((_e("repphoto").textContent = I),
          setTimeout(() => {
            _e("repphoto").textContent = "Photo";
          }, 1500));
      },
      E = await i()?.photo?.(c.s, { boxes: d, mark: af() });
    if (!E) return M("Try Again");
    let D = new File([E], `worldfall-${u.who.join("-")}-${c.at}.jpg`, { type: "image/jpeg" });
    if (matchMedia("(pointer: coarse)").matches && false)
      try {
        await navigator.share({ files: [D] });
        return;
      } catch (I) {
        if (I.name === "AbortError") return;
      }
    let R = si("a");
    ((R.href = URL.createObjectURL(E)),
      (R.download = D.name),
      R.click(),
      setTimeout(() => URL.revokeObjectURL(R.href), 5e3),
      M("Saved!"));
  }
  async function A() {
    let M = s.list(Object.keys(await eu())).filter((E) => E.who.every((D) => ce[D]));
    ((_e("replaynone").hidden = !!M.length),
      (_e("replaygone").hidden = !0),
      _e("replaylist").replaceChildren(
        ...M.map((E) => {
          let D = si("button", "tile"),
            [R, I] = E.who.map((q) => {
              let H = si("img");
              return ((H.src = `assets/cast/${q}.jpg`), (H.alt = ""), H);
            });
          return (
            D.style.setProperty("--c", Ee[E.who[E.won ?? 0]]),
            D.append(
              R,
              I,
              si("b", "", E.names.join(" vs. ")),
              si("small", "", `${Be[E.stage].name}. ${tu(E.n)}. ${F4(E.when)}`),
            ),
            (D.onclick = () => k(E, "replayscreen")),
            D
          );
        }),
      ));
  }
  let j = () => {
    (x.off(), (c = null), (u = null), o(), e(g), g === "replayscreen" && A());
  };
  return (
    (_e("replays").onclick = () => {
      (e("replayscreen"), A());
    }),
    (_e("replayback").onclick = () => e("soloscreen")),
    (_e("rewatch").onclick = () => l && k(l, "results")),
    (_e("reppause").onclick = () => {
      ((f = !f), !f && c.at >= c.n && T(0), w());
    }),
    (_e("repstep").onclick = () => {
      ((f = !0), p++, w());
    }),
    (_e("repspeed").onclick = () => {
      ((h = (h + 1) % oy.length), w());
    }),
    (_e("repless").onclick = () => {
      (T(c.at - 300), w());
    }),
    (_e("repmore").onclick = () => {
      (T(c.at + 300), w());
    }),
    (_e("repboxes").onclick = () => {
      ((d = r()), (_e("repboxes").textContent = `Hitboxes: ${d ? "On" : "Off"}`));
    }),
    (_e("repquit").onclick = j),
    (_e("repshare").onclick = () => {
      ((f = !0), w(), b());
    }),
    (_e("repphoto").onclick = () => {
      ((f = !0), w(), v());
    }),
    (_e("repline").oninput = () => {
      ((S = !0), (f = !0), T(+_e("repline").value), w());
    }),
    (_e("repline").onchange = () => {
      S = !1;
    }),
    (_e("reptake").onclick = () => {
      let M = c.s,
        E = u;
      (x.off(), (c = u = null), a(M, E));
    }),
    {
      keep(M) {
        ((l = M ? { ...M, build: M.build || Oa, when: Date.now() } : null),
          (_e("rewatch").hidden = !l),
          l && s.add(l));
      },
      forget() {
        ((l = null), (_e("rewatch").hidden = !0));
      },
      async linked(M, E) {
        let D = !1;
        try {
          let R = await fetch(Oo(`api/replay?id=${encodeURIComponent(M)}`));
          if (R.ok) {
            let I = await R.json();
            D = await k(
              { ...I, id: M, names: I.who.map((q) => q[0].toUpperCase() + q.slice(1)) },
              "title",
              Math.max(0, (+E || 0) * 60),
            );
          }
        } catch {
          D = !1;
        }
        return (D || (e("replayscreen"), await A(), (_e("replaygone").hidden = !1)), D);
      },
      get speed() {
        return f ? 0 : oy[h];
      },
      get names() {
        return u?.names;
      },
      tick() {
        return c
          ? ((f && !p) || (p && p--, c.next() || (f = !0), (c.at % 6 === 0 || f) && w()), c.s)
          : null;
      },
      frame(M) {
        (x.frame(M), f && (m || i()?.awaits?.()) && ((m = i().awaits()), i().settle(M)));
      },
      get waiting() {
        return f && !p;
      },
      state: () => c?.s,
      key(M) {
        let E = {
          Space: "reppause",
          ArrowLeft: "repless",
          ArrowRight: "repmore",
          Period: "repstep",
          KeyH: "repboxes",
          KeyC: "repcam",
          KeyP: "repphoto",
          Escape: "repquit",
        }[M];
        return E ? (_e(E).click(), !0) : !1;
      },
    }
  );
}
var ry = { x: 0, y: 0, cx: 0, cy: 0, b: 0 },
  nu = [1, 0.667, 0.5, 0.25],
  sy = ["1x", "2/3x", "1/2x", "1/4x"],
  W4 = [0, 50, 100],
  iy = ["#ff5a5a", "#5dff8a", "#5db4ff"];
function ly(e, t, n = W4) {
  return n.map((o) => {
    let a = cn(e);
    a.f[1].pct = o;
    let r = [],
      i = !1,
      s = !1;
    for (let l = 0; l < 200; l++) {
      (rt(a, l === 0 ? t : [ry, ry]),
        a.events.some((c) => c.type === "hit" && c.who === 0) && (s = !0));
      let u = a.f[1];
      if (a.events.some((c) => c.type === "ko" && c.who === 1)) {
        i = !0;
        break;
      }
      if (
        ((l % 2 === 0 || !r.length) && r.push([u.x, u.y + 7]),
        l > 8 && u.st !== "hurt" && !u.launch && !u.stun)
      )
        break;
    }
    return { pct: o, points: r, ko: i, hit: s };
  });
}
function cy() {
  let e = 0,
    t = 0,
    n = 0,
    o = 0;
  return {
    step(a) {
      let r = a.f[1],
        i =
          r.stun > 0 || !!r.launch || ["hurt", "held", "reset", "down", "downwait"].includes(r.st),
        s = a.events.filter((u) => u.type === "hit" && u.who === 0 && !u.self),
        l = null;
      if (
        (a.events.some((u) => u.type === "ko" && u.who === 1) && ((e = t = 0), (n = 99)), s.length)
      ) {
        let u = e && n > 1 ? n : 0;
        (n > 1 && (e = t = 0), (e += s.length));
        for (let c of s) t += c.dmg || 0;
        ((o = Math.max(o, e)), (l = { n: e, dmg: t, best: o, gap: u < 20 ? u : 0 }), (n = 0));
      } else i ? (n = 0) : n++;
      return l;
    },
    clear() {
      ((e = t = 0), (n = 99));
    },
  };
}
var $y = (() => {
    try {
      return op(localStorage);
    } catch {
      return !1;
    }
  })(),
  G4 = Xf(location.search);
/[?&]from(=|&|$)/.test(location.search) &&
  history.replaceState(history.state, "", location.pathname + Zf(location.search) + location.hash);
var Ae = qg({ patient: !0 });
for (let e of ["pointerdown", "pointerup", "touchend", "click", "keydown"])
  addEventListener(e, () => Ae.unlock(), !0);
var hy = ".chosen, .on, .tabs [aria-pressed=true], #welcome [aria-pressed=true]";
addEventListener(
  "click",
  (e) => {
    let t = e.target.closest("#shell button");
    if (!(!t || e.target.closest(".cbar"))) {
      if (!t.dataset.move && t.matches(hy)) {
        let n = t.parentElement,
          o = [...n.children].indexOf(t),
          a = n.id;
        setTimeout(() => {
          let r = t.isConnected ? t : ((a && document.getElementById(a)) || n).children[o];
          r && !r.matches(hy) && Ae.event({ type: "menuconfirm" });
        });
        return;
      }
      Ae.event({
        type:
          e.target.id === "back" || e.target.id === "onlineback" || e.target.id === "totitle"
            ? "menuback"
            : e.target.classList.contains("tile")
              ? "menutick"
              : "menuconfirm",
      });
    }
  },
  !0,
);
var J = (e) => document.getElementById(e);
Ae.unlock(!1);
var Un = bp(),
  la = m1({
    playing: () =>
      oe === "match" || oe === "practice" || (oe === "online" && J("pausemenu").hidden),
    start: () => dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", cancelable: !0 })),
  });
{
  let e = () => {
    J("sticks").textContent = `Thumb Sticks: ${la.fixed ? "Fixed" : "Floating"}`;
  };
  ((J("sticks").onclick = () => {
    (la.fix(!la.fixed), e());
  }),
    e());
}
let we;
async function k0() {
  we ??= (await import("./renderer.js")).makeView(J("view"));
  on = 0;
}
var on = 0,
  uy = !1,
  H4 = 0,
  Ya = 0,
  dy = 0;
Ds(null);
var ke = null,
  U4 = 0,
  Oy = [];
var yu = !1;
function ou() {
  if (yu) {
    let a = Zt(["dummy", "dummy"], ke?.s.map ?? 2, null);
    a.film = !0;
    for (let r of a.f) r.out = 1e9;
    ke = { s: a, empty: !0, t: 0 };
    return;
  }
  let e = globalThis.__backdrop,
    t = e ? 0 : U4++ + Math.floor(Date.now() / 6e4),
    { who: n, wear: o } = Pg(t, we?.have ? we.have().filter((a) => qe.includes(a)) : qe, Oy);
  ke = {
    s: Object.assign(Zt(n, e || 2 + ((t * 5) % 8), { stocks: 4, time: 0 }), { wear: o }),
    bots: mn ? [mn(8, t), mn(8, t + 50)] : null,
    t: 0,
    held: 0,
  };
}
function K4(e) {
  let t = e.over?.winner;
  if ((e.teams && e.over?.team != null && (t = vo.order(e)[0]), t == null)) {
    ke = null;
    return;
  }
  let n = Zt([e.f[t].ch, "dummy"], e.map, null);
  ((n.film = !0),
    e.teams && (n.teams = [e.teams[t], 1 - e.teams[t]]),
    (n.wear = [is(e, t), !1]),
    (n.f[1].out = 1e9),
    (n.f[0].x = 0),
    (n.f[0].face = 1),
    (ke = {
      s: n,
      win: !0,
      t: 0,
      pose: Math.random() < 0.5 || n.f[0].ch === "gloop" ? "victory" : "win2",
    }),
    Ae.music(Be[e.map].world, "calm"),
    we.camera?.({ x: 1, y: 13, d: 30, yaw: 0.95, pitch: -0.06, snap: !0 }));
}
var Wr = null,
  x0 = (e) => {
    (we?.first?.(Ie), (Wr = e));
  };
function Y4() {
  if (Wr === null || oe === "pause") return;
  if (!["match", "online", "replay"].includes(oe)) {
    Wr = null;
    return;
  }
  if (we?.fetched?.() === !1) return;
  let e = Wr;
  ((Wr = null), we?.rest?.(4e3), ha.play(e, Ho ? "last" : "fight"));
}
var au = () => {
    ((Ho = !0), Wr === null && ha.play(Ot, "last"));
  },
  ru = null;
function lu(e) {
  let t = (o) => J("stagescreen").classList.toggle("coming", o);
  if (((ru = e), e === null)) {
    (t(!1), ke?.place && ((ke = null), we.camera?.(null)));
    return;
  }
  let n = () => {
    if (ru !== e) return;
    t(!1);
    let o = Zt(["dummy", "dummy"], e, null);
    o.film = !0;
    for (let a of o.f) a.out = 1e9;
    ((ke = { s: o, place: Be[e], t: 0 }), Ly(!0));
  };
  !we?.scenery || we.onStage(e)
    ? n()
    : (t(!0),
      we
        .scenery(e, () => ru === e)
        .catch((o) => console.error("stage", o))
        .then(n));
}
function wu(e, t) {
  if (!e) {
    ((ke = null), we?.camera?.(null));
    return;
  }
  if (_r.first(() => wu(e, t))) return;
  let n = ke?.reel,
    { l: o, r: a, t: r } = e.box,
    i = innerWidth,
    s = innerHeight,
    l = (w) => document.querySelector(w).getBoundingClientRect(),
    u = i < s ? 0 : l("#guide .list").right,
    c = l("#guide .bar").bottom,
    h = Math.min(s, l("#guide .move").top);
  ke = { s: e.s, reel: e, ...t, t: 0 };
  let d = {
      w: ((i - u) / i) * 0.94,
      h: Math.max(0.2, (h - (i < s ? c : c * 0.35)) / s),
      x: (u + i) / 2 / i,
      y: (h + (i < s ? c : c * 0.35)) / 2 / s,
    },
    f = Math.max((a - o) / d.w / (i / s), (r + 9) / d.h, 62) / 0.4987,
    p = f * 0.4987,
    g = (p * i) / s;
  we.camera?.({
    x: (o + a) / 2 - (d.x - 0.5) * g,
    y: (r - 7) / 2 + (d.y - 0.5) * p,
    d: f,
    yaw: 0,
    pitch: 0.03,
    snap: !n,
  });
}
function Ly(e = !1) {
  let t = ke.place,
    n = ke.t / 60,
    o = Math.max(0, ...t.plats.map((r) => r.y)),
    a = Math.max(1, (1.35 * innerHeight) / innerWidth);
  we.camera?.({
    x: Math.sin(n * 0.21) * 12,
    y: o * 0.3 - 1 - (a - 1) * 24 + Math.sin(n * 0.17) * 3,
    d: (150 + t.half * 1.15) * a + Math.cos(n * 0.13) * 14,
    yaw: Math.sin(n * 0.19 + 0.5) * 0.34,
    pitch: 0.07 + Math.sin(n * 0.11) * 0.05,
    snap: e,
  });
}
function _4() {
  let e = { x: 0, y: 0, cx: 0, cy: 0, b: 0 };
  if (
    (ke && !ke.place && !ke.reel && !!ke.empty !== yu && ou(),
    (!ke || (!ke.win && !ke.place && !ke.reel && (ke.s.over || ke.t > 2700))) && ou(),
    ke.t++,
    ke.empty)
  ) {
    we.effects(ke.s);
    return;
  }
  if (ke.place) {
    (Ly(), rt(ke.s, [e, e]), we.effects(ke.s));
    return;
  }
  if (ke.reel) {
    if (ke.slow && ke.t % 4) return;
    (ke.reel.frame() && we.effects(ke.reel.s), (ke.s = ke.reel.s), we.effects(ke.s));
    return;
  }
  if (ke.win) {
    let n = ke.s.f[0],
      o = Mo[n.ch],
      a = ke.t;
    (rt(ke.s, [a < o.at ? { ...e, ...Cd(n.ch, a) } : e, e]),
      a === 6 && Ae.event({ type: "victory", tune: o.tune }));
    let r = innerWidth < innerHeight ? 0 : 17,
      [i, s] =
        n.ch === "thorn" && ke.pose === "victory"
          ? [1, 10]
          : n.ch === "drakkar" && ke.pose === "win2"
            ? [5, 18]
            : [0, 0],
      l = 13 + i,
      u = 74 + s;
    (a === 14
      ? we.camera?.({ x: r, y: l, d: u, yaw: 0.3, pitch: 0.03 })
      : a > 150 &&
        we.camera?.({ x: r, y: l, d: u, yaw: 0.3 - 0.22 * Math.sin((a - 150) / 200), pitch: 0.03 }),
      we.effects(
        a < o.at || n.air ? ke.s : { ...ke.s, f: [{ ...n, st: ke.pose, t: a - o.at }, ke.s.f[1]] },
      ));
    return;
  }
  if (we.waiting?.()) {
    (++ke.held > 45 &&
      Fg(
        ke.s.f.map((n) => n.ch),
        we.have?.(),
      ) &&
      ou(),
      (ke.t = 0),
      we.effects(ke.s));
    return;
  }
  let t = ke.bots ? [ke.bots[0](ke.s, 0), ke.bots[1](ke.s, 1)] : [e, e];
  (rt(ke.s, t), we.effects(_r.due() ? { ...ke.s, events: [] } : ke.s));
}
var Ct = new URLSearchParams(location.search),
  c0 = qe,
  h0 = ["dummy", ...qe],
  Ie = [
    c0.includes(Ct.get("me")) ? Ct.get("me") : "thorn",
    h0.includes(Ct.get("foe")) ? Ct.get("foe") : "dummy",
  ],
  Ot =
    Ct.get("stage") === "flat"
      ? 0
      : /^\d+$/.test(Ct.get("stage") || "") && Be[+Ct.get("stage")]
        ? +Ct.get("stage")
        : 1,
  U = Object.assign(Zt(Ie, Ot), ws()),
  f0 = 0,
  Yr = 0,
  Hr = 0,
  Kn = !1,
  Ao = !1;
var pi = [0, 50, 100, 150],
  ht = null,
  fy = new Set(),
  So = null,
  cu = !1,
  bu = 0,
  vo = Vs(),
  Ja = 0,
  ii = "",
  _n = "match",
  oe = "title",
  Qe = 0,
  za = 0,
  io = 0,
  Gr = null,
  Ft = ["", ""],
  Ho = !1,
  u0 = 0,
  ca = 0,
  Yn = null,
  Za = !1,
  ro = null,
  ha = z2({ audio: Ae, stages: Be, show: (e) => z.show(e) });
function py(e) {
  if (!["bot", "house", "person"].includes(Rn) || !U.over || (We && (e = We.findIndex(Qa)), e < 0))
    return "";
  let { winner: t, team: n } = U.over;
  return U.teams && n != null
    ? U.teams[e] === n
      ? "won"
      : "lost"
    : t == null
      ? ""
      : t === e
        ? "won"
        : "lost";
}
var Rn = "bot",
  fa = !1,
  Lt = ap({
    storage: () => localStorage,
    first: $y,
    from: G4,
    child: () => Kt.get() === "under",
    open: () => Kt.get() === null,
    admin: () => fp(null),
    phone: matchMedia("(pointer: coarse)").matches,
    app: matchMedia("(display-mode: standalone)").matches || navigator.standalone === !0,
    send: (e, t) => {
      fa &&
        fetch(Oo("api/count"), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ words: e, ...(t ? { own: t } : {}) }),
          keepalive: !0,
        }).catch(() => {});
    },
  }),
  hu = () => (oe === "pause" ? _n : oe);
xd(
  () =>
    `${hu()}${ke && oe === "title" ? ` ${ke.s.f.map((e) => e.ch).join(" ")}` : ["match", "online", "practice", "replay"].includes(hu()) ? ` ${U.f.map((e) => e.ch).join(" ")}` : ""}`,
);
if (fa) {
  (Lt.opened(),
    Gi.died &&
      kd(Gi.died.id).then((t) => {
        t ||
          (Lt.crashed(),
          fetch(Oo("api/feedback"), {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ fault: Gi.note() }),
            keepalive: !0,
          }).catch(() => {}));
      }),
    setInterval(
      () =>
        Lt.tick(
          !document.hidden && !Ao && ["match", "online", "practice"].includes(oe),
          !document.hidden,
        ),
      5e3,
    ));
  let e = () => Lt.left(J("shell").dataset.on);
  (addEventListener("pagehide", e),
    matchMedia("(pointer: coarse)").matches &&
      addEventListener("visibilitychange", () => {
        document.hidden && e();
      }),
    addEventListener("visibilitychange", () => {
      document.hidden || Lt.opened();
    }));
}
var v0 = null,
  We = null,
  d0 = 0,
  z = J1({
    map: () => Bt.map(),
    say(e) {
      return Ae.say(e, { cut: !0 });
    },
    sound(e) {
      Ae.event(e);
    },
    practice() {
      _r.first(() => this.practice()) ||
        ((We = null),
        (Ie.length = 2),
        Lt.started("practice", !0, "practice"),
        (oe = "practice"),
        xa(z.pick.alt, z.pick.foeAlt),
        ha.play(Ot, "calm"),
        (document.querySelector("header").hidden = !1),
        (J("hud").hidden = !1),
        (J("match").hidden = !0),
        (J("box").hidden = !y0().includes("box")),
        xi(),
        g0(),
        (J("banner").textContent = ""),
        (on = 0));
    },
    match(e) {
      if (_r.first(() => this.match(e))) return;
      if (
        (lu(null),
        (We = e.crowd || null),
        (Ie.length = 2),
        (d0 = 0),
        (oe = "match"),
        (document.querySelector("header").hidden = !0),
        (J("hud").hidden = !0),
        (J("box").hidden = !0),
        We)
      ) {
        X4(e);
        return;
      }
      let t = mh.find((o) => o.id === e.foe) || mh[0];
      ((Rn = e.lesson
        ? "practice"
        : t.human
          ? "friend"
          : e.run || e.course || e.far || e.swarm || e.trial
            ? "solo"
            : "bot"),
        Lt.started(
          Rn,
          !0,
          e.lesson
            ? "practice"
            : e.way ||
                (e.course
                  ? "crystal"
                  : e.far
                    ? "launch"
                    : e.swarm
                      ? "night"
                      : e.trial
                        ? "trial"
                        : e.run
                          ? ""
                          : "duel"),
          e.lesson ? [] : t.human ? [e.me, e.foeFighter] : [e.me],
        ));
      let n = t.id === "dummy" ? "dummy" : e.foeFighter;
      ((Ie[0] = e.me),
        (Ie[1] = n),
        (Ot = e.stage),
        xa(e.alt, e.foeAlt),
        (U = Zt(
          Ie,
          Ot,
          e.lesson || e.course || e.far || e.swarm
            ? null
            : {
                stocks: e.stocks,
                time: e.time * 3600,
                ...(e.run || e.trial ? {} : { ...Dc(), ...Nc() }),
              },
        )),
        Object.assign(U, ws()),
        (ht = e.run || null),
        ht &&
          ((U.stocks = [...ht.stocks]),
          (U.rules.time = U.clock = ht.time),
          U.f.forEach((o, a) => {
            o.pct = ht.pct[a];
          })),
        (Gr = t.human
          ? (o) => Na(Na(1) ? 1 : 0)?.input || { x: 0, y: 0, cx: 0, cy: 0, b: 0 }
          : ht
            ? mn({ skill: ht.skill, seed: 1 + ((performance.now() | 0) % 9999) })
            : t.level && mn
              ? mn(t.level)
              : null),
        e.course && ((U.f[1].out = 1e9), Xt.begin(e.me)),
        bt.stop(),
        e.far && ((U.film = !0), (U.wear = [is({ f: U.f }, 0), !1]), bt.begin(e.me)),
        Tt.stop(),
        e.swarm && ((U.f[1].out = 1e9), Tt.begin(e.me)),
        Sn.stop(),
        e.trial && Sn.begin(e.trial),
        (J("retry").hidden = !(e.course || e.trial || e.far || e.swarm)),
        (Ft = [
          ce[e.me].name,
          t.human
            ? `${ce[n].name} (player two)`
            : ht
              ? ce[n].name
              : t.level
                ? `${ce[n].name} (bot ${t.level})`
                : "Dummy",
        ]),
        (io = 0),
        (vo = Vs()),
        (Ja = 0),
        (Ho = !1),
        (Yn = null),
        (Za = !e.lesson && !e.course && !e.far && !e.swarm),
        lo.forget(),
        mi.clear(),
        (ca = ht ? ht.skill : t.level || 0),
        Dy(Za ? ca : 0),
        Iy(e.blitz || !Za || e.trial || ht?.squad || ht?.light ? null : [e.me, n]),
        U.quirk && (U.quirk = { ...U.quirk, at: U.quirk.at + Qe }),
        z.line(null),
        yi(),
        e.blitz && ((U.blitz = true), U.f.forEach((hero) => (hero.pct = 80)), (Za = false)),
        z.hud(U, Ft, ""),
        (on = 0),
        ki(),
        x0(Ot));
    },
    expect(e, t, n) {
      ((yu = ka && e.length > 0), we?.expect?.(e, t, n));
    },
    preview(e) {
      (lu(e), e === null && ha.at(null));
    },
    placed: (e) => ha.at(e),
    resume() {
      oe !== "online" &&
        (d0 && (J("pausemenu").querySelector("h2").textContent = "Pause"),
        (d0 = 0),
        (oe = _n),
        (J("match").hidden = _n === "practice"),
        (on = 0));
    },
    leftFirst: () => v0?.left(),
    onward() {
      return !ht || ht.rival ? !1 : (ku.open(), !0);
    },
    rival: (e) => mi.enter(e),
    leave() {
      ((So = null),
        (We = null),
        (Ie.length = 2),
        (ht = null),
        J("match").classList.remove("course", "far"),
        To.over(),
        Xt.stop(),
        bt.stop(),
        Tt.stop(),
        Sn.stop(),
        we?.moths?.(null),
        we?.camera?.(null),
        we?.ring?.(null),
        we?.crystals?.(null),
        we?.pace?.(null),
        we?.paths?.(null),
        (da = !1),
        z.line(null),
        oe === "online" && $e?.quit(),
        (oe = "title"),
        Ae.music("menu", "calm"),
        z.banner(""),
        (document.querySelector("header").hidden = !1),
        (J("hud").hidden = !1),
        (J("box").hidden = !y0().includes("box")));
    },
  }),
  Uo = (e) => z.expect(ic(e, [z.pick.alt, z.pick.foeAlt])),
  Xt = g2({
    show: (e) => z.show(e),
    ready: Uo,
    pick: z.pick,
    start: (e) => z.battle({ me: e, foe: "dummy", stage: Xt.stageOf(e), course: !0 }),
  });
J("retry").onclick = () => {
  ((oe = "match"),
    z.show(null),
    J(Xt.on ? "coursego" : bt.on ? "fargo" : Tt.on ? "swarmgo" : "trialgo").click());
};
var bt = S2({
    show: (e) => z.show(e),
    ready: Uo,
    pick: z.pick,
    start: (e) => z.battle({ me: e, foe: "dummy", stage: bt.stage, far: !0 }),
  }),
  Tt = A2({
    show: (e) => z.show(e),
    ready: Uo,
    pick: z.pick,
    start: (e) => z.battle({ me: e, foe: "dummy", stage: Tt.stageOf(e), swarm: !0 }),
  }),
  Sn = I2({
    show: (e) => z.show(e),
    ready: Uo,
    fight: (e) =>
      z.battle({
        me: e.me,
        foe: "bot5",
        foeFighter: e.foe,
        stage: e.stage,
        stocks: e.stocks[0],
        time: 0,
        trial: e,
        run: { stocks: e.stocks, pct: e.pct || [0, 0], time: (e.time || 0) * 60, skill: e.skill },
      }),
  }),
  V4 = H2({
    show: (e) => z.show(e),
    ready: Uo,
    fight: (e) =>
      z.battle({
        way: "light",
        me: e.me,
        foe: "bot5",
        foeFighter: e.foe,
        stage: e.stage,
        stocks: e.stocks[0],
        time: 0,
        run: e,
      }),
  }),
  J4 = N2({
    show: (e) => z.show(e),
    ready: Uo,
    fight: (e) =>
      z.battle({
        way: "squad",
        me: e.me,
        foe: "bot5",
        foeFighter: e.foe,
        stage: e.stage,
        stocks: 1,
        time: 0,
        run: e,
      }),
  }),
  ku = n2({
    show: (e) => z.show(e),
    ready: Uo,
    pick: z.pick,
    fight: (e) =>
      z.battle({
        way: "run",
        me: e.me,
        foe: "bot5",
        foeFighter: e.foe,
        stage: e.stage,
        stocks: e.stocks[0],
        time: 0,
        run: e,
      }),
  });
J("shardrun").onclick = () => ku.open();
function Iy(e) {
  let t = e && [...e].sort().join(" ");
  ((So = !e || fy.has(t) ? null : _f(...e)),
    So && fy.add(t),
    (cu = !1),
    (bu = 0),
    (za = Qe = uo + (So ? So.reduce((n, o) => n + o[3], 0) : 0)));
}
var z4 = () => !!We && We.length === 2,
  Qa = (e) => e.by !== "bot" && e.by !== "dummy",
  p0 = () => {
    let e = We ? We.filter(Qa) : [];
    return e.length === 1 && !/^\d+[LR]$/.test(e[0].by);
  };
function X4(e) {
  (Ie.splice(0, Ie.length, ...We.map((o) => (o.by === "dummy" ? "dummy" : o.ch))),
    (Ot = e.stage),
    (U = Zt(Ie, Ot, {
      stocks: e.stocks,
      time: e.time * 3600,
      ...Dc(),
      ...Nc(),
      ...ws(),
      ..._p(We, e),
    })),
    (U.wear = We.map((o) => o.alt)),
    (ht = null),
    (Gr = null),
    bt.stop(),
    Tt.stop(),
    Sn.stop(),
    (J("retry").hidden = !0),
    We.forEach((o, a) => {
      ((o.bot = o.by === "bot" && mn ? mn(o.level, a + ((performance.now() | 0) % 9999)) : null),
        (o.start = !0));
    }));
  let t = We.filter(Qa).length,
    n = z4();
  ((Rn = t > 1 ? "friend" : "bot"),
    Lt.started(
      Rn,
      !0,
      n ? "duel" : "crowd",
      We.filter(Qa).map((o) => o.ch),
    ),
    (Ft = n
      ? We.map((o, a) =>
          o.by === "dummy"
            ? "Dummy"
            : o.by === "bot"
              ? `${ce[o.ch].name} (bot ${o.level})`
              : a
                ? `${ce[o.ch].name} (player two)`
                : ce[o.ch].name,
        )
      : We.map((o) => Td(o, ce[o.ch].name))),
    (io = 0),
    (vo = Vs(Ie.length, U.teams)),
    (Ja = 0),
    (Ho = !1),
    (Yn = null),
    (Za = n),
    lo.forget(),
    mi.clear(),
    (ca = n && We[1].by === "bot" ? We[1].level : 0),
    Dy(
      t === 1 && We.some((o) => o.by === "bot")
        ? Math.min(...We.filter((o) => o.by === "bot").map((o) => o.level))
        : 0,
    ),
    Iy(n && We[1].by !== "dummy" ? Ie : null),
    U.quirk && (U.quirk = { ...U.quirk, at: U.quirk.at + Qe }),
    z.line(null),
    yi(),
    z.hud(U, Ft, n ? "" : void 0),
    (on = 0),
    ki(),
    x0(Ot));
}
var m0 = (e) => yo().find((t) => t.index === e.by) || null,
  Fr = { x: 0, y: 0, cx: 0, cy: 0, b: 0 },
  my = () => dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", cancelable: !0 })),
  hi = { x: 0, y: 0, cx: 0, cy: 0, b: 0 },
  Z4 = () =>
    We.reduce((e, t) => e | (t.by === "keys" ? hi.b : !Qa(t) || !m0(t) ? 0 : go(m0(t)).b), 0);
function Q4(e, t) {
  let n = p0();
  return We.map((o, a) => {
    if (n && Qa(o)) return e || Kr.open ? Fr : t;
    if (o.by === "dummy") return e ? Fr : ul(U, 3, Yr);
    if (o.bot) return e || U.f[a].out ? Fr : Jp(U, a, Yu(U, a), o.bot(..._u(U, a)));
    if (o.by === "keys") return e ? Fr : hi;
    let r = m0(o);
    if (
      (r ||
        ((r = yo().find((u) => !We.some((c) => c.by === u.index))),
        r && o.gone ? ((o.by = r.index), (o.start = !0)) : (r = null)),
      !r)
    )
      return (
        !U.over &&
          !o.gone &&
          ((o.gone = !0),
          (d0 = 1),
          my(),
          (J("pausemenu").querySelector("h2").textContent = `Player ${o.n}: Controller Lost`)),
        Fr
      );
    o.gone = !1;
    let { map: i, from: s } = eo(r),
      l = qp(r, i.start);
    return (l && !o.start && !Kr.open && my(), (o.start = l), e || Kr.open ? Fr : go(r, i, s));
  });
}
var gy = (e) => {
    Za && Qe < 0 && !U.over && ((Yn ||= zh(U, Ry())), Yn.note(...e));
  },
  Ur = null,
  Dy = (e) => {
    Ur = Ba.on && e ? { level: e, tally: us(Ie.length === 2 ? Ie : null) } : null;
  },
  yy = (e) => {
    if (!Ur || Qe >= 0 || U.over) {
      rt(U, e);
      return;
    }
    ((Ie.length === 2 ? withActionEvents(rt) : rt)(U, e), Ur.tally.note(U.events));
  };
function wy() {
  if (!Ur || !U.over) return;
  let { level: e, tally: t } = Ur,
    n = ht?.challenger;
  ((Ur = null),
    n
      ? U.over.winner === 0 && E1(n)
      : C1(
          null,
          t.game(Ie, Ot, U.teams && U.over.team === U.teams[0] ? 0 : U.over.winner),
          e,
          !!ht || Sn.on,
        ));
}
function by() {
  !Za ||
    !Yn ||
    !U.over ||
    (lo.keep({ ...Yn.done(), won: U.over.winner }),
    (Yn = null),
    (Za = !1),
    U.over.winner === 0 && ca >= 5 && !Sn.on && Qh(localStorage, Ie[0]),
    U.over.winner === 0 && ca && !ht && mi.won(Ie[0], Ie[1], ca));
}
var Ry = () => ({
    who: [...Ie],
    names: Ft.map((e) => e.replace(/ \(.*$/, "")),
    stage: Ot,
    wear: [is(U, 0), is(U, 1)],
  }),
  mi = _2({
    show: (e) => z.show(e),
    ready: ([e, t]) => Uo([e || z.pick.me, t]),
    siren: () => {
      (Ae.music("menu", "last"),
        Ae.event({ type: "rival" }),
        Ae.say("rival", { cut: !0, late: 0.5 }));
    },
    fight: (e) =>
      z.battle({
        way: "rival",
        me: e.me,
        foe: "bot5",
        foeFighter: e.foe,
        stage: 2 + Math.floor(Math.random() * 8),
        stocks: 1,
        time: 0,
        run: { rival: !0, stocks: [1, 1], pct: [0, 0], time: 0, skill: e.skill },
      }),
    visitor() {
      let e = A1(null);
      return (e?.joined && z.reload(), e);
    },
    meet(e) {
      (M1(e.ch),
        z.battle({
          way: "rival",
          me: z.pick.me,
          foe: "bot5",
          foeFighter: e.ch,
          stage: 2 + Math.floor(Math.random() * 8),
          stocks: 1,
          time: 0,
          run: {
            rival: !0,
            challenger: e.ch,
            stocks: [1, 1],
            pct: [0, 0],
            time: 0,
            skill: e.skill,
          },
        }));
    },
  });
X2({ show: (e) => z.show(e) });
var lo = ay({
    show: (e) => z.show(e),
    before: () => _r.settled(),
    boxes: () => (Kn = !Kn),
    view: () => we,
    watch(e, t) {
      ((ro =
        oe === "results"
          ? {
              s: U,
              who: [...Ie],
              where: Ot,
              names: Ft,
              lastStock: Ho,
              wore: xa(...[0, 1].map((n) => (t.wear?.[n] ? [t.who[n]] : []))),
            }
          : null),
        ro || xa(...[0, 1].map((n) => (t.wear?.[n] ? [t.who[n]] : []))),
        ([Ie[0], Ie[1]] = t.who),
        (Ot = t.stage),
        (Ft = t.names),
        (U = e),
        (oe = "replay"),
        (ke = null),
        we.camera?.(null),
        z.banner(""),
        z.hud(U, Ft),
        (on = 0),
        k0(),
        x0(Ot));
    },
    leave() {
      ((Kn = !1),
        (J("repboxes").textContent = "Hitboxes: Off"),
        g0(),
        (oe = ro ? "results" : "title"),
        ro &&
          ((U = ro.s), ([Ie[0], Ie[1]] = ro.who), (Ot = ro.where), (Ft = ro.names), xa(...ro.wore)),
        (ro = null),
        Ae.music("menu", "calm"));
    },
    take(e, t) {
      ((ro = null), (Kn = !1), (J("repboxes").textContent = "Hitboxes: Off"), (U = cn(e)));
      for (let n of ["rules", "stocks", "clock", "over", "lead"]) delete U[n];
      (z.show(null),
        (J("match").hidden = !0),
        (oe = "practice"),
        (document.querySelector("header").hidden = !1),
        (J("hud").hidden = !1),
        (J("box").hidden = !y0().includes("box")),
        (ua = cn(U)),
        C0.clear(),
        g0(),
        (on = 0),
        ha.play(Ot, "calm"),
        Yt("Reset brings you back to this moment.", "good"));
    },
  }),
  ek = () => oe === "match" && Ft[1].endsWith("(player two)"),
  Ny = u1({
    padOf: (e) =>
      (We && !p0() && (oe === "match" || oe === "pause")
        ? We[e]
          ? m0(We[e])
          : null
        : oe === "online"
          ? e === $e.side() && performance.now() - gu < 8e3
            ? pt()[0]
            : null
          : e === 1
            ? ek()
              ? pt()[pt()[1] ? 1 : 0]
              : null
            : performance.now() - gu < 8e3
              ? pt()[0]
              : null) || null,
  });
var xu = ym();
new URLSearchParams(location.search).has("frames") &&
  setInterval(() => {
    document.title =
      [xu.say(`${innerWidth}x${innerHeight}@${devicePixelRatio}`), Co.say()]
        .filter(Boolean)
        .join(" | ") || "Skybreak Rift";
  }, 1e3);
nm({ show: (e) => z.show(e) });
n1({ show: (e) => z.show(e), rumble: Ny });
let $e = null;
const riftHooks = {
  begin({ names: e, stage: t, wear: o }) {
    Rn = $e.person() ? "person" : "house";
    let a = $e.state();
    (Lt.started(Rn, Rn === "house" || $e.side() === 0, $e.kind(), [a.f[$e.side() || 0].ch]),
      (Ft = e),
      xa(...o),
      (Ie[0] = a.f[0].ch),
      (Ie[1] = a.f[1].ch),
      x0(t),
      (Ot = t),
      (U = $e.state()),
      (oe = "online"),
      lu(null),
      wu(null),
      mi.clear(),
      (Yn = zh(U, Ry())),
      lo.forget(),
      (vo = Vs()),
      (Qe = 0),
      (io = 0),
      (Ho = !1),
      (u0 = 0),
      z.show(null),
      yi(),
      z.hud(U, Ft),
      (on = 0),
      k0(),
      z.line(null));
  },
  before: () => _r.settled(),
};
document.querySelector("header").hidden = !0;
J("hud").hidden = !0;
J("box").hidden = !0;
Ae.music("menu", "calm");
var Py = ["calmer", "calmwarn"],
  Au = () => {
    for (let e of Py) J(e).textContent = wd();
  };
for (let e of Py)
  J(e).onclick = () => {
    (gd(!ss()), Au());
  };
Au();
var _r = Vg({
  show: (e) => z.show(e),
  asked: Ct.has("warning"),
});
addEventListener("visibilitychange", () => {
  document.hidden || Ae.unlock(!1);
});
function Wy() {
  (Bt.board(J("matchkeys"), !1), Bt.board(J("keys"), !1));
  for (let e of J("keys").children)
    e.onclick = () => {
      let t = Bt.map()[e.dataset.code];
      (Uy(), Bt.pick(t));
    };
}
var Bt = Mp({
    show: (e) => {
      (z.show(e), oe === "pause" && _n === "practice" && (J("match").hidden = !0));
    },
    changed: () => {
      (Un.clear(), Wy());
    },
  }),
  ui = l1({ box: Un, map: () => Bt.map() }),
  Gy = Sm({ show: (e) => z.show(e), music: (e, t) => Ae.music(e, t) });
Am({ show: (e) => z.show(e), read: Gy });
var Hy = () =>
    pt().length || document.body.classList.contains("touch")
      ? null
      : Object.fromEntries(Object.entries(Bt.map()).map(([e, t]) => [t, e])),
  Eu = Cm({ show: (e) => z.show(e), play: wu, keys: Hy, comic: Gy }),
  To = r2({
    show(e) {
      (z.show(e), e === "welcome" && Uo([z.pick.me]));
    },
    keyboard: Bt,
    keys: Hy,
    online: () => J("online").click(),
    train() {
      z.battle({ me: z.pick.me, foe: "dummy", stage: 2, lesson: !0 });
    },
  });
c1(
  () => J("controller").click(),
  () => {
    (To.redraw(), Eu.redraw());
  },
);
J("fighters").onclick = () => Eu.open();
J("learn").onclick = () => Eu.open(z.pick.me, "select");
var Uy = () => {
  ((_n = "practice"), (oe = "pause"), Un.clear(), la.clear(), Bt.open("pausemenu"));
};
J("defaults").onclick = () => {
  (J("defaults").blur(), Uy());
};
var pu = {
    Digit6: "me",
    Digit7: "foe",
    Digit8: "stage",
    KeyT: "act",
    KeyY: "di",
    KeyU: "pct",
    KeyH: "boxes",
    KeyG: "panel",
    KeyF: "tricks",
    KeyL: "lines",
    Digit5: "speed",
    KeyB: "frame",
    KeyN: "spot",
    Enter: "reset",
  },
  di = !1,
  fi = 0,
  da = !1,
  mu = 0,
  ua = null,
  C0 = cy(),
  Ky = 0;
addEventListener("keydown", (e) => {
  let t = Cr(e),
    n = Bt.map(),
    o = n[t];
  if (!(e.ctrlKey || (e.metaKey && t !== "Meta" && !(n.Meta && o)))) {
    if (Bt.shown) {
      (e.preventDefault(), e.repeat || Bt.down(t));
      return;
    }
    if ((t === "Meta" && !e.repeat && (Ky = performance.now()), oe === "replay")) {
      lo.key(t) && e.preventDefault();
      return;
    }
    if (t === "Escape" && (oe === "match" || oe === "practice") && !e.repeat) {
      (e.preventDefault(),
        Un.clear(),
        la.clear(),
        (_n = oe),
        (oe = "pause"),
        z.show("pausemenu"),
        (J("pausefeedback").hidden = !1),
        (J("pausetools").hidden = _n !== "practice"),
        zy(),
        _n === "practice" && (J("match").hidden = !0));
      return;
    }
    if (oe !== "lobby") {
      if (t === "Escape" && oe === "online" && !e.repeat) {
        (e.preventDefault(),
          Un.clear(),
          (J("pausetools").hidden = J("pausefeedback").hidden = !0),
          z.show(J("pausemenu").hidden ? "pausemenu" : null));
        return;
      }
      (oe !== "practice" && oe !== "match" && oe !== "online") ||
        (o
          ? (e.preventDefault(),
            e.repeat
              ? Co.repeat(o, Un.held.has(o))
              : (Co.key(o, e.timeStamp, performance.now(), Un.held.has(o)), Un.press(o)))
          : oe === "practice" &&
            pu[e.code] &&
            !e.repeat &&
            (e.preventDefault(), J(pu[e.code]).click()));
    }
  }
});
addEventListener("keyup", (e) => {
  let t = Cr(e),
    n = Bt.map()[t];
  (Bt.shown && Bt.up(t),
    n && (e.preventDefault(), Co.up(n, e.timeStamp, performance.now()), Un.release(n)),
    t === "Meta" && Un.commandUp(performance.now() - Ky));
});
addEventListener("pointermove", (e) => {
  Bt.shown && Bt.moved(e.metaKey);
});
addEventListener("blur", () => {
  (Un.clear(),
    Bt.clear(),
    la.clear(),
    (oe === "practice" || oe === "match") && ((Ao = !0), (J("pause").hidden = !1)));
});
var ki = () => {
  Ao && ((Ao = !1), (J("pause").hidden = !0), (on = 0));
};
addEventListener("focus", ki);
addEventListener("pointerdown", ki);
addEventListener("keydown", ki, !0);
var lk = {
    thorn: [
      ["Hold A after a jab", "Rapid Stabs"],
      ["B", "Storm Bow"],
      ["Side B", "Cyclone Blade"],
      ["Up B", "Thunder Wheel"],
      ["Down B", "Bottled Storm"],
      ["Z", "Grab"],
      ["Z in midair", "Hookshot"],
    ],
    bolt: [
      ["Hold B", "Arm Gun"],
      ["Side B", "Loose Saw"],
      ["Up B", "Blast Off"],
      ["Down B", "Meltdown"],
      ["Z", "Grab"],
    ],
  },
  xi = () => {
    ua = null;
    let e = U.frame;
    ((U = Object.assign(Zt(Ie, Ot), ws())),
      (U.frame = e),
      (U.f[1].pct = pi[Hr]),
      C0.clear(),
      we?.paths?.(null));
  };
function g0() {
  ((J("me").querySelector("b").textContent = ce[Ie[0]].name),
    (J("foe").querySelector("b").textContent = ce[Ie[1]].name),
    J("moves").replaceChildren(
      ...(lk[Ie[0]] || ce[Ie[0]].HELP).flatMap(([t, n], o) => {
        let a = document.createElement("b"),
          r = document.createElement("i");
        ((a.textContent = t), (r.textContent = "\xB7"));
        let i = document.createElement("span");
        return (i.append(...(o ? [r, " "] : []), a, ` ${n}`), [i, " "]);
      }),
    ),
    (J("stage").querySelector("b").textContent = Be[Ot].name),
    (J("act").querySelector("b").textContent = Gc[f0]),
    (J("di").querySelector("b").textContent = Hc[Yr]),
    (J("pct").querySelector("b").textContent = `${pi[Hr]}%`),
    (J("boxes").querySelector("b").textContent = Kn ? "On" : "Off"),
    (J("lines").querySelector("b").textContent = di ? "On" : "Off"),
    (J("speed").querySelector("b").textContent = da ? "Paused" : sy[fi]),
    (J("frame").querySelector("b").textContent = da ? "Next" : "Off"),
    (J("spot").querySelector("b").textContent = ua ? "Saved" : "Off"),
    (J("panel").querySelector("b").textContent = J("box").hidden ? "Off" : "On"));
  let e = Bt.map();
  for (let [t, n] of Object.entries(pu)) {
    let o = J(n).querySelector("kbd");
    (o && (o.style.display = e[t] ? "none" : ""), e[t] && J(n).removeAttribute("title"));
  }
}
var Tn = (e, t) => {
  J(e).onclick = () => {
    (t(), g0(), J(e).blur());
  };
};
Tn("act", () => {
  f0 = (f0 + 1) % Gc.length;
});
Tn("di", () => {
  Yr = (Yr + 1) % Hc.length;
});
Tn("pct", () => {
  ((Hr = (Hr + 1) % pi.length), (U.f[1].pct = pi[Hr]));
});
function y0() {
  try {
    return JSON.parse(localStorage.getItem("skybreak.rift.pf.open")) || [];
  } catch {
    return [];
  }
}
var Yy = (e) => {
  J(e).hidden = !J(e).hidden;
  try {
    localStorage.setItem(
      "skybreak.rift.pf.open",
      JSON.stringify(["box", "tricklist"].filter((t) => !J(t).hidden)),
    );
  } catch {}
};
J("tricklist").hidden = !y0().includes("tricklist");
Tn("panel", () => Yy("box"));
Tn("boxes", () => {
  Kn = !Kn;
});
Tn("reset", () => {
  if (!ua) return xi();
  ((U = cn(ua)), C0.clear(), we?.paths?.(null));
});
Tn("lines", () => {
  ((di = !di), di || we?.paths?.(null));
});
Tn("speed", () => {
  ((fi = da ? fi : (fi + 1) % nu.length), (da = !1));
});
Tn("frame", () => {
  (da && mu++, (da = !0));
});
Tn("spot", () => {
  ((ua = ua ? null : cn(U)),
    Yt(ua ? "Spot saved! Reset brings you back here." : "Spot cleared.", "good"));
});
var ia = new Set(),
  w0 = "",
  vy = null,
  Sy = null,
  _y = "",
  Ty = {},
  Vy = () => {
    try {
      ia = new Set(JSON.parse(localStorage.getItem("skybreak.rift.pf.tricks") || "[]"));
    } catch {}
  };
Vy();
function gi() {
  let e = dl(Ie[0]),
    t = e.find((a) => a[0] === w0) || e.find((a) => !ia.has(a[0])) || e[0];
  ((_y = Ie[0]),
    (J("tricks").querySelector("b").textContent =
      `${e.filter((a) => ia.has(a[0])).length} of ${e.length}`),
    J("tricklist")
      .querySelector("ul")
      .replaceChildren(
        ...e.map((a) => {
          let r = document.createElement("li"),
            i = document.createElement("button");
          return (
            (i.textContent = a[1]),
            (i.className = `${ia.has(a[0]) ? "did" : ""}${a === t ? " at" : ""}`),
            i.setAttribute("aria-label", `${a[1]}${ia.has(a[0]) ? ", done" : ""}`),
            (i.onclick = () => {
              ((w0 = a[0]), gi());
            }),
            r.append(i),
            r
          );
        }),
      ),
    (J("tricklist").querySelector("p").textContent = t[2]));
  let n = J("tricklist").querySelector("ul"),
    o = n.querySelector(".at");
  o && (n.scrollTop = o.offsetTop - n.offsetTop - n.clientHeight / 2);
}
J("tricks").onclick = () => {
  (Yy("tricklist"), J("tricklist").hidden || gi(), J("tricks").blur());
};
function ck() {
  (_y !== Ie[0] && gi(), Sy !== U && ((Sy = U), (vy = yp())));
  for (let e of vy(U)) {
    let t = dl(Ie[0]).find((n) => n[0] === e);
    if (
      (!hk.has(e) && !(U.frame - Ty[e] < 60) && Yt(t[1], "good"), (Ty[e] = U.frame), !ia.has(e))
    ) {
      (ia.add(e), w0 === e && (w0 = ""));
      try {
        localStorage.setItem("skybreak.rift.pf.tricks", JSON.stringify([...ia]));
      } catch {}
      gi();
    }
  }
}
var hk = new Set([
  "wavedash",
  "waveland",
  "ledgedash",
  "lcancel",
  "autocancel",
  "softland",
  "edgecancel",
  "walljump",
]);
Tn("me", () => {
  ((Ie[0] = c0[(c0.indexOf(Ie[0]) + 1) % c0.length]), xi());
});
Tn("stage", () => {
  ((Ot = (Ot + 1) % 10), xi(), ha.soon(() => (oe === "practice" ? Ot : null), "calm"));
});
var Jy = ["me", "foe", "stage", "act", "di", "pct", "boxes", "lines", "speed", "frame", "spot"],
  zy = () =>
    Jy.forEach((e, t) => {
      J("pausetools").children[t].textContent = [...J(e).childNodes]
        .filter((n) => n.nodeName !== "KBD")
        .map((n) => n.textContent)
        .join("")
        .trim();
    });
J("pausetools").append(
  ...[...Jy, "next"].map((e) => {
    let t = document.createElement("button");
    return (
      (t.onclick = () => {
        if (e === "next") {
          let n = [...J("tricklist").querySelectorAll("li button")];
          (n[(n.findIndex((o) => o.classList.contains("at")) + 1) % n.length]?.click(),
            (t.textContent = `Technique: ${J("tricklist").querySelector(".at")?.textContent}`));
        } else (J(e).click(), zy());
      }),
      e === "next" && (t.textContent = "Another technique"),
      t
    );
  }),
);
Tn("foe", () => {
  ((Ie[1] = h0[(h0.indexOf(Ie[1]) + 1) % h0.length]), xi());
});
var uk = {
    jab1: "Jab",
    jab2: "Jab 2",
    jab3: "Stab",
    rapid: "Rapid Stabs",
    dashattack: "Dash Attack",
    ftilt: "Forward Tilt",
    utilt: "Up Tilt",
    dtilt: "Down Tilt",
    fsmash: "Forward Smash",
    fsmash2: "Double Cleave",
    usmash: "Up Smash",
    dsmash: "Down Smash",
    nair: "Neutral Air",
    fair: "Forward Air",
    bair: "Back Air",
    uair: "Up Air",
    dair: "Down Air",
    spin: "Thunder Wheel",
    airspin: "Rising Wheel",
    arrow: "Storm Bow",
    boomerang: "Cyclone Blade",
    bomb: "Bottled Storm",
    pummel: "Pummel",
    fthrow: "Forward Throw",
    bthrow: "Back Throw",
    uthrow: "Up Throw",
    dthrow: "Down Throw",
    hookair: "Hookshot",
  },
  dk = {
    jab1: "Claw",
    jab2: "Claw 2",
    jab3: "Barrel",
    dsmash: "Barrel Sweep",
    fsmash: "Cleaver",
    usmash: "Flak Shot",
    disc: "Loose Saw",
    blastoff: "Blast Off",
    meltdown: "Meltdown",
  },
  Va = (e) => `${e} frame${e === 1 ? "" : "s"}`,
  li = null;
function Yt(e, t = "") {
  let n = document.createElement("li");
  for (n.textContent = e, n.className = t, J("feed").prepend(n); J("feed").children.length > 7;)
    J("feed").lastChild.remove();
}
function ci(e) {
  (Ae.event(e, U),
    Ny.event(
      e,
      oe === "online"
        ? [$e.side()]
        : We
          ? [e.who, e.type === "ko" ? e.by : Vu(U, e)].filter(
              (t, n, o) => t >= 0 && o.indexOf(t) === n,
            )
          : [0, 1],
    ),
    !We &&
      (e.type === "ko" && e.who === 1 && Yt("KO!", "good"),
      e.type === "chip" &&
        e.who === 0 &&
        e.saved &&
        U.frame % 5 === 0 &&
        Yt("Deflected by your shield!", "good"),
      e.who === 0 &&
        (e.type === "hop" && Yt(e.full ? "Full Hop" : "Short Hop"),
        e.type === "airdodge" && (li = e.late),
        e.type === "wavedash" &&
          Yt(
            e.safe
              ? `Ledgedash! ${Va(e.safe)} of safety`
              : li === 0
                ? "Perfect Wavedash!"
                : li <= 8
                  ? `Wavedash: ${Va(li)} late`
                  : "Waveland",
            li === 0 ? "good" : "",
          ),
        e.type === "walljump" && Yt("Wall Jump!", "good"),
        e.type === "softland" && Yt("No-Impact Landing!", "good"),
        e.type === "slipped" && Yt(`Edge Cancel! ${Va(e.saved)} saved`, "good"),
        e.type === "lcancel" &&
          Yt(
            e.ok
              ? `L-Cancel! ${Va(e.lag)} of lag`
              : e.ago < 40
                ? `L-Cancel: ${Va(e.ago - 6)} too early`
                : `No L-Cancel: ${Va(e.lag)} of lag`,
            e.ok ? "good" : "bad",
          ),
        e.type === "ledge" && Yt("Ledge Grab", "good"),
        e.type === "autocancel" && Yt("Auto-Cancel!", "good"),
        e.type === "hit" &&
          Yt(
            e.self
              ? "Hit by your own bomb!"
              : `${(Ie[0] === "bolt" && dk[e.st]) || ce[Ie[0]].NAMES[e.st] || uk[e.st] || "Hit"}${e.sweet ? " (sweet spot)" : ""}, ${Math.round(e.dmg)}%`,
          ),
        e.type === "grab" && Yt("Grab"),
        e.type === "parry" && Yt("Deflected by your shield!", "good"),
        e.type === "hooked" && Yt("Hookshot! Press attack to pull yourself up.", "good"))));
}
function su(e) {
  let t = (We ? [204, 164, 124, 84].slice(0, Ie.length) : [204, 119]).indexOf(e);
  t >= 0 && U.f[t].ch !== "dummy" && Ae.event({ type: "taunt", who: t }, U);
}
var iu = "";
function yi(e = 1 / 0) {
  let t = e > 180 ? "" : e > 0 ? String(Math.ceil(e / 60)) : e > -45 ? "GO!" : "";
  e === 1 / 0
    ? ((iu = ""), z.banner(""))
    : t !== iu &&
      ((iu = t),
      z.banner(t, t === "GO!" ? "go" : "count"),
      t &&
        (Ae.event({ type: t === "GO!" ? "go" : "count" }, U),
        Ae.say({ 3: "three", 2: "two", 1: "one" }[t] || "go", { cut: !0 })));
}
var Co = wm(),
  fk = 0;
function pk() {
  let e = Co.say();
  (Co.reset(),
    !(!e || sc(navigator.userAgent) !== "app Mac" || Kt.get() !== "over" || fk++ >= 5) &&
      fetch(Oo("api/feedback"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          fault: {
            what: e,
            where: "how a match ran",
            build: "bf90a34a",
            mode: "timing",
            device: "app Mac",
          },
        }),
        keepalive: !0,
      }).catch(() => {}));
}
var so = 0,
  mk = 0,
  Cy = "",
  Ay = !1,
  gu = -1e9,
  My = !1,
  Kr = Kp({ map: () => Bt.map(), online: () => oe === "online" });
function gk() {
  if (oe === "match" && !We && Ft[1].endsWith("(player two)")) {
    let l = Na(Na(1) ? 1 : 0),
      u = !!l?.start;
    (u &&
      !My &&
      !Kr.open &&
      dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", cancelable: !0 })),
      (My = u));
  }
  (oe !== "online" || $e.asks()) && (Co.read(performance.now()), (hi = Un.read()));
  let e = hi,
    t = !1,
    n =
      (oe === "match" && We && !p0()) ||
      (oe === "match" && Gr && Ft[1].endsWith("(player two)") && !Na(1))
        ? null
        : Na();
  if (n) {
    (n.id !== Cy &&
      ((Cy = n.id),
      Yt(
        n.from === "guess"
          ? "New controller! Set it up under Controller on the title screen."
          : `Controller connected: ${n.id.replace(/\s*\(.*$/, "")}`,
      )),
      n.start &&
        !Ay &&
        !Kr.open &&
        dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", cancelable: !0 })),
      (Ay = n.start));
    let l = n.input;
    (l.x || l.y || l.cx || l.cy || l.b) &&
      !Kr.open &&
      ((e = l), (gu = performance.now()), (t = !0), la.wear(!1));
  }
  let o = la.read();
  if ((o && (e = hi = o), ui.note(e, t), oe === "online")) {
    let l = $e.tick(e, performance.now());
    if (!l) return;
    ((U = $e.state() || U), yi(uo - U.frame));
    for (let u of l.events) ci(u);
    if (
      ((!U.over || l.events.length) && vo.note(l.events),
      Ae.frame(U),
      z.hud(U, Ft),
      l.advanced && (su(uo - U.frame), we.effects(Ki({ ...U, events: l.events }, uo - U.frame))),
      (u0 = U.stocks && !U.over && Math.min(...U.stocks) === 1 ? u0 + 1 : 0),
      u0 > 20 && !Ho && au(),
      $e.ended())
    ) {
      if (io === 0) {
        Lt.ended(Rn, Rn === "house" || $e.side() === 0, py($e.side()));
        let u = $e.inputs();
        (Yn &&
          u &&
          (Yn.set(...u),
          lo.keep({
            ...Yn.done(),
            won: U.over.winner,
            ...($e.older() ? { build: $e.older() } : {}),
          })),
          (Yn = null),
          U.over.winner === $e.side() && Qh(localStorage, Ie[U.over.winner]),
          we.fought?.(),
          z.banner("GAME!", "end"),
          Ae.say("game", { cut: !0 }),
          (ii = null),
          Promise.resolve($e.finish(U)).then((c) => {
            ((ii = c || {}), oe === "results" && z.ranked(ii));
          }));
      }
      if (++io === 150) {
        z.banner("");
        let u = $e.score();
        $e.more() ||
          ((oe = "results"),
          z.results(U, Ft, vo, { online: !0, score: u, side: $e.side() }),
          ii && z.ranked(ii),
          $e.close());
      }
      return;
    }
    return l.stall ? "stall" : void 0;
  }
  if (oe === "replay") {
    let l = !lo.waiting,
      u = lo.tick();
    if (!u || ((U = u), !l)) return;
    for (let c of U.events) Ae.event(c, U);
    (Ae.frame(U), z.hud(U, Ft), we.effects(U));
    return;
  }
  if (oe === "match") {
    let l = { x: 0, y: 0, cx: 0, cy: 0, b: 0 };
    if (
      (Qe === za - 1 &&
        (we.waiting?.()
          ? (Ja
              ? Ja > 0 && performance.now() - Ja > 330 && ((Ja = -1), z.banner("Loading"))
              : (Ja = performance.now()),
            Qe++)
          : z.banner("")),
      So && Qe < za - 1)
    ) {
      let c = Vf(za - Qe, bu, Qe - uo);
      c && ((Qe -= c), U.quirk && (U.quirk = { ...U.quirk, at: U.quirk.at - c }));
    }
    if (So) {
      let c = We && !p0() ? Z4() : e.b | (ca ? 0 : Gr?.(U, 1)?.b || 0);
      c || (cu = !0);
      let h = za - Qe,
        d = So.find((f) => (h -= f[3]) < 0);
      !d || (c && cu) ? ((So = null), (Qe = Math.min(Qe, uo)), z.line(null)) : Qe < za && z.line(d);
    }
    if (
      (Qe > -60 && (yi(--Qe), Qe >= 0 && (e = l)),
      U.over &&
        !Sn.on &&
        (io === 0 &&
          (Lt.ended(Rn, !0, py(0)),
          we.fought?.(),
          z.banner("GAME!", "end"),
          Ae.say("game", { cut: !0 })),
        ++io === (ht?.squad || ht?.light ? 110 : 150)))
    ) {
      if ((z.banner(""), ht?.squad || ht?.light)) {
        let h = ht.light ? V4 : J4;
        ((oe = "title"), (ht = null), z.line(null), h.done(U), Ae.music("menu", "calm"));
        return;
      }
      ((oe = "results"), z.line(null));
      let c = !!ht && !ht.rival;
      (c && ku.done(U), z.results(U, Ft, vo, { side: ca ? 0 : null, onRun: c, me: "" }));
    }
    if ((Qe >= 0 && U.rules?.time && U.clock++, We)) {
      let c = Q4(Qe >= 0, e).map(a0);
      (gy(c), yy(c), wy(), by());
      for (let h of U.events) ci(h);
      if ((vo.note(U.events), Ae.frame(U), oe !== "match")) return;
      (!Ho &&
        !U.over &&
        (U.teams
          ? [0, 1].some(
              (h) => U.stocks.reduce((d, f, p) => d + (U.teams[p] === h ? f : 0), 0) === 1,
            )
          : U.stocks.filter((h) => h > 0).length === 2 &&
            Math.min(...U.stocks.filter((h) => h > 0)) === 1) &&
        au(),
        su(Qe),
        we.effects(Ki(U, Qe)));
      return;
    }
    let u = [
      a0(e),
      a0(Qe >= 0 ? l : Gr ? Gr(U, 1) : bt.on || Tt.on ? l : ul(U, To.teaching ? 0 : 3, Yr)),
    ];
    (gy(u), yy(u), wy(), by());
    for (let c of U.events) ci(c);
    if ((vo.note(U.events), Ae.frame(U), Xt.on)) {
      if (Xt.done) {
        if ((Xt.late(), ++io === 110)) {
          (z.banner(""),
            Xt.finish(),
            we.crystals?.(null),
            we.pace?.(null),
            (oe = "title"),
            Ae.music("menu", "calm"));
          return;
        }
      } else if (Qe < 0) {
        let c = Xt.step(U);
        (c.broke && Ae.event({ type: "crystal", n: c.all }),
          Xt.done &&
            (z.banner("COMPLETE!", "end"),
            Ae.say("complete", { cut: !0 }),
            Ae.event({ type: "victory", tune: Mo[Ie[0]].tune })));
      }
      (we.crystals?.(Xt.list()), we.pace?.(Xt.pace()));
    }
    if (bt.on) {
      let c = bt.end,
        h = Qe < 0 && bt.step(U),
        d = U.f[1];
      if (
        (h === "ring"
          ? (z.banner("LAUNCH!"),
            Ae.say("launch", { cut: !0 }),
            setTimeout(() => bt.on && !bt.end && z.banner(""), 700),
            Ae.event({ type: "go" }))
          : h === "pass" && Ae.event({ type: "crystal", n: bt.worlds }),
        bt.end &&
          !c &&
          (z.banner(bt.worlds ? "WHAT A LAUNCH!" : "TIME!", "end"),
          Ae.say(bt.worlds ? "whatalaunch" : "time", { cut: !0 }),
          bt.worlds && Ae.event({ type: "victory", tune: Mo[Ie[0]].tune })),
        we.ring?.(bt.on ? bt.ring() : null, U.frame),
        we.crystals?.(bt.list(Math.sign(d.x) || 1, d.y + 9), !0),
        bt.flying &&
          we.camera?.({
            x: d.x - Math.sign(d.x) * 12,
            y: Math.max(14, d.y),
            d: 150 + Math.min(90, Math.abs(d.y)),
          }),
        bt.end && ++io === 110)
      ) {
        (z.banner(""),
          we.camera?.(null),
          we.ring?.(null),
          we.crystals?.(null),
          (oe = "title"),
          bt.finish(),
          Ae.music("menu", "calm"));
        return;
      }
    }
    if (Tt.on) {
      if (!Tt.end && Qe < 0) {
        let c = Tt.step(U);
        for (let h of c.beaten) Ae.event({ type: "mothdown", big: h.big }, U);
        (c.struck && Ae.event({ type: "mothdown", struck: !0 }, U),
          c.warned !== null &&
            Ae.event({ type: "mothwarn", side: Math.sign(c.warned - U.f[0].x) }, U));
        for (let h of U.events) h.st === "moth" && ci(h);
        if (
          (Tt.n &&
            c.beaten.length &&
            Tt.n % 25 < c.beaten.length &&
            !Tt.end &&
            (z.banner(`${Tt.n}!`), setTimeout(() => Tt.on && !Tt.end && z.banner(""), 600)),
          Tt.end)
        ) {
          let h = Tt.end === "clear";
          (z.banner(h ? "CLEAR!" : "KO!", "end"),
            Ae.say(h ? "clear" : "game", { cut: !0 }),
            h && Ae.event({ type: "victory", tune: Mo[Ie[0]].tune }));
        }
      } else if (Tt.end && ++io === 110) {
        (z.banner(""), we.moths?.(null), (oe = "title"), Tt.finish(), Ae.music("menu", "calm"));
        return;
      }
      we.moths?.(Tt.list(), U.frame);
    }
    if (Sn.on && Qe < 0) {
      let c = Sn.end,
        h = Sn.step(U, vo.p[0].best);
      if (
        (h &&
          !c &&
          (z.banner(h === "done" ? "CLEAR!" : "FAILED", "end"),
          Ae.say(h === "done" ? "clear" : "failed", { cut: !0 }),
          h === "done" && Ae.event({ type: "victory", tune: Mo[Ie[0]].tune })),
        h && ++io === 110)
      ) {
        (z.banner(""), (oe = "title"), (ht = null), Sn.finish(), Ae.music("menu", "calm"));
        return;
      }
    }
    if (To.teaching && Qe < 0) {
      let c = To.step(U, e);
      if (c === "done") Ae.event({ type: "revived" });
      else if (c === "end") {
        (J("totitle").click(), To.tour());
        return;
      }
    }
    (U.stocks && !U.over && Math.min(...U.stocks) === 1 && !Ho && au(),
      su(Qe),
      we.effects(Ki(U, Qe)));
    return;
  }
  let a = di ? cn(U) : null,
    r = [e, ul(U, f0, Yr)];
  (rt(U, r),
    ck(),
    a &&
      U.events.some((l) => l.type === "hit" && l.who === 0 && !l.self) &&
      we.paths?.(ly(a, r), iy));
  let i = C0.step(U);
  i && i.n > 1
    ? Yt(`${i.n} Hits, ${Math.round(i.dmg)}%`, "good")
    : i?.gap && Yt(`Not a true combo: ${Va(i.gap)} to escape`, "bad");
  for (let l of U.events) ci(l);
  (Ae.frame(U),
    U.events.some((l) => l.type === "respawn" && l.who === 1) && (U.f[1].pct = pi[Hr]),
    we.effects(U));
}
var Ey = "",
  yk = Gg((e) => z.arriving(e));
function Xy(e) {
  if ((requestAnimationFrame(Xy), globalThis.__pauseLoop)) return;
  let t = oe === "match" || oe === "online" || oe === "practice";
  if (
    (xu.note(e, t),
    Co.picture(e, t && !Ao && !document.hidden),
    !t && oe !== "pause" && Co.say() && pk(),
    document.body.dataset.mode !== oe && (document.body.dataset.mode = oe),
    Ao || !we || oe === "pause")
  ) {
    (we && U && we.draw(U, { boxes: Kn }),
      ui.draw(
        ["match", "online"].includes(oe === "pause" ? _n : oe) &&
          (oe !== "pause" || J("shell").dataset.on === "pausemenu"),
      ));
    return;
  }
  ((oe === "results"
    ? !ke?.win && !ke?.place && !ke?.reel
    : ke?.win || (["match", "online", "practice"].includes(oe) && (ke?.reel || ke?.place))) &&
    (oe === "results" ? K4(U) : ((ke = null), we.camera?.(null))),
    we.mine?.(
      oe === "replay"
        ? []
        : oe === "online"
          ? [$e.side()]
          : We
            ? We.flatMap((h, d) => (Qa(h) ? [d] : []))
            : Ft[1]?.endsWith("(player two)")
              ? [0, 1]
              : [0],
    ),
    we.patient?.(oe !== "online" || $e.solo()),
    yk(
      ["title", "match", "online", "practice", "replay"].includes(oe) ? we.missing?.() || [] : [],
      oe === "title",
    ));
  let n = oe === "title" || oe === "lobby" || oe === "results" || oe === "set",
    o = performance.now(),
    a = oe === "practice" || (oe === "online" && $e.solo()),
    r = (a || (oe === "match" && Qe === za - 1)) && we.waiting?.();
  if (r && o < dy) {
    on = e;
    return;
  }
  let i = () => {
    let h = performance.now() - o;
    dy = r && h > 25 ? performance.now() + Math.min(500, h * 4) : 0;
  };
  if (a && r) {
    ((Ya ||= o),
      Ya > 0 && o - Ya > 330 && ((Ya = -1), z.banner("Loading")),
      we.effects({ ...U, events: [] }),
      we.draw(U, { boxes: Kn }),
      i(),
      (on = e));
    return;
  }
  (Ya && (Ya < 0 && z.banner(""), (Ya = 0)),
    !uy &&
      we.fetched?.() !== !1 &&
      (e > 15e3 || ((ke || !n) && ++H4 > 30 && !we.waiting?.())) &&
      ((uy = !0), Ae.more()),
    So && on && oe === "match" && !r && (bu += Math.min(1e3, e - on)));
  let s = rf(on ? e - on : An);
  ((on = e),
    oe === "practice" && da
      ? mu
        ? (mu--, (so = An))
        : (so = 0)
      : (Co.cut(so + s - An * 5),
        (so = Math.min(
          so + s * (oe === "practice" ? nu[fi] : (oe === "replay" && lo.speed) || 1),
          An * 5,
        ))),
    r && (so = An));
  let l = !1;
  for (; so >= An - 0.01;) {
    if (((l = !0), oe === "match" && we.finishing?.() > 0.3 && ++mk % 3)) {
      so -= An;
      continue;
    }
    if (n) {
      (_4(), (so -= An));
      continue;
    }
    if (gk() === "stall") {
      so = 0;
      break;
    }
    so -= An;
  }
  if (((J("legend").hidden = n || !Kn), n)) {
    (ui.draw(!1), z.away({ f: [] }), ke && we.draw(ke.s, { boxes: !!ke.boxes }));
    return;
  }
  let u = `${innerWidth}x${innerHeight}`;
  if (!l && u === Ey && (oe === "match" || oe === "online")) return;
  ((Ey = u),
    oe === "replay" && lo.frame(U),
    we.draw(U, { boxes: Kn }),
    i(),
    Y4(),
    z.away(U, we.spot));
  let c = oe === "match" || (oe === "pause" && _n === "match");
  if (
    (J("match").classList.toggle("course", c && (Xt.on || Tt.on)),
    J("match").classList.toggle("far", c && bt.on),
    c || (J("trialgoal").hidden = !0),
    oe === "replay")
  )
    z.hud(U, Ft);
  else if (oe === "match") {
    if ((z.hud(U, Ft, ""), bt.on)) {
      let [h, d] = bt.shown();
      J("clock").innerHTML = `${h}<small>${d}</small>`;
    }
    if (Tt.on) {
      let [h, d] = Tt.shown();
      J("clock").innerHTML = `${h}<small>${d}</small>`;
    }
    ((J("trialgoal").hidden = !Sn.on),
      Sn.on && (J("trialgoal").textContent = Sn.shown()),
      Xt.on &&
        (J("clock").innerHTML =
          `${Xt.time}<small>\u25C6 ${Xt.left}${Xt.split ? ` <em class="${Xt.split.ahead ? "ahead" : "behind"}">${Xt.split.text}</em>` : ""}</small>`));
  } else
    ((J("p1").textContent = `${ce[Ie[0]].name} ${Math.floor(U.f[0].pct)}%`),
      (J("p2").textContent = `${ce[Ie[1]].name} ${Math.floor(U.f[1].pct)}%`));
  ui.draw((oe === "match" && !To.teaching) || oe === "online");
}
Wy();
g0();
await k0();
requestAnimationFrame(Xy);
// Adapter for the TypeScript entry point. Both local and network play use
// the same native simulation, input readers, cameras and results screen.
export const client = {
  bot: ({ fighter, rival, stage }) =>
    z.battle({ me: fighter, foeFighter: rival, foe: "bot4", stage, stocks: 3, time: 4 }),
  readSnapshot: () => ({
    mode: hu(),
    game: U,
    edge: Be[U.map].half,
    tally: vo.p,
    pending: Number(we.waiting()),
    paused: !!(globalThis.__pauseLoop || Ao || oe === "pause" || (oe === "practice" && da)),
    countdown: hu() === "match" ? Math.max(0, Qe) : U.lead || 0,
  }),
  testHarness:
    Ct.get("test") === "1"
      ? {
          freeze(value) {
            globalThis.__pauseLoop = value;
            on = so = 0;
          },
          motion(value) {
            gd(value);
            Au();
          },
          reset(scene, seed, fighters) {
            this.freeze(false);
            ki();
            Un.clear();
            Bt.clear();
            la.clear();
            J("totitle").click();
            if (scene === "menu") return;
            if (scene === "training") {
              [Ie[0], Ie[1]] = fighters;
              Ot = 2;
              Hr = f0 = Yr = fi = mu = 0;
              Kn = di = false;
              J("practice").click();
              U.frame = 0;
              return;
            }
            z.battle({
              me: fighters[0],
              foeFighter: fighters[1],
              foe: scene === "local" ? "p2" : "bot3",
              stage: 2,
              stocks: scene === "finish" ? 1 : 3,
              time: 4,
            });
            So = null;
            za = 0;
            Qe = -60;
            z.line(null);
            yi();
            if (scene !== "local") Gr = mn(3, seed);
            if (scene === "finish") Object.assign(U.f[1], { x: 6000, y: -5000, vx: 70 });
          },
        }
      : undefined,

  release: () => {
    $e = null;
  },
  launch: ({ fighter, rival, stage }) =>
    z.battle({
      me: fighter,
      foeFighter: rival,
      foe: "bot4",
      stage,
      stocks: 1,
      time: 1.5,
      blitz: true,
    }),
  audio: Ae,
  stages: Be,
  game: () => U,
  mode: () => oe,
  pause: my,
  before: riftHooks.before,
  async bring(fighters) {
    z.expect(ic(fighters, [[], []]), true);
    await we?.bring?.(fighters);
  },
  begin({ fighters, stage }, side, hooks) {
    We = null;
    Ie.length = 2;
    Ao = false;
    J("pause").hidden = true;
    $e = hooks;
    const names = fighters.map((id, i) => ce[id].name + (i === side ? " (You)" : " (Rival)"));
    riftHooks.begin({ names, stage, wear: [[], []], side });
  },
};
if (Ct.has("practice")) J("practice").click();
