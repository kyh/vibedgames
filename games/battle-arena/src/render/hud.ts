import { pauseGame } from "@repo/embed";
import { CHAMP_BY_ID, valAt } from "../data/champions.ts";
import { iconUrl } from "../data/icon-art.ts";
import { abilityIcon, portrait, statusIcon } from "../data/icons.ts";
import { ITEMS, ITEM_BY_ID, MAX_ITEMS } from "../data/items.ts";
import {
  KILL_GOAL_FFA,
  LEVEL_CAP,
  SPAWN_GUARD_RADIUS,
  XP_CURVE,
  respawnTime,
} from "../data/config.ts";
import { ARENA, HEX_R, SPAWNS } from "../data/map.ts";
import { ALL_ABILITY_KEYS } from "../sim/types.ts";
import type { AbilityKey, Unit, World } from "../sim/types.ts";
import type { Fx } from "./fx.ts";
import { LOCAL_COLOR, slotColor } from "./palette.ts";
import { backToLobby } from "../scenes/lobby-link.ts";
import type { MenuStep } from "../input/controls.ts";
import type { View } from "./view.ts";
import { abilityReadiness, buried, headBox, plateBox, readablePlates } from "./hud-readability.ts";
import type {
  AbilityReadiness,
  PlateAnchor,
  PlateCandidate,
  ScreenBox,
} from "./hud-readability.ts";
import { coinObjective, deliveryObjective } from "./objective-state.ts";
import { HudNotices } from "./hud-notices.ts";
import { HUD_STYLE } from "./hud-style.ts";
import { paintTerrain } from "./minimap-terrain.ts";
import { ensureTheme } from "./ui-theme.ts";
import { surfaceHeight } from "../data/terrain.ts";

export { type ItemDef } from "../data/items.ts";

const KEYCAP = {
  DASH: "⇧",
  E: "3",
  JUMP: "␣",
  Q: "1",
  R: "4",
  W: "2",
} satisfies Record<AbilityKey, string>;

const UTIL_KEYS = new Set<AbilityKey>(["DASH", "JUMP"]);

const abilityTileClass = (key: AbilityKey) => {
  if (key === "R") {
    return "ba-abil ult";
  }

  return UTIL_KEYS.has(key) ? "ba-abil util" : "ba-abil";
};

const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;

const PLATE_KEEP_OUT_IDS = [
  "ba-top",
  "ba-rank",
  "ba-goal-banner",
  "ba-left",
  "ba-abilities",
  "ba-board",
  "ba-menu-btn",
  "ba-kit-btn",
  "ba-minimap",
  "ba-feed",
  "ba-toasts",
  "ba-cc",
  "ba-hint",
  "ba-rtitle",
  "ba-rslain",
  "ba-rtip",
];

const plateNameColor = (u: Unit, me: Unit) => {
  if (u.kind === "creep") {
    return "#b8c0d0";
  }

  return hex(u.id === me.id ? LOCAL_COLOR : slotColor(u.slot));
};

const plateFillColor = (u: Unit, me: Unit) => {
  if (u.kind === "creep") {
    return "#ff9d3c";
  }

  return u.team === me.team ? "#6fdc3f" : "#f0364d";
};

const platePriority = (u: Unit, local: boolean, distance: number, recent: boolean) => {
  if (local) {
    return 0;
  }

  if (u.kind !== "hero") {
    return 3;
  }

  return distance < 16 || recent ? 1 : 2;
};

const placePlate = (plate: Plate, candidate: PlateCandidate) => {
  plate.wrap.classList.toggle("compact", candidate.compact);

  if (!plate.shown) {
    plate.shown = true;
    plate.wrap.style.display = "block";
  }

  const x = Math.round(candidate.x);

  if (x !== plate.x) {
    plate.x = x;
    plate.wrap.style.left = `${x}px`;
  }

  const y = Math.round(candidate.y);

  if (y !== plate.y) {
    plate.y = y;
    plate.wrap.style.top = `${y}px`;
  }
};

const rankPips = (rank: number, maxRank: number) => {
  let pips = "";

  for (let i = 0; i < maxRank; i += 1) {
    pips += i < rank ? "<i class='on'></i>" : "<i></i>";
  }

  return pips;
};

const lockAbilityTile = (el: AbilityEl, key: AbilityKey) => {
  el.wrap.classList.add("locked");

  if (el.lastCd !== 0) {
    el.lastCd = 0;
    el.wrap.style.setProperty("--cd", "0");
  }

  const text = key === "R" ? "Lv4" : "";

  if (text !== el.lastText) {
    el.lastText = text;
    el.cdText.textContent = text;
  }

  el.wasOnCd = false;
};

const cooldownCountdown = (cdLeft: number) => {
  if (cdLeft <= 0) {
    return "";
  }

  return cdLeft < 10 ? cdLeft.toFixed(1) : `${Math.ceil(cdLeft)}`;
};

const readinessLabel = (readiness: AbilityReadiness) => {
  if (readiness.queued) {
    return "QUEUED";
  }

  return readiness.kind === "blocked" ? readiness.label : "";
};

const abilityTileText = (readiness: AbilityReadiness, cdLeft: number) => {
  const countdown = cooldownCountdown(cdLeft);
  const label = readinessLabel(readiness);

  if (!label) {
    return countdown;
  }

  return countdown ? `${label}\n${countdown}` : label;
};

const collectBuffChips = (chips: { kind: string; until: number }[], w: World, me: Unit) => {
  chips.length = 0;

  for (const s of me.statuses) {
    if (s.until <= w.now) {
      continue;
    }

    if (statusIcon(s.kind) === null) {
      continue;
    }

    const existing = chips.find((c) => c.kind === s.kind);

    if (existing) {
      existing.until = Math.max(existing.until, s.until);
    } else {
      chips.push({ kind: s.kind, until: s.until });
    }
  }

  if (me.empowerNext > 0) {
    chips.push({ kind: "empower", until: -1 });
  }
};

const buffChipIcon = (kind: string) => {
  const icon = statusIcon(kind);

  const img = document.createElement("img");
  img.src = icon ?? "";
  img.alt = "";
  img.draggable = false;

  return img;
};

const readBestKills = () => {
  try {
    return Number(localStorage.getItem("ba-best-kills") ?? "0") || 0;
  } catch {
    return 0;
  }
};

const writeBestKills = (kills: number) => {
  try {
    localStorage.setItem("ba-best-kills", `${kills}`);

    return true;
  } catch {
    return false;
  }
};

const endTitleClass = (me: Unit | null, won: boolean) => {
  if (!me) {
    return "";
  }

  return won ? "win" : "loss";
};

const endTitle = (me: Unit | null, won: boolean) => {
  if (!me) {
    return "MATCH COMPLETE";
  }

  return won ? "VICTORY" : "DEFEAT";
};

const winnerSigil = (winner: Unit | undefined) =>
  winner && winner.kind === "hero" && winner.champId
    ? `<img class="ba-es" src="${portrait(winner.champId)}" alt="">`
    : "";

const goalBannerOpacity = (t: number) => {
  if (t < 3) {
    return "1";
  }

  return t < 3.5 ? ((3.5 - t) * 2).toFixed(2) : "0";
};

const hpTier: (frac: number) => "hi" | "mid" | "low" = (frac) => {
  if (frac >= 0.55) {
    return "hi";
  }

  return frac >= 0.3 ? "mid" : "low";
};

const HELD_WORDS = [
  ["stun", "STUNNED"],
  ["silence", "SILENCED"],
  ["hex", "HEXED"],
  ["root", "ROOTED"],
] as const;

const heldBy = (me: Unit, now: number) => {
  if (!me.alive) {
    return null;
  }

  const camp = SPAWNS.some(
    (sp) => sp.slot !== me.slot && Math.hypot(me.x - sp.x, me.y - sp.y) <= SPAWN_GUARD_RADIUS,
  );

  if (camp) {
    return { until: now + 1e9, word: "ENEMY CAMP" };
  }

  for (const [kind, word] of HELD_WORDS) {
    const until = Math.max(0, ...me.statuses.filter((s) => s.kind === kind).map((s) => s.until));

    if (until > now) {
      return { until, word };
    }
  }

  return null;
};

const ARROW_HALF = 20;
const RING_BELOW = 0.95;
const KEY_TAB = 18;

interface Box {
  bottom: number;
  left: number;
  right: number;
  top: number;
}

const under = (box: Box, x: number, y: number) =>
  x > box.left - ARROW_HALF &&
  x < box.right + ARROW_HALF &&
  y > box.top - ARROW_HALF &&
  y < box.bottom + ARROW_HALF;

const slideOff = (boxes: readonly Box[], x: number, y: number) => {
  if (!boxes.some((box) => under(box, x, y))) {
    return { x, y };
  }

  const xs = [x, ...boxes.flatMap((box) => [box.left - ARROW_HALF, box.right + ARROW_HALF])];
  const ys = [y, ...boxes.flatMap((box) => [box.top - ARROW_HALF, box.bottom + ARROW_HALF])];
  let best = { x, y };
  let least = Infinity;

  for (const px of xs) {
    for (const py of ys) {
      const far = Math.hypot(px - x, py - y);

      const onScreen =
        px >= ARROW_HALF &&
        px <= window.innerWidth - ARROW_HALF &&
        py >= ARROW_HALF &&
        py <= window.innerHeight - ARROW_HALF;

      if (far < least && onScreen && !boxes.some((box) => under(box, px, py))) {
        best = { x: px, y: py };
        least = far;
      }
    }
  }

  return best;
};

