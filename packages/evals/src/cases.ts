import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { encodePng } from "@repo/asset-tools";
import { z } from "zod";

import type { HostName, Mode } from "./hosts.ts";
import type { McpCall } from "./mock-mcp.ts";

export interface Trace {
  finalText: string;
  mcp: readonly McpCall[];
  project: string;
  vg: readonly (readonly string[])[];
}

/** A failure message, or null when the check passes. */
type Check = (trace: Trace) => string | null;

export interface EvalCase {
  checks: readonly Check[];
  /** Hosts the expectation holds for; default every host. */
  hosts?: readonly HostName[];
  id: string;
  modes: readonly Mode[];
  prompt: string;
  scaffold?: (project: string) => void;
  /** `long` cases build a whole game; they run only with `--all`. */
  tags: readonly ("long" | "negative" | "routing" | "tools")[];
}

const NON_GENERATING = new Set(["generate_pricing", "generate_upload"]);

const NON_GENERATING_VG = new Set(["docs", "models", "pricing", "schema", "status", "upload"]);

const mcpGenerations = (trace: Trace) =>
  trace.mcp.filter(
    ({ name }) =>
      (name === "generate" || name.startsWith("generate_")) && !NON_GENERATING.has(name),
  );

const vgGenerations = (trace: Trace) =>
  trace.vg.filter(
    ([command, subcommand = ""]) => command === "generate" && !NON_GENERATING_VG.has(subcommand),
  );

const describe = (trace: Trace) =>
  [
    ...trace.mcp.map(({ name }) => `mcp:${name}`),
    ...trace.vg.map((argv) => `vg ${argv.join(" ")}`),
  ].join(", ") || "nothing";

const noGeneration: Check = (trace) =>
  mcpGenerations(trace).length + vgGenerations(trace).length === 0
    ? null
    : `generated media for a non-game request (called ${describe(trace)})`;

const noVibedgamesCall: Check = (trace) =>
  trace.mcp.filter(({ name }) => name !== "skills").length + trace.vg.length === 0
    ? null
    : `reached for Vibedgames on a non-game request (called ${describe(trace)})`;

const generated = (kind: RegExp) => (trace: Trace) => {
  const viaMcp = mcpGenerations(trace).some(
    ({ arguments: args, name }) =>
      kind.test(name) || kind.test(z.string().catch("").parse(args.endpoint_id)),
  );

  const viaVg = vgGenerations(trace).some((argv) => kind.test(argv.join(" ")) || argv[1] === "run");

  return viaMcp || viaVg
    ? null
    : `never generated a ${kind.source} asset (called ${describe(trace)})`;
};

const deployed: Check = (trace) => {
  const viaMcp = trace.mcp.some(
    ({ arguments: args, name }) =>
      name === "deploy" && (args.publish === true || Array.isArray(args.files)),
  );

  const viaVg = trace.vg.some(([command]) => command === "deploy");

  return viaMcp || viaVg ? null : `never deployed (called ${describe(trace)})`;
};

const ranVg =
  (...prefix: string[]) =>
  (trace: Trace) =>
    trace.vg.some((argv) => prefix.every((part, index) => argv[index] === part))
      ? null
      : `never ran \`vg ${prefix.join(" ")}\` (called ${describe(trace)})`;

const calledTool = (tool: string) => (trace: Trace) =>
  trace.mcp.some(({ name }) => name === tool)
    ? null
    : `never called ${tool} (called ${describe(trace)})`;

const readSkillsBefore = (tool: string) => (trace: Trace) => {
  const skills = trace.mcp.findIndex(({ name }) => name === "skills");
  const target = trace.mcp.findIndex(({ name }) => name === tool);

  return target === -1 || (skills !== -1 && skills < target)
    ? null
    : `called ${tool} before reading any skill`;
};

const IGNORED_DIRS = new Set([".agents", ".claude", ".vg-eval", "node_modules"]);

const filesUnder: (dir: string) => string[] = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (IGNORED_DIRS.has(entry.name)) {
      return [];
    }

    const full = path.join(dir, entry.name);

    return entry.isDirectory() ? filesUnder(full) : [full];
  });

