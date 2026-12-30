import * as THREE from "three";
import {
  BASES,
  CELL,
  GRID,
  WORLD,
  TREE_CLUSTERS,
  TOWERS,
  NEUTRAL_CAMPS,
  isLandCell,
  isHighCell,
  lanePath,
} from "../data/map.ts";
import type { Vec2 } from "../sim/math.ts";
import { guardianSpot } from "../data/siege.ts";

const { width: W, height: H } = WORLD;
const TAU = Math.PI * 2;

const canvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  if (!ctx) {
    throw new Error("Failed to create terrain canvas");
  }

  return ctx;
};

export const paintField = (rng: () => number) => {
  const ctx = canvas(W * 0.75, H * 0.75);
  ctx.scale(0.75, 0.75);
  const pick = (a: string[]) => a[Math.floor(rng() * a.length)] ?? "#ffffff";

  const wash = (x: number, z: number, r: number, c: string) => {
    const g = ctx.createRadialGradient(x, z, 0, x, z, r);
    g.addColorStop(0, c);
    g.addColorStop(1, `${c.slice(0, 7)}00`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, z - r, r * 2, r * 2);
  };

  const stroke = (c: string, w: number) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.stroke();
  };

  const ring = (radius: number, c: string, w: number) => {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    stroke(c, w);
  };

  const disk = (radius: number, c: string) => {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.fillStyle = c;
    ctx.fill();
  };

  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.fillStyle = "#76a447";
  ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 1350; i += 1) {
    wash(
      rng() * W,
      rng() * H,
      40 + rng() * 240,
      pick(["#17594b70", "#b1c24188", "#30705573", "#bdce5780"]),
    );
  }

  for (let i = 0; i < 35_000; i += 1) {
    const x = rng() * W;
    const y = rng() * H;
    ctx.fillStyle = pick(["#effb6016", "#2258421e", "#f6de641a", "#346b4017"]);
    ctx.beginPath();
    ctx.ellipse(x, y, rng() * 25 + 2, rng() * 11 + 1, rng() - 0.5, 0, TAU);
    ctx.fill();
  }

  for (let i = 0; i < 14_000; i += 1) {
    const x = rng() * W;
    const y = rng() * H;
    ctx.fillStyle = pick(["#ffdb5f40", "#25504b36", "#e6f28050"]);

    for (let j = 0; j < 3; j += 1) {
      const xx = x + rng() * 16;
      const yy = y + rng() * 8;
      ctx.beginPath();
      ctx.moveTo(xx, yy);
      ctx.lineTo(xx + 3, yy - 3 - rng() * 4);
      ctx.lineTo(xx + 4, yy + 1);
      ctx.fill();
    }
  }

  const road = (nodes: Vec2[], width: number) => {
    ctx.beginPath();

    if (!nodes[0]) {
      return;
    }

    ctx.moveTo(nodes[0].x, nodes[0].y);

    for (const { x, y } of nodes) {
      ctx.lineTo(x, y);
    }

    for (const [c, s] of [
      ["#96984353", 1.68],
      ["#d6b46066", 1.44],
      ["#bb904e90", 1.23],
      ["#b48954", 1],
      ["#c69860", 0.95],
      ["#d7ae73", 0.8],
    ] as const) {
      stroke(c, width * s);
    }

    const colors = ["#b3956d", "#c7b38e", "#dac699", "#c7ab7f", "#e4c693", "#c79f72"];

    for (let k = 1; k < nodes.length; k += 1) {
      const a = nodes[k - 1];
      const b = nodes[k];

      if (!a || !b) {
        continue;
      }

      const len = Math.hypot(b.x - a.x, b.y - a.y);
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));

      for (let i = 0; i < len; i += 5) {
        const d = (rng() - 0.5) * width * 1.5;
        ctx.fillStyle = pick(["#85623277", "#f6d88d85", "#7d863e86"]);
        ctx.beginPath();
        ctx.ellipse(i, d, 2 + rng() * 12, 2 + rng() * 5, 0, 0, TAU);
        ctx.fill();
      }

      for (let j = -2; j <= 2; j += 1) {
        const size = width / 5;

        for (let i = 0; i < len;) {
          const l = size * (1 + rng() * 0.9);

          if (rng() > 0.1 + 0.16 * Math.abs(j)) {
            ctx.save();
            ctx.translate(i, j * size + rng() * 4 - 2);
            ctx.rotate(0.18 * rng() - 0.09);
            ctx.beginPath();
            ctx.roundRect(0, -size * 0.44, l - 2, size * 0.87, 3 + rng() * 4);
            stroke("#92683f9c", 3);
            ctx.fillStyle = pick(colors);
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(4, -size * 0.38);
            ctx.lineTo(l - 7, -size * 0.38);
            stroke("#ffecb4ae", 2);
            ctx.restore();
          }

          i += l;
        }
      }

      ctx.restore();
    }
  };

  road(
    [
      { x: 750, y: 1536 },
      { x: 1270, y: 1540 },
      { x: 2048, y: 1536 },
      { x: 2826, y: 1540 },
      { x: 3346, y: 1536 },
    ],
    76,
  );

  for (const lane of ["top", "bottom"] as const) {
    road([guardianSpot("radiant"), ...lanePath(lane, "radiant"), guardianSpot("dire")], 130);
  }

  const plaza = (x: number, y: number, r: number, blue: boolean) => {
    ctx.save();
    ctx.translate(x, y);
    const ink = blue ? "#445365" : "#664754";

    const stone = blue
      ? ["#789091", "#7d9496", "#75878d", "#879892", "#95a59d"]
      : ["#9b7270", "#8b686a", "#a47674", "#b28479", "#8c6263"];

    const trim = "#ebc779";
    wash(0, 0, r * 1.33, "#322338bd");
    disk(r, ink);
    const count = Math.round(r / 36);
    const size = r / count;

    for (let j = 1; j <= count; j += 1) {
      const n = j * 6;

      for (let k = 0; k < n; k += 1) {
        const a = ((k + j * 0.5) * TAU) / n;
        const b = a + TAU / n;
        ctx.beginPath();
        ctx.arc(0, 0, j * size - 1, a, b);
        ctx.arc(0, 0, (j - 1) * size + 1, b, a, true);
        ctx.closePath();
        ctx.fillStyle = pick(stone);
        ctx.fill();
        stroke(`${ink}b0`, 1.6);
        ctx.beginPath();
        ctx.arc(0, 0, j * size - 3, a + 0.014, b - 0.014);
        stroke("#fbebbe50", 1.5);
      }
    }

    ring(r - 8, ink, 9);
    ring(r - 8, trim, 3);
    ring(r - 16, trim, 1.5);
    ring(r * 0.64, ink, 5);
    ring(r * 0.64, trim, 2);
    ring(r * 0.32, trim, 2);

    for (let k = 0; k < 8; k += 1) {
      ctx.rotate(Math.PI / 4);
      const h = r * (k % 2 === 0 ? 0.86 : 0.65);
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(-0.12 * r, r * 0.23);
      ctx.lineTo(0, r * 0.09);
      ctx.lineTo(0.12 * r, r * 0.23);
      ctx.closePath();
      ctx.fillStyle = `${ink}70`;
      ctx.fill();
      stroke(trim, 2);
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, r * 0.09);
      stroke(trim, 1);
      ctx.save();
      ctx.translate(0, r - 10);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = ink;
      ctx.fillRect(-7, -7, 14, 14);
      ctx.fillStyle = trim;
      ctx.fillRect(-4, -4, 8, 8);
      ctx.restore();
    }

    wash(8, -8, r * 0.96, "#100d33c0");
    disk(r * 0.13, ink);
    ring(r * 0.13, trim, 2);
    ctx.restore();
  };

  for (const t of TOWERS) {
    plaza(t.x, t.y, 91, t.team === "radiant");
  }

  for (const b of Object.values(BASES)) {
    plaza(b.ancient.x, b.ancient.y, 151, b.team === "radiant");
    const gate = guardianSpot(b.team);
    ctx.save();
    ctx.beginPath();
    ctx.rect(b.team === "radiant" ? 10 * CELL : 0, 0, W - 10 * CELL, H);
    ctx.clip();
    plaza(gate.x, gate.y, 211, b.team === "radiant");
    ctx.restore();
    ctx.save();
    ctx.translate(b.fountain.x, b.fountain.y);
    const color = b.team === "radiant" ? "#4affea" : "#ffb058";
    wash(0, 0, b.fountainRadius, `${color}63`);
    ring(b.fountainRadius, `${color}7c`, 3);

    for (let k = 0; k < 48; k += 1) {
      ctx.rotate(TAU / 48);
      ctx.fillStyle = `${color}a0`;
      ctx.fillRect(-1, b.fountainRadius - 11, 2, 7);
    }

    ctx.restore();
  }

  for (const camp of NEUTRAL_CAMPS) {
    if (camp.kind === "boss") {
      plaza(camp.x, camp.y, 173, false);
    } else {
      wash(camp.x, camp.y, 142, "#925937a5");
    }
  }

  for (const grove of TREE_CLUSTERS) {
    wash(grove.x, grove.y, grove.r * 1.5, "#10233af0");
  }

  for (let i = 0; i < GRID.cols; i += 1) {
    for (let j = 0; j < GRID.rows; j += 1) {
      if (!isLandCell(i, j)) {
        continue;
      }

      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        if (isHighCell(i + dx, j + dz) && !isHighCell(i, j)) {
          wash((i + 0.5 + dx * 0.23) * CELL, (j + 0.5 + dz * 0.23) * CELL, 90, "#241d3466");
        }
      }
    }
  }

  const texture = new THREE.CanvasTexture(ctx.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  return texture;
};

