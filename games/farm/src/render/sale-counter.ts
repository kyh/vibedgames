import type Phaser from "phaser";
import { itemIcon, itemName, sameItem, sellValue } from "../data/items";
import type { SaleLine } from "../systems/inventory";
import { slotIconScale } from "./hotbar-layout";

type Panel = Phaser.GameObjects.Container;
export type WireSaleButton = (
  node: Panel,
  size: { w: number; h: number; radius: number },
  press: () => void,
) => Phaser.GameObjects.Zone;
export interface SaleDraft {
  lines: SaleLine[];
  start: number;
}

const FONT = "ui-monospace, monospace";

export const saleDraft = (stock: SaleLine[], previous?: SaleDraft): SaleDraft => ({
  lines: stock.map(({ item, qty }) => {
    const saved = previous?.lines.find((line) => sameItem(item, line.item));
    // Never preselect a second item the player might not have seen.
    const initial = !previous && stock.length === 1 ? qty : 0;
    return { item, qty: Math.min(qty, saved?.qty ?? initial) };
  }),
  start: previous?.start ?? 0,
});

export const saleLayout = (width: number, height: number, count: number, start: number) => {
  const perPage = Math.max(2, Math.min(9, Math.floor((height - 200) / 46)));
  const page = Math.floor(Math.min(start, count - 1) / perPage);
  const rows = Math.min(count, perPage);
  const rowH = Math.min(56, Math.max(46, Math.floor((height - 200) / rows)));
  const pages = Math.ceil(count / perPage);
  const h = 200 + rowH * rows;
  const w = Math.min(452, Math.max(292, width));
  return { h, page, pages, perPage, rowH, rows, w };
};

interface View {
  panel: Panel;
  layout: ReturnType<typeof saleLayout>;
  wire: WireSaleButton;
  draft: SaleDraft;
  stock: SaleLine[];
  jump: (start: number) => void;
  update: (gold: number, count: number) => void;
}

// Native Phaser zones use the same focus order as the shop and sleep prompts.
export const saleCounter = ({ panel, layout, wire, draft, stock, jump, update }: View) => {
  const { scene } = panel;
  const { w, h, page, pages, rowH, perPage } = layout;
  const narrow = w < 355;
  const refreshRows: (() => void)[] = [];
  const refresh = () => {
    for (const draw of refreshRows) {
      draw();
    }
    let count = 0;
    let gold = 0;
    for (const line of draft.lines) {
      count += line.qty;
      gold += line.qty * sellValue(line.item);
    }
    update(gold, count);
  };
  const button = (x: number, y: number, width: number, label: string, action: () => void) => {
    const node = scene.add.container(x, y);
    const bg = scene.add
      .graphics()
      .fillStyle(0x79_49_29)
      .fillRoundedRect(-width / 2, -17, width, 34, 5);
    const text = scene.add
      .text(0, 0, label, {
        color: "#fff5d9",
        fontFamily: FONT,
        fontSize: label.length === 1 ? "20px" : "13px",
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    node.add([bg, text]);
    wire(node, { h: 34, radius: 5, w: width }, action).setSize(width, 42);
    panel.add(node);
  };
  const advance = (step: number) => jump(((page + step + pages) % pages) * perPage);
  if (pages > 1) {
    button(-w / 2 + 37, h / 2 - 80, 45, "‹", () => advance(-1));
    button(w / 2 - 37, h / 2 - 80, 45, "›", () => advance(1));
  }
  const stride = Math.floor((w - 22) / 3);
  for (const [i, label] of ["All", "Crops", "Clear"].entries()) {
    button((i - 1) * stride, 65 - h / 2, stride - 9, label, () => {
      for (const [index, line] of draft.lines.entries()) {
        line.qty =
          i === 0 || (i === 1 && line.item.kind === "produce") ? (stock[index]?.qty ?? 0) : 0;
      }
      refresh();
    });
  }
  const start = page * perPage;
  draft.start = start;
  for (const [offset, line] of draft.lines.slice(start, start + perPage).entries()) {
    const max = stock[start + offset]?.qty ?? 0;
    const y = 92 - h / 2 + (offset + 0.5) * rowH;
    const stepWidth = narrow ? 36 : 44;
    const qtyW = narrow ? 54 : 78;
    const plusX = w / 2 - 14 - stepWidth / 2;
    const minusX = plusX - stepWidth - qtyW;
    const labelW = minusX - stepWidth / 2 - 8 + w / 2 - 14;
    const row = scene.add.container(14 - w / 2 + labelW / 2, y);
    const bg = scene.add.graphics();
    const icon = itemIcon(line.item);
    const image = scene.add.image(-labelW / 2 + 16, 0, icon.key, icon.frame);
    image.setScale(slotIconScale(image, 22));
    const style = { fontFamily: FONT, fontSize: narrow ? "11px" : "13px" };
    const name = scene.add
      .text(-labelW / 2 + 31, -8, itemName(line.item), { ...style, fontStyle: "bold" })
      .setOrigin(0, 0.5);
    const value = scene.add
      .text(-labelW / 2 + 31, 8, `${sellValue(line.item)}g each`, style)
      .setOrigin(0, 0.5);
    const qty = scene.add
      .text((plusX + minusX) / 2, y, "", { ...style, color: "#452816", fontStyle: "bold" })
      .setOrigin(0.5);
    const change = (amount: number) => {
      line.qty = Math.max(0, Math.min(amount, max));
      refresh();
    };
    row.add([bg, image, name, value]);
    panel.add([row, qty]);
    wire(row, { h: rowH - 8, radius: 5, w: labelW }, () =>
      change(line.qty === max ? 0 : max),
    ).setSize(labelW, rowH);
    button(minusX, y, stepWidth, "−", () => change(line.qty - 1));
    button(plusX, y, stepWidth, "+", () => change(line.qty + 1));
    refreshRows.push(() => {
      bg.clear()
        .fillStyle(line.qty ? 0x37_68_39 : 0xe8_cf_a4)
        .fillRoundedRect(-labelW / 2, 4 - rowH / 2, labelW, rowH - 8, 5);
      const ink = line.qty ? "#fff8e6" : "#49341a";
      name.setColor(ink);
      value.setColor(ink);
      qty.setText(`${line.qty}/${max}`);
      qty.setScale(Math.min(1, (qtyW - 4) / qty.width));
    });
  }
  refresh();
};
