import type Phaser from "phaser";
import * as THREE from "three";

import type { Vec2 } from "../sim/math.ts";
import type { Unit, World } from "../sim/types.ts";
import { createActor } from "../three/actors.ts";
import { createCrystal } from "../three/crystal.ts";
import type { AttackCue } from "./attack-pose.ts";
import { BODY_FEEL, createBodyFeel, tumble } from "./body-feel.ts";
import { reducedMotion } from "./presentation-settings.ts";
import { spellPose } from "./spell-pose.ts";
import type { SpellCue } from "./spell-pose.ts";
import { heroSheetTex, unitSprite } from "./sprites.ts";

const actorKey = (u: Unit) =>
  u.structure && u.boss ? heroSheetTex("ironvow", u.team) : unitSprite(u).animBase;

const actorHeight = (u: Unit) => {
  if (u.boss || u.creep?.boss === true) {
    return 123;
  }

  if (u.hero) {
    return 74;
  }

  return u.radius > 22 ? 54 : 40;
};

const giveOf = (u: Unit, local: boolean) => {
  if (u.boss) {
    return 0.16;
  }

  if (u.hero) {
    return local ? 0.34 : 0.55;
  }

  return u.creep?.crystal ? 0.4 : 1;
};

export const disposeTree = (tree: THREE.Object3D) => {
  tree.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) {
      o.dispose();
    }

    if (
      o instanceof THREE.Sprite ||
      o instanceof THREE.Mesh ||
      o instanceof THREE.Points ||
      o instanceof THREE.Line
    ) {
      if (o.geometry instanceof THREE.BufferGeometry) {
        o.geometry.dispose();
      }

      const source: unknown = o.material;
      const materials: unknown[] = Array.isArray(source) ? source : [source];

      for (const material of materials) {
        if (!(material instanceof THREE.Material)) {
          continue;
        }

        if (material instanceof THREE.ShaderMaterial) {
          for (const uniform of Object.values(material.uniforms)) {
            if (uniform.value instanceof THREE.Texture) {
              uniform.value.dispose();
            }
          }
        }

        for (const value of Object.values(material)) {
          if (value instanceof THREE.Texture) {
            value.dispose();
          }
        }

        material.dispose();
      }
    }
  });
};

const heave = (blow: AttackCue | undefined, now: number) => {
  if (!blow || now >= blow.resolveAt + 320) {
    return { lift: 0, stretch: 1 };
  }

  if (now >= blow.resolveAt) {
    const k = 1 - (now - blow.resolveAt) / 320;

    return { lift: 0, stretch: 1 - 0.24 * k * k };
  }

  const left = blow.resolveAt - now;
  const span = Math.max(1, blow.resolveAt - blow.startedAt);
  const t = Math.max(0, Math.min(1, 1 - left / span));
  const crouch = Math.sin(Math.min(1, t / 0.45) * Math.PI);
  const leap = Math.max(0, (t - 0.45) / 0.55);
  const up = Math.sin(Math.min(1, leap * 1.12) * Math.PI * 0.5) * Math.min(1, left / 110);

  return { lift: 62 * up, stretch: 1 - 0.1 * crouch + 0.1 * up };
};

const shadeOf = (u: Unit) => {
  const shade = new THREE.Mesh(
    new THREE.CircleGeometry(Math.max(18, u.radius * 1.2), 24),
    new THREE.MeshBasicMaterial({
      color: 0x10_14_28,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }),
  );

  shade.rotation.x = -Math.PI / 2;
  shade.position.y = 2;
  shade.scale.y = 0.8;

  return shade;
};

const blowOf = (u: Unit, world: World) => {
  const aimed = u.pendingAttack;

  if (!aimed) {
    return null;
  }

  if (aimed.aimX !== undefined && aimed.aimY !== undefined) {
    return { x: aimed.aimX, y: aimed.aimY };
  }

  const target = world.units.get(aimed.targetId);

  if (!target) {
    return null;
  }

  const far = Math.max(1, Math.hypot(target.x - u.x, target.y - u.y));

  return { x: (target.x - u.x) / far, y: (target.y - u.y) / far };
};

