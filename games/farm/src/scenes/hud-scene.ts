import { MILL_SIZE, millMenu } from "../render/mill";
import type { Bake } from "../systems/mill";
import type Phaser from "phaser";
import { BlendModes, Scene, Scenes } from "phaser";
import { PhysicalGamepad, stickDirection4 } from "@vibedgames/gamepad";
import type { Dir4 } from "@vibedgames/gamepad";
import { attachVirtualGamepad, safeAreaInset } from "@vibedgames/gamepad/phaser";
import type { Inset } from "@vibedgames/gamepad/phaser";
import type { MultiplayerConnectionStatus } from "@vibedgames/multiplayer";
import { HOTBAR } from "../systems/inventory";
import { store } from "../systems/store";
import { itemIcon, itemName } from "../data/items";
import { saleCounter, saleDraft, saleLayout } from "../render/sale-counter";
import type { SaleDraft } from "../render/sale-counter";
import { CROPS, CROP_ORDER } from "../data/crops";
import { MAX_ENERGY, CAN_MAX } from "../config";
import { seasonName, seasonIcon } from "../data/calendar";
import type { Season } from "../data/calendar";
import { WEATHER_NAME, WEATHER_ICON } from "../systems/weather";
import type { Weather } from "../systems/weather";
import { ANIMALS, COOP_ANIMALS, BARN_ANIMALS } from "../data/animals";
import type { AnimalKind, BuildingKind } from "../data/animals";
import { SKILL_NAMES } from "../systems/skills";
import type { SkillId } from "../systems/skills";
import { ValleyMap } from "../render/valley-map";
import { bagIcon, drawSlot, drawVitals, weatherWindow, woodFrame } from "../render/farm-hud-art";
import { Sound } from "../render/audio";
import { hotbarGrid, hotbarKey, slotIconScale } from "../render/hotbar-layout";
import { skillPerk } from "../render/skill-readout";
import { isPick, isTouchDevice } from "../systems/touch";
import { modalIntent, nextFocus } from "../ui/modal-focus";
import { GameScene } from "./game-scene";
import type { DayRecap } from "./game-scene";

const FONT = "ui-monospace, monospace";
const MODAL_TITLE_H = 40;
const BIG_BTN_H = 44;
const FOCUS_RING = 0xff_e2_7a;
const FOCUS_RING_GAP = 3;
const DPAD: readonly Dir4[] = ["up", "down", "left", "right"];
const SLOT = 48;
const PAD = 4;

/** What the HUD says while this farmer is out of the co-op room: joining it,
 *  or back from a drop while the room holds the seat. Offline play is quiet. */
const CONNECTION_NOTICE: Partial<
  Record<MultiplayerConnectionStatus, { text: string; color: string }>
> = {
  connecting: { color: "#dfe9ff", text: "Connecting…" },
  reconnecting: { color: "#ffd27a", text: "Reconnecting…" },
};

type SaleKind = "shipping" | "selling";
export type ModalKind = "mill" | "shop" | "animals" | "sleep" | SaleKind;
/** A modal button as keyboard and pad focus sees it. */
interface ModalButton {
  node: Phaser.GameObjects.Container;
  ring: Phaser.GameObjects.Graphics;
  press: () => void;
}

const formatClock = (min: number): string => {
  const h = Math.floor(min / 60);
  const m = Math.floor(min % 60);
  const ampm = h % 24 < 12 ? "AM" : "PM";
  let hh = h % 12;
  if (hh === 0) {
    hh = 12;
  }
  return `${hh}:${m < 10 ? "0" : ""}${m} ${ampm}`;
};

const sleepDetail = (preview: ReturnType<GameScene["overnightPreview"]>): string => {
  if (preview.withering > 0) {
    return `\n${preview.withering} out-of-season crop${preview.withering === 1 ? "" : "s"} will wither.`;
  }
  if (preview.changingSeason) {
    return `\n${seasonName(preview.season)} begins tomorrow.`;
  }
  return "";
};

interface ToastNotice {
  message: string;
  color: string;
  node: Phaser.GameObjects.Text;
}
interface DayCard {
  container: Phaser.GameObjects.Container;
  panel: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  season: Phaser.GameObjects.Text;
  recap: Phaser.GameObjects.Text;
}

export class HudScene extends Scene {
  private g!: GameScene;
  private slotNodes: {
    bg: Phaser.GameObjects.Graphics;
    icon: Phaser.GameObjects.Image;
    qty: Phaser.GameObjects.Text;
    key: Phaser.GameObjects.Text;
    zone: Phaser.GameObjects.Zone;
  }[] = [];
  /** Hotbar slot size — shrinks from SLOT on narrow (portrait phone) screens. */
  private slot = SLOT;
  /** Slots per hotbar row — drops below HOTBAR when a single row cannot hold
   *  MIN_SLOT-wide slots (portrait phone). */
  private perRow = HOTBAR;
  private inset: Inset = { bottom: 0, left: 0, right: 0, top: 0 };
  private touchUi: Phaser.GameObjects.Container[] = [];
  private valley!: ValleyMap;
  private topPanel!: Phaser.GameObjects.Graphics;
  private dayText!: Phaser.GameObjects.Text;
  private seasonText!: Phaser.GameObjects.Text;
  private clockText!: Phaser.GameObjects.Text;
  private rightPanel!: Phaser.GameObjects.Graphics;
  private goldText!: Phaser.GameObjects.Text;
  private bars!: Phaser.GameObjects.Graphics;
  private vitals: { hp: Phaser.GameObjects.Text; energy: Phaser.GameObjects.Text } | null = null;
  private toolTip!: Phaser.GameObjects.Text;
  private actionTip: Phaser.GameObjects.Text | null = null;
  private notices: ToastNotice[] = [];
  /** The co-op connection's notice (CONNECTION_NOTICE): it heads the toast
   *  column for as long as the status lasts. */
  private netNotice!: Phaser.GameObjects.Text;
  /** The status the notice last showed. */
  private netShown: MultiplayerConnectionStatus | null = null;
  private dayCard: DayCard | null = null;
  private modal: Phaser.GameObjects.Container | null = null;
  private modalKind: ModalKind | null = null;
  private saleSelection?: SaleDraft;
  private modalButtons: ModalButton[] = [];
  private modalFocus = -1;
  /** The press that opens a modal must not also confirm it, whichever scene
   *  Phaser happens to hand that press to first. */
  private modalOpenedFrame = 0;
  private readonly pad = new PhysicalGamepad();
  private padStickDir: Dir4 | null = null;
  private dialogueBox: Phaser.GameObjects.Container | null = null;
  private tray!: Phaser.GameObjects.Graphics;
  private hotbar!: Phaser.GameObjects.Container;
  private onResize?: () => void;
  /** Last-drawn signature of the Graphics HUD (see hudSignature). */
  private hudSig = "";

