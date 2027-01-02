import { benefitFor } from "./abilities.ts";
import { callsign } from "./callsign.ts";
import type { Spell } from "./heroes.ts";
import { icon } from "./icons.ts";
import { controlsList } from "./keys.ts";
import { face, painting } from "./portrait.ts";
import { at } from "./state.ts";
import type { Game } from "./state.ts";

const hex = (color: number) => `#${color.toString(16).padStart(6, "0")}`;

const sign = (name: string) => document.querySelector(`#${name} svg`)?.outerHTML ?? "";

/** The page behind "How to play". */
export const helpText = () =>
  `<p>Be the last one standing. Three rounds win the match. The lower your health, the further a blow throws you, and beyond the edge is lava. Pillars stop bolts. Crystals shatter.</p>${controlsList()}<ul class="ailments"><li class="burn">${sign("burn")}<b>Burn</b> costs 2 health a second</li><li class="chill">${sign("chill")}<b>Chill</b> slows you by 30%</li><li class="shock">${sign("shock")}<b>Shock</b> halves how fast attacks recharge</li></ul>`;

/** The round marks a fighter has won, out of three. */
export const pips = (won: number) => "◆".repeat(won) + "◇".repeat(Math.max(0, 3 - won));

/** Everyone in order of rounds won, under a painting of the winner. */
export const finalStandings = (
  { p, score, win = 0 }: Game,
  me: number,
  colors: readonly string[],
) => {
  const order = [...p.keys()].toSorted((a, b) => at(score, b) - at(score, a));

  const rows = order.map((seat) => {
    const own = seat === me;

    return `<li${own ? ' class="own"' : ""} style="--seat:${at(colors, seat)}">${face(at(p, seat).kit)}<b>${callsign(p, seat)}</b><span>${own ? "You" : ""}</span><small>${pips(at(score, seat))}</small></li>`;
  });

  return `<div class="final"><div class="winner"><div style="${painting(at(p, win).kit)}"></div></div><ol>${rows.join("")}</ol></div>`;
};

interface Upgrade {
  spell: Spell;
  rank: number;
}

/** What is inside one of the five upgrade cards. It is picked by the key that uses the spell in a fight. */
export const upgradeCard = ({ spell, rank }: Upgrade, i: number) =>
  `<i style="--wash:${hex(spell.color)}">${icon(spell.kind)}</i><kbd class="cap"><span>${i === 0 ? "F" : i}</span></kbd><b>${spell.name}</b><span>${benefitFor(spell.kind, rank)}</span><small>Rank ${rank} → ${rank + 1}</small>`;
