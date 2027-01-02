export const GRID = 64;
export const SEATS = 9;
export const WOLVES = 3;
export const ROOM_ID = "flockfort-v2";
export const LOBBY = "flockfort";
export const FALLBACK_MS = 3500;

export const HEAD_START = 15;
export const ROUND_TIME = 285;
export const RESULTS_TIME = 16;

export const SHEEP_HALF = 0.4;
export const WOLF_HALF = 0.85;
export const PUP_HALF = 0.7;
export const SHEEP_SPEED = 6.75;
export const WOLF_SPEED = 6.9;
export const PUFF_SPEED = 2.4;

export const SHEEP_LEAP = 3.6;
export const WOLF_LEAP = 4.4;
export const SHEEP_LEAP_CD = 10.5;
export const WOLF_LEAP_CD = 10;
export const LEAP_TIME = 0.34;
export const BRACE_CD = 21;
export const BRACE_TIME = 4.5;
export const BRACE_RADIUS = 6;

export const BUILD_REACH = 5;
export const BUILD_GAP = 0.12;

export const BITE_REACH = 1.35;
export const BITE_GAP = 0.5;
export const BITE_WINDUP = 0.14;

/** How much further off a sheep may be when the teeth close than when the bite began. */
export const BITE_SLACK = 1.1;

/** How many bites fell a tree. */
export const TREE_HP = 3;
export const REGROW = 30;

export const RESCUE_REACH = 1.15;

/** Seconds a wolf's player can do nothing before a bot hunts for them. */
export const DOZE = 15;

/** The last seconds of a round, when the wolves are enraged: they run and bite this much faster. */
export const RAGE_TIME = 30;
export const RAGE_SPEED = 1.15;
export const RAGE_BITE = 1.35;

/** With this few sheep free, the wolves smell where they are. */
export const FEW = 1;

export const GRACE = 3.5;

/** From the bite to landing in the pen, when nobody can be freed yet. */
export const FLIGHT = 1.15;

/** A moment on the ground in the pen before a friend's touch counts. */
export const WINDED = 0.3;

/** How long a howl roots a wolf to the spot. */
export const ROOTED = 0.8;

/** Seconds a charging wolf leans back before it goes. */
export const CHARGE_WIND = 0.18;

/** How long a wolf is busy hurling what it caught. */
export const HURL = 0.65;

export const DAY = 54;
export const NIGHT = 27;

export const SHEEP_START = 24;
export const WOLF_START = 14;
export const SHEEP_INCOME = 1.25;
export const WOLF_INCOME = 0.95;
export const CATCH_PAY = 12;
export const RESCUE_PAY = 16;

/** A sheep freed again this soon pays nothing and is safe only for a moment. */
export const AGAIN = 12;
export const AGAIN_GRACE = 0.5;

export const BODY_SEND_HZ = 20;
export const BOT_SEND_HZ = 12;
export const QUIET_MS = 10_000;

/** Longest a wolf can be left without a rest between two dazes. */
export const DAZE_REST = 1.6;

/** Longest a wolf can be thrown about without a rest between two throws. */
export const SHOVE_REST = 4;

/** Part of what a piece cost that comes back when its builder takes it down. */
export const REFUND = 0.5;

/** What is left of the walls of a sheep that gets caught. */
export const CRUMBLE = 0.5;

/** How fast a sheep squeezes through a hollow, against running. */
export const SQUEEZE = 0.6;

/** How long a sheep waits between two trips through a burrow. */
export const TUNNEL_REST = 3;

/** How long a stone stays cracked after a slam. */
export const CRACK_TIME = 7;
export const CRACK_HURT = 2;

/** How far a pounce goes at a marked sheep, against an ordinary one. */
export const MARK_POUNCE = 1.8;

export const PIECE_KINDS = [
  "stone",
  "spikes",
  "keep",
  "bell",
  "hedge",
  "clover",
  "hive",
  "oak",
  "crate",
  "lantern",
  "bellows",
  "coil",
  "hollow",
  "decoy",
  "burrow",
  "mistpot",
] as const;

export type PieceKind = (typeof PIECE_KINDS)[number];

/** What a piece can do for a fort: a wall to stack on, something that sits on a wall, or neither. */
export type PieceRole = "wall" | "topper" | "block" | "ultimate";

