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
export const MAX_PIECES = 70;

export const BITE_REACH = 1.35;
export const BITE_GAP = 0.5;
export const BITE_WINDUP = 0.2;
export const BITE_DAMAGE = 31;

export const TREE_HP = 90;
export const REGROW = 30;
export const MAX_CLOVERS = 5;

export const RESCUE_REACH = 1.15;

/** Seconds a wolf's player can do nothing before a bot hunts for them. */
export const DOZE = 15;

/** A wolf this close to the pen is hanging round it. */
export const LOITER_REACH = 14;

/** From here on a wolf no longer counts; between the two it counts in part. */
export const LOITER_FAR = 19;

/** Seconds of hanging round before it tells: passing by hardly counts. */
export const HAUNT_TIME = 10;

/** Seconds a caught sheep takes to dig out by itself, with nobody helping and no wolf near. */
export const DIG_TIME = 70;

/** Seconds more it takes for each time a sheep has dug out already: the ground gets harder. */
export const DIG_HARDER = 30;

/** Digging has a beat. A scrape on the beat is worth this many seconds. */
export const DIG_BEAT = 1.1;
export const DIG_TAP = 2.2;

/** How far off the beat a scrape still counts, and how long one that misses costs. */
export const DIG_SLACK = 0.17;
export const DIG_GAP = 0.45;

/** How much faster a bot digs, for the taps it doesn't make. */
export const DIG_BOT = 1.4;

/** How much faster everyone digs while a wolf hangs round the pen. */
export const DIG_HAUNTED = 1;

/** With this few sheep free, the wolves smell where they are. */
export const FEW = 2;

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
    hp: 260,
    label: "Bell tower",
    short: "Bell",
    role: "ultimate",
    size: 2,
  },
  bellows: {
    combo: "blows further",
    cost: 11,
    hint: "blows wolves back and slows them",
    hp: 90,
    label: "Bellows",
    role: "topper",
    size: 2,
  },
  burrow: {
    combo: "",
    cost: 9,
    hint: "dig two: sheep pop from one to the other",
    hp: 110,
    label: "Burrow",
    role: "block",
    size: 2,
  },
  clover: {
    combo: "grows half as many again",
    cost: 11,
    hint: "grows acorns",
    hp: 40,
    label: "Clover",
    role: "topper",
    size: 2,
  },
  coil: {
    combo: "",
    cost: 34,
    hint: "zaps up to three wolves, twice as long if they are slowed",
    hp: 220,
    label: "Storm coil",
    short: "Coil",
    role: "ultimate",
    size: 2,
  },
  crate: {
    combo: "",
    cost: 1,
    hint: "a wall that pays you back when it breaks",
    hp: 84,
    label: "Crate",
    role: "wall",
    size: 2,
  },
  decoy: {
    combo: "bursts and dazes the whole pack",
    cost: 5,
    hint: "a straw sheep that dazes who bites it",
    hp: 20,
    label: "Decoy",
    role: "topper",
    size: 2,
  },
  hedge: {
    combo: "",
    cost: 1,
    hint: "a wall that grows back",
    hp: 95,
    label: "Hedge",
    role: "wall",
    size: 2,
  },
  hive: {
    combo: "bees fly further",
    cost: 13,
    hint: "its bees chase and slow wolves",
    hp: 90,
    label: "Hive",
    role: "topper",
    size: 2,
  },
  hollow: {
    combo: "",
    cost: 3,
    hint: "only sheep squeeze through; teeth reach inside",
    hp: 72,
    label: "Hollow",
    role: "wall",
    size: 2,
  },
  keep: {
    combo: "",
    cost: 14,
    hint: "a castle: sheep on its roof are safe until it falls",
    hp: 950,
    label: "Keep",
    role: "block",
    size: 4,
  },
  lantern: {
    combo: "sees over trees and up hills",
    cost: 6,
    hint: "sees far, spots cloaks",
    hp: 50,
    label: "Lantern",
    role: "topper",
    size: 1,
  },
  mistpot: {
    combo: "",
    cost: 36,
    hint: "wolves outside its mist can't see in",
    hp: 170,
    label: "Mist pot",
    short: "Mist",
    role: "ultimate",
    size: 2,
  },
  oak: {
    combo: "",
    cost: 36,
    hint: "mends what is near and hides sheep under its leaves",
    hp: 300,
    label: "Great oak",
    short: "Oak",
    role: "ultimate",
    size: 2,
  },
  spikes: {
    combo: "throws wolves back too",
    cost: 5,
    hint: "dazes a wolf that touches it",
    hp: 80,
    label: "Spikes",
    role: "topper",
    size: 2,
  },
  stone: {
    combo: "",
    cost: 1,
    hint: "the toughest wall",
    hp: 114,
    label: "Stone",
    role: "wall",
    size: 2,
  },
};

export const TIERS = 3;

/** What the second and third layer of a wall cost. */
export const RAISE_COST = [0, 3, 8] as const;

/** What the first layer's health counts for at each height, and what the height adds by itself. */
export const TIER_HP = [
  [1, 0],
  [1.6, 160],
  [3, 420],
] as const;

export const WARES = ["fangs", "frenzy", "paws", "watch"] as const;

export type Ware = (typeof WARES)[number];

export interface WareSpec {
  cost: number;
  max: number;
  label: string;
  hint: string;
}

export const WARE_SPECS: Record<Ware, WareSpec> = {
  fangs: { cost: 14, hint: "bites hit harder", label: "Fangs", max: 6 },
  frenzy: { cost: 14, hint: "bites come faster", label: "Frenzy", max: 5 },
  paws: { cost: 18, hint: "run faster", label: "Paws", max: 4 },
  watch: { cost: 8, hint: "a stone that watches this spot", label: "Watch", max: 0 },
};
