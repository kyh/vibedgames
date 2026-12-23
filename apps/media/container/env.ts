const text = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed === "" ? undefined : trimmed;
};

/** The folder a job's inputs and outputs live under. */
export const recipeRoot = () => text(process.env.RECIPE_ROOT) ?? "/work";

/** The port the Worker reaches the container on. */
export const port = () => Number(text(process.env.PORT) ?? 8080);
