import * as T from "three";
import { altitude, obstruction } from "./arena.ts";
import { nameOf } from "./callsign.ts";
import { at } from "./state.ts";
import type { CombatEvent, Fighter, Game } from "./state.ts";

const panels = document.querySelectorAll<HTMLElement>(
  "#spells, #vitals, #watch, #roster, #radar, #intel, #clock, #style, #pause, #news > *, .menace",
);

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const taken: Box[] = [];
const fixed: Box[] = [];

const clash = (boxes: readonly Box[], box: Box) =>
  boxes.find(
    ({ left, right, top, bottom }) =>
      box.left < right && box.right > left && box.top < bottom && box.bottom > top,
  );

/** Notes where the interface is, so that names and numbers step aside for it. Once a frame. */
export const measurePanels = () => {
  taken.length = 0;
  fixed.length = 0;

  for (const panel of panels) {
    const box = panel.getBoundingClientRect();

    if (box.width > 0) {
      fixed.push(box);
    }
  }
};

const settle = ({ left, right, top, bottom }: Box) => {
  const height = bottom - top;
  let foot = bottom;

  for (let tries = 0; tries < 4; tries += 1) {
    const free = { left, right, top: foot - height, bottom: foot };

    if (clash(fixed, free)) {
      return null;
    }

    const other = clash(taken, free);

    if (!other) {
      taken.push(free);

      return free;
    }

    foot = other.top - 2;
  }

  return null;
};

const conditions = ["burn", "chill", "shock"] as const;
const anchor = new T.Vector3();

const widths: number[] = [];

let resized = 0;

addEventListener("resize", () => {
  resized += 1;
});

/** The name, health and ailments over an opponent's head. The seat color is only the tick on the bar. */
export const nameplate = (hud: Element, seat: number, color: number, camera: T.Camera) => {
  const tag = document.createElement("div");
  tag.className = "enemy";
  tag.hidden = true;
  tag.style.setProperty("--seat", `#${new T.Color(color).getHexString()}`);
  const badge = document.createElement("b");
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
  let lift = 0;
  let name = "";
  const measured = { name: "", ailing: -1, resized: -1, width: 0, height: 0 };

  const dress = (a: Fighter) => {
    const next = nameOf(seat);
    let ailing = 0;

    if (name !== next) {
      name = next;
      badge.textContent = next;
    }

    for (const { name: kind, mark } of marks) {
      const shown = a[kind] > 0;
      ailing += Number(shown);
      mark.toggleAttribute("hidden", !shown);
    }

    if (health !== a.h) {
      tag.style.setProperty("--hp", `${a.h}%`);
      tag.classList.toggle("low", a.h <= 25);
      health = a.h;
    }

    if (measured.name !== name || measured.ailing !== ailing || measured.resized !== resized) {
      Object.assign(measured, { name, ailing, resized });
      measured.width = tag.offsetWidth;
      measured.height = tag.offsetHeight;
    }
  };

  const hide = () => {
    tag.toggleAttribute("hidden", true);
    widths[seat] = 0;
    lift = 0;
  };

  return {
    hide,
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
        obstruction(viewer, a, coverHp) >= 0 ||
        obstruction(camera.position, a, coverHp, 0.15) >= 0;

      if (hidden) {
        hide();

        return;
      }

      tag.toggleAttribute("hidden", false);
      dress(a);
      const { width, height } = measured;
      const half = width / 2 + 2;
      const box = settle({ left: x - half, right: x + half, top: y - height, bottom: y });

      if (!box) {
        hide();

        return;
      }

      widths[seat] = width;
      const raised = y - box.bottom;
      lift = Math.max(raised, lift + (raised - lift) * 0.4);
      tag.style.translate = `${x}px ${y - lift}px`;
    },
  };
};

