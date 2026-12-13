import type Phaser from "phaser";
import { Cameras, Math as PhaserMath, Scene, Scenes, TintModes } from "phaser";
import { PhysicalGamepad } from "@vibedgames/gamepad";
import type { PhaserGamepad } from "@vibedgames/gamepad/phaser";
import {
  TILE,
  zoomForWidth,
  WALK_SPEED,
  RUN_SPEED,
  CHAR_ORIGIN_Y,
  ENERGY_PER_SWING,
  FAINT_GOLD_LOSS_FRAC,
  SWORD_BASE_DAMAGE,
  PLAYER_INVULN_MS,
  DEPTH,
  FARMER_HURT_MS,
  SKELETON_CONTACT_MS,
  SKELETON_HURT_MS,
} from "../config";
import { store } from "../systems/store";
import { GameScene } from "./game-scene";
import type { MineRecap } from "./game-scene";
import { makeGameKeys, NUM_KEY_NAMES } from "../systems/keys";
import type { MineKeys } from "../systems/keys";
import { stickMove } from "../systems/stick";
import type { StickMove } from "../systems/stick";
import { isTap } from "../systems/touch";
import type { OreId } from "../data/items";
import { burst, floatText, shake } from "../render/fx";
import { Sound } from "../render/audio";
import { drawTarget } from "../render/target-cue";
import { slide } from "../systems/footing";
import { buildMineWorld } from "../render/mine-world";

const MW = 32;
const MH = 24;

const mineIdx = (tx: number, ty: number): number => ty * MW + tx;

const oreKindFor = (roll: number): "stone" | OreId => {
  if (roll > 0.92) {
    return "crystal";
  }
  if (roll > 0.75) {
    return "copper";
  }
  return roll > 0.55 ? "coal" : "stone";
};

const SKELETON_SIGHT = 110;

const ORE_NAME = { coal: "Coal", copper: "Copper", crystal: "Crystal" } satisfies Record<
  OreId,
  string
>;

declare global {
  interface Window {
    /** DEV-only hook for headless verification. */
    __mine?: MineScene;
  }
}

// generate() lays out plain seeds; buildTiles() turns them into full Nodes
// (sprite included), so a Node's sprite is never observably missing.
interface NodeSeed {
  tx: number;
  ty: number;
  hp: number;
  kind: "stone" | OreId;
}
type Node = NodeSeed & { spr: Phaser.GameObjects.Sprite };
interface Enemy {
  spr: Phaser.GameObjects.Sprite;
  hp: number;
  maxHp: number;
  invuln: number;
  hurt: number;
  contactUntil: number;
  dead: boolean;
  // knockback velocity
  kx: number;
  ky: number;
}

const skeletonAnim = (e: Enemy, now: number, moving: boolean): string => {
  if (e.hurt > 0) {
    return "e-skel-hurt";
  }
  if (now < e.contactUntil) {
    return "e-skel-contact";
  }
  return moving ? "e-skel-walk" : "e-skel-idle";
};

export class MineScene extends Scene {
  depth = 1;
  private walls = new Uint8Array(MW * MH);
  /** Public for the trailer director (mirrors GameScene.player). */
  player!: Phaser.GameObjects.Sprite;
  private shadow!: Phaser.GameObjects.Sprite;
  private facing = { x: 0, y: 1 };
  private acting = false;
  controlsPaused = false;
  private readonly motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  private hurtUntil = 0;
  /** Trailer-mode scripted movement — read like a stick when real input is silent. */
  trailerMove: { x: number; y: number; run: boolean } | null = null;
  /** Trailer-mode camera zoom override (null = the normal viewport-derived play
   *  zoom). Survives descend()'s restart so a staged floor keeps its framing. */
  trailerZoom: number | null = null;
  /** Trailer-mode input lockout. Owned by the scene rather than set from
   *  outside because descend() restarts it, and Phaser's InputPlugin.start()
   *  re-enables input — a stray click would then swing the sword on camera. */
  trailerNoInput = false;
  private invulnUntil = 0;
  private knock = { x: 0, y: 0 };

  private nodes: Node[] = [];
  private enemies: Enemy[] = [];
  private ladderDown = { tx: 0, ty: 0 };
  private ladderUp = { tx: 0, ty: 0 };
  private keys!: MineKeys;
  private transitioning = false;
  private stepTimer = 0;
  private cue!: Phaser.GameObjects.Graphics;
  private cueKey = "";
  private readonly terrain = { isSolidTile: (x: number, y: number) => !this.isOpenTile(x, y) };
  private onResizeHandler?: (gs: Phaser.Structs.Size) => void;
  /** Attached by MineHud — the pad must render there, above the vignette. */
  gamepad?: PhaserGamepad;
  /** Physical controller — polled here (this scene owns the frame while active). */
  private readonly pad = new PhysicalGamepad();
  private farm: GameScene | null = null;
  private visit = { deepest: 1, defeated: 0, gathered: 0, startingGold: 0 };

