import { at } from "./state.ts";

const click = `<svg class="mouse" viewBox="0 0 20 26" role="img" aria-label="Left click"><path fill="currentColor" d="M9 1Q1 1 1 9V12H9Z"/><path fill="none" stroke="currentColor" stroke-width="2" d="M11.5 2Q18.5 2 18.5 10V16Q18.5 24.5 10 24.5T1.5 16V14"/></svg>`;

const cap = (key: string, pad = key) =>
  `<kbd class="cap" data-pad="${pad}"><span>${key}</span></kbd>`;

const caps = [
  cap(click, "RT"),
  cap("Shift", "B"),
  cap("1", "X"),
  cap("2", "Y"),
  cap("3", "RB"),
  cap("4", "LB"),
  cap("Space", "A"),
];

/** The key that uses a slot, or the button of a controller while one is connected. */
export const keycap = (slot: number) => at(caps, slot);

const controller = () => document.documentElement.classList.contains("pad");

addEventListener("gamepadconnected", () => {
  document.documentElement.classList.add("pad");
});

addEventListener("gamepaddisconnected", () => {
  document.documentElement.classList.remove("pad");
});

/** Whether the player holds a phone: fingers, or a window as narrow as one. */
export const touch = matchMedia("(pointer: coarse), (max-width: 680px)");

/** What to press to cast the spell in hand. */
export const castPrompt = () => {
  if (touch.matches) {
    return "Tap Attack to cast";
  }

  return controller() ? "RT to cast" : "Left click to cast";
};

const keyboard = [
  [cap("W") + cap("A") + cap("S") + cap("D"), "Move"],
  ["Mouse", "Aim. Look up to aim further"],
  [cap("Left click") + cap("F"), "Attack"],
  [cap("Space"), "Jump, and again in the air"],
  [cap("Shift"), "Dodge. Also breaks you free after a blow"],
  [
    cap("1") + cap("2") + cap("3") + cap("4"),
    "Take a spell in hand. The ground shows where it lands",
  ],
  [cap("Left click"), "Cast it. Red is out of range"],
  [cap("Right click"), "Put it away"],
  [cap("Tab"), "Standings and map"],
] as const;

const fingers = [
  ["Left thumb", "Drag to move"],
  ["Right thumb", "Drag to aim. Up aims further"],
  ["Jump", "Tap again in the air"],
  ["Dodge", "Also breaks you free after a blow"],
  ["Spell", "Tap to take it in hand. The ground shows where it lands"],
  ["Attack", "Attacks, or casts the spell in hand. Red is out of range"],
  ["Flag", "Standings and map"],
] as const;

const gamepad = [
  ["Left stick", "Move"],
  ["Right stick", "Aim. Up aims further"],
  [cap("RT"), "Attack"],
  [cap("A"), "Jump, and again in the air"],
  [cap("B"), "Dodge. Also breaks you free after a blow"],
  [
    cap("X") + cap("Y") + cap("RB") + cap("LB"),
    "Take a spell in hand. The ground shows where it lands",
  ],
  [cap("RT"), "Cast it. Red is out of range"],
  [cap("LT"), "Put it away"],
  [cap("Select"), "Standings and map"],
] as const;

/** The controls of whatever the player holds. */
export const controlsList = () => {
  const mouseOrPad = controller() ? gamepad : keyboard;

  return `<dl class="controls">${(touch.matches ? fingers : mouseOrPad).map(([key, use]) => `<div><dt>${key}</dt><dd>${use}</dd></div>`).join("")}</dl>`;
};
