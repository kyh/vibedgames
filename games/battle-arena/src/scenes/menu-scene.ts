import { KILL_GOAL_FFA } from "../data/config.ts";
import { createSoundToggle, isOfflineRequested, watchControlContext } from "@repo/embed";
import type { MuteAccessor } from "@repo/embed";
import { PhysicalGamepad } from "@vibedgames/gamepad";
import { readPreference, savePreference } from "../data/preferences.ts";
import { AbilityGuide } from "../render/ability-guide.ts";
import { CHAMPIONS } from "../data/champions.ts";
import { buildControlsStrip, ensureControlCardStyle } from "../render/pause-overlay.ts";
import { abilityIcon, portrait } from "../data/icons.ts";
import { isTouchInput } from "../input/touch.ts";
import { ALL_ABILITY_KEYS } from "../sim/types.ts";
import type { AbilityKey } from "../sim/types.ts";
import { HERO_CARD_EDGE, WIDE_LOBBY } from "../render/menu-stage.ts";
import { ensureTheme } from "../render/ui-theme.ts";
import { roomId } from "../net/protocol.ts";
import type { SceneOpts } from "./game-scene.ts";

const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;

const esc = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const dots = (difficulty: number) =>
  "●".repeat(difficulty) + "○".repeat(Math.max(0, 3 - difficulty));

const KEYCAP = {
  DASH: "⇧",
  E: "3",
  JUMP: "␣",
  Q: "1",
  R: "4",
  W: "2",
} satisfies Record<AbilityKey, string>;

export interface MenuOpts {
  initial: string;
  onSelect: (id: string) => void;
  onStart: (opts: SceneOpts) => void;
  /** The game's sound switch, for the menu's speaker button. */
  sound: MuteAccessor;
}

const chooseHint = () => {
  if (isTouchInput()) {
    return "tap a champion";
  }

  return navigator.getGamepads().some((pad) => pad?.connected === true)
    ? "D-pad picks a champion · A plays · X shows the kit"
    : "Click or arrow keys pick a champion · Enter plays · H shows the kit";
};

type NavDirection = "left" | "right" | "up" | "down";

const ARROW_DIRECTION = new Map<string, NavDirection>([
  ["ArrowDown", "down"],
  ["ArrowLeft", "left"],
  ["ArrowRight", "right"],
  ["ArrowUp", "up"],
]);

const nameOf = () => {
  const el = document.querySelector("#ba-name");

  return (el instanceof HTMLInputElement ? el.value.trim() : "") || "Player";
};

const codeOf = () => {
  const el = document.querySelector("#ba-room");

  return el instanceof HTMLInputElement ? el.value.trim() : "";
};

let styled = false;

