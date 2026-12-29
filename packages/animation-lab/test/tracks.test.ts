import assert from "node:assert/strict";
import { test } from "node:test";
import type { Pose } from "../src/analysis.ts";
import type { Clip } from "../src/controller.ts";
import { buildTracks, rulerTicks } from "../src/tracks.ts";

const turn = (degrees: number) => {
  const half = (degrees * Math.PI) / 360;

  return [0, 0, Math.sin(half), Math.cos(half)] as const;
};

const clip = {
  id: "kick",
  duration: 2,
  events: [
    { time: 0.5, label: "Contact" },
    { time: 1, label: "Contact" },
  ],
  frames: [0, 1],
  profile: { contacts: { footl: [[0, 0.4]] } },
  seek: () => ({}),
} satisfies Clip;

test("timeline rows place events, holds and contacts by share of the clip", () => {
  assert.deepEqual(buildTracks(clip, []), [
    {
      kind: "event",
      label: "Contact",
      spans: [
        [0.25, 0.25],
        [0.5, 0.5],
      ],
    },
    {
      kind: "frames",
      label: "Frames",
      spans: [
        [0, 0.5],
        [0.5, 1],
      ],
    },
  ]);

  assert.deepEqual(
    buildTracks(clip, [{}, {}]).find((track) => track.kind === "contact"),
    { kind: "contact", label: "footl", spans: [[0, 0.4]] },
  );
});

test("joint rows lead with the fastest joint, scale to it and leave out still ones", () => {
  const samples: Pose[] = [0, 90, 90].map((degrees) => ({
    rotations: { hip: turn(degrees / 2), knee: turn(degrees), root: turn(0) },
  }));

  const joints = buildTracks(clip, samples).filter((track) => track.kind === "joint");

  assert.deepEqual(
    joints.map(({ label, curve }) => [label, curve?.map((n) => Number(n.toFixed(3)))]),
    [
      ["knee", [1, 0]],
      ["hip", [0.5, 0]],
    ],
  );
});

test("the ruler keeps readable steps at any length", () => {
  assert.deepEqual(rulerTicks(0.56), [0, 0.1, 0.2, 0.3, 0.4, 0.5]);
  assert.deepEqual(rulerTicks(5.4), [0, 1, 2, 3, 4, 5]);
  assert.ok(rulerTicks(500).length <= 11);
});
