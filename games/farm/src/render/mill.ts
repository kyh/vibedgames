import type Phaser from "phaser";
import { DEPTH, TILE } from "../config";
import { itemIcon, itemName } from "../data/items";
import { hearts } from "../data/npcs";
import { visitHint } from "../systems/lantern-visits";
import { REQUESTS } from "../systems/requests";
import { MILL, BAKES, available, bake, energyGain } from "../systems/mill";
import type { Bake, Serve } from "../systems/mill";
import { store } from "../systems/store";
import type { GameScene } from "../scenes/game-scene";
import { Sound } from "./audio";

// The two existing mill supports carry a striped awning and a bread sign.
// Keep the entire counter inside their solid footprint.
export const millStand = (game: GameScene) => {
  const left = MILL.x * TILE;
  const top = MILL.y * TILE;
  const g = game.add.graphics({ x: left, y: top }).setDepth(DEPTH.entityBase + top + TILE + 0.1);
  const block = (x: number, y: number, w: number, h: number, color: number) =>
    g.fillStyle(color).fillRect(x, y, w, h);
  block(0, 0, 32, 16, 0x4d_2a_29);
  block(1, 1, 30, 13, 0x76_42_35);
  block(1, 11, 30, 3, 0xb9_65_36);
  block(0, 10, 32, 1, 0xff_c9_6c);
  for (let i = 0; i < 8; i += 1) {
    block(i * 4, 0, 4, 4, i % 2 === 0 ? 0xb8_41_33 : 0xff_c2_6e);
    block(i * 4, 0, 4, 3, i % 2 === 0 ? 0xf4_74_4f : 0xff_f2_ba);
  }
  for (const x of [4, 18]) {
    block(x, 7, 10, 3, 0xca_6e_30);
    block(x + 1, 6, 8, 3, 0xff_b8_43);
    block(x + 2, 5, 6, 2, 0xff_ef_95);
    block(x + 3, 6, 1, 2, 0xd7_84_31);
    block(x + 6, 6, 1, 2, 0xd7_84_31);
  }
  const sign = game.add
    .text(left + TILE, top - 2, "Bakery", {
      backgroundColor: "#482618ed",
      color: "#ffe594",
      fontFamily: "monospace",
      fontSize: 13,
      fontStyle: "bold",
      padding: { x: 6, y: 3 },
    })
    .setOrigin(0.5, 1)
    .setDepth(600_000);
  const update = () => {
    const { tx, ty } = game.feetTile();
    sign
      .setVisible(Math.abs(tx - MILL.x) < 7 && Math.abs(ty - MILL.y) < 8 && !game.uiOpen)
      .setScale(1 / game.cameras.main.zoom);
  };
  update();
  game.events.on("update", update);
  game.events.once("shutdown", () => game.events.off("update", update));
};

type Container = Phaser.GameObjects.Container;
interface Controls {
  button: (x: number, y: number, label: string, color: number, action: () => void) => Container;
  show: (recipe?: Bake) => void;
  close: () => void;
}

const willowHint = (game: GameScene) => {
  if (!game.completedRequests.has("mill")) {
    return "Light the Windmill Fields lantern to invite Willow.";
  }
  if (hearts(store.npcFriendship["willow"] ?? 0) < 1) {
    return "Earn one heart with Willow. She loves foraged mushrooms.";
  }
  const stop = REQUESTS.find((r) => r.id === "mill");
  if (game.npcs.isVisiting("mill")) {
    return "Talk to Willow at the plots today. Bring an empty hand or a tool.";
  }
  return stop ? visitHint(stop, game.day, false) : "Talk to Willow during a mill visit.";
};

