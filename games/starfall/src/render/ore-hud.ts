import { ORE_IRON, ORE_SPECS, holdTotal } from "../shared/ore.ts";
import type { Hold } from "../shared/ore.ts";
import { hexCss } from "./tint.ts";

const POP_MS = 90;

/** What is aboard, by kind (index.html owns the node). */
export class OreHud {
  private readonly root = document.querySelector<HTMLElement>("#ore");

  private readonly cells = new Map<number, { el: HTMLElement; count: Text }>();

  private readonly poppedAt = new Map<number, number>();

  /** `goal`: iron the first upgrade takes, until something is bought. */
  update(hold: Hold, active: boolean, now: number, goal: number | null) {
    const { root } = this;

    if (!root) {
      return;
    }

    const hidden = !active || (goal === null && holdTotal(hold) === 0);

    if (root.hidden !== hidden) {
      root.hidden = hidden;
    }

    for (const [kind, spec] of ORE_SPECS) {
      const n = hold.get(kind) ?? 0;
      const cell = this.cells.get(kind) ?? this.makeCell(root, kind, spec.name, spec.tint);

      const toward = kind === ORE_IRON ? goal : null;
      const text = toward === null || n >= toward ? String(n) : `${n}/${toward} IRON TO UPGRADE`;

      if (cell.count.data !== text) {
        const bare = n === 0 && toward === null;
        cell.count.data = text;
        cell.el.hidden = bare;
        cell.el.style.display = bare ? "none" : "";
        cell.el.classList.toggle("pop", n > 0);
        this.poppedAt.set(kind, now);
      } else if (now - (this.poppedAt.get(kind) ?? 0) > POP_MS) {
        cell.el.classList.remove("pop");
      }
    }
  }

  private makeCell(root: HTMLElement, kind: number, name: string, tint: number) {
    const el = document.createElement("span");
    const dot = document.createElement("i");
    dot.style.background = hexCss(tint);
    const count = document.createTextNode("");
    el.title = name.toLowerCase();
    el.append(dot, count);
    root.append(el);
    const cell = { count, el };
    this.cells.set(kind, cell);

    return cell;
  }
}
