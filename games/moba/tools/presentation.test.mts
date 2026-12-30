import { anchorImpact } from "../src/render/fx-map.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { Texture } from "three";
import { setCell } from "../src/three/actors.ts";
import { project, unproject } from "../src/three/projection.ts";

import { enemyOf } from "../src/data/config.ts";
import type { Team } from "../src/data/config.ts";
import { HEROES, SLOT_LABEL, valAt } from "../src/data/heroes.ts";
import type { AbilityKey } from "../src/data/heroes.ts";
import { UPGRADES } from "../src/data/siege.ts";
import { BASES } from "../src/data/map.ts";
import { parseFxBatch } from "../src/net/snapshot.ts";
import { actionAvailability } from "../src/render/action-availability.ts";
import type { UnavailableReason } from "../src/render/action-availability.ts";
import { attackClipFrame, attackPose } from "../src/render/attack-pose.ts";
import { createBodyFeel } from "../src/render/body-feel.ts";
import { createEarlyPress } from "../src/render/early-press.ts";
import { impactNotes, vary } from "../src/render/combat-sound.ts";
import { layoutHeroPlates } from "../src/render/combat-plates.ts";
import type { HeroPlate } from "../src/render/combat-plates.ts";
import { abilityExplanation, killFeedText } from "../src/render/hud-presentation.ts";
import { objectiveGuidance, structureAnnouncement } from "../src/render/objective-guidance.ts";
import {
  parsePresentationSettings,
  presentationSettings,
  setPresentationSettings,
  watchPresentationSettings,
} from "../src/render/presentation-settings.ts";
import { readSoundscape, ScoreClock, scoreStep, SCORE_STEP_SECONDS } from "../src/render/score.ts";
import type { ScoreMode } from "../src/render/score.ts";
import { spellPose } from "../src/render/spell-pose.ts";
import { castAbility } from "../src/sim/abilities.ts";
import {
  dealDamage,
  resolvePendingAttacks,
  tryAttack,
  updateStructureGating,
} from "../src/sim/combat.ts";
import type { Status, Unit, World } from "../src/sim/types.ts";
import { buyUpgrade } from "../src/sim/siege.ts";
import { createWorld, dashHero, spawnCreepAt, spawnHero, step } from "../src/sim/world.ts";

const KEYS: AbilityKey[] = ["Q", "W", "E", "R"];

const fixture = (hero = "ironvow") => {
  const world = createWorld(303);
  world.now = 5000;
  const unit = spawnHero(world, hero, "radiant", "local", false, 0);
  assert.ok(unit.hero);
  unit.hero.abilities.W.rank = 1;

  return { unit, world };
};

const cases: {
  name: string;
  statuses: Status[];
  cast: boolean;
  dash: boolean;
  reason?: UnavailableReason;
}[] = [
  { cast: true, dash: true, name: "ready", statuses: [] },
  {
    cast: false,
    dash: false,
    name: "stun",
    reason: "stunned",
    statuses: [{ kind: "stun", sourceId: "enemy", until: 9000 }],
  },
  {
    cast: false,
    dash: true,
    name: "silence",
    reason: "silenced",
    statuses: [{ kind: "silence", until: 9000 }],
  },
  { cast: true, dash: true, name: "root", statuses: [{ kind: "root", until: 9000 }] },
  {
    cast: true,
    dash: true,
    name: "taunt",
    statuses: [{ kind: "taunt", targetId: "enemy", until: 9000 }],
  },
  {
    cast: false,
    dash: true,
    name: "unstoppable stun retains the actual cast silence rule",
    reason: "stunned",
    statuses: [
      { kind: "stun", sourceId: "enemy", until: 9000 },
      { kind: "unstoppable", until: 9000 },
    ],
  },
  {
    cast: false,
    dash: true,
    name: "unstoppable silence",
    reason: "silenced",
    statuses: [
      { kind: "silence", until: 9000 },
      { kind: "unstoppable", until: 9000 },
    ],
  },
];

for (const scenario of cases) {
  test(`HUD availability agrees with real cast/dash: ${scenario.name}`, () => {
    const { world, unit } = fixture();
    unit.statuses = structuredClone(scenario.statuses);
    const before = JSON.stringify(unit);
    const ability = actionAvailability(unit, world.now, { key: "W", kind: "ability" });
    const dash = actionAvailability(unit, world.now, { kind: "dash" });
    assert.equal(JSON.stringify(unit), before, "Reading availability cannot mutate the unit");
    assert.equal(ability.kind === "available", scenario.cast);

    if (scenario.reason) {
      assert.deepEqual(ability, { kind: "blocked", reason: scenario.reason });
    }

    assert.equal(dash.kind === "available", scenario.dash);
    assert.equal(castAbility(world, unit, { key: "W" }), scenario.cast);
    dashHero(world, unit, 1, 0);
    assert.equal((unit.hero?.dashUntil ?? 0) > world.now, scenario.dash);
  });
}