  constructor() {
    super("Mine");
  }

  create(data: { depth?: number }): void {
    this.depth = data?.depth ?? 1;
    if (this.depth === 1) {
      this.visit = { deepest: 1, defeated: 0, gathered: 0, startingGold: store.gold };
    }
    this.visit.deepest = Math.max(this.visit.deepest, this.depth);
    const farm = this.scene.get("Game");
    this.farm = farm instanceof GameScene ? farm : null;
    // reset reused-instance state (scene.restart keeps the instance)
    this.nodes = [];
    this.enemies = [];
    this.transitioning = false;
    this.invulnUntil = 0;
    this.knock = { x: 0, y: 0 };
    this.acting = false;
    this.controlsPaused = false;
    this.hurtUntil = 0;
    this.facing = { x: 0, y: 1 };
    this.trailerMove = null;
    this.cameras.main.setBackgroundColor("#0a0c12");
    this.buildTiles(this.generate());
    this.cue = this.add.graphics().setDepth(DEPTH.particles - 1);
    this.cueKey = "";

    this.shadow = this.add
      .sprite(0, 0, "char-shadow-tex")
      .setOrigin(0.5, 0.5)
      .setScale(1.1, 1)
      .setAlpha(0.4)
      .setDepth(DEPTH.entityBase);
    this.player = this.add
      .sprite(this.ladderUp.tx * TILE + 8, (this.ladderUp.ty + 1) * TILE + 8, "p-idle")
      .setOrigin(0.5, CHAR_ORIGIN_Y)
      .play("p-idle");

    const cam = this.cameras.main;
    cam.setBounds(0, 0, MW * TILE, MH * TILE);
    cam.setZoom(this.baseZoom());
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.setRoundPixels(true);
    cam.fadeIn(400, 0, 0, 0);
    if (this.onResizeHandler) {
      this.scale.off("resize", this.onResizeHandler);
    }
    this.onResizeHandler = () => cam.setZoom(this.baseZoom());
    this.scale.on("resize", this.onResizeHandler);
    this.events.once(Scenes.Events.SHUTDOWN, () => {
      if (this.onResizeHandler) {
        this.scale.off("resize", this.onResizeHandler);
      }
    });
    this.bindCameraMotion();

    this.setupInput();
    if (this.trailerNoInput) {
      this.input.enabled = false;
      const kbd = this.input.keyboard;
      if (kbd) {
        kbd.enabled = false;
      }
    }
    // Prime the pad so an A still held from entering the mine doesn't read as
    // a fresh press (and swing) on this scene's first frame.
    this.pad.update();
    this.events.once(Scenes.Events.SHUTDOWN, Sound.startMusic("mine"));
    if (!this.scene.isActive("MineHud")) {
      this.scene.launch("MineHud");
    }

    floatText(this, this.player.x, this.player.y - 24, `Mine — Floor ${this.depth}`, "#cdd6e0");
    if (import.meta.env.DEV) {
      window.__mine = this;
    }
    this.game.events.emit("farm-enter-mine", this);
  }

  /** The farm owns the co-op session; the mine is a local detour from it. */
  isOnline(): boolean {
    return this.farm?.isOnline() ?? false;
  }

  /** Live co-op keeps the loop (and the room's heartbeat) running through a
   *  pause, so the whole floor — enemies included — holds still instead. */
  setControlsPaused(paused: boolean): void {
    this.controlsPaused = paused;
    for (const key of Object.values(this.keys)) {
      key.reset();
    }
    this.gamepad?.pad.reset();
    this.pad.update();
    if (!this.acting && !this.transitioning) {
      this.setMovementAnimation("p-idle");
    }
  }

  /** The zoom every camera move returns to. Read (never re-derived from the
   *  viewport) by the hit-punch, so a staged trailer zoom isn't stomped on the
   *  first landed swing. */
  private baseZoom(): number {
    return this.trailerZoom ?? zoomForWidth(this.scale.width);
  }

  private bindCameraMotion(): void {
    const { motion } = this;
    const cam = this.cameras.main;
    const changed = (): void => {
      if (!motion.matches) {
        return;
      }
      cam.zoomEffect.reset();
      cam.shakeEffect.reset();
      cam.setZoom(this.baseZoom());
    };
    motion.addEventListener("change", changed);
    this.events.once(Scenes.Events.SHUTDOWN, () => motion.removeEventListener("change", changed));
  }

  // ---------------------------------------------------------------- generation