const injectStyle = () => {
  if (styled) {
    return;
  }

  styled = true;
  ensureTheme();
  const s = document.createElement("style");
  s.textContent = `
#ba-menu{position:fixed;inset:0;z-index:40;display:flex;flex-direction:column;justify-content:space-between;pointer-events:none;font:800 14px var(--ba-body);color:#fff}
/* the lobby runs edge-to-edge under viewport-fit=cover, so every outer padding
   carries the display cutout / home-indicator inset on top of its design value */
#ba-menu .ba-top{display:flex;flex-direction:column;align-items:center;padding:calc(18px + env(safe-area-inset-top,0px)) calc(16px + env(safe-area-inset-right,0px)) 0 calc(16px + env(safe-area-inset-left,0px))}
.ba-logo{font:400 clamp(38px,7.4vw,92px)/1 var(--ba-display);color:#ffd23e;-webkit-text-stroke:clamp(9px,1.3vw,16px) var(--ba-bark-deep);paint-order:stroke fill;filter:drop-shadow(0 7px 0 rgba(53,32,15,.8));white-space:nowrap}
.ba-tag{margin:12px 0 12px;font:900 16px var(--ba-body);-webkit-text-stroke:4px var(--ba-bark-deep);paint-order:stroke fill;text-align:center}
.ba-info{pointer-events:auto;display:grid;padding:10px 24px 12px;max-width:min(94vw,640px)}
/* every hero's sheet shares one cell, so the panel keeps the tallest one's size
   and stays put when the selection changes */
.ba-i-hero{grid-area:1/1;display:flex;flex-direction:column;align-items:center;gap:1px;visibility:hidden}
.ba-i-hero.on{visibility:visible}
.ba-i-name{font:400 27px/1.1 var(--ba-display);color:var(--ba-berry-deep)}
.ba-i-title{font-weight:900;font-size:14px}
.ba-i-role{font-size:13px;margin-top:2px}
.ba-i-diff{color:#d98200;letter-spacing:2px}
.ba-i-blurb{font-size:14px;margin-top:3px;line-height:1.3;text-align:center;text-wrap:balance}
.ba-i-abrow{display:flex;flex-wrap:wrap;gap:8px;margin-top:9px;justify-content:center}
.ba-kit-menu{min-width:44px;min-height:44px;align-self:center;--face:var(--ba-sky);--edge:var(--ba-sky-deep);font-size:12px!important;padding:6px 12px!important;border-width:3px!important;border-radius:14px!important}
.ba-chip:focus-visible{outline:4px solid var(--ba-sky);outline-offset:3px}
.ba-i-a{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;width:68px}
.ba-i-a img{width:46px;height:46px;border-radius:14px;border:3px solid var(--ba-bark);background:var(--ba-bark-deep)}
.ba-i-a i{position:absolute;top:-6px;left:3px;min-width:18px;font:900 12px/16px var(--ba-body);text-align:center;color:var(--ba-ink);background:#fff;border:2px solid var(--ba-bark);border-radius:8px;padding:0 3px}
.ba-i-a em{font:800 11px/1.15 var(--ba-body);text-align:center}
#ba-menu .ba-bottom{padding:0 calc(16px + env(safe-area-inset-right,0px)) calc(18px + env(safe-area-inset-bottom,0px)) calc(16px + env(safe-area-inset-left,0px))}
.ba-chips{display:flex;gap:9px;justify-content:center;flex-wrap:wrap;margin-bottom:16px}
.ba-chip{pointer-events:auto;display:flex;flex-direction:column;align-items:center;gap:1px;width:106px;padding:8px 4px 7px;background:var(--ba-cream);border:4px solid var(--ba-bark);border-radius:20px;color:var(--ba-ink);cursor:pointer;box-shadow:0 5px 0 var(--ba-bark-deep);transition:transform .2s cubic-bezier(.3,1.7,.5,1),box-shadow .2s}
.ba-chip:hover{transform:translateY(-3px);box-shadow:0 8px 0 var(--ba-bark-deep)}
.ba-chip.sel{background:#fff;border-color:var(--accent);transform:translateY(-9px) scale(1.06);box-shadow:0 0 0 4px #fff,0 11px 0 3px var(--ba-bark-deep)}
.ba-cs{width:48px;height:48px;border-radius:15px;background:var(--ba-bark-deep)}
.ba-cn{font:400 15px/1.25 var(--ba-display)}
.ba-cr{font:800 11px/1.15 var(--ba-body);text-align:center}
.ba-cd2{font-size:10px;color:#d98200;letter-spacing:2px}
.ba-row2{display:flex;gap:10px;justify-content:center;margin-bottom:14px}
.ba-row2 input{pointer-events:auto;background:#fff;border:4px solid var(--ba-bark);border-radius:16px;padding:9px 14px;color:var(--ba-ink);font:900 16px var(--ba-body);width:min(210px,43vw)}
.ba-row2 input::placeholder{color:#8d7358}
.ba-row2 input:focus-visible{outline:4px solid var(--ba-sky);outline-offset:1px}
.ba-actions{display:flex;gap:16px;justify-content:center}
.ba-help{margin-top:18px;display:flex;flex-direction:column;gap:7px;align-items:center}
.ba-help-lead{font:900 13px var(--ba-body);-webkit-text-stroke:4px var(--ba-bark-deep);paint-order:stroke fill}
.ba-help .ba-p-strip{max-width:min(94vw,1120px);padding:6px 16px 7px;border-radius:16px;background:rgba(53,32,15,.78);border:2px solid rgba(255,255,255,.55)}
.ba-help .ba-p-strip .ba-p-gt{color:#ffd95e}
.ba-help .ba-p-strip .ba-p-a{color:#fff}
@media ${WIDE_LOBBY}{
  .ba-info{position:absolute;left:28px;top:53%;transform:translateY(-50%);width:324px;padding:16px 20px 18px}
  .embedded .ba-info{top:48%}
  .ba-i-name{font-size:33px}
  .ba-i-abrow{gap:9px 12px;margin-top:14px}
  .ba-i-a{width:78px}
  .ba-kit-menu{width:100%;margin-top:4px}
  .ba-chip{width:84px;padding:5px 3px 5px;border-width:3px;border-radius:17px}
  .ba-chip .ba-cr,.ba-chip .ba-cd2{display:none}
  .ba-cs{width:42px;height:42px;border-radius:12px}
  .ba-chips,.ba-start{margin-left:${HERO_CARD_EDGE}px}
  .ba-start{display:flex;justify-content:center;align-items:center;gap:16px}
  .ba-row2{margin:0}
  .ba-row2 input{box-sizing:border-box;width:min(210px,50vw - 407px)}
  .ba-actions .ba-btn{white-space:nowrap}
}
@media (prefers-reduced-motion: reduce){
  .ba-chip{transition:none}
  .ba-chip:hover,.ba-chip.sel{transform:none}
}
/* short viewports: compact the info panel so the ability strip clears the
   3D roster row instead of sitting on the champions' heads */
@media (max-height: 800px) and (max-width: 1099px),(max-height: 620px){
  .ba-logo{font-size:clamp(34px,5vw,58px);-webkit-text-stroke-width:10px}
  .ba-i-blurb,.ba-i-title{display:none}
  .ba-info{padding:6px 18px 8px}
  .ba-i-name{font-size:21px}
  .ba-i-a{width:48px}
  .ba-i-a img{width:38px;height:38px;border-radius:12px}
  .ba-i-a em{display:none}
  .ba-tag{margin:8px 0;font-size:14px}
}
/* phones: the hero line-up is the picker, so the cards shrink to name tags */
@media (max-height: 520px),(max-width: 640px){
  .ba-tag,.ba-i-title,.ba-i-blurb,.ba-i-a em,.ba-chip .ba-cr,.ba-chip .ba-cd2,.ba-help-lead{display:none}
  .ba-chips{margin-bottom:12px;gap:7px}
  .ba-chip{width:92px;flex-direction:row;justify-content:center;gap:5px;padding:4px 6px 4px 4px;border-width:3px;border-radius:14px}
  .ba-chip.sel{transform:translateY(-4px) scale(1.04)}
  .ba-cs{width:26px;height:26px;border-radius:9px}
  .ba-cn{font-size:11px}
  .ba-row2 input{padding:7px 12px;font-size:16px;border-width:3px}
  .ba-actions{gap:12px}
  .ba-actions .ba-btn{padding:12px 16px;font-size:15px;border-width:3px;white-space:nowrap}
}
@media (max-width: 640px){
  .ba-logo{font-size:9vw;-webkit-text-stroke-width:9px;margin-right:46px}
  .ba-info{padding:8px 12px 10px;margin-top:12px}
  .ba-i-name{font-size:22px}
  .ba-i-a{width:44px}
  .ba-i-a img{width:40px;height:40px}
  .ba-kit-menu{width:100%}
  .ba-row2{margin-bottom:12px}
}
/* landscape phones: everything must fit 390px tall with the PLAY buttons on
   screen */
@media (max-height: 520px){
  #ba-menu .ba-top{padding:calc(8px + env(safe-area-inset-top,0px)) calc(12px + env(safe-area-inset-right,0px)) 0 calc(12px + env(safe-area-inset-left,0px))}
  #ba-menu .ba-bottom{padding:0 calc(12px + env(safe-area-inset-right,0px)) calc(8px + env(safe-area-inset-bottom,0px)) calc(12px + env(safe-area-inset-left,0px))}
  .ba-logo{font-size:32px;-webkit-text-stroke-width:8px}
  .ba-info{display:none}
  .ba-start{display:flex;justify-content:center;align-items:center;gap:12px}
  .ba-row2{margin:0}
  .ba-row2 input{width:min(170px,24vw)}
  /* the strip is the only place a standalone landscape phone is ever told how
     to play (the pause tablet needs a wrapper), so it shrinks rather than hides */
  .ba-help{margin-top:12px}
  .ba-help .ba-p-strip{gap:3px 9px;padding:3px 10px}
  .ba-help .ba-p-strip .ba-p-k,.ba-help .ba-p-strip .ba-p-a,.ba-help .ba-p-strip .ba-p-gt{font-size:10px}
}
/* the Vibedgames address bar sits over the bottom middle until the match starts */
.embedded #ba-menu .ba-bottom{padding-bottom:calc(74px + env(safe-area-inset-bottom,0px))}
@media (max-height: 520px){
  .embedded .ba-help{display:none}
}
@media (max-height: 520px) and (max-width: 640px){
  .ba-chips{gap:5px}
  .ba-chip{width:86px;box-sizing:border-box;gap:3px;padding:4px 3px}
  .ba-cs{width:22px;height:22px}
  .ba-cn{font-size:10px}
  .ba-start{gap:8px}
  .ba-row2{gap:8px}
  .ba-row2 input{width:108px;padding:7px 9px;box-sizing:border-box}
  .ba-actions{gap:8px}
  .ba-actions .ba-btn{padding:10px 11px;font-size:13px}
}
@media (max-width: 389px) and (max-height: 600px){
  .ba-info{padding:6px 10px 8px}
  .ba-i-abrow{gap:5px}
  .ba-i-a{width:38px}
  .ba-i-a img{width:32px;height:32px}
  .ba-chips{gap:5px;margin-bottom:8px}
  .ba-chip{width:90px;box-sizing:border-box;gap:3px;padding:4px 3px}
  .ba-cs{width:22px;height:22px}
  .ba-cn{font-size:10.5px}
  .ba-row2{margin-bottom:8px}
  .ba-actions .ba-btn{padding:10px 14px}
  .ba-help{margin-top:10px}
  .ba-help .ba-p-strip{gap:3px 7px;padding:4px 8px}
  .ba-help .ba-p-strip .ba-p-k,.ba-help .ba-p-strip .ba-p-a,.ba-help .ba-p-strip .ba-p-gt{font-size:10px}
}
`;
  document.head.append(s);
};

