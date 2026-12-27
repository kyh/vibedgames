import { holdTotal } from "../shared/ore.ts";
import { FIRST_COST } from "../shared/upgrades.ts";
import { Math as PhaserMath } from "phaser";
import type Phaser from "phaser";
import { sfx } from "../audio/sfx.ts";
import type { WireValue } from "../net/wire-read.ts";
import { LOUD_KEY, STANDINGS_KEY, readLoud, readStandings } from "../net/world-wire.ts";
import { isRival, rivalColor } from "../rivals/rival-id.ts";
import { now as simNow } from "../shared/clock.ts";
import {
  BEACON_TINT,
  BOOSTER_SPECS,
  COMBO_WINDOW_MS,
  MINIMAP_H,
  MINIMAP_PAD,
  MINIMAP_W,
  OVERSHIELD_BONUS,
  RESPAWN_DELAY_MS,
  ROUND_LAST_S,
  ROUND_LENGTH_S,
  ROUND_RECAP_SHOW_S,
  SHIELD_LOW_FRACTION,
  SHIELD_MAX,
  SHIELD_MOD_DURATION_MS,
  SHIELD_MOD_SPECS,
  SPECIAL_WEAPON_DURATION_MS,
  bossPhase,
  callsign,
  comboMult,
} from "../shared/constants.ts";
import { NOISE_LOUD } from "../shared/noise.ts";
import type { EnemyState, SharedState, Vec } from "../shared/constants.ts";
import type { Link } from "../state/link.ts";
import type { Pilot } from "../state/pilot.ts";
import type { Cargo } from "../sys/cargo.ts";
import { inWorld } from "../sys/geometry.ts";
import type { Progression } from "../sys/progression.ts";
import type { Rocks } from "../sys/rocks.ts";
import type { Shield } from "../sys/shield.ts";
import { BattleBeatDirector } from "./battle-beat.ts";
import { BossEncounters } from "./boss-encounters.ts";
import { FlightHud } from "./flight-hud.ts";
import { fmtPts, ordinal, setAttribute, setText } from "./hud-dom.ts";
import type { Layers } from "./layers.ts";
import {
  drawMinimapItem,
  drawMinimapShops,
  drawMinimapWreck,
  drawMinimapWorld,
} from "./minimap.ts";
import type { MinimapFrame } from "./minimap.ts";
import { MinimapRock } from "./minimap-rock.ts";
import { NoiseHud } from "./noise-hud.ts";
import { drawMinimapLoud } from "./noise-view.ts";
import { OreHud } from "./ore-hud.ts";
import type { ShipView } from "./ship-view.ts";
import { hexCss } from "./tint.ts";

export interface HudDeps {
  world: SharedState;
  pilot: Pilot;
  link: Link;
  layers: Layers;
  scale: Phaser.Scale.ScaleManager;
  progress: Progression;
  cargo: Cargo;
  shield: Shield;
  shipView: ShipView;
  rocks: Rocks;
  scene: Phaser.Scene;
}

const COUNT_FROM_S = 10;
const LAST_CALL_S = 8;
const HEARD_MS = 4000;
const LOUD_MS = 5000;
const CROWD_R = 700;
const CROWD_FULL = 10;

/** The DOM HUD and minimap: boss bar, weapon/shield/mod/boost/combo readouts, player count, the death overlay with recovery card, round standings/recap, and the battle presentation directors. */
export class Hud {
  private readonly flightHud = new FlightHud();

  private readonly oreHud = new OreHud();

  private readonly noiseHud = new NoiseHud();

  readonly minimapRock: MinimapRock;

  /** Session-local best completed-round score (solo recap/pulse comparison;
   *  no persistence this cycle). */
  roundBest = 0;

  /** Recap banner hide deadline (sim-clock ms; 0 = hidden). */
  recapUntil = 0;

  bossBarEl: HTMLElement | null = null;

  bossHpEl: HTMLElement | null = null;

  bossLabelEl: HTMLElement | null = null;

  readonly bossEncounters = new BossEncounters();

  readonly battleBeat = new BattleBeatDirector();

  weaponEl: HTMLElement | null = null;

  weaponBarEl: HTMLElement | null = null;

  shieldEl: HTMLElement | null = null;

  shieldFillEl: HTMLElement | null = null;

  shieldOsEl: HTMLElement | null = null;

  shieldModEl: HTMLElement | null = null;

