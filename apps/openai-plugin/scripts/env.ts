/** Where the person ran the command: pnpm moves the script to its package first. */
export const invokedFrom = () => {
  const from = process.env.INIT_CWD?.trim();

  return from === undefined || from === "" ? process.cwd() : from;
};
