import { callsign, enroll } from "./callsign.ts";
import { closingTime, roundTime, upgradeSlots } from "./sim.ts";
import { at } from "./state.ts";
import type { CombatEvent, Game, Fighter } from "./state.ts";
import { groundThreat } from "./threat.ts";
import { heroes, spellsFor } from "./heroes.ts";
import type { Spell } from "./heroes.ts";
import { castPrompt, keycap, touch } from "./keys.ts";
import { createMenaces } from "./menace.ts";
import { face } from "./portrait.ts";
import type { Slot } from "./slots.ts";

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
let fallen: { killer: number; spell: string } | undefined;
const learned = { cast: false, doubleJump: false, jumpedAt: -9 };

export const resetCombat = () => {
  impact = undefined;
  trailHealth = 100;
  chain = 0;
  last = -4;
  seen = 0;
  fallen = undefined;
  Object.assign(learned, { cast: false, doubleJump: false, jumpedAt: -9 });
};

const grades = [
  { minHits: 10, letter: "S", title: "Unstoppable" },
  { minHits: 6, letter: "A", title: "Brilliant" },
  { minHits: 3, letter: "B", title: "On fire" },
  { minHits: 1, letter: "C", title: "Sharp" },
];

type Named = Pick<Spell, "color" | "name">;

let refusal: { ability: Named; reason: string; until: number; broken: boolean } | undefined;

/** Says for a moment why an attack, a dodge, a jump or a spell did not happen. */
export const showRefusal = (ability: Named, reason: string, seconds = 0.7) => {
  refusal = { ability, reason, until: performance.now() + seconds * 1000, broken: false };
};

const interrupted = (kit: number, kind: string | undefined, slots: readonly Slot[]) => {
  const spells = spellsFor(kit);
  const slot = spells.findIndex((spell) => spell.kind === kind);

  if (slot !== -1) {
    at(slots, slot).interrupt();
    showRefusal(at(spells, slot), "Interrupted", 1.2);
    refusal &&= { ...refusal, broken: true };
  }
};

const deeds = new Set(["blink", "cast", "dash", "doubleJump", "jump"]);

const readOwn = (event: CombatEvent, kit: number, slots: readonly Slot[]) => {
  const { k, t, spell = "", owner = -1 } = event;

  if (k === "hit") {
    impact = event;
  } else if (k === "fizzle") {
    interrupted(kit, spell, slots);
  } else if (k === "ko") {
    fallen = { killer: owner, spell };
  } else if (deeds.has(k) || (k === "fire" && refusal?.ability === spellsFor(kit)[0])) {
    refusal = undefined;
  }

  learned.cast ||= k === "cast";
  learned.doubleJump ||= k === "doubleJump";

  if (k === "jump" && learned.jumpedAt < 0) {
    learned.jumpedAt = t;
  }
};