  shieldModBarEl: HTMLElement | null = null;

  boostsEl: HTMLElement | null = null;

  private lastBoostsHtml = "";

  comboEl: HTMLElement | null = null;

  comboValEl: HTMLElement | null = null;

  comboBarEl: HTMLElement | null = null;

  playersEl: HTMLElement | null = null;

  overlayEl: HTMLElement | null = null;

  causeEl: HTMLElement | null = null;

  hintEl: HTMLElement | null = null;

  countdownEl: HTMLElement | null = null;

  recoveryProgressEl: HTMLElement | null = null;

  recoveryFillEl: HTMLElement | null = null;

  recoveryLoadoutEl: HTMLElement | null = null;

  recapEl: HTMLElement | null = null;

  pulseEl: HTMLElement | null = null;

  private lastPulseText = "";

  private relayedRaw: WireValue | undefined = undefined;

  private relayed: ReadonlyMap<string, number> = new Map();

  private loudRaw: WireValue | undefined = undefined;

  private loud: ReadonlyMap<string, Vec> = new Map();

  private notice: { text: string; until: number } | null = null;

  private wasLoud = false;

  private toldLoud = false;

  private readonly world: SharedState;

  private readonly pilot: Pilot;

  private readonly link: Link;

  private readonly layers: Layers;

  private readonly scale: Phaser.Scale.ScaleManager;

  private readonly progress: Progression;

  private readonly cargo: Cargo;

  private readonly shield: Shield;

  private readonly shipView: ShipView;

  private readonly rocks: Rocks;

  constructor(deps: HudDeps) {
    this.world = deps.world;
    this.pilot = deps.pilot;
    this.link = deps.link;
    this.layers = deps.layers;
    this.scale = deps.scale;
    this.progress = deps.progress;
    this.cargo = deps.cargo;
    this.shield = deps.shield;
    this.shipView = deps.shipView;
    this.rocks = deps.rocks;
    this.minimapRock = new MinimapRock(deps.scene, deps.rocks.terrain, MINIMAP_W);
  }

  /** Resolve the HUD's DOM (owned by index.html) once, at scene create. */
  bind() {
    this.bossBarEl = document.querySelector("#bossbar");
    this.bossHpEl = document.querySelector("#bosshp");
    this.bossLabelEl = document.querySelector("#bosslabel");
    this.weaponEl = document.querySelector("#weapon");
    this.weaponBarEl = document.querySelector("#weaponbar");
    this.shieldEl = document.querySelector("#shield");
    this.shieldFillEl = document.querySelector("#shieldfill");
    this.shieldOsEl = document.querySelector("#shieldos");
    this.shieldModEl = document.querySelector("#shieldmod");
    this.shieldModBarEl = document.querySelector("#shieldmodbar");
    this.boostsEl = document.querySelector("#boosts");
    this.comboEl = document.querySelector("#combo");
    this.comboValEl = document.querySelector("#comboval");
    this.comboBarEl = document.querySelector("#combobar");
    this.playersEl = document.querySelector("#players");
    this.overlayEl = document.querySelector("#overlay");
    this.causeEl = document.querySelector("#cause");
    this.hintEl = document.querySelector("#hint");
    this.countdownEl = document.querySelector("#countdown");
    this.recoveryProgressEl = document.querySelector("#recovery-progress");
    this.recoveryFillEl = document.querySelector("#recovery-fill");
    this.recoveryLoadoutEl = document.querySelector("#recovery-loadout");
    this.recapEl = document.querySelector("#recap");
    this.pulseEl = document.querySelector("#pulse");
  }

