import { cpuInput } from "./cpu.ts";
import { keyLabel } from "./keyboard.ts";
import { sceneNames, stageList } from "./menus.ts";
import { createMatch } from "./sim.ts";
import { launchPath } from "./trajectory.ts";
import type { Point } from "./trajectory.ts";
import { heroes, neutral } from "./types.ts";
import type { Input, Match } from "./types.ts";

const opponents = ["Stand", "Shield", "Jump", "Spar"] as const;
const speeds = [1, 0.5, 0.25, 0] as const;

const cycle = <T>(list: readonly T[], item: T) =>
  list[(list.indexOf(item) + 1) % list.length] ?? item;

const tool = (action: string, label: string, value = "") =>
  `<button type="button" data-action="lab-${action}">${label}${value ? `<b>${value}</b>` : ""}</button>`;

const drills = [
  {
    title: "Close the gap",
    move: "right",
    pad: "Stick →",
    touch: "Stick →",
    tip: "Move toward your opponent.",
    success: (m: Match) => m.fighters[0].x > 575,
  },
  {
    title: "Double jump",
    move: "jump",
    pad: "A",
    touch: "Jump",
    tip: "Jump again while you’re in the air.",
    success: (m: Match) => m.fighters[0].jumps === 0 && m.fighters[0].action === "jump",
  },
  {
    title: "First contact",
    move: "attack",
    pad: "X",
    touch: "Strike",
    tip: "Face your rival and land a strike.",
    success: (m: Match) => m.fighters[1].damage > 0 && m.fighters[0].action === "attack",
  },
  {
    title: "Hold your ground",
    move: "shield",
    pad: "RT",
    touch: "Shield",
    tip: "Stand still and hold your shield to block the next hit.",
    success: (m: Match) => m.events.some((e) => e.type === "block"),
  },
  {
    title: "Break their guard",
    move: "grab",
    pad: "LB",
    touch: "Grab",
    tip: "Grab the shielding rival at close range.",
    success: (m: Match) => m.fighters[1].damage > 0 && m.fighters[0].action === "grab",
  },
  {
    title: "Rise again",
    move: "special",
    pad: "↑ + B",
    touch: "↑ + Special",
    tip: "Aim up and use a special to launch into the air.",
    success: (m: Match) => m.fighters[0].action === "recovery",
  },
  {
    title: "Finish the fight",
    move: "smash",
    pad: "Y",
    touch: "Smash",
    tip: "Land a heavy smash on a damaged rival to score a ring-out.",
    success: (m: Match) => m.fighters[1].action === "ko",
  },
] satisfies {
  title: string;
  move: keyof Input;
  pad: string;
  touch: string;
  tip: string;
  success: (m: Match) => boolean;
}[];

const touch = matchMedia("(any-pointer: coarse)");

export class Practice {
  private opponent: (typeof opponents)[number] = "Stand";
  private damage = 0;
  path: Point[] = [];
  private preview = false;
  private speed: (typeof speeds)[number] = 1;
  private budget = 0;
  private increment = false;
  private lesson = -1;
  private hold = 0;
  private panelOpen = false;
  private readonly bar: HTMLElement;
  private readonly pad: boolean;

  constructor(bar: HTMLElement, pad: boolean, guide: boolean) {
    this.bar = bar;
    this.pad = pad;
    this.lesson = guide ? 0 : -1;
  }

  private render(m: Match) {
    const drill = drills[this.lesson];

    if (drill) {
      const keyboard =
        (drill.move === "special" ? `${keyLabel("up")} + ` : "") + keyLabel(drill.move);

      const manual = touch.matches ? drill.touch : keyboard;
      const key = this.pad ? drill.pad : manual;
      this.bar.innerHTML = `<div class="lesson"><div><strong>${this.lesson + 1}/${drills.length} · ${this.hold ? "Nice work!" : drill.title}</strong><span>${drill.tip}</span></div><kbd>${key}</kbd>${tool("retry", "Retry")}${tool("end", "Exit")}</div>`;

      return;
    }

    if (this.lesson === drills.length) {
      this.bar.innerHTML = `<div class="lesson"><strong>All drills complete</strong>${tool("end", "Free practice")}<button data-action="home" type="button">Main menu</button></div>`;

      return;
    }

    this.bar.innerHTML = `<div class="lab-bar ${this.panelOpen ? "opened" : ""}">
   ${tool("toggle", this.panelOpen ? "Close" : "Practice tools")}
   ${tool("self", "You", m.fighters[0].hero)}
   ${tool("rival", "Rival", m.fighters[1].hero)}
   ${tool("stage", "Arena", sceneNames[m.stage])}
   ${tool("bot", "Bot", this.opponent)}
   ${tool("damage", "Damage", `${this.damage}%`)}
   ${tool("path", "Path", this.preview ? "On" : "Off")}
   ${tool("speed", "Speed", this.speed ? `${this.speed}×` : "Paused")}
   ${this.speed ? "" : tool("step", "Step +1")}
   ${tool("retry", "Reset")}${tool("learn", "Drills")}<span class="exit-hint">Esc Menu</span>
   </div>`;
  }

