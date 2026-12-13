import type { Season } from "../data/calendar";
import type { NpcId } from "../data/npcs";
import type { CropId } from "../data/crops";
import type { FishingSpot, FishId } from "../data/fish";
import { SEASONS, DAYS_PER_SEASON, seasonOfDay } from "../data/calendar";
import { isJsonObject } from "../json";
import type { SkillId } from "./skills";

interface Challenge {
  target: number;
  task: string;
  title: string;
  skill: SkillId;
}
export interface TrailRecord {
  ribbons?: Season[];
  season: number;
  claimed: string[];
  counts: Record<string, number>;
}
const seasonIndex = (day: number) => Math.floor((day - 1) / DAYS_PER_SEASON);
const nightHours = { fall: 17, spring: 18, summer: 20, winter: 16 };

const project = (title: string, task: string, target: number, skill: SkillId) => ({
  skill,
  target,
  task,
  title,
});
const pages =
  "Find glowing pages west by the graves, north toward the bridge and east by the pond.";
const projects = {
  cape: {
    fall: project("Early tide", "Catch a fish at Shell Cove before 10 AM.", 1, "fishing"),
    spring: project("Silver scales", "Catch a sardine at Shell Cove.", 1, "fishing"),
    summer: project("Summer census", "Catch three different species at Shell Cove.", 3, "fishing"),
    winter: project("A warm supper", "Catch three fish at Shell Cove.", 3, "fishing"),
  },
  forge: {
    fall: project(
      "Clear the rails",
      "Defeat three enemies in the mine and return safely.",
      3,
      "combat",
    ),
    spring: project(
      "Tunnel survey",
      "Return from the mine with four minerals in total.",
      4,
      "mining",
    ),
    summer: project("Into the green", "Reach floor 3 and return safely.", 3, "mining"),
    winter: project("Amethyst seam", "Reach floor 6 and return safely.", 6, "mining"),
  },
  garden: {
    fall: project(
      "The last leaves",
      "Find maple pages by the statue, across the west bridge on the sandbar, and at the pond’s east bank.",
      3,
      "foraging",
    ),
    spring: project("Candlelight vigil", "Visit after 6 PM and sign the book here.", 1, "foraging"),
    summer: project("A scattered sketch", pages, 3, "foraging"),
    winter: project("The longest night", "Visit after 4 PM and sign the book here.", 1, "foraging"),
  },
  mill: {
    fall: project("Harvest fair", "Grow and harvest a pumpkin in Windmill Fields.", 1, "farming"),
    spring: project("A field of our own", "Harvest a crop in Windmill Fields.", 1, "farming"),
    summer: project("Golden flour", "Harvest wheat in Windmill Fields.", 1, "farming"),
    winter: project("Winter pantry", "Harvest two winter crops in Windmill Fields.", 2, "farming"),
  },
  pine: {
    fall: project("School of colours", "Catch three different species at Pine Lake.", 3, "fishing"),
    spring: project("Lake survey", "Catch two fish at Pine Lake.", 2, "fishing"),
    summer: project("Midnight rise", "Catch a fish at Pine Lake after 8 PM.", 1, "fishing"),
    winter: project("Beneath the ice", "Catch a carp or pike at Pine Lake.", 1, "fishing"),
  },
  porch: {
    fall: project(
      "Neighbours’ table",
      "Give a present to each of the three villagers.",
      3,
      "foraging",
    ),
    spring: project("Market day", "Ship goods worth 100g in total.", 100, "farming"),
    summer: project("Barnyard friends", "Pet an animal on three different days.", 3, "farming"),
    winter: project("Winter market", "Ship goods worth 250g in total.", 250, "farming"),
  },
} satisfies Record<string, Record<Season, Challenge>>;

