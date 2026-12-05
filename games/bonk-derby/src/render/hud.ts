import { isPadConnected } from "@vibedgames/gamepad/dom";

import { isMuted, sfx, sound, unlockAudio } from "../audio/sfx.ts";
import { BASE, CAR_RAMPS, rampCss } from "../pixel/palette.ts";
import { CAR_KINDS, KINDS, kindPips } from "../sim/kinds.ts";
import type { CarKind } from "../sim/kinds.ts";
import type { SpecialKind } from "../sim/specials.ts";
import { PadView } from "./pad.ts";
import type { PadFrame } from "./pad.ts";
import { Radar } from "./radar.ts";

export interface HudRow {
  key: string;
  name: string;
  css: string;
  score: number;
  me: boolean;
  /** Off the board right now. */
  out: boolean;
}

/** A label that rides over a car: its damage, and its name if it is somebody else. */
export interface HudTag {
  x: number;
  y: number;
  name: string;
  damage: number;
  /** The car's colour. */
  css: string;
  /** The player's own car: just the figure, larger. */
  me: boolean;
}

export interface HudCallbacks {
  onStart: () => void;
  /** The picker moved: the car type and which of the car colours. */
  onPick: (kind: CarKind, colour: number) => void;
  /** Back to the title to choose another car. */
  onGarage: () => void;
}

export type BannerTone = "good" | "bad" | "warn" | "plain";

/** What the title is showing: its menu, or one of the screens behind it. */
export type TitleScreen = "menu" | "garage" | "controls";

type GarageTab = "car" | "paint";

const SPECIAL_NAMES = {
  giant: "GIANT",
  magnet: "MAGNET",
  mine: "MINE",
  oil: "OIL SLICK",
  rocket: "ROCKET",
  seeker: "SEEKER",
  shield: "SHIELD",
  shock: "SHOCKWAVE",
  spring: "SPRING",
  turbo: "TURBO",
  wrench: "WRENCH",
  zap: "ZAP",
} as const satisfies Record<SpecialKind, string>;

export const specialName = (kind: SpecialKind) => SPECIAL_NAMES[kind];

const SPECIAL_HINTS = {
  giant: "GROW HUGE AND HARD TO THROW",
  magnet: "YANKS CARS TO YOUR NOSE",
  mine: "DROPS BEHIND YOU",
  oil: "A SLICK BEHIND YOU",
  rocket: "FIRES STRAIGHT AHEAD",
  seeker: "HUNTS THE CAR AHEAD",
  shield: "BLOCKS ONE BLOW",
  shock: "THROWS EVERYONE NEAR YOU",
  spring: "JUMP, AND STOMP WHERE YOU LAND",
  turbo: "A FREE BOOST",
  wrench: "MENDS ALL YOUR DAMAGE",
  zap: "STALLS EVERYONE NEAR YOU",
} as const satisfies Record<SpecialKind, string>;

/** One line on what a special does, led by the button that lets it go. */
export const specialHint = (kind: SpecialKind) => {
  const hint = SPECIAL_HINTS[kind];

  return document.body.classList.contains("touch") ? hint : `E: ${hint}`;
};

const PIPS = 5;
const TAGS = 8;
const FEED_LINES = 3;
const BOARD_ROWS = 3;
const SMALL_COLS = 350;
const SMALL_ROWS = 215;
const STACK_COLS = 380;
const MID_COLS = 560;
const PLATE_ROWS = 28;
const FLAT_ROWS = 260;
const FLAT_COLS = 300;

const el = (id: string) => {
  const node = document.querySelector<HTMLElement>(`#${id}`);

  if (!node) {
    throw new Error(`missing #${id}`);
  }

  return node;
};

const clockText = (ms: number) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));

  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/** The colour a damage figure is written in: it heats up as the car gets easier to throw. */
export const damageCss = (damage: number) => {
  if (damage < 40) {
    return "#fff0c8";
  }

  if (damage < 90) {
    return "#f4b93a";
  }

  return damage < 150 ? "#ff8a3a" : "#ff5040";
};

const percent = () => {
  const sign = document.createElement("span");
  sign.className = "pct";

  return sign;
};

const rowsKey = (rows: readonly HudRow[]) =>
  rows.map((row) => `${row.key}:${row.score}:${row.out ? 1 : 0}:${row.name}:${row.css}`).join("|");

