import { sealPointerEvents } from "@repo/embed";

import { bossKind } from "./data/bosses.ts";
import { HERO_ORDER, HEROES } from "./data/heroes.ts";
import { isUnlocked, loadMeta, UNLOCK_COST, UPGRADES, upgradeLevel } from "./data/meta.ts";
import type { RunRecap } from "./data/run-recap.ts";
import { biomeOf, isBossNight } from "./sys/director.ts";
import "./results.css";

export type ResultsActions = Readonly<{ again: () => void; leave: () => void }>;

const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = "") => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;

  return node;
};

const nextGoal = () => {
  const meta = loadMeta();

  const [goal] = [
    ...HERO_ORDER.filter((name) => !isUnlocked(meta, name)).map((name) => ({
      cost: UNLOCK_COST[name],
      name: HEROES[name].title,
    })),
    ...UPGRADES.filter((up) => upgradeLevel(meta, up.id) < up.max).map((up) => ({
      cost: up.cost(upgradeLevel(meta, up.id)),
      name: up.name.toUpperCase(),
    })),
  ].toSorted((a, b) => a.cost - b.cost);

  return goal && { ...goal, have: meta.shards };
};

const nextBoss = (night: number) => {
  let next = night;

  while (!isBossNight(next)) {
    next += 1;
  }

  const { name } = bossKind(biomeOf(next));

  return next === night ? `THE ${name} STILL HOLDS THE MOON` : `THE ${name} WAITS ON NIGHT ${next}`;
};

const bestLine = (recap: RunRecap) => {
  if (recap.record) {
    return "NEW BEST SCORE";
  }

  return recap.bestScore > 0 ? `BEST ${recap.bestScore.toLocaleString("en-US")}` : "";
};

const figure = (value: number) => {
  const text = value.toLocaleString("en-US");
  const node = element("dd", "", text);
  node.dataset.long = String(text.length > 7);

  return node;
};

const statsOf = (recap: RunRecap) => {
  const list = element("dl", "lf-results-stats");

  const rows: [string, number][] = [
    ["SCORE", recap.score],
    ["SLAIN", recap.foes],
    ["BEST COMBO", recap.bestCombo],
    ["RELICS", recap.relics],
  ];

  for (const [name, value] of rows) {
    if (value > 0 || name !== "RELICS") {
      const cell = element("div");
      cell.append(element("dt", "", name), figure(value));
      list.append(cell);
    }
  }

  return list;
};

const rewardOf = (earned: number) => {
  const box = element("div", "lf-results-goal");
  const goal = nextGoal();
  box.append(element("span", "", `+${earned} MOONDUST`));

  if (goal) {
    const bar = element("div", "lf-results-bar");
    const fill = element("i");
    fill.style.width = `${Math.min(1, goal.have / goal.cost) * 100}%`;
    bar.append(fill);

    const line =
      goal.have >= goal.cost
        ? `${goal.name} CAN BE YOURS NOW`
        : `${goal.name}  ${goal.have} / ${goal.cost}`;

    box.append(bar, element("span", "lf-results-note", line));
  }

  return box;
};

const SETTLE_MS = 1200;

/** What the run came to, over the place it ended, with the next one a press away. */
export class ResultsView {
  private readonly root = element("section", "lf-results");
  private readonly focusing: number;
  private readonly unseal: () => void;
  readonly again: () => void;
  readonly leave: () => void;

  constructor(recap: RunRecap, online: boolean, actions: ResultsActions) {
    this.again = actions.again;
    this.leave = actions.leave;
    this.root.setAttribute("role", "dialog");
    this.root.setAttribute("aria-label", "Run results");
    const panel = element("div", "lf-results-panel");
    panel.append(element("h2", "", `NIGHT ${recap.night}`));

    if (recap.by !== "") {
      panel.append(element("p", "lf-results-by", `SLAIN BY ${recap.by}`));
    }

    panel.append(statsOf(recap));

    const best = element(
      "p",
      "lf-results-note",
      [bestLine(recap), nextBoss(recap.night)].filter(Boolean).join("  -  "),
    );

    best.dataset.record = String(recap.record);
    panel.append(best);

    if (recap.earned > 0) {
      panel.append(rewardOf(recap.earned));
    }

    if (online) {
      panel.append(element("p", "lf-results-note", "TRY AGAIN REJOINS THE SAME ROOM"));
    }

    const again = element("button", "lf-results-again", "TRY AGAIN");
    const leave = element("button", "lf-results-leave", "HEROES");
    again.type = "button";
    leave.type = "button";
    again.disabled = true;
    leave.disabled = true;
    again.addEventListener("click", actions.again);
    leave.addEventListener("click", actions.leave);
    const buttons = element("div", "lf-results-actions");
    buttons.append(again, leave);
    panel.append(buttons);

    for (const [i, part] of [...panel.children].entries()) {
      if (part instanceof HTMLElement) {
        part.style.setProperty("--i", String(i));
      }
    }

    this.root.append(panel);
    document.body.append(this.root);
    this.unseal = sealPointerEvents(this.root, {
      keepClick: (target) => target instanceof Element && target.closest("button") !== null,
    });
    this.focusing = window.setTimeout(() => {
      again.disabled = false;
      leave.disabled = false;
      again.focus({ preventScroll: true });
    }, SETTLE_MS);
  }

  destroy() {
    window.clearTimeout(this.focusing);
    this.unseal();
    this.root.remove();
  }
}
