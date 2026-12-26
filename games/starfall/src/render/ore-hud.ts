import { ORE_SPECS } from "../sys/rocks.ts";
import type { Rocks } from "../sys/rocks.ts";
import { hexCss } from "./tint.ts";

const POP_MS = 90;

/** The hold: how much of each ore this run has scooped (index.html owns the
 *  node). A kind joins the row the first time one is picked up. */
export class OreHud {
  private readonly root = document.querySelector<HTMLElement>("#ore");

  private readonly cells = new Map<number, { el: HTMLElement; count: Text }>();

  private readonly shown = new Map<number, number>();

  private readonly poppedAt = new Map<number, number>();

  update(rocks: Rocks, active: boolean, now: number) {
    const { root } = this;

    if (!root) {
      return;
    }

    const hidden = !active || rocks.scooped.size === 0;

    if (root.hidden !== hidden) {
      root.hidden = hidden;
    }

    for (const [kind, spec] of ORE_SPECS) {
      const n = rocks.scooped.get(kind) ?? 0;
      const cell = this.cells.get(kind) ?? this.makeCell(root, kind, spec.name, spec.tint);

      if (n !== (this.shown.get(kind) ?? -1)) {
        this.shown.set(kind, n);
        cell.count.data = String(n);
        cell.el.hidden = n === 0;
        cell.el.style.display = n === 0 ? "none" : "";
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
    const count = document.createTextNode("0");
    el.title = name.toLowerCase();
    el.append(dot, count);
    root.append(el);
    const cell = { count, el };
    this.cells.set(kind, cell);

    return cell;
  }
}
