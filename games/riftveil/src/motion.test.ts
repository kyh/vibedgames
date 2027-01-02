import { footfalls } from "./footfalls.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as T from "three";
import { jumpHeight, jumpTime } from "./arena.ts";
import { channels, sampleRate } from "./captures.ts";
import { readTakes } from "./retarget.ts";
import { castDuration } from "./casting.ts";
import { footwork, soles } from "./footwork.ts";
import { heroes, markDuration } from "./heroes.ts";
import { channel } from "./channel.ts";
import { boltFlight, handCast } from "./launch.ts";
import { invocation } from "./invocation.ts";
import { palmTrail } from "./palm-trail.ts";
import { bodyReaction, hitTime } from "./reaction.ts";
import { loadRoster } from "./roster.ts";
import { detailLayer, projectSilhouette, silhouetteLayer } from "./silhouette.ts";
import { at, fresh } from "./sim.ts";

// WARNING: Chromium tests the real textures. Node only exercises skinning and motion.
Object.assign(globalThis, {
  createImageBitmap: () => ({ height: 1, width: 1 }),
  self: globalThis,
});

const bytes = readFileSync(new URL("../public/roster.bin", import.meta.url));
const magic = readFileSync(new URL("../public/magic.bin", import.meta.url));
const roster = await loadRoster(Uint8Array.from(bytes).buffer, Uint8Array.from(magic).buffer);
const actor = (index: number) => at(roster, index)(new T.Scene(), 0, () => new T.Sprite());
const state = () => ({ ...at(fresh().p, 0), fx: 0, fz: 1, x: 0, z: 0 });

const isMesh: (node: T.Object3D) => node is T.Mesh = (node) => node instanceof T.Mesh;

const isSkin: (node?: T.Object3D) => node is T.SkinnedMesh = (node) =>
  node instanceof T.SkinnedMesh;

const mesh = (model: ReturnType<typeof actor>) => {
  const node = model.root.getObjectByProperty("isSkinnedMesh", true);
  assert.ok(isSkin(node));

  return node;
};

const point = (node: T.Object3D) => node.getWorldPosition(new T.Vector3());

const bonePosition = (model: ReturnType<typeof actor>, name: string) => {
  const node = model.root.getObjectByName(`mixamorig${name}`);
  assert.ok(node, name);

  return point(node);
};

const studies = readTakes(Uint8Array.from(magic).buffer);

test("the eight mocap recordings are complete and fit in 180 KiB", () => {
  assert.equal(studies.size, 8);
  assert.ok(magic.length < 180 * 1024);
  assert.throws(
    () => readTakes(Uint8Array.from(magic.subarray(0, -2)).buffer),
    /Incomplete motion capture/u,
  );
});

for (const [i, hero] of heroes.entries()) {
  test(`${hero.name} performs every capture, keeps the arena origin and returns to idle`, () => {
    const dt = 1 / sampleRate;
    const a = state();

    for (const [take, data] of studies) {
      const model = actor(i);
      const idle = actor(i);
      const origin = new T.Vector3();
      const bounds = new T.Box3();
      model.draw(a, 0, 0, true);
      idle.draw(a, 0, 0, true);
      model.study(take);
      let reach = -Infinity;
      let step = 0;

      for (let frame = 1; frame < data.length / channels + 23; frame += 1) {
        model.draw(a, dt, frame * dt, true);
        idle.draw(a, dt, frame * dt, true);
        const palm = bonePosition(model, "RightHand");
        bounds.expandByPoint(palm);
        reach = Math.max(reach, palm.y - point(model.head).y);
        step = Math.max(step, bonePosition(model, "Hips").distanceTo(bonePosition(idle, "Hips")));
        assert.ok(model.root.position.equals(origin));
      }

      assert.ok(bounds.getSize(origin).length() > 0.36, take);
      assert.ok(step > 0.03, take);

      if (take === "CastRaiseHand") {
        assert.ok(reach > 0.28);
      }

      for (const joint of ["Hips", "RightHand", "LeftToeBase", "Head"]) {
        assert.ok(
          bonePosition(model, joint).distanceTo(bonePosition(idle, joint)) < 0.002,
          `${take} ${joint}`,
        );
      }
    }
  });
}

test("switching motion studies blends from the visible pose and a shot reclaims the arm", () => {
  const model = actor(3);
  const a = state();
  model.draw(a, 0, 0);
  model.study("Blast");

  for (let i = 1; i <= 120; i += 1) {
    model.draw(a, 1 / 60, i / 60, true);
  }

  const hips = bonePosition(model, "Hips");
  model.study("Explode");
  model.draw(a, 1 / 60, 121 / 60, true);
  assert.ok(hips.distanceTo(bonePosition(model, "Hips")) < 0.035);
  model.study("");
  model.play("flare", castDuration("flare"));

  for (let i = 122; i <= 132; i += 1) {
    model.draw(a, 1 / 60, i / 60, true);
  }

  assert.ok(bonePosition(model, "RightHand").z > 0.45);
});

test("grounding corrects boot clearance vertically in world space on every rig", () => {
  for (const [i, { name }] of heroes.entries()) {
    const model = actor(i);
    const hips = model.root.getObjectByName("mixamorigHips");
    assert.ok(hips);
    const feet = footwork(model.root, name);
    const [toe, heel] = soles[name];

    const clearance = () =>
      Math.min(
        ...["Left", "Right"].flatMap((side) => [
          bonePosition(model, `${side}ToeBase`).y - toe,
          bonePosition(model, `${side}Foot`).y - heel,
        ]),
      );

    model.draw({ ...state(), x: 5, z: -3, fx: 0.6, fz: 0.8 }, 0, 0);

    for (const height of [0.2, -0.2]) {
      model.root.position.y = height;
      const start = point(hips);
      const gap = clearance();
      feet.ground(hips, 0.5);
      assert.ok(Math.abs(clearance() - 0.5 * gap) < 1e-6, name);
      feet.ground(hips, 1);
      assert.ok(Math.abs(clearance()) < 1e-6, name);
      const drift = point(hips).sub(start);
      assert.ok(Math.hypot(drift.x, drift.z) < 1e-6, name);
    }
  }
});

test("a planted cast always keeps a boot sole within three centimetres of the floor", () => {
  const a = state();
  const v = new T.Vector3();

  for (const [i, hero] of heroes.entries()) {
    const model = actor(i);
    const skin = mesh(model);
    model.root.updateMatrixWorld(true);
    const height = (id: number) => skin.getVertexPosition(id, v).applyMatrix4(skin.matrixWorld).y;

    const vertices = Array.from(
      { length: skin.geometry.getAttribute("position").count },
      (_, id) => id,
    ).filter((id) => height(id) < 0.085);

    model.draw(a, 0, 0, true);
    let time = 0;

    for (const action of ["nova", "storm"]) {
      const seconds = castDuration(action);
      model.play(action, seconds);

      for (let frame = 1; frame <= Math.ceil(seconds * 60); frame += 1) {
        time += 1 / 60;
        model.draw(a, 1 / 60, time, true);
        model.root.updateMatrixWorld(true);
        let floor = Infinity;

        for (const id of vertices) {
          floor = Math.min(floor, height(id));
        }

        assert.ok(Math.abs(floor) < 0.03, `${hero.name} ${action} frame ${frame} at ${floor} m`);
      }
    }
  }
});