  /** `open`: nothing (the shop) lies over it. */
  drawMinimap(now: number, open: boolean) {
    const g = this.layers.minimapGfx;
    g.clear();

    if (this.link.trailer || !this.link.started || !open) {
      this.minimapRock.hide();

      return;
    }

    const x0 = this.scale.width - MINIMAP_W - MINIMAP_PAD - this.layers.safeInset.right;
    const y0 = this.scale.height - MINIMAP_H - MINIMAP_PAD - this.layers.safeInset.bottom;
    this.minimapRock.show(x0, y0, now);

    if (!this.minimapRock.image.visible) {
      g.fillStyle(0x00_00_00, 0.6).fillRoundedRect(x0, y0, MINIMAP_W, MINIMAP_H, 4);
    }

    g.lineStyle(1, 0xff_ff_ff, 0.15).strokeRoundedRect(x0, y0, MINIMAP_W, MINIMAP_H, 4);

    const map: MinimapFrame = {
      ph: this.world.playH,
      pw: this.world.playW,
      sx: MINIMAP_W / this.world.playW,
      sy: MINIMAP_H / this.world.playH,
      x0,
      y0,
    };

    drawMinimapWorld(g, this.world, map, now);
    drawMinimapShops(g, this.rocks.terrain.shops, map);

    if (this.cargo.wreck && Math.floor(now / 300) % 2 === 0) {
      drawMinimapWreck(g, this.cargo.wreck, map);
    }

    for (const it of this.world.items) {
      if (inWorld(it.x, it.y, 0, map.pw, map.ph)) {
        drawMinimapItem(g, it, map);
      }
    }

    const { myId } = this.link;

    for (const [id, st] of this.link.peerStates) {
      const isMe = id === myId;
      const tint = this.shipView.ships.get(id)?.tint ?? 0xff_ff_ff;
      let px: number;
      let py: number;

      if (isMe) {
        if (!this.pilot.spawned || !this.pilot.alive) {
          continue;
        }

        px = this.pilot.shipX;
        py = this.pilot.shipY;
      } else {
        if (!st || !st.alive || st.veiled) {
          continue;
        }

        px = st.x;
        py = st.y;
      }

      g.fillStyle(tint, 1).fillCircle(map.x0 + px * map.sx, map.y0 + py * map.sy, isMe ? 3 : 2);
    }

    drawMinimapLoud(g, this.link, this.pilot, this.loudFar(), map, now);
  }

  private loudFar() {
    const raw = this.link.sharedState?.[LOUD_KEY];

    if (raw !== this.loudRaw) {
      this.loudRaw = raw;
      this.loud = readLoud(raw);
    }

    return this.loud;
  }

  /** My digging, once a frame: `heard` when it just called a swarm. */
  hear(heard: boolean, now: number) {
    const loud = this.pilot.noise.level >= NOISE_LOUD;
    const louder = loud && !this.wasLoud;
    this.wasLoud = loud;

    if (!this.link.started || this.link.trailer) {
      return;
    }

    if (heard) {
      this.notice = { text: "THEY HEARD YOU DIGGING", until: now + HEARD_MS };
      sfx.play("noise_heard");
    } else if (louder) {
      sfx.play("noise_loud");

      if (!this.toldLoud) {
        this.toldLoud = true;
        this.notice = { text: "DIGGING THIS LOUD DRAWS ENEMIES", until: now + LOUD_MS };
      }
    }
  }

  private roundStandings() {
    const me = this.link.myId;
    const { peers } = this.link;
    const rows: { id: string; pts: number }[] = [];

    if (me !== null) {
      rows.push({ id: me, pts: Math.round(this.progress.roundScore) });
    }

    for (const [id, ns] of this.link.peerStates) {
      if (id === me) {
        continue;
      }

      if (ns) {
        if (ns.present) {
          rows.push({ id, pts: Math.round(ns.roundScore) });
        }

        continue;
      }

      const away = peers[id]?.visible === false || this.link.rivals.has(id);
      const pts = away ? this.relayedStandings().get(id) : undefined;

      if (pts !== undefined) {
        rows.push({ id, pts });
      }
    }

    rows.sort((a, b) => b.pts - a.pts || (a.id < b.id ? -1 : 1));

    return rows;
  }

  private relayedStandings() {
    const raw = this.link.sharedState?.[STANDINGS_KEY];

    if (raw !== this.relayedRaw) {
      this.relayedRaw = raw;
      this.relayed = readStandings(raw);
    }

    return this.relayed;
  }

  /** The round just ended: say how it went, before my score starts over. */
  turnRound(now: number) {
    const score = Math.round(this.progress.roundScore);
    this.roundBest = Math.max(this.roundBest, score);
    this.showRecap(this.rocks.round, this.roundStandings(), now);
  }

