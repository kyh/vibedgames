import assert from "node:assert/strict";
import { test } from "node:test";
import {
  analyzePoses,
  bakeClip,
  phaserClip,
  replayClip,
  spriteSheet,
  threePose,
  threeViews,
} from "../src/index.ts";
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
  lab.play();
  assert.equal(lab.state().time, 0);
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

const vector = (x = 0, y = 0, z = 0) => {
  const v = {
    x,
    y,
    z,
    set: (a: number, b: number, c: number) => {
      Object.assign(v, { x: a, y: b, z: c });
    },
  };

  return v;
};

const node = () => {
  const quaternion = {
    x: 0,
    y: 0,
    z: 0,
    w: 1,
    set: (x: number, y: number, z: number, w: number) => {
      Object.assign(quaternion, { x, y, z, w });
    },
  };

  return { position: vector(), quaternion, scale: vector(1, 1, 1), visible: true };
};

test("baked motion runs once and seeks between its steps in any order", () => {
  const shown = node();
  let runs = 0;

  const clip = bakeClip("spring", {
    duration: 0.2,
    timestep: 0.1,
    nodes: [shown],
    record: () => {
      const actor = node();
      let ticks = 0;
      runs += 1;

      return {
        nodes: [actor],
        step: () => {
          ticks += 1;
          actor.position.set(ticks, 0, 0);
          actor.quaternion.set(0, 0, 0, ticks % 2 === 0 ? 1 : -1);
          actor.visible = ticks < 2;
        },
      };
    },
    sample: () => ({ points: { body: [shown.position.x, 0, 0] } }),
  });

  assert.deepEqual(clip.seek(0.15).points?.body?.[0].toFixed(3), "1.500");
  assert.equal(shown.quaternion.w ** 2, 1);
  clip.seek(0.2);
  assert.equal(shown.position.x, 2);
  assert.equal(shown.visible, false);
  clip.seek(0);
  assert.equal(shown.position.x, 0);
  assert.equal(shown.visible, true);
  assert.equal(runs, 1);
});

test("a bake whose rigs differ says so instead of posing the wrong joints", () => {
  const clip = bakeClip("walk", {
    duration: 1,
    timestep: 0.1,
    nodes: [node()],
    record: () => ({ nodes: [], step: () => {} }),
    sample: () => ({}),
  });

  assert.throws(() => clip.seek(0), /Recorded 0 nodes for the 1 on show/u);
});

test("camera presets circle the character's front and restore a manual orbit", () => {
  const camera = {
    position: vector(1, 2, 3),
    matrixWorldInverse: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -4, 1] },
    projectionMatrix: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, 0, 0, 0, 0] },
    updateMatrixWorld: () => {},
  };

  const orbit = { target: vector(), update: () => {} };

  const { views, saveView, project, follow } = threeViews(camera, orbit, {
    facing: Math.PI,
    distance: 2,
    pitch: 0,
  });

  const restore = saveView();
  views.Front();
  assert.ok(Math.abs(camera.position.z + 2) < 1e-9);
  assert.equal(orbit.target.y, 0.9);
  const settle = follow(1);
  assert.ok(camera.position.z < -3.9 && camera.position.y > 0.9);
  settle();
  assert.ok(Math.abs(camera.position.z + 2) < 1e-9);
  restore();
  assert.deepEqual([camera.position.x, camera.position.y, camera.position.z], [1, 2, 3]);
  assert.deepEqual(project([0, 0, 0]), [0.5, 0.5]);
  assert.deepEqual(project([2, 2, 0]), [0.75, 0.25]);
});

test("a missing channel cannot borrow a pass from another joint or a partial interval", () => {
  const pose: Pose = {
    rotations: { arm: [0, 0, 0, 1] },
    angles: { arm: 5 },
    points: { left: [0, 0, 0] },
  };

  const report = analyzePoses([pose, pose, {}], 1, {
    loop: true,
    limits: { arm: [0, 15], wrist: [0, 10] },
    contacts: { left: [[0, 1]] },
    feet: ["right"],
  });

  for (const [check, joint] of [
    ["joint-snapping", "arm"],
    ["loop-continuity", "arm"],
    ["loop-velocity", "arm"],
    ["joint-limits", "arm"],
    ["joint-limits", "wrist"],
    ["foot-sliding", "left"],
    ["foot-sliding", "right"],
  ]) {
    assert.deepEqual(
      report.filter((f) => f.check === check && f.joint === joint).map((f) => f.status),
      ["unavailable"],
    );
  }
});

test("a bad stance window cannot hide measured failures or include a swing sample", () => {
  const poses: Pose[] = [1, 0, 0, 1].map((x) => ({ points: { foot: [x, 0, 0] } }));

  const stance = (stop: number) =>
    analyzePoses(poses, 1, { contacts: { foot: [[0.1, stop]] } }).find(
      (f) => f.check === "foot-sliding",
    );

  assert.equal(stance(0.9)?.status, "pass");
  assert.equal(stance(Number.NaN)?.status, "unavailable");
  const report = analyzePoses([...poses, {}], 1, { contacts: { foot: [[0, 1]] } });
  assert.equal(report[0]?.status, "fail");
});

