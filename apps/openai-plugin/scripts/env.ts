const text = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed === "" ? undefined : trimmed;
};

/** The folder `pnpm plugin:openai` was run from, which pnpm hands its scripts. */
export const invokedFrom = () => text(process.env.INIT_CWD) ?? process.cwd();