test("dead, unlearned and passive abilities never advertise an active cast", () => {
  const { world, unit } = fixture();
  assert.ok(unit.hero);
  unit.alive = false;
  assert.deepEqual(actionAvailability(unit, world.now, { key: "W", kind: "ability" }), {
    kind: "blocked",
    reason: "dead",
  });
  assert.deepEqual(actionAvailability(unit, world.now, { kind: "dash" }), {
    kind: "blocked",
    reason: "dead",
  });
  assert.equal(castAbility(world, unit, { key: "W" }), false);
  dashHero(world, unit, 1, 0);
  assert.equal(unit.hero.dashUntil, 0);
  unit.alive = true;
  unit.hero.abilities.E.rank = 0;
  assert.deepEqual(actionAvailability(unit, world.now, { key: "E", kind: "ability" }), {
    kind: "blocked",
    reason: "unlearned",
  });
  unit.hero.abilities.E.rank = 1;
  assert.deepEqual(actionAvailability(unit, world.now, { key: "E", kind: "ability" }), {
    kind: "blocked",
    reason: "passive",
  });
  assert.equal(castAbility(world, unit, { key: "E" }), false);
});

test("cooldowns remain unavailable through the last millisecond and mana remains separate", () => {
  const { world, unit } = fixture();
  assert.ok(unit.hero);
  unit.hero.abilities.W.readyAt = world.now + 1;
  unit.hero.dashReadyAt = world.now + 1;
  assert.deepEqual(actionAvailability(unit, world.now, { key: "W", kind: "ability" }), {
    kind: "blocked",
    reason: "cooldown",
  });
  assert.deepEqual(actionAvailability(unit, world.now, { kind: "dash" }), {
    kind: "blocked",
    reason: "cooldown",
  });
  assert.equal(castAbility(world, unit, { key: "W" }), false);
  dashHero(world, unit, 1, 0);
  assert.equal(unit.hero.dashUntil, 0);
  world.now += 1;
  assert.equal(actionAvailability(unit, world.now, { kind: "dash" }).kind, "available");
  assert.equal(
    actionAvailability(unit, world.now, { key: "W", kind: "ability" }).kind,
    "available",
  );
  assert.equal(castAbility(world, unit, { key: "W" }), true);
  dashHero(world, unit, 1, 0);
  assert.ok(unit.hero.dashUntil > world.now);
});

test("an actual channel permits another spell and a dash that cancels it", () => {
  const { world, unit } = fixture("stormcaller");
  assert.ok(unit.hero);
  unit.hero.abilities.R.rank = 1;
  unit.hero.abilities.Q.rank = 1;
  const point = { x: unit.x + 100, y: unit.y };
  assert.equal(castAbility(world, unit, { key: "R", point }), true);
  assert.ok(unit.hero.channel);
  assert.equal(
    actionAvailability(unit, world.now, { key: "Q", kind: "ability" }).kind,
    "available",
  );
  assert.equal(actionAvailability(unit, world.now, { kind: "dash" }).kind, "available");
  assert.equal(castAbility(world, unit, { key: "Q", point }), true);
  assert.notEqual(
    unit.hero.channel,
    null,
    "The simulation allows this spell without cancelling its channel",
  );
  dashHero(world, unit, 1, 0);
  assert.equal(unit.hero.channel, null);
  assert.ok(unit.hero.dashUntil > world.now);
});

test("all24 descriptions and rank previews come from the existing kit data", () => {
  for (const definition of HEROES) {
    const unit = spawnHero(createWorld(202), definition.id, "radiant", "local", false, 0);
    assert.ok(unit.hero);

    for (const key of KEYS) {
      const def = definition.abilities[key];

      for (let rank = 0; rank <= def.maxRank; rank += 1) {
        unit.hero.abilities[key].rank = rank;
        const text = abilityExplanation(unit.hero, key);
        assert.ok(text);
        assert.equal(text.description, def.desc);
        assert.equal(text.name, `${SLOT_LABEL[key]} · ${def.name}`);
        assert.ok(text.rank.includes(rank ? `Rank ${rank}/${def.maxRank}` : "Rank 1 preview"));

        if (def.targeting === "passive") {
          assert.equal(text.costs, "Always on");
        } else {
          assert.ok(text.costs.includes(`${valAt(def.cooldown, Math.max(1, rank))}s cooldown`));
        }

        assert.equal(
          text.unlock,
          rank >= def.maxRank ? "Maximum rank" : "Arcana in the Armory raises its rank",
        );
      }
    }
  }
});

