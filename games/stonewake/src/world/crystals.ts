import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { cover } from "../arena.ts";
import { airCode, airUniforms, hazeDensity, window } from "./air.ts";
import type { Air } from "./air.ts";
import { randomFrom } from "./random.ts";

const { cos, sin, PI, exp, hypot, max, min } = Math;
const full = 3;
const pool = 110;

const gem = (r: number, h: number, random: () => number) => {
  const sides = 6;
  const low: T.Vector3[] = [];
  const high: T.Vector3[] = [];
  const tip = new T.Vector3((random() - 0.5) * r * 0.7, h, (random() - 0.5) * r * 0.7);

  for (let i = 0; i < sides; i += 1) {
    const a = ((i + (random() - 0.5) * 0.5) / sides) * 2 * PI;
    const q = r * (0.86 + random() * 0.28);
    low.push(new T.Vector3(q * 0.72 * cos(a), 0, q * 0.72 * sin(a)));
    high.push(new T.Vector3(q * cos(a), h * (0.66 + random() * 0.16), q * sin(a)));
  }

  const position: number[] = [];
  const edge: number[] = [];

  const triangle = (corners: readonly [T.Vector3, T.Vector3, T.Vector3], seam: number) => {
    for (const [i, { x, y, z }] of corners.entries()) {
      position.push(x, y, z);
      edge.push(...[0, 1, 2].map((k) => (k === i || k === seam ? 1 : 0)));
    }
  };

  for (let i = 0; i < sides; i += 1) {
    const [a, b, c, d] = [low[i], low[(i + 1) % sides], high[(i + 1) % sides], high[i]];

    if (a && b && c && d) {
      triangle([a, c, b], 2);
      triangle([a, d, c], 1);
      triangle([d, tip, c], -1);
    }
  }

  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute("edge", new T.Float32BufferAttribute(edge, 3));

  return geometry;
};

const cluster = () => {
  const random = randomFrom(21);

  const pieces: [number, number, number, number, number][] = [
    [0, 0.5, 3.05, 0.03, 1],
    [0.4, 0.36, 2.15, 0.2, 2],
    [2.3, 0.34, 1.85, 0.26, 3],
    [4.25, 0.37, 1.6, 0.24, 2],
    [1.35, 0.26, 1.1, 0.42, 1],
    [3.3, 0.27, 1.2, 0.45, 3],
    [5.3, 0.25, 1.3, 0.38, 3],
    [0.95, 0.2, 0.8, 0.62, 2],
    [2.8, 0.19, 0.66, 0.66, 1],
    [4.75, 0.2, 0.75, 0.62, 3],
    [5.9, 0.19, 0.6, 0.66, 1],
  ];

  return mergeGeometries(
    pieces.map(([angle, r, h, lean, hold], i) => {
      const out = i === 0 ? 0 : 0.36 + lean * 0.42;

      const piece = gem(r, h, random)
        .rotateZ(-lean)
        .rotateY(-angle)
        .translate(out * cos(angle), -0.06, out * sin(angle));

      const { count } = piece.getAttribute("position");
      piece.setAttribute(
        "hold",
        new T.Float32BufferAttribute(
          Array.from({ length: count }, () => hold),
          1,
        ),
      );
      piece.setAttribute(
        "seat",
        new T.Float32BufferAttribute(
          Array.from({ length: count }, () => [out * cos(angle), out * sin(angle)]).flat(),
          2,
        ),
      );
      piece.computeVertexNormals();

      return piece;
    }),
  );
};

