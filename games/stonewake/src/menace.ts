import { strikesIn } from "./abilities.ts";
import { heroFor, isSpellSlot, spellsFor } from "./heroes.ts";
import { face } from "./portrait.ts";
import { at } from "./state.ts";
import type { Fighter, Game, Point, Shot } from "./state.ts";

const margin = 1.2;
const halfFov = Math.PI / 6;
const behind = 5.5;

/** Whether the spell that `b` is winding up would strike someone standing at `a`. */
export const aimedAt = (b: Fighter, a: Point) => {
  if (b.h <= 0 || !isSpellSlot(b.castSlot)) {
    return false;
  }

  const { area, radius, range, arc } = at(spellsFor(b.kit), b.castSlot);

  if (area === "point") {
    return Math.hypot(a.x - b.castX, a.z - b.castZ) < radius + margin;
  }

  const dx = a.x - b.x;
  const dz = a.z - b.z;
  const distance = Math.hypot(dx, dz);

  if (area === "self") {
    return radius > 0 && distance < radius + margin;
  }

  const wayX = b.castX - b.x;
  const wayZ = b.castZ - b.z;
  const reach = Math.hypot(wayX, wayZ) || 1;
  const along = (dx * wayX + dz * wayZ) / reach;
  const across = Math.abs(dx * wayZ - dz * wayX) / reach;

  return area === "lane"
    ? along > 0 && along < range + margin && across < radius + margin
    : distance < range + margin && Math.atan2(across, along) < arc + 0.15;
};

const incoming = (shot: Shot, a: Point) => {
  const speed = Math.hypot(shot.vx, shot.vz) || 1;
  const dx = a.x - shot.x;
  const dz = a.z - shot.z;
  const along = (dx * shot.vx + dz * shot.vz) / speed;

  return along > 0 && along < 14 && Math.abs(dx * shot.vz - dz * shot.vx) / speed < margin;
};

const spellLevel = 2;

const levelFrom = (s: Game, me: number, seat: number) => {
  const a = at(s.p, me);

  if (
    aimedAt(at(s.p, seat), a) ||
    s.zones.some((zone) => zone.i === seat && strikesIn(zone, a) !== undefined)
  ) {
    return spellLevel;
  }

  return Number(s.shots.some((shot) => shot.i === seat && incoming(shot, a)));
};

const inView = (dx: number, dz: number, yaw: number) => {
  const ahead = dx * Math.sin(yaw) - dz * Math.cos(yaw) + behind;
  const aside = dx * Math.cos(yaw) + dz * Math.sin(yaw);

  return Math.abs(aside) < ahead * Math.tan(halfFov) * (innerWidth / innerHeight) * 0.94;
};

const pointer = `<svg viewBox="-30 -30 60 60"><path d="M0 -29 L13 -13 Q0 -19 -13 -13Z"/></svg>`;

/** Arrows round the middle of the screen, to whoever outside the view is about to strike the player. */
export const createMenaces = (layer: HTMLElement) => {
  const nodes = Array.from({ length: 8 }, () => {
    const node = document.createElement("div");
    node.className = "menace";
    node.hidden = true;
    layer.append(node);

    return { node, hero: -1 };
  });

  return (s: Game, me: number, yaw: number) => {
    const player = at(s.p, me);

    for (const [seat, mark] of nodes.entries()) {
      const foe = at(s.p, seat);
      const dx = foe.x - player.x;
      const dz = foe.z - player.z;
      const live = s.phase === "fight" && player.h > 0 && seat !== me;
      const level = live && !inView(dx, dz, yaw) ? levelFrom(s, me, seat) : 0;
      const { node } = mark;

      if (node.toggleAttribute("hidden", level === 0)) {
        continue;
      }

      if (mark.hero !== foe.kit) {
        mark.hero = foe.kit;
        node.innerHTML = `${pointer}${face(foe.kit)}`;
        node.style.setProperty("--hero", heroFor(foe.kit).color);
      }

      const turn = Math.atan2(dx, -dz) - yaw;
      node.classList.toggle("bolt", level < spellLevel);
      node.style.setProperty("--turn", `${turn}rad`);
      node.style.translate = `calc(${Math.sin(turn)} * min(48vh, 41vw)) calc(${-Math.cos(turn)} * min(31vh, 42vw))`;
    }
  };
};