test("actual mirrored-hero and environmental kill events identify the fallen side", () => {
  for (const team of ["radiant", "dire"] satisfies ("radiant" | "dire")[]) {
    const enemyTeam = team === "radiant" ? "dire" : "radiant";

    for (const environmental of [false, true]) {
      const world = createWorld(202);
      const killer = spawnHero(world, "ironvow", team, "killer", false, 0);
      const victim = spawnHero(world, "ironvow", enemyTeam, "victim", false, 0);
      dealDamage(world, environmental ? null : killer, victim, victim.maxHp * 10, "pure", {});
      const event = world.fx.find((fx) => fx.t === "kill");
      assert.ok(event?.t === "kill");
      assert.equal(
        killFeedText(event, team),
        environmental
          ? `Enemy ${event.victim} has fallen`
          : `Ally ${event.killer} → Enemy ${event.victim}`,
      );
      assert.ok(killFeedText(event, enemyTeam).includes(`Ally ${event.victim}`));
      assert.ok(
        killFeedText(event, null).includes(
          `${enemyTeam === "dire" ? "Dire" : "Radiant"} ${event.victim}`,
        ),
      );
    }
  }
});

const laneFixture = (team: Team = "radiant") => {
  const world = createWorld(482);
  const player = spawnHero(world, "ironvow", team, "local", false, 0);
  const prefix = enemyOf(team) === "radiant" ? "r" : "d";

  return { player, prefix, world };
};

const unit = (world: World, id: string) => {
  const found = world.units.get(id);
  assert.ok(found, id);

  return found;
};

const destroy = (world: World, player: Unit, id: string) => {
  const victim = unit(world, id);
  assert.equal(
    victim.structure?.attackable,
    true,
    "fixture only destroys actually exposed structures",
  );
  world.fx.length = 0;
  dealDamage(world, player, victim, 1_000_000, "pure", {});
  assert.equal(victim.alive, false);
  updateStructureGating(world);
  const event = world.fx.find((fx) => fx.t === "structureDown");
  assert.ok(event);

  return event;
};

for (const team of ["radiant", "dire"] satisfies Team[]) {
  test(`${team}: both lanes follow actual damage and structure gates through the Guardian`, () => {
    for (const lane of ["top", "bot"]) {
      const { world, player, prefix } = laneFixture(team);
      const first = unit(world, `${prefix}-${lane}-t1`);
      player.x = first.x;
      player.y = first.y;
      const before = structuredClone(world);
      assert.equal(objectiveGuidance(world, player)?.targetId, first.id);
      assert.deepEqual(world, before, "reading guidance leaves all simulation state untouched");

      const outer = destroy(world, player, first.id);
      assert.equal(objectiveGuidance(world, player)?.targetId, `${prefix}-${lane}-t2`);
      const outerNotice = structureAnnouncement(world, outer, team);
      assert.match(outerNotice.text, lane === "top" ? /ENEMY TOP/u : /ENEMY BOTTOM/u);
      assert.match(outerNotice.text, /INNER TOWER EXPOSED/u);
      assert.equal(outerNotice.tone, "good");
      assert.equal(structureAnnouncement(world, outer, enemyOf(team)).tone, "bad");
      assert.equal(structureAnnouncement(world, outer, null).tone, "neutral");

      const inner = destroy(world, player, `${prefix}-${lane}-t2`);
      assert.equal(objectiveGuidance(world, player)?.lane, "base");
      assert.match(
        structureAnnouncement(world, inner, team).text,
        /LANE OPEN · BASE TOWERS EXPOSED/u,
      );
      assert.equal(structureAnnouncement(world, inner, team).priority, "major");
      const otherLane = lane === "top" ? "bot" : "top";
      assert.equal(unit(world, `${prefix}-${otherLane}-t2`).alive, true, "one lane is sufficient");

      assert.match(objectiveGuidance(world, player)?.text ?? "", /EITHER ENEMY BASE TOWER/u);
      const base = destroy(world, player, `${prefix}-base-1`);
      assert.equal(objectiveGuidance(world, player)?.targetId, `${prefix}-ancient`);
      assert.match(objectiveGuidance(world, player)?.text ?? "", /ENEMY GUARDIAN/u);
      assert.match(structureAnnouncement(world, base, team).text, /GUARDIAN EXPOSED/u);
      assert.equal(unit(world, `${prefix}-base-2`).alive, true, "one base tower is sufficient");

      const guardian = unit(world, `${prefix}-ancient`);
      guardian.x += 168;
      const ancient = destroy(world, player, guardian.id);
      const death = world.fx.find((f) => f.t === "death" && f.unitId === guardian.id);
      assert.ok(death?.t === "death");
      const impact = anchorImpact(death, world);
      assert.ok(impact.t === "death");
      assert.deepEqual({ x: impact.x, y: impact.y }, BASES[guardian.team].ancient);
      assert.equal(guardian.x, death.x);
      assert.equal(world.winner, team);
      assert.equal(objectiveGuidance(world, player), null, "terminal match has no stale route");
      assert.equal(structureAnnouncement(world, ancient, team).priority, "ending");
    }
  });
}

