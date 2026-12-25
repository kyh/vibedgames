import type Phaser from "phaser";

import { sfx } from "../audio/sfx.ts";
import { GameScene } from "../scenes/game-scene.ts";
import type { TrailerInputs } from "../scenes/trailer-staging.ts";
import type { InputState } from "../sys/input.ts";
import { runTrailer } from "./trailer-shell.ts";
import type { TrailerScene } from "./trailer-shell.ts";

const MID = 1392;
const DAIS_Y = 592;
const FLOOR_Y = 624;
const LEDGE_Y = 512;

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

const inp = (o: Partial<InputState> = {}) => ({ ...IDLE, ...o });
const solo: (p1: InputState) => TrailerInputs = (p1) => ({ p1, p2: null });

type Press = (key: string, cond: boolean) => boolean;

const presser: () => Press = () => {
  const done = new Set<string>();

  return (key, cond) => {
    if (!cond || done.has(key)) {
      return false;
    }

    done.add(key);

    return true;
  };
};

const repeater: (everyMs: number) => (t: number, cond: boolean) => boolean = (everyMs) => {
  let last = -1e9;

  return (t, cond) => {
    if (!cond || t - last < everyMs) {
      return false;
    }

    last = t;

    return true;
  };
};

const stallJumper: (everyMs?: number) => (t: number, x: number, closing: boolean) => boolean = (
  everyMs = 500,
) => {
  let lastX = Number.NaN;
  let movingSince = 0;
  let lastJump = -1e9;

  return (t, x, closing) => {
    const moved = Math.abs(x - lastX) > 0.5;
    lastX = x;

    if (moved || !closing) {
      movingSince = t;
    }

    if (t - movingSince < 120 || t - lastJump < everyMs) {
      return false;
    }

    lastJump = t;

    return true;
  };
};

const foeDx = (gs: GameScene) => {
  const w = gs.trailerWorld();
  let best = Infinity;

  for (const e of w.enemies) {
    if (e.body.dead) {
      continue;
    }

    const dx = e.body.x - w.p1.x;

    if (Math.abs(dx) < Math.abs(best)) {
      best = dx;
    }
  }

  return best;
};

const WIDE = 1;
const MED = 2;

const followCam = (gs: GameScene, zoom = MED) => {
  gs.trailerZoom(zoom);
  gs.trailerPin(null);
};

const lockCam = (gs: GameScene, x: number, y: number, zoom = MED) => {
  gs.trailerZoom(zoom);
  gs.trailerPin({ x, y });
};

const fighter = (gs: GameScene, reach = 34) => {
  const swing = repeater(230);
  const hop = stallJumper();

  return (t: number, o: Partial<InputState> = {}) => {
    const dx = foeDx(gs);
    const far = Number.isFinite(dx) && Math.abs(dx) > reach - 6;

    return inp({
      attackPressed: swing(t, Math.abs(dx) < reach),
      jumpHeld: true,
      jumpPressed: hop(t, gs.trailerWorld().p1.x, far),
      left: far && dx < 0,
      right: far && dx > 0,
      ...o,
    });
  };
};

interface SceneBits {
  ticks?: number;
  script?: (t: number) => TrailerInputs;
  camera?: () => void;
  onReveal?: () => void;
  during?: (t: number) => void;
  cleanup?: () => void;
}

interface Beat {
  id: string;
  duration: number;
  build: (gs: GameScene) => SceneBits;
}

const toScene: (gs: GameScene, beat: Beat) => TrailerScene = (gs, beat) => {
  let bits: SceneBits = {};
  let revealed = false;
  const clock = { t: -1 };

  return {
    duration: beat.duration,
    id: beat.id,
    run: (t) => {
      clock.t = t;

      if (!revealed) {
        revealed = true;
        gs.trailerFreeze(0);
        bits.onReveal?.();
      }

      bits.during?.(t);
    },
    setup: () => {
      clock.t = -1;
      revealed = false;
      bits = beat.build(gs);
      const { script } = bits;
      gs.trailerSetInput(script ? () => script(clock.t) : null);

      if (bits.ticks !== undefined && bits.ticks !== 0) {
        gs.trailerTick(bits.ticks);
      }

      if (bits.camera) {
        bits.camera();
      } else {
        followCam(gs);
      }
    },
    teardown: () => {
      gs.trailerSetInput(null);
      gs.trailerFreeze(9999);
      bits.cleanup?.();
    },
  };
};