const DEBUFF_KINDS = new Set(["stun", "root", "slow", "dot", "damageAmp", "hex"]);

const END_HOLD_S = 1.5;
const END_QUIET_S = 0.7;
const FALL_SHOWS_MS = 700;
const HIT_DIR_MS = 520;
const HIT_DIR_FADE_MS = 260;

const TIPS: string[] = [
  "Dashing grants brief invulnerability",
  "Buy items while standing at base",
  "The throne pays bonus gold",
  "The leader carries a 650g bounty",
  "Grab coins where the golem throws",
  "Green pads give items, or gold when your belt is full",
  "Defeat camp guards for gold",
  "Hopping dodges skillshots",
  "Heal fast inside your base",
  "Kill streaks pay extra gold",
];

const htmlText = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const nextButton = (buttons: HTMLButtonElement[], from: HTMLButtonElement, step: MenuStep) => {
  const a = from.getBoundingClientRect();
  const sideways = step === "left" || step === "right";
  const sign = step === "left" || step === "up" ? -1 : 1;
  let best: HTMLButtonElement | null = null;
  let bestCost = Infinity;

  for (const button of buttons) {
    const b = button.getBoundingClientRect();
    const dx = b.left + b.width / 2 - a.left - a.width / 2;
    const dy = b.top + b.height / 2 - a.top - a.height / 2;
    const along = (sideways ? dx : dy) * sign;
    const cost = along + Math.abs(sideways ? dy : dx) * 3;

    const sameRow = !sideways || Math.abs(dy) < Math.max(a.height, b.height) * 0.8;

    if (sameRow && along > 4 && cost < bestCost) {
      best = button;
      bestCost = cost;
    }
  }

  return best;
};