test("all six rigs fit the game budget, share geometry and animate independently", () => {
  assert.equal(roster.length, heroes.length);
  assert.ok(bytes.length < 4 * 1024 * 1024);
  const geometries = new Set();

  for (const index of heroes.keys()) {
    const a = mesh(actor(index));
    const b = mesh(actor(index));
    assert.equal(a.geometry, b.geometry);
    assert.notEqual(a.skeleton, b.skeleton);
    assert.notEqual(a.skeleton.bones[0], b.skeleton.bones[0]);
    assert.equal(a.skeleton.bones.length, 52);
    assert.ok(a.geometry.index && a.geometry.index.count / 3 <= 30_000);
    geometries.add(a.geometry);
  }

  assert.equal(geometries.size, heroes.length);
});

for (const [i, hero] of heroes.entries()) {
  test(`${hero.name} stands on the floor and follows simulation movement`, () => {
    const model = actor(i);
    const a = state();
    model.draw(a, 0, 0);
    const bounds = new T.Box3().setFromObject(model.root, true);
    assert.ok(Math.abs(bounds.min.y) < 0.03);
    assert.ok(bounds.max.y > 1.5 && bounds.max.y < 1.9);
    const foot = model.root.getObjectByName("mixamorigLeftFoot");
    assert.ok(foot);
    const start = point(foot);
    let lift = 0;

    for (let j = 0; j < 120; j += 1) {
      a.dx = j < 40 ? 0 : 4;
      a.dz = j < 80 ? 5.6 : -4;
      a.x += a.dx / 60;
      a.z += a.dz / 60;
      a.dash = j >= 70 && j < 78 ? 0.1 : 0;
      a.air = j < 80 ? 0 : Math.max(0, jumpTime - (j - 80) / 60);
      model.draw(a, 1 / 60, j / 60);
      assert.deepEqual(model.root.position.toArray(), [a.x, jumpHeight(a.air), a.z]);
      assert.ok(Number.isFinite(point(model.head).y));

      if (j < 40) {
        lift = Math.max(lift, point(foot).y - start.y);
      }
    }

    assert.ok(lift > 0.12);
  });
  test(`${hero.name} relaxes the running grip to cast and returns to it`, () => {
    const model = actor(i);
    const a = { ...state(), dz: 5.6 };

    const hands = ["Left", "Right"].map((side) => {
      const wrist = model.root.getObjectByName(`mixamorig${side}Hand`);
      assert.ok(wrist);

      const joints = mesh(model).skeleton.bones.filter(
        (bone) => bone.name.startsWith(wrist.name) && bone !== wrist,
      );

      assert.equal(joints.length, 15);
      const bind = joints.map((joint) => joint.quaternion.clone());

      return () => {
        const angles = new T.Euler().setFromQuaternion(wrist.quaternion, "YXZ");
        assert.ok(Math.abs(angles.z) < 0.241 && Math.abs(angles.y) < 0.941);
        assert.ok(angles.x > -0.781 && angles.x < 0.321);
        const bends = joints.map((joint, j) => joint.quaternion.angleTo(at(bind, j)));
        assert.ok(Math.max(...bends) < 1.25);

        return bends.reduce((sum, bend) => sum + bend, 0);
      };
    });

    const advance = (frames: number) => {
      for (let j = 0; j < frames; j += 1) {
        model.draw(a, 1 / 60, j / 60, true);

        for (const hand of hands) {
          hand();
        }
      }

      return hands.map((hand) => hand());
    };

    const running = advance(60);

    for (const kind of ["flare", "storm", "nova"]) {
      model.play(kind, 0.6);
      const open = advance(12);
      const recovered = advance(32);

      for (const [side, curl] of running.entries()) {
        assert.ok(at(open, side) < 0.5 * curl);
        assert.ok(Math.abs(at(recovered, side) - curl) < 0.001);
      }
    }
  });
  test(`${hero.name} keeps knee deformation bounded through a stride`, () => {
    const model = actor(i);
    const skin = mesh(model);
    const { index } = skin.geometry;
    assert.ok(index);
    const a = { ...state(), dz: 5.6 };
    model.root.updateMatrixWorld(true);
    const knees = ["Left", "Right"].map((side) => bonePosition(model, `${side}Leg`));

    const vertex = (id: number) =>
      skin.getVertexPosition(id, new T.Vector3()).applyMatrix4(skin.matrixWorld);

    const bind = Array.from({ length: skin.geometry.getAttribute("position").count }, (_, id) =>
      vertex(id),
    );

    const band = new Map<number, T.Vector3>();

    for (const [j, p] of bind.entries()) {
      if (Math.abs(p.y - at(knees, Number(p.x < 0)).y) < 0.13) {
        band.set(j, p);
      }
    }

    const edges: { length: number; p: T.Vector3; q: T.Vector3 }[] = [];

    for (let j = 0; j < index.count; j += 1) {
      const start = index.getX(j);
      const end = index.getX(j % 3 === 2 ? j - 2 : j + 1);
      assert.ok(
        at(bind, start).distanceTo(at(bind, end)) < 0.22,
        "Stray triangle spanning body parts",
      );
      const p = band.get(start);
      const q = band.get(end);

      if (!p || !q || start >= end) {
        continue;
      }

      const length = p.distanceTo(q);

      if (length > 0.01) {
        edges.push({ length, p, q });
      }
    }

    assert.ok(edges.length > 100);
    const loose = hero.name === "Ren" || hero.name === "Sola";
    let stretched = 0;

    for (let frame = 0; frame < 60; frame += 1) {
      model.draw(a, 1 / 60, frame / 60, true);

      if (frame % 4 !== 0) {
        continue;
      }

      model.root.updateMatrixWorld(true);

      for (const [id, p] of band) {
        p.copy(vertex(id));
      }

      for (const { p, q, length } of edges) {
        const stretch = p.distanceTo(q) / length;
        assert.ok(stretch < 2, `Knee edge stretched ${stretch.toFixed(2)} times its bind length`);

        if (stretch > (loose ? 1.75 : 1.45)) {
          stretched += 1;
        }
      }
    }

    assert.ok(stretched / (edges.length * 15) < 0.005);
  });
  test(`${hero.name} casts and takes damage without interrupting the stride`, () => {
    const reference = actor(i);
    const model = actor(i);
    const a = { ...state(), dz: 5.6 };
    const hand = (m: typeof model) => bonePosition(m, "RightHand");
    const foot = (m: typeof model) => bonePosition(m, "LeftFoot");

    for (const kind of ["flare", "storm", "nova", "hit"]) {
      model.play(kind, 0.6);
      let change = 0;

      for (let j = 0; j < 50; j += 1) {
        if (j === 10 && kind !== "hit") {
          model.play("hit", 0.2);
        }

        reference.draw(a, 1 / 60, j / 60, true);
        model.draw(a, 1 / 60, j / 60, true);
        assert.ok(foot(reference).distanceTo(foot(model)) < 0.0001);

        if (j > 22 || kind === "hit") {
          change = Math.max(change, hand(reference).distanceTo(hand(model)));
        }
      }

      assert.ok(change > 0.02, kind);
      assert.ok(hand(reference).distanceTo(hand(model)) < 0.0001);
    }
  });
  test(`${hero.name} recoils along the push, braces and recovers while strafing`, () => {
    const a = { ...state(), fx: 0.8, fz: -0.6, dx: 3, dz: 4 };
    const reference = actor(i);
    const light = actor(i);
    const heavy = actor(i);
    const opposite = actor(i);
    const offset = (m: typeof light) => point(m.head).x - point(reference.head).x;

    for (let frame = -120; frame < 60; frame += 1) {
      if (frame === 0) {
        light.play("hit", hitTime, undefined, { pushX: 7 });
        heavy.play("hit", hitTime, undefined, { pushX: 32 });
        opposite.play("hit", hitTime, undefined, { pushX: -32 });
      }

      for (const m of [reference, light, heavy, opposite]) {
        m.draw(a, 1 / 120, frame / 120, true);
      }

      if (frame === 11) {
        assert.ok(offset(light) > 0.08);
        assert.ok(offset(heavy) > 1.25 * offset(light));
        assert.ok(offset(opposite) < -0.14);
      } else if (frame === 29) {
        assert.ok(offset(heavy) < -0.015);
        assert.ok(offset(opposite) > 0.015);
      }
    }

    for (const m of [light, heavy, opposite]) {
      assert.ok(point(m.head).distanceTo(point(reference.head)) < 0.0001);
    }
  });
  test(`${hero.name} can release a bolt through an airborne hit`, () => {
    const a = { ...state(), fx: 0.8, fz: -0.6, dx: 3, dz: 4 };
    const reference = actor(i);
    const model = actor(i);

    for (let frame = -60; frame < 60; frame += 1) {
      if (frame === -18) {
        a.air = jumpTime;
      } else if (frame === 0) {
        reference.play("flare", 0.44);
        model.play("flare", 0.44);
        model.play("hit", hitTime, undefined, { pushZ: -32 });
      }

      a.air = Math.max(0, a.air - 1 / 120);
      reference.draw(a, 1 / 120, frame / 120, true);
      model.draw(a, 1 / 120, frame / 120, true);
      assert.ok(
        bonePosition(model, "LeftFoot").distanceTo(bonePosition(reference, "LeftFoot")) < 0.0001,
      );

      if (frame === 11) {
        const hand = bonePosition(model, "RightHand");
        assert.ok(hand.x * a.fx + hand.z * a.fz > 0.5);
        assert.ok(point(reference.head).z - point(model.head).z > 0.08);
      }
    }
  });
}

