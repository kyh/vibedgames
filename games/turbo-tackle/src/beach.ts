import type { Group } from "three";
import { DoubleSide, Mesh, PlaneGeometry, ShaderMaterial } from "three";
import { Scenery } from "./scenery.ts";
import { HEIGHT, MID_Y, NET_HEIGHT, NET_X, WIDTH } from "./sport.ts";

type Point = [number, number, number];

type Random = () => number;

const span = HEIGHT - 12;

const netting = () => {
  const mesh = new Mesh(
    new PlaneGeometry(span, NET_HEIGHT - 4),
    new ShaderMaterial({
      transparent: true,
      forceSinglePass: true,
      side: DoubleSide,
      depthWrite: false,
      vertexShader: `
      varying vec2 coord;
      void main(){
        coord=uv*vec2(${Math.round(span / 7.6)}.,4.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec2 coord;
      void main(){
        vec2 pixel=max(fwidth(coord),vec2(.001));
        vec2 edge=abs(fract(coord)-.5);
        vec2 weight=smoothstep(.46-pixel*.48,.46+pixel*.48,edge)*min(vec2(1.),.26/pixel);
        float wire=max(weight.x,weight.y);
        float nearNet=smoothstep(48.,76.,1./gl_FragCoord.w);
        gl_FragColor=vec4(.065,.1,.22, (.11+.74*wire)*nearNet);
      }`,
    }),
  );

  mesh.position.set(NET_X, NET_HEIGHT / 2 + 2, MID_Y);
  mesh.rotation.y = Math.PI / 2;

  return mesh;
};

