import { createSoundToggle, sealPointerEvents } from "@repo/embed";
import type { MuteAccessor } from "@repo/embed";

import type { Command } from "../input.ts";
import { coat } from "../render/palette.ts";
import { paletteOf } from "../render/seasons.ts";
import { BUILD_MENU, GRID, PIECES, WARES, WARE_SPECS } from "../shared/constants.ts";
import type { PieceKind, Ware } from "../shared/constants.ts";
import { TILE } from "../sim/map.ts";
import type { Stamps } from "../render/forts.ts";
import type { Relief } from "../sim/relief.ts";
import { starOf } from "../sim/world.ts";
import type { Team, Unit, World } from "../sim/world.ts";
import { icon } from "./icons.ts";
import type { IconName } from "./icons.ts";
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
  dot(g, x, y, r, wolf ? "#8460b8" : coat(u.skin));
};

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = "") => {
  const e = document.createElement(tag);
  e.className = cls;

  if (text) {
    e.textContent = text;
  }

  return e;
};

export interface HudHandlers {
  onPlay: () => void;
  onLook: (step: number) => void;
  onName: (name: string) => void;
  onPick: (slot: number) => void;
  onCommand: (id: Command) => void;
  sound: MuteAccessor;
}

export interface HudFrame {
  unit: Unit;
  gold: number;
  picked: number;
  priceOf: (slot: number) => number;
  leapReady: number;
  skillReady: number;
  improveCost: number;
}

/** Where someone's head is on screen, in clip space: -1 to 1. */
interface Head {
  foe: boolean;
  team: Team;
  x: number;
  y: number;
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

const SKILLS: {
  id: Command;
  key: string;
  sheep: [IconName, string];
  wolf: [IconName, string] | null;
}[] = [
  { id: "leap", key: "Space", sheep: ["leap", "Leap"], wolf: ["leap", "Pounce"] },
  { id: "skill", key: "Q", sheep: ["brace", "Brace"], wolf: ["howl", "Howl"] },
  { id: "improve", key: "E", sheep: ["improve", "Improve"], wolf: null },
  { id: "remove", key: "X", sheep: ["remove", "Undo"], wolf: null },
];

const set = (node: HTMLElement, text: string) => {
  if (node.textContent !== text) {
    node.textContent = text;
  }
};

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
  private readonly lookName = el("div", "look-name");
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
  private readonly skillButtons = new Map<
    Command,
    { price: HTMLElement; root: HTMLButtonElement; shade: HTMLElement }
  >();
  private readonly banner = el("div", "banner");
  private readonly feed = el("div", "feed");
  private readonly results = el("div", "results");
  private readonly coach = el("div", "coach patch");
  private readonly wait = el("div", "wait patch");
  private avoidAt = 0;
  private boxes: DOMRect[] = [];
  private readonly waitArrow = el("span", "wait-arrow", "➤");
  private readonly waitText = el("span", "wait-text");
  private readonly land = pen();
  private readonly map: HTMLCanvasElement = el("canvas", "map");
  private readonly shots: Map<PieceKind | Ware, string>;
  private readonly handlers: HudHandlers;
  private slots: Slot[] = [];
  private team: Team | null = null;
  private skyNight: boolean | null = null;
  private bannerUntil = 0;
  private flockKey = "";
  private lastGold = 0;
  private hushTimer = 0;

  constructor(studio: Studio, stamps: Stamps, name: string, handlers: HudHandlers) {
    this.shots = new Map<PieceKind | Ware, string>([...studio.pieces(stamps), ...studio.wares()]);
    this.handlers = handlers;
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
      this.map,
      this.feed,
      this.banner,
      this.coach,
      this.wait,
      bottom,
      this.skills,
      this.results,
      this.title,
    );

    this.results.hidden = true;
    this.coach.hidden = true;
    this.wait.hidden = true;
    const words = el("div", "wait-words");
    words.append(el("strong", "", "You're in the pen"), this.waitText);
    this.wait.append(this.waitArrow, words);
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
    const look = el("div", "look");

    const arrow = (step: number, label: string, glyph: string) => {
      const b = el("button", "arrow", glyph);
      b.type = "button";
      b.setAttribute("aria-label", label);
      b.addEventListener("click", () => {
        this.handlers.onLook(step);
      });

      return b;
    };

