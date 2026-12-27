import { sealPointerEvents } from "@repo/embed";
import { ORE_SPECS } from "../shared/ore.ts";
import type { Hold } from "../shared/ore.ts";
import {
  PATHS,
  SKILLS,
  SKILL_IDS,
  TIER_MAX,
  TREES,
  costOf,
  limbOf,
  needsOf,
  offer,
  packSkills,
  placeOf,
  refundOf,
  shutBy,
  shutOutBy,
  treeOf,
} from "../shared/upgrades.ts";
import type { Skill, Skills } from "../shared/upgrades.ts";
import type { Shops } from "../sys/shops.ts";
import {
  buildTabs,
  buildTrees,
  cycleOn,
  firstMark,
  growTrees,
  markAfter,
  paintTrees,
  shopNode,
  skillIcon,
} from "./shop-tree.ts";
import { hexCss } from "./tint.ts";
import { stepSkill } from "./tree-shape.ts";

const HAND_MOVES_PX = 30;

const HINTS = {
  keys: { buy: "ENTER", move: "1-3, ARROWS OR MOUSE", strip: "X" },
  pad: { buy: "X", move: "D-PAD", strip: "Y" },
  touch: { buy: "", move: "", strip: "" },
} as const;

const CONFIRM_MS = 4000;
const SETTLE_MS = 800;
const THINK_MS = 350;
const REST_MS = 180;
const RULE = "ONE TREE A ROUND, ONE SIDE A FORK.";

type ShopHints = keyof typeof HINTS;

/** Pad buttons in a shop, and the keys they stand for. */
export const SHOP_PAD_KEYS = [
  ["up", "ArrowUp"],
  ["down", "ArrowDown"],
  ["left", "ArrowLeft"],
  ["right", "ArrowRight"],
  ["x", "Enter"],
  ["y", "x"],
] as const;

const ARROWS: ReadonlyMap<string, readonly [dx: number, dy: number]> = new Map([
  ["ArrowUp", [0, -1]],
  ["ArrowDown", [0, 1]],
  ["ArrowLeft", [-1, 0]],
  ["ArrowRight", [1, 0]],
]);

const priced = (kind: number, text: string, enough = true) => {
  const spec = ORE_SPECS.get(kind);
  const part = shopNode("span", enough ? "" : "need", text);
  const dot = shopNode("i", "");
  dot.style.background = hexCss(spec?.tint ?? 0xff_ff_ff);
  part.prepend(dot);
  part.append(shopNode("small", "", spec?.name ?? ""));

  return part;
};

const shutsWhat = (skills: Skills, hold: Hold, skill: Skill) => {
  const [across] = shutBy(skills, hold, skill);

  if (!across) {
    return "";
  }

  if (skills.size === 0) {
    return `PICKS ${TREES[placeOf(skill).path].name} FOR THE ROUND`;
  }

  const [mine, other] = [limbOf(skill), limbOf(across)];

  return mine && other && mine !== other
    ? `PICKS ${mine.name}: SHUTS ${other.name}`
    : `SHUTS ${SKILLS[across].name}: ONE OR THE OTHER`;
};

const why = (skills: Skills, hold: Hold, skill: Skill) => {
  switch (offer(skills, hold, skill)) {
    case "owned": {
      return "FITTED";
    }

    case "needs": {
      const needs = needsOf(skill);

      return `NEEDS ${needs ? SKILLS[needs].name : ""} FIRST`;
    }

    case "otherTree": {
      return `YOU GREW ${TREES[treeOf(skills) ?? placeOf(skill).path].name} THIS ROUND`;
    }

    case "otherLimb": {
      const took = shutOutBy(skills, skill);
      const limb = took ? limbOf(took) : null;
      const name = limb === limbOf(skill) && took ? SKILLS[took].name : limb?.name;

      return `YOU TOOK ${name ?? ""}: ONE OR THE OTHER`;
    }

    default: {
      return shutsWhat(skills, hold, skill);
    }
  }
};

const skillAt = (target: EventTarget | null) => {
  const node = target instanceof Element ? target.closest<HTMLElement>("[data-skill]") : null;

  return SKILL_IDS.find((id) => id === node?.dataset.skill) ?? null;
};

