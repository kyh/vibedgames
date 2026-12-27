import assert from "node:assert/strict";
import { test } from "node:test";
import { analyzePoses, phaserClip, replayClip, spriteSheet, threePose } from "../src/index.ts";
import type { Pose } from "../src/index.ts";
import { createController } from "../src/controller.ts";

test("stance drift ignores vertical movement and swing, reports worst sample", () => {
  const samples: Pose[] = [0, 0.01, 0.06, 0.9].map((x, i) => ({ points: { foot: [x, i, 0] } }));
  const report = analyzePoses(samples, 0.3, { contacts: { foot: [[0, 0.7]] } });
  const slide = report.find((f) => f.check === "foot-sliding");
  assert.equal(slide?.status, "fail");
  assert.equal(slide.measured, 0.06);
  assert.ok(Math.abs((slide.time ?? 0) - 0.2) < 1e-8);
});

test("quaternion hemisphere changes are continuous but a sudden half turn fails", () => {
  const identity: Pose = { rotations: { arm: [0, 0, 0, 1] } };
  const reverse: Pose = { rotations: { arm: [0, 0, 0, -1] } };
  const snap: Pose = { rotations: { arm: [1, 0, 0, 0] }, angles: { elbow: 175 } };
  const report = analyzePoses([identity, reverse, identity], 0.02, { loop: true });
  assert.ok(!report.some((f) => f.status === "fail"));

  const errors = analyzePoses([identity, reverse, snap], 0.02, {
    loop: true,
    limits: { elbow: [0, 140] },
  });

  for (const check of ["joint-limits", "joint-snapping", "loop-continuity"]) {
    assert.ok(errors.some((f) => f.check === check && f.status === "fail"));
  }
});

test("sprites preserve frame holds through retiming and skip rig checks", () => {
  const seen: (string | number)[] = [];

  const clip = phaserClip(
    "hit",
    {
      msPerFrame: 100,
      frames: [
        { duration: 0, textureFrame: "start" },
        { duration: 300, textureFrame: 7 },
      ],
    },
    (frame) => {
      seen.push(frame);
    },
    800,
  );

  clip.seek(0.19);
  clip.seek(0.2);
  clip.seek(0.8);
  assert.deepEqual(seen, ["start", 7, 7]);
  assert.equal(
    analyzePoses([{ frame: 0 }, { frame: 1 }], 1).find((f) => f.check === "foot-sliding")?.status,
    "unavailable",
  );
});

test("analysis, test sweep and stepping restore the selected pose and clock", () => {
  let frame = 0;

  const clip = spriteSheet("run", [100, 400], (i) => {
    frame = i;
  });

  const lab = createController({ characters: [{ id: "hero", clips: () => [clip] }] });
  lab.select("hero", "run");
  lab.tick(0.55);
  assert.equal(frame, 0);
  lab.step(1);
  assert.equal(frame, 1);
  lab.testAll();
  assert.equal(frame, 1);
  assert.equal(lab.state().playing, false);
  assert.throws(() => {
    lab.select("hero", "missing");
  });
  lab.setLoop(false);
  lab.play();
  lab.tick(1);
  assert.equal(lab.state().time, 0.5);
  assert.equal(lab.state().playing, false);
});

test("Three pose snapshots copy world positions and local rotations", () => {
  const elements = Array.from({ length: 16 }, (_, i) => i);

  const pose = threePose([
    { name: "foot", quaternion: { x: 0, y: 0, z: 0, w: 1 }, matrixWorld: { elements } },
  ]);

  elements[12] = 0;
  assert.deepEqual(pose.points.foot, [12, 13, 14]);
});

test("estimated stance accounts for simulated travel on an in-place cycle", () => {
  const poses: Pose[] = [0, 1, 2, 3].map((i) => ({
    points: { foot: [0, 0, -i] },
    travel: [0, 0, i],
  }));

  const result = analyzePoses(poses, 1, { feet: ["foot"] });
  assert.equal(result.find((f) => f.check === "foot-sliding")?.measured, 0);
});

test("fixed-step replay reproduces earlier poses after a backwards seek", () => {
  let frame = 0;

  const clip = replayClip("dash", {
    duration: 1,
    timestep: 1 / 60,
    reset() {
      frame = 0;
    },
    step() {
      frame += 1;
    },
    sample: () => ({ frame }),
  });

  assert.deepEqual(clip.seek(0.5), { frame: 30 });
  assert.deepEqual(clip.seek(1), { frame: 60 });
  assert.deepEqual(clip.seek(0.5), { frame: 30 });
});
