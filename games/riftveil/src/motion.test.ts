import { rig } from "./rig.ts";
import { limits } from "./posture.ts";
import { readFileSync } from "node:fs";
import { heroes } from "./heroes.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "three";
import { legSolver } from "./footwork.ts";
import { movement, gaitProfile } from "./motion.ts";
import { jumpTime } from "./arena.ts";
import { at, fresh } from "./sim.ts";

const makeLeg = (d: number) => {
  const hip = new T.Group();
  const thigh = new T.Group();
  const shin = new T.Group();
  const boot = new T.Group();
  hip.add(thigh);
  thigh.add(shin);
  shin.add(boot);
  thigh.position.set(0.094 * d, -0.014, 0);
  shin.position.y = -0.448;
  boot.position.y = -0.448;
  const plant = legSolver(thigh, shin, boot, d);

  return { hip, boot, plant };
};

const checkPlant = (hero: number, d: number, dx: number, dz: number) => {
  const { hip, boot, plant } = makeLeg(d);
  const walk = movement(hero);
  const model = { ...at(fresh().p, 0), fx: 0, fz: 1, dx, dz };
  let start: T.Vector3 | undefined;
  let frames = 0;
  let highest = 0;

  for (let k = 0; k < 240; k += 1) {
    const time = k / 60;
    const gait = walk(model, 1 / 60, time, 0);
    const { height, cycle, duty, distance, stride, lean, speed } = gait;
    hip.position.set(dx * time, height, dz * time);
    plant(height, cycle, duty, distance, stride, lean, speed, 0, 0);

    if (k < 60) {
      continue;
    }

    const sole = boot.localToWorld(new T.Vector3(0, -0.095, 0));
    const toe = boot.localToWorld(new T.Vector3(0, -0.095, 0.2));
    assert.ok(Math.min(sole.y, toe.y) > -0.002);
    highest = Math.max(highest, sole.y);
    const phase = (cycle + (d === 1 ? 0 : 0.5) + duty * 0.5) % 1;

    if (phase < duty) {
      start ??= toe;
      assert.ok(Math.abs(toe.y) < 0.002);
      assert.ok(toe.distanceTo(start) < 0.01);

      if (dz > 0 && phase > duty * 0.94) {
        assert.ok(sole.y > 0.05);
      } else if (dz <= 0 || phase < duty * 0.71) {
        assert.ok(Math.abs(sole.y) < 0.002);
      }

      frames += 1;
    } else {
      start = undefined;
    }
  }

  assert.ok(highest > 0.15);
  assert.ok(frames >= 17);
};

test("Both boots plant, travel and lift for every fighter in all four directions", () => {
  for (const hero of heroes.keys()) {
    for (const d of [-1, 1]) {
      checkPlant(hero, d, 0, 5.6);
      checkPlant(hero, d, 0, -5.6);
      checkPlant(hero, d, 5.6, 0);
      checkPlant(hero, d, -5.6, 0);
    }
  }
});

test("Stops and reversals preserve momentum and settle at different frame rates", () => {
  for (const fps of [24, 60, 120]) {
    const gait = movement(0);
    const model = { ...at(fresh().p, 0), fx: 0, fz: 1, dz: 5.6 };

    for (let j = 0; j < fps; j += 1) {
      gait(model, 1 / fps, j / fps, 0);
    }

    model.dz = 0;
    assert.ok(gait(model, 1 / fps, 1, 0).stride > 0.65);
    model.dz = -5.6;
    assert.ok(gait(model, 1 / fps, 1 + 1 / fps, 0).stride > 0);

    for (let j = 0; j < fps; j += 1) {
      gait(model, 1 / fps, 2 + j / fps, 0);
    }

    assert.ok(gait(model, 1 / fps, 3, 0).stride < -0.99);
  }
});

