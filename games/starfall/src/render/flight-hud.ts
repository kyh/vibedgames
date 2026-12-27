import { PATHS, TREES, TIER_MAX, buildName, packSkills, pathDepth } from "../shared/upgrades.ts";
import type { Skills } from "../shared/upgrades.ts";
import type { WeaponMasteryState } from "../shared/weapon-mastery.ts";
import { hexCss } from "./tint.ts";

export type FlightHudState = Readonly<{
  skills: Skills;
  weaponUntil: number;
  now: number;
  active: boolean;
  mastery: WeaponMasteryState;
}>;

const masteryText = (mastery: WeaponMasteryState) => {
  if (mastery.phase === "idle") {
    return "";
  }

  const rail = mastery.weapon === "RAILGUN";

  if (mastery.completions > 0) {
    return `${rail ? "Aligned shots" : "Return hits"}: ${mastery.completions}`;
  }

  return rail ? "Pierce two enemies with one shot." : "Hit the same enemy out and back.";
};

const setText = (node: HTMLElement | null, value: string) => {
  if (node && node.textContent !== value) {
    node.textContent = value;
  }
};

const setAttribute = (node: HTMLElement, name: string, value: string) => {
  if (node.getAttribute(name) !== value) {
    node.setAttribute(name, value);
  }
};

/** DOM view of upgrades bought / special-weapon time / mastery (index.html owns the nodes). */
export class FlightHud {
  private readonly build = document.querySelector<HTMLElement>("#build");
  private built = 0;
  private readonly time = document.querySelector<HTMLElement>("#weapon-time");
  private readonly mastery = document.querySelector<HTMLElement>("#weapon-mastery");

  update(state: FlightHudState) {
    if (!state.active) {
      this.reset();

      return;
    }

    const seconds = Math.max(0, Math.ceil((state.weaponUntil - state.now) / 1000));

    if (this.mastery) {
      const text = seconds > 0 ? masteryText(state.mastery) : "";
      this.mastery.hidden = text === "";
      setText(this.mastery, text);
    }

    this.showBuild(state.skills);

    if (this.time) {
      this.time.hidden = seconds === 0;
      setText(this.time, seconds > 0 ? `${seconds}s` : "");
      setAttribute(
        this.time,
        "aria-label",
        seconds > 0 ? `Special weapon: ${seconds} seconds remaining` : "",
      );
    }
  }

  private showBuild(skills: Skills) {
    const { build } = this;

    if (!build) {
      return;
    }

    const packed = packSkills(skills);
    build.hidden = packed === 0;

    if (packed === this.built) {
      return;
    }

    this.built = packed;
    build.replaceChildren(
      ...PATHS.filter((path) => pathDepth(skills, path) > 0).map((path) => {
        const el = document.createElement("span");
        el.textContent = `${buildName(skills, path)} ${pathDepth(skills, path)}/${TIER_MAX}`;
        el.style.color = hexCss(TREES[path].tint);

        return el;
      }),
    );
  }

  reset() {
    if (this.build) {
      this.build.hidden = true;
    }

    if (this.mastery) {
      this.mastery.hidden = true;
      setText(this.mastery, "");
    }

    if (this.time) {
      this.time.hidden = true;
      setText(this.time, "");
    }
  }
}
