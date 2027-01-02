import * as T from "three";
import { jumpTime } from "../arena.ts";
import { falling, pickDeath, pickTumble } from "./falls.ts";
import type { Fall } from "./falls.ts";
import { footing } from "./feet.ts";
import type { Footing } from "./feet.ts";
import { fullSpeed, gait } from "./gait.ts";
import { inertia } from "./inertia.ts";
import type { Clip } from "./library.ts";
import { limbs } from "./limbs.ts";
import type { Persona } from "./moves/all.ts";
import { leapFromRun, leapFromStand, pirouette, somersault } from "./moves/shared.ts";
import { figure } from "./rig.ts";
import type { Frame } from "./rig.ts";
import { copyPose, joints, mixPose, newPose, upper } from "./skeleton.ts";
import { drafting, newStance } from "./stance.ts";
import { sway } from "./sway.ts";
import type { Blow } from "./sway.ts";
import { compile, slot } from "./track.ts";
import type { Key, Track } from "./track.ts";
import { wrists } from "./wrists.ts";

const { clamp, damp, degToRad, smoothstep } = T.MathUtils;

/** What the pose depends on: the part of a fighter in sim.ts that shows. */
export interface Mover {
  x: number;
  z: number;
  fx: number;
  fz: number;
  dx: number;
  dz: number;
  /** What a blow still pushes the fighter by, in metres a second. */
  vx: number;
  vz: number;
  dash: number;
  air: number;
  doubleJumped: boolean;
  root: number;
  reel: number;
  hop: number;
  hopTime: number;
  leap: number;
  aura: string;
  burn: number;
  chill: number;
  shock: number;
}

const attackTime = 0.06;
const comboTime = 1.9;

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

type Mode = "ground" | "air" | "dash" | "fall";

interface Act {
  kind: string;
  track: Track;
  windup: number;
  clock: number;
  whole: boolean;
  away: boolean;
  lasts: boolean;
}

const jumps = {
  run: compile(leapFromRun, 0),
  stand: compile(leapFromStand, 0),
  somersault: compile(somersault, 0),
  pirouette: compile(pirouette, 0),
};

const back = [
  ["Spine", 0.34],
  ["Spine1", 0.5],
  ["Spine2", 1],
] as const;

const neck = [
  ["Neck", 0.5],
  ["Head", 1],
] as const;

const lower = joints.filter((joint) => !upper.has(joint));

const clear = 0.02;

/** Compiles what all copies of one hero share. */
export const persona = ({ stance, moves, dodge, ...rest }: Persona) => {
  const tracks = new Map<string, Track>();

  const track = (kind: string, variant: number, windup: number) => {
    const name = `${kind} ${variant} ${windup}`;
    const found = tracks.get(name);

    if (found) {
      return found;
    }

    const made = compile([stance, ...(moves[kind]?.[variant] ?? [])], windup);
    tracks.set(name, made);

    return made;
  };

  const whole = (keys: readonly Key[]) => compile([{ ...stance, t: 0 }, ...keys], 0);

  return {
    ...rest,
    stance: compile([stance], 0),
    track,
    variants: (kind: string) => moves[kind]?.length ?? 0,
    dodge: { ahead: whole(dodge.ahead), back: whole(dodge.back) },
  };
};

