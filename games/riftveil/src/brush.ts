import * as T from "three";
import { jumpTime } from "./arena.ts";
import type { Fighter } from "./sim.ts";

const stroke = (pattern: "ribbon" | "arc" | "bolt") => {
  const arc = pattern === "arc";
  const bolt = pattern === "bolt";
  const positions: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];

  const strands = arc ? 17 : 7;

  for (let i = 0; i < strands; i += 1) {
    const main = i === 0;
    const steps = main ? 60 : 8;
    const start = main ? 0 : (0.9 * i) / strands;
    const fleck = 0.12 + 0.065 * Math.sin(i * 2);
    const length = main ? 1 : fleck * (arc ? 0.35 : 1);

    for (let j = 0; j <= steps; j += 1) {
      const t = j / steps;
      const f = start + length * t;
      const radius = main ? 0.92 : 1 + 0.068 * Math.cos(i * 12);
      const angle = (arc ? 4.72 : 1.89) * f;
      const pressure = Math.sin(t * Math.PI) ** 0.66 * (1.19 - 0.62 * t);
      const width = pressure * (main ? 0.15 + 0.032 * Math.sin(31 * t) : 0.038);
      const lift = main ? 0 : (i % 2 === 0 ? -1 : 1) * (0.159 + 0.018 * i);
      const index = positions.length / 3;

      for (const sign of [-1, 1]) {
        const reach = radius + sign * width;

        if (bolt) {
          const thin = width * (1.13 - 0.86 * t);
          positions.push(sign * thin + lift * 0.44, sign * thin * 0.5 - lift * 0.35, f);
        } else if (arc) {
          const radial = reach + Math.abs(lift) * (0.52 + 0.55 * t);
          positions.push(
            radial * Math.sin(angle),
            0.14 * Math.cos(9 * f) + lift + sign * width,
            radial * Math.cos(angle),
          );
        } else {
          positions.push(
            0.92 - reach * Math.cos(angle),
            0.07 * Math.sin(6 * f) + lift + sign * width,
            -reach * Math.sin(angle),
          );
        }

        uv.push(t, sign);
      }

      if (j > 0) {
        indices.push(index - 2, index - 1, index, index, index - 1, index + 1);
      }
    }
  }

  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);

  return geometry;
};

const ribbon = stroke("ribbon");
const arc = stroke("arc");
const bolt = stroke("bolt");

const paint = (tint: number) => {
  const color = new T.Color(tint);

  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { tint: { value: color } },
    vertexShader: `
      varying vec2 vStroke;
      void main() {
        vStroke = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 vStroke;
      uniform vec3 tint;
      void main() {
        float d = vStroke.y + 0.07 * sin(33.0 * vStroke.x);
        vec3 fill = tint * (d < -0.15 ? 0.52 : 1.0);
        if (abs(d - .35) < .19 + .04 * sin(22.0 * vStroke.x)) fill = mix(fill, vec3(1.), .9);
        if (abs(vStroke.y) > .86) fill = vec3(.009, .018, .032);
        gl_FragColor = vec4(fill, 1.);
        #include <colorspace_fragment>
      }`,
  });

  return { color, material };
};

interface Palm {
  aura: T.Sprite;
  hand: T.Object3D;
  scale: number;
}

const swipe = (root: T.Group, material: T.ShaderMaterial, geometry = ribbon) => {
  const mesh = new T.Mesh(geometry, material);
  mesh.visible = false;
  mesh.scale.setScalar(0);
  root.add(mesh);

  return mesh;
};

export const brushStrokes = (root: T.Group, hands: Palm[], color: number) => {
  const spell = paint(color);
  const wind = paint(0xd5_ff_f4);
  const sweepArc = swipe(root, spell.material, arc);
  const bridge = swipe(root, spell.material, bolt);
  const axis = new T.Vector3(0, 0, 1);
  const line = new T.Vector3();

  const pair = hands.map(({ aura, hand, scale }, index) => ({
    aura,
    hand,
    scale,
    side: index === 0 ? 1 : -1,
    brush: swipe(root, spell.material),
    air: swipe(root, wind.material),
  }));

  const { smoothstep } = T.MathUtils;
  let kind = "";
  let ink = color;
  let duration = 0;

  const encircle = (sweep: boolean, phase: number) => {
    sweepArc.visible = sweep && phase > 0.24 && phase < 0.95;

    if (sweepArc.visible) {
      const reach = smoothstep(phase, 0.24, 0.6);
      const width = 1 - smoothstep(phase, 0.71, 0.95);
      const radius = (0.31 + 1.5 * reach) * Math.sqrt(width);
      sweepArc.scale.set(radius, 1.1 * width * reach, radius);
      sweepArc.position.y = 1.08 - 0.09 * reach;
      sweepArc.rotation.set(0.14 - 0.13 * reach, -3.5 + phase * 5.4, 0.2 - 0.35 * reach, "ZXY");
    }
  };

  return {
    cue(motion: string, tint: number, seconds: number) {
      duration = seconds;
      kind = motion;
      ink = tint;
      spell.color.setHex(tint);
    },
    draw(a: Fighter, time: number, phase: number, weight: number) {
      const crest = smoothstep(phase, 0, 0.26) * (1 - smoothstep(phase, 0.49, 0.92));

      const lift = a.doubleJumped
        ? Math.sin(Math.PI * smoothstep(1 - a.air / jumpTime, 0, 0.62))
        : 0;

      const both = kind.startsWith("magic_2h");
      const sweep = kind === "magic_1h_sweep";
      const up = kind === "magic_1h_upward";
      const slam = kind === "magic_2h_slam";

      const pitch = up ? -1.34 : -0.22;
      const elapsed = phase * duration;
      const primary = sweep || kind === "magic_1h_forward";
      bridge.visible = primary && elapsed < 0.16 && weight > 0;
      encircle(sweep, phase);

      for (const { aura, hand, scale, side, brush, air } of pair) {
        const power = side < 0 || both ? weight : 0;
        const size = (0.18 + 0.025 * Math.sin(time * 4) + power * (0.17 + 0.47 * crest)) * scale;
        aura.scale.setScalar(size);
        aura.material.color.setHex(power > 0 ? ink : color);
        brush.visible = crest * power > 0.015;

        const launch = side < 0 && bridge.visible;

        if (brush.visible || launch) {
          hand.localToWorld(brush.position.set(0, 0.09 * scale, 0));
          root.worldToLocal(brush.position);
        }

        if (launch) {
          bridge.position.copy(brush.position);
          line.set(0, 1.12, 0.59 + elapsed * 19).sub(bridge.position);
          const taper = 1 - smoothstep(elapsed, 0.091, 0.16);
          bridge.scale.set(taper, taper, line.length());
          bridge.quaternion.setFromUnitVectors(axis, line.normalize());
        }

        if (brush.visible) {
          const span = sweep ? 1.43 : 1.1;
          const length = (both ? 0.97 : span) * Math.sqrt(power) * crest;
          brush.scale.set(side * length, length, length);
          brush.rotation.set(
            slam ? 1.23 : pitch,
            sweep ? 0.4 + 1.52 * phase : side * (0.48 - phase),
            side * -0.11,
            "YXZ",
          );
        }

        air.visible = lift > 0.015;

        if (air.visible) {
          const theta = 4.4 * (1 - a.air / jumpTime);
          air.position.set(side * Math.cos(theta) * 0.84, 0.13, side * Math.sin(theta) * 0.84);
          air.rotation.set(-0.42, -theta, 0.15, "YXZ");
          air.scale.set(-side * lift, 0.7 * lift, -side * lift);
        }
      }
    },
  };
};
