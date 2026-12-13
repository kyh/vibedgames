import type { Season } from "../data/calendar.ts";
import type { Item } from "../data/items.ts";
import type { SkillId } from "./skills.ts";
import { hearts } from "../data/npcs.ts";
import type { NpcId } from "../data/npcs.ts";

const lessons = {
  finn: {
    line: "Keep the line loose and reel in on the swell. Try it now. Your catch bar is wider!",
    place: "pine",
    skill: "Reeling",
  },
  hazel: {
    line: "See the hairline cracks? Follow those with your pick. You’ll get more ore from the same seam.",
    place: "forge",
    skill: "Prospecting",
  },
  willow: {
    line: "Here’s my cake recipe! Take a carrot and an egg to the bakery north of these plots.",
    place: "mill",
    skill: "Carrot cake",
  },
} satisfies Record<NpcId, { line: string; place: string; skill: string }>;

const milestones = {
  finn: [
    "A little bread on the line. The fish won’t keep you waiting nearly as long.",
    "Here, my old tide tables. Each catch will earn you extra fishing XP.",
    "I wrote your name on the bow seat. Come find me each day and we’ll split my catch.",
  ],
  hazel: [
    "Keep your elbow tucked in like this. Now a swing at ore costs one less energy.",
    "I want you to have Dad’s field guide. You’ll earn extra mining XP underground.",
    "There are two names on our cart now. Stop by every day for your share of the copper.",
  ],
  willow: [
    "Plant these rows a thumb apart. The extra room gives you a better chance of a second crop.",
    "I’ve marked up Granddad’s planting book for you. You’ll earn extra farming XP now.",
    "The last page is yours. Come see me each morning for seeds from our own little garden.",
  ],
} as const;

const benefits = {
  finn: ["Faster bites", "Bonus fishing XP", "Daily fish"],
  hazel: ["Easier mining", "Bonus mining XP", "Daily copper"],
  willow: ["More double harvests", "Bonus farming XP", "Daily seeds"],
} as const;

const ranks = [4, 7, 10] as const;

export class Lessons {
  private readonly known = new Set<string>();
  constructor(saved?: string[]) {
    if (Array.isArray(saved)) {
      for (const id of ["willow", "finn", "hazel"] as const) {
        if (saved.includes(id)) {
          this.known.add(id);

          for (const rank of ranks) {
            const key = `${id}-${rank}`;

            if (saved.includes(key)) {
              this.known.add(key);
            }
          }
        }
      }
    }
  }
  has(id: NpcId, rank?: 4 | 7 | 10) {
    return this.known.has(rank ? `${id}-${rank}` : id);
  }
  learn(id: NpcId, place: string | undefined, friendship: number) {
    const lesson = lessons[id];

    if (this.has(id)) {
      for (const [i, rank] of ranks.entries()) {
        if (hearts(friendship) >= rank && !this.has(id, rank)) {
          this.known.add(`${id}-${rank}`);

          return milestones[id][i] ?? null;
        }
      }

      return null;
    }

    if (lesson.place !== place || hearts(friendship) < 1) {
      return null;
    }

    this.known.add(id);

    return lesson.line;
  }
  dailyGift(id: NpcId, season: Season, received: ReadonlySet<string>) {
    if (!this.has(id, 10) || received.has(id)) {
      return null;
    }

    const gifts: Record<NpcId, Item> = {
      finn: { fish: "sardine", kind: "fish" },
      hazel: { kind: "resource", res: "copper" },
      willow: { crop: season === "summer" ? "wheat" : "carrot", kind: "seed" },
    };

    return gifts[id];
  }
  bonus(skill: SkillId) {
    if (skill === "mining" && this.has("hazel", 7)) {
      return 1;
    }

    if (skill === "fishing" && this.has("finn", 7)) {
      return 3;
    }

    if (skill === "farming" && this.has("willow", 7)) {
      return 1;
    }

    return 0;
  }
  describe(id: NpcId, place: string, friendship: number) {
    const { skill, place: home } = lessons[id];

    if (place !== home) {
      return null;
    }

    if (this.has(id)) {
      const i = ranks.findIndex((rank) => !this.has(id, rank));

      const next =
        i === -1 ? "Daily gift on your first chat" : `${ranks[i]} ♥ · ${benefits[id][i]}`;

      return `${skill} learned · ${hearts(friendship)}/10 ♥ · ${next}`;
    }

    return `${skill} · Talk during a visit at one heart (${Math.min(50, friendship)}/50)`;
  }
  toJSON() {
    return [...this.known];
  }
}
