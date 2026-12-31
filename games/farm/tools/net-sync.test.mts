import { parseJson, ServerClock } from "@vibedgames/multiplayer";
import type { JsonRecord } from "@vibedgames/multiplayer";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DAY_END_MIN, FARM_SEED, MAP_H, MAP_W, PENDING_EDIT_MS } from "../src/config.ts";
import { CROP_ORDER, CROPS } from "../src/data/crops.ts";
import { anchorClock, clockPatch, clockTime, readClock, turnDay } from "../src/net/clock-sync.ts";
import { FarmSync, objectKey, roomEpoch } from "../src/net/farm-sync.ts";
import {
  CROP_SLOTS,
  MAX_GEN,
  applyTileIntent,
  harvestTile,
  packTile,
  parseTileIntent,
  tileIdxOfKey,
  tileKey,
  tileValue,
  unpackTile,
} from "../src/net/tile-codec.ts";
import type { TileState } from "../src/net/tile-codec.ts";
import { restoreFarm } from "../src/systems/save.ts";
import { store } from "../src/systems/store.ts";
import { generateFarm } from "../src/world/mapgen.ts";
import { isClearable, tileIdx } from "../src/world/world.ts";
import type { World } from "../src/world/world.ts";
import { parseWorldMap } from "../src/world/worldmap.ts";

const map = parseWorldMap(
  parseJson(readFileSync(new URL("../public/assets/map.json", import.meta.url), "utf-8")),
);

const freshFarm = () => generateFarm(FARM_SEED, map).world;
const generated = freshFarm().objects;

const syncOver = (world: World) => {
  const redrawn: number[] = [];
  const gone: number[] = [];
  const back: number[] = [];

  const sync = new FarmSync(
    {
      objectBack: (o) => {
        back.push(o.id);
      },
      objectGone: (o) => {
        gone.push(o.id);
      },
      redrawTile: (idx) => {
        redrawn.push(idx);
      },
      world: () => world,
    },
    () => generated,
  );

  return { back, gone, redrawn, sync };
};

const room = () => {
  let shared: JsonRecord = {};
  const patches: JsonRecord[] = [];

  return {
    patches,
    shared: () => shared,
    writer: {
      updateSharedState: (patch: JsonRecord) => {
        patches.push(patch);
        shared = { ...shared, ...patch };
      },
    },
  };
};

const BARE: TileState = { crop: null, daysGrown: 0, gen: 0, tilled: false, watered: false };

const tillable = (world: World, n: number) => {
  const out: number[] = [];

  for (let i = 0; out.length < n && i < world.tilled.length; i += 1) {
    if (world.canTill(i % MAP_W, Math.trunc(i / MAP_W))) {
      out.push(i);
    }
  }

  return out;
};

const tree = (world: World) => {
  const found = world.objects.find((o) => o.type === "tree");
  assert.ok(found, "the co-op farm has trees");

  return found;
};

test("a tile packs into one primitive and back, for every crop and generation", () => {
  assert.ok(CROP_ORDER.length < CROP_SLOTS, "crop codes fit their slot range");

  const largest: TileState = {
    crop: "wheat",
    daysGrown: 255,
    gen: MAX_GEN,
    tilled: true,
    watered: true,
  };

  const states: TileState[] = [
    { crop: null, daysGrown: 0, gen: 0, tilled: false, watered: false },
    { crop: null, daysGrown: 0, gen: 0, tilled: true, watered: false },
    { crop: null, daysGrown: 0, gen: 3, tilled: true, watered: true },
    largest,
  ];

  for (const crop of CROP_ORDER) {
    states.push(
      { crop, daysGrown: CROPS[crop].growthDays, gen: 1, tilled: true, watered: true },
      { crop, daysGrown: 0, gen: 2, tilled: true, watered: false },
    );
  }

  const seen = new Set<number>();

  for (const s of states) {
    const packed = packTile(s);
    assert.ok(Number.isSafeInteger(packed) && packed >= 0);
    assert.deepEqual(unpackTile(packed), s);
    seen.add(packed);
  }

  assert.equal(seen.size, states.length, "distinct states pack distinctly");
  assert.ok(Number.isSafeInteger(packTile(largest)), "the largest tile packs safely");
  assert.equal(packTile({ crop: null, daysGrown: 0, gen: 0, tilled: false, watered: false }), 0);
  const pastLastGen = packTile({ ...BARE, gen: MAX_GEN }) + packTile({ ...BARE, gen: 1 });

  for (const bad of [
    -1,
    0.5,
    Number.NaN,
    "3",
    null,
    [1],
    { t: 1 },
    (CROP_SLOTS - 1) * 4,
    pastLastGen,
  ]) {
    assert.equal(unpackTile(bad), null, `rejects ${JSON.stringify(bad)}`);
  }

  const count = MAP_W * MAP_H;
  assert.equal(tileIdxOfKey(tileKey(count - 1)), count - 1);

  for (const key of [tileKey(count), "tiles", "ct", "o12", "t", "t-1", "x7"]) {
    assert.equal(tileIdxOfKey(key), null, key);
  }
});

