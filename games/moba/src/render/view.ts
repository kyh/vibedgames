import { anchorImpact } from "./fx-map.ts";
import { unitSprite, heroSheetTex } from "./sprites.ts";
import type { AttackCue } from "./attack-pose.ts";
import type Phaser from "phaser";
import * as THREE from "three";
import type { Team } from "../data/config.ts";
import { BASES } from "../data/map.ts";
import type { Vec2 } from "../sim/math.ts";
import type { FxEvent, Unit, World } from "../sim/types.ts";
import { createActor } from "../three/actors.ts";
import { createCrystal } from "../three/crystal.ts";
import { createEffects } from "../three/effects.ts";
import type { createFilm, Lens } from "../three/film.ts";
import { createLandscape, groundHeight } from "../three/landscape.ts";
import { createPlates } from "../three/plates.ts";
import { DEPTH, LIFT, project, unproject } from "../three/projection.ts";
import { createStronghold, KEEP_WAIT } from "../three/strongholds.ts";
import { sfx } from "./audio.ts";
import { reducedMotion } from "./presentation-settings.ts";

export interface AimGuide {
  kind: "line" | "area" | "self";
  dir: Vec2;
  len: number;
  area: number;
}

const SUN = 2.15;
const FILL = 1.68;

const actorKey = (u: Unit) =>
  u.structure && u.boss ? heroSheetTex("ironvow", u.team) : unitSprite(u).animBase;

const actorHeight = (u: Unit) => {
  if (u.boss || u.creep?.boss === true) {
    return 123;
  }

  if (u.hero) {
    return 74;
  }

  return u.radius > 22 ? 54 : 40;
};

const makeBody = (u: Unit, host: Phaser.Scene) => {
  const id = actorKey(u);

  const model = u.creep?.crystal
    ? createCrystal(u.creep.crystal)
    : createActor(host, id, actorHeight(u));

  const swing: Swing = {};
  const root = new THREE.Group();
  root.add(model.root);

  const shade = new THREE.Mesh(
    new THREE.CircleGeometry(Math.max(18, u.radius * 1.2), 24),
    new THREE.MeshBasicMaterial({
      color: 0x10_14_28,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }),
  );

  shade.rotation.x = -Math.PI / 2;
  shade.position.y = 2;
  shade.scale.y = 0.8;
  root.add(shade);

  const release = () => {
    shade.geometry.dispose();
    shade.material.dispose();

    if ("dispose" in model) {
      model.dispose();
    } else {
      disposeTree(model.root);
    }

    root.removeFromParent();
  };

  return {
    id,
    team: u.team,
    release,
    root,
    model,
    facing: u.facing,
    swing,
    cast: -1,
    attack: -1,
    fall: 0,
    falls: !u.creep?.crystal,
    lastAttack: u.lastAttackAt,
  };
};

interface Swing {
  cue?: AttackCue;
  blow?: AttackCue;
}

const updateSwing = (
  body: ReturnType<typeof makeBody>,
  u: Unit,
  world: World,
  x: number,
  y: number,
  speed: number,
) => {
  const target = u.pendingAttack ? world.units.get(u.pendingAttack.targetId) : undefined;
  let dir: Vec2 | null = speed > 2 ? { x: u.vx, y: u.vy } : null;

  if (target) {
    dir = { x: target.x - x, y: target.y - y };
  } else if (u.hero?.firing === true) {
    dir = { x: u.hero.aimX, y: u.hero.aimY };
  }

  if (dir && Math.abs(dir.x) > 0.01) {
    body.facing = dir.x > 0 ? 1 : -1;
  }

  if (u.pendingAttack) {
    body.swing.cue = {
      startedAt: u.lastAttackAt,
      resolveAt: u.pendingAttack.resolveAt,
      facing: body.facing,
    };
  }

  const blow = u.boss && world.telegraphs.findLast((t) => t.ownerId === u.id);

  if (blow) {
    body.swing.blow = {
      startedAt: blow.startAt,
      resolveAt: blow.hitAt,
      heavy: true,
      facing: body.facing,
    };
  }

  if (body.swing.blow && world.now < body.swing.blow.resolveAt + 520) {
    body.swing.cue = body.swing.blow;
  }
};

const keepFalls = (fx: FxEvent, world: World) =>
  (fx.t === "structureDown" && fx.tier === "ancient") ||
  (fx.t === "death" && fx.kind === "structure" && Boolean(world.units.get(fx.unitId)?.boss));

