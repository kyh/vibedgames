import { anchorImpact } from "./fx-map.ts";
import type Phaser from "phaser";
import * as THREE from "three";
import type { Team } from "../data/config.ts";
import { BASES } from "../data/map.ts";
import type { Vec2 } from "../sim/math.ts";
import type { FxEvent, Unit, World } from "../sim/types.ts";
import { createEffects } from "../three/effects.ts";
import { createLandscape, groundHeight } from "../three/landscape.ts";
import { createPlates } from "../three/plates.ts";
import { DEPTH, LIFT, project, unproject } from "../three/projection.ts";
import { createStronghold, KEEP_WAIT } from "../three/strongholds.ts";
import { sfx } from "./audio.ts";
import { BODY_FEEL } from "./body-feel.ts";
import { reducedMotion } from "./presentation-settings.ts";
import { createUnitBody, disposeTree } from "./unit-body.ts";

export interface AimGuide {
  kind: "line" | "area" | "self";
  dir: Vec2;
  len: number;
  area: number;
}

const SUN = 2.15;
const FILL = 1.68;
const GHOST_SECONDS = 0.26;
const GHOST_CLEAR = 34;
const KICK_MOST = 6;
const KICK_SPREAD = 0.45;

type Body = ReturnType<typeof createUnitBody>;

