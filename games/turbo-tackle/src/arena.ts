import * as THREE from "three";
import type { Team } from "./sim.ts";
import { addBaskets } from "./basketball.ts";
import { addBeach } from "./beach.ts";
import { paintCourt } from "./court.ts";
import type { Sport } from "./sport.ts";
import { GOAL_HALF } from "./sport.ts";
import { enclosure } from "./enclosure.ts";

const blue = { dark: "#163a98", glow: "#75deff", main: "#187bfa", shirt: "#277bee" };
const red = { dark: "#c84924", glow: "#ffb84d", main: "#fe7125", shirt: "#ff802a" };

type Kit = typeof blue;

const ink = "#141931";

const canvas = (width: number, height: number) => {
  const layer = document.createElement("canvas");
  layer.width = width;
  layer.height = height;
  const ctx = layer.getContext("2d");

  if (!ctx) {
    throw new Error("Arena requires a 2D canvas");
  }

  return ctx;
};

const material = (ctx: CanvasRenderingContext2D) => {
  const map = new THREE.CanvasTexture(ctx.canvas);
  map.magFilter = THREE.NearestFilter;
  map.minFilter = THREE.NearestMipmapLinearFilter;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  return new THREE.MeshBasicMaterial({ alphaTest: 0.35, map, side: THREE.DoubleSide });
};

const randomStream = () => {
  let seed = 29;

  return () => {
    seed = (seed * 16_807) % 2_147_483_647;

    return seed / 2_147_483_647;
  };
};

const sunOnGrass = (ctx: CanvasRenderingContext2D) => {
  const light = ctx.createLinearGradient(0, 0, 400, 165);
  light.addColorStop(0, "#28478442");
  light.addColorStop(0.37, "#fff4b303");
  light.addColorStop(0.8, "#fff1a621");
  light.addColorStop(1, "#ffdea93e");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 400, 240);
  ctx.save();
  ctx.transform(1, 0.39, 0, 1, 0, -76);
  ctx.fillStyle = "#182d5936";
  ctx.fillRect(0, -100, 410, 149);
  ctx.fillRect(0, 203, 410, 122);

  for (const side of [0, 1]) {
    const shade = side === 0 ? 48 : 201;
    ctx.fillStyle = "#10264641";
    ctx.fillRect(0, shade, 400, 3);
    ctx.fillStyle = "#11254b22";

    for (let x = 0; x < 400; x += 62) {
      const size = side === 0 ? 18 : -18;
      ctx.fillRect(x, shade, 3, size);
      ctx.fillRect(x - 3, shade + size, 9, 3);
    }
  }

  ctx.restore();
  const edge = ctx.createLinearGradient(379, 0, 401, 0);
  edge.addColorStop(0, "#182b4900");
  edge.addColorStop(1, "#16213961");
  ctx.fillStyle = edge;
  ctx.fillRect(379, 0, 22, 240);
  ctx.fillStyle = "#102a4640";
  ctx.fillRect(354, 102 - GOAL_HALF, 2, 2 * GOAL_HALF + 2);
  ctx.fillRect(356, 102 - GOAL_HALF, 45, 1);
  ctx.beginPath();
  ctx.moveTo(355, 104 + GOAL_HALF);
  ctx.lineTo(400, 118 + GOAL_HALF);
  ctx.lineTo(400, 121 + GOAL_HALF);
  ctx.lineTo(355, 106 + GOAL_HALF);
  ctx.fill();
};

const outerTrack = () => {
  const ctx = canvas(1200, 1200);
  ctx.fillStyle = "#131432";
  ctx.fillRect(0, 0, 1200, 1200);
  ctx.scale(0.5, 0.5);
  ctx.translate(1000, 1080);

  for (let i = 0; i < 26; i += 1) {
    const margin = 5 + 14 * i;
    ctx.globalAlpha = Math.min(1, (26 - i) / 15);
    ctx.strokeStyle = i === 0 ? "#7365bd" : "#222456";
    ctx.lineWidth = i === 0 ? 2 : 9;
    ctx.beginPath();
    ctx.roundRect(-margin, -margin, 400 + 2 * margin, 240 + 2 * margin, 30 + margin);
    ctx.stroke();

    if (i >= 3) {
      ctx.save();
      ctx.strokeStyle = i === 3 ? "#7762bb" : "#42418a";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.lineWidth = i === 3 ? 2.5 : 1.5;
      ctx.setLineDash([i === 3 ? 9 : 3, 18]);
      ctx.lineDashOffset = i * 4;
      ctx.strokeStyle = i === 3 ? "#ffc171" : "#787bad";
      ctx.stroke();
      ctx.restore();
    }
  }

  const track = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), material(ctx));
  track.rotation.x = -Math.PI / 2;
  track.position.set(200, -1, 120);

  return track;
};

