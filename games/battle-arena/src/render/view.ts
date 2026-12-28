import { softLightMaterial } from "./soft-light.ts";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { FXAAShader } from "three/addons/shaders/FXAAShader.js";
import { ARENA, BOSS_HEIGHT, BOSS_PLATFORM_RADIUS, HEX_R } from "../data/map.ts";
import { terrainHeight } from "../data/terrain.ts";
import { HILL_H } from "../data/tiles.ts";
import { SUN_FROM } from "./sun.ts";

const INTRO_S = 2.4;

const CAM = {
  baseElev: 0.76,
  distance: 13.5,
  fov: 45,
  lookAhead: 3.8,
  lookHeight: 1,
  posLerp: 10,
};

const BASE_VIGNETTE = 0.46;

const GradeShader = {
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uContrast,uSaturation,uVignette,uVigStart,uFlash,uLens; uniform vec3 uLift,uGain; uniform vec2 uTexel;
    varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float soft = uLens * smoothstep(0.2, 0.52, abs(vUv.y - 0.47));
      if (soft > 0.05) {
        float w = 1.0;
        for (int i = 0; i < 12; i++) {
          float a = float(i) * 2.39996;
          vec2 o = vec2(cos(a), sin(a)) * sqrt((float(i) + 1.0) / 12.0) * soft * uTexel;
          c += texture2D(tDiffuse, vUv + o).rgb;
          w += 1.0;
        }
        c /= w;
      }
      c = c*uGain + uLift*(1.0-c);
      c = (c-0.5)*uContrast + 0.5;
      float l = dot(c, vec3(0.2126,0.7152,0.0722));
      c = mix(vec3(l), c, uSaturation);
      float r = length(vUv-0.5)*1.4142;
      float far = smoothstep(uVigStart, 1.0, r);
      c = mix(c, vec3(l) * vec3(0.82, 0.94, 1.12), far * 0.18);
      c *= 1.0 - uVignette * far * vec3(1.0, 0.94, 0.8);
      c += (vec3(1.0)-c) * uFlash;
      gl_FragColor = vec4(clamp(c,0.0,1.0),1.0);
    }`,
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 1.1 },
    uFlash: { value: 0 },
    uGain: { value: new THREE.Vector3(1.04, 1, 0.95) },
    uLens: { value: 0 },
    uLift: { value: new THREE.Vector3(0.002, 0.004, 0.026) },
    uSaturation: { value: 1.08 },
    uTexel: { value: new THREE.Vector2(1 / 1920, 1 / 1080) },
    uVigStart: { value: 0.3 },
    uVignette: { value: BASE_VIGNETTE },
  },
  vertexShader:
    "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
};

/** `CAM.fov` is the VERTICAL angle, so holding it fixed on a portrait phone
 *  collapses the horizontal view to a corridor (25° at 393×852 against 82° at
 *  16:9). Below square, hold the HORIZONTAL fov at its square-aspect value
 *  instead — solve vFov from hFov(1) = base — capped so extreme ratios don't
 *  fisheye. Same solve as games/tetris' camera rig. */
export const fovForAspect = (base: number, aspect: number) => {
  if (aspect >= 1) {
    return base;
  }

  return Math.min(110, (Math.atan(Math.tan((base * Math.PI) / 360) / aspect) * 360) / Math.PI);
};

const SUN_REACH = 30;
const SHADOW_MAP = 2048;
const HAZE = 0x9a_dc_d6;

const SALUTE_BACK = 8.2;
const SALUTE_FAR = 15;
const ROW_LEFT = -4.8;
const ROW_RIGHT = 6.6;
const ROW_LONG = ROW_RIGHT - ROW_LEFT;
const ROW_MIDDLE = (ROW_LEFT + ROW_RIGHT) / 2;
const GUTTER = 12;

interface Salute {
  star: { x: number; y: number };
  me: { x: number } | null;
  /** The final standings on the screen, once they are up. */
  card: { left: number; top: number; width: number } | null;
  dt: number;
}

export class View {
  private readonly reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)") ?? null;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly sun: THREE.DirectionalLight;
  private readonly liveShadows: boolean;
  private readonly look = new THREE.Vector3();
  private readonly camPos = new THREE.Vector3();
  private camYaw = 0;
  private camPitch = 0;
  private readonly focus = new THREE.Vector3();
  private camGroundY = 0;
  private saluteT = 0;
  private camPlaced = false;
  private readonly scratchA = new THREE.Vector3();
  private readonly scratchB = new THREE.Vector3();
  private readonly scratchFwd = new THREE.Vector3();
  private shake = 0;
  private shakeT = 0;
  private readonly shakeOff = new THREE.Vector3();
  private readonly kickVec = new THREE.Vector3();
  private fovPunch = 0;
  private flashAmt = 0;
  private vigPunch = 0;
  private introT = -1;
  private readonly introPos = new THREE.Vector3(0, 22, 14);
  private readonly introLook = new THREE.Vector3(0, 2, 0);
  private readonly introScratch = new THREE.Vector3();
  readonly throneAura: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private throneColumn: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial> | null = null;
  private composer: EffectComposer | null = null;
  private grade: ShaderPass | null = null;
  private fxaa: ShaderPass | null = null;
  private quality: "high" | "low" = "high";
  private prNow = Math.min(window.devicePixelRatio, 2);
  private dtAvg = 1 / 60;
  private prStep = 0;

  constructor(container: HTMLElement) {
    const coarse = "matchMedia" in window && window.matchMedia("(pointer:coarse)").matches;
    const dense = coarse && window.devicePixelRatio >= 2;
    this.renderer = new THREE.WebGLRenderer({
      antialias: !dense,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, coarse ? 1.5 : 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.debug.checkShaderErrors =
      import.meta.env.DEV && !new URLSearchParams(location.search).has("fastshaders");
    this.renderer.shadowMap.enabled = true;
    this.liveShadows = !coarse;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = this.liveShadows;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    container.append(this.renderer.domElement);

    this.scene.background = new THREE.Color(HAZE);
    this.scene.fog = new THREE.Fog(HAZE, 30, 135);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.18;
    pmrem.dispose();

    const aspect = window.innerWidth / window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(fovForAspect(CAM.fov, aspect), aspect, 0.5, 400);
    this.camPos.set(
      0,
      Math.sin(CAM.baseElev) * CAM.distance,
      Math.cos(CAM.baseElev) * CAM.distance,
    );
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(0, 1, 0);

    this.scene.add(new THREE.HemisphereLight(0x9c_c4_ff, 0x5c_6c_44, 0.6));
    this.sun = new THREE.DirectionalLight(0xff_e0_a8, 4.4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 150;
    this.sun.shadow.radius = 5;
    const sc = this.sun.shadow.camera;
    const reach = this.liveShadows ? SUN_REACH : HEX_R + 2;
    sc.left = -reach;
    sc.right = reach;
    sc.top = reach;
    sc.bottom = -reach;
    sc.updateProjectionMatrix();
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.06;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    this.aimSun(0, 0);

    const rim = new THREE.DirectionalLight(0x9c_d8_ff, 0.7);
    rim.position.set(14, 12, -16);
    this.scene.add(rim);

    this.throneAura = this.buildArena();
    this.buildComposer();
  }

  private aimSun(x: number, z: number) {
    const texel = (SUN_REACH * 2) / SHADOW_MAP;
    const snap = (v: number) => (this.liveShadows ? Math.round(v / (texel * 8)) * texel * 8 : 0);
    const at = this.sun.target.position.set(snap(x), 0, snap(z));
    this.sun.position.copy(SUN_FROM).multiplyScalar(2.6).add(at);
    this.sun.target.updateMatrixWorld();
  }

  private buildArena() {
    const arenaGroup = new THREE.Group();

    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(300, 32, 16),
      new THREE.ShaderMaterial({
        depthWrite: false,
        fog: false,
        fragmentShader:
          "varying vec3 vP; uniform vec3 uTop; uniform vec3 uBot;" +
          " void main(){ vec3 n = normalize(vP); float h = smoothstep(-0.1,0.5, n.y);" +
          " vec3 c = mix(uBot,uTop,h);" +
          " gl_FragColor = vec4(c,1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}",
        side: THREE.BackSide,
        uniforms: {
          uBot: { value: new THREE.Color(HAZE) },
          uTop: { value: new THREE.Color(0x4a_a8_e8) },
        },
        vertexShader:
          "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      }),
    );

    sky.renderOrder = -1;
    arenaGroup.add(sky);

    const aura = new THREE.Mesh(
      new THREE.RingGeometry(ARENA.throne.radius - 0.5, ARENA.throne.radius, 64),
      new THREE.MeshBasicMaterial({
        color: 0xff_cc_44,
        depthWrite: false,
        opacity: 0.5,
        side: THREE.DoubleSide,
        transparent: true,
      }),
    );

    aura.rotation.x = -Math.PI / 2;
    aura.position.y = HILL_H + 0.14;
    arenaGroup.add(aura);

    this.throneColumn = new THREE.Mesh(
      new THREE.CylinderGeometry(1.2, 2, 11, 24, 1, true),
      softLightMaterial(0xff_cc_55, 0.03),
    );
    this.throneColumn.position.set(ARENA.throne.x, HILL_H + 5.5, ARENA.throne.y);
    arenaGroup.add(this.throneColumn);

    this.scene.add(arenaGroup);

    return aura;
  }

  /** Chase the local hero from behind their facing (action-RPG). faceX/faceZ is
   *  the unit facing on the (x,z) ground plane; pitch tilts the view up/down. */
  follow(
    x: number,
    y: number,
    faceX: number,
    faceZ: number,
    pitch: number,
    dt: number,
    groundY = 0,
  ) {
    const reduced = this.reducedMotion?.matches ?? false;

    if (reduced) {
      this.resetImpulses();
    }

    if (faceX !== 0 || faceZ !== 0) {
      this.camYaw = Math.atan2(faceX, faceZ);
    }

    this.camPitch = pitch;
    const fx = Math.sin(this.camYaw);
    const fz = Math.cos(this.camYaw);

    this.camGroundY += (groundY - this.camGroundY) * Math.min(1, 6 * dt);

    this.scratchA.set(x, 0, y);

    if (this.camPlaced) {
      this.focus.lerp(this.scratchA, Math.min(1, CAM.posLerp * dt));
    } else {
      this.focus.copy(this.scratchA);
      this.camPlaced = true;
    }

    const elev = Math.max(0.2, CAM.baseElev - this.camPitch * 0.55);
    const dist = CAM.distance;
    const horiz = Math.cos(elev) * dist;
    const vert = Math.max(1.4, Math.sin(elev) * dist) + this.camGroundY;
    this.camPos.set(this.focus.x - fx * horiz, vert, this.focus.z - fz * horiz);

    this.camPos.y = Math.max(this.camPos.y, terrainHeight(this.camPos.x, this.camPos.z) + 1.4);
    const camR = Math.hypot(this.camPos.x, this.camPos.z);
    const daisR = BOSS_PLATFORM_RADIUS + 1.2;

    if (camR < daisR) {
      this.camPos.y = Math.max(this.camPos.y, HILL_H + BOSS_HEIGHT + 2.8);
    }

    this.look.set(
      this.focus.x + fx * CAM.lookAhead,
      CAM.lookHeight + this.camPitch * 5 + this.camGroundY,
      this.focus.z + fz * CAM.lookAhead,
    );

    this.aimSun(this.look.x, this.look.z);
    const s = this.stepImpulses(dt);
    this.camera.position.copy(this.camPos).add(this.shakeOff).add(this.kickVec);
    this.aimCamera(reduced, dt);
    this.camera.rotateZ(
      (Math.sin(this.shakeT * 1.3) * 0.55 + Math.sin(this.shakeT * 2.7) * 0.45) * s * 0.05,
    );
  }

  private stepImpulses(dt: number) {
    this.shake = Math.max(0, this.shake - dt * 1.6);
    this.shakeT += dt * 31;

    this.flashAmt *= Math.max(0, 1 - 9 * dt);
    this.vigPunch *= Math.max(0, 1 - 5 * dt);
    const vig = this.grade?.uniforms.uVignette;

    if (vig) {
      vig.value = BASE_VIGNETTE + this.shake * 0.25 + this.vigPunch;
    }

    const fl = this.grade?.uniforms.uFlash;

    if (fl) {
      fl.value = this.flashAmt;
    }

    const s = this.shake * this.shake;
    this.shakeOff.set(
      (Math.random() - 0.5) * s * 1.4,
      (Math.random() - 0.5) * s * 0.8,
      (Math.random() - 0.5) * s * 1.4,
    );

    this.kickVec.multiplyScalar(Math.max(0, 1 - dt * 11));

    this.fovPunch *= Math.max(0, 1 - 7 * dt);

    if (this.fovPunch < 0.01) {
      this.fovPunch = 0;
    }

    const fovNow = fovForAspect(CAM.fov, this.camera.aspect) - this.fovPunch;

    if (Math.abs(fovNow - this.camera.fov) > 0.01) {
      this.camera.fov = fovNow;
      this.camera.updateProjectionMatrix();
    }

    return s;
  }

  private aimCamera(reduced: boolean, dt: number) {
    if (this.introT < 0) {
      this.camera.lookAt(this.look);

      return;
    }

    this.introT += dt;
    const t = Math.min(1, this.introT / INTRO_S);
    const k = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

    if (this.introT >= INTRO_S) {
      this.introT = -1;
    }

    if (reduced) {
      this.camera.lookAt(this.look);
    } else {
      this.camera.position.lerpVectors(this.introPos, this.camera.position, k);
      this.introScratch.lerpVectors(this.introLook, this.look, k);
      this.camera.lookAt(this.introScratch);
    }
  }

  /** The victory shot: the line-up from the front, low, drifting a little. It
   *  stands as far back as the room beside the standings asks for; when the whole
   *  row can't fit there, it holds the winner and the player. */
  salute({ star, me, card, dt }: Salute) {
    const ground = terrainHeight(star.x, star.y);
    this.saluteT += dt;
    const wide = window.innerWidth;
    const high = window.innerHeight;
    const half = Math.tan(THREE.MathUtils.degToRad(CAM.fov / 2));
    const across = Math.min(wide, high) / 2 / half;
    const beside = card !== null && card.left > wide * 0.25;
    const free = beside ? card.left - GUTTER : wide;
    const wanted = (across * ROW_LONG) / free;
    const back = Math.min(SALUTE_FAR, Math.max(SALUTE_BACK, wanted));
    const wider = Math.max(1, wanted / SALUTE_FAR);
    const lens = across / wider;
    const shown = (free / lens) * back;
    const mine = me?.x ?? star.x;
    const middle = shown < ROW_LONG ? (star.x + mine) / 2 : ROW_MIDDLE;
    const slack = Math.max(0, (shown - ROW_LONG) / 2);

    const centre = Math.min(
      ROW_RIGHT - shown / 2 + slack,
      Math.max(ROW_LEFT + shown / 2 - slack, middle),
    );

    const ease = 1 - Math.max(0, 1 - this.saluteT / 1.4) ** 3;
    const drift = this.reducedMotion?.matches ? 0 : Math.sin(this.saluteT * 0.22) * 0.35;
    const x = centre + ((wide / 2 - free / 2) / lens) * back;
    const z = star.y + back + (1 - ease) * 4;
    const eye = Math.max(ground, terrainHeight(x, z)) + 2.5 + Math.max(0, back - 9) * 0.4;
    const seat = card !== null && !beside ? Math.max(0, high / 2 - card.top * 0.74) : 0;
    this.cinematic(
      this.scratchA.set(x + drift, eye, z),
      this.look.set(x, ground + 1.3 - (seat / lens) * back, star.y),
      dt,
      THREE.MathUtils.radToDeg(Math.atan(half * wider)) * 2,
    );
    this.aimSun(star.x, star.y);
  }

  endSalute() {
    this.saluteT = 0;
    this.camPlaced = false;
  }

  /** TRAILER-ONLY free camera: drive the camera to an explicit pose while
   *  keeping every juice channel alive — trauma shake, directional kick, FOV
   *  punch, screen flash/vignette — the same per-frame decay block follow()
   *  runs. Gameplay never calls this; follow() remains the one gameplay path. */
  cinematic(pos: THREE.Vector3, look: THREE.Vector3, dt: number, fovBase = CAM.fov) {
    if (this.reducedMotion?.matches) {
      this.resetImpulses();
    }

    this.shake = Math.max(0, this.shake - dt * 1.6);
    this.shakeT += dt * 31;

    this.flashAmt *= Math.max(0, 1 - 9 * dt);
    this.vigPunch *= Math.max(0, 1 - 5 * dt);
    const vig = this.grade?.uniforms.uVignette;

    if (vig) {
      vig.value = BASE_VIGNETTE + this.shake * 0.25 + this.vigPunch;
    }

    const fl = this.grade?.uniforms.uFlash;

    if (fl) {
      fl.value = this.flashAmt;
    }

    const s = this.shake * this.shake;
    this.shakeOff.set(
      (Math.random() - 0.5) * s * 1.4,
      (Math.random() - 0.5) * s * 0.8,
      (Math.random() - 0.5) * s * 1.4,
    );
    this.kickVec.multiplyScalar(Math.max(0, 1 - dt * 11));
    this.fovPunch *= Math.max(0, 1 - 7 * dt);

    if (this.fovPunch < 0.01) {
      this.fovPunch = 0;
    }

    const fovNow = fovForAspect(fovBase, this.camera.aspect) - this.fovPunch;

    if (Math.abs(fovNow - this.camera.fov) > 0.01) {
      this.camera.fov = fovNow;
      this.camera.updateProjectionMatrix();
    }

    this.aimSun(look.x, look.z);
    this.camera.position.copy(pos).add(this.shakeOff).add(this.kickVec);
    this.camera.lookAt(look);
    this.camera.rotateZ(
      (Math.sin(this.shakeT * 1.3) * 0.55 + Math.sin(this.shakeT * 2.7) * 0.45) * s * 0.05,
    );
  }

  /** Begin the 2.4s establishing fly-in (solo intro). Camera blends from a high
   *  arena-wide pose down into the chase framing; input/HUD gating is the
   *  scene's job — read `introBlend` (0→1, 1 = handed off). */
  startIntro() {
    this.introT = 0;
  }

  /** Fly-in progress 0→1. 1 when no intro is running. */
  get introBlend() {
    return this.introT < 0 ? 1 : Math.min(1, this.introT / INTRO_S);
  }

  /** Punch the FOV in by `deg` degrees (kill 4.0 / heavy hit 1.8 / your R 2.2).
   *  Decays ×(1−7dt) — a distinct "impact zoom" channel on top of the shake. */
  punchFov(deg: number) {
    if (this.reducedMotion?.matches) {
      return;
    }

    this.fovPunch = Math.max(this.fovPunch, deg);
  }

  /** Full-screen beat: whiten `flash` (0..~0.25) and/or squeeze the vignette
   *  by `vignette` — the big-ult "the screen itself reacts" channel. */
  screenPulse(flash: number, vignette = 0) {
    if (this.reducedMotion?.matches) {
      return;
    }

    this.flashAmt = Math.max(this.flashAmt, flash);
    this.vigPunch = Math.max(this.vigPunch, vignette);
  }

  /** Re-render the baked shadow map once — call after scenery changes. */
  refreshShadows() {
    this.renderer.shadowMap.needsUpdate = true;
  }

  addTrauma(amount: number) {
    if (this.reducedMotion?.matches) {
      return;
    }

    this.shake = Math.min(1, this.shake + amount);
  }

  /** Directional camera punch toward an impact (dx,dy = sim-plane hit dir). Snaps
   *  the camera a hair toward the hit, then springs back — weight on YOUR blows. */
  kick(dx: number, dy: number, amount: number) {
    if (this.reducedMotion?.matches) {
      return;
    }

    const n = Math.hypot(dx, dy) || 1;
    this.kickVec.set((dx / n) * amount, 0, (dy / n) * amount);
  }

  /** Rematch/preference boundary: clear decorative impulses without moving the
   * chase camera, changing aim or restarting the intro's control deadline. */
  resetImpulses() {
    this.vigPunch = 0;
    this.flashAmt = 0;
    this.fovPunch = 0;
    this.shakeT = 0;
    this.shake = 0;
    this.shakeOff.set(0, 0, 0);
    this.kickVec.set(0, 0, 0);

    const flash = this.grade?.uniforms.uFlash;
    const vignette = this.grade?.uniforms.uVignette;

    if (flash) {
      flash.value = 0;
    }

    if (vignette) {
      vignette.value = BASE_VIGNETTE;
    }
  }

  /** Pulse the throne aura + glow column. */
  tickAura(t: number) {
    const m = this.throneAura.material;
    m.opacity = this.reducedMotion?.matches ? 0.35 : 0.35 + Math.sin(t * 2) * 0.15;

    if (this.throneColumn) {
      this.throneColumn.material.opacity = this.reducedMotion?.matches
        ? 0.033
        : 0.022 + Math.abs(Math.sin(t * 1.5)) * 0.022;
    }
  }

  private buildComposer() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const coarse = "matchMedia" in window && window.matchMedia("(pointer:coarse)").matches;
    this.quality = !coarse && this.prNow >= 1.5 ? "high" : "low";

    this.composer = new EffectComposer(
      this.renderer,
      new THREE.WebGLRenderTarget(w, h, { stencilBuffer: true, type: THREE.HalfFloatType }),
    );
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    if (!coarse) {
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.22, 0.4, 1.5));
    }

    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);

    if (this.quality === "high") {
      this.setLens(3.2);
      this.composer.addPass(new SMAAPass());
    } else {
      this.fxaa = new ShaderPass(FXAAShader);
      this.setFxaaResolution(1 / (w * this.prNow), 1 / (h * this.prNow));
      this.composer.addPass(this.fxaa);
    }

    this.composer.setPixelRatio(this.prNow);
  }

  /** Tilt-shift softness toward the frame's top and bottom, in screen pixels:
   *  what makes the arena read as a model on a table. 0 turns it off. */
  setLens(px: number) {
    const lens = this.grade?.uniforms.uLens;
    const texel: unknown = this.grade?.uniforms.uTexel?.value;

    if (lens && texel instanceof THREE.Vector2) {
      lens.value = px;
      texel.set(1 / window.innerWidth, 1 / window.innerHeight);
    }
  }

  private applyPixelRatio(pr: number) {
    this.prNow = pr;
    this.renderer.setPixelRatio(pr);
    this.composer?.setPixelRatio(pr);

    this.setFxaaResolution(1 / (window.innerWidth * pr), 1 / (window.innerHeight * pr));
  }

  private setFxaaResolution(x: number, y: number) {
    const resolution: unknown = this.fxaa?.material.uniforms.resolution?.value;

    if (resolution instanceof THREE.Vector2) {
      resolution.set(x, y);
    }
  }

  /** Roll a frame-time average; step the pixel ratio down if we can't hold ~55fps.
   *  Uses REAL frameDt (never the hit-stop-scaled dt). */
  samplePerf(frameDt: number) {
    this.dtAvg = this.dtAvg * 0.95 + Math.min(frameDt, 0.1) * 0.05;

    if (1 / this.dtAvg < 50 && this.prStep < 2) {
      this.prStep += 1;
      this.applyPixelRatio(Math.min(this.prStep === 1 ? 1.5 : 1.25, this.prNow));
    }
  }

  resize() {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.fov = fovForAspect(CAM.fov, this.camera.aspect);
    this.camera.updateProjectionMatrix();
    this.composer?.setSize(window.innerWidth, window.innerHeight);

    this.setFxaaResolution(
      1 / (window.innerWidth * this.prNow),
      1 / (window.innerHeight * this.prNow),
    );
  }

  /** Sim-plane (x, y) at height `h` → screen px. `h` defaults to chest height;
   *  floating damage numbers pass their own, since they arc through the air. */
  worldToScreen(x: number, y: number, h = 1.4) {
    const p = this.scratchA.set(x, h, y);
    this.camera.getWorldDirection(this.scratchFwd);
    const toP = this.scratchB.copy(p).sub(this.camera.position);

    if (toP.dot(this.scratchFwd) <= 0.1) {
      return { visible: false, x: 0, y: 0 };
    }

    p.project(this.camera);

    return {
      visible: p.z < 1,
      x: (p.x * 0.5 + 0.5) * window.innerWidth,
      y: (-p.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  render() {
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
