export const GRID = 64;
export const SEATS = 9;
export const WOLVES = 3;
export const ROOM_ID = "flockfort-v1";
export const LOBBY = "flockfort";
export const FALLBACK_MS = 3500;

export const HEAD_START = 15;
export const ROUND_TIME = 285;
export const RESULTS_TIME = 10;

export const SHEEP_HALF = 0.4;
export const WOLF_HALF = 0.85;
export const PUP_HALF = 0.7;
export const SHEEP_SPEED = 6.75;
export const WOLF_SPEED = 7.1;
export const PUFF_SPEED = 2.4;

export const SHEEP_LEAP = 3.6;
export const WOLF_LEAP = 4.4;
export const SHEEP_LEAP_CD = 10.5;
export const WOLF_LEAP_CD = 10;
export const LEAP_TIME = 0.34;
export const BRACE_CD = 21;
export const BRACE_TIME = 4.5;
export const BRACE_RADIUS = 6;
export const HOWL_CD = 20;
export const HOWL_TIME = 4;

export const BUILD_REACH = 5;
export const BUILD_GAP = 0.12;
export const MAX_PIECES = 70;

export const BITE_REACH = 1.35;
export const BITE_GAP = 0.5;
export const BITE_WINDUP = 0.2;
export const BITE_DAMAGE = 23;

export const TREE_HP = 90;
export const REGROW = 30;
export const MAX_CLOVERS = 5;

export const RESCUE_REACH = 1.15;
export const GRACE = 2;

/** From the bite to landing in the pen, when nobody can be freed yet. */
export const FLIGHT = 1.15;

/** A moment on the ground in the pen before a friend's touch counts. */
export const WINDED = 0.3;

/** How long a howl roots a wolf to the spot. */
export const ROOTED = 0.8;

/** How long a wolf is busy hurling what it caught. */
export const HURL = 0.65;

export const DAY = 54;
export const NIGHT = 27;

export const SHEEP_START = 24;
export const WOLF_START = 14;
export const SHEEP_INCOME = 1.2;
export const WOLF_INCOME = 0.95;
export const CATCH_PAY = 16;
export const RESCUE_PAY = 16;

export const BODY_SEND_HZ = 20;
export const BOT_SEND_HZ = 12;
export const QUIET_MS = 10_000;

export const PIECE_KINDS = [
  "bale",
  "post",
  "barn",
  "cobble",
  "hollow",
  "lantern",
  "clover",
  "chime",
  "honey",
  "timber",
] as const;

export type PieceKind = (typeof PIECE_KINDS)[number];

export interface PieceSpec {
  size: number;
  cost: number;
  hp: number;
  label: string;
  hint: string;
}

export const PIECES: Record<PieceKind, PieceSpec> = {
  bale: { cost: 1, hint: "the everyday wall", hp: 60, label: "Bale", size: 2 },
  barn: { cost: 12, hint: "blocks a whole lane", hp: 480, label: "Barn", size: 4 },
  chime: { cost: 15, hint: "mends forts, quickens sheep", hp: 80, label: "Chime", size: 2 },
  clover: { cost: 12, hint: "grows acorns", hp: 40, label: "Clover", size: 2 },
  cobble: { cost: 8, hint: "slow to bite through", hp: 460, label: "Cobble", size: 2 },
  hollow: { cost: 4, hint: "a bale only sheep walk through", hp: 60, label: "Hollow", size: 2 },
  honey: { cost: 14, hint: "slings honey, slows wolves", hp: 90, label: "Honey", size: 2 },
  lantern: { cost: 7, hint: "sees far, spots cloaks", hp: 50, label: "Lantern", size: 1 },
  post: { cost: 1, hint: "plugs a one-tile gap", hp: 30, label: "Post", size: 1 },
  timber: { cost: 3, hint: "a stronger bale", hp: 210, label: "Timber", size: 2 },
};

export const BUILD_MENU: PieceKind[] = [
  "bale",
  "post",
  "barn",
  "cobble",
  "hollow",
  "lantern",
  "clover",
  "chime",
  "honey",
];

export const IMPROVES: Partial<Record<PieceKind, PieceKind>> = { bale: "timber", timber: "cobble" };

export const WARES = [
  "fangs",
  "frenzy",
  "paws",
  "boulder",
  "cloak",
  "gallop",
  "pup",
  "stone",
] as const;

export type Ware = (typeof WARES)[number];

export interface WareSpec {
  cost: number;
  max: number;
  label: string;
  hint: string;
}

export const WARE_SPECS: Record<Ware, WareSpec> = {
  boulder: { cost: 24, hint: "drops on the spot you aim at", label: "Boulder", max: 0 },
  cloak: { cost: 18, hint: "unseen until you bite", label: "Cloak", max: 0 },
  fangs: { cost: 14, hint: "bites hit harder", label: "Fangs", max: 6 },
  frenzy: { cost: 14, hint: "bites come faster", label: "Frenzy", max: 5 },
  gallop: { cost: 12, hint: "a burst of speed", label: "Gallop", max: 0 },
  paws: { cost: 18, hint: "run faster", label: "Paws", max: 4 },
  pup: { cost: 34, hint: "a pup hunts beside you", label: "Pup", max: 0 },
  stone: { cost: 8, hint: "watches this spot", label: "Watch", max: 0 },
};
