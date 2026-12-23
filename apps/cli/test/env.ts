/**
 * Set (or, with `undefined`, delete) environment variables for one test; the
 * cleanup harness puts every touched variable back as it was.
 */
export const stubEnv = (cleanups: (() => void)[], vars: Record<string, string | undefined>) => {
  for (const [name, value] of Object.entries(vars)) {
    const previous = process.env[name];
    cleanups.push(() => {
      if (previous === undefined) {
        Reflect.deleteProperty(process.env, name);
      } else {
        process.env[name] = previous;
      }
    });

    if (value === undefined) {
      Reflect.deleteProperty(process.env, name);
    } else {
      process.env[name] = value;
    }
  }
};
