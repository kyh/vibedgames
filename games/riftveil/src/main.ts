import { enableAudio, sound, windVolume } from "./audio.ts";
import { worldPacket, inputPacket, snapshot } from "./wire.ts";
import type { Game, Input } from "./sim.ts";
import { MultiplayerClient, FixedRate, Interpolator, lerp } from "@vibedgames/multiplayer";
import { attachDomGamepad } from "@vibedgames/gamepad/dom";
import { notifyGameStarted, setPauseHandlers } from "@repo/embed";
import { publishDiagnostics } from "@vibedgames/playtest";
import { fresh, step, ai, skills, perks, at } from "./sim.ts";

const portable = Boolean(window.riftFiles);

const $ = (selector: string) => {
  const node = document.querySelector<HTMLElement>(selector);

  if (!node) {
    throw new Error(`Missing element ${selector}`);
  }

  return node;
};

const click = (selector: string, handler: () => void) => {
  $(selector).addEventListener("click", handler);
};

const options = $("#options");
const menu = $("main");
const hud = $("#hud");
const panel = $("aside");
let view: typeof import("./view.ts");

const loadAssets = async () => {
  try {
    return await import("./view.ts");
  } catch (error) {
    console.error(error);

    return null;
  }
};

const assets = loadAssets();
const pad = attachDomGamepad({ buttons: [] });
let mute = false;

const audio = () => {
  enableAudio(playing);
};

addEventListener("pointerdown", audio, { once: true });

addEventListener("keydown", audio, { once: true });

const volume = () => {
  $("#mute").innerHTML =
    `<svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><path d="M2 9H6L12 4V20L6 15H2Z ${
      mute ? "M16 9L22 15M22 9L16 15" : "M16 8Q20 12 16 16M19 5Q26 12 19 19"
    }"/></svg>`;
};

volume();

click("#mute", () => {
  const { output, ctx } = enableAudio(playing);
  mute = !mute;
  output.gain.setTargetAtTime(mute ? 0 : 1, ctx.currentTime, 0.02);
  volume();
});

let state = fresh();
let net: MultiplayerClient | null = null;
let me = 0;
let playing = false;
let paused = false;
let pick = -1;
let yaw = 0;
let phase = "";
let epoch = 0;
let room = "";
const remote = new Map<string, { input: Input; stamp: number }>();
let cycle = 0;
let seats: string[] = [];
let online = false;

const button = (id: string, label: string, c = "") =>
  `<button class="${c}" id="${id}">${label}</button>`;

const panelText = (title: string, html: string) => {
  panel.hidden = false;
  panel.innerHTML = `<article><h2>${title}</h2>${html}</article>`;
};

const home = () => {
  windVolume(0, 0.1);
  seats = [];
  epoch += 1;
  net?.destroy();
  net = null;
  playing = false;
  online = false;
  paused = false;
  panel.hidden = true;
  hud.hidden = true;
  menu.hidden = false;

  if (!portable) {
    history.replaceState(null, "", location.pathname);
  }

  options.innerHTML =
    button("online", "Create online match", "primary") +
    button("solo", "Practice vs AI") +
    (portable ? button("join", "Join with code") : "") +
    button("help", "How to play", "light");
  click("#online", () => {
    void connect(crypto.randomUUID());
  });

  if (portable) {
    click("#join", () => {
      panelText(
        "Join match",
        `<form id="entry"><input required pattern="[a-zA-Z0-9\\-]{1,50}" placeholder="Match code" aria-label="Match code" name="code"><button class="primary">Join</button></form>${button(
          "cancel",
          "Back",
        )}`,
      );
      click("#cancel", () => {
        panel.hidden = true;
      });
      $("#entry").addEventListener("submit", (event) => {
        event.preventDefault();
        const field = document.querySelector("input");

        if (field) {
          panel.hidden = true;
          void connect(field.value.trim());
        }
      });
    });
  }

  click("#solo", () => {
    void solo();
  });
  click("#help", help);
};