const pitch = () => {
  const ctx = canvas(920, 600);
  const random = randomStream();
  ctx.scale(2, 2);
  ctx.translate(30, 30);

  for (const kit of [blue, red]) {
    ctx.fillStyle = kit.main;
    ctx.fillRect(-2, 32, 3, 176);
    ctx.fillRect(28, -2, 172, 3);
    ctx.fillRect(28, 239, 172, 3);
    ctx.fillRect(-19, 118 - GOAL_HALF, 19, 2 * GOAL_HALF + 4);
    ctx.fillStyle = "#38663e";
    ctx.fillRect(-19, 120 - GOAL_HALF, 19, 2 * GOAL_HALF);
    ctx.translate(400, 0);
    ctx.scale(-1, 1);
  }

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, 0, 400, 240, 30);
  ctx.clip();

  for (let x = 0; x < 400; x += 25) {
    ctx.fillStyle = x % 50 ? "#348836" : "#52a544";
    ctx.fillRect(x, 0, 25, 240);
  }

  const glow = ctx.createRadialGradient(200, 120, 5, 200, 120, 218);
  glow.addColorStop(0, "#ccf58b36");
  glow.addColorStop(0.72, "#afeb7603");
  glow.addColorStop(1, "#14462f38");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 400, 240);

  for (let i = 0; i < 26_000; i += 1) {
    ctx.fillStyle = i % 2 ? "#ddff7426" : "#07534239";
    ctx.fillRect(random() * 400, random() * 240, 0.4 + random() * 1.4, 0.55);
  }

  for (let i = 0; i < 4200; i += 1) {
    const x = Math.floor(random() * 800) * 0.5;
    const z = Math.floor(random() * 480) * 0.5;
    ctx.fillStyle = "#02324336";
    ctx.fillRect(x - 0.5, z, 1.5, 0.5);
    ctx.fillStyle = "#daff802c";
    ctx.fillRect(x, z - 0.5, 0.5, 0.5);
    ctx.fillRect(x + 1, z, 0.5, 0.5);
  }

  ctx.strokeStyle = "#05264155";
  ctx.lineWidth = 9;
  ctx.stroke();
  ctx.strokeStyle = "#edffdb";
  ctx.lineWidth = 1.75;
  ctx.beginPath();
  ctx.roundRect(6, 6, 388, 228, 24);
  ctx.moveTo(200, 6);
  ctx.lineTo(200, 234);
  ctx.moveTo(243, 120);
  ctx.arc(200, 120, 43, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.fillStyle = "#e9ffac53";
  ctx.beginPath();
  ctx.moveTo(200, 94);
  ctx.lineTo(183, 122);
  ctx.lineTo(198, 122);
  ctx.lineTo(191, 146);
  ctx.lineTo(217, 117);
  ctx.lineTo(202, 117);
  ctx.lineTo(215, 94);
  ctx.fill();

  for (const kit of [blue, red]) {
    for (let i = 0; i < 3; i += 1) {
      ctx.fillRect(165 + i * 3, 113 + i * 5, 15 - i * 3, 3);
    }

    ctx.fillStyle = `${kit.dark}12`;
    ctx.fillRect(0, 101 - GOAL_HALF, 61, 2 * GOAL_HALF + 38);
    ctx.strokeStyle = "#f7ffec";
    ctx.strokeRect(6, 101 - GOAL_HALF, 55, 2 * GOAL_HALF + 38);
    ctx.strokeRect(6, 113 - GOAL_HALF, 22, 2 * GOAL_HALF + 14);
    ctx.beginPath();
    ctx.arc(46, 120, 24, -0.9, 0.9);
    ctx.stroke();
    ctx.fillStyle = "#f7ffec";
    ctx.fillRect(44.5, 118.5, 3, 3);
    ctx.fillStyle = kit.main;
    ctx.fillRect(0, 119 - GOAL_HALF, 3, 2 * GOAL_HALF + 2);
    ctx.strokeStyle = `${kit.main}c4`;
    ctx.lineWidth = 3.3;
    ctx.beginPath();
    ctx.arc(0, 120, 92, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.lineWidth = 1.75;
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = "#ffffe5cc";
    ctx.beginPath();
    ctx.arc(0, 120, 116, -1.18, 1.18);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.translate(400, 0);
    ctx.scale(-1, 1);
    ctx.fillStyle = "#e9ffac53";
  }

  sunOnGrass(ctx);
  ctx.restore();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(460, 300), material(ctx));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(200, 0, 120);

  return ground;
};

