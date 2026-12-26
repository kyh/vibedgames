import { sealPointerEvents } from "@repo/embed";
import { ORE_SPECS } from "../shared/ore.ts";
import type { Hold } from "../shared/ore.ts";
import {
  COMMIT_TIER,
  PATHS,
  PATH_SPECS,
  TIER_MAX,
  committedTo,
  nextCost,
  offer,
  packTiers,
} from "../shared/upgrades.ts";
import type { Path, Tiers } from "../shared/upgrades.ts";
import { hexCss } from "./tint.ts";

const HINTS = {
  keys: ["1", "2", "3", "4"],
  pad: ["X", "Y", "B", "LB"],
  touch: ["", "", "", ""],
} as const;

type ShopHints = keyof typeof HINTS;

/** The pad buttons behind HINTS.pad. */
export const SHOP_PAD_BUTTONS = ["x", "y", "b", "lb"] as const;

const el = (tag: string, className: string, text = "") => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;

  return node;
};

const NOTES = {
  locked: "ANOTHER PATH PICKED",
  maxed: "COMPLETE",
} as const;

const price = (path: Path, tiers: Tiers, hold: Hold) => {
  const row = el("div", "shop-cost");

  for (const [kind, count] of nextCost(tiers, path)) {
    const have = hold.get(kind) ?? 0;
    const spec = ORE_SPECS.get(kind);
    const enough = have >= count;
    const part = el("span", enough ? "" : "need", enough ? `${count}` : `${have}/${count}`);
    const dot = el("i", "");
    dot.style.background = hexCss(spec?.tint ?? 0xff_ff_ff);
    part.prepend(dot);
    part.append(el("small", "", spec?.name ?? ""));
    row.append(part);
  }

  return row;
};

const makeCard = (path: Path, tiers: Tiers, hold: Hold, hint: string) => {
  const spec = PATH_SPECS[path];
  const tier = tiers[path];
  const state = offer(tiers, hold, path);
  const card = el("button", `shop-card ${state}`);
  card.setAttribute("type", "button");
  card.dataset.path = path;
  card.tabIndex = -1;
  card.style.setProperty("--tint", hexCss(spec.tint));

  const head = el("div", "shop-name", spec.name);

  if (hint !== "") {
    head.prepend(el("kbd", "", hint));
  }

  const pips = el("span", "shop-pips");

  for (let i = 0; i < TIER_MAX; i += 1) {
    pips.append(el("i", i < tier ? "on" : ""));
  }

  head.append(pips);
  card.append(head, el("div", "shop-gives", spec.gives[tier] ?? spec.gives.at(-1) ?? ""));

  if (state === "locked" || state === "maxed") {
    card.append(el("div", "shop-note", NOTES[state]));

    return card;
  }

  card.append(price(path, tiers, hold));

  if (tier + 1 === COMMIT_TIER && committedTo(tiers) === null) {
    card.append(el("div", "shop-note", "PICKS THIS PATH FOR THE ROUND"));
  }

  return card;
};

/** The four paths on sale, along the bottom of the screen while I am docked
 *  (index.html owns the node and its look). */
export class ShopPanel {
  /** The mouse is on the panel, so it steers nothing. */
  hovered = false;

  private readonly root = document.querySelector<HTMLElement>("#shop");

  private shown = "";

  private readonly onBuy: (path: Path) => boolean;

  constructor(onBuy: (path: Path) => boolean) {
    this.onBuy = onBuy;
    const { root } = this;

    if (!root) {
      return;
    }

    sealPointerEvents(root, { keepClick: () => true });
    root.addEventListener("pointerenter", (e) => {
      this.hovered = e.pointerType === "mouse";
    });
    root.addEventListener("pointerleave", () => {
      this.hovered = false;
    });
    root.addEventListener("click", (e) => {
      const card =
        e.target instanceof Element ? e.target.closest<HTMLElement>("[data-path]") : null;

      const path = PATHS.find((p) => p === card?.dataset.path);

      if (path) {
        this.buy(path);
      }
    });
  }

  /** Buy from a card, however it was pressed; a refusal shakes it. */
  buy(path: Path) {
    if (this.onBuy(path)) {
      return;
    }

    const card = this.root?.querySelector(`[data-path="${path}"]`);
    card?.classList.remove("no");
    card?.getBoundingClientRect();
    card?.classList.add("no");
  }

  update(open: boolean, tiers: Tiers, hold: Hold, hints: ShopHints) {
    const { root } = this;

    if (!root) {
      return;
    }

    if (!open) {
      root.hidden = true;
      this.hovered = false;

      return;
    }

    const counts = Array.from(ORE_SPECS.keys(), (kind) => hold.get(kind) ?? 0);
    const key = `${packTiers(tiers)}|${counts.join(",")}|${hints}`;

    if (key !== this.shown) {
      this.shown = key;
      const cards = PATHS.map((path, i) => makeCard(path, tiers, hold, HINTS[hints][i] ?? ""));
      const row = el("div", "shop-row");
      row.append(...cards);
      root.replaceChildren(el("div", "shop-head", "SHOP · SAFE HERE, GUNS OFF"), row);
    }

    root.hidden = false;
  }
}
