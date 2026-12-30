import * as THREE from "three";
import { createLayers } from "../layers.ts";

export interface GroundCrackOptions {
  /** The light inside the cracks. */
  color?: THREE.ColorRepresentation;
  /** 0 to 1: how strong the flash is. Pass 0 for players who ask for reduced motion or flashes. */
  flash?: number;
  /** Leaves the dark cracks in the ground until `stop` or the next `play`. */
  keep?: boolean;
  /** How far the cracks run, in metres. Default 2.2. */
  radius?: number;
  /** The rock thrown up: match it to the ground. Default "#6d6459". */
  rock?: THREE.ColorRepresentation;
}

const ROCKS = 30;

const cracks = /* glsl */ `
  float jag(float x,float key){
    float i=floor(x);
    return mix(hash(vec2(i,key)),hash(vec2(i+1.,key)),fract(x))-.5;
  }
  float spokes(vec2 q,float many,float key){
    float r=length(q);
    float turn=atan(q.y,q.x)/tau*many+key;
    float cell=floor(turn);
    turn+=.62*jag(r*5.5,mod(cell,many)+key)+.22*jag(r*17.,mod(cell,many)+key+9.);
    float far=.42+.58*hash(vec2(mod(cell,many),key));
    float width=.052*(1.-smoothstep(far*.2,far,r))*(.35+.65*r);
    float d=abs(fract(turn)-.5)/many*tau*r;
    return (1.-smoothstep(width*.55,width+.006,d))*step(r,far);
  }
  float forks(vec2 q){
    float r=length(q);
    float turn=atan(q.y,q.x)/tau*9.+1.;
    float cell=mod(floor(turn),9.);
    float at=.3+.3*hash(vec2(cell,3.));
    float lean=(hash(vec2(cell,8.))>.5?1.:-1.)*(r-at)*1.5+.5*jag(r*9.,cell+5.);
    float d=abs(fract(turn)-.5-.5*lean-.62*jag(at*5.5,cell+1.))/9.*tau*r;
    float far=at+.26;
    return (1.-smoothstep(.008,.017,d*(1.+3.*sat((r-at)/.26))))*step(at,r)*step(r,far);
  }
  float plates(vec2 q){
    vec2 g=floor(q),f=fract(q);
    float a=9.,b=9.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec2 i=vec2(x,y);
      vec2 v=i+.15+.7*vec2(hash(g+i),hash(g+i+31.7))-f;
      float d=dot(v,v);
      if(d<a){b=a;a=d;}else b=min(b,d);
    }
    return sqrt(b)-sqrt(a);
  }
  float opened(float r){return smoothstep(0.,.05,p-.13*r);}
`;

/** The ground splits outward from a blow, glows, throws rock, then cools and closes, or stays as a scar. */
export const createGroundCrack = (options: GroundCrackOptions = {}) => {
  const rock = new THREE.Color(options.rock ?? "#6d6459");

  const fx = createLayers({
    color: options.color ?? "#ff7a26",
    duration: 3,
    fields: {
      lasting: options.keep === true ? 1 : 0,
      radius: options.radius ?? 2.2,
      rockB: rock.b,
      rockG: rock.g,
      rockR: rock.r,
    },
    flash: options.flash,
    hold: options.keep,
  });

  fx.disk({
    blend: "glass",
    fragment: `
      float split=max(max(spokes(q,9.,1.),spokes(q*1.3,13.,5.)*.9),forks(q));
      float middle=1.-smoothstep(.16,.5,r);
      float broken=(1.-smoothstep(.03,.12,plates(q*5.2)))*(1.-smoothstep(.28,.52,r));
      float gap=max(split,broken)*opened(r);
      vec2 lift=q-vec2(.011,-.016);
      float lip=max(max(spokes(lift,9.,1.),spokes(lift*1.3,13.,5.)*.9),forks(lift))*opened(r)*(1.-gap);
      float heat=exp(-1.5*max(0.,p-.1))*(1.-.55*r);
      vec3 ember=mix(tint*1.9,vec3(2.2,1.9,1.4),smoothstep(.45,1.,heat*(.6+middle)));
      col=mix(vec3(.018,.014,.012),ember,sat(heat*1.25));
      float scorch=.42*middle*opened(r)*smoothstep(.2,.7,fbm(q*7.));
      col=mix(col,vec3(.9,.84,.76),lip*.8*(1.-gap));
      opacity=max(max(gap,scorch),lip*.6)*(1.-(1.-lasting)*smoothstep(2.1,3.,p));
    `,
    functions: cracks,
    vertex: `pos*=radius;pos.y=.022;`,
  });

  fx.disk({
    during: [0, 1.4],
    fragment: `
      float split=max(spokes(q,9.,1.),spokes(q*1.3,13.,5.));
      col=tint*1.2;
      opacity=(.34*bell(r,.5)+.22*split)*exp(-3.2*p)*opened(r);
    `,
    functions: cracks,
    vertex: `pos*=radius*1.15;pos.y=.034;`,
  });

  fx.flare({
    during: [0, 0.14],
    fragment: `col=mix(tint*1.6,vec3(2.),bell(r,.3));opacity=bell(r,.5)*(1.-smoothstep(.02,.14,p))*flashScale;`,
    vertex: `pos.y=.25;radius=vec2(1.5,.9);`,
  });

  fx.layer({
    blend: "solid",
    count: ROCKS,
    during: [0, 2.4],
    fragment: `
      vec3 n=normalize(cross(dFdx(point3),dFdy(point3)));
      float lit=.34+.72*max(0.,dot(n,normalize(vec3(-.45,.8,.4))));
      col=vec3(rockR,rockG,rockB)*lit*(.7+.5*seed.y)+tint*.9*exp(-p*7.)*max(0.,-n.y+.35);
    `,
    geometry: new THREE.DodecahedronGeometry(1),
    vertex: `
      float up=2.1+3.*seed.x;
      float air=2.*up/12.;
      float t=min(p,air);
      float a=id*2.39996;
      float size=(.035+.085*seed.y*seed.y)*(1.-smoothstep(1.7,2.35,p-.2*seed.z));
      pos*=vec3(1.,.72,.86);
      pos.xy=spin(t*(5.+9.*seed.z)+seed.x*6.)*pos.xy;
      pos.yz=spin(t*(4.+8.*seed.x)+seed.y*6.)*pos.yz;
      pos*=size;
      pos.xz+=polar(a)*radius*(.1+.18*seed.z+t*(.5+.75*seed.y)+.03*sat((p-air)*6.));
      pos.y+=up*t-6.*t*t+size*.5;
    `,
  });

  fx.strip({
    blend: "glass",
    count: 16,
    during: [0, 1.5],
    fragment: `
      vec2 q=st*2.-1.;
      float cloud=fbm(q*1.8+seed.xy*7.);
      float age=sat((p-.08*seed.z)/1.35);
      col=mix(vec3(rockR,rockG,rockB)*.75,vec3(.8,.77,.72),.35+.4*st.y);
      opacity=.5*(1.-smoothstep(.4,.85,length(q)+.75*(cloud-.5)))*smoothstep(0.,.1,age)*(1.-smoothstep(.25,1.,age));
    `,
    segments: 1,
    vertex: `
      float age=sat((p-.08*seed.z)/1.35);
      float open=(.25+.4*seed.y)*(.4+sqrt(age));
      pos.xyz=vec3(polar(id*2.39996),0.).xzy*radius*(.12+.5*seed.x*sqrt(age));
      pos.y=open*.6+.5*age;
      pos+=vec3((uv*2.-1.)*open,0.)*facing;
    `,
  });

  return fx.effect;
};