const keepFalls = (fx: FxEvent, world: World) =>
  (fx.t === "structureDown" && fx.tier === "ancient") ||
  (fx.t === "death" && fx.kind === "structure" && Boolean(world.units.get(fx.unitId)?.boss));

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
  private ghosts: { born: number; owner: string; sprite: THREE.Sprite }[] = [];
  private readonly ghostAt = new Map<string, number>();
  private readonly struck = new Map<string, number>();
  private readonly lastBlow = new Map<string, string>();
  private readonly kick = { x: 0, y: 0 };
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
  private readonly sun = new THREE.DirectionalLight(0xff_e3_af, SUN);
  private readonly fill = new THREE.HemisphereLight(0xff_f8_f1, 0xac_b0_dc, FILL);
  private hush = 0;
  private readonly bodies = new Map<string, Body>();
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
    this.struck.clear();
    this.lastBlow.clear();
    this.ghostAt.clear();
    this.clock += GHOST_SECONDS;
    this.fadeGhosts();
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

    if (fx.actor) {
      this.bodies.get(fx.actor.unitId)?.cast(fx.effect, fx.actor.at);
    }

    sfx.ability(fx.effect, gain, id === this.playerHeroId);
  }
  private quell(weight: number, gain: number) {
    this.hush = Math.max(this.hush, Math.min(1, weight) * gain);
  }
  private jolt(x: number, y: number, amount: number) {
    if (!reducedMotion()) {
      const kx = this.kick.x + x * amount;
      const ky = this.kick.y + y * amount * DEPTH;
      const trim = Math.min(1, KICK_MOST / Math.max(1, Math.hypot(kx, ky)));
      this.kick.x = kx * trim;
      this.kick.y = ky * trim;
    }
  }
  private hit(fx: Extract<FxEvent, { t: "hit" }>, world: World, gain: number) {
    const me = this.playerHeroId;
    const victim = world.units.get(fx.targetId);
    const mine = fx.by === me && me !== "";
    const hurt = fx.targetId === me;
    const share = fx.amount / Math.max(1, victim?.maxHp ?? 1);
    const melee = mine && fx.isAttack === true && world.units.get(me)?.projectileSpeed === 0;
    this.recoil(fx, share, mine, melee);

    if (victim?.structure) {
      this.struck.set(victim.id, this.clock);
    }

    if (melee) {
      this.jolt(fx.nx, fx.ny, 2.4);
    }

    sfx.hit(fx.attackerHero, gain * (mine || hurt ? 1 : 0.4), mine);

    if (hurt && share > 0.015) {
      this.jolt(fx.nx, fx.ny, 1.5 + 9 * Math.min(1, share * 5));
      sfx.hurt(Math.min(1, 0.45 + share * 5));
    }

    if (fx.crit === true) {
      this.trauma += 0.3 * gain;
    }
  }
  private recoil(fx: Extract<FxEvent, { t: "hit" }>, share: number, mine: boolean, melee: boolean) {
    const power = Math.max(fx.isAttack === true ? 0.6 : 0.2, Math.min(1, share * 9));
    const stop = mine && power > 0.5 && !reducedMotion() ? BODY_FEEL.hitHoldMs : 0;
    this.bodies.get(fx.targetId)?.hit({ x: fx.nx, y: fx.ny }, power, stop);

    if (melee) {
      this.bodies.get(this.playerHeroId)?.stop(stop);
    }
  }
  private death(fx: Extract<FxEvent, { t: "death" }>, gain: number) {
    const mine = this.lastBlow.get(fx.unitId) === this.playerHeroId && this.playerHeroId !== "";
    this.lastBlow.delete(fx.unitId);
    this.bodies.get(fx.unitId)?.fell();

    if (fx.kind === "hero") {
      sfx.death({ gain, important: fx.unitId === this.playerHeroId || mine });
      this.quell(0.75, gain);
    }

    if (fx.kind === "creep") {
      sfx.fell(gain * (mine ? 1 : 0.35), mine);
    }

    if (mine && !reducedMotion()) {
      this.bodies.get(this.playerHeroId)?.stop(BODY_FEEL.killHoldMs);
      this.trauma += fx.kind === "hero" ? 0.5 : 0.12;
    }
  }
  private credit(fx: FxEvent) {
    if (fx.t !== "hit") {
      return false;
    }

    if (fx.by !== undefined) {
      this.lastBlow.set(fx.targetId, fx.by);
    }

    const me = this.playerHeroId;

    return me !== "" && fx.by !== me && fx.targetId !== me;
  }
  private play(fx: FxEvent, world: World) {
    this.effects.event(anchorImpact(fx, world), this.clock * 1000, this.credit(fx));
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
        this.hit(fx, world, gain);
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
        this.death(fx, gain);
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
        sfx.fizzle(gain * 0.6);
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
      const age = this.clock - (this.struck.get(u.id) ?? -1);
      const rattle = age < 0.22 && !reducedMotion() ? 4 * (1 - age / 0.22) : 0;
      fort.root.position.set(p.x + rattle * Math.sin(age * 95), this.height(p.x, p.y), p.y);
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

      body = createUnitBody(u, this.host, u.id === this.playerHeroId);
      this.bodies.set(u.id, body);
      this.scene.add(body.root);
    }

    const at = this.poseOf?.(u.id) ?? u;
    body.root.position.set(at.x, this.height(at.x, at.y), at.y);

    if (!u.alive) {
      body.topple(dt);

      return;
    }

    this.follow(u, at, body.update(u, world, at, dt));
  }
  private follow(u: Unit, at: Vec2, sprung: ReturnType<Body["update"]>) {
    const local = u.id === this.playerHeroId;
    const gain = this.gain(at.x, at.y);

    if (!u.hero || gain === 0) {
      return;
    }

    if (sprung.struck) {
      sfx.swing(u.hero.defId, gain * (local ? 0.9 : 0.35), local);
    }

    if (sprung.started) {
      sfx.dash(gain * (local ? 1 : 0.45), local);
      this.ghostAt.set(u.id, 0);
    }

    if (sprung.started || sprung.landed || sprung.step) {
      const far = Math.max(1, Math.hypot(u.vx, u.vy));
      this.effects.dust(at, { x: -u.vx / far, y: -u.vy / far }, sprung.step ? 0.85 : 1.35);
    }

    if (sprung.step && local) {
      sfx.step();
    }

    if (sprung.dashing && !reducedMotion() && this.clock >= (this.ghostAt.get(u.id) ?? 0)) {
      this.ghostAt.set(u.id, this.clock + 0.035);
      const ghost = this.bodies.get(u.id)?.echo(u.team === "radiant" ? 0x2f_7f_c8 : 0xc8_3f_3f);

      if (ghost) {
        this.scene.add(ghost);
        ghost.position.y -= 14;
        ghost.position.z -= 17;
        this.ghosts.push({ born: this.clock, owner: u.id, sprite: ghost });
      }
    }
  }
  private fadeGhosts() {
    this.ghosts = this.ghosts.filter(({ born, owner, sprite }) => {
      const body = this.bodies.get(owner)?.root.position;
      const left = 1 - (this.clock - born) / GHOST_SECONDS;
      sprite.material.opacity = 0.62 * Math.max(0, left);

      sprite.visible =
        !body ||
        Math.hypot(sprite.position.x - body.x, sprite.position.z + 17 - body.z) > GHOST_CLEAR;

      if (left > 0) {
        return true;
      }

      sprite.removeFromParent();
      sprite.material.map?.dispose();
      sprite.material.dispose();

      return false;
    });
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
  private bury(world: World, dt: number) {
    for (const [id, body] of this.bodies) {
      const unit = world.units.get(id);

      if (unit && body.fits(unit)) {
        continue;
      }

      if (unit || !body.topples || !body.topple(dt)) {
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

    this.happen(world);
    this.bury(world, dt);

    for (const u of world.units.values()) {
      this.unit(u, world, dt);
    }

    this.fadeGhosts();
    this.effects.update(world, this.clock, x, y, this.poseOf ?? undefined, this.playerTeam);
    this.trauma = reducedMotion() ? 0 : Math.max(0, Math.min(1, this.trauma) - dt * 2);
    this.hush = reducedMotion() ? 0 : Math.max(0, this.hush - dt * 3.2);
    const light = 1 - 0.46 * this.hush ** 0.7;
    this.sun.intensity = SUN * light;
    this.fill.intensity = FILL * light;
    this.landscape?.dim(light);
    this.shakeX = Math.sin(this.clock * 64) * this.trauma * 6 + this.kick.x * KICK_SPREAD;
    this.shakeY = Math.sin(this.clock * 73) * this.trauma * 4 + this.kick.y * KICK_SPREAD;
    this.kick.x *= 1 - KICK_SPREAD;
    this.kick.y *= 1 - KICK_SPREAD;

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