const inside = `
  vec3 eyeWay=normalize(cameraPosition-vAt);
  vec3 wn=inverseTransformDirection(normal,viewMatrix);
  float facing=clamp(dot(wn,eyeWay),0.,1.);
  vec3 into=refract(-eyeWay,wn,.66);
  vec3 deep=vAt*1.+into*(.35+.5*facing);
  vec4 a=texture2D(quarry,deep.xy*.33+deep.z*.21);
  vec4 b=texture2D(quarry,deep.zy*.52-deep.x*.17+.4);
  float cloud=smoothstep(.40,.85,a.b*.6+b.b*.4);
  float flaw=pow(1.-abs(fract(dot(deep,vec3(1.1,.45,.8))+a.b*.35)*2.-1.),9.);
  float away=smoothstep(-.35,.9,-dot(wn,toSun));
  float through=pow(max(dot(-eyeWay,toSun),0.),2.);
  float tall=clamp(vAt.y/2.8,0.,1.);
  vec3 side=min(vEdge/max(fwidth(vEdge),1e-4),vEdge*60.);
  float ridge=1.-smoothstep(.4,1.5,min(side.x,min(side.y,side.z)));
  vec3 body=mix(vec3(.022,.006,.075),vec3(.21,.065,.50),cloud*.75+.22*tall);
  body=mix(body,vec3(.62,.30,.72),flaw*.45*(.4+.6*facing));
  body*=mix(.55,1.1,facing);
  vec3 light=(zenith*.55+sunlight*(.45+1.5*away+2.2*through))*day;
  vec3 warm=mix(vec3(1.),vec3(1.2,.78,.9),away);
  totalEmissiveRadiance+=body*light*warm*.72;
  totalEmissiveRadiance+=vec3(.20,.05,.42)*exp(-vAt.y*1.5)*(.35+.5*cloud);
  totalEmissiveRadiance+=ridge*(zenith*.5+sunlight*.55*day)*vec3(.9,.75,1.)*.16;
  totalEmissiveRadiance+=vec3(1.,.72,1.)*vHurt*(.25+1.4*flaw);
  diffuseColor.rgb=body*.4;
`;

const swell = `
  float keep=step(hold-.5,state.x);
  vec3 grown=position*state.y;
  grown.xz=mix(seat*state.y,grown.xz,keep);
  grown.y*=keep;
  vec3 transformed=grown;
`;

const shardGeometry = () => {
  const g = gem(0.42, 1.6, randomFrom(4)).translate(0, -0.8, 0);
  const { count } = g.getAttribute("position");
  g.computeVertexNormals();
  g.setAttribute("hold", new T.Float32BufferAttribute(new Float32Array(count), 1));
  g.setAttribute("seat", new T.Float32BufferAttribute(new Float32Array(count * 2), 2));

  return g;
};

const stateOf = (count: number) => {
  const state = new T.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  state.setUsage(T.DynamicDrawUsage);

  return state;
};

