import { consola } from "consola";

/** A tool that parses its own flags and prints its own usage. */
export type RawRun = (argv: readonly string[]) => void | Promise<void>;

export interface RawTool {
  description: string;
  load: () => Promise<RawRun>;
}

/** A lazily loaded tool module that exports `run`. */
export const rawTool = (load: () => Promise<{ run: RawRun }>) => async () => {
  const module = await load();

  return module.run;
};

const usage = (group: string, tools: Record<string, RawTool>) =>
  [
    `Usage: vg ${group} <tool> [args]`,
    "",
    ...Object.entries(tools).map(([name, entry]) => `  ${name.padEnd(26)}${entry.description}`),
  ].join("\n");

/**
 * Run `vg <group> <tool> …`, handing the tool its raw arguments. index.ts calls
 * this before citty parses anything, so a tool's own `--help` reaches it.
 */
export const runRawTool = async (
  group: string,
  tools: Record<string, RawTool>,
  argv: readonly string[],
) => {
  const [name = "", ...rest] = argv;

  if (name === "" || name === "--help" || name === "-h") {
    console.log(usage(group, tools));
    process.exit(0);
  }

  const entry = Object.hasOwn(tools, name) ? tools[name] : undefined;

  if (entry === undefined) {
    consola.error(`Unknown ${group} tool: ${name}\n\n${usage(group, tools)}`);
    process.exit(2);
  }

  if (rest.includes("--help") || rest.includes("-h")) {
    console.log(`${entry.description}\n`);
  }

  const run = await entry.load();
  await run(rest);
};
