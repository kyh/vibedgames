import { mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

import { inSequence } from "@repo/smoke";

const viewer = new URL(process.env.VG_URL ?? "http://localhost:5194/?viewer=1");

viewer.searchParams.set("ui", "0");

const OUT = process.argv[2] ?? "fx-shots";
const SHARED_SESSION = process.env.VG_SESSION;
const SESSION = SHARED_SESSION ?? `battle-arena-fx-${process.pid}`;

const ERUPTION =
  "o.isInstancedMesh && o.count > 0 && o.geometry.attributes.aBirth && " +
  "[...o.geometry.attributes.aBirth.array].some((v) => v > 0.35 && v < 0.72)";

const SHOTS = [
  {
    ability: "cast-R",
    cam: [3.4, 1.6, 4.2],
    champ: "mage",
    find: "o.isMesh && o.material && o.material.flatShading && o.position.y > 1.2 && o.position.y < 4.5",
    name: "meteor-rock",
  },
  {
    ability: "cast-R",
    cam: [6, 3.5, 9],
    champ: "mage",
    find: "o.isMesh && o.visible && o.material && o.material.uniforms && o.material.uniforms.uShell?.value.getHex() === 0xff8040",
    name: "meteor-impact",
  },
  {
    ability: "cast-W",
    cam: [5.5, 3.4, 6.5],
    champ: "mage",
    find: ERUPTION,
    name: "frost-nova",
  },
  {
    ability: "cast-E",
    cam: [5.5, 3.4, 6.5],
    champ: "witch",
    find: ERUPTION,
    name: "bog-grasp",
  },
  {
    ability: "cast-E",
    cam: [5.5, 3.4, 6.5],
    champ: "ranger",
    find: ERUPTION,
    name: "snare-trap",
  },
  {
    ability: "cast-W",
    aim: "o.material.uniforms.uCentre.value",
    cam: [7, 5, 9],
    champ: "blackknight",
    find: "o.isMesh && o.visible && o.material && o.material.uniforms && o.material.uniforms.uGrown && o.material.uniforms.uHeight && o.material.uniforms.uGrown.value > 0.99 && o.material.uniforms.uCharge.value < 0.4",
    name: "smite",
  },
  {
    ability: "cast-R",
    cam: [6, 2.5, 7],
    champ: "witch",
    find: "o.isMesh && o.visible && o.material && o.material.uniforms && o.material.uniforms.uHorizon && o.material.uniforms.uChurn && o.material.uniforms.uChurn.value < 0.05",
    name: "grand-hex",
  },
  {
    ability: "cast-W",
    cam: [4, 5.5, 5],
    champ: "witch",
    find: "o.isMesh && o.visible && o.material && o.material.uniforms && o.material.uniforms.uGrown && o.material.uniforms.uSpent && o.material.uniforms.uFront.value < 0.05",
    name: "cauldron-brew",
  },
  {
    ability: "cast-Q",
    aim: "o.material.uniforms.uHead.value",
    cam: [3, 1.5, 3.5],
    champ: "witch",
    find: "o.isMesh && o.visible && o.material && o.material.uniforms && o.material.uniforms.uSpan && o.material.uniforms.uHead && o.material.uniforms.uSpan.value > 4.4",
    name: "hex-bolt",
  },
  {
    ability: "cast-W",
    cam: [0.2, 6.5, 1.2],
    champ: "knight",
    find: "o.isMesh && o.visible && o.material && o.material.uniforms && o.material.uniforms.uGrow?.value >= 1 && o.material.uniforms.uT && o.material.uniforms.uT.value < 0.4",
    name: "seismic-slam",
  },
];

const ab = (...args: string[]) =>
  execFileSync("agent-browser", [...args, "--session", SESSION], {
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

const evalRaw = (js: string) =>
  ab("eval", js)
    .split("\n")
    .filter((line) => !line.startsWith("[agent-browser]"))
    .join("\n")
    .trim();

const pollEval: (
  js: string,
  done: (out: string) => boolean,
  attempts: number,
) => Promise<string> = async (js, done, attempts) => {
  const value = evalRaw(js);

  if (done(value) || attempts <= 1) {
    return value;
  }

  await sleep(500);

  return await pollEval(js, done, attempts - 1);
};

const armFreeze = (shot: (typeof SHOTS)[number]) =>
  evalRaw(`(() => {
  const w = window;
  w.__ANIMATION_LAB__.select(${JSON.stringify(shot.champ)}, ${JSON.stringify(shot.ability)});
  const test = (o) => { try { return (${shot.find}); } catch { return false; } };
  const aim = ${shot.aim !== undefined && shot.aim !== "" ? `(o) => (${shot.aim})` : "null"};
  const cam = ${JSON.stringify(shot.cam)};
  const view = w.__view;
  const scene = view.scene;
  w.__hit = null;
  const tick = () => {
    if (w.__hit) return;
    let found = null;
    scene.traverse((o) => { if (!found && test(o)) found = o; });
    if (found) {
      found.updateWorldMatrix(true, false);
      const p = found.position.clone().setFromMatrixPosition(found.matrixWorld);
      if (aim) p.copy(aim(found));
      // An InstancedMesh sits at the origin — the eruption is in the instance
      // matrices. Aim at the first live instance instead, or the camera parks
      // in the middle of the arena looking at nothing.
      else if (found.isInstancedMesh) {
        const m = new found.matrixWorld.constructor();
        for (let i = 0; i < found.count; i++) {
          found.getMatrixAt(i, m);
          const q = p.clone().setFromMatrixPosition(m);
          if (q.y > -50) { p.copy(q); break; }
        }
      }
      w.__hit = { x: p.x, y: p.y, z: p.z };
      const c = view.camera;
      c.position.set(p.x + cam[0], p.y + cam[1], p.z + cam[2]);
      c.lookAt(p.x, p.y, p.z);
      c.updateMatrixWorld();
      // Draw one frame by hand: the loop is about to stop, so nothing else will.
      view.renderer.render(scene, c);
      view.renderer.setAnimationLoop(null);
      return;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return "armed";
})()`);

const openBrowser: (attempt: number) => Promise<void> = async (attempt) => {
  try {
    ab("open", "about:blank");
    ab("set", "viewport", "1280", "800");
  } catch (error) {
    if (attempt === 2) {
      throw error;
    }

    await sleep(2000);
    await openBrowser(attempt + 1);
  }
};

const shoot = async (shot: (typeof SHOTS)[number]) => {
  ab("navigate", viewer.href);

  const booted = await pollEval(
    "!!(window.__view && window.__ANIMATION_LAB__)",
    (out) => out === "true",
    60,
  );

  if (booted !== "true") {
    console.log(`✗ ${shot.name} — viewer never published window.__view`);

    return { frozen: false, reason: "no-boot", shot: shot.name };
  }

  armFreeze(shot);
  await sleep(500);

  const hitOut = await pollEval("window.__hit ?? null", (out) => out !== "null", 50);
  const hit = hitOut === "null" ? null : hitOut;

  ab("screenshot", `${OUT}/${shot.name}.png`);
  console.log(
    `${hit === null ? "✗" : "✓"} ${shot.name}`,
    { ability: shot.ability, champ: shot.champ },
    hit ?? "",
  );

  return { frozen: hit !== null, reason: hit === null ? "no-freeze" : null, shot: shot.name };
};

const main = async () => {
  mkdirSync(OUT, { recursive: true });
  let results: Awaited<ReturnType<typeof shoot>>[] = [];

  try {
    await openBrowser(0);
    results = await inSequence(SHOTS, shoot);
  } finally {
    if (SHARED_SESSION === undefined || SHARED_SESSION === "") {
      try {
        ab("close");
      } catch (closeError) {
        console.warn(`browser close failed: ${String(closeError)}`);
      }
    }
  }

  const missed = results.filter((r) => !r.frozen);
  console.log(`\n${results.length - missed.length}/${results.length} frozen → ${OUT}/`);

  for (const reason of ["no-boot", "no-freeze"]) {
    const hits = missed.flatMap((m) => (m.reason === reason ? [m.shot] : []));

    if (hits.length > 0) {
      console.log(`${reason}: ${hits.join(", ")}`);
    }
  }
};

await main();