test("the host publishes its farm once, then only the tiles that change", () => {
  const world = freshFarm();
  const [a, b, c] = tillable(world, 3);
  assert.ok(a !== undefined && b !== undefined && c !== undefined);
  world.tilled[a] = 1;
  world.tilled[b] = 1;
  world.watered[b] = 1;
  world.crops.set(b, { crop: "parsnip", daysGrown: 0 });
  world.tilled[c] = 1;
  const felled = tree(world);
  world.removeObject(felled);

  const { sync } = syncOver(world);
  const net = room();
  sync.publishWorld(net.writer, null, 7);
  const [first] = net.patches;
  assert.ok(first);
  assert.deepEqual(
    Object.keys(first).toSorted((left, right) => left.localeCompare(right)),
    ["w", objectKey(felled.id), tileKey(a), tileKey(b), tileKey(c)].toSorted((left, right) =>
      left.localeCompare(right),
    ),
    "a fresh room gets the farmed tiles and cleared objects, nothing else",
  );

  const changed = world.growOvernight("spring", false);
  assert.deepEqual([...changed], [b]);
  sync.publishTiles(net.writer, changed);
  assert.deepEqual(net.patches.at(-1), {
    [tileKey(b)]: packTile({ crop: "parsnip", daysGrown: 1, gen: 0, tilled: true, watered: false }),
  });

  const stale = { ...net.shared(), [tileKey(9)]: 1, [objectKey(tree(world).id)]: 1 };
  sync.publishWorld(net.writer, stale, 8);
  const fix = net.patches.at(-1);
  assert.equal(fix?.[tileKey(9)], 0);
  assert.equal(fix?.[objectKey(tree(world).id)], 0);
  assert.equal(fix?.w, 7, "the same farm keeps its epoch");
  sync.reset();
  sync.publishWorld(net.writer, net.shared(), 9);
  assert.equal(net.patches.at(-1)?.w, 7, "and keeps it through a scene start");
  sync.forget();
  sync.publishWorld(net.writer, net.shared(), 10);
  assert.equal(roomEpoch(net.shared()), 10, "a farm the room hasn't seen gets a new one");
});

test("a guest adopts the host's world whole, its own save's farm included", () => {
  const host = freshFarm();
  const [a, own] = tillable(host, 2);
  assert.ok(a !== undefined && own !== undefined);
  host.tilled[a] = 1;
  const hostFelled = tree(host);
  host.removeObject(hostFelled);
  const net = room();
  syncOver(host).sync.publishWorld(net.writer, null, 1);

  const guest = freshFarm();
  guest.tilled[own] = 1;
  const guestFelled = guest.objects.find((o) => o.type === "tree" && o.id !== hostFelled.id);
  assert.ok(guestFelled);
  guest.removeObject(guestFelled);
  const { back, gone, redrawn, sync } = syncOver(guest);
  sync.adopt(net.shared(), 0);
  assert.deepEqual(
    redrawn.toSorted((left, right) => left - right),
    [a, own].toSorted((left, right) => left - right),
    "only tiles that differ redraw",
  );

  assert.equal(guest.tilled[a], 1, "the host's plot");
  assert.equal(guest.tilled[own], 0, "its own plot gives way");
  assert.equal(
    guest.objects.some((o) => o.id === hostFelled.id),
    false,
  );
  assert.ok(
    guest.objects.some((o) => o.id === guestFelled.id),
    "the tree stands again",
  );
  assert.ok(guest.isSolidTile(guestFelled.tx, guestFelled.ty), "and blocks the way again");
  assert.deepEqual(gone, [hostFelled.id]);
  assert.deepEqual(back, [guestFelled.id]);

  for (let i = 0; i < host.tilled.length; i += 1) {
    assert.equal(tileValue(guest, i), tileValue(host, i), `tile ${i}`);
  }

  assert.deepEqual(
    guest.objects
      .filter(isClearable)
      .map((o) => o.id)
      .toSorted((left, right) => left - right),
    host.objects
      .filter(isClearable)
      .map((o) => o.id)
      .toSorted((left, right) => left - right),
  );

  redrawn.length = 0;
  const next = tree(host);
  assert.equal(syncOver(host).sync.clear(net.writer, next.id)?.id, next.id);
  sync.adopt(net.shared(), 0);
  assert.deepEqual(gone, [hostFelled.id, next.id]);
  assert.deepEqual(redrawn, [], "no tile is touched");
  assert.equal(
    guest.objects.some((o) => o.id === next.id),
    false,
  );
});