  /** Per-frame round clock: the last-minute calls and recap expiry. Every write
   *  is DOM; the sim never stops for any of it. */
  tickRound(now: number) {
    const rel = Math.max(0, (now - this.rocks.roundStart) / 1000);

    if (this.recapEl) {
      this.recapEl.style.opacity = now < this.recapUntil ? "1" : "0";
    }

    const remS = Math.max(0, Math.ceil(ROUND_LENGTH_S - rel));
    const last = remS <= ROUND_LAST_S && remS > ROUND_LAST_S - LAST_CALL_S;
    const called = last || remS <= COUNT_FROM_S;
    const notice = this.notice !== null && now < this.notice.until ? this.notice.text : null;
    const showPulse = (called || notice !== null) && now >= this.recapUntil;

    if (this.pulseEl) {
      this.pulseEl.style.opacity = showPulse ? "1" : "0";
    }

    if (showPulse) {
      const text = called ? this.lastCall(remS) : (notice ?? "");

      if (text !== this.lastPulseText) {
        this.lastPulseText = text;
        setText(this.pulseEl, text);
        this.pulseEl?.classList.toggle("alarm", !called);
      }
    }
  }

  private lastCall(remS: number) {
    if (remS <= COUNT_FROM_S) {
      return `NEW ROUND IN ${remS}`;
    }

    return holdTotal(this.pilot.hold) > 0 ? "LAST MINUTE · SPEND YOUR ORE" : "LAST MINUTE";
  }

  private showRecap(completedNum: number, rows: { id: string; pts: number }[], now: number) {
    this.recapUntil = now + ROUND_RECAP_SHOW_S * 1000;
    sfx.play("beacon_active", { gain: 0.6, rate: 1.3 });
    const el = this.recapEl;

    if (!el) {
      return;
    }

    let html = `<h2>ROUND ${completedNum} COMPLETE</h2>`;

    if (rows.length <= 1) {
      html += `<div class="row">${fmtPts(rows[0]?.pts ?? 0)} PTS</div>`;
      html += `<div class="recap-best">SESSION BEST ${fmtPts(this.roundBest)}</div>`;
    } else {
      const entries = rows.map((r, i) => ({
        name: r.id === this.link.myId ? "YOU" : callsign(r.id),
        pts: r.pts,
        rank: i + 1,
      }));

      const shown = entries.slice(0, 3);
      const mine = entries.find((e) => e.name === "YOU");

      if (mine && mine.rank > 3) {
        shown.push(mine);
      }

      html += shown
        .map((e) => {
          const gold = e.rank === 1 ? ` style="color:${hexCss(BEACON_TINT)}"` : "";

          return `<div class="row"${gold}>${ordinal(e.rank)} · ${e.name} · ${fmtPts(e.pts)}</div>`;
        })
        .join("");
    }

    html += `<div class="recap-handoff">ROUND ${this.rocks.round + 1} · NEW MAP, NEW SHIP</div>`;
    el.innerHTML = html;
    el.classList.remove("in");
    el.getBoundingClientRect();
    el.classList.add("in");
  }

  updateHud(now: number) {
    const presentation = this.link.started && !this.link.trailer;
    this.flightHud.update({
      active:
        presentation &&
        this.pilot.spawned &&
        this.pilot.alive &&
        !this.link.paused &&
        !this.link.frozen,
      mastery: this.pilot.mastery.state,
      now,
      skills: this.pilot.skills,
      weaponUntil: this.pilot.weaponUntil,
    });

    const boss = this.world.enemies.find(
      (e) => e.kind === "dreadnought" && e.hp > 0 && e.maxHp > 0,
    );

    this.updateBossBar(boss ?? null, presentation);
    this.noiseHud.update(
      this.pilot.noise,
      presentation && this.pilot.spawned && this.pilot.alive && !this.link.paused,
    );
    this.oreHud.update(
      this.pilot.hold,
      presentation && this.pilot.spawned && !this.link.paused,
      now,
      this.pilot.skills.size === 0 ? FIRST_COST : null,
    );
    const inFlight = presentation && this.pilot.spawned && this.pilot.alive && !this.link.paused;

    if (inFlight) {
      sfx.setMusicMode(boss ? "boss" : "flight");
    } else {
      sfx.setMusicMode("silent");
    }

    this.updateWeaponHud(now);
    this.updateShieldHud(now);
    this.updateBoostsHud(now);
    this.updateComboHud(now);
    const n = Object.keys(this.link.peers).length;
    const label = this.playersLabel(n);
    setText(this.playersEl, label);
    this.playersEl?.parentElement?.toggleAttribute("hidden", label === "");
    this.updateRecovery(now, presentation);
  }