const clipForeground = (scene: Scenery, depth: number) => {
  const mesh = scene.mesh();
  mesh.material.transparent = true;
  mesh.material.forceSinglePass = true;
  mesh.material.customProgramCacheKey = () => `tt-near-${depth}`;
  mesh.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
        if (gl_FragCoord.w > ${1 / depth}) discard;
        diffuseColor.a *= smoothstep(${depth}.,${depth + 23}.,1./gl_FragCoord.w);`,
    );
  };

  return mesh;
};

const posts = () => {
  const court = new Scenery();
  const ink = "#183064";
  const white = "#fff9e1";
  court.bar([NET_X, NET_HEIGHT - 1.1, MID_Y], [1.6, 2.2, span], white, ink, white);
  court.bar([NET_X, NET_HEIGHT - 2.5, MID_Y], [1.2, 0.7, span], ink, ink);
  court.bar([NET_X, 4, MID_Y], [1, 1.2, span], white, ink);

  for (const z of [6, HEIGHT - 6]) {
    court.bar([NET_X, 21, z], [2, 42, 2], white, "#c3daed");
    court.bar([NET_X, 12, z], [6, 24, 6], "#1179b8", ink, "#64eddf");
    court.bar([NET_X, 21, z], [6.2, 3, 6.2], "#ffb522", "#ec7123");

    for (const y of [31, 35, 39]) {
      court.bar([NET_X, y, z], [2.25, 2.3, 2.25], "#ec3129", "#b32929");
    }

    court.face("#fa5923", [NET_X, 41, z], [NET_X, 34, z], [NET_X - 11, 36, z + 3]);
  }

  return clipForeground(court, 53);
};

const palm = (set: Scenery, x: number, z: number, height: number, random: Random) => {
  const lean = (random() - 0.5) * height * 0.52;

  for (let i = 0; i < 6; i += 1) {
    const a = i / 6;
    const b = (i + 1) / 6;
    set.beam(
      [x + lean * a * a, a * height, z],
      [x + lean * b * b, b * height, z],
      height * (0.08 - 0.04 * a),
      i % 2 ? "#944f37" : "#ae6436",
      "#6d4136",
    );
  }

  const center: Point = [x + lean, height, z];

  for (let i = 0; i < 11; i += 1) {
    const a = (i * Math.PI * 2) / 11;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const length = height * (0.3 + random() * 0.25);

    const extend: (along: number, up: number, side: number) => Point = (along, up, side) => [
      center[0] + length * (along * dx - side * dz),
      center[1] + length * up,
      center[2] + length * (along * dz + side * dx),
    ];

    const tilt = random() * 0.6;
    const tip = extend(1, tilt - 0.5, 0);
    const mid = extend(0.5, tilt * 0.72, 0);
    const left = extend(0.56, tilt * 0.6 - 0.13, 0.19);
    const right = extend(0.57, tilt * 0.6 - 0.13, -0.19);
    const green = tilt > 0.31 ? "#4eae42" : "#1b8963";
    const blue = tilt > 0.31 ? "#198d57" : "#0d6262";
    set.face(green, center, left, mid);
    set.face(blue, center, right, mid);
    set.face(tilt > 0.35 ? "#a3c439" : green, mid, left, tip);
    set.face(blue, mid, right, tip);
  }
};

const umbrella = (set: Scenery, x: number, z: number, color: string) => {
  set.bar([x, 13, z], [1.6, 26, 1.6], "#ffefd1", "#c99e6f");

  const edge: (i: number) => Point = (i) => [
    x + 16 * Math.cos((i * Math.PI) / 6),
    20,
    z + 16 * Math.sin((i * Math.PI) / 6),
  ];

  for (let i = 0; i < 12; i += 1) {
    const shade = i % 2 ? "#fff7d7" : color;
    const a = edge(i);
    const b = edge(i + 1);
    set.face(shade, [x, 27, z], a, b);
    set.face(i % 2 ? "#ffd4ac" : color, a, b, [(a[0] + b[0]) / 2, 17, (a[2] + b[2]) / 2]);
  }
};

const horizon = (random: Random) => {
  const hills = new Scenery();

  for (let i = 0; i < 26; i += 1) {
    if (i % 5 === 1 || i % 5 === 3) {
      continue;
    }

    const a = (i * Math.PI) / 13;
    const x = NET_X + (NET_X + 340) * Math.cos(a);
    const z = MID_Y + (MID_Y + 340) * Math.sin(a);
    const high = 10 + random() * 59;
    const top: Point = [x, high, z];

    const edge: (k: number, cap: boolean) => Point = (k, cap) => {
      const t = (k * Math.PI) / 5;
      const r = cap ? 49 : 118;

      return [x + r * Math.cos(t), cap ? high * 0.72 : -6, z + r * Math.sin(t)];
    };

    for (let j = 0; j < 10; j += 1) {
      hills.face(
        j % 2 ? "#629cac" : "#5d909d",
        edge(j, false),
        edge(j + 1, false),
        edge(j + 1, true),
        edge(j, true),
      );
      hills.face(j % 2 ? "#87bba4" : "#9abe96", edge(j, true), edge(j + 1, true), top);
    }
  }

  for (const [x, z] of [
    [-130, MID_Y + 52],
    [WIDTH + 80, MID_Y - 88],
    [NET_X - 86, -147],
    [NET_X + 17, HEIGHT + 174],
  ] as const) {
    hills.beam([x, -2, z], [x, 42, z], 1.5, "#4f6c86");
    hills.face("#fff9df", [x, 39, z], [x, 6, z], [x + 16, 6, z + 16]);
    hills.face("#ff8556", [x, 31, z], [x, 6, z], [x - 13, 6, z - 13]);
    hills.bar([x, 0, z], [8, 5, 25], "#ffe5b6", "#eb7c4a");
  }

  return hills.mesh();
};

const shoreline = (random: Random) => {
  const trees = new Scenery();

  for (const sign of [-1, 1]) {
    const x = NET_X + (NET_X + 23) * sign;

    for (const side of [-1, 1]) {
      const z = MID_Y + (MID_Y - 7) * side;
      palm(trees, x, z, 62 + random() * 16, random);
      palm(trees, x + 22 * sign, z - 21 * side, 40 + random() * 16, random);
      umbrella(trees, x, z - 41 * side, sign > 0 ? "#ef5028" : "#1aaff1");
      umbrella(trees, x + side * 9, z - 77 * side, side > 0 ? "#ffae18" : "#ec3a52");
      palm(trees, x - 85 * sign, z + 47 * side, 64 + random() * 16, random);
      palm(trees, x, MID_Y + 58 * side, 54 + random() * 18, random);
      umbrella(trees, x, MID_Y + 97 * side, side > 0 ? "#1aaff1" : "#ffae18");
    }
  }

  return clipForeground(trees, 82);
};

const water = (time: { value: number }) => {
  const surface = new Mesh(
    new PlaneGeometry(2400, 2400),
    new ShaderMaterial({
      uniforms: { time },
      vertexShader: `
      varying vec2 world;
      void main(){
        world=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      uniform float time;
      varying vec2 world;
      void main(){
        vec2 p=abs(world)-vec2(${NET_X + 5}.,${MID_Y + 5}.);
        float d=length(max(p,vec2(0.)));
        float edge=d-32.+sin(world.x*.19 + time*2.)*1.6+sin(world.y*.28+time);
        float foam=1.-smoothstep(2.,6.,abs(edge));
        vec3 water=mix(vec3(.19,.81,.78),vec3(.07,.46,.75),smoothstep(32.,218.,d));
        vec2 w=world*vec2(.085,.61);
        float dash=sin(w.x+sin(floor(w.y)*82.+time)) + sin(floor(w.y)*49.+w.x*1.3);
        foam+=.57*smoothstep(1.77,2.,dash);
        gl_FragColor=vec4(mix(water,vec3(.9,.98,.94),foam),1.);
      }`,
    }),
  );

  surface.rotation.x = -Math.PI / 2;
  surface.position.set(NET_X, -1, MID_Y);

  return surface;
};

export const addBeach = (group: Group, random: Random, time: { value: number }) => {
  group.add(posts(), netting(), shoreline(random), horizon(random), water(time));
};