test("An abrupt stop holds the supporting boot through ground contact", () => {
  for (const hero of heroes.keys()) {
    const walk = movement(hero);
    const { hip, boot, plant } = makeLeg(1);
    const model = { ...at(fresh().p, 0), fx: 0, fz: 1, dx: 0, dz: 5.6 };
    let contact: T.Vector3 | undefined;
    let steps = 0;
    let peak = 0;

    for (let k = 0; k < 72; k += 1) {
      const { height, cycle, duty, distance, stride, lean, speed, recovery } = walk(
        model,
        1 / 24,
        k / 24,
        0,
      );

      hip.position.y = height;
      plant(height, cycle, duty, distance, stride, lean, speed, 0, 0, recovery);
      const sole = boot.localToWorld(new T.Vector3(0, -0.095, 0));

      if (contact) {
        if (Math.max(sole.y, contact.y) < 0.01) {
          assert.ok(sole.distanceTo(contact) < 0.015);
        }

        steps += 1;
        peak = Math.max(peak, sole.y);
        contact = sole;

        if (steps === 12) {
          break;
        }

        continue;
      }

      if (k > 24 && (cycle + duty * 0.5) % 1 < 0.1) {
        contact = sole;
        model.dz = 0;
      }
    }

    assert.equal(steps, 12);
    assert.ok(peak > 0.06);
    assert.ok(contact && Math.abs(contact.z + 0.129) < 0.005);
  }
});

test("the nine baked tracks contain continuous rotations and the sprint loops cleanly", () => {
  const data = readFileSync(new URL("../public/movement.bin", import.meta.url));
  const frames = 37;
  const joints = 5;
  const stride = joints * 8;
  assert.equal(data.length, 9 * frames * stride);

  const rotation = (offset: number) =>
    new T.Quaternion(...[0, 2, 4, 6].map((byte) => data.readInt16LE(offset + byte) / 32_767));

  for (let clip = 0; clip < 9; clip += 1) {
    for (let joint = 0; joint < joints; joint += 1) {
      const start = clip * frames * stride + joint * 8;
      const first = rotation(start);
      let last = first;

      for (let frame = 0; frame < frames; frame += 1) {
        const pose = rotation(start + frame * stride);
        assert.ok(Math.abs(pose.length() - 1) < 0.0001);
        assert.ok(Math.abs(pose.dot(last)) > 0.92);
        last = pose;
      }

      if (clip === 0) {
        assert.deepEqual(first, last);
      }
    }
  }
});

const tracks = Float32Array.from(
  new Int16Array(
    Uint8Array.from(readFileSync(new URL("../public/movement.bin", import.meta.url))).buffer,
  ),
  (value) => value / 32_767,
);

const makeRig = (hero: number) => rig(new T.Scene(), 0, () => new T.Sprite(), hero, tracks);

const checkStride = (hero: number, dx: number, dz: number) => {
  const model = makeRig(hero);
  const fighter = { ...at(fresh().p, 0), x: 0, z: 0, dx, dz, fx: 0, fz: 1 };
  const speed = Math.hypot(dx, dz) / 5.6;
  const profile = gaitProfile(hero, speed, dz / 5.6, dx / 5.6);
  const samples = 80;
  const dt = profile.period / samples;
  const previous = model.bones.map(() => new T.Quaternion());
  const reference = model.bones.map(() => new T.Quaternion());

  const soles = [7, 12].map((i) => ({
    boot: at(model.bones, i),
    contact: new T.Vector3(),
    down: false,
    frames: 0,
  }));

  for (let j = 0; j <= samples * 5; j += 1) {
    fighter.z += dt * dz;
    fighter.x += dt * dx;
    model.draw(fighter, dt, j * dt);

    if (j < samples * 3) {
      continue;
    }

    for (const [i, bone] of model.bones.entries()) {
      const q = bone.quaternion;
      assert.ok(Number.isFinite(q.w) && Math.abs(q.length() - 1) < 0.00001);

      if (j > samples * 3) {
        assert.ok(
          q.angleTo(at(previous, i)) < 0.39,
          `${hero} ${bone.name} ${dx} ${dz} snapped ${j} ${q.angleTo(at(previous, i))}`,
        );
      }

      if (j === samples * 4) {
        at(reference, i).copy(q);
      }

      if (j === samples * 5) {
        assert.ok(q.angleTo(at(reference, i)) < 0.001, `${hero} ${bone.name} loop seam`);
      }

      at(previous, i).copy(q);
    }

    const upright = model.head.getWorldQuaternion(new T.Quaternion());
    assert.ok(upright.angleTo(new T.Quaternion()) < 0.14);

    for (const foot of soles) {
      const point = foot.boot.localToWorld(new T.Vector3(0, -0.095, 0.2));
      assert.ok(point.y > -0.003);

      if (point.y < 0.00001) {
        if (!foot.down) {
          foot.contact.copy(point);
        }

        assert.ok(point.distanceTo(foot.contact) < 0.01, `sliding ${hero} ${dx} ${dz}`);
        foot.frames += 1;
        foot.down = true;
      } else {
        foot.down = false;
      }
    }
  }

  for (const foot of soles) {
    assert.ok(foot.frames >= 19, `${hero} ${dx} ${dz} ${foot.frames} foot contacts`);
  }
};

