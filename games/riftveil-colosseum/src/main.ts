import { laneLength } from "./abilities.ts";
import { arenaRadius, cover, jumpTime } from "./arena.ts";
import { createArming } from "./armed.ts";
import { ai } from "./bots.ts";
import { callsign } from "./callsign.ts";
import { selectHero } from "./select.ts";
import { controlsList, touch as touchLayout } from "./keys.ts";
import { finalStandings, helpText, pips, upgradeCard } from "./panels.ts";
import { painting } from "./portrait.ts";
import { createSlot } from "./slots.ts";
import { spellsFor, heroFor, heroes, isSpellSlot } from "./heroes.ts";
import type { Spell } from "./heroes.ts";
import { z as schema } from "zod";
import {
  aimAt,
  bindAim,
  freePointer,
  lookDrag,
  lookKeys,
  lookStick,
  pullIn,
  settleSight,
  resetSight,
  sight,
} from "./aim.ts";
import { createMute, cue, enableAudio, hear, windVolume } from "./audio.ts";
import { GuestMotion } from "./prediction.ts";
import { blend, capture, present, presentGuest } from "./presentation.ts";
import { worldPacket, inputPacket, snapshot, latchInput } from "./wire.ts";
import { at } from "./state.ts";
import type { Game, Input, Point } from "./state.ts";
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
import { closingTime, fresh, inReach, step, upgradesFor, upgradeSlots } from "./sim.ts";

import {
  drawClock,
  drawCombat,
  drawDefeat,
  drawHand,
  showStandings,
  toggleStandings,
  refreshTips,
  resetCombat,
  setText,
  showRefusal,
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
  bindings: {
    dodge: ["b"],
    fire: ["rt"],
    cancel: ["lt"],
    first: ["x"],
    second: ["y"],
    third: ["rb"],
    fourth: ["lb"],
  },
});

const PAD_SPELLS = ["fire", "dodge", "first", "second", "third", "fourth"];

const audio = () => {
  enableAudio(playing);
};

addEventListener("pointerdown", audio, { once: true });

addEventListener("keydown", audio, { once: true });

const mute = createMute(() => playing);

createSoundToggle(menu, { className: "rift-sound", mute });

let state = fresh();
let kit = 0;

const kitId = schema
  .int()
  .min(0)
  .max(heroes.length - 1);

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

      return (kit + i) % heroes.length;
    }),
  );

const choose = (start: () => void) => {
  menu.inert = true;
  selectHero(
    panel,
    kit,
    (value) => {
      menu.inert = false;
      kit = value;
      panel.replaceChildren();
      start();
    },
    home,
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
  panelText("How to play", `${helpText()}${button("close", "Back")}`);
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
  arming.clear();
  equip(at(state.p, me).kit);
  showStandings(false);
  resetCombat();
  view.reset();
  previous = undefined;
  acc = 0;
  shownAt = Infinity;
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
    const able = document.createElement("canvas").getContext("webgl2") !== null;

    options.innerHTML = able
      ? `<small>The arena could not be downloaded.</small>${button("reload", "Try again", "primary")}`
      : "3D graphics unavailable. Enable WebGL and reload.";

    if (able) {
      click("#reload", () => {
        location.reload();
      });
    }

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
    room: `riftveil-colosseum-v1-${id}`,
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
    `${controlsList()}${button("resume", "Resume", "primary")}${button("quit", "Leave match")}`,
  );
  click("#resume", resumeGame);
  click("#quit", home);
  createSoundToggle($("aside article"), { className: "rift-sound", mute });
  stopPadMenu?.();
  stopPadMenu = resumeOnPadPress(panel);
};

const arming = createArming();

const inHand: () => Spell | undefined = () =>
  arming.held < 0 ? undefined : at(spellsFor(at(state.p, me).kit), arming.held);

