import { asset } from "./asset";
const portable = Boolean(window.riftFiles);
import { MultiplayerClient, FixedRate, Interpolator, lerp } from "@vibedgames/multiplayer";
import { attachDomGamepad } from "@vibedgames/gamepad/dom";
import { notifyGameStarted, setPauseHandlers } from "@repo/embed";
import { publishDiagnostics } from "@vibedgames/playtest";
import { fresh, step, ai, skills, perks } from "./sim";
const $ = (s) => document.querySelector(s),
  options = $("#options"),
  menu = $("main"),
  hud = $("#hud"),
  panel = $("aside");
let view, error;
const assets = import("./view")
  .then((v) => (view = v))
  .catch((e) => {
    error = e;
    console.error(e);
  });
const pad = attachDomGamepad({ buttons: [] });
let ambience,
  output,
  ctx,
  master,
  buffer = {},
  mute = false;
function audio() {
  if (ctx) {
    ctx.resume();
    return;
  }
  ctx = new AudioContext();
  master = ctx.createDynamicsCompressor();
  output = ctx.createGain();
  master.connect(output).connect(ctx.destination);
  ambience = ctx.createGain();
  ambience.gain.value = playing ? 0.1 : 0;
  ambience.connect(master);
  fetch(asset("wind.mp3"))
    .then((r) => r.arrayBuffer())
    .then((b) => ctx.decodeAudioData(b))
    .then((b) => {
      const wind = ctx.createBufferSource();
      wind.buffer = b;
      wind.loop = true;
      wind.connect(ambience);
      wind.start();
    });
  for (let n of [...skills, "hit", "strike", "ko", "burn", "return"])
    fetch(asset(n + ".mp3"))
      .then((r) => r.arrayBuffer())
      .then((b) => ctx.decodeAudioData(b))
      .then((b) => (buffer[n] = b));
}
addEventListener("pointerdown", audio, { once: true });
addEventListener("keydown", audio, { once: true });
function sound(n, v) {
  if (mute || !buffer[n]) return;
  let src = ctx.createBufferSource(),
    gain = ctx.createGain();
  src.buffer = buffer[n];
  src.playbackRate.value = 0.95 + Math.random() * 0.1;
  gain.gain.value = v * (n === "flare" ? 0.34 : n === "return" ? 1 : 0.64);
  src.connect(gain).connect(master);
  src.start();
}
function volume() {
  $("#mute").innerHTML =
    '<svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><path d="M2 9H6L12 4V20L6 15H2Z ' +
    (mute ? "M16 9L22 15M22 9L16 15" : "M16 8Q20 12 16 16M19 5Q26 12 19 19") +
    '"/></svg>';
}
volume();
$("#mute").onclick = () => {
  audio();
  mute = !mute;
  output.gain.setTargetAtTime(mute ? 0 : 1, ctx.currentTime, 0.02);
  volume();
};
let state = fresh(),
  net = null,
  me = 0,
  playing = false,
  paused = false,
  pick = -1,
  yaw = 0,
  phase = "",
  epoch = 0,
  room,
  remote = {},
  cycle = 0,
  seats = [],
  online = false;
const button = (id, label, c = "") =>
  '<button class="' + c + '" id="' + id + '">' + label + "</button>";