test("route selection is stable across snapshot order and ignores protected/neutral structures", () => {
  const { world, player, prefix } = laneFixture();
  player.y = 1536;
  const before = objectiveGuidance(world, player);
  world.units = new Map([...world.units].toReversed());
  assert.deepEqual(objectiveGuidance(world, player), before);
  const ancient = unit(world, `${prefix}-ancient`);
  player.x = ancient.x;
  player.y = ancient.y;
  assert.notEqual(objectiveGuidance(world, player)?.targetId, ancient.id);
  ancient.neutral = true;

  if (ancient.structure) {
    ancient.structure.attackable = true;
  }

  assert.notEqual(objectiveGuidance(world, player)?.targetId, ancient.id);
  assert.equal(objectiveGuidance(world, undefined), null);
  assert.equal(objectiveGuidance(world, ancient), null, "unassigned spectator is not a hero");
});

test("respawn tip uses real Armory eligibility, and only suggests shopping after return", () => {
  const { world, player } = laneFixture();
  assert.ok(player.hero);
  assert.equal(objectiveGuidance(world, player)?.respawnTip, null);
  player.alive = false;
  player.hero.respawnAt = world.now + 10_000;
  player.hero.gold = 0;
  assert.match(objectiveGuidance(world, player)?.respawnTip ?? "", /Return with your creeps/u);
  player.hero.gold = 450;
  assert.match(objectiveGuidance(world, player)?.respawnTip ?? "", /Armory upgrade/u);
  assert.equal(
    buyUpgrade(world, player, "boots"),
    false,
    "tip must not promise shopping while dead",
  );
  player.alive = true;
  player.x = BASES[player.team].fountain.x;
  player.y = BASES[player.team].fountain.y;
  assert.equal(buyUpgrade(world, player, "boots"), true);
  player.alive = false;
  player.hero.gold = 100_000;

  for (const up of UPGRADES) {
    player.hero.upgrades[up.id] = up.costs.length;
  }

  assert.match(objectiveGuidance(world, player)?.respawnTip ?? "", /Return with your creeps/u);
  const ownPrefix = player.team === "radiant" ? "r" : "d";

  unit(world, `${ownPrefix}-base-1`).alive = false;

  updateStructureGating(world);
  assert.match(objectiveGuidance(world, player)?.respawnTip ?? "", /Your Guardian is exposed/u);
  player.hero.respawnAt = 0;
  assert.equal(objectiveGuidance(world, player)?.respawnTip, null);
});

test("unknown/stale structure events never invent a lane or a currently exposed target", () => {
  const { world, player, prefix } = laneFixture();

  const unknown = structureAnnouncement(
    world,
    { t: "structureDown", team: "dire", tier: "t1", x: -1, y: -1 },
    null,
  );

  assert.deepEqual(unknown, {
    priority: "objective",
    text: "DIRE TOWER HAS FALLEN",
    tone: "neutral",
  });
  const event = destroy(world, player, `${prefix}-top-t1`);
  destroy(world, player, `${prefix}-top-t2`);
  assert.doesNotMatch(
    structureAnnouncement(world, event, player.team).text,
    /INNER TOWER EXPOSED/u,
  );
});

test("soundscape follows local accepted combat, not idle proximity or distant lanes", () => {
  const world = createWorld(808);
  world.now = 10_000;
  const me = spawnHero(world, "ironvow", "radiant", "me", false, 0);
  const enemy = spawnHero(world, "emberhex", "dire", "enemy", false, 0);
  assert.ok(me.hero);
  me.x = 1500;
  enemy.x = 1500;
  me.y = 1500;
  enemy.y = 1500;
  assert.equal(readSoundscape(world, me.id).kind, "quiet");
  enemy.pendingAttack = { resolveAt: 10_200, targetId: me.id };
  assert.equal(readSoundscape(world, me.id).kind, "battle");
  enemy.x += 1000;
  assert.equal(readSoundscape(world, me.id).kind, "quiet");
  me.hero.recentDamageFrom[enemy.id] = 9999;
  assert.equal(readSoundscape(world, me.id).kind, "battle");
  world.now += 1500;
  assert.equal(readSoundscape(world, me.id).kind, "quiet");
  const creep = spawnCreepAt(world, "dire", "top", "melee", me.x + 50, me.y);
  creep.pendingAttack = { resolveAt: world.now + 200, targetId: me.id };
  assert.equal(readSoundscape(world, me.id).kind, "skirmish");
  me.alive = false;
  assert.equal(readSoundscape(world, me.id).kind, "fallen");
  assert.equal(readSoundscape(world, "missing").kind, "silent");
  world.phase = "ended";
  assert.equal(readSoundscape(world, "missing").kind, "ended");
});

