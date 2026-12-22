const text = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed === "" ? undefined : trimmed;
};

/** Where a job's inputs and outputs are kept. */
export const recipeRoot = () => text(process.env.RECIPE_ROOT) ?? "/work";

/** The port the Worker reaches this container on. */
export const port = () => Number(text(process.env.PORT) ?? 8080);