type Foe = readonly [
  name: "warrior" | "spearman" | "archer" | "bomber",
  x: number,
  y?: number,
  affix?: string,
];

const crowd = (gs: GameScene, foes: readonly Foe[]) => {
  for (const [name, dx, y = DAIS_Y, affix] of foes) {
    gs.trailerSpawnEnemy(name, MID + dx, y, affix);
  }
};

const nightfall: Beat = {
  build: (gs) => {
    gs.trailerStage({
      clock: 6,
      hero: "axion",
      hud: { clock: true, hearts: true },
      mods: { dmg: 2 },
      night: 3,
      playerAt: { x: MID - 150, y: FLOOR_Y },
      quiet: false,
      seed: 101,
    });
    crowd(gs, [
      ["warrior", -60],
      ["warrior", -10],
      ["spearman", 40],
      ["warrior", 90],
    ]);
    const fight = fighter(gs);
    const press = presser();

    return {
      camera: () => {
        followCam(gs, WIDE);
      },
      script: (t) => solo(fight(t, { dashPressed: press("d", t >= 200) })),
      ticks: 24,
    };
  },
  duration: 3000,
  id: "nightfall",
};

const realm: (
  id: string,
  hero: "axion" | "reaper" | "riven" | "mooni" | "salamander",
  night: number,
  castAt: number,
  foes: readonly Foe[],
) => Beat = (id, hero, night, castAt, foes) => ({
  build: (gs) => {
    gs.trailerStage({
      clock: 14,
      fgTrees: false,
      hero,
      mods: { dmg: 2.5 },
      night,
      playerAt: { x: MID, y: DAIS_Y },
      seed: 100 + night,
    });
    crowd(gs, foes);
    const press = presser();
    const fight = fighter(gs);

    return {
      camera: () => {
        followCam(gs);
      },
      script: (t) => solo(fight(t, { specialPressed: press("cast", t >= castAt) })),
      ticks: 16,
    };
  },
  duration: 1500,
  id,
});

const dive: Beat = {
  build: (gs) => {
    gs.trailerStage({
      clock: 20,
      fgTrees: false,
      hero: "axion",
      hud: { combo: true },
      mods: { dive: 0.5, dmg: 3 },
      night: 2,
      playerAt: { x: MID - 78, y: LEDGE_Y },
      seed: 122,
    });
    crowd(gs, [
      ["warrior", -40],
      ["warrior", -16],
      ["warrior", 12],
      ["spearman", 34],
    ]);
    const press = presser();
    const fight = fighter(gs);

    return {
      camera: () => {
        followCam(gs);
      },
      script: (t) => {
        const { body } = gs.trailerWorld().p1;

        if (t >= 1000) {
          return solo(fight(t));
        }

        return solo(
          inp({
            attackPressed: press("dive", t >= 380 && !body.grounded),
            down: t >= 340,
            jumpHeld: t >= 80 && t < 340,
            jumpPressed: press("hop", t >= 80),
            right: body.x < MID - 8,
          }),
        );
      },
      ticks: 4,
    };
  },
  duration: 1900,
  id: "dive",
};

const moonfall: Beat = {
  build: (gs) => {
    gs.trailerStage({
      clock: 24,
      hero: "mooni",
      hud: { banner: true, hearts: true },
      mods: { dmg: 2 },
      night: 8,
      playerAt: { x: MID - 120, y: FLOOR_Y },
      seed: 108,
    });
    crowd(gs, [
      ["warrior", 20],
      ["warrior", 44],
      ["bomber", 64],
    ]);

    return {
      camera: () => {
        lockCam(gs, MID - 20, 540, WIDE);
      },
      onReveal: () => {
        gs.trailerMoonfall(MID + 40, DAIS_Y);
      },
      script: (t) =>
        solo(
          inp({
            jumpHeld: true,
            jumpPressed: t % 500 < 20 && t > 1700,
            right: t >= 1700 && gs.trailerWorld().p1.x < MID + 60,
          }),
        ),
      ticks: 6,
    };
  },
  duration: 3000,
  id: "moonfall",
};

