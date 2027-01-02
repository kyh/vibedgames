/**
 * Maze layout — 25×31 braided maze (every corridor loops, no dead ends),
 * left-right symmetric, generated + validated for full connectivity.
 * 0 = open corridor (den + doorway, no pellet), 1 = wall, 2 = pellet,
 * 3 = power pellet. Border is solid wall — NO tunnel wraparound.
 * Ghost den: rows 11–13 × cols 13–17, doorway up at col 15 and down at
 * (15, 14).
 */
export const MAP: readonly (readonly number[])[] = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1],
  [1, 3, 1, 2, 1, 1, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 1, 1, 2, 1, 3, 1],
  [1, 2, 1, 2, 2, 2, 2, 2, 1, 2, 1, 2, 2, 2, 1, 2, 1, 2, 2, 2, 1, 2, 1, 2, 2, 2, 2, 2, 1, 2, 1],
  [1, 2, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 1, 1, 2, 1],
  [1, 2, 2, 2, 1, 2, 2, 2, 1, 2, 2, 2, 1, 2, 2, 2, 2, 2, 1, 2, 2, 2, 1, 2, 2, 2, 1, 2, 2, 2, 1],
  [1, 1, 1, 2, 1, 2, 1, 2, 1, 1, 1, 2, 1, 2, 1, 1, 1, 2, 1, 2, 1, 1, 1, 2, 1, 2, 1, 2, 1, 1, 1],
  [1, 2, 2, 2, 1, 2, 1, 2, 1, 2, 2, 2, 1, 2, 2, 2, 2, 2, 1, 2, 2, 2, 1, 2, 1, 2, 1, 2, 2, 2, 1],
  [1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1],
  [1, 2, 2, 2, 1, 2, 1, 2, 2, 2, 1, 2, 2, 2, 2, 0, 2, 2, 2, 2, 1, 2, 2, 2, 1, 2, 1, 2, 2, 2, 1],
  [1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 2, 1, 1, 1, 0, 1, 1, 1, 2, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1],
  [1, 2, 1, 2, 2, 2, 2, 2, 1, 2, 2, 2, 1, 0, 0, 0, 0, 0, 1, 2, 2, 2, 1, 2, 2, 2, 2, 2, 1, 2, 1],
  [1, 3, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 0, 0, 0, 0, 0, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 3, 1],
  [1, 2, 1, 2, 2, 2, 1, 2, 2, 2, 1, 2, 1, 0, 0, 0, 0, 0, 1, 2, 1, 2, 2, 2, 1, 2, 2, 2, 1, 2, 1],
  [1, 2, 1, 2, 1, 2, 1, 1, 1, 2, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 2, 1, 1, 1, 2, 1, 2, 1, 2, 1],
  [1, 2, 2, 2, 1, 2, 2, 2, 2, 2, 1, 2, 2, 2, 1, 2, 1, 2, 2, 2, 1, 2, 2, 2, 2, 2, 1, 2, 2, 2, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1, 2, 1, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 2, 2, 2, 1, 2, 2, 2, 1, 2, 2, 2, 1, 2, 1, 2, 1, 2, 1, 2, 2, 2, 1, 2, 2, 2, 1, 2, 2, 2, 1],
  [1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1],
  [1, 2, 1, 2, 2, 2, 1, 2, 2, 2, 1, 2, 2, 2, 1, 2, 1, 2, 2, 2, 1, 2, 2, 2, 1, 2, 2, 2, 1, 2, 1],
  [1, 2, 1, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1, 2, 1],
  [1, 2, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 2, 1],
  [1, 3, 1, 1, 1, 1, 1, 1, 1, 2, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 2, 1, 1, 1, 1, 1, 1, 1, 3, 1],
  [1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
];

export const GRID_ROWS = MAP.length;
export const GRID_COLS = MAP[0]?.length ?? 0;

/**
 * Floor plane height. The legacy build offset the floor half a cell below the
 * actor plane (actors stand at y=0 with the plane at -0.5) — kept verbatim,
 * and now shared so ground-hugging FX land on the visible floor.
 */
export const FLOOR_Y = -0.5;

/** Step animation speed — legacy `animationSpeed` ref. */
export const PACMAN_STEP_SPEED = 5;

