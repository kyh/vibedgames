import * as T from "three";
import { handCast } from "./launch.ts";
import type { HandCast } from "./launch.ts";
import { downbeat, releaseTime } from "./casting.ts";

const geometry = () => {
  const positions: number[] = [];
  const bands: number[] = [];
  const indices: number[] = [];

  for (let id = 0; id < 52; id += 1) {
    const steps = id >= 2 && id < 7 ? 36 : 1;

    for (let i = 0; i <= steps; i += 1) {
      const n = bands.length;
      positions.push(i / steps, 0, 0, i / steps, 1, 0);
      bands.push(id, id);

      if (i > 0) {
        indices.push(n - 2, n - 1, n, n, n - 1, n + 1);
      }
    }
  }

  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("band", new T.Float32BufferAttribute(bands, 1));
  g.setIndex(indices);

  return g;
};

const bandsGeometry = geometry();

const common = `
uniform float age, surge, charge, flare, mass, quiet, points;
varying vec2 q;
varying float layer, strength;
`;

const vertexShader = `${common}
attribute float band;
uniform vec3 palm, origin;
uniform float ground, overhead, outward, blend, sustain, snap;
vec2 axis(float a){return vec2(cos(a),sin(a));}
void main(){
  float u=position.x;
  q=position.xy*2.-1.;
  float v=q.y;
  float id=band;
  float seed=fract(id*.618034+.27);
  float a=id*2.39996;
  float t=age*(1.-.78*quiet);
  float bloom=1.-pow(1.-clamp(surge*4.,0.,1.),3.);
  float life=1.-smoothstep(.03,.31,surge);
  float mantle=max(life,sustain);
  float spin=t*5.3;
  float fade=1.-.65*quiet;
  vec3 p;
  vec4 eye;
  layer=id;
  if(id<.5){
    float size=(.56+.49*mass)*(.56+.44*charge+.38*bloom);
    p=vec3(size*q.x,.051,size*q.y);
    strength=ground*(.54+.38*flare+.36*snap)*fade*mantle;
  }else if(id<1.5){
    float size=(.21+.27*mass)*(.35+.72*charge+.67*bloom);
    float angle=overhead*1.4+.18+.17*bloom;
    vec3 dir=vec3(0.,sin(angle),cos(angle));
    p=origin+.12*dir+size*vec3(q.x,q.y*cos(angle),-q.y*sin(angle));
    p+=dir*bloom*(.54-.31*mass);
    strength=(.48*charge+.61*flare+.42*bloom)*life*fade;
  }else if(id<7.){
    float wing=mod(id,2.)*2.-1.;
    float tail=clamp(u+.21*surge,0.,1.);
    float theta=a+spin+wing*(tail*3.2+.27*sin(tail*7.+a+t));
    float w=pow(max(0.,sin(3.14159*u)),.8);
    float r=(.62+.24*seed+.16*mass+.23*bloom)*(1.-.18*u);
    vec2 radial=axis(theta);
    p=vec3(radial.x*r,.07+u*(1.2+seed*.45),radial.y*r);
    p=mix(p,palm,smoothstep(.14,1.,tail));
    p.y+=.13*w*sin(a+u*4.+spin);
    p+=vec3(radial.x*.67,1.,radial.y*.67)*v*w*(.011+.018*seed+.008*mass);
    strength=fade*w*(.58+.22*mass)*(.55+.45*charge)*(1.-smoothstep(-.012,.14,surge));
    if(p.z<-.05)strength*=.57;
  }else if(id<25.){
    float f=fract(seed+t*1.35);
    vec2 dir=axis(a+spin*.61);
    float r=(.69+.37*fract(id*.318)+bloom*.41)*(1.-.54*f);
    p=vec3(dir.x*r,.06+f*(1.26+seed*.51),dir.y*r);
    float w=sin(3.14159*f);
    strength=fade*w*mantle*.84;
    eye=modelViewMatrix*vec4(p,1.);
    eye.xy+=(q.x*vec2(.011,0.)+q.y*vec2(-.019*dir.y,.039+.06*seed))*w;
  }else if(id<49.){
    float f=clamp((surge+.01-seed*.045)/(.14+.16*seed),0.,1.);
    vec2 dir=axis(a);
    float radius=(.12+.59*sqrt(f))*(.53+.64*fract(id*.719));
    vec3 flight=vec3(dir*radius,(.22+1.44*seed)*f);
    if(overhead>.5)flight=vec3(flight.x,flight.z,-flight.y);
    if(outward>.5)flight=vec3(dir.x*(radius+f),.46*f*(1.-f),dir.y*(radius+f));
    p=origin+flight;
    p.y-=.21*f*f;
    strength=fade*(1.-f)*smoothstep(0.,.12,f);
    eye=modelViewMatrix*vec4(p,1.);
    vec2 tangent=(mat3(modelViewMatrix)*flight).xy;
    tangent/=max(.01,length(tangent));
    eye.xy+=q.x*vec2(-tangent.y,tangent.x)*.017+q.y*tangent*(.048+.19*seed)*(1.-f);
  }else{
    p=mix(origin,palm,overhead*smoothstep(.1,.22,surge));
    p+=vec3(0.,overhead,1.-overhead)*(.05+.145*flare);
    vec2 turn=axis(.47+id*2.094+t*1.85);
    eye=modelViewMatrix*vec4(p,1.);
    float size=.14*charge+(.43+.14*mass)*flare+.15*sustain+.23*snap;
    eye.xy+=size*(turn*q.x+vec2(-turn.y,turn.x)*q.y*.13);
    strength=fade*(.5*charge+.91*flare+.53*sustain+.41*snap);
  }
  if(id<7.)eye=modelViewMatrix*vec4(p,1.);
  strength*=blend;
  gl_Position=projectionMatrix*eye;
}`;