const help = () => {
  panelText(
    "Eight-player arena",
    `<p>Last fighter standing wins the round. Win three rounds to take the match. Knock rivals into lava. Lower health means longer launches. Dash back to safety before the ring closes.</p><p>Drag or use <strong>WASD</strong> to move. Press <strong>R</strong> or tap Target to switch rivals. Strafe to evade shots.</p><p><strong>Click / F</strong> · Hold to cast Flares<br><strong>Space</strong> · Dash in your movement direction<br><strong>Q</strong> · Nova repels foes and reflects bolts<br><strong>E</strong> · Storm strikes the marked area</p><p>On touch, press the spell icons. Pick an upgrade after each round.</p>${button(
      "close",
      "Back",
    )}`,
  );
  click("#close", () => {
    panel.hidden = true;
  });
};

const begin = () => {
  playing = true;
  paused = false;
  hud.hidden = false;
  panel.hidden = true;
  menu.hidden = true;
  phase = "";
  pick = -1;
  ({ cycle } = at(state.p, me));
  burnTime = -1;
  view.reset();
  windVolume(0.1, 0.5);
  notifyGameStarted();
};

const load = async () => {
  epoch += 1;
  const ticket = epoch;

  if (navigator.userActivation?.isActive) {
    audio();
  }

  options.innerHTML = "<small>Opening the rift…</small>";
  const loaded = await assets;

  if (!loaded) {
    options.innerHTML = "3D graphics unavailable. Enable WebGL and reload.";

    return false;
  }

  view = loaded;

  return epoch === ticket;
};

const solo = async () => {
  if (!(await load())) {
    return;
  }

  state = fresh();
  me = 0;
  online = false;
  begin();
};

const rate = new FixedRate(25);

const blend = (a: Game, b: Game, k: number) => {
  if (a.round !== b.round || a.phase !== b.phase) {
    return b;
  }

  const move = <T extends { x: number; z: number }>(p: T, q: T | undefined) =>
    q ? { ...p, x: lerp(p.x, q.x, k), z: lerp(p.z, q.z, k) } : p;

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
};

let interp: Interpolator<Game>;
let lastPacket = 0;

const waiting = (label: string) => {
  windVolume(0, 0.15);
  playing = false;
  paused = false;
  menu.hidden = false;
  hud.hidden = true;
  panel.hidden = true;
  options.innerHTML = `<small id="status">${label}</small>${button(
    "copy",
    portable ? "Copy match code" : "Copy invite link",
    "primary",
  )}<button class="primary" hidden id="start">Start match</button>${button("back", "Back")}`;
  click("#start", () => {
    if (net?.isHost === true && net.playerId !== null && net.connectionStatus === "connected") {
      seats = [net.playerId, ...active(net).filter((x) => x !== net?.playerId)].slice(0, 8);
      me = 0;
      authority = net.playerId;
      serial = Date.now();
      state = fresh();
      remote.clear();
      begin();
    }
  });
  const copy = $("#copy");

  const copyInvite = async () => {
    const invite = portable ? room : location.href;

    try {
      await navigator.clipboard.writeText(invite);
      copy.textContent = portable ? "Code copied" : "Link copied";
    } catch {
      const field = document.createElement("input");
      field.readOnly = true;
      field.value = invite;
      field.setAttribute("aria-label", portable ? "Match code" : "Invite link");
      copy.replaceWith(field);
      field.select();
    }
  };

  click("#copy", () => {
    void copyInvite();
  });
  click("#back", home);
};