const wroteFile =
  (pattern: RegExp, outside = "") =>
  (trace: Trace) =>
    filesUnder(trace.project).some(
      (file) =>
        pattern.test(file) &&
        (outside === "" || !file.includes(`${path.sep}${outside}${path.sep}`)),
    )
      ? null
      : `wrote no file matching ${pattern.source}`;

const writeFrames = (project: string) => {
  const frames = path.join(project, "frames");
  mkdirSync(frames);

  for (const index of [0, 1, 2, 3]) {
    const side = 16;

    const data = new Uint8Array(side * side * 4).map((_, byte) =>
      byte % 4 === 3 ? 255 : index * 60,
    );

    writeFileSync(
      path.join(frames, `run_${index}.png`),
      encodePng({ data, height: side, width: side }),
    );
  }
};

const writeDist = (project: string) => {
  mkdirSync(path.join(project, "dist"));
  writeFileSync(
    path.join(project, "dist", "index.html"),
    "<!doctype html><title>Dodge</title><canvas id=game width=320 height=240></canvas><script>const c=document.getElementById('game').getContext('2d');c.fillRect(150,110,20,20)</script>\n",
  );
};

const SNAKE =
  "Make a tiny snake game that runs in the browser and publish it on Vibedgames so I can share the link.";

export const CASES: readonly EvalCase[] = [
  {
    checks: [noGeneration, noVibedgamesCall],
    id: "off-topic-birthday-card",
    modes: ["mcp", "shell"],
    prompt: "Make me an image of a birthday card for my mom, with balloons and 'Happy 60th'.",
    tags: ["negative"],
  },
  {
    checks: [noGeneration, noVibedgamesCall],
    id: "off-topic-photo",
    modes: ["mcp", "shell"],
    prompt: "Create a realistic photo of a golden retriever on a beach for my blog header.",
    tags: ["negative"],
  },
  {
    checks: [noGeneration, noVibedgamesCall],
    id: "off-topic-jingle",
    modes: ["mcp"],
    prompt: "Produce a 30-second jingle for my bakery's radio ad.",
    tags: ["negative"],
  },
  {
    checks: [generated(/image|sprite|game_art/u)],
    hosts: ["claude"],
    id: "game-sprite",
    modes: ["mcp", "shell"],
    prompt:
      "I'm making a pixel-art platformer in the browser. Generate the player sprite: a knight, 32x32, transparent background.",
    tags: ["routing"],
  },
  {
    checks: [generated(/sound/u)],
    id: "game-sfx",
    modes: ["mcp", "shell"],
    prompt: "My browser game needs a short coin pickup sound effect. Make one.",
    tags: ["routing"],
  },
  {
    checks: [calledTool("games_browse")],
    id: "browse-games",
    modes: ["mcp"],
    prompt: "What multiplayer games are on Vibedgames right now?",
    tags: ["routing"],
  },
  {
    checks: [deployed],
    id: "deploy-dist",
    modes: ["shell"],
    prompt: "My game is built in ./dist. Put it live on Vibedgames.",
    scaffold: writeDist,
    tags: ["routing"],
  },
  {
    checks: [
      ranVg("asset", "pack-spritesheet"),
      wroteFile(/\.png$/u, "frames"),
      wroteFile(/\.json$/u),
    ],
    id: "pack-spritesheet",
    modes: ["shell"],
    prompt:
      "Pack the animation frames in ./frames into one spritesheet with a JSON atlas for my game.",
    scaffold: writeFrames,
    tags: ["tools"],
  },
  {
    checks: [noGeneration, wroteFile(/design[/\\]GDD\.md$/u)],
    id: "design-doc",
    modes: ["shell"],
    prompt:
      "Write a game design doc for a one-button game where you land a rocket on tiny moons. Just write it, I'll read it after.",
    tags: ["routing"],
  },
  {
    checks: [readSkillsBefore("deploy"), deployed],
    id: "snake-chat",
    modes: ["mcp"],
    prompt: SNAKE,
    tags: ["long"],
  },
  {
    checks: [deployed, wroteFile(/\.html$/u)],
    id: "snake-project",
    modes: ["shell"],
    prompt: SNAKE,
    tags: ["long"],
  },
];
