import assert from "node:assert/strict";
import { test } from "node:test";
import island from "../public/assets/map.json" with { type: "json" };
import { TILE } from "../src/config.ts";
import { NPC_IDS } from "../src/data/npcs.ts";
import { spawnResolver } from "../src/systems/footing.ts";
import { dailyPost, visitHint } from "../src/systems/lantern-visits.ts";
import { REQUESTS } from "../src/systems/requests.ts";
import { generateFarm } from "../src/world/mapgen.ts";
import { tileIdx } from "../src/world/world.ts";
import { parseWorldMap } from "../src/world/worldmap.ts";

const map = parseWorldMap(island);

test("each villager attends both lit stops and spends one day at home per opening rotation", () => {
  const { world } = generateFarm(7, map);
  const resolve = spawnResolver(world);
  const all = new Set(REQUESTS.map((r) => r.id));

  for (const id of NPC_IDS) {
    const visits = new Set<string>();

    for (const day of [2, 3, 4]) {
      assert.equal(dailyPost(id, day, new Set(), world, resolve).visit, null);
      const { visit, home } = dailyPost(id, day, all, world, resolve);

      if (!visit) {
        continue;
      }

      const request = REQUESTS.find((r) => r.id === visit.id);
      assert.ok(request);
      assert.equal(request.author, id);
      assert.equal(visit.lines.length, 3);
      assert.match(visitHint(request, day, true), /today/u);
      assert.ok(visitHint(request, day - 1, false).includes(`day ${day}`));
      assert.deepEqual(dailyPost(id, day + 3, all, world, resolve), { home, visit });
      visits.add(request.id);
    }

    assert.equal(visits.size, 2);
  }
});

test("meeting spots resolve to accessible ground beside the route and avoid tilled plots", () => {
  for (const seed of [1, 7, 21, 56, 99]) {
    const { world } = generateFarm(seed, map);
    const resolve = spawnResolver(world);

    for (const request of REQUESTS) {
      const lit = new Set([request.id]);

      for (const day of [2, 3, 4]) {
        const { visit, home } = dailyPost(request.author, day, lit, world, resolve);

        if (!visit) {
          continue;
        }

        const x = Math.floor(home.x / TILE);
        const y = Math.floor(home.y / TILE);
        assert.deepEqual(resolve(home), home);
        assert.equal(world.objectAt(x, y), null);
        assert.notEqual(x, request.place.x);
        assert.ok(Math.abs(x - request.place.x) <= 3);
        assert.ok(Math.abs(y - request.place.y) <= 2);

        if (world.canTill(x, y)) {
          world.tilled[tileIdx(x, y)] = 1;
          const next = dailyPost(request.author, day, lit, world, resolve);
          assert.notDeepEqual(next.home, home);
          assert.equal(next.visit?.id, request.id);
        }
      }
    }
  }
});

test("the board predicts the next real visit and its story across the year boundary", () => {
  const { world } = generateFarm(42, map);
  const resolve = spawnResolver(world);
  const all = new Set(REQUESTS.map((r) => r.id));

  for (const request of REQUESTS) {
    const arrivals: number[] = [];
    const stories = new Set<string>();
    const titles = new Set<string>();

    for (let day = 1; day <= 119; day += 1) {
      const { visit } = dailyPost(request.author, day, all, world, resolve);

      if (visit?.id === request.id) {
        arrivals.push(day);
        stories.add(visit.lines.join(" "));
        titles.add(visitHint(request, day, true));
      }
    }

    assert.equal(stories.size, 4);
    assert.equal(titles.size, 4);

    for (let week = 0; week < 16; week += 1) {
      const dates = arrivals.filter((day) => Math.floor((day - 1) / 7) === week);
      assert.equal(dates.length, 2);
      assert.ok(!dates.includes(week * 7 + 1));
    }

    for (let day = 1; day <= 112; day += 1) {
      const next = arrivals.find((date) => date > day);
      assert.ok(next !== undefined);
      assert.equal(
        visitHint(request, day, false),
        visitHint(request, next, true).replace("today", `on day ${next}`),
      );
    }
  }
});

test("even a fully cultivated valley leaves a route to every advertised visit", () => {
  const { world } = generateFarm(12, map);
  const resolve = spawnResolver(world);

  for (let y = 0; y < map.h; y += 1) {
    for (let x = 0; x < map.w; x += 1) {
      if (world.canTill(x, y)) {
        world.tilled[tileIdx(x, y)] = 1;
      }
    }
  }

  for (const request of REQUESTS) {
    const lit = new Set([request.id]);
    const open = [2, 3, 4].map((day) => dailyPost(request.author, day, lit, world, resolve));
    const meeting = open.find((post) => post.visit);
    assert.ok(meeting, request.id);
    const tx = Math.floor(meeting.home.x / TILE);
    const ty = Math.floor(meeting.home.y / TILE);
    assert.equal(world.tilled[tileIdx(tx, ty)], 0);
    assert.ok(tx !== request.place.x || ty !== request.place.y);
  }
});