export class Menu {
  private readonly el: HTMLDivElement;
  private selected: string;
  private readonly unwatchControls: () => void;
  private removed = false;
  private selectionAnimations: Animation[] = [];
  private readonly pad = new PhysicalGamepad();
  private readonly guide = new AbilityGuide(() => {
    this.pad.update();
    this.pad.update();
  });
  private readonly motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  private readonly onMotionChange = () => {
    if (this.motion.matches) {
      this.cancelSelectionAnimations();
    }
  };

  private readonly opts: MenuOpts;

  constructor(opts: MenuOpts) {
    this.opts = opts;
    this.selected = opts.initial;
    this.el = document.createElement("div");
    this.el.id = "ba-menu";
    document.body.append(this.el);
    injectStyle();
    this.build();
    createSoundToggle(this.el, { mute: opts.sound });
    this.unwatchControls = watchControlContext(() => {
      this.renderHelp();
    });
    this.motion.addEventListener("change", this.onMotionChange);
    window.addEventListener("keydown", this.onKeyDown);
    this.pad.update();
    this.pad.update();
  }

  private build() {
    const params = new URLSearchParams(location.search);
    const name = params.get("name") ?? readPreference("ba-name") ?? "";
    const offline = isOfflineRequested();

    const chips = CHAMPIONS.map(
      (c) =>
        `<button class="ba-chip" data-id="${c.id}" style="--accent:${hex(c.tint)}">
          <img class="ba-cs" src="${portrait(c.id)}" alt="">
          <span class="ba-cn">${c.name}</span>
          <span class="ba-cr">${c.role}</span>
          <span class="ba-cd2">${dots(c.difficulty)}</span>
        </button>`,
    ).join("");

    const sheets = CHAMPIONS.map((c) => {
      const abilities = ALL_ABILITY_KEYS.map(
        (k) =>
          `<span class="ba-i-a"><img src="${abilityIcon(c.id, k)}" alt="" decoding="sync"><i>${KEYCAP[k]}</i><em>${c.abilities[k].name}</em></span>`,
      ).join("");

      return `<div class="ba-i-hero" data-id="${c.id}">
          <span class="ba-i-name">${c.name}</span><span class="ba-i-title">${c.title}</span>
          <span class="ba-i-role">${c.role} · ${c.primary} · <span class="ba-i-diff">${dots(c.difficulty)}</span></span>
          <span class="ba-i-blurb">${c.blurb}</span>
          <span class="ba-i-abrow">${abilities}<button type="button" class="ba-btn ba-kit-menu">KIT GUIDE</button></span>
        </div>`;
    }).join("");

    this.el.innerHTML = `
      <div class="ba-top">
        <div class="ba-logo">BATTLE ARENA</div>
        <div class="ba-tag">First to ${KILL_GOAL_FFA} kills wins. Hedges, cliffs and stones stop shots.</div>
        <div class="ba-info ba-sign" id="ba-info">${sheets}</div>
      </div>
      <div class="ba-bottom">
        <div class="ba-chips">${chips}</div>
        <div class="ba-start">
        <div class="ba-row2">
          <input id="ba-name" aria-label="Your name" maxlength="14" placeholder="Your name" value="${esc(name)}" />
          ${offline ? "" : `<input id="ba-room" aria-label="Room code" maxlength="12" placeholder="Room code" value="${esc(params.get("room") ?? "")}" />`}
        </div>
        <div class="ba-actions">
          <button id="ba-bots" class="ba-btn green">PLAY VS BOTS</button>
          ${offline ? "" : `<button id="ba-online" class="ba-btn">PLAY ONLINE</button>`}
        </div>
        </div>
        <div class="ba-help"></div>
      </div>`;
    this.renderHelp();

    for (const btn of this.el.querySelectorAll<HTMLButtonElement>(".ba-chip")) {
      btn.addEventListener("click", () => {
        const { id } = btn.dataset;

        if (
          !this.removed &&
          id !== undefined &&
          id !== "" &&
          id !== this.selected &&
          CHAMPIONS.some((c) => c.id === id)
        ) {
          this.opts.onSelect(id);
        }
      });
    }

    for (const btn of this.el.querySelectorAll<HTMLButtonElement>(".ba-kit-menu")) {
      btn.addEventListener("click", () => {
        this.guide.show(this.selected);
      });
    }

    document.querySelector("#ba-bots")?.addEventListener("click", () => {
      this.start({ champId: this.selected, name: nameOf(), online: false, room: "" });
    });
    document.querySelector("#ba-online")?.addEventListener("click", () => {
      this.start({
        champId: this.selected,
        name: nameOf(),
        online: true,
        room: roomId(codeOf()),
      });
    });

    this.setSelected(this.selected);
  }

