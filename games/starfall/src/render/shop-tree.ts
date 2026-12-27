import { ORE_SPECS } from "../shared/ore.ts";
import type { Hold } from "../shared/ore.ts";
import {
  PATHS,
  SKILLS,
  SKILL_IDS,
  TIER_MAX,
  TREES,
  buyable,
  committedTo,
  costOf,
  offer,
  placeOf,
  shutBy,
} from "../shared/upgrades.ts";
import type { Path, Skill, Skills } from "../shared/upgrades.ts";
import { hexCss } from "./tint.ts";

export const shopNode = (tag: string, className: string, text = "") => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;

  return node;
};

const button = (className: string, data: "skill" | "path", value: string) => {
  const node = shopNode("button", className);
  node.setAttribute("type", "button");
  node.tabIndex = -1;
  node.dataset[data] = value;

  return node;
};

const skillNode = (className: string, skill: Skill) => {
  const { brief, name } = SKILLS[skill];
  const node = button(`shop-skill ${className}`, "skill", skill);
  const price = shopNode("span", "shop-price");

  for (const [kind] of costOf(skill)) {
    const dot = shopNode("i", "");
    dot.dataset.kind = `${kind}`;
    dot.style.setProperty("--ore", hexCss(ORE_SPECS.get(kind)?.tint ?? 0xff_ff_ff));
    price.append(dot);
  }

  node.append(shopNode("b", "", name), shopNode("span", "shop-brief", brief), price);

  return node;
};

const buildTree = (path: Path, hint: string) => {
  const { about, branches, name, tint, trunk } = TREES[path];
  const tree = shopNode("div", "shop-tree");
  tree.dataset.tree = path;
  tree.style.setProperty("--tint", hexCss(tint));

  const head = shopNode("div", "shop-name", name);
  head.prepend(shopNode("kbd", "", hint));
  head.append(shopNode("small", "", about));

  const grid = shopNode("div", "shop-grid");
  const fork = shopNode("div", "shop-fork");

  for (const branch of branches) {
    const side = shopNode("span", "", branch.name);
    side.append(shopNode("small", "", branch.pitch));
    fork.append(side);
  }

  grid.append(skillNode("trunk", trunk), fork);

  for (const [side, branch] of branches.entries()) {
    for (const [i, skill] of branch.skills.entries()) {
      const node = skillNode(i === branch.skills.length - 1 ? "end" : "", skill);
      node.style.setProperty("--side", `${side + 1}`);
      node.style.setProperty("--step", `${i + 3}`);
      grid.append(node);
    }
  }

  grid.append(shopNode("span", "shop-or", "OR"));
  tree.append(head, grid);

  return tree;
};

/** The four trees, drawn once: every skill and both sides of every fork. */
export const buildTrees = () => {
  const row = shopNode("div", "shop-trees");
  row.append(...PATHS.map((path, i) => buildTree(path, `${i + 1}`)));

  return row;
};

/** One button per tree, for screens with room to show only one. */
export const buildTabs = () => {
  const row = shopNode("div", "shop-tabs");

  for (const path of PATHS) {
    const tab = button("shop-tab", "path", path);
    tab.append(shopNode("b", "", TREES[path].name), shopNode("small", ""));
    tab.style.setProperty("--tint", hexCss(TREES[path].tint));
    row.append(tab);
  }

  return row;
};

interface TreePaint {
  skills: Skills;
  hold: Hold;
  marked: Skill;
  /** The skill one press from being bought: what it would shut goes dim. */
  armed: Skill | null;
}

const paintPrice = (node: HTMLElement, hold: Hold, skill: Skill) => {
  for (const [kind, count] of costOf(skill)) {
    const dot = node.querySelector(`[data-kind="${kind}"]`);
    dot?.classList.toggle("need", (hold.get(kind) ?? 0) < count);
  }
};

