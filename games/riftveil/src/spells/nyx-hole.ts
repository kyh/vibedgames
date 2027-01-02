import * as T from "three";
import { glow } from "../fx/glow.ts";
import type { Stage } from "../fx/types.ts";
import { clamp01, lilac, smooth, violet } from "./nyx-ink.ts";

const HOLE = 0.27;
const REACH = 2.5;
const STONES = 30;

const VERTEX = `
uniform float reach;
varying vec3 vFrom,vTo;
void main(){
  float scale=length(modelMatrix[0].xyz);
  vec4 view=modelViewMatrix*vec4(0.,0.,0.,1.);
  view.xy+=position.xy*reach*scale*1.08;
  mat4 back=inverse(modelViewMatrix);
  vTo=(back*view).xyz;
  vFrom=(back*vec4(0.,0.,0.,1.)).xyz;
  gl_Position=projectionMatrix*view;
}`;

const FRAGMENT = `
uniform sampler2D noise;
uniform vec3 pale,murk;
uniform float age,hole,reach,open,heat;
varying vec3 vFrom,vTo;
float gas(float r,float a,float t){
  // Inner rings overtake outer ones, which shears it into threads.
  float turn=a+t*5.4/raise(r,1.2);
  vec2 at=vec2(cos(turn),sin(turn))*r;
  float bands=texture2D(noise,vec2(r*.33+turn*.04,turn*.1592)).b;
  float lumps=texture2D(noise,at*.115+t*.02).g;
  float fine=texture2D(noise,vec2(r*.9,turn*.6366+r*.2)).r;
  return bands*.5+lumps*.55+fine*.45;
}
void main(){
  // Lengths from here on are in units of the hole's own radius.
  vec3 from_=vFrom/hole,ray=normalize(vTo-vFrom);
  float far=reach/hole;
  float b=dot(from_,ray),c=dot(from_,from_)-far*far,inside=b*b-c;
  if(inside<0.)discard;
  vec3 at=from_+ray*max(-b-sqrt(inside),0.),way=ray,h=cross(at,way);
  float h2=dot(h,h),clear=1.,grown=mix(2.2,8.6,open);
  vec3 light=vec3(0.);
  for(int i=0;i<STEPS;i++){
    float r2=dot(at,at),r=sqrt(r2);
    if(r<1.)break;
    if(r>far*1.02)break;
    float stride=clamp(r*.16,.07,1.1);
    // How a ray of light falls near a mass that does not spin.
    way+=-1.5*h2*at/(r2*r2*r)*stride;
    vec3 next=at+way*stride;
    if(at.y*next.y<0.){
      vec3 hit=mix(at,next,at.y/(at.y-next.y));
      float q=length(hit);
      if(q>1.9&&q<grown){
        float a=atan(hit.z,hit.x),phase=fract(age*.35);
        float flow=mix(gas(q,a,phase/.35),gas(q,a,(phase-1.)/.35),phase);
        float edge=ramp(1.9,2.5,q)*(1.-ramp(grown*.5,grown,q));
        float thick=clamp(edge*(flow*2.5-.45),0.,1.);
        vec3 orbit=normalize(vec3(-hit.z,0.,hit.x));
        float toward=raise(1.+.45*dot(orbit,-normalize(way)),2.);
        // Ash and ink further out; only the last turn before the edge burns, lilac going into violet.
        float hot=ramp(4.3,2.,q);
        float thread=ramp(.62,1.05,flow);
        vec3 tone=murk*(.25+.9*thread)*(.5+.5*toward)+mix(murk*11.,pale,hot*hot*thread)*hot*hot*(.25+1.5*thread)*toward*heat;
        light+=clear*tone*thick;
        clear*=1.-thick*.93;
      }
    }
    at=next;
  }
  // Rays that pass closer than this never come back. The last that do are the ring.
  float pass=sqrt(h2),soft=fwidth(pass)+.02;
  float eaten=1.-ramp(2.6-soft,2.6+soft,pass);
  float ring=exp(-raise((pass-2.72)/(.1+soft),2.))*(1.-eaten);
  light+=clear*(pale*.75+murk*6.5)*ring*heat;
  float haze=exp(-max(pass-2.6,0.)*.42)*(1.-ramp(far*.35,far*.9,pass));
  float cover=max(eaten,1.-clear);
  // Light dies around it, so it is a hole also in front of a bright sky.
  cover=max(cover,.86*haze*open);
  gl_FragColor=vec4(light,cover);
  if(cover+light.r<.004)discard;
}`;

const rough = () => {
  const geometry = new T.IcosahedronGeometry(1, 1);
  const position = geometry.getAttribute("position");

  for (let i = 0; i < position.count; i += 1) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const out = 0.72 + 0.34 * Math.sin(x * 5.1 + y * 7.7 + z * 3.3);
    position.setXYZ(i, x * out * 1.15, y * out * 0.55, z * out);
  }

  return geometry;
};

