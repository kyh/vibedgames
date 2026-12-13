import type Phaser from "phaser";
import { Scene, Scenes } from "phaser";
import { createSoundToggle, watchControlContext } from "@repo/embed";
import { PhysicalGamepad } from "@vibedgames/gamepad";
import { FARM_SEED } from "../config.ts";
import { clearSave, loadSave } from "../systems/save.ts";
import { Sound } from "../render/audio.ts";
import { buildControlsCard } from "../render/controls-card.ts";
import { drawTitleFarm } from "../render/title-farm.ts";

const button = (
  scene: Scene,
  label: string,
  icon: string,
  primary: boolean,
  action: () => void,
  detail?: string,
) => {
  const root = scene.add.container(0, 0);
  const bg = scene.add.graphics();

  const plank = (fill: number, inset: number, dy: number) => {
    const x = -142 + inset;
    const y = -29 + inset + dy;
    bg.fillStyle(fill);
    bg.fillRect(x + 6, y, 272 - 2 * inset, 58 - 2 * inset);
    bg.fillRect(x, y + 6, 284 - 2 * inset, 46 - 2 * inset);
    bg.fillRect(x + 3, y + 3, 278 - 2 * inset, 52 - 2 * inset);
  };

  plank(0x4b_2b_23, 0, 5);
  plank(0x4b_2b_23, 0, 0);
  plank(0xbb_69_31, 3, 1);
  plank(0xff_dc_87, 4, 0);
  plank(0x88_49_2b, 6, 0);
  plank(primary ? 0xff_cd_5c : 0xff_ec_b8, 8, 0);
  bg.fillStyle(0xff_f8_d2, 0.8);
  bg.fillRect(-130, -21, 260, 3);

  const txt = scene.add
    .text(0, detail === undefined ? 0 : -8, label, {
      color: "#502b20",
      fontFamily: "Georgia, serif",
      fontSize: detail === undefined ? 24 : 21,
      fontStyle: "bold",
    })
    .setOrigin(0.5);

  root.add([bg, scene.add.image(-105, -1, icon).setScale(2), txt]);

  if (detail !== undefined) {
    root.add(
      scene.add
        .text(0, 12, detail, {
          color: "#613c29",
          fontFamily: "monospace",
          fontSize: 14,
          fontStyle: "bold",
        })
        .setOrigin(0.5),
    );
  }

  bg.fillStyle(0x84_48_27);

  for (let i = 0; i < 4; i += 1) {
    bg.fillRect(105 + i * 3, -9 + i * 2, 4, 18 - i * 4);
  }

  const zone = scene.add.zone(0, 0, 284, 58).setInteractive({ useHandCursor: true });
  root.add(zone);
  zone.on("pointerover", () => {
    bg.setY(-2);
    txt.setY(detail === undefined ? -2 : -10);
  });
  zone.on("pointerout", () => {
    bg.setY(0);
    txt.setY(detail === undefined ? 0 : -8);
  });
  zone.on("pointerdown", () => {
    Sound.resume();
    Sound.click();
    action();
  });

  return root;
};

type Dialog = "help" | "choose" | "new" | "private";

export class TitleScene extends Scene {
  private readonly pad = new PhysicalGamepad();
  private canContinue = false;
  private dialog: Phaser.GameObjects.Container | null = null;
  private dialogKind: Dialog = "help";

  constructor() {
    super("Title");
  }

