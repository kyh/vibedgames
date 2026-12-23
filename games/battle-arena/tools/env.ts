const text = (value: string | undefined) => {
  const trimmed = value?.trim();

  return trimmed === "" ? undefined : trimmed;
};

/** The running viewer the shots are taken from. */
export const viewerUrl = () => text(process.env.VG_URL) ?? "http://localhost:5194/?viewer=1";

/** A browser session to share instead of opening and closing one. */
export const sharedSession = () => text(process.env.VG_SESSION);