  reset(m: Match) {
    const [self, other] = m.fighters;
    Object.assign(m, createMatch(self.hero, other.hero, m.stage, true));
    this.path = [];
    this.hold = 0;
    this.budget = 0;
    this.increment = false;
    const [a, b] = m.fighters;

    if (this.lesson >= 0) {
      a.x = this.lesson === 0 ? 430 : 602;
      b.x = this.lesson === 0 ? 850 : 676;

      if (this.lesson === 6) {
        b.damage = 135;
      }
    } else {
      b.damage = this.damage;
    }

    this.render(m);
  }

  private labChange(action: string, m: Match) {
    const [a, b] = m.fighters;

    switch (action) {
      case "self": {
        a.hero = cycle(heroes, a.hero);
        break;
      }

      case "rival": {
        b.hero = cycle(heroes, b.hero);
        break;
      }

      case "stage": {
        m.stage = cycle(stageList, m.stage);
        break;
      }

      case "damage": {
        this.damage = (this.damage + 25) % 175;
        break;
      }

      case "learn": {
        this.lesson = 0;
        this.speed = 1;
        this.panelOpen = false;
        break;
      }

      case "end": {
        this.lesson = -1;
        break;
      }

      default: {
        break;
      }
    }

    this.reset(m);
  }

  act(action: string, m: Match) {
    switch (action) {
      case "step": {
        this.increment = true;

        return;
      }

      case "toggle": {
        this.panelOpen = !this.panelOpen;
        break;
      }

      case "bot": {
        this.opponent = cycle(opponents, this.opponent);
        break;
      }

      case "path": {
        this.preview = !this.preview;
        this.path = [];
        break;
      }

      case "speed": {
        this.speed = cycle(speeds, this.speed);
        this.budget = 0;
        break;
      }

      default: {
        this.labChange(action, m);

        return;
      }
    }

    this.render(m);
  }

  advance() {
    this.budget += this.speed;

    if (this.increment) {
      this.increment = false;

      return true;
    }

    if (this.budget < 1) {
      return false;
    }

    this.budget -= 1;

    return true;
  }

  opponentInput(m: Match) {
    if (this.lesson === 3) {
      return { ...neutral, attack: m.tick % 100 === 65 };
    }

    if (this.lesson === 4) {
      return { ...neutral, shield: true };
    }

    if (this.lesson >= 0) {
      return neutral;
    }

    switch (this.opponent) {
      case "Jump": {
        return { ...neutral, jump: m.tick % 82 < 17 };
      }

      case "Shield": {
        return { ...neutral, shield: true };
      }

      case "Spar": {
        return cpuInput(m, "normal");
      }

      default: {
        return neutral;
      }
    }
  }

  check(m: Match) {
    const drill = drills[this.lesson];

    if (!drill) {
      if (this.preview) {
        const hit = m.events.find((e) => e.type === "hit");

        if (hit) {
          this.path = launchPath(m, hit.player === 0 ? 1 : 0);
        }
      }

      if (m.events.some((e) => e.type === "respawn" && e.player === 1)) {
        m.fighters[1].damage = this.damage;
      }

      return;
    }

    if (this.hold) {
      this.hold -= 1;

      if (!this.hold) {
        this.lesson += 1;
        this.reset(m);
      }

      return;
    }

    if (drill.success(m)) {
      this.hold = 44;
      this.render(m);
    } else if (
      m.fighters.some((f) => f.action === "ko") ||
      (this.lesson >= 2 &&
        (m.fighters[1].damage > 0 || m.fighters[0].damage > 0) &&
        m.fighters[0].grounded &&
        !m.freeze &&
        m.tick % 60 === 0)
    ) {
      this.reset(m);
    }
  }
  get progress() {
    return this.lesson;
  }
}
