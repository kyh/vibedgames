import { sfx } from "../audio/sfx.ts";
import { AFFIXES } from "../data/affixes.ts";
import type { EnemyKind } from "../data/enemies.ts";
import type { RoomState } from "../state/room-state.ts";
import type { BannerHud } from "./banner-hud.ts";
import type { SceneHooks } from "./scene-hooks.ts";

const HOLD = 2600;
const READ = 1200;

interface Card {
  key: string;
  text: string;
  tint: number | null;
}

/** How each new enemy, and each new colour, is beaten: said once a run, one card at a time. */
export class FirstSights {
  private readonly banners: BannerHud;
  private readonly room: RoomState;
  private readonly hooks: SceneHooks;
  private readonly met = new Set<string>();
  private queue: Card[] = [];
  private up: { card: Card; read: number } | null = null;

  constructor(banners: BannerHud, room: RoomState, hooks: SceneHooks) {
    this.banners = banners;
    this.room = room;
    this.hooks = hooks;
  }

  reset() {
    this.met.clear();
    this.queue = [];
    this.up = null;
  }

  know(name: string) {
    this.met.add(name);
  }

  meet(kind: EnemyKind, tint: number | null) {
    if (kind.behavior === "rival") {
      this.meetRival(kind);

      return;
    }

    if (kind.hint !== undefined) {
      this.note({
        key: kind.name,
        text: `THE ${kind.name.toUpperCase()}\n${kind.hint}`,
        tint: null,
      });
    }

    const affix = tint === null ? undefined : AFFIXES.find((a) => a.tint === tint);

    if (affix) {
      this.note({ key: affix.id, text: affix.hint, tint: affix.tint });
    }
  }

  /** Show the next card once the line is free; one cut short waits for another go. */
  step() {
    const { active } = this.banners;

    if (this.up) {
      if (active?.text === this.up.card.text) {
        this.up.read = active.read;

        return;
      }

      if (this.up.read < READ) {
        this.queue.unshift(this.up.card);
      }

      this.up = null;
    }

    if (active) {
      return;
    }

    const [card] = this.queue;

    if (!card) {
      return;
    }

    if (this.bossUp || !this.alive(card)) {
      this.queue.shift();
      this.met.delete(card.key);

      return;
    }

    this.banners.show(card.text, HOLD, "objective");

    if (this.banners.active?.text === card.text) {
      this.queue.shift();
      this.up = { card, read: 0 };
    }
  }

  private meetRival(kind: EnemyKind) {
    if (!this.met.has(kind.name)) {
      this.met.add(kind.name);
      sfx.bossRoar();
      this.hooks.shake(0.5);
      this.banners.show(`THE FALLEN\n${kind.hint ?? ""}`, HOLD, "arrival");
    }
  }

  private note(card: Card) {
    if (!this.met.has(card.key) && !this.bossUp) {
      this.met.add(card.key);
      this.queue.push(card);
    }
  }

  private get bossUp() {
    return this.room.boss !== null || this.room.guest.bossPuppet !== undefined;
  }

  private alive({ key, tint }: Card) {
    const puppets = [...this.room.guest.enemyPuppets.values()].flatMap((p) =>
      p.gone === null && p.prev?.state !== "dead" ? [p.view] : [],
    );

    const standing = this.room.enemies.filter((e) => !e.body.dead);

    return [...standing, ...puppets].some((e) =>
      tint === null ? e.body.kind.name === key : e.baseTint === tint,
    );
  }
}