test("the score reads without changing simulation state or random state", () => {
  const world = createWorld(19);
  const me = spawnHero(world, "ironvow", "radiant", "me", false, 0);

  const before = JSON.stringify({
    ...world,
    projectiles: [...world.projectiles],
    units: [...world.units],
  });

  for (let i = 0; i < 100; i += 1) {
    readSoundscape(world, me.id);
  }

  assert.equal(
    JSON.stringify({ ...world, projectiles: [...world.projectiles], units: [...world.units] }),
    before,
  );
});

test("fixed D-Dorian form, bounded recipes and sparse exploration", () => {
  const modes: ScoreMode[] = ["quiet", "skirmish", "battle", "fallen"];
  const pitches = new Set([0, 2, 4, 5, 7, 9, 11]);
  const totals = { battle: 0, fallen: 0, quiet: 0, skirmish: 0 };

  for (const mode of modes) {
    for (let beat = 0; beat < 64; beat += 1) {
      const recipe = scoreStep(beat, mode, true);
      assert.deepEqual(recipe, scoreStep(beat, mode, true));
      assert.ok(recipe.music.length <= 3 && recipe.ambience.length <= 2);
      totals[mode] += recipe.music.length;

      if (mode !== "quiet") {
        assert.equal(recipe.ambience.length, 0);
      }

      for (const note of [...recipe.music, ...recipe.ambience]) {
        assert.ok(note.gain > 0 && note.gain <= 0.032);
        assert.ok(note.attack > 0 && note.release > 0 && note.attack + note.release <= note.dur);
        assert.ok(note.at >= 0 && note.at <= 0.035);

        if (note.kind === "score-tone" && note.voice !== "drum") {
          const pitch = Math.round(69 + 12 * Math.log2(note.freq / 440));
          assert.ok(pitches.has(pitch % 12));
        }
      }
    }
  }

  assert.ok(
    totals.fallen < totals.quiet &&
      totals.quiet < totals.skirmish &&
      totals.skirmish < totals.battle,
  );
});

test("repeated snapshots, locked sound and clock jumps never queue catch-up beats", () => {
  const clock = new ScoreClock();
  assert.equal(clock.observe({ kind: "quiet", time: 0, water: false }, false), null);
  assert.equal(clock.observe({ kind: "quiet", time: 0, water: false }, true), null);

  const next = clock.observe(
    { kind: "quiet", time: SCORE_STEP_SECONDS * 2 + 0.00001, water: false },
    true,
  );

  assert.equal(next?.step, 2);

  for (let i = 0; i < 100; i += 1) {
    assert.equal(
      clock.observe({ kind: "quiet", time: SCORE_STEP_SECONDS * 2 + 0.00001, water: false }, true),
      null,
    );
  }

  assert.equal(
    clock.observe({ kind: "quiet", time: SCORE_STEP_SECONDS * 320 + 0.00001, water: true }, true)
      ?.step,
    320,
  );
  assert.equal(clock.observe({ kind: "quiet", time: 0, water: false }, true)?.step, 0);
  assert.equal(clock.observe({ kind: "ended", time: 1 }, true), null);
  assert.equal(clock.mode, "silent");
  clock.reset();
  assert.equal(clock.mode, "silent");
  assert.equal(clock.step, -1);
});

test("combat hold relaxes through skirmish; death clears the old encounter", () => {
  const clock = new ScoreClock();
  clock.observe({ kind: "battle", time: 0, water: false }, true);
  clock.observe({ kind: "quiet", time: 3, water: false }, true);
  assert.equal(clock.mode, "battle");
  clock.observe({ kind: "quiet", time: 4.5, water: false }, true);
  assert.equal(clock.mode, "skirmish");
  clock.observe({ kind: "quiet", time: 6, water: false }, true);
  assert.equal(clock.mode, "quiet");
  clock.observe({ kind: "battle", time: 7, water: false }, true);
  clock.observe({ kind: "fallen", time: 8, water: false }, true);
  assert.equal(clock.mode, "fallen");
  clock.observe({ kind: "quiet", time: 9, water: false }, true);
  assert.equal(clock.mode, "quiet");
});

