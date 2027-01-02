import "./loadout.css";
import { cue } from "./audio.ts";
import { heroes, heroFor } from "./heroes.ts";
import type { Spell } from "./heroes.ts";
import { icon } from "./icons.ts";
import { keycap } from "./keys.ts";
import { painting } from "./portrait.ts";

const stage = `
<article id="loadout">
  <div class="splash" aria-hidden="true"></div>
  <nav><button id="cancel">Back</button></nav>
  <div id="profile" aria-live="polite"></div>
  <h2 class="ruled">Choose your fighter</h2>
  <div id="heroes" role="group" aria-label="Choose your fighter"></div>
  <ol id="kit" aria-label="Spells"></ol>
  <footer><button id="confirm" class="primary"></button></footer>
</article>`;

const element = (panel: HTMLElement, selector: string) => {
  const el = panel.querySelector<HTMLElement>(selector);

  if (!el) {
    throw new Error(`Missing selection control ${selector}`);
  }

  return el;
};

const wash = ({ color }: Spell) => `--wash:#${color.toString(16).padStart(6, "0")}`;

const basics = (hero: ReturnType<typeof heroFor>) =>
  hero.spells
    .slice(0, 2)
    .map(
      (spell, i) =>
        `<li style="${wash(spell)}">${icon(spell.kind)}<div><b>${spell.name}</b>${keycap(i)}<p>${spell.description}</p></div></li>`,
    )
    .join("");

const reach = ({ range, radius }: Spell) => {
  if (range > 0) {
    return `${range} m`;
  }

  return radius > 0 ? `${radius} m around you` : "Yourself";
};

const row = (spell: Spell, i: number) =>
  `<li style="${wash(spell)};--i:${i}">${keycap(i + 2)}<i>${icon(spell.kind)}</i><div><b>${spell.name}</b><p>${spell.description}</p></div><dl><div><dt>Range</dt><dd>${reach(spell)}</dd></div><div><dt>Recharge</dt><dd>${spell.cooldown} s</dd></div></dl></li>`;

/** The screen that picks a fighter. Each brings its own attack, dodge and four spells. */
export const selectHero = (
  panel: HTMLElement,
  initial: number,
  accept: (hero: number) => void,
  back: () => void,
) => {
  let index = initial;
  panel.hidden = false;
  panel.innerHTML = stage;
  const root = element(panel, "#loadout");
  const splash = element(root, ".splash");
  const profile = element(root, "#profile");
  const roster = element(root, "#heroes");
  const kit = element(root, "#kit");
  const confirm = element(root, "#confirm");
  element(root, "#cancel").addEventListener("click", back);

  const show = (i: number) => {
    index = i;
    const hero = heroFor(i);
    root.style.setProperty("--accent", hero.color);
    splash.innerHTML = `<div style="${painting(i)}"></div>`;
    profile.innerHTML = `<h2>${hero.name}</h2><small>${hero.title}</small><ul>${basics(hero)}</ul>`;
    kit.innerHTML = hero.spells.slice(2).map(row).join("");
    confirm.textContent = `Fight as ${hero.name}`;

    for (const [j, node] of roster.querySelectorAll("button").entries()) {
      node.setAttribute("aria-pressed", String(i === j));
    }
  };

  for (const [i, hero] of heroes.entries()) {
    const btn = document.createElement("button");
    btn.innerHTML = `<span><i style="${painting(i)}"></i></span><b>${hero.name}</b>`;
    btn.addEventListener("click", () => {
      cue("browse");
      show(i);
    });
    roster.append(btn);
  }

  confirm.addEventListener("click", () => {
    cue("pick");
    panel.hidden = true;
    accept(index);
  });

  roster.addEventListener("keydown", (e) => {
    const step = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft");

    if (e.key === "Enter") {
      e.preventDefault();
      confirm.click();
    }

    if (step === 0) {
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    const next = roster.querySelectorAll("button")[(index + step + heroes.length) % heroes.length];
    next?.focus();
    next?.click();
  });
  show(index);
  roster.querySelectorAll("button")[index]?.focus({ focusVisible: false });
};
