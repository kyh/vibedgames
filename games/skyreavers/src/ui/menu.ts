import { createSoundToggle } from "@repo/embed";
import type { MuteAccessor } from "@repo/embed";

import { CONTRACTS, HANGAR, LEVELS, SPECIALS } from "../sim/planes.ts";
import { SKY_MODES } from "../render/sky.ts";

const ICONS = [
  "M5 19l3-7 9-9 4-1-1 4-9 9-7 3zM9 10H4l-2 4 4-1M14 15v5l4-2v-4M4 20l-2 2",
  "M13 2L4 14h7l-2 8 11-13h-7z",
  "M12 2c1 5-4 6-4 11a4 4 0 0 0 8 0c0-2-1-3-1-3 2 1 4 3 4 6a7 7 0 0 1-14 0C5 9 11 7 12 2z",
  "M3 21L18 6M10 6l11-4-4 11-2-6zM4 12c3 7 7 9 10 6",
] as const;

const svg = (path: string, filled: boolean) => {
  const ns = "http://www.w3.org/2000/svg";
  const el = document.createElementNS(ns, "svg");
  el.setAttribute("viewBox", "0 0 24 24");
  el.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(ns, "path");
  p.setAttribute("d", path);
  p.setAttribute("stroke", "currentColor");
  p.setAttribute("stroke-width", "2");
  p.setAttribute("stroke-linejoin", "round");
  p.setAttribute("stroke-linecap", "round");
  p.setAttribute("fill", filled ? "currentColor" : "none");
  el.append(p);

  return el;
};

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = "") => {
  const node = document.createElement(tag);

  if (className) {
    node.className = className;
  }

  if (text) {
    node.textContent = text;
  }

  return node;
};

const LOGO = `
<svg viewBox="0 0 600 220" class="logo-svg" aria-label="Skyreavers">
  <defs>
    <linearGradient id="lg-gold" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffe27a"/><stop offset="1" stop-color="#ff9e1b"/>
    </linearGradient>
  </defs>
  <path d="M150 62 L590 62 L572 158 L132 158 Z" fill="#1a162e"/>
  <path d="M160 70 L578 70 L574 86 L157 86 Z" fill="#2e6f8e"/>
  <circle cx="86" cy="110" r="82" fill="#1a162e"/>
  <circle cx="86" cy="110" r="72" fill="#2e6f8e" stroke="#ffc632" stroke-width="6"/>
  ${Array.from({ length: 12 }, (_, i) => `<circle cx="${(86 + Math.sin((i * Math.PI) / 6) * 66).toFixed(1)}" cy="${(110 - Math.cos((i * Math.PI) / 6) * 66).toFixed(1)}" r="4" fill="#ffc632"/>`).join("")}
  <g fill="#fff3d1" stroke="#1a162e" stroke-width="5" transform="rotate(-20 86 110)">
    <path d="M80 50 Q90 80 92 110 Q90 140 80 170 L74 170 Q80 140 80 110 Q80 80 74 50 Z"/>
    <path d="M26 104 Q56 114 86 116 Q116 114 146 104 L146 98 Q116 108 86 106 Q56 108 26 98 Z"/>
  </g>
  <circle cx="86" cy="110" r="14" fill="#e8401f" stroke="#1a162e" stroke-width="5"/>
  <text x="372" y="136" text-anchor="middle" class="logo-word" stroke="#1a162e" stroke-width="12" paint-order="stroke" fill="url(#lg-gold)">SKYREAVERS</text>
  <path d="M250 166 L520 166 L510 196 L240 196 Z" fill="#e8401f" stroke="#1a162e" stroke-width="5"/>
  <text x="380" y="188" text-anchor="middle" class="logo-tag" fill="#fff3d1">FOUR-PILOT AIR RAID</text>
</svg>`;

export interface MenuOptions {
  plane: number;
  special: number;
  level: number;
  sky: number;
  name: string;
  mute: MuteAccessor;
  onPlay: () => void;
  onPlane: (i: number) => void;
  onSpecial: (i: number) => void;
  onLevel: (i: number) => void;
  onSky: (i: number) => void;
  onName: (name: string) => void;
  onAgain: () => void;
  onHangar: () => void;
  onPause: () => void;
  click: () => void;
}

