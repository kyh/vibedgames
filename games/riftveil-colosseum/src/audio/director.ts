import { laneLength } from "../abilities.ts";
import { jumpTime } from "../arena.ts";
import { heroes } from "../heroes.ts";
import type { Spell } from "../heroes.ts";
import type { CombatEvent } from "../state.ts";
import type { Layer, Mixer, Placing } from "./mixer.ts";
import { accents, cues, deaths, elementOf, knell, moments } from "./moments.ts";
import { soundOf } from "./spells.ts";

const spells = new Map<string, Spell>(
  heroes.flatMap((hero) => hero.spells.map((spell) => [spell.kind, spell] as const)),
);

const tossedFor = 0.5;
const blur = 0.045;

const auraGroups = new Map([
  ["jade", "aura"],
  ["mirror", "aura"],
  ["shell", "aura"],
  ["shroud", "shroud"],
]);

const later = (layers: readonly Layer[], wait: number) =>
  layers.map((layer) => ({ ...layer, at: wait + (layer.at ?? 0) }));

const stretchOf = ({ x, z, tx = x, tz = z, spell: kind = "" }: CombatEvent) => {
  const spell = spells.get(kind);
  const far = Math.hypot(tx - x, tz - z);

  return spell?.area === "lane" && far > 0.01
    ? laneLength({ x, z }, (tx - x) / far, (tz - z) / far, spell.range, spell.radius * 0.6) /
        spell.range
    : 1;
};

const wound = (
  { spell = "", damage = 0, heavy = false }: CombatEvent,
  party: "other" | "striker" | "victim",
) => {
  const accent = accents[elementOf(spell)];

  if (damage < 5) {
    return accent.slice(0, 1);
  }

  const layers: Layer[] = [{ clip: "blow", rate: heavy ? 0.78 : 1.05, gain: 0.6 }, ...accent];

  if (heavy) {
    layers.push({ clip: "slam", rate: 1.15, gain: 0.5, length: 0.5 });
  }

  if (party === "victim") {
    layers.push({ clip: "drum", rate: 1.25, gain: 0.55, length: 0.4 });
  } else if (party === "striker") {
    layers.push({ clip: "ring", rate: 2.3, gain: 0.22, length: 0.16 });
  }

  return layers;
};

type Options = Partial<Pick<Placing, "bus" | "group" | "stretch" | "tune">> & { level?: number };

interface Moment {
  e: CombatEvent;
  kind: string;
  own: boolean;
  self: boolean;
  play: (name: string, layers: readonly Layer[], options?: Options) => void;
  act: (phase: "release" | "strike", options?: Options) => void;
  hush: (...groups: string[]) => void;
  clear: (weight: number) => void;
}

const leap =
  (name: "doubleJump" | "jump") =>
  ({ e, play, hush }: Moment) => {
    hush("land");
    play(name, moments[name], { level: 0.9 });
    play("land", later(moments.land, jumpTime), { level: 0.8, group: `${e.i} land` });
  };

const dodge = ({ act, hush }: Moment) => {
  hush("cast");
  act("release", { level: 0.8 });
};

const plain =
  (name: "escape" | "fizzle" | "return" | "shatter") =>
  ({ play }: Moment) => {
    play(name, moments[name], { level: 0.8 });
  };

