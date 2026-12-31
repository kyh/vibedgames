import { readStored, writeStored } from "@repo/embed";

export interface PresentationSettings {
  effects: "full" | "focused";
  motion: "system" | "reduced";
  view: "standard" | "close";
}

const KEY = "moba:presentation";
const listeners = new Set<() => void>();

export const parsePresentationSettings: (raw: string | null) => PresentationSettings = (raw) => {
  const defaults: PresentationSettings = { effects: "full", motion: "system", view: "standard" };

  try {
    const value: unknown = JSON.parse(raw ?? "null");

    if (!(value instanceof Object) || Array.isArray(value)) {
      return defaults;
    }

    return {
      effects: "effects" in value && value.effects === "focused" ? "focused" : "full",
      motion: "motion" in value && value.motion === "reduced" ? "reduced" : "system",
      view: "view" in value && value.view === "close" ? "close" : "standard",
    };
  } catch {
    return defaults;
  }
};

let settings = parsePresentationSettings(readStored(KEY));

export const presentationSettings: () => Readonly<PresentationSettings> = () => settings;

/** Blocked embed storage loses persistence, never the current preference. */
export const setPresentationSettings = (next: PresentationSettings) => {
  settings = { ...next };

  writeStored(KEY, JSON.stringify(settings));

  for (const listener of listeners) {
    listener();
  }
};

export const watchPresentationSettings = (listener: () => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

let reducedMotionQuery: MediaQueryList | null = null;

/** The OS preference or the in-game motion setting: skip entrance/pulse motion. */
export const reducedMotion = () => {
  reducedMotionQuery ??= window.matchMedia("(prefers-reduced-motion: reduce)");

  return reducedMotionQuery.matches || settings.motion === "reduced";
};
