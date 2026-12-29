import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as T from "three";
import { jumpHeight, jumpTime } from "./arena.ts";
import { heroes } from "./heroes.ts";
import { hitTime } from "./reaction.ts";
import { loadRoster } from "./roster.ts";
import { at, fresh } from "./sim.ts";

// WARNING: Chromium tests the real textures. Node only exercises skinning and motion.
Object.assign(globalThis, {
  createImageBitmap: () => ({ height: 1, width: 1 }),
  self: globalThis,
});

const bytes = readFileSync(new URL("../public/roster.bin", import.meta.url));
const roster = await loadRoster(Uint8Array.from(bytes).buffer);
const actor = (index: number) => at(roster, index)(new T.Scene(), 0, () => new T.Sprite());
const state = () => ({ ...at(fresh().p, 0), fx: 0, fz: 1, x: 0, z: 0 });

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
        model.draw(a, 1 / 60, j / 60);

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
      model.draw(a, 1 / 60, frame / 60);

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

        reference.draw(a, 1 / 60, j / 60);
        model.draw(a, 1 / 60, j / 60);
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
        m.draw(a, 1 / 120, frame / 120);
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
      reference.draw(a, 1 / 120, frame / 120);
      model.draw(a, 1 / 120, frame / 120);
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

        model.draw(a, 1 / 120, frame / 120);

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

      model.draw(a, dt, frame * dt);

      for (const [j, bone] of bones.entries()) {
        const rate = T.MathUtils.radToDeg(bone.quaternion.angleTo(at(last, j))) / dt;
        assert.ok(frame < 0 || rate < 1440, `${hero.name} ${bone.name} ${rate}°/s`);
        at(last, j).copy(bone.quaternion);
      }
    }
  }
});
