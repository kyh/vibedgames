import type { Group } from "three";
import {
  AdditiveBlending,
  CanvasTexture,
  MathUtils,
  PointLight,
  Sprite,
  SpriteMaterial,
  Vector3,
} from "three";

interface Source {
  position: Vector3;
  color: number;
  intensity: number;
  range: number;
  distance: number;
}

const glowTexture = () => {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Streetlamp texture unavailable");
  }

  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "#ffffffff");
  gradient.addColorStop(0.085, "#ffffff83");
  gradient.addColorStop(0.36, "#ffffff1f");
  gradient.addColorStop(1, "#ffffff00");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);

  return new CanvasTexture(canvas);
};

export const streetLighting = (root: Group, camera: Vector3, limited: boolean) => {
  const sources: Source[] = [];

  const glow = new SpriteMaterial({
    map: glowTexture(),
    color: 0xff_cf_96,
    blending: AdditiveBlending,
    opacity: 0.42,
    depthWrite: false,
  });

  const slots: { light: PointLight; source: Source | null }[] = Array.from(
    { length: limited ? 3 : 5 },
    () => {
      const light = new PointLight(0xff_ff_ff, 0, 10, 2);
      light.layers.enable(1);
      root.add(light);

      return { light, source: null };
    },
  );

  const add = (x: number, y: number, z: number, lamp: boolean) => {
    const position = new Vector3(x, y, z);
    const color = lamp ? 0xff_c4_82 : 0xb6_df_ff;
    sources.push({
      position,
      color,
      intensity: lamp ? 170 : 17,
      range: lamp ? 11 : 5.6,
      distance: Infinity,
    });

    if (lamp) {
      const halo = new Sprite(glow);
      halo.position.copy(position);
      halo.position.y += 0.21;
      halo.scale.set(3.1, 2.2, 1);
      root.add(halo);
    }
  };

  const update = (dt: number) => {
    for (const source of sources) {
      source.distance = camera.distanceTo(source.position);
    }

    sources.sort((a, b) => a.distance - b.distance);
    const active = sources.slice(0, slots.length).filter((source) => source.distance < 32);

    for (const slot of slots) {
      const { light, source } = slot;

      if (source && active.includes(source)) {
        const fade = 1 - MathUtils.smoothstep(source.distance, 18, 32);
        light.intensity = MathUtils.damp(light.intensity, source.intensity * fade, 7, dt);
      } else {
        light.intensity = MathUtils.damp(light.intensity, 0, 16, dt);

        if (light.intensity < 0.4) {
          const next = active.find(
            (candidate) => !slots.some((other) => other.source === candidate),
          );

          slot.source = next ?? null;
          light.intensity = 0;

          if (next) {
            light.position.copy(next.position);
            light.color.setHex(next.color);
            light.distance = next.range;
          }
        }
      }
    }
  };

  return { add, update };
};