const heave = (blow: AttackCue | undefined, now: number) => {
  if (!blow || now >= blow.resolveAt + 320) {
    return { lift: 0, stretch: 1 };
  }

  if (now >= blow.resolveAt) {
    const k = 1 - (now - blow.resolveAt) / 320;

    return { lift: 0, stretch: 1 - 0.24 * k * k };
  }

  const left = blow.resolveAt - now;
  const span = Math.max(1, blow.resolveAt - blow.startedAt);
  const t = Math.max(0, Math.min(1, 1 - left / span));
  const crouch = Math.sin(Math.min(1, t / 0.45) * Math.PI);
  const leap = Math.max(0, (t - 0.45) / 0.55);
  const up = Math.sin(Math.min(1, leap * 1.12) * Math.PI * 0.5) * Math.min(1, left / 110);

  return { lift: 62 * up, stretch: 1 - 0.1 * crouch + 0.1 * up };
};

const disposeTree = (tree: THREE.Object3D) => {
  tree.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) {
      o.dispose();
    }

    if (
      o instanceof THREE.Sprite ||
      o instanceof THREE.Mesh ||
      o instanceof THREE.Points ||
      o instanceof THREE.Line
    ) {
      if (o.geometry instanceof THREE.BufferGeometry) {
        o.geometry.dispose();
      }

      const source: unknown = o.material;
      const materials: unknown[] = Array.isArray(source) ? source : [source];

      for (const material of materials) {
        if (!(material instanceof THREE.Material)) {
          continue;
        }

        if (material instanceof THREE.ShaderMaterial) {
          for (const uniform of Object.values(material.uniforms)) {
            if (uniform.value instanceof THREE.Texture) {
              uniform.value.dispose();
            }
          }
        }

        for (const value of Object.values(material)) {
          if (value instanceof THREE.Texture) {
            value.dispose();
          }
        }

        material.dispose();
      }
    }
  });
};

const silent = (
  fx: FxEvent,
): fx is Extract<FxEvent, { t: "swing" | "ability" | "blink" | "heal" }> =>
  fx.t === "swing" || fx.t === "ability" || fx.t === "blink" || fx.t === "heal";

