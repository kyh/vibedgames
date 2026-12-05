import { useSyncExternalStore } from "react";

const STORAGE_KEY = "vg:sound";

const listeners = new Set<() => void>();
let enabled: boolean | null = null;

const stored = () => {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
};

const persist = (next: boolean) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, next ? "on" : "off");

    return true;
  } catch {
    return false;
  }
};

const read = () => {
  enabled ??= stored();

  return enabled;
};

const notify = () => {
  for (const listener of listeners) {
    listener();
  }
};

const onStorage = (event: StorageEvent) => {
  if (event.key === STORAGE_KEY) {
    enabled = stored();
    notify();
  }
};

const subscribe = (listener: () => void) => {
  if (listeners.size === 0) {
    window.addEventListener("storage", onStorage);
  }

  listeners.add(listener);

  return () => {
    listeners.delete(listener);

    if (listeners.size === 0) {
      window.removeEventListener("storage", onStorage);
    }
  };
};

/** Turn the site's sound on or off, and remember it on this browser. */
export const setSiteSound = (next: boolean) => {
  enabled = next;
  persist(next);
  notify();
};

/**
 * Whether the site's sound is on: the one switch every embedded game follows.
 * On until the player turns it off; the choice persists and syncs across tabs.
 */
export const useSiteSound = () => useSyncExternalStore(subscribe, read, () => true);