test("attack pose follows the real wind-up, strike, recovery and repeated snapshots", () => {
  const world = createWorld(718);
  world.gameTime = 300;
  step(world);

  const attacker = [...world.units.values()].find(
    (u) => u.neutral === true && u.creep?.boss === true,
  );

  assert.ok(attacker, "real neutral boss must exist");
  const victim = spawnHero(world, "ironvow", "radiant", "target", false, 0);
  victim.x = attacker.x + 40;
  victim.y = attacker.y;
  world.now = 2000;
  tryAttack(world, attacker, victim);
  assert.ok(attacker.pendingAttack);

  const cue = {
    facing: attacker.facing,
    resolveAt: attacker.pendingAttack.resolveAt,
    startedAt: attacker.lastAttackAt,
  };

  const { hp } = victim;
  const before = structuredClone(attacker);
  const anticipation = attackPose(cue, cue.resolveAt - 1);
  assert.ok(anticipation && anticipation.x < 0 && anticipation.angle < 0);
  assert.deepEqual(attacker, before, "presentation must not mutate combat state");
  world.now = cue.resolveAt - 1;
  resolvePendingAttacks(world);
  assert.equal(victim.hp, hp, "wind-up retains real damage deadline");
  world.now = cue.resolveAt;
  resolvePendingAttacks(world);
  assert.ok(victim.hp < hp, "real strike resolves at its original deadline");
  const strike = attackPose(cue, world.now);
  assert.ok(strike && strike.x > 0 && strike.angle > 0);
  assert.deepEqual(attackPose(cue, world.now), strike, "repeated snapshots keep the same pose");
  const left = attackPose({ ...cue, facing: -1 }, world.now);
  assert.ok(left && left.x === -strike.x && left.angle === -strike.angle);
  assert.equal(
    attackPose(cue, cue.resolveAt + 170),
    null,
    "recovery ends at the authored boundary",
  );

  for (const [key, count, contact] of [
    ["u-warrior-blue-attack", 6, 3],
    ["u-pawn-red-attack", 6, 3],
    ["u-archer-blue-attack", 7, 6],
    ["u-torch-red-attack", 6, 3],
    ["u-tnt-red-attack", 6, 2],
    ["u-barrel-blue-attack", 3, 2],
  ] satisfies [string, number, number][]) {
    const beforeContact = attackClipFrame(cue, cue.resolveAt - 1, key, count);
    assert.ok(beforeContact !== null && beforeContact < contact);
    assert.equal(attackClipFrame(cue, cue.resolveAt, key, count), contact, key);
    assert.equal(attackClipFrame(cue, cue.resolveAt + 169, key, count), count - 1);
    assert.equal(attackClipFrame(cue, cue.resolveAt + 170, key, count), null);
    assert.equal(attackClipFrame(cue, cue.startedAt - 1, key, count), null);
  }
});

test("spell pose starts at the accepted cast, holds a brace only during a live channel", () => {
  const profile = spellPose({ at: 1000, effect: "ironvow:Q", facing: 1 }, null, 1050, 1);
  assert.ok(profile && profile.x > 0 && profile.frame !== null);
  assert.equal(spellPose({ at: 1000, effect: "ironvow:Q", facing: 1 }, null, 999, 1), null);
  assert.equal(spellPose({ at: 1000, effect: "ironvow:Q", facing: 1 }, null, 1240, 1), null);
  const mirrored = spellPose({ at: 1000, effect: "ironvow:Q", facing: -1 }, null, 1050, -1);
  assert.ok(mirrored && mirrored.x === -profile.x && mirrored.angle === -profile.angle);
  const channel = { effect: "stormcaller:R", until: 2000 };
  assert.ok(spellPose(null, channel, 1500, 1)?.frame === null);
  assert.equal(spellPose(null, channel, 2000, 1), null);
  assert.equal(spellPose({ at: 1000, effect: "unknown:X", facing: 1 }, null, 1050, 1), null);
});

test("malformed cast actors from older or hostile peers are stripped, valid ones kept", () => {
  const cast = { effect: "ironvow:Q", t: "cast", team: "radiant", x: 1, y: 2 };

  const batch = parseFxBatch([
    { ...cast, actor: { at: 1234, unitId: "h-a" } },
    { ...cast, actor: { at: 1, unitId: "" } },
    { ...cast, actor: { at: -1, unitId: "h-b" } },
    { ...cast, actor: "h-c" },
    cast,
    { t: "bogus" },
  ]);

  assert.equal(batch.length, 5);
  assert.deepEqual(
    batch.map((event) => {
      if (event.t !== "cast") {
        return event.t;
      }

      return "actor" in event ? event.actor : null;
    }),
    [{ at: 1234, unitId: "h-a" }, null, null, null, null],
  );
});

