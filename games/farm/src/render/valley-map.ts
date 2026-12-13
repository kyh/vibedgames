import type { PhysicalGamepad, Dir4 } from "@vibedgames/gamepad";
import { sealPointerEvents } from "@repo/embed";
import { MAP_W, MAP_H, TILE } from "../config.ts";
import type { GameScene } from "../scenes/game-scene.ts";
import { LANDMARKS } from "../world/landmarks.ts";
import type { Landmark } from "../world/landmarks.ts";
import { HOME_REGION, REGION_NAMES, regionAt } from "../world/regions.ts";
import { paintChart } from "./valley-chart.ts";
import { openRequests, readyRequest } from "./request-board.ts";
import { litAt } from "../systems/requests.ts";
import "./valley-map.css";

const node = <K extends keyof HTMLElementTagNameMap>(tag: K, style: string, text = "") => {
  const el = document.createElement(tag);
  el.className = `valley-${style}`;
  el.textContent = text;

  return el;
};

const button = (style: string, label: string, action: () => void) => {
  const el = node("button", style, label);
  el.type = "button";
  el.addEventListener("click", action);

  return el;
};

const pinAt = (el: HTMLElement, x: number, y: number) => {
  el.style.left = `clamp(14px, ${(100 * x) / MAP_W}%, 100% - 14px)`;
  el.style.top = `${(100 * y) / MAP_H}%`;
};

const icon = (name: string) => {
  const el = node("span", "icon");
  el.style.backgroundImage = `url(assets/obj/${name}.webp)`;

  if (["duck", "cow", "chicken", "mushroom_blue"].includes(name)) {
    el.style.backgroundSize = "400% 100%";
  }

  return el;
};

export class ValleyMap {
  private readonly game: GameScene;
  private readonly root = node("dialog", "map");
  private readonly chart = node("div", "chart");
  private readonly list = node("div", "list");
  private readonly caption = node("div", "caption");
  private readonly route = node("canvas", "route");
  private readonly entries = new Map<Landmark, HTMLButtonElement[]>();
  private readonly mapButton = button("toggle", "Map", () => {
    this.toggle();
  });
  private readonly requestButton = button("toggle", "Requests", () => {
    this.toggle(true);
  });
  private readonly unsealRequests: () => void;
  private nextCheck = 0;
  private pending: "requests" | "map" | null = null;
  private readonly onRequestKey = (event: KeyboardEvent) => {
    if (!event.repeat) {
      this.toggle(true);
    }
  };
  private readonly unseal: () => void;
  private readonly unsealButton: () => void;
  private readonly closeButton = button("close", "×", () => {
    this.close();
  });