/**
 * A chomp that lands while a step is still animating is held this long (s)
 * and fires as the step lands. The legacy build dropped it, which left a dead
 * window in every 200 ms step: held keys and quick double taps went missing.
 */
export const CHOMP_BUFFER_S = 0.15;
export const GHOST_SPEED = 1.5;
export const GHOST_SCARED_SPEED = 0.75;

/** Legacy clamped frame delta to 0.1s to prevent jumps on frame drops. */
export const MAX_DT = 0.1;

export const SCORE_PELLET = 10;
export const SCORE_POWER = 50;
export const SCORE_GHOST = 200;
export const SCARED_MS = 10_000;

/** Last stretch of power mode: ghosts blink + a soft warning note plays. */
export const SCARED_WARN_MS = 2000;
export const SCARED_BLINK_INTERVAL_MS = 250;

/** Odds a ghost greedily chases at a grid center (else pure random). */
export const CHASE_CHANCE = 0.7;

/** Rebuild addition kept: lives + game over (legacy had a soft reset only). */
export const START_LIVES = 3;
export const READY_MS = 900;

/** After a respawn, ghost contact can't kill for this long (anti spawn-camp). */
export const SPAWN_GRACE_MS = 1000;

export const PACMAN_SPAWN = { col: 1, row: 1 } as const;

/** Six ghosts for the bigger maze, spread across the center den. */
export const GHOST_SPAWNS: readonly { col: number; row: number; dir: Dir }[] = [
  { col: 13, dir: "up", row: 12 },
  { col: 14, dir: "left", row: 12 },
  { col: 15, dir: "up", row: 12 },
  { col: 16, dir: "right", row: 12 },
  { col: 17, dir: "up", row: 12 },
  { col: 15, dir: "up", row: 11 },
];

export const GHOST_RESPAWN = { col: 15, row: 12 } as const;

/**
 * Radial hitboxes (2D plane distance, world units). Contact runs every frame
 * — standing still is NOT safe. Catch is forgiving (smaller than the visual
 * overlap, in the player's favor); eating scared ghosts is generous.
 */
export const CATCH_DIST = 0.55;
export const EAT_DIST = 0.8;

/**
 * Chase-cam follow rate (1/s): each frame closes 1 − e^(−rate·dt) of the gap.
 * 6.32 is the legacy 0.1-per-frame lerp at 60 fps, now the same at any frame
 * rate — per frame, it followed twice as tight on a 120 Hz screen and half as
 * tight at 30 fps.
 */
export const CAMERA_FOLLOW_RATE = 6.32;
export const CAM_BACK = 2.5;
export const CAM_HEIGHT = 2;
export const CAM_LOOK_AHEAD = 2;
export const CAM_SELFIE_LOOK_BACK = 1;

export const PAC_RADIUS = 0.5;
export const MOUTH_RADIUS = 0.51;
export const MOUTH_PHI_START = (Math.PI * 7) / 4;
export const MOUTH_PHI_LENGTH = Math.PI / 2;

/** Mouth wedge target opening (rad) while moving; lerped at delta*10/frame. */
export const MOUTH_OPEN_ANGLE = Math.PI / 4;
export const MOUTH_LERP_RATE = 10;

/**
 * Mouth angles quantize to this bucket size (rad) so wedge geometries can be
 * built once and cached (~16 total) instead of rebuilt every frame while
 * chomping. ~2.9° steps — invisible at this size.
 */
export const MOUTH_ANGLE_QUANT = 0.05;

/**
 * Bob: y = sin(t * FREQ + phase) * AMP + BASE; phase staggered per ghost.
 * BASE keeps the marshmallows hovering just off the floor, eye-level with
 * Pacman — they used to float half a cell above him.
 */
export const GHOST_BOB_FREQ = 0.003;
export const GHOST_BOB_AMP = 0.08;
export const GHOST_BOB_BASE = 0.12;

/** Bob phase offset between neighboring ghosts (rad) so they don't move in lockstep. */
export const GHOST_BOB_STAGGER = 1.7;

/** Yaw lerp rate (per second factor) for the face turning toward travel dir. */
export const GHOST_YAW_RATE = 10;

/** Scared: shrink to this scale + tremble at this amplitude (world units). */
export const GHOST_SCARED_SCALE = 0.92;
export const GHOST_TREMBLE_AMP = 0.03;
export const GHOST_TREMBLE_FREQ = 34;

