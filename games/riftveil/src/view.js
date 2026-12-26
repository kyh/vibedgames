import { fighter, palette } from "./regalia";
import { asset } from "./asset";
import * as T from "three";

const { sin, cos, random: r, PI } = Math,
  color = palette,
  vec = T.Vector3;
const renderer = new T.WebGLRenderer({
  canvas: document.querySelector("#world"),
  antialias: true,
});
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(56, 1, 0.05, 175);
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6, 1500 / innerWidth));
  renderer.setSize(innerWidth, innerHeight, false);
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
}
resize();
addEventListener("resize", resize);
function mesh(g, m, parent = scene) {
  let a = new T.Mesh(g, m);
  parent.add(a);
  return a;
}
function flat(c) {
  return new T.MeshBasicMaterial({ color: c, side: T.DoubleSide });
}
async function texture(name) {
  let m = await new T.TextureLoader().loadAsync(asset(name + ".png"));
  m.colorSpace = T.SRGBColorSpace;
  m.anisotropy = 8;
  return m;
}
const [sky, stone] = await Promise.all([texture("sky"), texture("floor")]);
scene.fog = new T.FogExp2(0x518899, 0.022);
const dome = mesh(
  new T.CylinderGeometry(70, 70, 64, 96, 1, true),
  new T.MeshBasicMaterial({ map: sky, side: T.BackSide, fog: false }),
);
sky.wrapS = T.MirroredRepeatWrapping;
sky.repeat.set(-2, 1);
sky.offset.x = 1.5;
const floor = mesh(
  new T.CircleGeometry(1, 160),
  new T.MeshStandardMaterial({ map: stone, bumpMap: stone, bumpScale: 0.15, roughness: 0.82 }),
);
floor.rotation.x = -PI / 2;
const lava = mesh(
  new T.PlaneGeometry(105, 105),
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { t: { value: 0 } },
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
scene.add(new T.HemisphereLight(0xc6eaff, 0xba7491, 1.7));
let key = new T.DirectionalLight(0xffebd4, 2.1);
key.position.set(6, 8, 3);
scene.add(key);
let rim = new T.DirectionalLight(0x80eaff, 1.7);
rim.position.set(0, 4, -8);
scene.add(rim);
function ring(c, y = 0.03) {
  let a = mesh(new T.RingGeometry(0.97, 1, 100), flat(c));
  a.rotation.x = -PI / 2;
  a.position.y = y;
  return a;
}
const edge = ring(0xffd48c);
let canvas = document.createElement("canvas");
canvas.width = canvas.height = 128;
let ctx = canvas.getContext("2d"),
  g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
for (const [t, a] of [
  [0, 1],
  [0.13, 0.8],
  [0.4, 0.25],
  [1, 0],
])
  g.addColorStop(t, "rgba(255,255,255," + a + ")");
ctx.fillStyle = g;
ctx.fillRect(0, 0, 128, 128);
let tex = new T.CanvasTexture(canvas);
function glow(c, size, parent = scene) {
  let a = new T.Sprite(
    new T.SpriteMaterial({ map: tex, color: c, blending: T.AdditiveBlending, depthWrite: false }),
  );
  a.scale.setScalar(size);
  parent.add(a);
  return a;
}
let rock = new T.MeshStandardMaterial({ map: stone, color: 0x646f84, flatShading: true }),
  shards = [];
let geo = new T.IcosahedronGeometry(1);
for (let j = 0; j < 100; j++) {
  let ang = j * 2.4,
    L = 32 + r() * 19,
    h = r() * 12,
    sz = 0.2 + r() ** 3 * 2.5;
  let a = mesh(geo, rock);
  a.position.set(sin(ang) * L, h, cos(ang) * L);
  a.scale.set(sz, sz * 1.6, sz);
  a.rotation.set(r() * 2, r() * 3, r());
  shards.push([a, h]);
}
for (let j = 0; j < 16; j++) {
  let ang = ((j + 0.5) * PI) / 8,
    L = 24 + r() * 6,
    h = 3 + r() * 6,
    base = new T.Group();
  base.rotation.z = (r() - 0.5) * 0.32;
  base.position.set(sin(ang) * L, 0, cos(ang) * L);
  scene.add(base);
  base.rotation.y = ang;
  let a = mesh(new T.CylinderGeometry(0.67, 1.25, h, 7), rock, base);
  a.position.y = h / 2;
  for (let y of [h - 1, h - 0.7, h])
    mesh(new T.CylinderGeometry(1.1, 1.1, 0.09, 5), flat(0xae8655), base).position.y = y;
  mesh(new T.OctahedronGeometry(0.4), flat(0x91ffff), base).position.y = h + 1;
  glow(0x13ebff, 4, base).position.y = h + 1;
}
const units = palette.map((c, i) => {
  const avatar = fighter(scene, i, glow);
  const base = ring(c),
    shadow = mesh(
      new T.PlaneGeometry(2.6, 1.6),
      new T.MeshBasicMaterial({ map: tex, color: 0, transparent: true, depthWrite: false }),
    );
  shadow.rotation.x = -PI / 2;
  const tag = document.createElement("div");
  tag.className = "enemy";
  document.querySelector("#hud").append(tag);
  tag.style.color = "#" + new T.Color(c).getHexString();
  return {
    play: avatar.play,
    draw(a, dt, t, follow, target) {
      const visible = a.h > 0;
      avatar.root.visible = base.visible = shadow.visible = visible;
      if (visible) {
        avatar.draw(a, dt, t);
        base.position.set(a.x, 0.025, a.z);
        base.scale.setScalar(0.67);
        shadow.position.set(a.x, 0.018, a.z);
      }
      const p = new vec(a.x, 2.19, a.z).project(cam);
      tag.hidden =
        !visible || follow === i || p.z > 1 || p.z < 0 || Math.abs(p.x) > 1 || p.y > 0.73;
      if (!tag.hidden) {
        tag.style.top = (1 - p.y) * 50 + "%";
        tag.style.left = (1 + p.x) * 50 + "%";
        tag.textContent = (target === i ? "▼ " : "") + (i + 1);
        tag.style.setProperty("--hp", a.h + "%");
      }
    },
  };
});
const fx = [],
  objects = new Map(),
  ball = new T.SphereGeometry(0.23, 16, 12);
function effect(a, d, fn) {
  fx.push({ a, d, fn, t: 0 });
}
function remove(a) {
  scene.remove(a);
  a.traverse((m) => {
    m.material?.dispose();
    if (m.geometry && m.geometry !== ball && m.geometry !== geo) m.geometry.dispose();
  });
}
function sparks(x, y, z, c, count, v = 1) {
  for (let j = 0; j < count; j++) {
    let a = mesh(geo, flat(j % 3 ? c : 0xffffff)),
      ang = r() * 7,
      l = r() * v * 3,
      h = r() * v * 3;
    a.rotation.set(r() * 5, r() * 5, r() * 5);
    effect(a, 0.22 + r() * 0.46, (k) => {
      a.position.set(x + cos(ang) * l * k, y + h * k - 2 * k * k, z + sin(ang) * l * k);
      a.scale.set(0.035, 0.19, 0.035).multiplyScalar(1 - k);
    });
  }
}
// Paired tapered filaments orbit the projectile, aligned to its direction.
function helix(o, c) {
  for (let side of [-1, 1]) {
    const pts = Array.from({ length: 26 }, (_, j) => {
      const u = j / 25,
        rad = (0.1 + 0.32 * sin(PI * u)) * side;
      return new vec(cos(u * 10) * rad, sin(u * 10) * rad, 0.19 - u * 2.8);
    });
    const trail = mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 32, 0.036, 5), flat(c), o);
    trail.material.blending = T.AdditiveBlending;
    trail.material.transparent = true;
    trail.material.depthWrite = false;
  }
}
let shake = 0;
function burst(e, me) {
  let { x, z, k, i } = e,
    c = color[i],
    hit = k === "hit" || k === "ko",
    big = k === "strike" || k === "nova";
  if (k !== "strike" && k !== "ko" && k !== "return")
    units[i].play(k, k === "hit" ? 0.24 : k === "dash" ? 0.25 : 0.52);
  if (k === "return" || k === "flare" || k === "nova") {
    let seal = new T.Group();
    scene.add(seal);
    seal.position.set(x, 1.18, z);
    seal.lookAt(cam.position);
    for (let j = 0; j < 4; j++) {
      let band = mesh(new T.RingGeometry(0.975, 1, j < 2 ? 64 : 4), flat(c), seal);
      band.scale.setScalar([1, 0.81, 0.925, 0.925][j]);
      band.rotation.z = j * 0.8;
      band.material.transparent = true;
      band.material.blending = T.AdditiveBlending;
      band.material.depthWrite = false;
    }
    effect(seal, k === "flare" ? 0.32 : 0.6, (t) => {
      seal.scale.setScalar((k === "flare" ? 0.86 : 1.6) * Math.sqrt(t));
      seal.rotation.z = t * 1.2;
      seal.children.forEach((a) => (a.material.opacity = 1 - t));
    });
  }
  if ((hit || big) && i === me) shake = 0.11;
  let a = glow(hit ? 0xffb869 : c, 5);
  a.position.set(x, 1, z);
  effect(a, 0.38, (t) => {
    a.scale.setScalar((big ? 7 : 3.8) * (1 - t));
    a.material.opacity = (i === me ? 0.67 : 0.39) * (1 - t);
  });
  sparks(x, 1, z, c, big ? 22 : hit ? 12 : 4, big ? 1.7 : 0.7);
  if (k === "dash" || big) {
    for (let j = 0; j < 3; j++) {
      const arc = ring(c);
      arc.material.transparent = true;
      arc.position.set(x, 0.28 + j * 0.38, z);
      effect(arc, 0.35 + j * 0.08, (t) => {
        arc.scale.setScalar((k === "nova" ? 5 : k === "strike" ? 3.25 : 1.3) * Math.sqrt(t));
        arc.position.y += 0.018;
        arc.material.opacity = (1 - t) * 0.7;
      });
    }
  }
  if (big || hit) {
    let wave = ring(c, 0.15);
    wave.position.set(x, 0.13, z);
    wave.material.transparent = true;
    effect(wave, 0.42, (t) => {
      wave.scale.setScalar((k === "nova" ? 5 : k === "strike" ? 3.25 : 1.8) * (1 - (1 - t) ** 3));
      wave.material.opacity = 1 - t;
    });
  }
  if (k === "strike") {
    for (let j = 0; j < 6; j++) {
      let pts = [new vec(x, 0, z)];
      for (let h = 1; h <= 18; h++)
        pts.push(new vec(x + (r() - 0.5) * 1.4, h, z + (r() - 0.5) * 1.4));
      let bolt = mesh(
        new T.TubeGeometry(new T.CatmullRomCurve3(pts), 50, j ? 0.04 : 0.15, 5),
        flat(j ? c : 0xffffff),
      );
      bolt.material.transparent = true;
      effect(bolt, 0.43, (t) => (bolt.material.opacity = (1 - t) * (0.6 + r())));
    }
  }
}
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
    color: 0xffd186,
    size: 0.115,
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  }),
);
scene.add(dust);
let slow = 0,
  last = 0,
  angle = 0,
  prevRound = 0;