  private isWall(tx: number, ty: number): boolean {
    if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) {
      return true;
    }
    return this.walls[mineIdx(tx, ty)] === 1;
  }

  private generate(): NodeSeed[] {
    this.carveWalls();
    this.placeLadders();
    const seeds = this.seedOre();
    this.seedEnemies(seeds);
    return seeds;
  }

  private carveWalls(): void {
    const rng = PhaserMath.RND;
    this.walls.fill(0);
    for (let tx = 0; tx < MW; tx += 1) {
      for (let ty = 0; ty < MH; ty += 1) {
        if (tx === 0 || ty === 0 || tx === MW - 1 || ty === MH - 1) {
          this.walls[mineIdx(tx, ty)] = 1;
        }
      }
    }
    // interior wall blobs (sparse, keep it open & connected)
    const blobs = 7 + this.depth;
    for (let b = 0; b < blobs; b += 1) {
      const cx = rng.between(3, MW - 4);
      const cy = rng.between(3, MH - 4);
      const r = rng.between(1, 2);
      for (let dx = -r; dx <= r; dx += 1) {
        for (let dy = -r; dy <= r; dy += 1) {
          if (Math.abs(dx) + Math.abs(dy) <= r && rng.frac() < 0.7) {
            const tx = cx + dx;
            const ty = cy + dy;
            if (tx > 1 && ty > 1 && tx < MW - 2 && ty < MH - 2) {
              this.walls[mineIdx(tx, ty)] = 1;
            }
          }
        }
      }
    }
  }

  private placeLadders(): void {
    const rng = PhaserMath.RND;
    this.ladderUp = { tx: Math.trunc(MW / 2), ty: 2 };
    this.clearAround(this.ladderUp.tx, this.ladderUp.ty);
    // The walkable inner rim is continuous on every floor. Link the
    // descent to its south edge, even if wall clusters surround the site.
    const tx = rng.between(3, MW - 4);
    const ty = rng.between(MH - 8, MH - 3);
    this.ladderDown = { tx, ty };
    this.clearAround(tx, ty);
    for (let y = ty; y < MH - 1; y += 1) {
      this.walls[mineIdx(tx, y)] = 0;
    }
  }

  // ore nodes — deeper floors yield richer ore
  private seedOre(): NodeSeed[] {
    const rng = PhaserMath.RND;
    const seeds: NodeSeed[] = [];
    const nodeCount = 10 + this.depth * 2;
    for (let n = 0; n < nodeCount; n += 1) {
      const tx = rng.between(2, MW - 3);
      const ty = rng.between(2, MH - 3);
      if (this.isWall(tx, ty) || seeds.some((s) => s.tx === tx && s.ty === ty)) {
        continue;
      }
      if (
        Math.abs(tx - this.ladderUp.tx) + Math.abs(ty - this.ladderUp.ty) < 3 ||
        (tx === this.ladderDown.tx && ty >= this.ladderDown.ty) ||
        Math.abs(tx - this.ladderDown.tx) + Math.abs(ty - this.ladderDown.ty) < 2
      ) {
        continue;
      }
      const kind = oreKindFor(rng.frac() + this.depth * 0.03);
      seeds.push({ hp: kind === "stone" ? 3 : 4, kind, tx, ty });
    }
    return seeds;
  }

  // enemies — more & tougher deeper
  private seedEnemies(nodes: NodeSeed[]): void {
    const rng = PhaserMath.RND;
    const enemyCount = 2 + Math.floor(this.depth * 1.3);
    for (let e = 0; e < enemyCount; e += 1) {
      const tx = rng.between(2, MW - 3);
      const ty = rng.between(4, MH - 3);
      if (this.isWall(tx, ty) || nodes.some((node) => node.tx === tx && node.ty === ty)) {
        continue;
      }
      // The player arrives one tile below the ladder. Keep the landing
      // outside aggro range until the player takes a step.
      if (Math.hypot(tx - this.ladderUp.tx, ty - this.ladderUp.ty - 1) * TILE < SKELETON_SIGHT) {
        continue;
      }
      this.spawnSkeleton(tx, ty, 4 + this.depth * 2);
    }
  }

  private spawnSkeleton(tx: number, ty: number, maxHp: number): void {
    const spr = this.add
      .sprite(tx * TILE + 8, ty * TILE + 8, "e-skel-idle")
      .setOrigin(0.5, CHAR_ORIGIN_Y)
      .play("e-skel-idle");
    spr.setDepth(DEPTH.entityBase + spr.y);
    this.enemies.push({
      contactUntil: 0,
      dead: false,
      hp: maxHp,
      hurt: 0,
      invuln: 0,
      kx: 0,
      ky: 0,
      maxHp,
      spr,
    });
  }

  // ---- trailer staging hooks (dead in normal play; see src/trailer/) ----

  /** Replace the generated enemies with a scripted pack (real spawn path). */
  trailerStageEnemies(spawns: { tx: number; ty: number; hp: number }[]): void {
    for (const e of this.enemies) {
      e.spr.destroy();
    }
    this.enemies = [];
    for (const s of spawns) {
      this.spawnSkeleton(s.tx, s.ty, s.hp);
    }
  }

  /** Nearest living enemy position, for trailer choreography. */
  trailerNearestEnemy(): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bd = Infinity;
    for (const e of this.enemies) {
      if (e.dead) {
        continue;
      }
      const d = Math.hypot(e.spr.x - this.player.x, e.spr.y - this.player.y);
      if (d < bd) {
        bd = d;
        best = { x: e.spr.x, y: e.spr.y };
      }
    }
    return best;
  }

  /** Replace whatever sits on a tile with one ore/stone node (real node path),
   *  so a scripted pickaxe beat can put its subject where the camera is.
   *  Floor tiles only: wall art is built from the initial grid, so
   *  clearing the collision bit here would leave the block drawn with a crystal
   *  on top of it and the wall quietly walkable. Returns false if refused. */
  trailerStageNode(tx: number, ty: number, kind: "stone" | OreId, hp: number): boolean {
    if (this.isWall(tx, ty)) {
      return false;
    }
    const existing = this.nodeAt(tx, ty);
    if (existing) {
      existing.spr.destroy();
      this.nodes = this.nodes.filter((n) => n !== existing);
    }
    this.addNode({ hp, kind, tx, ty });
    return true;
  }

  /** The floor's descent ladder, for scripted choreography. */
  trailerLadderDown() {
    return { tx: this.ladderDown.tx, ty: this.ladderDown.ty };
  }

  /** True when a tile is inside the floor and blocked by neither wall nor node. */
  isOpenTile(tx: number, ty: number): boolean {
    return !this.isWall(tx, ty) && this.nodeAt(tx, ty) === undefined;
  }

  private clearAround(tx: number, ty: number): void {
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        const x = tx + dx;
        const y = ty + dy;
        if (x > 0 && y > 0 && x < MW - 1 && y < MH - 1) {
          this.walls[mineIdx(x, y)] = 0;
        }
      }
    }
  }

  private nodeAt(tx: number, ty: number): Node | undefined {
    return this.nodes.find((n) => n.tx === tx && n.ty === ty && n.hp > 0);
  }

  // ---------------------------------------------------------------- render

  private buildTiles(seeds: NodeSeed[]): void {
    buildMineWorld(this, this.walls, MW, MH, this.depth);
    // ladders
    this.add
      .image(this.ladderUp.tx * TILE + 8, this.ladderUp.ty * TILE + 8, "obj-ladder")
      .setDepth(DEPTH.soil)
      .setTint(0x88_e4_ff)
      .setTintMode(TintModes.FILL);
    this.add
      .image(this.ladderDown.tx * TILE + 8, this.ladderDown.ty * TILE + 8, "obj-ladder")
      .setDepth(DEPTH.soil);
    this.add
      .text(this.ladderUp.tx * TILE + 8, this.ladderUp.ty * TILE - 6, "EXIT", {
        color: "#9fd8ff",
        fontFamily: "ui-monospace, monospace",
        fontSize: "7px",
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.crop);
    this.add
      .text(this.ladderDown.tx * TILE + 8, this.ladderDown.ty * TILE - 6, "DOWN", {
        color: "#ffe27a",
        fontFamily: "ui-monospace, monospace",
        fontSize: "7px",
      })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.crop);
    for (const seed of seeds) {
      this.addNode(seed);
    }
    for (const e of this.enemies) {
      e.spr.setDepth(DEPTH.entityBase + e.spr.y);
    }
  }

  private addNode(seed: NodeSeed): void {
    const key = seed.kind === "stone" ? "obj-rock" : `obj-ore-${seed.kind}`;
    const spr = this.add.sprite(seed.tx * TILE + 8, (seed.ty + 1) * TILE, key).setOrigin(0.5, 1);
    spr.setDepth(DEPTH.entityBase + (seed.ty + 1) * TILE);
    this.nodes.push({ ...seed, spr });
  }

  // ---------------------------------------------------------------- input

  private setupInput(): void {
    const kb = this.input.keyboard;
    if (!kb) {
      return;
    }
    // scene instances + Key objects persist across restart (descend restarts
    // this scene every floor) — clear stale listeners or they double-fire
    this.input.removeAllListeners();
    kb.removeAllListeners();
    kb.on("keydown", () => Sound.resume());
    this.keys = makeGameKeys(kb);
    for (const k of Object.values(this.keys)) {
      k.removeAllListeners();
    }
    for (const [i, name] of NUM_KEY_NAMES.entries()) {
      this.keys[name].on("down", () => store.inv.select(i));
    }
    this.keys.SPACE.on("down", () => this.tryAction());
    this.keys.E.on("down", () => this.tryAction());
    const actAt = (p: Phaser.Input.Pointer) => {
      if (this.acting || this.controlsPaused || this.transitioning || this.hudHit(p)) {
        return;
      }
      const point = this.cameras.main.getWorldPoint(p.x, p.y);
      const f = this.feetTile();
      const dx = Math.floor(point.x / TILE) - f.tx;
      const dy = Math.floor(point.y / TILE) - f.ty;
      if (dx !== 0 || dy !== 0) {
        this.faceDelta(dx, dy);
      }
      this.tryAction();
    };
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (p.button === 0 && !p.wasTouch) {
        actAt(p);
      }
    });
    // A finger may be dragging the virtual stick. Commit taps on release.
    this.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      if (p.wasTouch && isTap(p)) {
        actAt(p);
      }
    });
    this.input.on(
      "wheel",
      (_p: Phaser.Input.Pointer, _o: Phaser.GameObjects.GameObject[], _dx: number, dy: number) => {
        if (!this.controlsPaused && !this.transitioning) {
          store.inv.cycle(Math.sign(dy));
        }
      },
    );
  }

  private hudHit(p: Phaser.Input.Pointer): boolean {
    return (
      this.scene.isActive("MineHud") && this.scene.get("MineHud").input.hitTestPointer(p).length > 0
    );
  }

  // ---------------------------------------------------------------- update

  override update(_t: number, dms: number): void {
    const dt = Math.min(dms, 50) / 1000;
    this.farm?.retryPendingSave(dt);
    if (this.controlsPaused) {
      return;
    }
    // A mirrors E/Space, including the ladders. LB/RB cycle the hotbar.
    this.pad.update();
    if (this.pad.justPressed("a")) {
      this.tryAction();
    }
    if (this.pad.justPressed("lb")) {
      store.inv.cycle(-1);
    }
    if (this.pad.justPressed("rb")) {
      store.inv.cycle(1);
    }
    if (!this.transitioning) {
      this.handleMovement(dt);
      this.updateEnemies(dt);
      this.updateCue();
    }
    this.player.setDepth(DEPTH.entityBase + this.player.y);
    this.shadow.setPosition(this.player.x, this.player.y + 1).setVisible(this.player.visible);
  }

  private faceDelta(dx: number, dy: number): void {
    if (Math.abs(dx) > Math.abs(dy) * 0.2) {
      this.player.setFlipX(dx < 0);
    }
    this.facing =
      Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) };
  }

  /** Keyboard first; then the sticks (virtual touch, then physical pad) and
   *  finally trailer choreography fill in while real input is silent. */
  private moveIntent(): StickMove {
    const k = this.keys;
    let dx = 0;
    let dy = 0;
    if (k.A.isDown || k.LEFT.isDown) {
      dx -= 1;
    }
    if (k.D.isDown || k.RIGHT.isDown) {
      dx += 1;
    }
    if (k.W.isDown || k.UP.isDown) {
      dy -= 1;
    }
    if (k.S.isDown || k.DOWN.isDown) {
      dy += 1;
    }
    if (dx !== 0 || dy !== 0) {
      return { dx, dy, run: false };
    }
    const move =
      (this.gamepad ? stickMove(this.gamepad.getStick()) : null) ?? stickMove(this.pad.getStick());
    if (move) {
      return move;
    }
    if (this.trailerMove) {
      return { dx: this.trailerMove.x, dy: this.trailerMove.y, run: this.trailerMove.run };
    }
    return { dx: 0, dy: 0, run: false };
  }

  private handleMovement(dt: number): void {
    // apply knockback decay
    if (Math.abs(this.knock.x) > 1 || Math.abs(this.knock.y) > 1) {
      this.moveBy(this.knock.x * dt, this.knock.y * dt);
      this.knock.x *= 0.86;
      this.knock.y *= 0.86;
    }
    if (this.acting) {
      return;
    }
    const k = this.keys;
    const { dx, dy, run: stickRun } = this.moveIntent();
    if (dx !== 0 || dy !== 0) {
      // the stick also sets facing, so an action lands toward the stick
      this.faceDelta(dx, dy);
      const run = (k.SHIFT.isDown || stickRun) && store.energy > 0;
      const speed = run ? RUN_SPEED : WALK_SPEED;
      const len = Math.hypot(dx, dy) || 1;
      const { x, y } = this.player;
      this.moveBy((dx / len) * speed * dt, (dy / len) * speed * dt);
      if (Math.hypot(this.player.x - x, this.player.y - y) < 0.001) {
        this.setMovementAnimation("p-idle");
        return;
      }
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        Sound.footstep();
        this.stepTimer = run ? 0.22 : 0.32;
      }
      this.setMovementAnimation(run ? "p-run" : "p-walk");
    } else {
      this.setMovementAnimation("p-idle");
    }
  }

  private setMovementAnimation(key: "p-idle" | "p-walk" | "p-run"): void {
    const next = this.time.now < this.hurtUntil ? "p-hurt" : key;
    if (this.player.anims.currentAnim?.key !== next) {
      this.player.play(next, true);
    }
  }

  private moveBy(mx: number, my: number): void {
    slide(this.terrain, this.player, mx, my);
  }

  private feetTile() {
    return { tx: Math.floor(this.player.x / TILE), ty: Math.floor((this.player.y - 1) / TILE) };
  }

  private inReach(e: Enemy): boolean {
    const hx = this.player.x + this.facing.x * 16;
    const hy = this.player.y - 6 + this.facing.y * 14;
    return !e.dead && Math.abs(e.spr.x - hx) < 18 && Math.abs(e.spr.y - hy) < 18;
  }

  private target() {
    const feet = this.feetTile();
    const tx = feet.tx + this.facing.x;
    const ty = feet.ty + this.facing.y;
    const node = this.nodeAt(tx, ty) ?? this.nodeAt(feet.tx, feet.ty);
    const item = store.inv.selectedItem();
    return {
      enemy: this.enemies.some((e) => this.inReach(e)),
      node,
      pick: item?.kind === "tool" && item.tool === "pickaxe",
      tx,
      ty,
    };
  }

  private updateCue(): void {
    const { enemy, node, pick, tx, ty } = this.target();
    const hidden = this.trailerNoInput || this.onLadder() || this.acting || this.isWall(tx, ty);
    const key = hidden ? "hidden" : [tx, ty, node?.kind, pick, enemy].join("/");
    if (key === this.cueKey) {
      return;
    }
    this.cueKey = key;
    this.cue.clear();
    if (!hidden) {
      const normal = enemy ? 0xff_86_72 : 0xee_f5_ff;
      const color = pick && node ? 0xff_da_76 : normal;
      drawTarget(this.cue, tx, ty, color, Boolean(node || enemy));
    }
  }

  actionHint(): string {
    if (this.transitioning || this.acting) {
      return "";
    }
    if (store.energy <= 0) {
      return "Out of energy · Return to the blue ladder";
    }
    const { node, pick, enemy } = this.target();
    if (enemy && !(node && pick)) {
      return "Skeleton in reach";
    }
    if (node) {
      const name = node.kind === "stone" ? "Stone" : ORE_NAME[node.kind];
      return pick
        ? `${name} · ${node.hp} ${node.hp === 1 ? "hit" : "hits"} left`
        : `${name} · Equip your pickaxe`;
    }
    return pick ? "Face a rock to mine" : "Find the gold ladder to descend";
  }

  /** Public: the trailer director drives staged swings through this exact path. */
  tryAction(): void {
    if (this.acting || this.controlsPaused || this.transitioning) {
      return;
    }
    if (this.onLadder()) {
      if (this.feetTile().ty === this.ladderUp.ty) {
        this.exitToFarm();
      } else {
        this.descend();
      }
      return;
    }
    const { node, pick, enemy } = this.target();
    if (pick && node) {
      this.mineNode(node);
    } else if (!pick || enemy) {
      this.swing();
    } else {
      floatText(this, this.player.x, this.player.y - 20, "Face a rock", "#ffe27a");
    }
  }

  private swing(): void {
    if (store.energy <= 0) {
      floatText(this, this.player.x, this.player.y - 20, "Too tired", "#c8b6ff");
      return;
    }
    this.acting = true;
    this.hurtUntil = 0;
    store.spendEnergy(ENERGY_PER_SWING);
    // brief i-frames while committing to a swing, so trading blows isn't pure punishment
    this.invulnUntil = Math.max(this.invulnUntil, this.time.now + 350);
    this.player.play("p-attack", true);
    Sound.chop("local");
    this.time.delayedCall(180, () => {
      const dmg = store.skills.swordDamage(SWORD_BASE_DAMAGE);
      let hitAny = false;
      for (const e of this.enemies) {
        if (this.inReach(e)) {
          this.hitEnemy(e, dmg);
          hitAny = true;
        }
      }
      if (hitAny) {
        shake(this, 0.006, 90);
        if (!this.motion.matches) {
          const base = this.baseZoom();
          this.cameras.main.zoomTo(base * 1.015, 60, "Linear", false);
          this.time.delayedCall(70, () => this.cameras.main.setZoom(this.baseZoom()));
        }
      }
    });
    this.player.once("animationcomplete-p-attack", () => {
      this.acting = false;
      if (!this.transitioning) {
        this.player.play("p-idle", true);
      }
    });
  }

  private hitEnemy(e: Enemy, dmg: number): void {
    e.hp -= dmg;
    e.hurt = SKELETON_HURT_MS / 1000;
    e.spr.setTint(0xff_ff_ff).setTintMode(TintModes.FILL);
    Sound.mine();
    const kb = 140;
    e.kx = this.facing.x * kb + (this.facing.x === 0 ? 0 : 0);
    e.ky = this.facing.y * kb;
    if (this.facing.x === 0 && this.facing.y === 0) {
      e.ky = -kb;
    }
    burst(this, e.spr.x, e.spr.y - 14, {
      colors: [0xff_ff_ff, 0xff_d3_4d],
      count: 6,
      matter: "spark",
      speed: 60,
    });
    floatText(this, e.spr.x, e.spr.y - 18, `${dmg}`, "#ffd0d0");
    if (e.hp <= 0) {
      this.killEnemy(e);
    } else {
      e.spr.play("e-skel-hurt", true);
    }
  }

  private killEnemy(e: Enemy): void {
    e.dead = true;
    this.visit.defeated += 1;
    e.spr.clearTint();
    e.spr.play("e-skel-death");
    Sound.thud();
    this.awardCombatLoot(e.spr.x, e.spr.y);
    this.tweens.add({
      alpha: 0,
      delay: 500,
      duration: 300,
      onComplete: () => e.spr.destroy(),
      targets: e.spr,
    });
  }

  private awardCombatLoot(x: number, y: number): void {
    const xp = 14 + this.depth * 2;
    this.awardCombat(xp);
    const coins = 5 + PhaserMath.Between(0, this.depth * 4);
    store.gold += coins;
    floatText(this, x, y - 22, `+${coins}g`, "#ffe27a");
    if (Math.random() < 0.5) {
      store.inv.add({ kind: "resource", res: "stone" }, 1);
    }
    if (Math.random() < 0.25) {
      store.inv.add({ kind: "resource", res: "coal" }, 1);
    }
    if (Math.random() < 0.08 + this.depth * 0.01) {
      store.inv.add({ kind: "resource", res: "crystal" }, 1);
    }
    this.requestSave();
  }

  private awardCombat(xp: number): void {
    const lv = store.skills.addXP("combat", xp);
    if (lv !== null) {
      floatText(this, this.player.x, this.player.y - 26, `Combat Lv.${lv}!`, "#ffe27a");
      Sound.wake();
    }
  }

  private mineNode(node: Node): void {
    if (store.energy <= 0) {
      floatText(this, this.player.x, this.player.y - 20, "Too tired", "#c8b6ff");
      return;
    }
    this.acting = true;
    this.hurtUntil = 0;
    store.spendEnergy(
      store.lessons.has("hazel", 4) ? Math.max(0, ENERGY_PER_SWING - 1) : ENERGY_PER_SWING,
    );
    this.player.play("p-mine", true);
    Sound.mine();
    this.time.delayedCall(440, () => {
      node.hp -= 1;
      burst(this, node.spr.x, node.spr.y - 8, {
        colors: [0xbf_ca_d6, 0x8a_98_a8, 0xff_ff_ff],
        count: 7,
        matter: "spark",
        speed: 55,
      });
      shake(this, 0.004, 90);
      const lv = store.skills.addXP("mining", 3 + store.lessons.bonus("mining"));
      if (lv !== null) {
        floatText(this, this.player.x, this.player.y - 26, `Mining Lv.${lv}!`, "#ffe27a");
      }
      if (node.hp <= 0) {
        Sound.thud();
        this.dropNode(node);
        node.spr.destroy();
      } else {
        this.tweens.add({ duration: 60, scaleX: 1.12, scaleY: 0.9, targets: node.spr, yoyo: true });
      }
    });
    this.player.once("animationcomplete-p-mine", () => {
      this.acting = false;
      if (!this.transitioning) {
        this.player.play("p-idle", true);
      }
    });
  }

  private dropNode(node: Node): void {
    const bonus =
      Math.random() < store.skills.oreBonusChance() + (store.lessons.has("hazel") ? 0.12 : 0)
        ? 1
        : 0;
    if (node.kind === "stone") {
      const accepted = 1 + bonus - store.inv.add({ kind: "resource", res: "stone" }, 1 + bonus);
      this.visit.gathered += accepted;
      floatText(
        this,
        node.spr.x,
        node.spr.y - 12,
        accepted ? `+${accepted} Stone` : "Bag full",
        "#cdd6e0",
      );
    } else {
      const accepted = 1 + bonus - store.inv.add({ kind: "resource", res: node.kind }, 1 + bonus);
      this.visit.gathered += accepted;
      const name = ORE_NAME[node.kind];
      const lv = store.skills.addXP("mining", 4 + store.lessons.bonus("mining"));
      if (lv !== null) {
        floatText(this, this.player.x, this.player.y - 26, `Mining Lv.${lv}!`, "#ffe27a");
      }
      floatText(
        this,
        node.spr.x,
        node.spr.y - 12,
        accepted ? `+${accepted} ${name}` : "Bag full",
        node.kind === "crystal" ? "#9fe0ff" : "#ffce8a",
      );
    }
    this.awardCombat(0);
    this.requestSave();
  }

  // ---------------------------------------------------------------- enemies

  private updateEnemies(dt: number): void {
    const { now } = this.time;
    for (const e of this.enemies) {
      if (e.dead) {
        continue;
      }
      let moving = false;
      if (e.hurt > 0) {
        e.hurt -= dt;
        if (e.hurt <= 0) {
          e.spr.clearTint();
        }
      }
      // knockback
      if (Math.abs(e.kx) > 2 || Math.abs(e.ky) > 2) {
        moving = true;
        this.moveEnemy(e, e.kx * dt, e.ky * dt);
        e.kx *= 0.85;
        e.ky *= 0.85;
      } else {
        const dx = this.player.x - e.spr.x;
        const dy = this.player.y - e.spr.y;
        const dist = Math.hypot(dx, dy);
        if (dist < SKELETON_SIGHT && dist > 12) {
          moving = true;
          const sp = (28 + this.depth * 2) * dt;
          this.moveEnemy(e, (dx / dist) * sp, (dy / dist) * sp);
          e.spr.setFlipX(dx < 0);
        }
        // contact damage
        if (dist < 13 && now > this.invulnUntil) {
          this.damagePlayer(8 + this.depth, dx, dy);
          e.contactUntil = now + SKELETON_CONTACT_MS;
        }
      }
      const anim = skeletonAnim(e, now, moving);
      if (e.spr.anims.currentAnim?.key !== anim) {
        e.spr.play(anim, true);
      }
      e.spr.setDepth(DEPTH.entityBase + e.spr.y);
    }
  }

  private moveEnemy(e: Enemy, mx: number, my: number): void {
    const solid = (x: number, y: number) => {
      const tx = Math.floor(x / TILE);
      const ty = Math.floor(y / TILE);
      return this.isWall(tx, ty) || this.nodeAt(tx, ty) !== undefined;
    };
    if (!solid(e.spr.x + mx, e.spr.y)) {
      e.spr.x += mx;
    }
    if (!solid(e.spr.x, e.spr.y + my)) {
      e.spr.y += my;
    }
  }

  private damagePlayer(dmg: number, fromDx: number, fromDy: number): void {
    store.damage(dmg);
    this.invulnUntil = this.time.now + PLAYER_INVULN_MS;
    Sound.thud("local");
    shake(this, 0.008, 160);
    floatText(this, this.player.x, this.player.y - 22, `-${dmg}`, "#ff6b6b");
    const d = Math.hypot(fromDx, fromDy) || 1;
    this.knock = { x: (-fromDx / d) * 180, y: (-fromDy / d) * 180 };
    // flash
    this.player.setTint(0xff_44_44).setTintMode(TintModes.FILL);
    this.tweens.add({
      alpha: 0.4,
      duration: 80,
      onComplete: () => this.player.setAlpha(1),
      repeat: 3,
      targets: this.player,
      yoyo: true,
    });
    this.time.delayedCall(260, () => this.player.clearTint());
    this.requestSave();
    if (store.hp <= 0) {
      this.faint();
    } else if (!this.acting && !this.transitioning) {
      this.hurtUntil = this.time.now + FARMER_HURT_MS;
      this.player.play("p-hurt", true);
    }
  }

  // ---------------------------------------------------------------- ladders / exit

  /** Feet on either ladder tile. Drives MineHud's contextual climb prompt, so
   *  the key hint appears only where it can actually be used. */
  onLadder(): boolean {
    const f = this.feetTile();
    return (
      (f.tx === this.ladderUp.tx && f.ty === this.ladderUp.ty) ||
      (f.tx === this.ladderDown.tx && f.ty === this.ladderDown.ty)
    );
  }

  /** Public: the trailer director drives the staged descent through this path. */
  descend(): void {
    if (this.transitioning) {
      return;
    }
    this.transitioning = true;
    this.persist();
    this.cameras.main.fade(350, 0, 0, 0, true);
    this.cameras.main.once(Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.restart({ depth: this.depth + 1 });
    });
  }

  private exitToFarm(): void {
    if (this.transitioning) {
      return;
    }
    this.transitioning = true;
    this.persist();
    this.scene.stop("MineHud");
    this.cameras.main.fade(450, 0, 0, 0, true);
    this.cameras.main.once(Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start("Game", { fromMine: true, mineRecap: this.recap(false) });
    });
  }

  private faint(): void {
    if (this.transitioning) {
      return;
    }
    this.transitioning = true;
    this.hurtUntil = 0;
    const lost = Math.floor(store.gold * FAINT_GOLD_LOSS_FRAC);
    store.gold = Math.max(0, store.gold - lost);
    store.hp = Math.max(1, Math.floor(store.maxHp() * 0.5));
    store.energy = Math.floor(store.energy * 0.5);
    this.player.play("p-death", true);
    floatText(this, this.player.x, this.player.y - 26, `Fainted! Lost ${lost}g`, "#ff8a8a");
    this.persist();
    this.scene.stop("MineHud");
    this.cameras.main.fadeOut(900, 0, 0, 0);
    this.cameras.main.once(Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start("Game", { fainted: true, fromMine: true, mineRecap: this.recap(true) });
    });
  }

  /** Transitions write at once; everything else rides the farm's debounced flush. */
  private persist(): void {
    this.farm?.save();
  }

  private requestSave(): void {
    this.farm?.requestSave();
  }

  get savePending(): boolean {
    return this.farm?.savePending ?? false;
  }

  private recap(fainted: boolean): MineRecap {
    return {
      deepest: this.visit.deepest,
      defeated: this.visit.defeated,
      fainted,
      gathered: this.visit.gathered,
      gold: store.gold - this.visit.startingGold,
    };
  }
}