const FOLLOW_THROUGH_MS = 170;

interface Swing {
  cue?: AttackCue;
  blow?: AttackCue;
}

/** One unit's picture: its sprite, shadow and every way it answers a fight. */
export const createUnitBody = (u: Unit, host: Phaser.Scene, local: boolean) => {
  const key = actorKey(u);
  const { team } = u;

  const model = u.creep?.crystal
    ? createCrystal(u.creep.crystal)
    : createActor(host, key, actorHeight(u));

  const root = new THREE.Group();
  const shade = shadeOf(u);
  root.add(model.root, shade);
  const feel = createBodyFeel();
  const give = giveOf(u, local);
  const topples = !u.creep?.crystal;
  const swing: Swing = {};
  let { facing } = u;
  let clock = 0;
  let lag = 0;
  let shownAt = 0;
  let castAt = -1;
  let attackAt = -1;
  let lastAttack = u.lastAttackAt;
  let spell: SpellCue | null = null;
  let winding: { dir: Vec2; thrown: boolean; until: number } | null = null;
  let away: Vec2 = { x: 0, y: 0 };
  let fall = 0;
  let stunned = 0;

  const headingOf = (unit: Unit, world: World, at: Vec2) => {
    const aimed = unit.pendingAttack;

    if (aimed?.aimX !== undefined && aimed.aimY !== undefined) {
      return { x: aimed.aimX, y: aimed.aimY };
    }

    const target = aimed ? world.units.get(aimed.targetId) : undefined;

    if (target) {
      return { x: target.x - at.x, y: target.y - at.y };
    }

    if (unit.hero?.firing === true) {
      return { x: unit.hero.aimX, y: unit.hero.aimY };
    }

    if (swing.cue && world.now < swing.cue.resolveAt + FOLLOW_THROUGH_MS) {
      return { x: swing.cue.facing, y: 0 };
    }

    return Math.hypot(unit.vx, unit.vy) > 2 ? { x: unit.vx, y: unit.vy } : null;
  };

  const face = (unit: Unit, world: World, at: Vec2) => {
    const dir = headingOf(unit, world, at);

    if (dir && Math.abs(dir.x) > 0.05) {
      facing = dir.x < 0 ? -1 : 1;
    } else if (!dir) {
      ({ facing } = unit);
    }

    if (unit.pendingAttack) {
      swing.cue = {
        startedAt: unit.lastAttackAt,
        resolveAt: unit.pendingAttack.resolveAt,
        facing,
      };
    }

    const blow = unit.boss && world.telegraphs.findLast((t) => t.ownerId === unit.id);

    if (blow) {
      swing.blow = { startedAt: blow.startAt, resolveAt: blow.hitAt, heavy: true, facing };
    }

    if (swing.blow && world.now < swing.blow.resolveAt + 520) {
      swing.cue = swing.blow;
    }
  };

  const strikeIfDue = (unit: Unit, world: World) => {
    const melee = unit.projectileSpeed === 0;
    const dir = blowOf(unit, world);
    const heft = unit.boss ? 0.3 : 1;

    if (dir && unit.pendingAttack) {
      if (!winding && melee) {
        feel.wind({ ...dir, give: heft });
      }

      winding = { dir, thrown: winding?.thrown ?? false, until: unit.pendingAttack.resolveAt };
    }

    if (!winding) {
      return;
    }

    const due = winding.until - (melee ? BODY_FEEL.thrustLeadMs : 0);

    if (!winding.thrown && world.now >= due) {
      winding.thrown = true;
      feel.strike({ ...winding.dir, give: heft }, melee);
    }

    if (!unit.pendingAttack) {
      winding = null;
    }
  };

  const action = (start: number, duration: number) =>
    start >= 0 && clock - start < duration ? (clock - start) / duration : 0;

  const topple = (dt: number) => {
    stunned = Math.max(0, stunned - dt);
    const rate = stunned > 0 ? 0 : 1.9;
    fall = Math.min(1, fall + dt * rate);
    const still = reducedMotion();
    const thrown = still ? { lift: 0, x: 0, y: 0 } : tumble(fall, away);
    model.root.position.set(thrown.x, thrown.lift, thrown.y);
    model.root.scale.set(1, 1, 1);
    shade.position.x = thrown.x;
    shade.position.z = thrown.y;
    model.root.rotation.x = -fall * 1.45;
    root.scale.setScalar(1 - fall ** 4);
    root.visible = fall < 1;
    const flash = still ? 0 : Math.max(0, 1 - fall * 9);
    model.pose(clock, 0, 0, 0, facing, fall, undefined, 0, { flash, hurt: local, tilt: 0 });

    return fall < 1;
  };

  const stand = () => {
    if (fall > 0) {
      fall = 0;
      lag = 0;
      winding = null;
      swing.cue = undefined;
      swing.blow = undefined;
      feel.rest();
      root.scale.setScalar(1);
      root.visible = true;
      shade.position.set(0, 2, 0);
      model.root.rotation.x = 0;
    }
  };

  const spellBend = (unit: Unit, now: number) => {
    const channel = unit.hero?.channel ?? null;
    const bend = reducedMotion() ? null : spellPose(spell, channel, now, facing);

    return bend ?? { angle: 0, scaleX: 1, scaleY: 1, x: 0, y: 0 };
  };

  const update = (unit: Unit, world: World, at: Vec2, dt: number) => {
    stand();
    face(unit, world, at);
    strikeIfDue(unit, world);
    const sprung = feel.update(dt, unit.vx, unit.vy);
    const calm = reducedMotion();
    clock += sprung.live;
    lag = Math.max(0, lag + (dt - sprung.live) * 1000 - dt * 200);

    const struck = lastAttack !== unit.lastAttackAt;

    if (struck) {
      lastAttack = unit.lastAttackAt;
      attackAt = unit.pendingAttack ? -1 : clock;
    }

    shownAt = Math.min(world.now, Math.max(shownAt, world.now - lag));
    const now = shownAt;
    const weight = heave(swing.blow, world.now);
    const bend = spellBend(unit, now);
    const stretch = weight.stretch * (calm ? 1 : sprung.stretch);
    const wide = 1 / Math.sqrt(stretch);

    model.root.position.set(
      calm ? 0 : sprung.x + bend.x * 1.6,
      weight.lift + (calm ? 0 : sprung.lift - bend.y),
      calm ? 0 : sprung.y,
    );

    shade.position.set(model.root.position.x, 2, model.root.position.z);

    model.root.scale.set(
      wide * bend.scaleX * (sprung.dashing && !calm ? 1.16 : 1),
      stretch * bend.scaleY * (sprung.dashing && !calm ? 0.9 : 1),
      1,
    );

    model.pose(
      clock,
      Math.min(1, Math.hypot(unit.vx, unit.vy) / 140),
      action(attackAt, 0.38),
      action(castAt, 0.57),
      facing,
      0,
      swing.cue,
      now,
      {
        flash: sprung.flash * (calm ? 0.17 : 1),
        hurt: local,
        tilt: calm ? 0 : sprung.tilt + bend.angle * 1.4,
      },
    );

    return { ...sprung, struck };
  };

  return {
    root,
    topple,
    topples,
    update,
    fits: (unit: Unit) => team === unit.team && key === actorKey(unit),
    cast(effect: string, at: number) {
      castAt = clock;
      spell = { at, effect, facing };
    },
    hit(dir: Vec2, power: number, stop: number) {
      away = dir;
      feel.hit({ ...dir, give: give * power }, power, stop);
    },
    stop(milliseconds: number) {
      feel.stop(milliseconds);
    },
    fell() {
      stunned = BODY_FEEL.killHoldMs / 1000;
    },
    echo: (color: number) => ("echo" in model ? model.echo(color) : null),
    release() {
      shade.geometry.dispose();
      shade.material.dispose();

      if ("dispose" in model) {
        model.dispose();
      } else {
        disposeTree(model.root);
      }

      root.removeFromParent();
    },
  };
};