test("a guest's own change outranks older host values until echoed or expired", () => {
  const world = freshFarm();
  const [idx] = tillable(world, 1);
  assert.ok(idx !== undefined);

  const ripe = packTile({ crop: "parsnip", daysGrown: 4, gen: 1, tilled: true, watered: true });
  const net = room();
  net.writer.updateSharedState({ w: 1, [tileKey(idx)]: ripe });
  const { redrawn, sync } = syncOver(world);
  sync.adopt(net.shared(), 0);
  assert.equal(tileValue(world, idx), ripe);

  world.crops.delete(idx);
  world.watered[idx] = 0;
  const harvested = tileValue(world, idx);
  sync.protectTile(idx, 1000);
  assert.equal(sync.pending, true);

  net.writer.updateSharedState({ [tileKey(idx)]: ripe + 128 });
  sync.adopt(net.shared(), 1100);
  sync.expire(net.shared(), 1100);
  assert.equal(tileValue(world, idx), harvested, "the older value is ignored");

  net.writer.updateSharedState({ [tileKey(idx)]: harvested });
  sync.adopt(net.shared(), 1200);
  assert.equal(sync.pending, false);
  assert.equal(tileValue(world, idx), harvested);

  net.writer.updateSharedState({ [tileKey(idx)]: harvested + 2 });
  sync.adopt(net.shared(), 1300);
  assert.equal(world.watered[idx], 1);

  redrawn.length = 0;
  world.watered[idx] = 0;
  world.crops.set(idx, { crop: "carrot", daysGrown: 0 });
  sync.protectTile(idx, 2000);
  sync.expire(net.shared(), 2000 + PENDING_EDIT_MS - 1);
  assert.equal(world.crops.get(idx)?.crop, "carrot");
  sync.expire(net.shared(), 2000 + PENDING_EDIT_MS);
  assert.equal(sync.pending, false);
  assert.equal(tileValue(world, idx), harvested + 2);
  assert.deepEqual(redrawn, [idx]);
});

test("a guest's clear stands until the host confirms it, or lapses back", () => {
  const net = room();
  net.writer.updateSharedState({ w: 1 });
  const world = freshFarm();
  const { sync } = syncOver(world);
  sync.adopt(net.shared(), 0);
  const felled = tree(world);
  world.removeObject(felled);
  sync.protectClear(felled.id, 100);

  net.writer.updateSharedState({ w: 2 });
  sync.adopt(net.shared(), 200);
  assert.equal(
    world.objects.some((o) => o.id === felled.id),
    false,
  );
  net.writer.updateSharedState({ [objectKey(felled.id)]: 1 });
  sync.adopt(net.shared(), 300);
  sync.expire(net.shared(), 100 + PENDING_EDIT_MS);
  assert.equal(
    world.objects.some((o) => o.id === felled.id),
    false,
    "confirmed",
  );

  const other = world.objects.find((o) => o.type === "rock");
  assert.ok(other);
  world.removeObject(other);
  sync.protectClear(other.id, 5000);
  sync.expire(net.shared(), 5000 + PENDING_EDIT_MS);
  assert.ok(
    world.objects.some((o) => o.id === other.id),
    "never confirmed: it stands again",
  );
});

