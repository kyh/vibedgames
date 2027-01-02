import { arenaRadius, cover } from "./arena.ts";
import { selectKit, icon } from "./select.ts";
import { spellsFor, heroFor, kitCount } from "./heroes.ts";
import { z as schema } from "zod";
import {
  aimAt,
  bindAim,
  freePointer,
  lookDrag,
  lookKeys,
  lookStick,
  resetSight,
  sight,
} from "./aim.ts";
import { createMute, enableAudio, sound, windVolume } from "./audio.ts";
import { GuestMotion } from "./prediction.ts";
import { worldPacket, inputPacket, snapshot, latchInput } from "./wire.ts";
import type { Game, Input } from "./sim.ts";
import { FixedRate, Interpolator, lerp, MultiplayerClient } from "@vibedgames/multiplayer";
import type { JsonValue } from "@vibedgames/multiplayer";
import { PhysicalGamepad, attachDomGamepad } from "@vibedgames/gamepad/dom";
import {
  createSoundToggle,
  isEmbedded,
  notifyGameStarted,
  pauseGame,
  requireWebGL,
  resumeGame,
  resumeOnPadPress,
  setPauseHandlers,
} from "@repo/embed";
import { isPlaytestRequested, publishDiagnostics, publishTestHooks } from "@vibedgames/playtest";
import { fresh, step, ai, upgradesFor, at } from "./sim.ts";

import {
  drawClock,
  drawCombat,
  showStandings,
  toggleStandings,
  refreshTips,
  resetCombat,
  touch as touchLayout,
} from "./hud.ts";

requireWebGL();

document.body.classList.toggle("embedded", isEmbedded());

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

const pad = attachDomGamepad({
  render: { sticks: { aim: false } },
  sticks: [
    { id: "move", region: ({ x }, { width }) => x < width / 2 },
    { id: "aim", region: ({ x }, { width }) => x >= width / 2 },
  ],
});

const controller = new PhysicalGamepad({
  bindings: { dodge: ["b", "lb"], fire: ["rt"], first: ["x"], second: ["y", "rb"] },
});

const PAD_SPELLS = ["fire", "dodge", "first", "second"];

const audio = () => {
  enableAudio(playing);
};

addEventListener("pointerdown", audio, { once: true });

addEventListener("keydown", audio, { once: true });

const mute = createMute(() => playing);

createSoundToggle(menu, { className: "rift-sound", mute });

let state = fresh();
let kit = 2;

const kitId = schema
  .int()
  .min(0)
  .max(kitCount - 1);

const kitFor = (client: MultiplayerClient, id: string) =>
  kitId.safeParse(client.players[id]?.state?.kit).data;

const match = () =>
  fresh(
    8,
    Array.from({ length: 8 }, (_, i) => {
      if (i === me) {
        return kit;
      }

      const id = seats[i];

      if (net && id !== undefined) {
        return kitFor(net, id) ?? at(state.p, i).kit;
      }

      return (i * 5 + 2) % kitCount;
    }),
  );

const inspectFighter = async (index: number) => {
  const loaded = await assets;

  if (
    !loaded ||
    panel.hidden === true ||
    !panel.querySelector("#loadout") ||
    document.querySelector("#studio")
  ) {
    return;
  }

  const dialog = document.createElement("dialog");
  dialog.id = "studio";
  dialog.setAttribute("aria-label", heroFor(index * 3).name);
  dialog.innerHTML = `<button id="closeModel">Back</button><h2>${heroFor(index * 3).name}</h2><footer><span>Drag or use ← → to rotate</span><button id="zoomModel" aria-pressed="false">Close-up</button><button id="runModel" aria-pressed="false">Run</button><button id="castModel">Cast</button></footer>`;
  document.body.append(dialog);
  const model = at(fresh().p, 0);
  model.z = 0;
  loaded.inspect(index, model, dialog);
};

const choose = (start: () => void) => {
  selectKit(
    panel,
    kit,
    (value) => {
      kit = value;
      panel.replaceChildren();
      start();
    },
    home,
    (index) => {
      void inspectFighter(index);
    },
  );
};