export interface PieceSpec {
  size: number;
  cost: number;
  /** How many bites it takes, one to four. Each layer of a wall adds one. */
  hp: number;
  label: string;
  /** Its label where there is little room. */
  short?: string;
  hint: string;
  /** What it gains on top of a wall. */
  combo: string;
  role: PieceRole;
}

export const PIECES: Record<PieceKind, PieceSpec> = {
  bell: {
    combo: "",
    cost: 34,
    hint: "mends the fort and dazes wolves with every toll",
    hp: 4,
    label: "Bell tower",
    short: "Bell",
    role: "ultimate",
    size: 2,
  },
  bellows: {
    combo: "blows further",
    cost: 9,
    hint: "blows wolves back and slows them",
    hp: 2,
    label: "Bellows",
    role: "topper",
    size: 2,
  },
  burrow: {
    combo: "",
    cost: 9,
    hint: "dig two or more: sheep pop from one to the next",
    hp: 2,
    label: "Burrow",
    role: "block",
    size: 2,
  },
  clover: {
    combo: "grows half as many again",
    cost: 11,
    hint: "grows acorns",
    hp: 1,
    label: "Clover",
    role: "topper",
    size: 2,
  },
  coil: {
    combo: "",
    cost: 30,
    hint: "zaps up to three wolves, twice as long if they are slowed",
    hp: 3,
    label: "Storm coil",
    short: "Coil",
    role: "ultimate",
    size: 2,
  },
  crate: {
    combo: "",
    cost: 1,
    hint: "a wall that pays you back when it breaks",
    hp: 1,
    label: "Crate",
    role: "wall",
    size: 2,
  },
  decoy: {
    combo: "bursts and dazes the whole pack",
    cost: 5,
    hint: "a straw sheep that dazes who bites it",
    hp: 1,
    label: "Decoy",
    role: "topper",
    size: 2,
  },
  hedge: {
    combo: "",
    cost: 1,
    hint: "a wall that grows back",
    hp: 1,
    label: "Hedge",
    role: "wall",
    size: 2,
  },
  hive: {
    combo: "bees fly further",
    cost: 13,
    hint: "its bees chase and slow wolves",
    hp: 2,
    label: "Hive",
    role: "topper",
    size: 2,
  },
  hollow: {
    combo: "",
    cost: 3,
    hint: "only sheep squeeze through; teeth reach inside",
    hp: 1,
    label: "Hollow",
    role: "wall",
    size: 2,
  },
  keep: {
    combo: "",
    cost: 14,
    hint: "a castle: sheep on its roof are safe until it falls",
    hp: 4,
    label: "Keep",
    role: "block",
    size: 4,
  },
  lantern: {
    combo: "sees over trees and up hills",
    cost: 6,
    hint: "sees far, spots cloaks",
    hp: 1,
    label: "Lantern",
    role: "topper",
    size: 1,
  },
  mistpot: {
    combo: "",
    cost: 36,
    hint: "wolves outside its mist can't see in",
    hp: 3,
    label: "Mist pot",
    short: "Mist",
    role: "ultimate",
    size: 2,
  },
  oak: {
    combo: "",
    cost: 36,
    hint: "mends what is near and hides sheep under its leaves",
    hp: 4,
    label: "Great oak",
    short: "Oak",
    role: "ultimate",
    size: 2,
  },
  spikes: {
    combo: "throws wolves back too",
    cost: 5,
    hint: "dazes a wolf that touches it",
    hp: 2,
    label: "Spikes",
    role: "topper",
    size: 2,
  },
  stone: {
    combo: "",
    cost: 1,
    hint: "the toughest wall",
    hp: 2,
    label: "Stone",
    role: "wall",
    size: 2,
  },
};

export const TIERS = 3;

/** What the second and third layer of a wall cost. */
export const RAISE_COST = [0, 3, 8] as const;

export const WARES = ["fangs", "frenzy", "paws", "watch"] as const;

export type Ware = (typeof WARES)[number];

export interface WareSpec {
  cost: number;
  max: number;
  label: string;
  hint: string;
}

export const WARE_SPECS: Record<Ware, WareSpec> = {
  fangs: { cost: 45, hint: "each bite on a building counts as two", label: "Fangs", max: 1 },
  frenzy: { cost: 14, hint: "bites come faster", label: "Frenzy", max: 5 },
  paws: { cost: 18, hint: "run faster", label: "Paws", max: 4 },
  watch: { cost: 8, hint: "a stone that watches this spot", label: "Watch", max: 0 },
};
