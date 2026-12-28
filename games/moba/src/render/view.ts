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
import { createLandscape, groundHeight } from "../three/landscape.ts";
import { createPlates } from "../three/plates.ts";
import { DEPTH, LIFT, project, unproject } from "../three/projection.ts";
import { createStronghold } from "../three/strongholds.ts";
import { sfx } from "./audio.ts";
import { reducedMotion } from "./presentation-settings.ts";

export interface AimGuide {
  kind: "line" | "area" | "self";
  dir: Vec2;
  len: number;
  area: number;
}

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
    step: u.boss?.step,
    cast: -1,
    attack: -1,
    fall: 0,
    lastAttack: u.lastAttackAt,
  };
};

interface Swing {
  cue?: AttackCue;
}

const updateSwing = (
  body: ReturnType<typeof makeBody>,
  u: Unit,
  world: World,
  x: number,
  y: number,
  speed: number,
  clock: number,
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

  if (body.step !== u.boss?.step) {
    body.step = u.boss?.step;
    body.attack = clock;
  }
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
  private target = "";
  private aim: Vec2 | null = null;
  private guide: AimGuide | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 9000);
  private readonly renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  private readonly labels = document.createElement("canvas");
  private readonly plates = createPlates();
  private readonly sun = new THREE.DirectionalLight(0xff_e3_af, 2.15);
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

    if (software) {
      renderer.setPixelRatio(0.75);
    }

    renderer.shadowMap.enabled = !software;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    scene.background = new THREE.Color(0x22_68_80);
    scene.add(new THREE.HemisphereLight(0xff_f8_f1, 0xac_b0_dc, 1.68), sun, sun.target);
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
  buildTerrain() {
    this.landscape = createLandscape(this.scene);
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
        break;
      }

      case "slam": {
        sfx.slam({ gain });
        this.trauma += 0.65 * gain;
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
        break;
      }

      case "death": {
        if (fx.kind === "hero") {
          sfx.death({ gain, important: fx.unitId === this.playerHeroId });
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
    updateSwing(body, u, world, x, y, speed, this.clock);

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
    this.landscape?.(this.clock, x, y);

    for (const [id, body] of this.bodies) {
      const unit = world.units.get(id);

      if (!unit || body.team !== unit.team || body.id !== actorKey(unit)) {
        body.release();
        this.bodies.delete(id);
      }
    }

    for (const u of world.units.values()) {
      this.unit(u, world, dt);
    }

    for (const zone of world.telegraphs) {
      if (!this.warnings.has(zone.id)) {
        sfx.warn({ gain: this.gain(zone.x, zone.y) });
      }
    }

    this.warnings = new Set(world.telegraphs.map((t) => t.id));

    for (const fx of world.fx) {
      this.play(fx, world);
    }

    world.fx.length = 0;
    this.effects.update(world, this.clock, x, y, this.poseOf ?? undefined, this.playerTeam);
    this.trauma = reducedMotion() ? 0 : Math.max(0, Math.min(1, this.trauma) - dt * 2);
    this.shakeX = Math.sin(this.clock * 64) * this.trauma * 6;
    this.shakeY = Math.sin(this.clock * 73) * this.trauma * 4;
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
