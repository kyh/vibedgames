import * as T from "three";

export interface Glow {
  color: T.Color;
  /** How far it reaches, in metres. */
  distance: number;
  intensity: number;
  position: T.Vector3;
}

/**
 * A few real lights every effect shares. They never leave the scene, because a light that comes and
 * goes makes three.js rebuild every lit shader. When more ask than there are, the brightest win.
 */
export const createLamps = (count: number) => {
  const object = new T.Group();

  const lamps = Array.from({ length: count }, () => {
    const lamp = new T.PointLight("#ffffff", 0, 10, 1.7);
    object.add(lamp);

    return lamp;
  });

  return {
    object,
    shine: ({ color, distance, intensity, position }: Glow) => {
      let [dimmest] = lamps;

      for (const lamp of lamps) {
        if (lamp.intensity < (dimmest?.intensity ?? 0)) {
          dimmest = lamp;
        }
      }

      if (dimmest && intensity > dimmest.intensity) {
        dimmest.color.copy(color);
        dimmest.distance = distance;
        dimmest.intensity = intensity;
        dimmest.position.copy(position);
      }
    },
    rest: () => {
      for (const lamp of lamps) {
        lamp.intensity = 0;
      }
    },
  };
};
