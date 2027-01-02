const WATCH_MS = 60_000;

interface Watch {
  entries: readonly { created_at: Date; kind: string }[] | undefined;
  /** When the credits were last asked for, whether or not they came. */
  now: number;
  /** When the page opened after they paid, or null if they haven't been. */
  since: number | null;
}

/**
 * Where a payment is: none was made, or it is `waiting` to reach the balance, has
 * `landed` there, or has taken too long to go on asking.
 */
export const purchaseWatch = ({ entries, now, since }: Watch) => {
  if (since === null) {
    return "none";
  }

  const landed = entries?.some(
    ({ created_at, kind }) => kind === "purchase" && created_at.getTime() > since - WATCH_MS,
  );

  if (landed === true) {
    return "landed";
  }

  return now < since + WATCH_MS ? "waiting" : "late";
};
