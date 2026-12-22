/** The secret the dev Worker signs with, or blank when unset. */
export const betterAuthSecret = () => process.env.BETTER_AUTH_SECRET ?? "";