test("the host applies a guest's intent only where its own world allows it", () => {
  const world = freshFarm();
  const [idx] = tillable(world, 1);
  assert.ok(idx !== undefined);
  const water = world.kind.findIndex((_, i) => world.isSolidTile(i % MAP_W, Math.trunc(i / MAP_W)));
  const kale = { action: "plant", crop: "kale", gen: 1, idx } as const;
  assert.equal(applyTileIntent(world, { action: "till", idx: water }), false);
  assert.equal(applyTileIntent(world, { action: "water", idx }), false, "untilled");
  assert.equal(applyTileIntent(world, kale), false, "untilled");
  assert.equal(applyTileIntent(world, { action: "till", idx }), true);
  assert.equal(applyTileIntent(world, { action: "till", idx }), false, "already tilled");
  assert.equal(applyTileIntent(world, { ...kale, gen: 2 }), false, "not the tile's next crop");
  assert.equal(applyTileIntent(world, kale), true);
  assert.equal(world.gens[idx], 1, "the first crop on the tile");
  assert.equal(applyTileIntent(world, { ...kale, crop: "carrot", gen: 2 }), false, "planted");
  assert.equal(applyTileIntent(world, { action: "water", idx }), true);

  assert.equal(harvestTile(world, idx, 1), false, "not ripe");
  world.crops.set(idx, { crop: "kale", daysGrown: CROPS.kale.growthDays });
  assert.equal(harvestTile(world, idx, 2), false, "another crop's claim");
  assert.equal(harvestTile(world, idx, 1), true);
  assert.equal(harvestTile(world, idx, 1), false, "already harvested");
  assert.deepEqual(unpackTile(tileValue(world, idx)), {
    crop: null,
    daysGrown: 0,
    gen: 1,
    tilled: true,
    watered: false,
  });
  assert.equal(applyTileIntent(world, { ...kale, gen: 2 }), true, "the next crop is gen 2");

  assert.equal(parseTileIntent({ action: "harvest", idx }), null);
  assert.equal(parseTileIntent({ action: "plant", crop: "kale", idx }), null, "names its crop");
  assert.deepEqual(parseTileIntent(kale), kale);
  const standing = tree(world);
  assert.equal(
    applyTileIntent(world, { action: "till", idx: tileIdx(standing.tx, standing.ty) }),
    false,
  );
});

test("every client reads the same minute off the host's clock anchor", () => {
  const anchor = anchorClock(3, 600.04, "sunny", true, 10_000.4);
  assert.deepEqual(
    anchor,
    { at: 10_000, day: 3, running: true, time: 600, weather: "sunny" },
    "rounded as it rides the wire, so the host reads what its guests read",
  );
  assert.deepEqual(readClock(clockPatch(anchor)), anchor);
  assert.equal(readClock({ ...clockPatch(anchor), cw: "hail" }), null);
  assert.equal(readClock({ cd: 3, cr: true, ct: 600, cw: "sunny" }), null, "no anchor time");

  assert.ok(Math.abs(clockTime(anchor, 12_000) - (600 + (2 * 60) / 22)) < 1e-9);
  let last = clockTime(anchor, 10_000);

  for (let now = 10_000; now < 20_000; now += 1000 / 60) {
    const time = clockTime(anchor, now);
    assert.ok(time >= last, "never runs backwards");
    last = time;
  }

  assert.equal(clockTime(anchor, 9990), 600, "a reader a hair behind waits at the anchor");
  assert.equal(clockTime({ ...anchor, running: false }, 60_000), 600, "stops with the host's");
  assert.equal(clockTime(anchor, 10_000 + 3_600_000), DAY_END_MIN, "only the host ends the day");

  const host = new ServerClock();
  host.sample(0, 3000, 0);
  const guest = new ServerClock();
  guest.sample(0, -7000, 0);
  const instant = 14_321;
  assert.equal(
    clockTime(anchor, host.now(instant - 3000)),
    clockTime(anchor, guest.now(instant + 7000)),
  );
});

test("a guest recovers at each new day the host starts", () => {
  store.energy = 0;
  store.hp = 40;
  const night = turnDay({ day: 1, timeMin: 1320 }, anchorClock(2, 360, "rain", false, 0));
  assert.deepEqual(night, { exhausted: false, rested: true });
  store.rest(night?.exhausted ?? false, false);
  assert.equal(store.energy, 100, "an empty guest can run and swing again");
  assert.equal(store.hp, 70);
  assert.equal(turnDay({ day: 2, timeMin: 400 }, anchorClock(2, 410, "rain", true, 0)), null);

  const late = turnDay({ day: 2, timeMin: DAY_END_MIN }, anchorClock(3, 360, "sunny", false, 0));
  assert.deepEqual(late, { exhausted: true, rested: true });
  store.rest(late?.exhausted ?? false, true);
  assert.equal(store.energy, 55);
  assert.equal(store.hp, Math.floor(store.maxHp() * 0.5), "a faint halves HP");

  const behind = turnDay({ day: 3, timeMin: 900 }, anchorClock(2, 400, "rain", true, 0));
  assert.deepEqual(behind, { exhausted: false, rested: false });
});

