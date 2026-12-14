import * as THREE from "three";

import { BoostPlume } from "./boost-plume.ts";
import { FxRings } from "./fx-rings.ts";
import { ParticleField, PARTICLE_MASK } from "./particle-field.ts";
import type { EmitOpts } from "./particle-field.ts";
import { REINHARD_GLSL } from "./reinhard.ts";
import { GRIND_COLOR } from "./tier.ts";
import { SURFACE_FX } from "./surface-fx.ts";
import type { LooseProfile, MatterRecipe, PavedSurface } from "./surface-fx.ts";
import { WaterFx } from "./water-fx.ts";
import type { WaterSprayKind } from "./water-fx.ts";

const FRAG_SMOKE = `
  uniform vec3 uSunTint;
  uniform vec3 uAmbient;
  varying float vAlpha;
  varying vec3 vColor;
  varying float vGrain;
  varying vec2 vAxis;
  void main() {
    vec2 d = gl_PointCoord - vec2(0.5);
    // Water droplets and torn blades turn with their ballistic trajectory.
    // Discard outside each silhouette before writing depth.
    if (vGrain == ${PARTICLE_MASK.drop}.0 || vGrain == ${PARTICLE_MASK.blade}.0) {
      vec2 p = vec2(dot(d,vAxis), dot(d,vec2(-vAxis.y,vAxis.x)));
      bool water = vGrain == ${PARTICLE_MASK.drop}.0;
      p.y *= water ? 1.5 - p.x * 0.85 : 2.55;
      float metric = water ? dot(p,p) : abs(p.x)*0.42 + abs(p.y)*0.54;
      float radius = 0.18 * smoothstep(2.0, 6.0, 1.0 / gl_FragCoord.w);
      float edge = max(fwidth(metric), 0.002);
      if (metric >= radius) discard;
      float coverage = 1.0 - smoothstep(radius-edge, radius, metric);
      vec3 light = min(uAmbient + uSunTint, vec3(1.0));
      vec3 tint = water
        ? mix(vec3(0.35,0.74,0.98),vec3(1.0),smoothstep(-0.08,0.12,-d.y))
        : vColor * mix(0.68,1.3,smoothstep(-0.04,0.04,p.y));
      gl_FragColor = vec4(tint * light,coverage);
      return;
    }
    float lensFade = smoothstep(3.0, 9.0, 1.0 / gl_FragCoord.w);
    vec3 light = min(uAmbient + uSunTint, vec3(1.0));
    if (vGrain > 0.5) {
      float chip = abs(d.x) + abs(d.y)*0.7;
      if (chip > 0.35) discard;
      gl_FragColor = vec4(vColor*light,(1.0-smoothstep(0.29,0.35,chip))*lensFade);
      return;
    }
    // Two offset billows stretched in the projected wind direction.
    vec2 q = vec2(dot(d,vAxis), dot(d,vec2(-vAxis.y,vAxis.x)));
    q.y += q.x*q.x*0.6;
    vec2 a = (q-vec2(0.085,0.03))*vec2(2.8,4.1);
    vec2 b = (q+vec2(0.15,0.05))*vec2(3.4,3.1);
    float veil = 1.0-smoothstep(0.04,1.0,min(dot(a,a),dot(b,b)));
    if (veil <= 0.0) discard;
    vec3 smoke = mix(vColor,vec3(1.0),0.39-0.3*d.y);
    gl_FragColor = vec4(smoke*light, veil * vAlpha * lensFade * 0.42);
  }
`;