test("knees never lock straight and snap back, running or landing a jump", () => {
  const slant = 5.6 * Math.SQRT1_2;
  const dt = 1 / 120;

  for (const [index, hero] of heroes.entries()) {
    for (const [name, dx, dz, air] of [
      ["run", 0, 5.6, 0],
      ["retreat", 0, -5.6, 0],
      ["strafe left", 5.6, 0, 0],
      ["strafe right", -5.6, 0, 0],
      ["diagonal", slant, slant, 0],
      ["jump", 0, 0, jumpTime],
    ] as const) {
      const model = actor(index);
      const a = { ...state(), dx, dz };

      const knees = ["mixamorigLeftLeg", "mixamorigRightLeg"].map((joint) => {
        const knee = model.root.getObjectByName(joint);
        assert.ok(knee instanceof T.Bone, joint);

        return knee;
      });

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
          assert.ok(frame < 120 || rate < 1440, `${hero.name} ${name} ${knee.name} ${rate}°/s`);
          at(last, i).copy(knee.quaternion);
        }
      }
    }
  }
});

test("the release hand aims down the shot line even when strafing", () => {
  for (const [i, hero] of heroes.entries()) {
    for (const [dx, dz] of [
      [0, 0],
      [0, 5.6],
      [-5.6, 0],
      [5.6, 0],
    ] as const) {
      const a = { ...state(), dx, dz };
      const model = actor(i);

      for (let frame = -240; frame < 16; frame += 1) {
        if (frame === 0) {
          model.play("flare", 0.44);
        }

        model.draw(a, 1 / 120, frame / 120, true);

        if (frame === 11 || frame === 15) {
          const palm = bonePosition(model, "RightHand");
          assert.ok(
            palm.z > 0.5 && Math.abs(palm.x) < 0.3,
            `${hero.name} ${dx},${dz} cast frame ${frame + 1} ${palm.toArray().join(",")}`,
          );
        }
      }
    }
  }
});

test("a second lift carries the rig through the apex without a height reset", () => {
  for (const i of heroes.keys()) {
    const a = { ...state(), air: jumpTime / 2 };
    const model = actor(i);
    model.draw(a, 0, 0);
    const { y } = model.root.position;
    const hip = bonePosition(model, "Hips");
    a.airStart = y;
    a.doubleJumped = true;
    a.air = jumpTime;
    model.draw(a, 1 / 120, 1 / 120);
    assert.ok(Math.abs(model.root.position.y - y) < 1e-5);
    assert.ok(Math.abs(bonePosition(model, "Hips").y - hip.y) < 0.1);
    a.air = jumpTime / 2;
    model.draw(a, 1 / 120, jumpTime / 2);
    assert.ok(model.root.position.y > y + 0.7);
  }
});

test("chaining spells mid-stride keeps all 52 joints within the rotation budget", () => {
  const dt = 1 / 120;

  for (const [i, hero] of heroes.entries()) {
    const a = { ...state(), dz: 5.6 };
    const model = actor(i);
    const { bones } = mesh(model).skeleton;
    const last = bones.map(() => new T.Quaternion());

    for (let frame = -120; frame < 144; frame += 1) {
      if (frame === 0 || frame === 64) {
        model.play("flare", 0.44);
      } else if (frame === 15) {
        model.play("nova", 0.82);
      } else if (frame === 32) {
        model.play("storm", 0.82);
      } else if (frame === 52) {
        model.play("hit", 0.24);
      }

      model.draw(a, dt, frame * dt, true);

      for (const [j, bone] of bones.entries()) {
        const rate = T.MathUtils.radToDeg(bone.quaternion.angleTo(at(last, j))) / dt;
        assert.ok(frame < 0 || rate < 1440, `${hero.name} ${bone.name} ${rate}°/s`);
        at(last, j).copy(bone.quaternion);
      }
    }
  }
});

