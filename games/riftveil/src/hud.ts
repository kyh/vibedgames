import { closingTime, roundTime, upgradeSlots } from "./sim.ts";
import { at } from "./state.ts";
import type { Game, Fighter } from "./state.ts";
import { groundThreat } from "./threat.ts";
import { heroes, spellsFor } from "./heroes.ts";
import type { Spell } from "./heroes.ts";
import { castPrompt, touch } from "./keys.ts";

const element = (selector: string) => {
  const node = document.querySelector<HTMLElement>(selector);

  if (!node) {
    throw new Error(`Missing HUD element ${selector}`);
  }

  return node;
};

export const setText = (node: HTMLElement, value: string) => {
  if (node.textContent !== value) {
    node.textContent = value;
  }
};

const timer = element("#timer");
const compass = element("#compass");
const sun = element("#sun");
let clockTick = -1;
let heading: number | undefined;

const marks = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"].map((label) => {
  const mark = document.createElement("span");
  mark.textContent = label;
  compass.append(mark);

  return mark;
});

export const drawClock = (game: Game, yaw: number) => {
  const tick = game.phase === "ready" ? roundTime * 10 : Math.max(0, Math.ceil(game.time * 10));

  if (tick !== clockTick) {
    clockTick = tick;
    const left = Math.ceil(tick / 10);
    setText(timer, `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`);
    const fraction = 1 - tick / (roundTime * 10);
    sun.setAttribute("transform", `translate(${fraction * 260} ${28 * (1 - 2 * fraction) ** 2})`);
  }

  if (heading === yaw) {
    return;
  }

  heading = yaw;

  for (const [i, mark] of marks.entries()) {
    const angle = (i * Math.PI) / 4 - yaw;
    const offset = Math.atan2(Math.sin(angle), Math.cos(angle)) * 44;

    if (!mark.toggleAttribute("hidden", Math.abs(offset) > 49)) {
      mark.style.left = `${50 + offset}%`;
    }
  }
};

const intel = element("#intel");
const roster = element("#roster");
const radar = element("#radar");

export const showStandings = (open: boolean) => {
  intel.setAttribute("aria-expanded", String(open));
  roster.hidden = !open;
  radar.hidden = !open;
};

export const toggleStandings = () => {
  showStandings(roster.hidden === true);
};

const conditions = element("#conditions");

const timers = (["burn", "chill", "shock"] as const).map((name) => ({
  name,
  tag: element(`#${name}`),
  remaining: element(`#${name} b`),
}));

const showEffects = (fighter: Fighter) => {
  let active = false;

  for (const { name, tag, remaining } of timers) {
    const duration = fighter[name];
    tag.toggleAttribute("hidden", duration <= 0);

    if (duration > 0) {
      setText(remaining, (Math.ceil(duration * 10) / 10).toFixed(1));
      active = true;
    }
  }

  conditions.toggleAttribute("hidden", !active);
};

const vitals = element("#vitals");
const wound = element("#wound");
const incoming = element("#incoming");
const lost = element("#lost");
const healthBar = element("#bar i");
const healthLabel = element("#mine");
let impact: Game["events"][number] | undefined;
let trailHealth = 100;

const damageFeedback = (s: Game, health: number, yaw: number) => {
  setText(healthLabel, String(Math.ceil(health)));
  healthBar.style.width = `${health}%`;
  vitals.classList.toggle("low", health > 0 && health < 35);

  const event = impact;
  const age = event && s.phase === "fight" ? Math.max(0, s.t - event.t) : 1;

  if (event && age < 0.65 && health > 0) {
    const { pushX = 0, pushZ = 0 } = event;
    const force = Math.hypot(pushX, pushZ);
    incoming.toggleAttribute("hidden", force < 0.01);
    const bearing = Math.atan2(-pushX, pushZ);
    incoming.style.rotate = `${bearing - yaw}rad`;
    incoming.style.opacity = String(Math.min(1, (0.65 - age) * 3));
    wound.hidden = age >= 0.35;
    wound.style.opacity = String(Math.max(0, 1 - age / 0.35) ** 2 * Math.min(1, 0.55 + force / 45));
  } else {
    incoming.toggleAttribute("hidden", true);
    wound.hidden = true;
  }

  const lag = Math.max(0, Math.min(1, (0.56 - age) / 0.32));

  if (lag === 0 || health >= trailHealth) {
    trailHealth = health;
  }

  lost.style.transform = `scaleX(${(health + (trailHealth - health) * lag) / 100})`;
};

const grade = element("#style b");
const badge = element("#style");
const label = element("#style strong");
const hits = element("#style small");
let chain = 0;
let last = -4;
let seen = 0;
let remainingPercent = -1;
let acted = false;
let lastVolley = -1;

export const resetCombat = () => {
  impact = undefined;
  trailHealth = 100;
  chain = 0;
  last = -4;
  seen = 0;
  acted = false;
  lastVolley = -1;
};

const grades = [
  { minHits: 10, letter: "S", title: "Unstoppable" },
  { minHits: 6, letter: "A", title: "Brilliant" },
  { minHits: 3, letter: "B", title: "On fire" },
  { minHits: 1, letter: "C", title: "Sharp" },
];