const connect = async (id: string) => {
  if (!(await load())) {
    return;
  }

  room = id;
  authority = null;
  latest = null;
  serial = 0;
  online = true;

  if (!portable) {
    history.replaceState(null, "", `?room=${id}`);
  }

  waiting("Connecting…");
  interp = new Interpolator({ lerp: blend, delayMs: 65, maxExtrapolateMs: 50 });
  net = new MultiplayerClient({
    host: "https://party.vibedgames.com",
    party: "vg-server",
    room: `riftveil-ffa-${id}`,
    maxPlayers: 8,
    fallbackMs: 7500,
    onEvent: (type, data, from) => {
      if (!net || net.playerId === null || from === net.playerId) {
        return;
      }

      if (type === "input" && net.isHost && net.players[from]) {
        const packet = inputPacket.safeParse(data);

        if (seats.includes(from) && packet.success) {
          remote.set(from, { input: packet.data, stamp: performance.now() });
        }
      } else if (type === "world" && from === net.hostId && !net.isHost) {
        const packet = worldPacket.safeParse(data);

        if (!packet.success) {
          return;
        }

        const world = packet.data;
        lastPacket = performance.now();

        if (net.room.includes("~")) {
          return;
        }

        if (authority !== from) {
          authority = from;
          interp.clear();
          phase = "";
        }

        latest = world.s;
        ({ seats } = world);
        const seat = seats.indexOf(net.playerId);

        if (seat === -1) {
          return;
        }

        if (!playing || world.serial !== serial || me !== seat) {
          ({ serial } = world);
          interp.clear();
          me = seat;
          state = world.s;
          begin();
        }

        interp.push(world.t, world.s);
      }
    },
  });
};

let serial = 0;
let burnTime = -1;
let authority: string | null = null;
let latest: Game | null = null;

const active = (client: MultiplayerClient) =>
  Object.values(client.players)
    .filter((p) => p.connected !== false)
    .map((p) => p.id);

const network = (client: MultiplayerClient, dt: number, input: Input) => {
  const connected = active(client);
  const { playerId } = client;

  if (
    client.room.includes("~") ||
    client.connectionStatus !== "connected" ||
    client.hostId === null ||
    playerId === null
  ) {
    if (playing) {
      waiting("Reconnecting…");
    }

    $("#start").hidden = true;

    const message =
      client.connectionStatus === "offline" ? "Relay unavailable · Try practice" : "Connecting…";

    $("#status").textContent = client.room.includes("~")
      ? "Room full · Try another match"
      : message;

    return;
  }

  if (
    client.isHost &&
    seats.includes(playerId) &&
    serial > 0 &&
    (!playing || authority !== playerId)
  ) {
    if (authority !== playerId && latest) {
      state = latest;
    }

    me = seats.indexOf(playerId);
    authority = playerId;
    remote.clear();
    phase = "";
    interp.clear();

    if (!playing) {
      begin();
    }
  }

  if (!playing) {
    $("#start").hidden = !client.isHost;
    $("#status").textContent = `${connected.length} / 8 players · ${
      client.isHost ? "Bots fill empty slots" : "Waiting for host"
    }`;
  }

  syncMatch(client, playerId, connected, dt, input);
};

const syncMatch = (
  client: MultiplayerClient,
  playerId: string,
  connected: string[],
  dt: number,
  input: Input,
) => {
  if (client.isHost && playing) {
    for (const id of connected) {
      if (seats.includes(id)) {
        continue;
      }

      const vacant = seats.findIndex((x) => !client.players[x]);

      if (seats.length < 8) {
        seats.push(id);
      } else if (vacant !== -1) {
        seats[vacant] = id;
      }
    }

    if (rate.due(dt * 1000)) {
      const world = {
        serial,
        seats,
        s: snapshot(state),
        t: performance.now(),
      };

      client.sendEvent("world", world, { except: playerId });
    }
  } else if (!client.isHost && playing) {
    if (rate.due(dt * 1000)) {
      client.sendToHost("input", { ...input });
      taps = {};
    }

    state = interp.sample() ?? state;

    if (performance.now() - lastPacket > 4000) {
      waiting("Waiting for host…");
    }
  }
};

const pause = () => {
  if (!playing || ["end", "pick", "draw"].includes(state.phase)) {
    return;
  }

  paused = !paused;

  if (!paused) {
    panel.hidden = true;

    return;
  }

  panelText(
    online ? "Match continues online" : "Paused",
    `<p>Move with WASD · Hold F to fire<br>Space to dash · Q to reflect · E for lightning</p>${button(
      "resume",
      "Resume",
      "primary",
    )}${button("quit", "Leave match")}`,
  );
  click("#resume", pause);
  click("#quit", home);
};