const shrine: Beat = {
  build: (gs) => {
    gs.trailerStage({
      calm: true,
      clock: 6,
      gold: 300,
      hearts: 2,
      hero: "salamander",
      hud: { banner: true, clock: true, hearts: true, purse: true },
      night: 4,
      playerAt: { x: MID - 150, y: FLOOR_Y },
      seed: 110,
    });
    const hop = stallJumper(260);
    let arrived = Number.POSITIVE_INFINITY;

    return {
      camera: () => {
        followCam(gs);
      },
      script: (t) => {
        const { x } = gs.trailerWorld().p1;

        if (x >= MID - 4) {
          arrived = Math.min(arrived, t);
        }

        const down = t >= arrived && t < arrived + 700;

        return solo(
          inp({
            down,
            jumpHeld: !down,
            jumpPressed: !down && hop(t, x, true),
            right: !down && x < MID + 70,
          }),
        );
      },
    };
  },
  duration: 2200,
  id: "shrine",
};

const elites: Beat = {
  build: (gs) => {
    gs.trailerStage({
      clock: 30,
      fgTrees: false,
      hero: "riven",
      hud: { combo: true, hearts: true },
      mods: { chain: 2, crit: 0.55, critMult: 2, dmg: 4 },
      night: 13,
      playerAt: { x: MID, y: DAIS_Y },
      seed: 109,
    });
    crowd(gs, [
      ["warrior", -70, DAIS_Y, "armored"],
      ["warrior", -40, DAIS_Y, "swift"],
      ["warrior", 40, DAIS_Y, "brutal"],
      ["warrior", 66, DAIS_Y, "armored"],
    ]);
    const fight = fighter(gs);

    return {
      camera: () => {
        followCam(gs);
      },
      script: (t) => solo(fight(t)),
      ticks: 20,
    };
  },
  duration: 2300,
  id: "elites",
};

const coopRevive: Beat = {
  build: (gs) => {
    gs.trailerStage({
      clock: 26,
      hearts: 1,
      hero: "axion",
      hero2: "mooni",
      hud: { banner: true, hearts: true },
      mods: { dmg: 2 },
      night: 11,
      player2At: { x: MID + 50, y: DAIS_Y },
      playerAt: { x: MID - 60, y: DAIS_Y },
      seed: 115,
    });
    crowd(gs, [
      ["warrior", 24],
      ["warrior", 76],
    ]);
    const cue = presser();
    const swing = repeater(260);

    return {
      camera: () => {
        followCam(gs);
      },
      during: () => {
        const { p2 } = gs.trailerWorld();

        if (cue("ward", p2 !== null && p2.body.downed)) {
          gs.trailerMods({ armor: 1 });
        }
      },
      script: (t) => {
        const w = gs.trailerWorld();
        const dx = (w.p2 ?? w.p1).x - w.p1.x;

        return {
          p1: inp({
            attackPressed: swing(t, t >= 300 && Math.abs(foeDx(gs)) < 30),
            left: t >= 0 && dx < -12,
            right: t >= 0 && dx > 12,
          }),
          p2: inp(),
        };
      },
      ticks: 60,
    };
  },
  duration: 3400,
  id: "coop-revive",
};

const versusDuel: Beat = {
  build: (gs) => {
    gs.trailerStage({
      hero: "axion",
      hero2: "reaper",
      hud: { banner: true, hearts: true },
      seed: 116,
      versus: true,
      vsState: { guestHp: 2, guestScore: 2, hostHp: 5, hostScore: 2, round: 5 },
    });
    const press = presser();
    const hop = stallJumper();
    const swing = repeater(300);

    return {
      camera: () => {
        lockCam(gs, 256, 190, WIDE);
      },
      script: (t) => {
        const w = gs.trailerWorld();
        const { p2 } = w;

        if (!p2 || w.vs?.phase !== "fighting") {
          return { p1: inp(), p2: inp() };
        }

        const dx = p2.x - w.p1.x;
        const adx = Math.abs(dx);

        const host = inp({
          attackPressed: swing(t, t > 600 && adx < 40 && p2.body.iframes <= 0),
          jumpHeld: true,
          jumpPressed: hop(t, w.p1.x, adx > 26) || press("stomp", t > 320 && adx < 60),
          left: dx < -26,
          right: dx > 26,
        });

        const guest = inp({
          attackPressed: press("b1", t > 520 && adx < 52) || press("b2", t > 1550 && adx < 52),
          jumpHeld: t > 700 && t < 950,
          jumpPressed: press("hop", t > 700 && adx < 90),
          left: -dx < -40,
          right: -dx > 40,
        });

        return { p1: host, p2: guest };
      },
      ticks: 30,
    };
  },
  duration: 2600,
  id: "versus-duel",
};

