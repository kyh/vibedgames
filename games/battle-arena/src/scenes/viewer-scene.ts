import * as THREE from "three";
import { CHAMPIONS } from "../data/champions.ts";
import type { ChampDef } from "../data/champions.ts";
import { ATTACK_SETS } from "../data/clip-timing.ts";
import { SIM_DT, LEVEL_CAP, XP_CURVE } from "../data/config.ts";
import { abilityIcon, attackIcon, portrait } from "../data/icons.ts";
import { CAMPS } from "../data/map.ts";
import { terrainHeight } from "../data/terrain.ts";
import { castAbility } from "../sim/abilities.ts";
import { abilityRegions, basicAttackRegion } from "../sim/hit-shapes.ts";
import type { HitRegion } from "../sim/hit-shapes.ts";
import { dist, norm } from "../sim/math.ts";
import { recomputeStats } from "../sim/stats.ts";
import { ALL_ABILITY_KEYS } from "../sim/types.ts";
import type { AbilityKey, Unit, World } from "../sim/types.ts";
import { createWorld, spawnHero, step, syncAbilityRanks } from "../sim/world.ts";
import { Fx } from "../render/fx.ts";
import { AnimatedCharacter } from "../render/animated-character.ts";
import type { ModelLibrary } from "../render/models.ts";
import type { View } from "../render/view.ts";
import { WorldView } from "../render/world-view.ts";
import { isMesh } from "../render/mesh.ts";

type ViewerKeycaps = { [K in AbilityKey]?: string };

const VIEWER_KEYCAP: ViewerKeycaps = { DASH: "⇧", JUMP: "␣" };

const SUBJECT = { x: 0, y: 16 };
const DUMMY = { x: 7, y: 16 };
const DUMMY_ID = "h-dummy";
const OWNER = "viewer";

const CAST_LOOP_MS = 1600;
const SWING_GAP_S = 0.5;
const SWING_TS = 1.2;

const MIN_DIST = 3;
const MAX_DIST = 18;
const MIN_PITCH = 0.06;
const MAX_PITCH = 1.35;
const LOOK_H = 1.2;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

type DrawRegion =
  | { kind: "cone"; radius: number; half: number }
  | { kind: "corridor"; length: number; halfWidth: number }
  | { kind: "circle"; radius: number; forward: number };

interface RosterEntry {
  id: string;
  label: string;
  sub: string;
  kind: "champ" | "creep";
  model: string;
  weaponR?: string;
  weaponL?: string;
  rig?: "large";
  scale?: number;
  attackClips: string[];
  champ?: ChampDef;
}

const champEntry = (def: ChampDef) => {
  const e: RosterEntry = {
    attackClips: [],
    champ: def,
    id: def.id,
    kind: "champ",
    label: def.name,
    model: def.model,
    sub: def.title,
  };

  if (def.weaponR !== undefined) {
    e.weaponR = def.weaponR;
  }

  if (def.weaponL !== undefined) {
    e.weaponL = def.weaponL;
  }

  if (def.rig !== undefined) {
    e.rig = def.rig;
  }

  if (def.scale !== undefined) {
    e.scale = def.scale;
  }

  return e;
};

const CREEPS: RosterEntry[] = [
  {
    attackClips: ATTACK_SETS.get("skwarrior") ?? [],
    id: "skwarrior",
    kind: "creep",
    label: "Skeleton Warrior",
    model: "Skeleton_Warrior",
    sub: "camp creep",
  },
  {
    attackClips: ATTACK_SETS.get("skmage") ?? [],
    id: "skmage",
    kind: "creep",
    label: "Skeleton Mage",
    model: "Skeleton_Mage",
    sub: "camp creep",
    weaponR: "Skeleton_Staff",
  },
  {
    attackClips: ATTACK_SETS.get("skminion") ?? [],
    id: "skminion",
    kind: "creep",
    label: "Skeleton Minion",
    model: "Skeleton_Minion",
    sub: "camp creep",
  },
  {
    attackClips: ATTACK_SETS.get("frostgolem") ?? [],
    id: "frostgolem",
    kind: "creep",
    label: "Frost Golem",
    model: "FrostGolem",
    rig: "large",
    scale: 1.45,
    sub: "elite (Rig_Large)",
    weaponR: "FrostGolem_Axe_Large",
  },
  {
    attackClips: ["Melee_2H_Slam", "Melee_2H_Attack"],
    id: "boss",
    kind: "creep",
    label: "Skeleton Golem",
    model: "Skeleton_Golem",
    rig: "large",
    scale: 1.5,
    sub: "throne boss (Rig_Large)",
  },
];

const ROSTER: RosterEntry[] = [...CHAMPIONS.map(champEntry), ...CREEPS];

const entryById = (id: string) => ROSTER.find((e) => e.id === id) ?? null;

const CLIP_GROUPS = [
  "LOCOMOTION",
  "MELEE",
  "RANGED",
  "EVADE",
  "REACT",
  "SKELETON",
  "MISC",
] as const;

const clipGroup: (n: string) => (typeof CLIP_GROUPS)[number] = (n) => {
  if (/^(?:Idle|Walking|Running|Sprint|Crouch|Sit|Lie)/u.test(n)) {
    return "LOCOMOTION";
  }

  if (n.startsWith("Melee_")) {
    return "MELEE";
  }

  if (n.startsWith("Ranged_")) {
    return "RANGED";
  }

  if (/^(?:Dodge|Jump|Roll)/u.test(n)) {
    return "EVADE";
  }

  if (/^(?:Hit|Death|Spawn)/u.test(n)) {
    return "REACT";
  }

  if (n.startsWith("Skeletons_")) {
    return "SKELETON";
  }

  return "MISC";
};

