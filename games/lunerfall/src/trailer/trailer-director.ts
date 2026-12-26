import type Phaser from "phaser";

import { sfx } from "../audio/sfx.ts";
import type { EnemyName } from "../data/animations.ts";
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
const CALM_BEAT = 760;
const BOSS_BEAT = 460;
const TITLE_BEAT = 720;
const FRAME = 1000 / 60;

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

const smooth = (k: number) => {
  const c = Math.min(1, Math.max(0, k));

  return c * c * (3 - 2 * c);
};

interface Point {
  x: number;
  y: number;
}

const travel = (gs: GameScene, a: Point, b: Point, from: number, to: number) => (t: number) => {
  const k = smooth((t - from) / (to - from));
  gs.trailerPin({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
};

const settle = (gs: GameScene, to: Point, from: number, until: number) => {
  let glide: ((t: number) => void) | null = null;

  return (t: number) => {
    if (t < from) {
      return;
    }

    if (!glide) {
      const { x, y } = gs.cameras.main.midPoint;
      glide = travel(gs, { x, y }, to, from, until);
    }

    glide(t);
  };
};

const after = (from: number, act: (t: number) => void) => (t: number) => {
  if (t >= from) {
    act(t);
  }
};

const follow = (gs: GameScene, y: number) => () => {
  const { x, y: feet } = gs.trailerWorld().p1;
  gs.trailerPin({ x: x + 24, y: Math.min(y, feet - 6) });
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

const ALWAYS = 9999;

const SAFE = { maxHearts: 60 };

const CLOSE_Y = 556;

const hook: Beat = {
  build: (gs) => {
    const eye = { x: ROOF_X + 20, y: ROOF_Y - 44 };

    return {
      during: [
        travel(gs, { x: eye.x, y: eye.y - 34 }, eye, -1400, 1000),
        once(-1280, () => {
          gs.trailerMoonfall(ROOF_X + 62, ROOF_Y, 1.76);
        }),
        once(420, () => {
          gs.trailerRift("warrior", ROOF_X + 26, ROOF_Y, 0.5);
          gs.trailerRift("warrior", ROOF_X + 44, ROOF_Y, 0.56);
        }),
        once(560, () => {
          gs.trailerRift("spearman", ROOF_X - 60, ROOF_Y, 0.6);
        }),
      ],
      lead: 1400,
      parts: [
        [490, 60, "jump"],
        [1380, 0, "attack"],
        [1620, 0, "attack"],
        [1900, 40, "left"],
        [1950, 0, "attack"],
      ],
      stage: {
        hero: "axion",
        map: HOME,
        mods: { ...SAFE, dmg: 12 },
        moon: { size: 3, x: 200, y: 112 },
        night: 1,
        playerAt: { x: ROOF_X - 16, y: ROOF_Y },
        seed: 41,
        trees: "none",
        truce: ALWAYS,
      },
      zoom: MED,
    };
  },
  duration: NIGHT_BEAT * 5,
  id: "hook",
};

const crossing: Beat = {
  build: (gs) => ({
    cards: { captions: [{ from: 540, text: "HOLD OUT UNTIL THE MOON SETS", to: 2850 }] },
    dress: () => {
      cast(
        gs,
        [
          ["warrior", 838, 384],
          ["warrior", 872, 384],
        ],
        0,
      );
    },
    during: [
      once(1100, () => {
        cast(
          gs,
          [
            ["warrior", 984, BRIDGE_Y],
            ["spearman", 1004, BRIDGE_Y],
            ["warrior", 1024, BRIDGE_Y],
            ["warrior", 1044, BRIDGE_Y],
          ],
          0,
        );
      }),
      settle(gs, { x: 1010, y: 340 }, 2500, 2990),
      once(3000, () => {
        gs.trailerZoom(MED);
      }),
      after(3010, travel(gs, { x: 1016, y: 318 }, { x: 1022, y: 414 }, 3010, 3720)),
      once(3120, () => {
        gs.trailerPace(0.3);
      }),
      once(3740, () => {
        gs.trailerPace(1);
      }),
    ],
    lead: 250,
    parts: [
      [-250, 3250, "right"],
      [90, 420, "jump"],
      [620, 420, "jump"],
      [1000, 0, "dash"],
      [1760, 0, "attack"],
      [1980, 0, "attack"],
      [2340, 420, "jump"],
      [2600, 0, "dash"],
      [2760, 420, "jump"],
      [2940, 900, "down"],
      [2950, 0, "attack"],
    ],
    stage: {
      hero: "axion",
      map: HOME,
      mods: { ...SAFE, dive: 1, dmg: 6, feather: 1 },
      night: 1,
      playerAt: { x: 300, y: ROOF_Y },
      seed: 7,
      truce: ALWAYS,
    },
  }),
  duration: NIGHT_BEAT * 8,
  id: "crossing",
};

const lanterns: Beat = {
  build: (gs) => ({
    dress: () => {
      cast(
        gs,
        [
          ["lantern", 1893, 402],
          ["lantern", 1994, 402],
          ["lantern", 2095, 402],
        ],
        0,
      );
    },
    during: [follow(gs, 376)],
    lead: 200,
    parts: [
      [-200, 9000, "right"],
      [100, 500, "jump"],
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
  duration: NIGHT_BEAT * 3,
  id: "lanterns",
};

const warden: Beat = {
  build: (gs) => ({
    dress: () => {
      cast(gs, [["warden", MID + 6, DAIS_Y]], 0);
    },
    during: [travel(gs, { x: MID - 26, y: CLOSE_Y }, { x: MID + 20, y: CLOSE_Y - 10 }, 0, 2160)],
    parts: [
      [80, 0, "attack"],
      [400, 0, "attack"],
      [650, 300, "jump"],
      [670, 190, "right"],
      [950, 300, "down"],
      [960, 0, "attack"],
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
  duration: NIGHT_BEAT * 4,
  id: "warden",
};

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
  duration: NIGHT_BEAT * 3,
  id: "bomber",
};

const STRUCK = [780, 870, 960] as const;

const storm: Beat = {
  build: (gs) => ({
    cards: { captions: [{ from: 100, text: "NO TWO NIGHTS ALIKE", to: 1500 }] },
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
    lead: 200,
    parts: [
      [-200, 1540, "right"],
      [600, 0, "dash"],
      [1230, 0, "attack"],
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
  duration: NIGHT_BEAT * 3,
  id: "storm",
};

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
    parts: [[770, 0, "attack"]],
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
  duration: NIGHT_BEAT * 2.5,
  id: "blood",
};

const vigil: Beat = {
  build: (gs) => ({
    dress: () => {
      cast(gs, [
        ["warrior", MID - 74, DAIS_Y],
        ["warrior", MID - 50, DAIS_Y],
        ["warrior", MID + 44, DAIS_Y],
        ["spearman", MID + 66, DAIS_Y],
        ["warrior", MID + 90, 608],
      ]);
    },
    during: [travel(gs, { x: MID - 14, y: CLOSE_Y + 4 }, { x: MID + 6, y: CLOSE_Y - 16 }, 0, 1700)],
    parts: [
      [200, 0, "attack"],
      [440, 0, "attack"],
    ],
    stage: {
      beaconAt: { fill: 0.931, x: MID, y: DAIS_Y },
      hero: "axion",
      map: HOME,
      mods: { ...SAFE, dmg: 1 },
      night: 3,
      omen: "vigil",
      playerAt: { x: MID - 10, y: DAIS_Y },
      seed: 13,
    },
    zoom: MED,
  }),
  duration: NIGHT_BEAT * 3,
  id: "vigil",
};

const shrine: Beat = {
  build: (gs) => ({
    cards: { captions: [{ from: 120, text: "SPEND THE CALM", to: 1500 }] },
    during: [travel(gs, { x: MID - 26, y: CLOSE_Y - 6 }, { x: MID, y: CLOSE_Y }, 0, 2400)],
    parts: [
      [60, 420, "right"],
      [640, 900, "down"],
    ],
    stage: {
      calm: true,
      clock: 9,
      gold: 300,
      hero: "axion",
      map: HOME,
      night: 4,
      playerAt: { x: MID - 76, y: DAIS_Y },
      seed: 14,
    },
    zoom: MED,
  }),
  duration: CALM_BEAT * 2,
  id: "shrine",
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

const PAGODA = { x: 304, y: 384 };
const CANOPY = { x: 2264, y: 624 };

const moons = relicBeat({
  at: PAGODA,
  foes: [
    ["warrior", PAGODA.x - 30, PAGODA.y],
    ["warrior", PAGODA.x, PAGODA.y],
    ["spearman", PAGODA.x + 28, PAGODA.y],
    ["warrior", PAGODA.x + 54, PAGODA.y],
    ["warrior", PAGODA.x + 76, PAGODA.y],
    ["warrior", PAGODA.x - 112, PAGODA.y],
    ["warrior", PAGODA.x - 134, PAGODA.y],
  ],
  id: "moons",
  shot: {
    parts: [
      [0, 700, "right"],
      [760, 260, "jump"],
      [760, 420, "left"],
    ],
    stage: {
      hero: "mooni",
      map: HOME,
      mods: { ...SAFE, dmg: 6, moons: 5 },
      night: 7,
      playerAt: { x: PAGODA.x - 74, y: PAGODA.y },
      seed: 15,
      truce: ALWAYS,
    },
  },
});

const thunder = relicBeat({
  at: { x: MID, y: DAIS_Y },
  foes: [
    ["warrior", MID - 72, DAIS_Y],
    ["warrior", MID + 40, DAIS_Y],
    ["warrior", MID + 66, DAIS_Y],
    ["warrior", MID + 100, 608],
  ],
  id: "thunder",
  pace: 0,
  shot: {
    parts: [
      [500, 300, "jump"],
      [880, 700, "down"],
      [890, 0, "attack"],
    ],
    stage: {
      hero: "axion",
      map: HOME,
      mods: { ...SAFE, dive: 0.6, dmg: 9, thunder: 5 },
      night: 17,
      playerAt: { x: MID - 4, y: DAIS_Y },
      seed: 17,
      truce: 0.55,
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
  id: "phantom",
  pace: 0,
  shot: {
    parts: [
      [140, 230, "right"],
      [150, 0, "dash"],
      [640, 230, "right"],
      [650, 0, "dash"],
      [1140, 230, "left"],
      [1150, 0, "dash"],
    ],
    stage: {
      hero: "reaper",
      map: HOME,
      mods: { ...SAFE, dmg: 9, phantom: 9 },
      night: 22,
      playerAt: { x: CANOPY.x - 70, y: CANOPY.y },
      seed: 18,
      truce: ALWAYS,
    },
  },
});

const hunt: Beat = {
  build: (gs) => ({
    dress: () => {
      cast(gs, [["fallen", MID + 52, DAIS_Y]]);
      cast(
        gs,
        [
          ["warrior", MID - 100, DAIS_Y + 16],
          ["warrior", MID - 78, DAIS_Y],
        ],
        0,
      );
    },
    during: [travel(gs, { x: MID - 18, y: CLOSE_Y - 4 }, { x: MID + 2, y: CLOSE_Y - 8 }, 0, 1620)],
    lead: 60,
    parts: [
      [-60, 40, "left"],
      [160, 0, "attack"],
      [420, 0, "attack"],
      [700, 0, "attack"],
    ],
    partner: [
      [-60, 40, "right"],
      [420, 0, "attack"],
      [720, 0, "attack"],
    ],
    stage: {
      hearts: 1,
      hero: "axion",
      hero2: "mooni",
      map: HOME,
      mods: { dmg: 4 },
      night: 9,
      omen: "hunt",
      player2At: { x: MID + 6, y: DAIS_Y },
      playerAt: { x: MID - 42, y: DAIS_Y },
      seed: 19,
    },
    zoom: MED,
  }),
  duration: NIGHT_BEAT * 2.5,
  id: "hunt",
};

const revive: Beat = {
  build: (gs) => ({
    cards: { captions: [{ from: 300, text: "BRING A FRIEND", to: 3050 }] },
    dress: () => {
      cast(gs, [["fallen", MID - 30, DAIS_Y]], 0);
      gs.trailerFell();
    },
    during: [
      travel(gs, { x: MID - 20, y: CLOSE_Y - 6 }, { x: MID + 12, y: CLOSE_Y }, 0, 3240),
      once(1650, () => {
        gs.trailerRift("warrior", MID - 34, DAIS_Y, 0.5);
        gs.trailerRift("warrior", MID + 52, DAIS_Y, 0.5);
      }),
    ],
    parts: [
      [20, 0, "attack"],
      [560, 560, "right"],
      [2430, 40, "left"],
      [2480, 0, "attack"],
    ],
    partner: [
      [2430, 40, "right"],
      [2480, 0, "attack"],
    ],
    stage: {
      hero: "axion",
      hero2: "mooni",
      map: HOME,
      mods: { ...SAFE, dmg: 90 },
      night: 9,
      omen: "hunt",
      player2At: { x: MID + 16, y: DAIS_Y },
      playerAt: { x: MID - 62, y: DAIS_Y },
      seed: 20,
      truce: ALWAYS,
    },
    zoom: MED,
  }),
  duration: NIGHT_BEAT * 6,
  id: "revive",
};

const versus: Beat = {
  build: (gs) => ({
    cards: { captions: [{ from: 100, text: "OR A RIVAL", to: 1560 }] },
    during: [travel(gs, { x: 316, y: 110 }, { x: 352, y: 106 }, 0, 1200)],
    lead: 60,
    parts: [
      [120, 60, "left"],
      [130, 0, "dash"],
      [560, 300, "jump"],
      [500, 520, "right"],
      [990, 0, "attack"],
    ],
    partner: [
      [-60, 420, "left"],
      [140, 0, "attack"],
      [380, 0, "attack"],
      [640, 0, "attack"],
    ],
    stage: {
      hero: "axion",
      hero2: "reaper",
      player2At: { x: 396, y: 144 },
      playerAt: { x: 336, y: 144 },
      seed: 21,
      versus: true,
      vsState: { guestHp: 1, guestScore: 2, hostHp: 3, hostScore: 2, round: 5 },
    },
    zoom: MED,
  }),
  duration: NIGHT_BEAT * 3,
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
}

const bossBeat = ({
  beats,
  boss,
  cues,
  hero,
  id,
  life = 1,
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

const bellwether = bossBeat({
  beats: 3,
  boss: 44,
  cues: [[-300, "wave"]],
  hero: -46,
  id: "bellwether",
  night: 5,
  shot: {
    cards: { captions: [{ from: 60, text: "EVERY FIFTH NIGHT, A BOSS", to: 5000 }] },
    lead: 320,
    parts: [
      [300, 260, "jump"],
      [300, 460, "right"],
      [700, 0, "attack"],
      [940, 400, "down"],
      [950, 0, "attack"],
    ],
    zoom: MED,
  },
  view: [
    { x: MID - 8, y: CLOSE_Y },
    { x: MID + 18, y: CLOSE_Y - 10 },
  ],
});

const cinderking = bossBeat({
  beats: 3,
  boss: 56,
  cues: [[-1100, "cast"]],
  hero: -66,
  id: "cinderking",
  night: 10,
  shot: {
    cards: { captions: [{ from: -5000, text: "EVERY FIFTH NIGHT, A BOSS", to: 1200 }] },
    lead: 1100,
    parts: [
      [200, 110, "right"],
      [220, 0, "dash"],
      [560, 0, "attack"],
      [780, 0, "attack"],
      [1000, 0, "attack"],
    ],
    zoom: MED,
  },
  view: [
    { x: MID - 14, y: CLOSE_Y },
    { x: MID + 14, y: CLOSE_Y - 6 },
  ],
});

const rimewarden = bossBeat({
  beats: 2,
  boss: 66,
  cues: [[-1100, "cast"]],
  hero: -66,
  id: "rimewarden",
  night: 15,
  shot: {
    lead: 1100,
    parts: [
      [260, 110, "right"],
      [280, 0, "dash"],
      [560, 0, "attack"],
      [780, 0, "attack"],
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
  cues: [[-1300, "burrow"]],
  hero: 10,
  id: "blightmaw",
  night: 20,
  shot: {
    lead: 1310,
    parts: [
      [130, 260, "left"],
      [150, 0, "dash"],
      [480, 300, "jump"],
    ],
    zoom: MED,
  },
  view: [
    { x: MID + 6, y: CLOSE_Y },
    { x: MID - 14, y: CLOSE_Y - 10 },
  ],
});

const MOON_HIGH = { size: 3, x: 300, y: 70 };
const SUMMON_AT = BOSS_BEAT * 3;
const SWELL = 700;
const SHUT = 170;
const GONE = { size: 0.01, x: 240, y: -80 };

const sovereign: Beat = {
  build: (gs) => ({
    cards: { captions: [{ from: 100, text: "THE MOON WILL NOT SET", to: SUMMON_AT - 160 }] },
    during: [
      travel(gs, { x: MID - 10, y: 524 }, { x: MID + 12, y: 548 }, 0, BOSS_BEAT * 5),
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
  duration: BOSS_BEAT * 5,
  id: "sovereign",
};

const fight = bossBeat({
  beats: 4,
  boss: 46,
  cues: [[-300, "wave"]],
  hero: -78,
  id: "fight",
  life: 0.7,
  moon: GONE,
  night: 25,
  shot: {
    lead: 320,
    parts: [
      [230, 110, "right"],
      [250, 0, "dash"],
      [460, 90, "right"],
      [560, 0, "attack"],
      [700, 80, "right"],
      [790, 0, "attack"],
      [940, 80, "right"],
      [1030, 0, "attack"],
      [1260, 200, "right"],
      [1420, 0, "special"],
    ],
    zoom: MED,
  },
  view: [
    { x: MID - 14, y: CLOSE_Y - 8 },
    { x: MID + 12, y: CLOSE_Y - 2 },
  ],
});

const slam = bossBeat({
  beats: 4,
  boss: 80,
  cues: [
    [-100, "jump"],
    [1250, "idle"],
  ],
  hero: -40,
  id: "slam",
  life: 0.3,
  moon: GONE,
  night: 25,
  shot: {
    lead: 110,
    parts: [
      [520, 260, "right"],
      [540, 0, "dash"],
      [800, 500, "left"],
      [1300, 0, "attack"],
      [1520, 0, "attack"],
    ],
    zoom: MED,
  },
  view: [
    { x: MID + 10, y: CLOSE_Y - 10 },
    { x: MID - 10, y: CLOSE_Y },
  ],
});

const kill = bossBeat({
  beats: 6.5,
  boss: -40,
  cues: [],
  hero: 40,
  id: "kill",
  life: 0,
  moon: GONE,
  night: 25,
  shot: {
    lead: 100,
    parts: [
      [-80, 420, "jump"],
      [-60, 330, "left"],
      [290, 900, "down"],
      [300, 0, "attack"],
    ],
    zoom: MED,
  },
  slows: [[2120, 0.35]],
  view: [
    { x: MID - 10, y: CLOSE_Y - 16 },
    { x: MID - 34, y: CLOSE_Y - 4 },
  ],
});

const title: Beat = {
  build: (gs) => ({
    cards: { linkAt: TITLE_BEAT * 2, logoAt: TITLE_BEAT },
    during: [
      travel(
        gs,
        { x: ROOF_X + 4, y: ROOF_Y - 58 },
        { x: ROOF_X + 4, y: ROOF_Y - 70 },
        0,
        TITLE_BEAT * 7,
      ),
      once(TITLE_BEAT, () => {
        sfx.nova();
      }),
      once(TITLE_BEAT * 4 - 280, () => {
        cast(gs, [["bomber", ROOF_X + 74, ROOF_Y - 90]]);
      }),
    ],
    parts: [
      [TITLE_BEAT * 4 + 80, 30, "right"],
      [TITLE_BEAT * 5 - 200, 260, "jump"],
      [TITLE_BEAT * 5 - 200, 120, "left"],
      [TITLE_BEAT * 5 + 100, 260, "jump"],
    ],
    stage: {
      hero: "axion",
      map: HOME,
      mods: SAFE,
      moon: { size: 3, x: 240, y: 118 },
      night: 1,
      playerAt: { x: ROOF_X + 4, y: ROOF_Y },
      seed: 26,
      trees: "none",
    },
    zoom: MED,
  }),
  duration: TITLE_BEAT * 7,
  id: "title",
};

const BEATS: Beat[] = [
  hook,
  crossing,
  lanterns,
  warden,
  bomber,
  storm,
  blood,
  vigil,
  shrine,
  thunder,
  moons,
  phantom,
  hunt,
  revive,
  versus,
  bellwether,
  cinderking,
  rimewarden,
  blightmaw,
  sovereign,
  fight,
  slam,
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
      const { dress, lead = 0, partner, parts = [], stage, zoom = WIDE } = shot;
      gs.trailerStage(stage);
      gs.trailerZoom(zoom);
      gs.trailerPin(null);
      dress?.();
      const hero = perform(parts);
      const other = partner ? perform(partner) : null;
      gs.trailerSetInput(() => ({ p1: hero(clock), p2: other ? other(clock) : null }));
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