const forkCard = (choices: readonly Skill[]) =>
  choices.map((skill) => {
    const { brief, name } = SKILLS[skill];
    const limb = placeOf(skill).tier < TIER_MAX ? limbOf(skill) : null;
    const node = shopNode("button", "shop-side");
    node.setAttribute("type", "button");
    node.tabIndex = -1;
    node.dataset.skill = skill;
    const words = shopNode("span", "", limb?.name ?? name);
    words.append(shopNode("small", "", limb?.pitch ?? brief));
    node.append(skillIcon(skill), words);

    return node;
  });

const press = (className: string, act: string) => {
  const node = shopNode("button", className);
  node.setAttribute("type", "button");
  node.dataset.act = act;
  node.tabIndex = -1;

  return node;
};

const labelled = (node: HTMLElement, hint: string, ...body: (string | Node)[]) => {
  node.replaceChildren(...(hint === "" ? [] : [shopNode("kbd", "", hint)]), ...body);
};

type Sure = Skill | "strip";

export interface ShopActions {
  buy: (skill: Skill) => boolean;
  strip: () => boolean;
}

/** The three skill trees, up while I am docked (index.html owns the node and
 *  its look). One skill is marked at a time, and a card says what it does and
 *  costs. */
export class ShopPanel {
  private hovered = false;

  private keyed = false;

  private hand = { x: 0, y: 0 };

  /** The strip of screen the panel covers, in CSS pixels; null when shut. */
  covers: { top: number; bottom: number } | null = null;

  private readonly root = document.querySelector<HTMLElement>("#shop");

  private readonly status = shopNode("span", "shop-status");

  private readonly guide = shopNode("span", "shop-guide");

  private readonly picture = shopNode("div", "shop-picture");

  private readonly title = shopNode("div", "shop-title");

  private readonly does = shopNode("div", "shop-does");

  private readonly note = shopNode("div", "shop-note");

  private readonly fork = shopNode("div", "shop-fork");

  private readonly cost = shopNode("div", "shop-cost");

  private readonly buyButton = press("shop-buy", "buy");

  private readonly stripButton = press("shop-strip", "strip");

  private shown = "";

  private grown = "";

  private pinned: Skill = "twin";

  private hover: Skill | null = null;

  private glance: Skill | null = null;

  private glancedAt = 0;

  private bought: Skill | null = null;

  private clicked: Skill | null = null;

  private aimed = false;

  private boughtAt = 0;

  private armed: Sure | null = null;

  private armedAt = 0;

  private openedAt = 0;

  private skills: Skills | null = null;

  private hold: Hold | null = null;

  private readonly actions: ShopActions;

  constructor(actions: ShopActions) {
    this.actions = actions;
    const { root } = this;

    if (!root) {
      return;
    }

    const head = shopNode("div", "shop-head");
    head.append(this.status, shopNode("span", "shop-rule", RULE), this.guide);
    const words = shopNode("div", "shop-words");
    words.append(this.picture, this.title, this.does, this.note, this.fork);
    const till = shopNode("div", "shop-till");
    till.append(this.cost, this.buyButton);
    const info = shopNode("div", "shop-info");
    info.append(words, till, this.stripButton);
    root.replaceChildren(head, buildTabs(), buildTrees(), info);
    this.listen(root);
  }

