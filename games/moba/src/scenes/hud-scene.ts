import { safeAreaInset } from "@vibedgames/gamepad";
import type Phaser from "phaser";
import { Math as PhaserMath, Scale, Scene, Scenes } from "phaser";

import type { Team } from "../data/config.ts";
import { HERO_BY_ID, SLOT_LABEL, valAt } from "../data/heroes.ts";
import type { AbilityDef, AbilityKey } from "../data/heroes.ts";
import { UPGRADES, UPGRADE_BY_ID, isUpgradeId } from "../data/siege.ts";
import {
  BASES,
  BRIDGES,
  LANE_IDS,
  lanePath,
  GRID,
  WORLD,
  isHighCell,
  isLandCell,
} from "../data/map.ts";
import { createHudSkin } from "../render/hud-skin.ts";
import { abilityIconFrame } from "../render/fx-map.ts";
import { actionAvailability } from "../render/action-availability.ts";
import type { UnavailableReason } from "../render/action-availability.ts";
import { reducedMotion } from "../render/presentation-settings.ts";
import { objectiveGuidance } from "../render/objective-guidance.ts";
import { heroPortrait, killFeedText } from "../render/hud-presentation.ts";
import { AbilityGuide } from "../render/ability-guide.ts";
import { AnnouncementBanner } from "../render/announcements.ts";
import { ResultCard } from "../render/results-card.ts";
import type { GameScene, MatchResult } from "./game-scene.ts";
import type { HeroState, Unit, World } from "../sim/types.ts";

const KEEP_FALL_MS = 2700;

const touchDevice = () =>
  window.matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;

const FONT = "Trebuchet MS, Arial, sans-serif";
const KEYS: AbilityKey[] = ["Q", "W", "E", "R"];
const MINIMAP_SIZE = 232;
const MINIMAP_H = Math.round(MINIMAP_SIZE * (WORLD.height / WORLD.width));
const ARC_R = 28;
const SLOT_TEXT_STROKE = 4;
const ARC_START_DEG = 2;
const ARC_SPAN_DEG = 88;
const DEG = Math.PI / 180;
const INFO_W = 304;
const INFO_H = 104;
const INFO_PAD = 12;
const ACTION_ROW_TOP = 64;
const ACTION_ROW_H = 34;
const ACTION_CELL_PAD = 10;
const GUIDE_CELL_W = 76;
const ACTION_INK = "#ffe9b5";
const ACTION_HOT_INK = "#53f7ef";
const ACTION_KEY_INK = "#91cace";

const AVAILABILITY_LABEL = {
  cooldown: "WAIT",
  dead: "DEAD",
  passive: "PASSIVE",
  silenced: "SILENCE",
  stunned: "STUN",
  unavailable: "LOCKED",
  unlearned: "LEARN",
} satisfies Record<UnavailableReason, string>;

const minimapCreepColor = (u: Unit) => {
  if (u.neutral === true) {
    return 0xe0_a9_3a;
  }

  return u.team === "radiant" ? 0x46_c0_74 : 0xe0_6a_6a;
};

const minimapHeroColor = (u: Unit) => (u.team === "radiant" ? 0x7f_dc_ff : 0xff_9a_8a);

const goldFontSize = (compact: boolean, portraitOrient: boolean) => {
  if (!compact) {
    return 18;
  }

  return portraitOrient ? 12 : 13;
};

interface LayoutCtx {
  W: number;
  H: number;
  cx: number;
  inset: ReturnType<typeof safeAreaInset>;
  compact: boolean;
  portraitOrient: boolean;
  narrowHeader: boolean;
  left: number;
  iy: number;
}

interface DockLayout {
  dashPos: { x: number; y: number };
  slotPos: { x: number; y: number }[];
}

interface SlotCue {
  cdLeft: number;
  cdTotal: number;
  fontSize: number;
  label: string;
}

const slotStroke = (s: Slot, w: number, color: number) => {
  s.box.setStrokeStyle(w, color);
  s.circle.setStrokeStyle(w, color);
};

const shopCostColor = (owned: boolean, afford: boolean) => {
  if (owned) {
    return "#76efaa";
  }

  return afford ? "#ffd071" : "#ff9187";
};

interface Slot {
  key: AbilityKey;
  panel: Phaser.GameObjects.Image;
  box: Phaser.GameObjects.Rectangle;
  circle: Phaser.GameObjects.Arc;
  cdCircle: Phaser.GameObjects.Arc;
  icon: Phaser.GameObjects.Image;
  iconFrame: number;
  cd: Phaser.GameObjects.Rectangle;
  cdText: Phaser.GameObjects.Text;
  pips: Phaser.GameObjects.Rectangle[];
  keyLabel: Phaser.GameObjects.Text;
}

const HURT_EDGE_MS = 380;

export class HudScene extends Scene {
  private gs!: GameScene;
  private slots: Slot[] = [];
  private hpBar!: Phaser.GameObjects.Rectangle;
  private hpTrack: Phaser.GameObjects.Rectangle | null = null;
  private heroName: Phaser.GameObjects.Text | null = null;
  private heroRole: Phaser.GameObjects.Text | null = null;
  private hpText!: Phaser.GameObjects.Text;
  private guide: AbilityGuide | null = null;
  banner!: AnnouncementBanner;
  result: ResultCard | null = null;
  private resultDelay = KEEP_FALL_MS;
  private objectiveText: Phaser.GameObjects.Text | null = null;
  private respawnTipText: Phaser.GameObjects.Text | null = null;
  private guidanceNextAt = 0;
  private portrait!: Phaser.GameObjects.Image;
  private portraitFrame: Phaser.GameObjects.Image | null = null;
  private goldText!: Phaser.GameObjects.Text;
  private clockText!: Phaser.GameObjects.Text;
  private kdaText!: Phaser.GameObjects.Text;
  private respawnText!: Phaser.GameObjects.Text;
  private apText!: Phaser.GameObjects.Text;
  private barW = 200;
  private infoPanel!: Phaser.GameObjects.NineSlice;
  private barPanel!: Phaser.GameObjects.NineSlice;
  private dashPanel!: Phaser.GameObjects.Image;
  private scoreRibbon!: Phaser.GameObjects.NineSlice;
  private mapFrame!: Phaser.GameObjects.NineSlice;
  private shop!: Phaser.GameObjects.Container;
  private shopRows: {
    id: string;
    box: Phaser.GameObjects.Rectangle;
    cost: Phaser.GameObjects.Text;
    pips: Phaser.GameObjects.Text;
  }[] = [];
  private shopOpen = false;
  private shopSel = 0;
  private shopPanelH = 0;
  private shopSub: Phaser.GameObjects.Text | null = null;
  private shopSubText = "";

  private touchUi = false;
  private compact = false;
  private portraitSize = 74;

  private uiButtons: {
    zone: Phaser.GameObjects.Zone;
    img: Phaser.GameObjects.Image;
    txt: Phaser.GameObjects.Text;
    keyTxt: Phaser.GameObjects.Text;
    word: string;
    key: string;
    glyph: string;
  }[] = [];
  private guideCell = { w: GUIDE_CELL_W, x: 0, y: 0 };
  private infoRule!: Phaser.GameObjects.Rectangle;
  private scorePanel!: Phaser.GameObjects.Image;

  private mapTerrain!: Phaser.GameObjects.Graphics;
  private mapGfx!: Phaser.GameObjects.Graphics;
  private mapHit!: Phaser.GameObjects.Rectangle;
  private mapX = 0;
  private mapY = 0;
  private mapW = MINIMAP_SIZE;
  private mapH = MINIMAP_H;
  private mapScale = MINIMAP_SIZE / WORLD.width;
  private mapNextRedrawAt = 0;

  private feedLines: { text: Phaser.GameObjects.Text; until: number }[] = [];
  private enemyScore: Phaser.GameObjects.Text | null = null;
  private teamScore!: Phaser.GameObjects.Text;

  private board!: Phaser.GameObjects.Container;
  private boardOpen = false;
  private boardNextRenderAt = 0;

  private danger!: Phaser.GameObjects.Rectangle;
  private vignette?: Phaser.GameObjects.Image;
  private hurtEdge!: Phaser.GameObjects.Image;

  private dashBox!: Phaser.GameObjects.Rectangle;
  private shopGold?: Phaser.GameObjects.Text;
  private dashCd!: Phaser.GameObjects.Rectangle;
  private dashLabel!: Phaser.GameObjects.Text;
  private dashCircle!: Phaser.GameObjects.Arc;
  private dashCdCircle!: Phaser.GameObjects.Arc;
  private fireCircle: Phaser.GameObjects.Arc | null = null;
  private fireGlyph: Phaser.GameObjects.Text | null = null;
  private padGfx: Phaser.GameObjects.Graphics | null = null;
  private clusterAt = { r: 0, x: -9999, y: -9999 };

