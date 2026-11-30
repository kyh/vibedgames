import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { gameArtImage } from "./mcp-game-art";

describe("gameArtImage", () => {
  test("frames a sprite as a design brief on a transparent background", () => {
    const image = gameArtImage({
      asset_type: "sprite",
      prompt: "pixel-art knight",
      wait_seconds: 20,
    });

    assert.strictEqual(image.background, "transparent");
    assert.match(image.prompt, /^a 2D game sprite/u);
    assert.match(image.prompt, /pixel-art knight/u);
    assert.match(image.prompt, /no recognizable likeness/u);
    assert.strictEqual(image.image_urls, undefined);
  });

  test("fills a texture's background", () => {
    const image = gameArtImage({
      asset_type: "texture",
      prompt: "mossy cobblestone",
      wait_seconds: 20,
    });

    assert.strictEqual(image.background, "opaque");
  });

  test("refuses photographs and real people", () => {
    for (const prompt of [
      "a photo of my neighbour",
      "photorealistic woman",
      "hyper-realistic celebrity headshot",
      "the likeness of a real person",
    ]) {
      assert.throws(
        () => gameArtImage({ asset_type: "sprite", prompt, wait_seconds: 20 }),
        /likeness/u,
        prompt,
      );
    }
  });

  test("lets stylized characters through", () => {
    assert.doesNotThrow(() =>
      gameArtImage({ asset_type: "sprite", prompt: "chibi wizard, cel-shaded", wait_seconds: 20 }),
    );
  });
});