  /** Reflect the current selection (called by MenuStage on click / chip click). */
  setSelected(id: string) {
    if (this.removed) {
      return;
    }

    if (!CHAMPIONS.some((c) => c.id === id)) {
      return;
    }

    const changed = this.selected !== id;
    this.cancelSelectionAnimations();
    this.selected = id;
    const chips = [...this.el.querySelectorAll<HTMLButtonElement>(".ba-chip")];

    for (const b of chips) {
      const selected = b.dataset.id === id;
      b.classList.toggle("sel", selected);
      b.setAttribute("aria-pressed", String(selected));
    }

    const chip = chips.find((b) => b.dataset.id === id);

    for (const sheet of this.el.querySelectorAll<HTMLElement>(".ba-i-hero")) {
      sheet.classList.toggle("on", sheet.dataset.id === id);
    }

    if (changed && chip && !this.motion.matches) {
      this.selectionAnimations.push(
        chip.animate([{ scale: 0.9 }, { scale: 1.07 }, { scale: 1 }], {
          duration: 260,
          easing: "ease-out",
        }),
      );
    }
  }

  private focusChampion() {
    this.el.querySelector<HTMLButtonElement>(`.ba-chip[data-id="${this.selected}"]`)?.focus();
  }

  private navigate(direction: NavDirection) {
    const focused = document.activeElement;

    if (direction === "up") {
      this.focusChampion();

      return;
    }

    if (direction === "down") {
      this.el.querySelector<HTMLButtonElement>("#ba-bots")?.focus();

      return;
    }

    const delta = direction === "left" ? -1 : 1;

    if (focused instanceof HTMLButtonElement && focused.closest(".ba-actions")) {
      const actions = [...this.el.querySelectorAll<HTMLButtonElement>(".ba-actions .ba-btn")];
      const index = actions.indexOf(focused);
      actions[(index + delta + actions.length) % actions.length]?.focus();

      return;
    }

    const index = CHAMPIONS.findIndex((champion) => champion.id === this.selected);
    const champion = CHAMPIONS[(index + delta + CHAMPIONS.length) % CHAMPIONS.length];

    if (champion) {
      this.opts.onSelect(champion.id);
      this.focusChampion();
    }
  }

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (this.removed || this.guide.open || event.repeat) {
      return;
    }

