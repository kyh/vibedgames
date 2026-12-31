import * as THREE from "three";

import { RING, SHUT_TIME } from "../shared/constants.ts";
import { MID } from "../sim/map.ts";
import type { World } from "../sim/world.ts";

const NEAR = 7;
const TALL = 1.9;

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
  uniform float uLeft;
  void main() {
    float far = length(vAt);
    float turn = atan(vAt.x, vAt.y) / 6.28318 + 0.5;
    float dash = abs(fract(turn * 44.0) - 0.5);
    float body = smoothstep(0.17, 0.14, abs(far - ${RING.toFixed(2)}) + max(0.0, dash - 0.27) * 1.1);
    float used = step(turn, uWorn);
    vec3 tone = mix(vec3(1.0, 0.94, 0.76), vec3(1.0, 0.45, 0.2), used);
    float spent = step(uLeft, turn) * uShut;
    tone = mix(tone, mix(vec3(0.55, 1.0, 0.42), vec3(1.0, 0.94, 0.76), spent), uShut);
    float bold = max(used, uShut * (1.0 - spent));
    gl_FragColor = vec4(tone, body * uSeen * mix(0.62, 1.0, bold));
    #include <colorspace_fragment>
  }`;

const VEIL = `
  varying vec2 vWrap;
  uniform float uRise;
  uniform float uTime;
  vec2 leaf(float wrap, float many, float off) {
    float at = wrap * many + off;
    float id = floor(at);
    float sway = sin(uTime * 2.2 + id * 1.7) * 0.16 * vWrap.y;
    float high = (0.62 + 0.38 * abs(sin(id * 12.99))) * uRise;
    float up = vWrap.y / high;
    float wide = 0.5 * sqrt(max(0.0, 1.0 - up)) * (0.72 + 0.4 * sin(min(1.0, up) * 3.1));
    float away = abs(fract(at) - 0.5 + sway);
    float body = step(away, wide) * step(up, 1.0);
    float core = step(away, wide - 0.13) * step(up, 0.86);
    return vec2(body, core * (0.55 + 0.45 * step(fract(at) - 0.5 + sway, 0.02)));
  }
  void main() {
    vec2 rear = leaf(vWrap.x, 54.0, 0.37);
    vec2 front = leaf(vWrap.x, 42.0, 0.0);
    vec3 ink = vec3(0.09, 0.29, 0.2);
    vec3 back = mix(ink, vec3(0.2, 0.56, 0.33), rear.y);
    vec3 fore = mix(ink, vec3(0.62, 0.95, 0.42), front.y);
    vec3 tone = mix(back, fore, front.x);
    float body = max(front.x, rear.x);
    gl_FragColor = vec4(tone, body * 0.93);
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
  private readonly left = { value: 0 };

  constructor() {
    const flat = new THREE.RingGeometry(RING - 0.3, RING + 0.3, 160, 1).rotateX(-Math.PI / 2);

    const round = new THREE.CylinderGeometry(RING, RING, TALL, 160, 1, true).translate(
      0,
      TALL / 2,
      0,
    );

    const line = new THREE.Mesh(
      flat,
      paint(LAID, LINE, { uLeft: this.left, uSeen: this.seen, uShut: this.shut, uWorn: this.worn }),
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
    this.left.value = Math.max(0, (world.shutUntil - now) / SHUT_TIME);
    const tall = world.shut && !hidden ? 0.45 + 0.55 * this.left.value : 0;
    this.rise.value += (tall - this.rise.value) * ease;
    this.worn.value += (world.worn - this.worn.value) * ease;
    this.time.value = now % 1000;
    this.group.visible = this.seen.value > 0.01;
  }
}
