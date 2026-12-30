import type Phaser from "phaser";
import { heroSheetTex } from "../render/sprites.ts";
import { heroPortrait } from "../render/hud-presentation.ts";
import * as T from "three";

import { createActor } from "../three/actors.ts";
import { createPixelStage } from "../three/pixels.ts";

import { abilityCastFx, effectColor, SPELL_SHEETS } from "../render/fx-map.ts";
import { reducedMotion } from "../render/presentation-settings.ts";

const FIGURE_ART = 1.05;

const REST_YAW = 0.55;

type Champion = ReturnType<typeof createActor>;

export const createStage = (host: HTMLElement, game: Phaser.Scene) => {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(128, 128, false);
  const canvas = renderer.domElement;
  host.append(canvas);
  const scene = new T.Scene();
  const figures = new T.Scene();
  const stage = createPixelStage(renderer);
  const camera = new T.OrthographicCamera(-32, 32, 32, -32, 1, 900);
  const sun = new T.DirectionalLight(0xff_eb_c6, 2.2);
  sun.position.set(-110, 145, 130);
  const rim = new T.DirectionalLight(0x88_ef_ff, 3);
  rim.position.set(110, 75, -100);
  scene.add(new T.HemisphereLight(0xe1_f2_ff, 0xa1_8d_86, 1.75), sun, rim);
  const actors = new Map<string, Champion>();

  const portrait = (id: string) => {
    actors.set(id, createActor(heroSheetTex(id), 90));
    const img = new Image();
    img.alt = "";
    img.src = game.textures.getBase64(heroPortrait(id, "radiant"));

    return img;
  };

  const base = new T.Group();
  scene.add(base);
  const gold = new T.MeshStandardMaterial({ color: 0xde_b3_73, metalness: 0.38, roughness: 0.52 });
  const stone = new T.MeshStandardMaterial({ color: 0x23_37_4b });
  const light = new T.MeshBasicMaterial({ color: 0x8b_ff_eb });

  const course = (r: number, y: number, h: number, m: T.Material) => {
    const tier = new T.Mesh(new T.CylinderGeometry(r, r + 0.4, h, 80), m);
    tier.position.y = y - h / 2;
    base.add(tier);
  };

  course(63, -7, 2, gold);
  course(62, -2, 5, stone);
  course(62, -5, 0.45, light);
  course(63, -1, 1.6, gold);
  course(61, 0, 1, stone);

  for (const r of [41, 44, 55, 59]) {
    const ring = new T.Mesh(new T.RingGeometry(r, r + 0.68, 80), r === 44 ? light : gold);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.1;
    base.add(ring);
  }

  for (let i = 0; i < 32; i += 1) {
    const a = (i * Math.PI) / 16;

    const diamond = new T.Mesh(
      new T.CircleGeometry(i % 4 === 0 ? 4 : 1.55, 4),
      i % 4 === 0 ? light : gold,
    );

    diamond.position.set(Math.sin(a) * 50, 0.2, Math.cos(a) * 50);
    diamond.rotation.set(-Math.PI / 2, a, 0, "YXZ");
    base.add(diamond);
  }

  const shadow = new T.Mesh(
    new T.CircleGeometry(1, 40),
    new T.ShaderMaterial({
      transparent: true,
      vertexShader:
        "varying vec2 st; void main(){st=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec2 st; void main(){gl_FragColor=vec4(0.,0.02,0.06,0.95*(1.-smoothstep(.1,1.,length(st))));}",
    }),
  );

  shadow.scale.set(39, 22, 1);
  shadow.position.y = 0.5;
  shadow.rotation.x = -Math.PI / 2;
  base.add(shadow);

  const resize = () => {
    const w = host.clientWidth;
    const h = host.clientHeight;

    if (!w || !h) {
      return;
    }

    const scale = Math.min(window.devicePixelRatio, 1.75, 1200 / Math.max(w, h));
    renderer.setSize(Math.round(w * scale), Math.round(h * scale), false);
    const half = Math.max(68, (69 * h) / w);
    camera.top = half;
    camera.bottom = -half;
    camera.right = (half * w) / h;
    camera.left = -camera.right;
    camera.position.set(0, 126, 360);
    camera.lookAt(0, 38, 0);
    camera.updateProjectionMatrix();
  };

  const observer = new ResizeObserver(resize);
  observer.observe(host);
  const flash = new T.PointLight(0xff_ff_ff, 0, 140, 1);
  flash.position.set(-15, 40, 55);
  scene.add(flash);
  const burst = new T.Sprite(new T.SpriteMaterial({ depthTest: false, depthWrite: false }));
  burst.scale.set(112, 112, 1);
  burst.position.set(0, 47, 32);
  burst.visible = false;
  burst.renderOrder = 10;
  scene.add(burst);
  let frames = 0;

  let current: Champion | undefined;
  let yaw = REST_YAW;
  let drag: number | undefined;
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = e.clientX;
  });

  canvas.addEventListener("pointermove", (e) => {
    if (drag === undefined) {
      return;
    }

    yaw += (e.clientX - drag) * 0.016;
    drag = e.clientX;
  });

  canvas.addEventListener("lostpointercapture", () => {
    drag = undefined;
  });

  let started = -Infinity;
  let mode: "attack" | "cast" | "walk" = "cast";

  return {
    portrait,
    select(id: string) {
      if (current) {
        figures.remove(current.root);
      }

      current = actors.get(id);

      if (current) {
        figures.add(current.root);
      }

      yaw = REST_YAW;
      started = -Infinity;
    },
    preview(action: typeof mode, effect?: string) {
      frames = 0;
      flash.color.setHex(effect === undefined ? 0xff_cc_77 : effectColor(effect));
      const spec = effect === undefined ? null : abilityCastFx(effect);
      const strip = SPELL_SHEETS.find((s) => s.key === spec?.sheet);

      if (spec && strip && !reducedMotion()) {
        ({ frames } = strip);
        const texture = new T.TextureLoader().load(`./assets/spell/${spec.sheet}.webp`);
        texture.colorSpace = T.SRGBColorSpace;
        texture.repeat.x = 1 / frames;
        burst.material.map?.dispose();
        burst.material.map = texture;
        burst.material.blending = spec.additive === true ? T.AdditiveBlending : T.NormalBlending;
        burst.material.needsUpdate = true;
      }

      started = performance.now();
      mode = action;
    },
    draw() {
      if (!current) {
        return;
      }

      const time = performance.now();
      const t = (time - started) / (mode === "attack" ? 620 : 960);
      const progress = t < 1 ? t : 0;
      const phase = (progress - 0.19) / 0.76;
      flash.intensity =
        mode === "cast" && phase > 0 && phase < 1 && !reducedMotion()
          ? Math.sin(Math.PI * phase) * 75
          : 0;
      burst.visible = mode === "cast" && frames > 0 && phase > 0 && phase < 1;

      if (burst.visible && burst.material.map) {
        burst.material.map.offset.x = Math.floor(phase * frames) / frames;
      }

      current.pose({
        action: mode === "attack" ? progress : 0,
        cast: mode === "cast" ? progress : 0,
        motion: mode === "walk" && t < 2 ? 1 : 0,
        stride: time / 190,
        time: time / 1000,
        yaw,
      });
      stage.render({ art: FIGURE_ART, camera, effects: scene, light: 1, world: figures });
    },
    dispose() {
      observer.disconnect();

      for (const actor of actors.values()) {
        actor.dispose();
      }

      base.traverse((obj) => {
        if (obj instanceof T.Mesh) {
          if (obj.geometry instanceof T.BufferGeometry) {
            obj.geometry.dispose();
          }

          if (obj.material instanceof T.Material) {
            obj.material.dispose();
          }
        }
      });
      burst.material.map?.dispose();
      burst.material.dispose();
      stage.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
};
