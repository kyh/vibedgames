import { Board } from "../src/game/board.ts";
import { Engine } from "../src/game/engine.ts";
import { Piece } from "../src/game/piece.ts";
import { teachingExamples } from "../src/game/teaching-examples.ts";
import { PoseControls } from "../src/input/pose-control.ts";
import type { PoseActions } from "../src/input/pose-control.ts";
import { WELL_DEPTH, WELL_WIDTH } from "../src/shared/constants.ts";

let failures = 0;

type PoseAction = keyof PoseActions;

const heard: PoseAction[] = [];

const recordingActions = (log: PoseAction[]) =>
  ({
    catchCollapse: () => {
      log.push("catchCollapse");
    },
    hold: () => {
      log.push("hold");
    },
    orbit: () => {
      log.push("orbit");
    },
    power: () => {
      log.push("power");
    },
    rotate: () => {
      log.push("rotate");

      return false;
    },
    steer: () => {
      log.push("steer");
    },
  }) satisfies PoseActions;

const check = (label: string, cond: boolean) => {
  if (cond) {
    console.log(`  ok   ${label}`);
  } else {
    console.error(`  FAIL ${label}`);
    failures += 1;
  }
};

{
  const b = new Board();
  const cells = [];

  for (let x = 0; x < WELL_WIDTH; x += 1) {
    for (let z = 0; z < WELL_DEPTH; z += 1) {
      cells.push({ x, y: 0, z });
    }
  }

  b.lock(cells, 1);
  const r = b.clearLayer(0);
  check("full layer: xColumns = width", r.xColumns === WELL_WIDTH);
  check("full layer: zRows = depth", r.zRows === WELL_DEPTH);
  check("full layer: lines = width+depth", r.lines === WELL_WIDTH + WELL_DEPTH);
  const remaining = [...b.cubes()].length;
  check("full layer: board empty after", remaining === 0);
}

{
  const b = new Board();
  const col = [];

  for (let z = 0; z < WELL_DEPTH; z += 1) {
    col.push({ x: 0, y: 0, z });
  }

  b.lock(col, 1);
  b.lock([{ x: 0, y: 1, z: 0 }], 2);
  const r = b.clearLayer(0);
  check("single column: 1 xColumn, 0 zRows", r.xColumns === 1 && r.zRows === 0);
  check("single column: cube above dropped to y=0", b.occupied(0, 0, 0));
  check("single column: old y=1 now empty", !b.occupied(0, 1, 0));
}

{
  const b = new Board();
  const cells = [];

  for (let z = 0; z < WELL_DEPTH; z += 1) {
    cells.push({ x: 0, y: 0, z });
  }

  for (let x = 1; x < WELL_WIDTH; x += 1) {
    cells.push({ x, y: 0, z: 0 });
  }

  b.lock(cells, 1);
  const r = b.clearLayer(0);
  check("dual axis: 1 xColumn + 1 zRow", r.xColumns === 1 && r.zRows === 1);
  check("dual axis: cubes counted once (width+depth-1)", r.cubes === WELL_WIDTH + WELL_DEPTH - 1);
  check("dual axis: effect footprint matches removed cubes", r.clearedCells.length === r.cubes);
  check(
    "dual axis: effect intersection occurs once",
    r.clearedCells.filter((c) => c.x === 0 && c.y === 0 && c.z === 0).length === 1,
  );
  check(
    "dual axis: effect footprint excludes uncleared cells",
    r.clearedCells.every((c) => c.y === 0 && (c.x === 0 || c.z === 0)),
  );
}

{
  const b = new Board();
  const p = new Piece(0, b);
  const before = JSON.stringify(p.cells());
  check("piece: moves in +x", p.move(b, 1, 0));
  check("piece: position changed", JSON.stringify(p.cells()) !== before);
  const r0 = JSON.stringify(p.cells());
  p.rotate(b);
  check("piece: rotation changed footprint", JSON.stringify(p.cells()) !== r0);
  const landing = p.landingCells(b);
  check("piece: lands on the floor (min y === 0)", Math.min(...landing.map((c) => c.y)) === 0);
}

{
  const e = new Engine();
  e.startGame();
  check("engine: playing", e.state.status === "playing");
  check("engine: has active piece", e.activeCells().length > 0);
  let locks = 0;

  for (let i = 0; i < 2000 && e.state.status === "playing"; i += 1) {
    const ev = e.tick(16, false);

    if (ev) {
      locks += 1;
    }
  }

  check("engine: locked many pieces over time", locks > 3);
}

{
  const e = new Engine();
  e.startGame();
  const ev = e.hardDrop();
  check("engine: hardDrop returns a lock event", ev !== null);
  check("engine: a new piece spawned after hardDrop", e.activeCells().length > 0);
}

{
  const e = new Engine();
  e.startGame();
  const first = e.activePieceIndex();
  check("engine: hold unspent on spawn", !e.holdSpent);
  const held1 = e.hold();
  check("engine: hold succeeds", held1);
  check("engine: held piece recorded", e.holdIndex === first);
  check("engine: hold is one-per-piece", !e.hold());
  check("engine: hold reads spent until the piece locks", e.holdSpent);
  e.hardDrop();
  check("engine: lock re-arms the hold", !e.holdSpent && e.holdIndex === first);
  e.hold();
  e.reset();
  check("engine: reset clears the hold", !e.holdSpent && e.holdIndex === null);
}

