import { ORE_SPECS } from "../shared/ore.ts";
import type { Hold } from "../shared/ore.ts";
import {
  PATHS,
  ROUTES,
  SKILLS,
  SKILL_IDS,
  TIER_MAX,
  TREES,
  buyable,
  costOf,
  needsOf,
  offer,
  placeOf,
  routeOf,
  shutBy,
  treeOf,
} from "../shared/upgrades.ts";
import type { Path, Skill, Skills } from "../shared/upgrades.ts";
import { SKILL_ICONS } from "./skill-icons.ts";
import { hexCss } from "./tint.ts";
import { growRoots, growTree, spotOf } from "./tree-shape.ts";
import type { TreeBox } from "./tree-shape.ts";

export const shopNode = (tag: string, className: string, text = "") => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;

  return node;
};

const drawn = (tag: string, className: string) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  node.setAttribute("class", className);

  return node;
};

const button = (className: string, data: "skill" | "path", value: string) => {
  const node = shopNode("button", className);
  node.setAttribute("type", "button");
  node.tabIndex = -1;
  node.dataset[data] = value;

  return node;
};

/** A skill's picture. */
export const skillIcon = (skill: Skill) => {
  const icon = drawn("svg", "shop-icon");
  icon.setAttribute("viewBox", "0 0 24 24");
  const line = drawn("path", "");
  line.setAttribute("d", SKILL_ICONS[skill]);
  icon.append(line);

  return icon;
};

const skillsOn = (path: Path) => [...new Set(ROUTES.flatMap((route) => [...routeOf(path, route)]))];

const labelSide = (skill: Skill) => {
  const { route, tier } = placeOf(skill);

  if (tier === TIER_MAX) {
    return "over";
  }

  return tier > 2 && route < 2 ? "left" : "right";
};

const skillNode = (skill: Skill) => {
  const { brief, name } = SKILLS[skill];
  const node = button("shop-skill", "skill", skill);
  node.dataset.label = labelSide(skill);
  node.classList.toggle("trunk", placeOf(skill).tier < 3);
  node.classList.toggle("end", placeOf(skill).tier === TIER_MAX);
  const price = shopNode("span", "shop-price");

  for (const [kind] of costOf(skill)) {
    const dot = shopNode("i", "");
    dot.dataset.kind = `${kind}`;
    dot.style.setProperty("--ore", hexCss(ORE_SPECS.get(kind)?.tint ?? 0xff_ff_ff));
    price.append(dot);
  }

  const label = shopNode("span", "shop-label");
  label.append(shopNode("b", "", name), shopNode("span", "shop-brief", brief));
  const knot = shopNode("span", "shop-knot");
  knot.append(skillIcon(skill));
  node.append(knot, price, label);

  return node;
};

const buildTree = (path: Path, hint: string) => {
  const { about, limbs, name, tint } = TREES[path];
  const tree = shopNode("div", "shop-tree");
  tree.dataset.tree = path;
  tree.style.setProperty("--tint", hexCss(tint));

  const ends = shopNode("div", "shop-limbs");

  for (const limb of limbs) {
    const side = shopNode("span", "", limb.name);
    side.append(shopNode("small", "", limb.pitch));
    ends.append(side);
  }

  const plot = shopNode("div", "shop-plot");
  plot.append(drawn("svg", "shop-wood"), ...skillsOn(path).map((skill) => skillNode(skill)));

  const foot = shopNode("div", "shop-name", name);
  foot.prepend(shopNode("kbd", "", hint));
  foot.append(shopNode("small", "", about));
  tree.append(ends, plot, foot);

  return tree;
};

