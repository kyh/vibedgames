import { texture } from "./effects.ts";
import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  IcosahedronGeometry,
  ShaderMaterial,
  MeshBasicMaterial,
  Object3D,
  Sprite,
  SpriteMaterial,
  Vector3,
} from "three";
import type { MatchEvent } from "./sim.ts";

const count = 62;

const shards = Array.from({ length: count }, (_, i) => {
  const yaw = i * 2.399963;
  const y = 1 - (2 * (i + 0.5)) / count;
  const radius = Math.sqrt(1 - y * y);

  return new Vector3(radius * Math.cos(yaw), y, radius * Math.sin(yaw));
});

export class Blast {
  readonly root = new Group();
  private readonly time = { value: 0 };
  private readonly fire = { value: new Color() };
  private readonly core = new Mesh(
    new IcosahedronGeometry(1, 4),
    new ShaderMaterial({
      uniforms: { age: this.time, tint: this.fire },
      vertexShader: `
        uniform float age;
        varying vec3 p;
        varying float heat;
        void main(){
          p = normalize(position);
          float irregular = sin(14.*p.x+age*3.) * sin(9.*p.y+p.z*6.) * cos(8.*p.z-age*6.);
          vec3 n = normalize(normalMatrix * p);
          heat = n.z - .34*irregular;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p*(1.+.4*irregular),1.);
        }`,
      fragmentShader: `
        varying vec3 p;
        varying float heat;
        uniform float age;
        uniform vec3 tint;
        void main(){
          float ripple = sin(15.*p.y+cos(p.z*9.)+age*6.) * cos(12.*p.x-sin(11.*p.y));
          float a = heat + ripple*.26;
          if (age > .16 && (a < 1.3*age-.49 || a > 1.61-1.4*age)) discard;
          vec3 c = a>.64 ? vec3(1.,.98,.77) : mix(tint * .65, vec3(1.), .7*step(.39,a));
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    }),
  );
  private readonly flash = new Sprite(
    new SpriteMaterial({
      blending: AdditiveBlending,
      map: texture(),
      depthWrite: false,
      transparent: true,
    }),
  );
  private readonly pieces = new InstancedMesh(
    new CylinderGeometry(3.7, 3.1, 0.9, 5),
    new MeshBasicMaterial({ side: DoubleSide }),
    count,
  );
  private readonly pose = new Object3D();
  private readonly tint = new Color();
  private age = 1;
  private side = 1;

  constructor() {
    this.pieces.frustumCulled = false;
    this.root.add(this.pieces, this.flash, this.core);
    this.clear();
  }

  clear() {
    this.root.visible = false;
    this.age = 1;
  }

  start(e: MatchEvent) {
    this.age = 0;
    this.side = e.team === 0 ? -1 : 1;
    this.root.position.set(e.x, e.z + 10, e.y);
    this.root.visible = true;
    this.flash.material.color.set(e.team === 0 ? "#6cdbff" : "#ffbd57");
    const teamColor = e.team === 0 ? "#30baff" : "#ff590f";
    this.fire.value.set(teamColor);

    for (let i = 0; i < count; i += 1) {
      const color = i % 5 === 0 ? "#fff6bf" : teamColor;
      this.pieces.setColorAt(i, this.tint.set(i % 3 ? color : "#ffffff"));
    }

    if (this.pieces.instanceColor) {
      this.pieces.instanceColor.needsUpdate = true;
    }
  }

  update(dt: number) {
    if (!this.root.visible) {
      return;
    }

    this.age += dt;
    const t = this.age;

    if (t >= 0.94) {
      this.clear();

      return;
    }

    this.time.value = Math.min(1, t / 0.7);
    this.core.visible = t < 0.57;
    this.core.position.set(this.side * t * 40, t * 29, 0);
    this.core.scale.setScalar(9 + 18 * (1 - Math.exp(-t * 10)));
    this.flash.visible = t < 0.18;
    this.flash.material.opacity = Math.max(0, 1 - t / 0.18) ** 2;
    this.flash.scale.setScalar(14 + 175 * t);
    const { pose } = this;

    for (const [i, ray] of shards.entries()) {
      const duration = 0.5 + (0.43 * ((i * 23) % 31)) / 31;
      const f = Math.min(1, t / duration);
      const reach = 9 + (55 + 15 * Math.sin(i * 3.1)) * (1 - (1 - f) ** 2);
      pose.position.copy(ray).multiplyScalar(reach);
      pose.position.x += this.side * (reach - 9) * 0.69;
      pose.position.y += (53 + 22 * Math.sin(i)) * t - 111 * t * t;
      pose.rotation.set(i + t * 8, i * 3 - t * 13, i * 5 + t * 18);
      pose.scale.setScalar((1 - f * f) * (i % 4 ? 1 : 1.52));
      pose.updateMatrix();
      this.pieces.setMatrixAt(i, pose.matrix);
    }

    this.pieces.instanceMatrix.needsUpdate = true;
  }
}