test("walk, run and retreat keep each planted toe within two centimetres of contact", () => {
  for (const [i, hero] of heroes.entries()) {
    for (const dz of [1.5, 5.6, -5.6]) {
      const a = { ...state(), dz };
      const model = actor(i);
      const period = model.cycle(Math.abs(dz), dz < 0);
      const frames = Math.round(period * 240);
      const dt = period / frames;

      const tracks = ["LeftToeBase", "RightToeBase"].map((name) => ({
        name,
        samples: new Array<T.Vector3>(),
      }));

      for (let frame = -Math.ceil(2 / dt); frame <= frames; frame += 1) {
        a.z += dz * dt;
        model.draw(a, dt, frame * dt);

        if (frame >= 0) {
          for (const { samples, name } of tracks) {
            samples.push(bonePosition(model, name));
          }
        }
      }

      for (const { samples, name } of tracks) {
        const floor = Math.min(...samples.map((toe) => toe.y));
        let origin: T.Vector3 | undefined;
        let contacts = 0;

        for (const toe of samples) {
          if (toe.y > floor + 0.004) {
            origin = undefined;
            continue;
          }

          contacts += 1;
          origin ??= toe;
          const drift = Math.hypot(toe.x - origin.x, toe.z - origin.z);
          assert.ok(drift < 0.02, `${hero.name} ${name} slipped ${drift} m at ${dz} m/s`);
        }

        assert.ok(contacts >= 2);
      }
    }
  }
});

test("pushing against cover stops the feet even with sustained movement input", () => {
  const model = actor(0);
  const a = { ...state(), dz: 5.6 };

  for (let j = 0; j < 120; j += 1) {
    a.z += j < 60 ? a.dz / 60 : 0;
    model.draw(a, 1 / 60, j / 60);
  }

  const toe = bonePosition(model, "LeftToeBase");

  for (let j = 120; j < 150; j += 1) {
    model.draw(a, 1 / 60, j / 60);
    assert.ok(bonePosition(model, "LeftToeBase").distanceTo(toe) < 0.03);
  }
});

test("landing compresses the legs after the feet plant, then recovers", () => {
  for (const i of heroes.keys()) {
    const model = actor(i);
    const a = state();
    const dt = jumpTime / 80;

    for (let frame = 0; frame <= 80; frame += 1) {
      a.air = (80 - frame) * dt;
      model.draw(a, dt, frame * dt);
    }

    const contact = bonePosition(model, "Hips").y;
    const toe = bonePosition(model, "LeftToeBase");

    for (let frame = 81; frame <= 86; frame += 1) {
      model.draw(a, dt, frame * dt);
    }

    const low = bonePosition(model, "Hips").y;
    assert.ok(contact - low > 0.05);
    assert.ok(Math.abs(bonePosition(model, "LeftToeBase").y - toe.y) < 0.015);

    for (let frame = 87; frame <= 98; frame += 1) {
      model.draw(a, dt, frame * dt);
    }

    assert.ok(bonePosition(model, "Hips").y - low > 0.04);
  }
});

test("a chained cast starts from the visible pose and still reaches the new release", () => {
  for (const i of heroes.keys()) {
    const model = actor(i);
    const a = state();
    const dt = 1 / 120;
    model.draw(a, 0, 0);
    model.play("nova", 0.82);

    for (let j = 1; j <= 29; j += 1) {
      model.draw(a, dt, j * dt);
    }

    const hip = bonePosition(model, "Hips");
    const head = point(model.head);
    model.play("storm", 0.82);
    model.draw(a, dt, 30 * dt);
    assert.ok(hip.distanceTo(bonePosition(model, "Hips")) < 0.02);
    assert.ok(head.distanceTo(point(model.head)) < 0.02);

    for (let j = 31; j <= 53; j += 1) {
      model.draw(a, dt, j * dt);
    }

    assert.ok(bonePosition(model, "RightHand").y > point(model.head).y + 0.2);
  }
});

test("the two-hand blast holds a bent leading arm above the trailing hand", () => {
  for (const [i, hero] of heroes.entries()) {
    if (hero.name !== "Cael" && hero.name !== "Sola") {
      continue;
    }

    const model = actor(i);
    const a = state();
    model.draw(a, 0, 0);
    model.play("nova", 0.82);

    for (let frame = 1; frame <= 43; frame += 1) {
      model.draw(a, 1 / 120, frame / 120);

      if (frame === 25 || frame === 43) {
        const right = bonePosition(model, "RightHand");
        const left = bonePosition(model, "LeftHand");
        const elbow = bonePosition(model, "RightForeArm");
        const shoulder = bonePosition(model, "RightArm");
        assert.ok(right.y - left.y > 0.2 && right.z - left.z > 0.3);
        assert.ok(right.sub(elbow).angleTo(elbow.sub(shoulder)) > 0.6);
      }
    }
  }
});

test("the palm streak meets the live projectile even after a turn and ends on contact", () => {
  const model = actor(0);
  const a = { ...state(), x: 2, z: 1 };
  model.draw(a, 0, 0);
  model.play("flare", 0.44);
  a.fx = 0.6;
  a.fz = 0.8;
  model.draw(a, 0.07, 0.07);
  const target = new T.Vector3(2, 1.12, 2.54);
  model.connect(target);

  const bridge = model.root.children.find((child) => child instanceof T.Mesh && child.visible);
  assert.ok(bridge);
  const tip = bridge.localToWorld(new T.Vector3(0, 0, 1));
  assert.ok(tip.distanceTo(target) < 1e-5);
  assert.ok(point(bridge).distanceTo(bonePosition(model, "RightHand")) < 0.12);
  model.draw(a, 0.016, 0.086);
  assert.equal(bridge.visible, false);
});

test("a palm trail keeps its world path, tapers at high refresh rates and breaks on teleport", () => {
  const root = new T.Group();
  const draw = palmTrail(root, new T.Color(0xaf_ff_f3));
  const strip = at(root.children, 0);
  assert.ok(isMesh(strip));
  const { geometry } = strip;
  const palm = new T.Vector3();

  for (let i = 0; i < 60; i += 1) {
    root.position.x = i / 60;
    draw(palm.set(i / 60, 1, 0), i / 240, 0.2);
  }

  assert.ok(strip.visible && geometry.drawRange.count > 6);
  const lastVertex = geometry.drawRange.count / 3;
  const x = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  assert.ok(Math.abs(x.getX(0) - palm.x) < 1e-5);
  assert.ok(x.getX(lastVertex) < palm.x - 0.4);
  assert.equal(uv.getX(lastVertex), 1);
  draw(palm.set(6, 1, 0), 0.26, 0.2);
  assert.equal(strip.visible, false);
  draw(palm.set(6.1, 1, 0), 0.27, 0.2);
  assert.equal(strip.visible, true);
  draw(palm, 0.28, 0);
  assert.equal(strip.visible, false);
});