  constructor(game: GameScene) {
    this.game = game;
    this.root.setAttribute("aria-label", "Valley map");
    this.chart.style.aspectRatio = `${MAP_W} / ${MAP_H}`;
    this.chart.style.width = `min(100cqw, ${(100 * MAP_W) / MAP_H}cqh)`;
    this.closeButton.setAttribute("aria-label", "Close map");
    this.mapButton.title = "Valley map (V)";
    this.mapButton.append(node("kbd", "shortcut", "V"));
    this.mapButton.setAttribute("aria-label", "Open valley map");
    this.unseal = sealPointerEvents(this.root, { keepClick: () => true });
    this.unsealButton = sealPointerEvents(this.mapButton, { keepClick: () => true });
    this.requestButton.classList.add("trail-toggle");
    this.requestButton.append(node("kbd", "shortcut", "Q"));
    this.unsealRequests = sealPointerEvents(this.requestButton, { keepClick: () => true });
    game.input.keyboard?.on("keydown-Q", this.onRequestKey);
    document.body.append(this.mapButton, this.requestButton, this.root);
    this.root.addEventListener("cancel", (e) => {
      e.preventDefault();
      this.close();
    });
    this.root.addEventListener("keydown", (e) => {
      e.stopPropagation();

      if (
        e.code === "ArrowUp" ||
        e.code === "ArrowDown" ||
        e.code === "ArrowLeft" ||
        e.code === "ArrowRight"
      ) {
        e.preventDefault();
        this.moveFocus(e.code === "ArrowUp" || e.code === "ArrowLeft" ? -1 : 1);
      }

      if (e.code === "KeyQ" || e.code === "KeyV" || e.code === "Escape") {
        e.preventDefault();

        if (!e.repeat) {
          this.close();
        }
      }
    });
  }
  get open() {
    return this.root.open;
  }
  pollPad(pad: PhysicalGamepad, dir: Dir4 | null) {
    if (pad.justPressed("select") || pad.justPressed("x")) {
      this.toggle(pad.justPressed("x"));
    } else if (this.open) {
      if (pad.justPressed("lb") || pad.justPressed("rb")) {
        const page = this.root.querySelector(".trail-page");

        if (page) {
          page.scrollBy(0, (pad.justPressed("lb") ? -1 : 1) * Math.max(40, page.clientHeight - 24));
        }
      } else if (pad.justPressed("b")) {
        this.close();
      } else if (
        pad.justPressed("a") &&
        document.activeElement instanceof HTMLButtonElement &&
        this.root.contains(document.activeElement)
      ) {
        document.activeElement.click();
      } else if (dir) {
        this.moveFocus(dir === "up" || dir === "left" ? -1 : 1);
      }
    }
  }
  private moveFocus(delta: number) {
    const buttons = [
      ...this.root.querySelectorAll<HTMLButtonElement>(
        "button:not(.valley-pin):not([hidden]):enabled",
      ),
    ];

    const i =
      document.activeElement instanceof HTMLButtonElement
        ? buttons.indexOf(document.activeElement)
        : -1;

    buttons[(Math.max(0, i) + buttons.length + delta) % buttons.length]?.focus();
  }
  update() {
    const g = this.game;
    this.mapButton.hidden =
      g.uiOpen ||
      g.controlsPaused ||
      g.transitioning ||
      g.fishing.active ||
      !g.scene.isVisible("Hud");
    this.requestButton.hidden = this.mapButton.hidden;

    if (this.mapButton.hidden) {
      this.pending = null;
    } else if (this.pending && !g.acting) {
      const which = this.pending;
      this.pending = null;
      this.toggle(which === "requests");
    }

    if (!this.requestButton.hidden && g.time.now >= this.nextCheck) {
      this.nextCheck = g.time.now + 400;
      const ready = readyRequest(g);
      this.requestButton.dataset.ready = String(Boolean(ready));
      this.requestButton.title = ready ? `Ready · ${ready.place.name}` : "Lantern trail (Q)";
    }

    if (this.open && (g.controlsPaused || g.transitioning || !g.uiOpen)) {
      this.close();
    }
  }
  toggle(requests = false) {
    if (this.open) {
      this.close();

      return;
    }

    const g = this.game;

    if (g.uiOpen || g.controlsPaused || g.fishing.active || g.transitioning) {
      return;
    }

    if (g.acting) {
      this.pending = requests ? "requests" : "map";

      return;
    }

    if (requests) {
      openRequests(g, this.root, {
        close: () => {
          this.close();
        },
        map: (place) => {
          this.build();
          this.select(place);
          this.entries.get(place)?.[0]?.focus();
        },
        travel: (place) => {
          this.travel(place);
        },
      });
    } else {
      this.build();
    }

    g.uiOpen = true;
    this.root.showModal();
    this.list.scrollTop = 0;

    if (!requests) {
      this.closeButton.focus();
    }
  }
  private travel(place: Landmark) {
    this.close();

    if (!this.game.travelToLandmark(place.x, place.y)) {
      this.game.toast("This stop is unavailable.");
    }
  }
  close() {
    if (!this.open) {
      return;
    }

    this.root.close();
    this.game.closeUi();
    this.mapButton.blur();
  }
  destroy() {
    this.close();
    this.unseal();
    this.unsealButton();
    this.game.input.keyboard?.off("keydown-Q", this.onRequestKey);
    this.unsealRequests();
    this.requestButton.remove();
    this.mapButton.remove();
    this.root.remove();
  }
  private build() {
    this.root.setAttribute("aria-label", "Valley map");
    const g = this.game;
    const header = node("header", "header");
    const { tx, ty } = g.feetTile();
    header.append(
      node("h1", "title", "Valley map"),
      node("span", "location", regionAt(tx, ty)),
      this.closeButton,
    );
    const sheet = node("div", "sheet");
    const canvas = node("canvas", "art");
    paintChart(canvas, g);
    this.route.width = canvas.width;
    this.route.height = canvas.height;
    const player = node("span", "player");
    player.title = "You are here";
    pinAt(player, g.player.x / TILE, g.player.y / TILE);
    this.chart.replaceChildren(canvas, this.route, player, node("span", "north", "N"));
    const aside = node("aside", "guide");
    const count = `${g.discoveredRegions.size} / ${REGION_NAMES.length} regions visited`;
    aside.append(node("h2", "heading", "Destinations"), node("div", "progress", count), this.list);
    this.list.replaceChildren();
    this.entries.clear();
    let homeGroup = false;

    for (const [index, place] of LANDMARKS.entries()) {
      const home = regionAt(place.x, place.y) === HOME_REGION;

      if (homeGroup !== home) {
        homeGroup = home;
        this.list.append(node("strong", "group", home ? "Home Valley ✓" : "Outer islands"));
      }

      this.addPlace(place, index);
    }

    const frame = node("div", "frame");
    frame.append(this.chart);
    sheet.append(frame, aside);
    this.root.replaceChildren(header, sheet, this.caption);
    this.caption.replaceChildren(
      node("span", "help", "Select a pin or a destination to trace a walking route."),
    );
  }
  private addPlace(place: Landmark, index: number) {
    const number = String(index + 1);

    const choose = () => {
      this.select(place);
      this.caption.querySelector<HTMLButtonElement>("button:enabled")?.focus();
    };

    const pin = button("pin", number, choose);
    const { tx, ty } = this.game.feetTile();

    if (Math.abs(tx - place.x) <= 2 && Math.abs(ty - place.y) <= 2) {
      pin.dataset.near = "true";
    }

    if (place.name === "Coop" || place.name === "Barn") {
      pin.dataset.pen = place.name;
    }

    pin.title = place.name;
    pin.setAttribute("aria-label", place.name);
    pinAt(pin, place.x + 0.5, place.y + 0.5);
    const row = button("row", "", choose);
    const visited = this.game.discoveredRegions.has(regionAt(place.x, place.y));
    row.append(node("span", "number", number), icon(place.icon), node("span", "name", place.name));

    if (litAt(this.game.completedRequests, place.x, place.y)) {
      row.append(node("span", "check", "✦"));
      pin.dataset.lit = "true";
    } else if (visited && regionAt(place.x, place.y) !== HOME_REGION) {
      const check = node("span", "check", "✓");
      check.title = "Region visited";
      row.append(check);
    }

    for (const el of [row, pin]) {
      el.setAttribute("aria-pressed", "false");
      el.dataset.visited = String(visited);
    }

    this.entries.set(place, [row, pin]);
    this.chart.append(pin);
    this.list.append(row);
  }
  private select(place: Landmark) {
    for (const [entry, buttons] of this.entries) {
      for (const el of buttons) {
        el.setAttribute("aria-pressed", String(entry === place));
      }
    }

    const { x, y, name, hint } = place;
    const path = this.game.pathTo(x, y);
    const { tx, ty } = this.game.feetTile();
    const text = node("div", "description");
    text.append(node("strong", "destination", name), node("span", "hint", hint));

    const walk = button("walk", "Walk here", () => {
      this.close();
      this.game.walkToLandmark(x, y);
    });

    if (!path.length) {
      walk.textContent = tx === x && ty === y ? "You’re here" : "No route";
      walk.disabled = true;
    }

    this.caption.replaceChildren(text, walk);

    if (litAt(this.game.completedRequests, x, y) && (tx !== x || ty !== y)) {
      this.caption.append(
        button("walk", "Travel", () => {
          this.travel(place);
        }),
      );
    }

    const ctx = this.route.getContext("2d");

    if (!ctx) {
      return;
    }

    ctx.clearRect(0, 0, this.route.width, this.route.height);
    ctx.beginPath();
    ctx.moveTo(this.game.player.x, this.game.player.y);

    for (const point of path) {
      ctx.lineTo(point.x, point.y);
    }

    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const scale = Math.max(1, this.route.width / (this.route.clientWidth * 2.5));
    ctx.lineWidth = 14 * scale;
    ctx.strokeStyle = "#583327";
    ctx.setLineDash([]);
    ctx.stroke();
    ctx.lineWidth = 8 * scale;
    ctx.setLineDash([9 * scale, 12 * scale]);
    ctx.strokeStyle = "#ffdf72";
    ctx.stroke();
  }
}
