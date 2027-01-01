import { obstruction, cover } from "./arena.ts";
import * as T from "three";
import { spellsFor } from "./heroes.ts";
import type { Fighter } from "./sim.ts";
import type { sight } from "./aim.ts";

const sigil = (scene: T.Scene, radius: number, tint: number) => {
  const clock = { value: 0 };
  const intensity = { value: 1 };

  const color = { value: new T.Color(tint) };

  const plane = new T.Mesh(
    new T.PlaneGeometry(radius * 2.1, radius * 2.1),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { clock, intensity, tint: color },
      vertexShader: `varying vec2 v;void main(){v=(uv-.5)*2.1;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;uniform float clock,intensity; uniform vec3 tint;
 float line(float d,float w){return 1.-smoothstep(w,w+max(fwidth(d),.001),abs(d));}
 void main(){
 float r=length(v), a=atan(v.y,v.x);
 float segment=abs(fract(a*1.90986+clock*.036)-.5);
 float cut=smoothstep(.09,.13,segment);
 float rim=line(r-.992,.005)*smoothstep(.03,.085,segment);
 float marks=line(r-.935,.003)*cut+line(r-.961,.011)*step(.78,cos(a*72.+clock*1.357));
 float gems=line(abs(r-.89)+segment*.46-.048,.005);
 float core=line(r-.055,.005)+line(r-.115,.006)*step(.3,cos(a*4.-clock));
 float haze=step(r,1.)*(.018+.135*pow(r,7.));
 float glyph=clamp(rim+.64*marks+gems+core,0.,1.);
 gl_FragColor=vec4(mix(tint,vec3(1.),.55*glyph),intensity*(glyph+haze));
 #include <colorspace_fragment>
 }`,
    }),
  );

  plane.rotation.x = -Math.PI / 2;
  scene.add(plane);

  return { plane, clock, intensity, color };
};

export const previews = (scene: T.Scene) => {
  const rings = [
    sigil(scene, 1, 0x43_d8_ff),
    sigil(scene, 1, 0xbb_83_ff),
    sigil(scene, 1, 0xff_b5_50),
  ];

  const path = new T.Mesh(
    new T.PlaneGeometry(0.034, 1),
    new T.MeshBasicMaterial({
      color: 0xc0_fa_ff,
      transparent: true,
      depthWrite: false,
      opacity: 0.6,
    }),
  );

  path.rotation.order = "YXZ";
  path.rotation.x = -Math.PI / 2;
  const rays = [path.clone(), path.clone()];
  scene.add(path, ...rays);

  return (
    a: Fighter,
    look: typeof sight,
    t: number,
    active: boolean,
    health: readonly number[],
  ) => {
    const dx = Math.sin(look.yaw);
    const dz = -Math.cos(look.yaw);
    const spells = spellsFor(a.kit);

    for (const [index, ring] of rings.entries()) {
      const slot = index + 2;
      const spell = spells[slot];
      ring.plane.visible = active && a.cd[slot] === 0 && Boolean(spell?.radius);

      if (!spell || !ring.plane.visible) {
        continue;
      }

      const aimed = ["storm", "vortex", "meteor"].includes(spell.kind);
      const offset = aimed ? look.range : 0;
      ring.color.value.setHex(spell.color);
      ring.plane.position.set(a.x + dx * offset, 0.034 + index * 0.006, a.z + dz * offset);
      ring.plane.scale.setScalar(spell.radius);
      ring.clock.value = aimed ? -t : t;
      const brightness = look.focus ? 0.95 : 0.57;
      const aroundPlayer = look.focus ? 0.43 : 0.24;
      ring.intensity.value = aimed ? brightness : aroundPlayer;
    }

    const distance = (angle: number) => {
      const x = Math.sin(angle);
      const z = -Math.cos(angle);

      const c =
        cover[obstruction(a, { x: a.x + x * look.range, z: a.z + z * look.range }, health, 0.14)];

      if (!c) {
        return look.range;
      }

      const along = (c.x - a.x) * x + (c.z - a.z) * z;
      const across = (c.x - a.x) * z - (c.z - a.z) * x;

      return Math.max(0, along - Math.sqrt(Math.max(0, (c.radius + 0.14) ** 2 - across ** 2)));
    };

    for (const [i, ray] of rays.entries()) {
      ray.visible = active && spells[0].kind === "salvo";

      if (ray.visible) {
        const direction = look.yaw + (i === 0 ? -0.22 : 0.22);
        ray.rotation.y = -direction;
        ray.scale.y = distance(direction);
        ray.position.set(
          a.x + Math.sin(direction) * ray.scale.y * 0.5,
          0.043,
          a.z - Math.cos(direction) * ray.scale.y * 0.5,
        );
      }
    }

    path.material.color.setHex(spells[0].color);
    path.visible = active;
    path.rotation.y = -look.yaw;
    path.scale.y = distance(look.yaw);
    path.position.set(a.x + dx * path.scale.y * 0.5, 0.044, a.z + dz * path.scale.y * 0.5);
  };
};