  private listen(root: HTMLElement) {
    sealPointerEvents(root, { keepClick: () => true });
    root.addEventListener("pointerenter", (e) => {
      this.hovered = e.pointerType === "mouse";
    });
    root.addEventListener("pointerleave", (e) => {
      this.hovered = false;
      this.settleHover(e.timeStamp);
    });
    window.addEventListener("pointermove", (e) => {
      if (
        this.keyed &&
        Math.hypot(e.clientX - this.hand.x, e.clientY - this.hand.y) > HAND_MOVES_PX
      ) {
        this.keyed = false;
      }

      if (!this.keyed) {
        this.hand = { x: e.clientX, y: e.clientY };
      }
    });
    root.addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") {
        this.aimed ||= this.settled;
        this.point(e.target, e.timeStamp);
      }
    });
    root.addEventListener("click", (e) => {
      const mouse = e instanceof PointerEvent && e.pointerType === "mouse";

      if (this.aimed || !mouse) {
        this.click(e.target);
      }
    });
  }

  /** The mouse is on the panel, or left alone for the keys: it steers nothing. */
  get holdsHelm() {
    return this.hovered || this.keyed;
  }

  private point(target: EventTarget | null, now: number) {
    if (target instanceof Element && target.closest(".shop-info")) {
      this.settleHover(now);

      return;
    }

    const skill = skillAt(target);

    if (skill !== this.glance) {
      this.restOnGlance(now);
      this.glance = skill;
      this.glancedAt = now;
    }
  }

  private restOnGlance(now: number) {
    const { bought, glance } = this;

    if (glance && glance !== bought && now - this.glancedAt >= REST_MS) {
      this.bought = null;
      this.hover = glance;
    }
  }

  private settleHover(now: number) {
    this.restOnGlance(now);
    const { clicked, hover } = this;
    this.glance = null;
    this.hover = null;

    if (hover && clicked === null) {
      this.mark(hover);
    }
  }

  private click(target: EventTarget | null) {
    const skill = skillAt(target);

    if (skill) {
      const again = skill === this.clicked;
      this.mark(skill);
      this.clicked = skill;

      if (again) {
        this.buy();
      }

      return;
    }

    const node =
      target instanceof Element ? target.closest<HTMLElement>("[data-path], [data-act]") : null;

    const path = PATHS.find((p) => p === node?.dataset.path);

    if (path) {
      this.markOn(path);
    } else if (node?.dataset.act === "buy") {
      this.buy();
    } else if (node?.dataset.act === "strip") {
      this.strip();
    }
  }

  /** A key pressed while docked. */
  key(key: string) {
    this.keyed = true;
    const arrow = ARROWS.get(key);
    const path = PATHS[Number(key) - 1];

    if (arrow) {
      const [dx, dy] = arrow;
      const flat = this.root?.classList.contains("flat") === true;
      this.mark(flat ? stepSkill(this.pinned, dy, -dx) : stepSkill(this.pinned, dx, dy));
    } else if (path) {
      this.markOn(path);
    } else if (key === "Enter") {
      this.mark(this.marked);
      const [first] = this.choices(this.pinned);

      if (first) {
        this.mark(first);
      } else {
        this.buy();
      }
    } else if (key.toLowerCase() === "x") {
      this.strip();
    }
  }

  private mark(skill: Skill) {
    this.clicked = null;
    this.glance = null;
    this.hover = null;

    if (skill !== this.pinned) {
      this.pinned = skill;
      this.armed = null;
    }
  }

  private choices(skill: Skill) {
    const { hold, skills } = this;

    if (!skills || !hold || !skills.has(skill)) {
      return [];
    }

    const above = SKILL_IDS.filter(
      (id) => needsOf(id) === skill && ["ready", "short"].includes(offer(skills, hold, id)),
    );

    return above.length > 1 ? above : [];
  }

  private markOn(path: (typeof PATHS)[number]) {
    if (this.skills && this.hold) {
      this.mark(cycleOn(path, this.skills, this.hold, this.pinned));
    }
  }

  private get marked() {
    return this.hover ?? this.pinned;
  }

  private get settled() {
    return this.skills !== null && performance.now() - this.openedAt >= SETTLE_MS;
  }

  private confirm(what: Sure) {
    const now = performance.now();

    if (this.armed === what) {
      const sure = now - this.armedAt >= THINK_MS;
      this.armed = sure ? null : what;

      return sure;
    }

    this.armed = what;
    this.armedAt = now;

    return false;
  }

  private buy() {
    const { hold, pinned: marked, skills } = this;
    const now = performance.now();

    if (!this.settled || !skills || !hold || now - this.boughtAt < THINK_MS) {
      return;
    }

    const ready = offer(skills, hold, marked) === "ready";

    if (ready && shutBy(skills, hold, marked).length > 0 && !this.confirm(marked)) {
      return;
    }

    if (this.actions.buy(marked)) {
      this.boughtAt = now;
      this.mark(markAfter(marked));
      this.bought = marked;
    } else {
      this.refuse();
    }
  }

  private strip() {
    if (this.settled && (this.skills?.size ?? 0) > 0 && this.confirm("strip")) {
      this.actions.strip();
      this.mark(firstMark(this.skills ?? new Set(), this.hold ?? new Map()));
    }
  }

  private refuse() {
    for (const node of [
      this.buyButton,
      this.root?.querySelector(`[data-skill="${this.pinned}"]`) ?? null,
    ]) {
      node?.classList.remove("no");
      node?.getBoundingClientRect();
      node?.classList.add("no");
    }
  }

  /** `shops`: mine to buy at, or null while I am not flying. */
  update(shops: Shops | null, skills: Skills, hold: Hold, hints: ShopHints) {
    const { root } = this;

    if (!root) {
      return;
    }

    if (!shops?.dock) {
      root.hidden = true;
      this.hovered = false;
      this.keyed = false;
      this.glance = null;
      this.hover = null;
      this.bought = null;
      this.clicked = null;
      this.aimed = false;
      this.armed = null;
      this.skills = null;
      this.covers = null;
      this.shown = "";

      return;
    }

    const now = performance.now();

    if (this.skills === null) {
      this.openedAt = now;
      this.pinned = firstMark(skills, hold);
    }

    this.skills = skills;
    this.hold = hold;
    this.restOnGlance(now);

    if (now - this.armedAt >= CONFIRM_MS) {
      this.armed = null;
    }

    const guard = Math.ceil(shops.guardMs / 1000);
    const counts = Array.from(ORE_SPECS.keys(), (kind) => hold.get(kind) ?? 0);
    const size = `${innerWidth}x${innerHeight}`;
    const key = [packSkills(skills), counts, hints, this.marked, this.armed, guard, size].join("|");

    if (key !== this.shown) {
      this.shown = key;
      root.hidden = false;
      this.grow(root, size);
      this.status.textContent =
        guard > 0 ? `SHELTER IN ${guard}` : "SAFE, GUNS OFF. FLY OFF TO LEAVE";
      this.status.classList.toggle("open", guard > 0);
      this.guide.textContent = HINTS[hints].move;
      root.dataset.hints = hints;
      const armed = this.armed === "strip" ? null : this.armed;
      paintTrees(root, { armed, hold, marked: this.marked, skills });
      this.describe(skills, hold, hints);
      this.covers = { bottom: root.offsetTop + root.offsetHeight, top: root.offsetTop };
    }

    root.hidden = false;
  }

  private grow(root: HTMLElement, size: string) {
    if (size !== this.grown) {
      this.grown = size;
      growTrees(root);
    }
  }

  private describe(skills: Skills, hold: Hold, hints: ShopHints) {
    const { marked } = this;
    const { path } = placeOf(marked);
    const { does, name } = SKILLS[marked];
    const state = offer(skills, hold, marked);
    this.root?.style.setProperty("--mark", hexCss(TREES[path].tint));
    this.title.replaceChildren(
      name,
      shopNode("small", "", limbOf(marked)?.name ?? TREES[path].name),
    );
    this.picture.replaceChildren(skillIcon(marked));
    const choices = this.choices(marked);
    this.does.textContent = does;
    this.fork.hidden = choices.length === 0;
    this.fork.replaceChildren(...forkCard(choices));
    this.note.textContent = choices.length > 0 ? "NOW PICK A SIDE" : why(skills, hold, marked);
    this.note.classList.toggle(
      "warn",
      choices.length > 0 || state === "ready" || state === "short",
    );
    this.cost.replaceChildren(
      ...(state === "owned" ? [] : costOf(marked)).map(([kind, count]) => {
        const have = hold.get(kind) ?? 0;

        return priced(kind, have >= count ? `${count}` : `${have}/${count}`, have >= count);
      }),
    );
    this.buyButton.dataset.state = state;
    this.buyButton.classList.toggle("armed", this.armed === marked);
    labelled(this.buyButton, HINTS[hints].buy, this.armed === marked ? "CONFIRM" : "BUY");

    const back = [...refundOf(skills)].filter(([, count]) => count > 0);
    const sure = this.armed === "strip";
    this.stripButton.hidden = back.length === 0;
    this.stripButton.classList.toggle("armed", sure);
    const words = shopNode("span", "", sure ? "CONFIRM" : "START OVER, HALF BACK");
    const returns = shopNode("span", "shop-cost");
    returns.append(...back.map(([kind, count]) => priced(kind, `${count}`)));
    labelled(this.stripButton, HINTS[hints].strip, words, returns);
  }
}
