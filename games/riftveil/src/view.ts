import { watchContextLoss } from "@repo/embed";

import { afflictions } from "./afflictions.ts";
import { castDuration } from "./casting.ts";
import { frameBudget } from "./pacing.ts";
import { sparkPool } from "./sparks.ts";
import { footfalls } from "./footfalls.ts";
import { footShadow } from "./contact.ts";
import { omen, singularity } from "./omens.ts";
import { detailLayer, projectSilhouette, silhouetteLayer } from "./silhouette.ts";
import { horizon as skyMaterial, lavaField, cinders } from "./horizon.ts";
import { skyline } from "./skyline.ts";
import { polish } from "./polish.ts";
import { radiance } from "./radiance.ts";
import { motes } from "./motes.ts";
import { contactPool } from "./brush.ts";
import { boltFlight, handCast } from "./launch.ts";
import type { HandCast } from "./launch.ts";
import { invocation } from "./invocation.ts";
import { streamers } from "./streamers.ts";
import { monuments } from "./monuments.ts";
import { jumpHeight, jumpTime, obstruction } from "./arena.ts";
import { accretion, molten } from "./surge.ts";
import { heroes, heroIndex, markedSpell, spellsFor } from "./heroes.ts";
import { impact } from "./impacts.ts";
import { hitBurst } from "./hit.ts";
import { hitTime } from "./reaction.ts";
import { previews } from "./sigils.ts";
import type { sight } from "./aim.ts";
import { at, dodgeDuration } from "./sim.ts";
import type { Fighter, Game } from "./sim.ts";
import { fighter, palette } from "./regalia.ts";
import { asset } from "./asset.ts";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const { sin, cos, random: r, PI } = Math;
const color = palette;
const vec = T.Vector3;

const world = document.querySelector("#world");
const hud = document.querySelector("#hud");

if (!(world instanceof HTMLCanvasElement) || !hud) {
  throw new Error("Missing arena canvas or HUD");
}

const panels = document.querySelectorAll<HTMLElement>(
  "#spells, #escape, #roster, #radar, #style, #notice, #intel, #threat",
);

const bounds: DOMRect[] = [];

const coveredLabel = (x: number, y: number) =>
  bounds.some(
    (rect) =>
      rect.width > 0 &&
      x > rect.left - 25 &&
      x < rect.right + 25 &&
      y > rect.top - 14 &&
      y < rect.bottom + 14,
  );

const mobile = matchMedia("(pointer: coarse)").matches;

const renderer = new T.WebGLRenderer({
  canvas: world,
  antialias: !mobile,
});

watchContextLoss(world);

const scene = new T.Scene();

scene.matrixWorldAutoUpdate = false;

const cam = new T.PerspectiveCamera(56, 1, 0.05, 175);

cam.layers.enable(detailLayer);

const budget = frameBudget();

const resize = () => {
  const full = Math.min(devicePixelRatio, 1.6, (mobile ? 960 : 1500) / innerWidth);
  const severe = mobile ? 640 : 720;
  const normal = mobile ? 780 : 960;
  const floorPixels = budget.overloaded ? severe : normal;
  const minimum = floorPixels / Math.max(innerWidth, innerHeight);
  const ratio = Math.min(full, Math.max(minimum, budget.scale * full));

  if (
    ratio !== renderer.getPixelRatio() ||
    world.width !== Math.floor(innerWidth * ratio) ||
    world.height !== Math.floor(innerHeight * ratio)
  ) {
    renderer.setDrawingBufferSize(innerWidth, innerHeight, ratio);
  }

  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
};

resize();

addEventListener("resize", resize);

const mesh = <G extends T.BufferGeometry, M extends T.Material>(
  g: G,
  m: M,
  parent: T.Object3D = scene,
) => {
  const a = new T.Mesh(g, m);
  parent.add(a);

  return a;
};

const flat = (c: number) =>
  new T.MeshBasicMaterial({ color: c, side: T.DoubleSide, forceSinglePass: true });

const texture = async (name: string) => {
  const m = await new T.TextureLoader().loadAsync(asset(`${name}.webp`));
  m.colorSpace = T.SRGBColorSpace;

  return m;
};

const [sky, stone] = await Promise.all([texture("sky"), texture("floor")]);

scene.fog = new T.FogExp2(0x50_5d_89, 0.032);

const skyTime = { value: 0 };

const dome = mesh(new T.CylinderGeometry(70, 70, 82, 96, 1, true), skyMaterial(sky, skyTime));

dome.renderOrder = 2;

stone.anisotropy = mobile ? 1 : 4;

stone.wrapS = T.RepeatWrapping;

stone.wrapT = T.RepeatWrapping;

sky.wrapS = T.MirroredRepeatWrapping;

sky.repeat.set(-2, 1);

sky.offset.x = 1.5;

scene.background = new T.Color(0x22_35_46);

const preview = previews(scene);

const floor = mesh(
  new T.CircleGeometry(1, 160),
  new T.MeshStandardMaterial({
    map: stone,
    bumpMap: stone,
    bumpScale: 0.042,
    roughness: 0.27,
    metalness: 0.16,
    color: 0x93_a2_b8,
  }),
);

floor.renderOrder = 1;

floor.rotation.x = -PI / 2;

const arenaSize = { value: 0 };
const lava = mesh(new T.PlaneGeometry(82, 82), lavaField(skyTime, arenaSize));

lava.renderOrder = -3;

lava.rotation.x = -PI / 2;

lava.position.y = -0.08;

scene.add(new T.HemisphereLight(0xbf_d9_ff, 0xf7_69_48, 0.94));

const key = new T.DirectionalLight(0xff_cc_a4, 2.75);

key.position.set(5, 8, -6);

scene.add(key);

renderer.shadowMap.enabled = true;

renderer.shadowMap.type = T.PCFShadowMap;

key.castShadow = true;

key.position.multiplyScalar(2.6);

const shadowSize = mobile ? 512 : 1024;

key.shadow.mapSize.set(shadowSize, shadowSize);

key.shadow.camera.layers.enable(silhouetteLayer);

key.shadow.normalBias = 0.024;

key.shadow.radius = mobile ? 1.05 : 1.65;

key.shadow.bias = -0.0003;

Object.assign(key.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 48 });

key.shadow.camera.updateProjectionMatrix();

floor.receiveShadow = true;

const reflect = polish(renderer, scene, cam, floor, lava);
const lightArena = radiance(renderer, scene, cam, mobile);

const rim = new T.DirectionalLight(0x98_c9_ff, 1.12);

rim.position.set(-5, 3, 4);

scene.add(rim);

const waveRing = new T.RingGeometry(0.97, 1, 100);
const jumpRing = new T.RingGeometry(0.94, 1, 100);

const sealGeometry = mergeGeometries(
  [1, 0.81, 0.925, 0.925].map((scale, j) =>
    new T.RingGeometry(0.975, 1, j < 2 ? 64 : 4).scale(scale, scale, 1).rotateZ(j * 0.8),
  ),
);

