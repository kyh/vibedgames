import { watchContextLoss } from "@repo/embed";

import { polish } from "./polish.ts";
import { motes } from "./motes.ts";
import { streamers } from "./streamers.ts";
import { monuments } from "./monuments.ts";
import { jumpHeight, obstruction } from "./arena.ts";
import { accretion, molten } from "./surge.ts";
import { heroFor, heroIndex, spellsFor } from "./heroes.ts";
import { impact } from "./impacts.ts";
import { hitBurst } from "./hit.ts";
import { hitTime } from "./reaction.ts";
import { previews } from "./sigils.ts";
import type { sight } from "./aim.ts";
import { at } from "./sim.ts";
import type { Fighter, Game } from "./sim.ts";
import { fighter, palette } from "./regalia.ts";
import { asset } from "./asset.ts";
import * as T from "three";

const { sin, cos, random: r, PI } = Math;
const color = palette;
const vec = T.Vector3;

const world = document.querySelector("#world");
const hud = document.querySelector("#hud");

if (!(world instanceof HTMLCanvasElement) || !hud) {
  throw new Error("Missing arena canvas or HUD");
}

const panels = ["#spells", "#escape", "#roster", "#radar", "#style", "#notice", "#intel"].map(
  (selector) => document.querySelector(selector),
);

let bounds: DOMRect[] = [];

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
const cam = new T.PerspectiveCamera(56, 1, 0.05, 175);

const resize = () => {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6, (mobile ? 960 : 1500) / innerWidth));
  renderer.setSize(innerWidth, innerHeight, false);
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

const flat = (c: number) => new T.MeshBasicMaterial({ color: c, side: T.DoubleSide });

const texture = async (name: string) => {
  const m = await new T.TextureLoader().loadAsync(asset(`${name}.webp`));
  m.colorSpace = T.SRGBColorSpace;
  m.anisotropy = 8;

  return m;
};

const [sky, stone] = await Promise.all([texture("sky"), texture("floor")]);

scene.fog = new T.FogExp2(0x49_50_73, 0.039);

const dome = mesh(
  new T.CylinderGeometry(70, 70, 82, 96, 1, true),
  new T.MeshBasicMaterial({ map: sky, color: 0xd4_ac_ad, side: T.BackSide, fog: false }),
);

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
    bumpScale: 0.09,
    roughness: 0.27,
    metalness: 0.16,
    color: 0xad_a1_bb,
  }),
);

floor.rotation.x = -PI / 2;

const lavaTime = { value: 0 };

const lava = mesh(
  new T.PlaneGeometry(105, 105),
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { t: lavaTime },
    vertexShader:
      "varying vec2 p; void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec2 p;uniform float t;
 float hash(vec2 p){return fract(sin(dot(p,vec2(31.4,93.7)))*4523.4);}
 float n(vec2 q){vec2 a=floor(q),b=fract(q);b=b*b*(3.-2.*b);return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);}
 void main(){vec2 q=p*1.8;float f=n(q+2.*n(q*.4+t*.24)+t*.16)+n(q*3.-t*.24)*.22;
 float h=pow(1.-abs(f-.58),10.);gl_FragColor=vec4(mix(vec3(.13,.025,.07)+vec3(.67,.065,.01)*f+vec3(.95,.53,.08)*h,vec3(.16,.31,.39),smoothstep(11.,24.,length(p))),1.-smoothstep(16.,35.,length(p)));}`,
  }),
);

lava.renderOrder = -3;

lava.rotation.x = -PI / 2;

lava.position.y = -0.08;

scene.add(new T.HemisphereLight(0xc6_ea_ff, 0xaf_43_50, 0.88));

const key = new T.DirectionalLight(0xff_cc_a4, 2.75);

key.position.set(5, 8, -6);

scene.add(key);

renderer.shadowMap.enabled = true;

renderer.shadowMap.type = T.PCFShadowMap;

key.castShadow = true;

key.position.multiplyScalar(2.6);

const shadowSize = mobile ? 512 : 1024;

key.shadow.mapSize.set(shadowSize, shadowSize);

key.shadow.normalBias = 0.035;

key.shadow.bias = -0.0003;

Object.assign(key.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 48 });

key.shadow.camera.updateProjectionMatrix();

floor.receiveShadow = true;

const reflect = polish(renderer, scene, cam, floor, lava);

const rim = new T.DirectionalLight(0x98_c9_ff, 1.12);

rim.position.set(-5, 3, 4);

scene.add(rim);

const ring = (c: number, y = 0.03, inner = 0.97) => {
  const a = mesh(new T.RingGeometry(inner, 1, 100), flat(c));
  a.rotation.x = -PI / 2;
  a.position.y = y;

  return a;
};

const edge = ring(0xff_c4_79);

edge.geometry.dispose();

edge.geometry = new T.RingGeometry(0.994, 1, 160);

const flareLight = new T.PointLight(0x91_e8_ff, 0, 8);

scene.add(flareLight);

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
const updateCover = monuments(scene, stone, tex);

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
  vec3 haze=mix(vec3(.021,.022,.055),vec3(.15,.13,.18),sky);
  outgoingLight=mix(outgoingLight,haze,smoothstep(8.,65.,length(vViewPosition)));
  outgoingLight+=edge*sky*vec3(.61,.27,.13);
  #include <opaque_fragment>`,
  );
};

