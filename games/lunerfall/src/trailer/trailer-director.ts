import type Phaser from "phaser";

import { sfx } from "../audio/sfx.ts";
import type { EnemyName, HeroName } from "../data/animations.ts";
import type { RunMods } from "../data/relics.ts";
import type { BossState } from "../entities/boss-body.ts";
import type { HungMoon } from "../render/night-sky.ts";
import { GameScene } from "../scenes/game-scene.ts";
import type { TrailerStageOpts } from "../scenes/trailer-staging.ts";
import type { InputState } from "../sys/input.ts";
import { TrailerCards } from "./trailer-cards.ts";
import type { CardPlan } from "./trailer-cards.ts";
import { runTrailer } from "./trailer-shell.ts";
import type { TrailerScene } from "./trailer-shell.ts";

const NIGHT_BEAT = 540;
const BOSS_BEAT = 460;
const TITLE_BEAT = 720;
const FRAME = 1000 / 60;
const TRAIL = 0.16;

const MID = 1392;
const DAIS_Y = 592;
const FLOOR_Y = 624;

const HOME = 41;
const ROOF_X = 304;
const ROOF_Y = 320;
const BRIDGE_Y = 448;

const WIDE = 1;
const MED = 2;

const IDLE: InputState = {
  attackPressed: false,
  dashPressed: false,
  down: false,
  jumpHeld: false,
  jumpPressed: false,
  left: false,
  right: false,
  specialPressed: false,
  up: false,
};

type Move = "attack" | "dash" | "down" | "jump" | "left" | "right" | "special";

type Window = readonly [from: number, until: number];

type Cue = readonly [from: number, length: number, move: Move];

const HOLDS = {
  attack: null,
  dash: null,
  down: "down",
  jump: "jumpHeld",
  left: "left",
  right: "right",
  special: null,
} as const satisfies Record<Move, keyof InputState | null>;

const PRESSES = {
  attack: "attackPressed",
  dash: "dashPressed",
  down: null,
  jump: "jumpPressed",
  left: null,
  right: null,
  special: "specialPressed",
} as const satisfies Record<Move, keyof InputState | null>;

const perform = (cues: readonly Cue[]) => {
  const pressed = new Set<Cue>();

  return (t: number) => {
    const out = { ...IDLE };

    for (const cue of cues) {
      const [from, length, move] = cue;
      const hold = HOLDS[move];
      const press = PRESSES[move];

      if (hold !== null && t >= from && t < from + length) {
        out[hold] = true;
      }

      if (press !== null && t >= from && !pressed.has(cue)) {
        pressed.add(cue);
        out[press] = true;
      }
    }

    return out;
  };
};

const REACH = 34;
const CLOSE = 12;
const TALL = 30;
const LUNGE = 58;
const SWING_EVERY = 120;
const DASH_EVERY = 620;
const JUMP_EVERY = 520;
const JUMP_HELD = 260;

const STUCK = 90;
const ALWAYS = 9999;

interface Point {
  x: number;
  y: number;
}

type Seat = "p1" | "p2";

const preyOf = (gs: GameScene, seat: Seat, me: Point) => {
  const { boss, enemies, p1, p2, vs } = gs.trailerWorld();
  const rival = seat === "p1" ? p2 : p1;
  const lone = vs === null ? boss : rival;
  const foes = enemies.filter(({ body }) => body.state !== "spawn");
  const alive = [...foes, ...(lone ? [lone] : [])].flatMap(({ body }) => (body.dead ? [] : [body]));
  const far = (at: Point) => Math.abs(at.x - me.x) + Math.abs(at.y - me.y) * 2;

  return alive.toSorted((a, b) => far(a) - far(b))[0] ?? null;
};

const every = (gap: number) => {
  let last = -ALWAYS;

  return {
    ready: (t: number) => t - last >= gap,
    since: (t: number) => t - last,
    spend: (t: number) => {
      last = t;

      return true;
    },
  };
};

