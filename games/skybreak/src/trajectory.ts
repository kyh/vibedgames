import { step } from "./sim.ts";
import { neutral } from "./types.ts";
import type { Match, Player } from "./types.ts";

export interface Point {
  x: number;
  y: number;
}

export const launchPath = (match: Match, target: Player) => {
  const prediction = structuredClone(match);
  const fighter = prediction.fighters[target];
  const points: Point[] = [];

  for (let i = 0; i < 90; i += 1) {
    if (fighter.action === "ko" || (i > 1 && fighter.grounded && !prediction.freeze)) {
      break;
    }

    if (!prediction.freeze) {
      points.push({ x: fighter.x, y: fighter.y - 46 });
    }

    step(prediction, neutral, neutral);
  }

  return points;
};

export const drawPath = (c: CanvasRenderingContext2D, points: Point[]) => {
  if (points.length < 2) {
    return;
  }

  c.save();
  c.lineCap = "round";
  c.beginPath();

  for (const p of points) {
    c.lineTo(p.x, p.y);
  }

  c.strokeStyle = "#0a1025bb";
  c.lineWidth = 6;
  c.stroke();
  c.strokeStyle = "#ffe276";
  c.setLineDash([6, 8]);
  c.lineWidth = 2.5;
  c.stroke();
  c.restore();
};