/** The three trees: every skill and both sides of every fork. */
export const buildTrees = () => {
  const row = shopNode("div", "shop-trees");
  row.append(...PATHS.map((path, i) => buildTree(path, `${i + 1}`)));
  row.firstElementChild?.classList.add("on");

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

const woodPath = (className: string, d: string, to?: Skill) => {
  const node = drawn("path", className);
  node.setAttribute("d", d);

  if (to) {
    node.dataset.to = to;
  }

  return node;
};

const growIn = (tree: HTMLElement, path: Path, box: TreeBox) => {
  const wood = tree.querySelector(".shop-wood");
  wood?.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
  const stretches = growTree(path, box);
  const roots = growRoots(box);
  const rim = drawn("g", "rim");
  const bark = drawn("g", "bark");
  const sap = drawn("g", "sap");
  const leaves = drawn("g", "leaves");
  const [root] = skillsOn(path);
  rim.append(woodPath("", roots, root), ...stretches.map((s) => woodPath("", s.wood, s.to)));
  bark.append(woodPath("", roots, root), ...stretches.map((s) => woodPath("", s.wood, s.to)));
  sap.append(...stretches.map((s) => woodPath("", s.sap, s.to)));
  leaves.append(...stretches.filter((s) => s.leaves).map((s) => woodPath("", s.leaves, s.to)));
  wood?.replaceChildren(leaves, rim, bark, sap);

  for (const node of tree.querySelectorAll<HTMLElement>("[data-skill]")) {
    const skill = SKILL_IDS.find((id) => id === node.dataset.skill);

    if (skill) {
      const { x, y } = spotOf(skill, box);
      node.style.left = `${x}px`;
      node.style.top = `${y}px`;
    }
  }
};

const FLAT_UNDER = 200;

/** Draw the trees to fill the room they have now. */
export const growTrees = (root: HTMLElement) => {
  const plot = [...root.querySelectorAll<HTMLElement>(".shop-plot")].find((p) => p.clientWidth > 0);

  if (!plot) {
    return;
  }

  const { clientHeight: height, clientWidth: width } = plot;
  const box = { flat: height < FLAT_UNDER, height, width } satisfies TreeBox;
  root.classList.toggle("flat", box.flat);

  for (const path of PATHS) {
    const tree = root.querySelector<HTMLElement>(`[data-tree="${path}"]`);

    if (tree) {
      growIn(tree, path, box);
    }
  }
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

const setState = (node: HTMLElement | SVGElement, state: string) => {
  if (node.dataset.state !== state) {
    node.dataset.state = state;
  }
};

/** Show what I own, what I can have and which one is marked. */
export const paintTrees = (root: HTMLElement, { armed, hold, marked, skills }: TreePaint) => {
  const shut = armed ? shutBy(skills, hold, armed) : [];

  for (const skill of SKILL_IDS) {
    const state = offer(skills, hold, skill);

    for (const node of root.querySelectorAll<HTMLElement>(`[data-skill="${skill}"]`)) {
      setState(node, state);
      paintPrice(node, hold, skill);
      node.classList.toggle("marked", skill === marked);
      node.classList.toggle("shuts", shut.includes(skill));
      node.setAttribute("aria-pressed", `${skill === marked}`);
    }

    for (const wood of root.querySelectorAll<SVGElement>(`[data-to="${skill}"]`)) {
      setState(wood, state);
      wood.classList.toggle("shuts", shut.includes(skill));
    }
  }

  const { path } = placeOf(marked);
  const picked = treeOf(skills);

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

const nextOn = (path: Path, skills: Skills, hold: Hold) => {
  const states = skillsOn(path).map((skill) => ({ skill, state: offer(skills, hold, skill) }));
  const open = states.filter(({ state }) => state === "ready" || state === "short");

  return open.length > 0 ? open.map((s) => s.skill) : [TREES[path].trunk[0]];
};

/** Mark the next skill on a path; asked again, the next one it could be. */
export const cycleOn = (path: Path, skills: Skills, hold: Hold, marked: Skill) => {
  const options = nextOn(path, skills, hold);

  return options[(options.indexOf(marked) + 1) % options.length] ?? marked;
};

/** What the shop marks as it opens: the next skill up my tree, or the first
 *  root I can pay for. */
export const firstMark = (skills: Skills, hold: Hold) => {
  const [first] = buyable(skills, hold);
  const path = treeOf(skills) ?? (first ? placeOf(first).path : PATHS[0]);
  const newest = [...skills].at(-1);
  const [next] = nextOn(path, skills, hold);

  return next && (skills.size < TIER_MAX || !newest) ? next : (newest ?? TREES[path].trunk[0]);
};

/** What there is to mark once `bought` is: the next one up, unless that is a
 *  choice. */
export const markAfter = (bought: Skill) => {
  const above = SKILL_IDS.filter((id) => needsOf(id) === bought);

  return above.length === 1 ? (above[0] ?? bought) : bought;
};