const FRAG_SPARKS = `
  uniform float uFxGain;
  varying float vAlpha;
  varying vec3 vColor;
  varying vec2 vAxis;
  varying float vGrain;
  ${REINHARD_GLSL}
  void main() {
    vec2 d = gl_PointCoord - vec2(0.5);
    float r = dot(d, d);
    if (vGrain == ${PARTICLE_MASK.streak}.0) {
      // Slim amber/cyan streak with a sharp leading edge and a soft tail.
      float along = dot(d,vAxis);
      float across = dot(d,vec2(-vAxis.y,vAxis.x));
      float reach = along - 0.045;
      r = 1.38*reach*reach + across*across*(22.0-24.0*along);
    }
    if (vGrain == ${PARTICLE_MASK.glint}.0) {
      vec2 p = abs(vec2(dot(d,vAxis),dot(d,vec2(-vAxis.y,vAxis.x))));
      float star = p.x + 1.3*p.y + 24.0*p.x*p.y;
      float rays = 1.0-smoothstep(0.13,0.46,star);
      float aura = 0.18*(1.0-smoothstep(0.0,0.15,r));
      vec3 hot = mix(vColor,vec3(2.1),1.0-smoothstep(0.0,0.006,r));
      gl_FragColor = vec4(reinhardClip(hot*uFxGain), (rays+aura)*vAlpha*vAlpha);
      return;
    }
    if (r > 0.25) discard;
    float edge = 1.0-smoothstep(0.28,0.47,max(abs(d.x),abs(d.y)));
    float soft = edge * (1.0 - smoothstep(0.0, 0.2, r));
    vec3 color = mix(vColor * 0.35, vColor, pow(vAlpha, 0.6));
    // Hot core confined to the inner ~35% radius — r is SQUARED distance, so
    // a wider ramp would cover most of the sprite and every spark would
    // render as a fat white splat instead of a pinprick.
    float core = pow(1.0 - smoothstep(0.0, 0.03, r), 2.0);
    float mx = max(color.r, max(color.g, color.b));
    color = mix(color, vec3(mx), core * 0.45);
    color = reinhardClip(color * uFxGain);
    gl_FragColor = vec4(color, vAlpha * vAlpha * soft * smoothstep(1.5, 5.0, 1.0 / gl_FragCoord.w));
  }
`;

export type FxTier = 0 | 1 | 2;

export const TIER_FX = [
  { core: 0.22, coreInt: 1.25, halo: 0.35, haloInt: 0.8, jet: 0, pulse: 0, rate: 34 },
  { core: 0.28, coreInt: 1.35, halo: 0.45, haloInt: 0.8, jet: 0, pulse: 0, rate: 56 },
  { core: 0.34, coreInt: 1.45, halo: 0.55, haloInt: 0.8, jet: 30, pulse: 6.5, rate: 84 },
] as const;

const NIGHT_FX_SCALE = 0.55;

export class Fx {
  private readonly smokeSun = { value: new THREE.Color(0.78, 0.72, 0.6) };
  private readonly smokeAmbient = { value: new THREE.Color(0.55, 0.6, 0.65) };
  private readonly fxGain = { value: 1 };
  private readonly tierCol = { value: new THREE.Color(GRIND_COLOR) };
  readonly smoke = new ParticleField(420, THREE.NormalBlending, true, FRAG_SMOKE, {
    uAmbient: this.smokeAmbient,
    uSunTint: this.smokeSun,
    uTierCol: { value: new THREE.Color(1, 1, 1) },
  });
  readonly sparks = new ParticleField(500, THREE.AdditiveBlending, false, FRAG_SPARKS, {
    uFxGain: this.fxGain,
    uTierCol: this.tierCol,
  });
  readonly plume = new BoostPlume(this.fxGain);
  readonly rings = new FxRings(this.fxGain);
  readonly water = new WaterFx((x, y, z, strength, velX, velZ, kind, outwardX, outwardZ) => {
    this.waterSpray(x, y, z, strength, velX, velZ, kind, outwardX, outwardZ);
  });
  private readonly tmp = new THREE.Color();
  private readonly white = new THREE.Color(1, 1, 1);
  private readonly tmpDir = { x: 0, y: 0, z: 0 };
  private readonly waterDirection = { x: 0, y: 0, z: 0 };
  private readonly waterSprayOptions: EmitOpts = {
    color: new THREE.Color(0.84, 0.94, 1),
    count: 0,
    dir: this.waterDirection,
    dirSpeed: 1,
    drag: 1.8,
    gravity: 12,
    life: 0,
    mask: "drop",
    size: 0,
    speed: 0,
    spread: 0,
    up: 0,
  };

