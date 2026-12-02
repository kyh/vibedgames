const WHERE = ["auto", "local", "cloud"] as const;

type Where = (typeof WHERE)[number];

const WHERE_HELP =
  "`auto` (the default) runs on this machine when it can, else on vibedgames' servers; `local` or `cloud` forces one.";

/** The `--where` flag every step that can run either side takes. */
export const whereArg = {
  where: { default: "auto", description: WHERE_HELP, type: "string" },
} as const;

/** Reads `--where`, or calls `fail` with the fix. */
export const parseWhere = (value: string | undefined, fail: (message: string) => never) =>
  WHERE.find((option) => option === value) ?? fail("--where is auto, local or cloud.");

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
    fail(`--where local needs ${needs}; run without it to use vibedgames' servers.`);
  }

  return where === "cloud" || !canRunHere ? "cloud" : "local";
};