const trackHits = (s: Game, seat: number) => {
  for (const event of s.events) {
    if (event.id <= seen || event.k !== "hit") {
      continue;
    }

    if (event.i === seat) {
      impact = event;
    } else if (event.owner === seat) {
      chain = event.t - last < 4 ? chain + 1 : 1;
      last = event.t;
    }
  }
};

const threat = element("#threat");
const threatName = element("#threat b");
const threatTime = element("#threat span");
const response = element("#threat strong");
const fuse = element("#threat i");

const names = new Map<string, string>(
  heroes.flatMap((hero) => hero.spells.map(({ kind, name }) => [kind, name])),
);

const warn = (s: Game, me: number, player: Fighter) => {
  const danger = groundThreat(s, me);
  threat.toggleAttribute("hidden", !danger);

  if (!danger) {
    return;
  }

  const { zone, until } = danger;
  setText(threatName, names.get(zone.kind) ?? "");
  setText(threatTime, until > 0 ? `${(Math.ceil(until * 10) / 10).toFixed(1)}s` : "");
  fuse.style.transform = `scaleX(${Math.min(1, until / zone.duration)})`;

  const dodge =
    player.dash === 0 && (player.cd[1] === 0 || (player.recovery > 0 && player.escapeCd === 0));

  threat.toggleAttribute("data-dodge", dodge);

  if (dodge) {
    setText(response, spellsFor(player.kit)[1].name);
  }
};

export const drawCombat = (s: Game, seat: number, yaw: number) => {
  const player = at(s.p, seat);
  showEffects(player);
  warn(s, seat, player);

  if (s.phase === "fight" && s.id !== seen) {
    trackHits(s, seat);
  }

  seen = s.id;

  if (s.t - last >= 4) {
    chain = 0;
  }

  damageFeedback(s, player.h, yaw);
  const tier = grades.find(({ minHits }) => chain >= minHits);
  badge.toggleAttribute("hidden", !tier || player.h <= 0);

  if (!tier || player.h <= 0) {
    return;
  }

  if (grade.textContent !== tier.letter) {
    grade.textContent = tier.letter;
    label.textContent = tier.title;
    badge.dataset.tier = tier.letter;
  }

  setText(hits, `${chain} ${chain === 1 ? "hit" : "hits"}`);
  const percent = Math.ceil(100 - (s.t - last) * 25);

  if (percent !== remainingPercent) {
    remainingPercent = percent;
    grade.style.setProperty("--remaining", `${percent}%`);
  }
};

const hand = element("#hand");
const handName = element("#hand b");
const handNote = element("#hand span");

/** Names the spell in hand under the aim and says how to cast it, or in red why it cannot be. */
export const drawHand = (spell: Spell | undefined, trouble: string) => {
  if (hand.toggleAttribute("hidden", spell === undefined) || !spell) {
    return;
  }

  setText(handName, spell.name);
  setText(handNote, trouble || castPrompt());
  hand.classList.toggle("far", trouble !== "");
  hand.style.setProperty("--wash", `#${spell.color.toString(16).padStart(6, "0")}`);
};

const title = element("#location");
const subtitle = element("#location span");
const notice = element("#notice");

const prompt = (s: Game, a: Fighter, warning: boolean) => {
  if (s.phase === "draw") {
    return "Draw · Replaying round";
  }

  if (s.phase === "ready") {
    const upgrade = a.up.at(-1);

    if (upgrade !== undefined) {
      const spell = at(spellsFor(a.kit), at(upgradeSlots, upgrade));

      return `${spell.name} · Rank ${a.up.filter((n) => n === upgrade).length + 1}`;
    }

    return touch.matches ? "Drag left to move, right to aim" : "WASD to move · 1 2 3 4 for spells";
  }

  if (s.phase !== "fight" || a.h <= 0) {
    return "";
  }

  if (s.time < closingTime && s.time > closingTime - 2) {
    return "The ring is closing";
  }

  return openingHint(s, a, warning);
};

const openingHint = (s: Game, a: Fighter, warning: boolean) => {
  if (s.time <= roundTime - 9) {
    return "";
  }

  acted ||=
    a.jumpCd > 0 ||
    a.escapeCd > 0 ||
    Math.abs(a.dx) + Math.abs(a.dz) > 0.1 ||
    a.cd.some((cd) => cd > 0);

  if (s.shots.length > 0 || s.zones.length > 0 || a.recovery > 0) {
    lastVolley = s.t;
  }

  if (warning || a.recovery > 0) {
    return "";
  }

  if (s.time > roundTime - 0.6) {
    return "Fight!";
  }

  if (acted || s.round !== 1 || s.t - lastVolley < 0.75 || roster.hidden === false) {
    return "";
  }

  if (s.time > roundTime - 5) {
    return touch.matches
      ? "Tap a spell, then tap Attack to cast it"
      : "Press 1, then left click to cast it";
  }

  return touch.matches ? "Tap Jump again in midair" : "Tap Space again in midair";
};

export const refreshTips = (s: Game, a: Fighter, warning: boolean) => {
  title.toggleAttribute("hidden", s.phase !== "ready" || roster.hidden === false);

  if (title.hidden === false) {
    setText(subtitle, `First to three wins · ${Math.ceil(s.time)}`);
  }

  setText(notice, prompt(s, a, warning));
};