  create() {
    document.querySelector("#veil")?.classList.add("hidden");

    const soundToggle = createSoundToggle(document.body, {
      className: "farm-sound",
      mute: {
        get: () => Sound.muted,
        set: (muted) => {
          Sound.setMuted(muted);
        },
      },
    });

    const saved = loadSave();
    this.canContinue = saved !== null;

    const mode =
      Boolean(saved?.privateFarm) || (saved !== null && saved.seed !== FARM_SEED)
        ? "Solo"
        : "Shared";

    const fresh =
      saved === null
        ? this.newChoice("new")
        : button(this, "New Farm", "crop-carrot-icon", false, () => {
            this.showDialog("choose");
          });

    const resume =
      saved === null
        ? null
        : button(
            this,
            "Continue",
            "crop-sunflower-icon",
            true,
            () => {
              this.confirm();
            },
            `${mode} · Day ${saved.day}`,
          );

    const how = button(this, "How to Play", "ui-water", false, () => {
      this.showDialog();
    });

    const choices = resume ? [resume, fresh, how] : [fresh, this.newChoice("private"), how];
    let release: (() => void) | undefined;

    const layout = () => {
      const { width: w, height: h } = this.scale;

      if (w <= 0 || h <= 0) {
        return;
      }

      release?.();
      const portrait = w < h;
      const compact = h < 500 && !portrait;
      const landscapeHeight = compact ? 0.394 : 0.3;
      const height = portrait ? 0.235 : landscapeHeight;
      const scale = Math.min(1.2, w / 342, (h * height) / (choices.length * 70));
      const landscape = compact ? 0.49 : 0.536;
      const mid = h * (portrait ? Math.min(0.465, 0.39 + 0.2 * (w / h - 0.46)) : landscape);
      const menuTop = mid - scale * 35 * choices.length;
      release = drawTitleFarm(this, w, h, menuTop);

      for (const [i, choice] of choices.entries()) {
        choice
          .setScale(scale)
          .setPosition(w / 2, mid + scale * 70 * (i - (choices.length - 1) / 2));
      }

      if (this.dialog) {
        this.showDialog(this.dialogKind);
      }
    };

    this.input.keyboard?.on("keydown-N", () => {
      this.startNew("new");
    });
    this.input.keyboard?.on("keydown-S", () => {
      this.startNew("private");
    });
    this.input.keyboard?.on("keydown-ENTER", () => {
      this.confirm();
    });
    this.input.keyboard?.on("keydown-H", () => {
      if (this.dialog) {
        this.closeDialog();
      } else {
        this.showDialog();
      }
    });
    this.input.keyboard?.on("keydown-ESC", () => {
      this.closeDialog();
    });
    this.input.keyboard?.on("keydown-Y", () => {
      this.confirmReset();
    });

    if (saved !== null) {
      this.input.keyboard?.on("keydown-C", () => {
        this.confirm();
      });
    }

    this.scale.on("resize", layout);

    const unwatch = watchControlContext(() => {
      if (this.dialog) {
        this.showDialog(this.dialogKind);
      }
    });

    this.events.once(Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", layout);
      unwatch();
      soundToggle.destroy();
      this.dialog = null;
      this.dialogKind = "help";
      release?.();
    });
    layout();
  }

  override update() {
    this.pad.update();

    if (this.pad.justPressed("a")) {
      this.confirm();
    }

    if (this.pad.justPressed("x")) {
      this.startNew("private");
    }

    if (this.pad.justPressed("y")) {
      this.confirmReset();
    }

    if (this.pad.justPressed("b")) {
      this.closeDialog();
    }
  }

  private confirm() {
    if (this.dialogKind === "choose") {
      this.startNew("new");
    } else if (this.dialog) {
      this.closeDialog();
    } else if (this.canContinue) {
      this.scene.start("Game", { mode: "continue" });
    } else {
      this.startNew("new");
    }
  }
  private newChoice(mode: "new" | "private") {
    const shared = mode === "new";

    return button(
      this,
      shared ? "Shared Farm" : "Solo Farm",
      shared ? "crop-carrot-icon" : "crop-sunflower-icon",
      shared,
      () => {
        this.startNew(mode);
      },
      shared ? "Host’s farm & clock" : "On this device only",
    );
  }

  private startNew(mode: "new" | "private") {
    if (this.dialog && this.dialogKind !== "choose") {
      return;
    }

    if (this.canContinue) {
      this.showDialog(mode);

      return;
    }

    this.replaceFarm(mode);
  }
  private confirmReset() {
    if (this.dialogKind === "new" || this.dialogKind === "private") {
      this.replaceFarm(this.dialogKind);
    }
  }
  private replaceFarm(mode: "new" | "private") {
    this.closeDialog();
    clearSave();
    this.scene.start("Game", { mode });
  }
  private closeDialog() {
    this.dialog?.destroy();
    this.dialog = null;
    this.dialogKind = "help";
  }
  private showDialog(kind: Dialog = "help") {
    this.closeDialog();
    this.dialogKind = kind;
    const reset = kind === "new" || kind === "private";
    const mode = kind === "new" ? "shared" : "solo";
    const choose = kind === "choose";
    const { width: w, height: h } = this.scale;
    const box = this.add.container(w / 2, h / 2).setDepth(5);
    this.dialog = box;
    const bg = this.add.rectangle(0, 0, w, h, 0x24_24_33, 0.76).setInteractive();
    bg.on("pointerdown", () => {
      this.closeDialog();
    });
    const width = Math.min(kind === "help" ? 840 : 420, w - 24);
    const panelHeight = choose ? 346 : 452;
    const height = Math.min(reset ? 272 : panelHeight, h - 24);
    const heading = choose ? "New Farm" : "How to Play";

    const helpText = choose
      ? "One save slot on this device. Choose how you want to play."
      : "Till a plot, plant seeds and water daily. Sleep at the farmhouse.";

    const panel = this.add
      .rectangle(0, 0, width, height, 0x65_3a_24)
      .setStrokeStyle(4, 0xff_d7_86)
      .setInteractive();

    const header = this.add
      .text(0, -height / 2 + 28, reset ? "Replace your farm?" : heading, {
        color: "#ffedbd",
        fontFamily: "Georgia, serif",
        fontSize: 25,
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    const hint = this.add
      .text(
        0,
        -height / 2 + 63,
        reset ? `Starting a ${mode} farm will erase your save. This cannot be undone.` : helpText,
        {
          align: "center",
          color: "#ffedbd",
          fontFamily: "monospace",
          fontSize: 14,
          wordWrap: { width: width - 26 },
        },
      )
      .setOrigin(0.5);

    if (choose) {
      const scale = Math.min(1, (width - 24) / 284, (height - 100) / 218);
      box.add([bg, panel, header, hint]);

      const options = [
        this.newChoice("new"),
        this.newChoice("private"),
        button(this, "Back", "ui-water", false, () => {
          this.closeDialog();
        }),
      ];

      for (const [i, choice] of options.entries()) {
        box.add(choice.setScale(scale).setY(height / 2 - (189 - 71 * i) * scale));
      }

      return;
    }

    if (reset) {
      const scale = Math.min(1, (width - 24) / 284, (height - 100) / 145);

      const keep = button(this, "Keep Farm", "crop-sunflower-icon", true, () => {
        this.closeDialog();
      })
        .setScale(scale)
        .setY(height / 2 - 118 * scale);

      const erase = button(this, "Start Over", "crop-carrot-icon", false, () => {
        this.replaceFarm(kind);
      })
        .setScale(scale)
        .setY(height / 2 - 48 * scale);

      box.add([bg, panel, header, hint, keep, erase]);

      return;
    }

    const back = button(this, "Back", "crop-sunflower-icon", false, () => {
      this.closeDialog();
    })
      .setScale(0.8)
      .setY(height / 2 - 39);

    box.add([bg, panel, header, hint, back]);
    const maxWidth = width - 25;
    const maxHeight = height - 174;
    const card = buildControlsCard(this, { maxHeight, maxWidth });

    if (card) {
      box.add(
        card.container
          .setScale(Math.min(1.2, maxWidth / card.width, maxHeight / card.height))
          .setY(12),
      );
    }
  }
}