const brawler = (gs: GameScene, seat: Seat, windows: readonly Window[]) => {
  const swing = every(SWING_EVERY);
  const dash = every(DASH_EVERY);
  const jump = every(JUMP_EVERY);
  let movedAt = -ALWAYS;

  const wanted = (t: number, me: Point, body: { facing: number; vx: number }) => {
    const target = preyOf(gs, seat, me);

    if (!target) {
      return null;
    }

    const dx = target.x - me.x;
    const dy = target.y - me.y;
    const wide = Math.abs(dx);
    const near = wide < REACH && Math.abs(dy) < TALL;
    const turned = Math.sign(dx) !== body.facing;

    if (near || Math.abs(body.vx) > CLOSE) {
      movedAt = t;
    }

    return {
      attack: near,
      dash: wide > LUNGE && !turned,
      jump: (dy < -TALL && wide < LUNGE) || (dy < -CLOSE && t - movedAt > STUCK),
      walk: wide > CLOSE || turned ? Math.sign(dx) : 0,
    };
  };

  return (t: number) => {
    const { [seat]: me } = gs.trailerWorld();
    const live = windows.some(([from, until]) => t >= from && t < until);

    if (!me || !live) {
      movedAt = t;

      return { ...IDLE };
    }

    const want = wanted(t, me, me.body);

    return {
      ...IDLE,
      attackPressed: want?.attack === true && swing.ready(t) && swing.spend(t),
      dashPressed: want?.dash === true && dash.ready(t) && dash.spend(t),
      jumpPressed: want?.jump === true && jump.ready(t) && jump.spend(t),
      jumpHeld: jump.since(t) < JUMP_HELD,
      left: want?.walk === -1,
      right: want?.walk === 1,
    };
  };
};

const both = (a: InputState, b: InputState) =>
  ({
    attackPressed: a.attackPressed || b.attackPressed,
    dashPressed: a.dashPressed || b.dashPressed,
    down: a.down || b.down,
    jumpHeld: a.jumpHeld || b.jumpHeld,
    jumpPressed: a.jumpPressed || b.jumpPressed,
    left: a.left || b.left,
    right: a.right || b.right,
    specialPressed: a.specialPressed || b.specialPressed,
    up: a.up || b.up,
  }) satisfies InputState;

const seated = (
  gs: GameScene,
  seat: Seat,
  cues: readonly Cue[],
  windows: readonly Window[] = [],
) => {
  const script = perform(cues);
  const brawl = brawler(gs, seat, windows);

  return (t: number) => both(script(t), brawl(t));
};

const smooth = (k: number) => {
  const c = Math.min(1, Math.max(0, k));

  return c * c * (3 - 2 * c);
};

