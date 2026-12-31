import { createSoundToggle, sealPointerEvents } from "@repo/embed";
import type { MuteAccessor } from "@repo/embed";

import type { Command } from "../input.ts";
import { FURS, coat } from "../render/palette.ts";
import { paletteOf } from "../render/seasons.ts";
import {
  ABILITY_SPECS,
  LEVEL_XP,
  TOP_LEVEL,
  buildsOf,
  kitOf,
  levelOf,
  topRank,
} from "../shared/breeds.ts";
import type { Ability, Breed, Picks } from "../shared/breeds.ts";
import { DIG_BEAT, DIG_SLACK, GRID, PIECES, WARES, WARE_SPECS } from "../shared/constants.ts";
import type { PieceKind, Ware } from "../shared/constants.ts";
import { TILE } from "../sim/map.ts";
import type { Stamps } from "../render/forts.ts";
import type { Relief } from "../sim/relief.ts";
import { World, canLearn, starOf } from "../sim/world.ts";
import type { Team, Unit } from "../sim/world.ts";
import { button, el, picture, set } from "./dom.ts";
import { icon } from "./icons.ts";
import type { IconName } from "./icons.ts";
import { Picker } from "./picker.ts";
import type { PickerHandlers } from "./picker.ts";
import type { Studio } from "./portraits.ts";

const pen = () => {
  const g = document.createElement("canvas").getContext("2d");

  if (!g) {
    throw new Error("This browser has no 2D canvas.");
  }

  return g;
};

const blend = (color: string, k: number) => `color-mix(in srgb, ${color} ${k * 100}%, #24465c)`;

const dot = (g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) => {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
};

const drawHead = (g: CanvasRenderingContext2D, u: Unit, s: number, mine: boolean) => {
  const wolf = u.team === "wolf";
  const r = (mine ? 2.3 : 1.7) * s;
  const x = u.x * s;
  const y = u.y * s;

  if (wolf) {
    g.fillStyle = "#3a2440";

    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(x + side * r * 1.1, y - r * 1.7);
      g.lineTo(x + side * r * 1.15, y);
      g.lineTo(x + side * r * 0.1, y - r * 0.8);
      g.fill();
    }
  }

  dot(g, x, y, r + 0.5 * s, mine ? "#ffffff" : "#3a2440");
  dot(g, x, y, r, wolf ? (FURS[u.skin]?.fur ?? "#8460b8") : coat(u.skin));
};

const drawDen = (g: CanvasRenderingContext2D, den: { x: number; y: number }, s: number) => {
  const [x, y, r] = [den.x * s, den.y * s, 4.6 * s];

  for (const [grow, color] of [
    [1.1 * s, "#fff0cf"],
    [0, "#e5402f"],
  ] as const) {
    g.fillStyle = color;
    g.strokeStyle = color;
    g.lineWidth = grow * 2;
    g.lineJoin = "round";
    g.beginPath();
    g.moveTo(x - r, y - r);
    g.lineTo(x - r * 0.35, y - r * 0.45);
    g.lineTo(x + r * 0.35, y - r * 0.45);
    g.lineTo(x + r, y - r);
    g.lineTo(x + r * 0.95, y + r * 0.2);
    g.lineTo(x, y + r);
    g.lineTo(x - r * 0.95, y + r * 0.2);
    g.closePath();

    if (grow > 0) {
      g.stroke();
    }

    g.fill();
  }

  for (const side of [-1, 1]) {
    dot(g, x + side * r * 0.4, y + r * 0.02, r * 0.17, "#fff0cf");
  }
};

export interface HudHandlers extends PickerHandlers {
  onPlay: () => void;
  /** Asked for the pick screen between rounds. */
  onRepick: () => void;
  onName: (name: string) => void;
  onSlot: (slot: number) => void;
  onCommand: (id: Command) => void;
  sound: MuteAccessor;
}

export interface HudFrame {
  unit: Unit;
  now: number;
  gold: number;
  picked: number;
  priceOf: (slot: number) => number;
  leapReady: number;
  skillReady: number;
}

