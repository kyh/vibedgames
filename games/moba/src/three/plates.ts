import { HERO_BY_ID } from "../data/heroes.ts";
import { BOSS_NAME, GUARDIAN_NAME } from "../data/siege.ts";
import { layoutHeroPlates } from "../render/combat-plates.ts";
import type { HeroPlate } from "../render/combat-plates.ts";
import type { Vec2 } from "../sim/math.ts";
import type { FxEvent, Team, Unit, World } from "../sim/types.ts";

type Projection = (x: number, y: number, height: number) => Vec2;

type Label = Vec2 & {
  text: string;
  size: number;
  color: string;
  age: number;
  life: number;
  height: number;
  group?: string;
  amount?: number;
  faint?: boolean;
};

const gold = "#ffe194";
const ink = "#081427";
const negative = "#ff998a";
const health = "#66f8a4";
const frost = "#61d6ff";
const font = "Arial, sans-serif";

const caption = (
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  size: number,
) => {
  ctx.font = `bold ${size}px ${font}`;
  ctx.lineWidth = Math.max(3, size / 4);
  ctx.strokeStyle = ink;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
};

const hitSize = (crit: boolean, faint: boolean) => {
  if (crit) {
    return faint ? 17 : 24;
  }

  return faint ? 11 : 17;
};

const CHIP_WAIT = 0.22;

const conditions = [
  ["stun", "Stunned"],
  ["taunt", "Taunted"],
  ["root", "Rooted"],
  ["silence", "Silenced"],
  ["untargetable", "Untargetable"],
  ["unstoppable", "Unstoppable"],
] as const;

const nameOf = (u: Unit) => {
  if (u.hero) {
    return HERO_BY_ID[u.hero.defId]?.name.replace("Old Bramblecask", "Bramblecask") ?? u.hero.defId;
  }

  if (u.boss) {
    return u.structure ? GUARDIAN_NAME : BOSS_NAME;
  }

  return "";
};

const anchorHeight = (u: Unit) => {
  if (u.boss) {
    return 176;
  }

  if (u.structure) {
    return 218;
  }

  if (u.hero) {
    return 109;
  }

  if (u.creep?.crystal) {
    return u.creep.crystal === "storm" ? 145 : 118;
  }

  return u.radius > 22 ? 94 : 70;
};

const bar = (
  ctx: CanvasRenderingContext2D,
  unit: Unit,
  x: number,
  y: number,
  w: number,
  team: Team,
  local: boolean,
  target: boolean,
  chip: number,
) => {
  const prominent = unit.hero !== undefined || unit.boss !== undefined || target;
  const h = prominent ? 7 : 4;
  const left = Math.round(x - w / 2);
  const top = y - h;
  const rim = local || target || unit.boss !== undefined;

  if (rim) {
    const border = target ? "#fff" : "#c29055";
    ctx.fillStyle = local ? gold : border;
    ctx.fillRect(left - 2, top - 2, w + 4, h + 4);
  }

  ctx.fillStyle = ink;
  ctx.fillRect(left - 1, top - 1, w + 2, h + 2);
  const fraction = Math.min(1, Math.max(0, unit.hp / unit.maxHp));
  const fill = Math.ceil(w * fraction);
  const locked = unit.structure && !unit.structure.attackable;
  let tint = unit.team === team ? frost : "#fa5953";

  if (unit.neutral === true) {
    tint = "#ffb54e";
  }

  if (local) {
    tint = health;
  }

  if (locked === true) {
    tint = "#96a9bf";
  }

  ctx.fillStyle = "#fff3cf";
  ctx.fillRect(left, top, Math.min(w, Math.ceil(w * chip)), h);
  ctx.fillStyle = tint;
  ctx.fillRect(left, top, fill, h);
  ctx.fillStyle = "#ffffff75";
  ctx.fillRect(left, top, fill, 1);
  ctx.fillStyle = "#04153360";
  ctx.fillRect(left, y - 2, fill, 2);

  if (!prominent) {
    return;
  }

  for (let i = 1; i < 5; i += 1) {
    ctx.fillRect(Math.round(left + (w * i) / 5), top, 1, h);
  }

  for (const status of unit.statuses) {
    if (status.kind === "shield") {
      ctx.fillStyle = "#fffde6";
      ctx.fillRect(left, top, Math.min(w, (w * status.amount) / unit.maxHp), 3);
    }
  }

  if (local) {
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.moveTo(x - 5, y + 2);
    ctx.lineTo(x, y + 7);
    ctx.lineTo(x + 5, y + 2);
    ctx.fill();
  }
};

