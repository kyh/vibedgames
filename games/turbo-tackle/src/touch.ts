import { attachDomGamepad } from "@vibedgames/gamepad/dom";
import type { Viewport } from "@vibedgames/gamepad/dom";

import type { Team } from "./sim.ts";

const facing = (team: Team, width: number, height: number) =>
  team === 1 && height >= width ? -1 : 1;

export const touchPad = (touch: HTMLElement, field: HTMLElement, team: Team, jump: () => void) => {
  const root = document.createElement("div");
  root.className = team === 0 ? "driver home" : "driver away";
  touch.append(root);
  let enabled = false;
  let duo = false;

  const position =
    (outer: boolean) =>
    ({ width, height, inset }: Viewport) => {
      const invert = facing(team, width, height) === -1;
      const split = duo && width > height;
      const x = outer ? 39 : 102;
      const y = outer ? 95 : 53;

      if (invert) {
        return { x: x + inset.left, y: y + inset.top };
      }

      const right = split && team === 0 ? width / 2 : width - inset.right;

      return { x: right - x, y: height - y - inset.bottom };
    };

  const pad = attachDomGamepad({
    buttons: [
      { id: "jump", position: position(true), radius: 29 },
      { id: "boost", position: position(false), radius: 31 },
    ],
    ignore: (target) => !enabled || !(target instanceof Node && field.contains(target)),
    onButtonDown: (id) => {
      if (id === "jump") {
        jump();
      }
    },
    render: { tint: team === 0 ? "#8be0ff" : "#ffc4a6" },
    root,
    sticks: [
      {
        id: "move",
        deadZone: 5,
        hint: ({ width, height, inset }) =>
          facing(team, width, height) === -1
            ? { x: width - inset.right - 70, y: inset.top + 70 }
            : {
                x: (team === 1 ? width / 2 : inset.left) + 70,
                y: height - (root.closest(".embedded") ? 98 : inset.bottom + 70),
              },
        knobRadius: 21,
        radius: 42,
        region: ({ x, y }, { width, height }) => {
          if (!duo) {
            return x < width * 0.55;
          }

          if (width <= height) {
            return team === 0 ? x < width / 2 && y > height / 2 : x > width / 2 && y < height / 2;
          }

          const left = (team * width) / 2;

          return x >= left && x < left + width / 4;
        },
      },
    ],
    visible: "coarse",
  });

  return {
    clear() {
      pad.pad.reset();
    },
    setMode(mode: "solo" | "duo" | null) {
      duo = mode === "duo";
      enabled = duo || (mode === "solo" && team === 0);
      root.hidden = !enabled;
    },
    update() {
      if (enabled) {
        pad.update();
      }
    },
    read() {
      const stick = pad.getStick();

      const scale =
        (facing(team, window.innerWidth, window.innerHeight) * stick.magnitude) /
        (stick.distance || 1);

      return {
        boost: pad.isButtonDown("boost"),
        jump: pad.isButtonDown("jump"),
        x: stick.dx * scale,
        y: stick.dy * scale,
      };
    },
  };
};