test("full rig keeps both feet planted, head steady and each live gait loop continuous", () => {
  for (const hero of heroes.keys()) {
    checkStride(hero, 0, 1.18);
    checkStride(hero, 0, 5.6);
    checkStride(hero, 0, -5.6);
    checkStride(hero, 5.6, 0);
    checkStride(hero, -5.6, 0);

    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        checkStride(hero, x * 5.6 * Math.SQRT1_2, z * 5.6 * Math.SQRT1_2);
      }
    }
  }
});

test("cast transitions keep shoulders, elbows and wrists within their motion envelopes", () => {
  const origin = new T.Quaternion();

  for (const hero of heroes.keys()) {
    const model = makeRig(hero);
    const a = { ...at(fresh().p, 0), x: 0, z: 0, dz: 5.6, fx: 0, fz: 1 };
    const last = model.bones.map(() => new T.Quaternion());
    let deviation = 0;

    for (let j = 0; j < 240; j += 1) {
      if (j % 60 === 0) {
        model.play(at(["flare", "nova", "storm", "hit"], j / 60), 0.64);
      }

      a.z += a.dz / 60;
      model.draw(a, 1 / 60, j / 60);

      for (const [i, bone] of model.bones.entries()) {
        const q = bone.quaternion;

        if (j > 0) {
          assert.ok(q.angleTo(at(last, i)) < 0.65, `${hero} ${bone.name} snapped at ${j}`);
        }

        at(last, i).copy(q);

        if (bone.name === "wrist") {
          const angle = Math.abs(bone.rotation.z);
          deviation = Math.max(deviation, angle);
          assert.ok(angle <= limits.wrist + 0.001);
          assert.ok(Math.abs(bone.rotation.x) <= limits.flex + 0.001);
        }

        if (bone.name === "shoulder") {
          assert.ok(q.angleTo(origin) <= limits.shoulder + 0.001);
        }

        if (bone.name === "elbow") {
          const flex = new T.Vector3(0, -1, 0).applyQuaternion(q).angleTo(new T.Vector3(0, -1, 0));
          assert.ok(flex <= limits.elbow + 0.001);
        }

        if (bone.name === "knee") {
          assert.ok(q.angleTo(origin) <= T.MathUtils.degToRad(145) + 0.001);
        }
      }
    }

    assert.ok(deviation > 0.03);
  }
});

test("stopping mid-swing recovers from the solved ankle without a pop", () => {
  for (const [frames, dx, dz] of [
    [64, 0, -5.6],
    [91, 5.6, 0],
    [72, 0, 5.6],
  ] as const) {
    for (const hero of heroes.keys()) {
      const model = makeRig(hero);
      const a = { ...at(fresh().p, 0), fx: 0, fz: 1, dx, dz, x: 0, z: 0 };

      for (let j = 0; j < frames; j += 1) {
        a.z += dz / 60;
        a.x += dx / 60;
        model.draw(a, 1 / 60, j / 60);
      }

      const feet = [at(model.bones, 7), at(model.bones, 12)];
      const points = feet.map((b) => b.getWorldPosition(new T.Vector3()));
      model.draw({ ...a, dx: 0, dz: 0 }, 1 / 60, frames / 60);

      for (const [i, boot] of feet.entries()) {
        const delta = boot.getWorldPosition(new T.Vector3()).distanceTo(at(points, i));
        assert.ok(delta < 0.1, `${hero} moved ${delta} m on frame ${frames}`);
      }
    }
  }
});