function panelText(title, html) {
  panel.hidden = false;
  panel.innerHTML = "<article><h2>" + title + "</h2>" + html + "</article>";
}
function home() {
  if (ambience) ambience.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
  seats = [];
  epoch++;
  net?.destroy();
  net = null;
  playing = online = paused = false;
  panel.hidden = hud.hidden = true;
  menu.hidden = false;
  if (!portable) history.replaceState(null, "", location.pathname);
  options.innerHTML =
    button("online", "Create online match", "primary") +
    button("solo", "Practice vs AI") +
    (portable ? button("join", "Join with code") : "") +
    button("help", "How to play", "light");
  $("#online").onclick = () => connect(crypto.randomUUID());
  if (portable)
    $("#join").onclick = () => {
      const code = prompt("Paste your friend's match code")?.trim();
      if (!code) return;
      if (/^[a-z0-9-]{1,50}$/i.test(code)) connect(code);
      else alert("Invalid match code");
    };
  $("#solo").onclick = solo;
  $("#help").onclick = help;
}
function help() {
  panelText(
    "Eight-player arena",
    "<p>Last fighter standing wins the round. Win three rounds to take the match. Knock rivals into lava. Lower health means longer launches. Dash back to safety before the ring closes.</p><p>Drag or use <strong>WASD</strong> to move. Press <strong>R</strong> or tap Target to switch rivals. Strafe to evade shots.</p><p><strong>Click / F</strong> · Hold to cast Flares<br><strong>Space</strong> · Dash in your movement direction<br><strong>Q</strong> · Nova repels foes and reflects bolts<br><strong>E</strong> · Storm strikes the marked area</p><p>On touch, press the spell icons. Pick an upgrade after each round.</p>" +
      button("close", "Back"),
  );
  $("#close").onclick = () => (panel.hidden = true);
}
function begin() {
  playing = true;
  paused = false;
  hud.hidden = false;
  panel.hidden = menu.hidden = true;
  phase = "";
  pick = -1;
  cycle = state.p[me].cycle;
  burnTime = -1;
  view.reset();
  ambience?.gain.setTargetAtTime(0.1, ctx.currentTime, 0.5);
  notifyGameStarted();
}
async function load() {
  let ticket = ++epoch;
  if (navigator.userActivation?.isActive) audio();
  options.innerHTML = "<small>Opening the rift…</small>";
  await assets;
  if (error) {
    options.innerHTML = "3D graphics unavailable. Enable WebGL and reload.";
    return false;
  }
  return epoch === ticket;
}
async function solo() {
  if (!(await load())) return;
  state = fresh();
  me = 0;
  online = false;
  begin();
}
const rate = new FixedRate(25);
function blend(a, b, k) {
  if (a.round !== b.round || a.phase !== b.phase) return b;
  function move(p, q) {
    return q ? { ...p, x: lerp(p.x, q.x, k), z: lerp(p.z, q.z, k) } : p;
  }
  return {
    ...a,
    p: a.p.map((p, i) => move(p, b.p[i])),
    shots: a.shots.map((p) =>
      move(
        p,
        b.shots.find((q) => p.id === q.id),
      ),
    ),
  };
}
let interp,
  lastPacket = 0;
function waiting(label) {
  ambience?.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
  playing = false;
  paused = false;
  menu.hidden = false;
  hud.hidden = panel.hidden = true;
  options.innerHTML =
    '<small id="status">' +
    label +
    "</small>" +
    button("copy", portable ? "Copy match code" : "Copy invite link", "primary") +
    '<button class="primary" hidden id="start">Start match</button>' +
    button("back", "Back");
  $("#start").onclick = () => {
    if (net?.isHost && net.connectionStatus === "connected") {
      seats = [net.playerId, ...active().filter((x) => x !== net.playerId)].slice(0, 8);
      me = 0;
      authority = net.playerId;
      serial = Date.now();
      state = fresh();
      remote = {};
      begin();
    }
  };
  $("#copy").onclick = async (e) => {
    try {
      await navigator.clipboard.writeText(portable ? room : location.href);
      e.target.textContent = portable ? "Code copied" : "Link copied";
    } catch {
      prompt(portable ? "Match code" : "Invite link", portable ? room : location.href);
    }
  };
  $("#back").onclick = home;
}
async function connect(id) {
  if (!(await load())) return;
  room = id;
  authority = null;
  latest = null;
  serial = 0;
  online = true;
  if (!portable) history.replaceState(null, "", "?room=" + id);
  waiting("Connecting…");
  interp = new Interpolator({ lerp: blend, delayMs: 65, maxExtrapolateMs: 50 });
  net = new MultiplayerClient({
    host: "https://party.vibedgames.com",
    party: "vg-server",
    room: "riftveil-ffa-" + id,
    maxPlayers: 8,
    fallbackMs: 7500,
    onEvent: (type, data, from) => {
      if (!net || from === net.playerId) return;
      if (type === "input" && net.isHost && net.players[from]) {
        if (!seats.includes(from) || !data) return;
        remote[from] = {
          input: { x: data.x, z: data.z, keys: data.keys, pick: data.pick, cycle: data.cycle },
          stamp: performance.now(),
        };
      } else if (type === "world" && from === net.hostId && !net.isHost) {
        lastPacket = performance.now();
        if (net.room.includes("~")) return;
        if (authority !== from) {
          authority = from;
          interp.clear();
          phase = "";
        }
        latest = data.s;
        seats = data.seats;
        const seat = seats.indexOf(net.playerId);
        if (seat < 0) return;
        if (!playing || data.serial !== serial || me !== seat) {
          serial = data.serial;
          interp.clear();
          me = seat;
          state = data.s;
          begin();
        }
        interp.push(data.t, data.s);
      }
    },
  });
}
let serial = 0,
  burnTime = -1,
  authority = null,
  latest = null;
