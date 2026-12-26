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
import type { Shops } from "../sys/shops.ts";
import { hexCss } from "./tint.ts";

const HINTS = {
  keys: ["1", "2", "3", "4"],
  pad: ["X", "Y", "B", "LB"],
  touch: ["", "", "", ""],
} as const;

const CONFIRM_MS = 3000;
const SETTLE_MS = 400;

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

const picksPath = (path: Path, tiers: Tiers) =>
  tiers[path] + 1 === COMMIT_TIER && committedTo(tiers) === null;

const tierList = (path: Path, tier: number) => {
  const list = el("div", "shop-tiers");

  for (const [i, gives] of PATH_SPECS[path].gives.entries()) {
    if (i !== tier) {
      list.append(el("div", i < tier ? "had" : "", gives));
    }
  }

  return list;
};

const makeCard = (path: Path, tiers: Tiers, hold: Hold, hint: string, armed: boolean) => {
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
  card.classList.toggle("armed", armed);
  card.append(
    head,
    el("div", "shop-gives", spec.gives[tier] ?? spec.gives.at(-1) ?? ""),
    tierList(path, Math.min(tier, TIER_MAX - 1)),
  );

  if (state === "locked" || state === "maxed") {
    card.append(el("div", "shop-note", NOTES[state]));

    return card;
  }

  card.append(price(path, tiers, hold));

  if (picksPath(path, tiers)) {
    const note = armed ? "AGAIN TO CONFIRM" : "SHUTS THE OTHER PATHS AT TIER I";
    card.append(el("div", "shop-note", note));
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

  private armed: Path | null = null;

  private armedAt = 0;

  private openedAt = 0;

  private tiers: Tiers | null = null;

  private hold: Hold | null = null;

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
        this.press(path);
      }
    });
  }

  /** A card pressed, by any means. It buys, except that a tier which picks the
   *  path for the round asks for a second press; a refusal shakes the card.
   *  Presses as the panel opens are steering that ran onto it. */
  press(path: Path) {
    const now = performance.now();
    const { hold, tiers } = this;

    if (!tiers || !hold || now - this.openedAt < SETTLE_MS) {
      return;
    }

    const sure = this.armed === path && now - this.armedAt < CONFIRM_MS;

    if (!sure && picksPath(path, tiers) && offer(tiers, hold, path) === "ready") {
      this.armed = path;
      this.armedAt = now;

      return;
    }

    this.armed = null;

    if (this.onBuy(path)) {
      return;
    }

    const card = this.root?.querySelector(`[data-path="${path}"]`);
    card?.classList.remove("no");
    card?.getBoundingClientRect();
    card?.classList.add("no");
  }

  /** `shops`: mine to buy at, or null while I am not flying. */
  update(shops: Shops | null, tiers: Tiers, hold: Hold, hints: ShopHints) {
    const { root } = this;

    if (!root) {
      return;
    }

    if (!shops?.dock) {
      root.hidden = true;
      this.hovered = false;
      this.armed = null;
      this.tiers = null;

      return;
    }

    const now = performance.now();

    if (this.tiers === null) {
      this.openedAt = now;
    }

    this.tiers = tiers;
    this.hold = hold;

    if (now - this.armedAt >= CONFIRM_MS) {
      this.armed = null;
    }

    const guard = Math.ceil(shops.guardMs / 1000);
    const counts = Array.from(ORE_SPECS.keys(), (kind) => hold.get(kind) ?? 0);
    const key = `${packTiers(tiers)}|${counts.join(",")}|${hints}|${this.armed ?? ""}|${guard}`;

    if (key !== this.shown) {
      this.shown = key;

      const cards = PATHS.map((path, i) =>
        makeCard(path, tiers, hold, HINTS[hints][i] ?? "", path === this.armed),
      );

      const heading = guard > 0 ? `SHOP · SHELTER IN ${guard}` : "SHOP · SAFE HERE, GUNS OFF";
      const row = el("div", "shop-row");
      row.append(...cards);
      root.replaceChildren(el("div", guard > 0 ? "shop-head open" : "shop-head", heading), row);
    }

    root.hidden = false;
  }
}
