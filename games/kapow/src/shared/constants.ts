/** Cells across and down. Odd, so the board has a centre cell. */
export const GRID = 49;

/** Bodies in a match: people first, bots fill the rest. */
export const MATCH_SIZE = 64;

/** People a room seats; the rest of `MATCH_SIZE` are bots. */
export const MAX_PEOPLE = 48;

/** Room id; bump the suffix with every incompatible wire change. */
export const ROOM_ID = "kapow-v1";

/** How long to wait for the party server before playing a local room. */
export const FALLBACK_MS = 3500;

/** Seconds a bomb burns before it goes off. */
export const FUSE = 2.4;

/** Seconds between bombs in one chain going off. */
export const CHAIN_DELAY = 0.07;

/** Seconds a blast stays hot. */
export const FIRE_TIME = 0.6;

/** Cells per second at no speed pick-ups, and what each pick-up adds. */
export const BASE_SPEED = 3.6;
export const SPEED_STEP = 0.55;
export const MAX_SPEED_UPS = 5;

export const START_BOMBS = 1;
export const MAX_BOMBS = 7;
export const START_RANGE = 2;
export const MAX_RANGE = 8;

/** Half the width of a body, in cells: how much of a blast cell it must overlap to burn. */
export const BODY_RADIUS = 0.3;

/** Chance an opened crate leaves a pick-up. */
export const DROP_CHANCE = 0.34;

/** Seconds from the go to the first ring of the zone. */
export const ZONE_START = 38;

/** Seconds of warning before a ring falls. */
export const ZONE_WARN = 3;

/** Seconds between rings at the start and at the end. */
export const ZONE_GAP_FIRST = 4.2;
export const ZONE_GAP_LAST = 2.4;

/** Seconds a ring takes to fall all the way round. */
export const ZONE_SWEEP = 1.6;

/** The zone stops when this many cells are left across: the final square. */
export const ZONE_FINAL = 5;
export const ZONE_SUDDEN_DELAY = 20;
export const ZONE_SUDDEN_GAP = 8;

/** Seconds of countdown before a round. */
export const COUNTDOWN = 3;

/** Seconds the winner's lap of honour lasts before the results. */
export const VICTORY_TIME = 5;

/** Seconds from the results to the next round. */
export const RESULTS_TIME = 9;

/** A guest silent this long (a hidden or frozen tab) is out: it can no longer judge its own blasts. */
export const GUEST_QUIET_MS = 10_000;

/** People who join this long after the go still take over a bot. */
export const LATE_JOIN = 25;

/** Most bodies a frame's host write may carry before it waits for the next. */
export const BOT_SEND_HZ = 12;
export const BODY_SEND_HZ = 20;

/** Longest frame the sim steps in one go. */
export const MAX_DT = 1 / 20;

export const PICKUPS = ["bomb", "fire", "speed"] as const;

export type PickupKind = (typeof PICKUPS)[number];