function active() {
  return Object.values(net.players)
    .filter((p) => p.connected !== false)
    .map((p) => p.id);
}
function network(dt, input) {
  const connected = active();
  if (net.room.includes("~") || net.connectionStatus !== "connected" || !net.hostId) {
    if (playing) waiting("Reconnecting…");
    $("#start").hidden = true;
    $("#status").textContent = net.room.includes("~")
      ? "Room full · Try another match"
      : net.connectionStatus === "offline"
        ? "Relay unavailable · Try practice"
        : "Connecting…";
    return;
  }
  if (
    net.isHost &&
    seats.includes(net.playerId) &&
    serial &&
    (!playing || authority !== net.playerId)
  ) {
    if (authority !== net.playerId && latest) state = latest;
    me = seats.indexOf(net.playerId);
    authority = net.playerId;
    remote = {};
    phase = "";
    interp.clear();
    if (!playing) begin();
  }
  if (!playing) {
    $("#start").hidden = !net.isHost;
    $("#status").textContent =
      connected.length +
      " / 8 players · " +
      (net.isHost ? "Bots fill empty slots" : "Waiting for host");
  }
  if (net.isHost && playing) {
    // Preserve seats until someone joins. Bots cover disconnected fighters.
    for (const id of connected) {
      if (seats.includes(id)) continue;
      const vacant = seats.findIndex((x) => !net.players[x]);
      if (seats.length < 8) seats.push(id);
      else if (vacant >= 0) seats[vacant] = id;
    }
    if (rate.due(dt * 1000)) {
      const world = {
        serial,
        seats,
        s: { ...state, events: state.events.slice(-12) },
        t: performance.now(),
      };
      net.sendEvent(
        "world",
        JSON.parse(
          JSON.stringify(world, (_, v) =>
            typeof v === "number" ? Math.round(v * 1000) / 1000 : v,
          ),
        ),
        { except: net.playerId },
      );
    }
  } else if (!net.isHost && playing) {
    if (rate.due(dt * 1000)) {
      net.sendToHost("input", input);
      taps = {};
    }
    state = interp.sample() ?? state;
    if (performance.now() - lastPacket > 4000) waiting("Waiting for host…");
  }
}
function pause() {
  if (!playing || ["end", "pick", "draw"].includes(state.phase)) return;
  paused = !paused;
  if (!paused) {
    panel.hidden = true;
    return;
  }
  panelText(
    online ? "Match continues online" : "Paused",
    "<p>Move with WASD · Hold F to fire<br>Space to dash · Q to reflect · E for lightning</p>" +
      button("resume", "Resume", "primary") +
      button("quit", "Leave match"),
  );
  $("#resume").onclick = pause;
  $("#quit").onclick = home;
}
setPauseHandlers({
  escapePauses: () => false,
  onPause: () => !paused && pause(),
  onResume: () => paused && pause(),
});
$("#pause").onclick = pause;
let keys = {},
  taps = {},
  touch = {};
