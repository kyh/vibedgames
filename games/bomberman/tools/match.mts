import { playRound } from "../src/sim/match.ts";

const rounds = Number(process.argv[2] ?? 3);
const size = Number(process.argv[3] ?? 64);

for (let r = 0; r < rounds; r += 1) {
  const started = performance.now();
  const { deaths, t, world } = playRound(1000 + r, size);
  const ms = performance.now() - started;
  const at = (s: number) => deaths.filter((d) => d.t <= s).length;
  const zone = deaths.filter((d) => d.cause === "zone").length;
  const winner = world.isOver() ? world.champion() : null;
  console.log(
    `round ${r}: ${t.toFixed(0)}s, out by 20s ${at(20)}, 40s ${at(40)}, 60s ${at(60)}, 90s ${at(90)}, 120s ${at(120)}; zone ${zone}; winner ${winner?.name ?? "none"} kills ${winner?.kills ?? 0}; ${(ms / 1000).toFixed(1)}s cpu`,
  );
}
