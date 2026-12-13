import type Phaser from "phaser";
import { Math as PhaserMath } from "phaser";
import { TILE, DEPTH } from "../config";
import { dailyPost } from "../systems/lantern-visits";
import { spawnResolver, walk } from "../systems/footing";
import type { SpawnResolver } from "../systems/footing";
import { store } from "../systems/store";
import { REQUESTS } from "../systems/requests";
import {
  greetingFor,
  NPCS,
  NPC_IDS,
  REACTION_DELTA,
  REACTION_LINE,
  giftable,
  hearts,
} from "../data/npcs";
import type { NpcId } from "../data/npcs";
import { itemName } from "../data/items";
import type { Item } from "../data/items";
import { burst } from "../render/fx";
import { dressVillager } from "../render/villager";
import { Sound } from "../render/audio";
import type { GameScene } from "../scenes/game-scene";

interface Live {
  appearance: ReturnType<typeof dressVillager>;
  id: NpcId;
  visit: ReturnType<typeof dailyPost>["visit"];
  spr: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Sprite;
  home: { x: number; y: number };
  target: { x: number; y: number };
  rest: number;
  lineIdx: number;
}

export class NpcManager {
  private scene: GameScene;
  private staged = false;
  private live: Live[] = [];

  constructor(scene: GameScene) {
    this.scene = scene;
  }

  spawnAll(resolveSpawn: SpawnResolver): void {
    for (const id of NPC_IDS) {
      const def = NPCS[id];
      if (store.npcFriendship[id] === undefined) {
        store.npcFriendship[id] = 0;
      }
      const { home, visit } = this.post(id, resolveSpawn);
      const { x, y } = home;
      const shadow = this.scene.add
        .sprite(x, y + 1, "char-shadow-tex")
        .setOrigin(0.5, 0.5)
        .setScale(1.1, 1)
        .setAlpha(0.35);
      const appearance = dressVillager(this.scene, x, y, def);
      const spr = appearance.body;
      spr.setDepth(DEPTH.entityBase + y);
      shadow.setDepth(spr.depth - 1);
      this.live.push({
        appearance,
        home,
        id,
        lineIdx: 0,
        rest: PhaserMath.FloatBetween(0, 3),
        shadow,
        spr,
        target: { x, y },
        visit,
      });
    }
  }

  private post(id: NpcId, resolve: SpawnResolver) {
    return dailyPost(id, this.scene.day, this.scene.completedRequests, this.scene.world, resolve);
  }

  isVisiting(requestId: string): boolean {
    return this.live.some((l) => l.visit?.id === requestId);
  }

  visitorAt(tx: number, ty: number) {
    for (const l of this.live) {
      if (l.visit && Math.floor(l.spr.x / TILE) === tx && Math.floor((l.spr.y - 1) / TILE) === ty) {
        return l;
      }
    }
    return null;
  }

  visitorHint(tx: number, ty: number, item: Item | null): string | null {
    const visitor = this.visitorAt(tx, ty);
    if (!visitor) {
      return null;
    }
    const { name } = NPCS[visitor.id];
    if (item && giftable(item) && !this.scene.giftedToday.has(visitor.id)) {
      return `Give a gift to ${name}`;
    }
    const count = visitor.visit?.lines.length ?? 1;
    return `Talk to ${name} · ${(visitor.lineIdx % count) + 1}/${count}`;
  }

  /** Trailer staging: move an NPC (and its wander anchor) to a tile. */
  placeNpc(id: NpcId, tx: number, ty: number): void {
    const l = this.live.find((n) => n.id === id);
    if (!l) {
      return;
    }
    const x = tx * TILE + 8;
    const y = ty * TILE + 14;
    l.home = { x, y };
    l.target = { x, y };
    l.rest = 0;
    l.spr.setPosition(x, y);
    l.shadow.setPosition(x, y + 1);
  }

  /** Trailer staging: show only selected NPCs and suppress their nameplates. */
  trailerVisible(ids: NpcId[]): void {
    this.staged = true;
    for (const l of this.live) {
      const on = ids.includes(l.id);
      l.spr.setVisible(on);
      l.shadow.setVisible(on);
      if (!on) {
        l.appearance.hide();
      }
    }
  }

  /** Trailer staging: send an NPC walking to a tile through the ordinary wander
   *  mover — the anchor moves with them, so they settle there instead of
   *  drifting back. Dead in normal play (NPCs pick their own targets). */
  trailerWalkTo(id: NpcId, tx: number, ty: number): void {
    const l = this.live.find((n) => n.id === id);
    if (!l) {
      return;
    }
    const x = tx * TILE + 8;
    const y = ty * TILE + 14;
    l.home = { x, y };
    l.target = { x, y };
    // long enough that no wander re-roll interrupts the walk
    l.rest = 6;
  }

  /** Trailer staging: a live NPC's feet tile — NPCs wander around their anchor,
   *  so scripted approach/gifting resolves the live position. Dead otherwise. */
  trailerTileOf(id: NpcId): { tx: number; ty: number } | null {
    const l = this.live.find((n) => n.id === id);
    if (!l) {
      return null;
    }
    return { tx: Math.floor(l.spr.x / TILE), ty: Math.floor((l.spr.y - 1) / TILE) };
  }

