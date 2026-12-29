import { createAnimationLab, threePose } from "@vibedgames/animation-lab";
import * as THREE from "three";
import { CHAMPIONS } from "../data/champions.ts";
import type { ChampDef } from "../data/champions.ts";
import { ATTACK_SETS } from "../data/clip-timing.ts";
import { SIM_DT, LEVEL_CAP, XP_CURVE } from "../data/config.ts";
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
import { Environment } from "../render/environment.ts";
import { Fx } from "../render/fx.ts";
import { AnimatedCharacter } from "../render/animated-character.ts";
import type { ModelLibrary } from "../render/models.ts";
import type { View } from "../render/view.ts";
import { WorldView } from "../render/world-view.ts";
import { isMesh } from "../render/mesh.ts";

type ViewerKeycaps = { [K in AbilityKey]?: string };

const VIEWER_KEYCAP: ViewerKeycaps = { DASH: "⇧", JUMP: "␣" };

const SUBJECT = { x: 20.5, y: 24.7 };
const DUMMY = { x: 27.5, y: 24.7 };
const DUMMY_ID = "h-dummy";
const OWNER = "viewer";

const CAST_LOOP_MS = 1600;
const SWING_GAP_S = 0.5;
const SWING_TS = 1.2;

const MIN_DIST = 3;
const CLIP_DIST = 5.5;
const STAGE_DIST = 8;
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

export class ViewerScene {
  private readonly world: World;
  private readonly worldView: WorldView;
  private readonly environment: Environment;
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
  private lab?: ReturnType<typeof createAnimationLab>;
  private hud = "";
  private bones: Parameters<typeof threePose>[0] = [];
  private skeleton?: THREE.SkeletonHelper;
  private grid?: THREE.GridHelper;
  private travelScale = 1;
  private draw?: () => void;
  private attackIdx = 0;

  private yaw = -2.3;
  private pitch = 0.3;
  private dist = STAGE_DIST;
  private readonly target = new THREE.Vector3(SUBJECT.x, 0, SUBJECT.y);
  private panX = 0;
  private panZ = 0;
  private orbiting = false;
  private panning = false;
  private lastPX = 0;
  private lastPY = 0;

  private showHitViz = false;
  private hitVizGroup: THREE.Group | null = null;
  private hitVizKey = "";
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