const heroesByKills = (w: World) =>
  [...w.units.values()]
    .filter((u) => u.kind === "hero")
    .toSorted((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.slot - b.slot);

const standingRows = (w: World, me: Unit | null) => {
  const heroes = heroesByKills(w).toSorted(
    (a, b) => Number(b.team === w.winner) - Number(a.team === w.winner),
  );

  const rows = heroes.map((u, i) => {
    const color = hex(u.id === me?.id ? LOCAL_COLOR : slotColor(u.slot));

    return `<div class="ba-st${u.id === me?.id ? " me" : ""}"><b>${i + 1}</b><img src="${portrait(u.champId)}" alt="" style="border-color:${color}"><span>${htmlText(u.name)}</span><em>${u.kills}</em><i>${u.deaths}</i><i>${u.assists}</i></div>`;
  });

  return `<div class="ba-sts"><div class="ba-st head"><b></b><u></u><span></span><em>KILLS</em><i>DEATHS</i><i>ASSISTS</i></div>${rows.join("")}</div>`;
};

const ORDINAL = ["1st", "2nd", "3rd", "4th", "5th", "6th"];

export type MatchActions =
  | { kind: "offline"; rematch: () => void }
  | { kind: "online"; canRematch: () => boolean; rematch: () => void };

const sealKitActivation = (event: KeyboardEvent) => {
  if (event.key === "Enter" || event.key === " ") {
    event.stopPropagation();
  }
};

export interface ShopCallbacks {
  buy: (itemId: string) => void;
  canShop: () => boolean;
}

interface AbilityEl {
  wrap: HTMLDivElement;
  img: HTMLImageElement;
  cdText: HTMLDivElement;
  pips: HTMLDivElement;
  lastCd: number;
  lastRank: number;
  wasOnCd: boolean;
  lastText: string;
}

interface ItemSocket {
  chip: HTMLDivElement;
  img: HTMLImageElement;
  cd: HTMLDivElement;
  lastPct: number;
  lastText: string;
  lastRdy: boolean;
}

interface BuffEl {
  ring: HTMLElement;
  sec: HTMLElement;
  lastT: number;
  lastSec: string;
}

interface Arrow {
  el: HTMLDivElement;
  lastTf: string;
  on: boolean;
}

interface Plate {
  wrap: HTMLDivElement;
  fill: HTMLDivElement;
  name: HTMLDivElement;
  shown: boolean;
  torn: number;
  x: number;
  y: number;
  hp: string;
}

const PLATE_SETTLE_S = 0.2;

const byId = (id: string) => {
  const el = document.querySelector(`#${id}`);

  if (!(el instanceof HTMLElement)) {
    throw new TypeError(`hud: missing #${id}`);
  }

  return el;
};

const query = (root: HTMLElement, sel: string) => {
  const el = root.querySelector(sel);

  return el instanceof HTMLElement ? el : root;
};

const arrowEl = (id: string) => {
  const el = byId(id);

  return el instanceof HTMLDivElement ? el : document.createElement("div");
};

const injectStyle = () => {
  ensureTheme();
  const s = document.createElement("style");
  s.textContent = HUD_STYLE;
  document.head.append(s);
};

export class Hud {
  private readonly root: HTMLElement;
  private readonly plates = new Map<string, Plate>();
  private plateAnchors: ((id: string) => PlateAnchor | null) | null = null;
  private plateKeepOut: ScreenBox[] = [];
  private plateKeepOutAt = 0;
  private kitButton: HTMLButtonElement | null = null;
  private kitAction: (() => void) | null = null;
  private coinState: ReturnType<typeof coinObjective> | null = null;
  private deliveryState: ReturnType<typeof deliveryObjective> | null = null;
  private timerEl!: HTMLElement;
  private goalEl!: HTMLElement;
  private objCoinEl!: HTMLElement;
  private objDropEl!: HTMLElement;
  private boardEl!: HTMLElement;
  private notices!: HudNotices;
  private hpFill!: HTMLElement;
  private hpGhostEl!: HTMLElement;
  private hpTicksEl!: HTMLElement;
  private hpText!: HTMLElement;
  private xpFill!: HTMLElement;
  private lvlBadge!: HTMLElement;
  private lvlEl!: HTMLElement;
  private goldEl!: HTMLElement;
  private buffsEl!: HTMLElement;
  private readonly abilityEls = new Map<AbilityKey, AbilityEl>();
  private respawnEl!: HTMLElement;
  private respawnSlain!: HTMLElement;
  private respawnRing!: HTMLElement;
  private respawnTimer!: HTMLElement;
  private respawnTip!: HTMLElement;
  private itemsEl!: HTMLElement;
  private readonly itemSockets: ItemSocket[] = [];
  private itemTaps: number[] = [];
  private itemSig = "";
  private minimap!: HTMLCanvasElement;
  private mmCtx!: CanvasRenderingContext2D;
  private mmGround: HTMLCanvasElement | null = null;
  private shopEl!: HTMLElement;
  private shopOpen = false;
  private endEl!: HTMLElement;
  private shownEnd = false;
  private goalBanner!: HTMLElement;
  private hintEl!: HTMLElement;
  private introEl!: HTMLElement;
  private reticleEl!: HTMLElement;
  private hitDirEl!: HTMLElement;
  private menuBtn!: HTMLButtonElement;
  private arrowCoin!: Arrow;
  private arrowDelivery!: Arrow;
  private readonly lowHpEl: HTMLDivElement;
  private readonly lowHpEl2: HTMLDivElement;
  private readonly remeasureTopBand = () => {
    this.plateKeepOutAt = 0;
  };

  private champBound = "";
  private lastReadySoundAt = 0;
  private hpGhost = 1;
  private lastNow = 0;
  private lastLevel = 0;
  private lastMaxHp = 0;
  private lastHpStep = -1;
  private lastGhostStep = -1;
  private lastXpStep = -1;
  private lastHpTextStr = "";
  private lastHpTier = "";
  private lastGoldStr = "";
  private lastTimerStr = "";
  private lastGoalStr = "";
  private lastObjCoin = "";
  private lastObjDrop = "";
  private readonly buffSeen = new Map<string, { seenAt: number; until: number }>();
  private readonly buffEls = new Map<string, BuffEl>();
  private buffSig = "";
  private readonly buffScratch: { kind: string; until: number }[] = [];
  private rankEl!: HTMLElement;
  private boardSig = "";
  private boardForced = false;
  private boardTapped = false;
  private lastAttackSeen = 0;
  private fireUntil = 0;
  private hitFlashUntil = 0;
  aimBlocked = false;
  private reticleBlocked = false;
  private reticleVisible = false;
  private lastHitSeen = 0;
  private hitDirUntil = 0;
  private endFor = 0;
  private fellAt = 0;
  private endQuiet = 0;
  private lastHitDirDeg = 1e9;
  private lastHitDirOp = -1;
  private respawnShown = false;
  private respawnFor = 0;
  private lastRespawnText = "";
  private lastRespawnPct = -1;
  private lastRespawnCeil = -1;
  private introText = "";
  private hintText = "";
  private lastBannerOp = "";
  private heldEl!: HTMLElement;
  private abilitiesEl!: HTMLElement;
  private heldText!: HTMLElement;
  private heldWord = "";
  private heldTop = -1;
  private heldAside = 0;
  private heldFrom = 0;
  private bestStreak = 0;
  private lastMe: Unit | null = null;
  private lastLowOp = -1;
  private lastLowOp2 = -1;
  private hbPhase = -1;
  private sawSuddenDeath = false;
  private readonly onVisibilityChange = () => {
    this.notices.setHidden(document.hidden);
    this.showHint("");
    this.showIntro("");
  };

  private readonly view: View;
  private readonly fx: Fx;
  private readonly shop: ShopCallbacks;
  private readonly matchActions: MatchActions;

  constructor(view: View, fx: Fx, shop: ShopCallbacks, matchActions: MatchActions) {
    this.view = view;
    this.fx = fx;
    this.shop = shop;
    this.matchActions = matchActions;
    this.root = byId("hud");
    injectStyle();
    this.build();
    document.addEventListener("visibilitychange", this.onVisibilityChange);
    this.lowHpEl = document.createElement("div");
    this.lowHpEl.style.cssText =
      "position:fixed;inset:0;pointer-events:none;z-index:7;opacity:0;transition:opacity .15s;" +
      "background:radial-gradient(ellipse at center, transparent 45%, rgba(190,20,20,0.85) 130%)";
    document.body.append(this.lowHpEl);
    this.lowHpEl2 = document.createElement("div");
    this.lowHpEl2.style.cssText =
      "position:fixed;inset:0;pointer-events:none;z-index:7;opacity:0;transition:opacity .15s;" +
      "box-shadow:inset 0 0 90px rgba(190,20,20,.55)";
    document.body.append(this.lowHpEl2);
  }

  private get presentationBlocked() {
    return this.notices.blocked;
  }

  private get sfx() {
    return this.fx.audio;
  }

  setPlateAnchors(read: (id: string) => PlateAnchor | null) {
    this.plateAnchors = read;
  }

  setKitAction(open: () => void) {
    this.kitAction = open;

    if (this.kitButton) {
      this.kitButton.hidden = false;
    }
  }

  private build() {
    this.root.innerHTML = `
      <div id="ba-hitdir"></div>
      <div id="ba-plates"></div>
      <div id="ba-top">
        <div id="ba-timer">8:00</div>
        <div id="ba-goal"></div>
        <div id="ba-objective"><span class="coin"></span><span class="drop"></span></div>
      </div>
      <div id="ba-board"></div>
      <div id="ba-rank"></div>
      <div id="ba-feed"></div>
      <button id="ba-menu-btn" class="ba-side-btn" type="button">PAUSE</button>
      <button id="ba-kit-btn" class="ba-side-btn" type="button" hidden>YOUR KIT</button>
      <div id="ba-toasts"></div>
      <div id="ba-bottom">
        <div id="ba-left">
        <div id="ba-hint"></div>
        <div id="ba-buffs"></div>
        <div id="ba-vitals">
          <div id="ba-vrow">
            <div id="ba-lvlbadge"><span id="ba-lvl">1</span></div>
            <div class="ba-bar hp"><div id="ba-hpghost"></div><div id="ba-hpfill" class="hi"></div><div id="ba-ticks"></div><span id="ba-hptext"></span></div>
          </div>
          <div class="ba-bar xp"><div id="ba-xpfill"></div></div>
        </div>
        <div id="ba-items"></div>
        <div id="ba-meta"><span id="ba-gold">0</span></div>
        </div>
        <div id="ba-abilities"></div>
      </div>
      <div id="ba-goal-banner"><b>FIRST TO ${KILL_GOAL_FFA} KILLS</b><span>or the most when time runs out</span></div>
      <div id="ba-intro"></div>
      <div id="ba-arrow-coin" class="ba-arrow">◆</div>
      <div id="ba-arrow-delivery" class="ba-arrow">▲</div>
      <div id="ba-reticle"><i></i><i></i><i></i><i></i><b></b></div>
      <div id="ba-cc"><span></span><i></i></div>
      <div id="ba-respawn" hidden>
        <div class="ba-rtitle" id="ba-rtitle">YOU DIED</div>
        <div class="ba-rslain" id="ba-rslain"></div>
        <div class="ba-rwrap"><div class="ba-rring"></div><div class="ba-rtimer"></div></div>
        <div class="ba-rtip" id="ba-rtip"></div>
      </div>
      <canvas id="ba-minimap" width="352" height="312"></canvas>
      <div id="ba-shop" hidden></div>
      <div id="ba-end" hidden></div>`;

    this.timerEl = byId("ba-timer");
    this.goalEl = byId("ba-goal");
    window.addEventListener("resize", this.remeasureTopBand);
    const obj = byId("ba-objective");
    this.objCoinEl = obj.children[0] instanceof HTMLElement ? obj.children[0] : obj;
    this.objDropEl = obj.children[1] instanceof HTMLElement ? obj.children[1] : obj;
    this.boardEl = byId("ba-board");
    this.rankEl = byId("ba-rank");
    this.notices = new HudNotices(this.fx, byId("ba-feed"), byId("ba-toasts"));
    this.hpFill = byId("ba-hpfill");
    this.hpGhostEl = byId("ba-hpghost");
    this.hpTicksEl = byId("ba-ticks");
    this.hpText = byId("ba-hptext");
    this.xpFill = byId("ba-xpfill");
    this.lvlBadge = byId("ba-lvlbadge");
    this.lvlEl = byId("ba-lvl");
    this.goldEl = byId("ba-gold");
    this.buffsEl = byId("ba-buffs");
    this.respawnEl = byId("ba-respawn");
    this.respawnSlain = query(this.respawnEl, ".ba-rslain");
    this.respawnRing = query(this.respawnEl, ".ba-rring");
    this.respawnTimer = query(this.respawnEl, ".ba-rtimer");
    this.respawnTip = query(this.respawnEl, ".ba-rtip");
    this.itemsEl = byId("ba-items");
    const minimap = byId("ba-minimap");

    if (!(minimap instanceof HTMLCanvasElement)) {
      throw new TypeError("hud: #ba-minimap is not a canvas");
    }

    const mmCtx = minimap.getContext("2d");

    if (!mmCtx) {
      throw new Error("hud: minimap 2d context unavailable");
    }

    this.minimap = minimap;
    this.mmCtx = mmCtx;
    this.shopEl = byId("ba-shop");
    this.endEl = byId("ba-end");
    this.goalBanner = byId("ba-goal-banner");
    this.heldEl = byId("ba-cc");
    this.heldText = query(this.heldEl, "span");
    this.hintEl = byId("ba-hint");
    this.introEl = byId("ba-intro");
    this.reticleEl = byId("ba-reticle");
    this.hitDirEl = byId("ba-hitdir");
    const menuBtn = byId("ba-menu-btn");
    this.menuBtn =
      menuBtn instanceof HTMLButtonElement ? menuBtn : document.createElement("button");
    this.menuBtn.addEventListener("click", pauseGame);
    this.menuBtn.addEventListener("pointerup", (event) => {
      if (event.pointerType === "touch") {
        pauseGame();
      }
    });
    const kit = document.querySelector("#ba-kit-btn");

    if (kit instanceof HTMLButtonElement) {
      this.kitButton = kit;
      kit.addEventListener("click", (event) => {
        event.stopPropagation();

        if (!this.shownEnd && !this.presentationBlocked) {
          this.kitAction?.();
        }
      });

      for (const name of ["pointerdown", "pointerup"]) {
        kit.addEventListener(name, (event) => {
          event.stopPropagation();
        });
      }

      kit.addEventListener("keydown", sealKitActivation);
      kit.addEventListener("keyup", sealKitActivation);
    }

    this.arrowCoin = { el: arrowEl("ba-arrow-coin"), lastTf: "", on: false };
    this.arrowDelivery = { el: arrowEl("ba-arrow-delivery"), lastTf: "", on: false };

    this.timerEl.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.boardTapped = !this.boardTapped;
    });

    const abilEl = byId("ba-abilities");
    this.abilitiesEl = abilEl;

    for (const key of ALL_ABILITY_KEYS) {
      if (key === "DASH") {
        const gap = document.createElement("div");
        gap.className = "ba-abil-gap";
        abilEl.append(gap);
      }

      const wrap = document.createElement("div");
      wrap.className = abilityTileClass(key);
      const img = document.createElement("img");
      img.className = "ba-ic";
      img.alt = "";
      img.draggable = false;
      const cd = document.createElement("div");
      cd.className = "ba-cd";
      const keycap = document.createElement("div");
      keycap.className = "ba-key";
      keycap.textContent = KEYCAP[key];
      const cdText = document.createElement("div");
      cdText.className = "ba-cdtext";
      const pips = document.createElement("div");
      pips.className = "ba-pips";
      wrap.append(img, cd, keycap, cdText, pips);
      abilEl.append(wrap);
      this.abilityEls.set(key, {
        cdText,
        img,
        lastCd: -1,
        lastRank: -1,
        lastText: "",
        pips,
        wasOnCd: false,
        wrap,
      });
    }

    for (let i = 0; i < MAX_ITEMS; i += 1) {
      const chip = document.createElement("div");
      chip.className = "ba-item-chip empty";
      const img = document.createElement("img");
      img.className = "ba-ii";
      img.alt = "";
      img.draggable = false;
      const key = document.createElement("span");
      key.className = "ba-ik";
      key.textContent = this.ITEM_KEYS[i] ?? "";
      const cd = document.createElement("div");
      cd.className = "ba-icd";
      chip.append(img, key, cd);
      const slot = i;
      chip.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.itemTaps.push(slot);
      });
      this.itemsEl.append(chip);
      this.itemSockets.push({ cd, chip, img, lastPct: -1, lastRdy: false, lastText: "" });
    }

    this.buildShop();
  }

  private buildShop() {
    const rows = ITEMS.map(
      (it) =>
        `<button class="ba-item${it.active ? " active-item" : ""}" data-id="${it.id}"><img class="ba-si" src="${iconUrl(it.icon)}" alt="" draggable="false"><span class="ba-icol"><span class="ba-iname">${it.name}</span><span class="ba-idesc">${it.desc}</span></span><span class="ba-icost">${it.cost}g</span></button>`,
    ).join("");

    this.shopEl.innerHTML = `<div class="ba-shop-head">SHOP <span class="ba-shop-hint"> </span><button type="button" class="ba-btn ba-shop-close">CLOSE</button></div><div class="ba-shop-grid">${rows}</div>`;

    this.shopEl.querySelector(".ba-shop-close")?.addEventListener("click", () => {
      this.toggleShop();
    });

    for (const btn of this.shopEl.querySelectorAll<HTMLButtonElement>(".ba-item")) {
      btn.addEventListener("click", () => {
        const { id } = btn.dataset;

        if (id === undefined || id === "") {
          return;
        }

        const it = ITEM_BY_ID[id];
        const me = this.lastMe;

        if (it && me && me.gold >= it.cost && me.items.length < MAX_ITEMS) {
          this.sfx.uiBuy();
        } else {
          this.sfx.uiDeny();
        }

        this.shop.buy(id);
      });
    }
  }

  /** Drain belt-chip taps (slots 0-5). The touch complement to the 5–0 keys. */
  consumeItemTaps() {
    if (this.itemTaps.length === 0) {
      return this.itemTaps;
    }

    const taps = this.itemTaps;
    this.itemTaps = [];

    return taps;
  }

  toggleShop() {
    if (this.shownEnd) {
      return;
    }

    this.shopOpen = !this.shopOpen;
    this.shopEl.hidden = !this.shopOpen;

    if (this.shopOpen) {
      this.sfx.uiOpen();
    } else {
      this.sfx.uiClose();
    }
  }
  get isShopOpen() {
    return this.shopOpen;
  }

  /** Intro overlay: "3" / "2" / "1" / "FIGHT!" numerals or the online joining
   *  banner (any short line). The scene drives timing; empty string hides.
   *  Change-gated internally — safe to call every frame. */
  showIntro(requested: string) {
    const text = this.shownEnd || this.presentationBlocked ? "" : requested;

    if (text === this.introText) {
      return;
    }

    this.introText = text;
    const el = this.introEl;

    if (text === "") {
      el.classList.remove("show");

      return;
    }

    el.textContent = text;
    el.classList.toggle("fight", text === "FIGHT!");
    el.classList.toggle("small", text.length > 6);
    el.classList.add("show");
    el.classList.remove("pop");
    el.getBoundingClientRect();
    el.classList.add("pop");
  }

  /** Contextual hint slot (fed by render/hints.ts via the scene). Empty hides. */
  showHint(requested: string) {
    const waits = this.shownEnd || this.presentationBlocked || this.lastBannerOp !== "0";
    const text = waits ? "" : requested;

    if (text === this.hintText) {
      return;
    }

    this.hintText = text;

    if (text === "") {
      this.hintEl.classList.remove("show");
    } else {
      this.hintEl.textContent = text;
      this.hintEl.classList.add("show");
    }
  }

  update(
    w: World,
    me: Unit,
    scoreHeld = false,
    frameDt = Math.max(0, (w.now - this.lastNow) / 1000),
  ) {
    if (this.shownEnd && (w.phase !== "ended" || w.winner === null || w.winner === "")) {
      this.updateEnd(w, me);
    }

    this.ageEnd(frameDt);
    this.notices.update(frameDt);
    this.lastMe = me;

    if (me.killStreak > this.bestStreak) {
      this.bestStreak = me.killStreak;
    }

    if (w.phase === "ended") {
      this.updateEnd(w, me);
      this.notices.dropIncoming();
      this.lastNow = w.now;

      return;
    }

    if (w.suddenDeath && !this.sawSuddenDeath) {
      this.notices.queue("SUDDEN DEATH", "sudden");
    }

    this.sawSuddenDeath = w.suddenDeath;
    this.updateLowHp(w, me);
    this.updatePlates(w, me, frameDt);
    this.updateVitals(w, me);
    this.updateAbilities(w, me);
    this.updateItems(w, me);
    this.updateBuffs(w, me);
    this.updateTop(w);
    this.updateBoard(w, me, scoreHeld || this.boardTapped);
    this.updateRespawn(w, me);
    this.updateGoalBanner(w);
    this.updateReticle(w, me);
    this.updateHitDir(w, me);
    this.updateHeld(w, me);
    this.updateArrows();
    this.drawMinimap(w, me);

    if (this.shownEnd) {
      this.notices.dropIncoming();
    } else {
      this.notices.drain(w);
    }

    this.updateShop(me);
    this.updateEnd(w, me);
    this.lastNow = w.now;
  }

  /** A late visitor sees the accepted result without inventing a player seat. */
  updateUnassigned(w: World, frameDt: number) {
    this.ageEnd(frameDt);

    if (w.phase !== "ended") {
      return;
    }

    this.notices.update(frameDt);
    this.lastMe = null;
    this.updateEnd(w, null);
    this.notices.dropIncoming();
    this.lastNow = w.now;
  }

  /** Only an accepted new match rewinds these sim-clock cursors. Baseline its
   * observed hits; neither a stale ring nor a ready/respawn cue may replay. */
  resetMatch(w: World, me: Unit | null) {
    this.coinState = null;
    this.deliveryState = null;
    this.plateKeepOutAt = 0;
    this.notices.reset();
    this.shownEnd = false;
    this.endEl.hidden = true;
    this.root.classList.remove("ba-ended");
    this.shopOpen = false;
    this.shopEl.hidden = true;
    this.boardTapped = false;
    this.boardForced = false;
    this.boardSig = "";
    this.boardEl.classList.remove("force");
    this.boardEl.textContent = "";

    for (const plate of this.plates.values()) {
      plate.wrap.remove();
    }

    this.plates.clear();

    for (const arrow of [this.arrowCoin, this.arrowDelivery]) {
      arrow.on = false;
      arrow.el.classList.remove("on");
    }

    this.itemTaps = [];
    this.bestStreak = me?.killStreak ?? 0;
    this.sawSuddenDeath = false;
    this.lastMe = null;
    this.lastReadySoundAt = w.now;
    this.lastNow = w.now;
    this.lastAttackSeen = me?.lastAttackAt ?? 0;
    this.lastHitSeen = me?.lastHitAt ?? 0;
    this.hitDirUntil = 0;
    this.hitFlashUntil = 0;
    this.fireUntil = 0;
    this.reticleVisible = false;
    this.reticleEl.classList.remove("show", "fire", "hit", "hitcrit");
    this.lastHitDirDeg = 1e9;
    this.lastHitDirOp = 0;
    this.hitDirEl.style.opacity = "0";
    this.lowHpEl2.style.opacity = "0";
    this.lowHpEl.style.opacity = "0";
    this.lastLowOp2 = 0;
    this.lastLowOp = 0;
    this.hbPhase = -1;
    this.lastLevel = 0;
    this.lvlBadge.classList.remove("lvlup");
    this.hpGhost = me ? Math.max(0, Math.min(1, me.hp / Math.max(1, me.maxHp))) : 1;
    this.respawnShown = false;
    this.respawnFor = 0;
    this.lastRespawnCeil = -1;
    this.respawnEl.hidden = true;
    this.buffSeen.clear();
    this.buffEls.clear();
    this.buffScratch.length = 0;
    this.buffSig = "";
    this.buffsEl.textContent = "";

    for (const el of this.abilityEls.values()) {
      el.wasOnCd = false;
      el.wrap.classList.remove("ready");
    }

    this.showHint("");
    this.showIntro("");
  }

  setPaused(paused: boolean) {
    this.notices.setPaused(paused);

    if (paused) {
      this.showHint("");
      this.showIntro("");
    }
  }

  dispose() {
    window.removeEventListener("resize", this.remeasureTopBand);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    this.lowHpEl.remove();
    this.lowHpEl2.remove();
  }

  private updateLowHp(w: World, me: Unit) {
    const frac = me.alive ? me.hp / Math.max(1, me.maxHp) : 1;
    let op = 0;
    let op2 = 0;

    if (frac < 0.35) {
      const base = ((0.35 - frac) / 0.35) * 0.55;
      op = base;

      if (frac < 0.2) {
        const s = Math.sin(w.now * 0.006);
        op = base * (0.8 + 0.2 * s);
        op2 = base * (0.8 - 0.2 * s);
        const phase = Math.floor(w.now / 900);

        if (phase !== this.hbPhase) {
          this.hbPhase = phase;
          this.sfx.heartbeat();
        }
      }
    }

    const q = Math.round(op * 100);

    if (q !== this.lastLowOp) {
      this.lastLowOp = q;
      this.lowHpEl.style.opacity = (q / 100).toFixed(2);
    }

    const q2 = Math.round(op2 * 100);

    if (q2 !== this.lastLowOp2) {
      this.lastLowOp2 = q2;
      this.lowHpEl2.style.opacity = (q2 / 100).toFixed(2);
    }
  }

  private drawMinimap(w: World, me: Unit) {
    const ctx = this.mmCtx;
    const W = this.minimap.width;
    const H = this.minimap.height;
    const cx = W / 2;
    const cy = H / 2;
    const frameR = W / 2 - 8;
    const scale = (frameR - 4) / HEX_R;
    const px = (x: number) => cx + x * scale;
    const py = (y: number) => cy + y * scale;

    const dot = (x: number, y: number, r: number, fill: string, rim = "#fff", rimWidth = 3) => {
      ctx.beginPath();
      ctx.arc(px(x), py(y), r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = rim;
      ctx.lineWidth = rimWidth;
      ctx.stroke();
    };

    const hexPath = () => {
      ctx.beginPath();

      for (let i = 0; i < 6; i += 1) {
        const a = (i * Math.PI) / 3;
        ctx.lineTo(cx + Math.cos(a) * frameR, cy + Math.sin(a) * frameR);
      }

      ctx.closePath();
    };

    const ground = this.mmGround ?? paintTerrain(W, H, W / 2 / scale);
    this.mmGround = ground;
    ctx.clearRect(0, 0, W, H);
    ctx.lineJoin = "round";
    ctx.save();
    hexPath();
    ctx.clip();
    ctx.drawImage(ground, 0, 0);

    for (const s of SPAWNS) {
      const home = s.slot === me.slot;
      dot(s.x, s.y, home ? 12 : 8, home ? hex(LOCAL_COLOR) : "#ecd3a0", home ? "#fff" : "#5b3820");
    }

    ctx.beginPath();
    ctx.arc(cx, cy, ARENA.throne.radius * scale, 0, Math.PI * 2);
    ctx.strokeStyle = "#ffd23e";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.restore();

    hexPath();
    ctx.strokeStyle = "#5b3820";
    ctx.lineWidth = 15;
    ctx.stroke();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 6;
    ctx.stroke();

    for (const d of w.deliveries) {
      ctx.fillStyle = "#17b487";
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(px(d.x) - 7, py(d.y) - 7, 14, 14, 4);
      ctx.fill();
      ctx.stroke();
    }

    for (const coin of w.coins) {
      dot(coin.x, coin.y, 5, "#ffc21f", "#8a4a06", 2);
    }

    for (const u of w.units.values()) {
      if (u.kind !== "hero" || !u.alive || u.id === me.id) {
        continue;
      }

      const lead = w.leaderId === u.team;
      dot(u.x, u.y, lead ? 10 : 8, hex(slotColor(u.slot)), lead ? "#ffd23e" : "#fff", lead ? 5 : 3);
    }

    if (!me.alive) {
      return;
    }

    ctx.save();
    ctx.translate(px(me.x), py(me.y));
    ctx.rotate(Math.PI - Math.atan2(me.aimX, me.aimY));
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(11, 11);
    ctx.lineTo(0, 5);
    ctx.lineTo(-11, 11);
    ctx.closePath();
    ctx.strokeStyle = "#35200f";
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = hex(LOCAL_COLOR);
    ctx.fill();
    ctx.restore();
  }

  private refreshPlateKeepOut(w: World) {
    if (w.now < this.plateKeepOutAt) {
      return;
    }

    this.plateKeepOutAt = w.now + 80;
    this.plateKeepOut = [];

    for (const id of PLATE_KEEP_OUT_IDS) {
      const element = document.querySelector<HTMLElement>(`#${id}`);

      if (
        element === null ||
        element.hidden !== false ||
        (id === "ba-goal-banner" && w.gameTime >= 3.5)
      ) {
        continue;
      }

      const box = element.getBoundingClientRect();

      if (box.width > 0 && box.height > 0) {
        this.plateKeepOut.push({
          bottom: box.bottom + 6,
          left: box.left - 6,
          right: box.right + 6,
          top: box.top - 6,
        });
      }
    }

    const pads = [...document.querySelectorAll(".ba-tbtn")].flatMap((el) => {
      const box = el.getBoundingClientRect();

      return box.width > 0 ? [box] : [];
    });

    if (pads.length > 0) {
      this.plateKeepOut.push({
        bottom: Math.max(...pads.map((box) => box.bottom)),
        left: Math.min(...pads.map((box) => box.left)),
        right: Math.max(...pads.map((box) => box.right)),
        top: Math.min(...pads.map((box) => box.top)),
      });
    }
  }

  private createPlate(u: Unit, me: Unit) {
    const wrap = document.createElement("div");
    wrap.className = `ba-plate${u.kind === "creep" ? " creep" : ""}`;
    const name = document.createElement("div");
    name.className = "ba-pname";
    name.style.color = plateNameColor(u, me);
    name.textContent = u.kind === "creep" ? "" : u.name;
    const bar = document.createElement("div");
    bar.className = "ba-php";
    const fill = document.createElement("div");
    fill.className = "ba-phpfill";
    fill.style.background = plateFillColor(u, me);
    bar.append(fill);
    wrap.append(name, bar);
    wrap.style.display = "none";
    byId("ba-plates").append(wrap);
    const plate = { fill, hp: "", name, shown: false, torn: 0, wrap, x: Number.NaN, y: Number.NaN };
    this.plates.set(u.id, plate);

    return plate;
  }

  private plateCandidate(w: World, u: Unit, me: Unit, distance: number) {
    const anchor = this.plateAnchors?.(u.id);

    const s = anchor
      ? this.view.worldToScreen(anchor.x, anchor.z, anchor.y)
      : this.view.worldToScreen(u.x, u.y, surfaceHeight(u.x, u.y) + 2);

    if (
      !s.visible ||
      s.x < 8 ||
      s.x > window.innerWidth - 8 ||
      s.y < 4 ||
      s.y > window.innerHeight - 8
    ) {
      return null;
    }

    const local = u.id === me.id;
    const recent = w.now - u.lastHitAt < 2000 && u.lastHitAt > 0;
    const compact = u.kind === "creep" || (!local && distance > 24 && !recent);
    const halfWidth = compact ? 17 : 56;
    const top = s.y - (compact ? 9 : 24);

    if (s.x < halfWidth || s.x > window.innerWidth - halfWidth || top < 4) {
      return null;
    }

    return {
      compact,
      distance,
      id: u.id,
      priority: platePriority(u, local, distance, recent),
      x: s.x,
      y: top,
    };
  }

  private updatePlates(w: World, me: Unit, dt: number) {
    this.refreshPlateKeepOut(w);
    const seen = new Set<string>();
    const candidates: PlateCandidate[] = [];

    for (const u of w.units.values()) {
      if ((u.kind !== "hero" && u.kind !== "creep") || !u.alive) {
        continue;
      }

      const stealthed = u.statuses.some((s) => s.kind === "stealth") && u.id !== me.id;

      if (stealthed) {
        continue;
      }

      const distance = Math.hypot(u.x - me.x, u.y - me.y);

      if (u.kind === "creep" && distance > 22) {
        continue;
      }

      seen.add(u.id);
      const plate = this.plates.get(u.id) ?? this.createPlate(u, me);
      const candidate = this.plateCandidate(w, u, me, distance);

      if (!candidate) {
        continue;
      }

      candidates.push({ ...candidate, shown: plate.shown });
      const hp = `${Math.max(0, (u.hp / u.maxHp) * 100)}%`;

      if (hp !== plate.hp) {
        plate.hp = hp;
        plate.fill.style.width = hp;
      }
    }

    const placed = this.placePlates(candidates, dt);

    for (const [id, plate] of this.plates) {
      if (!seen.has(id)) {
        plate.wrap.remove();
        this.plates.delete(id);
      } else if (plate.shown && !placed.has(id)) {
        plate.shown = false;
        plate.torn = 0;
        plate.wrap.style.display = "none";
      }
    }
  }

  private placePlates(candidates: PlateCandidate[], dt: number) {
    const readable = new Set(readablePlates(candidates, this.plateKeepOut).map(({ id }) => id));
    const placed = new Set<string>();
    const boxes: ScreenBox[] = [...this.plateKeepOut];
    const mine = candidates.find((c) => c.priority === 0);
    const fixed = mine ? [...this.plateKeepOut, plateBox(mine)] : this.plateKeepOut;

    for (const candidate of candidates) {
      const plate = this.plates.get(candidate.id);

      if (!plate) {
        continue;
      }

      const wanted = readable.has(candidate.id);
      plate.torn = wanted === plate.shown ? 0 : plate.torn + dt;

      const settled =
        candidate.priority === 0 || plate.torn >= PLATE_SETTLE_S || buried(candidate, fixed);

      if (settled ? !wanted : !plate.shown) {
        continue;
      }

      placed.add(candidate.id);
      placePlate(plate, candidate);
      boxes.push(plateBox(candidate));
    }

    this.fx.keepNumbersOff(mine ? [...boxes, headBox(mine)] : boxes);

    return placed;
  }

  private updateVitals(w: World, me: Unit) {
    const frac = Math.max(0, Math.min(1, me.hp / Math.max(1, me.maxHp)));
    const dt = Math.min(0.1, Math.max(0, (w.now - this.lastNow) / 1000));
    this.hpGhost = frac >= this.hpGhost ? frac : Math.max(frac, this.hpGhost - dt * 0.4);

    const hpStep = Math.round(frac * 500);

    if (hpStep !== this.lastHpStep) {
      this.lastHpStep = hpStep;
      this.hpFill.style.width = `${(hpStep / 5).toFixed(1)}%`;
    }

    const tier = hpTier(frac);

    if (tier !== this.lastHpTier) {
      this.lastHpTier = tier;
      this.hpFill.classList.remove("hi", "mid", "low");
      this.hpFill.classList.add(tier);
    }

    const ghostStep = Math.round(this.hpGhost * 200);

    if (ghostStep !== this.lastGhostStep) {
      this.lastGhostStep = ghostStep;
      this.hpGhostEl.style.width = `${(ghostStep / 2).toFixed(1)}%`;
    }

    const hpTextStr = `${Math.max(0, Math.ceil(me.hp))} / ${Math.ceil(me.maxHp)}`;

    if (hpTextStr !== this.lastHpTextStr) {
      this.lastHpTextStr = hpTextStr;
      this.hpText.textContent = hpTextStr;
    }

    if (me.maxHp !== this.lastMaxHp) {
      this.lastMaxHp = me.maxHp;
      this.hpTicksEl.style.backgroundSize = `${(250 / Math.max(1, me.maxHp)) * 100}% 100%`;
    }

    const lo = XP_CURVE[me.level - 1] ?? 0;
    const hiXp = XP_CURVE[me.level] ?? lo + 1;

    const xpFrac =
      me.level >= LEVEL_CAP ? 1 : Math.max(0, Math.min(1, (me.xp - lo) / Math.max(1, hiXp - lo)));

    const xpStep = Math.round(xpFrac * 200);

    if (xpStep !== this.lastXpStep) {
      this.lastXpStep = xpStep;
      this.xpFill.style.width = `${(xpStep / 2).toFixed(1)}%`;
    }

    if (me.level !== this.lastLevel) {
      const first = this.lastLevel === 0;
      this.lastLevel = me.level;
      this.lvlEl.textContent = `${me.level}`;

      if (!first) {
        this.lvlBadge.classList.remove("lvlup");
        this.lvlBadge.getBoundingClientRect();
        this.lvlBadge.classList.add("lvlup");
      }
    }

    const goldStr = `${Math.floor(me.gold)}g`;

    if (goldStr !== this.lastGoldStr) {
      this.lastGoldStr = goldStr;
      this.goldEl.textContent = goldStr;
    }
  }

  private updateAbilities(w: World, me: Unit) {
    const def = CHAMP_BY_ID[me.champId];

    if (!def) {
      return;
    }

    if (me.champId !== this.champBound) {
      this.champBound = me.champId;

      for (const [key, el] of this.abilityEls) {
        el.img.src = abilityIcon(me.champId, key);
        el.lastRank = -1;
      }
    }

    for (const [key, el] of this.abilityEls) {
      const slot = me.abilities[key];
      const ad = def.abilities[key];
      const readiness = abilityReadiness(me, key, w.now);
      el.wrap.classList.toggle("blocked", readiness.kind === "blocked");
      el.wrap.classList.toggle("queued", readiness.queued);
      const util = UTIL_KEYS.has(key);

      if (!util && slot.rank !== el.lastRank) {
        el.lastRank = slot.rank;
        el.pips.innerHTML = rankPips(slot.rank, ad.maxRank);
      }

      if (!util && slot.rank < 1) {
        lockAbilityTile(el, key);
        continue;
      }

      el.wrap.classList.remove("locked");
      const cdLeft = Math.max(0, (slot.readyAt - w.now) / 1000);
      const cdTotal = Math.max(0.01, valAt(ad.cooldown, util ? 1 : slot.rank));
      const frac = cdLeft > 0 ? Math.min(1, cdLeft / cdTotal) : 0;
      const pct = Math.round(frac * 100);

      if (pct !== el.lastCd) {
        el.lastCd = pct;
        el.wrap.style.setProperty("--cd", `${pct}`);
      }

      el.wrap.classList.toggle("oncd", frac > 0);

      if (el.wasOnCd && readiness.kind === "available" && !readiness.queued) {
        this.flashAbilityReady(el, w.now);
      }

      el.wasOnCd = frac > 0;
      const text = abilityTileText(readiness, cdLeft);

      if (text !== el.lastText) {
        el.lastText = text;
        el.cdText.textContent = text;
      }
    }
  }

  private flashAbilityReady(el: AbilityEl, now: number) {
    if (this.presentationBlocked) {
      return;
    }

    el.wrap.classList.remove("ready");
    el.wrap.getBoundingClientRect();
    el.wrap.classList.add("ready");

    if (now - this.lastReadySoundAt > 150) {
      this.lastReadySoundAt = now;
      this.sfx.abilityReady();
    }
  }

  private readonly ITEM_KEYS = ["5", "6", "7", "8", "9", "0"];
  private updateItems(w: World, me: Unit) {
    const sig = `${this.shopOpen}:${me.items.join(",")}`;

    if (sig !== this.itemSig) {
      this.itemSig = sig;

      for (const [i, sock] of this.itemSockets.entries()) {
        const id = me.items[i];
        const it = id !== undefined && id !== "" ? ITEM_BY_ID[id] : undefined;
        sock.chip.hidden = !it && !this.shopOpen;

        if (it) {
          sock.chip.className = `ba-item-chip${it.active ? " active" : ""}`;
          sock.img.src = iconUrl(it.icon);
        } else {
          sock.chip.className = "ba-item-chip empty";
        }

        sock.lastPct = -1;
        sock.lastText = "";
        sock.lastRdy = false;
        sock.cd.style.height = "0";
        sock.cd.textContent = "";
      }
    }

    for (let i = 0; i < MAX_ITEMS; i += 1) {
      const id = me.items[i];

      if (id === undefined || id === "") {
        continue;
      }

      const it = ITEM_BY_ID[id];

      if (!it?.active) {
        continue;
      }

      const sock = this.itemSockets[i];

      if (!sock) {
        continue;
      }

      const left = Math.max(0, ((me.itemReadyAt[id] ?? 0) - w.now) / 1000);

      const pct =
        it.active.cooldown > 0 ? Math.round(Math.min(1, left / it.active.cooldown) * 100) : 0;

      if (pct !== sock.lastPct) {
        sock.lastPct = pct;
        sock.cd.style.height = `${pct}%`;
      }

      const text = left > 0 ? left.toFixed(0) : "";

      if (text !== sock.lastText) {
        sock.lastText = text;
        sock.cd.textContent = text;
      }

      const rdy = left <= 0;

      if (rdy !== sock.lastRdy) {
        sock.lastRdy = rdy;
        sock.chip.classList.toggle("rdy", rdy);
      }
    }
  }

  private updateBuffs(w: World, me: Unit) {
    const chips = this.buffScratch;
    collectBuffChips(chips, w, me);

    for (const c of chips) {
      if (c.until < 0) {
        continue;
      }

      const prev = this.buffSeen.get(c.kind);

      if (!prev || c.until > prev.until) {
        this.buffSeen.set(c.kind, { seenAt: w.now, until: c.until });
      }
    }

    for (const kind of this.buffSeen.keys()) {
      if (!chips.some((c) => c.kind === kind)) {
        this.buffSeen.delete(kind);
      }
    }

    let sig = "";

    for (const c of chips) {
      sig += `${c.kind}|`;
    }

    if (sig !== this.buffSig) {
      this.buffSig = sig;
      this.rebuildBuffChips(chips);
    }

    for (const c of chips) {
      const el = this.buffEls.get(c.kind);

      if (!el) {
        continue;
      }

      let pct = 100;
      let secStr = "";

      if (c.until >= 0) {
        const seen = this.buffSeen.get(c.kind);
        const total = seen ? Math.max(1, c.until - seen.seenAt) : 1;
        const remainMs = Math.max(0, c.until - w.now);
        pct = Math.round(Math.min(1, remainMs / total) * 100);
        const remainS = remainMs / 1000;
        secStr = remainS >= 1 ? `${Math.ceil(remainS)}` : "";
      }

      if (pct !== el.lastT) {
        el.lastT = pct;
        el.ring.style.setProperty("--t", `${pct}`);
      }

      if (secStr !== el.lastSec) {
        el.lastSec = secStr;
        el.sec.textContent = secStr;
      }
    }
  }

  private rebuildBuffChips(chips: { kind: string; until: number }[]) {
    this.buffsEl.textContent = "";
    this.buffEls.clear();

    for (const c of chips) {
      const chip = document.createElement("div");
      chip.className = DEBUFF_KINDS.has(c.kind) ? "ba-buff debuff" : "ba-buff";
      chip.append(buffChipIcon(c.kind));
      const ring = document.createElement("i");
      ring.className = "ring";
      const sec = document.createElement("b");
      chip.append(ring, sec);
      this.buffsEl.append(chip);
      this.buffEls.set(c.kind, { lastSec: "", lastT: -1, ring, sec });
    }
  }

  private updateTop(w: World) {
    const remain = Math.max(0, w.matchTime - w.gameTime);
    const m = Math.floor(remain / 60);
    const s = Math.floor(remain % 60);
    const timerStr = `${m}:${s.toString().padStart(2, "0")}`;

    if (timerStr !== this.lastTimerStr) {
      this.lastTimerStr = timerStr;
      this.timerEl.textContent = timerStr;
      this.timerEl.classList.toggle("low", remain < 30);
    }

    const goalStr = w.suddenDeath ? "SUDDEN DEATH" : `FIRST TO ${w.killGoal}`;

    if (goalStr !== this.lastGoalStr) {
      this.lastGoalStr = goalStr;
      this.goalEl.textContent = goalStr;
    }

    this.coinState = coinObjective(w, this.lastMe, this.coinState?.target?.id ?? null);
    const coinStr = this.coinState.text;

    if (coinStr !== this.lastObjCoin) {
      this.lastObjCoin = coinStr;
      this.objCoinEl.textContent = coinStr;
      this.objCoinEl.className = this.coinState.live ? "coin live" : "coin";
    }

    this.deliveryState = deliveryObjective(w, this.lastMe, this.deliveryState?.target?.id ?? null);
    const dropStr = this.deliveryState.text;

    if (dropStr !== this.lastObjDrop) {
      this.lastObjDrop = dropStr;
      this.objDropEl.textContent = dropStr;
      this.objDropEl.className = this.deliveryState.live ? "drop live" : "drop";
    }
  }

  private updateBoard(w: World, me: Unit, scoreHeld: boolean) {
    if (scoreHeld !== this.boardForced) {
      this.boardForced = scoreHeld;
      this.boardEl.classList.toggle("force", scoreHeld);
    }

    const heroes = heroesByKills(w);

    let sig = scoreHeld ? "x" : "-";

    for (const u of heroes) {
      sig += `${u.id}:${u.kills}/${u.deaths}/${u.assists}/${Math.floor(u.gold)}/${u.items.length};`;
    }

    if (sig === this.boardSig) {
      return;
    }

    this.boardSig = sig;
    const place = heroes.findIndex((u) => u.id === me.id);
    const rival = heroes.find((u) => u.id !== me.id);
    this.rankEl.innerHTML = `<b>${ORDINAL[place] ?? ""}</b><span>${me.kills}</span>${rival ? `<i class="ba-dot" style="background:${hex(slotColor(rival.slot))}"></i><span>${rival.kills}</span>` : ""}`;
    this.boardEl.innerHTML = heroes
      .map((u) => {
        const col = u.id === me.id ? hex(LOCAL_COLOR) : hex(slotColor(u.slot));
        const lead = w.leaderId === u.team ? "★" : "";
        const kda = scoreHeld ? `${u.kills}/${u.deaths}/${u.assists}` : `${u.kills}/${u.deaths}`;

        const extra = scoreHeld
          ? `<span class="ba-rg">${Math.floor(u.gold)}g</span><span class="ba-ri">${u.items.length} it</span>`
          : "";

        return `<div class="ba-row${u.id === me.id ? " me" : ""}${scoreHeld ? " x" : ""}"><span class="ba-dot" style="background:${col}"></span><span class="ba-rn">${lead}${htmlText(u.name)}</span><span class="ba-rk">${kda}</span>${extra}</div>`;
      })
      .join("");
  }

  private updateRespawn(w: World, me: Unit) {
    if (!me.alive && me.respawnAt > 0) {
      const left = Math.max(0, (me.respawnAt - w.now) / 1000);

      if (!this.respawnShown) {
        this.respawnShown = true;
        this.fellAt = w.now;
        this.fx.clearNumbers();
      }

      this.respawnEl.hidden = w.now - this.fellAt < Math.min(FALL_SHOWS_MS, left * 500);

      if (this.respawnFor !== me.respawnAt) {
        this.respawnFor = me.respawnAt;
        this.respawnSlain.textContent = `Slain by ${this.fx.lastDeath?.killerName ?? "the arena"}`;
        this.respawnTip.textContent = `TIP: ${TIPS[me.deaths % TIPS.length]}`;
        this.lastRespawnCeil = -1;
      }

      const total = Math.max(0.1, respawnTime(me.level));
      const pct = Math.round(Math.min(1, Math.max(0, 1 - left / total)) * 100);

      if (pct !== this.lastRespawnPct) {
        this.lastRespawnPct = pct;
        this.respawnRing.style.setProperty("--cd", `${pct}`);
      }

      const text = `${left.toFixed(1)}s`;

      if (text !== this.lastRespawnText) {
        this.lastRespawnText = text;
        this.respawnTimer.textContent = text;
      }

      const ceilLeft = Math.ceil(left);

      if (ceilLeft !== this.lastRespawnCeil) {
        this.lastRespawnCeil = ceilLeft;

        if (ceilLeft >= 1 && ceilLeft <= 3) {
          this.sfx.respawnTick();
        }
      }
    } else if (this.respawnShown) {
      this.respawnShown = false;
      this.respawnEl.hidden = true;

      if (me.alive) {
        this.sfx.respawnGo();
      }
    }
  }

  private updateGoalBanner(w: World) {
    const t = w.gameTime;
    const op = goalBannerOpacity(t);

    if (op !== this.lastBannerOp) {
      this.lastBannerOp = op;
      this.goalBanner.style.opacity = op;
    }
  }

  private updateReticle(w: World, me: Unit) {
    const touch = document.body.classList.contains("ba-touch-on");
    const show = me.alive && !this.shopOpen && !touch && document.pointerLockElement !== null;

    if (show !== this.reticleVisible) {
      this.reticleVisible = show;
      this.reticleEl.classList.toggle("show", show);
    }

    if (!show) {
      return;
    }

    if (this.aimBlocked !== this.reticleBlocked) {
      this.reticleBlocked = this.aimBlocked;
      this.reticleEl.classList.toggle("blocked", this.aimBlocked);
    }

    if (me.lastAttackAt !== this.lastAttackSeen) {
      this.lastAttackSeen = me.lastAttackAt;
      this.fireUntil = w.now + 120;
      this.reticleEl.classList.add("fire");
    } else if (this.fireUntil > 0 && w.now >= this.fireUntil) {
      this.fireUntil = 0;
      this.reticleEl.classList.remove("fire");
    }

    const hits = this.fx.localHits;

    if (hits.length > 0) {
      let crit = false;

      for (const h of hits) {
        crit ||= h.crit;
      }

      hits.length = 0;
      this.hitFlashUntil = w.now + 150;
      this.reticleEl.classList.toggle("hit", !crit);
      this.reticleEl.classList.toggle("hitcrit", crit);
    } else if (this.hitFlashUntil > 0 && w.now >= this.hitFlashUntil) {
      this.hitFlashUntil = 0;
      this.reticleEl.classList.remove("hit", "hitcrit");
    }
  }

  /** Where the final standings sit on the screen, once they are up. */
  endCard() {
    const card = this.endEl.querySelector<HTMLElement>(".ba-end-card");

    return card && this.endEl.hidden === false
      ? { left: card.offsetLeft, top: card.offsetTop, width: card.offsetWidth }
      : null;
  }

  private seatHeld(me: Unit) {
    const feet = this.view.worldToScreen(me.x, me.y, surfaceHeight(me.x, me.y));
    const near = this.view.worldToScreen(me.x + 1, me.y, surfaceHeight(me.x, me.y));
    const across = Math.hypot(near.x - feet.x, near.y - feet.y);
    const bar = this.abilitiesEl.getBoundingClientRect();
    const right = (window.innerWidth + this.heldEl.offsetWidth) / 2;
    const aside = bar.width > 0 ? Math.min(0, Math.round(bar.left - KEY_TAB - right)) : 0;
    const lowest = window.innerHeight - this.heldEl.offsetHeight - 6;
    const top = Math.round(Math.min(lowest, feet.y + across * RING_BELOW));

    if (top !== this.heldTop) {
      this.heldTop = top;
      this.heldEl.style.top = `${top}px`;
    }

    if (aside !== this.heldAside) {
      this.heldAside = aside;
      this.heldEl.style.marginLeft = `${aside}px`;
    }
  }

  private updateHeld(w: World, me: Unit) {
    const held = heldBy(me, w.now);
    const word = held?.word ?? "";

    if (word !== this.heldWord) {
      this.heldWord = word;
      this.heldFrom = w.now;
      this.heldText.textContent = word;
      this.heldEl.classList.toggle("show", word !== "");
      this.hintEl.classList.toggle("quiet", word !== "");
      this.plateKeepOutAt = 0;
    }

    if (held) {
      const left = (held.until - w.now) / Math.max(1000, held.until - this.heldFrom);
      this.heldEl.style.setProperty("--t", `${Math.round(Math.min(1, left) * 100)}`);
      this.seatHeld(me);
    }
  }

  private updateHitDir(w: World, me: Unit) {
    if (!me.alive) {
      this.lastHitSeen = me.lastHitAt;
    }

    if (me.alive && me.lastHitAt > 0 && me.lastHitAt !== this.lastHitSeen) {
      this.lastHitSeen = me.lastHitAt;
      this.hitDirUntil = w.now + HIT_DIR_MS;
      const s1 = this.view.worldToScreen(me.x, me.y);
      const s2 = this.view.worldToScreen(me.x - me.lastHitDx * 4, me.y - me.lastHitDy * 4);
      const ang = Math.atan2(s2.y - s1.y, s2.x - s1.x);
      const deg = Math.round((ang * 180) / Math.PI + 90);

      if (deg !== this.lastHitDirDeg) {
        this.lastHitDirDeg = deg;
        this.hitDirEl.style.setProperty("--a", `${deg}deg`);
      }
    }

    const left = this.hitDirUntil - w.now;
    const op = left > 0 ? Math.min(1, left / HIT_DIR_FADE_MS) : 0;
    const q = Math.round(op * 50);

    if (q !== this.lastHitDirOp) {
      this.lastHitDirOp = q;
      this.hitDirEl.style.opacity = (q / 50).toFixed(2);
    }

    if (q > 0) {
      const at = this.view.worldToScreen(me.x, me.y);
      this.hitDirEl.style.left = `${Math.round(at.x)}px`;
      this.hitDirEl.style.top = `${Math.round(at.y)}px`;
    }
  }

  private updateArrows() {
    const coin = this.coinState?.target;
    this.placeArrow(this.arrowCoin, coin?.x, coin?.y);
    const drop = this.deliveryState?.target;
    this.placeArrow(this.arrowDelivery, drop?.x, drop?.y);
  }

  private placeArrow(a: Arrow, x?: number, y?: number) {
    if (x === undefined || y === undefined) {
      if (a.on) {
        a.on = false;
        a.el.classList.remove("on");
      }

      return;
    }

    const W = window.innerWidth;
    const H = window.innerHeight;
    const s = this.view.worldToScreen(x, y, surfaceHeight(x, y) + 1.4);
    const behind = !s.visible && s.x === 0 && s.y === 0;
    const onScreen = s.visible && s.x >= 0 && s.x <= W && s.y >= 0 && s.y <= H;

    if (onScreen) {
      if (a.on) {
        a.on = false;
        a.el.classList.remove("on");
      }

      return;
    }

    const edgeX = behind ? W / 2 : Math.max(40, Math.min(W - 40, s.x));
    const edgeY = behind ? H - 40 : Math.max(40, Math.min(H - 40, s.y));
    const { x: px, y: py } = slideOff(this.plateKeepOut, edgeX, edgeY);

    const deg = behind
      ? 180
      : Math.round((Math.atan2(py - H / 2, px - W / 2) * 180) / Math.PI + 90);

    const tf = `translate(${Math.round(px)}px,${Math.round(py)}px) translate(-50%,-50%) rotate(${deg}deg)`;

    if (tf !== a.lastTf) {
      a.lastTf = tf;
      a.el.style.transform = tf;
    }

    if (!a.on) {
      a.on = true;
      a.el.classList.add("on");
    }
  }

  private updateShop(me: Unit) {
    const inBase = this.shop.canShop();

    if (this.shopOpen && !inBase) {
      this.toggleShop();
    }

    if (!this.shopOpen) {
      return;
    }

    const full = me.items.length >= MAX_ITEMS;
    const note = this.shopEl.querySelector(".ba-shop-hint");

    if (note) {
      note.textContent = full ? "your bag is full" : `${Math.floor(me.gold)}g to spend`;
    }

    for (const btn of this.shopEl.querySelectorAll<HTMLButtonElement>(".ba-item")) {
      const it = ITEM_BY_ID[btn.dataset.id ?? ""];
      const canBuy = it !== undefined && me.gold >= it.cost && !full;
      btn.classList.toggle("afford", canBuy);
      btn.ariaDisabled = String(!canBuy);
    }
  }

  private updateEnd(w: World, me: Unit | null) {
    if (w.phase !== "ended" || w.winner === null || w.winner === "") {
      if (this.shownEnd) {
        this.shownEnd = false;
        this.endEl.hidden = true;
        this.root.classList.remove("ba-ended");
        this.notices.clear();
        this.bestStreak = me?.killStreak ?? 0;
        this.sawSuddenDeath = false;
      }

      return;
    }

    if (this.shownEnd) {
      this.syncRematchAction();

      return;
    }

    this.shownEnd = true;
    this.endFor = 0;
    this.endQuiet = END_QUIET_S;
    this.endEl.classList.add("fresh");
    this.notices.hold();
    this.showHint("");
    this.showIntro("");
    this.shopOpen = false;
    this.shopEl.hidden = true;
    this.boardTapped = false;
    this.itemTaps = [];
    this.root.classList.add("ba-ended");
    const won = me !== null && w.winner === me.team;
    const winner = [...w.units.values()].find((u) => u.team === w.winner);
    const best = readBestKills();
    const newBest = me !== null && me.kills > best;

    if (newBest) {
      writeBestKills(me?.kills ?? 0);
    }

    this.endEl.hidden = false;
    this.endEl.innerHTML = `
      <div class="ba-end-head">
        <div class="ba-end-title ${endTitleClass(me, won)}">${endTitle(me, won)}</div>
        <div class="ba-end-sub">${winnerSigil(winner)}${htmlText(winner?.name ?? "Someone")} takes the forest</div>
      </div>
      <div class="ba-end-card ba-sign">
        ${standingRows(w, me)}
        ${me ? this.endStatLine(me, best, newBest) : '<div class="ba-end-best">You joined after the final blow</div>'}
        <div class="ba-end-btns"><button class="ba-btn green" data-act="again">PLAY AGAIN</button><button class="ba-btn blue" data-act="hero">CHANGE HERO</button></div>
      </div>`;

    for (const btn of this.endEl.querySelectorAll<HTMLButtonElement>(".ba-btn")) {
      btn.addEventListener("click", () => {
        this.onEndButton(btn.dataset.act);
      });
    }

    this.syncRematchAction();

    if (winner) {
      this.notices.celebrate(winner.x, winner.y);
    }
  }

  private endStatLine(me: Unit, best: number, newBest: boolean) {
    const bestLine = newBest ? "NEW RECORD!" : `Record ${Math.max(best, me.kills)} kills`;

    const streak = Math.max(this.bestStreak, me.killStreak);
    const streakLine = streak > 1 ? `Best streak ${streak} · ` : "";

    return `<div class="ba-end-best${newBest ? " nb" : ""}">${streakLine}${bestLine}</div>`;
  }

  /** Move through whichever menu is open, by arrow key or D-pad. */
  menuStep(step: MenuStep) {
    const root = this.shownEnd ? this.endEl : this.shopEl;
    const buttons = [...root.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
    const focused = buttons.find((button) => button === document.activeElement);

    if (step === "confirm") {
      (focused ?? (this.shownEnd ? buttons[0] : undefined))?.click();

      return;
    }

    if (!focused) {
      (root.querySelector<HTMLButtonElement>(".ba-item") ?? buttons[0])?.focus();

      return;
    }

    nextButton(buttons, focused, step)?.focus();
  }

  private endPress() {
    const chosen = this.endFor >= END_HOLD_S && this.endQuiet >= END_QUIET_S;
    this.endQuiet = 0;

    return chosen;
  }

  private ageEnd(frameDt: number) {
    this.endFor += frameDt;
    this.endQuiet += frameDt;
    this.endEl.classList.toggle("fresh", this.endFor < END_HOLD_S);
  }

  private onEndButton(act: string | undefined) {
    if (!this.endPress()) {
      return;
    }

    if (act === "hero") {
      backToLobby();
    } else {
      this.matchActions.rematch();
    }
  }

  private syncRematchAction() {
    if (this.matchActions.kind !== "online") {
      return;
    }

    const button = this.endEl.querySelector<HTMLButtonElement>('[data-act="again"]');

    if (!button) {
      return;
    }

    const available = this.matchActions.canRematch();
    const label = available ? "START REMATCH" : "WAITING FOR HOST";

    if (button.textContent !== label) {
      button.textContent = label;
    }

    button.disabled = !available;
  }
}