  update(dt: number): void {
    const day = this.scene.timeMin < 20 * 60 && this.scene.timeMin > 7 * 60;
    for (const l of this.live) {
      l.rest -= dt;
      if (l.rest <= 0 && day && !l.visit) {
        l.target = {
          x: l.home.x + PhaserMath.Between(-28, 28),
          y: l.home.y + PhaserMath.Between(-20, 20),
        };
        l.rest = PhaserMath.FloatBetween(1.5, 4);
      }
      const dx = l.target.x - l.spr.x;
      const dy = l.target.y - l.spr.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1.5 && day) {
        const sp = 20 * dt;
        const { x, y } = l.spr;
        walk(this.scene.world, l.spr, (dx / dist) * sp, (dy / dist) * sp);
        if (x === l.spr.x && y === l.spr.y) {
          l.target = { x, y };
        }
        l.spr.setFlipX(dx < 0);
        if (l.spr.anims.currentAnim?.key !== l.appearance.walk) {
          l.spr.play(l.appearance.walk, true);
        }
      } else if (l.spr.anims.currentAnim?.key !== l.appearance.idle) {
        l.spr.play(l.appearance.idle, true);
      }
      l.spr.setDepth(DEPTH.entityBase + l.spr.y);
      l.shadow.setPosition(l.spr.x, l.spr.y + 1);
      l.shadow.setDepth(l.spr.depth - 1);
      l.appearance.update(this.scene.player, this.staged);
    }
  }

  tryTalk(tx: number, ty: number, item: Item | null): boolean {
    for (const l of this.live) {
      const nx = Math.floor(l.spr.x / TILE);
      const ny = Math.floor((l.spr.y - 1) / TILE);
      // A visitor should never intercept a cast, planting or watering
      // action on a neighbouring tile. Aim directly at them to talk.
      const reach = l.visit ? 0 : 1;
      if (Math.abs(nx - tx) <= reach && Math.abs(ny - ty) <= reach) {
        const def = NPCS[l.id];
        l.spr.setFlipX(this.scene.player.x < l.spr.x);
        if (item && giftable(item) && !this.scene.giftedToday.has(l.id)) {
          this.giveGift(l, item);
        } else {
          this.talk(l, def.lines);
        }
        return true;
      }
    }
    return false;
  }

  private giveGift(l: Live, item: Item): void {
    const def = NPCS[l.id];
    if (this.scene.hasPendingClaims()) {
      this.scene.toast("Waiting for the farm to sync. Try again.", "#ffd27a");
      return;
    }
    if (!store.inv.remove(item, 1)) {
      return;
    }
    this.scene.giftedToday.add(l.id);
    this.scene.trailSeason.present(this.scene.day, l.id);
    const reaction = def.react(item);
    store.npcFriendship[l.id] = Math.min(
      500,
      Math.max(0, (store.npcFriendship[l.id] ?? 0) + REACTION_DELTA[reaction]),
    );
    burst(this.scene, l.spr.x, l.spr.y - 16, {
      colors:
        reaction === "dislike" ? [0x88_88_88, 0xb0_b0_b0] : [0xff_5d_7a, 0xff_9e_d2, 0xff_e2_7a],
      count: 8,
      speed: 45,
      up: true,
    });
    Sound.coins();
    this.emitDialogue(l.id, REACTION_LINE[reaction]);
    this.scene.requestSave();
  }

  private share(id: NpcId) {
    const item = store.lessons.dailyGift(id, this.scene.season(), this.scene.receivedToday);
    if (!item) {
      return;
    }
    if (store.inv.add(item, 1)) {
      this.scene.toast("Bag full. Make room and talk again for your gift.");
    } else {
      this.scene.receivedToday.add(id);
      this.scene.requestSave();
      this.scene.toast(`From ${NPCS[id].name} · +1 ${itemName(item)}`);
      Sound.coins();
    }
  }
  private talk(l: Live, lines: string[]): void {
    this.share(l.id);
    const first = !this.scene.talkedToday.has(l.id);
    if (first) {
      this.scene.talkedToday.add(l.id);
      store.npcFriendship[l.id] = Math.min(500, (store.npcFriendship[l.id] ?? 0) + 5);
    }
    const lesson = store.lessons.learn(l.id, l.visit?.id, store.npcFriendship[l.id] ?? 0);
    if (lesson) {
      this.scene.requestSave();
      Sound.wake();
      this.emitDialogue(l.id, lesson);
      return;
    }
    const lit = REQUESTS.filter(
      (r) => r.author === l.id && this.scene.completedRequests.has(r.id),
    ).length;
    const greeting = greetingFor(l.id, this.scene.day, lit, store.npcFriendship[l.id] ?? 0);
    const script = l.visit?.lines ?? lines;
    const text = first && !l.visit ? greeting : (script[l.lineIdx % script.length] ?? greeting);
    if (first && l.visit) {
      burst(this.scene, l.spr.x, l.spr.y - 15, {
        colors: [0xff_f3_b5, 0xff_b2_2b, 0xff_fe_e1],
        count: 7,
        speed: 32,
        up: true,
      });
    }
    if (first) {
      this.scene.requestSave();
    }
    l.lineIdx += 1;
    Sound.click();
    this.emitDialogue(l.id, text);
  }

  private emitDialogue(id: NpcId, text: string): void {
    const def = NPCS[id];
    this.scene.events.emit("dialogue", {
      hearts: hearts(store.npcFriendship[id] ?? 0),
      name: def.name,
      role: def.role,
      text,
    });
  }

  runOvernight(): void {
    this.scene.receivedToday.clear();
    this.scene.talkedToday.clear();
    this.scene.giftedToday.clear();
    const resolve = spawnResolver(this.scene.world);
    for (const l of this.live) {
      const { home, visit } = this.post(l.id, resolve);
      if (!visit && !l.visit) {
        continue;
      }
      l.visit = visit;
      l.home = home;
      l.target = home;
      l.lineIdx = 0;
      l.spr.setPosition(home.x, home.y).setFlipX(this.scene.player.x < home.x);
      l.shadow.setPosition(home.x, home.y + 1);
    }
  }
}