const shoreline = () => {
  const w = W / 4;
  const h = H / 4;
  const data = new Uint8Array(w * h);
  data.fill(255);

  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < w; i += 1) {
      if (isLandCell(Math.floor((i * 4) / CELL), Math.floor((j * 4) / CELL))) {
        data[i + j * w] = 0;
      }
    }
  }

  for (const s of [1, -1]) {
    for (let n = 0; n < data.length; n += 1) {
      const i = s === 1 ? n : data.length - 1 - n;
      data[i] = Math.min(
        data[i] ?? 255,
        4 + (data[i - s] ?? 255),
        4 + (data[i - w * s] ?? 255),
        6 + (data[i - w * s - 1] ?? 255),
        6 + (data[i - w * s + 1] ?? 255),
      );
    }
  }

  const texture = new THREE.DataTexture(data, w, h, THREE.RedFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  return texture;
};

export const paintWater = (scene: THREE.Scene) => {
  const clock = { value: 0 };

  const water = {
    clock,
    coast: { value: shoreline() },
    size: { value: new THREE.Vector2(W, H) },
    haze: { value: new THREE.Color() },
    far: { value: new THREE.Vector2() },
    light: { value: 1 },
  };

  const material = new THREE.ShaderMaterial({
    fragmentShader: `
 uniform sampler2D coast;
 uniform float clock;
 uniform vec2 size;
 uniform vec3 haze;
 uniform vec2 far;
 uniform float light;
 varying vec2 pos;
 varying float dist;
 float wave(vec2 p,float t){
  return sin(p.x+t+sin(p.y+t*.67))*.5+sin(p.y*1.75-t+sin(p.x-t))*.5;
 }
 void main(){
  float t=clock*.8;
  vec2 p=pos*vec2(.033,.073);
  float ripples=wave(p,t);
  float shore=texture2D(coast,pos/size).r*255.+length(pos-clamp(pos,vec2(0.),size));
  float d=shore+ripples*5.+wave(p*.5,t)*6.;
  vec3 color=mix(vec3(.086,.676,.561),vec3(.011,.153,.284),smoothstep(10.,260.,d));
  color+=wave(p*.27,t*.41)*.037+wave(p*.69,t*.6)*.018;
  float foam=1.-smoothstep(18.,26.,d);
  foam+=.7*(1.-smoothstep(1.,4.,abs(d-38.-sin(t*2.)*6.)))*smoothstep(-.8,.3,ripples);
  float shine=smoothstep(.81,.94,wave(p*vec2(1.,2.7)+.85*wave(p*.56,t),t*1.3))*smoothstep(-.4,.7,ripples);
  color=mix(color,vec3(.69,1.,.89),clamp(foam+.48*shine,0.,1.));
  color*=light;
  color=mix(color,haze,far.y>0.?smoothstep(far.x,far.y,dist):0.);
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
 }
 `,
    uniforms: water,
    vertexShader: `
 varying vec2 pos;
 varying float dist;
 void main(){
  vec4 world=modelMatrix*vec4(position,1.);
  pos=world.xz;
  vec4 seen=viewMatrix*world;
  dist=-seen.z;
  gl_Position=projectionMatrix*seen;
 }
 `,
  });

  const plane = new THREE.Mesh(new THREE.PlaneGeometry(W * 8, H * 8), material);
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(W / 2, -39, H / 2);
  scene.add(plane);

  return water;
};
