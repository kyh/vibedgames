const WHERE = ["auto", "local", "cloud"] as const;

type Where = (typeof WHERE)[number];

const WHERE_HELP =
  "`auto` (the default) runs on this machine when it can, else on Vibedgames' servers; `local` or `cloud` forces one.";

/** The `--where` flag every step that can run either side takes. */
export const whereArg = {
  where: { default: "auto", description: WHERE_HELP, type: "string" },
} as const;

/** Takes `--name value` or `--name=value` out of raw arguments: the rest, and the value if it was there. */
export const takeFlag = (argv: readonly string[], name: string) => {
  const at = argv.findIndex((arg) => arg === name || arg.startsWith(`${name}=`));

  if (at === -1) {
    return { rest: argv, value: undefined };
  }

  const arg = argv[at] ?? "";
  const inline = arg.startsWith(`${name}=`);
  const value = inline ? arg.slice(name.length + 1) : argv[at + 1];

  return { rest: argv.filter((_, i) => i !== at && (inline || i !== at + 1)), value };
};

/** Reads `--where`, or calls `fail` with the fix. */
export const parseWhere = (value: string | undefined, fail: (message: string) => never) =>
  WHERE.find((option) => option === (value ?? "auto")) ?? fail("--where is auto, local or cloud.");

/**
 * Picks the side a step runs on. `canRunHere` is whether this machine has what the step
 * needs; `needs` names it for the error when `--where local` asks for what is missing.
 */
export const chooseWhere = (
  where: Where,
  canRunHere: boolean,
  needs: string,
  fail: (message: string) => never,
) => {
  if (where === "local" && !canRunHere) {
    fail(`--where local needs ${needs}; run without it to use Vibedgames' servers.`);
  }

  return where === "cloud" || !canRunHere ? "cloud" : "local";
};