    look.append(arrow(-1, "previous scarf", "‹"), this.lookName, arrow(1, "next scarf", "›"));
    const play = el("button", "play", "Play");
    play.type = "button";
    play.addEventListener("click", () => {
      this.handlers.onPlay();
    });
    card.append(field, look, play);
    const how = el("p", "how");
    how.textContent = document.body.classList.contains("touch")
      ? "Drag to run. Tap with your other hand to build or bite."
      : "WASD to run. Click to build or bite. 1–9 to pick.";
    this.title.append(logo, line, card, how);
    createSoundToggle(this.title, { className: "sound", mute: this.handlers.sound });
  }

  setLook(name: string, skin: number) {
    set(this.lookName, name);
    this.lookName.style.setProperty("--coat", coat(skin));
  }

  showTitle(on: boolean) {
    this.title.hidden = !on;
    this.root.classList.toggle("playing", !on);
  }

  private buildBar(team: Team) {
    this.team = team;
    this.root.dataset.team = team;
    this.slots = [];
    this.cards.replaceChildren();
    this.skills.replaceChildren();
    this.skillButtons.clear();
    const count = team === "sheep" ? BUILD_MENU.length : WARES.length;

    for (let i = 0; i < count; i += 1) {
      const kind = BUILD_MENU[i] ?? "bale";
      const ware = WARES[i] ?? "fangs";
      const spec = team === "sheep" ? PIECES[kind] : WARE_SPECS[ware];
      const root = el("button", "card");
      root.type = "button";
      root.setAttribute("aria-label", `${spec.label}: ${spec.hint}`);

      const img = el("img", "shot");
      img.src = this.shots.get(team === "sheep" ? kind : ware) ?? "";
      img.alt = "";
      img.draggable = false;
      root.append(img);
      const cost = el("span", "cost");
      const name = el("span", "card-name", spec.label);
      root.append(el("span", "key", String(i + 1)), name, cost);
      root.addEventListener("click", () => {
        this.handlers.onPick(i);
      });
      root.addEventListener("pointerenter", () => {
        this.say(`${spec.label}: ${spec.hint}`);
      });
      root.addEventListener("pointerleave", () => {
        this.say("");
      });
      this.cards.append(root);
      this.slots.push({ cost, label: spec.label, name, root });
    }

    for (const s of SKILLS) {
      const face = s[team];

      if (!face) {
        continue;
      }

      const root = el("button", `skill skill-${s.id}`);
      root.type = "button";
      root.setAttribute("aria-label", face[1]);
      const shade = el("span", "shade");
      const price = el("span", "price");
      price.hidden = true;
      root.append(
        icon(face[0]),
        shade,
        price,
        el("span", "skill-name", face[1]),
        el("span", "key", s.key),
      );
      root.addEventListener("pointerdown", () => {
        this.handlers.onCommand(s.id);
      });
      this.skills.append(root);
      this.skillButtons.set(s.id, { price, root, shade });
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

    if (unit.team !== this.team) {
      this.buildBar(unit.team);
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
    this.shade("skill", frame.skillReady);
    const improve = this.skillButtons.get("improve");

    if (improve) {
      const none = frame.improveCost === Infinity;
      improve.root.classList.toggle("off", frame.improveCost > gold);
      improve.price.hidden = none;
      set(improve.price, none ? "" : String(frame.improveCost));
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

  /** One line of teaching that stays until it is done, or "" for none. */
  teach(text: string) {
    set(this.coach, text);
    this.coach.hidden = text === "";
  }

  /** While caught: which way the nearest free friend is, and how far. */
  waitFor(friend: { name: string; x: number; y: number } | null, me: Unit | null) {
    this.wait.hidden = me?.puff !== true;

    if (!me || !me.puff) {
      return;
    }

    this.waitArrow.hidden = friend === null;

    if (friend) {
      const turn = Math.atan2(friend.y - me.y, friend.x - me.x);
      const far = Math.round(Math.hypot(friend.x - me.x, friend.y - me.y));
      this.waitArrow.style.transform = `rotate(${turn.toFixed(2)}rad)`;
      set(this.waitText, `${friend.name} is ${far} tiles away. One touch frees you.`);
    } else {
      set(this.waitText, "Nobody is left to free you.");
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

    const whole = [this.coach, this.feed, this.clock, this.map, this.flock, this.purse];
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

    for (const p of world.pieces.values()) {
      if ((seen[p.y * GRID + p.x] ?? 0) > 0) {
        const wide = (PIECES[p.kind].size - 0.24) * s;
        g.fillStyle = "#f4c65c";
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
    this.results.replaceChildren(Hud.scene(world, me));
    this.results.hidden = false;
  }

  private static scene(world: World, me: Unit | null) {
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

    foot.append(el("p", "results-next"));
    card.append(head, foot);

    return card;
  }
}