  private updateBossBar(boss: EnemyState | null, presentation: boolean) {
    if (!this.bossBarEl || !this.bossHpEl) {
      return;
    }

    this.bossBarEl.hidden = !presentation || !boss;
    this.bossBarEl.style.opacity = boss ? "1" : "0";

    if (boss) {
      const percent = PhaserMath.Clamp((boss.hp / boss.maxHp) * 100, 0, 100);
      this.bossHpEl.style.width = `${percent.toFixed(1)}%`;
      setText(this.bossLabelEl, `DREADNOUGHT · PHASE ${bossPhase(boss.hp, boss.maxHp)}`);
      setAttribute(this.bossBarEl, "aria-valuenow", String(Math.round(percent)));
    }
  }

  private updateWeaponHud(now: number) {
    setText(this.weaponEl, this.pilot.weapon.name);

    if (!this.weaponBarEl) {
      return;
    }

    const frac =
      this.pilot.weaponUntil <= now
        ? 0
        : Math.min(1, Math.max(0, (this.pilot.weaponUntil - now) / SPECIAL_WEAPON_DURATION_MS));

    this.weaponBarEl.style.width = `${(frac * 100).toFixed(1)}%`;
    this.weaponBarEl.style.background = hexCss(this.pilot.weapon.tint);
  }

  private updateShieldHud(now: number) {
    if (!this.shieldEl) {
      return;
    }

    if (!this.pilot.alive || !this.pilot.spawned) {
      this.shieldEl.style.display = "none";

      return;
    }

    this.shieldEl.style.display = "block";
    const track = 40 * (this.shield.max / SHIELD_MAX);
    const overhealCap = this.shield.overhealMax / this.shield.max;
    const frac = Math.max(0, Math.min(overhealCap, this.shield.shieldHp / this.shield.max));

    if (this.shieldFillEl) {
      this.shieldFillEl.style.width = `${(frac * track).toFixed(1)}px`;
      this.shieldFillEl.style.background =
        this.shield.shieldHp > this.shield.max ? hexCss(SHIELD_MOD_SPECS.siphon.tint) : "";
    }

    if (this.shieldFillEl?.parentElement) {
      this.shieldFillEl.parentElement.style.width = `${track + 30}px`;
    }

    if (this.shieldOsEl) {
      this.shieldOsEl.style.left = `${track}px`;
      this.shieldOsEl.style.width = `${((Math.max(0, this.shield.overHp) / OVERSHIELD_BONUS) * 30).toFixed(1)}px`;
    }

    this.shieldEl.classList.toggle(
      "low",
      this.shield.shieldHp < this.shield.max * SHIELD_LOW_FRACTION,
    );
    this.updateShieldModHud(now);
  }

  private updateShieldModHud(now: number) {
    const mod = this.shield.shieldMod;

    if (this.shieldModEl) {
      this.shieldModEl.style.display = mod ? "block" : "none";

      if (mod) {
        this.shieldModEl.style.color = hexCss(SHIELD_MOD_SPECS[mod].tint);
        setText(this.shieldModEl, SHIELD_MOD_SPECS[mod].name);
      }
    }

    if (this.shieldModBarEl) {
      const mfrac = mod
        ? Math.min(1, Math.max(0, (this.shield.shieldModUntil - now) / SHIELD_MOD_DURATION_MS))
        : 0;

      this.shieldModBarEl.style.width = `${(mfrac * 100).toFixed(1)}%`;

      if (mod) {
        this.shieldModBarEl.style.background = hexCss(SHIELD_MOD_SPECS[mod].tint);
      }
    }
  }

  private updateBoostsHud(now: number) {
    if (!this.boostsEl) {
      return;
    }

    const parts: string[] = [];

    if (this.pilot.alive) {
      for (const [kind, until] of this.pilot.boosts) {
        const secs = Math.max(0, Math.ceil((until - now) / 1000));
        const spec = BOOSTER_SPECS[kind];
        parts.push(`<span style="color:${hexCss(spec.tint)}">${spec.name} ${secs}</span>`);
      }
    }

    const html = parts.join(" &middot; ");

    if (html !== this.lastBoostsHtml) {
      this.lastBoostsHtml = html;
      this.boostsEl.innerHTML = html;
    }
  }

  /** Combo tier-up pill pop (restarts the CSS animation). */
  popCombo() {
    if (this.comboEl) {
      this.comboEl.classList.remove("pop");
      this.comboEl.getBoundingClientRect();
      this.comboEl.classList.add("pop");
    }
  }