const handlers = new Map<string, (moment: Moment) => void>([
  [
    "cast",
    ({ e, kind, play, hush }) => {
      hush("cast", "shroud");
      const stretch = spells.get(kind)?.windup ?? 1;
      play(`cast ${kind}`, soundOf(kind)?.cast ?? [], {
        level: 0.85,
        group: `${e.i} cast`,
        stretch,
      });
    },
  ],
  [
    "release",
    ({ e, kind, act }) => {
      act("release", { group: `${e.i} ${auraGroups.get(kind) ?? "spell"}`, stretch: stretchOf(e) });
    },
  ],
  [
    "fire",
    ({ act }) => {
      act("release", { level: 0.95 });
    },
  ],
  ["dash", dodge],
  ["blink", dodge],
  [
    "blinkIn",
    ({ act }) => {
      act("strike", { level: 0.8 });
    },
  ],
  [
    "strike",
    ({ e, kind, act }) => {
      if (kind !== "bladefall") {
        act("strike");
      } else if ((e.radius ?? 0) > 2) {
        act("strike", { tune: 0.74 });
      } else {
        act("strike", { level: 0.7 });
      }
    },
  ],
  [
    "hit",
    (moment) => {
      const { e, kind, own, self, play, hush, clear } = moment;
      const { damage = 0, heavy = false } = e;
      const graze = damage < 5;
      const striker = own ? "striker" : "other";
      const level = graze ? 0.35 : Math.min(1, 0.5 + damage / 45);
      play(`hit ${elementOf(kind)} ${graze}`, wound(e, self ? "victim" : striker), { level });

      if (heavy) {
        hush("cast", "land");
        play("tumble", later(moments.tumble, tossedFor), { level: 0.8, group: `${e.i} land` });

        if (self) {
          clear(0.5);
        }
      }
    },
  ],
  [
    "ko",
    ({ e, kind, own, self, play, hush, clear }) => {
      hush("cast", "aura", "shroud", "land");
      const element = elementOf(kind);
      play(`ko ${element}`, deaths[element], { level: 0.95, bus: own ? "self" : "strike" });
      clear(0.5);

      if (own && !self) {
        play(`knell ${e.i}`, knell, { level: 0.8 });
      }
    },
  ],
  ["jump", leap("jump")],
  ["doubleJump", leap("doubleJump")],
  [
    "burn",
    ({ play }) => {
      play("burn", moments.burn, { level: 0.8 });
    },
  ],
  [
    "heal",
    ({ kind, play }) => {
      if (kind !== "jade") {
        play("heal", moments.heal, { level: 0.9 });
      }
    },
  ],
  [
    "block",
    ({ play }) => {
      play("block", moments.block, { level: 0.7 });
    },
  ],
  ["escape", plain("escape")],
  [
    "fizzle",
    (moment) => {
      moment.hush("cast");
      plain("fizzle")(moment);
    },
  ],
  ["return", plain("return")],
  ["shatter", plain("shatter")],
]);

/**
 * Chooses what a moment of the fight sounds like: how near, how loud and over what. The `volume` it
 * hears is 1 for whatever the player did or suffered and at most 0.7 for the rest.
 */
export const createDirector = (mixer: Mixer) => {
  const latest = new Map<string, { when: number; level: number }>();
  let seat = -1;

  const momentOf = (e: CombatEvent, volume: number, pan: number, when: number) => {
    const own = volume === 1;
    const kind = e.spell ?? "";
    const distance = own ? 0 : 9 * Math.sqrt(Math.max(0, 0.7 / Math.max(volume, 0.001) - 1));

    const play: Moment["play"] = (name, layers, { level = 1, bus, ...options } = {}) => {
      const loud = volume * level * (own ? 1 : 0.72);
      const last = latest.get(name);

      if (last && when - last.when < blur && loud <= last.level) {
        return;
      }

      latest.set(name, { when, level: loud });
      const heardOn = bus ?? (own ? "self" : "crowd");
      mixer.play(layers, { ...options, bus: heardOn, level: loud, pan, distance, when });
    };

    const clear = (weight: number) => {
      const depth = weight * Math.min(1, volume * 1.3);

      if (depth > 0.1) {
        mixer.duck(1 - 0.75 * depth, 0.25 + 0.35 * weight, when);
      }
    };

    const moment: Moment = {
      e,
      kind,
      own,
      self: e.i === seat,
      play,
      clear,
      act: (phase, options) => {
        const { weight = 0, ...sound } = soundOf(kind) ?? { release: [] };
        const climax = weight > 0 && (phase === "strike" || sound.strike === undefined);
        const bus = climax && !own ? "strike" : undefined;
        play(`${phase} ${kind}`, sound[phase] ?? [], bus ? { ...options, bus } : options);

        if (climax) {
          clear(weight);
        }
      },
      hush: (...groups) => {
        for (const group of groups) {
          mixer.hush(`${e.i} ${group}`, when);
        }
      },
    };

    return moment;
  };

  return {
    hear: (e: CombatEvent, volume: number, pan: number, when: number) => {
      if (volume === 1 && e.owner === undefined) {
        seat = e.i;
      }

      handlers.get(e.k)?.(momentOf(e, volume, pan, when));
    },

    cue: (name: string, when: number) => {
      mixer.play(cues.get(name) ?? [], { bus: "ui", level: 1, pan: 0, distance: 0, when });

      if (name === "victory" || name === "defeat") {
        mixer.duck(0.3, 2, when);
      }
    },
  };
};
