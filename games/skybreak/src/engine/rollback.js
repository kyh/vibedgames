import { gb as newGame, hb as save, ib as hash, jb as step } from "./combat.js";
var withActionEvents = (e) => (t, n) => {
  let o = t.f.map((r) => r.st),
    a = t.f.map((r) => r.t);
  e(t, n);
  for (let r = 0; r < 2; r++) {
    let i = t.f[r];
    (i.st !== o[r] || i.t < a[r]) && t.events.push({ type: "act", who: r, st: i.st });
  }
};
var PACKET = { INPUT: 1 },
  INPUT_BYTES = 6,
  HEADER_BYTES = 21,
  AXIS_SCALE = 80,
  $a = Object.freeze({ x: 0, y: 0, cx: 0, cy: 0, b: 0 }),
  encodeAxis = (e) => {
    let t = Math.round((+e || 0) * AXIS_SCALE);
    return t > AXIS_SCALE ? AXIS_SCALE : t < -AXIS_SCALE ? -AXIS_SCALE : t;
  };
function quantize(e) {
  return e
    ? {
        x: encodeAxis(e.x) / AXIS_SCALE,
        y: encodeAxis(e.y) / AXIS_SCALE,
        cx: encodeAxis(e.cx) / AXIS_SCALE,
        cy: encodeAxis(e.cy) / AXIS_SCALE,
        b: (e.b | 0) & 65535,
      }
    : $a;
}
var sameInput = (e, t) =>
  e === t ||
  (!!e && !!t && e.x === t.x && e.y === t.y && e.cx === t.cx && e.cy === t.cy && e.b === t.b);
function writeInput(e, t, n) {
  (t.setInt8(n, encodeAxis(e.x)),
    t.setInt8(n + 1, encodeAxis(e.y)),
    t.setInt8(n + 2, encodeAxis(e.cx)),
    t.setInt8(n + 3, encodeAxis(e.cy)),
    t.setUint16(n + 4, (e.b | 0) & 65535, !0));
}
function readInput(e, t) {
  return {
    x: e.getInt8(t) / AXIS_SCALE,
    y: e.getInt8(t + 1) / AXIS_SCALE,
    cx: e.getInt8(t + 2) / AXIS_SCALE,
    cy: e.getInt8(t + 3) / AXIS_SCALE,
    b: e.getUint16(t + 4, !0),
  };
}
function pack(e) {
  let t = e.inputs || [],
    n = t.length,
    o = e.hashFrame ? String(e.hash ?? "") : "",
    a = o.length;
  if (n > 255) throw new RangeError(`too many inputs in one packet: ${n}`);
  if (a > 255) throw new RangeError(`hash too long: ${a}`);
  let r = new Uint8Array(HEADER_BYTES + a + INPUT_BYTES * n),
    i = new DataView(r.buffer);
  ((r[0] = 1),
    (r[1] = PACKET.INPUT),
    i.setUint32(2, (e.frame || 0) >>> 0, !0),
    i.setUint32(6, (e.known || 0) >>> 0, !0),
    i.setInt8(10, Math.max(-127, Math.min(127, Math.round(e.adv || 0)))),
    (r[11] = n),
    i.setUint32(12, (e.first || 0) >>> 0, !0),
    i.setUint32(16, (e.hashFrame || 0) >>> 0, !0),
    (r[20] = a));
  for (let l = 0; l < a; l++) r[HEADER_BYTES + l] = o.charCodeAt(l) & 255;
  let s = HEADER_BYTES + a;
  for (let l = 0; l < n; l++, s += INPUT_BYTES) writeInput(t[l], i, s);
  return r;
}
function unpack(e) {
  if ((e instanceof Uint8Array || (e = new Uint8Array(e)), e.length < 2))
    throw new RangeError("packet too short");
  let t = e[0],
    n = e[1];
  if (t !== 1 || n !== PACKET.INPUT) return { version: t, type: n };
  if (e.length < HEADER_BYTES) throw new RangeError("packet too short");
  let o = new DataView(e.buffer, e.byteOffset, e.byteLength),
    a = e[11],
    r = e[20];
  if (e.length !== HEADER_BYTES + r + INPUT_BYTES * a)
    throw new RangeError("packet length does not match its header");
  let i = "";
  for (let l = 0; l < r; l++) i += String.fromCharCode(e[HEADER_BYTES + l]);
  let s = new Array(a);
  for (let l = 0, u = HEADER_BYTES + r; l < a; l++, u += INPUT_BYTES) s[l] = readInput(o, u);
  return {
    version: t,
    type: n,
    frame: o.getUint32(2, !0),
    known: o.getUint32(6, !0),
    adv: o.getInt8(10),
    first: o.getUint32(12, !0),
    inputs: s,
    hashFrame: o.getUint32(16, !0),
    hash: i,
  };
}
var BUFFER_SIZE = 256,
  REDUNDANCY = 8,
  MAX_INPUTS = 64,
  MAX_ADVANCE = 127;
