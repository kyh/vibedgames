import * as T from "three";
import { channel } from "./channel.ts";
import { palmTrail } from "./palm-trail.ts";
import { jumpTime } from "./arena.ts";
import type { HandCast } from "./launch.ts";
import type { retarget } from "./retarget.ts";
import type { Fighter } from "./sim.ts";

const stroke = (pattern: "ribbon" | "arc" | "bolt") => {
  const arc = pattern === "arc";
  const bolt = pattern === "bolt";
  const positions: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];

  const strands = arc ? 10 : 7;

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
      const angle = arc ? 2.24 * (f - 1) : 1.89 * f;
      const pressure = Math.sin(t * Math.PI) ** 0.66 * (1.19 - 0.62 * t);
      const width = pressure * (main ? 0.15 + 0.032 * Math.sin(31 * t) : 0.038);
      const lift = main ? 0 : (i % 2 === 0 ? -1 : 1) * (0.159 + 0.018 * i);
      const index = positions.length / 3;

      for (const sign of [-1, 1]) {
        const reach = radius + sign * width;

        if (bolt) {
          const thin = sign * width * (0.94 - 0.64 * t);
          const wave = Math.sin(f * Math.PI);
          const spin = 7 * f + i * 2.4;
          const curl = wave * (0.074 + Math.abs(lift) * 0.62);
          positions.push(thin + curl * Math.cos(spin), 0.54 * thin + curl * Math.sin(spin), f);
        } else if (arc) {
          const radial = reach + Math.abs(lift) * (0.52 + 0.55 * t);
          positions.push(
            radial * Math.sin(angle),
            0.76 * (f - 0.5) + lift + sign * width,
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

/** Reserve one three-shot salvo per fighter for hits that resolve before visible flight. */
export const contactPool = (scene: T.Scene) => {
  const duration = 0.088;
  let thickness = 0.78;

  const strokes = Array.from({ length: 8 * 3 }, () => {
    const { color, material } = paint(0);

    return { mesh: new T.Mesh(bolt, material), color, age: 0 };
  });

  return {
    emit(origin: T.Vector3, end: T.Vector3, tint: number) {
      const slot = strokes.find(({ mesh }) => !mesh.parent);

      if (!slot) {
        return;
      }

      const { mesh, color } = slot;
      slot.age = 0;
      color.setHex(tint);
      mesh.position.copy(origin);
      mesh.lookAt(end);
      mesh.scale.set(thickness, thickness, origin.distanceTo(end));
      scene.add(mesh);
    },
    beginFrame(dt: number, quiet: boolean) {
      thickness = quiet ? 0.35 : 0.78;

      for (const slot of strokes) {
        const { mesh } = slot;

        if (!mesh.parent) {
          continue;
        }

        slot.age += dt;

        if (slot.age >= duration) {
          mesh.removeFromParent();
          continue;
        }

        const width = thickness * (1 - slot.age / duration) ** 2;
        mesh.scale.set(width, width, mesh.scale.z);
      }
    },
    reset() {
      for (const { mesh } of strokes) {
        mesh.removeFromParent();
      }
    },
  };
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

export const brushStrokes = (root: T.Group, hands: Palm[], color: number, hero: number) => {
  const spell = paint(color);
  const wind = paint(0xd5_ff_f4);
  const sweepArc = swipe(root, spell.material, arc);
  const bridge = swipe(root, spell.material, bolt);
  const casting = channel(root, spell.color, hero);
  const axis = new T.Vector3(0, 0, 1);
  const line = new T.Vector3();
  const focus = new T.Vector3();
  let joined = false;

  const pair = hands.map(({ aura, hand, scale }, index) => ({
    aura,
    hand,
    scale,
    side: index === 0 ? 1 : -1,
    palm: new T.Vector3(),
    trail: palmTrail(root, spell.color),
    air: swipe(root, wind.material),
  }));

  const { smoothstep } = T.MathUtils;
  let kind = "";
  let ink = color;
  let taper = 0;

  const center = (right: T.Vector3, weight: number) => {
    const [left] = pair;

    return joined && left && weight > 0 ? focus.lerpVectors(right, left.palm, 0.5) : right;
  };

  const slash = (palm: T.Vector3, phase: number) => {
    const rise = smoothstep(phase, 0.29, 0.47);
    const fade = 1 - smoothstep(phase, 0.5, 0.7);
    const weight = rise * fade;
    const reach = 0.94 * Math.sqrt(weight);
    const turn = smoothstep(phase, 0.34, 0.66);
    sweepArc.scale.set(reach, 0.43 * weight, reach);
    sweepArc.rotation.set(-0.09, 0.26 + turn * 1.05, 0.24, "ZXY");
    line.set(0, 0.38 * sweepArc.scale.y, 0.84 * reach).applyQuaternion(sweepArc.quaternion);
    root.worldToLocal(sweepArc.position.copy(palm)).sub(line);

    return weight;
  };

  return {
    light: casting.light,
    radiance: casting.radiance,
    connect: (target: T.Vector3, origin?: T.Vector3) => {
      if (taper <= 0) {
        return;
      }

      if (origin) {
        root.worldToLocal(bridge.position.copy(origin));
      }

      root.worldToLocal(line.copy(target)).sub(bridge.position);
      const distance = line.length();
      bridge.visible = distance > 0.05 && distance < 5.5;
      const width = taper * smoothstep(distance, 0.05, 0.91);
      bridge.scale.set(width, width, distance);
      bridge.quaternion.setFromUnitVectors(axis, line.normalize());
    },
    cue(motion: string, tint: number, action: string, seconds: number, source?: HandCast) {
      casting.begin(action, motion, seconds, source);
      kind = motion;
      ink = tint;
      joined = motion === "magic_2h_beam" && action !== "ward";
      spell.color.setHex(tint);
    },
    draw(
      a: Fighter,
      time: number,
      phase: number,
      weight: number,
      elapsed: number,
      quiet: boolean,
      trace: ReturnType<typeof retarget>["trace"],
    ) {
      const crest = smoothstep(phase, 0, 0.26) * (1 - smoothstep(phase, 0.49, 0.92));

      const lift = a.doubleJumped
        ? Math.sin(Math.PI * smoothstep(1 - a.air / jumpTime, 0, 0.62))
        : 0;

      const study = trace.intensity > 0;
      const both = study ? trace.both : kind.startsWith("magic_2h");

      if (study) {
        spell.color.setHex(color);
      }

      const sweep = kind === "magic_1h_sweep";
      const primary = sweep || kind === "magic_1h_forward";
      bridge.visible = false;
      taper = primary && weight > 0 ? 1 - smoothstep(elapsed, 0.091, 0.16) : 0;
      sweepArc.visible = sweep && phase > 0.29 && phase < 0.7;

      const drawPalm = ({ aura, hand, scale, side, palm, trail, air }: (typeof pair)[number]) => {
        const power = side < 0 || both ? weight : 0;
        const accent = side < 0 || both ? trace.intensity : 0;

        const size =
          (0.18 + 0.025 * Math.sin(time * 4) + 0.135 * accent + power * (0.13 + 0.32 * crest)) *
          scale;

        aura.scale.setScalar(size);
        aura.material.color.setHex(power > 0 ? ink : color);
        const launch = side < 0 && taper > 0;

        if (side < 0 || both) {
          hand.localToWorld(palm.copy(aura.position));
        }

        if (side < 0) {
          casting.draw(center(palm, weight), elapsed, weight, quiet);

          if (study) {
            casting.radiance.copy(spell.color).multiplyScalar(accent * (quiet ? 0.17 : 0.45));
          }
        }

        const arcWeight = side < 0 && sweepArc.visible ? slash(palm, phase) : 0;
        const follow = primary ? 0.54 - 0.16 * smoothstep(elapsed, 0.101, 0.21) : 0.92;
        const sizeOfTrail = (0.105 - 0.076 * arcWeight) * follow * (1 - 0.5 * Number(quiet));

        const width = study
          ? 0.065 * accent * (quiet ? 0.45 : 1)
          : sizeOfTrail * Math.sqrt(power) * (0.5 + 0.5 * crest);

        trail(palm, study ? trace.elapsed : elapsed, width);

        if (launch) {
          root.worldToLocal(bridge.position.copy(palm));
        }

        air.visible = lift > 0.015;

        if (air.visible) {
          const theta = 4.4 * (1 - a.air / jumpTime);
          air.position.set(side * Math.cos(theta) * 0.84, 0.13, side * Math.sin(theta) * 0.84);
          air.rotation.set(-0.42, -theta, 0.15, "YXZ");
          air.scale.set(-side * lift, 0.7 * lift, -side * lift);
        }
      };

      for (const hand of pair) {
        drawPalm(hand);
      }
    },
  };
};