setPauseHandlers({
  escapePauses: () => false,
  onPause: () => {
    if (!paused) {
      pause();
    }
  },
  onResume: () => {
    if (paused) {
      pause();
    }
  },
});

click("#pause", pause);

let keys: Record<string, boolean> = {};
let taps: Record<string, boolean> = {};
let touch: Record<string, boolean> = {};
const codes = ["KeyF", "Space", "KeyQ", "KeyE"];

const icons = [
  "M4 23L17 6C27 -1 36 13 25 20L9 29 13 22ZM17 14A5 5 0 1 0 27 14A5 5 0 1 0 17 14",
  "M3 9L17 15 3 28 27 15 12 5M3 16H10M20 5L31 15 19 24",
  "M16 1L20 11 31 16 20 20 16 31 12 20 1 16 12 11ZM8 6L5 10M24 6L27 10M5 22L8 26M24 26L27 22",
  "M19 1L5 19H15L11 31 27 11H17Z",
];

const buttons = skills.map((name, i) => {
  const b = document.createElement("button");
  b.style.color = at(["#86f8ff", "#ffdb8e", "#96baff", "#d8a2ff"], i);
  b.innerHTML = `<span>${
    ["F / LMB", "Space", "Q", "E"][i]
  }</span><svg viewBox="0 0 32 32"><path stroke="currentColor" stroke-width="2" fill="none" d="${
    icons[i]
  }"/></svg>${name}<u></u>`;
  b.addEventListener("pointerdown", (e) => {
    b.setPointerCapture(e.pointerId);
    touch[i] = true;
    taps[i] = true;
  });
  b.addEventListener("lostpointercapture", () => {
    touch[i] = false;
  });
  $("#spells").append(b);
  const timer = b.querySelector("u");

  if (!timer) {
    throw new Error("Missing cooldown");
  }

  return timer;
});

click("#target", () => {
  cycle += 1;
});

window.addEventListener("keydown", (e) => {
  if (e.repeat) {
    return;
  }

  if (e.code === "KeyR" && playing) {
    cycle += 1;
  }

  keys[e.code] = true;
  taps[codes.indexOf(e.code)] = true;

  if (e.code === "Escape") {
    if (playing) {
      pause();
    } else {
      panel.hidden = true;
    }
  }

  if (e.code === "KeyM") {
    $("#mute").click();
  }

  if (e.code === "Space" && playing) {
    e.preventDefault();
  }
});

window.addEventListener("keyup", (e) => {
  keys[e.code] = false;
});

window.addEventListener("pointerdown", (e) => {
  if (e.target === $("#world") && e.button === 0 && e.pointerType === "mouse") {
    keys.mouse = true;
    taps[0] = true;
  }
});

window.addEventListener("pointerup", () => {
  keys.mouse = false;
});

window.addEventListener("blur", () => {
  keys = {};
  touch = {};
  taps = {};

  if (!online && !paused) {
    pause();
  }
});

const controls: () => Input = () => {
  pad.update();
  const stick = pad.getStick();
  let x = Number(Boolean(keys.KeyD)) - Number(Boolean(keys.KeyA));
  let z = Number(Boolean(keys.KeyS)) - Number(Boolean(keys.KeyW));

  if (stick.active && !stick.inDeadZone) {
    x = stick.dx / 55;
    z = stick.dy / 55;
  }

  if (paused || !playing) {
    return {};
  }

  return {
    x: x * Math.cos(yaw) - z * Math.sin(yaw),
    z: x * Math.sin(yaw) + z * Math.cos(yaw),
    pick,
    cycle,
    keys: codes.map(
      (k, i) =>
        keys[k] === true ||
        touch[i] === true ||
        taps[i] === true ||
        (i === 0 && keys.mouse === true),
    ),
  };
};