export function reset() {
  last = prevRound = 0;
  for (let o of fx) remove(o.a);
  fx.length = 0;
}
export function draw(s, me, t, dt, sound) {
  const follow = s.p[me].h ? me : Math.max(0, s.p[me].target);
  let a = s.p[follow],
    b = s.p[a.target] ?? { x: a.x + a.fx, z: a.z + a.fz },
    yaw = Math.atan2(b.x - a.x, a.z - b.z);
  if (prevRound !== s.round || s.phase === "ready") {
    angle = yaw;
    prevRound = s.round;
  }
  angle += Math.atan2(sin(yaw - angle), cos(yaw - angle)) * (1 - Math.exp(-dt * 15));
  let X = sin(angle),
    Z = -cos(angle),
    near = Math.max(0, 1 - Math.hypot(a.x - b.x, a.z - b.z) / 9),
    back = 5.5 + near * 1.6 + (cam.aspect < 1 ? 1 : 0);
  cam.position.set(
    a.x - X * back - Z * 2.35,
    3.15 + near * 2.8 + shake * r(),
    a.z - Z * back + X * 2.35,
  );
  cam.lookAt(a.x + X * 4 + shake * r(), 0.55, a.z + Z * 4);
  shake *= Math.exp(-dt * 12);
  dome.position.set(cam.position.x, 1, cam.position.z);
  cam.updateMatrixWorld();
  edge.scale.setScalar(s.r);
  floor.scale.setScalar(s.r);
  lava.material.uniforms.t.value = t;
  shards.forEach(([o, h], i) => {
    o.position.y = h + sin(t + i) * 0.42;
    o.rotation.y += dt * 0.14;
  });
  for (let e of s.events)
    if (e.id > last) {
      last = e.id;
      burst(e, me);
      sound(e.k, e.i === me ? 1 : Math.max(0.075, 0.58 - Math.hypot(e.x - a.x, e.z - a.z) * 0.032));
    }
  units.forEach((o, i) => o.draw(s.p[i], dt, t, follow, a.target));
  let live = new Set();
  for (let q of [...s.shots, ...s.marks]) {
    live.add(q.id);
    let o = objects.get(q.id),
      c = color[q.i];
    if (o && o.userData.owner !== q.i) {
      remove(o);
      o = null;
    }
    if (!o) {
      o = new T.Group();
      o.userData.owner = q.i;
      objects.set(q.id, o);
      scene.add(o);
      if (q.vx !== undefined) {
        mesh(ball, flat(0xffffff), o);
        glow(c, 2.7, o).material.opacity = 0.66;
        helix(o, c);
        for (let j = 1; j < 8; j++) {
          let tail = glow(c, 1.25 - j * 0.08, o);
          tail.material.opacity = 0.56;
          tail.position.z = -j * 0.17;
        }
      } else {
        for (let j = 0; j < 2; j++) {
          let m = ring(c);
          o.add(m);
          m.scale.setScalar(3.25);
        }
        let disc = mesh(
          new T.CircleGeometry(3.25, 80),
          new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.28 }),
          o,
        );
        disc.rotation.x = -PI / 2;
      }
    }
    o.position.set(q.x, q.vx !== undefined ? 1.12 : 0.045, q.z);
    if (q.vx !== undefined) {
      o.rotation.order = "YXZ";
      o.rotation.y = Math.atan2(q.vx, q.vz);
      o.rotation.z = t * 13;
      if (r() < 0.45) sparks(q.x, 1, q.z, c, 1, 0.22);
    } else {
      o.children[1].scale.setScalar((3.25 * q.life) / 0.84);
      o.children[2].material.opacity = 0.25 + 0.14 * sin(t * 25);
    }
  }
  for (let [id, o] of objects)
    if (!live.has(id)) {
      remove(o);
      objects.delete(id);
    }
  for (let j = fx.length - 1; j >= 0; j--) {
    let f = fx[j];
    f.t += dt;
    if (f.t >= f.d) {
      remove(f.a);
      fx.splice(j, 1);
    } else f.fn(f.t / f.d);
  }
  if (dt > 0.06 && ++slow % 6 === 0) {
    const ratio = renderer.getPixelRatio();
    const target = Math.max(960 / innerWidth, ratio * 0.8);
    if (target < ratio) renderer.setPixelRatio(target);
  }
  dust.rotation.y = t * 0.04;
  dust.position.y = 0.6 * sin(t * 0.83);
  renderer.render(scene, cam);
  return angle;
}