{
  const [single, landing, crossed] = teachingExamples();
  check(
    "teaching: three cards",
    single !== undefined && landing !== undefined && crossed !== undefined,
  );
  check("teaching: single row clears width cubes", single?.clear?.cubes === WELL_WIDTH);
  check(
    "teaching: crossed clear counts the intersection once",
    crossed?.clear?.lines === 2 && crossed?.clear?.cubes === WELL_WIDTH + WELL_DEPTH - 1,
  );

  if (landing) {
    const b = new Board();
    b.lock(landing.cells, 6);
    check("teaching: landing outline is a real drop", !b.collides(landing.landing));
    check(
      "teaching: landing outline rests on the stack",
      b.collides(landing.landing.map((c) => ({ x: c.x, y: c.y - 1, z: c.z }))),
    );
  }
}

{
  const e = new Engine();
  e.startGame();
  check("engine: not charged at start", !e.canPower());
  e.charge = 1;
  e.board.lock([{ x: 0, y: 0, z: 0 }], 1);
  const removed = e.power();
  check("engine: power removed cubes", removed > 0);
  check("engine: charge spent", !e.canPower());
}

{
  const b = new Board();
  b.lock([{ x: 0, y: 0, z: 0 }], 1);
  b.lock([{ x: 0, y: 2, z: 0 }], 2);
  const removed = b.sweepLowestLayer();
  check("sweep: removed the lowest cube", removed === 1);
  check("sweep: upper cube dropped one", b.occupied(0, 1, 0) && !b.occupied(0, 2, 0));
}

{
  const W = 640;
  const H = 480;

  const makePose = (rwx: number, rwy: number) => ({
    height: H,
    keypoints: [
      { name: "nose", score: 1, x: 320, y: 150 },
      { name: "left_shoulder", score: 1, x: 260, y: 240 },
      { name: "right_shoulder", score: 1, x: 380, y: 240 },
      { name: "left_hip", score: 1, x: 270, y: 360 },
      { name: "right_hip", score: 1, x: 370, y: 360 },
      { name: "left_wrist", score: 1, x: 250, y: 250 },
      { name: "right_wrist", score: 1, x: rwx, y: rwy },
    ],
    width: W,
  });

  const feed = (circle: boolean) => {
    const controls = new PoseControls(recordingActions(heard));

    for (let i = 0; i < 24; i += 1) {
      controls.handlePose(makePose(390, 250), null);
    }

    for (let i = 0; i < 48; i += 1) {
      if (circle) {
        const a = (i / 16) * Math.PI * 2;
        controls.handlePose(makePose(384 + Math.cos(a) * 60, 130 + Math.sin(a) * 60), null);
      } else {
        controls.handlePose(makePose(384, 130), null);
      }
    }

    return heard.splice(0).filter((action) => action === "orbit").length;
  };

  const circled = feed(true);
  const still = feed(false);
  check("pose: circling a raised hand orbits the camera", circled > 0);
  check("pose: a still raised hand does not orbit", still === 0);
}

{
  const W = 640;
  const H = 480;

  const makePose = (lw: { x: number; y: number }, rw: { x: number; y: number }) => ({
    height: H,
    keypoints: [
      { name: "nose", score: 1, x: 320, y: 150 },
      { name: "left_shoulder", score: 1, x: 260, y: 240 },
      { name: "right_shoulder", score: 1, x: 380, y: 240 },
      { name: "left_hip", score: 1, x: 270, y: 360 },
      { name: "right_hip", score: 1, x: 370, y: 360 },
      { name: "left_wrist", score: 1, x: lw.x, y: lw.y },
      { name: "right_wrist", score: 1, x: rw.x, y: rw.y },
    ],
    width: W,
  });

  const tPose = makePose({ x: 60, y: 250 }, { x: 600, y: 250 });
  const armsDown = makePose({ x: 250, y: 350 }, { x: 390, y: 350 });

  heard.length = 0;
  const controls = new PoseControls(recordingActions(heard));
  const powers = () => heard.filter((action) => action === "power").length;

  for (let i = 0; i < 24; i += 1) {
    controls.handlePose(armsDown, null);
  }

  controls.setActionsPaused(true);
  controls.setActionsPaused(false);

  for (let i = 0; i < 30; i += 1) {
    controls.handlePose(tPose, null);
  }

  check("pose: T-pose held across resume does not re-fire power", powers() === 0);

  for (let i = 0; i < 4; i += 1) {
    controls.handlePose(armsDown, null);
  }

  controls.handlePose(tPose, null);
  check("pose: power fires again after a real return to neutral", powers() === 1);
}

if (failures > 0) {
  console.error(`\n${failures} assertion(s) failed.`);
  process.exit(1);
}

console.log("\nAll game-core smoke checks passed.");
