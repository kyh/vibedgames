import { icon } from "./icons.ts";
import { keycap } from "./keys.ts";

const calm = matchMedia("(prefers-reduced-motion: reduce)");

const brief = 1.5;

interface Ability {
  kind: string;
  name: string;
  color: number;
}

const css = (color: number) => `#${color.toString(16).padStart(6, "0")}`;

const part = (node: HTMLElement, selector: string) => {
  const found = node.querySelector<HTMLElement>(selector);

  if (!found) {
    throw new Error(`Missing ${selector} in a slot`);
  }

  return found;
};

const write = (node: HTMLElement, value: string) => {
  if (node.textContent !== value) {
    node.textContent = value;
  }
};

/**
 * One button of the action bar. The hit area holds still while the tile in it moves. A recharge shorter
 * than `brief` seconds shows only the sweep: a number would flicker.
 */
export const createSlot = ({ kind, name, color }: Ability, index: number) => {
  const node = document.createElement("button");
  node.style.setProperty("--wash", css(color));
  node.setAttribute("aria-label", name);
  node.innerHTML = `<div class="tile"><i>${icon(kind)}</i><u></u><b></b></div>${keycap(index)}<em></em><small>Interrupted</small>`;
  const tile = part(node, ".tile");
  const count = part(node, "b");
  const note = part(node, "em");
  let cooling = false;
  let swept = -1;
  let motion: Animation | undefined;
  let mending = 0;

  const play = (frames: Keyframe[], duration: number) => {
    motion?.cancel();

    if (!calm.matches) {
      motion = tile.animate(frames, { duration, easing: "ease-out" });
    }
  };

  const shake = () => {
    play(
      [0, -5, 5, -3, 0].map((x) => ({ translate: `${x}px` })),
      190,
    );
  };

  return {
    node,
    mark(text: string) {
      write(note, text);
    },
    arm(on: boolean) {
      node.classList.toggle("armed", on);
    },
    cool(left: number, whole: number) {
      if (left > 0 !== cooling) {
        cooling = left > 0;
        node.classList.toggle("cooling", cooling);

        if (cooling) {
          play([{ scale: 0.86 }, { scale: 1 }], 160);
        } else if (whole >= brief) {
          play(
            [
              { scale: 1, filter: "brightness(1)" },
              { scale: 1.16, filter: "brightness(1.5)", offset: 0.3 },
              { scale: 1, filter: "brightness(1)" },
            ],
            320,
          );
        }
      }

      if (!cooling) {
        write(count, "");

        return;
      }

      const sweep = Math.min(100, Math.ceil((100 * left) / whole));

      if (sweep !== swept) {
        swept = sweep;
        node.style.setProperty("--left", `${sweep}%`);
      }

      const seconds = left > 3 ? String(Math.ceil(left)) : (Math.ceil(left * 10) / 10).toFixed(1);
      write(count, whole < brief ? "" : seconds);
    },
    refuse: shake,
    interrupt() {
      shake();
      node.classList.add("broken");
      clearTimeout(mending);
      mending = window.setTimeout(() => {
        node.classList.remove("broken");
      }, 1200);
    },
  };
};

export type Slot = ReturnType<typeof createSlot>;
