import { at } from "./sim.ts";
import type { Game, Fighter } from "./sim.ts";
import { spellsFor } from "./heroes.ts";

const element = (selector: string) => {
  const node = document.querySelector<HTMLElement>(selector);

  if (!node) {
    throw new Error(`Missing HUD element ${selector}`);
  }

  return node;
};

const timer = element("#timer");
const compass = element("#compass");
const sun = element("#sun");

const marks = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"].map((label) => {
  const mark = document.createElement("span");
  mark.textContent = label;
  compass.append(mark);

  return mark;
});

export const drawClock = (game: Game, yaw: number) => {
  const seconds = game.phase === "ready" ? 60 : Math.max(0, game.time);
  const left = Math.ceil(seconds);
  timer.textContent = left === 60 ? "1:00" : `0:${String(left).padStart(2, "0")}`;
  const fraction = 1 - seconds / 60;
  sun.setAttribute("transform", `translate(${fraction * 260} ${28 * (1 - 2 * fraction) ** 2})`);

  for (const [i, mark] of marks.entries()) {
    const angle = (i * Math.PI) / 4 - yaw;
    const offset = Math.atan2(Math.sin(angle), Math.cos(angle)) * 44;
    mark.hidden = Math.abs(offset) > 49;

    if (!mark.hidden) {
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

const wound = element("#wound");
const incoming = element("#incoming");
const lost = element("#lost");
let impact: Game["events"][number] | undefined;
let trailHealth = 100;

const damageFeedback = (s: Game, health: number, yaw: number) => {
  const event = impact;
  const age = event && s.phase === "fight" ? Math.max(0, s.t - event.t) : 1;

  if (event && age < 0.65 && health > 0) {
    const { pushX = 0, pushZ = 0 } = event;
    const force = Math.hypot(pushX, pushZ);
    incoming.toggleAttribute("hidden", force < 0.01);
    const bearing = Math.atan2(-pushX, pushZ) + (event.pull === true ? Math.PI : 0);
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

export const resetCombat = () => {
  impact = undefined;
  trailHealth = 100;
  chain = 0;
  last = -4;
  seen = 0;
};

const grades = ["D", "C", "B", "A", "S"];
const titles = ["", "Sharp", "On fire", "Brilliant", "Unstoppable"];

export const drawCombat = (s: Game, seat: number, yaw: number) => {
  badge.hidden = at(s.p, seat).h <= 0;

  if (s.phase !== "fight") {
    seen = s.id;
  }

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

  seen = s.id;

  if (s.t - last >= 4) {
    chain = 0;
  }

  damageFeedback(s, at(s.p, seat).h, yaw);
  const tier = [0, 1, 3, 6, 10].findLastIndex((threshold) => chain >= threshold);
  const letter = at(grades, tier);

  if (grade.textContent !== letter) {
    grade.textContent = letter;
    label.textContent = at(titles, tier);
    badge.dataset.tier = letter;
  }

  hits.textContent = chain > 0 ? `${chain} ${chain === 1 ? "hit" : "hits"}` : "";
  grade.style.setProperty("--remaining", `${Math.max(0, 100 - (s.t - last) * 25)}%`);
};

const title = element("#location");
const subtitle = element("#location span");
const notice = element("#notice");
export const touch = matchMedia("(pointer: coarse), (max-width: 680px)");

const prompt = (s: Game, a: Fighter) => {
  if (s.phase === "draw") {
    return "Draw · Replaying round";
  }

  if (s.phase === "ready") {
    const upgrade = a.up.at(-1);

    if (upgrade !== undefined) {
      const spell = at(spellsFor(a.kit), at([0, 2, 3], upgrade));

      return `${spell.name} · Rank ${a.up.filter((n) => n === upgrade).length + 1}`;
    }

    return touch.matches ? "Drag left to move, right to aim" : "WASD to move · Mouse to aim";
  }

  if (s.phase !== "fight" || a.h <= 0) {
    return "";
  }

  if (s.time > 59) {
    return "Fight!";
  }

  if (s.time < 45 && s.time > 43) {
    return "The ring is closing";
  }

  if (s.round === 1 && s.time > 55) {
    return touch.matches ? "Tap a spell to cast" : "Hold click or F to fire";
  }

  if (s.round === 1 && s.time > 51) {
    return touch.matches ? "Tap Jump twice to dodge" : "Tap Space twice to dodge";
  }

  return "";
};

export const refreshTips = (s: Game, a: Fighter) => {
  title.hidden = s.phase !== "ready" || roster.hidden === false;
  subtitle.textContent = `First to three wins · ${Math.ceil(s.time)}`;
  notice.textContent = prompt(s, a);
};