    if (event.code === "Enter" && !event.isComposing && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      const play = event.target.id === "ba-room" ? "#ba-online" : "#ba-bots";
      this.el.querySelector<HTMLButtonElement>(play)?.click();

      return;
    }

    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
      return;
    }

    const direction = ARROW_DIRECTION.get(event.code);

    if (direction) {
      event.preventDefault();
      this.navigate(direction);
    } else if (event.code === "KeyH") {
      event.preventDefault();
      this.guide.show(this.selected);
    } else if (event.code === "Enter" && !(event.target instanceof HTMLButtonElement)) {
      event.preventDefault();
      this.el.querySelector<HTMLButtonElement>("#ba-bots")?.click();
    } else if (
      event.code === "Enter" &&
      event.target instanceof HTMLButtonElement &&
      event.target.classList.contains("ba-chip")
    ) {
      event.preventDefault();
      this.el.querySelector<HTMLButtonElement>("#ba-bots")?.click();
    }
  };

  get active() {
    return !this.removed;
  }

  /** Shares the lobby render loop; no timer survives a match launch. */
  update() {
    if (this.removed) {
      return;
    }

    if (this.guide.open) {
      this.guide.update();

      return;
    }

    this.pad.update();

    if (!this.pad.connected) {
      return;
    }

    if (this.pad.justPressed("b")) {
      this.focusChampion();

      return;
    }

    if (this.pad.justPressed("x") || this.pad.justPressed("ls")) {
      this.guide.show(this.selected);

      return;
    }

    for (const direction of ["left", "right", "up", "down"] satisfies readonly NavDirection[]) {
      if (this.pad.justPressed(direction)) {
        this.navigate(direction);

        return;
      }
    }

    if (this.pad.justPressed("a")) {
      const focused = document.activeElement;

      if (focused instanceof HTMLButtonElement && focused.classList.contains("ba-btn")) {
        focused.click();
      } else {
        this.el.querySelector<HTMLButtonElement>("#ba-bots")?.click();
      }
    }
  }

  private cancelSelectionAnimations() {
    for (const animation of this.selectionAnimations) {
      animation.cancel();
    }

    this.selectionAnimations = [];
  }

  private renderHelp() {
    const el = this.el.querySelector<HTMLDivElement>(".ba-help");

    if (!el) {
      return;
    }

    ensureControlCardStyle();
    el.replaceChildren();
    const lead = document.createElement("div");
    lead.className = "ba-help-lead";
    lead.textContent = chooseHint();
    el.append(lead);
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const strip = buildControlsStrip(coarse);

    if (strip) {
      el.append(strip);
    }
  }

  remove() {
    if (this.removed) {
      return;
    }

    this.removed = true;
    this.cancelSelectionAnimations();
    this.motion.removeEventListener("change", this.onMotionChange);
    this.unwatchControls();
    window.removeEventListener("keydown", this.onKeyDown);
    this.pad.destroy();
    this.guide.dispose();
    this.el.remove();
  }

  private start(opts: SceneOpts) {
    if (this.removed) {
      return;
    }

    savePreference("ba-champ", opts.champId);
    savePreference("ba-name", opts.name);
    this.remove();
    this.opts.onStart(opts);
  }
}
