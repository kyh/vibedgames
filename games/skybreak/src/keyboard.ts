import { readStored, writeStored } from "@repo/embed";
import type { Input, Player } from "./types.ts";

type Button = keyof Input;

type Layout = Record<Button, string>;

const moves = [
  "left",
  "right",
  "up",
  "down",
  "jump",
  "attack",
  "special",
  "smash",
  "shield",
  "grab",
  "dodge",
] as const;

const labels = [
  "Move left",
  "Move right",
  "Aim up",
  "Drop / fast fall",
  "Jump",
  "Strike",
  "Special",
  "Smash",
  "Shield",
  "Grab",
  "Dodge",
];

const stock: [Layout, Layout] = [
  {
    left: "KeyA",
    right: "KeyD",
    up: "KeyW",
    down: "KeyS",
    jump: "Space",
    attack: "KeyJ",
    special: "KeyK",
    smash: "KeyI",
    shield: "Semicolon",
    grab: "KeyL",
    dodge: "KeyO",
  },
  {
    left: "ArrowLeft",
    right: "ArrowRight",
    up: "ArrowUp",
    down: "ArrowDown",
    jump: "Enter",
    attack: "Digit1",
    special: "Digit2",
    smash: "Digit4",
    shield: "Digit5",
    grab: "Digit6",
    dodge: "Digit3",
  },
];

const codes =
  /^(?:Key[A-QS-Z]|Digit[0-9]|Arrow(?:Up|Right|Left|Down)|Space|Enter|Semicolon|Quote|Period|Slash|Comma|BracketLeft|BracketRight|ShiftLeft|ShiftRight)$/u;

const storageKey = "skybreak:keys-v2";
const teams = [0, 1] as const;

const load = () => {
  const chosen = readStored(storageKey)?.split(" ") ?? [];
  const pair = structuredClone(stock);

  if (
    chosen.length === moves.length * 2 &&
    chosen.every((k) => codes.test(k)) &&
    new Set(chosen).size === chosen.length
  ) {
    for (const side of teams) {
      for (const [i, cmd] of moves.entries()) {
        pair[side][cmd] = chosen[side * moves.length + i] ?? stock[side][cmd];
      }
    }
  }

  return pair;
};

export const layouts = load();
export const playKeys = new Set<string>();

const update = () => {
  const list = teams.flatMap((side) => moves.map((m) => layouts[side][m]));
  playKeys.clear();

  for (const key of list) {
    playKeys.add(key);
  }

  return list;
};

update();

const keyNames = new Map(
  Object.entries({
    ArrowDown: "↓",
    ArrowUp: "↑",
    ArrowRight: "→",
    ArrowLeft: "←",
    Semicolon: ";",
    Quote: "'",
    Comma: ",",
    Period: ".",
    Slash: "/",
    BracketLeft: "[",
    BracketRight: "]",
    ShiftLeft: "L Shift",
    ShiftRight: "R Shift",
  }),
);

export const keyLabel = (move: Button, p: Player = 0) => {
  const k = layouts[p][move];

  return keyNames.get(k) ?? k.replace(/^(?:Key|Digit)/u, "");
};

const keyPair = (p: Player, a: Button, b?: Button) =>
  [keyLabel(a, p), ...(b ? [keyLabel(b, p)] : [])].join(" / ");

const row = (name: string, pad: string, cmd: Button, other?: Button) => [
  name,
  keyPair(0, cmd, other),
  keyPair(1, cmd, other),
  pad,
];

export const bindings = () => [
  row("Move", "Left stick", "left", "right"),
  row("Aim / drop", "Up / Down", "up", "down"),
  row("Jump twice", "A", "jump"),
  row("Strike", "X", "attack"),
  row("Special", "B", "special"),
  row("Smash", "Y", "smash"),
  row("Shield", "LT / RT", "shield"),
  row("Grab", "LB", "grab"),
  row("Dodge", "RB", "dodge"),
  [
    "Recover",
    ...teams.map((side) => `${keyLabel("up", side)} + ${keyLabel("special", side)}`),
    "Up + B",
  ],
];

let editing: Player = 0;
let waiting: Button | undefined;

export const stopListening = () => {
  waiting = undefined;
};

export const keyPanel = (message = "") => {
  const text = waiting
    ? "Press a key to bind it. Esc cancels."
    : "Choose an action, then press a key. Shared keys swap places.";

  return `<div class="key-config"><h2>Keyboard</h2>
 <div class="tabs">${teams.map((side) => `<button type="button" class="tab p${side}" aria-pressed="${editing === side}" data-action="keys-${side}">Player ${side + 1}</button>`).join("")}</div>
 <div class="key-grid">${moves.map((cmd, i) => `<button type="button" aria-pressed="${waiting === cmd}" data-action="bind-${cmd}">${labels[i]}<kbd>${waiting === cmd ? "…" : keyLabel(cmd, editing)}</kbd></button>`).join("")}</div>
 <p role="status">${message || text}</p>
 <div class="tabs"><button class="secondary" type="button" data-action="keys-reset">Reset both</button><button type="button" class="secondary" data-action="close">Done</button></div></div>`;
};

export const keyAction = (id: string) => {
  waiting = moves.find((move) => id === `bind-${move}`);

  if (id === "keys-reset") {
    for (const side of teams) {
      Object.assign(layouts[side], stock[side]);
    }

    writeStored(storageKey, update().join(" "));
  }

  if (id === "keys-0" || id === "keys-1") {
    editing = id === "keys-1" ? 1 : 0;
  }

  return keyPanel();
};

export const assignKey = (code: string) => {
  const target = waiting;

  if (!target) {
    return null;
  }

  if (code === "Escape") {
    stopListening();

    return keyPanel();
  }

  if (!codes.test(code)) {
    return keyPanel("Choose a different key. R resets training and Esc pauses.");
  }

  for (const side of teams) {
    const prior = moves.find((move) => layouts[side][move] === code);

    if (prior) {
      layouts[side][prior] = layouts[editing][target];
    }
  }

  layouts[editing][target] = code;
  writeStored(storageKey, update().join(" "));
  stopListening();

  return keyPanel();
};