const fragmentShader = `${common}
uniform vec3 tint;
float stroke(float d,float w,float aa){
  return 1.-smoothstep(w-aa,w+aa,abs(d));
}
void main(){
  float alpha=strength;
  vec3 color=tint;
  float white;
  if(layer<1.5){
    float r=length(q);
    float aa=clamp(fwidth(r)*.61,.004,.051);
    float a=atan(q.y,q.x)+age*(1.-.78*quiet)*(layer<.5?2.3:-5.3);
    float sector=6.283185/points;
    float cell=mod(a+.5*sector,sector)-.5*sector;
    vec2 local=r*vec2(cos(cell),sin(cell));
    float diamond=abs(local.x-.77)+1.54*abs(local.y);
    float runes=stroke(diamond-.116,.018,aa);
    float breaks=smoothstep(.08,.16,abs(cell));
    float rim=stroke(r-.77,.016,aa)*breaks+stroke(r-.64,.009,aa);
    float inner=stroke(local.x-.49,.013,aa)*smoothstep(.04,.11,abs(cell));
    float accent=stroke(r-.895,.01,aa)*(1.-smoothstep(.16,.25,abs(cell)));
    float ray=stroke(abs(cell)*r,.016,aa)*smoothstep(.33,.54,r)*(1.-smoothstep(.62,.72,r));
    float bands=max(max(runes,rim),max(inner,accent+ray));
    float scatter=.39*exp(-abs(r-.76)*13.)+.24*exp(-abs(r-.52)*8.);
    float hot=layer<.5?.08:flare;
    float core=exp(-r*r*9.)*(.23+hot);
    white=clamp(.75*bands+1.35*core,0.,1.);
    alpha*=min(1.,bands+scatter+core);
    color=mix(tint*tint,tint,.52+.48*white);
  }else if(layer<6.5){
    float edge=abs(q.y);
    white=1.-smoothstep(.08,.49,edge);
    alpha*=1.-smoothstep(.54,1.,edge);
  }else{
    float d=abs(q.x)+abs(q.y);
    if(layer>48.5)d=abs(q.x)+abs(q.y)*(.48+4.*abs(q.x));
    white=1.-smoothstep(.08,.73,d);
    alpha*=1.-smoothstep(.47,1.,d);
  }
  gl_FragColor=vec4(mix(color,vec3(1.),white*.94),clamp(alpha,0.,1.));
  #include <colorspace_fragment>
}`;

