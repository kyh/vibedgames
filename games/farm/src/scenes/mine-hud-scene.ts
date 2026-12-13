import type Phaser from "phaser";
import { BlendModes, Scene, Scenes } from "phaser";
import { attachVirtualGamepad, safeAreaInset } from "@vibedgames/gamepad/phaser";
import type { Inset, PhaserGamepad } from "@vibedgames/gamepad/phaser";
import { store } from "../systems/store";
import { HOTBAR } from "../systems/inventory";
import { itemIcon, itemName } from "../data/items";
import { MAX_ENERGY } from "../config";
import { drawSlot, drawVitals, woodFrame } from "../render/farm-hud-art";
import { hotbarGrid, hotbarKey, slotIconScale } from "../render/hotbar-layout";
import { isPick, isTouchDevice } from "../systems/touch";
import { MineScene } from "./mine-scene";

const FONT = "ui-monospace, monospace";
// Same slot geometry as the farm hotbar (scenes/hud-scene): it is the same
// twelve inventory slots, so a tool sits under the same thumb in both places.
const SZ = 48;
const PAD = 4;

const climbHint = (): string => (isTouchDevice() ? "Tap the ladder to climb" : "Space/E to climb");

// Unzoomed overlay scene for the mine: dark vignette + HP/energy/gold/floor +
// hotbar. Separate scene so it isn't transformed by the mine camera's zoom.
// Also hosts the touch gamepad (stick) so it renders above the vignette;
// MineScene reads it via its `gamepad` field.
export class MineHudScene extends Scene {
  /** Trailer mode: keep the cave vignette, hide every UI element. Set once by
   *  the trailer director (deliberately NOT reset in create); dead otherwise. */
  trailerHideUi = false;
  private mine!: MineScene;
  private vignette!: Phaser.GameObjects.Image;
  private g!: Phaser.GameObjects.Graphics;
  private text!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private gold!: Phaser.GameObjects.Text;
  private icons: Phaser.GameObjects.Image[] = [];
  private slotLabels: { qty: Phaser.GameObjects.Text; key: Phaser.GameObjects.Text }[] = [];
  private toolTip: Phaser.GameObjects.Text | null = null;
  private vitals: { hp: Phaser.GameObjects.Text; energy: Phaser.GameObjects.Text } | null = null;
  private zones: Phaser.GameObjects.Zone[] = [];
  private zoneSlot = 0;
  private hudSig = "";
  private inset: Inset = { bottom: 0, left: 0, right: 0, top: 0 };
  private gamepad?: PhaserGamepad;
  private onResize?: () => void;

  constructor() {
    super("MineHud");
  }