  addTo(scene: THREE.Scene) {
    scene.add(this.smoke.points);
    scene.add(this.sparks.points);
    scene.add(this.plume.mesh);
    scene.add(this.rings.mesh);
    scene.add(this.water.mesh);
  }
  setScale(px: number) {
    this.smoke.setScale(px);
    this.sparks.setScale(px);
  }

  private fxDim = 1;

  setFxDim(dim: number) {
    this.fxDim = Math.min(1, Math.max(0, dim));
    this.fxGain.value = (NIGHT_FX_SCALE + (1 - NIGHT_FX_SCALE) * this.fxDay) * this.fxDim;
  }

  private fxDay = 1;

  setLighting(
    sun: THREE.Color,
    sunIntensity: number,
    ambient: THREE.Color,
    ambientIntensity: number,
    day: number,
  ) {
    this.smokeSun.value.copy(sun).multiplyScalar(sunIntensity * 0.26);
    this.smokeAmbient.value.copy(ambient).multiplyScalar(ambientIntensity).addScalar(0.12);
    this.fxDay = Math.min(1, Math.max(0, day));
    this.fxGain.value = (NIGHT_FX_SCALE + (1 - NIGHT_FX_SCALE) * this.fxDay) * this.fxDim;
    this.water.setDay(this.fxDay);
  }

  /** Repaint the live tier channel (drift grains, jet, promotion layers). */
  setTierChannel(css: string) {
    this.tierCol.value.set(css);
  }

  driftPuff(x: number, y: number, z: number, boosting: boolean, surface: PavedSurface = "road") {
    const profile = SURFACE_FX[surface];
    this.tmp.setRGB(profile.color.r, profile.color.g, profile.color.b);
    this.smoke.emit(x, y + 0.3, z, {
      color: this.tmp,
      count: 1,
      drag: 2.4,
      gravity: -1.2,
      life: 0.43,
      size: 0.74,
      speed: 1,
      spread: 1.2,
      up: 0.85,
    });

    if (boosting) {
      this.tmp.setHSL(0.08, 1, 0.6);
      this.sparks.emit(x, y + 0.3, z, {
        color: this.tmp,
        count: 2,
        drag: 3,
        gravity: 0,
        intensity: 1.4,
        life: 0.35,
        size: 0.4,
        speed: 5,
        spread: 1,
        up: 0.5,
      });
    }
  }

  driftShower(
    x: number,
    y: number,
    z: number,
    tier: FxTier,
    count: number,
    dx: number,
    dz: number,
    dirSpeed: number,
  ) {
    const t = TIER_FX[tier];
    this.tmpDir.x = dx;
    this.tmpDir.y = 0;
    this.tmpDir.z = dz;
    this.sparks.emit(x, y, z, {
      channel: true,
      color: this.white,
      count,
      dir: this.tmpDir,
      dirSpeed,
      drag: 1.5,
      gravity: 14,
      intensity: t.coreInt,
      life: 0.4,
      mask: "streak",
      size: t.core * 1.05,
      speed: 4.6 + 1.3 * tier,
      spread: 1.2,
      up: 2.5 + 0.5 * tier,
    });
    this.sparks.emit(x, y + 0.12, z, {
      channel: true,
      color: this.white,
      count: Math.max(1, Math.trunc(count / 2)),
      dir: this.tmpDir,
      dirSpeed: dirSpeed * 0.7,
      drag: 2.4,
      gravity: 2,
      intensity: t.haloInt * 0.6,
      life: 0.3,
      size: t.halo * 0.42,
      speed: 1.5,
      spread: 0.9,
      up: 1.2,
    });

    if (Math.random() < 0.37) {
      this.sparks.emit(x, y + 0.05, z, {
        channel: true,
        color: this.white,
        count: 1,
        dir: this.tmpDir,
        dirSpeed: dirSpeed * 0.9,
        drag: 6,
        gravity: 0,
        intensity: 1.45,
        life: 0.12,
        mask: "glint",
        size: 0.48 + 0.11 * tier,
        speed: 0.2,
        spread: 0.2,
        up: 0.2,
      });
    }
  }