export const channel = (root: T.Group, tint: T.Color, hero: number) => {
  const palm = new T.Vector3();
  const origin = new T.Vector3();
  const light = new T.Vector3();
  const radiance = new T.Color(0);

  const uniforms = {
    tint: { value: tint },
    palm: { value: palm },
    origin: { value: origin },
    points: { value: [6, 3, 8, 5, 4, 7][hero] ?? 6 },
    age: { value: 0 },
    charge: { value: 0 },
    flare: { value: 0 },
    surge: { value: 0 },
    mass: { value: 0 },
    ground: { value: 0 },
    overhead: { value: 0 },
    outward: { value: 0 },
    blend: { value: 0 },
    quiet: { value: 0 },
    sustain: { value: 0 },
    snap: { value: 0 },
  };

  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
  });

  const mesh = new T.Mesh(bandsGeometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 6;
  root.add(mesh);
  const { smoothstep } = T.MathUtils;
  let release = 0;
  let cast: HandCast | undefined;
  let previous = 0;
  let strike = 0;

  return {
    light,
    radiance,
    begin(kind: string, motion: string, seconds: number, source?: HandCast) {
      previous = 0;
      release = releaseTime(motion, seconds);
      cast = source ?? handCast(-1, 1, release, tint.getHex());
      strike = kind === "storm" ? downbeat(seconds) : 0;
      uniforms.mass.value = Number(kind !== "flare");
      uniforms.overhead.value = Number(kind === "storm");
      uniforms.outward.value = Number(kind === "nova" || kind === "mend");
    },
    draw(hand: T.Vector3, elapsed: number, weight: number, quiet: boolean) {
      light.copy(hand);

      if (!cast) {
        return;
      }

      if (cast.sample(hand, elapsed, elapsed - previous) && cast.contacts.length > 0) {
        release = Math.min(release, elapsed);
      }

      previous = elapsed;
      const time = elapsed - release;
      const delta = elapsed - strike;
      mesh.visible = weight > 0 && (time < 0.31 || delta < 0.14);

      if (!mesh.visible) {
        radiance.setScalar(0);

        return;
      }

      root.worldToLocal(palm.copy(hand));

      root.worldToLocal(origin.copy(cast.origin));
      const gather = smoothstep(elapsed, 0, release) * (1 - smoothstep(time, 0, 0.14));
      const flashTime = time + (1 - uniforms.mass.value) * 0.01;

      const pulse =
        smoothstep(flashTime, -0.047, 0.012) * (1 - smoothstep(flashTime, 0.012, 0.114));

      const sustain =
        strike > 0 ? 0.67 * smoothstep(time, 0.04, 0.15) * (1 - smoothstep(delta, -0.04, 0.14)) : 0;

      const snap = sustain * smoothstep(delta, -0.13, 0);
      uniforms.snap.value = snap;
      uniforms.sustain.value = sustain;
      uniforms.blend.value = smoothstep(elapsed, 0, 0.042) * smoothstep(weight, 0, 0.38);
      uniforms.age.value = elapsed;
      uniforms.charge.value = gather;
      uniforms.surge.value = time;
      uniforms.flare.value = pulse;
      uniforms.ground.value = 1 - smoothstep(root.position.y, 0, 0.15);
      uniforms.quiet.value = Number(quiet);
      radiance
        .copy(tint)
        .multiplyScalar(
          (0.52 * gather + 1.14 * pulse + 0.51 * sustain + 0.64 * snap) * (quiet ? 0.45 : 1),
        );
    },
  };
};