/** Silhouette light on ghosts, stronger than Pacman's, so they lift off the walls. */
export const GHOST_RIM = 0.4;

export const PELLET_RADIUS = 0.11;
export const POWER_PELLET_RADIUS = 0.3;

/** Rest height of the floating power hearts (bob centers here). */
export const HEART_Y = 0.3;

/** Idle pellet bob: y = sin(t·FREQ + cellPhase)·AMP. */
export const PELLET_BOB_AMP = 0.035;
export const PELLET_BOB_FREQ = 2.2;

/** Power-heart breathing pulse: scale 1 ± AMP. */
export const HEART_PULSE_AMP = 0.12;
export const HEART_PULSE_FREQ = 3.4;

/** How far (rad) a heart turns either side of facing the camera: a full spin shows it edge-on, as a slab. */
export const HEART_SWAY = 0.6;

export const COLORS = {
  /** Page background + fog — everything melts into warm cream. */
  bg: 0xff_f8_ec,
  blush: 0xff_9e_b5,
  /** Contact darkness under walls and actors: warm brown, never grey. */
  contact: 0x9a_5f_62,
  /** Pale half of the cushions lying around the maze. */
  cushion: 0xff_f3_e2,
  eye: 0x2e_2a_33,
  floor: 0xff_ee_d8,
  floorDot: 0xf9_d3_bd,
  /** Haze at the foot of the clinic wall: the colour distance dissolves into. */
  fog: 0xf9_ea_de,
  /** The power clock's last two seconds. */
  haloWarn: 0xe0_1f_5c,
  heartGlow: 0xff_5c_8a,
  /** Warm near-black — pure #000 is too harsh for the soft look. */
  mouth: 0x45_39_41,
  pacman: 0xff_de_4e,
  /** Butter pearls — cream-on-cream vanishes against the floor. */
  pellet: 0xff_f3_b8,
  pelletGlow: 0xff_d4_5e,
  /** Light a pearl throws on the floor beneath it. */
  pelletSpill: 0xff_fb_e6,
  power: 0xff_8f_ab,
  /**
   * Deep dusk periwinkle — deliberately OUTSIDE the pastel ghost palette so
   * "scared" reads at chase-cam distance (a pale tint was indistinguishable
   * from the periwinkle ghost's base coat).
   */
  scared: 0x6f_7d_dd,
  /** Scared blink partner color for the wearing-off warning. */
  scaredBlink: 0xf8_f9_ff,
  wall: 0xff_c8_d2,
} as const;

/** Paint of the clinic around the maze: quiet walls, so pink is left for the doors, crosses and hearts. */
export const ROOM = {
  ceiling: 0xff_f6_ea,
  panel: 0xff_e3_e0,
  rail: 0xf8_c8_c8,
  shelf: 0xd9_a9_87,
  sill: 0xe0_b8_98,
  wallHigh: 0xff_f0_dc,
  wallLow: 0xfb_e0_cc,
} as const;

export const GHOST_COLORS: readonly number[] = [0xff_9c_b8, 0xff_c0_7e, 0xa4_ec_bc, 0xb0_a8_f8];

/** Deterministic per-wall lightness wobble so the candy blocks aren't flat. */
export const WALL_TINT_WOBBLE = 0.018;

/** Floor to wall top: low enough that the chase camera sees the next lanes, and ghosts stand clear of the tops. */
export const WALL_HEIGHT = 0.72;

/** Fill is warmer below than above, so shade shifts hue instead of going grey. */
export const HEMI_SKY = 0xf8_f4_f0;
export const HEMI_GROUND = 0xff_dc_c8;
export const HEMI_INTENSITY = 1.6;
export const ENV_INTENSITY = 0.55;
export const KEY_COLOR = 0xff_f2_e2;
export const KEY_INTENSITY = 2.3;
export const TONE_EXPOSURE = 1;

/** Fog near/far in world units. */
export const FOG_NEAR = 12;
export const FOG_FAR = 44;

/** Land squash: y scale dips to 1-SQUASH, x/z bulge, recovers at RATE/s ease-out. */
export const STEP_SQUASH = 0.16;
export const STEP_STRETCH = 0.12;
export const SQUASH_RECOVER_RATE = 9;

/** Trauma added per event (Eiserloh: shake = trauma²). */
export const TRAUMA_CAUGHT = 0.5;
export const TRAUMA_GHOST_EATEN = 0.25;
export const TRAUMA_POWER = 0.18;

