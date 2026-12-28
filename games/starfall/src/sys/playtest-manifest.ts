import { publishPlaytest } from "@vibedgames/playtest";

import { SHIP_DEAD_ZONE, SHIP_THRUST_RAMP } from "../shared/constants.ts";
import { PATHS, TREES } from "../shared/upgrades.ts";
import type { Diagnostics } from "../shared/diag.ts";

const FULL_THRUST_REACH = SHIP_DEAD_ZONE + SHIP_THRUST_RAMP;
const BRAKE_REACH = SHIP_DEAD_ZONE / 2;
const STANDOFF_GAP = 170;
const EVADE_RANGE = 320;
const WALL_RANGE = 260;
const PICKUP_ARRIVE = 12;

const clamp = (v: number) => Math.min(0.98, Math.max(0.02, v));

const steer = (game: Diagnostics, dx: number, dy: number, reach: number) => {
  const len = Math.hypot(dx, dy) || 1;
  const { w, h, zoom } = game.view;

  return {
    pointer: {
      down: true,
      x: clamp(0.5 + ((dx / len) * reach * zoom) / Math.max(1, w)),
      y: clamp(0.5 + ((dy / len) * reach * zoom) / Math.max(1, h)),
    },
  };
};

const towardCentre = (game: Diagnostics) =>
  steer(
    game,
    game.walls.right - game.walls.left,
    game.walls.down - game.walls.up,
    FULL_THRUST_REACH,
  );

const attack = (game: Diagnostics | null) => {
  if (!game) {
    return null;
  }

  const { target } = game;

  if (!target) {
    return towardCentre(game);
  }

  const closeEnough = target.dist - target.radius <= STANDOFF_GAP;

  return steer(game, target.aimDx, target.aimDy, closeEnough ? BRAKE_REACH : FULL_THRUST_REACH);
};

const wallPush = (d: number) => (d < WALL_RANGE ? 1 / Math.max(20, d) : 0);

const evade = (game: Diagnostics | null) => {
  if (!game) {
    return null;
  }

  let ex = 0;
  let ey = 0;

  for (const t of game.threats) {
    if (t.gap < EVADE_RANGE) {
      const push = 1 / Math.max(20, t.gap);
      ex -= (t.dx / Math.max(1, t.dist)) * push;
      ey -= (t.dy / Math.max(1, t.dist)) * push;
    }
  }

  ex += wallPush(game.walls.left) - wallPush(game.walls.right);
  ey += wallPush(game.walls.up) - wallPush(game.walls.down);

  if (ex === 0 && ey === 0) {
    return attack(game);
  }

  return steer(game, ex, ey, FULL_THRUST_REACH);
};

const shop = (game: Diagnostics | null) => {
  if (!game?.shop) {
    return attack(game);
  }

  return steer(game, game.shop.dx, game.shop.dy, game.docked ? BRAKE_REACH : FULL_THRUST_REACH);
};

const collect = (game: Diagnostics | null) => {
  const pickup = game?.pickups[0];

  if (!game || !pickup) {
    return attack(game);
  }

  return steer(
    game,
    pickup.dx,
    pickup.dy,
    pickup.dist > PICKUP_ARRIVE ? FULL_THRUST_REACH : BRAKE_REACH,
  );
};

const picks = PATHS.map((path, i) => {
  const { limbs, name, trunk } = TREES[path];

  const order = limbs
    .map((limb) => `${limb.skills.join(" > ")} > ${limb.crown.join(" or ")}`)
    .join(", or ");

  return [
    `pick_${path}`,
    {
      description: `In a shop: mark the next skill on the ${name} tree (${trunk.join(" > ")}, then ${order}). Again marks the next one it could be.`,
      keys: [`Digit${i + 1}`],
    },
  ] as const;
});

const shopping = {
  ...Object.fromEntries(picks),
  buy: {
    description:
      "Buy the marked skill. Only when game.docked and game.buyable is not empty. A choice that shuts others needs it twice.",
    keys: ["Enter"],
  },
};

export const publishStarfallPlaytest = () => {
  publishPlaytest<Diagnostics>({
    actions: shopping,
    goal: [
      "Top-down space shooter and mining game in 10-minute rounds. Raise game.score: kills are worth 5-28, and every piece of ore you scoop scores 1 (IRON), 3 (LUMEN) or 8 (CORE). Shots dig rock and free the ore in it. Ore buys upgrades at shops; dying drops everything you carry and costs ~2.5 s, but keeps your upgrades.",
      "game.ore is how much you carry, game.buyable the skills it pays for. When buyable is not empty, use `shop` to fly to game.shop, then `pick_*` and `buy` once game.docked. Inside a shop nothing can hurt you and you cannot fire. The first skill picks the tree for the round; at each fork, one side shuts the other.",
      "game.noise is how loud your digging is, 0 to 1: it brings more and tougher enemies, and at 1 a swarm comes for you. Stop digging for a while when it passes ~0.7 and it fades.",
      "game.shield is your health (game.shieldMax full); it refills after ~2.5 s without damage, and at 0 the next hit kills. Asteroids, enemy hulls and enemy shots all drain it on contact. game.invulnerable = nothing can hurt you right now. While game.alive is false you are waiting to respawn and no move matters.",
      "game.target is what `attack` shoots (dx/dy from the ship, +dx right, +dy down; dist px; aimErrorDeg = how far the nose is off it, under ~6 means shots are landing). game.threats lists the nearest dangers, tightest first: gap = free px between hulls, closing = px/s towards you (negative = moving away). game.pickups are the nearest ore/weapons/shield mods/boosters.",
      "Default to `attack`. Your view is ~200 ms old, so act early: pick `evade` once threats[0].gap is under ~110 with closing above 0, or under ~60 regardless, or when shield is below 35 and any threat gap is under ~200; go back to `attack` as soon as the gap opens past ~150. Pick `collect` when a pickup is within ~400 px and no threat gap is under ~110.",
    ].join(" "),
    move: {
      attack: {
        description:
          "Attack run: fly to firing range of game.target, stop, keep the nose on it and hold fire. The way to score — the default.",
        reflex: attack,
      },
      collect: {
        description:
          "Fly straight to the nearest pickup (game.pickups[0]), firing ahead. Only when nothing dangerous is close.",
        reflex: collect,
      },
      evade: {
        description:
          "Break away at full thrust from the nearest threats and walls, firing ahead to clear the path. Use when something is about to hit you or the shield is low.",
        reflex: evade,
      },
      shop: {
        description: "Fly to the nearest shop (game.shop), firing ahead until you are in it.",
        reflex: shop,
      },
    },
  });
};