test("sampling freezes a reused pose before restoring playback", () => {
  const angles = { elbow: 0 };

  const clip = {
    id: "move",
    duration: 1,
    profile: { limits: { elbow: [0, 90] as const } },
    seek(t: number) {
      angles.elbow = t * 100;

      return { angles };
    },
  };

  const lab = createController({ characters: [{ id: "hero", clips: () => [clip] }] });
  lab.seek(0.2);
  assert.deepEqual(
    lab.sample(2).map((p) => p.angles?.elbow),
    [0, 50, 100],
  );
  assert.equal(lab.analyze()[0]?.status, "fail");
  assert.equal(angles.elbow, 20);
  assert.throws(() => lab.analyze({ snapDegreesPerSecond: Number.NaN }));
});

test("a repeated Phaser texture is a hold even when its timeline index changes", () => {
  const clip = phaserClip(
    "hold",
    {
      msPerFrame: 50,
      frames: Array.from({ length: 2 }, () => ({ duration: 0, textureFrame: "still" })),
    },
    () => {},
  );

  const frames = [clip.seek(0), clip.seek(0.1)];
  assert.equal(
    analyzePoses(frames, 0.1).find((f) => f.check === "sprite-frames")?.status,
    "warning",
  );
  assert.equal(
    analyzePoses([{}, ...frames], 0.1).find((f) => f.check === "sprite-frames")?.status,
    "fail",
  );
});

test("a constant angular velocity across the seam is independent of sampling rate", () => {
  const poses: Pose[] = [0, 1, 2, 3, 4].map((i) => ({
    rotations: { wheel: [0, 0, Math.sin((i * Math.PI) / 4), Math.cos((i * Math.PI) / 4)] },
  }));

  const seam = analyzePoses(poses, 1, { loop: true }).find((f) => f.check === "loop-velocity");
  assert.equal(seam?.status, "pass");
  assert.ok((seam.measured ?? 1) < 1e-6);
});

test("sweep samples each actual clip even if catalog IDs collide", () => {
  const clips = [1, 10].map((leg) => ({
    id: "run",
    duration: 1,
    profile: { limits: { leg: [0, 2] as const } },
    seek: () => ({ angles: { leg } }),
  }));

  const lab = createController({ characters: [{ id: "hero", clips: () => clips }] });
  const initial = lab.current().clip;
  const results = lab.testAll();

  assert.deepEqual(
    results.map((r) => r.findings?.find((f) => f.check === "joint-limits")?.status),
    ["pass", "fail"],
  );
  assert.equal(lab.current().clip, initial);
});

test("the sweep reports a broken clip and a held pose, then checks the rest", () => {
  const pose = { rotations: { arm: [0, 0, 0, 1] as const } };

  const clips = [
    { id: "t-pose", duration: 0, seek: () => pose },
    { id: "negative", duration: -1, seek: () => pose },
    {
      id: "throws",
      duration: 1,
      seek: () => {
        throw new Error("Missing bone");
      },
    },
    { id: "idle", duration: 1, seek: () => pose },
  ];

  const lab = createController({ characters: [{ id: "hero", clips: () => clips }] });
  lab.tick(0.5);
  assert.equal(lab.state().time, 0);

  const results = lab
    .testAll()
    .map((r) => [r.clip, r.findings?.[0]?.check, r.findings?.[0]?.status, r.findings?.[0]?.detail]);

  assert.deepEqual(results.slice(0, 3), [
    ["t-pose", "held-pose", "unavailable", "A single pose. No motion to check."],
    ["negative", "clip-error", "fail", "Invalid duration"],
    ["throws", "clip-error", "fail", "Missing bone"],
  ]);
  assert.deepEqual(
    lab.testAll()[3]?.findings?.filter((f) => f.status === "fail"),
    [],
  );
  assert.equal(lab.current().clip.id, "t-pose");
});

const turning = (degrees: (phase: number) => number, count = 120) =>
  Array.from({ length: count + 1 }, (_, i) => {
    const half = (degrees(i / count) * Math.PI) / 360;

    return { rotations: { knee: [Math.sin(half), 0, 0, Math.cos(half)] as const } };
  }) satisfies Pose[];

const seam = (poses: Pose[], profile = {}) =>
  analyzePoses(poses, 1, { loop: true, ...profile }).find((f) => f.check === "loop-velocity");

test("a seam no sharper than the stride passes, a velocity flip at the seam fails", () => {
  const stride = turning((t) => 60 * Math.abs(((t * 2 + 0.5) % 1) - 0.5) * 2);
  assert.equal(seam(stride)?.status, "pass");
  assert.equal(seam(stride, { seamVelocity: 120 })?.status, "fail");
  assert.equal(seam(turning((t) => 60 * Math.sin(Math.PI * t)))?.status, "fail");
});

test("a range loops part of a clip until another action is picked", () => {
  const clips = ["run", "idle"].map((id) => ({ id, duration: 1, seek: () => ({}) }));
  const lab = createController({ characters: [{ id: "hero", clips: () => clips }] });
  lab.setRange([0.25, 0.5]);
  assert.equal(lab.state().time, 0.25);
  lab.tick(0.375);
  assert.equal(lab.state().time, 0.375);
  lab.setLoop(false);
  lab.tick(1);
  assert.deepEqual([lab.state().time, lab.state().playing], [0.5, false]);
  lab.play();
  assert.equal(lab.state().time, 0.25);
  lab.testAll();
  assert.deepEqual(lab.state().range, [0.25, 0.5]);
  assert.throws(() => {
    lab.setRange([0.5, 0.5]);
  }, RangeError);
  lab.setRange([-1, 2]);
  assert.equal(lab.state().range, null);
  lab.setRange([0, 0.5]);
  lab.select("hero", "idle");
  assert.equal(lab.state().range, null);
});
