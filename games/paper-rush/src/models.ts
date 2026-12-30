import { Group, MathUtils, Vector3 } from "three";
import { blaster } from "./blasters.ts";
import { skin } from "./hero-skin.ts";
import { makeLeg, makeArm, stride } from "./limbs.ts";
import { heavyArmor, stock, PaperMesh } from "./paper-mesh.ts";
import { Actor, heroes } from "./roster.ts";
import type { Hero } from "./roster.ts";
import { pulse } from "./weapon-motion.ts";

export { createWeapon } from "./weapon-motion.ts";

export { preloadHeroes } from "./hero-skin.ts";

export { stride } from "./limbs.ts";

const { clamp, damp, smoothstep } = MathUtils;

const scarf = (hero: number, team: number) => {
  const m = new PaperMesh();
  const width = [127, 127, 237, 168, 113, 206, 247, 91, 178, 221][hero] ?? 127;
  const length = [876, 512, 512, 762, 423, 392, 604, 907, 634, 471][hero] ?? 512;

  for (const sign of [-1, 1]) {
    const s = sign * width;
    const end = sign === 1 ? length * 0.78 : length;
    const k = sign === 1 ? 90 : 0;
    m.face(team, [
      [0, -18, 0],
      [s, 3, 0],
      [s * 1.6, -21 + k, end * 0.37],
      [0, -111 + k, end * 0.42],
    ]);
    m.face(team, [
      [0, -111 + k, end * 0.42],
      [s * 1.6, -21 + k, end * 0.37],
      [s * 2, -218 + k, end],
      [s * 0.56, -188 + k, end * 0.73],
    ]);
    m.face(team, [
      [0, -111 + k, end * 0.42],
      [s * 0.56, -188 + k, end * 0.73],
      [s * 0.4, -263 + k, end],
      [0, -256 + k, end * 0.7],
    ]);
  }

  return m.build(team);
};

const castWeight = (age: number) => smoothstep(age, 0, 0.13) * (1 - smoothstep(age, 0.18, 0.51));