  emberJet(x: number, y: number, z: number, count: number, ix: number, iz: number) {
    this.tmpDir.x = ix;
    this.tmpDir.y = 0;
    this.tmpDir.z = iz;
    this.sparks.emit(x, y, z, {
      channel: true,
      color: this.white,
      count,
      dir: this.tmpDir,
      dirSpeed: 1,
      drag: 0.55,
      gravity: 11,
      intensity: 1.5,
      life: 0.7,
      mask: "streak",
      size: 0.22,
      speed: 0.4,
      spread: 1.5,
      up: 6.2,
    });
  }

  boostJet(x: number, y: number, z: number, color: THREE.Color, dx: number, dz: number) {
    this.tmpDir.x = dx;
    this.tmpDir.y = 0;
    this.tmpDir.z = dz;
    this.sparks.emit(x, y, z, {
      color,
      count: 7,
      dir: this.tmpDir,
      dirSpeed: 1,
      drag: 2.7,
      gravity: 6,
      intensity: 2.6,
      life: 0.235,
      mask: "streak",
      size: 1.06,
      speed: 2.4,
      spread: 1.8,
      up: 1.9,
    });
  }

  promotionBurst(
    x: number,
    y: number,
    z: number,
    tier: FxTier,
    count: number,
    ix: number,
    iz: number,
  ) {
    this.tmpDir.x = ix;
    this.tmpDir.y = 0;
    this.tmpDir.z = iz;
    this.sparks.emit(x, y, z, {
      channel: "promotion",
      color: this.white,
      count,
      dir: this.tmpDir,
      dirSpeed: 1,
      drag: 1.1,
      gravity: 13,
      intensity: 2.1,
      life: 0.62,
      mask: "streak",
      size: 0.34 + 0.045 * tier,
      speed: 4.5,
      spread: 1.4,
      up: 2.7,
    });
    this.sparks.emit(x, y + 0.2, z, {
      channel: "promotion",
      color: this.white,
      count: Math.max(1, Math.trunc(count / 4)),
      dir: this.tmpDir,
      dirSpeed: 0.6,
      drag: 2.5,
      gravity: 2,
      intensity: 0.85,
      life: 0.4,
      mask: "glint",
      size: 0.57,
      speed: 3,
      spread: 1.2,
      up: 1.6,
    });
  }

  promotionFlare(x: number, y: number, z: number, tier: FxTier) {
    this.sparks.emit(x, y, z, {
      channel: "promotion",
      color: this.white,
      count: 1,
      drag: 4.5,
      gravity: -0.5,
      intensity: 1.65 + 0.23 * tier,
      life: 0.3,
      mask: "glint",
      size: 0.85 + 0.23 * tier,
      speed: 0.3,
      spread: 0.2,
      up: 0.2,
    });
  }

  promotionPool(x: number, y: number, z: number, tier: FxTier, ix: number, iz: number) {
    this.tmpDir.x = ix;
    this.tmpDir.y = 0;
    this.tmpDir.z = iz;
    this.sparks.emit(x, y + 0.15, z, {
      channel: "promotion",
      color: this.white,
      count: 1,
      dir: this.tmpDir,
      dirSpeed: 0.75,
      drag: 5,
      gravity: 0,
      intensity: 0.22 + 0.08 * tier,
      life: 0.34,
      size: 1.04 + 0.25 * tier,
      speed: 0,
      spread: 0.1,
      up: 0.05,
    });
  }

