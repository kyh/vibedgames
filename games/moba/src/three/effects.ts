import { createImpacts } from "./impacts.ts";
import type { SpellCastFx, SpellSheet } from "../render/fx-map.ts";
import {
  AdditiveBlending,
  NormalBlending,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Texture,
  TextureLoader,
} from "three";
import type { Scene } from "three";

import type { Team } from "../data/config.ts";
import { BASES } from "../data/map.ts";
import { SWING_HALF_ARC } from "../data/siege.ts";
import {
  abilityCastFx,
  effectColor,
  groundFxKind,
  hitColor,
  SPELL_SHEETS,
} from "../render/fx-map.ts";
import { presentationSettings, reducedMotion } from "../render/presentation-settings.ts";
import type { Vec2 } from "../sim/math.ts";
import type { FxEvent, Status, World } from "../sim/types.ts";
import { createBatch, createMasks } from "./effect-batch.ts";
import { groundHeight } from "./landscape.ts";

const strips: SpellSheet[] = [
  { key: "fx-explosion", frame: 192, frames: 9, fps: 15 },
  { key: "fx-explode1", frame: 192, frames: 8, fps: 16 },
  { key: "fx-explode2", frame: 192, frames: 10, fps: 17 },
  { key: "fx-splash", frame: 192, frames: 9, fps: 16 },
  ...SPELL_SHEETS,
];

const TAU = Math.PI * 2;

const GOLD = 0xff_cc_54;
const ICE = 0x5e_df_ff;
const WHITE = 0xff_f7_db;

type PoseOf = (id: string) => Vec2 | undefined;

type Cue = Exclude<FxEvent, { t: "notify" | "kill" | "gold" | "structureDown" }>;

const removeClip = (sprite: Sprite) => {
  sprite.removeFromParent();
  sprite.material.map?.dispose();
  sprite.material.dispose();
};

const deathRadius = { hero: 93, creep: 39, structure: 196 };
const deathColor = { hero: ICE, creep: GOLD, structure: GOLD };
const shotRadius = { fireball: 44, arrow: 16, dynamite: 27, bolt: 27, tower: 27 };
const shotColor = { fireball: 0xff_73_20, bolt: 0xd0_89_ff, dynamite: GOLD, arrow: GOLD };
const towerColor = { radiant: ICE, dire: 0xff_65_75 };

const towerBlasts = [
  [-73, 42, 90],
  [73, 42, 170],
] as const;

const keepBlasts = [
  [-150, 60, 0],
  [140, 50, 190],
  [-90, 90, 850],
] as const;

const isKeep = (x: number, y: number) =>
  Object.values(BASES).some(({ ancient }) => ancient.x === x && ancient.y === y);

const durations = {
  swing: 205,
  fizzle: 160,
  blink: 240,
  empower: 1050,
  explosion: 600,
  heal: 450,
  teamGold: 450,
  slam: 950,
  cast: 450,
};

const durationFor = (fx: Cue) => {
  if (fx.t === "hit") {
    return fx.crit === true ? 380 : 260;
  }

  if (fx.t === "death") {
    return fx.kind === "structure" ? 1100 : 650;
  }

  if (fx.t === "ability") {
    return fx.effect.endsWith(":R") ? 780 : 350;
  }

  return durations[fx.t];
};

const LIE_ON_GROUND = `#include <fog_vertex>
float sunk = -rotatedPosition.y * viewMatrix[1].y - clearance;
vec4 laid = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + max(0.0, sunk / viewMatrix[1].z), 1.0);
gl_Position.z = laid.z / laid.w * gl_Position.w;`;

const lieOnGround = (material: SpriteMaterial, clearance: number) => {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.clearance = { value: clearance };

    shader.vertexShader = `uniform float clearance;\n${shader.vertexShader.replace("#include <fog_vertex>", LIE_ON_GROUND)}`;
  };
};