  constructor() {
    super("Hud");
  }

  create(): void {
    const game = this.scene.get("Game");
    if (!(game instanceof GameScene)) {
      throw new Error("Hud requires the Game scene");
    }
    this.g = game;
    this.valley = new ValleyMap(game);
    game.events.on("controls-paused", this.valley.update, this.valley);
    this.events.once(Scenes.Events.SHUTDOWN, () => {
      game.events.off("controls-paused", this.valley.update, this.valley);
      this.valley.destroy();
    });
    this.input.keyboard?.on("keydown-V", (event: KeyboardEvent) => {
      if (!event.repeat) {
        this.valley.toggle();
      }
    });
    // scene instances are reused across stop/start — reset per-create state and
    // drop stale listeners on the (persistent) game-scene emitter to avoid dupes.
    this.slotNodes = [];
    this.modal = null;
    this.modalButtons = [];
    this.modalFocus = -1;
    this.padStickDir = null;
    this.dialogueBox = null;
    this.notices = [];
    this.netShown = null;
    this.dayCard = null;
    this.hudSig = "";
    this.slot = SLOT;
    this.perRow = HOTBAR;
    this.touchUi = [];
    for (const e of [
      "toast",
      "daybanner",
      "open-mill",
      "open-shop",
      "review-shipment",
      "open-animal-shop",
      "confirm-sleep",
      "levelup",
      "dialogue",
    ]) {
      this.g.events.off(e);
    }

    this.topPanel = this.add.graphics();
    this.dayText = this.add.text(0, 0, "", {
      color: "#fff6d5",
      fontFamily: FONT,
      fontSize: "15px",
      fontStyle: "bold",
    });
    this.seasonText = this.add.text(0, 0, "", {
      color: "#f6d795",
      fontFamily: FONT,
      fontSize: "12px",
    });
    this.clockText = this.add.text(0, 0, "", {
      color: "#fff6d5",
      fontFamily: FONT,
      fontSize: "14px",
      fontStyle: "bold",
    });

    this.rightPanel = this.add.graphics();
    this.goldText = this.add
      .text(0, 0, "", { color: "#ffe27a", fontFamily: FONT, fontSize: "16px", fontStyle: "bold" })
      .setOrigin(1, 0.5);
    this.bars = this.add.graphics();
    const vital = () =>
      this.add
        .text(0, 0, "", {
          color: "#fff6d5",
          fontFamily: FONT,
          fontSize: "11px",
          fontStyle: "bold",
          stroke: "#231a12",
          strokeThickness: 2,
        })
        .setOrigin(0.5);
    this.vitals = { energy: vital(), hp: vital() };

    this.toolTip = this.add
      .text(0, 0, "", {
        backgroundColor: "#36221ded",
        color: "#fff6d5",
        fontFamily: FONT,
        fontSize: "14px",
        fontStyle: "bold",
        padding: { x: 8, y: 3 },
        stroke: "#2a1e0e",
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1);

    this.actionTip = this.add
      .text(0, 0, "", {
        align: "center",
        backgroundColor: "#36221ded",
        color: "#ffe27a",
        fontFamily: FONT,
        fontSize: "14px",
        fontStyle: "bold",
        padding: { x: 8, y: 3 },
        stroke: "#2a1e0e",
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1);

    this.netNotice = this.add
      .text(0, 0, "", {
        fontFamily: FONT,
        fontSize: "12px",
        fontStyle: "bold",
        stroke: "#2a1e0e",
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0)
      .setDepth(100)
      .setVisible(false);

    // Touch controls live HERE (not in GameScene) so the overlay isn't
    // transformed by the game camera's zoom. The Hud's input plugin processes
    // pointers before GameScene's, so hotbar taps never reach the game. No
    // action buttons: tapping a tile IS the use action (see GameScene input).
    this.g.gamepad?.destroy();
    this.g.gamepad = attachVirtualGamepad(this, {
      render: { blendMode: BlendModes.NORMAL, depth: 90 },
      visible: "coarse",
    });
    this.events.once(Scenes.Events.SHUTDOWN, () => this.g.gamepad?.destroy());

    this.buildHotbar();
    this.buildTouchButtons();
    this.layout();
    if (this.onResize) {
      this.scale.off("resize", this.onResize);
    }
    this.onResize = () => this.layout();
    this.scale.on("resize", this.onResize);
    this.events.once(Scenes.Events.SHUTDOWN, () => {
      if (this.onResize) {
        this.scale.off("resize", this.onResize);
      }
    });

    this.g.events.on("toast", (text: string, color: string) => this.toast(text, color));
    this.g.events.on(
      "daybanner",
      (day: number, season: Season, weather: Weather, recap?: DayRecap) =>
        this.dayBanner(day, season, weather, recap),
    );
    this.g.events.on("review-shipment", () => this.openSale("shipping"));
    this.g.events.on("open-mill", () => this.openMill());
    this.g.events.on("open-shop", () => this.openShop());
    this.g.events.on("open-animal-shop", (b: BuildingKind) => this.openAnimalShop(b));
    this.g.events.on("confirm-sleep", () => this.openSleep());
    this.g.events.on("levelup", (skill: SkillId, level: number) =>
      this.toast(
        `${SKILL_NAMES[skill]} reached Level ${level}!\n${skillPerk(store.skills, skill)}`,
        "#ffe27a",
      ),
    );
    this.g.events.on(
      "dialogue",
      (d: { name: string; role: string; text: string; hearts: number }) => this.showDialogue(d),
    );

    this.input.keyboard?.on("keydown-ESC", () => this.closeModal());
    this.input.keyboard?.on("keydown", (ev: KeyboardEvent) => this.onModalKey(ev));
    this.pad.update();
  }

  private buildHotbar(): void {
    this.hotbar = this.add.container(0, 0);
    this.tray = this.add.graphics();
    this.hotbar.add(this.tray);
    for (let i = 0; i < HOTBAR; i += 1) {
      const bg = this.add.graphics();
      const icon = this.add.image(0, 0, "obj-wood").setVisible(false);
      const qty = this.add
        .text(0, 0, "", {
          color: "#fff",
          fontFamily: FONT,
          fontSize: "12px",
          fontStyle: "bold",
          stroke: "#000",
          strokeThickness: 3,
        })
        .setOrigin(1, 1);
      const key = this.add
        .text(0, 0, hotbarKey(i), {
          color: "#57311d",
          fontFamily: FONT,
          fontSize: "11px",
          fontStyle: "bold",
        })
        .setOrigin(0, 0)
        .setAlpha(1);
      const zone = this.makeSlotZone(i, SLOT);
      this.slotNodes.push({ bg, icon, key, qty, zone });
      this.hotbar.add([bg, icon, qty, key, zone]);
    }
  }

  private makeSlotZone(i: number, size: number): Phaser.GameObjects.Zone {
    const zone = this.add.zone(0, 0, size + PAD, size + PAD).setInteractive({
      useHandCursor: true,
    });
    // Commit on release, not on press: the hotbar band is exactly where a thumb
    // starts a movement drag, and the floating stick claims that touch on the
    // way down — so a drag has to stay a move and not also swap tools.
    zone.on("pointerup", (p: Phaser.Input.Pointer) => {
      if (!this.g.controlsPaused && !this.g.uiOpen && isPick(p)) {
        store.inv.select(i);
      }
    });
    return zone;
  }

  /** Always-visible tap target (inventory) for touch devices, where the I key
   *  binding is unreachable. */
  private buildTouchButtons(): void {
    if (!isTouchDevice()) {
      return;
    }
    const c = this.add.container(0, 0).setDepth(60);
    const g = this.add.graphics();
    bagIcon(g);
    const z = this.add.zone(0, 0, 44, 44).setInteractive({ useHandCursor: true });
    z.on("pointerdown", () => {
      if (this.g.controlsPaused || this.g.uiOpen) {
        return;
      }
      Sound.click();
      this.g.toggleInventory();
    });
    c.add([g, z]);
    this.touchUi.push(c);
  }

  /** Center of hotbar slot `i`. Slots wrap into rows on narrow screens, first
   *  row on top so number keys read left to right, top to bottom. */
  private slotPos(i: number, W: number, H: number) {
    const pitch = this.slot + PAD;
    const total = this.perRow * pitch - PAD;
    const rows = Math.ceil(HOTBAR / this.perRow);
    return {
      x:
        this.inset.left +
        (W - this.inset.left - this.inset.right - total) / 2 +
        this.slot / 2 +
        (i % this.perRow) * pitch,
      y:
        H -
        this.slot / 2 -
        14 -
        this.inset.bottom -
        (rows - 1 - Math.floor(i / this.perRow)) * pitch,
    };
  }

  /** Top edge of the whole hotbar block — what everything above it clears. */
  private hotbarTop(H: number): number {
    const rows = Math.ceil(HOTBAR / this.perRow);
    return H - 14 - this.inset.bottom - rows * (this.slot + PAD) + PAD;
  }

  private layout(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    this.inset = safeAreaInset();
    const { top: it, right: ir, left: il } = this.inset;
    const { slot, perRow } = hotbarGrid(W - 24 - il - ir, SLOT, PAD);
    if (slot !== this.slot || perRow !== this.perRow) {
      this.slot = slot;
      this.perRow = perRow;
      // force a graphics rebuild at the new slot size
      this.hudSig = "";
      for (const [i, n] of this.slotNodes.entries()) {
        n.zone.destroy();
        n.zone = this.makeSlotZone(i, slot);
        this.hotbar.add(n.zone);
      }
    }
    for (let i = 0; i < HOTBAR; i += 1) {
      const n = this.slotNodes[i];
      if (!n) {
        continue;
      }
      const { x, y } = this.slotPos(i, W, H);
      n.icon.setPosition(x, y);
      n.qty.setPosition(x + slot / 2 - 4, y + slot / 2 - 3);
      n.key.setPosition(x - slot / 2 + 5, y - slot / 2 + 4);
      n.zone.setPosition(x, y);
    }
    const { x, y, right, width, showWindow } = this.panelGeometry(W);
    const textX = x + (showWindow ? 61 : 12);
    this.dayText.setPosition(textX, y + 9);
    this.clockText.setPosition(textX, y + 27);
    this.seasonText.setPosition(textX, y + 46);
    this.goldText.setPosition(right + width - 12, y + 17);
    this.vitals?.hp.setPosition(right + width / 2 + 10, y + 36);
    this.vitals?.energy.setPosition(right + width / 2 + 10, y + 54);
    const center = il + (W - il - ir) / 2;
    // On short screens the camera can stop against a map edge with the
    // farmer immediately above the tray. Keep that space clear for movement.
    const short = H - it - this.inset.bottom < 420 && W - il - ir >= 500;
    const tipX = short ? W - ir - 12 : center;
    const anchor = short ? 1 : 0.5;
    const wrap = short ? (W - il - ir) / 2 - 48 : W - 48 - il - ir;
    this.toolTip.setOrigin(anchor, 1).setPosition(tipX, this.hotbarTop(H) - 14);
    this.actionTip
      ?.setOrigin(anchor, 1)
      .setPosition(tipX, this.hotbarTop(H) - 43)
      .setWordWrapWidth(Math.max(80, wrap));
    this.layoutNotices();
    this.layoutDayBanner();
    for (const [i, c] of this.touchUi.entries()) {
      c.setPosition(34 + il, 105 + it + i * 56);
    }
    this.layoutModal(W, H);
    if (this.dialogueBox) {
      this.dialogueBox.setPosition(W / 2, this.dialogueY(H, this.dialogueBox.height));
    }
  }

  private layoutModal(W: number, H: number): void {
    if (this.modal && this.modalKind === "mill") {
      this.sizeMill(this.modal);
    } else if (this.modal && this.modalKind === "shop") {
      const focus = this.modalFocus;
      this.dismissModal();
      this.openShop();
      this.focusModalButton(focus);
    } else if (this.modal && (this.modalKind === "selling" || this.modalKind === "shipping")) {
      this.openSale(this.modalKind, this.saleSelection);
    } else if (this.modal) {
      this.modal.setPosition(W / 2, H / 2);
    }
  }

  /** Dialogue sits just above the hotbar, whatever height the hotbar grew to. */
  private dialogueY(H: number, height: number): number {
    return this.hotbarTop(H) - 14 - height / 2;
  }

  override update(): void {
    this.valley.update();
    if (this.dialogueBox && this.g.transitioning) {
      this.tweens.killTweensOf(this.dialogueBox);
      this.dialogueBox.destroy();
      this.dialogueBox = null;
    }
    this.pollModalPad();
    const W = this.scale.width;
    const H = this.scale.height;
    // Graphics rebuilds are gated on a change signature; the texts below stay
    // per-frame (setText early-outs on an unchanged string).
    const sig = this.hudSignature(W, H);
    if (sig !== this.hudSig) {
      this.hudSig = sig;
      this.redrawGraphics(W, H);
    }

    this.dayText.setText(`Day ${this.g.day}`);
    const s = this.g.season();
    this.seasonText.setText(`${seasonName(s)} · ${WEATHER_NAME[this.g.weather]}`);
    this.clockText.setText(formatClock(this.g.timeMin));
    this.goldText.setText(`${store.gold}g`);
    this.vitals?.hp.setText(`HP ${Math.ceil(store.hp)}/${store.maxHp()}`);
    this.vitals?.energy.setText(`Energy ${Math.floor(store.energy)}/${MAX_ENERGY}`);

    // tooltip
    const item = store.inv.selectedItem();
    let tip = item ? itemName(item) : "";
    if (item && item.kind === "tool" && item.tool === "can") {
      tip += `  💧${this.g.canCharge}/${CAN_MAX}`;
    }
    this.toolTip
      .setText(tip)
      .setVisible(Boolean(tip) && !this.g.uiOpen && !this.g.fishing.active && !this.dialogueBox);
    const hint = this.g.uiOpen || this.dialogueBox ? null : this.g.actionHint();
    this.actionTip?.setText(hint ?? "").setVisible(hint !== null);
    this.showConnection(this.g.connectionStatus());
  }

  /** Head the toast column with the connection's notice while it lasts. */
  private showConnection(status: MultiplayerConnectionStatus | null): void {
    if (status === this.netShown) {
      return;
    }
    this.netShown = status;
    const notice = status === null ? undefined : CONNECTION_NOTICE[status];
    if (notice) {
      this.netNotice.setText(notice.text).setColor(notice.color);
    }
    this.netNotice.setVisible(notice !== undefined);
    this.layoutNotices();
  }

  /** Everything the Graphics-drawn HUD (hotbar, panels, bars) depends on. */
  private hudSignature(W: number, H: number): string {
    const parts: (string | number)[] = [
      W,
      H,
      store.inv.selected,
      Math.floor(this.g.timeMin / 60),
      this.g.weather,
      store.gold,
      store.hp,
      store.maxHp(),
      store.energy,
      this.g.canCharge,
    ];
    for (let i = 0; i < HOTBAR; i += 1) {
      const slot = store.inv.slots[i];
      if (slot) {
        const ic = itemIcon(slot.item);
        parts.push(ic.key, ic.frame ?? -1, slot.qty);
      } else {
        parts.push("·");
      }
    }
    return parts.join("|");
  }

  private panelGeometry(W: number) {
    const { left, right, top } = this.inset;
    const width = Math.min(189, Math.floor((W - left - right - 28) / 2));
    return {
      right: W - right - 10 - width,
      showWindow: width >= 181,
      width,
      x: left + 10,
      y: top + 8,
    };
  }

  private redrawGraphics(W: number, H: number): void {
    const { slot } = this;
    const start = this.slotPos(0, W, H);
    const top = this.hotbarTop(H);
    this.tray.clear();
    woodFrame(
      this.tray,
      Math.floor(start.x - slot / 2) - 8,
      top - 8,
      this.perRow * (slot + PAD) - PAD + 16,
      H - this.inset.bottom - top + 2,
    );
    for (let i = 0; i < HOTBAR; i += 1) {
      const n = this.slotNodes[i];
      if (!n) {
        continue;
      }
      const { x, y } = this.slotPos(i, W, H);
      const sel = i === store.inv.selected;
      n.bg.clear();
      drawSlot(n.bg, x, y, slot, sel);
      n.key.setVisible(slot >= 34 && hotbarKey(i) !== "");
      const invSlot = store.inv.slots[i];
      if (invSlot) {
        const ic = itemIcon(invSlot.item);
        n.icon
          .setVisible(true)
          .setTexture(ic.key, ic.frame)
          .setScale(slotIconScale(n.icon, slot < 38 ? 24 : 32));
        n.qty.setText(invSlot.qty > 1 ? `${invSlot.qty}` : "");
      } else {
        n.icon.setVisible(false);
        n.qty.setText("");
      }
    }

    const { x, y, right, width, showWindow } = this.panelGeometry(W);
    this.topPanel.clear();
    woodFrame(this.topPanel, x, y, width, 71);
    if (showWindow) {
      weatherWindow(this.topPanel, x + 10, y + 12, this.g.weather, Math.floor(this.g.timeMin / 60));
    }
    this.rightPanel.clear();
    woodFrame(this.rightPanel, right, y, width, 71);
    this.bars.clear();
    drawVitals(this.bars, right, y, width, store.hp / store.maxHp(), store.energy / MAX_ENERGY);
  }

  // ---------------------------------------------------------------- toasts / banner / dialogue

  /** At most three owned notices; repeated warnings refresh their own slot. */
  private toast(text: string, color = "#fff6d5"): void {
    let notice = this.notices.find((entry) => entry.message === text && entry.color === color);
    if (!notice) {
      if (this.notices.length === 3) {
        const oldest = this.notices.shift();
        if (oldest) {
          this.removeNotice(oldest);
        }
      }
      const node = this.add
        .text(0, 0, text, {
          align: "center",
          color,
          fontFamily: FONT,
          fontSize: "14px",
          fontStyle: "bold",
          stroke: "#2a1e0e",
          strokeThickness: 4,
        })
        .setOrigin(0.5, 0)
        .setDepth(100);
      notice = { color, message: text, node };
      this.notices.push(notice);
    }
    const current = notice;
    this.tweens.killTweensOf(current.node);
    current.node.setAlpha(1);
    this.layoutNotices();
    this.tweens.add({
      alpha: 0,
      delay: 1200,
      duration: 700,
      onComplete: () => {
        this.notices = this.notices.filter((entry) => entry !== current);
        current.node.destroy();
        this.layoutNotices();
      },
      targets: current.node,
    });
  }

  private removeNotice(notice: ToastNotice): void {
    this.tweens.killTweensOf(notice.node);
    notice.node.destroy();
  }

  private layoutNotices(): void {
    const W = this.scale.width;
    const width = W - this.inset.left - this.inset.right;
    const height = this.scale.height - this.inset.top - this.inset.bottom;
    const compact = height < 510;
    // Use the actual opening between the two status panels. At 568×320 the
    // old full-width column began right on the farmer's face.
    const panel = this.panelGeometry(W);
    const gap = panel.right - panel.x - panel.width - 16;
    const above = gap >= (compact ? 134 : 274);
    const beside = compact && !above && width >= 440;
    // Very narrow landscape: sit below the vitals and to the right of
    // the map/requests buttons, leaving the touch pause target clear.
    let wrap = above ? gap : width - 40;
    let center = this.inset.left + width / 2;
    let y = this.inset.top + (above ? 10 : 136);
    if (beside) {
      wrap = width - 310;
      center = W - this.inset.right - 56 - wrap / 2;
      y = this.inset.top + 83;
    }
    const bottom = this.inset.top + (above && compact ? 81 : height / 2 - 46);
    if (this.netNotice.visible) {
      this.netNotice.setWordWrapWidth(wrap).setPosition(center, y);
      y += this.netNotice.height + 4;
    }
    // Give the most recent message priority when several would cover the
    // farmer. Older notices keep their own expiry timers.
    const order = compact ? this.notices.toReversed() : this.notices;
    for (const [i, { node }] of order.entries()) {
      node.setFontSize(compact ? 12 : 14).setWordWrapWidth(Math.max(80, wrap));
      node.setVisible(i === 0 || y + node.height <= bottom).setPosition(center, y);
      y += node.height + 4;
    }
  }

  private clearDayBanner(): void {
    if (!this.dayCard) {
      return;
    }
    this.tweens.killTweensOf(this.dayCard.container);
    this.dayCard.container.destroy();
    this.dayCard = null;
  }

  private layoutDayBanner(): void {
    const card = this.dayCard;
    if (!card) {
      return;
    }
    const W = this.scale.width;
    const w = Math.min(420, W - 32 - this.inset.left - this.inset.right);
    const h = card.recap.visible ? 152 : 110;
    card.container.setPosition(W / 2, this.scale.height / 2);
    card.panel.clear();
    card.panel.fillStyle(0x00_00_00, 0.2);
    card.panel.fillRoundedRect(-w / 2 + 4, -h / 2 + 5, w, h, 12);
    card.panel.fillStyle(0xf3_e2_bf, 0.96);
    card.panel.fillRoundedRect(-w / 2, -h / 2, w, h, 12);
    card.panel.lineStyle(3, 0x9a_6a_35, 1);
    card.panel.strokeRoundedRect(-w / 2, -h / 2, w, h, 12);
    card.label.setPosition(0, -h / 2 + 31).setFontSize(W < 400 ? 36 : 42);
    card.season
      .setPosition(0, -h / 2 + 66)
      .setFontSize(W < 400 ? 15 : 18)
      .setWordWrapWidth(w - 28);
    card.recap.setPosition(0, -h / 2 + 94).setWordWrapWidth(w - 28);
  }

  private dayBanner(day: number, season: Season, weather: Weather, recap?: DayRecap): void {
    this.clearDayBanner();
    const container = this.add.container(0, 0).setDepth(120);
    const panel = this.add.graphics();
    const label = this.add
      .text(0, 0, `Day ${day}`, {
        color: "#7a4a18",
        fontFamily: FONT,
        fontSize: "42px",
        fontStyle: "900",
      })
      .setOrigin(0.5);
    const seasonText = this.add
      .text(
        0,
        0,
        `${seasonIcon(season)} ${seasonName(season)}  ·  ${WEATHER_ICON[weather]} ${WEATHER_NAME[weather]}`,
        { align: "center", color: "#7a4a18", fontFamily: FONT, fontSize: "18px" },
      )
      .setOrigin(0.5);
    const recapText = this.add
      .text(
        0,
        0,
        recap
          ? `SHIPPING THIS VISIT
${recap.shipments} ${recap.shipments === 1 ? "delivery" : "deliveries"} · +${recap.shippedGold}g`
          : "",
        { align: "center", color: "#5a471f", fontFamily: FONT, fontSize: "12px" },
      )
      .setOrigin(0.5, 0)
      .setLineSpacing(3)
      .setVisible(recap !== undefined);
    container.add([panel, label, seasonText, recapText]);
    this.dayCard = { container, label, panel, recap: recapText, season: seasonText };
    this.layoutDayBanner();
    container.setScale(0.7).setAlpha(0);
    this.tweens.add({
      alpha: 1,
      duration: 400,
      ease: "Back.easeOut",
      scale: 1,
      targets: container,
    });
    this.tweens.add({
      alpha: 0,
      delay: 1700,
      duration: 500,
      onComplete: () => {
        if (this.dayCard?.container === container) {
          this.dayCard = null;
        }
        container.destroy();
      },
      targets: container,
    });
  }

  private showDialogue(d: { name: string; role: string; text: string; hearts: number }): void {
    this.dialogueBox?.destroy();
    const W = this.scale.width;
    const H = this.scale.height;
    const w = Math.min(460, W - 24);
    const text = this.add
      .text(-w / 2 + 16, 0, d.text, {
        color: "#3a2a14",
        fontFamily: FONT,
        fontSize: "15px",
        wordWrap: { width: w - 32 },
      })
      .setOrigin(0, 0);
    const h = Math.max(90, text.height + 50);
    text.setY(38 - h / 2);
    const c = this.add
      .container(W / 2, this.dialogueY(H, h))
      .setSize(w, h)
      .setDepth(130);
    const g = this.add.graphics();
    g.fillStyle(0x00_00_00, 0.3);
    g.fillRoundedRect(-w / 2 + 4, -h / 2 + 5, w, h, 12);
    g.fillStyle(0xf3_e2_bf, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 12);
    g.lineStyle(3, 0x9a_6a_35, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 12);
    const name = this.add
      .text(-w / 2 + 16, -h / 2 + 12, `${d.name}`, {
        color: "#7a4a18",
        fontFamily: FONT,
        fontSize: "16px",
        fontStyle: "bold",
      })
      .setOrigin(0, 0);
    const role = this.add
      .text(-w / 2 + 16 + d.name.length * 11 + 8, -h / 2 + 15, d.role, {
        color: "#a07b4c",
        fontFamily: FONT,
        fontSize: "12px",
      })
      .setOrigin(0, 0);
    const heartStr = "♥".repeat(d.hearts) + "♡".repeat(Math.max(0, 10 - d.hearts));
    const hearts = this.add
      .text(w / 2 - 16, -h / 2 + 14, heartStr, {
        color: "#ff5d7a",
        fontFamily: FONT,
        fontSize: "11px",
      })
      .setOrigin(1, 0);
    c.add([g, name, role, hearts, text]);
    this.dialogueBox = c;
    c.setAlpha(0);
    this.tweens.add({ alpha: 1, duration: 150, targets: c });
    this.tweens.add({
      alpha: 0,
      delay: 3600,
      duration: 400,
      onComplete: () => {
        if (this.dialogueBox === c) {
          this.dialogueBox = null;
        }
        c.destroy();
      },
      targets: c,
    });
  }

  // ---------------------------------------------------------------- modals

  /** Whether a modal owns the Escape key right now (wrapper pause defers). */
  get modalOpen(): boolean {
    return this.modal !== null || this.valley.open;
  }

  get openModal(): ModalKind | null {
    return this.modal ? this.modalKind : null;
  }

  private closeModal(): void {
    if (!this.modal) {
      return;
    }
    this.dismissModal();
    this.g.closeUi();
  }

  private dismissModal(): void {
    this.saleSelection = undefined;
    this.modal?.destroy();
    this.modal = null;
    this.modalButtons = [];
    this.modalFocus = -1;
  }

  private get modalArmed(): boolean {
    return (
      this.modal !== null && !this.g.controlsPaused && this.game.loop.frame > this.modalOpenedFrame
    );
  }

  private onModalKey(ev: KeyboardEvent): void {
    if (ev.repeat || !this.modalArmed) {
      return;
    }
    const intent = modalIntent(ev.code);
    if (intent?.kind === "confirm") {
      this.pressFocused();
    } else if (intent) {
      this.moveModalFocus(intent.dir);
    }
  }

  /** Physical pad: A confirms and B backs out, as E and ESC do; the d-pad or a
   *  flick of the left stick moves the focus. */
  private pollModalPad(): void {
    this.pad.update();
    const stickDir = stickDirection4(this.pad.getStick());
    const flicked = stickDir === this.padStickDir ? null : stickDir;
    this.padStickDir = stickDir;
    if (!this.modalArmed) {
      this.valley.pollPad(this.pad, DPAD.find((d) => this.pad.justPressed(d)) ?? flicked);
      return;
    }
    if (this.pad.justPressed("b")) {
      this.closeModal();
      return;
    }
    if (this.pad.justPressed("a")) {
      this.pressFocused();
      return;
    }
    const dir = DPAD.find((d) => this.pad.justPressed(d)) ?? flicked;
    if (dir) {
      this.moveModalFocus(dir);
    }
  }

  private pressFocused(): void {
    this.modalButtons[this.modalFocus]?.press();
  }

  private moveModalFocus(dir: Dir4): void {
    const points = this.modalButtons.map((b) => {
      const m = b.node.getWorldTransformMatrix();
      return { x: m.tx, y: m.ty };
    });
    this.focusModalButton(nextFocus(points, this.modalFocus, dir));
  }

  private focusModalButton(index: number): void {
    this.modalFocus = index;
    for (const [i, b] of this.modalButtons.entries()) {
      b.ring.setVisible(i === index);
    }
  }

  /** The shared body of every modal button: pointer target, focus ring, and a
   *  place in the modal's focus order (the first one made starts focused). */
  private wireModalButton(
    node: Phaser.GameObjects.Container,
    size: { w: number; h: number; radius: number },
    onClick: () => void,
  ): Phaser.GameObjects.Zone {
    const { w, h, radius } = size;
    const gap = FOCUS_RING_GAP;
    const ring = this.add.graphics();
    ring.lineStyle(3, FOCUS_RING, 1);
    ring.strokeRoundedRect(-w / 2 - gap, -h / 2 - gap, w + gap * 2, h + gap * 2, radius + gap);
    const press = (): void => {
      Sound.click();
      onClick();
    };
    const zone = this.add.zone(0, 0, w, h).setInteractive({ useHandCursor: true });
    const index = this.modalButtons.push({ node, press, ring }) - 1;
    zone.on("pointerdown", press);
    zone.on("pointerover", () => this.focusModalButton(index));
    ring.setVisible(index === 0);
    if (index === 0) {
      this.modalFocus = 0;
    }
    node.add([ring, zone]);
    return zone;
  }

  private modalShell(
    kind: ModalKind,
    w: number,
    h: number,
    title: string,
  ): Phaser.GameObjects.Container {
    const c = this.add.container(this.scale.width / 2, this.scale.height / 2).setDepth(200);
    const dim = this.add
      .rectangle(0, 0, this.scale.width * 3, this.scale.height * 3, 0x00_00_00, 0.45)
      .setInteractive();
    // universal escape: tapping the dim backdrop closes the modal (vital on
    // phones, where ESC doesn't exist)
    dim.on("pointerdown", () => this.closeModal());
    const panel = this.add.graphics();
    panel.fillStyle(0x00_00_00, 0.25);
    panel.fillRoundedRect(-w / 2 + 4, -h / 2 + 6, w, h, 16);
    panel.fillStyle(0xf3_e2_bf, 1);
    panel.fillRoundedRect(-w / 2, -h / 2, w, h, 16);
    panel.lineStyle(4, 0x9a_6a_35, 1);
    panel.strokeRoundedRect(-w / 2, -h / 2, w, h, 16);
    panel.fillStyle(0x9a_6a_35, 1);
    panel.fillRoundedRect(-w / 2, -h / 2, w, MODAL_TITLE_H, { bl: 0, br: 0, tl: 16, tr: 16 });
    const titleT = this.add
      .text(0, -h / 2 + MODAL_TITLE_H / 2, title, {
        color: "#fff6d5",
        fontFamily: FONT,
        fontSize: "20px",
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    const close = this.add
      .text(w / 2 - 22, -h / 2 + MODAL_TITLE_H / 2, "✕", {
        color: "#fff6d5",
        fontFamily: FONT,
        fontSize: "20px",
      })
      .setOrigin(0.5);
    const closeTarget = this.add
      .zone(w / 2 - 22, -h / 2 + MODAL_TITLE_H / 2, 44, 44)
      .setInteractive({ useHandCursor: true });
    closeTarget.on("pointerdown", () => this.closeModal());
    c.add([dim, panel, this.add.zone(0, 0, w, h).setInteractive(), titleT, close, closeTarget]);
    this.modal = c;
    this.modalKind = kind;
    this.modalButtons = [];
    this.modalFocus = -1;
    this.modalOpenedFrame = this.game.loop.frame;
    return c;
  }

  private sizeMill(panel: Phaser.GameObjects.Container): void {
    const { left, right, top, bottom } = this.inset;
    const width = this.scale.width - left - right;
    const height = this.scale.height - top - bottom;
    panel
      .setScale(Math.min(1, (width - 24) / MILL_SIZE.w, (height - 24) / MILL_SIZE.h))
      .setPosition(left + width / 2, top + height / 2);
  }
  private openMill(recipe?: Bake): void {
    this.dismissModal();
    const panel = this.modalShell("mill", MILL_SIZE.w, MILL_SIZE.h, "Mill bakery");
    this.sizeMill(panel);
    millMenu(
      this,
      this.g,
      panel,
      {
        button: (x, y, label, color, action) => this.bigBtn(x, y, label, color, action),
        close: () => this.closeModal(),
        show: (choice) => this.openMill(choice),
      },
      recipe,
    );
  }

  private openShop(): void {
    // Clamp to the viewport; landscape phones (too short for one column of
    // 11 crops) reflow into two columns instead of overflowing the screen.
    const { left, right, top, bottom } = this.inset;
    const W = this.scale.width - left - right;
    const H = this.scale.height - top - bottom;
    const pauseGap = isTouchDevice() ? 46 : 0;
    const available = W - 24 - pauseGap;
    const cols = H < 510 && available >= 472 ? 2 : 1;
    const perCol = Math.ceil(CROP_ORDER.length / cols);
    const colW = Math.min(
      380,
      Math.max(224, Math.floor((available - 24 - (cols - 1) * 16) / cols)),
    );
    const rowH = Math.min(44, Math.max(31, Math.floor((H - 134) / perCol)));
    const w = cols * colW + 24 + (cols - 1) * 16;
    const h = 110 + perCol * rowH;
    const c = this.modalShell("shop", w, h, "General Store");
    const scale = Math.min(1, available / w, (H - 24) / h);
    c.setScale(scale).setPosition(
      left + Math.min(W / 2, W - pauseGap - 12 - (w * scale) / 2),
      top + H / 2,
    );
    const season = this.g.season();
    const guide =
      season === "winter"
        ? "Winter crops · Carrot and kale"
        : "Days watered · Sale per crop  /  Buy";
    const help = this.add
      .text(0, -h / 2 + 50, guide, {
        color: "#704523",
        fontFamily: FONT,
        fontSize: w < 300 ? "10px" : "12px",
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    c.add(help);
    const startY = -h / 2 + 60 + rowH / 2;
    const columnX = (col: number): number => {
      if (cols === 1) {
        return 0;
      }
      return col === 0 ? -(colW / 2 + 8) : colW / 2 + 8;
    };
    // List seeds that can be planted today first, without changing the
    // canonical crop order used by the journal and inventory.
    const plantingOrder = CROP_ORDER.toSorted(
      (a, b) =>
        Number(CROPS[b].seasons.includes(season)) - Number(CROPS[a].seasons.includes(season)),
    );
    for (const [i, id] of plantingOrder.entries()) {
      const def = CROPS[id];
      const inSeason = def.seasons.includes(season);
      const cx = columnX(Math.floor(i / perCol));
      const ry = startY + (i % perCol) * rowH;
      const row = this.add.container(cx, ry);
      const icon = this.add
        .image(-colW / 2 + 15, 0, `crop-${id}-icon`)
        .setScale(2)
        .setAlpha(inSeason ? 1 : 0.4);
      const name = this.add
        .text(-colW / 2 + 33, -6, def.name, {
          color: inSeason ? "#3a2a14" : "#755e47",
          fontFamily: FONT,
          fontSize: colW < 260 ? "13px" : "15px",
        })
        .setOrigin(0, 0.5);
      const seasons = def.seasons.map(seasonName);
      const chars = colW < 248 && seasons.length === 3 ? 2 : 3;
      const seasonList = colW < 330 ? seasons.map((v) => v.slice(0, chars)) : seasons;
      const label = inSeason && colW < 274 ? "Now" : seasonList.join("/");
      const separator = colW < 248 ? " " : " · ";
      const details = `${label} ${def.growthDays}d${separator}${def.sellPrice}g`;
      const seasonTag = this.add
        .text(-colW / 2 + 33, 9, details, {
          color: inSeason ? "#275c2c" : "#735028",
          fontFamily: FONT,
          fontSize: colW < 274 ? "10px" : "11px",
        })
        .setOrigin(0, 0.5);
      const buy1 = this.shopBtn(colW / 2 - 69, `${def.seedPrice}g`, () => {
        if (this.g.buySeed(id, 1)) {
          this.flash(name);
        }
      });
      const buy5 = this.shopBtn(colW / 2 - 20, "x5", () => {
        if (this.g.buySeed(id, 5)) {
          this.flash(name);
        }
      });
      row.add([icon, name, seasonTag, buy1, buy5]);
      c.add(row);
    }
    const sellRow = this.add.container(0, h / 2 - 26);
    const sellBtn = this.shopBtn(
      0,
      store.inv.saleQuote().total ? "Review goods for sale" : "No goods to sell",
      () => this.openSale("selling"),
    );
    sellRow.add(sellBtn);
    c.add(sellRow);
  }

  private openSale(kind: SaleKind, previous?: SaleDraft): void {
    const quote = store.inv.saleQuote();
    if (!quote.total) {
      if (kind === "shipping" || this.modalKind !== "shop") {
        this.dismissModal();
        this.g.closeUi();
        this.toast("Nothing to sell. Tools and seeds stay with you.", "#ffd27a");
      }
      return;
    }
    this.dismissModal();
    const selected = saleDraft(quote.lines, previous);
    this.saleSelection = selected;
    const bin = kind === "shipping";
    const { left, right, top, bottom } = this.inset;
    // The touch pause button lives outside Phaser, at the right edge just
    // under the clock. Reserve its row in portrait or its column in landscape.
    const height = this.scale.height - top - bottom - 24;
    const narrow = isTouchDevice() && this.scale.width - left - right < 564;
    const topGap = narrow && height >= 420 ? 124 : 0;
    const sideGap = narrow && !topGap ? 46 : 0;
    const width = this.scale.width - left - right - sideGap - 24;
    const layout = saleLayout(width, height - topGap, selected.lines.length, selected.start);
    const { w, h, pages, page } = layout;
    const panel = this.modalShell(kind, w, h, bin ? "Shipping bin" : "Sell goods");
    const scale = Math.min(1, width / w, (height - topGap) / h);
    panel.setPosition(
      left + 12 + width / 2,
      top + 12 + Math.max(height / 2, topGap + (h * scale) / 2),
    );
    panel.setScale(scale);
    const total = this.add
      .text(0, h / 2 - 80, "", {
        align: "center",
        color: "#5f371c",
        fontFamily: FONT,
        fontSize: w < 355 ? "12px" : "14px",
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    const btnY = h / 2 - 32;
    const offset = Math.min(80, w / 4);
    // First focus is safe even when the interact key is pressed twice.
    const keep = this.bigBtn(-offset, btnY, "Cancel", 0x6f_4b_34, () => {
      if (bin) {
        this.closeModal();
      } else {
        this.dismissModal();
        this.openShop();
      }
    });
    const sell = this.bigBtn(offset, btnY, bin ? "Ship" : "Sell", 0x3b_75_37, () => {
      if (!selected.lines.some((line) => line.qty > 0)) {
        return;
      }
      if (this.g.hasPendingClaims()) {
        total.setText("Farm syncing…\nTry again shortly");
        return;
      }
      if (quote.contents !== store.inv.saleQuote().contents) {
        this.openSale(kind, selected);
        return;
      }
      this.closeModal();
      if (bin) {
        this.g.shipProduce(selected.lines);
      } else {
        this.toast(`Sold goods for ${this.g.sellGoods(selected.lines)}g!`, "#ffe27a");
      }
    });
    panel.add([total, keep, sell]);
    saleCounter({
      draft: selected,
      jump: (start) => {
        const focus = this.modalFocus;
        this.openSale(kind, { ...selected, start });
        this.focusModalButton(focus);
      },
      layout,
      panel,
      stock: quote.lines,
      update: (gold, count) => {
        const position = pages > 1 ? `Page ${page + 1}/${pages}\n` : "";
        const amount = count === 1 ? "1 item" : `${count} items`;
        total.setText(position + (gold ? `${amount} · +${gold}g` : "Choose quantities"));
        sell.setAlpha(gold ? 1 : 0.45);
      },
      wire: (node, size, press) => this.wireModalButton(node, size, press),
    });
  }

  private openAnimalShop(building: BuildingKind): void {
    const list: AnimalKind[] = building === "coop" ? COOP_ANIMALS : BARN_ANIMALS;
    const w = Math.min(380, this.scale.width - 24);
    const h = Math.min(110 + list.length * 56, this.scale.height - 24);
    const c = this.modalShell("animals", w, h, building === "coop" ? "🐔  Coop" : "🐄  Barn");
    for (const [i, kind] of list.entries()) {
      const def = ANIMALS[kind];
      const ry = -h / 2 + 60 + i * 56;
      const row = this.add.container(0, ry);
      const spr = this.add.sprite(-w / 2 + 34, 0, def.texture, 0).setScale(1.4);
      const name = this.add
        .text(-w / 2 + 64, -8, def.name, {
          color: "#3a2a14",
          fontFamily: FONT,
          fontSize: "16px",
          fontStyle: "bold",
        })
        .setOrigin(0, 0);
      const desc = this.add
        .text(-w / 2 + 64, 10, `gives ${def.product} daily`, {
          color: "#7a5a1a",
          fontFamily: FONT,
          fontSize: "11px",
        })
        .setOrigin(0, 0);
      const price = this.add
        .text(w / 2 - 90, 0, `${def.price}g`, {
          color: "#7a5a1a",
          fontFamily: FONT,
          fontSize: "14px",
        })
        .setOrigin(1, 0.5);
      const buy = this.shopBtn(w / 2 - 48, "Buy", () => this.g.animals.buy(kind));
      row.add([spr, name, desc, price, buy]);
      c.add(row);
    }
    const tip = this.add
      .text(0, h / 2 - 22, "Pet animals daily to raise friendship ♥", {
        color: "#7a5a1a",
        fontFamily: FONT,
        fontSize: "11px",
      })
      .setOrigin(0.5);
    c.add(tip);
  }

  private shopBtn(x: number, label: string, onClick: () => void): Phaser.GameObjects.Container {
    const c = this.add.container(x, 0);
    const tw = label.length * 7.9 + 16;
    const g = this.add.graphics();
    g.fillStyle(0x3b_75_37, 1);
    g.fillRoundedRect(-tw / 2, -12, tw, 24, 8);
    g.lineStyle(2, 0xff_ff_ff, 0.4);
    g.strokeRoundedRect(-tw / 2, -12, tw, 24, 8);
    const t = this.add
      .text(0, 0, label, {
        color: "#fff",
        fontFamily: FONT,
        fontSize: label.length > 5 ? "12px" : "13px",
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    c.add([g, t]);
    const z = this.wireModalButton(c, { h: 24, radius: 8, w: tw }, onClick);
    z.on("pointerover", () => c.setScale(1.06));
    z.on("pointerout", () => c.setScale(1));
    return c;
  }

  private flash(t: Phaser.GameObjects.Text): void {
    this.tweens.add({ duration: 90, scale: 1.12, targets: t, yoyo: true });
  }

  private openSleep(): void {
    const width = Math.min(390, this.scale.width - 24);
    const preview = this.g.overnightPreview();
    const detail = sleepDetail(preview);
    const body = this.add
      .text(0, 0, `Sleep until morning.\nWatered crops grow, animals produce.${detail}`, {
        align: "center",
        color: "#3a2a14",
        fontFamily: FONT,
        fontSize: "14px",
        lineSpacing: 5,
        wordWrap: { width: width - 40 },
      })
      .setOrigin(0.5);
    // The wrapped body sizes the panel: on a narrow viewport the withering
    // preview runs to several lines, which fixed geometry hides behind the buttons.
    const inset = 18;
    const bodyTop = MODAL_TITLE_H + inset;
    const h = bodyTop + body.height + inset + BIG_BTN_H + inset;
    const btnY = h / 2 - inset - BIG_BTN_H / 2;
    const c = this.modalShell("sleep", width, h, "Rest for the night?");
    body.setY(-h / 2 + bodyTop + body.height / 2);
    const offset = Math.min(80, width / 4);
    const yes = this.bigBtn(-offset, btnY, "Sleep", 0x3a_86_c8, () => {
      this.dismissModal();
      this.g.doSleep();
    });
    const no = this.bigBtn(offset, btnY, "Not yet", 0xb0_5a_3a, () => this.closeModal());
    c.add([body, yes, no]);
  }

  private bigBtn(
    x: number,
    y: number,
    label: string,
    color: number,
    onClick: () => void,
  ): Phaser.GameObjects.Container {
    const c = this.add.container(x, y);
    const w = 130;
    const h = BIG_BTN_H;
    const g = this.add.graphics();
    g.fillStyle(color, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 10);
    g.lineStyle(2, 0xff_ff_ff, 0.4);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 10);
    const t = this.add
      .text(0, 0, label, { color: "#fff", fontFamily: FONT, fontSize: "16px", fontStyle: "bold" })
      .setOrigin(0.5);
    c.add([g, t]);
    this.wireModalButton(c, { h, radius: 10, w }, onClick);
    return c;
  }
}