// The recipe list shows finished food. The review page shows the actual
// ingredient icons from the farmer’s inventory.
const bakedIcon = (scene: Phaser.Scene, id: Bake["id"], y: number) => {
  if (id === "roast") {
    return scene.add.image(-141, y, "crop-carrot-icon").setScale(1.8);
  }
  const pixelRows =
    id === "loaf"
      ? [
          "    #######    ",
          "  ##wwwwwww##  ",
          " #yyowwoyyywy# ",
          "#yyoyyoyyoyyyw#",
          "#yoyyoyyoyyyyy#",
          "#yyyyyyoyyyyyo#",
          "#ooyyyyyyyyooo#",
          " ##ooooooooo## ",
          "   #########   ",
        ]
      : [
          "        gg    ",
          "       og     ",
          "      o       ",
          "     #ww###   ",
          "   ##wwwwww#  ",
          " ##wwwwwwwwo# ",
          "#wwwwwwowoyo# ",
          "#yyywwyyyyyo# ",
          "#oyyyyyyyyyy# ",
          "#wwwwwwwwwww# ",
          "#yyyyyyyyyyo# ",
          "#ooooooooooo# ",
          " ###########  ",
        ];
  const ink = new Map(
    Object.entries({ "#": 0x52_29_1d, g: 0x55_87_32, o: 0xca_65_28, w: 0xff_f7_d7, y: 0xff_b5_43 }),
  );
  const icon = scene.add.graphics({ x: -156, y: y - pixelRows.length });
  for (const [row, line] of pixelRows.entries()) {
    for (const [col, c] of [...line].entries()) {
      const color = ink.get(c);
      if (color) {
        icon.fillStyle(color).fillRect(col * 2, row * 2, 2, 2);
      }
    }
  }
  return icon;
};

export const MILL_SIZE = { h: 326, w: 348 };
export const millMenu = (
  scene: Phaser.Scene,
  game: GameScene,
  panel: Container,
  controls: Controls,
  recipe?: Bake,
) => {
  const label = (x: number, y: number, value: string, size = 14, color = "#603625", wrap = 310) => {
    const text = scene.add
      .text(x, y, value, {
        align: "center",
        color,
        fontFamily: "monospace",
        fontSize: size,
        fontStyle: "bold",
        wordWrap: { width: wrap },
      })
      .setOrigin(0.5);
    panel.add(text);
    return text;
  };
  if (!recipe) {
    label(0, -96, "Bake to eat or sell", 17);
    for (const [i, order] of BAKES.entries()) {
      const y = -49 + i * 65;
      const locked = order.id === "cake" && !store.lessons.has("willow");
      panel.add(bakedIcon(scene, order.id, y));
      label(-56, y - 10, order.name, 14);
      label(
        -56,
        y + 10,
        locked ? "Willow · 1 heart" : `+${order.energy} energy / ${order.price}g`,
        12,
        "#416338",
      );
      panel.add(
        controls.button(
          87,
          y,
          locked ? "How to learn" : "Review",
          locked ? 0x88_54_2c : 0x38_73_42,
          () => controls.show(order),
        ),
      );
    }
    label(0, 135, "Use harvested crops from either bag.", 12);
    return;
  }
  label(0, -96, recipe.name, 20);
  if (recipe.id === "cake" && !store.lessons.has("willow")) {
    label(0, -39, "Willow’s recipe · 1 heart", 16, "#903741");
    label(0, 32, willowHint(game), 15);
    panel.add(controls.button(0, 116, "Back", 0x88_54_2c, () => controls.show()));
    return;
  }
  label(0, -66, "Ingredients for one batch", 13);
  for (const [i, input] of recipe.ingredients.entries()) {
    const y = -33 + i * 33;
    const { key } = itemIcon(input);
    const count = available(store, input);
    panel.add(scene.add.image(-110, y, key).setScale(1.7));
    label(13, y, `1 ${itemName(input)} · ${count} in bag`, 15, count > 0 ? "#27552b" : "#9b331f");
  }
  const gain = energyGain(store, recipe);
  const note = label(0, 37, "Choose one to use these ingredients.", 13);
  const submit = (serve: Serve) => {
    const error = bake(store, recipe, serve, store.lessons.has("willow"), game.hasPendingClaims());
    if (error) {
      note.setColor("#9b331f").setText(error);
      return;
    }
    controls.close();
    game.save();
    if (serve === "sell") {
      Sound.coins();
    } else {
      Sound.wake();
    }
    game.toast(
      serve === "eat"
        ? `${recipe.name} · +${gain} energy`
        : `${recipe.name} sold · +${recipe.price}g`,
    );
  };
  // Back has initial focus. Both spending actions sit below every Review
  // target so even a double tap cannot spend ingredients.
  panel.add(controls.button(0, 78, "Back", 0x77_50_3a, () => controls.show()));
  panel.add(
    controls.button(
      -78,
      129,
      gain > 0 ? `Eat +${gain}` : "Full energy",
      gain > 0 ? 0x38_73_42 : 0x73_68_57,
      () => submit("eat"),
    ),
  );
  panel.add(controls.button(78, 129, `Sell ${recipe.price}g`, 0x99_50_20, () => submit("sell")));
};
