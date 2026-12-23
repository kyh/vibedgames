/** The secret the dev Worker signs with, exactly as its binding holds it, or blank when unset. */
export const betterAuthSecret = () => process.env.BETTER_AUTH_SECRET ?? "";
