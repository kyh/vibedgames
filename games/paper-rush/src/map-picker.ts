import { el, icon } from "./kit.ts";
import { courts, district } from "./map.ts";
import type { Court } from "./map.ts";
import districtStamp from "./district-stamp.webp";
import lotusStamp from "./lotus-stamp.webp";
import skyportStamp from "./skyport-stamp.webp";

const stamps = { district: districtStamp, lotus: lotusStamp, skyport: skyportStamp };

export const mapPicker = (sound: () => void) => {
  const dialog = el("maps");

  if (!(dialog instanceof HTMLDialogElement)) {
    throw new TypeError("Missing map selection");
  }

  const picker = { dialog, selection: district };
  const map = el("map");
  const venues = el("venues");
  const buttons = new Map<Court, HTMLButtonElement>();

  const select = (court: Court) => {
    picker.selection = court;
    el("map-name").textContent = court.name;
    map.setAttribute("aria-label", `Choose map, ${court.name}`);

    for (const [stage, button] of buttons) {
      button.setAttribute("aria-pressed", String(stage === court));
    }
  };

  for (const stage of courts) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.map = stage.id;
    button.innerHTML = `<img src="${stamps[stage.id]}" alt=""><span><strong>${stage.name}</strong><small>${stage.tip}</small></span>${icon("check")}`;
    button.addEventListener("click", () => {
      select(stage);
      dialog.close();
      sound();
    });
    buttons.set(stage, button);
    venues.append(button);
  }

  select(district);
  map.addEventListener("click", () => {
    sound();
    dialog.showModal();
    buttons.get(picker.selection)?.focus();
  });

  el("cancel-map").addEventListener("click", () => {
    dialog.close();
  });

  return picker;
};
