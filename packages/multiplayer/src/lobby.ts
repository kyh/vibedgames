import { PartySocket } from "partysocket";

import { avoidedRooms, seatInLobby } from "./seat.ts";
import { defaultHost } from "./server.ts";
import type { JsonValue } from "./types.ts";
import { LOBBY_PARTY } from "./types.ts";
import { parseJson } from "./validation.ts";

/** Which lobby to ask. */
export interface LobbyOptions {
  /** The party server. Omit for the Vibedgames one. */
  host?: string;
  lobby: string;
}

const LOBBY_NAME = /^[\w-]{1,64}$/u;

/** Whether `name` can name a lobby: letters, digits, `-` and `_`, up to 64. */
export const isLobbyName = (name: string) => LOBBY_NAME.test(name);

const isString = (value: JsonValue | undefined): value is string =>
  value !== null && value !== undefined && !(value instanceof Object) && String(value) === value;

const isCount = (value: JsonValue | undefined): value is number => Number.isSafeInteger(value);

const asRecord = (value: JsonValue | undefined) =>
  value instanceof Object && !Array.isArray(value) ? value : null;

const ask = async (options: LobbyOptions, init?: RequestInit) => {
  if (!isLobbyName(options.lobby)) {
    throw new Error(
      `"${options.lobby}" is not a lobby name: use letters, digits, "-" and "_", up to 64`,
    );
  }

  const response = await PartySocket.fetch(
    { host: options.host ?? defaultHost(), party: LOBBY_PARTY, room: options.lobby },
    init,
  );

  if (!response.ok) {
    throw new Error(`lobby "${options.lobby}" answered ${response.status}`);
  }

  const body = asRecord(parseJson(await response.text()));

  if (body === null) {
    throw new Error(`lobby "${options.lobby}" answered something other than an object`);
  }

  return body;
};

const readListing = (value: JsonValue) => {
  const entry = asRecord(value);
  const room = entry?.room;
  const players = entry?.players;

  if (entry === null || !isString(room) || !isCount(players)) {
    return null;
  }

  const { capacity } = entry;

  return {
    capacity: isCount(capacity) ? capacity : null,
    locked: entry.locked === true,
    meta: asRecord(entry.meta) ?? {},
    players,
    room,
  };
};

/**
 * The rooms listed in a lobby, fullest first: each one's id, players, cap,
 * lock and meta. A locked room is listed, so a lobby can show a match in
 * progress, but no quick match sends anyone to it.
 */
export const listRooms = async (options: LobbyOptions) => {
  const { rooms } = await ask(options);

  if (!Array.isArray(rooms)) {
    throw new TypeError(`lobby "${options.lobby}" answered without a room list`);
  }

  return rooms.flatMap((room) => readListing(room) ?? []);
};

/**
 * A room id to join from a lobby: the fullest unlocked room with a free seat,
 * or a new room. The lobby holds the seat for a few seconds, so players
 * matching at once fill one room instead of each opening their own. Pass the
 * `maxPlayers` the client will connect with, so a new room counts as full
 * before its players arrive; then connect with that `room`, the same `lobby`
 * and `maxPlayers`. A tab that reloaded out of a room with `keepSeat` gets that
 * room back while its seat is held, and one a host removed isn't sent back.
 */
export const quickMatch = async (options: LobbyOptions & { maxPlayers?: number }) => {
  const held = seatInLobby(options.host ?? defaultHost(), options.lobby);

  if (held !== null) {
    return held;
  }

  const { room } = await ask(options, {
    body: JSON.stringify({ avoid: avoidedRooms(), maxPlayers: options.maxPlayers ?? null }),
    headers: { "content-type": "application/json" },
    method: "POST",
  });

  if (!isString(room)) {
    throw new TypeError(`lobby "${options.lobby}" answered without a room`);
  }

  return room;
};
