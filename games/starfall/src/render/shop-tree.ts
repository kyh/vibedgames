import type { Hold } from "../shared/ore.ts";
import {
  PATHS,
  SKILLS,
  SKILL_IDS,
  TIER_MAX,
  TREES,
  buyable,
  committedTo,
  offer,
  placeOf,
} from "../shared/upgrades.ts";
import type { Path, Skill, Skills } from "../shared/upgrades.ts";
import { hexCss } from "./tint.ts";

export const shopNode = (tag: string, className: string, text = "") => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;

  return node;
};

const button = (className: string, data: "skill" | "path", value: string, label: string) => {
  const node = shopNode("button", className, label);
  node.setAttribute("type", "button");
  node.tabIndex = -1;
  node.dataset[data] = value;

  return node;
};

const buildTree = (path: Path, hint: string) => {
  const { branches, name, tint, trunk } = TREES[path];
  const tree = shopNode("div", "shop-tree");
  tree.dataset.tree = path;
  tree.style.setProperty("--tint", hexCss(tint));

  const head = shopNode("div", "shop-name", name);
  head.prepend(shopNode("kbd", "", hint));

  const grid = shopNode("div", "shop-grid");
  const fork = shopNode("div", "shop-fork");
  fork.append(...branches.map((b) => shopNode("span", "", b.name)));
  const first = button("shop-skill trunk", "skill", trunk, SKILLS[trunk].name);
  grid.append(first, fork);

  for (const [side, branch] of branches.entries()) {
    for (const [i, skill] of branch.skills.entries()) {
      const node = button("shop-skill", "skill", skill, SKILLS[skill].name);
      node.style.setProperty("--side", `${side + 1}`);
      node.style.setProperty("--step", `${i + 3}`);
      node.classList.toggle("end", i === branch.skills.length - 1);
      grid.append(node);
    }
  }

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
    const tab = button("shop-tab", "path", path, TREES[path].name);
    tab.style.setProperty("--tint", hexCss(TREES[path].tint));
    row.append(tab);
  }

  return row;
};

/** Show what I own, what I can have and which one is marked. */
export const paintTrees = (root: HTMLElement, skills: Skills, hold: Hold, marked: Skill) => {
  for (const node of root.querySelectorAll<HTMLElement>("[data-skill]")) {
    const skill = SKILL_IDS.find((id) => id === node.dataset.skill);

    if (skill) {
      const state = offer(skills, hold, skill);

      if (node.dataset.state !== state) {
        node.dataset.state = state;
      }

      node.classList.toggle("marked", skill === marked);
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
    tab.classList.toggle("on", tab.dataset.path === path);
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