test("the face follows the aim direction through an idle cycle and lateral strides", () => {
  const aim = new T.Vector3(0.8, 0, -0.6);
  const gaze = new T.Vector3();

  for (const [i, hero] of heroes.entries()) {
    for (const velocity of [0, 5.6, -5.6]) {
      const model = actor(i);

      const a = {
        ...state(),
        fx: aim.x,
        fz: aim.z,
        dx: -aim.z * velocity,
        dz: aim.x * velocity,
      };

      const cycle = model.cycle(Math.abs(velocity));

      for (let j = -60; j <= cycle * 60; j += 1) {
        model.draw(a, 1 / 60, j / 60, true);

        if (j >= 0) {
          model.head.getWorldDirection(gaze);
          assert.ok(T.MathUtils.radToDeg(gaze.angleTo(aim)) < 12, hero.name);
        }
      }
    }
  }
});

test("chill tucks the arms, burn pulls a shoulder back and shock lifts the hands", () => {
  for (const [i, hero] of heroes.entries()) {
    const a = state();
    const reference = actor(i);
    const cold = actor(i);
    const fire = actor(i);
    const shock = actor(i);
    const effects = [cold, fire, shock];

    for (let frame = -10; frame <= 35; frame += 1) {
      const time = frame / 60;
      const active = frame >= 0 && frame < 12;
      reference.draw(a, 1 / 60, time);
      cold.draw(active ? { ...a, chill: 1.5 - time } : a, 1 / 60, time);
      fire.draw(active ? { ...a, burn: 1 - time, burnTick: time } : a, 1 / 60, time);
      shock.draw(active ? { ...a, shock: 2 - time } : a, 1 / 60, time);

      for (const model of effects) {
        const toe = bonePosition(model, "LeftToeBase");
        assert.ok(toe.distanceTo(bonePosition(reference, "LeftToeBase")) < 0.0001);
      }

      if (frame === 4) {
        const palm = bonePosition(reference, "RightHand");
        assert.ok(palm.y > bonePosition(cold, "RightHand").y + 0.04, hero.name);
        assert.ok(point(fire.head).distanceTo(point(reference.head)) > 0.045, hero.name);
        assert.ok(bonePosition(shock, "RightHand").y > palm.y + 0.09, hero.name);
      }
    }

    for (const model of effects) {
      const hand = bonePosition(model, "RightHand");
      assert.ok(hand.distanceTo(bonePosition(reference, "RightHand")) < 0.0001);
    }
  }
});

test("the casting arm follows through after release while the free arm counterbalances", () => {
  for (const i of heroes.keys()) {
    const model = actor(i);
    const a = { ...state(), dz: 5.6 };

    for (let j = -120; j < 24; j += 1) {
      if (j === 0) {
        model.play("flare", 0.44);
      }

      model.draw(a, 1 / 120, j / 120, true);
    }

    const right = bonePosition(model, "RightHand");
    const left = bonePosition(model, "LeftHand");
    assert.ok(right.y > left.y + 0.3);
    assert.ok(right.z > left.z + 0.64);
  }
});

test("the ground cast steps out, plants the rear toe and sinks into the downswing", () => {
  for (const [i, hero] of heroes.entries()) {
    for (const hz of [30, 144]) {
      const model = actor(i);
      const a = state();
      const dt = 1 / hz;

      for (let j = -hz; j < 0; j += 1) {
        model.draw(a, dt, j * dt);
      }

      const pivot = bonePosition(model, "RightToeBase");
      const step = bonePosition(model, "LeftToeBase");
      let lift = 0;
      let apex = 0;
      let low = Infinity;
      model.play("storm", castDuration("storm"));

      for (let j = 1; j * dt < 0.86; j += 1) {
        const t = j * dt;
        model.draw(a, dt, t);
        const rear = bonePosition(model, "RightToeBase");
        const front = bonePosition(model, "LeftToeBase");
        const drift = Math.hypot(rear.x - pivot.x, rear.z - pivot.z);
        assert.ok(drift < 0.02, `${hero.name} moved the rear toe ${drift} at ${hz} Hz`);

        if (t < 0.16) {
          lift = Math.max(lift, front.y - step.y);
        }

        if (t >= 0.2 && t <= 0.44) {
          apex = Math.max(apex, bonePosition(model, "Hips").y);
          assert.ok(front.x > step.x + 0.16);
          assert.ok(bonePosition(model, "RightHand").y > point(model.head).y + 0.25);
        }

        if (t >= 0.6 && t <= 0.64) {
          low = Math.min(low, bonePosition(model, "Hips").y);
          assert.ok(bonePosition(model, "RightHand").y < point(model.head).y - 0.15);
        }
      }

      assert.ok(lift > 0.085 && apex - low > 0.18, hero.name);
    }
  }
});

test("a running jump extends a leg on takeoff and compresses over the landing foot", () => {
  for (const [i, hero] of heroes.entries()) {
    const model = actor(i);
    const a = { ...state(), dz: 5.6 };
    const dt = jumpTime / 80;

    const knees = ["LeftLeg", "RightLeg"].map((side) => {
      const joint = model.root.getObjectByName(`mixamorig${side}`);
      assert.ok(joint);

      return joint.quaternion;
    });

    const neutral = new T.Quaternion();
    let reach = Infinity;
    let contact = 0;
    let foot = 0;

    for (let j = -250; j <= 88; j += 1) {
      a.air = j < 0 ? 0 : Math.max(0, (80 - j) * dt);
      a.z += a.dz * dt;
      model.draw(a, dt, j * dt);

      if (j >= 0 && j < 12) {
        reach = Math.min(reach, ...knees.map((rotation) => rotation.angleTo(neutral)));
      }

      if (j === 80) {
        contact = bonePosition(model, "Hips").y;
        foot = bonePosition(model, "LeftToeBase").y;
      }
    }

    assert.ok(reach < 0.42, hero.name);
    assert.ok(contact - bonePosition(model, "Hips").y > 0.1, hero.name);
    assert.ok(Math.abs(foot - bonePosition(model, "LeftToeBase").y) < 0.04, hero.name);

    for (let j = 89; j <= 106; j += 1) {
      a.z += a.dz * dt;
      model.draw(a, dt, j * dt);

      if (j >= 98) {
        const lead = bonePosition(model, "LeftToeBase");
        const rear = bonePosition(model, "RightToeBase");
        assert.ok(lead.x - rear.x > 0.32, `${hero.name} narrowed the recovery step`);
      }
    }
  }
});