let net: MultiplayerClient | null = null;
let me = 0;
let playing = false;
let paused = false;
let pick = -1;
let phase = "";
let epoch = 0;
let room = "";
const guest = new GuestMotion();

const remote = new Map<
  string,
  {
    input: Input;
    pending: Input | undefined;
    stamp: number;
    serial: number;
    sent: number;
    ack: number | null;
    elapsed: number;
  }
>();

let seats: string[] = [];
let online = false;

const button = (id: string, label: string, c = "") =>
  `<button class="${c}" id="${id}">${label}</button>`;

const panelText = (title: string, html: string) => {
  freePointer();
  panel.hidden = false;
  panel.innerHTML = `<article><h2>${title}</h2>${html}</article>`;
};

const home = () => {
  freePointer();
  windVolume(0, 0.1);
  seats = [];
  epoch += 1;
  net?.destroy();
  net = null;
  resumeGame();
  playing = false;
  online = false;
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
    choose(() => {
      void connect(crypto.randomUUID());
    });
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
          choose(() => {
            void connect(field.value.trim());
          });
        }
      });
    });
  }

  click("#solo", () => {
    choose(() => {
      void solo();
    });
  });
  click("#help", help);
};

const help = () => {
  panelText(
    "How to play",
    `<p>Be the last one standing in Sky Citadel. Win three rounds to take the match. Low health makes you easier to launch into the fire. Pillars stop bolts and crystals break in three hits.</p><p><strong>WASD</strong> to move. Aim with your mouse or arrows. Look up to aim farther. Right click for precision, click to capture the mouse, Esc to release.</p><p><strong>Click / F</strong> · Hold to fire<br><strong>Space</strong> · Jump over attacks. Press again in the air for a second jump.<br><strong>Shift</strong> · Dodge, or Blink through cover as Iria or Nyx. Tap within half a second of a hit to escape even while recharging, once every 7s.<br><strong>Q / E</strong> · Cast your chosen spells<br><strong>Tab</strong> · Toggle standings and map</p><p>On touch, drag left to move, right to aim and tap icons to cast. Chain hits within four seconds to raise your grade. Pick a spell to improve after each round.</p>${button(
      "close",
      "Back",
    )}`,
  );
  click("#close", () => {
    panel.hidden = true;
  });
};