const axis = new T.Vector3();
const place = new T.Vector3();
const turn = new T.Quaternion();
const grown = new T.Vector3();
const matrix = new T.Matrix4();

const make = (stage: Stage) => {
  const own = {
    age: { value: 0 },
    heat: { value: 1 },
    hole: { value: HOLE },
    murk: { value: new T.Color(violet).multiplyScalar(0.16) },
    open: { value: 0 },
    pale: { value: new T.Color(lilac) },
    reach: { value: REACH },
  };

  const object = new T.Group();

  const disc = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    glow({
      defines: { STEPS: stage.low ? 26 : 46 },
      fragmentShader: FRAGMENT,
      uniforms: { ...stage.uniforms, ...own },
      vertexShader: VERTEX,
    }),
  );

  disc.frustumCulled = false;
  disc.renderOrder = 6;

  const stones = new T.InstancedMesh(
    rough(),
    new T.MeshStandardMaterial({ color: stage.floor.raw, flatShading: true, roughness: 0.92 }),
    STONES,
  );

  stones.castShadow = true;
  stones.receiveShadow = true;
  stones.frustumCulled = false;
  object.add(disc, stones);

  const loads = Array.from({ length: STONES }, (_, i) => ({
    far: 0,
    leaves: 0,
    long: 0,
    size: 0,
    turn: 0,
    spin: 4 + (i % 7),
  }));

  let whole = 1;
  let tall = 2.5;
  let radius = 4.6;
  let clock = 0;
  let ended = true;
  let size = 0;

  const lift = (falling: number) => {
    for (const [i, one] of loads.entries()) {
      const t = (clock - one.leaves) / one.long;
      const near = one.far * (1 - clamp01(t) ** 1.7);
      const angle = one.turn + 2.9 * t * t + 0.5 * t;

      const shown =
        t > 0 && t < 1
          ? one.size * Math.min(1, t * 9) * (1 - smooth(0.82, 1, t)) * (1 - falling * 0.5)
          : 0;

      const y = T.MathUtils.lerp(0.02, tall, smooth(0.05, 0.92, t));
      place.set(Math.cos(angle) * near, y, -Math.sin(angle) * near).add(object.position);
      axis.set(Math.sin(i * 2.1), Math.cos(i * 3.7), Math.sin(i * 5.3)).normalize();
      turn.setFromAxisAngle(axis, one.spin * t * t + i);
      matrix.compose(place, turn, grown.setScalar(shown));
      stones.setMatrixAt(i, matrix);
    }

    stones.instanceMatrix.needsUpdate = true;
  };

  return {
    object,
    start: (at: T.Vector3, options: { radius: number; size: number; height: number }) => {
      object.position.copy(at);
      object.updateMatrixWorld();
      whole = options.size;
      tall = options.height;
      ({ radius } = options);
      clock = 0;
      size = 0;
      ended = false;

      for (const [i, one] of loads.entries()) {
        one.leaves = 0.06 + 0.72 * Math.random();
        one.far = radius * (0.35 + 0.62 * Math.random());
        one.long = 0.5 + Math.random() * 0.35;
        one.size = 0.05 + 0.24 * Math.random() ** 2.2 + (i < 4 ? 0.14 : 0);
        one.turn = Math.random() * 6.28;
      }

      disc.rotation.set(0.34, 0, -0.3);
    },
    set: (t: number, duration: number) => {
      clock = t;
      const opening = clamp01(t / 0.4);
      const falling = smooth(duration - 0.26, duration - 0.02, t);
      size =
        whole *
        (1 - (1 - opening) ** 3 + 0.14 * Math.sin(opening * Math.PI)) *
        (1 - falling ** 2 * 0.93);
      own.age.value = t * 1.25 + falling * 0.7;
      own.open.value = smooth(0.08, 0.6, t) * (1 - falling * 0.55);
      own.heat.value = (0.85 + 0.9 * falling) * (1 - smooth(0.7, 1, falling));
      disc.position.y = tall;
      disc.scale.setScalar(Math.max(size, 0.01));
      lift(falling);
      place.copy(object.position).setY(tall);
      const bends = (stage.reduced ? 0.35 : 1) * Math.min(1, opening * 1.2);
      stage.lens(place, REACH * 0.95 * Math.max(size, 0.2), bends);
    },
    end: () => {
      ended = true;
    },
    update: () => !ended,
  };
};

/** A black hole above `at`: `set` it every frame, then `end` it as it bursts. */
export const hole = (
  stage: Stage,
  at: T.Vector3,
  options: { radius: number; size: number; height: number },
) => {
  const one = stage.take("nyx hole", make);
  one.start(at, options);

  return one;
};
