import { PhysicalGamepad } from "@vibedgames/gamepad/phaser";
import {
  createSoundToggle,
  controlGroups,
  notifyGameStarted,
  watchControlContext,
} from "@repo/embed";
import { isOfflineRequested } from "@vibedgames/multiplayer";
import { Scene, Scenes } from "phaser";
import { CONTROLS } from "../controls.ts";
import { isMuted, setMuted, resumeAudio } from "../render/audio.ts";
import { TEAM_SIZE } from "../data/siege.ts";
import { HEROES, SLOT_LABEL } from "../data/heroes.ts";
import type { AbilityKey, HeroDef } from "../data/heroes.ts";
import { abilityIconFrame } from "../render/fx-map.ts";
import { createStage } from "./menu-stage.ts";
import "./menu.css";

const skills: AbilityKey[] = ["Q", "W", "E", "R"];
const directions = ["left", "right", "up", "down"] satisfies ("left" | "right" | "up" | "down")[];

const element = <K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  tag: K,
  cls: string,
  label = "",
) => {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = label;
  parent.append(el);

  return el;
};

export class MenuScene extends Scene {
  private selected = "ironvow";
  private frame?: () => void;

  constructor() {
    super("Menu");
  }

  create() {
    const veil = document.querySelector("#veil");
    veil?.classList.add("hidden");
    setTimeout(() => veil?.remove(), 600);
    const params = new URLSearchParams(location.search);

    const hero =
      HEROES.find((h) => h.id === params.get("hero")) ??
      HEROES.find((h) => h.id === this.selected) ??
      HEROES[0];

    if (!hero) {
      return;
    }

    this.selected = hero.id;
    const offline = isOfflineRequested();

    if (params.get("auto") === "1") {
      notifyGameStarted();
      this.scene.start("Game", {
        heroId: this.selected,
        online: !offline && params.get("online") === "1",
      });

      return;
    }

    const root = element(document.body, "main", "champions");
    root.id = "champions";
    const header = element(root, "header", "masthead");
    const title = element(header, "h1", "wordmark");
    title.innerHTML =
      '<svg viewBox="0 0 60 64" aria-hidden="true"><path fill="#113b50" stroke="#e5c27b" stroke-width="2" d="M30 5 54 13V32Q53 46 30 60Q7 46 6 32V13Z"/><path fill="#f4cf80" d="M30 0 36 20 48 16 37 29 30 54 23 29 12 16 24 20Z"/><path fill="#4cdfdb" stroke="#fff2b5" d="M30 13 36 25 30 39 24 25Z"/></svg>Ancients <i>of</i> Eldermoor';
    const mode = element(header, "div", "mode", `Boss Siege · ${TEAM_SIZE}v${TEAM_SIZE}`);
    mode.classList.add("eyebrow");
    const help = element(header, "button", "how", "How to play");

    const toggle = createSoundToggle(header, {
      className: "mb-sound",
      mute: {
        get: isMuted,
        set: (muted) => {
          setMuted(muted);
          resumeAudio();
        },
      },
    });

    const roster = element(root, "nav", "roster");
    element(roster, "h2", "eyebrow", "Choose your champion");
    const stage = element(root, "section", "stage");
    const display = createStage(element(stage, "div", "model"), this);
    const poses = element(stage, "div", "poses");

    for (const action of ["walk", "attack", "cast"] satisfies ("walk" | "attack" | "cast")[]) {
      element(poses, "button", "pose", action).addEventListener("click", () => {
        display.preview(action);
      });
    }

    const details = element(root, "article", "details");
    const role = element(details, "div", "eyebrow");
    const name = element(details, "h2", "name");
    const epithet = element(details, "div", "epithet");
    const spells = element(details, "div", "spells");
    const spellName = element(details, "h3", "spell-name");
    const desc = element(details, "p", "desc");
    const footer = element(root, "footer", "actions");
    const actions = [element(footer, "button", "bots", "Play vs bots")];

    if (!offline) {
      actions.push(element(footer, "button", "online", "Play online"));
    }

    let starting = false;

    const start = (button: HTMLButtonElement, online: boolean) => {
      if (starting) {
        return;
      }

      starting = true;
      button.textContent = "Loading…";
      notifyGameStarted();
      this.time.delayedCall(80, () => this.scene.start("Game", { heroId: this.selected, online }));
    };

    for (const [i, button] of actions.entries()) {
      button.addEventListener("click", () => {
        start(button, i === 1);
      });
    }

    const guide = element(root, "dialog", "guide");
    const close = element(guide, "button", "how", "Close");
    close.addEventListener("click", () => {
      guide.close();
    });
    help.addEventListener("click", () => {
      guide.showModal();
    });
    element(guide, "h2", "", "How to play");
    element(
      guide,
      "p",
      "",
      "Break crystals to earn gold and buy gear at your base. Team up to bring down the enemy Guardian while defending your own.",
    );
    const controls = element(guide, "div", "bindings");

    const refresh = () => {
      controls.replaceChildren();

      for (const group of controlGroups(CONTROLS, {
        coarse: matchMedia("(pointer: coarse)").matches,
      })) {
        element(controls, "h3", "eyebrow", group.method);

        for (const entry of group.entries) {
          const row = element(controls, "div", "binding");
          element(row, "kbd", "", entry.input);
          element(row, "span", "", entry.action);
        }
      }
    };

    refresh();
    const unwatch = watchControlContext(refresh);

    const cards = HEROES.map((h) => {
      const card = element(roster, "button", "champion");
      card.append(display.portrait(h.id));
      const label = element(card, "span", "", h.name);
      element(label, "small", "", h.role);
      card.addEventListener("click", () => {
        select(h);
      });

      return card;
    });

    const buttons = skills.map((key) => {
      const btn = element(spells, "button", "skill");
      element(btn, "span", "", SLOT_LABEL[key]);

      return btn;
    });

    const explain = (h: HeroDef, key: AbilityKey) => {
      const spell = h.abilities[key];
      spellName.textContent = spell.name;
      desc.textContent = spell.desc;

      for (const [i, btn] of buttons.entries()) {
        btn.setAttribute("aria-pressed", String(key === skills[i]));
      }
    };

    const select = (h: HeroDef) => {
      this.selected = h.id;
      display.select(h.id);
      role.textContent = h.role;
      name.textContent = h.name;
      epithet.textContent = h.title;

      for (const [i, card] of cards.entries()) {
        card.setAttribute("aria-pressed", String(h === HEROES[i]));
      }

      for (const [i, key] of skills.entries()) {
        const btn = buttons[i];

        if (!btn) {
          continue;
        }

        const spell = h.abilities[key];
        const frame = abilityIconFrame(spell.effect) ?? 0;
        btn.style.backgroundPosition = `${(frame % 6) * 20}% ${Math.floor(frame / 6) * 50}%`;
        btn.setAttribute("aria-label", `${SLOT_LABEL[key]} · ${spell.name}`);
      }

      explain(h, "Q");
    };

    for (const [i, btn] of buttons.entries()) {
      btn.addEventListener("click", () => {
        const h = HEROES.find((entry) => entry.id === this.selected);
        const key = skills[i];

        if (h && key) {
          explain(h, key);
          display.preview("cast", h.abilities[key].effect);
        }
      });
    }

    select(hero);

    const move = (direction: string) => {
      const index =
        document.activeElement instanceof HTMLButtonElement
          ? actions.indexOf(document.activeElement)
          : -1;

      if (direction === "down" || (index !== -1 && direction !== "up")) {
        actions[index === -1 ? 0 : (index + 1) % actions.length]?.focus();

        return;
      }

      const current = HEROES.findIndex((h) => h.id === this.selected);
      const offset = Number(direction === "right") - Number(direction === "left");
      const next = (current + offset + cards.length) % cards.length;
      cards[next]?.focus();
      cards[next]?.click();
    };

    const confirm = () => {
      if (guide.open) {
        guide.close();
      } else if (
        document.activeElement instanceof HTMLButtonElement &&
        root.contains(document.activeElement) &&
        !cards.some((c) => c === document.activeElement)
      ) {
        document.activeElement.click();
      } else {
        actions[0]?.focus();
      }
    };

    const keydown = (e: KeyboardEvent) => {
      if (starting || this.scene.isPaused()) {
        return;
      }

      if (guide.open) {
        return;
      }

      const direction = directions.find((d) => `arrow${d}` === e.key.toLowerCase());

      if (direction) {
        e.preventDefault();
        move(direction);
      } else if (e.key === "Enter") {
        e.preventDefault();

        if (!e.repeat) {
          confirm();
        }
      } else if (!e.repeat) {
        const i = skills.findIndex((key) => SLOT_LABEL[key] === e.key.toUpperCase());
        buttons[i]?.click();
      }
    };

    window.addEventListener("keydown", keydown);
    const pad = new PhysicalGamepad();
    let armed = false;
    this.frame = () => {
      display.draw();
      pad.update();

      if (!pad.connected) {
        armed = false;

        return;
      }

      if (!pad.isButtonDown("a")) {
        armed = true;
      }

      if (pad.justPressed("b")) {
        if (guide.open) {
          guide.close();
        } else {
          move("up");
        }
      } else if (armed && pad.justPressed("a")) {
        armed = false;
        confirm();
      }

      if (!guide.open) {
        for (const d of directions) {
          if (pad.justPressed(d)) {
            move(d);
          }
        }
      }
    };

    this.events.once(Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener("keydown", keydown);
      pad.destroy();
      toggle.destroy();
      unwatch();
      display.dispose();
      root.remove();
      this.frame = undefined;
    });
  }

  override update() {
    this.frame?.();
  }
}