/** The DOM layers over the game: hangar title card, results buttons and the in-flight pause button. */
export class Menu {
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly results: HTMLElement;
  private readonly flight: HTMLElement;
  private readonly planeName: HTMLElement;
  private readonly planeRole: HTMLElement;
  private readonly planeCount: HTMLElement;
  private readonly planeStats: HTMLElement;
  private readonly specialName: HTMLElement;
  private readonly specialTip: HTMLElement;
  private readonly specialButtons: HTMLButtonElement[] = [];
  private readonly levelLabel: HTMLElement;
  private readonly skyLabel: HTMLElement;
  private readonly againLabel: HTMLElement;
  private readonly crewNote: HTMLElement;
  private readonly opts: MenuOptions;
  plane: number;
  special: number;
  level: number;
  sky: number;

  constructor(root: HTMLElement, opts: MenuOptions) {
    this.root = root;
    this.opts = opts;
    this.plane = opts.plane;
    this.special = opts.special;
    this.level = opts.level;
    this.sky = opts.sky;
    this.title = el("div", "title-card");
    const logo = el("div", "logo");
    logo.innerHTML = LOGO;
    const brand = el("div", "brand");
    brand.append(logo);
    const play = el("button", "takeoff");
    play.type = "button";
    play.append(
      el("span", "takeoff-chev", "»"),
      el("span", "takeoff-label", "LAUNCH"),
      el("kbd", "", "ENTER ↵"),
    );
    play.addEventListener("click", () => {
      opts.onPlay();
    });
    const mission = el("button", "mission-pick");
    mission.type = "button";
    mission.append(
      el("span", "mission-tag", "CO-OP RAID"),
      el("span", "mission-name", "IRON GALE  /  "),
    );
    this.levelLabel = el("span", "mission-level");
    mission.append(this.levelLabel, el("span", "mission-chev", "›"));
    mission.addEventListener("click", () => {
      this.setLevel((this.level + 1) % LEVELS.length);
      opts.click();
    });
    this.crewNote = el("div", "crew-note", "Up to 4 pilots per raid  ·  joins the next open sky");
    const nameRow = el("label", "callsign");
    nameRow.append(el("span", "", "CALLSIGN"));
    const name = el("input");
    name.value = opts.name;
    name.maxLength = 12;
    name.spellcheck = false;
    name.addEventListener("change", () => {
      const v = name.value
        .trim()
        .replaceAll(/[^\w -]/gu, "")
        .slice(0, 12);

      name.value = v || opts.name;
      opts.onName(name.value);
    });
    nameRow.append(name);
    const side = el("div", "hangar");
    const head = el("div", "hangar-head");
    head.append(el("span", "hangar-title", "HANGAR"), nameRow);
    const picker = el("div", "plane-pick");
    const prev = el("button", "arrow", "‹");
    prev.type = "button";
    prev.setAttribute("aria-label", "Previous plane");
    const next = el("button", "arrow", "›");
    next.type = "button";
    next.setAttribute("aria-label", "Next plane");
    const card = el("div", "plane-card");
    this.planeCount = el("small", "plane-count");
    this.planeName = el("strong", "plane-name");
    this.planeRole = el("span", "plane-role");
    this.planeStats = el("div", "plane-stats");
    card.append(this.planeCount, this.planeName, this.planeRole, this.planeStats);
    prev.addEventListener("click", () => {
      this.setPlane((this.plane + HANGAR.length - 1) % HANGAR.length);
      opts.click();
    });
    next.addEventListener("click", () => {
      this.setPlane((this.plane + 1) % HANGAR.length);
      opts.click();
    });
    picker.append(prev, card, next);
    const specials = el("div", "special-pick");
    const info = el("div", "special-info");
    this.specialName = el("strong");
    this.specialTip = el("small");
    info.append(this.specialName, this.specialTip);
    const slots = el("div", "special-slots");

    for (const [i, def] of SPECIALS.entries()) {
      const b = el("button", "slot");
      b.type = "button";
      b.title = `${i + 1}  ${def.title}`;
      b.setAttribute("aria-label", def.title);
      b.style.setProperty("--slot", def.color);
      b.append(svg(ICONS[i] ?? ICONS[0], i === 1 || i === 2));
      b.addEventListener("click", () => {
        this.setSpecial(i);
        opts.click();
      });
      this.specialButtons.push(b);
      slots.append(b);
    }

    specials.append(info, slots);
    const brief = el("ol", "briefing");

    for (const [step, goal] of CONTRACTS[0]?.steps ?? []) {
      const item = el("li");
      item.append(el("strong", "", step), el("small", "", goal));
      brief.append(item);
    }

    side.append(head, picker, specials, mission, this.crewNote, brief, play);
    const tools = el("div", "title-tools");
    const sky = el("button", "tool");
    sky.type = "button";
    this.skyLabel = el("span");
    sky.append(this.skyLabel, el("kbd", "", "V"));
    sky.addEventListener("click", () => {
      this.cycleSky();
      opts.click();
    });
    tools.append(sky);
    createSoundToggle(tools, { className: "tool sound", mute: opts.mute });
    const bar = el("div", "keys-bar");

    for (const [k, v] of [
      ["Mouse / WASD", "Fly"],
      ["LMB / Space", "Guns"],
      ["RMB / X", "Special"],
      ["Wheel / C", "Switch"],
      ["F", "Pursue"],
      ["MMB / Q E", "Roll"],
      ["Shift", "Boost"],
      ["Esc", "Pause"],
    ] as const) {
      const item = el("span", "key");
      item.append(el("kbd", "", k), el("span", "", v));
      bar.append(item);
    }

    const dock = el("div", "dock");
    dock.append(tools, bar);
    this.title.append(brand, side, dock);
    this.results = el("div", "results-card");
    const again = el("button", "takeoff small");
    again.type = "button";
    this.againLabel = el("span", "takeoff-label", "FLY AGAIN");
    again.append(el("span", "takeoff-chev", "»"), this.againLabel, el("kbd", "", "ENTER"));
    again.addEventListener("click", () => {
      opts.onAgain();
    });
    const hangar = el("button", "ghost");
    hangar.type = "button";
    hangar.textContent = "RETURN TO HANGAR";
    hangar.addEventListener("click", () => {
      opts.onHangar();
    });
    this.results.append(again, hangar);
    this.flight = el("div", "flight-ui");
    const pause = el("button", "pause-button");
    pause.type = "button";
    pause.setAttribute("aria-label", "Pause");
    pause.textContent = "❚❚";
    pause.addEventListener("click", () => {
      opts.onPause();
    });
    this.flight.append(pause);
    root.append(this.title, this.results, this.flight);
    this.setPlane(this.plane, false);
    this.setSpecial(this.special, false);
    this.setLevel(this.level, false);
    this.setSky(this.sky, false);
    this.show("title");
  }

