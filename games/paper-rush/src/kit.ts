import { heroes } from "./roster.ts";
import type { Hero } from "./roster.ts";

const glyphs = {
  aim: '<circle cx="12" cy="12" r="8"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  arrow:
    '<path d="m4 3 9 9-9 9h6l9-9-9-9zM16 3l9 9-9 9h4l9-9-9-9z" stroke="none" fill="currentColor"/>',
  beat: '<path d="M0 13h5l3-9 5 16 3-10 2 3h6" stroke-width="2.6"/>',
  blade: '<path d="M2 8q8-4 18-5l1 2q0 8-5 17l-1-13z" fill="none"/><path d="m2 8 16-2-2 16"/>',
  blaster: '<path d="M1 10h4l3-3h7l3 2h5m-22 1v5l6-3h10l1-3m-10 4 3 4h2l-1-4M9 4h6m-3 0v3"/>',
  blink: '<path d="m3 4 6 8-6 8M9 4l6 8-6 8M17 5l5 7-5 7" stroke-width="3"/>',
  cannon: '<path d="M1 9h9V7h12v6H6l-2 5H1l1-5H1zm7 4 3 4h4l-2-4m-2-3h11"/>',
  chain:
    '<path d="M5 6l12 6-12 6"/><g fill="currentColor"><circle cx="5" cy="5" r="3"/><circle cx="19" cy="12" r="3"/><circle cx="5" cy="19" r="3"/></g>',
  check: '<path d="m3 12 6 6L21 5" stroke-width="3.5"/>',
  dash: '<path d="M1 5h9M0 11h7m-6 6h5M11 3l11 9-15 9 7-9z" fill="currentColor"/>',
  drain: '<path d="M12 2C10 6 5 10 5 15a7 7 0 0 0 14 0c0-5-5-9-7-13Z"/><path d="M9 15h6m-3-3v6"/>',
  flags:
    '<path d="M5 2 18 23M19 2 6 23" stroke-width="2.1"/><path d="m5 2-8 7 4 1 1 5 8-5Z" stroke="none" fill="#1e47d7"/><path d="m19 2 8 7-4 1-1 5-8-5Z" stroke="none" fill="#e63b2c"/>',
  focus: '<circle cx="12" cy="12" r="10"/><path d="m13 5-6 9h4v5l6-9h-4z" fill="currentColor"/>',
  grid: '<path d="M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z" fill="currentColor"/>',
  guard:
    '<path d="m12 2 9 3v6q0 6-9 11-9-5-9-11V5z" fill="currentColor"/><path d="M12 5 6 7v4q0 3 6 7Z" fill="white" stroke="none"/>',
  heal: '<path d="M10 5h4v5h5v4h-5v5h-4v-5H5v-4h5z" fill="currentColor"/><path d="M2 8q2-5 7-6m6 20q5-1 7-6"/>',
  jump: '<path d="m4 12 8-8 8 8m-8-8v14m-7 3h14"/>',
  keyboard:
    '<rect x="2" y="5" width="20" height="14" rx="1"/><path d="M5 9h1m2 0h1m2 0h1m2 0h1m2 0h1M5 12h1m2 0h1m2 0h1m2 0h1m2 0h1M8 15h8"/>',
  leap: '<path d="m3 13 9-10 9 10-9-4zM8 14v5m4-7v10m4-8v3" fill="currentColor"/>',
  medic: '<path fill="currentColor" d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  mute: '<path d="M3 8h4l6-5v18l-6-5H3z" fill="currentColor"/><path d="m17 9 6 6m-6 0 6-6"/>',
  pause: '<path d="M8 4v16M16 4v16" stroke-width="4"/>',
  pin: '<path d="M20 10q0 4-8 12-8-8-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  protect:
    '<path d="m12 2 9 3v6q0 6-9 11-9-5-9-11V5z"/><path d="m12 6 5 2-1 6-4 3-4-3-1-6z" fill="currentColor"/>',
  pull: '<path d="M0 12h9m-5-5 5 5-5 5m20-5h-9m5-5-5 5 5 5M12 2v20"/>',
  ram: '<path d="M1 7h6M0 12h5m-4 5h6M8 12l5-8 10 8-10 8z" fill="currentColor"/>',
  reload: '<path d="M20 10a8 8 0 1 0 0 5M20 3v7h-7"/>',
  rifle: '<path d="m2 11 6-1 3-3h7v2h5m-21 2v5l5-3h5l4 5 2-1-3-5h4V9m-10 5-1 3m3-12h4"/>',
  rush: '<path fill="currentColor" stroke="none" d="M11 2h10l-8 8h7L5 23l5-10H3z"/>',
  slam: '<path d="m3 8 5-3 7 9-4 2zM1 18l6-1m7 2h8m-6-5 6-4m-8-2 3-6M7 21l2-1"/>',
  speaker:
    '<path d="M3 8h4l6-5v18l-6-5H3z" fill="currentColor"/><path d="M16 8q4 4 0 8m3-11q6 7 0 14"/>',
  sprint: '<path d="M1 7h7M0 12h9M2 17h6m1 4 4-8-2-9 11 8z" fill="currentColor"/>',
  sun: '<circle cx="12" cy="12" r="6"/><path d="M12 0v4m0 16v4M0 12h4m16 0h4M3 3l3 3m12 12 3 3m0-18-3 3M6 18l-3 3M9 12h6m-3-3v6"/>',
  supply: '<path d="M3 9h18v11H3zM2 9l4-5h12l4 5m-10 2v7m-4-3.5h8"/>',
  vault: '<path d="M21 19C20 6 11 4 4 10m1-7-2 8 8 1M15 19h8"/>',
  ward: '<path d="m12 3 9 3-1 9-8 6-8-6-1-9zM8 11h8m-4-4v8"/>',
  wave: '<path d="M2 18c6-1 5-16 19-12-6 0-10 13 1 10q-5 5-10 1l-5 2z" fill="currentColor"/>',
  wrench: '<path d="M21 8a6 6 0 0 1-8 6l-7 7-4-4 8-7A6 6 0 0 1 16 3l-4 4z" fill="currentColor"/>',
};

