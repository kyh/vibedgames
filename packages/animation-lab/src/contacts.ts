import type { Pose, Profile } from "./analysis.ts";

export const contactWindows = (samples: readonly Pose[], profile: Profile) => {
  const contacts = { ...profile.contacts };

  for (const joint of profile.feet ?? []) {
    if (contacts[joint]) {
      continue;
    }

    const heights = samples.map(
      (s) => (s.points?.[joint]?.[1] ?? Number.NaN) + (s.travel?.[1] ?? 0),
    );

    const floor = Math.min(...heights);
    let start = -1;
    const windows: [number, number][] = [];
    const end = samples.length - 1;

    for (const [i, y] of heights.entries()) {
      const planted = y <= floor + (profile.contactHeight ?? 0.025);

      if (planted && start < 0) {
        start = i;
      }

      if (start >= 0 && (!planted || i === end)) {
        const stop = planted ? i : i - 1;

        if (stop - start >= 2) {
          windows.push([start / end, stop / end]);
        }

        start = -1;
      }
    }

    contacts[joint] = windows;
  }

  return contacts;
};
