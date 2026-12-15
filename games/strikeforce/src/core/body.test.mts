import assert from "node:assert/strict";
import { test } from "node:test";
import { Group, PerspectiveCamera, Quaternion, Vector3 } from "three";

import { braceCamera, createLegs, createPalmShadow, plantHand } from "./body.ts";
import { advanceTraversal, planTraversal } from "./traversal.ts";

const poseAt = (fraction: number, climb = false, sequence = 0) => {
  const move = planTraversal(
    new Vector3(),
    0,
    [
      {
        min: new Vector3(-2, 0, climb ? -4 : -1.45),
        max: new Vector3(2, climb ? 1.52 : 1.04, -0.8),
      },
    ],
    0.32,
    1.8,
    sequence,
  );

  assert.ok(move);
  advanceTraversal(
    {
      traversal: move,
      pos: new Vector3(),
      vel: new Vector3(),
      onGround: true,
      sprinting: true,
      speed: 4,
    },
    move.duration * fraction,
  );

  return move;
};

const hand = (t: number, side: number, sequence = 0, climb = false) => {
  const move = poseAt(t, climb, sequence);
  const wrist = new Vector3(side * 0.1, -0.32, -0.22);
  const orientation = new Quaternion();
  const shoulder = new Vector3();
  const camera = new PerspectiveCamera(74, 16 / 9);

  camera.position.set(0.03, 1.68 + t * 2, -0.1);
  camera.rotation.set(-t, 0.16, -0.03, "YXZ");
  camera.updateMatrixWorld();

  const scale = new Vector3();

  const blend = plantHand(
    move,
    side,
    wrist,
    orientation,
    shoulder,
    new Vector3(),
    camera,
    54,
    scale,
  );

  return { wrist, orientation, shoulder, blend, move, camera, scale };
};

test("the lead hand switches and both release back into the input pose", () => {
  for (const sequence of [0, 1, 2]) {
    const lead = sequence === 1 ? 1 : -1;

    assert.ok(hand(0.14, lead, sequence).blend > hand(0.14, -lead, sequence).blend);
    assert.ok(hand(0.55, lead, sequence, true).blend < hand(0.55, -lead, sequence, true).blend);

    for (const side of [-1, 1]) {
      const start = hand(0, side, sequence);
      const end = hand(1, side, sequence);

      assert.deepEqual(end.wrist, start.wrist);
      assert.deepEqual(end.orientation, start.orientation);
      assert.deepEqual(end.shoulder, start.shoulder);
      assert.deepEqual(end.scale, new Vector3(1, 1, 1));
    }
  }
});

test("glove pads remain on the 3D ledge as the camera moves", () => {
  for (const climb of [false, true]) {
    for (const sequence of [0, 1, 2]) {
      for (const side of [-1, 1]) {
        for (const t of [0.25, 0.3, 0.35]) {
          const { scale, camera, wrist, orientation, shoulder, blend, move } = hand(
            t,
            side,
            sequence,
            climb,
          );

          if (!climb && side !== move.lead) {
            assert.equal(blend, 0);
            assert.deepEqual(scale, new Vector3(1, 1, 1));
            continue;
          }

          const palm = move.palms[side < 0 ? 0 : 1];

          const actual = new Vector3(0, -0.028, -0.062)
            .applyQuaternion(orientation)
            .add(wrist)
            .multiply(scale)
            .applyMatrix4(camera.matrixWorld);

          assert.equal(blend, 1);
          assert.ok(wrist.distanceTo(shoulder) < 0.57);
          assert.ok(actual.distanceTo(palm) < 1e-6);
        }
      }
    }
  }
});

test("the lead boot swings farther sideways and higher during a vault", () => {
  const camera = new Group();
  const update = createLegs(camera, 1);

  const foot = (climb: boolean, side: string) => {
    update(
      { alive: true, speed: 0, crouching: false, pitch: 0, traversal: poseAt(0.57, climb) },
      1 / 60,
      true,
    );

    const joint = camera.getObjectByName(side);

    assert.ok(joint);

    return joint.getWorldPosition(new Vector3());
  };

  const forward = foot(false, "right-ankle");

  assert.ok(forward.y > foot(false, "left-ankle").y + 0.13);
  assert.ok(forward.x > foot(true, "right-ankle").x + 0.2);
});

test("knees stay bent throughout the vault and climb", () => {
  const camera = new Group();
  const update = createLegs(camera, 1);

  for (const climb of [false, true]) {
    for (let frame = 1; frame < 60; frame += 1) {
      const traversal = poseAt(frame / 60, climb);

      update({ alive: true, speed: 0, crouching: false, pitch: 0, traversal }, 1 / 60, true);

      for (const side of ["left-ankle", "right-ankle"]) {
        const knee = camera.getObjectByName(side)?.parent;

        assert.ok(knee && knee.rotation.x < 0);
      }
    }
  }
});

test("camera lean starts and ends at the player eye", () => {
  for (const climb of [false, true]) {
    for (const fraction of [0, 1]) {
      const move = poseAt(fraction, climb);
      const eye = new Vector3(0, 1.68, 0);
      const camera = eye.clone();

      braceCamera(move, camera, 0);

      assert.ok(camera.distanceTo(eye) < 1e-6);
    }
  }
});

test("contact shading follows the active hand and clears on release", () => {
  const scene = new Group();
  const shadow = createPalmShadow(scene);
  const move = poseAt(0.3);
  const [plane] = scene.children;

  assert.ok(plane);
  shadow.update(move, -1, 1);
  assert.ok(plane.visible);
  assert.equal(plane.position.x, move.palms[0].x);
  assert.ok(Math.abs(plane.position.y - move.palms[0].y) < 0.003);
  shadow.update(null, -1, 0);
  assert.equal(plane.visible, false);
  shadow.dispose();
  assert.equal(scene.children.length, 0);
});

test("a vault banks and swings both boots away from the support hand", () => {
  const camera = new Group();
  const update = createLegs(camera, 1);

  for (const sequence of [0, 1]) {
    const traversal = poseAt(0.57, false, sequence);
    const position = new Vector3(0, 2.8, -0.8);
    const bank = braceCamera(traversal, position, 1.12);

    assert.ok(bank * traversal.lead < 0);
    assert.ok(position.x * traversal.lead < 0);
    update({ alive: true, speed: 0, crouching: false, pitch: 0, traversal }, 1 / 60, true);

    for (const name of ["left-ankle", "right-ankle"]) {
      const ankle = camera.getObjectByName(name);

      assert.ok(ankle);
      assert.ok(ankle.getWorldPosition(new Vector3()).x * traversal.lead < 0);
    }
  }
});