  exhaustFlame(x: number, y: number, z: number, dirX: number, dirZ: number) {
    const len = Math.hypot(dirX, dirZ);
    const inv = len > 0.0001 ? 1 / len : 0;
    this.tmpDir.x = dirX * inv;
    this.tmpDir.y = 0;
    this.tmpDir.z = dirZ * inv;
    this.tmp.setHSL(0.09, 0.6, 0.72);
    this.sparks.emit(x, y, z, {
      color: this.tmp,
      count: 1,
      dir: this.tmpDir,
      dirSpeed: 10,
      drag: 2.5,
      gravity: 0,
      intensity: 2.8,
      life: 0.14,
      size: 0.25,
      speed: 0.4,
      spread: 0.2,
      up: 0.2,
    });
    this.tmp.setHSL(0.06, 1, 0.5);
    this.sparks.emit(x, y, z, {
      color: this.tmp,
      count: 1,
      dir: this.tmpDir,
      dirSpeed: 9,
      drag: 2.5,
      gravity: 0,
      intensity: 2.4,
      life: 0.18,
      size: 0.42,
      speed: 0.6,
      spread: 0.3,
      up: 0.3,
    });
    this.tmp.setHSL(0.02, 1, 0.42);
    this.sparks.emit(x, y, z, {
      color: this.tmp,
      count: 1,
      dir: this.tmpDir,
      dirSpeed: 7.5,
      drag: 2.2,
      gravity: 0,
      intensity: 1.8,
      life: 0.22,
      size: 0.52,
      speed: 0.7,
      spread: 0.4,
      up: 0.35,
    });
  }

  boostFlash(x: number, y: number, z: number, dirX: number, dirZ: number, hue: number) {
    const len = Math.hypot(dirX, dirZ);
    const inv = len > 0.0001 ? 1 / len : 0;
    this.tmpDir.x = dirX * inv;
    this.tmpDir.y = 0.12;
    this.tmpDir.z = dirZ * inv;
    this.tmp.setHSL(hue, 0.55, 0.85);
    this.sparks.emit(x, y, z, {
      color: this.tmp,
      count: 3,
      dir: this.tmpDir,
      dirSpeed: 13,
      drag: 2.2,
      gravity: 0,
      intensity: 3,
      life: 0.16,
      size: 0.55,
      speed: 0.5,
      spread: 0.25,
      up: 0.3,
    });
    this.tmp.setHSL(hue, 1, 0.55);
    this.sparks.emit(x, y, z, {
      color: this.tmp,
      count: 4,
      dir: this.tmpDir,
      dirSpeed: 11,
      drag: 2,
      gravity: 0,
      intensity: 2.6,
      life: 0.24,
      size: 0.68,
      speed: 0.9,
      spread: 0.5,
      up: 0.4,
    });
    this.tmp.setHSL(hue, 1, 0.62);
    this.sparks.emit(x, y, z, {
      color: this.tmp,
      count: 6,
      dir: this.tmpDir,
      dirSpeed: 5,
      drag: 1.4,
      gravity: 6,
      intensity: 2.4,
      life: 0.35,
      size: 0.35,
      speed: 4.5,
      spread: 1.2,
      up: 1.4,
    });
  }

  kickup(
    x: number,
    y: number,
    z: number,
    profile: LooseProfile,
    direction: { x: number; y: number; z: number },
    power: number,
  ) {
    this.emitMatter(x, y, z, profile.dust, direction, power, false);
    this.emitMatter(x, y, z, profile.debris, direction, power, true);
  }

