import { ensureTheme } from "../render/ui-theme.ts";
import type { AbilityReadiness } from "../render/hud-readability.ts";
import { CHAMP_BY_ID } from "../data/champions.ts";
import { abilityIcon } from "../data/icons.ts";
import { ALL_ABILITY_KEYS } from "../sim/types.ts";
import { iconUrl } from "../data/icon-art.ts";
import type { AbilityKey } from "../sim/types.ts";

interface Stick {
  id: number;
  baseX: number;
  baseY: number;
  dx: number;
  dy: number;
}

const STICK_R = 60;
const KNOB_R = 28;
const HINT_ID = -1;
const HINT_DRAG = 0.2;

const hintStick = () => ({
  baseX: Math.max(110, window.innerWidth * 0.16),
  baseY: window.innerHeight * 0.56,
  dx: 0,
  dy: 0,
  id: HINT_ID,
});

type BtnId = AbilityKey | "B" | "J";

const BTN_KEYS: { id: BtnId; label: string }[] = [
  { id: "Q", label: "" },
  { id: "W", label: "" },
  { id: "E", label: "" },
  { id: "R", label: "ULT" },
  { id: "DASH", label: "DASH" },
  { id: "JUMP", label: "LEAP" },
  { id: "J", label: "HOP" },
  { id: "B", label: "SHOP" },
];

const ABILITY_IDS = new Set<string>(["Q", "W", "E", "R", "DASH", "JUMP"]);

const INTERACTIVE_SEL = "button,input,#ba-shop,#ba-end,#ba-timer,.ba-item-chip";

interface Btn {
  el: HTMLDivElement;
  label: HTMLSpanElement;
  cd: HTMLDivElement | null;
  lastCd: number;
  state: HTMLSpanElement;
  lastState: string;
}

let touchStyleInjected = false;

const injectTouchStyle = () => {
  if (touchStyleInjected) {
    return;
  }

  touchStyleInjected = true;
  ensureTheme();
  const s = document.createElement("style");
  s.textContent = `
.ba-tbtn{position:relative;width:58px;height:58px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--ba-bark);border:3px solid #fff;box-shadow:0 4px 0 var(--ba-bark-deep);color:#fff;overflow:hidden;background-size:cover;background-position:center;touch-action:none}
.ba-tbtn.press{transform:translateY(3px) scale(.95);filter:brightness(1.35);box-shadow:none}
.ba-tbtn .ba-tl{font:400 19px var(--ba-display);pointer-events:none}
.ba-tbtn .ba-tl.word{position:absolute;left:0;right:0;bottom:0;text-align:center;font:900 11px/16px var(--ba-body);padding-bottom:3px;background:rgba(53,32,15,.86);color:#fff;filter:none;opacity:1}
.ba-tbtn[hidden]{display:none}
.ba-tbtn.blocked{filter:saturate(.35)}.ba-tbtn.queued{border-color:var(--ba-gold)}.ba-tstate{position:absolute;left:0;right:0;top:17px;text-align:center;font:900 10px var(--ba-body);background:rgba(53,32,15,.85);color:#fff;pointer-events:none}.ba-tstate:empty{display:none}
.ba-tcd{position:absolute;inset:0;border-radius:50%;background:conic-gradient(rgba(40,22,10,.74) calc(var(--cd,0)*1%),transparent 0);pointer-events:none}
`;
  document.head.append(s);
};

const readinessLabel = (readiness: AbilityReadiness) => {
  if (readiness.kind === "blocked") {
    return readiness.label;
  }

  return readiness.queued ? "QUEUED" : "";
};

const stickEl = () => {
  const el = document.createElement("div");
  el.style.cssText = `position:absolute;display:none;pointer-events:none`;
  const base = document.createElement("div");
  base.className = "base";
  const knob = document.createElement("div");
  knob.className = "knob";
  el.append(base, knob);
  base.style.cssText = `position:absolute;width:${STICK_R * 2}px;height:${STICK_R * 2}px;border-radius:50%;background:rgba(53,32,15,.28);border:4px solid rgba(255,255,255,.7);transform:translate(-50%,-50%)`;
  knob.style.cssText = `position:absolute;width:${KNOB_R * 2}px;height:${KNOB_R * 2}px;border-radius:50%;background:#fff;box-shadow:0 4px 0 rgba(53,32,15,.55);transform:translate(-50%,-50%)`;

  return { base, el, knob };
};

