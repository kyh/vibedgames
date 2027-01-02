import "./loadout.css";
import { cue } from "./audio.ts";
import { asset } from "./asset.ts";
import { heroes, heroFor } from "./heroes.ts";

const glyphs = new Map([
  ["spark", "M16 1V6M16 26V31M1 16H6M26 16H31M7 16A9 9 0 1 0 25 16A9 9 0 1 0 7 16"],
  ["gale", "M2 11H19C28 11 21 0 17 7M2 17H26C33 17 30 7 26 10M5 23H18Q25 27 18 30"],
  ["lance", "M26 20A12 12 0 1 1 12 4Q7 25 26 20ZM24 3V15M18 9H30"],

  ["flare", "M4 23L17 6C27 -1 36 13 25 20L9 29 13 22ZM17 14A5 5 0 1 0 27 14A5 5 0 1 0 17 14"],
  ["jump", "M5 16L16 5L27 16M5 25L16 14L27 25"],
  ["blink", "M17 1L13 12 3 16 13 19 16 31 20 19 29 16 20 12ZM2 7H10M23 6H31M3 25H10M23 25H29"],
  ["dash", "M3 9L17 15 3 28 27 15 12 5M3 16H10M20 5L31 15 19 24"],
  [
    "nova",
    "M16 1L20 11 31 16 20 20 16 31 12 20 1 16 12 11ZM8 6L5 10M24 6L27 10M5 22L8 26M24 26L27 22",
  ],
  ["storm", "M19 1L5 19H15L11 31 27 11H17Z"],
  ["mend", "M12 4H20V12H28V20H20V28H12V20H4V12H12Z"],
  ["salvo", "M16 27V3L12 10M16 3L20 10M11 25L3 11L10 15M21 25L29 11L22 15"],
  ["rush", "M3 4L15 16L3 28M14 4L26 16L14 28M3 16H9"],
  [
    "blast",
    "M16 30C-3 25 13 14 10 10L15 14Q20 7 16 2C35 18 27 27 16 30ZM15 28Q11 24 17 18Q23 25 15 28Z",
  ],
  ["meteor", "M30 3L23 21A10 10 0 1 1 11 9L23 4L19 11ZM8 19L13 14L19 20L13 26Z"],
  ["recoil", "M16 5L5 16L16 27M6 16H21Q29 16 26 6"],
  ["shard", "M4 29L12 10L29 3L22 21ZM4 29L29 3M12 10L22 21"],
  ["glide", "M4 16L16 4L28 16L16 28ZM2 16H30M16 10V22"],
  ["vortex", "M26 26C34 10 15 -2 8 13C3 23 21 27 21 16C21 10 13 10 14 17M5 6C-4 23 17 38 25 22"],
  [
    "frost",
    "M16 2V30M3 9L29 23M3 23L29 9M10 5L16 10L22 5M10 27L16 22L22 27M4 15L10 13L9 6M28 17L22 19L23 26",
  ],
  ["ward", "M16 2L28 7Q28 24 16 30Q4 24 4 7ZM16 9L21 15L16 22L11 15Z"],
]);

export const icon = (kind: string) =>
  `<svg viewBox="0 0 32 32" aria-hidden="true"><path stroke="currentColor" stroke-linejoin="round" stroke-width="2" fill="none" d="${glyphs.get(kind) ?? ""}"/></svg>`;

const tile = (i: number) => `${(i % 3) * 50}% ${Math.floor(i / 3) * 100}%`;

const stage = `
<article id="loadout">
  <div class="splash" aria-hidden="true"><div></div></div>
  <div class="fighter">
    <nav><button id="cancel">← Back</button></nav>
    <div id="profile" aria-live="polite"></div>
  </div>
  <div class="draft">
    <h2>Choose your fighter</h2>
    <div id="heroes" role="group" aria-label="Choose your fighter"></div>
    <header><h2>Spells</h2></header>
    <ol id="kit"></ol>
    <footer><button id="confirm" class="primary"></button></footer>
  </div>
</article>`;

const element = <E extends HTMLElement>(panel: HTMLElement, selector: string) => {
  const el = panel.querySelector<E>(selector);

  if (!el) {
    throw new Error(`Missing selection control ${selector}`);
  }

  return el;
};

const portrait = (hero: ReturnType<typeof heroFor>) => {
  const [attack, dodge] = hero.spells;

  return `<div class="identity"><h2>${hero.name}</h2><small>${hero.title}</small></div>
  <div id="basekit">${[attack, dodge].map((s, i) => `<div>${icon(s.kind)}<div><b>${s.name}</b><kbd>${i === 0 ? "Click" : "Shift"}</kbd><span>${s.description}</span></div></div>`).join("")}</div>`;
};

const reaches = (spell: ReturnType<typeof heroFor>["spells"][number]) =>
  spell.range > 0 ? `${spell.range} m` : "Self";

const card = (spell: ReturnType<typeof heroFor>["spells"][number], i: number) =>
  `<li><kbd>${i + 1}</kbd><i>${icon(spell.kind)}</i><div><b>${spell.name}</b><small>${spell.cooldown}s · ${reaches(spell)}</small><span>${spell.description}</span></div></li>`;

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
  const confirm = element<HTMLButtonElement>(root, "#confirm");
  const art = document.createElement("style");
  art.textContent = `#heroes i, #loadout .splash div { background-image:url("${asset("heroes.webp")}") }`;
  root.append(art);
  element(root, "#cancel").addEventListener("click", back);

  const show = (i: number) => {
    index = i;
    const hero = heroFor(i);
    root.style.setProperty("--accent", hero.color);
    root.style.setProperty("--face", tile(i));
    splash.replaceChildren(document.createElement("div"));
    profile.innerHTML = portrait(hero);
    kit.innerHTML = hero.spells.slice(2).map(card).join("");
    confirm.textContent = `Fight as ${hero.name}`;

    for (const [j, node] of roster.querySelectorAll("button").entries()) {
      node.setAttribute("aria-pressed", String(i === j));
    }
  };

  for (const [i, hero] of heroes.entries()) {
    const btn = document.createElement("button");
    btn.innerHTML = `<span><i style="background-position:${tile(i)}"></i></span><b>${hero.name}</b>`;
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

  root.addEventListener("keydown", (e) => {
    const step = Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft");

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
  roster.querySelectorAll("button")[index]?.focus();
};