const readEvents = (s: Game, seat: number, slots: readonly Slot[]) => {
  for (const event of s.events) {
    if (event.id <= seen) {
      continue;
    }

    if (event.i === seat) {
      readOwn(event, at(s.p, seat).kit, slots);
    } else if (event.k === "hit" && event.owner === seat) {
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

const hud = element("#hud");
const pointAt = createMenaces(hud);

export const drawCombat = (s: Game, seat: number, yaw: number, slots: readonly Slot[]) => {
  const player = at(s.p, seat);
  enroll(s.p);
  showEffects(player);
  warn(s, seat, player);
  pointAt(s, seat, yaw);

  if (s.phase !== "ready" && s.id !== seen) {
    readEvents(s, seat, slots);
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

let armed = false;

const write = ({ name, color }: Named, note: string) => {
  setText(handName, name);
  setText(handNote, note);
  hand.style.setProperty("--wash", `#${color.toString(16).padStart(6, "0")}`);
};

/** Names the spell in hand under the aim and says how to cast it, or in red why it cannot be. */
export const drawHand = (spell: Spell | undefined, trouble: string, waits: boolean) => {
  armed = spell !== undefined;

  if (armed || (refusal && performance.now() > refusal.until)) {
    refusal = undefined;
  }

  hand.toggleAttribute("hidden", !spell && !refusal);
  hand.classList.toggle("far", trouble !== "" || refusal?.broken === false);
  hand.classList.toggle("broken", refusal?.broken === true);

  if (spell) {
    write(spell, trouble || (waits ? "Casts as soon as you can" : castPrompt()));
  } else if (refusal) {
    write(refusal.ability, refusal.reason);
  }
};

const fall = element("#fall");
const fallFace = element("#fall .portrait");
const fallText = element("#fall b");
const watch = element("#watch");
const watchFace = element("#watch .portrait");
const watchName = element("#watch b");
const watchBar = element("#watch .health i");
const watchHealth = element("#watch .health span");
const skip = element("#skip");

skip.innerHTML = `${keycap(6)}<span>Next round</span>`;

skip.addEventListener("pointerdown", () => {
  for (const type of ["keydown", "keyup"]) {
    dispatchEvent(new KeyboardEvent(type, { code: "Space", key: " " }));
  }
});

const showFace = (node: HTMLElement, hero: number) => {
  if (node.dataset.hero !== String(hero)) {
    node.dataset.hero = String(hero);
    node.innerHTML = hero < 0 ? "" : face(hero);
  }
};

/** Under a beaten player: who did it, and with what. Without a killer, only the cause. */
export const showFall = (killer: string, spell: string, hero = -1) => {
  watch.hidden = true;
  fall.hidden = false;
  setText(fallText, [killer, spell].filter((part) => part !== "").join(" · "));
  showFace(fallFace, hero);
};

/** Who a beaten player is watching, in place of their own health and spells. */
export const showWatching = (name: string, canSkip: boolean, hero = -1) => {
  fall.hidden = true;
  watch.hidden = false;
  skip.hidden = !canSkip;
  setText(watchName, name);
  showFace(watchFace, hero);
};

/** How long a beaten player sees their own end before they watch someone else. */
export const fallSeconds = 1.5;
const causes = new Map([...names, ["burn", "Burn"], ["lava", "Lava"]]);

/**
 * What a beaten player sees: their end while the picture stays with their body (`falling`), then the one
 * they watch.
 */
export const drawDefeat = (s: Game, me: number, canSkip: boolean, falling: boolean) => {
  const { h, target } = at(s.p, me);
  hud.classList.toggle("out", h <= 0);

  if (h <= 0 && fallen && falling) {
    const { killer, spell } = fallen;
    const known = killer >= 0 && killer !== me;
    showFall(
      known ? callsign(s.p, killer) : "",
      causes.get(spell) ?? "",
      known ? at(s.p, killer).kit : -1,
    );
  } else if (h <= 0 && s.phase === "fight" && target >= 0) {
    const watched = at(s.p, target);
    showWatching(callsign(s.p, target), canSkip, watched.kit);
    setText(watchHealth, String(Math.ceil(watched.h)));
    watchBar.style.width = `${watched.h}%`;
  } else {
    fall.hidden = true;
    watch.hidden = true;
  }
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

    if (armed) {
      return "";
    }

    return touch.matches ? "Drag left to move, right to aim" : "WASD to move · 1 2 3 4 for spells";
  }

  if (s.phase !== "fight" || a.h <= 0) {
    return "";
  }

  if (s.time < closingTime && s.time > closingTime - 2) {
    return warning ? "" : "The ring is closing";
  }

  if (s.time > roundTime - 0.6) {
    return "Fight!";
  }

  return warning || s.round !== 1 || armed || roster.hidden === false ? "" : openingHint(s, a);
};

const openingHint = (s: Game, a: Fighter) => {
  if (a.recovery > 0 || threat.hidden === false) {
    return "";
  }

  if (!learned.doubleJump && s.t - learned.jumpedAt < 2.5) {
    return touch.matches ? "Tap Jump again in midair" : "Press Space again in midair";
  }

  if (learned.cast || s.time < roundTime - 15) {
    return "";
  }

  return touch.matches
    ? "Tap a spell, then tap Attack to cast it"
    : "Press 1, then left click to cast it";
};

export const refreshTips = (s: Game, a: Fighter, warning: boolean) => {
  title.toggleAttribute("hidden", s.phase !== "ready" || roster.hidden === false);

  if (title.hidden === false) {
    setText(subtitle, `First to three wins · ${Math.ceil(s.time)}`);
  }

  setText(notice, prompt(s, a, warning));
};