const place = ({ el, base, knob }: StickHandle, s: Stick | null) => {
  if (!s) {
    el.style.display = "none";

    return;
  }

  el.style.display = "block";
  el.style.opacity = s.id === HINT_ID ? "0.5" : "1";
  base.style.left = `${s.baseX}px`;
  base.style.top = `${s.baseY}px`;
  knob.style.left = `${s.baseX + s.dx * STICK_R}px`;
  knob.style.top = `${s.baseY + s.dy * STICK_R}px`;
};

export class TouchControls {
  active = false;
  private move: Stick | null = null;
  private moveUsed = false;
  private aim: Stick | null = null;
  private queue: AbilityKey[] = [];
  private buy = false;
  private jump = false;
  private dash = false;
  private jumpAttack = false;
  private readonly layer: HTMLDivElement;
  private readonly moveEl: StickHandle;
  private readonly aimEl: StickHandle;
  private readonly buttons = new Map<string, Btn>();
  private champBound = "";

  constructor() {
    injectTouchStyle();
    this.layer = document.createElement("div");
    this.layer.id = "ba-touch";
    this.layer.style.cssText =
      "position:fixed;inset:0;z-index:4;display:none;touch-action:none;pointer-events:none";
    this.moveEl = stickEl();
    this.aimEl = stickEl();
    this.layer.append(this.moveEl.el, this.aimEl.el);

    const pad = document.createElement("div");
    pad.style.cssText =
      "position:fixed;right:calc(16px + env(safe-area-inset-right));bottom:calc(20px + env(safe-area-inset-bottom));display:grid;grid-template-columns:repeat(3,58px);grid-auto-rows:58px;gap:8px;pointer-events:auto";

    for (const b of BTN_KEYS) {
      const el = document.createElement("div");
      el.className = "ba-tbtn";

      if (b.id === "J") {
        el.style.gridColumn = "2";
        el.style.backgroundImage = `url("${iconUrl("touch-hop")}")`;
      }

      if (b.id === "B") {
        el.style.gridColumn = "3";
        el.style.backgroundImage = `url("${iconUrl("touch-shop")}")`;
        el.hidden = true;
      }

      const label = document.createElement("span");
      label.className = "ba-tl";
      label.textContent = b.label;

      if (b.label.length > 1) {
        label.classList.add("word");
      }

      el.append(label);
      let cd: HTMLDivElement | null = null;

      if (ABILITY_IDS.has(b.id)) {
        cd = document.createElement("div");
        cd.className = "ba-tcd";
        el.append(cd);
      }

      el.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        el.classList.add("press");

        if (b.id === "B") {
          this.buy = true;
        } else if (b.id === "J") {
          this.jump = true;
        } else if (b.id === "DASH") {
          this.dash = true;
        } else if (b.id === "JUMP") {
          this.jumpAttack = true;
        } else {
          this.queue.push(b.id);
        }
      });
      el.addEventListener("pointerup", () => {
        el.classList.remove("press");
      });
      el.addEventListener("pointercancel", () => {
        el.classList.remove("press");
      });
      const state = document.createElement("span");
      state.className = "ba-tstate";
      el.append(state);
      this.buttons.set(b.id, { cd, el, label, lastCd: -1, lastState: "", state });
      pad.append(el);
    }

    this.layer.append(pad);
    document.body.append(this.layer);

    window.addEventListener("pointerdown", this.onDown, { passive: false });
    window.addEventListener("pointermove", this.onMove, { passive: false });
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("pointercancel", this.onUp);

    if ("matchMedia" in window && window.matchMedia("(pointer:coarse)").matches) {
      this.activate();
    }
  }

  /** The shop button shows only while the shop is in reach. */
  setShopNear(near: boolean) {
    const button = this.buttons.get("B");

    if (button) {
      button.el.hidden = !near;
    }
  }

  /** Paint the local champ's ability icons onto their buttons. */
  bindChamp(champId: string) {
    if (champId === this.champBound) {
      return;
    }

    this.champBound = champId;

    for (const key of ALL_ABILITY_KEYS) {
      const btn = this.buttons.get(key);

      if (!btn) {
        continue;
      }

      btn.el.setAttribute("aria-label", CHAMP_BY_ID[champId]?.abilities[key].name ?? key);
      btn.el.style.backgroundImage = `url("${abilityIcon(champId, key)}")`;
    }
  }

  /** Per-button conic cooldown sweep. `pct` = fraction of cooldown remaining
   *  (0 = ready, 1 = just cast). Change-gated to whole-percent writes. */
  setCooldown(key: AbilityKey, pct: number) {
    const btn = this.buttons.get(key);

    if (!btn || !btn.cd) {
      return;
    }

    const v = Math.round(Math.max(0, Math.min(1, pct)) * 100);

    if (v === btn.lastCd) {
      return;
    }

    btn.lastCd = v;
    btn.cd.style.setProperty("--cd", `${v}`);
  }

  /** Informative only: taps still reach the authoritative cast/buffer path. */
  setReadiness(key: AbilityKey, readiness: AbilityReadiness) {
    const button = this.buttons.get(key);

    if (!button) {
      return;
    }

    const text = readinessLabel(readiness);

    if (text !== button.lastState) {
      button.lastState = text;
      button.state.textContent = text;
    }

    button.el.classList.toggle("blocked", readiness.kind === "blocked");
    button.el.classList.toggle("queued", readiness.queued);
  }

  private activate() {
    if (this.active) {
      return;
    }

    this.active = true;
    this.layer.style.display = "block";
    document.body.classList.add("ba-touch-on");
    window.addEventListener("resize", this.onResize);
    this.render();
  }

  private readonly onDown = (e: PointerEvent) => {
    if (e.pointerType !== "touch") {
      return;
    }

    this.activate();
    const t = e.target;

    if (t instanceof Element && t.closest(INTERACTIVE_SEL)) {
      return;
    }

    if (document.body.classList.contains("ba-mouse-mode")) {
      return;
    }

    e.preventDefault();

    if (e.clientX < window.innerWidth / 2) {
      this.move ??= { baseX: e.clientX, baseY: e.clientY, dx: 0, dy: 0, id: e.pointerId };
    } else {
      this.aim ??= { baseX: e.clientX, baseY: e.clientY, dx: 0, dy: 0, id: e.pointerId };
    }

    this.render();
  };

  private stickFor(pointerId: number) {
    if (this.move?.id === pointerId) {
      return this.move;
    }

    return this.aim?.id === pointerId ? this.aim : null;
  }

  private readonly onMove = (e: PointerEvent) => {
    const s = this.stickFor(e.pointerId);

    if (!s) {
      return;
    }

    const dx = e.clientX - s.baseX;
    const dy = e.clientY - s.baseY;
    const len = Math.hypot(dx, dy) || 1;
    const clamp = Math.min(len, STICK_R) / STICK_R;

    if (s === this.move && len > STICK_R) {
      s.baseX += dx * (1 - STICK_R / len);
      s.baseY += dy * (1 - STICK_R / len);
    }

    s.dx = (dx / len) * clamp;
    s.dy = (dy / len) * clamp;

    if (s === this.move && clamp > HINT_DRAG) {
      this.moveUsed = true;
    }

    this.render();
  };

  private readonly onUp = (e: PointerEvent) => {
    if (this.move?.id === e.pointerId) {
      this.move = null;
    }

    if (this.aim?.id === e.pointerId) {
      this.aim = null;
    }

    this.render();
  };

  private readonly onResize = () => {
    this.render();
  };

  private render() {
    place(this.moveEl, this.move ?? (this.moveUsed ? null : hintStick()));
    place(this.aimEl, this.aim);
  }

  moveVec() {
    return this.move ? { x: this.move.dx, y: this.move.dy } : { x: 0, y: 0 };
  }
  /** Raw look-stick deflection (unit-clamped, y-down screen axes) or null if
   *  the right stick isn't held. The scene integrates this into yaw/pitch. */
  lookVec() {
    return this.aim ? { x: this.aim.dx, y: this.aim.dy } : null;
  }
  attackDown() {
    return this.aim !== null && Math.hypot(this.aim.dx, this.aim.dy) > 0.2;
  }
  /** An overlay can consume pointer-up; release the owned sticks and edges. */
  resetInput() {
    this.move = null;
    this.aim = null;
    this.queue = [];
    this.buy = false;
    this.jump = false;
    this.dash = false;
    this.jumpAttack = false;

    for (const button of this.buttons.values()) {
      button.el.classList.remove("press");
    }

    this.render();
  }
  consumeAbilities() {
    const out = this.queue;
    this.queue = [];

    return out;
  }
  consumeBuy() {
    const b = this.buy;
    this.buy = false;

    return b;
  }
  consumeJump() {
    const j = this.jump;
    this.jump = false;

    return j;
  }
  /** Edge: DASH button pressed (cast the hero's dash). */
  consumeDash() {
    const d = this.dash;
    this.dash = false;

    return d;
  }
  /** Edge: JUMP button pressed (cast the leaping strike; self-leaps if grounded). */
  consumeJumpAttack() {
    const j = this.jumpAttack;
    this.jumpAttack = false;

    return j;
  }
}

interface StickHandle {
  el: HTMLDivElement;
  base: HTMLDivElement;
  knob: HTMLDivElement;
}