function makeRollback(e) {
  let { step: t, save: n, hash: o, state: a, side: r = 0, hashEvery: i = 60 } = e,
    s = e.load || n,
    { delay: l = 2, window: u = 8 } = e,
    c = e.syncEvery ?? 40,
    h = e.syncSamples ?? 20,
    d = e.syncMin ?? 2,
    f = e.syncMax ?? 8;
  if (typeof t != "function" || typeof n != "function" || typeof o != "function")
    throw new TypeError("makeRollback needs step, save and hash functions");
  if (a == null) throw new TypeError("makeRollback needs the starting state");
  if (r !== 0 && r !== 1) throw new RangeError("side must be 0 or 1");
  ((l = Math.max(0, Math.min(8, l | 0))), (u = Math.max(1, Math.min(BUFFER_SIZE - 32, u | 0))));
  let p = a,
    g = 0,
    w = () => new Int32Array(BUFFER_SIZE).fill(-1),
    S = new Array(BUFFER_SIZE),
    m = w(),
    T = new Array(BUFFER_SIZE),
    x = w(),
    k = new Array(BUFFER_SIZE),
    b = w(),
    v = new Array(BUFFER_SIZE),
    A = w(),
    j = new Array(BUFFER_SIZE),
    M = w(),
    E = -1,
    D = -1,
    R = -1,
    I = 0,
    q = 1 / 0,
    H = -1,
    ie = 0,
    te = 0,
    V = 0,
    re = [],
    ne = 0,
    Q = 0,
    Te = null,
    Ce = null,
    Z = -1 / 0,
    ae = null,
    ge = [],
    ue = [],
    pe = new Map(),
    xe = {
      rollbacks: 0,
      rolledFrames: 0,
      predicted: 0,
      stalls: { input: 0, window: 0, sync: 0 },
      sent: 0,
      received: 0,
      bad: 0,
      hashesCompared: 0,
    },
    be = (L, P) => {
      let W = L % BUFFER_SIZE;
      return m[W] === L ? !1 : ((S[W] = P), (m[W] = L), L > E && (E = L), !0);
    };
  for (let L = 0; L < l; L++) be(L, $a);
  function G(L) {
    for (let P = L - 1, W = Math.max(0, L - BUFFER_SIZE + 1); P >= W; P--) {
      let K = P % BUFFER_SIZE;
      if (x[K] === P) return T[K];
    }
    return $a;
  }
  function se(L) {
    let P = L % BUFFER_SIZE;
    ((v[P] = n(p)), (A[P] = L));
    let W = m[P] === L ? S[P] : $a,
      K,
      Y = !1;
    (x[P] === L ? (K = T[P]) : ((K = G(L)), (Y = !0), xe.predicted++),
      (k[P] = K),
      (b[P] = L),
      t(p, r === 0 ? [W, K] : [K, W]),
      (j[P] = Array.isArray(p.events) ? p.events : []),
      (M[P] = L),
      (g = L + 1));
  }
  function fe(L, P, W) {
    if (L <= 0 || L % i !== 0) return;
    let K = pe.get(L);
    (K || ((K = { local: void 0, remote: void 0 }), pe.set(L, K)),
      K[W] === void 0 &&
        ((K[W] = P),
        K.local !== void 0 &&
          K.remote !== void 0 &&
          (xe.hashesCompared++,
          K.local !== K.remote && !Te && (Te = { frame: L, local: K.local, remote: K.remote }))));
  }
  function he() {
    if (H >= 0) {
      (re.push(g - H), re.length > h && re.shift());
      let L = 0;
      for (let P of re) L += P;
      V = Math.max(-MAX_ADVANCE, Math.min(MAX_ADVANCE, Math.round(L / re.length)));
    }
    if ((ne++, Q === 0 && ne >= c && re.length >= h)) {
      let L = Math.floor((V - ie) / 2);
      L >= d && ((Q = Math.min(L, f)), (ne = 0), (re.length = 0));
    }
  }
  function y(L) {
    let P = Math.min(g - 1, D);
    for (let W = R + 1; W <= P; W++) {
      let K = W % BUFFER_SIZE;
      if ((ge.push(m[K] === W ? S[K] : $a), ue.push(x[K] === W ? T[K] : $a), M[K] === W))
        for (let Y of j[K]) L.events.push({ frame: W, ...Y });
    }
    for (P > R && (R = P); ;) {
      let W = I + i;
      if (W > g || W - 1 > D) break;
      let K = W === g ? p : A[W % BUFFER_SIZE] === W ? v[W % BUFFER_SIZE] : null;
      if (K) {
        let Y = String(o(K));
        ((Ce = { frame: W, hash: Y }), fe(W, Y, "local"));
      }
      I = W;
    }
    for (let W of pe.keys()) W < g - 20 * i && pe.delete(W);
  }
  function O() {
    let L = Math.min(te, E - REDUNDANCY + 1);
    L = Math.max(L, 0, E - MAX_INPUTS + 1);
    let P = [];
    for (let W = L; W <= E; W++) {
      let K = W % BUFFER_SIZE;
      m[K] !== W ? ((P.length = 0), (L = W + 1)) : P.push(S[K]);
    }
    return (
      xe.sent++,
      pack({
        frame: g,
        known: D + 1,
        adv: V,
        first: L,
        inputs: P,
        hashFrame: Ce ? Ce.frame : 0,
        hash: Ce ? Ce.hash : "",
      })
    );
  }
  function C(L, P) {
    let W = (L | 0) + l;
    return W < g ? !1 : be(W, quantize(P));
  }
  function $(L) {
    let P;
    try {
      P = L instanceof Uint8Array || L instanceof ArrayBuffer ? unpack(L) : L;
    } catch {
      return (xe.bad++, !1);
    }
    if (!P || P.version !== 1 || P.type !== PACKET.INPUT) return (xe.bad++, !1);
    (xe.received++, P.frame >= H && ((H = P.frame), (ie = P.adv)), P.known > te && (te = P.known));
    let W = P.inputs || [];
    for (let K = 0; K < W.length; K++) {
      let Y = P.first + K,
        le = Y % BUFFER_SIZE;
      Y <= g - BUFFER_SIZE + 16 ||
        x[le] === Y ||
        ((T[le] = W[K]),
        (x[le] = Y),
        Y < g && b[le] === Y && !sameInput(k[le], W[K]) && Y < q && (q = Y));
    }
    for (; x[(D + 1) % BUFFER_SIZE] === D + 1;) D++;
    return (P.hashFrame && fe(P.hashFrame, P.hash, "remote"), !0);
  }
  function B(L = 0) {
    let P = {
      frame: g,
      state: p,
      advanced: !1,
      stall: null,
      waiting: 0,
      rollback: 0,
      events: [],
      send: [],
      desync: Te,
    };
    if (Te) return ((P.stall = "desync"), P);
    if (q < g) {
      let K = q,
        Y = g,
        le = K % BUFFER_SIZE;
      if (A[le] !== K) throw new Error(`rollback: no snapshot for frame ${K}`);
      p = s(v[le]);
      for (let Le = K; Le < Y; Le++) se(Le);
      (xe.rollbacks++, (xe.rolledFrames += Y - K), (P.rollback = Y - K));
    }
    q = 1 / 0;
    let W = null;
    return (
      m[g % BUFFER_SIZE] !== g
        ? (W = "input")
        : g - (D + 1) >= u
          ? (W = "window")
          : Q > 0 && (Q--, (W = "sync")),
      W
        ? (xe.stalls[W]++, ae === null && (ae = L), (P.waiting = L - ae))
        : ((ae = null), se(g), (P.advanced = !0)),
      he(),
      y(P),
      (!W || L - Z >= 15) && (P.send.push(O()), (Z = L)),
      (P.stall = W),
      (P.frame = g),
      (P.state = p),
      (P.desync = Te),
      P
    );
  }
  return {
    local: C,
    remote: $,
    tick: B,
    state: () => p,
    frame: () => g,
    asks: () => m[(g + l) % BUFFER_SIZE] !== g + l,
    inputs: () => (r === 0 ? [ge, ue] : [ue, ge]),
    confirmed: () => Math.min(g, D + 1),
    hashAt: (L) => {
      let P = pe.get(L);
      return P && P.local !== void 0 ? P.local : null;
    },
    stats: () => ({
      frame: g,
      confirmed: Math.min(g, D + 1),
      locTop: E,
      remKnown: D,
      remoteFrame: H,
      localAdv: V,
      remoteAdv: ie,
      peerKnown: te,
      delay: l,
      window: u,
      side: r,
      desync: Te,
      ...xe,
      stalls: { ...xe.stalls },
    }),
  };
}

export { quantize, sameInput, INPUT_BYTES, writeInput, readInput, withActionEvents };

export function createRollback({ fighters, stage }, side) {
  return makeRollback({
    step: withActionEvents(step),
    save,
    load: save,
    hash,
    state: newGame(fighters, stage, { stocks: 3, time: 4 * 3600, lead: 210, scrap: true }),
    side,
    delay: 2,
    window: 8,
    hashEvery: 60,
  });
}