const travel = (gs: GameScene, a: Point, b: Point, from: number, to: number) => (t: number) => {
  const k = smooth((t - from) / (to - from));
  gs.trailerPin({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
};

const follow = (gs: GameScene, y: number, lead = 24) => {
  let at: Point | null = null;

  return () => {
    const { x, y: feet } = gs.trailerWorld().p1;
    const want = { x: x + lead, y: Math.min(y, feet - 6) };
    at = at
      ? { x: at.x + (want.x - at.x) * TRAIL, y: at.y + (want.y - at.y) * TRAIL }
      : { x: want.x, y: want.y };
    gs.trailerPin(at);
  };
};

const once = (at: number, act: () => void) => {
  let done = false;

  return (t: number) => {
    if (t >= at && !done) {
      done = true;
      act();
    }
  };
};

interface Shot {
  stage: TrailerStageOpts;
  lead?: number;
  zoom?: number;
  parts?: readonly Cue[];
  partner?: readonly Cue[];
  brawl?: readonly Window[];
  partnerBrawl?: readonly Window[];
  cards?: CardPlan;
  during?: readonly ((t: number) => void)[];
  dress?: () => void;
}

interface Beat {
  id: string;
  duration: number;
  build: (gs: GameScene) => Shot;
}

type Foe = readonly [name: EnemyName, x: number, y: number, affix?: string];

const cast = (gs: GameScene, foes: readonly Foe[], pace = 1) => {
  for (const [name, x, y, affix] of foes) {
    const { body } = gs.trailerSpawnEnemy(name, x, y, affix);
    body.state = "chase";
    body.speedMult *= pace;
  }
};

const SAFE = { maxHearts: 60 };

const CLOSE_Y = 556;

const RIFT = 0.4;

const swarm = (at: Point, spots: readonly number[], spears = 4) =>
  spots.map(
    (dx, i) => [i % spears === spears - 1 ? "spearman" : "warrior", at.x + dx, at.y] as const,
  );

const rifts = (gs: GameScene, foes: readonly (readonly [at: number, ...foe: Foe])[]) =>
  foes.map(([at, name, x, y]) =>
    once(at, () => {
      gs.trailerRift(name, x, y, RIFT);
    }),
  );

const CANOPY = { x: 2264, y: 624 };

const roof: Beat = {
  build: (gs) => ({
    brawl: [[0, ALWAYS]],
    dress: () => {
      cast(gs, swarm({ x: ROOF_X, y: ROOF_Y }, [-52, -34, 40, 58, 74]), 1.3);
    },
    during: [
      travel(
        gs,
        { x: ROOF_X + 4, y: ROOF_Y - 62 },
        { x: ROOF_X + 20, y: ROOF_Y - 44 },
        0,
        NIGHT_BEAT * 4,
      ),
      ...rifts(gs, [
        [300, "warrior", ROOF_X + 66, ROOF_Y],
        [420, "warrior", ROOF_X - 50, ROOF_Y],
        [700, "warrior", ROOF_X + 30, ROOF_Y],
        [820, "spearman", ROOF_X + 80, ROOF_Y],
        [1000, "warrior", ROOF_X - 30, ROOF_Y],
      ]),
    ],
    lead: 60,
    stage: {
      hero: "axion",
      map: HOME,
      mods: { ...SAFE, dmg: 5 },
      moon: { size: 3, x: 240, y: 112 },
      night: 1,
      playerAt: { x: ROOF_X, y: ROOF_Y },
      seed: 41,
      trees: "none",
      truce: ALWAYS,
    },
    zoom: MED,
  }),
  duration: NIGHT_BEAT * 4,
  id: "roof",
};

const charge: Beat = {
  build: (gs) => ({
    dress: () => {
      cast(gs, [...swarm({ x: 838, y: 384 }, [0, 34, 60])], 0);
      cast(gs, swarm({ x: 984, y: BRIDGE_Y }, [0, 20, 40, 60]), 0);
    },
    during: [
      follow(gs, 400, 40),
      once(1320, () => {
        gs.trailerPace(0.35);
      }),
      once(1720, () => {
        gs.trailerPace(1);
      }),
    ],
    lead: 200,
    parts: [
      [-200, 1960, "right"],
      [100, 0, "dash"],
      [250, 0, "attack"],
      [420, 0, "attack"],
      [560, 420, "jump"],
      [900, 0, "dash"],
      [1000, 420, "jump"],
      [1200, 900, "down"],
      [1210, 0, "attack"],
    ],
    stage: {
      hero: "axion",
      map: HOME,
      mods: { ...SAFE, dive: 1, dmg: 6, feather: 1 },
      night: 1,
      playerAt: { x: 700, y: 384 },
      seed: 7,
      truce: ALWAYS,
    },
    zoom: MED,
  }),
  duration: NIGHT_BEAT * 4,
  id: "charge",
};

const moths: Beat = {
  build: (gs) => ({
    dress: () => {
      cast(
        gs,
        [
          ["moth", 1893, 402],
          ["moth", 1994, 402],
          ["moth", 2095, 402],
        ],
        0,
      );
    },
    during: [follow(gs, 376)],
    lead: 560,
    parts: [
      [-560, 9000, "right"],
      [-260, 500, "jump"],
    ],
    stage: {
      hero: "axion",
      map: HOME,
      mods: { ...SAFE, dmg: 4 },
      night: 3,
      playerAt: { x: 1735, y: 432 },
      seed: 8,
    },
    zoom: MED,
  }),
  duration: NIGHT_BEAT * 1.5,
  id: "moths",
};

interface BrawlPart {
  id: string;
  hero: HeroName;
  night: number;
  beats: number;
  at: Point;
  foes: readonly Foe[];
  more?: readonly (readonly [at: number, ...foe: Foe])[];
  parts?: readonly Cue[];
  mods?: Partial<RunMods>;
  from?: number;
  stage?: Partial<TrailerStageOpts>;
}

const brawlBeat = ({
  at,
  beats,
  foes,
  from = 0,
  hero,
  id,
  mods = {},
  more = [],
  night,
  parts = [],
  stage = {},
}: BrawlPart) =>
  ({
    build: (gs) => ({
      brawl: [[from, ALWAYS]],
      dress: () => {
        cast(gs, foes, 1.2);
      },
      during: [
        travel(
          gs,
          { x: at.x - 16, y: at.y - 34 },
          { x: at.x + 14, y: at.y - 42 },
          0,
          NIGHT_BEAT * beats,
        ),
        ...rifts(gs, more),
      ],
      lead: 60,
      parts,
      stage: {
        hero,
        map: HOME,
        mods: { ...SAFE, dmg: 4, ...mods },
        night,
        playerAt: at,
        seed: night + 40,
        truce: ALWAYS,
        ...stage,
      },
      zoom: MED,
    }),
    duration: NIGHT_BEAT * beats,
    id,
  }) satisfies Beat;

const DAIS = { x: MID, y: DAIS_Y };

const BRIDGE = { x: 880, y: BRIDGE_Y };

const scythe = brawlBeat({
  at: BRIDGE,
  beats: 2.5,
  foes: swarm(BRIDGE, [-66, -48, -30, 34, 50, 68]),
  hero: "reaper",
  id: "scythe",
  more: [
    [350, "warrior", BRIDGE.x - 50, BRIDGE.y],
    [500, "warrior", BRIDGE.x + 60, BRIDGE.y],
    [650, "warrior", BRIDGE.x + 24, BRIDGE.y],
  ],
  night: 6,
  parts: [[40, 0, "special"]],
});

const warden: Beat = {
  build: (gs) => ({
    dress: () => {
      cast(gs, [["warden", MID + 6, DAIS_Y]], 0);
    },
    during: [travel(gs, { x: MID - 26, y: CLOSE_Y }, { x: MID + 20, y: CLOSE_Y - 10 }, 0, 1620)],
    lead: 160,
    parts: [
      [-80, 0, "attack"],
      [120, 0, "attack"],
      [320, 300, "jump"],
      [340, 190, "right"],
      [620, 300, "down"],
      [630, 0, "attack"],
    ],
    stage: {
      hero: "axion",
      map: HOME,
      mods: { ...SAFE, dmg: 3 },
      night: 6,
      playerAt: { x: MID - 34, y: DAIS_Y },
      seed: 9,
      truce: ALWAYS,
    },
    zoom: MED,
  }),
  duration: NIGHT_BEAT * 2.5,
  id: "warden",
};

const staff = brawlBeat({
  at: DAIS,
  beats: 2,
  foes: [...swarm(DAIS, [-60, -40, 36, 52, 70]), ["archer", MID + 118, DAIS_Y + 16]],
  hero: "mooni",
  id: "staff",
  more: [
    [200, "warrior", MID + 44, DAIS_Y],
    [380, "warrior", MID - 40, DAIS_Y],
  ],
  night: 12,
});

const bomber: Beat = {
  build: (gs) => ({
    dress: () => {
      cast(gs, [["bomber", MID - 34, DAIS_Y]]);
      cast(
        gs,
        [
          ["warrior", MID + 40, DAIS_Y],
          ["warrior", MID + 52, DAIS_Y],
          ["warrior", MID + 64, DAIS_Y],
          ["warrior", MID + 76, DAIS_Y],
        ],
        0,
      );
    },
    during: [travel(gs, { x: MID - 30, y: 566 }, { x: MID + 40, y: 566 }, 0, 1600)],
    parts: [[410, 0, "attack"]],
    stage: {
      hero: "axion",
      map: HOME,
      mods: { ...SAFE, dmg: 2 },
      night: 4,
      playerAt: { x: MID - 70, y: DAIS_Y },
      seed: 10,
    },
    zoom: MED,
  }),
  duration: NIGHT_BEAT * 2.5,
  id: "bomber",
};

const STRUCK = [780, 870, 960] as const;

const storm: Beat = {
  build: (gs) => ({
    dress: () => {
      cast(
        gs,
        [...STRUCK.map((x) => ["warrior", x, BRIDGE_Y] as const), ["stormcaller", 1022, BRIDGE_Y]],
        0,
      );

      for (const [i, x] of STRUCK.entries()) {
        gs.trailerBolt(x, BRIDGE_Y, 0.73 + i * 0.27);
      }
    },
    during: [follow(gs, BRIDGE_Y - 36)],
    lead: 560,
    parts: [
      [-560, 1540, "right"],
      [240, 0, "dash"],
      [460, 0, "attack"],
      [870, 0, "attack"],
    ],
    stage: {
      hero: "axion",
      map: HOME,
      mods: { ...SAFE, dmg: 9 },
      night: 11,
      omen: "storm",
      playerAt: { x: 680, y: BRIDGE_Y },
      seed: 11,
      truce: ALWAYS,
    },
    zoom: MED,
  }),
  duration: NIGHT_BEAT * 2,
  id: "storm",
};

const fists = brawlBeat({
  at: CANOPY,
  beats: 2.5,
  foes: swarm(CANOPY, [-58, -38, 40, 56, 74, 92]),
  hero: "salamander",
  id: "fists",
  more: [
    [300, "warrior", CANOPY.x - 44, CANOPY.y],
    [450, "warrior", CANOPY.x + 50, CANOPY.y],
  ],
  night: 22,
  parts: [[620, 0, "special"]],
});

const floorAt = (dx: number) => {
  const off = Math.abs(dx);

  if (off < 80) {
    return DAIS_Y;
  }

  return off < 128 ? DAIS_Y + 16 : FLOOR_Y;
};

const RING = [-108, -94, -80, -66, -52, -38, 38, 52, 66, 80, 94, 108] as const;

const blood: Beat = {
  build: (gs) => ({
    dress: () => {
      cast(
        gs,
        RING.map((dx, i) => [i % 4 === 1 ? "spearman" : "warrior", MID + dx, floorAt(dx)] as const),
        0.3,
      );
    },
    during: [travel(gs, { x: MID, y: CLOSE_Y - 14 }, { x: MID, y: CLOSE_Y }, 0, 760)],
    lead: 530,
    parts: [[240, 0, "attack"]],
    stage: {
      combo: 9,
      hero: "axion",
      map: HOME,
      mods: { ...SAFE, dmg: 4, nova: 6 },
      moon: { size: 2, x: 240, y: 84 },
      night: 8,
      omen: "blood",
      playerAt: { x: MID, y: DAIS_Y },
      seed: 12,
      truce: 0.35,
    },
    zoom: MED,
  }),
  duration: NIGHT_BEAT * 2,
  id: "blood",
};

interface RelicPart {
  id: string;
  foes: readonly Foe[];
  at: Point;
  beats?: number;
  pace?: number;
  shot: Shot;
}

const relicBeat = ({ at, beats = 3, foes, id, pace = 1, shot }: RelicPart) =>
  ({
    build: (gs) => ({
      ...shot,
      dress: () => {
        cast(gs, foes, pace);
      },
      during: [travel(gs, { x: at.x - 16, y: at.y - 36 }, { x: at.x + 16, y: at.y - 42 }, 0, 1620)],
      zoom: MED,
    }),
    duration: NIGHT_BEAT * beats,
    id,
  }) satisfies Beat;

const thunder = relicBeat({
  at: { x: MID, y: DAIS_Y },
  foes: [
    ["warrior", MID - 72, DAIS_Y],
    ["warrior", MID + 40, DAIS_Y],
    ["warrior", MID + 66, DAIS_Y],
    ["warrior", MID + 100, 608],
  ],
  beats: 1.5,
  id: "thunder",
  pace: 0,
  shot: {
    lead: 340,
    parts: [
      [-320, 300, "jump"],
      [80, 700, "down"],
      [90, 0, "attack"],
    ],
    stage: {
      hero: "axion",
      map: HOME,
      mods: { ...SAFE, dive: 0.6, dmg: 9, thunder: 5 },
      night: 17,
      playerAt: { x: MID - 4, y: DAIS_Y },
      seed: 17,
      truce: ALWAYS,
    },
  },
});

const phantom = relicBeat({
  at: CANOPY,
  foes: [
    ["warrior", CANOPY.x - 34, CANOPY.y],
    ["warrior", CANOPY.x - 14, CANOPY.y],
    ["spearman", CANOPY.x + 8, CANOPY.y],
    ["warrior", CANOPY.x + 56, CANOPY.y],
    ["warrior", CANOPY.x + 74, CANOPY.y],
  ],
  beats: 2.5,
  id: "phantom",
  pace: 0,
  shot: {
    brawl: [
      [280, 620],
      [800, 1120],
      [1280, ALWAYS],
    ],
    parts: [
      [140, 230, "right"],
      [150, 0, "dash"],
      [640, 230, "right"],
      [650, 0, "dash"],
      [1140, 230, "left"],
      [1150, 0, "dash"],
    ],
    stage: {
      hero: "riven",
      map: HOME,
      mods: { ...SAFE, dmg: 9, phantom: 9 },
      night: 22,
      playerAt: { x: CANOPY.x - 70, y: CANOPY.y },
      seed: 18,
      truce: ALWAYS,
    },
  },
});

const duo: Beat = {
  build: (gs) => ({
    brawl: [[0, ALWAYS]],
    dress: () => {
      cast(gs, [["fallen", MID + 60, DAIS_Y]]);
      cast(gs, swarm(DAIS, [-70, -54, -30, 36]), 1.2);
    },
    during: [
      travel(gs, { x: MID - 14, y: CLOSE_Y - 4 }, { x: MID + 14, y: CLOSE_Y - 8 }, 0, 1620),
      ...rifts(gs, [
        [400, "warrior", MID - 60, DAIS_Y],
        [700, "warrior", MID - 30, DAIS_Y],
      ]),
    ],
    lead: 60,
    partnerBrawl: [[0, ALWAYS]],
    stage: {
      hero: "axion",
      hero2: "reaper",
      map: HOME,
      mods: { ...SAFE, dmg: 4 },
      night: 9,
      omen: "hunt",
      player2At: { x: MID + 22, y: DAIS_Y },
      playerAt: { x: MID - 20, y: DAIS_Y },
      seed: 19,
    },
    zoom: MED,
  }),
  duration: NIGHT_BEAT * 3,
  id: "duo",
};

const versus: Beat = {
  build: (gs) => ({
    during: [travel(gs, { x: 316, y: 110 }, { x: 352, y: 106 }, 0, 1080)],
    lead: 60,
    brawl: [[60, ALWAYS]],
    partnerBrawl: [[-60, ALWAYS]],
    parts: [[500, 0, "special"]],
    stage: {
      hero: "axion",
      hero2: "reaper",
      player2At: { x: 396, y: 144 },
      playerAt: { x: 336, y: 144 },
      seed: 21,
      versus: true,
      vsState: { guestHp: 5, guestScore: 2, hostHp: 6, hostScore: 2, round: 5 },
    },
    zoom: MED,
  }),
  duration: NIGHT_BEAT * 2,
  id: "versus",
};

type BossCue = readonly [at: number, state: BossState];

interface BossPart {
  id: string;
  night: number;
  beats: number;
  hero: number;
  boss: number;
  life?: number;
  moon?: HungMoon;
  cues: readonly BossCue[];
  view: readonly [Point, Point];
  shot: Omit<Shot, "stage">;
  slows?: readonly (readonly [at: number, tempo: number])[];
  mortalAt?: number;
}

const bossBeat = ({
  beats,
  boss,
  cues,
  hero,
  id,
  life = 1,
  mortalAt = ALWAYS,
  moon,
  night,
  shot,
  slows = [],
  view,
}: BossPart) =>
  ({
    build: (gs) => {
      const direct = cues.map(([at, state]) =>
        once(at, () => {
          gs.trailerWorld().boss?.body.forceState(state);
        }),
      );

      return {
        ...shot,
        dress: () => {
          const body = gs.trailerWorld().boss?.body;

          if (body) {
            body.hp = Math.max(1, body.maxHp * life);
            body.phase = life <= 0.5 ? 2 : 1;
            body.forceState("idle");
          }
        },
        during: [
          ...direct,
          once(mortalAt, () => {
            const body = gs.trailerWorld().boss?.body;

            if (body) {
              body.hp = 1;
            }
          }),
          ...slows.map(([at, tempo]) =>
            once(at, () => {
              gs.trailerPace(tempo);
            }),
          ),
          travel(gs, view[0], view[1], 0, BOSS_BEAT * beats),
        ],
        stage: {
          bossAt: { x: MID + boss, y: DAIS_Y },
          hero: "axion",
          map: HOME,
          mods: { ...SAFE, dmg: 3 },
          moon,
          night,
          playerAt: { x: MID + hero, y: DAIS_Y },
          seed: night,
        },
      };
    },
    duration: BOSS_BEAT * beats,
    id,
  }) satisfies Beat;

const salamander = bossBeat({
  beats: 5,
  boss: 50,
  cues: [
    [-720, "wave"],
    [420, "punch"],
    [1080, "jump"],
  ],
  hero: -46,
  id: "salamander",
  night: 5,
  shot: {
    brawl: [
      [250, 560],
      [860, 1360],
      [2080, ALWAYS],
    ],
    lead: 740,
    parts: [
      [-180, 260, "jump"],
      [-120, 420, "right"],
      [240, 0, "attack"],
      [580, 130, "left"],
      [600, 0, "dash"],
      [1400, 130, "left"],
      [1420, 0, "dash"],
    ],
    zoom: MED,
  },
  view: [
    { x: MID - 8, y: CLOSE_Y },
    { x: MID + 14, y: CLOSE_Y - 10 },
  ],
});

const cinderking = bossBeat({
  beats: 3.5,
  boss: 32,
  cues: [
    [-1100, "cast"],
    [820, "charge"],
  ],
  hero: -84,
  id: "cinderking",
  night: 10,
  shot: {
    brawl: [[400, 1130]],
    lead: 1100,
    parts: [
      [200, 110, "right"],
      [220, 0, "dash"],
      [1140, 50, "right"],
      [1150, 0, "dash"],
    ],
    zoom: MED,
  },
  view: [
    { x: MID - 14, y: CLOSE_Y },
    { x: MID + 14, y: CLOSE_Y - 6 },
  ],
});

const rimewarden = bossBeat({
  beats: 3,
  boss: 36,
  cues: [
    [-1100, "cast"],
    [760, "punch"],
  ],
  hero: -84,
  id: "rimewarden",
  night: 15,
  shot: {
    brawl: [[400, 1060]],
    lead: 1100,
    parts: [
      [260, 110, "right"],
      [280, 0, "dash"],
      [1070, 50, "right"],
      [1080, 0, "dash"],
    ],
    zoom: MED,
  },
  view: [
    { x: MID - 6, y: CLOSE_Y - 4 },
    { x: MID + 20, y: CLOSE_Y - 8 },
  ],
});

const blightmaw = bossBeat({
  beats: 2.5,
  boss: 70,
  cues: [
    [-1690, "burrow"],
    [860, "charge"],
  ],
  hero: 60,
  id: "blightmaw",
  night: 20,
  shot: {
    brawl: [[120, 1160]],
    lead: 1700,
    parts: [
      [-460, 200, "left"],
      [-440, 0, "dash"],
      [1170, 50, "right"],
      [1180, 0, "dash"],
    ],
    zoom: MED,
  },
  view: [
    { x: MID + 6, y: CLOSE_Y },
    { x: MID - 14, y: CLOSE_Y - 10 },
  ],
});

const MOON_HIGH = { size: 3, x: 300, y: 70 };
const SUMMON_AT = 20;
const SWELL = 230;
const SHUT = 170;
const GONE = { size: 0.01, x: 240, y: -80 };

const sovereign: Beat = {
  build: (gs) => ({
    during: [
      travel(gs, { x: MID - 10, y: 524 }, { x: MID + 12, y: 548 }, 0, BOSS_BEAT),
      (t) => {
        const k = Math.max(0, (t - (SUMMON_AT - SWELL)) / SWELL);
        const shut = Math.max(0, (t - (SUMMON_AT - SHUT)) / SHUT);
        const shiver = Math.round(Math.sin(t / 14)) * Math.round(k * 3);

        gs.trailerMoon(
          k < 1
            ? {
                size: (3 + k * k * 0.6) * (1 - shut * shut * 0.95),
                x: MOON_HIGH.x + shiver,
                y: MOON_HIGH.y + shiver,
              }
            : GONE,
        );
      },
      once(SUMMON_AT, () => {
        gs.trailerSummon(MID + 44, DAIS_Y);
      }),
    ],
    lead: 250,
    parts: [[SUMMON_AT + 40, 50, "jump"]],
    stage: {
      hero: "axion",
      map: HOME,
      mods: SAFE,
      moon: MOON_HIGH,
      night: 25,
      playerAt: { x: MID - 60, y: DAIS_Y },
      seed: 25,
      trees: "none",
    },
    zoom: MED,
  }),
  duration: BOSS_BEAT,
  id: "sovereign",
};

const fight = bossBeat({
  beats: 3,
  boss: 46,
  cues: [[-520, "wave"]],
  hero: -78,
  id: "fight",
  life: 0.7,
  moon: GONE,
  night: 25,
  shot: {
    brawl: [[230, 1110]],
    lead: 540,
    parts: [
      [10, 110, "right"],
      [30, 0, "dash"],
      [1130, 60, "right"],
      [1140, 0, "special"],
    ],
    zoom: MED,
  },
  view: [
    { x: MID - 14, y: CLOSE_Y - 8 },
    { x: MID + 12, y: CLOSE_Y - 2 },
  ],
});

const rage = bossBeat({
  beats: 3,
  boss: 60,
  cues: [
    [-1690, "burrow"],
    [760, "cast"],
  ],
  hero: 60,
  id: "rage",
  life: 0.3,
  moon: GONE,
  night: 25,
  shot: {
    brawl: [[120, ALWAYS]],
    lead: 1700,
    parts: [
      [-460, 200, "left"],
      [-440, 0, "dash"],
    ],
    zoom: MED,
  },
  view: [
    { x: MID + 10, y: CLOSE_Y - 10 },
    { x: MID - 10, y: CLOSE_Y },
  ],
});

const KILL_BURST = 1720;

const kill = bossBeat({
  beats: 5,
  boss: -20,
  cues: [],
  hero: 40,
  id: "kill",
  life: 0.2,
  moon: GONE,
  night: 25,
  shot: {
    brawl: [[-80, 900]],
    lead: 100,
    parts: [
      [920, 420, "jump"],
      [1290, 900, "down"],
      [1300, 0, "attack"],
    ],
    zoom: MED,
  },
  mortalAt: 1100,
  slows: [
    [1420, 5],
    [KILL_BURST, 0.4],
  ],
  view: [
    { x: MID - 10, y: CLOSE_Y - 16 },
    { x: MID - 34, y: CLOSE_Y - 4 },
  ],
});

const title: Beat = {
  build: (gs) => ({
    cards: { linkAt: TITLE_BEAT * 1.75, logoAt: TITLE_BEAT * 0.75 },
    during: [
      travel(
        gs,
        { x: ROOF_X + 4, y: ROOF_Y - 58 },
        { x: ROOF_X + 4, y: ROOF_Y - 70 },
        0,
        TITLE_BEAT * 4.5,
      ),
      once(TITLE_BEAT * 0.75, () => {
        sfx.nova();
      }),
      once(-640, () => {
        gs.trailerRift("warrior", ROOF_X + 44, ROOF_Y, RIFT);
      }),
    ],
    lead: 660,
    parts: [
      [TITLE_BEAT - 90, 30, "right"],
      [TITLE_BEAT - 60, 0, "attack"],
    ],
    stage: {
      hero: "axion",
      map: HOME,
      mods: { ...SAFE, dmg: 9, goldMult: 0 },
      moon: { size: 3, x: 240, y: 118 },
      night: 1,
      playerAt: { x: ROOF_X + 4, y: ROOF_Y },
      seed: 26,
      trees: "none",
      truce: ALWAYS,
    },
    zoom: MED,
  }),
  duration: TITLE_BEAT * 4,
  id: "title",
};

const BEATS: Beat[] = [
  roof,
  charge,
  scythe,
  moths,
  warden,
  staff,
  bomber,
  storm,
  fists,
  blood,
  thunder,
  phantom,
  duo,
  versus,
  salamander,
  cinderking,
  rimewarden,
  blightmaw,
  sovereign,
  fight,
  rage,
  kill,
  title,
];

const toScene = (gs: GameScene, cards: TrailerCards, beat: Beat) => {
  let shot: Shot | null = null;
  let revealed = false;
  let clock = -1;

  const play = (t: number) => {
    for (const act of shot?.during ?? []) {
      act(t);
    }
  };

  return {
    duration: beat.duration,
    id: beat.id,
    run: (t) => {
      clock = t;

      if (!revealed) {
        revealed = true;
        gs.trailerFreeze(0);
      }

      play(t);
      cards.update(t, shot?.cards ?? {});
    },
    setup: () => {
      revealed = false;
      cards.hide();
      shot = beat.build(gs);

      const {
        brawl,
        dress,
        lead = 0,
        partner = [],
        partnerBrawl,
        parts = [],
        stage,
        zoom = WIDE,
      } = shot;

      gs.trailerStage(stage);
      gs.trailerZoom(zoom);
      gs.trailerPin(null);
      dress?.();
      const hero = seated(gs, "p1", parts, brawl);
      const other = seated(gs, "p2", partner, partnerBrawl);
      gs.trailerSetInput(() => ({ p1: hero(clock), p2: stage.hero2 ? other(clock) : null }));

      const steps = Math.max(1, Math.round(lead / FRAME));

      for (let i = steps; i > 0; i -= 1) {
        clock = -i * FRAME;
        play(clock);
        gs.trailerTick(1);
      }
    },
    teardown: () => {
      gs.trailerSetInput(null);
      gs.trailerFreeze(9999);
    },
  } satisfies TrailerScene;
};

export const initTrailer = (game: Phaser.Game) => {
  if (!sfx.muted) {
    sfx.toggleMute();
  }

  const poll = window.setInterval(() => {
    const scene = game.scene.getScene("game");

    if (!(scene instanceof GameScene) || !game.scene.isActive("game")) {
      return;
    }

    window.clearInterval(poll);
    scene.trailerFreeze(9999);
    const cards = new TrailerCards(scene);
    runTrailer({
      onGesture: () => {
        if (sfx.muted) {
          sfx.toggleMute();
        }

        sfx.unlock();
      },
      scenes: BEATS.map((b) => toScene(scene, cards, b)),
      vignette: false,
    });
  }, 80);
};