const sharedRings = new Set<object>([waveRing, jumpRing, sealGeometry]);

const ring = (c: number, geometry: T.BufferGeometry = waveRing) => {
  const a = mesh(geometry, flat(c));
  a.rotation.x = -PI / 2;
  a.material.transparent = true;

  return a;
};

const edge = mesh(new T.RingGeometry(0.994, 1, 160), flat(0xff_c4_79));

edge.rotation.x = -PI / 2;

edge.position.y = 0.03;

const flareLight = new T.PointLight(0x91_e8_ff, 0, 8);

const shotLight = new T.PointLight(0x81_de_ff, 0, 5.4);

scene.add(flareLight, shotLight);

const canvas = document.createElement("canvas");

canvas.width = 128;

canvas.height = 128;

const ctx = canvas.getContext("2d");

if (!ctx) {
  throw new Error("Unable to generate glow texture");
}

const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);

const stops: [number, number][] = [
  [0, 1],
  [0.13, 0.8],
  [0.4, 0.25],
  [1, 0],
];

for (const [t, a] of stops) {
  gradient.addColorStop(t, `rgba(255,255,255,${a})`);
}

ctx.fillStyle = gradient;

ctx.fillRect(0, 0, 128, 128);

const tex = new T.CanvasTexture(canvas);
const updateCover = monuments(scene, stone, tex, arenaSize);

const glow = (c: number, size: number, parent: T.Object3D = scene) => {
  const a = new T.Sprite(
    new T.SpriteMaterial({ map: tex, color: c, blending: T.AdditiveBlending, depthWrite: false }),
  );

  a.scale.setScalar(size);
  parent.add(a);

  return a;
};

const groundGlow = (c: number, size: number) => {
  const a = glow(c, size);

  a.material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vHeight;")
      .replace("gl_Position =", "vHeight = (inverse(viewMatrix) * mvPosition).y;\n\tgl_Position =");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vHeight;")
      .replace(
        "#include <map_fragment>",
        "#include <map_fragment>\n\tdiffuseColor.a *= smoothstep(0., .5, vHeight);",
      );
  };

  return a;
};

const rock = new T.MeshStandardMaterial({
  map: stone,
  color: 0x55_49_62,
  flatShading: true,
  fog: false,
});

rock.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <opaque_fragment>",
    `
  float sky=clamp(.45+.55*normal.y,0.,1.);
  float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
  vec3 haze=mix(vec3(.026,.042,.109),vec3(.144,.148,.236),sky);
  outgoingLight=mix(outgoingLight,haze,smoothstep(8.,54.,length(vViewPosition)));
  outgoingLight+=edge*sky*vec3(.53,.26,.134);
  #include <opaque_fragment>`,
  );
};

const driftSpire = skyline(scene, rock, tex);

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const shellGeometry = new T.IcosahedronGeometry(1.28, 3);

const isRig: (node: T.Object3D) => node is T.SkinnedMesh = (node) => node instanceof T.SkinnedMesh;

const fromHand = (kind: string) => kind === "flare" || kind === "storm";