const begin = () => {
  resumeGame();
  playing = true;
  hud.hidden = false;
  panel.hidden = true;
  menu.hidden = true;
  phase = "";
  pick = -1;
  resetSight(at(state.p, me));
  burnTime = -1;
  equip(at(state.p, me).kit);
  showStandings(false);
  resetCombat();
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

  me = 0;
  state = match();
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
    p: a.p.map((p, i) =>
      b.events.some((e) => e.id > a.id && e.i === i && e.k === "blink") ? p : move(p, b.p[i]),
    ),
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
  freePointer();
  windVolume(0, 0.15);
  resumeGame();
  playing = false;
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
      const client = net;
      const ids = active(client);

      if (ids.some((id) => kitFor(client, id) === undefined)) {
        return;
      }

      seats = [client.playerId ?? "", ...ids.filter((x) => x !== client.playerId)].slice(0, 8);
      me = 0;
      authority = net.playerId;
      serial = Math.round(net?.serverNow() ?? performance.now());
      state = match();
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

const recordInput = (from: string, data: JsonValue) => {
  const packet = inputPacket.safeParse(data);

  if (seats.includes(from) && packet.success && packet.data.serial === serial) {
    const { t, ...input } = packet.data;
    const last = remote.get(from);
    const stamp = performance.now();
    const prior = last?.serial === serial && stamp - last.stamp < 550 ? last.pending : undefined;
    remote.set(from, {
      pending: latchInput(prior, input),
      input: { ...input, dashTap: false, jump: false },
      stamp,
      serial,
      sent: t,
      ack: remote.get(from)?.ack ?? null,
      elapsed: 0,
    });
  }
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
  guest.clear();
  net = new MultiplayerClient({
    offline: isPlaytestRequested(),
    room: `riftveil-heroes-v4-${id}`,
    maxPlayers: 8,
    fallbackMs: 7500,
    onEvent: (type, data, from) => {
      if (!net || net.playerId === null || from === net.playerId) {
        return;
      }

      if (type === "input" && net.isHost && net.players[from]) {
        recordInput(from, data);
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
          guest.clear();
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
          guest.clear();
          me = seat;
          state = world.s;
          begin();
        }

        if (interp.push(world.t, world.s)) {
          guest.receive(world.s, seat, world.ack[seat]);
        }
      }
    },
  });
  interp = new Interpolator({
    clock: net.hostClock,
    lerp: blend,
    delayMs: 65,
    maxExtrapolateMs: 50,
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

  if (kitFor(client, playerId) !== kit) {
    client.updateMyState({ kit });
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
    guest.clear();

    if (!playing) {
      begin();
    }
  }

  if (!playing) {
    const ready = connected.every((id) => kitFor(client, id) !== undefined);
    $("#start").hidden = !client.isHost || !ready;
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
      const selected = kitFor(client, id);

      if (selected === undefined) {
        continue;
      }

      if (seats.includes(id)) {
        continue;
      }

      const vacant = seats.findIndex((x) => !client.players[x]);

      if (seats.length < 8) {
        at(state.p, seats.length).kit = selected;
        seats.push(id);
      } else if (vacant !== -1) {
        at(state.p, vacant).kit = selected;
        seats[vacant] = id;
      }
    }

    if (rate.due(dt * 1000)) {
      const world = {
        serial,
        seats,
        s: snapshot(state),
        t: client.serverNow(),
        ack: seats.map((id) => remote.get(id)?.ack ?? null),
      };

      client.sendEvent("world", world, { except: playerId });
    }
  } else if (!client.isHost && playing) {
    const send = rate.due(dt * 1000);

    if (send) {
      client.sendToHost("input", { ...input, serial, t: client.serverNow() - dt * 1000 });
      taps = {};
    }

    const quiet = performance.now() - lastPacket > 550;
    state = guest.advance(
      interp.sample() ?? state,
      me,
      quiet
        ? {}
        : { ...input, dashTap: send && input.dashTap === true, jump: send && input.jump === true },
      dt,
      client.serverNow(),
    );

    if (performance.now() - lastPacket > 4000) {
      waiting("Waiting for host…");
    }
  }
};

const pausable = () => playing && (state.phase === "fight" || state.phase === "ready");

let stopPadMenu = () => {
  paused = false;
};

const showPause = () => {
  if (!pausable()) {
    resumeGame();

    return;
  }

  paused = true;
  keys = {};
  taps = {};
  touch = {};
  panelText(
    online ? "Match continues online" : "Paused",
    `<p>${touchLayout.matches ? "Drag left to move and right to aim. Tap the spell icons to cast, tap Jump twice to dodge, and tap the flag for standings." : "WASD to move · Mouse to aim · Hold F to fire<br>Tap Space twice to double jump · Shift to dodge or escape a hit · Q and E cast your spells · Tab for standings"}</p>${button(
      "resume",
      "Resume",
      "primary",
    )}${button("quit", "Leave match")}`,
  );
  click("#resume", resumeGame);
  click("#quit", home);
  createSoundToggle($("aside article"), { className: "rift-sound", mute });
  stopPadMenu();
  stopPadMenu = resumeOnPadPress(panel);
};

setPauseHandlers({
  escapePauses: pausable,
  onPause: showPause,
  onResume: () => {
    if (paused) {
      panel.hidden = true;
      stopPadMenu();
    }

    paused = false;
  },
});

click("#intel", toggleStandings);

let keys: Record<string, boolean> = {};
let taps: Record<string, boolean> = {};
let touch: Record<string, boolean> = {};
const codes = ["KeyF", "ShiftLeft", "KeyQ", "KeyE"];

const buttons: HTMLElement[] = [];

const equip = (loadout: number) => {
  $("#spells").replaceChildren();
  buttons.length = 0;
  touch = {};
  taps = {};

  const timers = [
    ...spellsFor(loadout),
    {
      kind: "jump",
      name: "Jump",
      description: "Jump over attacks. Tap again in the air to double jump.",
      color: 0x9b_ff_dc,
    },
  ].map((spell, i) => {
    const b = document.createElement("button");
    b.style.setProperty("--spell", `#${spell.color.toString(16).padStart(6, "0")}`);
    b.innerHTML = `${icon(spell.kind)}<span>${at(["F", "Shift", "Q", "E", "Space"], i)}</span><u></u><small>${spell.name}</small><em></em>`;
    b.title = spell.description;
    b.addEventListener("pointerdown", (e) => {
      b.setPointerCapture(e.pointerId);
      touch[i] = true;
      taps[i] = true;
    });
    b.addEventListener("lostpointercapture", () => {
      touch[i] = false;
    });
    b.setAttribute("aria-label", spell.name);
    $("#spells").append(b);
    const timer = b.querySelector("u");

    if (!timer) {
      throw new Error("Missing cooldown");
    }

    return timer;
  });

  buttons.push(...timers);
};

const canAim = () =>
  playing &&
  !paused &&
  at(state.p, me).h > 0 &&
  (state.phase === "ready" || state.phase === "fight");

bindAim($("#world"), canAim);

window.addEventListener("keydown", (e) => {
  if (e.repeat) {
    return;
  }

  if (playing && !paused && e.code === "Tab" && pausable()) {
    e.preventDefault();
    toggleStandings();

    return;
  }

  if (playing && phase === "pick" && ["Digit1", "Digit2", "Digit3"].includes(e.code)) {
    $(`#pick${Number(e.code.slice(-1)) - 1}`).click();

    return;
  }

  keys[e.code] = true;

  if (e.code === "Space") {
    taps[4] = true;
  }

  if (e.code === "ShiftRight") {
    taps[1] = true;
  }

  taps[codes.indexOf(e.code)] = true;

  if (e.code === "Escape" && !playing) {
    if (document.querySelector("#loadout") && panel.hidden === false) {
      $("#cancel").click();
    } else {
      panel.hidden = true;
    }
  }

  if ((e.code === "Space" || e.code.startsWith("Arrow")) && canAim()) {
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

  if (!online && pausable()) {
    pauseGame();
  }
});

const readController = (dt: number) => {
  controller.update();

  if (!playing || paused) {
    return;
  }

  if (controller.justPressed("start")) {
    pauseGame();

    return;
  }

  if (phase === "pick") {
    const move = Number(controller.justPressed("right")) - Number(controller.justPressed("left"));

    if (move !== 0) {
      $(`#pick${(Math.max(0, pick) + move + 3) % 3}`).click();
    }

    return;
  }

  if (controller.justPressed("select") && pausable()) {
    toggleStandings();
  }

  for (const [i, action] of [...PAD_SPELLS, "a"].entries()) {
    if (controller.justPressed(action)) {
      taps[i] = true;
    }
  }

  const look = controller.getStick("right");

  if (canAim() && !look.inDeadZone) {
    lookStick(look.dx, look.dy, dt);
  }
};

const controls: (dt: number) => Input = (dt) => {
  pad.setVisible(playing && !paused);
  pad.update();
  readController(dt);
  const stick = pad.getStick("move");
  let x = Number(Boolean(keys.KeyD)) - Number(Boolean(keys.KeyA));
  let z = Number(Boolean(keys.KeyS)) - Number(Boolean(keys.KeyW));

  if (stick.active && !stick.inDeadZone) {
    x = stick.dx / 55;
    z = stick.dy / 55;
  }

  const left = controller.getStick();

  if (!left.inDeadZone) {
    x = left.dx;
    z = left.dy;
  }

  if (paused || !playing) {
    return {};
  }

  if (canAim()) {
    const thumb = pad.getStick("aim");
    lookDrag(thumb.travelX, thumb.travelY);
    lookKeys(keys, dt);
  }

  const { yaw } = sight;

  return {
    x: x * Math.cos(yaw) - z * Math.sin(yaw),
    z: x * Math.sin(yaw) + z * Math.cos(yaw),
    pick,
    aim: aimAt(at(state.p, me)),
    jump: taps[4] === true,
    dashTap: taps[1] === true,
    keys: codes.map(
      (k, i) =>
        (i === 1 && keys.ShiftRight === true) ||
        keys[k] === true ||
        touch[i] === true ||
        taps[i] === true ||
        controller.isButtonDown(at(PAD_SPELLS, i)) ||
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
      `${i === me ? "You" : rival}${i + 1} · ${heroFor(a.kit).name}`,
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
        state = match();
        serial = Math.round(net?.serverNow() ?? performance.now());
        begin();
      });
    }

    click("#quit", home);

    return;
  }

  const upgrades = upgradesFor(at(s.p, me));
  panelText(
    "Upgrade a spell",
    `<div id="result">${win ? "You won" : `Fighter ${winner} won`} round ${s.round}</div><div class="upgrades">${upgrades.map(({ spell, slot, rank, benefit }, i) => button(`pick${i}`, `<kbd>${i + 1}</kbd>${icon(spell.kind)}<b>${spell.name}</b><small><span class="shortcut">${at(["F", "", "Q", "E"], slot)} · </span>Rank ${rank} → ${rank + 1}</small><span>${benefit}</span>`, "perk")).join("")}</div><small id="choice"></small>`,
  );
  const choices = document.querySelectorAll(".perk");

  const select = (i: number) => {
    pick = i;
    sound("nova", 0.25);

    for (const [j, node] of choices.entries()) {
      node.classList.toggle("chosen", i === j);
      node.setAttribute("aria-pressed", String(i === j));
    }
  };

  for (const [i, choice] of choices.entries()) {
    choice.setAttribute("aria-pressed", "false");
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
    resetSight(at(s.p, me));
    resetCombat();
    showStandings(false);
  }

  for (const { slot, rank } of upgradesFor(at(s.p, me))) {
    const label = at(buttons, slot).parentElement?.querySelector("em");

    if (label) {
      label.textContent = rank > 1 ? `+${rank - 1}` : "";
    }
  }

  ({ phase } = s);
  pick = -1;

  if (phase === "pick" || phase === "end") {
    resumeGame();
    results(s);
  } else if (!paused) {
    panel.hidden = true;
  }
};

