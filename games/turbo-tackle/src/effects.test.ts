import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";

import { Bursts } from "./particles.ts";
import { Match } from "./sim.ts";
import { TireMarks } from "./tire-marks.ts";
import { Wake } from "./trails.ts";

test("exhaust trails follow the socket at both low and high refresh rates", () => {
  for (const hz of [24, 60, 120, 144, 240]) {
    const wake = new Wake(2, 0.19);
    const socket = new Vector3();

    for (let frame = 0; frame <= hz; frame += 1) {
      const t = frame / hz;
      socket.set(180 * t, 5, 12 * t);
      wake.update(socket, t, true, 0);
    }

    const { geometry } = wake.mesh;
    const pos = geometry.getAttribute("position");
    assert.equal(wake.mesh.visible, true, `${hz}Hz`);
    const end = geometry.getIndex()?.getX(geometry.drawRange.count - 1);
    assert.ok(end !== undefined);
    assert.ok(Math.abs(pos.getX(0) - socket.x) < 1);
    const span = socket.x - pos.getX(end);
    assert.ok(span > 24 && span < 36, `${hz}Hz: trail spans ${span}`);
    socket.x += 6;
    wake.update(socket, 1 + 1 / 30, false, 0);
    assert.ok(Math.abs(pos.getX(0) - socket.x) < 1, "cooling jets remain attached");
    wake.update(socket, 1.2, false, 0);
    assert.equal(wake.mesh.visible, false);
  }
});

test("a kickoff clears pending confetti, impact waves and skids", () => {
  const bursts = new Bursts();
  const marks = new TireMarks();
  const m = new Match();

  for (let i = 0; i < 96; i += 1) {
    marks.add(m.cars[0], 6);
    bursts.emit({ ...m.ball, power: 1, team: 0, type: "hit" });
  }

  bursts.emit({ ...m.ball, power: 1, team: 0, type: "goal" });
  marks.update(0.02);
  bursts.update(0.02);
  assert.ok(marks.mesh.count > 0 && marks.mesh.count <= 150);
  assert.ok(bursts.count > 0 && bursts.count <= 320);
  marks.clear();
  bursts.clear();

  for (let frame = 0; frame < 120; frame += 1) {
    bursts.update(1 / 60);
    marks.update(1 / 60);
    assert.equal(marks.mesh.count, 0);
    assert.equal(bursts.count, 0);
    assert.ok(bursts.root.children.slice(1).every((wave) => !wave.visible));
  }
});