const rowNode = (row: HudRow, rank: number | null) => {
  const node = document.createElement("div");
  node.dataset.me = row.me ? "1" : "0";
  node.dataset.out = row.out ? "1" : "0";

  if (rank !== null) {
    const place = document.createElement("em");
    place.textContent = String(rank);
    node.append(place);
  }

  const swatch = document.createElement("i");
  swatch.style.background = row.css;
  const name = document.createElement("span");
  name.textContent = row.name;
  const score = document.createElement("b");
  score.textContent = String(row.score);
  node.append(swatch, name, score);

  return node;
};

const pipRow = (label: string) => {
  const row = document.createElement("div");
  const name = document.createElement("span");
  name.textContent = label;
  row.append(name);
  const pips: HTMLElement[] = [];

  for (let i = 0; i < PIPS; i += 1) {
    const pip = document.createElement("i");
    pips.push(pip);
    row.append(pip);
  }

  return { pips, row };
};

/** The page around the canvas: everything here is DOM, laid over the art. */
export class Hud {
  readonly radar: Radar;
  private readonly pad: PadView;
  private readonly hud = el("hud");
  private readonly title = el("title");
  private readonly results = el("results");
  private readonly time = el("time");
  private readonly clock = el("clock");
  private readonly board = el("board");
  private readonly feedBox = el("feed");
  private readonly bannerBox = el("banner");
  private readonly countBox = el("count");
  private readonly net = el("net");
  private readonly pops = el("pops");
  private readonly controls = el("controls");
  private readonly showcase = el("showcase");
  private readonly kindName = el("kind-name");
  private readonly kindAttack = el("kind-attack");
  private readonly kindBlurb = el("kind-blurb");
  private readonly carName = el("car-name");
  private readonly carAttack = el("car-attack");
  private readonly sound = el("sound");
  private readonly hint = el("hint");
  private readonly chips = [...el("menu").querySelectorAll<HTMLElement>(".chip")];
  private readonly tabs = [...el("tabs").querySelectorAll<HTMLElement>("button")];
  private readonly kinds: HTMLElement[] = [];
  private readonly swatches: HTMLElement[] = [];
  private screen: TitleScreen = "menu";
  private tab: GarageTab = "car";
  private focus = 0;
  private readonly soundText = document.createTextNode("");
  private soundKey = "";
  private readonly stats: Record<"speed" | "power" | "endurance" | "reach", HTMLElement[]>;
  private readonly tags: { node: HTMLElement; pip: HTMLElement; text: Text; key: string }[] = [];
  private readonly tagBox = el("tags");
  private readonly callbacks: HudCallbacks;
  private kind: CarKind = "bumper";
  private colour = 0;
  private boardKey = "";
  private resultsKey = "";
  private lastCount = "";
  private unit = 2;
  private readonly held = el("held");
  private readonly replayBox = el("replay");
  private readonly replayLine = el("replay-line");
  private readonly replayTime = el("replay-time");
  private readonly replayBar = el("replay-bar");
  private readonly replaySkip = el("replay-skip");
  private replayKey = "";
  private said = "";
  private bannerUntil = 0;
  private clockKey = "";
  private padSeen = false;

  constructor(callbacks: HudCallbacks) {
    this.callbacks = callbacks;
    this.pad = new PadView(el("pad"));
    const canvas = document.querySelector<HTMLCanvasElement>("#radar");

    if (!canvas) {
      throw new Error("missing #radar");
    }

    this.radar = new Radar(canvas);

    this.sound.replaceChildren(this.soundText);

    for (const [index, chip] of this.chips.entries()) {
      chip.append(document.createElement("i"));
      chip.addEventListener("click", () => {
        this.focusOn(index, false);
        this.press();
      });
      chip.addEventListener("pointerenter", (event) => {
        if (event.pointerType === "mouse") {
          this.focusOn(index, true);
        }
      });
    }

    for (const tab of this.tabs) {
      tab.addEventListener("click", () => {
        this.openScreen("garage", tab.dataset.tab === "paint" ? "paint" : "car");
      });
    }

    el("back").addEventListener("click", () => {
      this.back();
    });
    el("garage").addEventListener("click", () => {
      callbacks.onGarage();
      this.openScreen("garage");
    });
    el("kind-prev").addEventListener("click", () => {
      this.stepKind(-1);
    });
    el("kind-next").addEventListener("click", () => {
      this.stepKind(1);
    });

    for (const kind of CAR_KINDS) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.textContent = KINDS[kind].name;
      cell.addEventListener("click", () => {
        this.setPick(kind, this.colour, true);
        sfx.menu(false);
      });
      this.kinds.push(cell);
      el("kinds").append(cell);
    }