  private waterSpray(
    x: number,
    y: number,
    z: number,
    strength: number,
    velX: number,
    velZ: number,
    kind: WaterSprayKind,
    outwardX: number,
    outwardZ: number,
  ) {
    const options = this.waterSprayOptions;
    const entry = kind === "entry";
    const wake = kind === "wake";
    const surfaceCount = wake ? 1 : 4;
    const surfaceUp = wake ? 0.9 + strength : 1.4;
    options.count = entry ? 5 + Math.round(strength * 15) : surfaceCount;
    options.speed = entry ? 0.6 + strength * 1.5 : 0.3;
    options.spread = entry ? 0.8 : 0.4;
    options.up = entry ? 1.7 + strength * 4 : surfaceUp;
    options.size = entry ? 0.16 + strength * 0.14 : 0.13 + strength * 0.07;
    options.life = entry ? 0.35 + strength * 0.28 : 0.3;

    const sideSpeed = (entry ? 4.5 : 2.1) * strength;
    this.waterDirection.x = velX * 0.2 + outwardX * sideSpeed;
    this.waterDirection.z = velZ * 0.2 + outwardZ * sideSpeed;
    this.smoke.emit(x, y, z, options);
  }

  private emitMatter(
    x: number,
    y: number,
    z: number,
    recipe: MatterRecipe,
    direction: { x: number; y: number; z: number },
    power: number,
    grain: boolean,
  ) {
    const { color } = recipe;
    this.tmp.setRGB(color.r, color.g, color.b);
    const lift = grain ? 0.16 : 0.2 + recipe.size * 0.8;
    this.smoke.emit(x, y + lift, z, {
      color: this.tmp,
      count: recipe.count,
      dir: direction,
      dirSpeed: power * (grain ? 1 : 0.55),
      drag: recipe.drag,
      gravity: recipe.gravity,
      life: recipe.life,
      mask: grain ? (recipe.mask ?? "chip") : "round",
      size: recipe.size,
      speed: 0,
      spread: recipe.spread,
      up: recipe.up,
    });
  }

  dustRing(x: number, y: number, z: number, count: number) {
    this.tmp.setHSL(0.09, 0.14, 0.66);

    for (let i = 0; i < count; i += 1) {
      const ang = (i / count) * Math.PI * 2;
      this.tmpDir.x = Math.cos(ang);
      this.tmpDir.y = 0;
      this.tmpDir.z = Math.sin(ang);
      this.smoke.emit(x, y, z, {
        color: this.tmp,
        count: 1,
        dir: this.tmpDir,
        dirSpeed: 7,
        drag: 3,
        gravity: -0.6,
        life: 0.5,
        size: 2.2,
        speed: 0,
        spread: 0,
        up: 1,
      });
    }
  }

  scrapeSparks(x: number, y: number, z: number, nx: number, nz: number) {
    const len = Math.hypot(nx, nz);
    const inv = len > 0.0001 ? 1 / len : 0;
    this.tmpDir.x = nx * inv;
    this.tmpDir.y = 0.25;
    this.tmpDir.z = nz * inv;
    this.tmp.setHSL(0.13, 1, 0.6);
    this.sparks.emit(x, y, z, {
      color: this.tmp,
      count: 2 + (Math.random() < 0.5 ? 1 : 0),
      dir: this.tmpDir,
      dirSpeed: 4.5,
      drag: 2,
      gravity: 5,
      intensity: 2.3,
      life: 0.25,
      size: 0.8,
      speed: 2,
      spread: 0.8,
      up: 0.6,
    });
  }

  burst(x: number, y: number, z: number, hue: number, count: number, power: number) {
    for (let i = 0; i < count; i += 1) {
      this.tmp.setHSL((hue + Math.random() * 0.12) % 1, 0.9, 0.6);
      this.sparks.emit(x, y, z, {
        color: this.tmp,
        count: 1,
        drag: 1.1,
        gravity: 9,
        intensity: 2.2,
        life: 0.6 + Math.random() * 0.5,
        size: 1.3,
        speed: power * (0.5 + Math.random()),
        spread: 1,
        up: power * 0.7,
      });
    }
  }

  update(dt: number) {
    this.smoke.update(dt);
    this.sparks.update(dt);
    this.plume.update(dt);
    this.rings.update(dt);
    this.water.update(dt);
  }
}