test("lateral runs keep the knees apart and on their own side", () => {
  for (const hero of heroes.keys()) {
    for (const sign of [-1, 1]) {
      const model = makeRig(hero);
      const a = { ...at(fresh().p, 0), fx: 0, fz: 1, dx: 5.6 * sign, dz: 0 };
      const left = new T.Vector3();
      const right = new T.Vector3();
      const leftBoot = new T.Vector3();
      const rightBoot = new T.Vector3();
      const shin = new T.Line3(right, rightBoot);
      const sample = new T.Vector3();
      const nearest = new T.Vector3();

      for (let frame = 0; frame < 180; frame += 1) {
        a.x += a.dx / 60;
        model.draw(a, 1 / 60, frame / 60);
        at(model.bones, 6).getWorldPosition(left);
        at(model.bones, 11).getWorldPosition(right);
        at(model.bones, 7).getWorldPosition(leftBoot);
        at(model.bones, 12).getWorldPosition(rightBoot);

        for (let k = 0; k <= 20; k += 1) {
          sample.lerpVectors(left, leftBoot, k / 20);
          shin.closestPointToPoint(sample, true, nearest);
          assert.ok(nearest.distanceTo(sample) > 0.13, `${hero} shin clearance on frame ${frame}`);
        }

        assert.ok(right.x - left.x > 0.13, `${hero} crossed knees on frame ${frame}`);
      }
    }
  }
});

const sagittal = (bone: T.Bone) => {
  const direction = new T.Vector3(0, -1, 0).applyQuaternion(
    bone.getWorldQuaternion(new T.Quaternion()),
  );

  return T.MathUtils.radToDeg(Math.atan2(direction.z, -direction.y));
};

test("forward recovery folds the knee before the thigh peaks on each rig", () => {
  for (const hero of heroes.keys()) {
    const model = makeRig(hero);
    const runner = { ...at(fresh().p, 0), x: 0, z: 0, dx: 0, dz: 5.6, fx: 0, fz: 1 };
    const phase = movement(hero);
    let knee = 0;
    let thigh = 0;
    let fold = 0;
    let lift = 0;

    for (let frame = 0; frame < 240; frame += 1) {
      const { cycle, duty } = phase(runner, 1 / 60, frame / 60, 0);
      runner.z += 5.6 / 60;
      model.draw(runner, 1 / 60, frame / 60);

      if (frame < 120) {
        continue;
      }

      const swing = (((cycle + 0.5 + duty * 0.5) % 1) - duty) / (1 - duty);
      const upper = sagittal(at(model.bones, 5));
      const bend = upper - sagittal(at(model.bones, 6));

      if (bend > knee) {
        knee = bend;
        fold = swing;
      }

      if (upper > thigh) {
        thigh = upper;
        lift = swing;
      }

      const head = model.head.getWorldQuaternion(new T.Quaternion());
      assert.ok(head.angleTo(new T.Quaternion()) < T.MathUtils.degToRad(5));
    }

    assert.ok(knee > 92 && knee < 115, `fighter ${hero} knee flexion ${knee}`);
    assert.ok(thigh > 46 && thigh < 62, `fighter ${hero} thigh flexion ${thigh}`);
    assert.ok(fold > 0.38 && fold < 0.52, `fighter ${hero} knee timing ${fold}`);
    assert.ok(lift > 0.62 && lift < 0.78, `fighter ${hero} thigh timing ${lift}`);
  }
});

test("knees never lock straight and snap back, running or landing a jump", () => {
  const slant = 5.6 * Math.SQRT1_2;
  const dt = 1 / 120;

  for (const hero of heroes.keys()) {
    for (const [name, dx, dz, air] of [
      ["run", 0, 5.6, 0],
      ["retreat", 0, -5.6, 0],
      ["strafe left", 5.6, 0, 0],
      ["strafe right", -5.6, 0, 0],
      ["diagonal", slant, slant, 0],
      ["jump", 0, 0, jumpTime],
    ] as const) {
      const model = makeRig(hero);
      const a = { ...at(fresh().p, 0), dx, dz, fx: 0, fz: 1, x: 0, z: 0 };
      const knees = [at(model.bones, 6), at(model.bones, 11)];
      const last = knees.map(() => new T.Quaternion());

      for (let frame = 0; frame < 360; frame += 1) {
        if (frame === 120 && air > 0) {
          a.air = air;
          a.jumpCd = 1.25;
        }

        a.x += dx * dt;
        a.z += dz * dt;
        model.draw(a, dt, frame * dt);
        a.air = Math.max(0, a.air - dt);
        a.jumpCd = Math.max(0, a.jumpCd - dt);

        for (const [i, knee] of knees.entries()) {
          const rate = T.MathUtils.radToDeg(knee.quaternion.angleTo(at(last, i))) / dt;
          assert.ok(frame < 120 || rate < 1440, `${hero} ${name} ${knee.name} ${rate}°/s`);
          at(last, i).copy(knee.quaternion);
        }
      }
    }
  }
});
