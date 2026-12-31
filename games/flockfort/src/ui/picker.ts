import { sealPointerEvents } from "@repo/embed";

import { COATS, COAT_NAMES, FURS, FUR_NAMES } from "../render/palette.ts";
import {
  ABILITY_SPECS,
  SHEEP,
  SHEEP_BREEDS,
  WOLF,
  WOLF_BREEDS,
  buildsOf,
  kitOf,
} from "../shared/breeds.ts";
import type { Ability, Breed, Picks } from "../shared/breeds.ts";
import { PIECES } from "../shared/constants.ts";
import type { PieceKind } from "../shared/constants.ts";
import type { Team } from "../sim/world.ts";
import { button, el, picture, set } from "./dom.ts";

const TIERS = ["Cheap", "Medium", "Dear", "Ultimate"];
const KEYS = ["Q", "E", "C", "R"];

export interface PickerHandlers {
  onPick: (picks: Picks) => void;
  /** Null once the picking is over. */
  onStep: (team: Team | null) => void;
  /** The last button was pressed. */
  onDone: () => void;
}

/** The panel under the line-up: which sheep, which wolf, and their colors. */
export class Picker {
  readonly root = el("div", "picker");
  private readonly head = el("h2", "pick-title");
  private readonly sub = el("p", "pick-sub");
  private readonly types = el("div", "pick-types");
  private readonly name = el("div", "pick-name");
  private readonly kit = el("div", "pick-kit");
  private readonly combo = el("p", "pick-combo");
  private readonly colors = el("div", "pick-colors");
  private readonly back: HTMLButtonElement;
  private readonly next: HTMLButtonElement;
  private readonly shots: Map<PieceKind | Ability, string>;
  private readonly handlers: PickerHandlers;
  private picks: Picks;
  private team: Team = "sheep";
  private again = false;

  constructor(shots: Map<PieceKind | Ability, string>, picks: Picks, handlers: PickerHandlers) {
    this.shots = shots;
    this.picks = picks;
    this.handlers = handlers;

    this.back = button("pick-back", "Back", () => {
      this.retreat();
    });

    this.next = button("play pick-next", "", () => {
      this.advance();
    });
    const head = el("div", "pick-head");
    head.append(this.head, this.sub);
    const panel = el("div", "patch pick-panel");
    const foot = el("div", "pick-foot");
    foot.append(this.back, this.colors, this.next);
    const about = el("div", "pick-about");
    about.append(this.name, this.combo);
    panel.append(this.types, about, this.kit, foot);
    this.root.append(head, panel);
    this.root.hidden = true;
    sealPointerEvents(panel, { keepClick: () => true });
    window.addEventListener("keydown", (event) => {
      this.press(event);
    });
  }

  get open() {
    return this.root.hidden === false;
  }

  /** `again`: between rounds, for the next one. */
  show(again: boolean) {
    this.again = again;
    this.root.hidden = false;
    this.turnTo("sheep");
  }

  close() {
    if (this.open) {
      this.root.hidden = true;
      this.handlers.onStep(null);
    }
  }

  /** Pick a type, from the panel or from the row itself. */
  choose(breed: Breed) {
    const sheep = SHEEP_BREEDS.find((b) => b === breed);
    const wolf = WOLF_BREEDS.find((b) => b === breed);
    this.pick({
      ...this.picks,
      sheep: sheep ?? this.picks.sheep,
      wolf: wolf ?? this.picks.wolf,
    });
  }

  private pick(picks: Picks) {
    this.picks = picks;
    this.handlers.onPick(picks);
    this.draw();
  }

  private paint(color: number) {
    this.pick({ ...this.picks, [this.team === "wolf" ? "fur" : "coat"]: color });
  }

  private turnTo(team: Team) {
    this.team = team;
    this.handlers.onStep(team);
    this.draw();
  }

  private retreat() {
    if (this.team === "wolf") {
      this.turnTo("sheep");
    } else {
      this.close();
    }
  }

  /** On to the wolf, or done. */
  advance() {
    if (this.team === "sheep") {
      this.turnTo("wolf");
    } else {
      this.close();
      this.handlers.onDone();
    }
  }

