import * as T from "three";
import { laneLength } from "./abilities.ts";
import type { Spell } from "./heroes.ts";
import { inReach } from "./sim.ts";
import type { Fighter, Point } from "./state.ts";

const shapes = { cone: 2, lane: 1, point: 0, self: 3 } as const;
const beyond = new T.Color(0xff_2b_1c);

/** The mark on the floor of a spell in hand: what it will strike, and the circle it can reach. */
export const reticle = (scene: T.Scene, ground: T.IUniform<number>) => {
  const uniforms = {
    ground,
    shape: { value: 0 },
    from: { value: new T.Vector2() },
    aim: { value: new T.Vector2() },
    way: { value: new T.Vector2(0, 1) },
    reach: { value: 1 },
    radius: { value: 1 },
    arc: { value: 1 },
    tint: { value: new T.Color() },
    denied: { value: 0 },
    shown: { value: 0 },
    clock: { value: 0 },
  };

  const mesh = new T.Mesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      vertexShader: `varying vec2 spot;
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  spot=p.xz;
  gl_Position=projectionMatrix*viewMatrix*p;
}`,
      fragmentShader: `varying vec2 spot;
uniform vec2 from,aim,way;
uniform vec3 tint;
uniform float ground,reach,radius,arc,denied,shown,clock;
uniform int shape;
float stroke(float d,float w){float aa=max(fwidth(d),.002);return 1.-smoothstep(w-aa,w+aa,abs(d));}
float inner(float d){float aa=max(fwidth(d),.002);return 1.-smoothstep(-aa,aa,d);}
void main(){
  vec2 p=spot-from;
  float far=length(p),along=dot(p,way),across=dot(p,vec2(way.y,-way.x));
  float d=0.,flow=0.,fade=1.,core=0.;
  if(shape==0){
    vec2 q=spot-aim;
    float r=length(q),a=atan(q.y,q.x);
    d=r-radius;
    flow=fract(r/radius*2.2+clock*.9);
    core=stroke(r-.13,.03)+stroke(abs(q.x*q.y),.004)*step(r,.55)*step(.24,r);
    fade=mix(.35,1.,smoothstep(0.,radius,r));
  }else if(shape==1){
    d=max(abs(across)-radius,abs(along-reach*.5)-reach*.5);
    flow=fract((along+abs(across)*.9)/1.9-clock*1.7);
    fade=smoothstep(-.1,1.4,along);
  }else if(shape==2){
    float a=abs(atan(across,along));
    d=max(far-reach,(a-arc)*max(far,.6));
    flow=fract(far/1.7-clock*1.7);
    fade=smoothstep(.3,1.6,far);
  }else{
    d=far-radius;
    flow=fract(far/1.5-clock*1.3);
    fade=smoothstep(.6,radius,far);
  }
  float body=inner(d);
  float edge=stroke(d+.045,.045);
  float shade=stroke(d+.045,.1);
  float chevron=smoothstep(.55,.95,flow)*body*fade;
  float limit=0.;
  if(shape==0){
    float turn=atan(p.y,p.x)*.159155;
    limit=stroke(far-reach,.05)*mix(step(.35,fract(turn*72.)),1.,denied);
  }
  float ink=clamp(edge+core+limit*.8,0.,1.);
  float alpha=max(max(ink,shade*.55),body*(.13+.05*denied)+chevron*.26);
  vec3 hue=mix(tint,vec3(1.),.45*edge*(1.-denied));
  vec3 color=mix(hue*.1,hue,clamp(ink+step(shade,.01),0.,1.));
  alpha*=shown*smoothstep(ground+.05,ground-.05,length(spot));
  if(alpha<.003)discard;
  gl_FragColor=vec4(color,alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }),
  );

  mesh.position.y = 0.045;
  mesh.renderOrder = 6;
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);

  return (a: Fighter, aim: Point, spell: Spell | undefined, dt: number) => {
    uniforms.shown.value = Math.max(0, Math.min(1, uniforms.shown.value + (spell ? dt : -dt) * 11));
    mesh.visible = uniforms.shown.value > 0;
    uniforms.from.value.set(a.x, a.z);
    mesh.position.x = a.x;
    mesh.position.z = a.z;

    if (!spell) {
      return;
    }

    const dx = aim.x - a.x;
    const dz = aim.z - a.z;
    const distance = Math.hypot(dx, dz) || 1;
    const allowed = inReach(spell, a, aim);
    uniforms.clock.value += dt;
    uniforms.shape.value = shapes[spell.shape];
    uniforms.aim.value.set(aim.x, aim.z);
    uniforms.way.value.set(dx / distance, dz / distance);
    uniforms.reach.value =
      spell.shape === "lane"
        ? laneLength(a, dx / distance, dz / distance, spell.range, spell.radius * 0.6)
        : spell.range;
    // A guard or a cloak only touches its owner.
    uniforms.radius.value = spell.radius || 1.1;
    uniforms.arc.value = spell.arc;
    uniforms.denied.value = Number(!allowed);
    uniforms.tint.value.setHex(spell.color);

    if (!allowed) {
      uniforms.tint.value.copy(beyond);
    }

    mesh.scale.setScalar(2 * (Math.max(spell.range, distance) + spell.radius + 2));
  };
};