export const icon = (key: string) => {
  const body = Object.entries(glyphs).find(([name]) => key === name)?.[1];

  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">${body ?? ""}</svg>`;
};

export const el = (id: string) => {
  const node = document.querySelector<HTMLElement>(`#${id}`);

  if (!node) {
    throw new Error(`Missing #${id}`);
  }

  return node;
};

const kits = [
  {
    ability: ["blade", "Razor wing", "Returning blade"],
    gun: ["rifle", "Auto carbine", "Rapid automatic fire"],
    mark: "rush",
    role: "Runner",
    shift: ["dash", "Slipstream", "Dash forward"],
    tint: "#143fd2",
  },
  {
    ability: ["slam", "Shockwave", "Blast enemies back"],
    gun: ["cannon", "Scatter cannon", "Close-range spread"],
    mark: "guard",
    role: "Tank",
    shift: ["protect", "Hard shell", "Block 78% damage"],
    tint: "#d93423",
  },
  {
    ability: ["heal", "Regrowth", "Heal your squad"],
    gun: ["blaster", "Pulse rifle", "Precision shots"],
    mark: "medic",
    role: "Support",
    shift: ["leap", "Sky hop", "Leap into the air"],
    tint: "#007866",
  },
  {
    ability: ["drain", "Siphon", "Steal HP from nearby foes"],
    gun: ["blaster", "Needle SMG", "High rate of fire"],
    mark: "rush",
    role: "Runner",
    shift: ["blink", "Blink", "Warp 7 m forward"],
    tint: "#7a20bd",
  },
  {
    ability: ["wrench", "Reforge", "Restore 120 HP"],
    gun: ["cannon", "Rivet gun", "Heavy single shots"],
    mark: "guard",
    role: "Tank",
    shift: ["ram", "Battering ram", "Charge through foes"],
    tint: "#c34903",
  },
  {
    ability: ["supply", "Resupply", "Team reload, −3s cooldowns"],
    gun: ["rifle", "Beat rifle", "Three-shot bursts"],
    mark: "medic",
    role: "Support",
    shift: ["beat", "Upbeat", "Speed up nearby allies"],
    tint: "#007996",
  },
  {
    ability: ["focus", "Eagle eye", "+45% damage for 4s"],
    gun: ["aim", "Longshot", "Heavy sniper rounds"],
    mark: "aim",
    role: "Marksman",
    shift: ["vault", "Backflip", "Vault backward"],
    tint: "#bd0c64",
  },
  {
    ability: ["chain", "Chain bolt", "Zap up to three foes"],
    gun: ["blaster", "Arc gun", "Rapid electric shots"],
    mark: "rush",
    role: "Runner",
    shift: ["sprint", "Overdrive", "Sprint and reload"],
    tint: "#896700",
  },
  {
    ability: ["wave", "Riptide", "Damage and slow foes"],
    gun: ["cannon", "Reef cannon", "Wide pellet spread"],
    mark: "guard",
    role: "Tank",
    shift: ["pull", "Undertow", "Pull nearby foes in"],
    tint: "#006388",
  },
  {
    ability: ["sun", "Sunbeam", "Heal most injured ally"],
    gun: ["rifle", "Sun blaster", "Accurate solar shots"],
    mark: "medic",
    role: "Support",
    shift: ["ward", "Halo", "Armor nearby allies"],
    tint: "#a05a00",
  },
] as const;

export const kit = (id: Hero) => kits[id];

export const portraitCell = (id: Hero) => ({ col: id % 5, row: Math.floor(id / 5) });

export const card = (id: Hero) => {
  const h = heroes[id];
  const { role, mark, tint } = kit(id);
  const { col, row } = portraitCell(id);

  return `<button class="hero h${id}" type="button" aria-label="${h.name}, ${role}, ${h.hp} HP" aria-keyshortcuts="${(id + 1) % 10}" style="--order:${id};--tint:${tint};--portrait:${col * 25}% ${row * 100}%" aria-pressed="false">
 <span class="portrait"></span><span class="ticket"><span class="title">${h.name}</span><span class="class">${icon(mark)}${role}</span>
 <span class="hp"><b>+</b>${h.hp} <small>HP</small></span></span>
 <span class="chosen">${icon("check")}</span></button>`;
};

export const skills = (id: Hero) => {
  const h = kit(id);
  const stats = heroes[id];

  const skillsList = [
    { item: h.gun, key: "LMB", time: 0 },
    { item: h.shift, key: "Shift", time: stats.shift },
    { item: h.ability, key: "E", time: stats.ability },
  ];

  return skillsList
    .map(
      ({ key, item: [symbol, name, help], time }) =>
        `<div class="skill" title="${name} · ${help}${time ? ` · ${time}s cooldown` : ""}"><div class="sigil"><kbd>${key}</kbd>${icon(symbol)}</div><div><strong>${name}</strong><span>${help}</span></div></div>`,
    )
    .join("");
};
