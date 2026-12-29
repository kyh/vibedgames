import * as T from "three";
import { arenaRadius } from "./arena.ts";

const { sin, cos, abs, hypot, min, max } = Math;
const span = 42;

const trail = (x: number, z: number) =>
  min(
    abs(x - sin(0.53 * z) * 1.26) - 1.26,
    abs(z + sin(0.39 * x) * 1.35) - 1.15,
    hypot(x, z) - 3.52,
  ) +
  sin(2.31 * x + z) * 0.13 +
  sin(1.31 * z - 0.75 * x) * 0.28;

const mottling = (x: number, z: number) =>
  0.5 +
  0.19 * sin(0.58 * x + z) +
  0.15 * cos(1.81 * x - 0.34 * z) +
  0.11 * sin(2.26 * z - 1.21 * x);

const meadowMap = (random: () => number, mobile: boolean) => {
  const canvas = document.createElement("canvas");
  const size = mobile ? 1024 : 2048;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Missing meadow texture context");
  }

  ctx.scale(size / span, size / span);
  ctx.translate(span / 2, span / 2);
  const swatch = document.createElement("canvas");
  const resolution = 512;
  swatch.width = resolution;
  swatch.height = resolution;
  const brush = swatch.getContext("2d");

  if (!brush) {
    throw new Error("Missing ground texture context");
  }

  const pixels = brush.createImageData(resolution, resolution);
  const step = span / resolution;
  const color = new T.Color();
  const moss = new T.Color(0x2b_78_4e);
  const field = new T.Color(0x9c_bd_46);
  const ochre = new T.Color(0xb4_78_47);
  const sand = new T.Color(0xec_ba_7d);
  const path = new T.Color();

  for (let i = 0; i < resolution; i += 1) {
    const x = i * step - span / 2;

    for (let j = 0; j < resolution; j += 1) {
      const z = j * step - span / 2;
      const d = trail(x, z);
      const light = mottling(x, z) + 0.15 * random() + 0.06 * cos(x * 7.81 + z * 3.2);
      path.lerpColors(ochre, sand, light);
      const edge = T.MathUtils.smoothstep(d + random() * 0.35, -0.39, 0.53);
      color.lerpColors(moss, field, light * light).lerp(path, 1 - edge);
      const k = 4 * (i + j * resolution);
      color.convertLinearToSRGB();
      pixels.data[k] = color.r * 255;
      pixels.data[k + 1] = color.g * 255;
      pixels.data[k + 2] = color.b * 255;
      pixels.data[k + 3] = 255;
    }
  }

  brush.putImageData(pixels, 0, 0);
  ctx.drawImage(swatch, -span / 2, -span / 2, span, span);

  for (let i = 0; i < 86_000; i += 1) {
    const x = (random() - 0.5) * span;
    const z = (random() - 0.5) * span;
    const road = trail(x, z) + random() * 0.38 < 0.06;
    const radius = 0.018 + random() ** 2 * 0.058;
    const lit = random();

    ctx.beginPath();

    if (road) {
      ctx.fillStyle = lit > 0.32 ? "#ffe6a88b" : "#96513e53";
      ctx.ellipse(x, z, radius, radius * 0.74, random() * 6.28, 0, Math.PI * 2);
    } else {
      ctx.fillStyle = lit > 0.52 ? "#d6e74335" : "#0f583e36";
      ctx.moveTo(x, z);
      ctx.lineTo(x + radius, z + radius * 2);
      ctx.lineTo(x - radius * 0.3, z + radius);
    }

    ctx.fill();
  }

  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;

  return map;
};

const stems = (random: () => number, mobile: boolean) => {
  const points: number[] = [];
  const colors: number[] = [];
  const dark = new T.Color(0x3c_7c_41);
  const light = new T.Color(0xb1_d6_4d);
  const tint = new T.Color();
  const colorsOfFlowers = [0xff_fa_da, 0xff_d3_23, 0xff_76_89, 0x9d_81_ff, 0xff_f9_e7];

  const blade = (x: number, z: number, height: number, width: number, lean: number) => {
    const theta = random() * 6.28;
    const dx = cos(theta) * width;
    const dz = sin(theta) * width;
    points.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + lean, height, z + dz * 2);
    colors.push(dark.r, dark.g, dark.b, dark.r, dark.g, dark.b, tint.r, tint.g, tint.b);
  };

  const clusters = mobile ? 9600 : 19_000;

  for (let i = 0; i < clusters; i += 1) {
    const x = (random() - 0.5) * span;
    const z = (random() - 0.5) * span;
    const d = trail(x, z);

    if (d < random() * 0.42 - 0.1 || hypot(x, z) > 21) {
      continue;
    }

    const scale = 0.65 + random() * max(0.1, min(1.2, d * 0.68));
    const height = (0.069 + 0.056 * random()) * scale;
    const variation = mottling(x, z);
    tint.lerpColors(dark, light, variation * 0.66 + 0.15 + 0.27 * random());

    for (let j = 0; j < 4; j += 1) {
      blade(
        x + j * 0.037,
        z + 0.047 * random(),
        height * (0.68 + random() * 0.59),
        scale * 0.019,
        height * (random() - 0.35),
      );
    }
  }

  for (let i = 0; i < 225; i += 1) {
    const x = (random() - 0.5) * span;
    const z = (random() - 0.5) * span;

    if (trail(x, z) < 0.55 || hypot(x, z) > 19.5) {
      continue;
    }

    const hue = colorsOfFlowers[i % colorsOfFlowers.length] ?? 0xff_ff_ff;
    tint.setHex(hue);

    for (let j = 0; j < 16; j += 1) {
      const px = x + (random() - 0.5) * 1.7;
      const pz = z + (random() - 0.5) * 1.12;
      const height = 0.14 + random() * 0.22;
      const radius = 0.042 + random() * 0.038;
      blade(px, pz, height, 0.011, 0);

      for (let k = 0; k < 6; k += 1) {
        const phi = (k * Math.PI) / 3;
        const dx = sin(phi) * radius;
        const dz = cos(phi) * radius;
        points.push(
          px,
          height - 0.024,
          pz,
          px + dx - dz * 0.46,
          height + 0.029,
          pz + dz + dx * 0.46,
          px + dx + dz * 0.46,
          height + 0.017,
          pz + dz - dx * 0.46,
        );
        colors.push(1, 0.48, 0.05, tint.r, tint.g, tint.b, tint.r, tint.g, tint.b);
      }
    }
  }

  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));

  return geometry;
};

