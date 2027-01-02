import assert from "node:assert/strict";
import { test } from "node:test";

import { encodePng } from "@repo/asset-tools";

import { isBlank } from "../picture.ts";

const WIDTH = 64;
const HEIGHT = 48;

const picture = (pixel: (x: number, y: number) => readonly [number, number, number, number]) => {
  const data = new Uint8Array(WIDTH * HEIGHT * 4);

  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      data.set(pixel(x, y), (y * WIDTH + x) * 4);
    }
  }

  return encodePng({ data, height: HEIGHT, width: WIDTH });
};

test("one flat colour is blank, whatever the colour", () => {
  assert.equal(isBlank(picture(() => [0, 0, 0, 255])), true);
  assert.equal(isBlank(picture(() => [90, 140, 220, 255])), true);
});

test("a picture with no opaque pixel is blank", () => {
  assert.equal(isBlank(picture((x) => [x * 4, 0, 0, 0])), true);
});

test("a dark scene with one lit object is not blank", () => {
  assert.equal(
    isBlank(picture((x, y) => (x < 8 && y < 8 ? [255, 255, 255, 255] : [4, 4, 8, 255]))),
    false,
  );
});
