import { Lessons } from "./lessons.ts";
import { Inventory } from "./inventory.ts";
import { Skills } from "./skills.ts";
import { Collections } from "./collections.ts";
import type { AnimalSave } from "./save.ts";
import { HP_REGEN_PER_DAY, MAX_HP, MAX_ENERGY, START_GOLD } from "../config.ts";

/**
 * Finished farm work this session. The purse is spent as well as earned, so
 * this — not `gold` — is the only number that rises with every real step of
 * play; diagnostics publish it as the objective. Never saved.
 */
export interface Work {
  felled: number;
  foraged: number;
  goldEarned: number;
  harvested: number;
  planted: number;
  quarried: number;
  tilled: number;
  watered: number;
}

const freshWork = () => ({
  felled: 0,
  foraged: 0,
  goldEarned: 0,
  harvested: 0,
  planted: 0,
  quarried: 0,
  tilled: 0,
  watered: 0,
});

export const workScore = (w: Work) =>
  w.tilled +
  w.planted +
  w.watered +
  w.foraged * 2 +
  (w.felled + w.quarried) * 3 +
  w.harvested * 5 +
  w.goldEarned;

class Store {
  lessons = new Lessons();
  inv: Inventory = Inventory.fresh();
  skills: Skills = Skills.fresh();
  collections = Collections.empty();
  gold = START_GOLD;
  energy = MAX_ENERGY;
  hp = MAX_HP;
  work = freshWork();

  animals: AnimalSave[] = [];
  animalSeq = 1;
  npcFriendship: Record<string, number> = {};

  maxHp() {
    return MAX_HP + this.skills.bonusMaxHp();
  }

  initNew() {
    this.lessons = new Lessons();
    this.inv = Inventory.fresh();
    this.skills = Skills.fresh();
    this.collections = Collections.empty();
    this.gold = START_GOLD;
    this.energy = MAX_ENERGY;
    this.hp = MAX_HP;
    this.work = freshWork();
    this.animals = [];
    this.animalSeq = 1;
    this.npcFriendship = {};
  }

  animalSave() {
    return this.animals;
  }
  loadAnimals(a: AnimalSave[], seq: number) {
    this.animals = a;
    this.animalSeq = seq;
  }

  rest(exhausted: boolean, fainted: boolean) {
    this.energy = exhausted || fainted ? Math.floor(MAX_ENERGY * 0.55) : MAX_ENERGY;
    this.hp = fainted
      ? Math.floor(this.maxHp() * 0.5)
      : Math.min(this.maxHp(), this.hp + HP_REGEN_PER_DAY);
  }

  spendEnergy(n: number) {
    this.energy = Math.max(0, this.energy - n);
  }
  damage(n: number) {
    this.hp = Math.max(0, this.hp - n);
  }
}

export const store = new Store();
