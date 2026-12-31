import assert from "node:assert/strict";
import { after, test } from "node:test";

import { startD1 } from "@repo/service/d1.test-utils";

import { withPicture } from "./mcp-pictures.ts";

const { bucket, close } = await startD1();

after(close);

const r2 = { bucket, siteUrl: "https://www.vibedgames.com" };
const SHEET = "spark/0123456789ab/sheet.jpg";

const answer = (image_url: string) => ({
  content: [{ text: "Spark", type: "text" as const }],
  structuredContent: { image_url, kind: "effect" },
});

test("an opened effect carries its frames as a picture", async () => {
  await bucket.put(`references/${SHEET}`, "sheet");
  const url = `https://www.vibedgames.com/references/media/${SHEET}`;
  const { content } = await withPicture(answer(url), r2);

  assert.deepEqual(content, [
    { text: "Spark", type: "text" },
    { data: btoa("sheet"), mimeType: "image/jpeg", type: "image" },
  ]);
});

test("an answer stands as it is when its picture is missing", async () => {
  const plain = answer("https://www.vibedgames.com/references/media/spark/ba9876543210/sheet.jpg");

  assert.deepEqual(await withPicture(plain, r2), plain);
  assert.deepEqual(await withPicture(plain, undefined), plain);
});
