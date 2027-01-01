import { bestBlitz, dailyBlitz, recordBlitz } from "./blitz.ts";
import { primary, stageList } from "./menus.ts";
import { createMatch } from "./sim.ts";
import { heroes } from "./types.ts";
import type { Match } from "./types.ts";

const key = "skybreak:blitz";

export const blitzMatch = (date = new Date()) => {
  const { day, fighter, rival, stage } = dailyBlitz(heroes, stageList, date);
  const match = createMatch(fighter, rival, stage);
  match.remaining = 90 * 60;

  for (const f of match.fighters) {
    f.stocks = 1;
    f.damage = 80;
  }

  return { day, match };
};

export const blitzResult = (day: string, match: Match) => {
  const seconds = match.tick / 60;
  const won = match.winner === 0;
  const last = bestBlitz(key, day);
  const best = won ? recordBlitz(key, day, seconds) : last;
  const improved = won && (last === null || seconds < last);
  const outcome = won ? "Victory" : "Defeat";
  const title = match.winner === "draw" ? "Draw" : outcome;
  const record = improved ? "New best" : "Best";

  const line =
    best === null ? "Take out the CPU to set a time." : `${record} · ${best.toFixed(2)}s`;

  const elapsed = won && !improved ? `${seconds.toFixed(2)}s · ` : "";

  return `<h3>Daily Blitz · ${day} UTC</h3><h2>${title}</h2>
    <p>${elapsed}<strong>${line}</strong></p>
    ${primary("restart", "Retry Blitz")}
    <button type="button" class="secondary" data-action="home">Main menu</button>`;
};