/** Show what I own, what I can have and which one is marked. */
export const paintTrees = (root: HTMLElement, { armed, hold, marked, skills }: TreePaint) => {
  const shut = armed ? shutBy(skills, hold, armed) : [];

  for (const node of root.querySelectorAll<HTMLElement>("[data-skill]")) {
    const skill = SKILL_IDS.find((id) => id === node.dataset.skill);

    if (skill) {
      const state = offer(skills, hold, skill);

      if (node.dataset.state !== state) {
        node.dataset.state = state;
      }

      paintPrice(node, hold, skill);
      node.classList.toggle("marked", skill === marked);
      node.classList.toggle("shuts", shut.includes(skill));
      node.setAttribute("aria-pressed", `${skill === marked}`);
    }
  }

  const { path } = placeOf(marked);
  const picked = committedTo(skills);

  for (const tree of root.querySelectorAll<HTMLElement>("[data-tree]")) {
    tree.classList.toggle("on", tree.dataset.tree === path);
    tree.classList.toggle("shut", picked !== null && tree.dataset.tree !== picked);
  }

  for (const tab of root.querySelectorAll<HTMLElement>("[data-path]")) {
    const mine = SKILL_IDS.filter((skill) => placeOf(skill).path === tab.dataset.path);
    const owned = mine.filter((skill) => skills.has(skill)).length;
    const count = tab.querySelector("small");
    tab.classList.toggle("on", tab.dataset.path === path);
    tab.classList.toggle("shut", picked !== null && tab.dataset.path !== picked);
    tab.classList.toggle(
      "can",
      mine.some((skill) => offer(skills, hold, skill) === "ready"),
    );

    if (count) {
      count.textContent = owned > 0 ? `${owned}/${TIER_MAX}` : "";
    }
  }
};

const TREE_WIDTH = 2;

const cellOf = (skill: Skill) => {
  const { path, tier } = placeOf(skill);
  const side = TREES[path].branches.findIndex((b) => b.skills.some((s) => s === skill));

  return { col: PATHS.indexOf(path) * TREE_WIDTH + Math.max(0, side), tier };
};

const at = (col: number, tier: number) => {
  const path = PATHS[Math.floor(col / TREE_WIDTH)];
  const tree = path ? TREES[path] : null;

  return tier === 1 ? tree?.trunk : tree?.branches[col % TREE_WIDTH]?.skills[tier - 2];
};

/** The skill one step over on screen; the same one at an edge. */
export const stepSkill = (from: Skill, dx: number, dy: number) => {
  const { col, tier } = cellOf(from);
  const across = tier === 1 ? dx * TREE_WIDTH : dx;
  const to = Math.min(TIER_MAX, Math.max(1, tier + dy));

  return at(col + across, to) ?? from;
};

const onPath = (path: Path) => SKILL_IDS.filter((skill) => placeOf(skill).path === path);

const nextOn = (path: Path, skills: Skills, hold: Hold) => {
  const states = onPath(path).map((skill) => ({ skill, state: offer(skills, hold, skill) }));
  const ready = states.filter((s) => s.state === "ready");
  const open = ready.length > 0 ? ready : states.filter((s) => s.state === "short");

  return open.length > 0 ? open.map((s) => s.skill) : [TREES[path].trunk];
};

/** Mark the next skill on a path; asked again, the next one it could be. */
export const cycleOn = (path: Path, skills: Skills, hold: Hold, marked: Skill) => {
  const options = nextOn(path, skills, hold);

  return options[(options.indexOf(marked) + 1) % options.length] ?? marked;
};

/** What the shop marks as it opens: the next skill on a path I have started,
 *  or the first one I can pay for. */
export const firstMark = (skills: Skills, hold: Hold) => {
  const ready = buyable(skills, hold);
  const [first] = [...ready.filter((skill) => placeOf(skill).needs), ...skills, ...ready];
  const path = committedTo(skills) ?? (first ? placeOf(first).path : PATHS[0]);

  return nextOn(path, skills, hold)[0] ?? TREES[path].trunk;
};