const makeBlobTexture = () => {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d");

  if (!g) {
    return new THREE.Texture();
  }

  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(0,0,0,0.85)");
  grad.addColorStop(0.6, "rgba(0,0,0,0.4)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);

  return new THREE.CanvasTexture(c);
};

const regionKey = (s: DrawRegion) => {
  if (s.kind === "cone") {
    return `co${s.radius.toFixed(1)},${s.half.toFixed(2)}`;
  }

  if (s.kind === "corridor") {
    return `cr${s.length.toFixed(1)},${s.halfWidth.toFixed(1)}`;
  }

  return `ci${s.radius.toFixed(1)},${s.forward.toFixed(1)}`;
};

const regionColor = (s: DrawRegion) => {
  if (s.kind === "cone") {
    return 0xff_5a_3c;
  }

  if (s.kind === "corridor") {
    return 0xff_9a_3c;
  }

  return s.forward === 0 ? 0xff_c8_3c : 0x3c_c8_ff;
};

const HOTKEY_ABILITY = { e: "E", q: "Q", r: "R", w: "W" } as const;

let styled = false;

const injectStyle = () => {
  if (styled) {
    return;
  }

  styled = true;
  const s = document.createElement("style");
  s.textContent = `
#ba-viewer{position:fixed;inset:0;z-index:40;pointer-events:none;font-family:ui-monospace,monospace;color:#fff}
#ba-viewer button{pointer-events:auto;cursor:pointer;font:700 11px ui-monospace,monospace;color:#fff;background:rgba(30,38,60,.9);border:1px solid rgba(255,255,255,.18);border-radius:7px;padding:6px 10px}
#ba-viewer button:hover{border-color:#ffd24a;color:#ffd24a}
#ba-viewer input{pointer-events:auto;background:rgba(10,14,24,.9);border:1px solid rgba(255,255,255,.2);border-radius:6px;color:#fff;font:600 11px ui-monospace,monospace;padding:5px 7px}
.vw-top{position:absolute;top:0;left:0;right:0;display:flex;align-items:center;gap:8px;padding:8px 12px;background:linear-gradient(#080a12ee,#080a1200)}
.vw-logo{font:900 italic 16px system-ui,sans-serif;letter-spacing:-1px;color:#ffd24a;margin-right:6px}
.vw-name{font:700 12px ui-monospace,monospace;color:#9fd0ff;margin-right:auto}
.vw-roster{position:absolute;top:46px;left:10px;bottom:44px;width:206px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;background:rgba(8,10,18,.82);border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:8px;pointer-events:auto}
.vw-roster-h{font:800 10px ui-monospace,monospace;letter-spacing:1px;opacity:.55;padding:6px 2px 2px}
.vwr{display:flex;align-items:center;gap:8px;text-align:left;background:rgba(20,26,42,.85);border-radius:6px;padding:5px 8px}
.vwr img{width:26px;height:26px;border-radius:5px;flex:none;background:#0a0e18}
.vwr-dot{width:26px;height:26px;border-radius:5px;flex:none;background:radial-gradient(circle at 40% 35%,#cfd8e0 0%,#5a6474 55%,#1a2030 100%)}
.vwr-txt{display:flex;flex-direction:column;min-width:0}
.vwr-txt b{font-size:11px}
.vwr-txt i{font-style:normal;font-size:9px;opacity:.6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ba-viewer .vwr.on{border-color:#ffd24a;background:rgba(64,54,20,.9)}
.vw-panel{position:absolute;top:46px;right:10px;bottom:44px;width:280px;display:flex;flex-direction:column;gap:6px;background:rgba(8,10,18,.85);border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:8px;pointer-events:auto}
.vw-tabs{display:flex;gap:4px}
.vwt{flex:1}
#ba-viewer .vwt.on{border-color:#ffd24a;color:#ffd24a;background:rgba(64,54,20,.9)}
.vw-body{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:4px;min-height:0}
.vw-sect{font:800 10px ui-monospace,monospace;letter-spacing:1px;opacity:.55;padding:7px 2px 2px}
.vw-dim{opacity:.6;font-weight:600;letter-spacing:0}
.vwa{display:flex;align-items:center;gap:8px;text-align:left;background:rgba(20,26,42,.85);border-radius:6px;padding:6px 8px}
.vwa img{width:34px;height:34px;border-radius:6px;flex:none;background:#0a0e18}
.vwa-key{font:900 12px ui-monospace,monospace;color:#ffd24a;width:14px;flex:none;text-align:center}
.vwa-txt{display:flex;flex-direction:column;min-width:0}
.vwa-txt b{font-size:11px}
.vwa-txt i{font-style:normal;font-size:9px;opacity:.65;line-height:1.25;white-space:normal}
#ba-viewer .vwa.on{border-color:#7dffb0;background:rgba(20,52,34,.9)}
.vw-note{font:600 9px ui-monospace,monospace;opacity:.45;padding:8px 2px;line-height:1.4}
.vw-ctl{display:flex;align-items:center;gap:8px;padding:2px 0}
.vw-chk{display:flex;align-items:center;gap:4px;font:600 11px ui-monospace,monospace}
#vw-speed{flex:1;padding:0}
#vw-speed-val{font:700 10px ui-monospace,monospace;opacity:.8;width:38px;text-align:right}
.vw-clips{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:3px;min-height:0}
.vwc{display:flex;justify-content:space-between;gap:6px;text-align:left;background:rgba(20,26,42,.85);border-radius:5px;padding:4px 8px;font-weight:600}
.vwc span{opacity:.5;font-weight:600}
#ba-viewer .vwc.on{border-color:#7dffb0;color:#7dffb0;background:rgba(20,52,34,.9)}
.vw-help{position:absolute;left:0;right:0;bottom:0;text-align:center;padding:8px;font:600 11px ui-monospace,monospace;opacity:.55;background:linear-gradient(#080a1200,#080a12dd)}
.vw-dummyhp{position:absolute;top:52px;left:50%;transform:translateX(-50%);width:340px;max-width:60vw;display:flex;flex-direction:column;gap:3px;align-items:center;pointer-events:none}
.vw-dh-bar{width:100%;height:9px;border-radius:5px;background:rgba(10,14,22,.85);border:1px solid rgba(255,80,90,.35);overflow:hidden}
.vw-dh-bar>i{display:block;height:100%;background:linear-gradient(90deg,#ff5a5a,#ff9a5a);transition:width .08s linear}
.vw-dh-txt{font:700 11px ui-monospace,monospace;color:#ffd9b0;text-shadow:0 1px 2px #000;letter-spacing:.02em}
`;
  document.head.append(s);
};

export class ViewerScene {
  private readonly world: World;
  private readonly worldView: WorldView;
  private readonly fx: Fx;
  private readonly scene: THREE.Scene;
  private acc = 0;
  private t = 0;

  private selected: RosterEntry;
  private tab: "abilities" | "animations" = "abilities";

  private heroId = "";
  private heroSeq = 0;
  private action: AbilityKey | "attack" | null = "attack";
  private nextCastAt = 0;
  private nextSwingT = 0;
  private castCount = 0;

  private solo: AnimatedCharacter | null = null;
  private soloEntry: RosterEntry | null = null;
  private soloBlob: THREE.Mesh | null = null;
  private soloChainAt = -1;
  private activeClip = "";
  private loop = true;
  private speed = 1;
  private attackIdx = 0;

  private yaw = 0;
  private pitch = 0.3;
  private dist = 10;
  private readonly target = new THREE.Vector3(SUBJECT.x, 0, SUBJECT.y);
  private panX = 0;
  private panZ = 0;
  private orbiting = false;
  private panning = false;
  private lastPX = 0;
  private lastPY = 0;

  private searchQ = "";
  private panelEl: HTMLElement | null = null;
  private nameEl: HTMLElement | null = null;
  private dummyHudEl: HTMLElement | null = null;
  private showHitViz = false;
  private hitVizGroup: THREE.Group | null = null;
  private hitVizKey = "";
  private rosterEl: HTMLElement | null = null;
  private readonly view: View;
  private readonly lib: ModelLibrary;

  constructor(view: View, lib: ModelLibrary) {
    this.view = view;
    this.lib = lib;
    this.scene = view.scene;

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = 0.008;
    }

    const [first] = ROSTER;

    if (!first) {
      throw new Error("viewer: empty roster");
    }

    this.selected = first;

    this.world = createWorld(0x5e_ed);
    this.world.matchTime = Number.MAX_SAFE_INTEGER;
    this.world.killGoal = Number.MAX_SAFE_INTEGER;
    this.world.nextCoinAt = Number.MAX_SAFE_INTEGER;
    this.world.nextDeliveryAt = Number.MAX_SAFE_INTEGER;

    for (const c of CAMPS) {
      this.world.campRespawnAt[c.id] = Number.MAX_SAFE_INTEGER;
    }

    this.spawnDummy();

    this.worldView = new WorldView(this.scene, lib);
    this.fx = new Fx(this.scene, view);
    this.fx.warm(view.renderer, view.camera);
    this.fx.localOwnerId = OWNER;
    this.worldView.fx = this.fx;
  }

  init() {
    this.buildUI();
    this.bindInput();
    this.applyMode();
    this.view.refreshShadows();
  }

  private spawnDummy() {
    const d = spawnHero(this.world, {
      champId: "knight",
      id: DUMMY_ID,
      isBot: false,
      name: "Dummy",
      ownerId: "dummy",
      slot: 3,
      team: "dummy",
    });

    d.x = DUMMY.x;
    d.y = DUMMY.y;
    d.level = LEVEL_CAP;
    d.xp = XP_CURVE[LEVEL_CAP - 1] ?? 0;
    recomputeStats(d);
    d.hp = d.maxHp;
    d.aimX = -1;
    d.aimY = 0;
    d.facing = Math.PI;
  }

  private hero() {
    return this.heroId ? (this.world.units.get(this.heroId) ?? null) : null;
  }

  private dummy() {
    return this.world.units.get(DUMMY_ID) ?? null;
  }

  private spawnSubjectHero(champId: string) {
    this.removeHero();
    this.heroSeq += 1;
    this.heroId = `h-view-${this.heroSeq}`;

    const u = spawnHero(this.world, {
      champId,
      id: this.heroId,
      isBot: false,
      name: "Subject",
      ownerId: OWNER,
      slot: 0,
      team: OWNER,
    });

    u.x = SUBJECT.x;
    u.y = SUBJECT.y;
    u.level = LEVEL_CAP;
    u.xp = XP_CURVE[LEVEL_CAP - 1] ?? 0;
    syncAbilityRanks(u);
    recomputeStats(u);
    u.hp = u.maxHp;
    u.aimX = 1;
    u.aimY = 0;
    u.facing = 0;
    this.worldView.localId = this.heroId;
    this.fx.localId = this.heroId;
    this.action = "attack";
    this.nextCastAt = 0;
  }

  private removeHero() {
    if (this.heroId) {
      this.world.units.delete(this.heroId);
    }

    this.heroId = "";
  }

  private ensureSolo(entry: RosterEntry) {
    if (this.solo && this.soloEntry === entry) {
      return;
    }

    this.disposeSolo();
    const prefix = entry.rig === "large" ? "Large/" : "";
    const char = new AnimatedCharacter(this.lib, entry.model, prefix);
    const s = entry.scale ?? 1;
    char.root.scale.setScalar(s);
    char.root.position.set(SUBJECT.x, terrainHeight(SUBJECT.x, SUBJECT.y), SUBJECT.y);
    char.root.rotation.y = this.yaw + 0.65;

    if (entry.weaponR !== undefined && entry.weaponR !== "") {
      char.attach(this.weapon(entry.weaponR), "handslot.r");
    }

    if (entry.weaponL !== undefined && entry.weaponL !== "") {
      char.attach(this.weapon(entry.weaponL), "handslot.l");
    }

    this.scene.add(char.root);

    const blob = new THREE.Mesh(
      new THREE.CircleGeometry(0.85, 20),
      new THREE.MeshBasicMaterial({
        color: 0x00_00_00,
        depthWrite: false,
        map: makeBlobTexture(),
        opacity: 0.42,
        transparent: true,
      }),
    );

    blob.rotation.x = -Math.PI / 2;
    blob.scale.setScalar(s);
    blob.position.set(SUBJECT.x, terrainHeight(SUBJECT.x, SUBJECT.y) + 0.08, SUBJECT.y);
    this.scene.add(blob);
    this.solo = char;
    this.soloEntry = entry;
    this.soloBlob = blob;
    this.soloChainAt = -1;
    char.play("Idle_B", { fade: 0 });
    this.activeClip = "Idle_B";
  }

  private weapon(name: string) {
    const obj = this.lib.instance(name);

    if (name === "bow") {
      obj.rotation.set(0, Math.PI, 0);
    }

    return obj;
  }

  private disposeSolo() {
    if (this.solo) {
      this.scene.remove(this.solo.root);
      this.solo.dispose();
    }

    if (this.soloBlob) {
      this.scene.remove(this.soloBlob);
      this.soloBlob.geometry.dispose();

      if (this.soloBlob.material instanceof THREE.Material) {
        this.soloBlob.material.dispose();
      }
    }

    this.solo = null;
    this.soloEntry = null;
    this.soloBlob = null;
    this.soloChainAt = -1;
    this.activeClip = "";
  }

  private get simMode() {
    return this.selected.kind === "champ" && this.tab === "abilities";
  }

  select(id: string) {
    const entry = entryById(id);

    if (!entry || entry === this.selected) {
      return;
    }

    this.selected = entry;
    this.action = "attack";
    this.nextSwingT = 0;
    this.applyMode();
  }

  setTab(tab: "abilities" | "animations") {
    if (this.tab === tab) {
      return;
    }

    this.tab = tab;
    this.applyMode();
  }

  private applyMode() {
    if (this.simMode) {
      this.disposeSolo();
      const h = this.hero();

      if (!h || h.champId !== this.selected.id) {
        this.spawnSubjectHero(this.selected.id);
      }
    } else {
      this.removeHero();
      this.ensureSolo(this.selected);
    }

    this.renderRosterActive();
    this.renderPanel();

    if (this.nameEl) {
      this.nameEl.textContent = `${this.selected.label} · ${this.selected.sub}`;
    }
  }

  /** Select an ability as the looping action (radio). Clicking the selected
   *  ability again deselects → idle. The loop walks into range and re-casts. */
  cast(key: AbilityKey) {
    if (this.selected.kind !== "champ") {
      return;
    }

    if (this.tab !== "abilities") {
      this.setTab("abilities");
    }

    this.action = this.action === key ? null : key;
    this.nextCastAt = 0;
    this.renderPanel();
  }

  /** Select BASIC ATTACK as the looping action (radio; re-click deselects).
   *  Champ: continuous sim auto-attack. Creep/boss: standalone swing loop. */
  attack() {
    if (this.selected.kind === "champ" && this.tab !== "abilities") {
      this.setTab("abilities");
    }

    this.action = this.action === "attack" ? null : "attack";
    this.nextSwingT = 0;
    this.renderPanel();
  }

  /** Play a raw clip on the standalone subject (Animations tab). */
  playClip(name: string) {
    if (this.simMode) {
      this.setTab("animations");
    }

    const char = this.solo;

    if (!char) {
      return;
    }

    const { loop } = this;
    char.play(name, { fade: 0.12, loop, timeScale: this.speed });
    this.activeClip = name;

    if (loop) {
      this.soloChainAt = -1;
    } else {
      const d = this.clipDuration(name);
      this.soloChainAt = d > 0 ? this.t + d / Math.max(0.1, this.speed) + 0.05 : -1;
    }

    this.refreshClipHighlight();
  }

  setLoop(v: boolean) {
    this.loop = v;
    const el = document.querySelector("#vw-loop");

    if (el instanceof HTMLInputElement) {
      el.checked = v;
    }
  }

  setSpeed(v: number) {
    this.speed = clamp(v, 0.1, 2);
    this.solo?.setTimeScale(this.speed);
    const el = document.querySelector("#vw-speed");

    if (el instanceof HTMLInputElement) {
      el.value = String(this.speed);
    }

    const lab = document.querySelector("#vw-speed-val");

    if (lab) {
      lab.textContent = `${this.speed.toFixed(2)}×`;
    }
  }

  /** Re-place subject + dummy at their posts. */
  reset() {
    const h = this.hero();

    if (h) {
      h.x = SUBJECT.x;
      h.y = SUBJECT.y;
      h.vx = 0;
      h.vy = 0;
      h.steerVx = 0;
      h.steerVy = 0;
      h.dashUntil = 0;
      h.statuses = [];
    }

    const d = this.dummy();

    if (d) {
      d.x = DUMMY.x;
      d.y = DUMMY.y;
      d.statuses = [];
      d.hp = d.maxHp;
    }

    this.panX = 0;
    this.panZ = 0;
  }

  /** Dev-handle snapshot for headless verification. */
  state() {
    const h = this.hero();
    const d = this.dummy();

    return {
      action: this.action ?? "",
      activeClip: this.activeClip,
      castCount: this.castCount,
      dummyStatuses: d ? d.statuses.map((s) => s.kind) : [],
      heroPos: h ? { x: h.x, y: h.y } : null,
      playing: this.solo?.playing ?? "",
      selected: this.selected.id,
      simMode: this.simMode,
      tab: this.tab,
    };
  }

  private clipList() {
    const large = this.selected.rig === "large";
    const out: string[] = [];

    for (const n of this.lib.clipNames()) {
      const isLarge = n.startsWith("Large/");

      if (isLarge !== large) {
        continue;
      }

      out.push(isLarge ? n.slice("Large/".length) : n);
    }

    return out;
  }

  private clipDuration(name: string) {
    const prefix = this.selected.rig === "large" ? "Large/" : "";

    return this.lib.getClip(prefix + name)?.duration ?? 0;
  }

  update(dt: number) {
    this.t += dt;

    if (this.simMode) {
      this.driveSubject();
    } else {
      this.driveSoloSwing();
    }

    this.acc += dt;
    let n = 0;

    while (this.acc >= SIM_DT && n < 5) {
      step(this.world);
      this.acc -= SIM_DT;
      n += 1;
    }

    this.neutralizeDummy(dt);
    this.updateHitViz();

    const { solo } = this;

    if (solo) {
      solo.update(dt);

      if (this.soloChainAt > 0 && this.t >= this.soloChainAt) {
        this.soloChainAt = -1;
        solo.play("Idle_B", { fade: 0.25, loop: true, timeScale: this.speed });
        this.activeClip = "Idle_B";
        this.refreshClipHighlight();
      }
    }

    this.fx.update(this.world, dt);
    const rdt = dt * this.fx.scaleNow();
    this.worldView.sync(this.world, rdt);
    this.updateCamera(dt);
    this.view.camera.updateMatrixWorld();
    this.fx.drawNumbers();
    this.view.render();
  }

  private driveSubject() {
    const h = this.hero();
    const d = this.dummy();

    if (!h || !d) {
      return;
    }

    for (const key of ALL_ABILITY_KEYS) {
      h.abilities[key].readyAt = 0;
    }

    h.hp = h.maxHp;
    const to = norm(d.x - h.x, d.y - h.y);
    const dd = dist(h, d);

    if (this.world.now >= h.dashUntil && (to.x !== 0 || to.y !== 0)) {
      h.aimX = to.x;
      h.aimY = to.y;
    }

    h.moveX = 0;
    h.moveY = 0;
    h.attackHeld = false;

    const act = this.action;

    if (act === "attack") {
      const reach = h.attackRange + d.radius - 0.2;

      if (dd > reach) {
        h.moveX = to.x;
        h.moveY = to.y;
      } else {
        h.attackHeld = true;
      }
    } else if (act) {
      const def = this.selected.champ?.abilities[act];

      if (def && this.world.now >= this.nextCastAt) {
        const needed = def.targeting === "self" ? 3 : Math.max(1.4, def.castRange - 0.8);

        if (dd > needed) {
          h.moveX = to.x;
          h.moveY = to.y;
        } else if (castAbility(this.world, h, act, { dir: to, point: { x: d.x, y: d.y } })) {
          this.castCount += 1;
          this.nextCastAt = this.world.now + CAST_LOOP_MS;
        }
      }
    }
  }

  private driveSoloSwing() {
    const { solo } = this;

    if (!solo || this.selected.kind !== "creep") {
      return;
    }

    if (this.tab !== "abilities" || this.action !== "attack") {
      return;
    }

    if (this.t < this.nextSwingT) {
      return;
    }

    const clips = this.selected.attackClips;
    const clip = clips[this.attackIdx % Math.max(1, clips.length)];
    this.attackIdx += 1;

    if (clip === undefined || clip === "") {
      return;
    }

    solo.play(clip, { fade: 0.1, loop: false, timeScale: SWING_TS });
    this.activeClip = clip;
    const dur = this.clipDuration(clip) / SWING_TS;
    this.soloChainAt = this.t + dur + 0.05;
    this.nextSwingT = this.t + dur + SWING_GAP_S;
  }

  private dummyPrevHp = -1;
  private readonly dummyDmgWindow: { t: number; d: number }[] = [];
  private dummyLastDmg = 0;
  private dummyKills = 0;

  private neutralizeDummy(dt: number) {
    const d = this.dummy();

    if (!d) {
      return;
    }

    if (this.dummyPrevHp >= 0 && d.hp < this.dummyPrevHp) {
      const dmg = this.dummyPrevHp - d.hp;
      this.dummyLastDmg = Math.round(dmg);
      this.dummyDmgWindow.push({ d: dmg, t: this.t });
    }

    if (!d.alive || d.hp <= 0) {
      this.dummyKills += 1;
      d.alive = true;
      d.respawnAt = 0;
      d.statuses = [];
      d.hp = d.maxHp;
    }

    d.attackHeld = false;
    d.moveX = 0;
    d.moveY = 0;
    const k = Math.min(1, 1.6 * dt);
    d.x += (DUMMY.x - d.x) * k;
    d.y += (DUMMY.y - d.y) * k;
    const h = this.hero();

    if (h) {
      const to = norm(h.x - d.x, h.y - d.y);

      if (to.x !== 0 || to.y !== 0) {
        d.aimX = to.x;
        d.aimY = to.y;
      }
    }

    this.dummyPrevHp = d.hp;
    const cut = this.t - 3;

    while (this.dummyDmgWindow.length && (this.dummyDmgWindow[0]?.t ?? 0) < cut) {
      this.dummyDmgWindow.shift();
    }

    this.updateDummyHud(d);
  }

  private static readonly HIT_TARGET_R = 0.6;

  private hitRegionsFor() {
    const { champ } = this.selected;
    const me = this.hero();

    if (!champ || !me) {
      return [] satisfies DrawRegion[];
    }

    const act = this.action;

    if (act === "attack") {
      const rhythm = champ.basicRhythm;

      const swing =
        rhythm && rhythm.length
          ? rhythm[Math.max(0, me.swingCount - 1) % rhythm.length]
          : undefined;

      if (swing !== undefined && swing.aoe !== undefined && swing.aoe !== 0) {
        return [{ forward: 0, kind: "circle", radius: swing.aoe }] satisfies DrawRegion[];
      }

      return this.placeRegion(
        basicAttackRegion(champ.attackType, me.attackRange, champ.basic),
        me.attackRange + 5,
      ) satisfies DrawRegion[];
    }

    if (!act) {
      return [] satisfies DrawRegion[];
    }

    const def = champ.abilities[act];
    const rank = Math.max(1, me.abilities[act]?.rank ?? def.maxRank);

    return abilityRegions(def, rank).flatMap((s) =>
      this.placeRegion(s, def.castRange),
    ) satisfies DrawRegion[];
  }

  private placeRegion(s: HitRegion, range: number) {
    const TR = ViewerScene.HIT_TARGET_R;

    switch (s.kind) {
      case "cone": {
        return [{ half: s.half, kind: "cone", radius: s.radius + TR }] satisfies DrawRegion[];
      }

      case "corridor": {
        return [
          { halfWidth: s.halfWidth + TR, kind: "corridor", length: s.length },
        ] satisfies DrawRegion[];
      }

      case "circleSelf": {
        return [{ forward: 0, kind: "circle", radius: s.radius }] satisfies DrawRegion[];
      }

      case "circleAt": {
        return [
          { forward: this.castForward(range), kind: "circle", radius: s.radius },
        ] satisfies DrawRegion[];
      }

      case "projectile": {
        const out: DrawRegion[] = [{ halfWidth: 0.5, kind: "corridor", length: s.length }];

        if (s.splash > 0) {
          out.push({ forward: this.castForward(range), kind: "circle", radius: s.splash });
        }

        return out satisfies DrawRegion[];
      }

      default: {
        return [] satisfies DrawRegion[];
      }
    }
  }

  private castForward(range: number) {
    const me = this.hero();
    const d = this.dummy();

    return me && d ? Math.min(range, Math.hypot(d.x - me.x, d.y - me.y)) : range;
  }

  private updateHitViz() {
    const me = this.hero();
    const regions = this.showHitViz && me ? this.hitRegionsFor() : [];

    if (regions.length === 0) {
      if (this.hitVizGroup) {
        this.hitVizGroup.visible = false;
      }

      return;
    }

    const key = regions.map(regionKey).join("|");

    if (key !== this.hitVizKey || !this.hitVizGroup) {
      this.hitVizKey = key;

      if (!this.hitVizGroup) {
        this.hitVizGroup = new THREE.Group();
        this.hitVizGroup.renderOrder = 3;
        this.scene.add(this.hitVizGroup);
      }

      const g = this.hitVizGroup;

      for (const c of g.children) {
        if (isMesh(c)) {
          c.geometry.dispose();
        }
      }

      g.clear();

      for (const s of regions) {
        let geo: THREE.BufferGeometry;

        if (s.kind === "cone") {
          geo = new THREE.CircleGeometry(s.radius, 40, Math.PI / 2 - s.half, 2 * s.half);
        } else if (s.kind === "corridor") {
          geo = new THREE.PlaneGeometry(2 * s.halfWidth, s.length);
          geo.translate(0, s.length / 2, 0);
        } else {
          geo = new THREE.CircleGeometry(s.radius, 40);
          geo.translate(0, s.forward, 0);
        }

        geo.rotateX(Math.PI / 2);
        const color = regionColor(s);

        const mat = new THREE.MeshBasicMaterial({
          color,
          depthWrite: false,
          opacity: 0.24,
          side: THREE.DoubleSide,
          transparent: true,
        });

        g.add(new THREE.Mesh(geo, mat));
      }
    }

    const grp = this.hitVizGroup;

    if (!me) {
      return;
    }

    grp.visible = true;
    grp.position.set(me.x, terrainHeight(me.x, me.y) + 0.12, me.y);
    grp.rotation.y = Math.atan2(me.aimX, me.aimY);
  }

  private updateDummyHud(d: Unit) {
    const el = this.dummyHudEl;

    if (!el) {
      return;
    }

    const dps = Math.round(this.dummyDmgWindow.reduce((s, x) => s + x.d, 0) / 3);
    const pct = Math.max(0, Math.min(100, (d.hp / d.maxHp) * 100));
    el.innerHTML =
      `<div class="vw-dh-bar"><i style="width:${pct.toFixed(1)}%"></i></div>` +
      `<span class="vw-dh-txt">DUMMY ${Math.round(d.hp)}/${d.maxHp} · hit ${this.dummyLastDmg} · ${dps} DPS · deaths ${this.dummyKills}</span>`;
  }

  private updateCamera(dt: number) {
    const h = this.hero();
    let sx = SUBJECT.x;
    let sy = SUBJECT.y;

    if (this.simMode && h) {
      const d = this.dummy();
      sx = h.x;
      sy = h.y;

      if (d) {
        sx += (d.x - h.x) * 0.5;
        sy += (d.y - h.y) * 0.5;
      }
    }

    const gx = sx + this.panX;
    const gz = sy + this.panZ;
    const goal = new THREE.Vector3(gx, terrainHeight(gx, gz), gz);
    this.target.lerp(goal, Math.min(1, 8 * dt));

    const cp = Math.cos(this.pitch);
    const cam = this.view.camera;
    cam.position.set(
      this.target.x + Math.sin(this.yaw) * cp * this.dist,
      this.target.y + Math.sin(this.pitch) * this.dist + 0.4,
      this.target.z + Math.cos(this.yaw) * cp * this.dist,
    );
    cam.lookAt(this.target.x, this.target.y + LOOK_H, this.target.z);
  }

  private bindInput() {
    const el = this.view.renderer.domElement;
    el.addEventListener("contextmenu", (e) => {
      e.preventDefault();
    });
    el.addEventListener("pointerdown", (e) => {
      if (e.button === 0) {
        this.orbiting = true;
      } else if (e.button === 2 || e.button === 1) {
        this.panning = true;
      } else {
        return;
      }

      this.lastPX = e.clientX;
      this.lastPY = e.clientY;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener("pointermove", (e) => {
      const dx = e.clientX - this.lastPX;
      const dy = e.clientY - this.lastPY;
      this.lastPX = e.clientX;
      this.lastPY = e.clientY;

      if (this.orbiting) {
        this.yaw -= dx * 0.006;
        this.pitch = clamp(this.pitch + dy * 0.005, MIN_PITCH, MAX_PITCH);
      } else if (this.panning) {
        const k = this.dist * 0.0016;
        const rx = Math.cos(this.yaw);
        const rz = -Math.sin(this.yaw);
        this.panX = clamp(this.panX - (dx * rx + dy * -rz) * k, -8, 8);
        this.panZ = clamp(this.panZ - (dx * rz + dy * rx) * k, -8, 8);
      }
    });
    el.addEventListener("pointerup", (e) => {
      this.orbiting = false;
      this.panning = false;

      if (el.hasPointerCapture(e.pointerId)) {
        el.releasePointerCapture(e.pointerId);
      }
    });
    el.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.dist = clamp(this.dist * Math.exp(e.deltaY * 0.0012), MIN_DIST, MAX_DIST);
      },
      { passive: false },
    );
    window.addEventListener("keydown", (e) => {
      if (document.activeElement instanceof HTMLInputElement) {
        return;
      }

      const k = e.key.toLowerCase();

      if (k === "q" || k === "w" || k === "e" || k === "r") {
        if (this.selected.kind === "champ") {
          this.cast(HOTKEY_ABILITY[k]);
        }
      } else if (k === "a") {
        this.attack();
      }
    });
  }

  private buildUI() {
    injectStyle();
    const ui = document.createElement("div");
    ui.id = "ba-viewer";

    const rosterButtons = ROSTER.map((e) => {
      const icon =
        e.kind === "champ"
          ? `<img src="${portrait(e.id)}" alt="">`
          : `<span class="vwr-dot"></span>`;

      return `<button class="vwr" data-id="${e.id}">${icon}<span class="vwr-txt"><b>${e.label}</b><i>${e.sub}</i></span></button>`;
    }).join("");

    ui.innerHTML = `
      <div class="vw-top">
        <span class="vw-logo">CHARACTER VIEWER</span>
        <span class="vw-name" id="vw-name"></span>
        <button id="vw-hitviz">HIT SURFACE</button>
        <button id="vw-reset">RESET</button>
        <button id="vw-editor">MAP EDITOR</button>
        <button id="vw-lobby">LOBBY</button>
      </div>
      <div class="vw-roster" id="vw-roster">
        <div class="vw-roster-h">CHAMPIONS</div>
        ${rosterButtons}
      </div>
      <div class="vw-panel">
        <div class="vw-tabs">
          <button class="vwt" id="vw-tab-abilities" data-tab="abilities">ABILITIES</button>
          <button class="vwt" id="vw-tab-animations" data-tab="animations">ANIMATIONS</button>
        </div>
        <div class="vw-body" id="vw-body"></div>
      </div>
      <div class="vw-dummyhp" id="vw-dummyhp"></div>
      <div class="vw-help">LMB drag orbit · wheel zoom · RMB pan · Q/W/E/R cast · A attack</div>`;
    document.body.append(ui);
    this.panelEl = document.querySelector("#vw-body");
    this.nameEl = document.querySelector("#vw-name");
    this.dummyHudEl = document.querySelector("#vw-dummyhp");
    this.rosterEl = document.querySelector("#vw-roster");

    const firstCreep = ui.querySelector(`.vwr[data-id="${CREEPS[0]?.id ?? ""}"]`);

    if (firstCreep) {
      const h = document.createElement("div");
      h.className = "vw-roster-h";
      h.textContent = "ENEMIES";
      firstCreep.before(h);
    }

    for (const btn of ui.querySelectorAll<HTMLButtonElement>(".vwr")) {
      btn.addEventListener("click", () => {
        const { id } = btn.dataset;

        if (id !== undefined && id !== "") {
          this.select(id);
        }
      });
    }

    for (const btn of ui.querySelectorAll<HTMLButtonElement>(".vwt")) {
      btn.addEventListener("click", () => {
        const { tab } = btn.dataset;

        if (tab === "abilities" || tab === "animations") {
          this.setTab(tab);
        }
      });
    }

    const hv = document.querySelector("#vw-hitviz");
    hv?.addEventListener("click", () => {
      this.showHitViz = !this.showHitViz;
      hv.classList.toggle("on", this.showHitViz);

      if (!this.showHitViz && this.hitVizGroup) {
        this.hitVizGroup.visible = false;
      }
    });
    document.querySelector("#vw-reset")?.addEventListener("click", () => {
      this.reset();
    });
    document.querySelector("#vw-editor")?.addEventListener("click", () => {
      location.href = `${location.pathname}?editor=1`;
    });
    document.querySelector("#vw-lobby")?.addEventListener("click", () => {
      location.href = location.pathname;
    });
  }

  private renderRosterActive() {
    for (const btn of this.rosterEl?.querySelectorAll<HTMLButtonElement>(".vwr") ?? []) {
      btn.classList.toggle("on", btn.dataset.id === this.selected.id);
    }

    document.querySelector("#vw-tab-abilities")?.classList.toggle("on", this.tab === "abilities");
    document.querySelector("#vw-tab-animations")?.classList.toggle("on", this.tab === "animations");
  }

  private renderPanel() {
    const box = this.panelEl;

    if (!box) {
      return;
    }

    this.renderRosterActive();

    if (this.tab === "abilities") {
      this.renderAbilities(box);
    } else {
      this.renderClips(box);
    }
  }

  private renderAbilities(box: HTMLElement) {
    const def = this.selected.champ;
    const atkOn = this.action === "attack";

    if (!def) {
      box.innerHTML = `
        <div class="vw-sect">BASIC ATTACK</div>
        <button class="vwa ${atkOn ? "on" : ""}" id="vw-atk">
          <img src="${attackIcon("melee")}" alt="">
          <span class="vwa-key">A</span>
          <span class="vwa-txt"><b>Basic Attack ${atkOn ? "· LOOPING" : ""}</b><i>Swings on repeat. Click again to stop.</i></span>
        </button>
        <div class="vw-note">Enemies have no abilities — browse their full rig on the ANIMATIONS tab.</div>`;
      document.querySelector("#vw-atk")?.addEventListener("click", () => {
        this.attack();
      });

      return;
    }

    const abilityRows = ALL_ABILITY_KEYS.map((key) => {
      const a = def.abilities[key];
      const on = this.action === key;

      return `
        <button class="vwa ${on ? "on" : ""}" data-key="${key}" title="${a.desc}">
          <img src="${abilityIcon(def.id, key)}" alt="">
          <span class="vwa-key">${VIEWER_KEYCAP[key] ?? key}</span>
          <span class="vwa-txt"><b>${a.name}${a.isUltimate ? " ★" : ""}${on ? " · LOOPING" : ""}</b><i>${a.desc}</i></span>
        </button>`;
    }).join("");

    box.innerHTML = `
      <div class="vw-sect">BASIC ATTACK</div>
      <button class="vwa ${atkOn ? "on" : ""}" id="vw-atk">
        <img src="${attackIcon(def.attackKind)}" alt="">
        <span class="vwa-key">A</span>
        <span class="vwa-txt"><b>Basic Attack ${atkOn ? "· LOOPING" : ""}</b><i>Walks into range and swings at the dummy.</i></span>
      </button>
      <div class="vw-sect">ABILITIES <span class="vw-dim">(max rank · no cooldowns)</span></div>
      ${abilityRows}
      <div class="vw-note">Pick an action — it repeats through the real sim (walk into range, face the dummy, fire). Click the selected action again to idle.</div>`;
    document.querySelector("#vw-atk")?.addEventListener("click", () => {
      this.attack();
    });

    for (const btn of box.querySelectorAll<HTMLButtonElement>(".vwa[data-key]")) {
      btn.addEventListener("click", () => {
        const { key } = btn.dataset;
        const match = ALL_ABILITY_KEYS.find((k) => k === key);

        if (match) {
          this.cast(match);
        }
      });
    }
  }

  private renderClips(box: HTMLElement) {
    const q = this.searchQ.trim().toLowerCase();
    const grouped = new Map<string, string[]>();

    for (const name of this.clipList()) {
      if (q && !name.toLowerCase().includes(q)) {
        continue;
      }

      const g = clipGroup(name);
      const arr = grouped.get(g);

      if (arr) {
        arr.push(name);
      } else {
        grouped.set(g, [name]);
      }
    }

    const sections = CLIP_GROUPS.flatMap((g) => {
      if (!grouped.has(g)) {
        return [];
      }

      const rows = (grouped.get(g) ?? [])
        .map(
          (n) =>
            `<button class="vwc ${n === this.activeClip ? "on" : ""}" data-clip="${n}">${n}<span>${this.clipDuration(n).toFixed(2)}s</span></button>`,
        )
        .join("");

      return [`<div class="vw-sect">${g}</div>${rows}`];
    }).join("");

    box.innerHTML = `
      <input id="vw-search" placeholder="search clips…" value="${this.searchQ}">
      <div class="vw-ctl">
        <label class="vw-chk"><input type="checkbox" id="vw-loop" ${this.loop ? "checked" : ""}>loop</label>
        <input type="range" id="vw-speed" min="0.1" max="2" step="0.05" value="${this.speed}">
        <span id="vw-speed-val">${this.speed.toFixed(2)}×</span>
      </div>
      <div class="vw-clips" id="vw-clips">${sections}</div>`;
    const search = document.querySelector("#vw-search");

    if (search instanceof HTMLInputElement) {
      search.addEventListener("input", () => {
        this.searchQ = search.value;
        const at = search.selectionStart;
        this.renderClips(box);
        const again = document.querySelector("#vw-search");

        if (again instanceof HTMLInputElement) {
          again.focus();

          if (at !== null) {
            again.setSelectionRange(at, at);
          }
        }
      });
    }

    const loopEl = document.querySelector("#vw-loop");

    if (loopEl instanceof HTMLInputElement) {
      loopEl.addEventListener("change", () => {
        this.setLoop(loopEl.checked);
      });
    }

    const speedEl = document.querySelector("#vw-speed");

    if (speedEl instanceof HTMLInputElement) {
      speedEl.addEventListener("input", () => {
        this.setSpeed(Number(speedEl.value));
      });
    }

    for (const btn of box.querySelectorAll<HTMLButtonElement>(".vwc")) {
      btn.addEventListener("click", () => {
        const { clip } = btn.dataset;

        if (clip !== undefined && clip !== "") {
          this.playClip(clip);
        }
      });
    }
  }

  private refreshClipHighlight() {
    for (const btn of document.querySelectorAll<HTMLButtonElement>(".vwc")) {
      btn.classList.toggle("on", btn.dataset.clip === this.activeClip);
    }
  }
}