const paintStands = (
  ctx: CanvasRenderingContext2D,
  kit: Kit,
  p: (color: string, x: number, y: number, w: number, h: number) => void,
) => {
  const random = randomStream();

  for (const y of [0, 64]) {
    p(ink, 0, y, 256, 64);
    p(kit.main, 0, y + 1, 256, 5);
    p(kit.glow, 0, y + 1, 256, 2);
    p(kit.dark, 0, y + 44, 256, 18);
    p(kit.main, 0, y + 45, 256, 9);
    p(kit.glow, 0, y + 45, 256, 5);
    p("#ffffff", 0, y + 46, 256, 2);

    for (let i = 0; i < 256; i += 32) {
      p("#04072f", i, y + 54, 2, 10);
    }
  }

  ctx.save();
  ctx.transform(1, 0, -0.2, 1, 6, 0);
  ctx.font = "bold 26px Turbo, monospace";
  ctx.textAlign = "center";
  ctx.fillStyle = kit.glow;
  ctx.fillText("TURBO TACKLE", 128, 36, 234);
  ctx.fillStyle = "#cfdeff";
  ctx.fillText("TURBO TACKLE", 128, 34, 234);
  ctx.restore();

  for (let x = 8; x < 256; x += 48) {
    for (let y = -12; y <= 12; y += 1) {
      p(kit.dark, x + 12 - Math.abs(y), 89 + y, 17, 1);
      p("#eceef4", x + 12 - Math.abs(y), 89 + y, 8, 1);
    }
  }

  p("#243950", 0, 128, 256, 64);
  const shirts = [kit.shirt, kit.main, kit.glow, kit.dark, "#fff2d3"];

  for (let row = 0; row < 6; row += 1) {
    const baseline = 129 + row * 10;
    p("#14223a", 0, baseline + 8, 116, 2);

    for (let x = 1 + (row % 2) * 3; x < 111; x += 9) {
      const y = baseline - Math.floor(random() * 2);
      const shirt = shirts[Math.floor(random() * 7)] ?? kit.main;
      p(kit.dark, x, y + 3, 8, 6);
      p(shirt, x + 1, y + 2, 6, 6);
      p(random() < 0.48 ? "#643332" : "#362235", x + 2, y, 4, 3);
      p(random() < 0.4 ? "#e18e66" : "#ffca8e", x + 3, y + 1, 3, 3);

      if (random() < 0.3) {
        p(kit.glow, x + 7, y - 1, 2, 6);
      }
    }
  }

  const shelter = ctx.createLinearGradient(0, 128, 0, 192);
  shelter.addColorStop(0, "#10244770");
  shelter.addColorStop(0.41, "#10244708");
  shelter.addColorStop(1, "#10244720");
  ctx.fillStyle = shelter;
  ctx.fillRect(0, 128, 116, 64);
  p("#28384e", 116, 128, 12, 64);

  for (let i = 0; i < 64; i += 8) {
    p("#7488a1", 116, 130 + i, 12, 4);
    p("#a2afbe", 116, 130 + i, 12, 1);
  }

  p(ink, 0, 192, 256, 32);
  p(kit.main, 0, 193, 256, 4);

  for (let x = 0; x < 256; x += 16) {
    p("#fff9e8", x + 2, 201, 11, 4);
    p("#5960ae", x, 213, 15, 6);
  }

  p("#1d314b", 0, 209, 256, 5);
  p("#a7bcce", 0, 209, 256, 1);
  p("#647f9f", 0, 219, 256, 5);
  p("#bdcdda", 0, 222, 256, 2);
  p(ink, 4, 224, 10, 32);
  p("#b6c8fd", 6, 224, 5, 32);

  for (let x = 14; x < 100; x += 1) {
    const y = 227 + Math.round(Math.sin(x / 15) * 2);
    p(kit.main, x, y, 1, 16);
    p("#fffce6", x, y + 6, 1, 4);
  }

  p(ink, 92, 280, 72, 72);
  p("#505794", 96, 280, 8, 72);
  p("#505794", 152, 280, 8, 72);
  p(ink, 2, 258, 252, 64);

  for (let x = 9; x < 252; x += 24) {
    for (let y = 262; y < 317; y += 19) {
      p("#ff9868", x, y, 20, 16);
      p("#ffeba7", x + 1, y + 1, 18, 14);
      p("#ffffff", x + 3, y + 2, 14, 11);
    }
  }
};

