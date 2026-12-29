import { createSoundToggle, sealPointerEvents } from "@repo/embed";
import type { MuteAccessor } from "@repo/embed";

import type { Command } from "../input.ts";
import { coat } from "../render/palette.ts";
import { BUILD_MENU, GRID, PIECES, WARES, WARE_SPECS } from "../shared/constants.ts";
import type { PieceKind } from "../shared/constants.ts";
import type { Team, Unit, World } from "../sim/world.ts";
import { icon } from "./icons.ts";
import type { IconName } from "./icons.ts";
import type { Studio } from "./portraits.ts";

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

const SOIL = [
  [143, 208, 124],
  [58, 142, 90],
  [255, 240, 207],
  [125, 143, 159],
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

const scoreOf = (u: Unit) => (u.team === "sheep" ? u.saves * 2 : u.catches * 2 + u.smashed / 20);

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
  private readonly waitArrow = el("span", "wait-arrow", "➤");
  private readonly waitText = el("span", "wait-text");
  private readonly studio: Studio;
  private readonly map: HTMLCanvasElement = el("canvas", "map");
  private readonly shots: Map<PieceKind, string>;
  private readonly handlers: HudHandlers;
  private slots: Slot[] = [];
  private team: Team | null = null;
  private skyNight: boolean | null = null;
  private bannerUntil = 0;
  private flockKey = "";
  private lastGold = 0;
  private hushTimer = 0;

  constructor(studio: Studio, shots: Map<PieceKind, string>, name: string, handlers: HudHandlers) {
    this.studio = studio;
    this.shots = shots;
    this.handlers = handlers;
    this.clock.append(this.sky, this.clockTime, this.clockNote);
    this.purse.append(icon("acorn"), this.purseNum);
    this.map.width = GRID * 3;
    this.map.height = GRID * 3;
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

      if (team === "sheep") {
        const img = el("img", "shot");
        img.src = this.shots.get(kind) ?? "";
        img.alt = "";
        img.draggable = false;
        root.append(img);
      } else {
        root.append(icon(ware));
      }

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

  tell(text: string, mine: boolean) {
    if (this.feed.lastElementChild?.textContent === text) {
      return;
    }

    const line = el("div", mine ? "line mine" : "line", text);
    this.feed.append(line);

    while (this.feed.childElementCount > 2) {
      this.feed.firstElementChild?.remove();
    }

    window.setTimeout(() => {
      line.classList.add("gone");
      window.setTimeout(() => {
        line.remove();
      }, 400);
    }, 4200);
  }

  /** Let the clock fade while someone stands under it. */
  thin(on: boolean, tip: boolean) {
    this.top.classList.toggle("thin", on);
    this.coach.classList.toggle("thin", tip);
  }

  drawMap(world: World, seen: Uint8Array, shows: (u: Unit) => boolean, me: Unit | null) {
    const g = this.map.getContext("2d");

    if (!g || this.map.offsetParent === null) {
      return;
    }

    const S = 3;
    const px = g.createImageData(GRID * S, GRID * S);

    for (let y = 0; y < GRID * S; y += 1) {
      for (let x = 0; x < GRID * S; x += 1) {
        const i = Math.floor(y / S) * GRID + Math.floor(x / S);
        const [r, gr, b] = SOIL[world.groundAt(i % GRID, Math.floor(i / GRID))] ?? SOIL[0];
        const k = (seen[i] ?? 0) > 0 ? 1 : 0.6;
        px.data.set([r * k, gr * k, b * k + (1 - k) * 60, 255], (y * GRID * S + x) * 4);
      }
    }

    g.putImageData(px, 0, 0);

    for (const p of world.pieces.values()) {
      if ((seen[p.y * GRID + p.x] ?? 0) > 0) {
        const s = PIECES[p.kind].size * S;
        g.fillStyle = "#d99e35";
        g.fillRect(p.x * S, p.y * S, s, s);
      }
    }

    for (const u of world.units.values()) {
      if (!shows(u)) {
        continue;
      }

      g.fillStyle = u.team === "wolf" ? "#7a2f8a" : coat(u.skin);
      g.strokeStyle = u.id === me?.id ? "#ffffff" : "#43294f";
      g.lineWidth = 2;
      g.beginPath();
      g.arc(u.x * S, u.y * S, u.id === me?.id ? 6 : 4.5, 0, Math.PI * 2);
      g.fill();
      g.stroke();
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

  private member(u: Unit, cls: string, mine: boolean) {
    const spot = el("figure", mine ? `${cls} you` : cls);
    const img = el("img", "member-shot");
    img.src = this.studio.member(u.team, u.skin, u.puff);
    img.alt = "";
    spot.append(img, el("figcaption", "", mine ? "You" : u.name));

    return spot;
  }

  private scene(world: World, me: Unit | null) {
    const won = me === null || me.team === world.win;
    const card = el("div", won ? "ending won" : "ending lost");

    const line = [...world.units.values()]
      .filter((u) => u.owner === "" && u.team === world.win)
      .toSorted((a, b) => scoreOf(b) - scoreOf(a));

    const stand = el("div", line.length > 3 ? "stand" : "stand few");

    for (const [i, u] of line.entries()) {
      const spot = this.member(u, i === 0 ? "member star" : "member", u.id === me?.id);
      spot.style.order = String(i % 2 === 0 ? 10 + i : 10 - i);
      spot.style.setProperty("--i", String(i));
      stand.append(spot);
    }

    card.append(
      el("h2", "ending-title", headlineOf(world.win, me)),
      el(
        "p",
        "ending-why",
        world.win === "sheep" ? "The bell rang with sheep still free" : "Every sheep is in the pen",
      ),
      stand,
    );
    const [star] = line;

    if (star && scoreOf(star) > 0) {
      const name = star.id === me?.id ? "You" : star.name;
      card.append(el("p", "award", `${name} ${deedsOf(star)}: best of the round`));
    }

    if (me && me.team !== world.win) {
      const mine = el("div", "mine patch");
      const did = deedsOf(me);
      mine.append(
        this.member(me, "mine-shot", true),
        el("p", "mine-did", did === "" ? "You'll get them next round" : `You ${did}`),
      );
      card.append(mine);
    }

    card.append(el("p", "results-next"));

    return card;
  }
}