/** The five crystals, their wounds, and the pieces that fly when they give. */
export const crystals = (light: Air, grain: T.Texture) => {
  const spots = cover.filter(({ crystal }) => crystal);

  const material = new T.MeshStandardMaterial({
    alphaToCoverage: true,
    roughness: 0.16,
    metalness: 0,
    fog: false,
  });

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, light, { quarry: { value: grain } });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float hold;attribute vec2 seat;attribute vec3 state,edge;varying vec3 vAt,vEdge;varying float vHurt;",
      )
      .replace("#include <begin_vertex>", swell)
      .replace(
        "#include <project_vertex>",
        "#include <project_vertex>\nvAt=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;vHurt=state.z;vEdge=edge;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec3 vAt,vEdge;varying float vHurt;uniform sampler2D quarry;${airUniforms}`,
      )
      .replace("void main() {", `${airCode}${window}void main() {`)
      .replace("#include <map_fragment>", "diffuseColor.a=clearView(vAt);")
      .replace("#include <emissivemap_fragment>", inside)
      .replace(
        "#include <lights_fragment_maps>",
        "radiance+=min(heaven(inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix),.06)*2.2,vec3(3.));",
      )
      .replace(
        "#include <opaque_fragment>",
        `outgoingLight=veil(outgoingLight,vAt,${hazeDensity.toFixed(5)});\n#include <opaque_fragment>`,
      );
  };

  const depth = new T.MeshDepthMaterial();

  depth.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float hold;attribute vec2 seat;attribute vec3 state;",
      )
      .replace("#include <begin_vertex>", swell);
  };

  const standing = new T.InstancedMesh(cluster(), material, spots.length);
  const state = stateOf(spots.length);
  standing.geometry.setAttribute("state", state);
  standing.castShadow = true;
  standing.receiveShadow = true;
  standing.customDepthMaterial = depth;
  standing.frustumCulled = false;
  const matrix = new T.Matrix4();
  const rotation = new T.Quaternion();

  for (const [i, { x, z, radius }] of spots.entries()) {
    rotation.setFromEuler(new T.Euler(0, i * 2.1, 0));
    standing.setMatrixAt(
      i,
      matrix.compose(
        new T.Vector3(x, 0, z),
        rotation,
        new T.Vector3(radius, radius * 1.06, radius),
      ),
    );
  }

  const flying = new T.InstancedMesh(shardGeometry(), material, pool);
  const shown = stateOf(pool);
  flying.geometry.setAttribute("state", shown);
  flying.castShadow = true;
  flying.customDepthMaterial = depth;
  flying.frustumCulled = false;
  flying.instanceMatrix.setUsage(T.DynamicDrawUsage);

  const shards = Array.from({ length: pool }, () => ({
    at: new T.Vector3(),
    speed: new T.Vector3(),
    spin: new T.Vector3(),
    turn: new T.Euler(),
    size: 0,
    life: 0,
  }));

  const size = new T.Vector3();
  let next = 0;
  let alive = 0;

  const fling = (slot: number, way: T.Vector3, count: number, force: number) => {
    const spot = spots[slot];

    if (!spot) {
      return;
    }

    for (let i = 0; i < count; i += 1) {
      const shard = shards[next];
      next = (next + 1) % pool;

      if (!shard) {
        continue;
      }

      const a = Math.random() * 2 * PI;
      const out = Math.random() * spot.radius * 0.8;
      const high = Math.random();
      shard.at.set(spot.x + cos(a) * out, 0.3 + high * 2.4 * spot.radius, spot.z + sin(a) * out);
      const push = force * (0.35 + Math.random() * 0.9);
      shard.speed.set(
        cos(a) * (1 + 2.2 * Math.random()) + way.x * push,
        3 * Math.random(),
        sin(a) * (1 + 2.2 * Math.random()) + way.z * push,
      );
      shard.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
      shard.spin.multiplyScalar(16);
      shard.turn.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      shard.size = min(0.42, spot.radius * (0.14 + 0.5 * Math.random() ** 2.2));
      shard.life = 1.5 + Math.random() * 1.1;
    }

    alive = pool;
  };

  const fall = (dt: number) => {
    if (alive === 0) {
      return;
    }

    alive = 0;

    for (const [i, s] of shards.entries()) {
      s.life = max(0, s.life - dt);

      if (s.life > 0) {
        alive += 1;
        s.speed.y -= 30 * dt;
        s.at.addScaledVector(s.speed, dt);
        const rest = s.size * 0.34;

        if (s.at.y < rest && hypot(s.at.x, s.at.z) < light.ground.value) {
          s.at.y = rest;
          s.speed.y = s.speed.y < -1.5 ? -s.speed.y * 0.2 : 0;
          const drag = exp(-dt * 7);
          s.speed.x *= drag;
          s.speed.z *= drag;
          s.spin.multiplyScalar(exp(-dt * 9));
        }

        s.turn.x += s.spin.x * dt;
        s.turn.y += s.spin.y * dt;
        s.turn.z += s.spin.z * dt;
      }

      size.setScalar(s.size * min(1, s.life * 2.2));
      flying.setMatrixAt(i, matrix.compose(s.at, rotation.setFromEuler(s.turn), size));
      shown.setXYZ(i, 1, 1, 0);
    }

    flying.instanceMatrix.needsUpdate = true;
    shown.needsUpdate = true;
    flying.visible = alive > 0;
  };

  flying.visible = false;

  const health = spots.map(() => full);
  const still = new T.Vector3();

  return {
    standing,
    flying,
    grown: spots.map(() => 1),
    shatter: (slot: number, way: T.Vector3) => {
      fling(slot, way, slot === 0 ? 42 : 26, 5);
    },
    update(hp: readonly number[], dt: number) {
      for (let i = 0; i < spots.length; i += 1) {
        const now = hp[i] ?? 0;
        const before = health[i] ?? 0;
        let hurt = state.getZ(i) * exp(-dt * 7);

        if (now < before && now > 0) {
          hurt = 1;
          fling(i, still, 7, 0);
        }

        health[i] = now;
        const size0 = this.grown[i] ?? 0;
        const size1 = now > 0 ? size0 + (1 - size0) * (1 - exp(-dt * 6)) : 0;
        this.grown[i] = size1;
        state.setXYZ(i, now, size1, hurt);
      }

      state.needsUpdate = true;
      fall(dt);
    },
  };
};