const atlas = (kit: Kit, open = false) => {
  const ctx = canvas(256, 512);

  const p = (color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  if (!open) {
    paintStands(ctx, kit, p);
    const wall = ctx.createLinearGradient(0, 352, 0, 448);
    wall.addColorStop(0, kit.main);
    wall.addColorStop(0.08, "#594452");
    wall.addColorStop(0.28, "#291e36");
    wall.addColorStop(0.62, "#32293d");
    wall.addColorStop(0.88, "#594353");
    wall.addColorStop(1, "#ad855b");
    ctx.fillStyle = wall;
    ctx.fillRect(0, 352, 256, 96);

    for (let x = 0; x < 256; x += 64) {
      p("#140e236b", x, 354, 3, 94);
    }

    p("#0c101f86", 0, 400, 256, 3);
    p(kit.glow, 0, 352, 256, 4);
  }

  p(kit.main, 0, 448, 256, 32);
  p("#e5ecff", 0, 451, 256, 25);
  p("#fff8e6", 0, 452, 256, 14);
  p(kit.glow, 0, 476, 256, 3);
  p("#8494b0", 0, 480, 256, 16);
  p("#d6e8fd", 0, 482, 256, 4);
  p(ink, 0, 496, 256, 16);
  p("#7f91ac", 0, 504, 256, 8);
  p("#526681", 0, 508, 256, 1);
  p("#637f99", 0, 505, 256, 1);
  p("#bbcedc", 0, 510, 256, 1);
  const result = material(ctx);

  if (open) {
    result.transparent = true;
    result.depthWrite = false;
    result.alphaTest = 0;
    result.opacity = 0.72;
    result.forceSinglePass = true;
  }

  return result;
};

const stadium = (sport: Sport) => {
  const clock = { value: 0 };
  const group = new THREE.Group();
  const score = sport === "basketball" ? addBaskets(group) : undefined;

  if (sport === "volleyball") {
    addBeach(group, randomStream(), clock);
  }

  const cheer = { value: new THREE.Vector2(-1, -1) };
  const tint = { value: new THREE.Color() };
  const motion = { value: 1 };

  const update = (t: number, scoringTeam: Team | null, goalAge: number, reduced: boolean) => {
    clock.value = reduced ? 0 : t;
    motion.value = reduced ? 0 : 1;
    cheer.value.set(scoringTeam === 0 ? 400 : 0, scoringTeam === null ? -1 : goalAge);
    score?.(cheer.value.x, reduced ? -1 : cheer.value.y);
    tint.value.set(scoringTeam === 0 ? "#30d8ff" : "#ff5d24");
  };

  const palette = (kit: Kit) => {
    const map = atlas(kit);
    map.customProgramCacheKey = () => "tt-stadium";
    map.onBeforeCompile = (shader) => {
      shader.uniforms.stadiumTime = clock;
      shader.uniforms.stadiumGoal = cheer;
      shader.uniforms.teamLight = tint;
      shader.uniforms.stadiumMotion = motion;

      const shared = `
        uniform float stadiumTime;
        uniform float stadiumMotion;
        varying vec3 terrace;
        varying float elevation;
      `;

      shader.vertexShader = `${shared}
attribute float tier;
${shader.vertexShader.replace(
  "#include <begin_vertex>",
  `#include <begin_vertex>
        elevation=1.;
        terrace=(modelMatrix*vec4(position,1.0)).xyz;
        // The low lens can retreat beyond the touchline. Extend the
        // two end curves past it so the backs of the stands stay hidden.
        // Leave the goals, fence and playing surface in world space.
        if(tier>0.5){
          vec2 center=clamp(terrace.xz,vec2(30.),vec2(370.,210.));
          vec2 normal=normalize(center-terrace.xz);
          vec2 inset=30.+(cameraPosition.xz-center)*sign(normal);
          if(cameraPosition.y<100.){
            vec2 shift=normal * min(inset-32.,vec2(0.))*1.4;
            transformed+=vec3(shift.x,0.,shift.y)*mat3(modelMatrix);
          }else{
            vec2 height=smoothstep(vec2(1.),vec2(53.),inset);
            elevation=mix(height.x,height.y,normal.y*normal.y);
            transformed.y=mix(-1.,transformed.y,elevation);
          }
        }
        if(uv.y>0.50 && uv.y<0.5625){
          float edge=clamp((uv.x-0.05)*3.0,0.0,1.0);
          float p=stadiumTime*6.0 - edge*5.0 + dot(terrace.xz,vec2(0.13,0.17));
          transformed.y+=edge*sin(p)*1.55;
          transformed.z+=edge*cos(p)*1.85;
        }`,
)}`;
      shader.fragmentShader = `${shared}
        uniform vec2 stadiumGoal;
        uniform vec3 teamLight;
      ${shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        // The canopy ends before the descending foreground stands.
        if(terrace.y>70. && elevation<.98) discard;
        bool crowd=vMapUv.y>0.625 && vMapUv.y<0.75;
        bool fascia=vMapUv.y>0.5625 && vMapUv.y<0.625;
        if(crowd){
          float height=smoothstep(22.,70.,terrace.y);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.076,.13),.03+.08*height);
          diffuseColor.rgb+=vec3(.055,.021,.009)*height*smoothstep(-110.,470.,terrace.x);
          // A few phone flashes on the terraces, phased by section.
          vec2 delta=(vMapUv-vec2(.228,.697))*vec2(30.,65.);
          float phase=fract(.38*stadiumTime+dot(floor(terrace.xz/25.),vec2(.71,.413)));
          float flash=(1.-smoothstep(0.,.065,phase))*max(0.,1.-dot(delta,delta));
          diffuseColor.rgb+=vec3(.70,.83,1.)*flash*stadiumMotion;
          float highView=smoothstep(145.,230.,cameraPosition.y);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.058,.073,.138),highView*.44);
        }
        if(stadiumGoal.y>=0.0 && (crowd || fascia)){
          float d=distance(terrace.xz,vec2(stadiumGoal.x,120.0));
          float age=stadiumGoal.y;
          float wave=1.0-smoothstep(2.0,79.0,abs(d-400.0*age));
          float pulse=mix(.15,wave,stadiumMotion);
          float glow=pulse*(1.0-smoothstep(1.16,1.69,age));
          diffuseColor.rgb+=teamLight*glow*(fascia ? .72 : .28);
        }
        `,
      )}`;
    };

    return map;
  };

  return Object.assign(group, { palette, update });
};

type Point = [number, number, number];

class Section {
  private readonly positions: number[] = [];
  private readonly uvs: number[] = [];
  private readonly indices: number[] = [];
  private frameEnd = 0;
  endGoal() {
    this.frameEnd = this.positions.length / 3;
  }
  readonly curved: boolean;
  constructor(curved: boolean) {
    this.curved = curved;
  }

  quad(a: Point, b: Point, c: Point, d: Point, row: number, height: number, u = 0, width = 256) {
    const base = this.positions.length / 3;

    for (const [x, y, depth] of [a, b, c, d]) {
      if (this.curved) {
        const radius = 30 + depth;
        this.positions.push(radius * Math.sin(x / 30), y, 30 - radius * Math.cos(x / 30));
      } else {
        this.positions.push(x, y, -depth);
      }
    }

    const l = (u + 0.5) / 256;
    const r = (u + width - 0.5) / 256;
    const t = 1 - (row + 0.5) / 512;
    const bottom = 1 - (row + height - 0.5) / 512;
    this.uvs.push(l, bottom, r, bottom, r, t, l, t);
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  strip(
    x: number,
    end: number,
    y: number,
    top: number,
    depth: number,
    back: number,
    row: number,
    h: number,
    u = 0,
    w = 256,
  ) {
    this.quad([x, y, depth], [end, y, depth], [end, top, back], [x, top, back], row, h, u, w);
  }

  private lowStands(end: boolean) {
    const straight = end ? 90 : 85;
    const limit = this.curved ? 7.5 * Math.PI : straight;
    const count = this.curved ? 8 : 4;
    const span = this.curved ? 32 : 256;
    const recessed = end && this.frameEnd > 0;

    const edges = recessed
      ? [-90, -GOAL_HALF, 0, GOAL_HALF, 90]
      : Array.from({ length: count + 1 }, (_, i) => limit * ((2 * i) / count - 1));

    for (let i = 0; i < count; i += 1) {
      const a = edges[i] ?? -limit;
      const b = edges[i + 1] ?? limit;
      const front = recessed && Math.abs(a + b) < 2 * GOAL_HALF ? 20 : 1;
      this.strip(a, b, 0, 1, front, front + 5, 192, 32, 0, span);
      this.strip(a, b, 1, 6, front + 5, 43, 128, 64, 0, span / 2);
      this.strip(a, b, 6, 0, 43, 43, 480, 16, 0, span);
    }
  }

  beachBoards(crowd: boolean) {
    const straight = crowd ? 85 : 90;
    const span = this.curved ? 7.5 * Math.PI : straight;
    const panels = this.curved ? 8 : 4;
    const slice = (2 * span) / panels;

    for (let i = 0; i < panels; i += 1) {
      const a = slice * i - span;
      const b = a + slice;
      const width = this.curved ? 32 : 256;
      this.strip(a, b, 0, 2, 0, 1, 352, 42, 0, width);
      this.strip(a, b, 2, 10, 1, 1, this.curved || i % 2 ? 64 : 0, 64, 0, width);
      this.strip(a, b, 10, 10.5, 1, 3, 451, 15, 0, width);

      if (crowd) {
        this.strip(a, b, 10, 24, 3, 24, 128, 64, 0, 128);
        this.strip(a, b, 24, 26, 24, 24, 192, 24);

        if (i % 2) {
          this.strip(a, a + 18, 24, 39, 24, 24, 224, 32, 0, 105);
        }
      }
    }
  }
  mesh(map: THREE.MeshBasicMaterial, x: number, z: number, angle: number) {
    const full = this.indices.length;
    const goalIndices = (this.frameEnd / 4) * 6;
    const high = this.positions.length / 3;

    if (!map.transparent) {
      this.lowStands(x === 0 || x === 400);
    }

    const geo = new THREE.BufferGeometry();
    const tier = new Float32Array(this.positions.length / 3);
    tier.fill(1, this.frameEnd, high);
    geo.setAttribute("tier", new THREE.BufferAttribute(tier, 1));
    geo.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(this.uvs, 2));
    geo.setIndex(this.indices);
    const mesh = new THREE.Mesh(geo, map);
    mesh.frustumCulled = false;
    mesh.position.set(x, 0, z);
    mesh.rotation.y = angle;
    const normal = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
    const plane = normal.dot(mesh.position);
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      const inside = normal.dot(camera.position) > plane + 1;

      if (map.transparent) {
        geo.setDrawRange(0, !inside && camera.position.y > 100 ? full : 0);
      } else if (camera.position.y < 100) {
        const first = inside ? 0 : goalIndices;
        geo.setDrawRange(first, full - first);
      } else {
        const first = inside || this.curved ? 0 : full;
        geo.setDrawRange(first, this.indices.length - first);
      }
    };

    return mesh;
  }
}

const goal = (s: Section) => {
  for (const x of [-GOAL_HALF, GOAL_HALF]) {
    s.quad([x, 0, -1], [x, 44, -1], [x, 44, 2], [x, 0, 2], 480, 16);
    s.quad([x - 1.7, 0, -1], [x - 1.7, 44, -1], [x + 1.7, 44, -1], [x + 1.7, 0, -1], 448, 32);
  }

  s.strip(-GOAL_HALF - 2, GOAL_HALF + 2, 44, 47, -1, 0, 448, 32);
  s.strip(-GOAL_HALF - 2, GOAL_HALF + 2, 44, 44, -1, 3, 480, 16);
  s.strip(-GOAL_HALF - 2, GOAL_HALF + 2, 47, 47, 0, 3, 448, 32);

  for (const x of [-GOAL_HALF, GOAL_HALF]) {
    s.strip(x - 1, x + 1, 47, 47, 3, 18, 448, 32);
  }

  s.strip(-GOAL_HALF, GOAL_HALF, 44, 45, 18, 18, 448, 32);
  s.endGoal();
};

const truss = (s: Section, x: number) => {
  const brace = (d: number, y: number, dd: number, yy: number, thickness: number) => {
    s.quad([x, y, d], [x, yy, dd], [x, yy + thickness, dd], [x, y + thickness, d], 496, 7);
  };

  brace(60, 71, 7, 92, 2.75);
  brace(60, 79, 7, 94, 1.65);
  s.strip(x - 1.15, x + 1.15, 71, 92, 60, 7, 496, 7);
  s.strip(x - 1.15, x + 1.15, 70, 81, 60, 60, 496, 7);

  for (let i = 0; i < 6; i += 1) {
    const a = i / 6;
    const b = (i + 1) / 6;
    const y = i % 2 ? 79 + 15 * a : 71 + 21 * a;
    const yy = i % 2 ? 71 + 21 * b : 79 + 15 * b;
    brace(60 - 53 * a, y, 60 - 53 * b, yy, 1.55);
  }
};

const roof = (s: Section, x: number, width: number, lamp: boolean) => {
  const right = x + width;
  s.strip(x, right, 81, 96, 60, 7, 504, 8);
  s.strip(x, right, 91, 97, 7, 7, 496, 7);
  s.strip(x, right, 95, 96.5, 6.8, 6.8, 448, 8);
  s.strip(x, right, 91, 92, 6.8, 6.8, 457, 9);

  if (!s.curved) {
    truss(s, x);

    if (lamp) {
      s.strip(x + width * 0.2, x + width * 0.8, 89, 102, 5, 5, 256, 96);
    } else {
      for (let slice = 0; slice < 6; slice += 1) {
        const edge = x + width * (0.35 + slice * 0.05);
        s.strip(edge, edge + 0.05 * width, 71, 84, 54, 54, 224, 32, slice * 17, 18);
      }
    }
  }
};

const stands = (s: Section, start: number, end: number, panels: number, goalmouth = false) => {
  const width = (end - start) / panels;
  const span = s.curved ? 32 : 256;

  for (let i = 0; i < panels; i += 1) {
    const x = start + width * i;
    const right = x + width;
    const depth = goalmouth ? 18.5 : 0;
    s.strip(x, right, 0, 2, depth, depth + 4, 421, 27, 0, span);
    s.strip(x, right, 2, 7, depth + 4, depth + 6, 391, 30, 0, span);
    s.strip(x, right, 7, 15, depth + 6, depth + 6, 352, 39, 0, span);
    s.strip(
      x,
      right,
      15,
      24,
      depth + 6,
      depth + 6,
      s.curved || goalmouth || i % 2 ? 64 : 0,
      64,
      0,
      span,
    );
    s.strip(x, right, 24, 25, depth + 6, depth + 10, 480, 16, 0, span);
    s.strip(x, right, 25, 44, depth + 10, 36, 128, 64, 0, span / 2);
    s.strip(x, right, 44, 44, 31, 36, 496, 7);
    s.strip(x, right, 44, 50, 31, 31, 192, 32, 0, span);
    s.strip(x, right, 50, 50, 31, 36, 480, 16);
    s.strip(x, right, 50, 69, 36, 60, 128, 64, 0, span / 2);
    s.strip(x, right, 69, 72, 60, 60, 192, 32, 0, span);
    s.strip(x, right, 72, 73, 60, 60, 456, 8);
    s.strip(x, right, 73, 73, 60, 62, 480, 16);
    roof(s, x, width, i % 3 === 0 && !goalmouth);

    if (s.curved && i === 4) {
      truss(s, x);
    }
  }

  if (goalmouth) {
    for (const x of [start, end]) {
      s.quad([x, 0, 0], [x, 0, 25], [x, 15, 25], [x, 15, 6], 352, 96, 0, 96);
      s.quad([x, 15, 6], [x, 15, 25], [x, 25, 29], [x, 25, 6], 64, 64, 0, 96);
      s.quad([x, 25, 10], [x, 25, 28.5], [x, 44, 36], [x, 44, 36], 496, 7);
    }
  }
};

const floodlights = (soccer: boolean) => {
  const shader = new THREE.ShaderMaterial({
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fragmentShader: `
      varying vec2 offset;
      void main(){
        float f = max(0.,1.-dot(offset, offset));
        float streak = max(0., 1.-abs(offset.y)*15.);
        gl_FragColor = vec4(1.,.67,.4, (.29*f + .13*streak)*f*f);
      }`,
    transparent: true,
    vertexShader: `
      varying vec2 offset;
      void main(){
        vec3 center = instanceMatrix[3].xyz;
        vec2 wall = clamp(center.xz, vec2(0.), vec2(400.,240.));
        float inside = dot(cameraPosition.xz-wall, normalize(wall-center.xz));
        offset = position.xy*2.;
        vec4 pos = modelViewMatrix * vec4(center, 1.);
        pos.xy += offset * vec2(28., 16.);
        pos.z += 5.;
        gl_Position = inside > 52. ? projectionMatrix * pos : vec4(2.,2.,2.,1.);
      }`,
  });

  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(), shader, 12);
  const matrix = new THREE.Matrix4();
  let i = 0;

  for (const side of [-1, 1]) {
    const offset = soccer ? (90 + GOAL_HALF) / 2 : 67.5;

    for (const z of [120 - offset, 120 + offset]) {
      mesh.setMatrixAt(i, matrix.makeTranslation(200 + 205 * side, 98, z));
      i += 1;
    }

    for (const x of [51.25, 178.75, 221.25, 348.75]) {
      mesh.setMatrixAt(i, matrix.makeTranslation(x, 98, 120 + 125 * side));
      i += 1;
    }
  }

  return mesh;
};

const court = (basketball: boolean) => {
  const ctx = canvas(920, 600);
  ctx.scale(2, 2);
  ctx.translate(30, 30);
  paintCourt(ctx, basketball, randomStream());
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(460, 300), material(ctx));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(200, 0, 120);

  if (basketball) {
    ground.material.onBeforeCompile = (shader) => {
      shader.vertexShader = `varying vec3 floorPosition;
        ${shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          floorPosition=(modelMatrix*vec4(position,1.)).xyz;`,
        )}`;
      shader.fragmentShader = `varying vec3 floorPosition;
        ${shader.fragmentShader.replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          vec2 reflection=floorPosition.xz+(floorPosition.xz-cameraPosition.xz)*127./max(1.,cameraPosition.y);
          vec2 footprint=abs(reflection-vec2(200.,120.));
          float falloff=1.-smoothstep(178.,282.,footprint.x);
          float along=abs(mod(reflection.x+70.,52.)-26.);
          float across=abs(footprint.y-85.);
          float haze=1.-smoothstep(7.,60.,across);
          float lamp=(1.-smoothstep(3.,22.,across))*(1.-smoothstep(7.,21.,along));
          diffuseColor.rgb+=vec3(1.,.85,.66)*(.064*haze+.14*lamp)*falloff;`,
        )}`;
    };
  }

  return ground;
};

export const createArena = (sport: Sport = "soccer") => {
  const group = stadium(sport);
  const beach = sport === "volleyball";
  const soccer = sport === "soccer";

  if (!beach) {
    group.add(outerTrack(), floodlights(soccer));
  }

  if (soccer) {
    group.add(pitch(), enclosure());
  } else {
    group.add(court(!beach));
  }

  for (const kit of [blue, red]) {
    const map = group.palette(kit);
    const sign = kit === blue ? 1 : -1;
    const end = new Section(false);
    const x = 200 - sign * 200;
    const angle = (sign * Math.PI) / 2;

    if (soccer) {
      goal(end);
      stands(end, -90, -GOAL_HALF, 1);
      stands(end, GOAL_HALF, 90, 1);
      stands(end, -GOAL_HALF, GOAL_HALF, 3, true);
      const open = new Section(false);
      goal(open);
      group.add(open.mesh(atlas(kit, true), x, 120, angle));
    } else if (beach) {
      end.beachBoards(false);
    } else {
      stands(end, -90, 90, 4);
    }

    group.add(end.mesh(map, x, 120, angle));

    for (const side of [1, -1]) {
      const wall = new Section(false);

      if (beach) {
        wall.beachBoards(true);
      } else {
        stands(wall, -85, 85, 4);
      }

      group.add(wall.mesh(map, 200 - sign * 85, 120 - side * 120, side === 1 ? 0 : Math.PI));
      const corner = new Section(true);
      const offset = 30 - 30 / Math.sqrt(2);

      if (beach) {
        corner.beachBoards(false);
      } else {
        stands(corner, -7.5 * Math.PI, 7.5 * Math.PI, 8);
      }

      group.add(
        corner.mesh(
          map,
          200 - sign * (200 - offset),
          120 - side * (120 - offset),
          Math.atan2(sign, side),
        ),
      );
    }
  }

  return group;
};