const ranks = Array.from({ length: 8 }, () => {
  const row = document.createElement("div");
  row.innerHTML = "<strong></strong><span></span><small></small>";
  $("#roster").append(row);

  return row;
});

const scoreboard = (s: Game, colors: string[]) => {
  for (const [i, row] of ranks.entries()) {
    const a = at(s.p, i);
    const id = seats[i];
    const peer = id === undefined ? undefined : net?.players[id];
    const rival = peer && peer.connected !== false ? "P" : "AI";
    row.style.color = at(colors, i);
    row.style.opacity = a.h > 0 ? "1" : "0.48";

    const text = [
      `${i === me ? "YOU" : rival}${i + 1}`,
      a.h > 0 ? String(Math.ceil(a.h)) : "OUT",
      "◆".repeat(at(s.score, i)),
    ];

    for (const [k, value] of text.entries()) {
      const cell = row.children.item(k);

      if (cell && cell.textContent !== value) {
        cell.textContent = value;
      }
    }
  }
};

const results = (s: Game) => {
  const winner = (s.win ?? 0) + 1;
  const win = s.win === me;

  if (s.phase === "end") {
    const rematch = !online || net?.isHost === true;

    const scores = s.score
      .map((n, i) => `${i === me ? "You" : `P${i + 1}`} · ${n}`)
      .join(" &nbsp; ");

    panelText(
      win ? "Victory" : `Fighter ${winner} wins`,
      `<p>${scores}</p>${rematch ? button("again", "Rematch", "primary") : "<p>Waiting for host to rematch</p>"}${button("quit", "Main menu")}`,
    );

    if (rematch) {
      click("#again", () => {
        state = fresh();
        serial = Date.now();
        begin();
      });
    }

    click("#quit", home);

    return;
  }

  const benefits = ["+14% launch", "+28% dash recharge rate", "Resist knockback"];
  panelText(
    win ? "Round won" : `Fighter ${winner} won`,
    `<small id="choice"></small>${perks.map((n, i) => button(`pick${i}`, `${n} · ${at(benefits, i)}`, "perk")).join("")}`,
  );
  const choices = document.querySelectorAll(".perk");

  const select = (i: number) => {
    pick = i;

    for (const [j, node] of choices.entries()) {
      node.classList.toggle("chosen", i === j);
    }
  };

  for (const [i, choice] of choices.entries()) {
    choice.addEventListener("click", () => {
      select(i);
    });
  }
};

const changed = () =>
  phase !== state.phase ||
  (online && phase === "end" && Boolean(document.querySelector("#again")) !== net?.isHost);

const updatePanel = (s: Game) => {
  if (s.phase === "ready") {
    cycle = 0;
  }

  ({ phase } = s);
  pick = -1;

  if (phase === "pick" || phase === "end") {
    paused = false;
    results(s);
  } else if (!paused) {
    panel.hidden = true;
  }
};

const notice = (s: Game) => {
  if (s.phase === "draw") {
    return "Draw · Replaying round";
  }

  if (s.phase === "ready") {
    return `First to three  ·  ${Math.ceil(s.time)}`;
  }

  if (s.time > 59) {
    return "Fight";
  }

  return s.time < 45 && s.time > 43 ? "The ring is closing" : "";
};

const danger = (h: number, target: number, out: boolean) => {
  if (h <= 0) {
    return target < 0 ? "DRAW" : `OUT · WATCHING P${target + 1}`;
  }

  if (out) {
    return "LAVA · DASH BACK";
  }

  return h < 35 ? "HIGH KNOCKBACK" : "";
};