  show(which: "title" | "flight" | "results") {
    this.title.hidden = which !== "title";
    this.results.hidden = which !== "results";
    this.flight.hidden = which === "title";
    this.root.dataset.screen = which;
  }

  setPlane(i: number, notify = true) {
    this.plane = i;
    const kit = HANGAR[i] ?? HANGAR[0];

    if (!kit) {
      return;
    }

    this.planeCount.textContent = `BAY ${i + 1}/${HANGAR.length}`;
    this.planeName.textContent = kit.name.toUpperCase();
    this.planeRole.textContent = `${kit.role}  ·  ${kit.gun.toUpperCase()}`;
    this.planeStats.replaceChildren();

    for (const [label, value] of [
      ["ARMOR", kit.armor / 160],
      ["SPEED", kit.speed / 79],
      ["TURN", kit.turn / 1.87],
      ["PUNCH", (kit.damage / kit.shot / (19 / 0.294)) * 0.9],
    ] as const) {
      const row = el("div", "stat");
      const bar = el("i");
      bar.style.setProperty("--v", String(Math.min(1, value)));
      row.append(el("span", "", label), bar);
      this.planeStats.append(row);
    }

    if (notify) {
      this.opts.onPlane(i);
    }
  }

  setSpecial(i: number, notify = true) {
    this.special = i;
    const def = SPECIALS[i] ?? SPECIALS[0];
    this.specialName.textContent = def?.title.toUpperCase() ?? "";
    this.specialName.style.color = def?.color ?? "";
    this.specialTip.textContent = def?.tip ?? "";

    for (const [j, b] of this.specialButtons.entries()) {
      b.setAttribute("aria-pressed", String(i === j));
    }

    if (notify) {
      this.opts.onSpecial(i);
    }
  }

  setLevel(i: number, notify = true) {
    this.level = i;
    const lv = LEVELS[i] ?? LEVELS[1];
    this.levelLabel.textContent = lv?.name ?? "";
    this.crewNote.textContent = `${lv?.tip ?? ""}  ·  up to 4 pilots`;

    if (notify) {
      this.opts.onLevel(i);
    }
  }

  setSky(i: number, notify = true) {
    this.sky = i;
    this.skyLabel.textContent = SKY_MODES[i] ?? "AUTO SKY";

    if (notify) {
      this.opts.onSky(i);
    }
  }

  cycleSky() {
    this.setSky((this.sky + 1) % SKY_MODES.length);
  }

  setAgainLabel(host: boolean) {
    this.againLabel.textContent = host ? "FLY AGAIN" : "ASK FOR ANOTHER RUN";
  }
}