test("an abrupt aim reversal turns through the intermediate poses at different frame rates", () => {
  for (const hz of [30, 60, 144]) {
    const model = actor(0);
    const a = state();
    const dt = 1 / hz;
    model.draw(a, 0, 0);
    a.fz = -1;
    const previous = model.root.quaternion.clone();

    for (let frame = 1; frame <= hz / 2; frame += 1) {
      model.draw(a, dt, frame * dt);
      assert.ok(previous.angleTo(model.root.quaternion) <= 18.01 * dt);
      previous.copy(model.root.quaternion);
    }

    assert.ok(model.root.getWorldDirection(new T.Vector3()).z < -0.999);
  }
});

test("linked shots plant the back toe, release on aim and alternate their follow-through", () => {
  for (const [i, hero] of heroes.entries()) {
    for (const hz of [30, 144]) {
      const model = actor(i);
      const a = state();
      const dt = 1 / hz;
      let time = 0;

      const advance = () => {
        time += dt;
        model.draw(a, dt, time);
      };

      for (let j = 0; j < hz; j += 1) {
        advance();
      }

      const shoot = (interval: number) => {
        const seconds = castDuration("flare");
        const start = bonePosition(model, "RightToeBase");
        const release = model.release("flare", seconds);
        assert.ok(Math.abs(release - 0.101) < 0.001);
        let height = 0;
        model.play("flare", seconds);

        for (let j = 1; j <= Math.ceil(hz * interval); j += 1) {
          advance();
          const t = j * dt;

          if (t <= 0.4) {
            const toe = bonePosition(model, "RightToeBase").sub(start);
            assert.ok(Math.hypot(toe.x, toe.z) < 0.02, `${hero.name} rear toe at ${t}`);
          }

          if (j === Math.round(release * hz)) {
            const hand = bonePosition(model, "RightHand");
            assert.ok(hand.z > 0.5 && Math.abs(hand.x) < 0.3, hero.name);
          }

          if (j === Math.round(0.28 * hz)) {
            height = bonePosition(model, "RightHand").y;
          }
        }

        return height;
      };

      const lead = shoot(hero.spells[0].cooldown);
      const follow = shoot(1.8);
      const reset = shoot(1.8);
      const opening = shoot(0.45);
      assert.ok(Math.abs(lead - follow) > 0.33, hero.name);
      assert.ok(Math.abs(reset - opening) < 0.16, hero.name);
    }
  }
});

test("a dodge bends both elbows around their animated local axes", () => {
  const a = { ...state(), dz: 5.6, chill: 0.45 };
  const dodge = { x: 0, z: 1, lead: 1, plant: 0, hold: 1, lean: 1, stretch: 1, load: 1 };

  for (const cast of [0, 0.5, 1]) {
    const model = actor(0);
    model.draw(a, 1 / 60, 0);
    const reaction = bodyReaction(model.root, new T.AnimationClip());

    const elbows = ["Left", "Right"].map((side) => {
      const elbow = model.root.getObjectByName(`mixamorig${side}ForeArm`);
      assert.ok(elbow);

      return { elbow, start: elbow.quaternion.clone() };
    });

    reaction.pose(1 / 60, a, cast, dodge);

    for (const [i, { elbow, start }] of elbows.entries()) {
      const delta = start.invert().multiply(elbow.quaternion);
      assert.ok(Math.hypot(delta.x, delta.y) < 1e-6);
      const bend = 2 * Math.atan2(delta.z, delta.w);
      assert.ok(Math.abs(bend - (i === 0 ? 0.29 : -0.59) * (1 - cast)) < 1e-6);
    }
  }
});

test("dodges lower the hips over a split stride and recover in every direction", () => {
  for (const [i, hero] of heroes.entries()) {
    for (const [dx, dz] of [
      [0, 1],
      [0, -1],
      [1, 0],
      [-1, 0],
    ] as const) {
      const model = actor(i);
      const a = state();
      const dt = 1 / 60;
      model.draw(a, 0, 0);
      const high = bonePosition(model, "Hips").y;

      for (let frame = 0; frame < 10; frame += 1) {
        model.draw({ ...a, dx, dz, dash: 0.17 - frame * dt }, dt, frame * dt, true);
      }

      const split = bonePosition(model, "LeftToeBase").sub(bonePosition(model, "RightToeBase"));
      assert.ok(Math.hypot(split.x, split.z) > 0.86, hero.name);
      assert.ok(high - bonePosition(model, "Hips").y > 0.19, hero.name);

      for (let frame = 10; frame < 42; frame += 1) {
        model.draw(a, dt, frame * dt, true);
      }

      assert.ok(Math.abs(high - bonePosition(model, "Hips").y) < 0.08, hero.name);
    }
  }
});

test("firing a bolt kicks the wrist up and the shoulder back after release", () => {
  for (const [i, hero] of heroes.entries()) {
    for (const hz of [30, 60, 144]) {
      const model = actor(i);
      const a = state();
      const dt = 1 / hz;
      const seconds = castDuration("flare");
      const release = model.release("flare", seconds);
      let frame = 0;

      const advance = (until: number) => {
        while (frame < Math.round(until * hz)) {
          frame += 1;
          model.draw(a, dt, frame * dt);
        }

        return {
          palm: bonePosition(model, "RightHand"),
          shoulder: bonePosition(model, "RightArm"),
        };
      };

      model.draw(a, 0, 0);
      model.play("flare", seconds);
      const extended = advance(release + 0.016);
      const kicked = advance(release + 0.089);
      assert.ok(extended.palm.z - kicked.palm.z > 0.08, hero.name);
      assert.ok(kicked.palm.y - extended.palm.y > 0.13, hero.name);
      assert.ok(extended.shoulder.z - kicked.shoulder.z > 0.04, hero.name);
    }
  }
});

test("an offensive burst recoils and settles while the same gesture for Mend stays steady", () => {
  for (const i of heroes.keys()) {
    const burst = actor(i);
    const heal = actor(i);
    const a = state();

    for (const [figure, kind] of [
      [burst, "nova"],
      [heal, "mend"],
    ] as const) {
      figure.draw(a, 0, 0);
      figure.play(kind, castDuration(kind));
    }

    const release = burst.release("nova", castDuration("nova"));
    let kick = 0;

    for (let frame = 1; frame <= 72; frame += 1) {
      const t = frame / 120;
      burst.draw(a, 1 / 120, t);
      heal.draw(a, 1 / 120, t);
      const recoil = point(heal.head).sub(point(burst.head));

      if (t <= release || t > release + 0.32) {
        assert.ok(recoil.length() < 0.001);
      }

      if (recoil.z > 0.03) {
        kick = Math.max(kick, recoil.length());
      }
    }

    assert.ok(kick > 0.06);
  }
});