const danger = (h: number, target: number, out: boolean) => {
  if (h <= 0) {
    return target < 0 ? "DRAW" : `OUT · WATCHING P${target + 1}`;
  }

  if (out) {
    return "Get back inside the ring!";
  }

  return h < 35 ? "HIGH KNOCKBACK" : "";
};

const dots = Array.from({ length: 8 }, () => {
  const dot = document.createElement("span");
  $("#radar").append(dot);

  return dot;
});

const obstacles = cover.map((c) => {
  const mark = document.createElement("div");
  mark.className = c.crystal ? "crystal" : "pillar";
  $("#radar").prepend(mark);

  return mark;
});

const radar = (s: Game, colors: string[]) => {
  const { yaw } = sight;
  $("#safe").style.transform = `scale(${s.r / arenaRadius})`;

  for (const [i, c] of cover.entries()) {
    const mark = at(obstacles, i);
    mark.hidden = s.coverHp[i] === 0;
    mark.style.left = `${String(50 + ((c.x * Math.cos(yaw) + c.z * Math.sin(yaw)) * 46) / arenaRadius)}%`;
    mark.style.top = `${String(50 + ((c.z * Math.cos(yaw) - c.x * Math.sin(yaw)) * 46) / arenaRadius)}%`;
  }

  for (const [i, a] of s.p.entries()) {
    const dot = at(dots, i);
    dot.hidden = a.h <= 0;
    dot.classList.toggle("self", i === me);
    dot.style.color = at(colors, i);
    const scale = 46 / Math.max(arenaRadius, Math.hypot(a.x, a.z));
    dot.style.left = `${50 + (a.x * Math.cos(yaw) + a.z * Math.sin(yaw)) * scale}%`;
    dot.style.top = `${50 + (a.z * Math.cos(yaw) - a.x * Math.sin(yaw)) * scale}%`;
  }
};