  create(): void {
    const mine = this.scene.get("Mine");
    if (!(mine instanceof MineScene)) {
      throw new Error("MineHud requires the Mine scene");
    }
    this.mine = mine;
    this.icons = [];
    this.slotLabels = [];
    this.zones = [];
    this.zoneSlot = 0;
    this.hudSig = "";
    this.inset = safeAreaInset();
    this.buildVignette();
    this.g = this.add.graphics().setDepth(10);
    this.text = this.add
      .text(0, 0, "", { color: "#fff6d5", fontFamily: FONT, fontSize: "14px", fontStyle: "bold" })
      .setOrigin(1, 0)
      .setDepth(11);
    this.gold = this.add
      .text(0, 0, "", {
        color: "#ffe27a",
        fontFamily: FONT,
        fontSize: "15px",
        fontStyle: "bold",
      })
      .setDepth(11);
    this.hint = this.add
      .text(0, 0, climbHint(), {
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
      .setOrigin(0.5, 1)
      .setDepth(13);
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
      .setOrigin(0.5, 1)
      .setDepth(13);
    const label = (fontSize: string) =>
      this.add
        .text(0, 0, "", {
          color: "#fff6d5",
          fontFamily: FONT,
          fontSize,
          fontStyle: "bold",
          stroke: "#17151c",
          strokeThickness: 2,
        })
        .setDepth(13);
    this.vitals = { energy: label("11px").setOrigin(0.5), hp: label("11px").setOrigin(0.5) };
    for (let i = 0; i < HOTBAR; i += 1) {
      this.icons.push(this.add.image(0, 0, "obj-stone").setVisible(false).setDepth(12));
      this.slotLabels.push({
        key: label("11px")
          .setOrigin(0, 0)
          .setColor("#57311d")
          .setStroke("#57311d", 0)
          .setText(hotbarKey(i)),
        qty: label("12px").setOrigin(1, 1),
      });
    }
    this.gamepad = attachVirtualGamepad(this, {
      render: { blendMode: BlendModes.NORMAL, depth: 40 },
      visible: "coarse",
    });
    this.mine.gamepad = this.gamepad;
    this.events.once(Scenes.Events.SHUTDOWN, () => this.gamepad?.destroy());
    if (this.onResize) {
      this.scale.off("resize", this.onResize);
    }
    this.onResize = () => {
      this.inset = safeAreaInset();
      this.positionVignette();
    };
    this.scale.on("resize", this.onResize);
    this.events.once(Scenes.Events.SHUTDOWN, () => {
      if (this.onResize) {
        this.scale.off("resize", this.onResize);
      }
    });
  }

  private buildVignette(): void {
    const key = "mine-vignette";
    if (!this.textures.exists(key)) {
      const h = 480;
      const w = 640;
      const tex = this.textures.createCanvas(key, w, h);
      if (tex) {
        const ctx = tex.getContext();
        const grd = ctx.createRadialGradient(w / 2, h / 2, 70, w / 2, h / 2, 330);
        grd.addColorStop(0, "rgba(0,0,0,0)");
        grd.addColorStop(0.55, "rgba(0,0,0,0.25)");
        grd.addColorStop(1, "rgba(3,4,8,0.9)");
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, w, h);
        tex.refresh();
      }
    }
    this.vignette = this.add.image(0, 0, key).setDepth(5);
    this.positionVignette();
  }

  private positionVignette(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    this.vignette.setPosition(W / 2, H / 2).setDisplaySize(W + 120, H + 120);
  }

  /** Tap-to-select hotbar zones; rebuilt when the slot size changes. */
  private ensureZones(slot: number): void {
    if (this.zoneSlot === slot) {
      return;
    }
    this.zoneSlot = slot;
    for (const z of this.zones) {
      z.destroy();
    }
    this.zones = [];
    for (let i = 0; i < HOTBAR; i += 1) {
      const z = this.add.zone(0, 0, slot + PAD, slot + PAD).setInteractive({ useHandCursor: true });
      // Commit on release: the hotbar band is where a thumb starts a movement
      // drag, and the floating stick claims that touch on the way down.
      z.on("pointerup", (p: Phaser.Input.Pointer) => {
        if (!this.mine.controlsPaused && isPick(p)) {
          store.inv.select(i);
        }
      });
      this.zones.push(z);
    }
  }

  private hideAll(): void {
    this.g.clear();
    this.text.setVisible(false);
    this.gold.setVisible(false);
    this.hint.setVisible(false);
    this.toolTip?.setVisible(false);
    this.vitals?.hp.setVisible(false);
    this.vitals?.energy.setVisible(false);
    for (const ic of this.icons) {
      ic.setVisible(false);
    }
    for (const labels of this.slotLabels) {
      labels.qty.setVisible(false);
      labels.key.setVisible(false);
    }
  }

  override update(): void {
    this.gamepad?.update();
    // Everything drawn here is a pure function of this signature; a clear +
    // rebuild on frames where nothing moved is wasted GPU work on phones.
    const sig = this.hudSignature();
    if (sig === this.hudSig) {
      return;
    }
    this.hudSig = sig;
    if (this.trailerHideUi) {
      this.hideAll();
      return;
    }
    this.g.clear();
    this.drawVitals();
    this.drawHotbar();
  }

  private hudSignature(): string {
    const { top, right, bottom, left } = this.inset;
    const parts: (string | number | boolean)[] = [
      this.trailerHideUi,
      this.scale.width,
      this.scale.height,
      top,
      right,
      bottom,
      left,
      this.mine.depth,
      this.mine.onLadder(),
      this.mine.actionHint(),
      this.mine.savePending,
      store.gold,
      store.hp,
      store.maxHp(),
      store.energy,
      store.inv.selected,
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

  private drawVitals(): void {
    const { top, left, right } = this.inset;
    const width = Math.min(210, Math.max(144, (this.scale.width - left - right) / 2 - 12));
    const x = left + 10;
    const y = top + 8;
    woodFrame(this.g, x, y, width, 71);
    drawVitals(this.g, x, y, width, store.hp / store.maxHp(), store.energy / MAX_ENERGY);
    this.text
      .setVisible(true)
      .setPosition(x + width - 12, y + 10)
      .setText(`Floor ${this.mine.depth}`);
    this.gold
      .setVisible(true)
      .setPosition(x + 34, y + 9)
      .setText(`${store.gold}g`);
    this.vitals?.hp
      .setVisible(true)
      .setPosition(x + width / 2 + 10, y + 36)
      .setText(`HP ${Math.ceil(store.hp)}/${store.maxHp()}`);
    this.vitals?.energy
      .setVisible(true)
      .setPosition(x + width / 2 + 10, y + 54)
      .setText(`Energy ${Math.floor(store.energy)}/${MAX_ENERGY}`);
  }

  private drawHint(center: number, top: number, width: number): void {
    const hint = this.mine.onLadder() ? climbHint() : this.mine.actionHint();
    const message = this.mine.savePending ? "Save unavailable — retrying…" : hint;
    const short = this.scale.height < 410;
    const x = short ? this.inset.left + 12 : center;
    const anchor = short ? 0 : 0.5;
    this.hint
      .setText(message)
      .setVisible(message.length > 0)
      .setWordWrapWidth(Math.max(80, (short ? width / 2 : width) - 48))
      .setOrigin(anchor, 1)
      .setPosition(x, top - 43);
    const item = store.inv.selectedItem();
    this.toolTip
      ?.setVisible(item !== null)
      .setText(item ? itemName(item) : "")
      .setOrigin(anchor, 1)
      .setPosition(x, top - 14);
  }

  /** Bottom-center; wraps into rows on narrow (portrait) screens. */
  private drawHotbar(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const { left: il, right: ir, bottom: ib } = this.inset;
    const { g } = this;
    const { slot, perRow, rows } = hotbarGrid(W - 24 - il - ir, SZ, PAD);
    this.ensureZones(slot);
    const pitch = slot + PAD;
    const total = perRow * pitch - PAD;
    const width = W - il - ir;
    const center = il + width / 2;
    const sx = center - total / 2 + slot / 2;
    const bottomY = H - slot / 2 - 14 - ib;
    const top = H - 14 - ib - rows * pitch + PAD;
    woodFrame(g, Math.floor(center - total / 2) - 8, top - 8, total + 16, H - ib - top + 2);
    this.drawHint(center, top, width);
    for (let i = 0; i < HOTBAR; i += 1) {
      const x = sx + (i % perRow) * pitch;
      const y = bottomY - (rows - 1 - Math.floor(i / perRow)) * pitch;
      const sel = i === store.inv.selected;
      drawSlot(g, x, y, slot, sel);
      this.zones[i]?.setPosition(x, y);
      const slotItem = store.inv.slots[i];
      const ic = this.icons[i];
      const labels = this.slotLabels[i];
      labels?.qty
        .setVisible(true)
        .setPosition(x + slot / 2 - 4, y + slot / 2 - 3)
        .setText(slotItem && slotItem.qty > 1 ? `${slotItem.qty}` : "");
      labels?.key
        .setVisible(slot >= 34 && hotbarKey(i) !== "")
        .setPosition(x - slot / 2 + 5, y - slot / 2 + 4);
      if (!ic) {
        continue;
      }
      if (slotItem) {
        const icon = itemIcon(slotItem.item);
        ic.setVisible(true)
          .setTexture(icon.key, icon.frame)
          .setPosition(x, y)
          .setScale(slotIconScale(ic, slot < 36 ? 24 : 32));
      } else {
        ic.setVisible(false);
      }
    }
  }
}