const challenges = new Map(Object.entries(projects));
export const challengeAt = (id: string, day: number): Challenge => {
  const stop = challenges.get(id);
  if (!stop) {
    throw new Error(`Unknown trail stop ${id}`);
  }
  return stop[seasonOfDay(day)];
};
// Each season, including the same season in a later year, starts a new page.
// Count only confirmed actions. Signing off always requires visiting the stop.
export class TrailSeason {
  private record: TrailRecord = { claimed: [], counts: {}, season: -1 };
  constructor(saved?: TrailRecord) {
    if (saved && Array.isArray(saved.claimed) && isJsonObject(saved.counts)) {
      const claimed = [...challenges.keys()].filter((id) => saved.claimed.includes(id));
      const ribbons = SEASONS.filter(
        (season) => Array.isArray(saved.ribbons) && saved.ribbons.includes(season),
      );
      this.record = { claimed, counts: saved.counts, ribbons, season: saved.season };
    }
  }
  page(day: number) {
    const season = seasonIndex(day);
    if (this.record.season !== season) {
      this.record = { claimed: [], counts: {}, ribbons: this.record.ribbons ?? [], season };
    }
    return this.record;
  }
  add(day: number, id: string, amount = 1) {
    const { counts } = this.page(day);
    counts[id] = Math.min(challengeAt(id, day).target, (counts[id] ?? 0) + amount);
  }
  private distinct(day: number, id: string, key: string) {
    const { counts } = this.page(day);
    const flag = `${id}-${key}`;
    if (!counts[flag]) {
      counts[flag] = 1;
      this.add(day, id);
    }
  }
  shipment(day: number, total: number) {
    const season = seasonOfDay(day);
    if (season === "spring" || season === "winter") {
      this.add(day, "porch", total);
    }
  }
  pet(day: number) {
    if (seasonOfDay(day) === "summer") {
      this.distinct(day, "porch", String(day));
    }
  }
  present(day: number, id: NpcId) {
    if (seasonOfDay(day) === "fall") {
      this.distinct(day, "porch", id);
    }
  }
  harvest(day: number, crop: CropId) {
    const season = seasonOfDay(day);
    if (season === "summer" && crop !== "wheat") {
      return;
    }
    if (season === "fall" && crop !== "pumpkin") {
      return;
    }
    this.add(day, "mill");
  }
  fishing(day: number, time: number, spot: FishingSpot, fish: FishId) {
    if (spot === "valley") {
      return;
    }
    const season = seasonOfDay(day);
    const id = spot === "lake" ? "pine" : "cape";
    if ((spot === "lake" && season === "fall") || (spot === "cove" && season === "summer")) {
      this.distinct(day, id, fish);
      return;
    }
    if (spot === "lake" && season === "summer" && time < 1200) {
      return;
    }
    if (spot === "lake" && season === "winter" && fish !== "carp" && fish !== "pike") {
      return;
    }
    if (spot === "cove" && season === "spring" && fish !== "sardine") {
      return;
    }
    if (spot === "cove" && season === "fall" && time >= 600) {
      return;
    }
    this.add(day, id);
  }
  outing(day: number, recap: { deepest: number; defeated: number; gathered: number }) {
    const season = seasonOfDay(day);
    if (season === "winter" || season === "summer") {
      const { counts } = this.page(day);
      counts.forge = Math.max(
        counts.forge ?? 0,
        Math.min(recap.deepest, challengeAt("forge", day).target),
      );
    } else {
      this.add(day, "forge", season === "spring" ? recap.gathered : recap.defeated);
    }
  }
  progress(id: string, day: number, time: number, near: boolean) {
    const goal = challengeAt(id, day);
    const { claimed, counts } = this.page(day);
    const signed = claimed.includes(id);
    const vigil = near && time >= nightHours[seasonOfDay(day)] * 60;
    const count =
      id === "garden" && goal.target === 1 ? Number(vigil || signed) : (counts[id] ?? 0);
    return { ...goal, count, ready: !signed && near && count >= goal.target, signed };
  }
  sign(id: string, day: number, time: number, near: boolean) {
    const state = this.progress(id, day, time, near);
    if (!state.ready) {
      return false;
    }
    const record = this.page(day);
    record.claimed.push(id);
    if (record.claimed.length === challenges.size) {
      record.ribbons = [...new Set([...(record.ribbons ?? []), seasonOfDay(day)])];
    }
    return true;
  }
}