/** Where someone's head is on screen, in clip space: -1 to 1. */
interface Head {
  foe: boolean;
  team: Team;
  x: number;
  y: number;
}

interface Skill {
  root: HTMLButtonElement;
  shade: HTMLElement;
  wait: HTMLElement;
  pips: HTMLElement[];
  add: HTMLElement;
}

interface Slot {
  root: HTMLButtonElement;
  cost: HTMLElement;
  name: HTMLElement;
  label: string;
}

const clock = (s: number) => {
  const t = Math.max(0, Math.ceil(s));

  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

const LETTERS = ["F", "l", "o", "c", "k", "f", "o", "r", "t"];

const LEARNT = 40;
const CRAG = [160, 156, 184] as const;
const SCAR = [214, 200, 178] as const;
const FORD = [150, 222, 214] as const;

const SOIL = [
  [143, 208, 124],
  [58, 142, 90],
  [255, 240, 207],
  [176, 160, 146],
  [85, 195, 214],
] as const;

const FIXED: {
  id: Command;
  key: string;
  hint: string;
  sheep: [IconName, string];
  wolf: [IconName, string] | null;
}[] = [
  {
    hint: "over a wall, even your own",
    id: "leap",
    key: "Space",
    sheep: ["leap", "Leap"],
    wolf: ["leap", "Pounce"],
  },
  {
    hint: "halves every bite on the walls round you",
    id: "power0",
    key: "Q",
    sheep: ["brace", "Brace"],
    wolf: null,
  },
  {
    hint: "takes back the last thing you built",
    id: "remove",
    key: "X",
    sheep: ["remove", "Undo"],
    wolf: null,
  },
];

const POWERS: { id: Command; learn: Command; key: string }[] = [
  { id: "power0", key: "Q", learn: "learn0" },
  { id: "power1", key: "E", learn: "learn1" },
  { id: "power2", key: "C", learn: "learn2" },
  { id: "power3", key: "R", learn: "learn3" },
];

const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

const deedsOf = (u: Unit) => {
  if (u.team === "sheep") {
    return u.saves > 0 ? `freed ${many(u.saves, "friend", "friends")}` : "";
  }

  const deeds = [
    u.catches > 0 ? `caught ${u.catches} sheep` : "",
    u.smashed > 0 ? `broke ${many(u.smashed, "wall", "walls")}` : "",
  ];

  return deeds.filter((d) => d !== "").join(" and ");
};

const headlineOf = (win: Team | null, me: Unit | null) => {
  if (me) {
    return me.team === win ? "You win!" : "You lose!";
  }

  return win === "sheep" ? "The flock wins!" : "The pack wins!";
};

const underCliff = (relief: Relief, i: number) => {
  const [x, y] = [i % GRID, Math.floor(i / GRID)];
  const here = relief.heightAt(x + 0.5, y + 0.5);

  return [
    { dx: 0, dy: -1, wall: relief.cliff(x, y - 1, "south") },
    { dx: 0, dy: 1, wall: relief.cliff(x, y, "south") },
    { dx: -1, dy: 0, wall: relief.cliff(x - 1, y, "east") },
    { dx: 1, dy: 0, wall: relief.cliff(x, y, "east") },
  ].some(({ dx, dy, wall }) => wall && relief.heightAt(x + 0.5 + dx, y + 0.5 + dy) > here);
};

const cover = (
  high: number,
  rocky: boolean,
  { crest, lawn }: ReturnType<typeof paletteOf>["map"],
) => {
  if (rocky) {
    return high > 1.4 ? SCAR : CRAG;
  }

  return high > 0.4 ? crest : lawn;
};

const soil = (tile: number, bare: readonly [number, number, number]) =>
  tile === TILE.tree || tile === TILE.grass ? bare : (SOIL[tile] ?? bare);

/** Everything drawn over the field: title, clock, flock, cards, skills, map, results. */
export class Hud {
  readonly root = el("div", "hud");
  private readonly title = el("div", "title");
  private readonly top = el("div", "top");
  private readonly clock = el("div", "clock");
  private readonly clockTime = el("span", "clock-time");
  private readonly clockNote = el("span", "clock-note");
  private readonly sky = el("span", "sky");
  private readonly flock = el("div", "flock");
  private readonly purse = el("div", "purse");
  private readonly purseNum = el("span", "purse-num", "0");
  private readonly cards = el("div", "cards");
  private readonly hint = el("div", "hint");
  private readonly skills = el("div", "skills");
  private readonly skillButtons = new Map<Command, Skill>();
  private readonly level = el("div", "level");
  private readonly levelNum = el("span", "level-num", "1");
  private readonly levelBar = el("span", "level-bar");
  private offered = "";
  private lastLevel = 0;
  readonly picker: Picker;
  private readonly banner = el("div", "banner");
  private readonly feed = el("div", "feed");
  private readonly results = el("div", "results");
  private readonly coach = el("div", "coach patch");
  private readonly wait = el("div", "wait patch");
  private avoidAt = 0;
  private boxes: DOMRect[] = [];
  private readonly waitArrow = el("span", "wait-arrow", "➤");
  private readonly waitText = el("span", "wait-text");
  private readonly digBar = el("span", "dig-bar");
  private readonly dig = el("button", "dig", "Dig!");
  private readonly stick = el("div", "stick-cue");
  private readonly land = pen();
  private readonly map: HTMLCanvasElement = el("canvas", "map");
  private readonly shots: Map<PieceKind | Ware | Ability, string>;
  private readonly handlers: HudHandlers;
  private slots: Slot[] = [];
  private breed: Breed | null = null;
  private team: Team | null = null;
  private skyNight: boolean | null = null;
  private bannerUntil = 0;
  private flockKey = "";
  private lastGold = 0;
  private hushTimer = 0;

  constructor(studio: Studio, stamps: Stamps, name: string, picks: Picks, handlers: HudHandlers) {
    const kits = new Map<PieceKind | Ability, string>([
      ...studio.pieces(stamps),
      ...studio.powers(),
    ]);

    this.shots = new Map<PieceKind | Ware | Ability, string>([...kits, ...studio.wares()]);
    this.handlers = handlers;
    this.picker = new Picker(kits, picks, handlers);
    this.level.append(el("span", "level-word", "Level"), this.levelNum, this.levelBar);
    this.clock.append(this.sky, this.clockTime, this.clockNote);
    this.purse.append(icon("acorn"), this.purseNum);
    this.map.width = GRID * 7;
    this.map.height = GRID * 7;
    this.land.canvas.width = GRID;
    this.land.canvas.height = GRID;
    this.buildTitle(name);
    const { top } = this;
    top.append(this.clock, this.flock);
    const bottom = el("div", "bottom");
    bottom.append(this.hint, this.cards);
    this.root.append(
      top,
      this.purse,
      this.level,
      this.map,
      this.feed,
      this.banner,
      this.coach,
      this.wait,
      this.stick,
      bottom,
      this.skills,
      this.results,
      this.title,
      this.picker.root,
    );

    this.results.hidden = true;
    this.coach.hidden = true;
    this.wait.hidden = true;
    this.stick.hidden = true;
    this.stick.append(el("i", ""));
    const words = el("div", "wait-words");
    words.append(el("strong", "", "You're in the pen"), this.waitText, this.digBar);
    const { dig } = this;
    dig.type = "button";
    dig.append(el("span", "key", "Space"), el("i", "dig-ring"));
    dig.addEventListener("pointerdown", (event) => {
      event.stopPropagation();
      this.handlers.onCommand("leap");
    });
    this.wait.append(this.waitArrow, words, dig);
    sealPointerEvents(this.wait, { keepClick: () => true });
    sealPointerEvents(this.cards, { keepClick: () => true });
    sealPointerEvents(this.skills, { keepClick: () => true });
    sealPointerEvents(this.title, { keepClick: () => true });
    document.body.append(this.root);
  }

  private buildTitle(name: string) {
    const logo = el("h1", "logo");

    for (const [i, letter] of LETTERS.entries()) {
      const span = el("span", "letter", letter);
      span.style.setProperty("--i", String(i));
      logo.append(span);
    }

    const line = el("p", "tagline", "Sheep build. Wolves bite. Don't get caught.");
    const card = el("div", "patch enter");
    const field = el("input", "name");
    field.value = name;
    field.maxLength = 12;
    field.setAttribute("aria-label", "Your name");
    field.addEventListener("input", () => {
      this.handlers.onName(field.value);
    });

    const play = button("play", "Play", () => {
      this.handlers.onPlay();
    });

    card.append(field, play);
    const how = el("p", "how");
    how.textContent = document.body.classList.contains("touch")
      ? "Drag to run. Tap with your other hand to build or bite."
      : "WASD to run. Click to build or bite. 1–4 to pick.";
    this.title.append(logo, line, card, how);
    createSoundToggle(this.title, { className: "sound", mute: this.handlers.sound });
  }

  showPicking(on: boolean) {
    this.root.classList.toggle("picking", on);
  }

  showTitle(on: boolean) {
    this.title.hidden = !on;
    this.root.classList.toggle("playing", !on);
  }

  private buildBar({ breed, team }: Unit) {
    this.team = team;
    this.breed = breed;
    this.root.dataset.team = team;
    this.slots = [];
    this.cards.replaceChildren();
    this.skills.replaceChildren();
    this.skillButtons.clear();
    this.level.hidden = team !== "wolf";

    const stock =
      team === "sheep"
        ? buildsOf(breed).map((kind) => ({
            short: PIECES[kind].label,
            ...PIECES[kind],
            shot: kind,
          }))
        : WARES.map((ware) => ({ ...WARE_SPECS[ware], short: WARE_SPECS[ware].label, shot: ware }));

    for (const [i, { hint, label, short, shot }] of stock.entries()) {
      const root = button("card", "", () => {
        this.handlers.onSlot(i);
      });

      root.setAttribute("aria-label", `${label}: ${hint}`);
      const cost = el("span", "cost");
      const name = el("span", "card-name", short);
      root.append(
        picture(this.shots.get(shot) ?? ""),
        el("span", "key", String(i + 1)),
        name,
        cost,
      );
      this.describe(root, `${label}: ${hint}`);
      this.cards.append(root);
      this.slots.push({ cost, label, name, root });
    }

    for (const s of FIXED) {
      const face = s[team];

      if (face) {
        const { root } = this.addSkill(s.id, s.key, face[1], icon(face[0]));

        if (s.hint !== "") {
          this.describe(root, `${face[1]}: ${s.hint}`);
        }
      }
    }

    if (team === "wolf") {
      for (const [slot, power] of kitOf(breed).entries()) {
        this.addPower(slot, power);
      }
    }
  }

  private describe(root: HTMLElement, text: string) {
    root.addEventListener("pointerenter", () => {
      this.say(text);
    });
    root.addEventListener("pointerleave", () => {
      this.say("");
    });
  }

  private addSkill(id: Command, key: string, label: string, face: Element) {
    const root = el("button", `skill skill-${id}`);
    root.type = "button";
    root.setAttribute("aria-label", label);

    const skill: Skill = {
      add: el("span", "skill-add", "+"),
      pips: [],
      root,
      shade: el("span", "shade"),
      wait: el("span", "skill-wait"),
    };

    skill.add.hidden = true;
    root.append(
      face,
      skill.shade,
      skill.wait,
      el("span", "skill-name", label),
      el("span", "key", key),
    );
    root.addEventListener("pointerdown", () => {
      this.handlers.onCommand(id);
    });
    this.skills.append(root);
    this.skillButtons.set(id, skill);

    return skill;
  }

  private addPower(slot: number, power: Ability) {
    const row = POWERS[slot];

    if (!row) {
      return;
    }

    const { hint, label } = ABILITY_SPECS[power];
    const skill = this.addSkill(row.id, row.key, label, picture(this.shots.get(power) ?? ""));
    skill.root.classList.add("power");
    skill.root.classList.toggle("ultimate", slot === 3);
    const pips = el("span", "pips");

    for (let i = 0; i < topRank(slot); i += 1) {
      const pip = el("i", "");
      pips.append(pip);
      skill.pips.push(pip);
    }

    skill.root.append(pips, skill.add);
    skill.add.addEventListener("pointerdown", (event) => {
      event.stopPropagation();
      this.handlers.onCommand(row.learn);
    });
    this.describe(skill.root, `${label}: ${hint}`);
  }

  /** What a click would do to the wall under the pointer, or "" for nothing. */
  offer(text: string) {
    if (text !== this.offered) {
      this.offered = text;
      window.clearTimeout(this.hushTimer);
      this.say(text);
    }
  }

  private say(text: string) {
    set(this.hint, text);
    this.hint.classList.toggle("on", text !== "");
  }

  /** Say what a picked card is for a moment, since touch has no hover. */
  explain(spec: { label: string; hint: string }) {
    this.say(`${spec.label}: ${spec.hint}`);
    window.clearTimeout(this.hushTimer);
    this.hushTimer = window.setTimeout(() => {
      this.say("");
    }, 2600);
  }

  update(world: World, now: number, frame: HudFrame | null) {
    this.updateClock(world, now);
    this.updateFlock(world);

    if (now > this.bannerUntil) {
      this.banner.classList.remove("on");
    }

    if (!frame) {
      return;
    }

    const { gold, unit } = frame;

    if (unit.team !== this.team || unit.breed !== this.breed) {
      this.buildBar(unit);
    }

    const whole = Math.max(0, Math.floor(gold));
    set(this.purseNum, String(whole));

    if (whole > this.lastGold + 3) {
      this.purse.classList.remove("bump");
      this.purse.getBoundingClientRect();
      this.purse.classList.add("bump");
    }

    this.lastGold = whole;
    this.root.classList.toggle("caught", unit.puff);

    for (const [i, slot] of this.slots.entries()) {
      const price = frame.priceOf(i);
      set(slot.cost, Number.isFinite(price) ? String(price) : "max");
      slot.root.classList.toggle("poor", !(gold >= price));
      slot.root.classList.toggle("picked", unit.team === "sheep" && i === frame.picked);

      if (unit.team === "wolf") {
        const levels = [unit.fangs, unit.frenzy, unit.paws];
        set(slot.name, (levels[i] ?? 0) > 0 ? `${slot.label} ${levels[i]}` : slot.label);
      }
    }

    this.shade("leap", frame.leapReady);

    if (unit.team === "sheep") {
      this.shade("power0", frame.skillReady);
    } else {
      this.updatePowers(unit, frame.now);
    }
  }

  private updatePowers(unit: Unit, now: number) {
    const level = levelOf(unit.xp);
    set(this.levelNum, String(level));
    const k = level >= TOP_LEVEL ? 1 : (unit.xp % LEVEL_XP) / LEVEL_XP;
    this.levelBar.style.setProperty("--k", k.toFixed(2));

    if (level > this.lastLevel && this.lastLevel > 0) {
      this.level.classList.remove("bump");
      this.level.getBoundingClientRect();
      this.level.classList.add("bump");
    }

    this.lastLevel = level;

    for (const [slot, power] of kitOf(unit.breed).entries()) {
      const id = POWERS[slot]?.id;
      const skill = id ? this.skillButtons.get(id) : undefined;
      const rank = unit.ranks[slot] ?? 0;

      if (!id || !skill) {
        continue;
      }

      const left = Math.max(0, (unit.ready[slot] ?? 0) - now);
      const rest = ABILITY_SPECS[power].rest[rank - 1] ?? 1;
      this.shade(id, rank === 0 ? 0 : 1 - left / rest);
      skill.root.classList.toggle("unlearnt", rank === 0);
      set(skill.wait, left > 0 ? String(Math.ceil(left)) : "");
      const open = canLearn(unit, slot);
      skill.add.hidden = !open;

      for (const [i, pip] of skill.pips.entries()) {
        pip.classList.toggle("on", i < rank);
      }
    }
  }

  private shade(id: Command, ready: number) {
    const b = this.skillButtons.get(id);
    b?.shade.style.setProperty("--left", `${Math.round((1 - ready) * 100)}%`);
    b?.root.classList.toggle("off", ready < 1);
  }

  private updateClock(world: World, now: number) {
    const hiding = now < world.huntAt;
    const left = hiding ? world.huntAt - now : world.endAt - now;
    set(this.clockTime, clock(left));
    const team = this.team ?? "sheep";
    const wait = team === "sheep" ? "until wolves wake" : "until you're out";
    set(this.clockNote, hiding ? wait : "to the bell");
    this.clock.classList.toggle("late", !hiding && left < 30);
    const night = world.isNight(now);

    if (night !== this.skyNight) {
      this.skyNight = night;
      this.sky.replaceChildren(icon(night ? "moon" : "sun"));
    }
  }

  private updateFlock(world: World) {
    const sheep = [...world.units.values()]
      .filter((u) => u.team === "sheep")
      .toSorted((a, b) => a.id.localeCompare(b.id));

    const key = sheep.map((u) => `${u.id}${u.puff ? 1 : 0}${u.skin}`).join(",");

    if (key === this.flockKey) {
      return;
    }

    this.flockKey = key;
    this.flock.replaceChildren(
      ...sheep.map((u) => {
        const pip = el("span", u.puff ? "pip out" : "pip");
        pip.style.setProperty("--coat", coat(u.skin));
        pip.title = u.puff ? `${u.name}, in the pen` : u.name;
        pip.append(icon("sheep"));

        return pip;
      }),
    );
  }

  /** Whether a banner is up, over the coach's line. */
  get shouting() {
    return this.banner.classList.contains("on");
  }

  /** Whether the coach's line has faded to show a body behind it. */
  get faded() {
    return this.coach.classList.contains("thin");
  }

  /** On a phone, a thumb that shows where to drag, until the player has. */
  cue(on: boolean) {
    this.stick.hidden = !on;
  }

  /** The dig button jumps for a scrape on the beat and shakes its head at one that isn't. */
  scraped(good: boolean) {
    this.dig.classList.remove("good", "bad");
    this.dig.getBoundingClientRect();
    this.dig.classList.add(good ? "good" : "bad");
  }

  /** One line of teaching, or "" for none. */
  teach(text: string) {
    set(this.coach, text);
    this.coach.hidden = text === "";
  }

  /** While caught: which way the nearest free friend is, and how far. */
  waitFor(friend: { name: string; x: number; y: number } | null, me: Unit | null, now: number) {
    this.wait.hidden = me?.puff !== true;

    if (!me || !me.puff) {
      return;
    }

    this.waitArrow.hidden = friend === null;
    this.digBar.style.setProperty("--k", World.digShare(me).toFixed(3));
    const beat = Math.max(0, now - me.graceUntil) % DIG_BEAT;
    this.dig.style.setProperty("--beat", (beat / DIG_BEAT).toFixed(3));
    this.dig.classList.toggle("ripe", World.offBeat(me, now) <= DIG_SLACK);

    if (me.digs === 0 && me.dug < LEARNT) {
      const press = document.body.classList.contains("touch") ? "Tap Dig" : "Press Space";
      set(this.waitText, `${press} each time the ring closes. You come up on the side you face.`);
    } else if (friend) {
      set(this.waitText, `${friend.name} can free you with one touch.`);
    } else {
      set(this.waitText, "Nobody is left to free you.");
    }

    if (friend) {
      const turn = Math.atan2(friend.y - me.y, friend.x - me.x);
      this.waitArrow.style.transform = `rotate(${turn.toFixed(2)}rad)`;
    }
  }

  shout(text: string, now: number, seconds: number, tone = "") {
    set(this.banner, text);
    this.banner.dataset.tone = tone;
    this.banner.classList.remove("on");
    this.banner.getBoundingClientRect();
    this.banner.classList.add("on");
    this.bannerUntil = now + seconds;
  }

  tell(text: string, tone: "" | "lost" | "mine") {
    if (this.feed.lastElementChild?.textContent === text) {
      return;
    }

    const line = el("div", `line ${tone}`, text);
    this.feed.append(line);

    while (this.feed.childElementCount > (document.body.classList.contains("touch") ? 1 : 2)) {
      this.feed.firstElementChild?.remove();
    }

    window.setTimeout(() => {
      line.classList.add("gone");
      window.setTimeout(() => {
        line.remove();
      }, 400);
    }, 4200);
  }

  /** Clear messages and panels off whoever stands under them. */
  avoid(heads: Head[]) {
    const now = performance.now();

    if (now < this.avoidAt) {
      return;
    }

    this.avoidAt = now + 120;
    const wide = window.innerWidth;
    const tall = window.innerHeight;
    this.boxes = [];

    const whole = [this.coach, this.feed, this.clock, this.map, this.flock, this.purse, this.level];
    const parts = [this.cards, this.skills].flatMap((row) => [...row.children]);

    const bodies = heads.map((h) => ({
      r: tall * (h.team === "wolf" ? 0.085 : 0.05),
      x: ((h.x + 1) / 2) * wide,
      y: ((1 - h.y) / 2) * tall,
    }));

    for (const node of [...whole, this.purse, ...parts]) {
      const box = node.getBoundingClientRect();

      if (box.width > 0) {
        this.boxes.push(box);
      }

      const under =
        box.width > 0 &&
        bodies.some(({ r, x, y }) => {
          const dx = Math.max(box.left - x, 0, x - box.right);
          const dy = Math.max(box.top - y - r * 0.3, 0, y + r * 0.3 - box.bottom);

          return Math.hypot(dx, dy) < r;
        });

      node.classList.toggle("thin", under);
    }
  }

  /** Whether a spot in clip space lies under a panel, where a name would print through it. */
  covers(x: number, y: number) {
    const px = ((x + 1) / 2) * window.innerWidth;
    const py = ((1 - y) / 2) * window.innerHeight;

    return this.boxes.some(
      (b) => px > b.left - 24 && px < b.right + 24 && py > b.top - 18 && py < b.bottom + 18,
    );
  }

  drawMap(
    world: World,
    seen: Uint8Array,
    shows: (u: Unit) => boolean,
    me: Unit | null,
    night: boolean,
  ) {
    const g = this.map.getContext("2d");

    if (!g || this.map.offsetParent === null) {
      return;
    }

    this.drawLand(g, world, seen, night);
    const s = this.map.width / GRID;

    drawDen(g, world.den, s);

    for (const p of world.pieces.values()) {
      if ((seen[p.y * GRID + p.x] ?? 0) > 0) {
        const wide = (PIECES[p.kind].size - 0.24) * s;
        g.fillStyle = PIECES[p.kind].role === "ultimate" ? "#ff8f5a" : "#f4c65c";
        g.strokeStyle = "#8f5644";
        g.lineWidth = 0.28 * s;
        g.beginPath();
        g.roundRect((p.x + 0.12) * s, (p.y + 0.12) * s, wide, wide, 0.5 * s);
        g.fill();
        g.stroke();
      }
    }

    for (const u of world.units.values()) {
      if (shows(u)) {
        drawHead(g, u, s, u.id === me?.id);
      }
    }
  }

  private drawLand(g: CanvasRenderingContext2D, world: World, seen: Uint8Array, night: boolean) {
    const size = this.map.width;
    const s = size / GRID;
    const px = this.land.createImageData(GRID, GRID);
    const dimRed = night ? 0.62 : 1;
    const dimGreen = night ? 0.5 : 1;
    const lit = (i: number) => (seen[i] ?? 0) > 0;
    const { map } = paletteOf(world.field.season);
    const { wood } = map;
    const grove: number[] = [];

    const wades = (x: number, y: number) =>
      world.field.shallows.some((p) => Math.hypot(p.x - x, p.y - y) < p.r);

    for (let i = 0; i < GRID * GRID; i += 1) {
      const tile = world.groundAt(i % GRID, Math.floor(i / GRID));
      const wet = tile === TILE.grass && wades((i % GRID) + 0.5, Math.floor(i / GRID) + 0.5);
      const high = world.heightAt((i % GRID) + 0.5, Math.floor(i / GRID) + 0.5);
      const rocky = world.field.relief.isStone(i % GRID, Math.floor(i / GRID));
      const bare = cover(high, rocky, map);
      const [r, gr, b] = wet ? FORD : soil(tile, bare);
      const foot = underCliff(world.field.relief, i);
      const sun = rocky ? 0 : Math.max(0, high - 1) * 0.24;
      const k = (lit(i) ? 1 : 0.62) * (1 + high * (night ? 0.42 : 0.17)) * (foot ? 0.55 : 1);
      px.data.set(
        [
          (r + (244 - r) * sun) * k * dimRed,
          (gr + (240 - gr) * sun) * k * dimGreen,
          b * k + Math.max(0, 1 - k) * (tile === TILE.rock ? 40 : 90),
          255,
        ],
        i * 4,
      );

      if (tile === TILE.tree) {
        grove.push(i);
      }
    }

    this.land.putImageData(px, 0, 0);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(this.land.canvas, 0, 0, size, size);
    g.save();
    g.strokeStyle = night ? "#8d7fc4" : "#efdcae";
    g.globalAlpha = 0.75;
    g.lineWidth = 1.7 * s;
    g.lineCap = "round";

    for (const trail of world.field.trails) {
      g.beginPath();

      for (const { x, y } of trail) {
        g.lineTo(x * s, y * s);
      }

      g.stroke();
    }

    g.restore();
    const [bright, dull] = night ? ["#4a5aa8", "#37387a"] : [wood, blend(wood, 0.55)];

    for (const i of grove) {
      const color = (lit(i) ? bright : dull) ?? map.wood;
      dot(g, ((i % GRID) + 0.5) * s, (Math.floor(i / GRID) + 0.5) * s, 0.85 * s, color);
    }
  }

  showResults(world: World | null, me: Unit | null, next: number) {
    if (!world || world.win === null) {
      this.results.hidden = true;
      this.root.classList.remove("over");

      return;
    }

    if (this.results.hidden === false) {
      const note = this.results.querySelector<HTMLElement>(".results-next");

      if (note) {
        set(note, `Next round in ${Math.max(0, Math.ceil(next))}`);
      }

      return;
    }

    this.root.classList.add("over");
    this.results.replaceChildren(this.scene(world, me));
    this.results.hidden = false;
  }

  private scene(world: World, me: Unit | null) {
    const won = me === null || me.team === world.win;
    const card = el("div", won ? "ending won" : "ending lost");

    const head = el("div", "ending-head");
    head.append(
      el("h2", "ending-title", headlineOf(world.win, me)),
      el(
        "p",
        "ending-why",
        world.win === "sheep" ? "The bell rang with sheep still free" : "Every sheep is in the pen",
      ),
    );
    const foot = el("div", "ending-foot");
    const star = starOf(world);

    if (star) {
      const name = star.id === me?.id ? "You" : star.name;
      foot.append(el("p", "award", `${name} ${deedsOf(star)}: best of the round`));
    }

    if (me && me.team !== world.win) {
      const did = deedsOf(me);
      foot.append(el("p", "mine", did === "" ? "You'll get them next round" : `You ${did}`));
    }

    foot.append(
      el("p", "results-next"),
      button("repick", "Change your animals", () => {
        this.handlers.onRepick();
      }),
    );
    card.append(head, foot);

    return card;
  }
}