const lava = `
uniform float radius, clock, outer;
float hash(vec2 p){return fract(sin(dot(p,vec2(31.4,93.7)))*4523.4);}
float noise(vec2 q){
  vec2 a=floor(q),b=fract(q);
  b=b*b*(3.-2.*b);
  return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
}
vec3 fireline(vec3 albedo,vec2 p) {
  float distanceFromCenter=length(p);
  float d=distanceFromCenter-radius;
  if(d<-.44 || distanceFromCenter>outer+2.3) return albedo;
  vec2 q=p*1.55;
  float f=noise(q+1.86*noise(q*.4+clock*.22)+clock*.16)+noise(q*3.-clock*.24)*.21;
  float vein=abs(f-.57);
  vec3 rock=mix(vec3(.115,.012,.025),vec3(.58,.04,.013),smoothstep(.08,.56,f));
  vec3 heat=mix(vec3(1.,.55,.052),vec3(.99,.093,.008),smoothstep(.0,.115,vein));
  vec3 molten=mix(heat,rock,smoothstep(.115,.137,vein));
  molten=mix(molten,vec3(1.,.29,.008),1.-smoothstep(.0,.26,d));
  vec3 land=albedo+vec3(.48,.077,.004)*smoothstep(-.44,.0,d);
  vec3 result=mix(land,molten,smoothstep(-.014,.014,d));
  result=mix(result,vec3(1.,.86,.36),1.-smoothstep(.038,.07,abs(d)));
  return mix(result,albedo,smoothstep(outer,outer+2.26,distanceFromCenter+f*.45));
}`;

export const meadow = (scene: T.Scene, random: () => number, mobile: boolean) => {
  const radius = { value: arenaRadius };
  const clock = { value: 0 };
  const outer = { value: 0 };
  const map = meadowMap(random, mobile);
  map.wrapS = T.MirroredRepeatWrapping;
  map.wrapT = T.MirroredRepeatWrapping;
  const earth = new T.MeshLambertMaterial({ map });
  const turf = new T.Mesh(new T.PlaneGeometry(span, span), earth);
  turf.rotation.x = -Math.PI / 2;
  turf.receiveShadow = true;
  earth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { radius, clock, outer });
    shader.fragmentShader = `${lava}\n${shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `outgoingLight=fireline(outgoingLight,(vMapUv-.5)*${span}.);
      #include <opaque_fragment>`,
    )}`;
  };

  const leaf = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    emissive: 0x0e_1b_07,
  });

  const grass = new T.Mesh(stems(random, mobile), leaf);
  grass.receiveShadow = true;
  leaf.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { radius, clock, outer });
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      `#include <normal_fragment_begin>
      normal=mat3(viewMatrix)*vec3(0.,1.,0.);`,
    );
    shader.vertexShader = `uniform float radius, clock, outer;\n${shader.vertexShader
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = vec3(0.,1.,0.);")
      .replace(
        "#include <begin_vertex>",
        `vec3 transformed=position;
      float d=length(position.xz);
      transformed.y-=(1.-max(1.-smoothstep(radius-.3,radius,d),smoothstep(outer+1.9,outer+2.4,d)))*.55;
      transformed.x+=transformed.y*(.16*sin(clock*2.6+position.x*1.34+position.z*.73)+.08*cos(position.z*4.-clock*2.));`,
      )}`;
  };

  scene.add(turf, grass);

  return (time: number, safe: number, eclipse: number, overflow: number) => {
    outer.value = overflow;
    const scale = max(1, ((overflow + 3.5) * 2) / span);
    turf.scale.setScalar(scale);
    map.repeat.set(scale, scale);
    map.offset.set((1 - scale) / 2, (1 - scale) / 2);
    radius.value = safe;
    clock.value = time;
    earth.color.setScalar(1 - eclipse * 0.48);
    leaf.color.copy(earth.color);
  };
};