    this.environment = new Environment(this.scene, lib, { decor: false });
    this.environment.setup();
    this.worldView = new WorldView(this.scene, lib);
    this.fx = new Fx(this.scene, view);
    this.fx.warm(view.renderer, view.camera);
    this.fx.localOwnerId = OWNER;
    this.worldView.fx = this.fx;
    view.refreshShadows();
    view.render();
  }

  init() {
    this.bindInput();
    this.lab = createAnimationLab({
      title: "Battle Arena",
      project: (point) => {
        const screen = new THREE.Vector3(...point).project(this.view.camera);

        return [(screen.x + 1) / 2, (1 - screen.y) / 2];
      },
      parameters: {
        "Travel speed multiplier": {
          value: 1,
          min: 0,
          max: 2,
          step: 0.05,
          set: (value) => {
            this.travelScale = value;
          },
        },
      },
      canvas: this.view.renderer.domElement,
      afterRender: (draw) => {
        this.draw = draw;
      },
      info: () => (this.tab === "abilities" ? this.hud : "Drag to orbit · wheel to zoom"),
      saveView: () => {
        const { yaw, pitch, dist: distance, panX, panZ } = this;
        const target = this.target.clone();

        return () => {
          this.yaw = yaw;
          this.pitch = pitch;
          this.dist = distance;
          this.panX = panX;
          this.panZ = panZ;
          this.target.copy(target);
          this.updateCamera(0);
        };
      },
      views: {
        Front: () => {
          this.camera(0);
        },
        Side: () => {
          this.camera(Math.PI / 2);
        },
        Rear: () => {
          this.camera(Math.PI);
        },
        "Three-quarter": () => {
          this.camera(0.65);
        },
      },
      toggles: {
        "Hit regions": {
          overlay: true,
          initial: false,
          get: () => this.showHitViz,
          set: (enabled) => {
            this.showHitViz = enabled;

            if (this.hitVizGroup) {
              this.hitVizGroup.visible = enabled;
            }
          },
        },
        Skeleton: {
          overlay: true,
          initial: false,
          get: () => this.skeleton?.visible ?? false,
          disabled: () => !this.skeleton,
          set: (enabled) => {
            if (this.skeleton) {
              this.skeleton.visible = enabled;
            }
          },
        },
        "Ground grid": {
          overlay: true,
          initial: false,
          get: () => this.grid?.visible ?? false,
          set: (enabled) => {
            if (!this.grid && enabled) {
              this.grid = new THREE.GridHelper(10, 20);
              this.scene.add(this.grid);
              this.grid.position.set(
                SUBJECT.x,
                terrainHeight(SUBJECT.x, SUBJECT.y) + 0.09,
                SUBJECT.y,
              );
            }

            if (this.grid) {
              this.grid.visible = enabled;
            }
          },
        },
      },
      controls: {
        "Reset stage": () => {
          this.reset();
        },
        "Map editor": () => {
          location.href = `${location.pathname}?editor=1`;
        },
        Lobby: () => {
          location.href = location.pathname;
        },
      },
      characters: ROSTER.map((entry) => ({
        id: entry.id,
        label: entry.label,
        clips: () => this.actions(entry),
      })),
    });
  }

  private camera(offset: number) {
    this.panX = 0;
    this.panZ = 0;
    this.yaw = (this.solo?.root.rotation.y ?? Math.PI / 2) + offset;
    this.pitch = 0.15;
    this.dist = this.tab === "animations" ? CLIP_DIST : STAGE_DIST;
    this.updateCamera(1);
  }
  private scenario(entry: RosterEntry, action: AbilityKey | "attack" | null) {
    this.select(entry.id);
    this.setTab("abilities");
    this.applyMode();
    this.updateCamera(1);
    this.action = action;
    this.nextCastAt = 0;
    this.nextSwingT = 0;

    if (this.solo) {
      this.solo.play("Idle_B", { fade: 0 });
      this.activeClip = "Idle_B";
    }
  }
  private actions(entry: RosterEntry) {
    const { champ } = entry;

    const abilities = champ
      ? ALL_ABILITY_KEYS.map((key) => ({
          id: `cast-${key}`,
          key: VIEWER_KEYCAP[key] ?? key,
          label: champ.abilities[key].name,
          detail: champ.abilities[key].desc,
          start: () => {
            this.scenario(entry, key);
          },
        }))
      : [];

    const clips = this.clipList(entry).map((id) => ({
      id,
      group: clipGroup(id),
      duration: this.clipDuration(id, entry),
      profile: {
        feet: champ && id.startsWith("Running") ? ["footl", "footr"] : [],
        loop: /^(?:Idle|Walking|Running|Sprint)/u.test(id),
      },
      seek: (seconds: number) => {
        this.select(entry.id);
        this.setTab("animations");
        this.activeClip = id;
        this.soloChainAt = -1;
        this.solo?.sampleClip(id, seconds);

        const pose = threePose(this.bones);
        const yaw = this.solo?.root.rotation.y ?? 0;

        const distance = id.startsWith("Running")
          ? seconds * (champ?.base.moveSpeed ?? 0) * this.travelScale
          : 0;

        return {
          ...pose,
          travel: [Math.sin(yaw) * distance, 0, Math.cos(yaw) * distance] satisfies [
            number,
            number,
            number,
          ],
        };
      },
    }));

    return [
      {
        id: "basic-attack",
        key: "A",
        label: "Basic attack",
        start: () => {
          this.scenario(entry, "attack");
        },
      },
      {
        id: "standby",
        label: "Stand by",
        start: () => {
          this.scenario(entry, null);
        },
      },
      ...abilities,
      ...clips,
    ];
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
    this.bones = [];
    char.root.traverse((node) => {
      if (node instanceof THREE.Bone) {
        this.bones.push(node);
      }
    });
    this.skeleton = new THREE.SkeletonHelper(char.root);
    this.skeleton.visible = false;

    if (!Array.isArray(this.skeleton.material)) {
      this.skeleton.material.depthTest = false;
    }

    this.skeleton.renderOrder = 100;
    this.scene.add(this.skeleton);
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
    this.skeleton?.removeFromParent();
    this.skeleton?.dispose();
    this.skeleton = undefined;
    this.bones = [];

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
  }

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

  private clipList(entry: RosterEntry) {
    const large = entry.rig === "large";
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

  private clipDuration(name: string, entry = this.selected) {
    const prefix = entry.rig === "large" ? "Large/" : "";

    return this.lib.getClip(prefix + name)?.duration ?? 0;
  }

  update(delta: number) {
    const dt = this.lab?.tick(delta) ?? delta;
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
      if (this.tab === "abilities") {
        solo.update(dt);
      }

      if (this.soloChainAt > 0 && this.t >= this.soloChainAt) {
        this.soloChainAt = -1;
        solo.play("Idle_B", { fade: 0.25, loop: true });
        this.activeClip = "Idle_B";
      }
    }

    this.fx.update(this.world, dt);
    const rdt = dt * this.fx.scaleNow();
    this.worldView.sync(this.world, rdt);
    this.worldView.show(DUMMY_ID, this.tab === "abilities");
    this.updateCamera(delta);
    this.environment.update(this.t, this.view.camera);
    this.view.camera.updateMatrixWorld();
    this.fx.drawNumbers();
    this.view.render();
    this.draw?.();
    this.draw = undefined;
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
    const dps = Math.round(this.dummyDmgWindow.reduce((s, x) => s + x.d, 0) / 3);
    this.hud = `Dummy ${Math.round(d.hp)}/${d.maxHp} · hit ${this.dummyLastDmg} · ${dps} DPS · deaths ${this.dummyKills}`;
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
  }
}