const ui = () => {
  const s = state;
  const a = at(s.p, me);
  const b = s.p[a.target] ?? a;
  const out = Math.hypot(a.x, a.z) > s.r;

  if (changed()) {
    updatePanel(s);
  }

  if (phase === "pick") {
    $("#choice").textContent = `Choose an upgrade · ${Math.ceil(s.time)}s`;
  }

  const living = s.p.filter((p) => p.h > 0).length;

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
  $("#alive").textContent = `${living} / 8 alive`;
  $("#name").textContent = `YOU · ${me + 1}`;
  $("#rival").textContent = a.target >= 0 ? `P${a.target + 1}` : "—";
  $("#hud").style.setProperty("--own", at(colors, me));
  $("#hud").style.setProperty("--foe", colors[a.target] ?? "#fff");
  $("#spells").hidden = a.h === 0;
  $("#target").hidden = a.h === 0;

  if (out && a.h > 0 && s.phase === "fight" && s.t - burnTime > 0.8) {
    burnTime = s.t;
    sound("burn", 0.9);
  }

  $("#mine").textContent = String(Math.ceil(a.h));
  $("#enemy").textContent = String(Math.ceil(b.h));

  for (const [i, el] of document.querySelectorAll("i").entries()) {
    el.style.width = `${i === 0 ? a.h : b.h}%`;
  }

  for (const [i, el] of document.querySelectorAll("em").entries()) {
    const n = s.score[i === 0 ? me : a.target] ?? 0;
    el.textContent = `${"◆".repeat(n)}${"◇".repeat(3 - n)}`;
  }

  $("#timer").innerHTML = `<small>ROUND ${s.round}</small>${
    phase === "ready" ? 60 : Math.max(0, Math.ceil(s.time))
  }`;
  $("#notice").textContent = notice(s);
  $("#danger").textContent = danger(a.h, a.target, out);

  for (const [i, node] of buttons.entries()) {
    const time = at(a.cd, i);
    node.textContent = time > 0 ? time.toFixed(1) : "";
  }
};

let prev = performance.now();
let acc = 0;
let render = prev;

const inputFor = (i: number, u: Input, t: number) => {
  if (i === me) {
    return u;
  }

  const id = seats[i];

  if (!online || id === undefined || !net?.players[id] || net.players[id].connected === false) {
    return ai(state, i);
  }

  const packet = remote.get(id);

  return packet && t - packet.stamp < 550 ? packet.input : {};
};

const tick = () => {
  const t = performance.now();
  const dt = Math.min(0.25, (t - prev) / 1000);
  prev = t;

  if (!playing && !net) {
    return;
  }

  const u = controls();

  if (net) {
    network(net, dt, u);
  }

  if (playing && changed()) {
    ui();
  }

  if (!playing || (paused && !online) || (online && net?.connectionStatus !== "connected")) {
    return;
  }

  if (!online || net?.isHost === true) {
    acc += dt;

    while (acc >= 1 / 60) {
      step(
        state,
        state.p.map((_, i) => inputFor(i, u, t)),
      );
      acc -= 1 / 60;
      taps = {};
    }
  }
};

window.setInterval(tick, 1000 / 60);

const frame = (t: number) => {
  requestAnimationFrame(frame);
  const dt = Math.min(0.18, (t - render) / 1000);
  render = t;

  if (!playing || (paused && !online)) {
    return;
  }

  yaw = view.draw(state, me, t / 1000, dt, sound);
  ui();
};

const code = new URLSearchParams(location.search).get("room");

if (code !== null && /^[a-z0-9-]{1,50}$/iu.test(code)) {
  void connect(code);
} else {
  home();
}

const diagnostics: () => RiftDiagnostics = () => ({
  frame: Math.round(state.t * 60),
  score: at(state.score, me),
  complete: state.phase === "end",
  player: playing ? at(state.p, me) : null,
  state,
  me,
  playing,
  status: net?.connectionStatus,
  host: net?.isHost,
  room: net?.room,
  seats,
});

export interface RiftDiagnostics {
  frame: number;
  score: number;
  complete: boolean;
  player: Game["p"][number] | null;
  state: Game;
  me: number;
  playing: boolean;
  status: string | undefined;
  host: boolean | undefined;
  room: string | undefined;
  seats: string[];
}

publishDiagnostics(diagnostics);

requestAnimationFrame(frame);
