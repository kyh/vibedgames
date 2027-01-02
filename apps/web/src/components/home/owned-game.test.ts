import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { featuredGames } from "#/components/game/data.ts";

import type { OwnedGame } from "./owned-game.ts";
import { accentOf, cartridgeOf, spriteOf } from "./owned-game.ts";

const now = new Date();

const DEPLOYED: OwnedGame = {
  coverUrl: null,
  createdAt: now,
  currentDeploymentId: "deployment-1",
  deployment: { createdAt: now, fileCount: 1, id: "deployment-1", status: "ready", totalBytes: 1 },
  forkedFrom: null,
  id: "game-1",
  name: null,
  remixable: true,
  slug: "moon-lander",
  sourceCommit: null,
  updatedAt: now,
  userId: "user-1",
};

describe("cartridgeOf", () => {
  test("carries the cover the game ships, and its slug when it has no name", () => {
    const coverUrl = "https://moon-lander.vibedgames.com/og.jpg";
    const cartridge = cartridgeOf({ ...DEPLOYED, coverUrl });

    assert.equal(cartridge.cover, coverUrl);
    assert.equal(cartridge.name, "moon-lander");
    assert.equal(cartridge.accent, accentOf("moon-lander"));
  });

  test("carries the label and clip the site made for a featured game", () => {
    const [featured] = featuredGames;
    assert.ok(featured);

    const coverUrl = `https://${featured.slug}.vibedgames.com/og.jpg`;
    const cartridge = cartridgeOf({ ...DEPLOYED, coverUrl, slug: featured.slug });

    assert.equal(cartridge.cover, `/covers/labels/${featured.slug}.webp`);
    assert.equal(cartridge.accent, featured.accent);
    assert.equal(cartridge.clip, featured.clip);
  });

  test("has no cover until the game is live", () => {
    const cartridge = cartridgeOf({ ...DEPLOYED, currentDeploymentId: null, deployment: null });

    assert.equal(cartridge.cover, null);
    assert.equal(cartridge.live, false);
  });
});

test("spriteOf draws every game something, mirrored, and the same each time", () => {
  for (const slug of ["moon-lander", "tiny-golf", "pong", "a-b", "neon-drift"]) {
    const { pixels, width } = spriteOf(slug);
    const lit = new Set(pixels.map(({ x, y }) => `${x},${y}`));

    assert.ok(pixels.length > 0, slug);
    assert.ok(pixels.every(({ x, y }) => lit.has(`${width - 1 - x},${y}`)));
    assert.deepEqual(spriteOf(slug).pixels, pixels);
  }
});
