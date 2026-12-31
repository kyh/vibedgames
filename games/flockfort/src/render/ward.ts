import * as THREE from "three";

import { RING } from "../shared/constants.ts";
import { MID } from "../sim/map.ts";
import type { World } from "../sim/world.ts";

const NEAR = 7;
const TALL = 1.5;

const paint = (
  vertexShader: string,
  fragmentShader: string,
  uniforms: THREE.ShaderMaterialParameters["uniforms"],
) =>
  new THREE.ShaderMaterial({
    depthWrite: false,
    fragmentShader,
    side: THREE.DoubleSide,
    transparent: true,
    uniforms: uniforms ?? {},
    vertexShader,
  });

const LAID = `
  varying vec2 vAt;
  void main() {
    vAt = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const ROUND = `
  varying vec2 vWrap;
  uniform float uRise;
  void main() {
    vWrap = uv;
    vec3 at = position;
    at.y *= uRise;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
  }`;

const LINE = `
  varying vec2 vAt;
  uniform float uWorn;
  uniform float uSeen;
  uniform float uShut;
  void main() {
    float far = length(vAt);
    float turn = atan(vAt.x, vAt.y) / 6.28318 + 0.5;
    float dash = abs(fract(turn * 44.0) - 0.5);
    float body = smoothstep(0.17, 0.14, abs(far - ${RING.toFixed(2)}) + max(0.0, dash - 0.27) * 1.1);
    float used = step(turn, uWorn);
    vec3 tone = mix(vec3(1.0, 0.94, 0.76), vec3(1.0, 0.45, 0.2), used);
    tone = mix(tone, vec3(0.62, 1.0, 0.55), uShut);
    gl_FragColor = vec4(tone, body * uSeen * mix(0.62, 0.95, max(used, uShut)));
    #include <colorspace_fragment>
  }`;

const VEIL = `
  varying vec2 vWrap;
  uniform float uRise;
  uniform float uTime;
  float blade(float wrap, float many, float drift) {
    float at = wrap * many + drift;
    float id = floor(at);
    float high = 0.45 + 0.55 * abs(sin(id * 12.99 + uTime * 1.3));
    float thin = abs(fract(at) - 0.5) * 2.0;
    return step(thin, 0.82 * (1.0 - vWrap.y / high));
  }
  void main() {
    float front = blade(vWrap.x, 96.0, uTime * 0.25);
    float rear = blade(vWrap.x, 70.0, -uTime * 0.2);
    vec3 tone = mix(vec3(0.42, 0.86, 0.45), vec3(0.93, 1.0, 0.66), front);
    gl_FragColor = vec4(tone, max(front * 0.8, rear * 0.5) * uRise);
    #include <colorspace_fragment>
  }`;

/** The ring round the pen: it fills as the pack overstays, then grows a hedge of light that keeps wolves out. */
export class Ward {
  readonly group = new THREE.Group();
  private readonly worn = { value: 0 };
  private readonly seen = { value: 0 };
  private readonly shut = { value: 0 };
  private readonly rise = { value: 0 };
  private readonly time = { value: 0 };

  constructor() {
    const flat = new THREE.RingGeometry(RING - 0.3, RING + 0.3, 160, 1).rotateX(-Math.PI / 2);

    const round = new THREE.CylinderGeometry(RING, RING, TALL, 160, 1, true).translate(
      0,
      TALL / 2,
      0,
    );

    const line = new THREE.Mesh(
      flat,
      paint(LAID, LINE, { uSeen: this.seen, uShut: this.shut, uWorn: this.worn }),
    );

    const veil = new THREE.Mesh(round, paint(ROUND, VEIL, { uRise: this.rise, uTime: this.time }));
    line.position.y = 0.09;
    line.renderOrder = 1;
    veil.renderOrder = 3;
    this.group.position.set(MID, 0, MID);
    this.group.add(line, veil);
  }

  update(world: World, hidden: boolean, now: number, dt: number) {
    const units = [...world.units.values()];
    const held = units.some((u) => u.puff);

    const prowled = units.some(
      (u) => u.team === "wolf" && Math.hypot(u.x - MID, u.y - MID) < RING + NEAR,
    );

    const shown = !hidden && (world.shut || (held && prowled));
    const ease = Math.min(1, dt * 7);
    this.seen.value += ((shown ? 1 : 0) - this.seen.value) * ease;
    this.shut.value += ((world.shut ? 1 : 0) - this.shut.value) * ease;
    this.rise.value += ((world.shut && !hidden ? 1 : 0) - this.rise.value) * ease;
    this.worn.value += (world.worn - this.worn.value) * ease;
    this.time.value = now % 1000;
    this.group.visible = this.seen.value > 0.01;
  }
}