  constructor() {
    super("Hud");
  }

  /** Whether shop/scoreboard own the Escape key right now (wrapper pause defers). */
  get escConsumed() {
    return this.shopOpen || this.boardOpen || this.guide?.open === true;
  }

  init(data: { game: GameScene }) {
    this.gs = data.game;
  }

  create() {
    this.slots = [];
    this.shopRows = [];
    this.feedLines = [];
    this.result = null;
    this.resultDelay = KEEP_FALL_MS;
    this.uiButtons = [];
    this.shopOpen = false;
    this.boardOpen = false;
    this.boardNextRenderAt = 0;
    this.mapNextRedrawAt = 0;
    this.guidanceNextAt = 0;
    this.touchUi = touchDevice();
    createHudSkin(this.textures);
    this.gs.touchLayout = this;

    this.scale.on(Scale.Events.RESIZE, this.layout, this);
    this.events.once(Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Scale.Events.RESIZE, this.layout, this);
      this.guide?.destroy();
      this.guide = null;
      this.gs.touchLayout = null;
    });

    if (this.textures.exists("vignette")) {
      this.vignette = this.add
        .image(0, 0, "vignette")
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(-10);
    }

    this.hurtEdge = this.add
      .image(0, 0, "hurt-edge")
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(-9)
      .setAlpha(0);

    this.danger = this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, 0xff_2a_2a, 0)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(43_000);
    this.build();
    this.buildShop();
    this.buildMinimap();
    this.buildFeed();
    this.buildBoard();
    this.buildAbilityGuide();
    this.layout();
    this.input.keyboard?.on("keydown-V", () => {
      this.toggleShop();
    });
    this.input.keyboard?.on("keydown-G", () => this.guide?.toggleGuide());
    this.input.keyboard?.on("keydown-UP", () => {
      if (this.shopOpen) {
        this.moveShopSel(-1);
      }
    });
    this.input.keyboard?.on("keydown-DOWN", () => {
      if (this.shopOpen) {
        this.moveShopSel(1);
      }
    });
    this.input.keyboard?.on("keydown-ENTER", () => {
      if (this.shopOpen) {
        this.buySelected();
      }
    });
    this.input.keyboard?.on("keydown-SPACE", () => {
      if (this.shopOpen) {
        this.buySelected();
      }
    });
    this.input.keyboard?.on("keydown-TAB", (e: KeyboardEvent) => {
      e.preventDefault?.();
      this.toggleBoard();
    });
    this.input.keyboard?.on("keyup-TAB", () => {
      if (this.boardOpen) {
        this.toggleBoard();
      }
    });
    this.input.keyboard?.on("keydown-ESC", () => {
      this.guide?.closeGuide();

      if (this.shopOpen) {
        this.toggleShop();
      }

      if (this.boardOpen) {
        this.toggleBoard();
      }
    });
  }

  private pollPad() {
    if (this.gs?.controlsPaused) {
      return;
    }

    const pad = this.gs?.physPad;

    if (!pad?.connected) {
      return;
    }

    if (pad.justPressed("select")) {
      this.toggleShop();
    }

    if (pad.justPressed("start") && !this.boardOpen) {
      this.toggleBoard();
    }

    if (pad.justReleased("start") && this.boardOpen) {
      this.toggleBoard();
    }

    if (this.shopOpen) {
      if (pad.justPressed("up")) {
        this.moveShopSel(-1);
      }

      if (pad.justPressed("down")) {
        this.moveShopSel(1);
      }

      if (pad.justPressed("a")) {
        this.buySelected();
      }
    }
  }

  private moveShopSel(d: number) {
    const n = this.shopRows.length;

    if (n === 0) {
      return;
    }

    this.shopSel = (this.shopSel + d + n) % n;
    this.updateShopSelection();
  }

  private updateShopSelection() {
    for (const [i, r] of this.shopRows.entries()) {
      r.box.setStrokeStyle(
        i === this.shopSel ? 3 : 1,
        i === this.shopSel ? 0xc9_94_1e : 0xb8_98_68,
      );
    }
  }

  private buySelected() {
    const r = this.shopRows[this.shopSel];

    if (!r) {
      return;
    }

    this.flashRow(r.box, this.buyRow(r.id) ? 0x2a_6f_3a : 0x6f_2a_2a);
  }

  private buyRow(id: string) {
    return isUpgradeId(id) && this.gs.buyUpgradeForPlayer(id);
  }

  private build() {
    this.infoPanel = this.add
      .nineslice(8, 8, "hud-plate", 0, 226, 112, 20, 20, 20, 20)
      .setOrigin(0, 0)
      .setDepth(-1);
    this.goldText = this.add.text(24, 20, "", {
      color: "#ffd071",
      fontFamily: FONT,
      fontSize: "18px",
    });
    this.clockText = this.add.text(24, 46, "", {
      color: "#cbdeef",
      fontFamily: FONT,
      fontSize: "14px",
    });
    this.kdaText = this.add.text(24, 68, "", {
      color: "#cbdeef",
      fontFamily: FONT,
      fontSize: "14px",
    });
    this.apText = this.add.text(24, 90, "", {
      color: "#53f7ef",
      fontFamily: FONT,
      fontSize: "14px",
    });
    this.goldText.setFontStyle("bold");
    this.clockText.setFontStyle("bold");
    this.infoRule = this.add.rectangle(0, 0, 256, 1, 0xcf_b6_83, 0.25).setOrigin(0, 0.5);

    this.barPanel = this.add
      .nineslice(0, 0, "hud-plate", 0, this.barW + 120, 64, 24, 24, 18, 18)
      .setDepth(-1);
    this.portraitFrame = this.add.image(0, 0, "hud-avatar").setDisplaySize(74, 74);
    this.portrait = this.add.image(0, 0, "hud-slot").setDisplaySize(74, 74);
    this.heroName = this.add
      .text(0, 0, "", {
        fontFamily: "Georgia, serif",
        fontSize: "18px",
        fontStyle: "bold",
        color: "#ffe9b5",
      })
      .setOrigin(0, 0.5);
    this.heroRole = this.add
      .text(0, 0, "", { fontFamily: FONT, fontSize: "11px", color: "#a0d9da" })
      .setOrigin(0, 0.5);
    this.hpTrack = this.add.rectangle(0, 0, this.barW, 16, 0x24_43_33).setOrigin(0, 0.5);
    this.hpBar = this.add.rectangle(0, 0, this.barW, 16, 0x14_ac_80).setOrigin(0, 0.5);
    this.hpText = this.add
      .text(0, 0, "", {
        color: "#ffffff",
        fontFamily: FONT,
        fontSize: "12px",
        stroke: "#1c2a20",
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    for (const key of KEYS) {
      const circle = this.add
        .circle(0, 0, ARC_R, 0x0a_1c_2c, 0.8)
        .setStrokeStyle(2, 0xb3_94_60)
        .setVisible(false);

      const panel = this.add.image(0, 0, "hud-slot").setDisplaySize(62, 62);

      const box = this.add
        .rectangle(0, 0, 58, 58, 0x0a_1c_2c, 0.12)
        .setStrokeStyle(2, 0xb3_94_60)
        .setInteractive({ useHandCursor: true });

      const icon = this.add.image(0, 0, "spell-icons", 0).setDisplaySize(50, 50).setVisible(false);

      const keyLabel = this.add
        .text(0, 0, SLOT_LABEL[key], {
          color: "#ffe8b0",
          backgroundColor: "#08182d",
          fontStyle: "bold",
          padding: { x: 3, y: 1 },
          fontFamily: FONT,
          fontSize: "14px",
          stroke: "#1c1410",
          strokeThickness: 3,
        })
        .setOrigin(0, 0)
        .setDepth(5);

      const cd = this.add.rectangle(0, 0, 58, 58, 0x00_00_00, 0.6).setOrigin(0.5, 1);
      const cdCircle = this.add.circle(0, 0, ARC_R - 1, 0x00_00_00, 0.6).setVisible(false);

      const cdText = this.add
        .text(0, 0, "", {
          align: "center",
          color: "#fff",
          fontFamily: FONT,
          fontSize: "20px",
          lineSpacing: -4,
          stroke: "#1c1410",
          strokeThickness: SLOT_TEXT_STROKE,
        })
        .setOrigin(0.5);

      const pips = [0, 1, 2, 3].map(() => this.add.rectangle(0, 0, 10, 4, 0xb3_94_60));
      box.on("pointerdown", () => {
        this.gs.castSlot(key, true);
      });
      this.slots.push({
        box,
        cd,
        cdCircle,
        cdText,
        circle,
        icon,
        iconFrame: -1,
        key,
        keyLabel,
        panel,
        pips,
      });
    }

    this.dashCircle = this.add
      .circle(0, 0, ARC_R, 0x0a_1c_2c, 0.8)
      .setStrokeStyle(2, 0x6a_b0_ff)
      .setVisible(false);

    if (this.touchUi) {
      this.fireCircle = this.add
        .circle(0, 0, 46, 0x0a_1c_2c, 0.72)
        .setStrokeStyle(3, 0xff_d3_6a)
        .setDepth(2);
      this.fireGlyph = this.add
        .text(0, 0, "✛", {
          color: "#ffe8b0",
          fontFamily: FONT,
          fontSize: "34px",
          stroke: "#1c1410",
          strokeThickness: 4,
        })
        .setOrigin(0.5)
        .setDepth(3);
      this.padGfx = this.add.graphics().setDepth(40_000);
    } else {
      this.dashCircle.setInteractive({ useHandCursor: true });
      this.dashCircle.on("pointerdown", () => {
        this.gs.dash();
      });

      for (const sl of this.slots) {
        sl.circle.setInteractive({ useHandCursor: true });
        sl.circle.on("pointerdown", () => {
          this.gs.castSlot(sl.key, true);
        });
      }
    }

    this.dashPanel = this.add.image(0, 0, "hud-slot").setDisplaySize(54, 62);
    this.dashBox = this.add
      .rectangle(0, 0, 50, 58, 0x0a_1c_2c, 0.12)
      .setStrokeStyle(2, 0x6a_b0_ff)
      .setInteractive({ useHandCursor: true });
    this.dashBox.on("pointerdown", () => {
      this.gs.dash();
    });
    this.dashLabel = this.add
      .text(0, 0, this.touchUi ? "⚡\ndash" : "SPACE\ndash", {
        align: "center",
        color: "#84f4fa",
        fontFamily: FONT,
        fontSize: "11px",
        lineSpacing: 2,
      })
      .setOrigin(0.5);
    this.dashCd = this.add.rectangle(0, 0, 50, 58, 0x00_00_00, 0.62).setOrigin(0.5, 1);
    this.dashCdCircle = this.add.circle(0, 0, ARC_R - 1, 0x00_00_00, 0.62).setVisible(false);
    this.dashLabel.setDepth(1);

    const mkBtn = (word: string, key: string, glyph: string, onTap: () => void) => {
      const zone = this.add
        .zone(0, 0, GUIDE_CELL_W, ACTION_ROW_H)
        .setDepth(40_010)
        .setInteractive({ useHandCursor: true });

      const img = this.add
        .image(0, 0, "hud-slot")
        .setDisplaySize(44, 44)
        .setDepth(40_010)
        .setVisible(false)
        .setInteractive({ useHandCursor: true });

      const txt = this.add
        .text(0, 0, word, { color: ACTION_INK, fontFamily: FONT, fontSize: "12px" })
        .setOrigin(0.5, 0)
        .setDepth(40_011);

      const keyTxt = this.add
        .text(0, 0, key, { color: ACTION_KEY_INK, fontFamily: FONT, fontSize: "11px" })
        .setOrigin(0.5, 0)
        .setDepth(40_011);

      const hot = () => {
        txt.setColor(ACTION_HOT_INK);
      };

      const up = () => {
        txt.setColor(ACTION_INK);
        img.clearTint();
      };

      zone.on("pointerover", hot);
      zone.on("pointerdown", () => {
        hot();
        onTap();
      });
      zone.on("pointerout", up);
      img.on("pointerdown", () => {
        img.setTint(0xff_d2_4a);
        onTap();
      });
      img.on("pointerup", up);
      img.on("pointerout", up);
      this.uiButtons.push({ glyph, img, key, keyTxt, txt, word, zone });
    };

    mkBtn("ARMORY", "V", "🛒", () => {
      this.toggleShop();
    });
    mkBtn("SCORES", "TAB", "🏆", () => {
      this.toggleBoard();
    });
    mkBtn("HOME", "B", "⌂", () => {
      this.gs.recall();
    });

    this.respawnText = this.add
      .text(0, 0, "", {
        color: "#ff6a5a",
        fontFamily: FONT,
        fontSize: "42px",
        stroke: "#1c1410",
        strokeThickness: 7,
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.objectiveText = this.add.text(0, 0, "", {
      backgroundColor: "rgba(7,20,34,.82)",
      padding: { x: 8, y: 4 },
      color: "#fff0bf",
      fontFamily: FONT,
      fontSize: "13px",
      stroke: "#061c27",
      strokeThickness: 3,
    });
    this.respawnTipText = this.add
      .text(0, 0, "", {
        align: "center",
        color: "#fff0bf",
        fontFamily: FONT,
        fontSize: "15px",
        stroke: "#061c27",
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0)
      .setVisible(false);
  }

  private updateGuidance() {
    if (this.time.now < this.guidanceNextAt) {
      return;
    }

    this.guidanceNextAt = this.time.now + 200;
    const world = this.gs.worldRef;
    const guidance = objectiveGuidance(world, this.gs.player);
    this.objectiveText?.setText(guidance?.text ?? "");
    const tip = guidance?.respawnTip;
    this.respawnTipText
      ?.setText(tip ?? "")
      .setVisible(tip !== undefined && tip !== null && tip !== "" && this.guide?.open !== true);
  }

  /** Screen-space centre of a touch button the game's pad hit-tests. */
  touchSpot(id: string) {
    if (!this.touchUi || !this.fireCircle) {
      return null;
    }

    if (id === "fire") {
      return { x: this.fireCircle.x, y: this.fireCircle.y };
    }

    if (id === "dash") {
      return { x: this.dashCircle.x, y: this.dashCircle.y };
    }

    const slot = this.slots.find((sl) => `ab-${sl.key}` === id);

    return slot ? { x: slot.circle.x, y: slot.circle.y } : null;
  }

  /** The right-thumb cluster: a touch here never anchors the move stick. */
  inTouchCluster(p: { x: number; y: number }) {
    if (!this.touchUi) {
      return false;
    }

    const { r, x, y } = this.clusterAt;
    const near = (p.x - x) ** 2 + (p.y - y) ** 2 <= r * r;
    const dash = (p.x - this.dashCircle.x) ** 2 + (p.y - this.dashCircle.y) ** 2 <= 48 * 48;

    return near || dash;
  }

  private drawPad() {
    const gfx = this.padGfx;
    const pad = this.gs.touchPad;

    if (!gfx || !pad) {
      return;
    }

    gfx.clear();
    const st = pad.getStick();

    if (st.active) {
      gfx.fillStyle(0x0a_1c_2c, 0.25).fillCircle(st.anchorX, st.anchorY, 64);
      gfx.lineStyle(3, 0xff_e8_b0, 0.45).strokeCircle(st.anchorX, st.anchorY, 64);
      const k = Math.min(1, 64 / Math.max(1, st.distance));
      gfx.fillStyle(0xff_e8_b0, 0.7).fillCircle(st.anchorX + st.dx * k, st.anchorY + st.dy * k, 26);
    }

    const ids = ["fire", "dash", ...KEYS.map((k) => `ab-${k}`)];

    for (const id of ids) {
      const aim = pad.getAim(id);
      const at = this.touchSpot(id);

      if (!aim.active || !at) {
        continue;
      }

      const reach = id === "fire" ? 70 : 84;
      const k = Math.min(1, reach / Math.max(1, aim.distance));
      const color = aim.inDeadZone ? 0xff_e8_b0 : 0xff_d3_6a;
      gfx.lineStyle(2, color, 0.5).strokeCircle(at.x, at.y, reach);
      gfx
        .fillStyle(color, 0.85)
        .fillCircle(at.x + aim.dx * k, at.y + aim.dy * k, id === "fire" ? 22 : 16);
    }

    this.fireCircle?.setStrokeStyle(3, pad.getAim("fire").active ? 0xff_f6_dc : 0xff_d3_6a);
  }

  private buildAbilityGuide() {
    this.guide = new AbilityGuide(this.gs, {
      blocked: () => this.shopOpen || this.boardOpen,
      onClose: () => {
        this.gs.uiBlocking = this.shopOpen;
        this.gs.clearHudInput();
      },
      onOpen: () => {
        this.gs.uiBlocking = true;
        this.gs.clearHudInput();
      },
    });
  }

  private layoutAbilityGuide() {
    const W = this.scale.width;
    const H = this.scale.height;
    const portrait = H > W;
    const x = this.compact ? this.mapX : this.guideCell.x;
    const y = this.compact ? this.mapY + this.mapH + 16 : this.guideCell.y;
    const panelX = this.compact ? this.mapX : this.infoPanel.x;
    const panelY = this.compact ? y + 52 : this.infoPanel.y + this.infoPanel.height + 8;
    this.guide?.place({
      flat: !this.compact,
      maxHeight: Math.max(
        150,
        Math.min(H - panelY - 64, this.compact && portrait ? H * 0.23 : 390),
      ),
      panelWidth: this.guidePanelWidth(portrait, W, panelX),
      panelX,
      panelY,
      toggleHeight: this.compact ? 44 : ACTION_ROW_H,
      toggleWidth: this.compact ? this.mapW : this.guideCell.w,
      x,
      y,
    });
  }

  private guidePanelWidth(portrait: boolean, W: number, x: number) {
    if (!this.compact) {
      return 350;
    }

    return portrait ? W - x - 12 : Math.min(320, W * 0.4);
  }

  private buildShop() {
    const W = this.scale.width;
    const H = this.scale.height;
    const panelW = 430;

    const rows = UPGRADES.map((u) => ({
      cost: u.costs[0] ?? 0,
      desc: u.desc,
      icon: u.icon,
      id: u.id,
      name: u.name,
    }));

    const panelH = 92 + rows.length * 46;
    this.shopPanelH = panelH;
    const bg = this.add.nineslice(0, 0, "hud-plate", 0, panelW, panelH, 20, 20, 20, 20);

    const title = this.add
      .text(0, -panelH / 2 + 26, "ARMORY", {
        color: "#ffe9b5",
        fontFamily: FONT,
        fontSize: "24px",
      })
      .setOrigin(0.5);

    this.shopSubText = this.touchUi
      ? "tap an upgrade to buy · ✕ closes (must be at base)"
      : "↑↓ select · Enter buy · V close (must be at base)";

    const sub = this.add
      .text(0, -panelH / 2 + 52, this.shopSubText, {
        color: "#c1d9de",
        fontFamily: FONT,
        fontSize: "12px",
      })
      .setOrigin(0.5);

    this.shopSub = sub;

    const close = this.add
      .text(panelW / 2 - 26, -panelH / 2 + 26, "✕", {
        color: "#f79089",
        fontFamily: FONT,
        fontSize: "22px",
        padding: { x: 10, y: 8 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });

    close.on("pointerdown", () => {
      this.toggleShop();
    });
    this.shopGold = this.add
      .text(-panelW / 2 + 24, -panelH / 2 + 27, "", {
        color: "#ffd071",
        fontFamily: FONT,
        fontSize: "17px",
      })
      .setOrigin(0, 0.5);

    const children: Phaser.GameObjects.GameObject[] = [bg, title, sub, close, this.shopGold];

    for (const [i, it] of rows.entries()) {
      const y = -panelH / 2 + 84 + i * 46;

      const row = this.add
        .rectangle(0, y, panelW - 36, 40, 0xcf_b6_83, 0.08)
        .setStrokeStyle(1, 0xb8_98_68)
        .setInteractive({ useHandCursor: true });

      const icon = this.add
        .image(-panelW / 2 + 36, y, "armory-icons", it.icon)
        .setDisplaySize(32, 32);

      const name = this.add
        .text(-panelW / 2 + 60, y - 8, it.name, {
          color: "#ffe9b5",
          fontFamily: FONT,
          fontSize: "13px",
        })
        .setOrigin(0, 0.5);

      const desc = this.add
        .text(-panelW / 2 + 60, y + 9, it.desc, {
          color: "#c1d9de",
          fontFamily: FONT,
          fontSize: "9px",
          wordWrap: { width: panelW - 160 },
        })
        .setOrigin(0, 0.5);

      const cost = this.add
        .text(panelW / 2 - 26, y, `◈${it.cost}`, {
          color: "#ffd071",
          fontFamily: FONT,
          fontSize: "13px",
        })
        .setOrigin(1, 0.5);

      row.on("pointerdown", () => {
        this.shopSel = i;
        this.updateShopSelection();
        this.flashRow(row, this.buyRow(it.id) ? 0x2a_6f_3a : 0x6f_2a_2a);
      });

      const pips = this.add
        .text(panelW / 2 - 92, y, "", {
          color: "#c9941e",
          fontFamily: FONT,
          fontSize: "12px",
        })
        .setOrigin(1, 0.5);

      this.shopRows.push({ box: row, cost, id: it.id, pips });
      children.push(row, icon, name, desc, cost, pips);
    }

    this.shop = this.add
      .container(W / 2, H / 2, children)
      .setDepth(50_000)
      .setVisible(false);
  }

  private flashRow(row: Phaser.GameObjects.Rectangle, color: number) {
    row.setFillStyle(color, 0.5);
    this.time.delayedCall(140, () => row.setFillStyle(0xcf_b6_83, 0.08));
  }

  private toggleShop() {
    if (this.gs.matchResult) {
      return;
    }

    this.guide?.closeGuide(false);
    this.shopOpen = !this.shopOpen;
    this.shop.setVisible(this.shopOpen);
    this.gs.uiBlocking = this.shopOpen;

    if (this.shopOpen) {
      this.shopSel = 0;
      this.updateShopSelection();
    } else {
      for (const r of this.shopRows) {
        r.box.setStrokeStyle(1, 0xb8_98_68);
      }
    }
  }

  private buildMinimap() {
    this.mapFrame = this.add
      .nineslice(0, 0, "hud-plate", 0, MINIMAP_SIZE + 28, MINIMAP_H + 28, 20, 20, 20, 20)
      .setOrigin(0, 0)
      .setDepth(39_998);
    this.mapTerrain = this.add.graphics().setDepth(39_999);
    this.mapGfx = this.add.graphics().setDepth(40_000);
    this.mapHit = this.add
      .rectangle(0, 0, MINIMAP_SIZE, MINIMAP_H, 0x00_00_00, 0.001)
      .setOrigin(0, 0)
      .setDepth(40_002)
      .setInteractive({ useHandCursor: true });

    const order = (p: Phaser.Input.Pointer) => {
      const wx = (p.x - this.mapX) / this.mapScale;
      const wy = (p.y - this.mapY) / this.mapScale;
      this.gs.moveToWorldPoint(wx, wy);
    };

    this.mapHit.on("pointerdown", order);
  }

  private drawMapTerrain() {
    const g = this.mapTerrain;
    const ox = this.mapX;
    const oy = this.mapY;
    const cell = (WORLD.width / GRID.cols) * this.mapScale;
    g.clear();
    g.fillStyle(0x08_1c_32, 1).fillRect(ox, oy, this.mapW, this.mapH);
    g.lineStyle(2, 0xd1_ae_73, 0.8).strokeRect(ox, oy, this.mapW, this.mapH);

    for (let cy = 0; cy < GRID.rows; cy += 1) {
      for (let cx = 0; cx < GRID.cols; cx += 1) {
        if (!isLandCell(cx, cy)) {
          continue;
        }

        g.fillStyle(isHighCell(cx, cy) ? 0x2d_62_62 : 0x1c_42_4c, 1);
        g.fillRect(ox + cx * cell, oy + cy * cell, cell + 0.5, cell + 0.5);
      }
    }

    for (const lane of LANE_IDS) {
      const points = lanePath(lane, "radiant").map(
        (p) => new PhaserMath.Vector2(ox + p.x * this.mapScale, oy + p.y * this.mapScale),
      );

      g.lineStyle(cell * 1.7, 0x85_b8_ae, 0.32).strokePoints(points);
    }

    g.fillStyle(0x9d_7a_50, 1);

    for (const b of BRIDGES) {
      g.fillRect(
        ox + b.x0 * cell,
        oy + b.y0 * cell,
        (b.x1 - b.x0 + 1) * cell,
        (b.y1 - b.y0 + 1) * cell,
      );
    }
  }

  private updateMinimap() {
    const w = this.gs?.worldRef;

    if (this.time.now < this.mapNextRedrawAt) {
      return;
    }

    this.mapNextRedrawAt = this.time.now + 100;
    const g = this.mapGfx;
    const ox = this.mapX;
    const oy = this.mapY;
    const sc = this.mapScale;
    const tx = (x: number) => ox + x * sc;
    const ty = (y: number) => oy + y * sc;
    g.clear();

    for (const u of w.units.values()) {
      if (!u.alive) {
        continue;
      }

      if (u.kind === "structure") {
        const col = u.team === "radiant" ? 0x4f_a3_ff : 0xff_5a_4a;
        const sz = u.structure?.tier === "ancient" ? 6 : 3.5;
        g.fillStyle(col, 1).fillRect(tx(u.x) - sz / 2, ty(u.y) - sz / 2, sz, sz);
      } else if (u.kind === "creep") {
        g.fillStyle(minimapCreepColor(u), 0.9).fillRect(tx(u.x) - 1, ty(u.y) - 1, 2, 2);
      }
    }

    const meId = this.gs.player?.id;

    for (const u of w.units.values()) {
      if (!u.alive || u.kind !== "hero") {
        continue;
      }

      const isMe = u.id === meId;
      const col = isMe ? 0xff_e1_4a : minimapHeroColor(u);
      g.fillStyle(col, 1).fillCircle(tx(u.x), ty(u.y), isMe ? 4 : 3);
      g.lineStyle(1, 0x05_08_0e, 1).strokeCircle(tx(u.x), ty(u.y), isMe ? 4 : 3);
    }

    const v = this.gs.cameraView;
    g.lineStyle(1.5, 0xff_ff_ff, 0.7).strokeRect(tx(v.x), ty(v.y), v.width * sc, v.height * sc);
  }

  private buildFeed() {
    this.scoreRibbon = this.add
      .nineslice(0, 0, "hud-score", 0, 252, 60, 58, 58, 22, 22)
      .setOrigin(0.5, 0)
      .setDepth(39_990);
    this.scorePanel = this.add
      .image(0, 0, "hud-slot")
      .setDisplaySize(84, 28)
      .setOrigin(0.5, 0)
      .setDepth(39_990)
      .setVisible(false);
    this.teamScore = this.add
      .text(0, 0, "", { color: "#95fff0", fontFamily: "Georgia, serif", fontSize: "20px" })
      .setOrigin(0.5, 0)
      .setDepth(40_000);
    this.enemyScore = this.add
      .text(0, 0, "", {
        color: "#ffaba1",
        fontFamily: "Georgia, serif",
        fontSize: "23px",
        fontStyle: "bold",
      })
      .setOrigin(0.5, 0)
      .setDepth(40_000);
    this.banner = new AnnouncementBanner(this);
  }

  private updateFeed() {
    const { now } = this.time;

    for (const e of this.gs.drainFeed()) {
      if (e.kind === "notify") {
        this.banner.queue(e, now);
        continue;
      }

      if (this.compact) {
        continue;
      }

      const col = e.team === "radiant" ? "#7fdcff" : "#ff9a8a";
      const txt = killFeedText(e, this.gs.player?.team ?? null);

      const line = this.add
        .text(0, 0, txt, {
          color: col,
          fontFamily: FONT,
          backgroundColor: "rgba(20, 14, 10, 0.55)",
          fontSize: "14px",
          padding: { x: 7, y: 3 },
          stroke: "#1c1410",
          strokeThickness: 3,
          wordWrap: { width: Math.min(380, this.scale.width - 32) },
        })
        .setOrigin(1, 0)
        .setDepth(44_000);

      this.feedLines.push({ text: line, until: now + 6500 });
    }

    this.feedLines = this.feedLines.filter((f) => {
      if (now > f.until) {
        f.text.destroy();

        return false;
      }

      return true;
    });
    const maxLines = this.compact ? 3 : 6;

    if (this.feedLines.length > maxLines) {
      for (const f of this.feedLines.splice(0, this.feedLines.length - maxLines)) {
        f.text.destroy();
      }
    }

    const rightX = this.scale.width - 16;
    const hintPad = this.compact && this.scale.height > this.scale.width ? 52 : 18;
    const topY = this.mapY > 200 ? 88 : this.mapY + this.mapH + hintPad;
    let lineY = topY;

    for (const f of this.feedLines) {
      f.text.setPosition(rightX, lineY).setVisible(!this.compact);
      lineY += f.text.height + 3;
      f.text.setAlpha(Math.min(1, (f.until - now) / 1500));
    }
  }

  private buildResult(data: MatchResult) {
    this.result?.destroy();
    this.guide?.hide();
    this.shopOpen = false;
    this.boardOpen = false;
    this.shop.setVisible(false);
    this.board.setVisible(false);
    this.gs.uiBlocking = true;
    this.banner.clear();
    this.cameras.main.ignore(this.children.list);
    this.result = new ResultCard(this, data, this.gs.canReplay, (action) => {
      this.gs.leaveResult(action);
    });
  }

  private buildBoard() {
    this.board = this.add.container(0, 0, []).setDepth(48_000).setVisible(false);
  }

  private toggleBoard() {
    if (this.gs.matchResult) {
      return;
    }

    this.guide?.closeGuide(false);
    this.boardOpen = !this.boardOpen;
    this.board.setVisible(this.boardOpen);

    if (this.boardOpen) {
      this.renderBoard();
    }
  }

  private renderBoard() {
    const w = this.gs?.worldRef;

    this.board.removeAll(true);
    const W = this.scale.width;
    const H = this.scale.height;
    const panelW = Math.min(880, Math.max(340, W - 80));
    const stacked = panelW < 760;
    const colW = stacked ? panelW - 48 : panelW / 2 - 54;
    const rowH = 24;

    const heroes = [...w.units.values()].filter((u) => u.kind === "hero" && u.hero !== undefined);
    const teams: Team[] = ["radiant", "dire"];

    const rosters = teams.map((team) => ({
      list: heroes
        .filter((u) => u.team === team)
        .toSorted((a, b) => (b.hero?.gold ?? 0) - (a.hero?.gold ?? 0)),
      team,
    }));

    const blockH = rosters.map((r) => 26 + r.list.length * rowH);
    const bodyH = stacked ? blockH.reduce((sum, h) => sum + h, 0) + 14 : Math.max(...blockH, rowH);
    const panelH = 62 + bodyH + 42;

    this.board.setPosition(W / 2, H / 2);
    this.board.setScale(Math.min(1, (H - 24) / panelH, (W - 24) / panelW));
    this.board.add(this.add.nineslice(0, 0, "hud-plate", 0, panelW, panelH, 20, 20, 20, 20));

    const teamKills = { dire: 0, radiant: 0 } satisfies Record<Team, number>;

    for (const u of heroes) {
      if (u.hero) {
        teamKills[u.team] += u.hero.kills;
      }
    }

    this.board.add(
      this.add
        .text(
          0,
          -panelH / 2 + 26,
          `SCOREBOARD     ☀ ${teamKills.radiant}  –  ${teamKills.dire} 🌙`,
          {
            color: "#ffe9b5",
            fontFamily: FONT,
            fontSize: "22px",
          },
        )
        .setOrigin(0.5),
    );

    let stackY = -panelH / 2 + 62;

    for (const [ti, roster] of rosters.entries()) {
      const colX = stacked ? -panelW / 2 + 24 : -panelW / 2 + 34 + ti * (panelW / 2);
      const headColor = roster.team === "radiant" ? "#69dce9" : "#ff8985";
      let y = stacked ? stackY : -panelH / 2 + 62;
      this.board.add(
        this.add
          .text(colX, y, roster.team === "radiant" ? "RADIANT" : "DIRE", {
            color: headColor,
            fontFamily: FONT,
            fontSize: "16px",
          })
          .setOrigin(0, 0),
      );
      this.board.add(
        this.add
          .text(colX + colW, y, "K / D / A    Net", {
            color: "#c1d9de",
            fontFamily: FONT,
            fontSize: "11px",
          })
          .setOrigin(1, 0),
      );
      y += 26;

      for (const u of roster.list) {
        if (!u.hero) {
          continue;
        }

        this.addBoardRow(u, u.hero, w.now, colX, colW, y);
        y += rowH;
      }

      stackY = y + 14;
    }

    this.board.add(
      this.add
        .text(0, panelH / 2 - 22, this.touchUi ? "tap SCORES to close" : "hold TAB to view", {
          color: "#9ba8b2",
          fontFamily: FONT,
          fontSize: "11px",
        })
        .setOrigin(0.5),
    );
  }

  private addBoardRow(u: Unit, h: HeroState, now: number, colX: number, colW: number, y: number) {
    const def = HERO_BY_ID[h.defId];
    const dead = !u.alive;
    const name = `${def?.name ?? h.defId}${h.isBot ? " (bot)" : ""}`;
    const status = dead && h.respawnAt > now ? `  ☠ ${Math.ceil((h.respawnAt - now) / 1000)}s` : "";
    this.board.add(
      this.add
        .text(colX, y, name + status, {
          color: dead ? "#9ba8b2" : "#ffe9b5",
          fontFamily: FONT,
          fontSize: "13px",
        })
        .setOrigin(0, 0),
    );
    const net = Math.floor(h.gold);
    this.board.add(
      this.add
        .text(colX + colW, y, `${h.kills}/${h.deaths}/${h.assists}    ◈${net}`, {
          color: "#c0d3d5",
          fontFamily: FONT,
          fontSize: "12px",
        })
        .setOrigin(1, 0),
    );
  }

  private readonly layout = () => {
    if (this.result) {
      this.result.layout();

      return;
    }

    const W = this.scale.width;
    const H = this.scale.height;
    const inset = safeAreaInset();
    const compact = this.touchUi || W < 1100 || H < 520;
    const portraitOrient = H > W;
    const narrowHeader = portraitOrient && W - inset.left - inset.right < 384;
    this.compact = compact;

    const ctx: LayoutCtx = {
      H,
      W,
      compact,
      cx: W / 2,
      inset,
      iy: 8 + inset.top,
      left: 8 + inset.left,
      narrowHeader,
      portraitOrient,
    };

    this.layoutWidgetForms(compact);
    const stripX = this.layoutMinimap(ctx);
    this.layoutInfoStrip(ctx, stripX);
    this.layoutUiButtons(ctx, stripX);
    this.layoutScore(ctx, stripX);
    const dock = compact ? this.layoutCompactDock(ctx) : this.layoutDesktopDock(ctx);
    this.hpTrack?.setPosition(this.hpBar.x, this.hpBar.y).setSize(this.barW, this.hpBar.height);
    this.fitPortrait();
    this.placeDock(dock, compact);
    this.layoutOverlays(ctx);
    this.banner.layout();
    this.layoutAbilityGuide();
  };

  private layoutWidgetForms(compact: boolean) {
    this.heroName?.setVisible(!compact);
    this.heroRole?.setVisible(!compact);

    for (const s of this.slots) {
      s.panel.setVisible(!compact);
      s.box.setVisible(!compact);
      s.circle.setVisible(compact);

      if (compact) {
        s.cd.setVisible(false);
      } else {
        s.cdCircle.setVisible(false);
      }

      for (const pp of s.pips) {
        pp.setVisible(!compact);
      }

      s.keyLabel.setFontSize(compact ? 11 : 14);
      s.icon.setDisplaySize(compact ? 32 : 50, compact ? 32 : 50);
    }

    this.dashPanel.setVisible(!compact);
    this.dashBox.setVisible(!compact);
    this.dashCircle.setVisible(compact);

    if (compact) {
      this.dashCd.setVisible(false);
    } else {
      this.dashCdCircle.setVisible(false);
    }

    this.dashLabel.setText(this.dashLabelText(compact)).setFontSize(compact ? 20 : 11);

    this.barPanel.setVisible(true);
  }

  private dashLabelText(compact: boolean) {
    if (compact) {
      return "⚡";
    }

    return this.touchUi ? "⚡\ndash" : "SPACE\ndash";
  }

  private layoutMinimap({ W, H, inset, compact, narrowHeader }: LayoutCtx) {
    let mapK = compact ? 0.5 : 1;

    if (narrowHeader) {
      mapK = Math.max(72, Math.min(96, W - inset.left - inset.right - 224)) / MINIMAP_SIZE;
    }

    this.mapW = Math.round(MINIMAP_SIZE * mapK);
    this.mapH = Math.round(MINIMAP_H * mapK);
    this.mapScale = this.mapW / WORLD.width;

    if (compact) {
      this.mapX = 14 + inset.left;
      this.mapY = 14 + inset.top;
    } else {
      this.mapX = W - this.mapW - 22;
      this.mapY = H - this.mapH - 22 - inset.bottom;
    }

    this.mapHit.setPosition(this.mapX, this.mapY).setScale(mapK);

    this.mapFrame
      .setPosition(this.mapX - 12, this.mapY - 12)
      .setSize(this.mapW + 24, this.mapH + 24);

    this.drawMapTerrain();
    this.mapNextRedrawAt = 0;

    return this.mapX + this.mapW + 22;
  }

  private layoutInfoStrip(ctx: LayoutCtx, stripX: number) {
    const { compact, portraitOrient, narrowHeader, left, iy } = ctx;
    this.goldText.setFontSize(goldFontSize(compact, portraitOrient));
    this.clockText.setFontSize(compact ? 11 : 14).setOrigin(0, 0);
    this.kdaText.setFontSize(compact ? 11 : 13);

    if (compact && portraitOrient) {
      this.infoPanel.setPosition(stripX, iy).setSize(132, 40);
      this.goldText.setPosition(stripX + 16, iy + 6);
      this.clockText.setPosition(stripX + (narrowHeader ? 16 : 84), iy + (narrowHeader ? 20 : 7));
      this.kdaText.setPosition(stripX + (narrowHeader ? 56 : 16), iy + 20);
    } else if (compact) {
      this.infoPanel.setPosition(stripX, iy).setSize(220, 30);
      this.goldText.setPosition(stripX + 12, iy + 6);
      this.clockText.setPosition(stripX + 80, iy + 8);
      this.kdaText.setPosition(stripX + 134, iy + 8);
    } else {
      this.infoPanel.setPosition(left, iy).setSize(INFO_W, INFO_H);
      this.goldText.setPosition(left + 16, iy + 12);
      this.clockText.setOrigin(1, 0).setPosition(left + INFO_W - 16, iy + 14);
      this.kdaText.setPosition(left + 16, iy + 38);
      this.infoRule.setPosition(left + 16, iy + ACTION_ROW_TOP - 4).setSize(INFO_W - 32, 1);
    }

    this.infoRule.setVisible(!compact);
    this.apText.setVisible(!compact).setOrigin(0.5, 1).setColor("#fff0bf").setStroke("#30291d", 3);
    this.layoutObjectiveText(ctx, stripX);
  }

  private layoutObjectiveText(ctx: LayoutCtx, stripX: number) {
    const { W, cx, inset, compact, portraitOrient, narrowHeader, iy } = ctx;

    if (!this.objectiveText) {
      return;
    }

    if (compact) {
      this.objectiveText
        .setPosition(stripX, iy + (portraitOrient ? 88 : 78))
        .setOrigin(0, 0)
        .setFontSize(11)
        .setWordWrapWidth(W - stripX - inset.right - (narrowHeader ? 66 : 12));
    } else {
      this.objectiveText
        .setPosition(cx, 68)
        .setOrigin(0.5, 0)
        .setFontSize(13)
        .setWordWrapWidth(420);
    }
  }

  private layoutUiButtons(ctx: LayoutCtx, stripX: number) {
    const { compact, portraitOrient, narrowHeader, left, iy } = ctx;

    for (const [i, b] of this.uiButtons.entries()) {
      b.zone.setVisible(!compact);
      b.img.setVisible(compact);
      b.keyTxt.setVisible(!compact);
      b.txt.setText(compact ? b.glyph : b.word).setFontSize(compact ? 17 : 12);

      if (compact) {
        const bx = stripX + (narrowHeader ? 22 + i * 44 : 20 + i * 46);
        const by = iy + (portraitOrient ? 62 : 52);
        b.img.setPosition(bx, by);
        b.txt.setOrigin(0.5).setPosition(bx, by - 1);
      } else {
        b.txt.setOrigin(0.5, 0);
      }
    }

    if (compact) {
      return;
    }

    const cellWidth = (b: (typeof this.uiButtons)[number]) =>
      Math.max(b.txt.width, b.keyTxt.width) + ACTION_CELL_PAD;

    const rowWidth = INFO_W - 2 * INFO_PAD;
    const used = this.uiButtons.reduce((sum, b) => sum + cellWidth(b), GUIDE_CELL_W);
    const gap = Math.max(0, (rowWidth - used) / this.uiButtons.length);
    const rowTop = iy + ACTION_ROW_TOP;
    let x = left + INFO_PAD;

    for (const b of this.uiButtons) {
      const w = cellWidth(b);
      const cx = x + w / 2;
      b.zone.setPosition(cx, rowTop + ACTION_ROW_H / 2).setSize(w, ACTION_ROW_H);
      b.txt.setPosition(cx, rowTop + 5);
      b.keyTxt.setPosition(cx, rowTop + 20);
      x += w + gap;
    }

    this.guideCell = { w: GUIDE_CELL_W, x, y: rowTop };
  }

  private layoutScore({ W, cx, inset, compact, portraitOrient }: LayoutCtx, stripX: number) {
    this.scoreRibbon.setVisible(!compact);
    this.scorePanel.setVisible(compact);
    this.enemyScore?.setVisible(!compact).setPosition(cx + 53, 17);
    this.teamScore.setFontStyle("bold");

    if (compact) {
      this.teamScore.setFontSize(portraitOrient ? 11 : 13);
      const sx = portraitOrient ? W - 40 - inset.right : Math.max(cx, stripX + 220 + 60);
      this.scorePanel
        .setPosition(sx, 6 + inset.top)
        .setDisplaySize(portraitOrient ? 64 : 100, portraitOrient ? 26 : 30);
      this.teamScore.setPosition(sx, (portraitOrient ? 12 : 13) + inset.top);
    } else {
      this.teamScore.setFontSize(23);
      this.scoreRibbon.setPosition(cx, 4).setSize(252, 60);
      this.teamScore.setPosition(cx - 53, 17);
    }
  }

  private layoutCompactDock({ W, H, inset, portraitOrient }: LayoutCtx) {
    const usableWidth = W - inset.left - inset.right;
    const liftVitals = portraitOrient && usableWidth < (this.touchUi ? 520 : 390);
    const bLeft = 14 + inset.left;
    const bBot = H - 12 - inset.bottom - (liftVitals ? 132 : 0);
    this.barW = portraitOrient ? Math.max(96, Math.min(124, usableWidth - 210)) : 170;
    this.portraitSize = 34;
    this.barPanel.setPosition(bLeft + (this.barW + 46) / 2, bBot - 24).setSize(this.barW + 60, 50);
    this.portrait.setPosition(bLeft + 19, bBot - 24);
    this.portraitFrame?.setPosition(bLeft + 19, bBot - 24).setDisplaySize(40, 44);
    const barX = bLeft + 44;
    this.hpBar.setPosition(barX, bBot - 24);
    this.hpBar.height = 18;
    this.hpText.setPosition(barX + this.barW / 2, bBot - 24).setFontSize(12);

    const touch = this.touchUi;
    const ax = W - (touch ? 74 : 40) - inset.right;
    const ay = H - (touch ? 74 : 40) - inset.bottom;
    const arcRadius = touch ? 124 : 112;
    const slotPos: { x: number; y: number }[] = [];

    for (let i = 0; i < this.slots.length; i += 1) {
      const phi = (ARC_START_DEG + (i * ARC_SPAN_DEG) / (this.slots.length - 1)) * DEG;
      slotPos.push({ x: ax - arcRadius * Math.sin(phi), y: ay - arcRadius * Math.cos(phi) });
    }

    if (!touch) {
      return { dashPos: { x: ax, y: ay }, slotPos } satisfies DockLayout;
    }

    this.fireCircle?.setPosition(ax, ay);
    this.fireGlyph?.setPosition(ax, ay);
    const dashPos = { x: ax - arcRadius - 66, y: Math.min(ay + 18, H - 34 - inset.bottom) };
    this.clusterAt = { r: arcRadius + 44, x: ax, y: ay };

    return { dashPos, slotPos } satisfies DockLayout;
  }

  private layoutDesktopDock({ H, inset }: LayoutCtx) {
    const dockLeft = Math.min((this.scale.width - 642) / 2, this.mapX - 668);
    const baseY = H - 54 - inset.bottom;
    this.barW = 184;
    this.portraitSize = 62;
    this.barPanel.setPosition(dockLeft + 321, baseY).setSize(642, 92);
    this.portrait.setPosition(dockLeft + 43, baseY - 2);
    this.portraitFrame?.setPosition(dockLeft + 43, baseY).setDisplaySize(76, 76);

    const barX = dockLeft + 88;
    this.heroName?.setPosition(barX, baseY - 23);
    this.heroRole?.setPosition(barX, baseY + 23);
    this.hpBar.setPosition(barX, baseY + 2);
    this.hpBar.height = 20;
    this.hpText.setPosition(barX + this.barW / 2, baseY + 2).setFontSize(13);

    const startX = dockLeft + 386;
    const slotPos: { x: number; y: number }[] = [];

    for (let i = 0; i < this.slots.length; i += 1) {
      slotPos.push({ x: startX + i * 68, y: baseY });
    }

    this.apText.setPosition(startX + 102, baseY - 48).setFontSize(13);

    return { dashPos: { x: dockLeft + 318, y: baseY }, slotPos };
  }

  private placeDock({ dashPos, slotPos }: DockLayout, compact: boolean) {
    this.dashPanel.setPosition(dashPos.x, dashPos.y);
    this.dashBox.setPosition(dashPos.x, dashPos.y);
    this.dashCircle.setPosition(dashPos.x, dashPos.y);
    this.dashCdCircle.setPosition(dashPos.x, dashPos.y);
    this.dashLabel.setPosition(dashPos.x, dashPos.y);
    this.dashCd.setPosition(dashPos.x, dashPos.y + 29);

    for (const [i, s] of this.slots.entries()) {
      const p = slotPos[i];

      if (!p) {
        continue;
      }

      s.panel.setPosition(p.x, p.y);
      s.box.setPosition(p.x, p.y);
      s.circle.setPosition(p.x, p.y);
      s.cdCircle.setPosition(p.x, p.y);
      s.icon.setPosition(p.x, p.y);
      s.cd.setPosition(p.x, p.y + 29);
      s.cdText.setPosition(p.x, p.y);
      s.keyLabel.setPosition(p.x - (compact ? 17 : 26), p.y - (compact ? 26 : 27));

      for (const [j, pp] of s.pips.entries()) {
        pp.setPosition(p.x - 16 + j * 11, p.y + 22);
      }
    }
  }

  private layoutOverlays({ W, H, cx, compact }: LayoutCtx) {
    this.shop.setPosition(cx, H / 2);
    this.shop.setScale(Math.min(1, (W - 20) / 430, (H - 20) / Math.max(1, this.shopPanelH)));

    const respawnY = compact ? Math.max(H / 2 - 120, H * 0.45) : H / 2 - 120;
    this.respawnText.setPosition(cx, respawnY).setFontSize(compact ? 28 : 42);
    this.respawnTipText
      ?.setPosition(cx, respawnY + (compact ? 30 : 40))
      .setFontSize(compact ? 13 : 15)
      .setWordWrapWidth(Math.min(480, W - 32));

    this.danger.setSize(W, H).setPosition(0, 0);

    this.hurtEdge.setDisplaySize(W, H);

    if (this.vignette) {
      this.vignette.setDisplaySize(W, H).setPosition(0, 0);
    }
  }

  private fitPortrait() {
    const me = this.gs.player;

    if (!me?.hero) {
      return;
    }

    const texture = heroPortrait(me.hero.defId, me.team);

    if (!this.textures.exists(texture)) {
      return;
    }

    this.portrait.setTexture(texture).setDisplaySize(this.portraitSize, this.portraitSize);
  }

  override update(_t: number, delta: number) {
    const result = this.gs.matchResult;

    if (result) {
      this.resultDelay -= delta;

      if (this.resultDelay > 0 && !reducedMotion()) {
        return;
      }

      if (!this.result || this.result.canReplay !== this.gs.canReplay) {
        this.buildResult(result);
      }

      this.gs.drainFeed();

      return;
    }

    if (this.shopOpen && this.gs?.player?.alive !== true) {
      this.toggleShop();
    }

    this.updateAmbientWidgets(delta);

    const me = this.gs?.player;
    const world = this.gs?.worldRef;

    if (!me?.hero) {
      return;
    }

    const h = me.hero;
    this.updateTopLeft(h, world);

    this.updateDash(me, h, world);

    this.updatePortraitAndBars(me, h);
    const def = HERO_BY_ID[h.defId];

    for (const s of this.slots) {
      const ad = def?.abilities[s.key];

      if (ad) {
        this.updateAbilitySlot(s, ad, me, h, world);
      }
    }

    if (this.shopOpen) {
      this.updateArmory(h);
      this.updateShopReach(me);
    }

    this.updateRespawn(me, h, world);
    this.drawPad();
  }

  private updateAmbientWidgets(delta: number) {
    this.guide?.refresh();
    this.updateGuidance();
    this.pollPad();
    this.updateMinimap();
    this.updateFeed();
    this.banner.setStatus(this.gs.connectionNotice);
    this.banner.update(Math.min(delta, 100), this.time.now);

    if (this.boardOpen && this.time.now >= this.boardNextRenderAt) {
      this.boardNextRenderAt = this.time.now + 250;
      this.renderBoard();
    }

    const wRef = this.gs?.worldRef;

    this.updateTeamScore(wRef);

    this.updateDangerPulse();
    this.updateHurtEdge();
  }

  private updateTeamScore(wRef: World) {
    let rk = 0;
    let dk = 0;

    for (const u of wRef.units.values()) {
      if (u.kind !== "hero" || !u.hero) {
        continue;
      }

      if (u.team === "radiant") {
        rk += u.hero.kills;
      } else {
        dk += u.hero.kills;
      }
    }

    this.teamScore.setText(this.compact ? `${rk}  –  ${dk}` : String(rk));
    this.enemyScore?.setText(String(dk));
  }

  private updateHurtEdge() {
    const age = this.time.now - this.gs.hurt.at;
    const left = Math.max(0, 1 - age / HURT_EDGE_MS);
    const peak = reducedMotion() ? 0.4 : 0.85;
    this.hurtEdge.setAlpha(this.gs.hurt.weight * peak * left * left);
  }

  private updateDangerPulse() {
    const p = this.gs?.player;
    const pct = p && p.alive && p.maxHp > 0 ? p.hp / p.maxHp : 1;

    if (pct >= 0.3) {
      this.danger.setAlpha(0);

      return;
    }

    const pulse = reducedMotion() ? 1 : 0.55 + 0.45 * Math.sin(this.time.now / 170);
    this.danger.setAlpha(0.18 * (1 - pct / 0.3) * pulse);
  }

  private updateTopLeft(h: HeroState, world: World) {
    this.goldText.setText(`◈  ${Math.floor(h.gold)}`);
    const mins = Math.floor(world.gameTime / 60);
    const secs = Math.floor(world.gameTime % 60);
    this.clockText.setText(
      `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`,
    );
    this.kdaText.setText(`KDA ${h.kills}/${h.deaths}/${h.assists}`);
    this.apText.setText(this.siegeHint(h, world));
  }

  private siegeHint(h: HeroState, world: World) {
    const me = this.gs.player;
    const might = me?.statuses.find((st) => st.kind === "might");

    if (might && might.kind === "might") {
      return `⚔ Might +${might.pct}% · ${Math.ceil((might.until - world.now) / 1000)}s`;
    }

    const affordable = UPGRADES.some((u) => {
      const next = u.costs[h.upgrades[u.id]];

      return next !== undefined && h.gold >= next;
    });

    if (!affordable) {
      return "";
    }

    return this.touchUi
      ? "🛒 Armory upgrade ready (at base)"
      : "🛒 Armory upgrade ready (V at base)";
  }

  private updateDash(me: Unit, h: HeroState, world: World) {
    const left = Math.max(0, (h.dashReadyAt - world.now) / 1000);
    const cooling = left > 0;
    const availability = actionAvailability(me, world.now, { kind: "dash" });
    const blocked = availability.kind === "blocked" && availability.reason !== "cooldown";
    const stroke = blocked || cooling ? 0xb3_94_60 : 0x64_d4_e4;

    if (this.compact) {
      this.dashCd.setVisible(false);
      this.dashCdCircle.setVisible(cooling || blocked);
      this.dashCircle.setStrokeStyle(2, stroke);
    } else {
      this.dashCdCircle.setVisible(false);
      this.dashCd.setVisible(cooling || blocked);
      this.dashCd.height = 58 * (blocked ? 1 : Math.min(1, left / 5));
      this.dashBox.setStrokeStyle(2, stroke);
    }

    const label =
      blocked && availability.kind === "blocked" ? AVAILABILITY_LABEL[availability.reason] : null;

    if (label !== null && label !== "") {
      this.dashLabel.setText(`${label}${cooling ? `\n${Math.ceil(left)}s` : ""}`).setFontSize(11);
    } else {
      this.dashLabel.setText(this.dashLabelText(this.compact)).setFontSize(this.compact ? 20 : 11);
    }

    const labelColor = label !== null && label !== "" ? "#ffe8b0" : "#84f4fa";

    if (this.dashLabel.style.color !== labelColor) {
      this.dashLabel.setColor(labelColor);
    }
  }

  private updatePortraitAndBars(me: Unit, h: HeroState) {
    const hero = HERO_BY_ID[h.defId];
    this.heroName?.setText(hero?.name ?? h.defId);
    this.heroRole?.setText(hero?.role.toUpperCase() ?? "");
    const portrait = heroPortrait(h.defId, me.team);

    if (this.portrait.texture.key !== portrait) {
      this.fitPortrait();
    }

    const hpPct = Math.max(0, me.hp / me.maxHp);
    this.hpBar.width = this.barW * hpPct;
    this.hpText.setText(`${Math.ceil(Math.max(0, me.hp))} / ${Math.round(me.maxHp)}`);
  }

  private slotVeil(s: Slot, on: boolean, frac: number, color: number, alpha: number) {
    if (this.compact) {
      s.cd.setVisible(false);
      s.cdCircle.setVisible(on).setFillStyle(color, alpha);
    } else {
      s.cdCircle.setVisible(false);
      s.cd.setVisible(on).setFillStyle(color, on ? alpha : 0);
      s.cd.height = 58 * frac;
    }
  }

  private updateAbilitySlot(s: Slot, ad: AbilityDef, me: Unit, h: HeroState, world: World) {
    const slot = h.abilities[s.key];
    const { rank } = slot;
    const iconFrame = abilityIconFrame(ad.effect);

    if (iconFrame !== null && this.textures.exists("spell-icons")) {
      if (s.iconFrame !== iconFrame) {
        s.iconFrame = iconFrame;
        const sz = this.compact ? 32 : 50;
        s.icon.setTexture("spell-icons", iconFrame).setDisplaySize(sz, sz);
      }

      s.icon.setVisible(true);
    }

    for (const [j, p] of s.pips.entries()) {
      p.setFillStyle(j < rank ? 0xff_e1_4a : 0x39_45_6a);
    }

    const cdLeft = Math.max(0, (slot.readyAt - world.now) / 1000);
    const cdTotal = rank > 0 ? valAt(ad.cooldown, rank) : 1;
    const cue: SlotCue = { cdLeft, cdTotal, fontSize: 20, label: "" };
    this.paintAbilityState(s, rank, cue);
    this.paintAbilityBlock(s, me, h, world, cue);
    s.cdText.setFontSize(cue.fontSize).setText(cue.label);

    const underKey = s.keyLabel.y + s.keyLabel.height + s.cdText.height / 2 - SLOT_TEXT_STROKE;
    s.cdText.setY(cue.label.includes("\n") ? Math.max(s.icon.y, underKey) : s.icon.y);
  }

  private paintAbilityState(s: Slot, rank: number, cue: SlotCue) {
    if (rank <= 0) {
      this.slotVeil(s, true, 1, 0x00_00_00, 0.6);
      s.icon.setAlpha(0.32);
      slotStroke(s, 2, 0x6b_55_30);
    } else if (cue.cdLeft > 0) {
      this.slotVeil(s, true, Math.min(1, cue.cdLeft / cue.cdTotal), 0x00_00_00, 0.6);
      cue.label = cue.cdLeft >= 1 ? `${Math.ceil(cue.cdLeft)}` : "";
      s.icon.setAlpha(0.4);
      slotStroke(s, 2, 0xb3_94_60);
    } else {
      this.slotVeil(s, false, 0, 0x00_00_00, 0);
      s.icon.setAlpha(1);
      slotStroke(s, 3, 0x6c_e4_ce);
    }
  }

  private paintAbilityBlock(s: Slot, me: Unit, h: HeroState, world: World, cue: SlotCue) {
    const { cdLeft, cdTotal } = cue;
    const availability = actionAvailability(me, world.now, { key: s.key, kind: "ability" });

    if (
      availability.kind === "blocked" &&
      availability.reason !== "cooldown" &&
      availability.reason !== "unlearned"
    ) {
      const passive = availability.reason === "passive";
      const cooling = cdLeft > 0;
      this.slotVeil(
        s,
        cooling || !passive,
        cooling ? Math.min(1, cdLeft / cdTotal) : 1,
        0x00_00_00,
        0.6,
      );
      cue.label = `${AVAILABILITY_LABEL[availability.reason]}${cooling ? `\n${Math.ceil(cdLeft)}s` : ""}`;
      cue.fontSize = this.compact ? 9 : 10;
      s.icon.setAlpha(passive ? 0.8 : 0.35);
      slotStroke(s, 2, passive ? 0xb3_94_60 : 0xa6_6c_58);
    } else if (me.alive && h.channel?.key === s.key && h.channel.until > world.now) {
      cue.label = `CHANNEL${cdLeft > 0 ? `\nCD ${Math.ceil(cdLeft)}s` : ""}`;
      cue.fontSize = this.compact ? 9 : 10;
      slotStroke(s, 2, 0x81_bd_d4);
    }
  }

  private updateShopReach(me: Unit) {
    const home = BASES[me.team];
    const away = Math.hypot(me.x - home.fountain.x, me.y - home.fountain.y) > home.shopRadius;
    const text = away ? "Return to base to buy  ·  B walks home" : this.shopSubText;
    const color = away ? "#ff9e89" : "#c1d9de";

    if (this.shopSub && this.shopSub.text !== text) {
      this.shopSub.setText(text).setColor(color);
    }
  }

  private updateArmory(h: HeroState) {
    this.shopGold?.setText(`◈${Math.floor(h.gold)}`);

    for (const r of this.shopRows) {
      if (!isUpgradeId(r.id)) {
        continue;
      }

      const def = UPGRADE_BY_ID[r.id];
      const tier = h.upgrades[r.id];
      const next = def.costs[tier];
      const color = shopCostColor(next === undefined, next !== undefined && h.gold >= next);

      if (r.cost.style.color !== color) {
        r.cost.setColor(color);
      }

      r.cost.setText(next === undefined ? "MAX" : `${next}`);
      r.pips.setText("◆".repeat(tier) + "◇".repeat(def.costs.length - tier));
    }
  }

  private updateRespawn(me: Unit, h: HeroState, world: World) {
    if (!me.alive && h.respawnAt > 0) {
      const left = Math.ceil((h.respawnAt - world.now) / 1000);
      this.respawnText.setVisible(true).setText(`Respawning in ${left}s`);
    } else {
      this.respawnText.setVisible(false);
    }
  }
}
