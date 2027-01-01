import { readStoredScore, writeStored } from "@repo/embed";
import { stageList, sceneNames, primary } from "./menus.ts";
import { heroes } from "./types.ts";
import type { Hero, Level, Stage } from "./types.ts";

const key = "skybreak:arcade-best";
const rounds: Level[] = ["easy", "normal", "hard"];

export class Circuit {
  private readonly opponents: Hero[];
  private readonly arenas: Stage[];
  private index = 0;
  private points = 0;
  private counted = false;
  private bonus = 0;

  constructor(hero: Hero, stage: Stage) {
    this.opponents = heroes.filter((h) => h !== hero);
    this.arenas = [stage, ...stageList.filter((s) => s !== stage)];
  }

  get opponent() {
    return this.opponents[this.index] ?? "bao";
  }
  get stage() {
    return this.arenas[this.index] ?? "summit";
  }
  get level() {
    return rounds[this.index] ?? "hard";
  }
  get round() {
    return this.index + 1;
  }
  get champion() {
    return this.round === this.opponents.length;
  }
  next() {
    if (!this.champion) {
      this.index += 1;
      this.counted = false;
    }
  }
  result(won: boolean, lives: number, ticks: number) {
    if (won && !this.counted) {
      this.counted = true;
      this.bonus = 1000 + 250 * lives + Math.ceil(ticks / 60) * 5;
      this.points += this.bonus;
      writeStored(key, String(Math.max(this.points, readStoredScore(key))));
    }

    const next = this.opponents[this.index + 1];
    const nextStage = this.arenas[this.index + 1];
    const finish = won && this.champion;
    const outcome = won ? "Round won" : "Try again";
    const title = finish ? "Sky champion" : outcome;
    const play = won ? primary("advance", "Next round") : primary("restart", "Retry fight");
    const nextAction = finish ? primary("arcade", "New run") : play;

    return `<h3>Arcade run · ${this.round}/3</h3><h2>${title}</h2>
   <p>${this.points.toLocaleString()} points ${won ? `<strong>+${this.bonus}</strong>` : ""} · Best ${readStoredScore(key).toLocaleString()}</p>
   ${won && next && nextStage ? `<h3>Next · ${next} at ${sceneNames[nextStage]}</h3>` : ""}
   ${nextAction}<button type="button" class="secondary" data-action="home">Main menu</button>`;
  }
}
