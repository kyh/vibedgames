import { arenaRadius, cover } from "./arena.ts";
import { selectKit, icon } from "./select.ts";
import { spellsFor, heroFor, kitCount, heroes, kitForSpells } from "./heroes.ts";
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
import { blend, capture, present, presentGuest } from "./presentation.ts";
import { worldPacket, inputPacket, snapshot, latchInput } from "./wire.ts";
import type { Game, Input } from "./sim.ts";
import { FixedRate, Interpolator, MultiplayerClient } from "@vibedgames/multiplayer";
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
import { fresh, step, ai, upgradesFor, upgradeSlots, at } from "./sim.ts";

import {
  drawClock,
  drawCombat,
  showStandings,
  toggleStandings,
  refreshTips,
  resetCombat,
  setText,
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
  bindings: { dodge: ["b", "lb"], fire: ["rt"], first: ["x"], second: ["y"], third: ["rb"] },
});

const PAD_SPELLS = ["fire", "dodge", "first", "second", "third"];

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

      return kitForSpells(i % heroes.length, 0, 1, 2 + (i % 4));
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
  const { name } = at(heroes, index);
  dialog.setAttribute("aria-label", name);
  dialog.innerHTML = `<header>
      <button id="closeModel">Back</button>
      <h2>${name}</h2>
      <div class="study">
        <select id="studyModel" aria-label="Motion study">
          <option value="" disabled selected>Motion study</option>
          <option value="Blast">Blast</option>
          <option value="CastRaiseHand">High cast</option>
          <option value="Explode">Explode</option>
          <option value="Fling">Fling</option>
          <option value="PullIntoSelf">Pull inward</option>
          <option value="RaiseHandHold">Raise &amp; hold</option>
          <option value="Siphon">Siphon</option>
          <option value="SpearThrow">Spear throw</option>
        </select>
        <button id="replayModel" aria-label="Replay motion" title="Replay motion">
          <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 4v6h6M4 10a8 8 0 1 1 1 7"/>
          </svg>
        </button>
        <small>
          <a href="https://www.fab.com/listings/75f0d9dd-50e9-4d7a-8cf1-45b785f1a095"
            target="_blank" rel="noopener noreferrer">Kolopow Studios</a> ·
          <a href="https://creativecommons.org/licenses/by/4.0/"
            target="_blank" rel="noopener noreferrer">CC BY 4.0</a> · Retargeted
        </small>
      </div>
    </header>
    <footer>
      <span>Drag or use ← → to rotate</span>
      <button id="zoomModel" aria-pressed="false">Close-up</button>
      <button id="runModel" aria-pressed="false">Run</button>
      <button id="jumpModel">Jump</button>
      <button id="dodgeModel">Dodge</button>
      <button id="fireModel">Fire</button>
      <button id="castModel">Cast</button>
      <button id="strikeModel">Overhead</button>
      <button id="comboModel" aria-pressed="false">Combo</button>
    </footer>`;
  document.body.append(dialog);
  const model = at(fresh().p, 0);
  model.z = 0;
  loaded.inspect(index, model, dialog);
};