setPauseHandlers({
  escapePauses: () => {
    if (arming.held >= 0) {
      arming.drop();

      return false;
    }

    return pausable();
  },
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

const press = (node: Element, handler: () => void) => {
  node.addEventListener("pointerdown", handler);
  node.addEventListener("click", (event) => {
    if (event instanceof MouseEvent && event.detail === 0) {
      handler();
    }
  });
};

press($("#intel"), toggleStandings);

press($("#pause"), pauseGame);

let keys: Record<string, boolean> = {};
let taps: Record<string, boolean> = {};
let touch: Record<string, boolean> = {};
const codes = ["KeyF", "ShiftLeft", "Digit1", "Digit2", "Digit3", "Digit4"];

const jumpCooldown = jumpTime + 0.05;

let slots: ReturnType<typeof createSlot>[] = [];

const jumping = { kind: "jump", name: "Jump", color: 0x9b_ff_dc };

const equip = (loadout: number) => {
  touch = {};
  taps = {};

  slots = [...spellsFor(loadout), jumping].map((ability, i) => {
    const slot = createSlot(ability, i);
    const { node } = slot;
    node.addEventListener("pointerdown", (e) => {
      node.setPointerCapture(e.pointerId);

      if (isSpellSlot(i) && i < codes.length) {
        takeUp(i);
      } else if (i > 0 || !trigger()) {
        touch[i] = true;

        if (i === 1) {
          evade();
        } else {
          taps[i] = true;
        }
      }
    });
    node.addEventListener("lostpointercapture", () => {
      touch[i] = false;
    });

    return slot;
  });

  $("#spells").replaceChildren(...slots.map(({ node }) => node));
};

const refuseSlot = (slot: number, reason: string) => {
  at(slots, slot).refuse();
  showRefusal(spellsFor(at(state.p, me).kit)[slot] ?? jumping, reason);
  cue("deny");
};

const evade = () => {
  const { cd, h, recovery, escapeCd } = at(state.p, me);
  const ready = at(cd, 1) <= 0.25 || (recovery > 0 && escapeCd === 0);

  if (h > 0 && state.phase === "fight" && !ready) {
    refuseSlot(1, "Recharging");
  }

  taps[1] = true;
};

const takeUp = (slot: number) => {
  const player = at(state.p, me);

  if (!canAim()) {
    return;
  }

  if (at(player.cd, slot) > 0.25) {
    refuseSlot(slot, "Recharging");

    return;
  }

  arming.pick(slot);
  const spell = inHand();
  cue(spell ? "arm" : "drop");

  if (spell?.area === "cone") {
    pullIn(spell.range - 0.4);
  }
};

const troubleWith = (spell: Spell, a: Game["p"][number], aim: Point) => {
  const dx = aim.x - a.x;
  const dz = aim.z - a.z;
  const far = Math.hypot(dx, dz) || 1;

  if (!inReach(spell, a, aim)) {
    return "Out of range";
  }

  return spell.area === "lane" &&
    laneLength(a, dx / far, dz / far, spell.range, spell.radius * 0.6) < 1.5
    ? "Blocked by a pillar"
    : "";
};

const trigger = () => {
  const spell = inHand();

  if (!spell || arming.waiting) {
    return arming.waiting;
  }

  const player = at(state.p, me);
  const aim = aimAt(player);
  const trouble = troubleWith(spell, player, aim);

  if (trouble === "") {
    arming.cast(aim);
  } else {
    refuseSlot(arming.slot, trouble);
  }

  return true;
};

const canAim = () =>
  playing &&
  !paused &&
  at(state.p, me).h > 0 &&
  (state.phase === "ready" || state.phase === "fight");

bindAim($("#world"), canAim, {
  press(which) {
    if (which === 2) {
      arming.drop();
    } else if (which === 0 && !trigger()) {
      keys.mouse = true;
      taps[0] = true;
    }
  },
  release(which) {
    if (which === 0) {
      keys.mouse = false;
    }
  },
  escape() {
    if (arming.held >= 0) {
      arming.drop();
    } else {
      pauseGame();
    }
  },
});

const leaveMenu = () => {
  if (document.querySelector("#loadout") && panel.hidden === false) {
    $("#cancel").click();
  } else {
    panel.hidden = true;
  }
};

const pickUpgrade = (index: number) => {
  document.querySelector<HTMLElement>(`#pick${index}`)?.click();
};

const skippable = () =>
  playing && !online && !paused && state.phase === "fight" && at(state.p, me).h <= 0;

const leave = (_: Game["p"][number], i: number) => inputFor(i, {}, prev);

const skipRound = () => {
  while (state.phase === "fight") {
    step(state, state.p.map(leave));
  }

  previous = undefined;
  acc = 0;
  hurried = true;
};

const shortcut = (e: KeyboardEvent, slot: number) => {
  if (e.code === "Space" && skippable()) {
    skipRound();

    return true;
  }

  if (e.code === "Tab" && pausable() && !paused) {
    e.preventDefault();
    toggleStandings();

    return true;
  }

  if (playing && phase === "pick" && (slot === 0 || isSpellSlot(slot))) {
    pickUpgrade(Math.max(0, slot - 1));

    return true;
  }

  if (isSpellSlot(slot)) {
    if (playing && !paused) {
      takeUp(slot);
    }

    return true;
  }

  return e.code === "KeyF" && canAim() && trigger();
};

window.addEventListener("keydown", (e) => {
  const slot = codes.indexOf(e.code);

  if (e.repeat || shortcut(e, slot)) {
    return;
  }

  keys[e.code] = true;

  if (e.code === "Space") {
    taps[codes.length] = true;
  }

  if (e.code === "ShiftRight" || slot === 1) {
    evade();
  } else if (slot === 0) {
    taps[0] = true;
  }

  if (e.code === "Escape" && !playing) {
    leaveMenu();
  }

  if ((e.code === "Space" || e.code.startsWith("Arrow")) && canAim()) {
    e.preventDefault();
  }
});

window.addEventListener("keyup", (e) => {
  keys[e.code] = false;
});

window.addEventListener("blur", () => {
  keys = {};
  touch = {};
  taps = {};

  if (!online && pausable()) {
    pauseGame();
  }
});

let padFires = true;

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
      pickUpgrade((Math.max(0, pick) + move + upgradeSlots.length) % upgradeSlots.length);
    }

    return;
  }

  if (controller.justPressed("select") && pausable()) {
    toggleStandings();
  }

  if (controller.justPressed("cancel")) {
    arming.drop();
  }

  for (const [i, action] of [...PAD_SPELLS, "a"].entries()) {
    if (!controller.justPressed(action)) {
      continue;
    }

    if (isSpellSlot(i) && i < codes.length) {
      takeUp(i);
    } else if (i === 1) {
      evade();
    } else if (i > 0) {
      taps[i] = true;
    } else {
      padFires = !trigger();
      taps[0] = padFires;
    }
  }

  const look = controller.getStick("right");

  if (canAim() && !look.inDeadZone) {
    lookStick(look.dx, look.dy, dt);
  }
};