const codes = ["KeyF", "Space", "KeyQ", "KeyE"];
const icons = [
  "M4 23L17 6C27 -1 36 13 25 20L9 29 13 22ZM17 14A5 5 0 1 0 27 14A5 5 0 1 0 17 14",
  "M3 9L17 15 3 28 27 15 12 5M3 16H10M20 5L31 15 19 24",
  "M16 1L20 11 31 16 20 20 16 31 12 20 1 16 12 11ZM8 6L5 10M24 6L27 10M5 22L8 26M24 26L27 22",
  "M19 1L5 19H15L11 31 27 11H17Z",
];
const buttons = skills.map((name, i) => {
  let b = document.createElement("button");
  b.style.color = ["#86f8ff", "#ffdb8e", "#96baff", "#d8a2ff"][i];
  b.innerHTML =
    "<span>" +
    ["F / LMB", "Space", "Q", "E"][i] +
    '</span><svg viewBox="0 0 32 32"><path stroke="currentColor" stroke-width="2" fill="none" d="' +
    icons[i] +
    '"/></svg>' +
    name +
    "<u></u>";
  b.onpointerdown = (e) => {
    b.setPointerCapture(e.pointerId);
    touch[i] = taps[i] = true;
  };
  b.onlostpointercapture = () => (touch[i] = false);
  $("#spells").append(b);
  return b.lastChild;
});
$("#target").onclick = () => cycle++;
onkeydown = (e) => {
  if (e.repeat) return;
  if (e.code === "KeyR" && playing) cycle++;
  keys[e.code] = true;
  taps[codes.indexOf(e.code)] = true;
  if (e.code === "Escape") {
    if (playing) pause();
    else panel.hidden = true;
  }
  if (e.code === "KeyM") $("#mute").click();
  if (e.code === "Space" && playing) e.preventDefault();
};
onkeyup = (e) => (keys[e.code] = false);
onpointerdown = (e) => {
  if (e.target === $("#world") && e.button === 0 && e.pointerType === "mouse")
    keys.mouse = taps[0] = true;
};
onpointerup = () => (keys.mouse = false);
onblur = () => {
  keys = {};
  touch = {};
  taps = {};
  if (!online && !paused) pause();
};
function controls() {
  pad.update();
  let stick = pad.getStick();
  let x = +!!keys.KeyD - !!keys.KeyA,
    z = +!!keys.KeyS - !!keys.KeyW;
  if (stick.active && !stick.inDeadZone) {
    x = stick.dx / 55;
    z = stick.dy / 55;
  }
  if (paused || !playing) return {};
  return {
    x: x * Math.cos(yaw) - z * Math.sin(yaw),
    z: x * Math.sin(yaw) + z * Math.cos(yaw),
    pick,
    cycle,
    keys: codes.map((k, i) => !!(keys[k] || touch[i] || taps[i] || (!i && keys.mouse))),
  };
}
const ranks = Array.from({ length: 8 }, (_, i) => {
  const row = document.createElement("div");
  row.innerHTML = "<strong></strong><span></span><small></small>";
  $("#roster").append(row);
  return row;
});
function scoreboard(s, colors) {
  ranks.forEach((row, i) => {
    const a = s.p[i],
      human =
        i === me ||
        (online && seats[i] && net.players[seats[i]] && net.players[seats[i]].connected !== false);
    row.style.color = colors[i];
    row.style.opacity = a.h ? 1 : 0.48;
    const text = [
      (me === i ? "YOU" : human ? "P" : "AI") + (i + 1),
      a.h ? Math.ceil(a.h) : "OUT",
      "◆".repeat(s.score[i]),
    ];
    for (let k = 0; k < 3; k++)
      if (row.children[k].textContent !== text[k]) row.children[k].textContent = text[k];
  });
}

