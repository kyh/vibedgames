declare global {
  interface ImportMetaEnv {
    readonly VITE_PARTY_HOST?: string;
  }

  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}

const page: typeof globalThis & {
  location?: { search: string };
  ytgame?: { IN_PLAYABLES_ENV?: boolean };
} = globalThis;

const PARTY_HOST = "https://party.vibedgames.com";

/** The room worker on the Vibedgames party server. */
export const ROOM_PARTY = "vg-server";

/** The server to dial when the game names none: `VITE_PARTY_HOST` when Vite was given one, else Vibedgames'. */
export const defaultHost = () => {
  const configured = import.meta.env?.VITE_PARTY_HOST;

  return configured === undefined || configured === "" ? PARTY_HOST : configured;
};

/**
 * Whether this page must never dial a server: it was opened with `?offline` or
 * `?offline=1`, or runs inside YouTube Playables, which refuses requests to
 * other hosts. Every client on such a page starts offline by itself; ask this
 * to hide a menu's online choices.
 */
export const isOfflineRequested = () => {
  if (page.ytgame?.IN_PLAYABLES_ENV === true) {
    return true;
  }

  const value = new URLSearchParams(page.location?.search).get("offline");

  // WARNING: a bare ?offline must never dial production; only an explicit 0 opts back in.
  return value !== null && value !== "0";
};