const fallen: Beat = {
  build: (gs) => {
    gs.trailerStage({
      clock: 40,
      fgTrees: false,
      hearts: 1,
      hero: "salamander",
      hud: { banner: true, hearts: true },
      mods: { dmg: 0.3 },
      night: 9,
      playerAt: { x: MID, y: DAIS_Y },
      seed: 117,
    });
    crowd(gs, [
      ["warrior", -30, DAIS_Y, "brutal"],
      ["warrior", 34, DAIS_Y, "brutal"],
      ["spearman", -56, DAIS_Y, "swift"],
    ]);

    return {
      camera: () => {
        followCam(gs);
      },
      script: () => solo(inp()),
      ticks: 10,
    };
  },
  duration: 1700,
  id: "fallen",
};

type BossCue = readonly [at: number, state: "idle" | "wave" | "jump" | "charge" | "punch"];

const bossBeat: (
  id: string,
  night: number,
  duration: number,
  hpFrac: number,
  cues: readonly BossCue[],
) => Beat = (id, night, duration, hpFrac, cues) => ({
  build: (gs) => {
    gs.trailerStage({
      bossAt: { x: MID + 60, y: DAIS_Y },
      clock: 10,
      fgTrees: false,
      hearts: 4,
      hero: "axion",
      hud: { banner: true, clock: true, hearts: true },
      mods: { armor: 1, dmg: 3 },
      night,
      playerAt: { x: MID - 50, y: DAIS_Y },
      seed: 111,
    });
    const { boss } = gs.trailerWorld();

    if (boss) {
      boss.body.hp = Math.max(1, Math.round(boss.body.maxHp * hpFrac));
      boss.body.forceState("idle");
    }

    const press = presser();
    const swing = repeater(300);

    return {
      camera: () => {
        followCam(gs, WIDE);
      },
      during: (t) => {
        const b = gs.trailerWorld().boss?.body;

        for (const [at, state] of cues) {
          if (press(`${at}`, t >= at) && b && !b.dead) {
            b.forceState(state);
          }
        }
      },
      script: (t) => {
        const w = gs.trailerWorld();
        const b = w.boss?.body;

        if (!b || b.dead) {
          return solo(inp());
        }

        const dx = b.x - w.p1.x;

        return solo(
          inp({
            attackPressed: swing(t, Math.abs(dx) < 50),
            jumpHeld: true,
            jumpPressed: b.state === "charge" && Math.abs(dx) < 80 && press("j", true),
            left: dx < -36,
            right: dx > 36,
          }),
        );
      },
      ticks: 8,
    };
  },
  duration,
  id,
});

const BEATS: Beat[] = [
  nightfall,
  dive,
  realm("realm-ember", "salamander", 7, 60, [
    ["bomber", 70],
    ["bomber", 96],
    ["warrior", -60],
  ]),
  realm("realm-frost", "riven", 12, 420, [
    ["archer", -104],
    ["archer", 100],
    ["warrior", 50],
  ]),
  realm("realm-void", "reaper", 22, 120, [
    ["spearman", -64],
    ["warrior", -40],
    ["warrior", 44],
    ["bomber", 76],
  ]),
  moonfall,
  shrine,
  elites,
  coopRevive,
  versusDuel,
  fallen,
  bossBeat("boss-fan", 5, 1700, 1, [[60, "wave"]]),
  bossBeat("boss-charge", 10, 1700, 0.7, [
    [90, "charge"],
    [1000, "charge"],
  ]),
  bossBeat("boss-kill", 15, 4600, 0.12, [[80, "jump"]]),
];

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
    runTrailer({
      onGesture: () => {
        if (sfx.muted) {
          sfx.toggleMute();
        }

        sfx.unlock();
      },
      scenes: BEATS.map((b) => toScene(scene, b)),
      vignette: false,
    });
  }, 80);
};
