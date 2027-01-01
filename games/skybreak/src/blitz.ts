const wrap = (value: number, size: number) => ((value % size) + size) % size;

/** Rotate the lead each UTC day and change their rival each trip through the roster. */
export const dailyBlitz = <Hero extends string, Stage extends number | string>(
  fighters: readonly Hero[],
  stages: readonly Stage[],
  date = new Date(),
) => {
  const day = date.toISOString().slice(0, 10);
  const index = Math.floor(date.getTime() / 86_400_000);
  const count = fighters.length;
  const offset = 1 + wrap(Math.floor(index / count), count - 1);
  const fighter = fighters[wrap(index, count)];
  const rival = fighters[wrap(index + offset, count)];
  const stage = stages[wrap(index, stages.length)];

  if (fighter === undefined || rival === undefined || fighter === rival || stage === undefined) {
    throw new RangeError("Daily Blitz needs two distinct fighters and a stage");
  }

  return { day, fighter, rival, stage };
};

const unsaved = new Map<string, string>();

const readTime = (key: string) => {
  if (unsaved.has(key)) {
    return unsaved.get(key);
  }

  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

export const bestBlitz = (key: string, day: string) => {
  const [date, time] = readTime(key)?.split("/") ?? [];
  const seconds = Number(time);

  return date === day && Number.isFinite(seconds) && seconds > 0 ? seconds : null;
};

export const recordBlitz = (key: string, day: string, seconds: number) => {
  const best = Math.min(seconds, bestBlitz(key, day) ?? seconds);
  const value = `${day}/${best}`;

  try {
    localStorage.setItem(key, value);
    unsaved.delete(key);
  } catch {
    unsaved.set(key, value);
  }

  return best;
};