test("overhead casts keep the wrist high until the downswing for each mark", () => {
  const a = state();

  for (const [i, hero] of heroes.entries()) {
    const model = actor(i);

    for (const kind of ["storm", "vortex", "meteor"]) {
      const duration = castDuration("storm", kind);
      const impact = markDuration(kind);
      model.draw(a, 0, 0);
      model.play("storm", duration);
      const height = () => bonePosition(model, "RightHand").y - point(model.head).y;

      for (let n = 1; n <= Math.ceil((duration + 0.05) * 60); n += 1) {
        const t = n / 60;
        model.draw(a, 1 / 60, t);

        if (t >= 0.25 && t < impact - 0.19) {
          assert.ok(height() > 0.2, `${hero.name} lowered the hand early for ${kind} at ${t}`);
        }

        if (n === Math.ceil(impact * 60)) {
          assert.ok(height() < -0.15, `${hero.name} missed the ${kind} impact`);
        }
      }
    }
  }
});

test("palm light follows the hand, dims with reduced motion and clears on an interrupted cast", () => {
  const root = new T.Group();
  const glow = channel(root, new T.Color(0xff_22_00), 1);
  const hand = new T.Vector3(2, 1.45, 6);
  glow.begin("flare", "magic_1h_sweep", castDuration("flare"));
  glow.draw(hand, 0.09, 1, false);
  const peak = glow.radiance.r;
  assert.ok(peak > 1 && glow.radiance.g < peak && glow.radiance.b === 0);
  hand.x += 1;
  glow.draw(hand, 0.09, 1, true);
  assert.ok(glow.light.equals(hand));
  assert.ok(glow.radiance.r > 0 && glow.radiance.r < peak / 2);
  glow.draw(hand, 0.11, 0, false);
  assert.equal(glow.radiance.r, 0);
  assert.equal(at(root.children, 0).visible, false);
});

test("the arc leaves the raised palm and does not follow the caster after a blink", () => {
  for (const kind of ["storm", "vortex", "meteor"] as const) {
    const root = new T.Group();
    root.position.set(-1, 0.045, 4);
    const send = invocation(root, 0x90_e7_ff, kind);
    const trail = at(root.children, 0);
    const duration = markDuration(kind);
    const hand = new T.Vector3(1, 2.4, 2);
    send(hand, 0.1, duration, false);
    assert.equal(trail.visible, false);
    send(hand, 0.225, duration, false);
    assert.ok(trail.visible && isMesh(trail) && trail.material instanceof T.ShaderMaterial);
    const origin: unknown = trail.material.uniforms.origin?.value;
    assert.ok(origin instanceof T.Vector3);
    const expected = hand.clone().sub(root.position);
    assert.ok(origin.distanceTo(expected) < 1e-6);
    send(hand.set(7, 1, 3), 0.3, duration, false);
    assert.ok(origin.distanceTo(expected) < 1e-6);
    send(hand, duration, duration, false);
    assert.equal(trail.visible, false);
  }
});

test("landing and dash trails stay at the supporting boot and clear on reset", () => {
  const scene = new T.Scene();
  const feet = { left: new T.Vector3(-0.18, 0.041, 0.25), right: new T.Vector3(0.15, 0.19, -0.41) };
  const marks = footfalls(scene, feet, { value: 14 }, 0x77_ee_ff);
  const a = state();
  const effect = at(scene.children, 0);
  assert.ok(isMesh(effect) && effect.material instanceof T.ShaderMaterial);

  const stamps: unknown = effect.material.uniforms.stamp?.value;
  assert.ok(Array.isArray(stamps));
  const stamp: unknown = stamps[0];
  assert.ok(stamp instanceof T.Vector4);

  const tick = () => {
    marks.draw(a, 1 / 60, false);
  };

  tick();
  assert.equal(effect.visible, false);
  a.air = 0.021;
  a.doubleJumped = true;
  tick();
  assert.equal(effect.visible, false);
  a.air = 0;
  a.doubleJumped = false;
  tick();
  assert.equal(effect.visible, true);
  assert.equal(stamp.x, feet.left.x);
  assert.equal(stamp.y, feet.left.z);
  assert.ok(stamp.w > 1);
  feet.left.z = 2;
  a.z = 0.1;
  tick();
  assert.equal(stamp.y, 0.25);

  for (let j = 0; j < 30; j += 1) {
    tick();
  }

  assert.equal(effect.visible, false);
  a.dash = 0.01;
  tick();
  assert.equal(effect.visible, false);
  a.dash = 0;
  tick();
  assert.equal(effect.visible, true);
  marks.clear();
  tick();
  assert.equal(effect.visible, false);
});

test("running dust needs actual foot contact and honors the reduced motion setting", () => {
  const scene = new T.Scene();
  const feet = { left: new T.Vector3(0, 0.25, 0), right: new T.Vector3(0, 0.28, 0) };
  const marks = footfalls(scene, feet, { value: 14 }, 0x77_ee_ff);
  const effect = at(scene.children, 0);
  const a = { ...state(), dz: 5.6 };

  for (const quiet of [true, false]) {
    marks.clear();
    feet.left.y = 0.25;
    marks.draw(a, 1 / 60, quiet);
    a.z += 0.095;
    marks.draw(a, 1 / 60, quiet);
    assert.equal(effect.visible, false);
    feet.left.y = 0.05;
    a.z += 0.095;
    marks.draw(a, 1 / 60, quiet);
    assert.equal(effect.visible, !quiet);
    a.x += 5;
    marks.draw(a, 1 / 60, quiet);
    assert.equal(effect.visible, false);
  }
});

test("a standing landing keeps the supporting toe in place while the front boot steps out", () => {
  for (const [i, hero] of heroes.entries()) {
    const model = actor(i);
    const a = state();

    for (let frame = 0; frame <= 80; frame += 1) {
      a.air = jumpTime * (1 - frame / 80);
      model.draw(a, jumpTime / 80, (frame * jumpTime) / 80);
    }

    const rear = bonePosition(model, "RightToeBase");
    const front = bonePosition(model, "LeftToeBase");
    let lift = 0;

    for (let n = 1; n <= 25; n += 1) {
      model.draw(a, 1 / 120, jumpTime + n / 120);
      const drift = bonePosition(model, "RightToeBase").sub(rear);
      assert.ok(Math.hypot(drift.x, drift.z) < 0.024, hero.name);
      lift = Math.max(lift, bonePosition(model, "LeftToeBase").y - front.y);
    }

    assert.ok(lift > 0.08, hero.name);
  }
});