const shards: [T.Mesh, number][] = [];
const geo = new T.IcosahedronGeometry(1);

const rubble = new T.IcosahedronGeometry(1, 1);
const vertices = rubble.getAttribute("position");

for (let i = 0; i < vertices.count; i += 1) {
  const point = new vec().fromBufferAttribute(vertices, i);
  point.multiplyScalar(0.84 + 0.31 * sin(point.x * 4 + point.z * 7 + point.y * 9));
  vertices.setXYZ(i, point.x, point.y, point.z);
}

rubble.computeVertexNormals();

for (let j = 0; j < 70; j += 1) {
  const ang = j * 2.4;
  const L = 32 + r() * 19;
  const h = r() * 17;
  const sz = 0.12 + r() ** 4 * 2.75;
  const a = mesh(rubble, rock);
  a.position.set(sin(ang) * L, h, cos(ang) * L);
  a.scale.set(sz, sz * 2.1, sz);
  a.rotation.set(r() * 2, r() * 3, r());
  shards.push([a, h]);
}

for (let j = 0; j < 16; j += 1) {
  const ang = ((j + 0.5) * PI) / 8;
  const L = 24 + r() * 6;
  const h = 3 + r() * 6;
  const base = new T.Group();
  base.rotation.z = (r() - 0.5) * 0.32;
  base.position.set(sin(ang) * L, 0, cos(ang) * L);
  scene.add(base);
  base.rotation.y = ang;
  const a = mesh(new T.CylinderGeometry(0.67, 2.3, h + 9, 10), rock, base);
  a.position.y = (h - 9) / 2;

  for (const y of [h - 1, h - 0.7, h]) {
    mesh(new T.CylinderGeometry(1.07, 1.07, 0.09, 10), flat(0xae_86_55), base).position.y = y;
  }

  const finial = mesh(new T.OctahedronGeometry(0.46), flat(0xff_e7_ac), base);
  finial.position.y = h + 1;
  finial.scale.y = 1.8;

  for (const side of [-1, 1]) {
    const fin = mesh(new T.BoxGeometry(0.19, 5, 0.44), rock, base);
    fin.position.set(side * 0.91, h - 1, 0);
    fin.rotation.z = side * -0.14;
  }

  glow(0xff_ad_53, 3, base).position.y = h + 1;
  const ornament = mesh(new T.TorusGeometry(0.53, 0.048, 5, 4), flat(0xc2_9e_68), base);
  ornament.position.set(0, h - 1.94, -1.02);
  const trim = mesh(new T.BoxGeometry(0.045, h + 1, 0.065), flat(0xbd_97_61), base);
  trim.position.set(0, (h - 5) / 2, -1.2);
  trim.rotation.x = 0.095;
}

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const shellGeometry = new T.IcosahedronGeometry(1.28, 3);