test("hero plates keep the local anchor, separate crowds, and are order-stable", () => {
  const crowd: HeroPlate[] = [
    { height: 36, id: "enemy", priority: "target", width: 76, x: 100, y: 100 },
    { height: 36, id: "ally", priority: "hero", width: 86, x: 108, y: 108 },
    { height: 36, id: "local", priority: "player", width: 64, x: 100, y: 100 },
    { height: 36, id: "distant", priority: "hero", width: 76, x: 320, y: 100 },
  ];

  const before = structuredClone(crowd);
  const arranged = layoutHeroPlates(crowd);
  assert.deepEqual(crowd, before, "presentation must not mutate its source positions");
  assert.equal(arranged.find((p) => p.id === "local")?.lift, 0, "player keeps the primary anchor");
  assert.equal(arranged.find((p) => p.id === "distant")?.lift, 0, "unrelated labels stay put");

  for (const a of arranged) {
    for (const b of arranged) {
      if (a.id === b.id) {
        continue;
      }

      const overlap =
        Math.abs(a.x - b.x) < (a.width + b.width) / 2 &&
        a.y < b.y + b.height &&
        a.y + a.height > b.y;

      assert.equal(overlap, false, `${a.id} obscures ${b.id}`);
    }
  }

  assert.deepEqual(
    layoutHeroPlates(crowd.toReversed()),
    arranged,
    "snapshot order cannot swap labels",
  );
  assert.deepEqual(layoutHeroPlates([]), [], "empty or ended stage leaves no stale labels");
});

test("presentation settings parse strictly, survive denied storage, and unsubscribe", () => {
  const defaults = { effects: "full", motion: "system", view: "standard" };

  for (const raw of [null, "bad json", "null", "true", "12", "[]", '"focused"', "{}"]) {
    assert.deepEqual(parsePresentationSettings(raw), defaults, `unsafe stored value: ${raw}`);
  }

  assert.deepEqual(
    parsePresentationSettings('{"effects":"focused","motion":"reduced","view":"close"}'),
    { effects: "focused", motion: "reduced", view: "close" },
  );
  assert.deepEqual(
    parsePresentationSettings(
      '{"effects":"focused","motion":true,"view":"future-version","extra":1}',
    ),
    { effects: "focused", motion: "system", view: "standard" },
    "invalid fields fall back independently",
  );
  let changes = 0;

  const unwatch = watchPresentationSettings(() => {
    changes += 1;
  });

  setPresentationSettings({ effects: "focused", motion: "system", view: "close" });
  assert.equal(presentationSettings().effects, "focused");
  assert.equal(changes, 1);
  unwatch();
  unwatch();
  setPresentationSettings({ effects: "full", motion: "reduced", view: "standard" });
  assert.equal(changes, 1, "a destroyed scene must not receive setting changes");
});

test("orthographic picking inverts a projected raised target across sizes and zooms", () => {
  for (const [width, height, zoom] of [
    [390, 844, 1.02],
    [1440, 900, 1.25],
    [800, 390, 0.55],
  ] as const) {
    const frame = { width, height, zoom, x: 1010, y: 1536 };

    for (const elevation of [0, 2, 35, 48, 83]) {
      const screen = project(frame, 1231, 1369, elevation);
      const point = unproject(frame, screen.x, screen.y, elevation);
      assert.ok(Math.abs(point.x - 1231) < 1e-6);
      assert.ok(Math.abs(point.y - 1369) < 1e-6);
    }
  }
});

test("sprite facing mirrors a single cell without changing animation rows", () => {
  const map = new Texture();
  const frame = { cutX: 192, cutY: 384, cutWidth: 192, cutHeight: 192 };

  for (const facing of [1, -1]) {
    setCell(map, frame, 1152, 768, facing);
    assert.equal(map.repeat.x, facing / 6);
    assert.equal(map.offset.x, facing === 1 ? 1 / 6 : 2 / 6);
    assert.equal(map.repeat.y, 0.25);
    assert.equal(map.offset.y, 0.25);
  }
});

test("Cinder Trail sends the target animation to peers at the actual burn zone", () => {
  const { world, unit: caster } = fixture("emberhex");
  const point = { x: caster.x + 120, y: caster.y };
  assert.equal(castAbility(world, caster, { key: "W", point }), true);
  const zone = world.groundEffects.find((g) => g.effect === "emberhex:W");
  assert.ok(zone);

  const hits = parseFxBatch(world.fx).filter(
    (fx) => fx.t === "ability" && fx.effect === "emberhex:W",
  );

  assert.equal(hits.length, 1);
  const [event] = hits;
  assert.ok(event?.t === "ability");
  assert.deepEqual([event.x2, event.y2, event.radius], [zone.x, zone.y, zone.radius]);
});