  private updateComboHud(now: number) {
    if (!this.comboEl) {
      return;
    }

    const mult = comboMult(this.progress.streak);
    const show = mult >= 2 && this.pilot.alive;
    this.comboEl.style.opacity = show ? "1" : "0";

    if (show) {
      setText(this.comboValEl, `×${mult} · ${this.progress.streak}`);

      if (this.comboBarEl) {
        const frac = Math.max(0, (this.progress.comboExpiresAt - now) / COMBO_WINDOW_MS);
        this.comboBarEl.style.width = `${(frac * 100).toFixed(1)}%`;
      }
    }
  }

  private playersLabel(n: number) {
    if (this.link.offline) {
      return "";
    }

    if (this.link.connected) {
      return `${n} player${n === 1 ? "" : "s"}`;
    }

    return "reconnecting…";
  }

  /** Encounter edges are tracked even while the cues are silent (start screen,
   * trailer), so starting never replays history. */
  observeBossEncounters(world: SharedState) {
    const cues = this.bossEncounters.observe(this.rocks.roundStart, world.enemies);

    if (!this.link.started || this.link.trailer) {
      return;
    }

    for (const cue of cues) {
      if (cue.kind === "arrival") {
        sfx.play("boss_arrival");
      } else if (cue.kind === "phase") {
        sfx.play("boss_phase");
      } else {
        sfx.play("boss_defeat");
        this.battleBeat.bossDefeated(simNow(), this.rocks.roundStart);
      }
    }
  }

  private crowd() {
    const { shipX, shipY } = this.pilot;

    return this.world.enemies.filter((e) => Math.hypot(e.x - shipX, e.y - shipY) < CROWD_R).length;
  }

  updateBattlePresentation(now: number) {
    const beat = this.battleBeat.update({
      bossAlive: this.world.enemies.some((enemy) => enemy.kind === "dreadnought" && enemy.hp > 0),
      danger: Math.max(this.pilot.noise.level, this.crowd() / CROWD_FULL),
      epoch: this.rocks.roundStart,
      now,
      presenting:
        this.link.live &&
        this.link.started &&
        this.pilot.spawned &&
        this.pilot.alive &&
        !this.link.paused &&
        !this.link.frozen &&
        !this.link.trailer,
    });

    this.layers.battleBackdrop.update(beat);
    sfx.setBattleBeat(beat);
  }

  private colorOf(id: string | null) {
    if (id === null) {
      return null;
    }

    return isRival(id) ? rivalColor(id) : (this.link.peers[id]?.color ?? null);
  }

  private updateRecovery(now: number, presentation: boolean) {
    const recovering =
      presentation && this.pilot.spawned && !this.pilot.alive && this.pilot.respawnAt > 0;

    if (this.overlayEl) {
      this.overlayEl.hidden = !recovering;
      this.overlayEl.style.opacity = recovering ? "1" : "0";
    }

    if (this.recapEl) {
      this.recapEl.hidden = !presentation || recovering || now >= this.recapUntil;
    }

    if (this.pulseEl) {
      this.pulseEl.hidden = !presentation || recovering;
    }

    if (!recovering) {
      return;
    }

    const remaining = PhaserMath.Clamp(this.pilot.respawnAt - now, 0, RESPAWN_DELAY_MS);
    const progress = 1 - remaining / RESPAWN_DELAY_MS;
    const { deathCause, killedBy } = this.shield;
    const cause = killedBy === null ? deathCause : callsign(killedBy);
    setText(this.causeEl, cause ? `— ${cause}` : "");

    if (this.causeEl) {
      this.causeEl.style.color = this.colorOf(killedBy) ?? "";
    }

    setText(this.hintEl, this.shield.deathHint);
    setText(this.countdownEl, `Re-entry in ${(remaining / 1000).toFixed(1)}s`);
    setText(
      this.recoveryLoadoutEl,
      [
        this.cargo.lastSpill > 0 ? `DROPPED ${this.cargo.lastSpill} ORE` : "",
        this.cargo.lastStash > 0 ? `STASHED ${this.cargo.lastStash}` : "",
        "SKILLS KEPT",
      ]
        .filter((part) => part !== "")
        .join(" · "),
    );

    if (this.recoveryFillEl) {
      this.recoveryFillEl.style.transform = `scaleX(${progress})`;
    }

    setAttribute(this.recoveryProgressEl, "aria-valuenow", String(Math.round(progress * 100)));
  }
}