const units = palette.map((c, i) => {
  const actors = new Map<
    number,
    { actor: ReturnType<typeof fighter>; details: ReturnType<typeof projectSilhouette>[] }
  >();

  const status = afflictions(scene);
  const shadow = footShadow(scene, status.effects, arenaSize);
  const steps = footfalls(scene, shadow, arenaSize, c);
  const pulse = new T.Color(0);
  const hitColor = new T.Color();
  let flash = 0;
  let launch: HandCast | undefined;
  let avatar: ReturnType<typeof fighter> | undefined;
  let details: ReturnType<typeof projectSilhouette>[] = [];

  const prepare = (kit: number) => {
    const hero = heroIndex(kit);
    let model = actors.get(hero);

    if (!model) {
      const actor = fighter(scene, c, glow, hero);
      const skins: T.SkinnedMesh[] = [];
      actor.root.traverse((node) => {
        if (isRig(node) && node.material instanceof T.MeshStandardMaterial) {
          skins.push(node);
          node.receiveShadow = true;
          // WARNING: The same hero can appear in several seats. Keep their damage tints independent.
          const skin = node.material;
          const paint = skin.onBeforeCompile.bind(skin);
          skin.onBeforeCompile = (shader, context) => {
            paint(shader, context);
            shader.uniforms.ailments = { value: status.effects };
          };

          skin.emissive = pulse;
        }
      });

      model = { actor, details: skins.map(projectSilhouette) };
      actors.set(hero, model);
    }

    const { actor } = model;

    if (actor === avatar) {
      return;
    }

    if (avatar) {
      avatar.root.visible = false;
    }

    status.bind(actor.root);
    shadow.bind(actor.root);
    steps.clear();
    flash = 0;
    launch = undefined;
    ({ details } = model);
    avatar = actor;
  };

  const updateDetail = (a: Fighter, follow: number) => {
    const distance = Math.hypot(cam.position.x - a.x, cam.position.z - a.z);

    for (const select of details) {
      select?.(distance, i !== follow && budget.scale < 1);
    }
  };

  const ward = { value: 0 };

  const bubble = mesh(
    shellGeometry,
    new T.ShaderMaterial({
      uniforms: { ward },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec3 eye, direction;
        void main() {
          direction = normalMatrix * normal;
          vec4 p = modelViewMatrix * vec4(position,1.);
          eye = -p.xyz;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `
        uniform float ward;
        varying vec3 eye, direction;
        void main() {
          vec3 n = normalize(direction);
          vec3 facet = normalize(cross(dFdx(eye),dFdy(eye)));
          float facing = max(0.,dot(n,normalize(eye)));
          float edge = 1.-smoothstep(.16,.29,facing);
          float rim = 1.-smoothstep(.15,.65,facing);
          float sweep = sin(facet.x*5.+facet.y*6.-ward*4.);
          float shimmer = smoothstep(.66,.77,sweep);
          float alpha = (.68*edge+.27*rim+.34*shimmer*rim)*smoothstep(0.,.16,ward);
          vec3 pearl = mix(vec3(.04,.5,1.),vec3(.88,1.,1.),edge*.76+shimmer*.21);
          gl_FragColor = vec4(pearl, min(alpha,.97));
          #include <colorspace_fragment>
        }`,
    }),
  );

  bubble.visible = false;

  const local = { value: 0 };

  const base = mesh(
    new T.RingGeometry(0.87, 1.07, 64),
    new T.ShaderMaterial({
      uniforms: { tint: { value: new T.Color(c) }, local },
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 pt;
        void main(){
          pt=position.xy;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `varying vec2 pt;
        uniform vec3 tint;
        uniform float local;
        void main(){
          float d=abs(length(pt)-.97);
          float aa=clamp(.52*fwidth(d),.004,.042);
          float rim=1.-smoothstep(.034-aa,.034+aa,d);
          float outline=1.-smoothstep(.07-aa,.07+aa,d);
          vec3 ink=mix(vec3(.008,.005,.031),mix(tint,vec3(1.),.22*local),rim);
          gl_FragColor=vec4(ink,mix(.73*rim,outline,local));
          #include <colorspace_fragment>
        }`,
    }),
  );

  base.layers.set(detailLayer);
  base.scale.setScalar(0.67);
  base.rotation.x = -PI / 2;
  base.renderOrder = 5;

  const tag = document.createElement("div");
  tag.className = "enemy";
  const badge = document.createElement("b");
  badge.textContent = String(i + 1);
  tag.append(badge);
  const signs = document.createElement("span");
  signs.className = "signs";

  const badges = (["burn", "chill", "shock"] as const).map((name) => {
    const mark = document.querySelector(`#${name} svg`)?.cloneNode(true);

    if (!(mark instanceof SVGElement)) {
      throw new TypeError("Missing condition icon");
    }

    mark.classList.add(name);
    signs.append(mark);

    return { name, mark };
  });

  tag.append(signs);
  hud.append(tag);
  let lastHp = 0;
  tag.style.color = `#${new T.Color(c).getHexString()}`;

  const anchor = new vec();

  const placeLabel = (a: Fighter, viewer: Fighter, health: readonly number[]) => {
    const p = anchor.set(a.x, 2.19 + jumpHeight(a.air, a.airStart), a.z).project(cam);
    const x = ((1 + p.x) * innerWidth) / 2;
    const y = ((1 - p.y) * innerHeight) / 2;

    const hidden =
      p.z > 1 ||
      p.z < 0 ||
      Math.abs(p.x) > 1 ||
      p.y > 0.73 ||
      p.y < -1 ||
      coveredLabel(x, y) ||
      obstruction(viewer, a, health) >= 0 ||
      obstruction(cam.position, a, health, 0.15) >= 0;

    if (tag.toggleAttribute("hidden", hidden)) {
      return;
    }

    tag.style.translate = `${x}px ${y}px`;

    for (const { name, mark } of badges) {
      mark.toggleAttribute("hidden", a[name] <= 0);
    }

    if (lastHp !== a.h) {
      tag.style.setProperty("--hp", `${a.h}%`);
      tag.classList.toggle("low", a.h <= 25);
      lastHp = a.h;
    }
  };

  return {
    prepare,
    clear() {
      launch = undefined;
      status.clear();
      steps.clear();
    },
    source(id: number) {
      return launch?.owns(id) === true ? launch : undefined;
    },
    recoil(event: Game["events"][number], strength: number, tint: number) {
      hitColor.setHex(tint);
      flash = Math.max(flash, 0.43 + strength * 0.57);
      avatar?.play("hit", hitTime, c, event);
    },
    connect(id: number, target: T.Vector3) {
      if (launch?.id === id && launch.released) {
        avatar?.connect(target, launch.origin);
      }
    },
    play(k: string, time: number, tint: number, id = -1, count = 1) {
      if (!avatar || k === "dash") {
        return;
      }

      launch?.interrupt();
      launch = fromHand(k) ? handCast(id, count, avatar.release(k, time), tint) : undefined;
      avatar.play(k, time, tint, undefined, launch);
    },
    draw(
      a: Fighter | undefined,
      dt: number,
      t: number,
      follow: number,
      health: readonly number[],
      viewer: Fighter,
    ) {
      const visible = a !== undefined && a.h > 0;

      if (!avatar) {
        return;
      }

      avatar.root.visible = visible;
      bubble.visible = visible && a.ward > 0;
      base.visible = visible;
      shadow.patch.visible = visible;

      if (!visible) {
        tag.toggleAttribute("hidden", true);
        launch?.interrupt();
        launch = undefined;
        status.clear();
        steps.clear();
        flash = 0;

        return;
      }

      if (bubble.visible) {
        bubble.position.set(a.x, 1.08 + jumpHeight(a.air, a.airStart), a.z);
        ward.value = a.ward;
        bubble.rotation.y = t * 0.85;
      }

      const glowAmount = reducedMotion.matches ? flash * 0.42 : flash;
      pulse.copy(hitColor).multiplyScalar(glowAmount * 0.91);
      flash = Math.max(0, flash - dt * 5);
      const fired = launch?.released === true;
      updateDetail(a, follow);
      avatar.draw(a, dt, t);

      if (launch) {
        showRelease(launch, avatar.elapsed, i === follow, fired);
      }

      local.value = Number(i === follow);
      base.position.set(a.x, 0.025, a.z);
      status.draw(a, dt, t + i * 0.627, reducedMotion.matches);
      shadow.place(a.x, a.z);
      steps.draw(a, dt, reducedMotion.matches);

      if (i === follow) {
        tag.toggleAttribute("hidden", true);
      } else {
        placeLabel(a, viewer, health);
      }
    },
  };
});

interface Effect {
  a: T.Object3D;
  d: number;
  fn: (t: number, s: Game) => void;
  t: number;
}

const fx: Effect[] = [];

const effect = (a: T.Object3D, d: number, fn: Effect["fn"]) => {
  fx.push({ a, d, fn, t: 0 });
};

const remove = (a: T.Object3D) => {
  scene.remove(a);
  a.traverse((m) => {
    if ((m instanceof T.Mesh || m instanceof T.Sprite) && m.material instanceof T.Material) {
      m.material.dispose();
    }

    if (
      m instanceof T.Mesh &&
      m.geometry instanceof T.BufferGeometry &&
      !sharedRings.has(m.geometry)
    ) {
      m.geometry.dispose();
    }
  });
};

const debris = sparkPool(scene, new T.IcosahedronGeometry(1));
const contacts = contactPool(scene);

const showSeal = (x: number, z: number, c: number) => {
  const seal = ring(c, sealGeometry);
  seal.position.set(x, 0.074, z);
  seal.material.blending = T.AdditiveBlending;
  seal.material.depthWrite = false;

  effect(seal, 0.6, (t) => {
    seal.scale.setScalar(1.6 * Math.sqrt(t));
    seal.rotation.z = t * 1.2;
    seal.material.opacity = 1 - t;
  });
};

const showWaves = (x: number, z: number, c: number, k: string, hit: boolean) => {
  if (k === "dash") {
    for (let j = 0; j < 3; j += 1) {
      const arc = ring(c);
      arc.position.set(x, 0.28 + j * 0.38, z);
      effect(arc, 0.35 + j * 0.08, (t) => {
        arc.scale.setScalar(1.3 * Math.sqrt(t));
        arc.position.y = 0.28 + j * 0.38 + t * 0.55;
        arc.material.opacity = (1 - t) * 0.7;
      });
    }
  }

  if (hit) {
    const wave = ring(c);
    wave.position.set(x, 0.13, z);
    effect(wave, 0.42, (t) => {
      wave.scale.setScalar(1.8 * (1 - (1 - t) ** 3));
      wave.material.opacity = 1 - t;
    });
  }
};

const dashWake = (x: number, z: number, i: number, c: number) => {
  const wake = new T.Group();
  scene.add(wake);
  const plume = streamers(wake, c, 1, 0);
  let tracking = true;
  effect(wake, 0.38, (age, s) => {
    const a = at(s.p, i);

    if (tracking) {
      const dx = a.x - x;
      const dz = a.z - z;
      const distance = Math.hypot(dx, dz);
      wake.position.set(a.x, 1 + jumpHeight(a.air, a.airStart), a.z);
      wake.rotation.y = Math.atan2(dx, dz);
      plume.extent.value = Math.min(distance, 6);
      tracking = a.dash > 0;
    }

    plume.age.value = age;
  });
};

let shake = 0;

let eclipse = 0;
const skyDay = new T.Color(0xf2_e3_f9);
const skyNight = new T.Color(0x48_4d_83);

const releaseFlash = (cast: HandCast, local: boolean) => {
  const { origin, tint } = cast;
  debris.emit(origin.x, origin.y, origin.z, tint, reducedMotion.matches ? 2 : 6, 0.7);

  if (local && flareLight.intensity <= 12) {
    flareLight.position.copy(origin);
    flareLight.color.setHex(tint);
    flareLight.intensity = reducedMotion.matches ? 4 : 12;
  }
};

const showRelease = (cast: HandCast, elapsed: number, local: boolean, fired: boolean) => {
  if (!fired && cast.released) {
    releaseFlash(cast, local);
  }

  for (const hit of cast.contacts) {
    if (elapsed > 0.22 || cast.origin.distanceToSquared(hit) > 64) {
      continue;
    }

    contacts.emit(cast.origin, hit, cast.tint);
  }

  cast.contacts.length = 0;
};

const illuminate = (e: Game["events"][number], me: number, c: number) => {
  const { x, z, k, i } = e;

  if (k === "strike" || k === "nova") {
    eclipse = Math.max(eclipse, i === me ? 1 : 0.48);
    flareLight.position.set(x, 2.35, z);
    flareLight.color.setHex(c);
    flareLight.intensity = 76;
  }
};

const spellCue = (a: Fighter, e: Game["events"][number]) => {
  const spells = spellsFor(a.kit);

  return spells.find((v) => v.kind === e.spell);
};

const pose = (e: Game["events"][number], c: number) => {
  if (e.k === "dash" && e.spell !== "ward") {
    dashWake(e.x, e.z, e.i, c);
  }

  const { x, z, k, i } = e;

  if (k !== "strike" && k !== "ko" && k !== "return") {
    const castTime = castDuration(k, e.spell);
    const poseKey = e.spell === "ward" || e.spell === "mend" ? e.spell : k;
    at(units, i).play(poseKey, castTime, c, e.id, e.spell === "salvo" ? 3 : 1);
  }

  if (k === "return") {
    showSeal(x, z, c);
  }
};

const damageLabels = new Map<number, T.CanvasTexture>();

const damageLabel = (value: number) => {
  const existing = damageLabels.get(value);

  if (existing) {
    return existing;
  }

  const paper = document.createElement("canvas");
  paper.width = 156;
  paper.height = 96;
  const ink = paper.getContext("2d");

  if (!ink) {
    throw new Error("Unable to paint damage labels");
  }

  ink.font = "italic bold 72px Georgia, serif";
  ink.lineJoin = "round";
  ink.textAlign = "center";
  ink.strokeStyle = "#22152b";
  ink.lineWidth = 10;
  ink.strokeText(String(value), 76, 72);
  ink.fillStyle = "#ffffff";
  ink.fillText(String(value), 76, 72);
  const map = new T.CanvasTexture(paper);
  map.colorSpace = T.SRGBColorSpace;
  damageLabels.set(value, map);

  return map;
};

const recentHits = new Map<number, { t: number; amount: number; label: T.Sprite }>();

const damageSprite = (index: number, t: number, damage: number, local: boolean) => {
  const previous = recentHits.get(index);
  let amount = damage;

  if (previous?.label.parent && t - previous.t < 0.32) {
    amount += previous.amount;
    previous.label.visible = false;
  }

  const label = new T.Sprite(
    new T.SpriteMaterial({
      map: damageLabel((local ? -1 : 1) * Math.ceil(amount)),
      color: local ? 0xff_88_6b : 0xff_df_75,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );

  recentHits.set(index, { t, amount, label });
  label.layers.set(detailLayer);
  label.renderOrder = 7;
  scene.add(label);

  return label;
};

const scoreHit = (
  { x, z, i, damage, owner, t }: Game["events"][number],
  me: number,
  lift: number,
) => {
  if (damage === undefined || damage <= 0 || (owner !== me && i !== me)) {
    return;
  }

  const local = i === me;
  const label = damageSprite(i, t, damage, local);
  label.position.set(x, 1.64 + lift, z);
  label.center.x = label.position.clone().project(cam).x > 0 ? 1.12 : -0.12;

  if (local) {
    label.center.x = 1.48;
  }

  const scale = Math.min(1.3, 0.056 * label.position.distanceTo(cam.position));
  const drift = (r() - 0.5) * 1.24;
  effect(label, local ? 0.5 : 0.69, (u, s) => {
    const size = scale * (1 + 0.29 * sin(Math.min(1, u * 3.5) * PI));
    label.scale.set(size * 1.62, size, 1);

    if (local) {
      const a = at(s.p, me);
      label.position.set(a.x, 1.4 + jumpHeight(a.air, a.airStart) + 0.62 * u, a.z);
    } else {
      label.position.y = 1.64 + lift + 4.24 * u - 2.96 * u * u;
      label.position.x = x + u * drift;
    }

    label.material.opacity = 1 - T.MathUtils.smoothstep(u, 0.56, 1);
  });
};

const blink = ({ x, z, k, i }: Game["events"][number], a: Fighter) => {
  const tint = spellsFor(a.kit)[1].color;
  const entering = k === "blinkIn";
  const y = 1.03 + jumpHeight(a.air, a.airStart);

  if (entering) {
    at(units, i).play("blink", 0.3, tint);
  }

  const gate = new T.Group();
  scene.add(gate);
  gate.position.set(x, y, z);
  gate.lookAt(cam.position);
  const shell = mesh(new T.RingGeometry(0.93, 1, 6), flat(tint), gate);
  const light = mesh(new T.RingGeometry(0.94, 0.97, 6), flat(0xff_fc_d8), gate);
  light.position.z = 0.012;
  const center = glow(tint, 2.6, gate);
  effect(gate, 0.31, (u) => {
    const span = entering ? 1 - u * u : (1 - u) ** 2;
    gate.scale.set(span * 0.94, 1.07 * span + 0.32, 1);
    shell.rotation.z = span * 0.66;
    light.rotation.z = shell.rotation.z;
    center.material.opacity = span;
  });
  debris.emit(x, y, z, tint, 14, 0.81);
};

const terrainEffect = (e: Game["events"][number], a: Fighter) => {
  const { x, z, k } = e;

  if (k === "blink" || k === "blinkIn") {
    blink(e, a);

    return true;
  }

  if (k === "doubleJump") {
    const lift = Math.max(0.22, a.airStart);
    const gust = ring(0xa9_fc_ff, jumpRing);
    gust.position.set(x, lift, z);
    effect(gust, 0.35, (u) => {
      gust.scale.setScalar(0.32 + 0.95 * Math.sqrt(u));
      gust.position.y = lift - u * 0.31;
      gust.material.opacity = 1 - u;
    });
    debris.emit(x, lift, z, 0xdd_f8_ff, 10, 0.62);

    return true;
  }

  if (k === "jump" || k === "escape") {
    showWaves(x, z, k === "jump" ? 0xe5_f8_ff : 0xff_dc_7b, k, true);
    debris.emit(x, 0.18, z, 0xff_ed_b7, 7, 0.58);

    return true;
  }

  if (k === "block" || k === "shatter") {
    const broken = k === "shatter";
    debris.emit(x, 1.1, z, broken ? 0xff_94_22 : 0xff_dd_88, broken ? 27 : 7, broken ? 1.3 : 0.5);

    if (broken) {
      showWaves(x, z, 0xff_94_22, k, true);

      for (let j = 0; j < 13; j += 1) {
        const piece = mesh(new T.OctahedronGeometry(0.17), flat(j % 2 ? 0xff_bb_48 : 0xff_68_25));
        const dir = j * 2.4;
        const height = 0.6 + r() * 1.6;
        effect(piece, 0.52 + r() * 0.33, (u) => {
          piece.position.set(
            x + sin(dir) * u * 2.6,
            (1 - u) * (height + 4 * u),
            z + cos(dir) * u * 2.6,
          );
          piece.rotation.set(8 * u, dir + u * 4, dir);
          piece.scale.set(1 - u, 2.4 * (1 - u), 1 - u);
        });
      }
    }

    return true;
  }

  return false;
};

const scatter = (x: number, z: number, c: number, kind: string, reach: number) => {
  const { sprites, age, duration } = motes(scene, x, z, c, kind, reach);
  effect(sprites, duration, (u) => {
    age.value = u;
  });
};

const waveImpact = (e: Game["events"][number], c: number, kind: string) => {
  const { x, z, k } = e;

  if (k === "strike") {
    const streak = groundGlow(c, 1);
    streak.position.set(x, 1.1, z);
    effect(streak, 0.54, (u) => {
      streak.scale.set(13 * (1 - u), 0.15 + 0.66 * (1 - u), 1);
      streak.material.opacity = 0.86 * (1 - u);
    });
  }

  if (kind === "meteor") {
    const contact = groundGlow(0xff_ec_ae, 1);
    contact.renderOrder = 6;
    contact.position.set(x, 0.17, z);
    effect(contact, 0.94, (u) => {
      contact.scale.set(5.4 - u * 3.2, 2.3 - u, 1);
      contact.material.opacity = 1 - T.MathUtils.smoothstep(u, 0.38, 1);
    });
  }

  const flash = groundGlow(0xff_f6_e2, 1);
  flash.position.set(x, 0.48, z);
  effect(flash, 0.19, (t) => {
    flash.scale.set(6.2 * (1 - t), 1.48 * (1 - t), 1);
    flash.material.opacity = (reducedMotion.matches ? 0.22 : 0.62) * (1 - t) ** 1.4;
  });
  const radius = e.radius ?? 1.5;

  scatter(x, z, c, kind, radius);

  const pulse = impact(scene, x, z, kind, radius, c, arenaSize);
  const ground = spill(pulse.a, c, radius * 1.32, 0);
  effect(pulse.a, pulse.d, (age) => {
    pulse.fn(age);
    ground.scale.setScalar(0.24 + Math.min(1, age * 4));
    ground.material.opacity = (kind === "nova" ? 0.25 : 0.57) * (1 - age) ** 1.6;
  });
};

const kick = new T.Vector3();

const spellColors = new Map<string, number>(
  heroes.flatMap((hero) => hero.spells.map(({ kind, color: tint }) => [kind, tint] as const)),
);

const takeHit = (e: Game["events"][number], me: number, target: Fighter) => {
  const { x, z, pushX = 0, pushZ = 0 } = e;
  const lift = jumpHeight(target.air, target.airStart);
  const local = e.i === me;
  const force = Math.hypot(pushX, pushZ);
  const strength = Math.min(1, force / 35);
  const tint = spellColors.get(e.spell ?? "") ?? 0xff_65_23;
  at(units, e.i).recoil(e, strength, tint);
  const burst = hitBurst(scene, { x, y: 1.08 + lift, z }, pushX, pushZ, tint);
  effect(burst.a, burst.d, burst.fn);
  scoreHit(e, me, lift);

  if (local && target.h > 0 && !reducedMotion.matches) {
    kick
      .set(pushX, 0, pushZ)
      .normalize()
      .multiplyScalar(0.055 + strength * 0.115);
    kick.y = 0.035 + strength * 0.075;
  }
};

const burst = (e: Game["events"][number], me: number, caster: Fighter) => {
  const { x, z, k, i } = e;

  if (terrainEffect(e, caster)) {
    return;
  }

  if (k === "burn") {
    scoreHit(e, me, jumpHeight(caster.air, caster.airStart));

    return;
  }

  if (k === "hit") {
    takeHit(e, me, caster);

    return;
  }

  const cue = spellCue(caster, e);
  const c = cue?.color ?? at(color, i);
  illuminate(e, me, c);
  const ko = k === "ko";
  const big = k === "strike" || k === "nova";

  pose(e, c);

  if (fromHand(k)) {
    return;
  }

  if ((ko || big) && i === me && !reducedMotion.matches) {
    shake = 0.11;
  }

  const a = groundGlow(ko ? 0xff_b8_69 : c, 5);
  a.position.set(x, 1, z);
  effect(a, 0.38, (t) => {
    a.scale.setScalar((big ? 8.5 : 3.8) * (1 - t));
    a.material.opacity = (i === me ? 0.2 : 0.12) * (1 - t) * (reducedMotion.matches ? 0.5 : 1);
  });

  if (cue?.kind === "ward") {
    showWaves(x, z, c, "ward", true);
    debris.emit(x, 0.28, z, c, 9, 0.73);
  } else if (big) {
    waveImpact(e, c, cue?.kind ?? k);
  } else {
    if (ko) {
      scatter(x, z, 0xff_b8_69, "hit", 1.23);
    }

    debris.emit(x, 1, z, c, ko ? 12 : 4, 0.7);
    showWaves(x, z, c, k, ko);
  }
};

const dust = cinders(skyTime, arenaSize);

scene.add(dust);

let last = 0;

export const reset = () => {
  last = 0;
  eclipse = 0;
  flareLight.intensity = 0;
  shotLight.intensity = 0;
  shake = 0;
  kick.setScalar(0);
  recentHits.clear();
  debris.reset();
  contacts.reset();
  budget.clear();

  for (const unit of units) {
    unit.clear();
  }

  for (const spell of objects.values()) {
    remove(spell.o);
  }

  objects.clear();

  for (const o of fx) {
    remove(o.a);
  }

  fx.length = 0;
};

type Spell = Game["shots"][number] | Game["marks"][number];

const charge = (parent: T.Group, kind: string, c: number) => {
  const body = new T.Group();
  parent.add(body);
  const meteor = kind === "meteor";
  const pull = kind === "vortex";
  const halo = glow(c, meteor ? 5 : 3, body);
  halo.material.opacity = 0.75;

  const fire = meteor ? streamers(body, c, 8, 1) : null;
  const orbit = pull ? accretion(body) : null;

  if (meteor) {
    mesh(new T.IcosahedronGeometry(1.21, 3), molten(), body);

    for (let j = 0; j < 7; j += 1) {
      const ember = glow(c, 3.7 - j * 0.38, body);
      ember.position.y = 0.72 * j;
      ember.material.opacity = 0.56 - 0.069 * j;
    }
  } else if (orbit) {
    mesh(new T.SphereGeometry(0.82, 40, 24), singularity(orbit), body);
    const horizon = mesh(new T.SphereGeometry(0.85, 40, 24), flat(0xff_e0_ce), body);
    horizon.material.side = T.BackSide;
    halo.material.opacity = 0.44;
  } else {
    const spear = mesh(new T.OctahedronGeometry(0.15), flat(0xff_ff_ff), body);
    spear.scale.y = 26;
  }

  const center = new vec();

  return (life: number, t: number) => {
    body.rotation.y = pull ? 0 : t * 6;

    if (fire) {
      fire.age.value = t;
    }

    if (orbit) {
      orbit.value = t;
    }

    if (meteor) {
      body.position.set(-life * 4, 1 + life * life * 11, life * 2);
    } else if (pull) {
      body.position.y = 3.26 + life * 0.42;
    } else {
      body.position.y = 4 + life * 4;
    }

    center.addVectors(parent.position, body.position);
    const size = pull ? 1.05 - life * 0.49 : 1;
    body.scale.setScalar(size * T.MathUtils.smoothstep(center.distanceTo(cam.position), 1, 4.5));
  };
};

const spill = (group: T.Group, c: number, radius: number, y: number) => {
  const pool = mesh(
    new T.PlaneGeometry(radius * 2, radius * 2),
    new T.MeshBasicMaterial({
      map: tex,
      color: c,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
    group,
  );

  pool.rotation.x = -PI / 2;
  pool.position.y = y;
  pool.material.opacity = 0.44;

  return pool;
};

const dissipate = (o: T.Group, opacity: { value: number }, c: number) => {
  const { x, y, z } = o.position;
  scatter(x, z, c, "gale", 1.88);
  debris.emit(x, y, z, c, 8, 0.62);

  for (const angle of [-0.42, 1.15]) {
    const star = glow(0xdd_ff_f4, 1);
    star.position.copy(o.position);
    star.material.rotation = angle;
    star.renderOrder = 7;
    effect(star, 0.18, (t) => {
      star.scale.set(5 * (1 - t), 0.52 * (1 - t), 1);
      star.material.opacity = 1 - t;
    });
  }

  effect(o, 0.235, (t) => {
    opacity.value = (1 - t) ** 1.4;
    o.scale.set(1 + 0.19 * t, 1 - 0.65 * t, 1 - t);
  });
};

const makeSpell = (q: Spell, caster: Fighter, reflected: boolean) => {
  const o = new T.Group();
  scene.add(o);
  const source = reflected ? undefined : at(units, q.i).source(q.id);

  if ("vx" in q) {
    const live = source && q.life > 1.65 - 0.13 ? source : undefined;
    const flight = boltFlight(live);
    const style = q.kind ?? "flare";
    const c = spellColors.get(style) ?? spellsFor(caster.kit)[0].color;
    const wind = style === "gale";
    const pool = spill(o, c, 1.62, -1.094);
    pool.scale.y = 1.6;

    const aura = glow(c, style === "salvo" ? 1.65 : 2.34, o);
    aura.material.opacity = 0.52;
    const start = live ? 1.65 : q.life;
    const head = new T.Group();
    o.add(head);
    const tailFlow = streamers(head, c, 0, 4.7, style);

    o.rotation.order = "YXZ";

    return {
      o,
      owner: q.i,
      finish() {
        aura.visible = false;
        pool.visible = false;

        if (wind) {
          dissipate(o, tailFlow.opacity, c);
        } else {
          effect(o, 0.135, (u) => {
            tailFlow.opacity.value = (1 - u) ** 2;
            o.scale.z = 1 - 0.58 * u;
          });
        }
      },
      draw(shot: Spell, t: number) {
        if (!("vx" in shot)) {
          return;
        }

        flight.advance(shot, Math.max(0, start - shot.life));
        const { point, direction, form, extent } = flight;
        o.position.copy(point);
        const scale = 0.16 + 0.84 * form;
        head.visible = extent > 0.001;
        head.scale.setScalar(scale);
        tailFlow.opacity.value = 0.45 + 0.55 * form;
        aura.material.opacity = 0.52 * form;
        pool.material.opacity = 0.44 * form;
        pool.position.y = 0.026 - o.position.y;
        o.rotation.y = Math.atan2(direction.x, direction.z);
        head.rotation.x = -Math.asin(T.MathUtils.clamp(direction.y, -1, 1));
        tailFlow.age.value = t;
        tailFlow.extent.value = extent / scale;
      },
    };
  }

  const { kind, color: tint } = markedSpell(q);
  const sigil = omen(o, q.radius, tint, kind === "meteor", q.pull);
  const windup = charge(o, kind, tint);
  const arc = invocation(o, tint, kind);

  return {
    o,
    owner: q.i,
    finish: () => {
      remove(o);
    },
    draw(mark: Spell, t: number, follow: number) {
      o.position.set(mark.x, 0.045, mark.z);

      if ("vx" in mark) {
        return;
      }

      if (source?.released === true) {
        arc(source.origin, mark.duration - mark.life, mark.duration, reducedMotion.matches);
      }

      windup(mark.life / mark.duration, t);
      sigil(mark.life / mark.duration, reducedMotion.matches ? t * 0.24 : t, mark.i !== follow);
    },
  };
};

const objects = new Map<number, ReturnType<typeof makeSpell>>();

const liveSpells = new Set<number>();

const showSpells = (s: Game, t: number, follow: number) => {
  liveSpells.clear();
  let nearest = 169;
  shotLight.intensity = 0;

  for (const q of [...s.shots, ...s.marks]) {
    liveSpells.add(q.id);
    let spell = objects.get(q.id);

    if (!spell || spell.owner !== q.i) {
      if (spell) {
        remove(spell.o);
      }

      spell = makeSpell(q, at(s.p, q.i), Boolean(spell));
      objects.set(q.id, spell);
    }

    spell.draw(q, t, follow);

    if ("vx" in q) {
      const point = spell.o.position;
      at(units, q.i).connect(q.id, point);

      const distance = point.distanceToSquared(cam.position);

      if (distance < nearest) {
        nearest = distance;
        shotLight.position.copy(point);
        shotLight.color.setHex(spellColors.get(q.kind ?? "flare") ?? 0x72_ea_ff);
        shotLight.intensity = (reducedMotion.matches ? 3 : 6.4) * (1 - distance / 169);
      }
    }
  }

  for (const [id, spell] of objects) {
    if (!liveSpells.has(id)) {
      spell.finish();
      objects.delete(id);
    }
  }
};

const updateCamera = (
  s: Game,
  player: Fighter,
  a: Fighter,
  t: number,
  dt: number,
  look?: typeof sight,
) => {
  const camera =
    look && player.h > 0 ? look : { yaw: Math.atan2(a.fx, -a.fz), range: 10, focus: false };

  const { yaw, range, focus } = camera;
  const X = sin(yaw);
  const Z = -cos(yaw);
  const fov = focus ? 47 : 60;

  if (Math.abs(cam.fov - fov) > 0.05) {
    cam.fov += (fov - cam.fov) * (1 - Math.exp(-dt * 16));
    cam.updateProjectionMatrix();
  }

  const altitude = jumpHeight(a.air, a.airStart);
  const portrait = cam.aspect < 1;

  const back =
    (portrait ? 6.15 : 5.31) +
    altitude * 0.38 +
    (60 - cam.fov) * 0.138 +
    Math.max(0, range - 13) * 0.048;

  const offset =
    Math.min(1.05, cam.aspect * 0.68) + altitude * 0.11 + Math.max(0, 8 - range) * 0.11;

  const height =
    3.11 + altitude * (0.71 - Math.max(0, range - 13) * 0.014) + Math.max(0, 8 - range) * 0.43;

  cam.position.set(a.x - X * back - Z * offset, height + shake * r(), a.z - Z * back + X * offset);
  cam.position.add(kick);
  cam.lookAt(a.x + X * range, 1.12, a.z + Z * range);
  kick.multiplyScalar(Math.exp(-dt * 18));
  flareLight.intensity *= Math.exp(-dt * 5.4);
  eclipse *= Math.exp(-dt * 3.15);
  dome.material.color.copy(skyDay).lerp(skyNight, eclipse);
  key.intensity = 2.75 - 1.45 * eclipse;
  floor.material.color.setHex(0x93_a2_b8).multiplyScalar(1 - 0.48 * eclipse);
  preview(a, camera, t, player.h > 0 && (s.phase === "fight" || s.phase === "ready"), s.coverHp);
  shake *= Math.exp(-dt * 12);
  dome.position.set(cam.position.x, 1, cam.position.z);
  cam.updateMatrixWorld();
};

const showEvent = (s: Game, me: number, e: Game["events"][number]) => {
  const target = at(s.p, e.i);

  if (e.boltId !== undefined) {
    const source = at(units, e.owner ?? e.i).source(e.boltId);
    const height = e.k === "hit" ? jumpHeight(target.air, target.airStart) : 0;
    source?.contacts.push(new vec(e.x, 1.08 + height, e.z));
  }

  burst(e, me, target);
};

export const draw = (
  s: Game,
  me: number,
  t: number,
  dt: number,
  sound: (k: string, volume: number, force: number) => void,
  look?: typeof sight,
) => {
  const player = at(s.p, me);
  const follow = player.h > 0 ? me : Math.max(0, player.target);
  const a = at(s.p, follow);

  updateCamera(s, player, a, t, dt, look);
  updateCover(s.coverHp, cam, a);
  bounds.length = 0;

  for (const panel of panels) {
    if (panel.hidden === false) {
      bounds.push(panel.getBoundingClientRect());
    }
  }

  edge.scale.setScalar(s.r);
  arenaSize.value = s.r;
  floor.scale.setScalar(s.r);
  skyTime.value = reducedMotion.matches ? 0 : t;
  dust.visible = !reducedMotion.matches;
  driftSpire(skyTime.value, reducedMotion.matches ? 0 : dt);

  for (const [i, aura] of s.p.entries()) {
    at(units, i).prepare(aura.kit);
  }

  for (const e of s.events) {
    if (e.id > last) {
      last = e.id;

      if (s.t - e.t > 0.5) {
        continue;
      }

      showEvent(s, me, e);

      const volume =
        e.i === me ? 1 : Math.max(0.075, 0.58 - Math.hypot(e.x - a.x, e.z - a.z) * 0.032);

      sound(e.k, e.k === "burn" ? volume * 0.22 : volume, Math.hypot(e.pushX ?? 0, e.pushZ ?? 0));
    }
  }

  contacts.beginFrame(dt, reducedMotion.matches);

  for (const [i, o] of units.entries()) {
    o.draw(s.p[i], dt, t, follow, s.coverHp, a);
  }

  showSpells(s, t, follow);

  for (let j = fx.length - 1; j >= 0; j -= 1) {
    const f = at(fx, j);
    f.t += dt;

    if (f.t >= f.d) {
      remove(f.a);
      fx.splice(j, 1);
    } else {
      f.fn(f.t / f.d, s);
    }
  }

  debris.update(dt);
  const { scale } = budget;
  budget.sample(document.hidden ? 0 : dt);

  if (budget.scale !== scale) {
    resize();
  }

  scene.updateMatrixWorld();
  reflect(budget.mirror, dt);
  lightArena(reducedMotion.matches, budget.overloaded);
};

const studio = new T.Scene();
const studioRadius = { value: 1.21 };
const studioShadow = footShadow(studio, new T.Vector4(), studioRadius);
const previewSteps = footfalls(studio, studioShadow, studioRadius, 0xff_ff_ff);
const models = new Map<number, ReturnType<typeof fighter>>();
const lens = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 22);
const softbox = new T.DirectionalLight(0xff_ea_dd, 2.55);

softbox.position.set(3, 5, 4);

studio.add(softbox, new T.HemisphereLight(0xee_f5_ff, 0xc1_8f_ba, 1.22));

studio.background = new T.Color(0x07_0e_1c);

const stage = mesh(
  new T.CylinderGeometry(1.23, 1.28, 0.07, 72),
  new T.MeshStandardMaterial({ map: stone, color: 0x5b_6c_91 }),
  studio,
);

stage.position.y = -0.045;

const orbit = mesh(new T.RingGeometry(1.185, 1.193, 90), flat(0xff_ee_d3), studio);

orbit.rotation.x = -PI / 2;

const backlight = glow(0xff_ff_ff, 4.6, studio);

backlight.position.set(0, 1.33, -2);

backlight.material.opacity = 0.38;

/** The model studio for the Animation Lab, lit for every side. */
export const openStudio = () => {
  backlight.visible = false;
  stage.material.color.setHex(0xe4_ec_ff);

  return {
    glow,
    renderer,
    studio,
    tint: (hex: number) => {
      orbit.material.color.setHex(hex);
    },
  };
};

export const inspect = (hero: number, model: Fighter, dialog: HTMLDialogElement) => {
  const tint = Number.parseInt(at(heroes, hero).color.slice(1), 16);
  let actor = models.get(hero);

  if (!actor) {
    actor = fighter(studio, tint, glow, hero);
    models.set(hero, actor);
  }

  for (const [id, figure] of models) {
    figure.root.visible = id === hero;
  }

  const figure = actor;
  const pelvis = figure.root.getObjectByName("mixamorigHips");
  const abort = new AbortController();
  const { signal } = abort;
  const [primary, dodge] = at(heroes, hero).spells;
  const combo = dialog.querySelector("#comboModel");
  const sequence: { action: string; at: number }[] = [];
  let elapsed = 0;

  const stopCombo = () => {
    sequence.length = 0;
    combo?.setAttribute("aria-pressed", "false");
  };

  const study = dialog.querySelector<HTMLSelectElement>("#studyModel");

  if (!study) {
    throw new Error("Missing study selector");
  }

  const replay = () => {
    stopCombo();
    figure.study(study.value);
  };

  study.addEventListener("change", replay, { signal });
  dialog.querySelector("#replayModel")?.addEventListener("click", replay, { signal });

  const perform = (action: string) => {
    study.value = "";
    figure.study("");

    if (action === "dodge") {
      model.dash = dodgeDuration(dodge.kind) ?? 0;

      if (dodge.kind === "blink") {
        figure.play("blink", 0.3, dodge.color);
      }
    } else {
      figure.play(action, castDuration(action), action === "flare" ? primary.color : tint);
    }
  };

  combo?.addEventListener(
    "click",
    () => {
      if (sequence.length) {
        stopCombo();

        return;
      }

      const second = 0.52 + primary.cooldown;
      elapsed = 0;
      perform("dodge");
      sequence.push(
        { action: "flare", at: 0.48 },
        { action: "flare", at: second },
        { action: "nova", at: second + 0.43 },
      );
      combo.setAttribute("aria-pressed", "true");
    },
    { signal },
  );

  studioShadow.bind(figure.root);
  previewSteps.clear();
  previewSteps.tint.setHex(tint);
  studioShadow.patch.visible = true;
  orbit.material.color.setHex(tint);
  backlight.material.color.setHex(tint);
  let angle = -0.3;
  let zoom = false;
  let running = false;
  let speed = 0;
  let lastTime = performance.now();
  const display = renderer.domElement;
  const origin = display.parentElement;

  if (!origin) {
    return;
  }

  dialog.prepend(display);
  dialog.showModal();

  let pointerX = 0;

  const spin = (delta: number) => {
    angle += delta;
  };

  display.addEventListener(
    "pointerdown",
    (event) => {
      pointerX = event.clientX;
      display.setPointerCapture(event.pointerId);
    },
    { signal },
  );
  display.addEventListener(
    "pointermove",
    (event) => {
      if (display.hasPointerCapture(event.pointerId)) {
        spin((event.clientX - pointerX) * 0.013);
        pointerX = event.clientX;
      }
    },
    { signal },
  );
  dialog.addEventListener(
    "keydown",
    (e) => {
      e.stopPropagation();

      if (e.target !== study && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        spin(e.key === "ArrowLeft" ? -0.18 : 0.18);
      }
    },
    { signal },
  );
  dialog.querySelector("#closeModel")?.addEventListener(
    "click",
    () => {
      dialog.close();
    },
    { signal },
  );
  dialog.querySelector("#zoomModel")?.addEventListener(
    "click",
    () => {
      zoom = !zoom;
      dialog.querySelector("#zoomModel")?.setAttribute("aria-pressed", String(zoom));
    },
    { signal },
  );
  dialog.querySelector("#runModel")?.addEventListener(
    "click",
    () => {
      running = !running;
      dialog.querySelector("#runModel")?.setAttribute("aria-pressed", String(running));
    },
    { signal },
  );
  dialog.querySelector("#jumpModel")?.addEventListener(
    "click",
    () => {
      if (model.air === 0) {
        model.air = jumpTime;
      }
    },
    { signal },
  );

  for (const [selector, action] of [
    ["#dodgeModel", "dodge"],
    ["#fireModel", "flare"],
    ["#castModel", "nova"],
    ["#strikeModel", "storm"],
  ] as const) {
    dialog.querySelector(selector)?.addEventListener(
      "click",
      () => {
        stopCombo();
        perform(action);
      },
      { signal },
    );
  }

  let frameId = 0;
  let center = 0;

  const focus = new T.Vector3();

  const renderModel = (now: number) => {
    const dt = Math.max(0, Math.min(0.1, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;
    model.dash = Math.max(0, model.dash - dt);
    const [next] = sequence;

    if (next && elapsed >= next.at) {
      perform(next.action);
      sequence.shift();

      if (!sequence.length) {
        stopCombo();
      }
    }

    model.air = Math.max(0, model.air - dt);
    const leap = jumpHeight(model.air);
    const padding = Math.max(1, 480 / innerHeight);

    const height = zoom
      ? Math.max(0.37, 0.235 / cam.aspect) * padding
      : Math.max(1.65 + leap * 0.4, Math.min(2.6, 1.02 / cam.aspect)) * padding;

    const width = height * cam.aspect;
    Object.assign(lens, { left: -width, right: width, top: height, bottom: -height });
    lens.position.set(0, 1.65 + leap * 0.61, 5);
    lens.rotation.x = zoom ? 0 : -0.14;
    lens.updateProjectionMatrix();
    speed = T.MathUtils.damp(speed, running ? 5.6 : 0, 16.5, dt);
    model.dz = model.dash > 0 ? 1 : speed;
    model.fx = sin(angle);
    model.fz = cos(angle);
    model.dx = model.dz * model.fx;
    model.dz *= model.fz;
    figure.draw(model, dt, now / 1000, true);
    studioShadow.place(0, 0);
    previewSteps.draw(model, dt, reducedMotion.matches, true);

    if (zoom) {
      figure.head.getWorldPosition(focus);
      lens.position.set(focus.x, focus.y - 0.045, 5);
    } else if (pelvis && cam.aspect < 0.85) {
      pelvis.getWorldPosition(focus);
      center = T.MathUtils.damp(center, focus.x, 12, dt);
      lens.position.x = center;
    }

    renderer.render(studio, lens);
    frameId = requestAnimationFrame(renderModel);
  };

  dialog.addEventListener(
    "close",
    () => {
      abort.abort();
      cancelAnimationFrame(frameId);
      figure.study("");
      previewSteps.clear();
      origin.prepend(display);
      dialog.remove();
    },
    { once: true },
  );
  frameId = requestAnimationFrame(renderModel);
};
