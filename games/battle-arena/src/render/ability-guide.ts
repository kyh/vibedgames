import { isCoarsePointer } from "@repo/embed";
import { PhysicalGamepad } from "@vibedgames/gamepad";
import { CHAMP_BY_ID, valAt } from "../data/champions.ts";
import { abilityIcon } from "../data/icons.ts";
import { ALL_ABILITY_KEYS } from "../sim/types.ts";
import type { AbilityKey, Unit } from "../sim/types.ts";
import { ensureTheme } from "./ui-theme.ts";

const KEYS = {
  DASH: "Shift",
  E: "3",
  JUMP: "Space + attack",
  Q: "1",
  R: "4",
  W: "2",
} satisfies Record<AbilityKey, string>;

const TOUCH_KEYS = {
  DASH: "DASH",
  E: "Third",
  JUMP: "LEAP",
  Q: "First",
  R: "ULT",
  W: "Second",
} satisfies Record<AbilityKey, string>;

const TARGETS = {
  dash: "Moves along your aim direction.",
  direction: "Aim with mouse or right stick.",
  ground: "Aim at the ground ahead of you.",
  passive: "Always active once unlocked.",
  self: "Affects you or the area around you.",
};

const ensureStyle = () => {
  if (document.querySelector("#ba-kit-style")) {
    return;
  }

  ensureTheme();
  const style = document.createElement("style");
  style.id = "ba-kit-style";
  style.textContent = `
.ba-kit-guide{box-sizing:border-box;width:min(580px,calc(100vw - 24px));max-height:calc(100dvh - 24px);padding:18px 20px;background:var(--ba-cream);color:var(--ba-ink);border:5px solid var(--ba-bark);border-radius:24px;box-shadow:0 8px 0 var(--ba-bark-deep),0 18px 40px rgba(30,18,6,.45);font:800 15px/1.45 var(--ba-body);overflow:auto;overscroll-behavior:contain;touch-action:pan-y}
.ba-kit-guide::backdrop{background:rgba(40,24,10,.55)}
.ba-kit-header{display:flex;justify-content:space-between;align-items:center;gap:12px}
.ba-kit-header h2{font:400 24px/1.2 var(--ba-display);margin:0;color:var(--ba-berry-deep)}
.ba-kit-guide button{min-width:44px;min-height:44px;border:3px solid var(--ba-bark);border-radius:15px;background:#fff;color:var(--ba-ink);font:900 14px var(--ba-body);cursor:pointer}
.ba-kit-header button{padding:0 16px}
.ba-kit-guide button:focus-visible{outline:4px solid var(--ba-sky);outline-offset:2px}
.ba-kit-tabs{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:7px;margin:14px 0 10px}
.ba-kit-tabs button{display:flex;flex-direction:column;align-items:center;padding:7px 2px 5px;gap:3px}
.ba-kit-tabs img{width:38px;height:38px;border-radius:11px}
.ba-kit-tabs span{font-size:12px;line-height:1.15}
.ba-kit-tabs [aria-pressed=true]{border-color:var(--ba-gold-deep);background:#ffe9a8}
.ba-kit-copy h3{font:400 20px var(--ba-display);margin:8px 0}
.ba-kit-copy p{margin:9px 0}.ba-kit-facts{color:#1768ad}.ba-kit-note{font-size:13px}
@media(max-height:480px){.ba-kit-guide{padding:10px 14px}.ba-kit-tabs{margin:6px 0}.ba-kit-tabs img{width:24px;height:24px}.ba-kit-copy p{margin:5px 0}}
`;
  document.head.append(style);
};

/** A native modal owns inspection input; the arena clock keeps running. */
export class AbilityGuide {
  private readonly dialog = document.createElement("dialog");
  private readonly title = document.createElement("h2");
  private readonly tabs = document.createElement("div");
  private readonly copy = document.createElement("div");
  private readonly closeButton = document.createElement("button");
  private readonly pad = new PhysicalGamepad();
  private readonly buttons = new Map<AbilityKey, HTMLButtonElement>();
  private champion = "";
  private selected: AbilityKey = "Q";
  private unit: Unit | null = null;
  private shownRank = -1;
  private returnFocus: HTMLElement | null = null;
  private closingKey: string | null = null;

  private readonly onChange: (open: boolean) => void;

