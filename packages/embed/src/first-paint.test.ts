import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register({
  settings: { disableCSSFileLoading: true, handleDisabledFileLoadingAsSuccess: true },
  url: "http://localhost/",
});

const GAMES = path.join(import.meta.dirname, "../../../games");

/** Whether a page holds something to look at before any of its code has run. */
const drawsAlone = (html: string) => {
  const { body } = new DOMParser().parseFromString(html, "text/html");

  for (const unseen of body.querySelectorAll("script, style, template, [hidden]")) {
    unseen.remove();
  }

  return (body.textContent ?? "").trim() !== "" || body.querySelector("img, svg") !== null;
};

test("an empty shell counts as blank, and so does one with only hidden parts", () => {
  const shell = '<div id="game"></div><script type="module" src="/src/main.ts"></script>';

  assert.equal(drawsAlone(`<body>${shell}</body>`), false);
  assert.equal(drawsAlone(`<body>${shell}<div hidden>PAUSED</div></body>`), false);
  assert.equal(drawsAlone(`<body>${shell}<h1>Pong</h1></body>`), true);
});

test("every game shows something before its code runs", () => {
  const pages = readdirSync(GAMES)
    .map((game) => path.join(GAMES, game, "index.html"))
    .filter((page) => existsSync(page));

  assert.ok(pages.length > 15, `only ${pages.length} games found`);

  const blank = pages.filter((page) => !drawsAlone(readFileSync(page, "utf-8")));

  assert.deepEqual(blank, [], "put the title screen in these pages' own HTML");
});
