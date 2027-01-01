import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { zeroHome, zeroThread } from "../env.ts";
import type { JsonValue } from "../json.ts";

const thread = zeroThread();
const studio = path.join(zeroHome() ?? "", ".vgzero");
const argv = process.argv.slice(2);
const prompt = argv.at(-1) ?? "";
const resumed = argv.includes("resume");
const wide = prompt.includes("a wide game");
const session = resumed ? (argv.at(-2) ?? "") : `session-${thread}-${process.pid}`;
const log = path.join(studio, thread === 0 ? "wakes.log" : "prompts.log");

const CUT_OFF =
  /(?:--disable apps|-c apps\._default\.enabled=false .*-c apps\.connector_openai_video_tool\.enabled=true) --disable plugins --disable computer_use --disable memories -c mcp_servers\.mailbox\.enabled=false/u;

const SPEC = ["M1", "M2"]
  .map((name) => `### ${name}: Play\n\n- **Skills:** \`game-feel\`\n- **Proof:** it runs\n`)
  .join("\n");

const emit = (event: JsonValue) => {
  process.stdout.write(`${JSON.stringify(event)}\n`);
};

const vgz = (args: readonly string[], input = "") =>
  execFileSync(path.join(".vgzero", "bin", "vgz"), args, { encoding: "utf-8", input });

const git = (...args: string[]) => {
  execFileSync("git", args, { stdio: "ignore" });
};

const start = (role: string, title: string) => {
  vgz(
    ["thread", "start", "--role", role, "--title", title, "--skills", "vfx"],
    `Do "${title}" with \`care\`.`,
  );
};

const meet = (other: number) => {
  writeFileSync(path.join(studio, `here-${thread}`), "");

  while (!existsSync(path.join(studio, `here-${other}`))) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
  }
};

const turnsSoFar = () =>
  thread === 0 ? 1 : readFileSync(log, "utf-8").split(`\nt${thread} `).length - 1;

const orchestrate = () => {
  if (prompt.includes("This run ends after this turn")) {
    vgz(["say"], "This is where it stands.");
  }

  if (prompt.includes("The user wrote:\n> make it blue")) {
    vgz(["say"], "Blue it is.");
    vgz(["review"]);
  } else if (
    prompt.includes("None yet.\n\n## Last review") ||
    prompt.includes('t1 (designer, "Game design document") reported')
  ) {
    vgz(["say"], "Building the first playable.");
    start("engineer", "First playable");
  } else if (prompt.includes('(engineer, "First playable") reported')) {
    if (wide) {
      start("engineer", "Enemies");
      start("engineer", "Trees");
    } else {
      vgz(["review"]);
    }
  } else if (prompt.includes('t6 (qa, "Break it") reported') && !prompt.includes("t7 ·")) {
    start("engineer", "Enemies");
    start("artist", "Trees");
  } else if ((wide ? /t3 · idle[^]*t4 · idle/u : /t7 · idle[^]*t8 · idle/u).test(prompt)) {
    vgz(["say"], "Both landed.");
  }

  return "Decided.";
};

const work = () => {
  if (prompt.includes("a game to stop")) {
    writeFileSync(path.join(studio, "STOP"), "");
  }

  if (prompt.includes("a game to cut off") && !resumed) {
    emit({ item: { text: "Halfway there.", type: "agent_message" }, type: "item.completed" });
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30_000);
  }

  if (prompt.includes("> explode")) {
    process.exit(1);
  }

  if (prompt.includes("You are publishing")) {
    writeFileSync("vibedgames.json", JSON.stringify({ slug: "tiny" }));
  } else if (prompt.includes("game-design-doc") && !existsSync(path.join(studio, "spec.md"))) {
    writeFileSync(path.join(studio, "spec.md"), SPEC);
  } else if (prompt.includes("Your goal: First playable")) {
    writeFileSync(
      "package.json",
      JSON.stringify({ name: "tiny", scripts: { build: "node build.mjs" } }),
    );
    writeFileSync(
      "build.mjs",
      'import { readFileSync } from "node:fs";\nif (readFileSync("game.txt", "utf-8").includes("<<<<")) process.exit(1);\n',
    );
    writeFileSync("game.txt", "a game\n");
  } else if (resumed && prompt.includes("git merge")) {
    const commit = /git merge (?<commit>\w+)/u.exec(prompt)?.groups?.commit ?? "";

    try {
      git("merge", commit);
    } catch {
      const both = readFileSync("game.txt", "utf-8").replaceAll(/^(?:<<<<|====|>>>>).*\n/gmu, "");

      writeFileSync("game.txt", both);
      git("commit", "-qam", "both");
    }
  } else if (prompt.includes("Judge this build.")) {
    const scores = [...(argv.join(" ").matchAll(/ --(?<part>\w+) 4(?= )/gu) ?? [])].map(
      ({ groups }) => `--${groups?.part ?? ""}=8`,
    );

    vgz(["verdict", ...scores, "--blockers=0", "--reason=Good enough."]);
  } else {
    const enemies = prompt.includes("Your goal: Enemies");

    meet(enemies ? thread + 1 : thread - 1);
    writeFileSync("game.txt", `a game with ${enemies ? "enemies" : "trees"}\n`);
  }

  return `Finished t${thread}.`;
};

if (argv.includes("--version")) {
  process.stdout.write("stand-in\n");
} else if (argv.join(" ") === "debug models") {
  const levels = ["low", "max", "ultra"].map((effort) => ({ effort }));

  process.stdout.write(
    JSON.stringify({ models: [{ slug: "gpt-6.3-astra", supported_reasoning_levels: levels }] }),
  );
} else if (argv.includes("mcp")) {
  const servers = argv.includes("plugins") ? ["mailbox"] : ["mailbox", "from_plugin"];

  process.stdout.write(JSON.stringify(servers.map((name) => ({ name }))));
} else if (!argv.includes(`model_reasoning_effort=${thread === 0 ? "max" : "ultra"}`)) {
  process.stderr.write("this session thinks at the wrong level\n");
  process.exitCode = 1;
} else if (argv.some((arg) => arg.startsWith("mcp_servers.from_plugin"))) {
  process.stderr.write("invalid transport in `mcp_servers.from_plugin`\n");
  process.exitCode = 1;
} else if (CUT_OFF.test(argv.join(" "))) {
  emit({ thread_id: session, type: "thread.started" });

  appendFileSync(log, `\nt${thread} ${resumed}\n${prompt}\n`);

  const text = thread === 0 ? orchestrate() : work();

  emit({ item: { text, type: "agent_message" }, type: "item.completed" });
  emit({ type: "turn.completed", usage: { input_tokens: 10 * turnsSoFar(), output_tokens: 0 } });
} else {
  process.stderr.write("this session can reach the user's own connections\n");
  process.exitCode = 1;
}