export const createEffects = (
  scene: Scene,
  imageFor?: (sheet: string) => HTMLImageElement | undefined,
) => {
  const atlas = createMasks();
  const lights = createBatch(scene, atlas, true, 1536);
  const solids = createBatch(scene, atlas, false, 2048);

  const shine = lights.draw;
  const paint = solids.draw;
  const impacts = createImpacts(paint, shine);
  const loader = new TextureLoader();
  const sheets = new Map<string, Texture>();
  const clips: { sprite: Sprite; start: number; frames: number; fps: number }[] = [];
  const events: { fx: Cue; start: number; duration: number; aside: boolean }[] = [];
  let puffs: { at: Vec2; away: Vec2; size: number; born: number }[] = [];

  let centerX = 0;
  let centerY = 0;
  let time = 0;

  let quiet = false;

  const near = (x: number, y: number) =>
    Math.abs(x - centerX) < 1800 && Math.abs(y - centerY) < 1900;

  const playStrip = (spec: SpellCastFx, x: number, y: number, start: number, angle = 0) => {
    const sheet = strips.find((item) => item.key === spec.sheet);

    if (!sheet || clips.length >= 24 || !near(x, y)) {
      return;
    }

    let source = sheets.get(spec.sheet);

    if (!source) {
      const img = imageFor?.(spec.sheet);
      const path = spec.sheet.replace(/^fx-/u, "fx/").replace(/^sp-/u, "spell/sp-");
      source = img ? new Texture(img) : loader.load(`./assets/${path}.webp`);
      source.colorSpace = SRGBColorSpace;
      sheets.set(spec.sheet, source);
    }

    const map = source.clone();
    map.repeat.x = 1 / sheet.frames;

    const material = new SpriteMaterial({
      map,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      rotation: -angle,
      blending: spec.additive === true ? AdditiveBlending : NormalBlending,
    });

    const height = 43 - (spec.offsetY ?? 0) * spec.scale;
    lieOnGround(material, height - 6);

    const sprite = new Sprite(material);
    sprite.renderOrder = 11;
    const size = sheet.frame * spec.scale;
    sprite.scale.set(size, size, 1);
    sprite.center.x = 0.5 - (spec.offsetX ?? 0) / sheet.frame;
    sprite.position.set(x, groundHeight(x, y) + height, y + 12);
    scene.add(sprite);
    clips.push({ sprite, start, frames: sheet.frames, fps: sheet.fps });
  };

  const spell = (effect: string, x: number, y: number, start: number, angle = 0) => {
    const spec = abilityCastFx(effect);

    if (spec) {
      playStrip(spec, x, y, start, angle);
    }
  };

  const detonate = (fx: Cue, start: number) => {
    if (fx.t === "death" && fx.kind === "structure") {
      const keep = isKeep(fx.x, fx.y);
      const grow = keep ? 1.7 : 1;

      playStrip(
        { at: "target", sheet: "fx-explosion", scale: 2.25 * grow, offsetY: -25 },
        fx.x,
        fx.y,
        keep ? start + 950 : start,
      );

      if (!quiet) {
        for (const [i, [dx, dy, late]] of (keep ? keepBlasts : towerBlasts).entries()) {
          playStrip(
            {
              at: "target",
              sheet: i % 2 === 0 ? "fx-explode2" : "fx-explosion",
              scale: 1.55 * grow,
              offsetY: -14,
            },
            fx.x + dx,
            fx.y + dy,
            start + late,
          );
        }
      }
    }

    if (fx.t === "explosion") {
      if (fx.color === 0xff_5a_1a) {
        spell("emberhex:R", fx.x, fx.y, start);
      }

      const sheet = fx.color === 0xff_7a_2a ? "fx-explode2" : "fx-explosion";
      playStrip(
        { at: "target", sheet, scale: Math.min(2.3, Math.max(0.92, fx.radius / 70)) },
        fx.x,
        fx.y,
        start,
      );
    }

    if (fx.t === "ability" && fx.effect === "boomtinker:R") {
      playStrip({ at: "target", sheet: "fx-explode1", scale: 2.6 }, fx.x2, fx.y2, start);
    }

    if (fx.t === "ability" && fx.effect === "brewkeeper:Q") {
      playStrip({ at: "target", sheet: "fx-splash", scale: 1.2 }, fx.x2, fx.y2, start);
    }
  };

  const event = (fx: FxEvent, start: number, aside = false) => {
    if (fx.t === "kill" || fx.t === "notify" || fx.t === "gold" || fx.t === "structureDown") {
      return;
    }

    if (fx.t === "ability" && fx.effect === "emberhex:R") {
      return;
    }

    if (fx.t === "cast" && abilityCastFx(fx.effect)?.at === "caster") {
      spell(fx.effect, fx.x, fx.y, start);
    }

    if (fx.t === "ability") {
      const at = abilityCastFx(fx.effect)?.at;

      if (at === "target") {
        spell(fx.effect, fx.x2, fx.y2, start);
      }

      if (at === "aimed") {
        spell(fx.effect, fx.x, fx.y, start, Math.atan2((fx.y2 - fx.y) * 0.634, fx.x2 - fx.x));
      }
    }

    detonate(fx, start);

    const duration = durationFor(fx);

    if (events.length >= 160) {
      events.shift();
    }

    events.push({ aside, duration, fx, start });
  };

  const beam = (
    x: number,
    y: number,
    x2: number,
    y2: number,
    col: number,
    fade: number,
    width: number,
  ) => {
    const dx = x2 - x;
    const dy = y2 - y;

    const h = groundHeight(x, y) + 39;
    const dh = groundHeight(x2, y2) + 39 - h;

    const projectedY = dy * 0.634 - dh * 0.773;
    const len = Math.hypot(dx, projectedY);
    const a = Math.atan2(projectedY, dx);

    const mx = x + dx * 0.5;
    const my = y + dy * 0.5;
    const mh = h + dh * 0.5;

    shine("glow", mx, mh, my, len * 1.75, width * 4, col, 0.6 * fade, a);
    shine("spark", mx, mh, my, len * 1.1, width, col, fade, a);
    shine("spark", mx, mh, my, len, width * 0.34, WHITE, fade, a);
  };

  const burst = (
    x: number,
    y: number,
    h: number,
    p: number,
    col: number,
    range: number,
    count: number,
    dir = 0,
  ) => {
    for (let i = 0; i < (quiet ? 3 : count); i += 1) {
      const a = i * 2.4 + dir;
      const r = range * (0.52 + 0.45 * Math.sin(i * 9.3)) * (1 - (1 - p) ** 3);
      const size = (1 - p) * Math.min(32, range * 0.55);
      shine(
        "spark",
        x + r * Math.cos(a),
        h + range * 0.38 * p * (1 - p),
        y + r * Math.sin(a),
        size,
        5,
        i % 3 ? col : WHITE,
        1 - p * p,
        a,
      );
    }
  };

  const abilityCue = (fx: Extract<Cue, { t: "ability" }>, p: number, h: number) => {
    const fade = 1 - p;
    const x = fx.x2;
    const y = fx.y2;
    const expand = 1 - fade ** 3;
    const col = effectColor(fx.effect);

    if (fx.effect === "duskblade:R" && !quiet) {
      impacts.slash(x, h, y, p);

      return;
    }

    if (fx.effect === "boomtinker:R") {
      impacts.blast(x, h, y, fx.radius, p, false, quiet);
    }

    if (fx.effect === "stormcaller:W" && !quiet) {
      impacts.bolt(x, h, y, fade, 2);
    }

    if (fx.effect === "duskblade:W") {
      const a = Math.atan2(y - fx.y, x - fx.x);

      for (let i = -2; i <= 2; i += 1) {
        const angle = a + (i * Math.PI) / 16;
        beam(
          fx.x,
          fx.y,
          fx.x + Math.cos(angle) * fx.radius * expand,
          fx.y + Math.sin(angle) * fx.radius * expand,
          col,
          fade,
          10,
        );
      }

      return;
    }

    if (fx.effect === "stormcaller:Q" || fx.effect === "ironvow:Q") {
      beam(fx.x, fx.y, x, y, col, fade, fx.effect === "ironvow:Q" ? 36 : 15);
    }

    const size = 2.1 * fx.radius * expand;
    shine("ripple", x, h, y, size, size, col, fade, 0, true);
    burst(x, y, h + 35, p, col, Math.max(75, fx.radius), 18);

    if (fx.effect === "ironvow:R") {
      shine("seal", x, h, y, size, size, GOLD, fade, 0.15 * p, true);

      for (let i = 0; i < 12; i += 1) {
        const a = (i * TAU) / 12;
        const r = size * 0.44;
        shine("glow", x + r * Math.cos(a), h + 50, y + r * Math.sin(a), 48, 220, GOLD, 0.7 * fade);
      }
    }
  };

  const empowerCue = (fx: Extract<Cue, { t: "empower" | "heal" }>, p: number, h: number) => {
    const fade = 1 - p;
    const { x, y } = fx;
    const level = fx.t === "empower";
    const col = level ? GOLD : 0x54_ff_99;
    shine("glow", x, h + 60, y, 100, level ? 300 : 125, col, 0.65 * fade);

    for (let i = 0; i < (level ? 12 : 5); i += 1) {
      const a = i * 2.4;
      const size = 28 * Math.sin(p * Math.PI);
      shine(
        level ? "glint" : "cross",
        x + Math.cos(a) * 42,
        h + 10 + p * (level ? 175 : 90) * (1 + 0.3 * Math.cos(i)),
        y + Math.sin(a) * 42,
        size,
        level ? size * 1.4 : size,
        col,
      );
    }
  };

  const slamCue = (fx: Extract<Cue, { t: "slam" }>, p: number, h: number) => {
    const fade = Math.max(0, 1 - p * 2.1);
    const { x, y } = fx;
    const expand = 1 - fade ** 3;
    const arc = fx.zone === "circle" ? Math.PI : fx.arc;
    impacts.quake(x, h, y, fx.r, fx.ang, arc, p, quiet);

    if (fade === 0) {
      return;
    }

    const r = fx.r * expand;
    lights.sector(x, h, y, fx.ang - arc, fx.ang + arc, r * 0.82, r, 0xff_9b_39, fade);
    lights.sector(x, h, y, fx.ang - arc, fx.ang + arc, r * 0.97, r, WHITE, fade);

    for (let i = 0; i < 16; i += 1) {
      const a = fx.ang - arc + (arc * i) / 8;
      shine("glow", x + r * Math.cos(a), h + 25, y + r * Math.sin(a), 72, 120, GOLD, 0.64 * fade);
    }
  };

  const hitCue = (fx: Extract<Cue, { t: "hit" }>, p: number, h: number, aside: boolean) => {
    const { x, y } = fx;
    const fade = 1 - p;
    const col = hitColor(fx.attackerHero, fx.dtype === "magic");
    const baseRange = fx.attackerHero === undefined ? 37 : 66;
    const range = (fx.crit === true ? 100 : baseRange) * (aside ? 0.62 : 1);
    const dir = Math.atan2(fx.ny, fx.nx);
    const cx = x - fx.nx * 12;
    const cy = y - fx.ny * 12;
    const quick = fade ** 2.2;
    shine("glow", cx, h + 36, cy + 20, range * 1.3, range * 1.3, col, 0.55 * quick);
    shine(
      "glint",
      cx,
      h + 36,
      cy + 24,
      range * 1.4 * quick,
      range * 0.62 * quick,
      WHITE,
      quick,
      dir + 0.5,
    );
    burst(x, y, h + 37, p, col, range, 8, dir);
  };

  const explosionCue = (fx: Extract<Cue, { t: "death" | "explosion" }>, p: number, h: number) => {
    const { x, y } = fx;
    const fade = 1 - p;
    const expand = 1 - fade ** 3;
    const r = fx.t === "explosion" ? fx.radius : deathRadius[fx.kind];
    const col = fx.t === "explosion" ? fx.color : deathColor[fx.kind];

    if (fx.t === "explosion" || fx.kind === "structure") {
      impacts.blast(x, h, y, isKeep(x, y) ? r * 1.7 : r, p, fx.t === "death", quiet);
    }

    const d = r * 2.12 * expand;
    shine("ripple", x, h, y, d, d, col, fade, 0, true);
    shine("glow", x, h + 37, y, d, d, col, fade * fade);
    burst(x, y, h + 45, p, col, r * 1.3, 24);
  };

  const transient = (fx: Cue, p: number, aside: boolean) => {
    const x = "x2" in fx ? fx.x2 : fx.x;
    const y = "y2" in fx ? fx.y2 : fx.y;

    if (!near(x, y) && !near(fx.x, fx.y)) {
      return;
    }

    const h = groundHeight(x, y) + 5;
    const fade = 1 - p;
    const expand = 1 - fade ** 3;

    switch (fx.t) {
      case "teamGold": {
        burst(x, y, h + 52, p, GOLD, 115, 17);
        break;
      }

      case "swing": {
        const a = fx.ang - SWING_HALF_ARC;
        const b = a + 2 * SWING_HALF_ARC * expand;
        const col = hitColor(fx.hero, false);
        lights.sector(x, h + 31, y, a, b, fx.r * (0.74 + 0.22 * p), fx.r, col, 0.42 * fade);
        lights.sector(x, h + 32, y, a, b, fx.r * 0.956, fx.r, WHITE, fade);
        shine(
          "glint",
          x + fx.r * Math.cos(b),
          h + 33,
          y + fx.r * Math.sin(b),
          45,
          55,
          col,
          fade,
          b,
        );
        break;
      }

      case "slam": {
        slamCue(fx, p, h);
        break;
      }

      case "fizzle": {
        burst(x, y, h + 33, p, fx.kind === "fireball" ? GOLD : WHITE, 34, 5);
        break;
      }

      case "hit": {
        hitCue(fx, p, h, aside);
        break;
      }

      case "ability": {
        abilityCue(fx, p, h);
        break;
      }

      case "cast": {
        const d = 55 + 78 * expand;
        shine("seal", x, h, y, d, d, effectColor(fx.effect), fade, p * 0.4, true);
        break;
      }

      case "blink": {
        beam(fx.x, fx.y, x, y, ICE, fade * 0.7, 13);
        break;
      }

      case "death":
      case "explosion": {
        explosionCue(fx, p, h);
        break;
      }

      case "heal":
      case "empower": {
        empowerCue(fx, p, h);
        break;
      }

      default: {
        break;
      }
    }
  };

  const ground = (world: World, poseOf?: PoseOf) => {
    for (const g of world.groundEffects) {
      const { x, y } = (g.followOwner === true ? poseOf?.(g.ownerId) : undefined) ?? g;

      if (!near(x, y)) {
        continue;
      }

      const h = groundHeight(x, y) + 5;
      const kind = groundFxKind(g.effect, (g.allyHealPerTick ?? 0) > 0);
      const col = g.detonate ? 0xff_41_27 : effectColor(g.effect);
      const size = g.radius * 2.15;
      paint("pool", x, h, y, size, size, col, 0.49, 0, true);
      paint("ripple", x, h, y, size, size, g.team === "radiant" ? ICE : 0xff_45_45, 0.94, 0, true);
      shine("seal", x, h + 1, y, size, size, col, 0.8, quiet ? 0 : time * 0.42, true);

      if (g.detonate) {
        const d = size * Math.max(0, Math.min(1, (g.until - world.now) / 900));
        shine("ripple", x, h + 2, y, d, d, GOLD, 0.88, 0, true);
        continue;
      }

      for (let i = 0; i < (quiet ? 4 : 16); i += 1) {
        const a = i * 2.4;
        const r = Math.sqrt((((i * 7) % 16) + 0.5) / 16) * g.radius * 0.89;

        const sx = x + Math.cos(a) * r;
        const sy = y + Math.sin(a) * r;

        const phase = (time * (kind === "storm" ? 1.45 : 1) + i * 0.381) % 1;
        const alpha = Math.sin(Math.PI * phase);

        if (kind === "storm") {
          if (phase > 0.2) {
            continue;
          }

          if (!quiet) {
            impacts.bolt(sx, h, sy, 1 - phase * 5, a);
          }

          shine("glow", sx, h + 12, sy, 100, 65, col, 1 - phase * 5);
        } else if (kind === "fire") {
          shine("glow", sx, h + 24, sy, 72, 90, col, 0.7 * alpha);
          shine(
            "spark",
            sx,
            h + 44 * phase,
            sy,
            50,
            14,
            GOLD,
            alpha,
            -1.5 + 0.22 * Math.cos(a + time * 6),
          );
        } else {
          shine(kind === "heal" ? "cross" : "glint", sx, h + phase * 70, sy, 21, 21, col, alpha);
        }
      }
    }
  };

  const mines = (world: World) => {
    for (const mine of world.mines.values()) {
      const { x, y } = mine;

      if (!near(x, y)) {
        continue;
      }

      const h = groundHeight(x, y);
      paint("bomb", x, h + 14, y, 36, 36, 0xff_ff_ff);
      shine(
        "glow",
        x,
        h + 30,
        y,
        25,
        25,
        mine.armedAt <= world.now ? 0xff_44_33 : GOLD,
        0.8 + 0.2 * Math.cos(time * 9),
      );
    }
  };

  const projectiles = (world: World, poseOf?: PoseOf) => {
    for (const shot of world.projectiles.values()) {
      const { x, y } = poseOf?.(shot.id) ?? shot;

      if (!near(x, y)) {
        continue;
      }

      const { x: tx, y: ty } = (shot.targetId === null
        ? undefined
        : world.units.get(shot.targetId)) ?? {
        x: shot.tx,
        y: shot.ty,
      };

      const angle = shot.aimed
        ? Math.atan2(shot.aimed.dirY, shot.aimed.dirX)
        : Math.atan2(ty - y, tx - x);

      const tilt = Math.atan2(Math.sin(angle) * 0.634, Math.cos(angle));

      const h =
        groundHeight(x, y) +
        36 +
        (shot.kind === "tower" ? Math.min(115, Math.hypot(tx - x, ty - y) * 0.29) : 0);

      const col = shot.kind === "tower" ? towerColor[shot.team] : shotColor[shot.kind];
      const r = shotRadius[shot.kind];

      for (let i = 1; i <= 6; i += 1) {
        const d = i * shot.speed * 0.013;
        const size = r * (1.3 - i * 0.14);
        shine(
          "glow",
          x - d * Math.cos(angle),
          h,
          y - d * Math.sin(angle),
          size * 1.4,
          size,
          col,
          0.64 - i * 0.09,
          tilt,
        );
      }

      if (shot.kind === "dynamite") {
        paint("bomb", x, h, y, 34, 34, 0xff_ff_ff, 1, time * 10);
      } else if (shot.kind === "arrow") {
        paint("arrow", x, h, y, 50, 22, 0x4f_2c_23, 1, tilt);
        shine("arrow", x, h, y, 46, 15, WHITE, 1, tilt);
      } else {
        paint("glow", x, h, y, r * 1.5, r * 1.5, col, 1);
        shine("glow", x, h, y, r * 2.2, r * 2.2, col, 0.8);
        shine("spark", x, h, y, r, r * 0.56, WHITE, 1, tilt);
      }
    }
  };

  const drawStatus = (status: Status, x: number, y: number, h: number, top: number) => {
    const kind: string = status.kind;

    switch (kind) {
      case "stun": {
        for (let i = 0; i < 3; i += 1) {
          const a = (quiet ? 0 : time * 5) + (TAU * i) / 3;

          const sx = x + Math.cos(a) * 25;
          const sy = y + Math.sin(a) * 25;

          paint("glint", sx, top, sy, 27, 26, GOLD, 1, a);
          shine("glow", sx, top, sy, 26, 26, GOLD, 0.6);
        }

        break;
      }

      case "damageAmp": {
        paint("seal", x, top, y, 29, 29, 0xff_4b_37);
        paint("spark", x, top, y, 12, 12, 0xff_80_37);
        break;
      }

      case "taunt": {
        paint("spark", x, top, y, 22, 12, 0xff_32_10, 1, Math.PI / 2);
        paint("spark", x, top - 14, y, 8, 8, 0xff_32_10);
        shine("glow", x, top, y, 34, 34, 0xff_32_10, 0.4);
        break;
      }

      case "silence": {
        paint("ripple", x, top, y, 28, 28, 0xc8_a6_ff);
        paint("spark", x, top, y, 31, 8, 0xc8_a6_ff, 1, -Math.PI / 4);
        break;
      }

      case "damageReduction":
      case "shield": {
        shine("shell", x, h + 60, y + 21, 134, 134, status.kind === "shield" ? ICE : GOLD, 0.68);
        break;
      }

      case "might": {
        shine("seal", x, h + 5, y, 113, 113, GOLD, 0.89, quiet ? 0 : time * 0.66, true);
        break;
      }

      case "root":
      case "slow": {
        paint(
          "ripple",
          x,
          h + 5,
          y,
          78,
          78,
          status.kind === "root" ? 0xc8_79_38 : 0x7c_cf_ff,
          0.84,
          0,
          true,
        );
        break;
      }

      case "dot": {
        shine("glow", x, h + 29, y + 14, 59, 82, 0xff_5b_19, 0.55);
        break;
      }

      default: {
        break;
      }
    }
  };

  const statuses = (world: World, poseOf?: PoseOf) => {
    for (const u of world.units.values()) {
      if (!u.alive || (!u.statuses.length && !u.hero) || !near(u.x, u.y)) {
        continue;
      }

      const { x, y } = poseOf?.(u.id) ?? u;
      const h = groundHeight(x, y);

      if (u.hero && u.hero.dashUntil > world.now) {
        beam(x, y, x - u.hero.dashX * 96, y - u.hero.dashY * 96, WHITE, 0.65, 20);
      }

      for (const status of u.statuses) {
        if (status.until <= world.now) {
          continue;
        }

        const top = h + (u.hero ? 100 : 70);

        drawStatus(status, x, y, h, top);
      }
    }
  };

  const dust = (at: Vec2, away: Vec2, size: number) => {
    if (!quiet && puffs.length < 40 && near(at.x, at.y)) {
      puffs.push({ at: { x: at.x, y: at.y }, away, born: time, size });
    }
  };

  const drawDust = () => {
    puffs = puffs.filter((puff) => time - puff.born < 0.42);

    for (const { at, away, born, size } of puffs) {
      const p = (time - born) / 0.42;
      const spread = 1 - (1 - p) ** 3;

      for (const side of [-1, 0, 1]) {
        const reach = size * 26 * spread * (side === 0 ? 1.2 : 0.8);
        const x = at.x + away.x * (12 + reach) - away.y * side * 15 * size * spread;
        const y = at.y + away.y * (12 + reach) + away.x * side * 15 * size * spread;
        const wide = size * (13 + 20 * spread);
        const up = groundHeight(at.x, at.y) + 7 + 15 * size * p;
        paint("smoke", x, up, y + 4, wide, wide * 0.8, 0xe4_cf_a8, 0.8 * (1 - p) ** 1.3, side + p);
      }
    }
  };

  const warnings = (world: World, playerTeam: Team) => {
    for (const g of world.telegraphs) {
      if (!near(g.x, g.y)) {
        continue;
      }

      const k = Math.max(
        0,
        Math.min(1, (world.now - g.startAt) / Math.max(1, g.hitAt - g.startAt)),
      );

      const color = g.neutral || g.team !== playerTeam ? 0xff_37_2c : ICE;
      const arc = g.zone === "circle" ? Math.PI : g.arc;

      const a = g.ang - arc;
      const b = g.ang + arc;
      const h = groundHeight(g.x, g.y) + 7;

      solids.sector(g.x, h, g.y, a, b, 0, g.r, color, 0.21);
      solids.sector(g.x, h, g.y, a, b, 0, g.r * k, color, 0.39);
      solids.sector(g.x, h, g.y, a, b, g.r - 5, g.r, color, 1);
      lights.sector(g.x, h, g.y, a, b, Math.max(0, g.r * k - 3), g.r * k, WHITE, 0.78);

      if (g.zone === "cone") {
        for (const edge of [a, b]) {
          paint(
            "spark",
            g.x + g.r * 0.5 * Math.cos(edge),
            h,
            g.y + g.r * 0.5 * Math.sin(edge),
            g.r * 1.05,
            9,
            color,
            1,
            edge,
            true,
          );
        }
      }
    }
  };

  const update = (
    world: World,
    timeSeconds: number,
    x: number,
    y: number,
    poseOf?: PoseOf,
    playerTeam: Team = "radiant",
  ) => {
    centerX = x;
    centerY = y;
    time = timeSeconds;
    quiet = presentationSettings().effects === "focused" || reducedMotion();

    warnings(world, playerTeam);
    ground(world, poseOf);
    mines(world);
    projectiles(world, poseOf);
    statuses(world, poseOf);
    drawDust();

    for (let i = events.length - 1; i >= 0; i -= 1) {
      const cue = events[i];

      if (!cue) {
        continue;
      }

      const p = (timeSeconds * 1000 - cue.start) / cue.duration;

      if (p >= 1 || p < 0) {
        events.splice(i, 1);
      } else {
        transient(cue.fx, p, cue.aside);
      }
    }

    for (let i = clips.length - 1; i >= 0; i -= 1) {
      const clip = clips[i];

      if (!clip) {
        continue;
      }

      const frame = Math.floor(((timeSeconds * 1000 - clip.start) * clip.fps) / 1000);
      const { map } = clip.sprite.material;

      clip.sprite.visible = frame >= 0;

      if (!map || frame >= clip.frames) {
        removeClip(clip.sprite);
        clips.splice(i, 1);
      } else {
        map.offset.x = frame / clip.frames;
        clip.sprite.material.opacity = quiet ? 0.58 : 0.9;
      }
    }

    lights.flush();
    solids.flush();
  };

  const clear = () => {
    for (const clip of clips) {
      removeClip(clip.sprite);
    }

    clips.length = 0;
    events.length = 0;
  };

  const dispose = () => {
    clear();

    for (const source of sheets.values()) {
      source.dispose();
    }

    lights.dispose();
    solids.dispose();
    atlas.dispose();
  };

  return { event, dust, update, clear, dispose };
};