const units = palette.map((c, i) => {
  const actors = new Map<number, ReturnType<typeof fighter>>();
  const pulse = new T.Color(0);
  let flash = 0;
  let avatar: ReturnType<typeof fighter> | undefined;

  const prepare = (kit: number) => {
    const hero = heroIndex(kit);
    let actor = actors.get(hero);

    if (!actor) {
      actor = fighter(scene, c, glow, hero);
      actor.root.traverse((node) => {
        if (node instanceof T.SkinnedMesh && node.material instanceof T.MeshStandardMaterial) {
          node.castShadow = true;
          // WARNING: The same hero can appear in several seats. Keep their damage tints independent.
          const source = node.material;
          const skin = source.clone();
          skin.onBeforeCompile = (shader, context) => {
            source.onBeforeCompile(shader, context);
          };

          skin.emissive = pulse;
          node.material = skin;
        }
      });
      actors.set(hero, actor);
    }

    if (avatar && actor !== avatar) {
      avatar.root.visible = false;
    }

    avatar = actor;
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

  const base = ring(c, 0.025, 0.939);

  const shadow = mesh(
    new T.PlaneGeometry(2.6, 1.6),
    new T.MeshBasicMaterial({
      map: tex,
      color: 0x1a_1e_35,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    }),
  );

  shadow.rotation.x = -PI / 2;
  const tag = document.createElement("div");
  tag.className = "enemy";
  hud.append(tag);
  tag.style.color = `#${new T.Color(c).getHexString()}`;

  return {
    prepare,
    recoil(event: Game["events"][number], strength: number) {
      flash = Math.max(flash, 0.43 + strength * 0.57);
      avatar?.play("hit", hitTime, c, event);
    },
    play(k: string, time: number, tint?: number) {
      avatar?.play(k, time, tint);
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
      shadow.visible = visible;

      if (!visible) {
        tag.hidden = true;
        flash = 0;

        return;
      }

      bubble.position.set(a.x, 1.08 + jumpHeight(a.air, a.airStart), a.z);
      ward.value = a.ward;
      bubble.rotation.y = t * 0.85;
      const glowAmount = reducedMotion.matches ? flash * 0.42 : flash;
      pulse.setRGB(glowAmount * 1.37, glowAmount * 0.24, glowAmount * 0.055);
      flash = Math.max(0, flash - dt * 5);
      avatar.draw(a, dt, t);
      base.position.set(a.x, 0.025, a.z);
      base.scale.setScalar(0.67);
      shadow.position.set(a.x, 0.018, a.z);

      const p = new vec(a.x, 2.19 + jumpHeight(a.air, a.airStart), a.z).project(cam);
      tag.hidden =
        follow === i ||
        obstruction(viewer, a, health) >= 0 ||
        obstruction(cam.position, a, health, 0.15) >= 0 ||
        coveredLabel(((1 + p.x) * innerWidth) / 2, ((1 - p.y) * innerHeight) / 2) ||
        p.z > 1 ||
        p.z < 0 ||
        Math.abs(p.x) > 1 ||
        p.y > 0.73;

      if (!tag.hidden) {
        tag.style.top = `${(1 - p.y) * 50}%`;
        tag.style.left = `${(1 + p.x) * 50}%`;
        tag.textContent = String(i + 1);
        tag.style.setProperty("--hp", `${a.h}%`);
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

    if (m instanceof T.Mesh && m.geometry instanceof T.BufferGeometry && m.geometry !== geo) {
      m.geometry.dispose();
    }
  });
};

const sparks = (x: number, y: number, z: number, c: number, count: number, v = 1) => {
  for (let j = 0; j < count; j += 1) {
    const a = mesh(geo, flat(j % 3 ? c : 0xff_ff_ff));
    const ang = r() * 7;
    const l = r() * v * 3;
    const h = r() * v * 3;
    a.rotation.set(r() * 5, r() * 5, r() * 5);
    effect(a, 0.22 + r() * 0.46, (k) => {
      a.position.set(x + cos(ang) * l * k, y + h * k - 2 * k * k, z + sin(ang) * l * k);
      a.scale.set(0.016, 0.045 + l * 0.047, 0.016).multiplyScalar(1 - k);
    });
  }
};

const showSeal = (x: number, z: number, c: number) => {
  const seal = new T.Group();
  scene.add(seal);
  seal.position.set(x, 0.074, z);
  seal.rotation.x = -PI / 2;

  const bands: T.Material[] = [];

  for (const [j, scale] of [1, 0.81, 0.925, 0.925].entries()) {
    const band = mesh(new T.RingGeometry(0.975, 1, j < 2 ? 64 : 4), flat(c), seal);
    band.scale.setScalar(scale);
    bands.push(band.material);
    band.rotation.z = j * 0.8;
    band.material.transparent = true;
    band.material.blending = T.AdditiveBlending;
    band.material.depthWrite = false;
  }

  effect(seal, 0.6, (t) => {
    seal.scale.setScalar(1.6 * Math.sqrt(t));
    seal.rotation.z = t * 1.2;

    for (const material of bands) {
      material.opacity = 1 - t;
    }
  });
};

const showBolts = (x: number, z: number, c: number) => {
  for (let j = 0; j < 6; j += 1) {
    const pts = [new vec(x, 0, z)];

    for (let h = 1; h <= 18; h += 1) {
      pts.push(new vec(x + (r() - 0.5) * 1.4, h, z + (r() - 0.5) * 1.4));
    }

    const bolt = mesh(
      new T.TubeGeometry(new T.CatmullRomCurve3(pts), 50, j ? 0.04 : 0.15, 5),
      flat(j ? c : 0xff_ff_ff),
    );

    bolt.material.transparent = true;
    effect(bolt, 0.43, (t) => {
      bolt.material.opacity = (1 - t) * (0.5 + 0.45 * r());
    });
  }
};

const showWaves = (x: number, z: number, c: number, k: string, hit: boolean) => {
  if (k === "dash") {
    for (let j = 0; j < 3; j += 1) {
      const arc = ring(c);
      arc.material.transparent = true;
      arc.position.set(x, 0.28 + j * 0.38, z);
      effect(arc, 0.35 + j * 0.08, (t) => {
        arc.scale.setScalar(1.3 * Math.sqrt(t));
        arc.position.y = 0.28 + j * 0.38 + t * 0.55;
        arc.material.opacity = (1 - t) * 0.7;
      });
    }
  }

  if (hit) {
    const wave = ring(c, 0.15);
    wave.position.set(x, 0.13, z);
    wave.material.transparent = true;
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
const skyDay = new T.Color(0xd4_ac_ad);
const skyNight = new T.Color(0x47_45_61);

const illuminate = (e: Game["events"][number], me: number, c: number) => {
  const { x, z, k, i } = e;

  if (k === "strike" || k === "nova" || (i === me && k === "flare")) {
    if (k !== "flare") {
      eclipse = Math.max(eclipse, i === me ? 1 : 0.48);
    }

    flareLight.position.set(x, 2.35, z);
    flareLight.color.setHex(c);
    flareLight.intensity = k === "flare" ? 17 : 108;
  }
};

const spellCue = (a: Fighter, e: Game["events"][number]) => {
  const spells = spellsFor(a.kit);

  if (e.k === "flare") {
    return spells[0];
  }

  if (e.k === "dash" && a.ward > 0) {
    return spells.find((v) => v.kind === "ward");
  }

  if (e.radius === 1.4) {
    return spells.find((v) => v.kind === "mend");
  }

  return spells.find((v) => v.radius === e.radius);
};

const pose = (e: Game["events"][number], c: number, caster: Fighter) => {
  if (e.k === "dash" && caster.ward <= 0) {
    dashWake(e.x, e.z, e.i, c);
  }

  const { x, z, k, i } = e;

  if (k !== "strike" && k !== "ko" && k !== "return") {
    const castTime = k === "flare" ? 0.44 : 0.82;
    at(units, i).play(k === "dash" && caster.ward > 0 ? "ward" : k, castTime, c);
  }

  if (k === "return" || k === "nova") {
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
  sparks(x, y, z, tint, 14, 0.81);
};

const terrainEffect = (e: Game["events"][number], a: Fighter) => {
  const { x, z, k } = e;

  if (k === "blink" || k === "blinkIn") {
    blink(e, a);

    return true;
  }

  if (k === "doubleJump") {
    const lift = Math.max(0.22, a.airStart);
    const gust = ring(0xa9_fc_ff, lift, 0.94);
    gust.position.set(x, lift, z);
    gust.material.transparent = true;
    effect(gust, 0.35, (u) => {
      gust.scale.setScalar(0.32 + 0.95 * Math.sqrt(u));
      gust.position.y = lift - u * 0.31;
      gust.material.opacity = 1 - u;
    });
    sparks(x, lift, z, 0xdd_f8_ff, 10, 0.62);

    return true;
  }

  if (k === "jump" || k === "escape") {
    showWaves(x, z, k === "jump" ? 0xe5_f8_ff : 0xff_dc_7b, k, true);
    sparks(x, 0.18, z, 0xff_ed_b7, 7, 0.58);

    return true;
  }

  if (k === "block" || k === "shatter") {
    const broken = k === "shatter";
    sparks(x, 1.1, z, broken ? 0xff_94_22 : 0xff_dd_88, broken ? 27 : 7, broken ? 1.3 : 0.5);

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
    if (kind === "storm") {
      showBolts(x, z, c);
    }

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
    flash.scale.set(8 * (1 - t), 3 * (1 - t), 1);
    flash.material.opacity = 0.96 * (1 - t);
  });
  const radius = e.radius ?? 1.5;

  scatter(x, z, c, kind, radius);

  const pulse = impact(scene, x, z, kind, radius, c);
  const ground = spill(pulse.a, c, radius * 1.32, 0);
  effect(pulse.a, pulse.d, (age) => {
    pulse.fn(age);
    ground.scale.setScalar(0.24 + Math.min(1, age * 4));
    ground.material.opacity = 0.88 * (1 - age) ** 1.6;
  });
};

const kick = new T.Vector3();

const takeHit = (e: Game["events"][number], me: number, target: Fighter) => {
  const { x, z, pushX = 0, pushZ = 0 } = e;
  const lift = jumpHeight(target.air, target.airStart);
  const local = e.i === me;
  const force = Math.hypot(pushX, pushZ);
  const strength = Math.min(1, force / 35);
  at(units, e.i).recoil(e, strength);
  const burst = hitBurst(scene, { x, y: 1.08 + lift, z }, pushX, pushZ, local);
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

  if (k === "hit") {
    takeHit(e, me, caster);

    return;
  }

  const cue = spellCue(caster, e);
  const c = cue?.color ?? at(color, i);
  illuminate(e, me, c);
  const ko = k === "ko";
  const big = k === "strike" || k === "nova";

  pose(e, c, caster);

  if ((ko || big) && i === me && !reducedMotion.matches) {
    shake = 0.11;
  }

  const a = groundGlow(ko ? 0xff_b8_69 : c, 5);
  a.position.set(x, 1, z);
  effect(a, 0.38, (t) => {
    a.scale.setScalar((big ? 8.5 : 3.8) * (1 - t));
    a.material.opacity = (i === me ? 0.29 : 0.16) * (1 - t);
  });

  if (cue?.kind === "ward") {
    showWaves(x, z, c, "ward", true);
    sparks(x, 0.28, z, c, 9, 0.73);
  } else if (big) {
    waveImpact(e, c, cue?.kind ?? k);
  } else {
    if (ko) {
      scatter(x, z, 0xff_b8_69, "hit", 1.23);
    }

    sparks(x, 1, z, c, ko ? 12 : 4, 0.7);
    showWaves(x, z, c, k, ko);
  }
};

const dustGeo = new T.BufferGeometry();

dustGeo.setAttribute(
  "position",
  new T.Float32BufferAttribute(
    Array.from({ length: 430 }, () => [(r() - 0.5) * 41, r() * 10, (r() - 0.5) * 41]).flat(),
    3,
  ),
);

const dust = new T.Points(
  dustGeo,
  new T.PointsMaterial({
    map: tex,
    color: 0xff_b6_61,
    size: 0.17,
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  }),
);

scene.add(dust);

let slow = 0;
let last = 0;

export const reset = () => {
  last = 0;
  eclipse = 0;
  flareLight.intensity = 0;
  shake = 0;
  kick.setScalar(0);
  recentHits.clear();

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

const charge = (parent: T.Group, mark: Game["marks"][number], c: number) => {
  const body = new T.Group();
  parent.add(body);
  const meteor = mark.duration > 1;
  const halo = glow(c, meteor ? 5 : 3, body);
  halo.material.opacity = 0.75;

  const fire = meteor ? streamers(body, c, 8, 1) : null;
  const orbit = mark.pull ? accretion(body) : null;

  if (meteor) {
    mesh(new T.IcosahedronGeometry(1.21, 3), molten(), body);

    for (let j = 0; j < 7; j += 1) {
      const ember = glow(c, 3.7 - j * 0.38, body);
      ember.position.y = 0.72 * j;
      ember.material.opacity = 0.56 - 0.069 * j;
    }
  } else if (mark.pull) {
    mesh(new T.SphereGeometry(0.82, 40, 24), flat(0x02_01_08), body);
    const horizon = mesh(new T.SphereGeometry(0.85, 40, 24), flat(0xff_e0_ce), body);
    horizon.material.side = T.BackSide;
    halo.material.opacity = 0.44;
  } else {
    const spear = mesh(new T.OctahedronGeometry(0.15), flat(0xff_ff_ff), body);
    spear.scale.y = 26;
  }

  const center = new vec();

  return (life: number, t: number) => {
    body.rotation.y = mark.pull ? 0 : t * 6;

    if (fire) {
      fire.age.value = t;
    }

    if (orbit) {
      orbit.value = t;
    }

    if (meteor) {
      body.position.set(-life * 4, 1 + life * life * 11, life * 2);
    } else if (mark.pull) {
      body.position.y = 1.64;
    } else {
      body.position.y = 4 + life * 4;
    }

    center.addVectors(parent.position, body.position);
    const size = mark.pull ? 1.46 - life * 0.72 : 1;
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
  sparks(x, y, z, c, 8, 0.62);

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

const makeSpell = (q: Spell, caster: Fighter) => {
  const o = new T.Group();
  const spells = spellsFor(caster.kit);

  const c =
    ("vx" in q ? spells[0].color : spells.find((v) => v.radius === q.radius)?.color) ??
    at(color, q.i);

  scene.add(o);

  if ("vx" in q) {
    const altitude = jumpHeight(caster.air, caster.airStart);
    const style = q.kind ?? "flare";
    const lance = style === "lance";
    const wind = style === "gale";
    const size = style === "salvo" ? 0.42 : 0.62;
    const pool = spill(o, c, 1.62, -1.094);
    pool.scale.y = 1.6;

    const core = mesh(
      geo,
      new T.ShaderMaterial({
        uniforms: { tint: { value: new T.Color(c) } },
        vertexShader: `varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec3 v;uniform vec3 tint;
      void main(){
        float shine=pow(max(0.,1.-abs(v.x*.53+v.y*.87-.14)),6.);
        gl_FragColor=vec4(mix(tint*tint,vec3(1.),shine+.17),1.);
        #include <colorspace_fragment>
      }`,
      }),
      o,
    );

    core.scale.set(wind ? 0.065 : size * 0.21, lance ? 0.054 : size * 0.23, lance ? 0.65 : 0.27);
    const aura = glow(c, style === "salvo" ? 1.65 : 2.34, o);
    aura.material.opacity = 0.52;
    const tailFlow = streamers(o, c, 0, 4.7, style);

    o.rotation.order = "YXZ";

    return {
      o,
      owner: q.i,
      finish() {
        if (wind) {
          core.visible = false;
          aura.visible = false;
          pool.visible = false;
          dissipate(o, tailFlow.opacity, c);
        } else {
          remove(o);
        }
      },
      draw(shot: Spell, t: number) {
        if (!("vx" in shot)) {
          return;
        }

        core.rotation.z = t * 9;
        const descent = altitude * (1 - T.MathUtils.smoothstep(1.65 - shot.life, 0, 0.122));
        o.position.set(shot.x, 1.12 + descent, shot.z);
        pool.position.y = -1.094 - descent;
        o.rotation.y = Math.atan2(shot.vx, shot.vz);
        tailFlow.age.value = t;
        tailFlow.extent.value = Math.min(
          4.7,
          Math.max(0, 1.65 - shot.life) * Math.hypot(shot.vx, shot.vz),
        );

        if (r() < 0.45) {
          sparks(shot.x, 1 + descent, shot.z, c, 1, 0.22);
        }
      },
    };
  }

  const outline = ring(0xff_e9_cd);
  const timer = ring(c, 0.042);
  o.add(outline, timer);
  outline.scale.setScalar(q.radius);

  const disc = mesh(
    new T.CircleGeometry(q.radius, 80),
    new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.28, depthWrite: false }),
    o,
  );

  disc.rotation.x = -PI / 2;
  const windup = charge(o, q, c);

  return {
    o,
    owner: q.i,
    finish: () => {
      remove(o);
    },
    draw(mark: Spell, t: number) {
      o.position.set(mark.x, 0.045, mark.z);

      if ("vx" in mark) {
        return;
      }

      windup(mark.life / mark.duration, t);
      timer.scale.setScalar((mark.radius * mark.life) / mark.duration);
      disc.material.opacity = 0.2 + 0.1 * sin(t * 25) + 0.21 * (1 - mark.life / mark.duration);
    },
  };
};

const objects = new Map<number, ReturnType<typeof makeSpell>>();

const showSpells = (s: Game, t: number) => {
  const live = new Set<number>();

  for (const q of [...s.shots, ...s.marks]) {
    live.add(q.id);
    let spell = objects.get(q.id);

    if (!spell || spell.owner !== q.i) {
      if (spell) {
        remove(spell.o);
      }

      spell = makeSpell(q, at(s.p, q.i));
      objects.set(q.id, spell);
    }

    spell.draw(q, t);
  }

  for (const [id, spell] of objects) {
    if (!live.has(id)) {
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
  floor.material.color.setHex(0xad_a1_bb).multiplyScalar(1 - 0.48 * eclipse);
  preview(a, camera, t, player.h > 0 && (s.phase === "fight" || s.phase === "ready"), s.coverHp);
  shake *= Math.exp(-dt * 12);
  dome.position.set(cam.position.x, 1, cam.position.z);
  cam.updateMatrixWorld();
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
  bounds = panels.flatMap((panel) => (panel ? [panel.getBoundingClientRect()] : []));

  edge.scale.setScalar(s.r);
  floor.scale.setScalar(s.r);
  lavaTime.value = t;

  for (const [i, [o, h]] of shards.entries()) {
    o.position.y = h + sin(t + i) * 0.42;
    o.rotation.y += dt * 0.14;
  }

  for (const [i, aura] of s.p.entries()) {
    at(units, i).prepare(aura.kit);
  }

  for (const e of s.events) {
    if (e.id > last) {
      last = e.id;

      if (s.t - e.t > 0.5) {
        continue;
      }

      burst(e, me, at(s.p, e.i));

      const volume =
        e.i === me ? 1 : Math.max(0.075, 0.58 - Math.hypot(e.x - a.x, e.z - a.z) * 0.032);

      sound(e.k, volume, Math.hypot(e.pushX ?? 0, e.pushZ ?? 0));
    }
  }

  for (const [i, o] of units.entries()) {
    o.draw(s.p[i], dt, t, follow, s.coverHp, a);
  }

  showSpells(s, t);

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

  if (dt > 0.06) {
    slow += 1;
  }

  if (dt > 0.06 && slow % 6 === 0) {
    const ratio = renderer.getPixelRatio();
    const target = Math.max((mobile ? 720 : 960) / innerWidth, ratio * 0.8);

    if (target < ratio) {
      renderer.setPixelRatio(target);
    }
  }

  dust.rotation.y = t * 0.04;
  dust.position.y = 0.6 * sin(t * 0.83);
  reflect();
  renderer.render(scene, cam);
};

const studio = new T.Scene();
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
  const tint = Number.parseInt(heroFor(hero * 3).color.slice(1), 16);
  let actor = models.get(hero);

  if (!actor) {
    actor = fighter(studio, tint, glow, hero);
    models.set(hero, actor);
  }

  for (const [id, figure] of models) {
    figure.root.visible = id === hero;
  }

  const figure = actor;
  orbit.material.color.setHex(tint);
  backlight.material.color.setHex(tint);
  let angle = -0.3;
  let zoom = false;
  let running = false;
  let lastTime = performance.now();
  const abort = new AbortController();
  const { signal } = abort;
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

      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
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
  dialog.querySelector("#castModel")?.addEventListener(
    "click",
    () => {
      figure.play("nova", 1.32);
    },
    { signal },
  );
  let frameId = 0;

  const focus = new T.Vector3();

  const renderModel = (now: number) => {
    const dt = Math.max(0, Math.min(0.1, (now - lastTime) / 1000));
    lastTime = now;
    const padding = Math.max(1, 480 / innerHeight);
    const height = zoom ? Math.max(0.37, 0.235 / cam.aspect) * padding : 1.65 * padding;
    const width = height * cam.aspect;
    Object.assign(lens, { left: -width, right: width, top: height, bottom: -height });
    lens.position.set(0, 1.65, 5);
    lens.rotation.x = zoom ? 0 : -0.14;
    lens.updateProjectionMatrix();
    model.dz = running ? 5.6 : 0;
    model.fx = sin(angle);
    model.fz = cos(angle);
    model.dx = model.dz * model.fx;
    model.dz *= model.fz;
    figure.draw(model, dt, now / 1000);

    if (zoom) {
      figure.head.getWorldPosition(focus);
      lens.position.set(focus.x, focus.y - 0.045, 5);
    }

    renderer.render(studio, lens);
    frameId = requestAnimationFrame(renderModel);
  };

  dialog.addEventListener(
    "close",
    () => {
      abort.abort();
      cancelAnimationFrame(frameId);
      origin.prepend(display);
      dialog.remove();
    },
    { once: true },
  );
  frameId = requestAnimationFrame(renderModel);
};