  constructor(onChange: (open: boolean) => void) {
    this.onChange = onChange;
    this.dialog.className = "ba-kit-guide";
    this.dialog.setAttribute("aria-label", "Champion abilities");
    const header = document.createElement("div");
    header.className = "ba-kit-header";
    this.closeButton.type = "button";
    this.closeButton.textContent = "Close";
    this.closeButton.addEventListener("click", () => {
      this.close();
    });
    header.append(this.title, this.closeButton);
    this.tabs.className = "ba-kit-tabs";
    this.copy.className = "ba-kit-copy";

    for (const key of ALL_ABILITY_KEYS) {
      const button = document.createElement("button");
      button.type = "button";
      button.addEventListener("click", () => {
        this.select(key);
      });
      this.buttons.set(key, button);
      this.tabs.append(button);
    }

    this.dialog.append(header, this.tabs, this.copy);

    for (const name of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) {
      this.dialog.addEventListener(name, (event) => {
        event.stopPropagation();
      });
    }

    this.dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      this.close();
    });
    window.addEventListener("keydown", this.onKeyDown, true);
    window.addEventListener("keyup", this.onKeyUp, true);
    document.body.append(this.dialog);
    ensureStyle();
  }

  get open() {
    return this.dialog.open;
  }

  show(champion: string, unit: Unit | null = null) {
    if (this.open || !CHAMP_BY_ID[champion]) {
      return;
    }

    this.champion = champion;
    this.unit = unit;
    this.returnFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.title.textContent = `${CHAMP_BY_ID[champion]?.name ?? "Champion"} · Kit`;

    const names = isCoarsePointer() ? TOUCH_KEYS : KEYS;

    for (const [key, button] of this.buttons) {
      const ability = CHAMP_BY_ID[champion]?.abilities[key];
      const icon = document.createElement("img");
      icon.src = abilityIcon(champion, key);
      icon.alt = "";
      const label = document.createElement("span");
      label.textContent = names[key];
      button.replaceChildren(icon, label);
      button.setAttribute("aria-label", `Inspect ${names[key]}: ${ability?.name ?? key}`);
    }

    this.select("Q");
    this.pad.update();
    this.pad.update();
    this.onChange(true);
    this.dialog.showModal();
    this.closeButton.focus();
  }

  private select(key: AbilityKey) {
    const ability = CHAMP_BY_ID[this.champion]?.abilities[key];

    if (!ability) {
      return;
    }

    this.selected = key;

    for (const [id, button] of this.buttons) {
      button.setAttribute("aria-pressed", String(id === key));
    }

    const rank = this.unit?.abilities[key].rank ?? 1;
    this.shownRank = rank;
    const heading = document.createElement("h3");
    heading.textContent = ability.name;
    const description = document.createElement("p");
    description.textContent = ability.desc;
    const targeting = document.createElement("p");
    targeting.textContent = TARGETS[ability.targeting];
    const facts = document.createElement("p");
    facts.className = "ba-kit-facts";
    facts.textContent = `${rank > 0 ? `Rank ${rank}` : "Unlocks at level 4"} · ${valAt(ability.cooldown, Math.max(1, rank))}s cooldown`;
    const note = document.createElement("p");
    note.className = "ba-kit-note";
    note.textContent = this.unit
      ? "Inspecting only. The match continues."
      : "Choose a champion, then try the kit against bots.";
    this.copy.replaceChildren(heading, description, targeting, facts, note);
  }

  update(unit?: Unit | null) {
    if (!this.open) {
      return;
    }

    if (unit !== undefined) {
      this.unit = unit;
    }

    if ((this.unit?.abilities[this.selected].rank ?? 1) !== this.shownRank) {
      this.select(this.selected);
    }

    this.pad.update();

    if (this.pad.justPressed("b") || this.pad.justPressed("start") || this.pad.justPressed("ls")) {
      this.close();

      return;
    }

    let direction = 0;

    if (this.pad.justPressed("left") || this.pad.justPressed("lb")) {
      direction = -1;
    } else if (this.pad.justPressed("right") || this.pad.justPressed("rb")) {
      direction = 1;
    }

    if (direction) {
      const key =
        ALL_ABILITY_KEYS[
          (ALL_ABILITY_KEYS.indexOf(this.selected) + direction + ALL_ABILITY_KEYS.length) %
            ALL_ABILITY_KEYS.length
        ];

      if (key) {
        this.select(key);
        this.buttons.get(key)?.focus();
      }
    }
  }

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (!this.open) {
      return;
    }

    event.stopImmediatePropagation();

    if (event.code === "Escape" || event.code === "KeyH") {
      event.preventDefault();
      this.closingKey = event.code;
      this.close();
    }
  };

  private readonly onKeyUp = (event: KeyboardEvent) => {
    if (this.open || this.closingKey === event.code) {
      event.stopPropagation();
    }

    if (this.closingKey === event.code) {
      this.closingKey = null;
    }
  };

  close() {
    if (!this.open) {
      return;
    }

    this.dialog.close();
    this.onChange(false);

    if (this.returnFocus?.isConnected === true) {
      this.returnFocus.focus({ preventScroll: true });
    }
  }

  dispose() {
    this.close();
    this.pad.destroy();
    window.removeEventListener("keydown", this.onKeyDown, true);
    window.removeEventListener("keyup", this.onKeyUp, true);
    this.dialog.remove();
  }
}