const still = { x: 0, y: 0 };

const settleBody = (body: ReturnType<typeof createBodyFeel>, seconds: number, rate = 60) => {
  let last = body.update(1 / rate, still.x, still.y);

  for (let frame = 1; frame < seconds * rate; frame += 1) {
    last = body.update(1 / rate, still.x, still.y);
  }

  return last;
};

const pushed = (give: number) => {
  const body = createBodyFeel();
  body.hit({ give, x: 1, y: 0 }, 1, 0);

  return settleBody(body, 0.05).x;
};

const thrown = (melee: boolean) => {
  const body = createBodyFeel();
  body.strike({ give: 1, x: 1, y: 0 }, melee);

  return settleBody(body, 0.05).x;
};

test("a struck body holds for the hit stop, flies along the blow, then comes home", () => {
  const body = createBodyFeel();
  body.hit({ give: 1, x: 1, y: 0 }, 1, 50);
  const held = body.update(0.04, 0, 0);
  assert.equal(held.live, 0);
  assert.equal(held.x, 0);
  assert.ok(held.flash > 0);
  assert.ok(settleBody(body, 0.05).x > 8);
  const home = settleBody(body, 1);
  assert.ok(Math.abs(home.x) < 0.1);
  assert.ok(Math.abs(home.tilt) < 0.1);
  assert.equal(home.flash, 0);
});

test("a heavier body gives less ground to the same blow", () => {
  assert.ok(pushed(0.2) < pushed(1) / 3);
});

test("melee bodies step into a swing and shooters rock back", () => {
  assert.ok(thrown(true) > 5);
  assert.ok(thrown(false) < -2);
});

test("a body reacts alike at 30, 60 and 144 frames a second", () => {
  const reach = [30, 60, 144].map((rate) => {
    const body = createBodyFeel();
    body.hit({ give: 1, x: 1, y: 0 }, 1, 0);

    return settleBody(body, 0.1, rate).x;
  });

  assert.ok(Math.max(...reach) - Math.min(...reach) < 2.5);
});

test("a dash starts once, ends once, and steps only while walking", () => {
  const body = createBodyFeel();
  const paces = [0, 290, 290, 1150, 1150, 1150, 290, 0];
  const seen = paces.map((pace) => body.update(1 / 10, pace, 0));
  assert.deepEqual(
    seen.map((frame) => frame.started),
    [false, false, false, true, false, false, false, false],
  );
  assert.equal(seen.filter((frame) => frame.landed).length, 1);
  assert.ok(seen.some((frame) => frame.step));
  assert.ok(seen.every((frame) => !(frame.step && frame.dashing)));
});

test("varied combat sounds stay near their written pitch", () => {
  const low = vary(impactNotes("ironvow"), 0);
  const high = vary(impactNotes("ironvow"), 1);
  assert.notDeepEqual(low, high);
  assert.equal(low.length, impactNotes("ironvow").length);
  assert.deepEqual(impactNotes("no-such-hero"), impactNotes(undefined));
});

test("a press a moment early waits for its action, and only its own", () => {
  const world = createWorld(7);
  const hero = spawnHero(world, "emberhex", "radiant", "local", false, 0);
  const presses = createEarlyPress();
  const fired: string[] = [];
  assert.ok(hero.hero);
  hero.hero.abilities.Q.rank = 1;
  hero.hero.abilities.Q.readyAt = 1150;
  hero.hero.dashReadyAt = 0;

  const cast = () =>
    presses.press(hero, 1000, { key: "Q", kind: "ability" }, () => {
      fired.push("Q");
    });

  assert.equal(cast(), "held");
  assert.equal(
    presses.press(hero, 1010, { kind: "dash" }, () => {
      fired.push("dash");
    }),
    "go",
  );
  presses.run(1100, true);
  assert.deepEqual(fired, []);
  presses.run(1150, true);
  presses.run(1200, true);
  assert.deepEqual(fired, ["Q"]);
  hero.hero.abilities.Q.readyAt = 1400;
  assert.equal(cast(), "refused");
  assert.equal(cast(), "refused");
  hero.hero.abilities.Q.readyAt = 0;
  hero.statuses.push({ kind: "stun", sourceId: "x", until: 1100 });
  assert.equal(cast(), "held");
  presses.run(1100, false);
  presses.run(1200, true);
  assert.deepEqual(fired, ["Q"]);
});