interface Figure {
  node: HTMLElement;
  seat: number;
  kind: "burn" | "dealt" | "healed" | "taken";
  amount: number;
  age: number;
  life: number;
  lift: number;
  x: number;
  z: number;
  text: string;
}

const lives = { burn: 1, dealt: 0.85, healed: 0.8, taken: 0.7 };
const settled = 0.16;
const head = 1.72;
const spot = new T.Vector3();

/**
 * The numbers beside a fighter's head: what you deal on its right, what burns or heals on its left.
 * Blows in quick succession add up, and so does a whole burn.
 */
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

  const write = (one: Figure, own: boolean) => {
    const loss = own ? "−" : "";
    one.text = (one.kind === "healed" ? "+" : loss) + String(Math.max(1, Math.round(one.amount)));
    one.node.textContent = one.text;
    one.node.className = `figure ${one.kind}`;
    one.node.classList.toggle("great", one.kind === "dealt" && one.amount >= 20);
  };

  const locate = (one: Figure, a: Fighter, own: boolean) => {
    const follows = own || one.kind === "burn" || one.kind === "healed";
    const base = follows ? a : one;
    spot.set(base.x, head + (follows ? altitude(a) : one.lift), base.z);
    spot.applyMatrix4(camera.matrixWorldInverse);
    const depth = -spot.z;

    if (depth < 0.1) {
      return null;
    }

    spot.applyMatrix4(camera.projectionMatrix);

    return {
      x: ((1 + spot.x) * innerWidth) / 2,
      y: ((1 - spot.y) * innerHeight) / 2,
      metre: ((innerHeight / 2) * camera.projectionMatrix.elements[5]) / depth,
    };
  };

  const beside = (one: Figure, x: number, y: number, metre: number) => {
    const halfText = one.text.length * (one.amount >= 20 && one.kind === "dealt" ? 12 : 8.5) + 4;
    const out = Math.max((widths[one.seat] ?? 0) / 2 + 4, metre * 0.42) + halfText;
    const first = one.kind === "dealt" ? 1 : -1;

    for (const side of [first, -first]) {
      const middle = x + out * side;

      const box = {
        left: middle - halfText,
        right: middle + halfText,
        top: y - 15,
        bottom: y + 15,
      };

      if (box.left < 0 || box.right > innerWidth) {
        continue;
      }

      const free = settle(box);

      if (free) {
        return { x: middle, y: free.bottom - 15 };
      }
    }

    return null;
  };

  return {
    show({ x, z, i, damage = 0, owner, k }: CombatEvent, me: number, lift: number) {
      const healed = k === "heal";

      if (damage <= 0 || (i !== me && (healed || owner !== me))) {
        return;
      }

      const struck = i === me ? "taken" : "dealt";
      const wound = k === "burn" ? "burn" : struck;
      const kind = healed ? "healed" : wound;
      const window = kind === "burn" ? lives.burn : 0.34;
      const recent = live.find((one) => one.seat === i && one.kind === kind && one.age < window);

      if (recent) {
        recent.amount += damage;
        recent.age = Math.min(recent.age, settled);
        write(recent, i === me);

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
        life: lives[kind],
        lift,
        x,
        z,
        text: "",
      };

      live.push(one);
      write(one, i === me);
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
        const rise = one.kind === "burn" ? 0 : 30 * (1 - (1 - u) ** 2.4);
        const spotted = locate(one, at(s.p, one.seat), own);
        const place = spotted && beside(one, spotted.x, spotted.y - rise, spotted.metre);

        one.node.toggleAttribute("hidden", !place);

        if (place) {
          const pop = 1 + 0.45 * Math.max(0, 1 - one.age / settled);
          one.node.style.transform = `translate(${place.x}px, ${place.y}px) translate(-50%, -50%) scale(${pop})`;
          one.node.style.opacity = String(Math.min(1, (1 - u) * 3));
        }
      }
    },
    clear() {
      while (live.length > 0) {
        retire(0);
      }
    },
  };
};