/** Decides what a fighter's body does and blends it: the whole of its motion but cloth and fingers. */
export const bodyMotion = (
  clips: Map<string, Clip>,
  frame: Frame,
  hero: ReturnType<typeof persona>,
  seed: number,
) => {
  const body = figure(frame);
  const limb = limbs(frame, body);
  const draft = drafting(frame, body, limb);
  const run = gait(clips, frame, body, limb, hero.gait);
  const feet = footing(frame, body, limb);
  const falls = falling(frame, body, draft);
  const carry = inertia();
  const wrist = wrists();
  const weight = sway(seed);
  const stance = newStance();
  const pose = newPose();
  const other = newPose();
  const seen = newPose();
  const earlier = newPose();
  const chest = new T.Quaternion();
  const gap = new T.Quaternion();
  const share = new T.Quaternion();
  const local = new T.Quaternion();
  const held = { keep: 0.3, gaze: 0.85 };
  const lean = { bearing: 0, keep: 0.3 };
  const none = new T.Quaternion();
  const vertical = new T.Vector3(0, 1, 0);
  const place = { x: 0, z: 0, yaw: 0, height: 0, sunk: 0, slideX: 0, slideZ: 0 };
  const planted = { Left: true, Right: true };
  let started = false;
  let mode: Mode = "ground";
  let act: Act | undefined;
  let reversed = false;
  let running = false;
  let acting = 0;
  let twist = 0;
  let combo = 0;
  let sinceAttack = comboTime;
  let blows = seed;
  let blow: Blow = { pushX: 0, pushZ: 0, force: 0.5 };
  let struck = 0;
  let fall: Fall | undefined;
  let fallYaw = 0;
  let dead = false;
  let down = 0;
  let reelLeft = 1;
  let sinceLeap = 1;
  let unwound = 0;
  let spun = 0;
  let dashTime = 0;
  let dashWay = 0;
  let dashBack = false;
  let airTrack = jumps.stand;
  let lifted = false;
  let wasLifted = false;
  let cut = 0;
  let stepsIn = false;
  let stepping = false;
  let skidding = false;
  let crouch = 0;
  let sinking = 0;
  let sinceBlow = 0;
  const wasAt = { x: 0, z: 0 };
  const behind = { x: 0, z: 0 };

  const hand = (quick: number) => {
    cut = Math.max(cut, quick);
  };

  const start = (kind: string, windup: number, variant: number, lasts = false) => {
    const time = windup || attackTime;
    unwound = wrap(spun);
    act = {
      kind,
      track: hero.track(kind, variant, time),
      windup: time,
      clock: 0,
      whole: hero.whole.has(kind),
      away: false,
      lasts,
    };
    hand(clamp(7 / time, 15, 120));
  };

  const fallFrom = (m: Mover, pick: (from: number) => Fall) => {
    const aim = Math.atan2(m.fx, m.fz);

    const push =
      Math.hypot(blow.pushX, blow.pushZ) > 1e-3
        ? Math.atan2(blow.pushX, blow.pushZ)
        : aim + Math.PI;

    struck = 0;
    fall = pick(wrap(push - place.yaw));
    fallYaw = push + fall.facing;
    act = undefined;
    hand(34);
  };

  const modeOf: (m: Mover, height: number) => Mode = (m, height) => {
    if (dead || m.reel > 0) {
      return "fall";
    }

    if (act?.whole === true) {
      return "ground";
    }

    if (m.dash > 0) {
      return "dash";
    }

    return m.air > 0 || height > 0.06 ? "air" : "ground";
  };

  const enter = (next: Mode, m: Mover) => {
    if (next === "fall") {
      if (mode !== "fall") {
        carry.adopt(seen, earlier);
      }

      down = 0;
      lifted = m.hop > 0;
      reelLeft = Math.max(m.reel, 0.2);

      if (!dead) {
        fallFrom(m, (from) => pickTumble(Math.abs(from) > 1.45, blows));
      }
    } else if (next === "dash") {
      dashTime = 0;
      const towards = Math.atan2(m.dx * m.fz - m.dz * m.fx, m.dx * m.fx + m.dz * m.fz);
      dashBack = Math.abs(towards) > 2;
      dashWay = dashBack ? wrap(towards - Math.PI) : towards;
      act = undefined;
      hand(52);
    } else if (next === "air") {
      hand(30);
    } else if (mode === "air") {
      hand(24);
    } else if (mode === "dash") {
      hand(15);
    } else if (mode === "fall") {
      hand(13);
      feet.reset();
    }

    mode = next;
  };

  const jump = (m: Mover) => {
    if (m.doubleJumped) {
      const turned = jumps[hero.second];

      if (airTrack !== turned) {
        airTrack = turned;
        hand(30);
      }
    } else if (mode !== "air" || airTrack === jumps.somersault || airTrack === jumps.pirouette) {
      airTrack = Math.hypot(m.dx, m.dz) > 1.6 ? jumps.run : jumps.stand;
    }

    return clamp(1 - m.air / jumpTime, 0, 1);
  };

  const reelPose = (m: Mover, height: number, dt: number) => {
    if (!fall) {
      return;
    }

    if (dead) {
      const flies = height > 0.05;
      lifted ||= flies;
      down += flies ? 0 : dt;
      const drop = lifted ? 0 : falls.drop(fall);
      const fallen = down < drop ? down / drop : 1 + down - drop;
      const time = flies ? flightOf(m, height) : fallen;
      falls.pose(pose, fall, { time, height, limp: 1 });
    } else if (m.hop > 0 && m.hopTime > 0) {
      reelLeft = Math.max(m.reel, 0.15);
      const time = clamp(1 - m.hop / m.hopTime, 0, 0.999);
      falls.pose(pose, fall, { time, height, limp: 0 });
    } else {
      const time = 1 + clamp(1 - m.reel / reelLeft, 0, 1);
      falls.pose(pose, fall, { time, height, limp: 0 });
    }
  };

  let top = 0;

  const flightOf = (m: Mover, height: number) => {
    if (m.hop > 0 && m.hopTime > 0) {
      return clamp(1 - m.hop / m.hopTime, 0, 0.999);
    }

    top = Math.max(top, height);
    const part = Math.sqrt(Math.max(0, 1 - height / Math.max(top, 0.01)));

    return clamp(0.5 + 0.5 * part, 0, 0.999);
  };

  const aimChest = (goal: T.Quaternion, amount: number) => {
    if (amount < 1e-4) {
      return;
    }

    for (const [joint, part] of back) {
      body.turned.Spine.multiplyQuaternions(body.turned.Hips, pose.turns.Spine);
      body.turned.Spine1.multiplyQuaternions(body.turned.Spine, pose.turns.Spine1);
      body.turned.Spine2.multiplyQuaternions(body.turned.Spine1, pose.turns.Spine2);
      gap.copy(body.turned.Spine2).invert().premultiply(goal);
      share.copy(none).slerp(gap, part * amount);
      local.copy(body.turned[joint]).invert().multiply(share).multiply(body.turned[joint]);
      pose.turns[joint].multiply(local);
    }
  };

  const gaze = (amount: number) => {
    body.place(pose);

    for (const [joint, part] of neck) {
      body.turned.Neck.multiplyQuaternions(body.turned.Spine2, pose.turns.Neck);
      body.turned.Head.multiplyQuaternions(body.turned.Neck, pose.turns.Head);
      gap.copy(body.turned.Head).invert();
      const angle = 2 * Math.acos(clamp(Math.abs(gap.w), 0, 1));
      share.copy(none).slerp(gap, part * amount * Math.min(1, 1.1 / Math.max(angle, 0.01)));
      local.copy(body.turned[joint]).invert().multiply(share).multiply(body.turned[joint]);
      pose.turns[joint].multiply(local);
    }
  };

  const steer = (angle: number, keep: number) => {
    if (Math.abs(angle) < 1e-4) {
      return;
    }

    body.turned.Hips.copy(pose.turns.Hips);
    body.turned.Spine.multiplyQuaternions(body.turned.Hips, pose.turns.Spine);
    body.turned.Spine1.multiplyQuaternions(body.turned.Spine, pose.turns.Spine1);
    chest.multiplyQuaternions(body.turned.Spine1, pose.turns.Spine2);
    chest.premultiply(share.setFromAxisAngle(vertical, angle * keep));
    pose.turns.Hips.premultiply(share.setFromAxisAngle(vertical, angle));
    pose.hips.applyAxisAngle(vertical, angle);
    body.turned.Hips.copy(pose.turns.Hips);
    aimChest(chest, 1);
  };

  const turnWhole = (angle: number) => {
    if (angle !== 0) {
      pose.turns.Hips.premultiply(share.setFromAxisAngle(vertical, angle));
      pose.hips.applyAxisAngle(vertical, angle);
    }
  };

  const endAct = (m: Mover, moving: number) => {
    if (!act || act.lasts) {
      return;
    }

    const over = act.clock - act.windup;
    const done = act.clock > act.track.seconds;
    const stays = m.aura === act.kind || (act.whole && sinceLeap < 0.3);

    if (done || (moving > 0.6 && over > hero.follow && !stays)) {
      act = undefined;
      unwound = wrap(spun);
      hand(moving > 0.5 ? 13 : 10);
    }
  };

  const overlay = (m: Mover, dt: number, grounded: boolean) => {
    const { moving } = run.state;

    if (act) {
      act.clock += dt;
      endAct(m, moving);
    }

    if (!act) {
      acting = 0;

      return;
    }

    if (act.whole && !act.away && (m.leap > 0 || act.clock >= act.windup)) {
      act.away = true;

      if (moving > 0.05) {
        stepsIn = cut === 0;
        hand(34);
      }
    }

    acting = 1;
    act.track.read(act.clock, stance);
    draft(stance, other);
    chest.copy(body.turned.Spine2);

    if (act.away) {
      copyPose(pose, other);

      return;
    }

    const stand = grounded ? 1 - moving : 0;
    const drop = Math.min(0, other.hips.y) * 0.3;
    const { y } = pose.hips;
    mixPose(pose, other, 1, upper);

    for (const joint of lower) {
      pose.turns[joint].slerp(other.turns[joint], stand);
    }

    pose.hips.lerp(other.hips, stand);

    if (grounded) {
      const sink = (1 - stand) * Math.max(drop, -0.1);
      pose.hips.y += sink;
      place.sunk -= sink * frame.leg;
    } else {
      pose.hips.y = y;
    }

    body.turned.Hips.copy(pose.turns.Hips);
    aimChest(chest, 1);
  };

  const contacts: (m: Mover, turning: boolean) => Footing = (m, turning) => {
    planted.Left = true;
    planted.Right = true;

    if (mode === "air" || mode === "dash") {
      return "free";
    }

    if (act) {
      planted.Left = (stance[slot.LeftFoot + 4] ?? 0) < clear;
      planted.Right = (stance[slot.RightFoot + 4] ?? 0) < clear;
    }

    if (m.leap > 0 || turning) {
      return "free";
    }

    if (skidding) {
      return "skid";
    }

    if (run.state.moving > 0.5) {
      planted.Left = run.state.planted.Left;
      planted.Right = run.state.planted.Right;

      return "run";
    }

    return "stand";
  };

  const groundPose = (m: Mover, side: number, forward: number, dt: number) => {
    hero.stance.read(0, stance);
    draft(stance, pose);
    const stretch = run.step(side, forward, dt);
    const { backward, changed, moving, way } = run.state;

    if (running && moving < 0.6) {
      weight.land(0.42 * run.state.speed);
      hand(14);
    }

    running = moving > (running ? 0.6 : 0.95) && run.state.speed > 3;

    if (changed) {
      hand(16);
    }

    if (backward !== reversed) {
      reversed = backward;
      hand(18);
    }

    if (moving > 0) {
      run.pose(other, stretch, way - twist);
      mixPose(pose, other, moving);

      if (m.aura === "shroud") {
        pose.hips.y -= 0.08 * moving;
        place.sunk += 0.08 * moving * frame.leg;
      }
    }
  };

  const faceTo = (goal: number, quick: number, dt: number) => {
    const arc = wrap(goal - place.yaw) * (1 - Math.exp(-quick * dt));
    place.yaw = started ? place.yaw + clamp(arc, -17 * dt, 17 * dt) : goal;
  };

  const compose = (m: Mover, height: number, dt: number) => {
    const sin = Math.sin(place.yaw);
    const cos = Math.cos(place.yaw);
    const own = m.leap > 0 ? 0 : 1;
    const side = (m.dx * cos - m.dz * sin) * own;
    const forward = (m.dx * sin + m.dz * cos) * own;
    lean.bearing = 0;
    lean.keep = 0.3;

    if (mode === "fall") {
      reelPose(m, height, dt);
    } else if (mode === "dash") {
      dashTime += dt;
      (dashBack ? hero.dodge.back : hero.dodge.ahead).read(dashTime, stance);
      draft(stance, pose);
      run.step(0, fullSpeed, dt);
      lean.bearing = dashWay;
      lean.keep = hero.dodgeChest;
    } else if (mode === "air") {
      const progress = jump(m);
      airTrack.read(progress, stance);
      draft(stance, pose);
      run.step(side, forward, dt);
      lean.bearing = airTrack === jumps.stand ? 0 : run.state.way * run.state.moving * 0.8;
      overlay(m, dt, false);
    } else {
      groundPose(m, side, forward, dt);
      lean.bearing = clamp(run.state.way * 0.62, -0.95, 0.95) * run.state.moving;
      overlay(m, dt, true);
    }
  };

  const carryWeight = (m: Mover, height: number, dt: number) => {
    const leaping = m.leap > 0;
    const carried = mode === "dash" || leaping ? 0 : 1;
    twist = damp(twist, leaping ? 0 : lean.bearing, mode === "dash" ? 24 : 15, dt);
    weight.step(m.dx * carried, m.dz * carried, dt);

    if (wasLifted && height < 0.03 && act?.whole !== true) {
      weight.land(9 - 4 * run.state.moving);
    }

    body.place(pose);
    const whirls = mode === "air" && airTrack === jumps[hero.second];
    const busy = acting > 0 || whirls;
    held.keep = damp(held.keep, acting > 0 ? 0 : lean.keep, busy ? 70 : 16, dt);
    held.gaze = damp(held.gaze, busy ? 0 : 0.85, busy ? 70 : 16, dt);
    steer(twist, held.keep);
    body.place(pose);
    const { y } = pose.hips;
    weight.suffer(m, acting > 0 ? 0.3 : 1, dt);
    weight.add(pose, body, place.yaw, mode === "ground" ? 1 - run.state.moving : 0);
    place.sunk += (y - pose.hips.y) * frame.leg;
    gaze(held.gaze * (1 - weight.dazed));
  };

  const slide = (m: Mover, dt: number) => {
    const speed = Math.hypot(m.vx, m.vz);
    skidding = mode === "ground" && m.leap <= 0 && speed > (skidding ? 1.4 : 3);

    if (skidding) {
      place.slideX = m.vx / speed;
      place.slideZ = m.vz / speed;
    }

    crouch = damp(crouch, skidding ? 0.04 + 0.08 * smoothstep(speed, 3, 14) : 0, 11, dt);
    pose.hips.y -= crouch;
    place.sunk += crouch * frame.leg;
  };

  const settleOn = (m: Mover, dt: number) => {
    slide(m, dt);
    unwound = damp(unwound, 0, 11, dt);
    const whirl = unwound + (act ? degToRad(stance[slot.spin] ?? 0) : 0);
    const turning = Math.abs(wrap(whirl - spun)) > 2.5 * dt;
    spun = whirl;
    turnWhole(spun);
    feet.solve(pose, contacts(m, turning), planted, place, dt);
    copyPose(earlier, seen);
    copyPose(seen, pose);
  };

  const trail = (m: Mover, dt: number) => {
    if (dead) {
      sinceBlow += dt;
      const way = 1 - smoothstep(sinceBlow, 0.05, lifted ? 0.16 : 0.26);
      const slip = Math.exp(-2 * dt);
      behind.x = (behind.x + (m.x - wasAt.x) * way) * slip;
      behind.z = (behind.z + (m.z - wasAt.z) * way) * slip;
      const sin = Math.sin(place.yaw);
      const cos = Math.cos(place.yaw);
      pose.hips.x -= (behind.x * cos - behind.z * sin) / frame.leg;
      pose.hips.z -= (behind.x * sin + behind.z * cos) / frame.leg;
    }
  };

  const comeDown = (height: number, dt: number) => {
    hero.stance.read(0, stance);
    draft(stance, other);
    copyPose(pose, seen);
    const near = 1 - Math.exp(-16 * dt);

    for (const joint of lower) {
      pose.turns[joint].slerp(other.turns[joint], near);
    }

    pose.hips.lerp(other.hips, near);
    planted.Left = true;
    planted.Right = true;
    feet.solve(pose, height > 0.02 ? "free" : "stand", planted, place, dt);
    copyPose(earlier, seen);
    copyPose(seen, pose);
    carry.adopt(seen, earlier);
    wasLifted = false;
  };

  const freeze = (height: number, dt: number) => {
    sinking = height > 0.02 ? 0.24 : Math.max(0, sinking - dt);

    if (sinking > 0) {
      comeDown(height, dt);
    }

    return sinking > 0;
  };

  const begin = (m: Mover, height: number) => {
    if (dead && !fall) {
      if (mode !== "fall" && started) {
        carry.adopt(seen, earlier);
      }

      fallFrom(m, (from) => pickDeath(from, blow.force, blows));
      mode = "fall";
    }

    const next = modeOf(m, height);

    if (next !== mode && next === "air") {
      airTrack = Math.hypot(m.dx, m.dz) > 1.6 ? jumps.run : jumps.stand;
    }

    if (next !== mode || (next === "fall" && !dead && struck > 0)) {
      enter(next, m);
    }
  };

  return {
    pose,
    place,
    get act() {
      return act;
    },
    get falling() {
      return mode === "fall";
    },
    get moving() {
      return run.state;
    },
    cast(kind: string, windup: number) {
      const variants = hero.variants(kind);

      if (dead || variants === 0) {
        return;
      }

      if (kind === hero.arrival) {
        start(kind, 1e-3, 0);
        started = false;
        feet.reset();
        run.clear();

        return;
      }

      combo = sinceAttack < comboTime ? combo + 1 : 0;
      sinceAttack = windup > 0 ? comboTime : 0;
      start(kind, windup, combo % variants);
    },
    celebrate() {
      if (!dead) {
        start("victory", 0.4, 0, true);
      }
    },
    hurt(next: Blow, heavy: boolean) {
      blow = { ...next };

      if (heavy) {
        struck = 0.25;
        blows += 1;
      }

      weight.hit({ ...next, force: heavy ? 1 : next.force });
    },
    die(next: Blow) {
      if (dead) {
        return;
      }

      blow = { ...next };
      dead = true;
      down = 0;
      top = 0;
      lifted = false;
      blows += 1;
      fall = undefined;
      sinceBlow = 0;
      behind.x = 0;
      behind.z = 0;
    },
    revive() {
      dead = false;
      fall = undefined;
      act = undefined;
      acting = 0;
      unwound = 0;
      spun = 0;
      struck = 0;
      started = false;
      wasLifted = false;
      skidding = false;
      crouch = 0;
      mode = "ground";
      weight.clear();
      feet.reset();
      run.clear();
    },
    draw(m: Mover, dt: number, height: number) {
      const aim = Math.atan2(m.fx, m.fz);
      wasAt.x = started ? place.x : m.x;
      wasAt.z = started ? place.z : m.z;
      place.x = m.x;
      place.z = m.z;
      place.height = height;
      place.sunk = 0;

      if (started && dt === 0) {
        return false;
      }

      if (started && m.root > 0 && !dead && m.reel <= 0) {
        return freeze(height, dt);
      }

      sinking = 0;

      sinceAttack += dt;
      sinceLeap = m.leap > 0 ? 0 : sinceLeap + dt;
      struck = Math.max(0, struck - dt);
      begin(m, height);
      faceTo(mode === "fall" ? fallYaw : aim, mode === "fall" ? 22 : 30, dt);
      compose(m, height, dt);

      if (cut > 0) {
        carry.cut(cut, stepsIn ? lower : joints);
        stepping = stepsIn;
        stepsIn = false;
        cut = 0;
      }

      if (!started) {
        carry.clear(pose);
        wrist.clear(pose);
        twist = 0;
        held.keep = lean.keep;
        held.gaze = 0.85;
      }

      carry.smooth(pose, dt);

      if (stepping && act) {
        body.turned.Hips.copy(pose.turns.Hips);
        aimChest(chest, 1);
      }

      wrist.slow(pose, dt);

      if (mode === "fall") {
        twist = 0;
        unwound = 0;
        spun = 0;
        weight.clear();
        trail(m, dt);
      } else {
        carryWeight(m, height, dt);
        settleOn(m, dt);
      }

      wasLifted = height > 0.25 || (wasLifted && height >= 0.03);
      started = true;

      return true;
    },
  };
};