const ui = () => {
  const s = state;
  const a = at(s.p, me);

  const out = Math.hypot(a.x, a.z) > s.r;

  if (changed()) {
    updatePanel(s);
  }

  if (phase === "pick") {
    const { spell } = at(upgradesFor(a), Math.max(0, pick));
    $("#choice").textContent =
      `${pick < 0 ? "Auto-pick" : "Selected"} · ${spell.name} · ${Math.ceil(s.time)}s`;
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

  if ($("#roster").hidden === false) {
    scoreboard(s, colors);
    radar(s, colors);
  }

  $("#alive").textContent = `${living} left`;
  $("#name").textContent = heroFor(a.kit).name;
  $("#hud").style.setProperty("--own", at(colors, me));
  $("#vitals").hidden = a.h <= 0;
  $("#sight").hidden = !canAim();
  $("#range").textContent = `${sight.range.toFixed(1)} m`;
  $("#sight").classList.toggle("focus", sight.focus);

  if (a.h <= 0) {
    freePointer();
  }

  if (out && a.h > 0 && s.phase === "fight" && s.t - burnTime > 0.8) {
    burnTime = s.t;
    sound("burn", 0.9);
  }

  $("#mine").textContent = String(Math.ceil(a.h));
  $("#bar i").style.width = `${a.h}%`;
  const n = at(s.score, me);
  $("#wins").textContent = `${"◆".repeat(n)}${"◇".repeat(3 - n)}`;
  $("#round").textContent = `Round ${s.round}`;
  drawClock(s, sight.yaw);
  drawCombat(s, me, sight.yaw);
  refreshTips(s, a);
  $("#danger").textContent = danger(a.h, a.target, out);

  mobilityHud(s, a);
};

const jumpTimer = (a: Game["p"][number]) => {
  const second = a.air > 0 && !a.doubleJumped;
  const jumpCd = second ? 0 : a.jumpCd;
  const jump = at(buttons, 4).parentElement;
  const count = jump?.querySelector("em");

  if (count) {
    count.textContent = jumpCd > 0 ? "" : `×${second ? 1 : 2}`;
  }

  jump?.classList.toggle("second", second);

  return jumpCd;
};

const mobilityHud = (s: Game, a: Game["p"][number]) => {
  const escape =
    a.recovery > 0 && (a.escapeCd === 0 || at(a.cd, 1) === 0) && a.h > 0 && s.phase === "fight";

  $("#escape").hidden = !escape;

  if (escape) {
    const [, { name }] = spellsFor(a.kit);
    $("#escape").textContent = touchLayout.matches
      ? `Tap ${name} to escape`
      : `Shift · ${name} to escape`;
  }

  $("#orb").style.setProperty("--charge", `${100 * (1 - a.escapeCd / 7)}%`);
  $("#reserve").hidden = a.h <= 0;
  $("#reserve").textContent =
    a.escapeCd > 0 ? `Escape  ${a.escapeCd.toFixed(1)}s` : "◆ Escape ready";

  const jumpCd = jumpTimer(a);

  for (const [i, node] of buttons.entries()) {
    node.parentElement?.classList.toggle("escape", escape && i === 1);
    const time = i === 4 ? jumpCd : at(a.cd, i);

    if (i === 1 && escape) {
      node.textContent = "";
      continue;
    }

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

  if (!packet || packet.serial !== serial || t - packet.stamp >= 550) {
    return {};
  }

  packet.elapsed += 1000 / 60;
  packet.ack = packet.sent + packet.elapsed;

  const next = packet.pending ?? packet.input;
  packet.pending = undefined;

  return next;
};

const tick = () => {
  const t = performance.now();
  const dt = Math.min(0.25, (t - prev) / 1000);
  prev = t;

  if (!playing && !net) {
    return;
  }

  const u = controls(dt);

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
      u.dashTap = false;
      u.jump = false;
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

  view.draw(state, me, t / 1000, dt, sound, sight);
  ui();
};

const params = new URLSearchParams(location.search);
const code = params.get("room");

if (params.has("viewer") && !portable) {
  menu.hidden = true;
  const { startViewer } = await import("./viewer.ts");
  startViewer();
} else if (code !== null && /^[a-z0-9-]{1,50}$/iu.test(code)) {
  home();
  choose(() => {
    void connect(code);
  });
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

if (import.meta.env.DEV || isPlaytestRequested()) {
  publishTestHooks({
    setState: async (next) => {
      const enter = new Map<string, () => void | Promise<void>>([
        ["active-play", solo],
        ["menu", home],
      ]).get(next);

      await enter?.();

      return enter ? { state: next } : undefined;
    },
  });
}

requestAnimationFrame(frame);
