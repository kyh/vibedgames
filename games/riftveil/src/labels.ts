import * as T from "three";
import { altitude, obstruction } from "./arena.ts";
import { at } from "./state.ts";
import type { CombatEvent, Fighter, Game } from "./state.ts";

const panels = document.querySelectorAll<HTMLElement>(
  "#spells, #vitals, #escape, #roster, #radar, #style, #notice, #intel, #threat",
);

const bounds: DOMRect[] = [];

/** Notes where the interface is, so that names step aside for it. Once a frame. */
export const measurePanels = () => {
  bounds.length = 0;

  for (const panel of panels) {
    if (panel.hidden === false) {
      bounds.push(panel.getBoundingClientRect());
    }
  }
};

const covered = (x: number, y: number) =>
  bounds.some(
    (rect) =>
      rect.width > 0 &&
      x > rect.left - 25 &&
      x < rect.right + 25 &&
      y > rect.top - 14 &&
      y < rect.bottom + 14,
  );

const conditions = ["burn", "chill", "shock"] as const;
const anchor = new T.Vector3();

/** The number, health and ailments over an opponent's head. */
export const nameplate = (hud: Element, seat: number, color: number, camera: T.Camera) => {
  const tag = document.createElement("div");
  tag.className = "enemy";
  tag.hidden = true;
  tag.style.color = `#${new T.Color(color).getHexString()}`;
  const badge = document.createElement("b");
  badge.textContent = String(seat + 1);
  const signs = document.createElement("span");
  signs.className = "signs";

  const marks = conditions.map((name) => {
    const mark = document.querySelector(`#${name} svg`)?.cloneNode(true);

    if (!(mark instanceof SVGElement)) {
      throw new TypeError("Missing condition icon");
    }

    mark.classList.add(name);
    signs.append(mark);

    return { name, mark };
  });

  tag.append(badge, signs);
  hud.append(tag);
  let health = 0;

  return {
    hide() {
      tag.toggleAttribute("hidden", true);
    },
    place(a: Fighter, viewer: Fighter, coverHp: readonly number[]) {
      const p = anchor.set(a.x, 2.19 + altitude(a), a.z).project(camera);
      const x = ((1 + p.x) * innerWidth) / 2;
      const y = ((1 - p.y) * innerHeight) / 2;

      const hidden =
        a.h <= 0 ||
        a.aura === "shroud" ||
        p.z > 1 ||
        p.z < 0 ||
        Math.abs(p.x) > 1 ||
        p.y > 0.73 ||
        p.y < -1 ||
        covered(x, y) ||
        obstruction(viewer, a, coverHp) >= 0 ||
        obstruction(camera.position, a, coverHp, 0.15) >= 0;

      if (tag.toggleAttribute("hidden", hidden)) {
        return;
      }

      tag.style.translate = `${x}px ${y}px`;

      for (const { name, mark } of marks) {
        mark.toggleAttribute("hidden", a[name] <= 0);
      }

      if (health !== a.h) {
        tag.style.setProperty("--hp", `${a.h}%`);
        tag.classList.toggle("low", a.h <= 25);
        health = a.h;
      }
    },
  };
};

interface Figure {
  node: HTMLElement;
  seat: number;
  kind: "dealt" | "healed" | "taken";
  amount: number;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  drift: number;
}

const followed = new T.Vector3();

/** The numbers that fly off a fighter: what you deal, take and heal. Blows in quick succession add up. */
export const figures = (hud: Element, camera: T.Camera) => {
  const live: Figure[] = [];
  const spare: HTMLElement[] = [];

  const retire = (index: number) => {
    const [gone] = live.splice(index, 1);

    if (gone) {
      gone.node.hidden = true;
      spare.push(gone.node);
    }
  };

  const write = (one: Figure) => {
    const amount = Math.max(1, Math.round(one.amount));
    one.node.textContent = { dealt: "", healed: "+", taken: "−" }[one.kind] + String(amount);
    one.node.className = `figure ${one.kind}`;
    one.node.classList.toggle("great", one.kind === "dealt" && one.amount >= 20);
  };

  return {
    show({ x, z, i, damage = 0, owner, k }: CombatEvent, me: number, lift: number) {
      const healed = k === "heal";

      if (damage <= 0 || (i !== me && (healed || owner !== me))) {
        return;
      }

      const lost = i === me ? "taken" : "dealt";
      const kind = healed ? "healed" : lost;
      const recent = live.find((one) => one.seat === i && one.kind === kind && one.age < 0.34);

      if (recent) {
        recent.amount += damage;
        recent.age = Math.min(recent.age, 0.05);
        write(recent);

        return;
      }

      const node = spare.pop() ?? document.createElement("b");
      node.hidden = false;
      hud.append(node);

      const one: Figure = {
        node,
        seat: i,
        kind,
        amount: damage,
        age: 0,
        life: kind === "dealt" ? 0.85 : 0.7,
        x,
        y: 1.75 + lift,
        z,
        drift: (Math.random() - 0.5) * 70,
      };

      live.push(one);
      write(one);
    },
    update(s: Game, me: number, dt: number) {
      for (let j = live.length - 1; j >= 0; j -= 1) {
        const one = at(live, j);
        one.age += dt;
        const u = one.age / one.life;

        if (u >= 1) {
          retire(j);
          continue;
        }

        const own = one.seat === me;
        const a = own ? at(s.p, me) : one;
        const p = followed.set(a.x, own ? 1.5 : one.y, a.z).project(camera);
        const side = own ? -74 : one.drift * u;
        const px = ((1 + p.x) * innerWidth) / 2 + side;
        const py = ((1 - p.y) * innerHeight) / 2 - 64 * (1 - (1 - u) ** 2.4);
        const pop = 1 + 0.55 * Math.max(0, 1 - one.age * 9);
        one.node.style.transform = `translate(${px}px, ${py}px) translate(-50%, -50%) scale(${pop})`;
        one.node.style.opacity = String(p.z > 1 ? 0 : Math.min(1, (1 - u) * 3));
      }
    },
    clear() {
      while (live.length > 0) {
        retire(0);
      }
    },
  };
};