export const createHero = (hero: Hero, team: number) => {
  const restState = new Actor(0, hero);
  const tint = team === 0 ? stock.blue : stock.red;
  const { body, joint } = skin(hero, team);
  const tank = heavyArmor(hero);
  const root = new Group();
  const hips = joint("Hips");
  const rest = hips.position.clone();
  const spine = joint("Spine");
  const chest = joint("Spine2");
  const head = joint("Head");
  const neck = joint("Neck");
  const leftLeg = makeLeg(joint, -1);
  const rightLeg = makeLeg(joint, 1);
  const leftArm = makeArm(joint, -1);
  const rightArm = makeArm(joint, 1);
  const tail = scarf(hero, tint);
  tail.scale.setScalar(0.001);
  tail.position.set(0, 0, 0.095);
  neck.add(tail);
  const { weapon, flash, cell } = blaster(hero, tint);
  weapon.scale.setScalar(tank ? 0.00103 : 0.00091);
  const socket = new Vector3();
  root.add(body, weapon);

  let cycle = 0;
  let clock = 0;
  let run = 0;
  let air = 0;
  let lastHit = 0;
  let flinch = 0;
  let settle = 0;
  let lastAir = false;
  let strafe = 0;
  let ahead = 1;
  let draft = 0;
  let dash = 0;

  const reset = () => {
    cycle = 0;
    clock = 0;
    run = 0;
    air = 0;
    lastHit = 0;
    flinch = 0;
    settle = 0;
    lastAir = false;
    strafe = 0;
    ahead = 1;
    draft = 0;
    dash = 0;
  };

  const update = (
    dt: number,
    speed: number,
    airborne: boolean,
    firing: number,
    pitch: number,
    state = restState,
    reduced = false,
  ) => {
    const hurt = state.lastHit;
    flinch = hurt > lastHit ? 1 : Math.max(0, flinch - dt * 4.95);
    lastHit = hurt;
    settle = lastAir && !airborne ? 1 : Math.max(0, settle - dt * 5.4);
    lastAir = airborne;
    dash = damp(dash, state.dash > 0 ? 1 : 0, 14, dt);
    const lift = clamp(0.5 + state.vy * 0.06, 0, 1);
    const config = heroes[hero];
    const reload = Math.sin((Math.PI * state.reload) / config.reload);
    const shift = castWeight(config.shift - state.shift);
    const spell = castWeight(config.ability - state.ability);
    const cast = Math.max(spell, shift * (tank ? 0.7 : 0.42));
    const magnitude = reduced ? 0.32 : 1;
    const strike = smoothstep(1 - flinch, 0, 0.2) * flinch * magnitude;
    const recoil = smoothstep(1 - firing, 0, 0.26) * firing * magnitude;

    if (speed > 0.01) {
      const c = Math.cos(state.yaw);
      const s = Math.sin(state.yaw);
      strafe = damp(strafe, (state.vx * c - state.vz * s) / speed, 21, dt);
      ahead = damp(ahead, -(state.vx * s + state.vz * c) / speed, 21, dt);
    }

    clock += dt;
    cycle = (cycle + (dt * Math.min(speed, 8.5)) / stride) % 1;
    run = damp(run, Math.min(1, speed / 3), 14, dt);
    air = damp(air, airborne ? 1 : 0, 15, dt);
    draft = damp(draft, run + dash * 0.36, 7, dt);
    const phase = (cycle - 0.09) * Math.PI * 2;
    const moving = run * (1 - air);
    const cross = Math.sin(phase) * moving;
    const sway = Math.cos(phase) * moving;
    const breath = Math.sin(clock * 3.1 + hero) * 0.006 * magnitude * (1 - moving);
    const spring = 0.063 * settle ** 2 + 0.035 * strike;
    const bounce = (1 + Math.cos(phase * 2)) * moving * 0.027;
    const drop = breath - spring - bounce - 0.055 - 0.023 * dash - 0.016 * moving;
    const tilt = strafe * run * 0.125 + strike * 0.1;
    const lean = run * 0.145 + dash * 0.19 + shift * 0.105;
    const look = clamp(pitch, -0.87, 0.87);
    hips.position.copy(rest);
    hips.position.x -= sway * 0.028;
    hips.position.y += drop;
    hips.rotation.set(0, -cross * 0.135, sway * 0.04);
    spine.rotation.set(-lean + strike * 0.23, cross * 0.16, -tilt - sway * 0.04);
    chest.rotation.set(
      look * 0.22 + recoil * 0.06,
      -0.185 + cross * 0.054 + cast * 0.25,
      -reload * 0.095 + cast * 0.108,
    );
    neck.rotation.set(lean * 0.55, -chest.rotation.y * 0.74, tilt * 0.33);
    head.rotation.set(
      look * 0.66 + strike * 0.29 - reload * 0.17,
      strike * 0.174 - cross * 0.02,
      tilt * 0.22,
    );

    leftLeg(cycle, run, air, strafe, ahead, lift);
    rightLeg(cycle, run, air, strafe, ahead, lift);

    weapon.rotation.set(
      look * 0.87 + recoil * 0.092 - reload * 0.38 + strike * 0.11 - cast * 0.25,
      0.075 - reload * 0.24 - cast * 0.29,
      -reload * 0.53 - tilt * 0.65 + cross * 0.048 + cast * 0.2,
      "YXZ",
    );
    socket.set(0, -0.05, -(tank ? 0.326 : 0.267) + recoil * 0.056 + reload * 0.075);
    weapon.position.copy(socket.applyQuaternion(weapon.quaternion));
    weapon.position.x += (tank ? 0.153 : 0.117) + tilt * 0.39 + cast * 0.12 + cross * 0.02;
    weapon.position.y += (tank ? 1.47 : 1.42) + drop + breath - cast * 0.095;
    weapon.position.z += -0.033 - lean * 0.5 + strike * 0.086;
    const feed = 1 - state.reload / config.reload;
    const pull = smoothstep(feed, 0.16, 0.48) - smoothstep(feed, 0.49, 0.74);
    cell.position.set(-112 * pull, -104 - 157 * pull, -134 + 59 * pull);
    cell.rotation.z = pull * 0.19;
    leftArm(weapon, cast, pull);
    rightArm(weapon, cast, reload);
    tail.rotation.set(
      0.89 - draft * 0.76 - air * 0.21 - settle * 0.14 + Math.cos(clock * 7) * 0.082 * magnitude,
      Math.sin(clock * 4.7) * 0.13 * magnitude + tilt * 2.9,
      Math.sin(clock * 8.6) * draft * 0.16 * magnitude,
    );
    pulse(flash, firing, clock, reduced);
  };

  update(0, 0, false, 0, 0);

  return { reset, root, update };
};
