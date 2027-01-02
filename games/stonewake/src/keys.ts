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
  [cap("Left click"), "Cast it. Where the ground is red it cannot reach"],
  [cap("Right click"), "Put it away"],
  [cap("Tab"), "Standings and map"],
] as const;

const fan = [
  { out: 0, turn: 0, radius: 36 },
  { out: 68, turn: 19, radius: 24 },
  { out: 126, turn: 0, radius: 26 },
  { out: 126, turn: 30, radius: 26 },
  { out: 126, turn: 60, radius: 26 },
  { out: 126, turn: 90, radius: 26 },
  { out: 68, turn: 71, radius: 24 },
].map(({ out, turn, radius }) => {
  const angle = (turn * Math.PI) / 180;

  return `<circle cx="${(-out * Math.cos(angle)).toFixed(1)}" cy="${(-out * Math.sin(angle)).toFixed(1)}" r="${radius - 4}"`;
});

const thumb = (word: string, ...lit: number[]) =>
  `<svg class="fan" viewBox="-156 -156 196 196" aria-hidden="true">${fan.map((circle, i) => `${circle}${lit.includes(i) ? ' class="lit"' : ""}/>`).join("")}</svg>${word}`;

const half = (word: string, left: number) =>
  `<svg class="fan" viewBox="0 0 56 40" aria-hidden="true"><rect x="2" y="6" width="52" height="28" rx="5"/><path class="lit" d="M${left + 2} 8H${left + 24}V32H${left + 2}Z"/></svg>${word}`;

const flag = `<svg class="fan" viewBox="0 0 28 28" aria-hidden="true"><path class="lit" d="M5 26 6 3Q11 1 15 4T26 3L24 16Q18 18 13 15T6 15"/></svg>`;

const fingers = [
  [half("Left thumb", 2), "Drag to move"],
  [half("Right thumb", 28), "Drag to aim. Up aims further"],
  [thumb("Attack", 0), "Attacks, or casts the spell in hand"],
  [thumb("Dodge", 1), "Also breaks you free after a blow"],
  [thumb("Jump", 6), "Tap again in the air"],
  [
    thumb("Spell", 2, 3, 4, 5),
    "Tap to aim it, tap again to put it away. Where the ground is red it cannot reach",
  ],
  [`${flag}Flag`, "Standings and map"],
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
  [cap("RT"), "Cast it. Where the ground is red it cannot reach"],
  [cap("LT"), "Put it away"],
  [cap("Select"), "Standings and map"],
] as const;

/** The controls of whatever the player holds. */
export const controlsList = () => {
  const mouseOrPad = controller() ? gamepad : keyboard;

  return `<dl class="controls">${(touch.matches ? fingers : mouseOrPad).map(([key, use]) => `<div><dt>${key}</dt><dd>${use}</dd></div>`).join("")}</dl>`;
};
