import { Vector3 } from "three";

/** Where the one low sun stands, from the ground it lights. */
export const SUN_FROM = new Vector3(-21, 17, 12);

/** The same direction as a GLSL expression, for effects that shade themselves. */
export const SUN_GLSL = `normalize(vec3(${SUN_FROM.x.toFixed(1)}, ${SUN_FROM.y.toFixed(1)}, ${SUN_FROM.z.toFixed(1)}))`;