for (const [hero, { name, spells }] of heroes.entries()) {
  test(`${name} launches from the animated palm and leaves a fixed origin while jumping and turning`, () => {
    for (const hz of [30, 60, 144]) {
      const model = actor(hero);
      const a = state();
      const duration = castDuration("flare");
      const release = model.release("flare", duration);
      const count = spells[0].kind === "salvo" ? 3 : 1;
      const cast = handCast(81, count, release, spells[0].color);
      const flight = boltFlight(cast);
      const shot = { x: 0, z: 0, i: 0, id: 81, vx: 0, vz: 22, life: 1.65 };
      const dt = 1 / hz;
      model.draw(a, 0, 0);
      model.play("flare", duration, spells[0].color, undefined, cast);
      let anchor: T.Vector3 | undefined;

      for (let frame = 1; frame <= Math.ceil(0.32 * hz); frame += 1) {
        const t = frame * dt;
        a.air = jumpTime - t;
        a.x = 1.8 * t;
        a.fx = Math.sin(t * 3);
        a.fz = Math.cos(t * 3);
        model.draw(a, dt, t);
        const fired = !anchor && cast.released;
        shot.z = shot.vz * t;
        flight.advance(shot, t);

        if (fired) {
          assert.equal(anchor, undefined);
          assert.ok(Math.abs(release - t) <= dt * 0.51);
          assert.ok(model.palm.distanceTo(bonePosition(model, "RightHand")) < 0.115);
          assert.ok(model.palm.y > 1.6);
          anchor = model.palm.clone();
        }

        if (!anchor || fired) {
          assert.ok(flight.point.distanceTo(model.palm) < 1e-6);
        } else {
          assert.ok(cast.origin.equals(anchor));

          if (flight.extent < 3.6) {
            const tail = flight.point.clone().addScaledVector(flight.direction, -flight.extent);
            assert.ok(tail.distanceTo(anchor) < 1e-5);
          }
        }
      }

      assert.ok(anchor && model.palm.distanceTo(anchor) > 0.18);
      assert.ok(Math.abs(flight.point.y - 1.12) < 1e-6 && Math.abs(flight.point.z - shot.z) < 1e-6);
      assert.equal(cast.owns(81 + count), false);
    }
  });
}

test("all three Salvo lanes share one release and a reflected shot never returns to the hand", () => {
  const cast = handCast(72, 3, 0.1, 0xff_86_45);
  const origin = new T.Vector3(1, 1.7, 0.9);
  cast.sample(origin, 0.1, 1 / 60);

  const lanes = [-0.22, 0, 0.22].map((angle, index) => {
    const shot = {
      x: 0,
      z: 0,
      i: 0,
      id: 72 + index,
      vx: 22 * Math.sin(angle),
      vz: 22 * Math.cos(angle),
      life: 1.55,
    };

    assert.ok(cast.owns(shot.id));
    const flight = boltFlight(cast);
    flight.advance(shot, 0.1);
    assert.ok(flight.point.equals(origin));
    shot.z = shot.vz * 0.16;
    shot.x = shot.vx * 0.16;
    flight.advance(shot, 0.16);
    const reflected = boltFlight(undefined);
    reflected.advance({ ...shot, i: 1, vz: -26 }, 0);
    assert.ok(reflected.point.equals(new T.Vector3(shot.x, 1.12, shot.z)));

    return flight.point.x;
  });

  assert.ok(at(lanes, 0) < at(lanes, 1) && at(lanes, 1) < at(lanes, 2));
});

test("an interrupted windup keeps the last valid hand position", () => {
  const source = handCast(5, 1, 0.189, 0xff_ff_ff);
  const before = new T.Vector3(0, 1.8, 0.4);
  source.sample(before, 0.09, 1 / 60);
  source.interrupt();
  assert.ok(source.released);
  assert.equal(source.sample(new T.Vector3(0, 1.2, 5), 0.21, 1 / 60), false);
  assert.ok(source.origin.equals(before));
});

test("a discharged palm flash stays put through a turn and a step", () => {
  const root = new T.Group();
  const spell = channel(root, new T.Color(0xff_ff_ff), 0);
  const hand = new T.Vector3(1, 2, 1);
  spell.begin("flare", "magic_1h_forward", castDuration("flare"));
  spell.draw(hand, 0.105, 1, false);
  root.rotation.y = 0.9;
  root.position.set(0.6, 0.45, -0.3);
  spell.draw(new T.Vector3(3, 1, 1), 0.167, 1, false);
  const flash = at(root.children, 0);
  assert.ok(isMesh(flash) && flash.material instanceof T.ShaderMaterial);
  const local: unknown = flash.material.uniforms.origin?.value;
  assert.ok(local instanceof T.Vector3);
  assert.ok(root.localToWorld(local.clone()).distanceTo(hand) < 1e-5);
});

for (const [i, { name }] of heroes.entries()) {
  test(`${name} uses a lighter shadow and reflection that follow the live rig`, () => {
    const caster = actor(i);
    const skin = mesh(caster);
    const original = skin.geometry.index;
    assert.ok(original);
    const select = projectSilhouette(skin);
    assert.ok(select);
    const proxy = skin.children.find(isSkin);
    assert.ok(proxy?.geometry.index);
    assert.equal(skin.geometry.index, original);
    assert.ok(proxy.geometry.index.count < original.count / 3);
    assert.equal(proxy.castShadow, true);
    assert.equal(skin.castShadow, false);
    assert.ok(proxy.layers.isEnabled(silhouetteLayer) && !proxy.layers.isEnabled(detailLayer));
    assert.ok(skin.layers.isEnabled(detailLayer) && !skin.layers.isEnabled(silhouetteLayer));
    assert.equal(proxy.skeleton, skin.skeleton);
    select(18, false);
    assert.equal(skin.geometry.index, original);
    select(18, true);
    assert.equal(skin.geometry, proxy.geometry);
    select(12, true);
    assert.equal(skin.geometry, proxy.geometry);
    select(10, true);
    assert.equal(skin.geometry.index, original);
    select(12, true);
    assert.equal(skin.geometry.index, original);
    assert.equal(proxy.geometry.getAttribute("position"), skin.geometry.getAttribute("position"));

    const pose = state();
    caster.draw(pose, 0, 0);
    caster.play("storm", castDuration("storm", "storm"));

    for (let frame = 1; frame <= 15; frame += 1) {
      caster.draw(pose, 1 / 60, frame / 60);
    }

    caster.root.updateMatrixWorld(true);
    const a = new T.Vector3();
    const b = new T.Vector3();

    for (let j = 0; j < proxy.geometry.index.count; j += 83) {
      const vertex = proxy.geometry.index.getX(j);
      proxy.getVertexPosition(vertex, a).applyMatrix4(proxy.matrixWorld);
      skin.getVertexPosition(vertex, b).applyMatrix4(skin.matrixWorld);
      assert.ok(a.distanceTo(b) < 1e-5);
    }

    const twin = mesh(actor(i));
    projectSilhouette(twin);
    const other = twin.children.find(isSkin);
    assert.equal(other?.geometry, proxy.geometry);
    assert.notEqual(other?.skeleton, proxy.skeleton);
  });
}
