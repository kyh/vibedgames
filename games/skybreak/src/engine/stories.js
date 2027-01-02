import "./runtime.js";
var ue = (c, r) => `${c.id}/${r.id}`,
  Y = (c) => c.chapters.flatMap((r) => r.cards.map((f) => ({ ...f, key: ue(r, f), chapter: r }))),
  j = (c, r) => r === null || (c.open ?? 99) <= r,
  R = (c, r) => c.facts.filter((f) => f.why.includes(r));
function ee(c, r) {
  let f = c.facts.filter((v) => r.facts.includes(v.id));
  return {
    who: new Set([r.chapter?.about, ...f.flatMap((v) => v.about)].filter(Boolean)),
    links: c.links.filter((v) => r.facts.includes(v.fact)),
  };
}
var W = [
    ["Long ago", -100],
    ["The star breaks", -7],
    ["The first weeks", -6.85],
    ["The years after", -1.5],
    ["Last year", -0.5],
    ["Today", 0],
    ["What comes", 99],
  ],
  te = (c) => W.findIndex(([, r]) => c <= r);
function J(c) {
  if (c > 0) return "Still to come";
  if (c === 0) return "Today";
  if (c <= -100) return "Long ago";
  let r = -c;
  if (r > 6.85) return "About seven years ago";
  let f = Math.round(r);
  return f <= 1
    ? "About a year ago"
    : `About ${["", "", "two", "three", "four", "five", "six", "seven"][f]} years ago`;
}
function oe(c, r, f = Y(c)) {
  let v = f.filter((u) => u.open === r),
    S = new Map();
  for (let u of c.facts)
    for (let [$, y] of u.hints || [])
      y === r && (u.open ?? 99) > r && (S.has($) || S.set($, []), S.get($).push(u));
  return { learn: v, clues: [...S].map(([u, $]) => ({ say: u, facts: $ })) };
}
function ne({
  store: c,
  save: r,
  tell: f = () => {},
  later: v = setTimeout,
  stop: S = clearTimeout,
}) {
  let u = "pf.lore.unsent",
    $ = new Map(),
    y = {},
    B = Promise.resolve();
  try {
    y = JSON.parse(c.getItem(u)) || {};
  } catch {}
  let C = () => {
      try {
        c.setItem(u, JSON.stringify(y));
      } catch {}
    },
    L = (h, b) => {
      (S($.get(h)),
        $.set(
          h,
          v(() => w(h), b),
        ));
    },
    w = (h) => (
      S($.get(h)),
      $.delete(h),
      (B = B.then(async () => {
        let b = y[h];
        if (b)
          try {
            (await r({ card: h, ...b }),
              y[h] === b && (delete y[h], C(), f(h, b.note ? "Saved. Thank you!" : "Saved.")));
          } catch (A) {
            (f(h, "Not saved yet. Your words are kept on this device, and I'll try again."),
              (A?.status >= 400 && A.status < 500) || L(h, 8e3));
          }
      }))
    );
  return {
    unsent: () => ({ ...y }),
    say(h, b, A = !1) {
      ((y[h] = { how: b.how || null, note: b.note || "" }), C(), A ? L(h, 1200) : w(h));
    },
    flush: () => Promise.all(Object.keys(y).map(w)),
  };
}
var t = (c, r, f) => {
    let v = document.createElement(c);
    return (r && (v.className = r), f !== void 0 && (v.textContent = f), v);
  },
  ae = (c, r) => {
    let f = document.createElementNS("http://www.w3.org/2000/svg", c);
    for (let [v, S] of Object.entries(r)) f.setAttribute(v, S);
    return f;
  },
  z = (c, r, f, v) => {
    let S = t("button", c, r);
    return ((S.type = "button"), (S.onclick = f), v && S.setAttribute("aria-label", v), S);
  },
  re = "pf.lore.at",
  xe = [
    ["story", "The Story"],
    ["map", "Map"],
    ["time", "Timeline"],
    ["seasons", "Seasons"],
    ["notes", "My Notes"],
    ["world", "All the Lore"],
  ],
  ge = `
#shell #lorescreen{width:min(1500px,96vw)}#loresay:empty{display:none}#loresay{font-size:18px;color:#d5dcff}
#loreroom{width:100%;max-width:100%;min-width:0;--line:#3a4680;--soft:#cdd6ff;font-size:17px;line-height:1.45;color:#eef1ff;text-align:left}#loreroom[hidden]{display:none}#loreroom *{box-sizing:border-box}
#shell #loreroom button{font-style:normal;text-shadow:none}#loreroom{-webkit-font-smoothing:antialiased}
#loreroom button{font:inherit;text-transform:none;letter-spacing:0;clip-path:none;cursor:pointer;min-height:0;transform:none}
#loreroom :is(b,th,strong,h4,summary){font-weight:600}
#loreroom p,#loreroom h3,#loreroom h4{margin:0}#shell #lorescreen #loreroom h3{font-size:26px;line-height:1.15;color:#fff;text-transform:none;letter-spacing:0;font-weight:600}#loreroom h4{font-size:17px;font-weight:600;color:var(--soft);margin:18px 0 6px}
.ltabs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}#loreroom .ltabs button{padding:9px 16px;border-radius:99px;background:#141c40;color:#dfe5ff;border:2px solid transparent;font-weight:600;font-size:16px}#loreroom .ltabs button[aria-pressed=true]{background:#4457c9;color:#fff}
.lcols{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(360px,1fr);gap:18px;align-items:start}
.lpanel{background:#0d1430f2;border-radius:16px;padding:18px 20px 20px;min-width:0}
.lmap{position:relative;background:radial-gradient(circle at 50% 44%,#26306a 0,#0d1430 60%);border-radius:16px;aspect-ratio:10/8.4;max-height:calc(100vh - 210px);width:100%;overflow:hidden}.lmap svg{position:absolute;inset:0;width:100%;height:100%}
.lmap line{stroke:#7f8fd8;stroke-width:2.5;vector-effect:non-scaling-stroke;transition:opacity .25s,stroke .25s}.lmap line.off{opacity:.12}.lmap line.on{stroke:#fff;stroke-width:4}.lmap line.closed{stroke-dasharray:5 7;opacity:.35}
#loreroom .lnode{position:absolute;transform:translate(-50%,-50%);background:none;border:0;padding:0;display:grid;justify-items:center;gap:3px;transition:opacity .25s;color:#fff}.lnode i{display:block;width:clamp(44px,7.4vmin,74px);aspect-ratio:1;border-radius:50%;border:3px solid var(--c);background:#18204a center/cover no-repeat;box-shadow:0 0 0 0 var(--c);transition:box-shadow .25s,width .25s}
.lnode.small i{width:clamp(36px,5.4vmin,54px);display:grid;place-items:center;font-style:normal;font-size:24px;color:var(--c)}.lnode span{font-size:16px;font-weight:600;line-height:1.1;background:#0a1029;color:#fff;border-radius:7px;padding:3px 8px 4px;max-width:150px;text-align:center}#shell #loreroom .lnode.small{opacity:1}.lnode.dimmed i{opacity:.35}.lnode.dimmed span{background:#0a1029b0;color:#c3cdf5}.lnode.lit i{box-shadow:0 0 22px 3px var(--c)}
#shell #lorescreen #loreroom .lnode.pad,#shell #lorescreen #loreroom .lnode:hover{background:none;color:#fff;outline:0!important}#loreroom .lnode.pad i{outline:4px solid #ffd23e;outline-offset:3px}#shell #lorescreen #loreroom .lnode.pad i{color:var(--c)!important}#shell #lorescreen #loreroom summary.pad :is(h3,span){color:#12142a}#loreroom .lnode.pad span{background:#ffd23e;color:#12142a}
#loreroom .llab{position:absolute;transform:translate(-50%,-50%);font-size:16px;font-weight:600;color:#fff;background:#2b3a86;border:0;border-radius:99px;padding:4px 11px;white-space:nowrap;transition:opacity .25s}.llab.off{opacity:0;pointer-events:none}
.lpic{display:block;width:100%;height:clamp(150px,30vh,380px);object-fit:cover;object-position:50% 30%;border-radius:12px;background:#18204a;margin-bottom:12px}
.lsay{font-size:20px;line-height:1.5;margin:8px 0 12px!important;color:#fff}.lsmall{font-size:16px;color:var(--soft)}
.ltag{display:table;font-size:16px;font-weight:600;border-radius:99px;padding:4px 12px;background:#17553f;color:#d2ffe9}.ltag.closed{background:#4b2f7d;color:#eadcff}
.lchaps{display:flex;gap:7px;overflow-x:auto;padding:3px 3px 10px;scrollbar-width:thin}#loreroom .lchaps button{flex:none;padding:6px 12px;border-radius:99px;background:#141c40;color:#dfe5ff;border:2px solid transparent;font-size:16px;font-weight:600}#loreroom .lchaps button[aria-pressed=true]{border-color:var(--c);color:#fff}
.lbar{height:6px;border-radius:9px;background:#1b2452;overflow:hidden;margin:2px 0 14px}.lbar i{display:block;height:100%;background:#6f86ff;transition:width .3s}
.lrow{display:flex;gap:9px;flex-wrap:wrap;align-items:center}#loreroom .lact{padding:11px 18px;border-radius:11px;background:#26326f;color:#fff;border:2px solid transparent;font-weight:600}#loreroom .lnext{background:#4457c9;flex:1;font-size:18px}#loreroom .lact[aria-pressed=true]{border-color:#fff}#loreroom .lact.good[aria-pressed=true]{background:#17694b}#loreroom .lact.bad[aria-pressed=true]{background:#8a3548}#shell #lorescreen #loreroom .lact:disabled{background:#1b2452;color:#b9c4f2;opacity:1}
.lcheck{margin-top:14px;padding-top:14px;border-top:1px solid #232d5e}.lcheck textarea{width:100%;margin-top:9px;font:inherit;font-size:16px;color:#fff;background:#141c40;border:2px solid #2d3873;border-radius:10px;padding:9px 11px;resize:vertical}
#loreroom .lfact{display:block;width:100%;text-align:left;padding:10px 13px;margin:0 0 7px;border-radius:11px;background:#161f47;color:#eef1ff;border:2px solid transparent;font-weight:500;font-size:16px;line-height:1.35}.lfact small{display:block;color:var(--soft);font-size:15px;margin-top:3px}.lfact.closed{border-left:5px solid #8a63d2!important}.lfact.now{border-left:5px solid #35a47b!important}
.lhead{display:flex;gap:14px;align-items:center;margin-bottom:10px}.lhead i{flex:none;width:74px;height:74px;border-radius:50%;border:3px solid var(--c);background:#18204a center/cover no-repeat;display:grid;place-items:center;font-style:normal;font-size:32px}
.lsecret{background:#2e1f52;border-radius:12px;padding:12px 15px;margin:12px 0}.lsecret b{color:#e6d6ff;font-size:16px;display:block}
.lcols{width:100%;min-width:0}.lknow{max-width:100%;min-width:0;display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 12px}#loreroom .lknow button{padding:6px 12px;border-radius:9px;background:#141c40;color:#dfe5ff;border:2px solid transparent;font-size:16px;font-weight:600}#loreroom .lknow button[aria-pressed=true]{background:#6a45b5;color:#fff}
.ltime{overflow:auto;scroll-padding:48px 0 0 100px;max-height:calc(100vh - 250px);border-radius:14px;background:#0d1430}.ltime table{border-collapse:separate;border-spacing:0}.ltime th{position:sticky;top:0;z-index:2;background:#151d45;font-size:15px;padding:10px 12px;text-align:left;min-width:176px;color:#fff}.ltime th:first-child,.ltime td:first-child{position:sticky;left:0;z-index:1;background:#151d45;min-width:0;width:92px;font-weight:600;color:color-mix(in srgb,var(--c) 55%,#fff)}.ltime th:first-child{z-index:3}.ltime td{vertical-align:top;padding:7px;border-top:1px solid #232d5e;font-size:16px}
#loreroom .ltime .lfact{font-size:16px;padding:8px 10px;margin-bottom:5px}#loreroom .lfact.dim{background:#10183a;color:#aab6ea}#loreroom .lfact.pick{border-color:#fff;background:#4457c9}#loreroom .lfact.cause{border-color:#ffb35c}#loreroom .lfact.effect{border-color:#5cc8ff}
.lseason{margin-bottom:16px}.lseason .lgrid{display:grid;grid-template-columns:1.2fr 1fr;gap:20px}.lseason ul{margin:0;padding:0;list-style:none}.lseason li{margin:0 0 7px;padding:9px 12px;border-radius:10px;background:#161f47;font-size:16px}.lseason li small{display:block;color:var(--soft);font-size:15px}
.lstat{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:16px}.lstat div{background:#161f47;border-radius:12px;padding:12px 15px}.lstat b{display:block;font-size:32px;line-height:1.1}.lask h3{font-size:20px!important;margin:3px 0 6px!important}.lask{background:#161f47;border-radius:12px;padding:14px 16px;margin-bottom:10px}
#shell #lorescreen #loreroom button.pad:not(.lnode){background:#ffd23e;color:#12142a}#shell #lorescreen #loreroom button.pad:not(.lnode) small{color:#2a2d4a}#loreroom button:focus-visible{outline:4px solid #ffd23e;outline-offset:2px}
@media(max-width:900px){.lcols{grid-template-columns:minmax(0,1fr);gap:12px}.lmap{aspect-ratio:10/8.6;max-height:none}.llab{display:none}.lcols.read .lmap{order:2}.lseason .lgrid,.lstat{grid-template-columns:1fr 1fr}.lseason .lgrid{grid-template-columns:1fr}.lpanel{padding:14px 15px 16px}.lpic{height:auto;aspect-ratio:16/9}.lknow{flex-wrap:nowrap;overflow-x:auto;padding:3px 3px 8px;margin-bottom:6px}.lknow>*{flex:none}.lknow,.ltabs{padding-left:12px;padding-right:12px}.lsay{font-size:18.5px}#loreroom .ltabs button{padding:8px 11px;font-size:16px}.ltime{max-height:60vh}.lnode span{font-size:14px;padding:2px 5px 3px;max-width:92px}.lcols.time .lpanel{order:-1}#shell #lorescreen{width:100vw;max-width:100vw}}
@media(max-height:480px){.lcols{grid-template-columns:1fr 1fr}.lmap{max-height:none}.lcols.read .lmap{order:0}.lpic{height:120px;aspect-ratio:auto}}`;
function ve(c, { story: r, said: f }, { save: v, world: S }) {
  if (!document.getElementById("lorecss")) {
    let e = t("style");
    ((e.id = "lorecss"), (e.textContent = ge), document.head.append(e));
  }
  let u = Y(r),
    $ = new Map(r.facts.map((e) => [e.id, e])),
    y = r.who,
    B = new Map(u.flatMap((e) => e.facts.map((o) => [o, e]))),
    C = r.questions || [],
    L = Object.keys(y).filter((e) => y[e].hero),
    w = "story",
    h = 0,
    b = null,
    A = [],
    P = null,
    be = Promise.resolve(),
    O = null;
  try {
    h = Math.max(
      0,
      u.findIndex((e) => e.key === localStorage.getItem(re)),
    );
  } catch {}
  let U = (e, o) => {
      let n = y[e];
      if (n.hero)
        ((o.style.backgroundImage = `url(assets/cast/${e}.jpg)`),
          (o.style.backgroundPosition = "50% 12%"));
      else if (n.face) {
        let [l, p, a] = n.face.split("|");
        ((o.style.backgroundImage = `url(assets/comics/${l}.webp)`),
          (o.style.backgroundPosition = p),
          (o.style.backgroundSize = a));
      } else o.textContent = n.x === 50 && n.y > 30 ? "\u2605" : "?";
      return (o.style.setProperty("--c", n.c), o);
    },
    V = (e) =>
      t(
        "span",
        `ltag${e ? " closed" : ""}`,
        e ? `Secret until ${r.seasons[e].split(":")[0]}` : "Players know this now",
      ),
    E = (e) => y[e].name,
    T = (e) => {
      (A.push({ tab: w, sel: b, at: h }),
        A.length > 60 && A.shift(),
        ({ tab: w = w, sel: b = b, at: h = h } = e),
        M(!0));
    },
    N = (e, o = "") => {
      let n = z(`lfact ${e.open ? "closed" : "now"} ${o}`, e.say, () =>
        T({ sel: { type: "fact", id: e.id }, tab: w === "time" ? "time" : "map" }),
      );
      return (
        w !== "time" &&
          n.append(
            t("small", "", `${J(e.at)} \xB7 ${e.open ? r.seasons[e.open] : "In the game now"}`),
          ),
        n
      );
    },
    F = (e, o) => {
      !o.how && !o.note ? delete f[e] : (f[e] = { ...o });
    },
    q = ne({ store: localStorage, save: v, tell: (e, o) => K(e, o) }),
    G = (e, o, n) => {
      (F(e, o), n && K(e, ""), q.say(e, o, n));
    };
  for (let [e, o] of Object.entries(q.unsent())) F(e, o);
  q.flush();
  let K = (e, o) => {
    for (let n of c.querySelectorAll("[data-say]")) n.dataset.say === e && (n.textContent = o);
  };
  function Q(e, o, n) {
    let l = t("div", "lcheck"),
      p = t("div", "lrow"),
      a = t("span", "lsmall"),
      s = t("textarea");
    ((a.dataset.say = e),
      a.setAttribute("aria-live", "polite"),
      (s.rows = 2),
      (s.maxLength = 600),
      (s.placeholder = "Write what you'd change, or what isn't clear"),
      s.setAttribute("aria-label", "Your note"),
      (s.value = f[e]?.note || ""));
    let x = [
        ["yes", o, "good"],
        ["no", n, "bad"],
      ].map(([d, m, i]) => {
        let k = z(`lact ${i}`, m, () => {
          let I = f[e]?.how === d;
          (G(e, { how: I ? null : d, note: s.value.trim() }), g());
        });
        return ((k.dataset.how = d), k);
      }),
      g = () => x.forEach((d) => d.setAttribute("aria-pressed", f[e]?.how === d.dataset.how));
    for (let d of [!0, !1])
      s[d ? "oninput" : "onchange"] = () =>
        G(e, { how: f[e]?.how || null, note: d ? s.value : s.value.trim() }, d);
    return ((s.onkeydown = (d) => d.stopPropagation()), g(), p.append(...x, a), l.append(p, s), l);
  }
  let _ = () => {
    let e = t("div", "lknow");
    return (
      e.append(t("span", "lsmall", "What players know:")),
      [null, ...r.seasons.keys()].forEach((o) => {
        let n = z(
          "",
          o === null ? "The whole truth" : o === 0 ? "Now" : `After Season ${o}`,
          () => {
            ((P = o), M());
          },
        );
        (n.setAttribute("aria-pressed", P === o), e.append(n));
      }),
      e
    );
  };
  function D(e) {
    let o = t("div", "lmap"),
      n = ae("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true" });
    o.append(n);
    for (let l of r.links) {
      let p = y[l.a],
        a = y[l.b],
        s = $.get(l.fact),
        x = j(s, P),
        g = e?.links.includes(l),
        d = e && !g;
      n.append(
        ae("line", {
          x1: p.x,
          y1: p.y,
          x2: a.x,
          y2: a.y,
          class: `${g ? "on" : d ? "off" : ""} ${x ? "" : "closed"}`,
        }),
      );
      let m = z(
        `llab ${d || !x || (!e && !g) ? "off" : ""}`,
        l.say,
        () => T({ tab: "map", sel: { type: "fact", id: l.fact } }),
        `${E(l.a)} and ${E(l.b)}: ${l.say}`,
      );
      ((m.tabIndex = -1),
        (m.style.left = `${(p.x + a.x) / 2}%`),
        (m.style.top = `${(p.y + a.y) / 2}%`),
        o.append(m));
    }
    for (let [l, p] of Object.entries(y)) {
      let a = z(
        `lnode ${p.hero ? "" : "small"} ${e ? (e.who.has(l) ? "lit" : "dimmed") : ""}`,
        void 0,
        () => T({ tab: "map", sel: { type: "who", id: l } }),
        p.name,
      );
      ((a.style.left = `${p.x}%`),
        (a.style.top = `${p.y}%`),
        a.style.setProperty("--c", p.c),
        a.append(U(l, t("i")), t("span", "", p.name)),
        o.append(a));
    }
    return o;
  }
  function le() {
    let e = u[h],
      o = t("div", "lpanel"),
      n = t("div", "lchaps"),
      l = t("div", "lbar"),
      p = t("i");
    try {
      localStorage.setItem(re, e.key);
    } catch {}
    for (let k of r.chapters) {
      let I = z("", k.name, () => {
        ((h = u.findIndex((he) => he.chapter.id === k.id)), M(!0));
      });
      (I.setAttribute("aria-pressed", k.id === e.chapter.id),
        I.style.setProperty("--c", y[k.about].c),
        n.append(I));
    }
    ((p.style.width = `${(100 * (h + 1)) / u.length}%`), l.append(p));
    let a = t("img", "lpic");
    ((a.src = `assets/comics/${e.pic}.webp`), (a.alt = ""));
    let s = t("div", "lrow"),
      x = z("lact", "Previous", () => {
        (h--, M(!0));
      }),
      g = z("lact lnext", h === u.length - 1 ? "See my notes" : "Next", () => {
        h === u.length - 1 ? T({ tab: "notes" }) : (h++, M(!0));
      });
    ((x.disabled = !h), (g.dataset.first = ""), s.append(x, g));
    let d = t("details"),
      m = t("summary", "lsmall", "What this rests on, and what it leads to");
    (d.append(m, ...e.facts.map((k) => N($.get(k)))), (d.style.marginTop = "12px"));
    let i = C.filter((k) => k.card === e.key).map(H);
    return (
      o.append(
        n,
        l,
        a,
        t("p", "lsmall", `${e.chapter.name} \xB7 ${h + 1} of ${u.length}`),
        t("h3", "", e.title),
        t("p", "lsay", e.say),
        V(e.open),
        Q(e.key, "Makes sense", "Confusing"),
        ...i,
        d,
      ),
      (s.style.margin = "14px 0"),
      o.insertBefore(s, o.children[7]),
      o
    );
  }
  function H(e) {
    let o = t("div", "lask");
    return (
      (o.style.marginTop = "14px"),
      o.append(
        t("span", "lsmall", "Still open"),
        t("h3", "", e.ask),
        t("p", "", `My suggestion: ${e.maybe}`),
        Q(`q/${e.id}`, "Take it", "Something else"),
      ),
      o
    );
  }
  function se(e) {
    let o = y[e],
      n = t("div", "lpanel"),
      l = t("div", "lhead"),
      p = t("div"),
      a = r.facts.filter((i) => i.about.includes(e)).sort((i, k) => i.at - k.at),
      s = a.filter((i) => j(i, P)),
      x = a.filter((i) => !j(i, P));
    (p.append(t("h3", "", o.name), t("p", "lsmall", o.world ? `From ${o.world}` : "")),
      l.append(U(e, t("i")), p),
      l.style.setProperty("--c", o.c),
      n.append(l, t("p", "lsay", o.is)));
    let g = r.facts.find((i) => i.secret === e);
    if (o.secret) {
      let i = t("div", "lsecret");
      (i.append(
        t("b", "", g ? `The secret \xB7 comes out in ${r.seasons[g.open]}` : "The secret"),
        t("span", "", o.secret),
      ),
        n.append(i));
    }
    let d = r.chapters.find((i) => i.about === e);
    d &&
      n.append(
        z("lact", `Read ${o.hero ? `${o.name}'s` : "this"} story`, () =>
          T({ tab: "story", at: u.findIndex((i) => i.chapter === d) }),
        ),
      );
    let m = r.links.filter((i) => i.a === e || i.b === e);
    if (m.length) {
      n.append(t("h4", "", "Tied to"));
      for (let i of m) {
        let k = i.a === e ? i.b : i.a,
          I = z(`lfact ${j($.get(i.fact), P) ? "now" : "closed"}`, E(k), () =>
            T({ sel: { type: "fact", id: i.fact } }),
          );
        (I.append(t("small", "", $.get(i.fact).say)), n.append(I));
      }
    }
    return (
      n.append(
        t("h4", "", P === null ? "Everything that happened, in order" : "What players know"),
      ),
      n.append(...s.map((i) => N(i))),
      s.length || n.append(t("p", "lsmall", "Nothing yet.")),
      x.length && n.append(t("h4", "", "Still hidden from players"), ...x.map((i) => N(i))),
      n
    );
  }
  function X(e) {
    let o = t("div", "lpanel"),
      n = t("div", "lrow"),
      l = B.get(e.id),
      p = R(r, e.id);
    for (let a of e.about) {
      let s = z("lact", E(a), () => T({ tab: "map", sel: { type: "who", id: a } }));
      ((s.style.padding = "6px 13px"), (s.style.borderColor = y[a].c), n.append(s));
    }
    if (
      (o.append(t("p", "lsmall", J(e.at)), t("p", "lsay", e.say), V(e.open)),
      (n.style.marginTop = "12px"),
      o.append(n),
      e.why.length
        ? o.append(t("h4", "", "Because"), ...e.why.map((a) => N($.get(a))))
        : o.append(t("h4", "", "This is a beginning. Nothing comes before it.")),
      p.length && o.append(t("h4", "", "And so"), ...p.map((a) => N(a))),
      e.knows &&
        o.append(
          t("h4", "", "Who in the story knows"),
          t("p", "", e.knows.map((a) => E(a.split("@")[0])).join(", ")),
        ),
      e.hints)
    ) {
      o.append(t("h4", "", "Clues players can find first"));
      let a = t("ul");
      for (let [s, x] of e.hints)
        a.append(
          t(
            "li",
            "",
            `${s[0].toUpperCase()}${s.slice(1)} (${x ? `season ${x}` : "before season 1"})`,
          ),
        );
      ((a.style.cssText = "margin:0;padding-left:20px"), o.append(a));
    }
    if (l) {
      let a = z("lact", `Read the card "${l.title}"`, () => T({ tab: "story", at: u.indexOf(l) }));
      ((a.style.marginTop = "16px"), o.append(a));
    }
    return o;
  }
  function ie() {
    let e = t("div", "lpanel");
    e.append(
      t("h3", "", "Tap somebody"),
      t("p", "lsay", "You'll see who they are, their secret, and how they're tied to the others."),
    );
    let o = t("div", "lrow");
    for (let n of Object.keys(y)) {
      let l = z("lact", E(n), () => T({ sel: { type: "who", id: n } }));
      ((l.style.borderColor = y[n].c), (l.style.padding = "8px 14px"), o.append(l));
    }
    return (e.append(o), e);
  }
  let pe = (e) => {
    if (!e) return null;
    if (e.type === "fact") {
      let n = $.get(e.id);
      return { who: new Set(n.about), links: r.links.filter((l) => l.fact === e.id) };
    }
    let o = r.links.filter((n) => n.a === e.id || n.b === e.id);
    return { who: new Set([e.id, ...o.flatMap((n) => [n.a, n.b])]), links: o };
  };
  function Z() {
    let e = t("div", "ltime"),
      o = t("table"),
      n = t("tr"),
      l = b?.type === "fact" ? $.get(b.id) : null,
      p = l ? R(r, l.id) : [];
    (n.append(t("th", "", ""), ...W.map(([a]) => t("th", "", a))), o.append(n));
    for (let a of ["star", ...L, null]) {
      let s = r.facts.filter((d) => (d.about.find((i) => i === "star" || y[i].hero) || null) === a);
      if (!s.length) continue;
      let x = t("tr"),
        g = t("td", "", a ? E(a) : "Others");
      (g.style.setProperty("--c", a ? y[a].c : "#fff"),
        x.append(g),
        W.forEach((d, m) => {
          let i = t("td");
          for (let k of s.filter((I) => te(I.at) === m))
            i.append(
              N(
                k,
                `${j(k, P) ? (l ? (k === l ? "pick" : l.why.includes(k.id) ? "cause" : p.includes(k) ? "effect" : "dim") : "") : "dim"}`,
              ),
            );
          x.append(i);
        }),
        o.append(x));
    }
    return (e.append(o), e);
  }
  function de() {
    return r.seasons.map((e, o) => {
      let n = t("div", "lpanel lseason"),
        l = t("div", "lgrid"),
        { learn: p, clues: a } = oe(r, o, u),
        s = t("div"),
        x = t("div"),
        g = t("ul");
      s.append(t("h4", "", "Players learn"));
      for (let d of p)
        s.append(
          z(`lfact ${o ? "closed" : "now"}`, d.title, () => T({ tab: "story", at: u.indexOf(d) })),
        );
      (p.length || s.append(t("p", "lsmall", "Nothing new.")),
        x.append(t("h4", "", "New clues for later")));
      for (let d of a) {
        let m = t("li", "", `${d.say[0].toUpperCase()}${d.say.slice(1)}`);
        (m.append(
          t(
            "small",
            "",
            `Points to season ${[...new Set(d.facts.map((i) => i.open))].sort().join(" and ")}`,
          ),
        ),
          g.append(m));
      }
      if ((x.append(a.length ? g : t("p", "lsmall", "None.")), l.append(s, x), o))
        n.append(t("h3", "", e), l);
      else {
        let d = t("details"),
          m = t("summary");
        (m.append(t("h3", "", e), t("span", "lsmall", ` ${p.length} cards and ${a.length} clues`)),
          (m.style.cssText = "cursor:pointer"),
          (m.firstChild.style.display = "inline"),
          d.append(m, l),
          n.append(d));
      }
      return n;
    });
  }
  function ce() {
    let e = u.filter((s) => f[s.key]?.how === "yes").length,
      o = u.filter((s) => f[s.key]?.how === "no" || f[s.key]?.note),
      n = u.filter((s) => !f[s.key]),
      l = t("div", "lstat");
    for (let [s, x] of [
      [e, "make sense to you"],
      [o.length, "confusing, or with a note"],
      [n.length, "not checked yet"],
      [C.filter((g) => !f[`q/${g.id}`]).length, "open questions"],
    ]) {
      let g = t("div");
      (g.append(t("b", "", String(s)), t("span", "lsmall", x)), l.append(g));
    }
    let p = t("div", "lpanel"),
      a = (s) => {
        let x = z("lfact", s.title, () => T({ tab: "story", at: u.indexOf(s) }));
        return (x.append(t("small", "", f[s.key]?.note || s.chapter.name)), x);
      };
    return (
      p.append(l),
      n.length &&
        p.append(
          z(
            "lact lnext",
            e + o.length ? "Go on with the next card" : "Start with the first card",
            () => T({ tab: "story", at: u.indexOf(n[0]) }),
          ),
        ),
      C.length && p.append(t("h4", "", "Questions the story still leaves open"), ...C.map(H)),
      o.length && p.append(t("h4", "", "Your marks and notes"), ...o.map(a)),
      p.append(
        t("h4", "", "What the computer checks by itself"),
        t(
          "p",
          "",
          `${r.facts.length} facts, no contradictions. Every cause comes before what it causes, nobody uses something they can't know, each shard is only in one place, each hero has exactly one main secret, every secret has at least two clues before it comes out, and nothing gives a later secret away.`,
        ),
      ),
      p
    );
  }
  function fe() {
    if (O) return (O.start(), O.box);
    let e = t("div");
    return (
      e.append(t("p", "lsmall", "Loading...")),
      Promise.all([import("./world.js"), S()])
        .then(([{ makeWorld: o }, n]) => {
          for (let [l, p] of Object.entries(q.unsent()))
            l.startsWith("w/") &&
              (p.note ? (n.said[l.slice(2)] = { note: p.note }) : delete n.said[l.slice(2)]);
          ((O = { box: e, ...o(e, n, { say: (l, p, a) => q.say(l, { note: p }, a) }) }), O.start());
        })
        .catch((o) =>
          e.replaceChildren(
            t(
              "p",
              "lsmall",
              o?.error === "no-world"
                ? "There is nothing here yet."
                : "The lore didn't load. Try again in a moment.",
            ),
            z("lact", "Try again", () => M(!0)),
          ),
        ),
      e
    );
  }
  function M(e) {
    let o = t("div", "ltabs");
    for (let [d, m] of xe) {
      let i = z("", m, () => {
        w !== d && T({ tab: d, sel: d === "time" && b?.type !== "fact" ? null : b });
      });
      (i.setAttribute("aria-pressed", w === d),
        (i.dataset.tab = d),
        w === d && !["story", "world"].includes(d) && (i.dataset.first = ""),
        o.append(i));
    }
    let n = (d, ...m) => {
        let i = t("div", `lcols ${d}`);
        return (i.append(...m), i);
      },
      l = document.activeElement?.closest?.("#loreroom") && document.activeElement.className,
      p;
    if (w === "story") {
      let d = u[h],
        m = ee(r, d);
      p = [n("read", D(m), le())];
    } else
      w === "map"
        ? (p = [_(), n("", D(pe(b)), b ? (b.type === "who" ? se(b.id) : X($.get(b.id))) : ie())])
        : w === "time"
          ? (p = [
              _(),
              ...(b?.type === "fact"
                ? [n("time", Z(), X($.get(b.id)))]
                : [
                    t("p", "lsmall", "Tap anything to see what caused it and what it led to."),
                    Z(),
                  ]),
            ])
          : (p = w === "seasons" ? de() : w === "world" ? [fe()] : [ce()]);
    let a = c.querySelector(".ltime"),
      s = a?.scrollLeft || 0,
      x = a?.scrollTop || 0;
    c.replaceChildren(o, ...p);
    let g = c.querySelector(".ltime");
    if (
      (g && ((g.scrollLeft = s), (g.scrollTop = x)),
      c
        .querySelector(".lchaps [aria-pressed=true]")
        ?.scrollIntoView({ block: "nearest", inline: "center" }),
      e && w !== "time")
    ) {
      let d = document.getElementById("shell"),
        m = w === "map" && b && innerWidth <= 900 && c.querySelector(".lpanel");
      m ? m.scrollIntoView({ block: "start" }) : (d.scrollTop = 0);
    }
    l === "lact lnext" && c.querySelector(".lnext")?.focus({ preventScroll: !0 });
  }
  return {
    start: () => M(!0),
    back() {
      if (w === "world" && O?.back()) return !0;
      let e = A.pop();
      return e ? (({ tab: w, sel: b, at: h } = e), M(!0), !0) : !1;
    },
  };
}
export { ve as makeRoom };