export const createPlates = () => {
  const labels: Label[] = [];
  const chips = new Map<string, { share: number; wait: number }>();

  const dropChips = (world: World) => {
    for (const id of chips.keys()) {
      if (world.units.get(id)?.alive !== true) {
        chips.delete(id);
      }
    }
  };

  const chipOf = (u: Unit, dt: number) => {
    const share = Math.min(1, Math.max(0, u.hp / u.maxHp));
    const chip = chips.get(u.id);

    if (!chip || chip.share <= share) {
      chips.set(u.id, { share, wait: CHIP_WAIT });

      return share;
    }

    chip.wait -= dt;

    if (chip.wait <= 0) {
      chip.share = Math.max(share, chip.share - dt * 1.1);
    }

    return chip.share;
  };

  const event = (fx: FxEvent, playerId: string, team: Team) => {
    if (!("x" in fx)) {
      return;
    }

    const base = { age: 0, height: 85, life: 0.78, size: 15, x: fx.x, y: fx.y };

    switch (fx.t) {
      case "hit": {
        const amount = Math.round(fx.amount);

        if (!amount) {
          return;
        }

        let color = fx.dtype === "magic" ? "#b4eaff" : "#ffffff";

        if (fx.targetId === playerId) {
          color = negative;
        }

        if (fx.crit === true) {
          color = "#ffbb48";
        }

        const faint = fx.by !== undefined && fx.by !== playerId && fx.targetId !== playerId;

        const previous = labels.find(
          (l) => l.group === fx.targetId && l.color === color && l.faint === faint && l.age < 0.14,
        );

        if (previous) {
          previous.amount = (previous.amount ?? 0) + amount;
          previous.text = String(previous.amount);

          return;
        }

        labels.push({
          ...base,
          amount,
          color,
          group: fx.targetId,
          faint,
          size: hitSize(fx.crit === true, faint),
          text: String(amount),
        });
        break;
      }

      case "heal": {
        if (fx.amount >= 1) {
          labels.push({ ...base, color: health, text: `+${Math.round(fx.amount)}` });
        }

        break;
      }

      case "gold": {
        if (fx.heroId === playerId) {
          labels.push({ ...base, color: gold, height: 118, text: `+${fx.amount}g` });
        }

        break;
      }

      case "teamGold": {
        labels.push({
          ...base,
          color: fx.team === team ? gold : negative,
          height: 155,
          life: 1.18,
          size: 18,
          text: `+${fx.amount}g ${fx.team === team ? "each" : "enemy"}`,
        });
        break;
      }

      case "empower": {
        labels.push({ ...base, color: gold, height: 158, life: 1.05, text: "Empowered" });
        break;
      }

      default: {
        return;
      }
    }

    if (labels.length > 64) {
      labels.shift();
    }
  };

  const draw = (
    ctx: CanvasRenderingContext2D,
    world: World,
    playerId: string,
    team: Team,
    targetId: string,
    project: Projection,
    zoom: number,
    dtSeconds: number,
    poseOf: ((id: string) => Vec2 | undefined) | null,
  ) => {
    ctx.save();
    ctx.lineJoin = "round";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const scale = Math.min(1.16, Math.max(0.88, zoom));
    const plates: HeroPlate[] = [];

    const visible = (x: number, y: number) =>
      x > -90 && x < ctx.canvas.width + 90 && y > -18 && y < ctx.canvas.height + 65;

    const showBar = (u: Unit) =>
      u.hp < u.maxHp ||
      u.creep?.crystal !== undefined ||
      (u.structure !== undefined && u.team !== team);

    const collect = () => {
      dropChips(world);

      for (const u of world.units.values()) {
        if (!u.alive) {
          continue;
        }

        const local = u.id === playerId;
        const target = u.id === targetId;
        const p = poseOf?.(u.id) ?? u;
        const anchor = project(p.x, p.y, anchorHeight(u));

        if (!visible(anchor.x, anchor.y)) {
          continue;
        }

        const x = Math.round(anchor.x);
        const y = Math.round(anchor.y) - 5;

        if (u.hero || u.boss) {
          const heroWidth = local ? 88 : 75;
          const priority = target ? "target" : "hero";

          const width = Math.round(
            Math.max(u.boss ? 115 : heroWidth, nameOf(u).length * 7.25) * scale,
          );

          plates.push({
            height: 25,
            id: u.id,
            priority: local ? "player" : priority,
            width,
            x,
            y: y - 25,
          });
        } else if (target || showBar(u)) {
          const creepWidth = u.creep?.crystal ? 48 : 36;
          const width = u.structure ? 76 : creepWidth;
          plates.push({
            height: 11,
            id: u.id,
            priority: target ? "target" : "hero",
            width: Math.round(width * scale),
            x,
            y: y - 11,
          });
        }
      }
    };

    collect();
    const placed = layoutHeroPlates(plates);

    const drawNames = () => {
      for (const p of placed) {
        if (!p.lift) {
          continue;
        }

        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#152139ac";
        ctx.beginPath();
        ctx.moveTo(p.x, p.y + p.height);
        ctx.lineTo(p.x, p.y + p.height + p.lift);
        ctx.stroke();
      }

      for (const p of placed) {
        const u = world.units.get(p.id);

        if (!u) {
          continue;
        }

        if (!u.hero && !u.boss) {
          bar(
            ctx,
            u,
            p.x,
            p.y + p.height,
            p.width,
            team,
            false,
            p.id === targetId,
            chipOf(u, dtSeconds),
          );
          continue;
        }

        const local = p.id === playerId;

        const status = conditions.find(([kind]) =>
          u.statuses.some((s) => s.kind === kind && s.until > world.now),
        );

        const allyColor = u.team === team ? "#ccf3ff" : "#ffbeb2";
        const color = local || u.neutral === true ? gold : allyColor;
        caption(
          ctx,
          status?.[1] ?? nameOf(u),
          p.x,
          p.y + 7,
          status ? "#ffe96a" : color,
          Math.round(12 * scale),
        );
        bar(
          ctx,
          u,
          p.x,
          p.y + p.height,
          p.width,
          team,
          local,
          p.id === targetId,
          chipOf(u, dtSeconds),
        );
      }
    };

    drawNames();

    const used = placed.map((p) => ({
      height: p.height,
      width: p.width,
      x: p.x,
      y: p.y + p.height / 2,
    }));

    for (let i = labels.length - 1; i >= 0; i -= 1) {
      const l = labels[i];

      if (!l) {
        continue;
      }

      l.age += dtSeconds;
      const t = l.age / l.life;

      if (t >= 1) {
        labels.splice(i, 1);
        continue;
      }

      const victim = l.group === undefined ? undefined : world.units.get(l.group);

      if (victim) {
        l.height = anchorHeight(victim) + 20;
      }

      const at = project(l.x, l.y, l.height);

      if (!visible(at.x, at.y)) {
        continue;
      }

      const size = Math.round(l.size * scale * (1 + 0.25 * Math.max(0, 1 - t * 5)));
      const width = l.text.length * size * 0.61;
      const x = Math.round(at.x);
      let y = Math.round(at.y - 16 - Math.sqrt(t) * 52);
      used.sort((a, b) => b.y - a.y);

      for (const other of used) {
        if (
          Math.abs(other.x - x) < (other.width + width) / 2 &&
          Math.abs(other.y - y) < (other.height + size) / 2 + 2
        ) {
          y = other.y - (other.height + size) / 2 - 2;
        }
      }

      used.push({ height: size, width, x, y });
      ctx.globalAlpha = Math.min(l.faint === true ? 0.6 : 1, (1 - t) * 3);
      caption(ctx, l.text, x, y, l.color, size);
    }

    ctx.restore();
  };

  return { count: () => labels.length, draw, event };
};