  private press(event: KeyboardEvent) {
    if (!this.open) {
      return;
    }

    const across =
      Number(event.code === "ArrowRight" || event.code === "KeyD") -
      Number(event.code === "ArrowLeft" || event.code === "KeyA");

    const down =
      Number(event.code === "ArrowDown" || event.code === "KeyS") -
      Number(event.code === "ArrowUp" || event.code === "KeyW");

    if (across !== 0) {
      const breeds: readonly Breed[] = this.team === "wolf" ? WOLF_BREEDS : SHEEP_BREEDS;
      const at = breeds.indexOf(this.picks[this.team]) + across + breeds.length;
      this.choose(breeds[at % breeds.length] ?? "mason");
    } else if (down !== 0) {
      const { length } = this.team === "wolf" ? FURS : COATS;
      const now = this.team === "wolf" ? this.picks.fur : this.picks.coat;
      this.paint((now + down + length) % length);
    } else if (event.code === "Enter" && !event.repeat) {
      this.advance();
    } else {
      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();
  }

  private draw() {
    const wolf = this.team === "wolf";
    const breed = this.picks[this.team];
    const { combo, hint, label } = wolf ? WOLF[this.picks.wolf] : SHEEP[this.picks.sheep];
    this.root.dataset.team = this.team;
    set(this.head, wolf ? "Pick your wolf" : "Pick your sheep");
    set(this.sub, wolf ? "You hunt with it when it's your turn" : "Sides swap between rounds");
    set(this.back, wolf ? "Back" : "Close");
    set(this.next, Picker.nextWord(wolf, this.again));
    this.name.replaceChildren(el("strong", "", label), el("span", "", hint));
    this.combo.replaceChildren(el("strong", "", "Combo"), el("span", "", combo));
    this.types.replaceChildren(
      ...(wolf ? WOLF_BREEDS : SHEEP_BREEDS).map((b) => {
        const known = wolf ? WOLF_BREEDS.find((w) => w === b) : undefined;
        const word = known ? WOLF[known].label : Picker.sheepName(b);

        const tab = button("pick-type", word, () => {
          this.choose(b);
        });

        tab.setAttribute("aria-pressed", String(b === breed));

        return tab;
      }),
    );
    this.kit.replaceChildren(...(wolf ? this.powers(breed) : this.builds(breed)));
    this.swatches(wolf);
  }

  private static nextWord(wolf: boolean, again: boolean) {
    if (!wolf) {
      return "Next";
    }

    return again ? "Done" : "Play";
  }

  private static sheepName(breed: Breed) {
    const known = SHEEP_BREEDS.find((b) => b === breed);

    return known ? SHEEP[known].label : "";
  }

  private card(shot: PieceKind | Ability, label: string, hint: string, tag: string, note: string) {
    const card = el("div", "kit-card");
    const words = el("div", "kit-words");
    words.append(el("strong", "", label), el("span", "", hint));
    card.append(picture(this.shots.get(shot) ?? ""), words, el("span", "kit-tag", tag));

    if (note) {
      card.append(el("span", "kit-note", note));
    }

    return card;
  }

  private builds(breed: Breed) {
    return buildsOf(breed).map((kind, i) => {
      const { cost, hint, label } = PIECES[kind];

      return this.card(kind, label, hint, String(cost), i === 3 ? (TIERS[i] ?? "") : "");
    });
  }

  private powers(breed: Breed) {
    return kitOf(breed).map((power, i) => {
      const { hint, label } = ABILITY_SPECS[power];

      return this.card(power, label, hint, KEYS[i] ?? "", i === 3 ? "Ultimate" : "");
    });
  }

  private swatches(wolf: boolean) {
    const colors = wolf ? FURS.map(({ fur }) => fur) : COATS;
    const names = wolf ? FUR_NAMES : COAT_NAMES;
    const now = wolf ? this.picks.fur : this.picks.coat;
    this.colors.replaceChildren(
      ...colors.map((color, i) => {
        const dab = button("pick-color", "", () => {
          this.paint(i);
        });

        dab.style.setProperty("--coat", color);
        dab.setAttribute("aria-label", names[i] ?? "color");
        dab.setAttribute("aria-pressed", String(i === now));

        return dab;
      }),
    );
  }
}