const steer = () => {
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

  return { x, z };
};

const holding = () => [
  keys.KeyF === true ||
    keys.mouse === true ||
    touch[0] === true ||
    taps[0] === true ||
    (padFires && controller.isButtonDown("fire")),
  keys.ShiftLeft === true ||
    keys.ShiftRight === true ||
    touch[1] === true ||
    taps[1] === true ||
    controller.isButtonDown("dodge"),
];

const controls: (dt: number) => Input = (dt) => {
  pad.setVisible(playing && panel.hidden === true);
  pad.update();
  readController(dt);
  const { x, z } = steer();

  if (paused || !playing) {
    return {};
  }

  if (canAim()) {
    const thumb = pad.getStick("aim");
    lookDrag(thumb.travelX, thumb.travelY);
    lookKeys(keys, dt);
    settleSight(dt);
  }

  const { yaw } = sight;
  const player = at(state.p, me);
  const aim = aimAt(player);

  if (!canAim() || (arming.slot >= 0 && at(player.cd, arming.slot) > 0.25)) {
    arming.drop();
  }

  const held = holding();

  const input: Input = {
    x: x * Math.cos(yaw) - z * Math.sin(yaw),
    z: x * Math.sin(yaw) + z * Math.cos(yaw),
    pick,
    aim,
    jump: taps[codes.length] === true,
    dashTap: taps[1] === true,
    keys: codes.map((_, i) => held[i] === true),
  };

  const { queued } = arming;
  const waits = queued !== undefined && player.castSlot !== queued && at(player.cd, queued) <= 0.25;

  return arming.apply(input, waits, dt, state.phase !== "fight");
};