const choose = (start: () => void) => {
  menu.inert = true;
  selectKit(
    panel,
    kit,
    (value) => {
      menu.inert = false;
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
  menu.inert = false;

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
    `<p>Be the last one standing in Sky Citadel. Win three rounds to take the match. Low health makes you easier to launch into the fire. Pillars stop bolts and crystals break in three hits.</p><p><strong>WASD</strong> to move. Aim with your mouse or arrows. Look up to aim farther. Right click for precision, click to capture the mouse, Esc to release.</p><p><strong>Click / F</strong> · Hold to fire<br><strong>Space</strong> · Jump over attacks. Press again in the air for a second jump.<br><strong>Shift</strong> · Dodge, or Blink through cover as Iria or Nyx. Tap within half a second of a hit to escape even while recharging, once every 7s.<br><strong>Q / E / R</strong> · Cast your chosen spells<br><strong>Tab</strong> · Toggle standings and map</p><p>Burn deals 1 damage every half second. Chill slows movement by 30%. Shock halves attack recharge. Ward clears all three.</p><p>On touch, drag left to move, right to aim and tap icons to cast. Chain hits within four seconds to raise your grade. Pick a spell to improve after each round.</p>${button(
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
  previous = undefined;
  acc = 0;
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
    room: `riftveil-heroes-v6-${id}`,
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

let stopPadMenu: (() => void) | undefined;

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
    `<p>${touchLayout.matches ? "Drag left to move and right to aim. Tap the spell icons to cast, tap Jump twice to double jump, and tap the flag for standings." : "WASD to move · Mouse to aim · Hold F to fire<br>Tap Space twice to double jump · Shift to dodge or escape a hit · Q, E and R cast your spells · Tab for standings"}</p>${button(
      "resume",
      "Resume",
      "primary",
    )}${button("quit", "Leave match")}`,
  );
  click("#resume", resumeGame);
  click("#quit", home);
  createSoundToggle($("aside article"), { className: "rift-sound", mute });
  stopPadMenu?.();
  stopPadMenu = resumeOnPadPress(panel);
};

setPauseHandlers({
  escapePauses: pausable,
  onPause: showPause,
  onResume: () => {
    if (paused) {
      panel.hidden = true;
      stopPadMenu?.();
      stopPadMenu = undefined;
    }

    paused = false;
  },
});

click("#intel", toggleStandings);

let keys: Record<string, boolean> = {};
let taps: Record<string, boolean> = {};
let touch: Record<string, boolean> = {};
const codes = ["KeyF", "ShiftLeft", "KeyQ", "KeyE", "KeyR"];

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
    b.innerHTML = `${icon(spell.kind)}<span>${at(["F", "Shift", "Q", "E", "R", "Space"], i)}</span><u></u><small>${spell.name}</small><em></em>`;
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

  if (playing && phase === "pick" && ["Digit1", "Digit2", "Digit3", "Digit4"].includes(e.code)) {
    $(`#pick${Number(e.code.slice(-1)) - 1}`).click();

    return;
  }

  keys[e.code] = true;

  if (e.code === "Space") {
    taps[codes.length] = true;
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
      $(`#pick${(Math.max(0, pick) + move + upgradeSlots.length) % upgradeSlots.length}`).click();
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
    jump: taps[codes.length] === true,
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
    `<div id="result">${win ? "You won" : `Fighter ${winner} won`} round ${s.round}</div><div class="upgrades">${upgrades.map(({ spell, slot, rank, benefit }, i) => button(`pick${i}`, `<kbd>${i + 1}</kbd>${icon(spell.kind)}<b>${spell.name}</b><small><span class="shortcut">${at(["F", "", "Q", "E", "R"], slot)} · </span>Rank ${rank} → ${rank + 1}</small><span>${benefit}</span>`, "perk")).join("")}</div><small id="choice"></small>`,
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
  const player = at(s.p, me);

  if (s.phase === "ready") {
    resetSight(player);
    resetCombat();
    showStandings(false);
  }

  setText(heroName, heroFor(player.kit).name);
  hud.style.setProperty("--own", at(colors, me));
  const n = at(s.score, me);
  setText(wins, `${"◆".repeat(n)}${"◇".repeat(3 - n)}`);
  setText(round, `Round ${s.round}`);
  jumpCount = at(buttons, codes.length).parentElement?.querySelector("em");

  for (const { slot, rank } of upgradesFor(player)) {
    const label = at(buttons, slot).parentElement?.querySelector("em");

    if (label) {
      setText(label, rank > 1 ? `+${rank - 1}` : "");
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

const roster = $("#roster");
const safe = $("#safe");
const alive = $("#alive");
const wins = $("#wins");
const round = $("#round");
const heroName = $("#name");
const vitals = $("#vitals");
const reticle = $("#sight");
const rangeLabel = $("#range");
const warning = $("#danger");
const escapeHint = $("#escape");
const reserve = $("#reserve");
const orb = $("#orb");
let jumpCount: HTMLElement | null | undefined;

const dots = colors.map((color) => {
  const dot = document.createElement("span");
  dot.style.color = color;
  $("#radar").append(dot);

  return dot;
});

const obstacles = cover.map((c) => {
  const mark = document.createElement("div");
  mark.className = c.crystal ? "crystal" : "pillar";
  $("#radar").prepend(mark);

  return mark;
});

const radar = (s: Game) => {
  const sin = Math.sin(sight.yaw);
  const cos = Math.cos(sight.yaw);
  safe.style.transform = `scale(${s.r / arenaRadius})`;

  for (const [i, c] of cover.entries()) {
    const mark = at(obstacles, i);

    if (mark.toggleAttribute("hidden", s.coverHp[i] === 0)) {
      continue;
    }

    mark.style.left = `${50 + ((c.x * cos + c.z * sin) * 46) / arenaRadius}%`;
    mark.style.top = `${50 + ((c.z * cos - c.x * sin) * 46) / arenaRadius}%`;
  }

  for (const [i, a] of s.p.entries()) {
    const dot = at(dots, i);

    if (dot.toggleAttribute("hidden", a.h <= 0)) {
      continue;
    }

    dot.classList.toggle("self", i === me);
    const scale = 46 / Math.max(arenaRadius, Math.hypot(a.x, a.z));
    dot.style.left = `${50 + (a.x * cos + a.z * sin) * scale}%`;
    dot.style.top = `${50 + (a.z * cos - a.x * sin) * scale}%`;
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
    const spell = at(spellsFor(a.kit), at(upgradeSlots, Math.max(0, pick)));
    setText(
      $("#choice"),
      `${pick < 0 ? "Auto-pick" : "Selected"} · ${spell.name} · ${Math.ceil(s.time)}s`,
    );
  }

  let living = 0;

  for (const fighter of s.p) {
    living += Number(fighter.h > 0);
  }

  if (roster.hidden === false) {
    scoreboard(s, colors);
    radar(s);
  }

  setText(alive, `${living} left`);
  vitals.toggleAttribute("hidden", a.h <= 0);
  reticle.toggleAttribute("hidden", !canAim());
  setText(rangeLabel, `${sight.range.toFixed(1)} m`);
  reticle.classList.toggle("focus", sight.focus);

  if (a.h <= 0) {
    freePointer();
  }

  if (out && a.h > 0 && s.phase === "fight" && s.t - burnTime > 0.8) {
    burnTime = s.t;
    sound("burn", 0.9);
  }

  drawClock(s, sight.yaw);
  drawCombat(s, me, sight.yaw);
  const message = danger(a.h, a.target, out);
  setText(warning, message);
  refreshTips(s, a, message !== "");
  mobilityHud(s, a);
};

const jumpTimer = (a: Game["p"][number]) => {
  const second = a.air > 0 && !a.doubleJumped;
  const jumpCd = second ? 0 : a.jumpCd;
  const jump = at(buttons, codes.length).parentElement;

  if (jumpCount) {
    setText(jumpCount, jumpCd > 0 ? "" : `×${second ? 1 : 2}`);
  }

  jump?.classList.toggle("second", second);

  return jumpCd;
};

const mobilityHud = (s: Game, a: Game["p"][number]) => {
  const escape =
    a.recovery > 0 && (a.escapeCd === 0 || at(a.cd, 1) === 0) && a.h > 0 && s.phase === "fight";

  escapeHint.toggleAttribute("hidden", !escape);

  if (a.h <= 0) {
    return;
  }

  if (escape) {
    const [, { name }] = spellsFor(a.kit);
    setText(
      escapeHint,
      touchLayout.matches ? `Tap ${name} to escape` : `Shift · ${name} to escape`,
    );
  }

  const remaining = Math.ceil(a.escapeCd * 10) / 10;
  const charge = remaining > 0 ? `Escape ${remaining.toFixed(1)}s` : "◆ Escape ready";

  if (reserve.textContent !== charge) {
    reserve.textContent = charge;
    orb.style.setProperty("--charge", `${100 * (1 - remaining / 7)}%`);
  }

  const jumpCd = jumpTimer(a);
  at(buttons, 1).parentElement?.classList.toggle("escape", escape);

  for (const [i, node] of buttons.entries()) {
    const time = i === codes.length ? jumpCd : at(a.cd, i);
    const cooling = time > 0 && !(i === 1 && escape);
    setText(node, cooling ? (Math.ceil(time * 10) / 10).toFixed(1) : "");
  }
};

let prev = performance.now();
let acc = 0;
let render = prev;
let previous: ReturnType<typeof capture> | undefined;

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

const tick = (t: number) => {
  if (t <= prev) {
    return;
  }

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
      previous = capture(state);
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

// WARNING: Host simulation must keep running even when animation frames are suspended.
window.setInterval(() => {
  const now = performance.now();

  if (now - render > 1000 / 30) {
    tick(now);
  }
}, 1000 / 60);

const frame = (t: number) => {
  requestAnimationFrame(frame);
  const dt = Math.min(0.18, (t - render) / 1000);
  render = t;
  tick(t);

  if (!playing || (paused && !online)) {
    return;
  }

  const scene =
    online && net?.isHost === false
      ? presentGuest(state, guest.playback, me, sight.yaw)
      : present(previous, state, acc * 60, me, sight.yaw);

  view.draw(scene, me, t / 1000, dt, sound, sight);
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
