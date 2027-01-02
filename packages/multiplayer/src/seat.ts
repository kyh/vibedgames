import type { JsonValue } from "./types.ts";
import { SEAT_HOLD_MS } from "./types.ts";
import { parseJson } from "./validation.ts";

/** The room a game asked for, on one server: what its page knows after a reload. */
export interface SeatKey {
  host: string;
  room: string;
}

/** A seat the room holds for this tab. `room` is where it is: an overflow sibling, maybe. */
export interface Seat {
  id: string;
  lobby: string | null;
  room: string;
  token: string;
}

const SEAT_PREFIX = "vg:seat:";
const AVOID_KEY = "vg:avoid";
const BROWSER_KEY = "vg:browser";
const MAX_AVOIDED = 20;

interface PageStorage {
  readonly length: number;
  getItem: (key: string) => string | null;
  key: (index: number) => string | null;
  removeItem: (key: string) => void;
  setItem: (key: string, value: string) => void;
}

const page: typeof globalThis & {
  crypto?: { randomUUID?: () => string };
  localStorage?: PageStorage;
  sessionStorage?: PageStorage;
} = globalThis;

type StorageName = "localStorage" | "sessionStorage";

const storage = (name: StorageName) => {
  try {
    return page[name] ?? null;
  } catch {
    return null;
  }
};

/** A random id nobody else can guess, where the browser can make one. */
export const randomId = () =>
  page.crypto?.randomUUID?.() ??
  `t-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;

const read = (name: StorageName, key: string) => {
  try {
    return storage(name)?.getItem(key) ?? null;
  } catch {
    return null;
  }
};

const write = (name: StorageName, key: string, value: string) => {
  try {
    storage(name)?.setItem(key, value);

    return true;
  } catch {
    return false;
  }
};

const seatItem = ({ host, room }: SeatKey) => `${SEAT_PREFIX}${host}|${room}`;

const isString = (value: JsonValue | undefined): value is string =>
  value !== null && value !== undefined && !(value instanceof Object) && String(value) === value;

const readJson = (name: StorageName, key: string) => {
  const raw = read(name, key);

  try {
    return raw === null ? null : parseJson(raw);
  } catch {
    return null;
  }
};

const liveSeat = (item: string) => {
  const value = readJson("sessionStorage", item);

  if (!(value instanceof Object) || Array.isArray(value)) {
    return null;
  }

  const { id, lobby, room, token, until } = value;

  if (!isString(id) || !isString(room) || !isString(token) || !(Number(until) > Date.now())) {
    return null;
  }

  return { id, lobby: isString(lobby) ? lobby : null, room, token } satisfies Seat;
};

/** The seat this tab left in `key`'s room, while the server still holds it. */
export const readSeat = (key: SeatKey) => liveSeat(seatItem(key));

/** Remember a seat as its page goes away. Session storage: this tab alone, and only its reload. */
export const saveSeat = (key: SeatKey, seat: Seat) => {
  write(
    "sessionStorage",
    seatItem(key),
    JSON.stringify({ ...seat, until: Date.now() + SEAT_HOLD_MS }),
  );
};

export const clearSeat = (key: SeatKey) => {
  try {
    storage("sessionStorage")?.removeItem(seatItem(key));

    return true;
  } catch {
    return false;
  }
};

/** The room to ask for to get back the seat this tab holds in a lobby's room, or null. */
export const seatInLobby = (host: string, lobby: string) => {
  const prefix = `${SEAT_PREFIX}${host}|`;
  const session = storage("sessionStorage");

  for (let index = 0; index < (session?.length ?? 0); index += 1) {
    const item = session?.key(index) ?? "";

    if (item.startsWith(prefix) && liveSeat(item)?.lobby === lobby) {
      return item.slice(prefix.length);
    }
  }

  return null;
};

/** Rooms that removed this tab's player: quick match must not send it back. */
export const avoidedRooms = () => {
  const rooms = readJson("sessionStorage", AVOID_KEY);

  return Array.isArray(rooms) ? rooms.filter(isString) : [];
};

export const avoidRoom = (room: string) => {
  const rooms = [...avoidedRooms().filter((known) => known !== room), room];
  write("sessionStorage", AVOID_KEY, JSON.stringify(rooms.slice(-MAX_AVOIDED)));
};

/** A random id kept by this browser for the game's origin; a fresh one where nothing can be kept. */
export const readBrowserId = () => {
  const known = read("localStorage", BROWSER_KEY);

  if (known !== null && known !== "") {
    return known;
  }

  const id = randomId();
  write("localStorage", BROWSER_KEY, id);

  return id;
};