export class WorldView {
  playerHeroId = "";
  playerTeam: Team = "radiant";
  poseOf: ((id: string) => Vec2 | undefined) | null = null;
  shakeX = 0;
  shakeY = 0;
  shakeRot = 0;
  private clock = 0;
  private trauma = 0;
  private pending: { at: number; fx: FxEvent }[] = [];
  private target = "";
  private aim: Vec2 | null = null;
  private guide: AimGuide | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 9000);
  private film: { lens: Lens; render: ReturnType<typeof createFilm>["render"] } | null = null;
  private readonly renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  private readonly labels = document.createElement("canvas");
  private readonly plates = createPlates();
  private readonly sun = new THREE.DirectionalLight(0xff_e3_af, SUN);
  private readonly fill = new THREE.HemisphereLight(0xff_f8_f1, 0xac_b0_dc, FILL);
  private hush = 0;
  private readonly bodies = new Map<string, ReturnType<typeof makeBody>>();
  private readonly buildings = new Map<string, ReturnType<typeof createStronghold>>();
  private readonly effects: ReturnType<typeof createEffects>;
  private landscape: ReturnType<typeof createLandscape> | undefined;
  private warnings = new Set<string>();
  private readonly host: Phaser.Scene;
  private frame = { x: 0, y: 0, width: 0, height: 0, zoom: 1 };

  get canvas() {
    return this.renderer.domElement;
  }
  constructor(host: Phaser.Scene) {
    this.host = host;
    const { renderer, scene, sun } = this;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    const gl = renderer.getContext();
    const debug = gl.getExtension("WEBGL_debug_renderer_info");

    const software =
      debug !== null &&
      /swiftshader|llvmpipe/iu.test(String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)));

    if (software && !new URLSearchParams(window.location.search).has("full")) {
      renderer.setPixelRatio(0.75);
    }

    renderer.shadowMap.enabled =
      !software || new URLSearchParams(window.location.search).has("full");
    renderer.shadowMap.type = THREE.PCFShadowMap;
    scene.background = new THREE.Color(0x22_68_80);
    scene.add(this.fill, sun, sun.target);
    sun.castShadow = true;
    const size = matchMedia("(pointer:coarse)").matches ? 1024 : 2048;
    sun.shadow.mapSize.set(size, size);
    Object.assign(sun.shadow.camera, {
      left: -1200,
      right: 1200,
      bottom: -1200,
      top: 1200,
      near: 100,
      far: 4800,
    });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = 1.6;
    sun.shadow.bias = -0.00032;

    for (const layer of [renderer.domElement, this.labels]) {
      layer.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none";
      document.querySelector("#game")?.before(layer);
    }

    this.effects = createEffects(scene, (key) => {
      const source = host.textures.exists(key) ? host.textures.get(key).getSourceImage() : null;

      return source instanceof HTMLImageElement ? source : undefined;
    });
    host.events.once("shutdown", () => {
      this.clearUnitViews();
      this.effects.dispose();
      disposeTree(scene);
      sun.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      this.labels.remove();
    });
  }
  buildTerrain(filmed = false) {
    this.landscape = createLandscape(this.scene, filmed);
  }
  setTarget(id: string) {
    this.target = id;
  }
  setAim(dir: Vec2 | null) {
    this.aim = dir;
  }
  setAimGuide(guide: AimGuide | null) {
    this.guide = guide;
  }
  /** Swaps the match camera for a film camera. The match view cannot come back. */
  shoot(create: typeof createFilm, lens: Lens) {
    const { landscape, renderer, scene } = this;

    const film = create({
      haze: (color, near, far) => landscape?.haze(color, near, far),
      renderer,
      scene,
    });

    this.labels.hidden = true;

    this.film = {
      lens,
      render: (...frame) => {
        film.render(...frame);
      },
    };
  }
  setLens(lens: Lens) {
    if (this.film) {
      this.film.lens = lens;
    }

    this.effects.face(lens.pitch, lens.yaw);
  }
  hideLabels() {
    this.labels.hidden = true;
  }

  clearUnitViews() {
    for (const b of this.bodies.values()) {
      b.release();
    }

    this.bodies.clear();
  }
  resetStructures() {
    this.pending = [];
    this.effects.clear();

    for (const b of this.buildings.values()) {
      this.scene.remove(b.root);
      disposeTree(b.root);
    }

    this.buildings.clear();
  }
  fxCounts() {
    return {
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      labels: this.plates.count(),
      actors: this.bodies.size,
    };
  }
  private height(x: number, y: number) {
    return this.landscape ? groundHeight(x, y) : 0;
  }
  private readonly project = (x: number, y: number, h: number) =>
    project(this.frame, x, y, this.height(x, y) + h);
  cursor(x: number, y: number, h = 0) {
    const p = unproject(this.frame, x, y, h);

    return unproject(this.frame, x, y, h + this.height(p.x, p.y));
  }
  private gain(x: number, y: number) {
    return Math.max(0, 1 - Math.hypot(x - this.frame.x, y - this.frame.y) / 1150);
  }
  private cast(fx: Extract<FxEvent, { t: "cast" }>, gain: number) {
    const id = fx.actor?.unitId;
    const actor = id === undefined ? undefined : this.bodies.get(id);

    if (actor) {
      actor.cast = this.clock;
    }

    sfx.ability(fx.effect, gain, id === this.playerHeroId);
  }
  private quell(weight: number, gain: number) {
    this.hush = Math.max(this.hush, Math.min(1, weight) * gain);
  }
  private play(fx: FxEvent, world: World) {
    this.effects.event(anchorImpact(fx, world), this.clock * 1000);
    this.plates.event(fx, this.playerHeroId, this.playerTeam);

    if (!("x" in fx)) {
      return;
    }

    const gain = this.gain(fx.x, fx.y);

    if (silent(fx)) {
      return;
    }

    switch (fx.t) {
      case "cast": {
        this.cast(fx, gain);
        break;
      }

      case "hit": {
        sfx.hit({ gain, important: fx.targetId === this.playerHeroId });

        if (fx.crit === true) {
          this.trauma += 0.3 * gain;
        }

        break;
      }

      case "explosion": {
        sfx.explosion({ gain });
        this.trauma += 0.4 * gain;
        this.quell(fx.radius / 260, gain);
        break;
      }

      case "slam": {
        sfx.slam({ gain });
        this.trauma += 0.95 * gain;
        this.quell(0.8, gain);
        break;
      }

      case "empower": {
        if (fx.unitId === this.playerHeroId) {
          sfx.level();
        }

        break;
      }

      case "structureDown": {
        sfx.structureDown();
        this.trauma += 0.65 * gain;
        this.quell(1, gain);
        break;
      }

      case "death": {
        if (fx.kind === "hero") {
          sfx.death({ gain, important: fx.unitId === this.playerHeroId });
          this.quell(0.75, gain);
        }

        break;
      }

      case "gold": {
        if (fx.heroId === this.playerHeroId) {
          sfx.gold();
        }

        break;
      }

      case "teamGold": {
        if (fx.team === this.playerTeam) {
          sfx.gold();
        }

        break;
      }

      case "fizzle": {
        sfx.shot({ gain: gain * 0.4 });
        break;
      }

      default: {
        break;
      }
    }
  }
  private stronghold(u: Unit, world: World) {
    if (u.structure) {
      let fort = this.buildings.get(u.id);

      if (!fort) {
        fort = createStronghold(u);
        this.buildings.set(u.id, fort);
        this.scene.add(fort.root);
      }

      const p = u.boss ? BASES[u.team].ancient : u;
      fort.root.position.set(p.x, this.height(p.x, p.y), p.y);
      fort.update(
        this.clock,
        u,
        this.poseOf?.(this.playerHeroId) ?? world.units.get(this.playerHeroId),
      );
    }
  }
  private unit(u: Unit, world: World, dt: number) {
    if (u.structure) {
      this.stronghold(u, world);

      if (!u.boss) {
        return;
      }
    }

    let body = this.bodies.get(u.id);

    if (!body) {
      if (!u.alive) {
        return;
      }

      body = makeBody(u, this.host);
      this.bodies.set(u.id, body);
      this.scene.add(body.root);
    }

    const { root, model } = body;
    const { x, y } = this.poseOf?.(u.id) ?? u;
    root.position.set(x, this.height(x, y), y);
    body.fall = u.alive ? 0 : Math.min(1, body.fall + dt * 1.7);
    root.visible = body.fall < 1;

    if (!root.visible) {
      return;
    }

    model.root.rotation.x = -body.fall * 1.45;
    root.scale.setScalar(1 - body.fall ** 4);
    const speed = Math.hypot(u.vx, u.vy);
    updateSwing(body, u, world, x, y, speed);
    const weight = heave(u.alive ? body.swing.blow : undefined, world.now);
    model.root.position.y = weight.lift;
    model.root.scale.set(1 / Math.sqrt(weight.stretch), weight.stretch, 1);

    if (body.lastAttack !== u.lastAttackAt) {
      body.lastAttack = u.lastAttackAt;
      body.attack = u.pendingAttack ? -1 : this.clock;

      if (u.hero) {
        sfx.shot({ gain: this.gain(x, y) * 0.6 });
      }
    }

    const action = (start: number, duration: number) =>
      this.clock - start < duration ? (this.clock - start) / duration : 0;

    model.pose(
      this.clock,
      Math.min(1, speed / 140),
      action(body.attack, 0.38),
      action(body.cast, 0.57),
      body.facing,
      body.fall,
      body.swing.cue,
      world.now,
    );
  }
  private towerRanges(ctx: CanvasRenderingContext2D, w: World) {
    const { zoom } = this.frame;
    const player = w.units.get(this.playerHeroId);

    if (player?.alive === true) {
      for (const u of w.units.values()) {
        if (
          !u.alive ||
          u.structure?.attackable !== true ||
          u.team === player.team ||
          u.structure.tier === "ancient"
        ) {
          continue;
        }

        const range = u.attackRange + u.radius;

        if (Math.hypot(player.x - u.x, player.y - u.y) > range + 280) {
          continue;
        }

        const center = this.project(u.x, u.y, 0);
        ctx.save();
        ctx.strokeStyle = "#ff6559bc";
        ctx.fillStyle = "#f7523211";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(center.x, center.y, range * zoom, range * zoom * DEPTH, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }
  private targeting(ctx: CanvasRenderingContext2D, w: World) {
    const { zoom } = this.frame;
    this.towerRanges(ctx, w);

    for (const id of [this.playerHeroId, this.target]) {
      const unit = w.units.get(id);

      if (unit?.alive !== true) {
        continue;
      }

      const local = id === this.playerHeroId;
      const p = this.poseOf?.(id) ?? unit;
      const { x, y } = this.project(p.x, p.y, 2);
      const radius = (unit.radius + 17) * zoom;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, DEPTH);
      ctx.strokeStyle = local ? "#fff3a5" : "#ff8069";
      ctx.shadowColor = local ? "#965023" : "#b91814";
      ctx.shadowBlur = 4;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;

      if (local && this.aim) {
        ctx.save();
        ctx.rotate(Math.atan2(this.aim.y, this.aim.x));
        ctx.beginPath();
        ctx.moveTo(radius + 20, 0);
        ctx.lineTo(radius + 4, -10);
        ctx.lineTo(radius + 8, 0);
        ctx.lineTo(radius + 4, 10);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      if (local && this.guide) {
        const { kind, len, dir, area } = this.guide;
        ctx.rotate(Math.atan2(dir.y, dir.x));
        ctx.fillStyle = "#fff1c435";
        ctx.beginPath();

        if (kind !== "self") {
          ctx.rect(0, -6, len * zoom, 12);
        }

        if (kind !== "line") {
          ctx.moveTo((kind === "self" ? 0 : len * zoom) + area * zoom, 0);
          ctx.arc(kind === "self" ? 0 : len * zoom, 0, area * zoom, 0, Math.PI * 2);
        }

        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }
  }
  private topple(body: ReturnType<typeof makeBody>, dt: number) {
    const { model, root } = body;
    body.fall = Math.min(1, body.fall + dt * 1.7);
    model.root.position.y = 0;
    model.root.rotation.x = -body.fall * 1.45;
    root.scale.setScalar(1 - body.fall ** 4);
    model.pose(this.clock, 0, 0, 0, body.facing, body.fall);

    return body.fall < 1;
  }
  private bury(world: World, dt: number) {
    for (const [id, body] of this.bodies) {
      const unit = world.units.get(id);

      if (unit && body.team === unit.team && body.id === actorKey(unit)) {
        continue;
      }

      if (unit || !body.falls || !this.topple(body, dt)) {
        body.release();
        this.bodies.delete(id);
      }
    }
  }
  private happen(world: World) {
    for (const zone of world.telegraphs) {
      if (!this.warnings.has(zone.id)) {
        sfx.warn({ gain: this.gain(zone.x, zone.y) });
      }
    }

    this.warnings = new Set(world.telegraphs.map((t) => t.id));

    for (const fx of world.fx) {
      const wait = keepFalls(fx, world) ? KEEP_WAIT : 0;
      this.pending.push({ at: this.clock + wait, fx });
    }

    const due = this.pending.filter((item) => item.at <= this.clock);
    this.pending = this.pending.filter((item) => item.at > this.clock);

    for (const { fx } of due) {
      this.play(fx, world);
    }

    world.fx.length = 0;
  }
  sync(world: World, dt: number) {
    this.clock += dt;
    const cam = this.host.cameras.main;
    const { width, height, zoom } = cam;

    if (!width || !height) {
      return;
    }

    const x = cam.scrollX + width / 2;
    const y = cam.scrollY + height / 2;

    if (this.frame.width !== width || this.frame.height !== height) {
      this.renderer.setSize(width, height, false);
      this.labels.width = width;
      this.labels.height = height;
    }

    this.frame = { x, y, width, height, zoom };
    const { camera } = this;
    camera.right = width / (2 * zoom);
    camera.left = -camera.right;
    camera.top = height / (2 * zoom);
    camera.bottom = -camera.top;
    camera.position.set(x, 4000 * DEPTH, y + 4000 * LIFT);
    camera.lookAt(x, 0, y);
    camera.updateProjectionMatrix();
    this.sun.target.position.set(x, 0, y);
    this.sun.position.set(x - 900, 1900, y + 640);
    this.landscape?.update(this.clock);

    this.bury(world, dt);

    for (const u of world.units.values()) {
      this.unit(u, world, dt);
    }

    this.happen(world);
    this.effects.update(world, this.clock, x, y, this.poseOf ?? undefined, this.playerTeam);
    this.trauma = reducedMotion() ? 0 : Math.max(0, Math.min(1, this.trauma) - dt * 2);
    this.hush = reducedMotion() ? 0 : Math.max(0, this.hush - dt * 3.2);
    const light = 1 - 0.46 * this.hush ** 0.7;
    this.sun.intensity = SUN * light;
    this.fill.intensity = FILL * light;
    this.landscape?.dim(light);
    this.shakeX = Math.sin(this.clock * 64) * this.trauma * 6;
    this.shakeY = Math.sin(this.clock * 73) * this.trauma * 4;

    if (this.film) {
      const { lens, render } = this.film;
      const shake = { x: this.shakeX, y: this.shakeY, z: 0 };
      render(lens, this.height(lens.x, lens.y), shake, width, height);

      return;
    }

    this.renderer.render(this.scene, camera);
    const ctx = this.labels.getContext("2d");

    if (ctx) {
      ctx.clearRect(0, 0, width, height);
      this.targeting(ctx, world);
      this.plates.draw(
        ctx,
        world,
        this.playerHeroId,
        this.playerTeam,
        this.target,
        this.project,
        zoom,
        dt,
        this.poseOf,
      );
    }
  }
}
