const minutesNowIn = (tz: string | undefined) => {
  const now = new Date();
  const utc = tz !== undefined && /^(?:utc|gmt|z)$/iu.test(tz.trim());

  return utc
    ? now.getUTCHours() * 60 + now.getUTCMinutes()
    : now.getHours() * 60 + now.getMinutes();
};

const RATE_LIMIT_RE =
  /(?:session|usage|rate)[ -]?limit|rate[ -]?limited|overloaded_error|\b429\b/iu;

const RATE_LIMIT_FALLBACK_MS = 15 * 60_000;
const RATE_LIMIT_SLACK_MS = 2 * 60_000;

/** How long to stand down for a provider's rate limit, or null when `message` is no such failure. */
export const rateLimitDelayMs = (message: string) => {
  if (!RATE_LIMIT_RE.test(message)) {
    return null;
  }

  const m =
    /resets?\s+(?:at\s+)?(?<hour>\d{1,2})(?::(?<minute>\d{2}))?\s*(?<meridiem>am|pm)(?:\s*\((?<tz>[^)]+)\))?/iu.exec(
      message,
    );

  if (!m?.groups) {
    return RATE_LIMIT_FALLBACK_MS;
  }

  const { hour: rawHour, minute, meridiem, tz } = m.groups;
  let hour = Number(rawHour) % 12;

  if (meridiem?.toLowerCase() === "pm") {
    hour += 12;
  }

  const targetMin = hour * 60 + (minute !== undefined && minute !== "" ? Number(minute) : 0);
  const nowMin = minutesNowIn(tz);
  const delta = (targetMin - nowMin + 1440) % 1440;

  return delta * 60_000 + RATE_LIMIT_SLACK_MS;
};
