import { sound } from "./audio.ts";
import { asset } from "./asset.ts";
import { heroes, heroFor, heroIndex, kitForSpells, spellsFor } from "./heroes.ts";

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

const spellArt = ["nova", "storm", "mend", "blast", "meteor", "recoil", "vortex", "frost", "ward"];
const tile = (i: number) => `${(i % 3) * 50}% ${Math.floor(i / 3) * 100}%`;

const stage = `
<article id="loadout">
  <div class="splash" aria-hidden="true"><div></div></div>
  <button id="modelView">3D view</button>
  <div class="draft">
    <div class="steps"><b>Fighter</b><i></i><b>Spellbook</b></div>
    <div id="profile" aria-live="polite"></div>
    <div id="heroes" role="group" aria-label="Choose your fighter"></div>
    <div id="choices" role="group" aria-label="Choose two spells" hidden></div>
    <div id="bindings" hidden><span></span><button id="swap">Swap <span class="shortcut">Q &amp; E</span><span class="mobile">slots</span></button></div>
    <footer>
      <button id="cancel">Back</button>
      <button id="next" class="primary">Choose spells</button>
      <button id="confirm" hidden class="primary"></button>
    </footer>
  </div>
</article>`;

const element = (panel: HTMLElement, selector: string) => {
  const el = panel.querySelector<HTMLElement>(selector);

  if (!el) {
    throw new Error(`Missing selection control ${selector}`);
  }

  return el;
};

const portrait = (hero: ReturnType<typeof heroFor>) => {
  const [primary, dodge] = hero.spells;

  return `<small>${hero.title}</small><h2>${hero.name}</h2><div id="basekit">${[primary, dodge].map((s, i) => `<div>${icon(s.kind)}<div><b>${s.name}</b><kbd>${i === 0 ? "F / Click" : "Shift"}</kbd><span>${s.description}</span></div></div>`).join("")}</div>`;
};

export const selectKit = (
  panel: HTMLElement,
  initial: number,
  accept: (kit: number) => void,
  back: () => void,
  inspect: (hero: number) => void,
) => {
  let index = heroIndex(initial);
  const pool = heroFor(initial).spells.slice(2);

  let selected = spellsFor(initial)
    .slice(2)
    .map((spell) => pool.indexOf(spell));

  panel.hidden = false;
  panel.innerHTML = stage;
  const root = element(panel, "#loadout");
  const splash = element(root, ".splash");
  const profile = element(root, "#profile");
  const roster = element(root, "#heroes");
  const choices = element(root, "#choices");
  const next = element(root, "#next");
  const bindings = element(root, "#bindings");
  const swap = root.querySelector<HTMLButtonElement>("#swap");
  const cancel = element(root, "#cancel");
  const confirm = root.querySelector<HTMLButtonElement>("#confirm");

  if (!confirm || !swap) {
    throw new Error("Missing lock-in control");
  }

  const art = document.createElement("style");
  art.textContent = `#heroes i, #loadout .splash div { background-image:url("${asset("heroes.webp")}") }
    #choices i { background-image:url("${asset("arts.webp")}") }`;
  root.append(art);

  element(root, "#modelView").addEventListener("click", () => {
    inspect(index);
  });

  const updateSlots = () => {
    for (const [i, node] of choices.querySelectorAll("button").entries()) {
      const key = ["Q", "E"][selected.indexOf(i)];
      node.setAttribute("aria-pressed", String(Boolean(key)));
      element(node, "kbd").textContent = key ?? "+";
    }

    confirm.disabled = selected.length !== 2;
    swap.disabled = confirm.disabled;
    element(bindings, "span").textContent = confirm.disabled
      ? "Pick a spell to fill the open slot."
      : "Upgrade one spell after each round.";
    confirm.textContent = confirm.disabled
      ? "Pick two spells"
      : `Lock in ${heroFor(index * 3).name}`;
  };

  swap.addEventListener("click", () => {
    selected.reverse();
    sound("dash", 0.24);
    updateSlots();
  });

  const toggle = (i: number) => {
    selected = selected.includes(i) ? selected.filter((v) => v !== i) : [...selected.slice(-1), i];
    sound(selected.includes(i) ? "flare" : "dash", 0.24);
    updateSlots();
  };

  const buildCards = () => {
    choices.replaceChildren();

    for (const [i, s] of heroFor(index * 3)
      .spells.slice(2)
      .entries()) {
      const btn = document.createElement("button");
      btn.style.setProperty("--spell", `#${s.color.toString(16).padStart(6, "0")}`);
      const artIndex = spellArt.indexOf(s.kind);
      btn.innerHTML = `<i style="background-position:${(artIndex % 3) * 50}% ${Math.floor(artIndex / 3) * 50}%"></i><kbd></kbd><b>${icon(s.kind)}${s.name}</b><span>${s.description}</span><small>${s.cooldown}s cooldown</small>`;
      btn.addEventListener("click", () => {
        toggle(i);
      });
      choices.append(btn);
    }

    updateSlots();
  };

  const show = (i: number) => {
    if (i !== index) {
      selected = [0, 1];
    }

    index = i;
    const hero = heroFor(i * 3);
    root.style.setProperty("--accent", hero.color);
    root.style.setProperty("--face", tile(i));
    splash.replaceChildren(document.createElement("div"));
    profile.innerHTML = portrait(hero);

    for (const [j, node] of roster.querySelectorAll("button").entries()) {
      node.setAttribute("aria-pressed", String(i === j));
    }
  };

  for (const [i, hero] of heroes.entries()) {
    const btn = document.createElement("button");
    btn.innerHTML = `<i style="background-position:${tile(i)}"></i><b>${hero.name}</b>`;
    btn.addEventListener("click", () => {
      sound("dash", 0.21);
      show(i);
    });
    roster.append(btn);
  }

  const page = (spells: boolean) => {
    root.classList.toggle("picking", spells);
    choices.hidden = !spells;
    bindings.hidden = !spells;
    confirm.hidden = !spells;
    roster.hidden = spells;
    next.hidden = spells;
    sound("dash", 0.27);

    if (spells) {
      const hero = heroFor(index * 3);
      profile.innerHTML = `<small>${hero.name} &nbsp; / &nbsp; ${hero.title}</small><h2>Choose two spells</h2>`;
      buildCards();
      choices.querySelector("button")?.focus();
    } else {
      show(index);
      next.focus();
    }
  };

  next.addEventListener("click", () => {
    page(true);
  });
  cancel.addEventListener("click", () => {
    if (choices.hidden === true) {
      back();
    } else {
      page(false);
    }
  });
  confirm.addEventListener("click", () => {
    const [q, e] = selected;

    if (q !== undefined && e !== undefined) {
      sound("nova", 0.29);
      panel.hidden = true;
      accept(kitForSpells(index, q, e));
    }
  });
  root.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") {
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    const buttons = [...(choices.hidden === true ? roster : choices).querySelectorAll("button")];

    const focused =
      document.activeElement instanceof HTMLButtonElement
        ? buttons.indexOf(document.activeElement)
        : -1;

    const active = choices.hidden === true ? index : focused;

    const offset = e.key === "ArrowRight" ? 1 : buttons.length - 1;
    const target = buttons[active < 0 ? 0 : (active + offset) % buttons.length];
    target?.focus();

    if (choices.hidden === true) {
      target?.click();
    }
  });
  show(index);
  next.focus();
};