    const speed = pipRow("SPEED");
    const power = pipRow("POWER");
    const endurance = pipRow("TOUGH");
    const reach = pipRow("REACH");
    el("kind-stats").append(speed.row, power.row, endurance.row, reach.row);

    this.stats = {
      endurance: endurance.pips,
      power: power.pips,
      reach: reach.pips,
      speed: speed.pips,
    };
    const row = el("swatches");

    for (const [index, ramp] of CAR_RAMPS.entries()) {
      const swatch = document.createElement("button");
      swatch.type = "button";
      swatch.style.background = rampCss(ramp, BASE + 1);
      swatch.setAttribute("aria-label", `Colour ${index + 1}`);
      swatch.addEventListener("click", () => {
        this.setPick(this.kind, index, true);
        sfx.menu(false);
      });
      this.swatches.push(swatch);
      row.append(swatch);
    }

    for (let i = 0; i < TAGS; i += 1) {
      const node = document.createElement("span");
      const pip = document.createElement("i");
      const text = document.createTextNode("");
      node.hidden = true;
      node.append(pip, text, percent());
      this.tags.push({ key: "", node, pip, text });
      this.tagBox.append(node);
    }

    this.writeControls();
    this.setPick(this.kind, this.colour, false);
    this.openScreen("menu");
  }

  showTitle(on: boolean) {
    this.title.dataset.on = on ? "1" : "0";

    if (!on) {
      this.openScreen("menu");
    }
  }

  /** Turn the title to its menu, its garage (on `tab`) or its list of controls. */
  openScreen(screen: TitleScreen, tab: "car" | "paint" = "car") {
    this.screen = screen;
    this.tab = tab;
    this.title.dataset.screen = screen;
    this.title.dataset.tab = tab;

    for (const node of this.tabs) {
      node.dataset.on = node.dataset.tab === tab ? "1" : "0";
    }

    if (screen === "menu") {
      this.focusOn(0, false);
    }

    this.writeHint();
  }

  /** The confirm button on the title: the lit menu line, or back out of a screen. */
  press() {
    if (this.title.dataset.on !== "1") {
      return;
    }

    if (this.screen !== "menu") {
      this.back();

      return;
    }

    const act = this.chips[this.focus]?.dataset.act;

    if (act === "play") {
      this.callbacks.onStart();
    } else if (act === "sound") {
      sound?.set(!isMuted());
      sfx.menu(true);
    } else if (act === "garage" || act === "controls") {
      unlockAudio();
      sfx.menu(true);
      this.openScreen(act);
    }
  }

  /** Back to the title's menu from a screen behind it. */
  back() {
    if (this.screen !== "menu") {
      sfx.menu(false);
      this.openScreen("menu");
    }
  }

  showHud(on: boolean) {
    this.hud.dataset.on = on ? "1" : "0";
  }

  /**
   * Size the page to the art: `unit` is one art pixel in page pixels, and every
   * length on the page is a count of those.
   */
  fit(unit: number, width: number, height: number) {
    const root = this.hud.ownerDocument.documentElement;
    const cols = width / unit;
    const rows = height / unit;
    this.unit = unit;
    root.style.setProperty("--u", `${unit}px`);
    root.classList.toggle("small", cols <= SMALL_COLS || rows <= SMALL_ROWS);
    root.classList.toggle("stack", cols <= STACK_COLS);
    root.classList.toggle("mid", cols < MID_COLS);
    root.classList.toggle("flat", rows <= FLAT_ROWS && cols >= FLAT_COLS);
  }

  /** The player's colour, as the HUD wears it. */
  setTint(css: string) {
    this.hud.ownerDocument.documentElement.style.setProperty("--me", css);
    this.pad.setTint(css);
  }

  /** Show `kind` in colour `colour` on the picker. `tell` passes the choice on. */
  setPick(kind: CarKind, colour: number, tell: boolean) {
    const def = KINDS[kind];
    const pips = kindPips(kind);
    this.kind = kind;
    this.colour = ((colour % CAR_RAMPS.length) + CAR_RAMPS.length) % CAR_RAMPS.length;
    this.kindName.textContent = def.name;
    this.kindAttack.textContent = def.attackName;
    this.kindBlurb.textContent = def.blurb;
    this.carName.textContent = def.name;
    this.carAttack.textContent = def.attackName;

    for (const [i, cell] of this.kinds.entries()) {
      cell.dataset.on = CAR_KINDS[i] === kind ? "1" : "0";
    }

    for (const [name, lit] of [
      ["speed", pips.speed],
      ["power", pips.power],
      ["endurance", pips.endurance],
      ["reach", pips.reach],
    ] as const) {
      for (const [i, pip] of this.stats[name].entries()) {
        pip.dataset.on = i < lit ? "1" : "0";
      }
    }

    for (const [i, swatch] of this.swatches.entries()) {
      swatch.dataset.on = i === this.colour ? "1" : "0";
    }

    this.setTint(rampCss(CAR_RAMPS[this.colour] ?? CAR_RAMPS[0], BASE + 1));

    if (tell) {
      this.callbacks.onPick(this.kind, this.colour);
    }
  }

  /**
   * A direction pressed on the title. On the menu `down` walks the lines and
   * `across` the cars; in the garage `across` walks the cars or the colours and
   * `down` changes tab.
   */
  nudge(across: number, down: number) {
    if ((across === 0 && down === 0) || this.title.dataset.on !== "1") {
      return;
    }

    if (this.screen === "menu") {
      const count = this.chips.length;
      this.focusOn((this.focus + down + count) % count, down !== 0);
      this.stepKind(across);
    } else if (this.screen === "garage") {
      if (down !== 0) {
        sfx.menu(false);
        this.openScreen("garage", this.tab === "car" ? "paint" : "car");
      }

      if (this.tab === "car") {
        this.stepKind(across);
      } else if (across !== 0) {
        sfx.menu(false);
        this.setPick(this.kind, this.colour + across, true);
      }
    }
  }

  /**
   * Where on the page the title leaves room for the car, as fractions of the
   * window, and how many art pixels wide and high that room is.
   */
  showcaseAt() {
    const box = this.showcase.getBoundingClientRect();
    const wide = window.innerWidth || 1;
    const high = window.innerHeight || 1;
    const room = Math.max(1, box.height - PLATE_ROWS * this.unit);

    return {
      high: room / this.unit,
      wide: box.width / this.unit,
      x: (box.left + box.width / 2) / wide,
      y: (box.top + room * 0.56) / high,
    };
  }

  /** `urgent` is the rim gone; `last` the final seconds, which the clock counts out. */
  setClock(msLeft: number, urgent: boolean, last: boolean) {
    const text = clockText(msLeft);
    const key = `${text}:${urgent ? 1 : 0}:${last ? 1 : 0}`;

    if (key !== this.clockKey) {
      this.clockKey = key;
      this.time.textContent = text;
      this.clock.dataset.urgent = urgent ? "1" : "0";
      this.clock.dataset.last = last ? "1" : "0";
    }
  }

  /**
   * The scoreboard: the leaders, and the player's own row wherever they stand.
   * Rebuilt only when something on it changed.
   */
  setBoard(rows: readonly HudRow[]) {
    const key = rowsKey(rows);

    if (key !== this.boardKey) {
      this.boardKey = key;
      this.board.replaceChildren(
        ...rows.flatMap((row, i) => (i < BOARD_ROWS || row.me ? [rowNode(row, i + 1)] : [])),
      );
    }
  }

  /** One line of the knock-off feed: who, and whom. `by` null is a car that fell on its own. */
  feed(by: HudRow | null, victim: HudRow) {
    const line = document.createElement("div");

    const add = (row: HudRow) => {
      const swatch = document.createElement("i");
      swatch.style.background = row.css;
      line.append(swatch, row.name);
    };

    const verb = document.createElement("em");
    verb.textContent = by ? "KO" : "FELL";

    if (by) {
      add(by);
      line.append(verb);
      add(victim);
    } else {
      add(victim);
      line.append(verb);
    }

    this.feedBox.append(line);
    line.addEventListener("animationend", () => {
      line.remove();
    });

    while (this.feedBox.children.length > FEED_LINES) {
      this.feedBox.firstElementChild?.remove();
    }
  }

  /** The action cluster this frame. */
  setPad(frame: PadFrame) {
    this.pad.draw(frame, this.unit, performance.now());
    const special = frame.special === "" ? "no special" : `special ${specialName(frame.special)}`;
    const said = `${frame.attack >= 1 ? "Attack ready" : "Attack recharging"}, ${special}`;

    if (said !== this.said) {
      this.said = said;
      this.held.textContent = said;
    }
  }

  /** The labels over the cars this frame, in page pixels. Any left over are hidden. */
  setTags(tags: readonly HudTag[]) {
    for (const [i, slot] of this.tags.entries()) {
      const tag = tags[i];
      const { node } = slot;

      if (tag) {
        const text = `${tag.name === "" ? "" : `${tag.name} `}${Math.round(tag.damage)}`;
        const key = `${text}:${tag.css}:${tag.me ? 1 : 0}`;

        if (slot.key !== key) {
          slot.key = key;
          node.dataset.me = tag.me ? "1" : "0";
          slot.text.data = text;
          slot.pip.style.background = tag.css;
          node.style.color = damageCss(tag.damage);
        }

        node.style.transform = `translate(${Math.round(tag.x)}px, ${Math.round(tag.y)}px) translate(-50%, -100%)`;
      }

      node.hidden = !tag;
    }
  }

  /** A line across the board for `ms`, with a smaller one under it if `sub` is given. */
  banner(text: string, tone: BannerTone, ms = 1600, sub = "") {
    const small = document.createElement("small");
    small.textContent = sub;
    this.bannerBox.replaceChildren(text, ...(sub === "" ? [] : [small]));
    this.bannerBox.dataset.tone = tone;
    this.bannerBox.dataset.on = "0";
    this.bannerUntil = performance.now() + ms;
    requestAnimationFrame(() => {
      this.bannerBox.dataset.on = "1";
    });
  }

  /** Call every frame: takes the banner down when its time is up. */
  tick() {
    if (this.bannerUntil > 0 && performance.now() > this.bannerUntil) {
      this.bannerUntil = 0;
      this.bannerBox.dataset.on = "0";
    }

    if (!this.padSeen && isPadConnected()) {
      this.padSeen = true;
      this.writeControls();
      this.writeHint();
    }

    const soundLabel = isMuted() ? "SOUND OFF" : "SOUND ON";

    if (soundLabel !== this.soundKey) {
      this.soundKey = soundLabel;
      this.soundText.data = soundLabel;
    }
  }

  /** The start count: "3", "2", "1", "GO", or "" for nothing, under the round's name if given. */
  count(text: string, title = "") {
    const key = `${text}|${title}`;

    if (key !== this.lastCount) {
      this.lastCount = key;
      this.countBox.dataset.go = text === "GO" ? "1" : "0";
      const digit = document.createElement("b");
      digit.textContent = text;
      const name = document.createElement("small");
      name.textContent = title;
      this.countBox.replaceChildren(...(title === "" ? [] : [name]), digit);
    }
  }

  /** Words that rise off a point on the page and fade. */
  pop(text: string, x: number, y: number, css: string) {
    if (x < 0 || x > window.innerWidth || y < 0 || y > window.innerHeight) {
      return;
    }

    const node = document.createElement("span");
    const root = this.pops.ownerDocument.documentElement;
    const rem = Number(getComputedStyle(root).fontSize.replace("px", ""));
    const side = Math.min(window.innerWidth / 2, (text.length * 0.4 + 0.5) * rem);
    const left = Math.min(window.innerWidth - side, Math.max(side, x));
    const top = Math.min(window.innerHeight - rem, Math.max(rem * 4, y));
    node.textContent = text;
    node.style.left = `${Math.round(left)}px`;
    node.style.top = `${Math.round(top)}px`;
    node.style.color = css;
    this.pops.append(node);
    node.addEventListener("animationend", () => {
      node.remove();
    });
  }

  /** What the replay's SKIP button does. */
  onSkip(skip: () => void) {
    this.replaySkip.addEventListener("click", skip);
  }

  /** The replay's frame, over a board the HUD has stepped back from. `css` is the colour of whoever did it. */
  showReplay(on: boolean, line = "", css = "") {
    const flag = on ? "1" : "0";
    this.hud.dataset.replay = flag;
    this.replayBox.dataset.on = flag;
    this.replayKey = "";

    if (on) {
      const chip = document.createElement("i");
      chip.style.background = css;
      this.replayLine.replaceChildren(...(css === "" ? [] : [chip]), line);
      this.bannerUntil = 0;
      this.bannerBox.dataset.on = "0";
    }
  }

  /** Where the replay has got to: seconds before its end, and 0–1 of the way through. */
  setReplay(left: number, done: number) {
    const text = Math.min(0, left).toFixed(1);
    const key = `${text}:${Math.round(done * 100)}`;

    if (key !== this.replayKey) {
      this.replayKey = key;
      this.replayTime.textContent = text;
      this.replayBar.style.width = `${Math.round(done * 100)}%`;
    }
  }

  setNet(text: string) {
    if (this.net.textContent !== text) {
      this.net.textContent = text;
    }
  }

  showResults(on: boolean, rows: readonly HudRow[] = [], won = false, next = "") {
    const rest = on ? "1" : "0";
    this.hud.dataset.rest = rest;
    this.tagBox.dataset.rest = rest;
    this.results.dataset.on = rest;

    if (!on) {
      this.resultsKey = "";

      return;
    }

    const key = `${won ? 1 : 0}|${rowsKey(rows)}`;

    if (this.resultsKey !== key) {
      this.resultsKey = key;
      const heading = el("results-title");
      heading.textContent = won ? "YOU WIN" : "ROUND OVER";
      heading.dataset.won = won ? "1" : "0";
      el("results-rows").replaceChildren(...rows.map((row, i) => rowNode(row, i + 1)));
    }

    el("results-next").textContent = next;
  }

  private focusOn(index: number, tell: boolean) {
    if (tell && index !== this.focus) {
      sfx.menu(false);
    }

    this.focus = index;

    for (const [i, chip] of this.chips.entries()) {
      chip.dataset.focus = i === index ? "1" : "0";
    }
  }

  private stepKind(by: number) {
    if (by === 0) {
      return;
    }

    const count = CAR_KINDS.length;
    const at = (CAR_KINDS.indexOf(this.kind) + by + count) % count;
    sfx.menu(false);
    this.setPick(CAR_KINDS[at] ?? "bumper", this.colour, true);
  }

  private writeHint() {
    const pad = this.padSeen;

    const go = pad ? "A" : "ENTER";
    const move = pad ? "STICK" : "ARROWS";

    const all: Record<TitleScreen, readonly (readonly [string, string])[]> = {
      controls: [[go, "back"]],
      garage: [
        [move, this.tab === "car" ? "car" : "colour"],
        [pad ? "UP DOWN" : "W S", "tab"],
        [go, "done"],
      ],
      menu: [
        [move, "choose"],
        [go, "select"],
      ],
    };

    const rows = all[this.screen];

    this.hint.replaceChildren(
      ...rows.flatMap(([key, what], i) => {
        const strong = document.createElement("b");
        strong.textContent = key;

        return [strong, ` ${what}${i < rows.length - 1 ? "   ·   " : ""}`];
      }),
    );
  }

  private writeControls() {
    const touch = document.body.classList.contains("touch");

    const rows: (readonly [string, string])[] = touch
      ? [
          ["DRAG", "up to go, across to steer"],
          ["BIG BUTTON", "attack"],
          ["TOP BUTTON", "use your special"],
          ["LOW BUTTON", "hold to boost"],
        ]
      : [
          ["W S", "go and back up"],
          ["A D", "steer"],
          ["SPACE", "attack"],
          ["E", "special"],
          ["SHIFT", "boost"],
          ["M", "sound on and off"],
        ];

    if (this.padSeen) {
      rows.push(["PAD", "stick, A attack, Y special, B boost"]);
    }

    this.controls.replaceChildren(
      ...rows.flatMap(([key, what]) => {
        const strong = document.createElement("b");
        strong.textContent = key;
        const text = document.createElement("span");
        text.textContent = what;

        return [strong, text];
      }),
    );
  }
}
