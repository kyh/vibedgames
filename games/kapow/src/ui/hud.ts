import { createSoundToggle } from "@repo/embed";
import type { MuteAccessor } from "@repo/embed";
import { MATCH_SIZE, MAX_BOMBS, MAX_RANGE, MAX_SPEED_UPS } from "../shared/constants.ts";

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = "") => {
  const e = document.createElement(tag);
  e.className = cls;

  if (text) {
    e.textContent = text;
  }

  return e;
};

export interface HudHandlers {
  onPlay: () => void;
  onCycle: (step: number) => void;
  onAgain: () => void;
  /** The game's sound switch, for the title screen's speaker button. */
  sound: MuteAccessor;
}

export interface Standing {
  place: number;
  field: number;
  kills: number;
  killer: string | null;
  won: boolean;
  ownBomb: boolean;
  /** True when this player alone can start the next round now. */
  restart: boolean;
}

export class Hud {
  readonly root = el("div", "hud");
  private readonly alive = el("div", "badge");
  private readonly aliveNum = el("span", "badge-num", "0");
  private readonly stats = el("div", "stats");
  private readonly statBomb = el("span", "stat-num");
  private readonly statFire = el("span", "stat-num");
  private readonly statSpeed = el("span", "stat-num");
  private readonly zone = el("div", "zone-chip");
  private readonly feed = el("div", "feed");
  private readonly big = el("div", "big-word");
  private readonly caption = el("div", "caption");
  private readonly title = el("div", "title-screen");
  private readonly pickName = el("div", "pick-name");
  private readonly results = el("div", "results");
  private readonly kills = el("div", "kill-chip");
  private readonly lines: HTMLCanvasElement = el("canvas", "speed-lines");
  private linesUntil = 0;
  private linesStart = 0;
  private bigUntil = 0;
  private lastBig = "";

  constructor(handlers: HudHandlers) {
    this.alive.append(this.aliveNum, el("span", "badge-label", "LEFT"));

    const stat = (cls: string, num: HTMLElement) => {
      const s = el("div", `stat ${cls}`);
      s.append(el("span", "stat-icon"), num);

      return s;
    };

    this.stats.append(
      stat("bomb", this.statBomb),
      stat("fire", this.statFire),
      stat("speed", this.statSpeed),
    );
    const corner = el("div", "corner");
    corner.append(this.alive, this.stats);

    const logo = el("div", "logo");
    logo.append(
      el("span", "logo-burst"),
      el("span", "logo-word", "KAPOW!"),
      el("span", "logo-sub", `${MATCH_SIZE}-KID BOMB ROYALE`),
    );
    const picker = el("div", "picker");
    const prev = el("button", "arrow", "◀");
    const next = el("button", "arrow", "▶");
    prev.type = "button";
    next.type = "button";
    prev.setAttribute("aria-label", "previous look");
    next.setAttribute("aria-label", "next look");
    prev.addEventListener("click", () => {
      handlers.onCycle(-1);
    });
    next.addEventListener("click", () => {
      handlers.onCycle(1);
    });
    picker.append(prev, this.pickName, next);
    const play = el("button", "play", "PLAY!");
    play.type = "button";
    play.addEventListener("click", () => {
      handlers.onPlay();
    });
    const hint = el("div", "hint", "MOVE  WASD / ARROWS  ·  BOMB  SPACE");
    this.title.append(logo, picker, play, hint);
    createSoundToggle(this.title, { className: "kp-sound", mute: handlers.sound });

    this.results.addEventListener("click", (event) => {
      if (event.target instanceof HTMLButtonElement) {
        handlers.onAgain();
      }
    });

    this.root.append(
      this.lines,
      corner,
      this.zone,
      this.feed,
      this.kills,
      this.big,
      this.caption,
      this.results,
      this.title,
    );
    document.body.append(this.root);
    this.caption.hidden = true;
    this.kills.hidden = true;
    this.zone.hidden = true;
    this.showGame(false);
  }

  showTitle(show: boolean) {
    this.title.hidden = !show;
  }

  setPickName(name: string) {
    this.pickName.textContent = name;
  }

  showGame(show: boolean) {
    this.root.classList.toggle("playing", show);
  }

  setAlive(n: number) {
    const text = String(n);

    if (this.aliveNum.textContent !== text) {
      this.aliveNum.textContent = text;
      this.alive.classList.remove("bump");
      this.alive.getBoundingClientRect();
      this.alive.classList.add("bump");
    }
  }

  setStats(bombs: number, range: number, speed: number, kills: number) {
    this.statBomb.textContent = bombs >= MAX_BOMBS ? "MAX" : String(bombs);
    this.statFire.textContent = range >= MAX_RANGE ? "MAX" : String(range);
    this.statSpeed.textContent = speed >= MAX_SPEED_UPS ? "MAX" : String(speed + 1);
    const text = kills > 0 ? `✸ ${kills} KO` : "";

    this.kills.hidden = kills === 0;

    if (this.kills.textContent !== text) {
      this.kills.textContent = text;
    }
  }