function ui() {
  let s = state,
    a = s.p[me],
    b = s.p[a.target] ?? a,
    out = Math.hypot(a.x, a.z) > s.r;
  if (phase !== s.phase || (online && phase === "end" && Boolean($("#again")) !== net.isHost)) {
    if (s.phase === "ready") cycle = 0;
    phase = s.phase;
    pick = -1;
    if (phase === "pick" || phase === "end") {
      paused = false;
      let win = s.win === me;
      if (phase === "end") {
        panelText(
          win ? "Victory" : "Fighter " + (s.win + 1) + " wins",
          "<p>" +
            s.score.map((n, i) => (i === me ? "You" : "P" + (i + 1)) + " · " + n).join(" &nbsp; ") +
            "</p>" +
            (online && !net.isHost
              ? "<p>Waiting for host to rematch</p>"
              : button("again", "Rematch", "primary")) +
            button("quit", "Main menu"),
        );
        if (!online || net.isHost)
          $("#again").onclick = () => {
            state = fresh();
            serial = Date.now();
            begin();
          };
        $("#quit").onclick = home;
      } else {
        panelText(
          win ? "Round won" : "Fighter " + (s.win + 1) + " won",
          '<small id="choice"></small>' +
            perks
              .map((n, i) =>
                button(
                  "pick" + i,
                  n + " · " + ["+14% launch", "+28% dash recharge rate", "Resist knockback"][i],
                  "perk",
                ),
              )
              .join(""),
        );
        perks.forEach(
          (_, i) =>
            ($("#pick" + i).onclick = () => {
              pick = i;
              document
                .querySelectorAll(".perk")
                .forEach((b, j) => b.classList.toggle("chosen", i === j));
            }),
        );
      }
    } else if (!paused) panel.hidden = true;
  }
  if (phase === "pick") $("#choice").textContent = "Choose an upgrade · " + Math.ceil(s.time) + "s";
  const living = s.p.filter((p) => p.h).length;
  const colors = [
    "#38eaff",
    "#ff6838",
    "#bb84ff",
    "#ffc740",
    "#56f49f",
    "#ff5ea6",
    "#608fff",
    "#ebff76",
  ];
  scoreboard(s, colors);
  $("#alive").textContent = living + " / 8 alive";
  $("#name").textContent = "YOU · " + (me + 1);
  $("#rival").textContent = a.target >= 0 ? "P" + (a.target + 1) : "—";
  $("#hud").style.setProperty("--own", colors[me]);
  $("#hud").style.setProperty("--foe", colors[a.target] ?? "#fff");
  $("#spells").hidden = !a.h;
  $("#target").hidden = !a.h;
  if (out && a.h && s.phase === "fight" && s.t - burnTime > 0.8) {
    burnTime = s.t;
    sound("burn", 0.9);
  }
  $("#mine").textContent = Math.ceil(a.h);
  $("#enemy").textContent = Math.ceil(b.h);
  document.querySelectorAll("i").forEach((el, i) => (el.style.width = [a, b][i].h + "%"));
  document.querySelectorAll("em").forEach((el, i) => {
    let n = s.score[i ? a.target : me] ?? 0;
    el.textContent = "◆".repeat(n) + "◇".repeat(3 - n);
  });
  $("#timer").innerHTML =
    "<small>ROUND " +
    s.round +
    "</small>" +
    (phase === "ready" ? 60 : Math.max(0, Math.ceil(s.time)));
  $("#notice").textContent =
    phase === "draw"
      ? "Draw · Replaying round"
      : phase === "ready"
        ? "First to three  ·  " + Math.ceil(s.time)
        : s.time > 59
          ? "Fight"
          : s.time < 45 && s.time > 43
            ? "The ring is closing"
            : "";
  $("#danger").textContent = !a.h
    ? a.target < 0
      ? "DRAW"
      : "OUT · WATCHING P" + (a.target + 1)
    : out
      ? "LAVA · DASH BACK"
      : a.h < 35
        ? "HIGH KNOCKBACK"
        : "";
  buttons.forEach((b, i) => (b.textContent = a.cd[i] ? a.cd[i].toFixed(1) : ""));
}
let prev = performance.now(),
  acc = 0,
  render = prev;
function tick() {
  let t = performance.now();
  let dt = Math.min(0.25, (t - prev) / 1000);
  prev = t;
  if (!playing && !net) return;
  let u = controls();
  if (net) network(dt, u);
  // Round and rematch controls must remain usable when a background tab
  // has paused WebGL presentation or a different client takes over.
  if (
    playing &&
    (phase !== state.phase ||
      (online && state.phase === "end" && Boolean($("#again")) !== net.isHost))
  )
    ui();
  if (!playing || (paused && !online) || (online && net.connectionStatus !== "connected")) return;
  if (!online || net.isHost) {
    acc += dt;
    while (acc >= 1 / 60) {
      step(
        state,
        state.p.map((_, i) => {
          if (i === me) return u;
          const id = seats[i],
            packet = remote[id];
          if (!online || !id || !net.players[id] || net.players[id].connected === false)
            return ai(state, i);
          return packet && t - packet.stamp < 550 ? packet.input : {};
        }),
      );
      acc -= 1 / 60;
      taps = {};
    }
  }
}
setInterval(tick, 1000 / 60);
function frame(t) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.18, (t - render) / 1000);
  render = t;
  if (!playing || (paused && !online)) return;
  yaw = view.draw(state, me, t / 1000, dt, sound);
  ui();
}
let code = new URLSearchParams(location.search).get("room");
if (code && /^[a-z0-9-]{1,50}$/i.test(code)) connect(code);
else home();
publishDiagnostics(() => ({
  frame: Math.round(state.t * 60),
  score: state.score[me],
  complete: state.phase === "end",
  player: playing ? state.p[me] : null,
  state,
  me,
  playing,
  status: net?.connectionStatus,
  host: net?.isHost,
  room: net?.room,
  seats,
}));
requestAnimationFrame(frame);