test("an old host keeps soil and cleared resources while the guest sees the expanded farm", () => {
  const oldIndex = 9 * 86 + 14;
  const current = tileIdx(14, 9);
  const legacyRows = new Uint8Array(86 * 48);
  legacyRows[oldIndex] = 1;
  const obstructed = 11 * 86 + 6;
  legacyRows[obstructed] = 1;
  const original = generated.filter((o) => o.tx < 86 && o.ty < 48);
  const damaged = original.find((o) => o.type === "tree" && o.tx === 28 && o.ty === 16);
  const felled = original.find((o) => o.type === "tree" && o !== damaged);
  const extra = generated.find((o) => (o.tx >= 86 || o.ty >= 48) && isClearable(o));
  assert.ok(felled && damaged && extra);

  const host = restoreFarm(
    {
      crops: [
        [oldIndex, { crop: "parsnip", daysGrown: 2 }],
        [obstructed, { crop: "wheat", daysGrown: 3 }],
      ],
      nextId: original.length + 1,

      objects: original
        .filter((o) => o !== felled)
        .map((o, i) => ({
          ...o,
          hp: o === damaged ? 1 : o.hp,
          id: i + 1,
          tx: o === damaged ? 30 : o.tx,
        })),
      tilled: [...legacyRows],
      watered: [...legacyRows],
    },
    FARM_SEED,
    map,
  );

  assert.equal(host.tilled.length, MAP_W * MAP_H);
  assert.equal(host.tilled[oldIndex], 0);
  assert.equal(host.tilled[current], 1);
  assert.equal(host.watered[current], 1);
  assert.equal(host.crops.get(current)?.daysGrown, 2);
  const moved = [...host.crops.keys()].find((idx) => idx !== current);
  assert.ok(moved !== undefined);
  assert.equal(host.crops.get(moved)?.daysGrown, 3);
  assert.equal(host.watered[moved], 1);
  assert.equal(host.isSolidTile(moved % MAP_W, Math.floor(moved / MAP_W)), false);
  assert.equal(host.objects.find((o) => o.id === damaged.id)?.hp, 1);
  assert.deepEqual(
    host.objects.find((o) => o.id === extra.id),
    extra,
  );
  assert.ok(!host.objects.some((o) => o.id === felled.id));

  const farm = room();
  const guest = freshFarm();
  syncOver(host).sync.publishWorld(farm.writer, null, 12);
  syncOver(guest).sync.adopt(farm.shared(), 0);
  assert.equal(tileValue(guest, current), tileValue(host, current));
  assert.deepEqual(
    guest.objects.map((o) => o.id),
    host.objects.map((o) => o.id),
  );

  const cleared = host.objects.find((o) => o.id === extra.id);
  assert.ok(cleared);
  host.removeObject(cleared);
  const roundTrip = restoreFarm(host.toJSON(), FARM_SEED, map);
  assert.deepEqual(roundTrip.toJSON(), host.toJSON());
});

test("saving farm changes by location keeps co-op ids correct after a map revision", () => {
  const host = freshFarm();
  const felled = tree(host);
  host.removeObject(felled);
  const damaged = tree(host);
  damaged.hp = 1;
  const saved = host.toJSON();
  assert.equal(Object.keys(saved.resourceHp).length, 2);

  const revised = { ...map, sprites: map.sprites.toReversed() };
  const current = generateFarm(FARM_SEED, revised).world;
  const now = current.objectAt(damaged.tx, damaged.ty);
  assert.ok(now);
  assert.notEqual(now.id, damaged.id);
  const restored = restoreFarm(saved, FARM_SEED, revised);
  assert.equal(restored.objectAt(felled.tx, felled.ty), null);
  assert.deepEqual(restored.objectAt(damaged.tx, damaged.ty), { ...now, hp: 1 });
  assert.deepEqual(restored.toJSON(), saved);

  const back = current.objectAt(felled.tx, felled.ty);
  assert.ok(back);
  restored.restoreObject(back);
  const corrected = restoreFarm(restored.toJSON(), FARM_SEED, revised);
  assert.deepEqual(corrected.objectAt(felled.tx, felled.ty), back);
});

test("an early expanded save never brings obsolete object ids or footprints into co-op", () => {
  const host = freshFarm();
  const { crops, height, tilled, watered, width } = host.toJSON();

  const saved = {
    crops,
    height,
    nextId: host.nextId,
    objects: host.objects.map((o) => ({ ...o, id: o.id + 1000 })),
    tilled,
    watered,
    width,
  };

  const restored = restoreFarm(saved, FARM_SEED, map);
  assert.deepEqual(restored.objects, host.objects);
  assert.equal(restored.nextId, host.nextId);
});
