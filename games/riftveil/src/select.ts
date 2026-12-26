import { asset } from "./asset.ts";
import { heroes, heroFor } from "./heroes.ts";

const glyphs = new Map([
  ["flare", "M4 23L17 6C27 -1 36 13 25 20L9 29 13 22ZM17 14A5 5 0 1 0 27 14A5 5 0 1 0 17 14"],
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

export const selectKit = (
  panel: HTMLElement,
  initial: number,
  accept: (kit: number) => void,
  back: () => void,
) => {
  let index = Math.floor(initial / 3);
  let selected = [0, 1, 2].filter((i) => i !== initial % 3);
  panel.hidden = false;
  panel.innerHTML = `<article id="loadout"><small>Riftveil &nbsp; / &nbsp; Free for all</small><h2>Choose your fighter</h2><div id="heroes"></div><div id="basekit"></div><div id="signature">Choose two spells</div><div id="choices"></div><footer><button id="cancel">Back</button><button id="confirm" class="primary">Lock in</button></footer></article>`;
  const confirm = panel.querySelector<HTMLButtonElement>("#confirm");
  const container = panel.querySelector<HTMLElement>("#heroes");
  const choices = panel.querySelector<HTMLElement>("#choices");
  const fixed = panel.querySelector<HTMLElement>("#basekit");

  if (!confirm || !container || !choices || !fixed) {
    throw new Error("Missing spell selection");
  }

  const draw = () => {
    const hero = heroFor(index * 3);
    panel.style.setProperty("--accent", hero.color);

    for (const [i, node] of container.querySelectorAll("button").entries()) {
      node.setAttribute("aria-pressed", String(i === index));
    }

    const [primary, dodge] = hero.spells;
    fixed.innerHTML = [primary, dodge]
      .map(
        (s, i) =>
          `<div>${icon(s.kind)}<span><strong>${i === 0 ? "F" : "Space"} · ${s.name}</strong> ${s.description}</span></div>`,
      )
      .join("");
    confirm.disabled = selected.length !== 2;
    confirm.textContent = confirm.disabled ? "Pick two spells" : `Lock in ${hero.name}`;
    const equipped = selected.toSorted((a, b) => a - b);
    choices.replaceChildren();

    const choose = (i: number) => {
      selected = selected.includes(i)
        ? selected.filter((v) => v !== i)
        : [...selected.slice(-1), i];

      draw();
    };

    for (const [i, s] of hero.spells.slice(2).entries()) {
      const btn = document.createElement("button");
      const key = ["Q", "E"][equipped.indexOf(i)] ?? "+";
      btn.setAttribute("aria-pressed", String(selected.includes(i)));
      btn.innerHTML = `<span>${icon(s.kind)}${s.name}<kbd>${key}</kbd></span><label>${s.description}</label><small>${s.cooldown}s cooldown</small>`;
      btn.addEventListener("click", () => {
        choose(i);
      });
      choices.append(btn);
    }
  };

  const show = (i: number) => {
    index = i;
    draw();
  };

  for (const [i, hero] of heroes.entries()) {
    const node = document.createElement("button");
    node.style.backgroundImage = `linear-gradient(transparent 35%,#040915ef),url("${asset("heroes.png")}")`;
    node.style.backgroundPosition = `center,${i * 50}% 35%`;
    node.innerHTML = `${hero.name}<small>${hero.title}</small>`;
    node.addEventListener("click", () => {
      show(i);
    });
    container.append(node);
  }

  panel.querySelector("#cancel")?.addEventListener("click", back);
  confirm.addEventListener("click", () => {
    const omitted = [0, 1, 2].find((i) => !selected.includes(i));

    if (omitted !== undefined && selected.length === 2) {
      panel.hidden = true;
      accept(index * 3 + omitted);
    }
  });
  draw();
};