/** FOV kick (deg) on power pickup, exponential decay per second. */
export const FOV_KICK_POWER = 6;
export const FOV_KICK_DECAY = 4;
export const BASE_FOV = 75;

/** Title screen: slow orbit around the maze center, scaled to the maze. */
export const TITLE_ORBIT_RADIUS = Math.max(GRID_COLS, GRID_ROWS) * 0.72;
export const TITLE_ORBIT_HEIGHT = Math.max(GRID_COLS, GRID_ROWS) * 0.42;
export const TITLE_ORBIT_SPEED = 0.12;

/** |upperLip.y - lowerLip.y| / |nose.y - chin.y| above this = mouth open. */
export const MOUTH_OPEN_RATIO = 0.07;

/** Cheek asymmetry ratio beyond ±this = head turned left/right; else center. */
export const HEAD_TURN_THRESHOLD = 0.3;
export const HEAD_DEBOUNCE_MS = 1000;

export const BEST_KEY = "pacman-best";

export type Dir = "up" | "down" | "left" | "right";

export const DIRS: readonly Dir[] = ["up", "down", "left", "right"];

/** [dCol, dRow] = [dWorldX, dWorldZ]; up = -z, matching legacy Vector3(0,0,-1). */
export const DIR_VECT = {
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
} satisfies Record<Dir, readonly [number, number]>;

export const OPPOSITE = {
  down: "up",
  left: "right",
  right: "left",
  up: "down",
} satisfies Record<Dir, Dir>;

/** Relative 90° turns (legacy ArrowLeft/ArrowRight semantics). */
export const TURN_LEFT = {
  down: "right",
  left: "down",
  right: "up",
  up: "left",
} satisfies Record<Dir, Dir>;

export const TURN_RIGHT = {
  down: "left",
  left: "up",
  right: "down",
  up: "right",
} satisfies Record<Dir, Dir>;

/** Walkable check. Out-of-bounds is a wall — no wraparound (legacy isValidMove). */
export const isOpen = (col: number, row: number) => {
  if (col < 0 || row < 0 || col >= GRID_COLS || row >= GRID_ROWS) {
    return false;
  }

  return (MAP[row]?.[col] ?? 1) !== 1;
};

export const cellKey = (col: number, row: number) => `${col},${row}`;

export const MP_ROOM = "pacman-v3";
export const MP_MAX_PLAYERS = 4;

/**
 * Room rule: a pac stands in the maze, so the party server drops any report
 * that places one outside the grid before a rival draws it. Score and the
 * spawn count have no hard bound, so they stay unlimited.
 */
export const PAC_LIMITS = {
  x: { max: GRID_COLS - 1, min: 0 },
  z: { max: GRID_ROWS - 1, min: 0 },
};

export const OFFLINE_FALLBACK_MS = 8000;

/** Own pac position/score send rate. */
export const NET_TICK_HZ = 20;

/**
 * The least a rival is drawn behind its fastest recent report (ms): one 50 ms
 * send interval plus a little jitter, the usual floor for a 20 Hz sender. Each
 * rival's clock also measures how much later than that its reports land
 * (`RemoteClock.hold`), and on a route that wanders more the delay grows to
 * cover it: a calm route draws the rival this close, and a jittery one still
 * never runs past the newest report.
 */
export const RIVAL_DELAY_MS = 100;

/**
 * How far past its newest report a rival is carried on when the next one is
 * late (ms) — one whole step. Never past the next cell centre (pac-track): a
 * step once begun always ends there, so this guess is never wrong and a pac
 * whose reports stall finishes its step instead of freezing mid-cell.
 */
export const RIVAL_EXTRAPOLATE_MS = 200;

/**
 * A pellet a rival claimed stays on screen until its drawn pac is this close
 * (cells), so it vanishes into the pac's mouth on the rival's own timeline
 * rather than a cell ahead of it; never longer than RIVAL_EAT_HOLD_MS.
 */
export const RIVAL_EAT_REACH = 0.5;

export const RIVAL_EAT_HOLD_MS = 600;

/**
 * A pellet claim still unanswered after this long (ms) is sent again: it was
 * written into a socket that was already dying. An answer takes one round trip.
 */
export const CLAIM_RETRY_MS = 2000;