const ranks = Array.from({ length: 8 }, () => {
  const row = document.createElement("div");
  row.innerHTML = "<strong></strong><i></i><span></span><small></small>";
  $("#roster").append(row);

  return row;
});

const scoreboard = (s: Game, colors: string[]) => {
  for (const [i, row] of ranks.entries()) {
    const a = at(s.p, i);
    const id = seats[i];
    const peer = id === undefined ? undefined : net?.players[id];
    const rival = peer && peer.connected !== false ? "Player" : "AI";
    row.style.setProperty("--seat", at(colors, i));
    row.style.opacity = a.h > 0 ? "1" : "0.48";

    const text = [
      callsign(s.p, i),
      i === me ? "You" : rival,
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

const hosting = () => !online || net?.isHost === true;

const results = (s: Game) => {
  const winner = callsign(s.p, s.win ?? 0);
  const win = s.win === me;

  if (s.phase === "end") {
    const rematch = hosting();
    offered = rematch;

    panelText(
      win ? "Victory" : `${winner} wins`,
      `${finalStandings(s, me, colors)}${rematch ? button("again", "Rematch", "primary") : "<p>Waiting for host to rematch</p>"}${button("quit", "Main menu")}`,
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
    `<div id="result">${win ? "You won" : `${winner} won`} round ${s.round}</div><div class="upgrades">${upgrades.map((upgrade, i) => button(`pick${i}`, upgradeCard(upgrade, i), "perk")).join("")}</div><small id="choice"></small>`,
  );
  const choices = document.querySelectorAll(".perk");

  const select = (i: number) => {
    pick = i;
    cue("pick");

    for (const [j, node] of choices.entries()) {
      node.classList.toggle("chosen", i === j);
      node.setAttribute("aria-pressed", String(i === j));
    }
  };

  for (const [i, choice] of choices.entries()) {
    choice.setAttribute("aria-pressed", "false");
    press(choice, () => {
      select(i);
    });
  }
};

const changed = () => phase !== state.phase;

let shownAt = Infinity;

let offered: boolean | undefined;

let hurried = false;

let closing = false;

const announce = (s: Game) => {
  const won = s.win === me;

  if (s.phase === "ready" || s.phase === "fight") {
    cue(s.phase);
  } else if (s.phase === "pick") {
    cue(won ? "won" : "lost");
  } else if (s.phase === "end") {
    cue(won ? "victory" : "defeat");
  }
};

const updatePanel = (s: Game) => {
  const player = at(s.p, me);

  if (s.phase === "ready") {
    resetSight(player);
    resetCombat();
    showStandings(false);
  }

  setText(heroName, heroFor(player.kit).name);
  face.style.cssText = painting(player.kit);
  hud.style.setProperty("--own", at(colors, me));
  const n = at(s.score, me);
  setText(wins, pips(n));
  setText(round, `Round ${s.round}`);

  for (const { slot, rank } of upgradesFor(player)) {
    at(slots, slot).mark(rank > 1 ? `+${rank - 1}` : "");
  }

  if (phase !== s.phase) {
    announce(s);
  }

  ({ phase } = s);
  pick = -1;
  offered = undefined;

  if (phase !== "fight") {
    arming.clear();
  }

  if (phase === "pick" || phase === "end") {
    resumeGame();
    panel.hidden = true;
    shownAt = performance.now() + (hurried ? 400 : 2200);
    hurried = false;
  } else if (!paused) {
    panel.hidden = true;
  }
};

const danger = (h: number, target: number, out: boolean) => {
  if (h <= 0) {
    return target < 0 && state.phase === "draw" ? "Draw" : "";
  }

  return out ? "Get back inside the ring!" : "";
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
const warning = $("#danger");
const escapeHint = $("#escape");
const reserve = $("#reserve");

const orb = $("#orb");
const face = $("#orb div");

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

const showHand = (a: Game["p"][number]) => {
  const spell = inHand();
  const trouble = spell ? troubleWith(spell, a, aimAt(a)) : "";
  reticle.toggleAttribute("hidden", !canAim() || spell !== undefined);

  const how =
    spell && trouble === "Out of range" ? `${Math.round(sight.range)} of ${spell.range} m` : "";

  drawHand(spell, [trouble, how].filter((part) => part !== "").join(" · "), arming.waiting);

  for (const [i, slot] of slots.entries()) {
    slot.arm(spell !== undefined && i === arming.held);
  }
};

const ui = () => {
  const s = state;
  const a = at(s.p, me);

  const out = Math.hypot(a.x, a.z) > s.r;

  if (changed()) {
    updatePanel(s);
  }

  const moved = phase === "end" && offered !== undefined && offered !== hosting();

  if (moved || performance.now() > shownAt) {
    shownAt = Infinity;
    results(s);
  }

  const choice = document.querySelector<HTMLElement>("#choice");

  if (phase === "pick" && choice) {
    const spell = at(spellsFor(a.kit), at(upgradeSlots, Math.max(0, pick)));
    setText(
      choice,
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
  showHand(a);
  reticle.classList.toggle("focus", sight.focus);

  if (a.h <= 0) {
    freePointer();
  }

  if (out && a.h > 0 && s.phase === "fight" && s.t - burnTime > 0.8) {
    burnTime = s.t;
    cue("lava");
  }

  const shrinking = s.phase === "fight" && s.time < closingTime;

  if (shrinking && !closing) {
    cue("closing");
  }

  closing = shrinking;

  drawClock(s, sight.yaw);
  drawCombat(s, me, sight.yaw, slots);
  drawDefeat(s, me, !online, view.mourns());
  const message = danger(a.h, a.target, out);
  setText(warning, message);
  refreshTips(s, a, message !== "");
  mobilityHud(s, a);
};

const jumpTimer = (a: Game["p"][number]) => {
  const second = a.air > 0 && !a.doubleJumped;
  const jumpCd = second ? 0 : a.jumpCd;
  const jump = at(slots, codes.length);
  jump.mark(jumpCd > 0 ? "" : `×${second ? 1 : 2}`);
  jump.node.classList.toggle("second", second);

  return jumpCd;
};

const mobilityHud = (s: Game, a: Game["p"][number]) => {
  const escape =
    a.recovery > 0 &&
    a.root === 0 &&
    (a.escapeCd === 0 || at(a.cd, 1) === 0) &&
    a.h > 0 &&
    s.phase === "fight";

  escapeHint.toggleAttribute("hidden", !escape);

  if (a.h <= 0) {
    return;
  }

  if (escape) {
    setText(escapeHint, touchLayout.matches ? "Tap Dodge to escape" : "Shift to escape");
  }

  const remaining = Math.ceil(a.escapeCd * 10) / 10;
  const charge = remaining > 0 ? `Escape ${remaining.toFixed(1)}s` : "◆ Escape ready";

  if (reserve.textContent !== charge) {
    reserve.textContent = charge;
    orb.style.setProperty("--charge", `${100 * (1 - remaining / 7)}%`);
  }

  const jumpCd = jumpTimer(a);
  const spells = spellsFor(a.kit);
  at(slots, 1).node.classList.toggle("escape", escape);

  for (const [i, slot] of slots.entries()) {
    const jump = i === codes.length;
    const time = jump ? jumpCd : at(a.cd, i);
    slot.cool(i === 1 && escape ? 0 : time, jump ? jumpCooldown : at(spells, i).cooldown);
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

  const dt = Math.min(net?.isHost === true ? 1.1 : 0.25, (t - prev) / 1000);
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

  const player = at(scene.p, me);
  view.draw(scene, me, t / 1000, dt, hear, { look: sight, aim: aimAt(player), spell: inHand() });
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
