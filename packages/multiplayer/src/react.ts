import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import type {
  JsonRecord,
  JsonValue,
  MultiplayerOptions,
  RoomInfo,
  SendEventOptions,
} from "./types.ts";
import { MultiplayerClient } from "./client.ts";
import type { MultiplayerSnapshot } from "./client.ts";

/** Functional-updater forms accepted by `updateSharedState`. */
type SharedUpdaterFn<TShared> =
  | ((previous: TShared) => TShared)
  | ((previous: TShared) => Partial<TShared>);

const isSharedUpdaterFn = <TShared>(
  updater: Partial<TShared> | SharedUpdaterFn<TShared>,
): updater is SharedUpdaterFn<TShared> => typeof updater === "function";

export type MultiplayerRoom<TShared = JsonRecord> = MultiplayerSnapshot & {
  sharedState: TShared;
  updateSharedState: (updater: Partial<TShared> | SharedUpdaterFn<TShared>) => void;
  updateMyState: (updater: JsonRecord | ((previous: JsonRecord) => JsonRecord)) => void;
  sendEvent: (event: string, payload: JsonValue, options?: SendEventOptions) => void;
  /** An intent for the host alone; see `MultiplayerClient.sendToHost`. */
  sendToHost: (event: string, payload: JsonValue) => void;
  /** Leave the room and play on alone; see `MultiplayerClient.goOffline`. */
  goOffline: () => void;
  /** Host only: lock the room or set its meta; see `MultiplayerClient.setRoomInfo`. */
  setRoomInfo: (info: Partial<RoomInfo>) => void;
  /** Host only: put a player out of the room, for good with `ban`; see `MultiplayerClient.kick`. */
  kick: (id: string, options?: { ban?: boolean; reason?: string }) => void;
  /** Host only: a new match begins; see `MultiplayerClient.startMatch`. */
  startMatch: () => void;
  /** This page took back the seat it held before a reload; see `MultiplayerClient.resumed`. */
  resumed: boolean;
};

export type UseMultiplayerRoomConfig<TShared> = MultiplayerOptions & {
  initialState?: TShared;
};

export const useMultiplayerRoom = <TShared extends JsonRecord = JsonRecord>(
  config: UseMultiplayerRoomConfig<TShared>,
) => {
  const rules = JSON.stringify([config.tickRate, config.interest, config.limits, config.lobby]);
  const key = `${config.host}/${config.party}/${config.room}/${config.maxPlayers ?? ""}/${rules}/${config.offline === true}/${config.keepSeat === true}`;
  const [entry, setEntry] = useState<{ client: MultiplayerClient; key: string } | null>(null);
  let client = entry !== null && entry.key === key ? entry.client : null;

  if (client === null) {
    client = new MultiplayerClient({
      fallbackMs: config.fallbackMs,
      host: config.host,
      initialState: config.initialState,
      interest: config.interest,
      keepSeat: config.keepSeat,
      limits: config.limits,
      lobby: config.lobby,
      maxPlayers: config.maxPlayers,
      offline: config.offline,
      onClaim: config.onClaim,
      onEvent: config.onEvent,
      onTick: config.onTick,
      party: config.party,
      room: config.room,
      tickRate: config.tickRate,
    });
    setEntry({ client, key });
  }

  useEffect(
    () => () => {
      client.destroy();
    },
    [client],
  );

  const { onClaim, onEvent, onTick } = config;
  useEffect(() => {
    client.setCallbacks({ onClaim, onEvent, onTick });
  }, [client, onClaim, onEvent, onTick]);

  const subscribe = useCallback((listener: () => void) => client.subscribe(listener), [client]);
  const getSnapshot = useCallback(() => client.getSnapshot(), [client]);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot);

  const updateSharedState = useCallback(
    (updater: Partial<TShared> | SharedUpdaterFn<TShared>) => {
      if (isSharedUpdaterFn(updater)) {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/consistent-type-assertions -- the room holds JSON the server relays unchecked; TShared is the caller's claim about it, and the hook has no schema to check it with
        client.updateSharedState((prev) => (updater as (p: TShared) => TShared)(prev as TShared));
      } else {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/consistent-type-assertions -- the room holds JSON the server relays unchecked; TShared is the caller's claim about it, and the hook has no schema to check it with
        client.updateSharedState(updater as TShared);
      }
    },
    [client],
  );

  const updateMyState = useCallback(
    (updater: JsonRecord | ((previous: JsonRecord) => JsonRecord)) => {
      client.updateMyState(updater);
    },
    [client],
  );

  const sendEvent = useCallback(
    (event: string, payload: JsonValue, options?: SendEventOptions) => {
      client.sendEvent(event, payload, options);
    },
    [client],
  );

  const sendToHost = useCallback(
    (event: string, payload: JsonValue) => {
      client.sendToHost(event, payload);
    },
    [client],
  );

  const goOffline = useCallback(() => {
    client.goOffline();
  }, [client]);

  const setRoomInfo = useCallback(
    (info: Partial<RoomInfo>) => {
      client.setRoomInfo(info);
    },
    [client],
  );

  const kick = useCallback(
    (id: string, options?: { ban?: boolean; reason?: string }) => {
      client.kick(id, options);
    },
    [client],
  );

  const startMatch = useCallback(() => {
    client.startMatch();
  }, [client]);

  return useMemo(
    () => ({
      ...snapshot,
      goOffline,
      kick,
      resumed: client.resumed,
      sendEvent,
      sendToHost,
      setRoomInfo,
      startMatch,
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/consistent-type-assertions -- the room holds JSON the server relays unchecked; TShared is the caller's claim about it, and the hook has no schema to check it with
      sharedState: snapshot.sharedState as TShared,
      updateMyState,
      updateSharedState,
    }),
    [
      client,
      snapshot,
      updateSharedState,
      updateMyState,
      sendEvent,
      sendToHost,
      goOffline,
      setRoomInfo,
      kick,
      startMatch,
    ],
  );
};