  /** `left` seconds to the next ring, or null with no zone yet; `closing` while one falls. */
  setZone(text: string | null, urgent: boolean) {
    this.zone.hidden = text === null;
    this.zone.textContent = text ?? "";
    this.zone.classList.toggle("urgent", urgent);
  }

  /** A line in the knockout feed. */
  feedLine(killer: string | null, victim: string, mine: boolean) {
    const line = el("div", `feed-line${mine ? " mine" : ""}`);

    if (killer !== null && killer !== "") {
      line.append(el("b", "", killer), el("span", "feed-icon", "✸"), el("span", "", victim));
    } else {
      line.append(el("span", "", victim), el("span", "feed-icon", "▼"), el("i", "", "zone"));
    }

    this.feed.prepend(line);

    while (this.feed.children.length > 4) {
      this.feed.lastElementChild?.remove();
    }

    setTimeout(() => {
      line.classList.add("gone");
    }, 3800);
    setTimeout(() => {
      line.remove();
    }, 4300);
  }

  /** A big comic word in the middle of the screen. */
  bigWord(text: string, now: number, hold = 0.9, tone: "yellow" | "pink" | "blue" = "yellow") {
    if (text === this.lastBig && now < this.bigUntil - hold + 0.2) {
      return;
    }

    this.lastBig = text;
    this.big.textContent = text;
    this.big.dataset.tone = tone;
    this.big.classList.remove("pop");
    this.big.getBoundingClientRect();
    this.big.classList.add("pop");
    this.big.hidden = false;
    this.bigUntil = now + hold;
  }

  /** The yellow caption box of a comic panel, or null to clear it. */
  setCaption(text: string | null) {
    this.caption.hidden = text === null;

    if (text !== null && this.caption.textContent !== text) {
      this.caption.textContent = text;
    }
  }

  showResults(s: Standing | null, nextIn: number) {
    if (!s) {
      this.results.hidden = true;

      return;
    }

    this.results.hidden = false;
    const title = s.won ? "WINNER!" : `#${s.place}`;
    let by = "SQUASHED BY THE PINK";

    if (s.won) {
      by = "LAST KID STANDING";
    } else if (s.ownBomb) {
      by = "CAUGHT IN YOUR OWN BLAST";
    } else if (s.killer !== null) {
      by = `KO'D BY ${s.killer.toUpperCase()}`;
    }

    const next =
      nextIn >= 0
        ? `<div class="results-next">NEXT ROUND IN ${Math.max(0, Math.ceil(nextIn))}</div>`
        : "";

    const again = s.restart ? `<button type="button" class="play small">NEW ROUND</button>` : "";

    const html = `
      <div class="results-card">
        <div class="results-place">${title}</div>
        <div class="results-of">OF ${s.field}</div>
        <div class="results-by"></div>
        <div class="results-kills">✸ ${s.kills} KNOCKOUT${s.kills === 1 ? "" : "S"}</div>
        ${again}
        ${next}
      </div>`;

    if (this.results.dataset.key !== `${title}${by}${s.kills}${Math.ceil(nextIn)}${again}`) {
      this.results.innerHTML = html;
      const byEl = this.results.querySelector(".results-by");

      if (byEl !== null) {
        byEl.textContent = by;
      }

      this.results.dataset.key = `${title}${by}${s.kills}${Math.ceil(nextIn)}${again}`;
    }
  }

  /** Manga speed lines from the edges for a beat. */
  speedLines(now: number, length = 0.45) {
    this.linesStart = now;
    this.linesUntil = now + length;
  }

  update(now: number) {
    if (this.big.hidden === false && now > this.bigUntil) {
      this.big.hidden = true;
    }

    const c = this.lines;
    const show = now < this.linesUntil;
    c.hidden = !show;

    if (!show) {
      return;
    }

    const w = window.innerWidth;
    const h = window.innerHeight;

    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }

    const ctx = c.getContext("2d");

    if (!ctx) {
      return;
    }

    const k = (now - this.linesStart) / Math.max(0.01, this.linesUntil - this.linesStart);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = `rgba(35,26,43,${0.85 * (1 - k)})`;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.hypot(w, h) / 2;
    const seed = Math.floor(now * 20);

    for (let i = 0; i < 60; i += 1) {
      const rnd = Math.abs(Math.sin(i * 12.9898 + seed * 78.233) * 43_758.5453) % 1;
      const a = (i / 60) * Math.PI * 2 + rnd * 0.08;
      const inner = r * (0.55 + rnd * 0.25);
      const spread = 0.012 + rnd * 0.018;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a - spread) * r * 1.1, cy + Math.sin(a - spread) * r * 1.1);
      ctx.lineTo(cx + Math.cos(a + spread) * r * 1.1, cy + Math.sin(a + spread) * r * 1.1);
      ctx.closePath();
      ctx.fill();
    }
  }
}