const useRoom = <TShared extends JsonRecord = JsonRecord>(
  roomOrConfig: MultiplayerRoom<TShared> | (MultiplayerOptions & { initialState?: TShared }),
  initialState?: TShared,
) => {
  if ("connectionStatus" in roomOrConfig) {
    return roomOrConfig;
  }

  // oxlint-disable-next-line react/hooks, react-hooks/rules-of-hooks -- the argument's shape is fixed per call site (a room or a config, never both over time), so this branch is stable across renders
  return useMultiplayerRoom<TShared>({
    ...roomOrConfig,
    initialState: initialState ?? roomOrConfig.initialState,
  });
};

export const useMultiplayerState = <TShared extends JsonRecord = JsonRecord>(
  roomOrConfig: MultiplayerRoom<TShared> | (MultiplayerOptions & { initialState?: TShared }),
  initialState?: TShared,
) => {
  const room = useRoom(roomOrConfig, initialState);
  const { hostId, playerId, updateSharedState } = room;
  const seededForPlayer = useRef<string | null>(null);

  useEffect(() => {
    if (
      hostId === playerId &&
      playerId !== null &&
      initialState &&
      seededForPlayer.current !== playerId
    ) {
      seededForPlayer.current = playerId;
      updateSharedState((prev) => ({ ...initialState, ...prev }));
    }
  }, [hostId, playerId, updateSharedState, initialState]);

  return useMemo(() => [room.sharedState, room.updateSharedState, room] as const, [room]);
};

export const usePlayerState = <TPlayerState extends JsonRecord = JsonRecord>(
  roomOrConfig: MultiplayerRoom | (MultiplayerOptions & { initialState?: JsonRecord }),
  initialState?: TPlayerState,
) => {
  const room = useRoom(roomOrConfig);
  const { playerId, updateMyState } = room;
  const seededForPlayer = useRef<string | null>(null);

  const playerState = useMemo(() => {
    const state =
      room.playerId !== null && room.playerId !== ""
        ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/consistent-type-assertions -- the room holds JSON the server relays unchecked; TPlayerState is the caller's claim about it, and the hook has no schema to check it with
          (room.players[room.playerId]?.state as TPlayerState | undefined)
        : undefined;

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/consistent-type-assertions -- the room holds JSON the server relays unchecked; TPlayerState is the caller's claim about it, and the hook has no schema to check it with
    return state ?? initialState ?? ({} as TPlayerState);
  }, [initialState, room.playerId, room.players]);

  useEffect(() => {
    if (
      initialState &&
      playerId !== null &&
      playerId !== "" &&
      seededForPlayer.current !== playerId
    ) {
      seededForPlayer.current = playerId;
      updateMyState((prev) => ({ ...initialState, ...prev }));
    }
  }, [playerId, updateMyState, initialState]);

  return useMemo(() => [playerState, room.updateMyState, room] as const, [playerState, room]);
};

export const useIsHost = (
  roomOrConfig: MultiplayerRoom | (MultiplayerOptions & { initialState?: JsonRecord }),
) => {
  const room = useRoom(roomOrConfig);

  return room.hostId !== null && room.hostId === room.playerId;
};
