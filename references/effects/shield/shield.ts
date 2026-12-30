import * as THREE from "three";

export interface ShieldOptions {
  color?: THREE.ColorRepresentation;
  /** 0 to 1: how white it breaks. Pass 0 for players who ask for reduced motion or flashes. */
  flash?: number;
  /** What a hit burns, and the colour it breaks in. Default "#ff5a14". */
  hurt?: THREE.ColorRepresentation;
  /** In metres. Default 1.2. */
  radius?: number;
}

const HITS = 4;
const RAISE = 0.38;
const BREAK = 0.75;
const LONG_AGO = 99;

const between = (a: THREE.Vector3, b: THREE.Vector3) => a.clone().add(b).normalize();

const honeycomb = () => {
  const ball = new THREE.IcosahedronGeometry(1, 5);
  const source = ball.getAttribute("position");
  const positions: number[] = [];
  const pivots: number[] = [];
  const rims: number[] = [];

  const vertex = (point: THREE.Vector3, pivot: THREE.Vector3, rim: number) => {
    positions.push(point.x, point.y, point.z);
    pivots.push(pivot.x, pivot.y, pivot.z);
    rims.push(rim);
  };

  for (let i = 0; i < source.count; i += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(source, i);
    const b = new THREE.Vector3().fromBufferAttribute(source, i + 1);
    const c = new THREE.Vector3().fromBufferAttribute(source, i + 2);
    const middle = a.clone().add(b).add(c).normalize();

    for (const [corner, next, last] of [
      [a, b, c],
      [b, c, a],
      [c, a, b],
    ] as const) {
      vertex(corner, corner, 0);
      vertex(between(corner, next), corner, 1);
      vertex(middle, corner, 1);
      vertex(corner, corner, 0);
      vertex(middle, corner, 1);
      vertex(between(corner, last), corner, 1);
    }
  }

  ball.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("pivot", new THREE.Float32BufferAttribute(pivots, 3));
  geometry.setAttribute("rim", new THREE.Float32BufferAttribute(rims, 1));

  return geometry;
};

const VERTEX = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 pivot;
attribute float rim;
uniform float raised,broken,time,flash;
uniform vec4 hits[${HITS}];
uniform vec3 last;
varying float vRim,vSeed,vRing,vBurn,vShown,vFace,vWhite;
float sq(float x){return x*x;}
float hash(vec3 q){q=fract(q*vec3(.1031,.11369,.13787)*19.19);q+=dot(q,q.yzx+19.19);return fract((q.x+q.y)*q.z);}
void main(){
  vRim=rim;
  vSeed=hash(floor(pivot*50.+.5));
  float ring=0.,burn=0.,dent=0.;
  for(int i=0;i<${HITS};i++){
    float age=time-hits[i].w;
    float far=acos(clamp(dot(pivot,hits[i].xyz),-1.,1.));
    float alive=exp(-3.4*age)*step(0.,age);
    ring+=alive*exp(-sq((far-age*4.2)/.17));
    burn+=exp(-3.6*age)*step(0.,age)*1.3*exp(-sq(far/.5));
    dent+=exp(-11.*age)*step(0.,age)*exp(-sq(far/.5));
  }
  vRing=ring;vBurn=burn;
  float up=acos(clamp(-pivot.y,-1.,1.))/3.14159;
  vShown=smoothstep(0.,.16,raised*1.2-up-.05*vSeed);
  float away=acos(clamp(dot(pivot,last),-1.,1.))/3.14159;
  float go=clamp((broken-.22*away-.06*vSeed)/.62,0.,1.);
  float gone=smoothstep(.35,1.,go);
  vec3 q=pivot+(position-pivot)*(1.-gone)*mix(.4,1.,vShown);
  q*=1.-.1*dent+.03*ring;
  vec3 fly=normalize(pivot+last*.5+1e-4);
  q+=fly*go*(.35+.8*vSeed)*step(.0001,go)-vec3(0.,.5*go*go,0.);
  vShown*=1.-smoothstep(.5,1.,go);
  vBurn+=step(.0001,broken)*exp(-3.*go)*exp(-7.*away);
  vWhite=flash*step(.0001,broken)*exp(-9.*go)*exp(-4.5*away);
  vec4 view=modelViewMatrix*vec4(q,1.);
  vFace=abs(dot(normalize(normalMatrix*pivot),normalize(-view.xyz)));
  gl_Position=projectionMatrix*view;
  #include <logdepthbuf_vertex>
}`;

const FRAGMENT = /* glsl */ `
#include <logdepthbuf_pars_fragment>
uniform vec3 tint,hurt;
uniform float time,raised,broken;
varying float vRim,vSeed,vRing,vBurn,vShown,vFace,vWhite;
void main(){
  #include <logdepthbuf_fragment>
  float aa=fwidth(vRim)+.001;
  float line=smoothstep(.86-aa,.9,vRim);
  float glow=pow(1.-vFace,2.4);
  float idle=.5+.5*sin(time*1.7+vSeed*6.283);
  float hot=clamp(vBurn,0.,1.);
  vec3 body=mix(tint,hurt,hot);
  float front=(1.-smoothstep(.0,.9,raised))*vShown;
  vec3 col=body*(1.05+.5*vRing)+vec3(.8)*(line*vRing*.5*(1.-hot)+front*.3+vWhite);
  float opacity=vWhite*.35+line*step(.0001,broken)*.5+glow*.5+line*(.1+.3*glow)+.035*idle;
  opacity+=vRing*(.28+.5*line)+hot*(.45+.55*line)+front*.45;
  opacity=clamp(opacity*vShown,0.,1.);
  if(opacity<.004)discard;
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor=vec4(gl_FragColor.rgb*opacity,opacity*mix(.8,1.,hot));
}`;

/**
 * A honeycomb dome around a character: it builds from the ground up, ripples
 * from the exact point of each hit, and flies apart cell by cell.
 */
export const createShield = (options: ShieldOptions = {}) => {
  const hits = Array.from({ length: HITS }, () => new THREE.Vector4(0, 1, 0, -LONG_AGO));
  const last = new THREE.Vector3(0, 0, 1);
  const time: THREE.IUniform<number> = { value: 0 };
  const raised: THREE.IUniform<number> = { value: 0 };
  const broken: THREE.IUniform<number> = { value: 0 };
  let phase: "breaking" | "down" | "raising" | "up" = "down";
  let next = 0;

  const material = new THREE.ShaderMaterial({
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrc: THREE.OneFactor,
    blending: THREE.CustomBlending,
    depthWrite: false,
    forceSinglePass: true,
    fragmentShader: FRAGMENT,
    side: THREE.DoubleSide,
    transparent: true,
    uniforms: {
      broken,
      flash: { value: options.flash ?? 1 },
      hits: { value: hits },
      hurt: { value: new THREE.Color(options.hurt ?? "#ff5a14") },
      last: { value: last },
      raised,
      time,
      tint: { value: new THREE.Color(options.color ?? "#1c9cff") },
    },
    vertexShader: VERTEX,
  });

  const geometry = honeycomb();
  const object = new THREE.Mesh(geometry, material);
  object.scale.setScalar(options.radius ?? 1.2);
  object.frustumCulled = false;
  object.raycast = () => {};

  object.renderOrder = 3;
  object.visible = false;

  const active = () => phase === "raising" || phase === "up";

  const struck = (at: THREE.Vector3) => object.worldToLocal(last.copy(at)).normalize();

  return {
    /** Flies apart, starting from the side the last hit came from. */
    break: () => {
      if (active()) {
        phase = "breaking";
        broken.value = 0.001;
      }
    },

    dispose: () => {
      object.removeFromParent();
      geometry.dispose();
      material.dispose();
    },

    /** Ripples from a world-space point: pass where the shot landed or where the attacker stands. */
    hit: (at: THREE.Vector3) => {
      if (!active()) {
        return;
      }

      const from = struck(at);
      hits[next]?.set(from.x, from.y, from.z, time.value);
      next = (next + 1) % HITS;
    },

    /** Add it to the character, at chest height, so it follows them. */
    object,

    /** True while it is up or going up: block damage with this. */
    get active() {
      return active();
    },

    raise: () => {
      phase = "raising";
      raised.value = 0;
      broken.value = 0;

      for (const hit of hits) {
        hit.w = time.value - LONG_AGO;
      }

      object.visible = true;
    },

    update: (delta: number) => {
      time.value += delta;

      if (phase === "raising") {
        raised.value = Math.min(1, raised.value + delta / RAISE);
        phase = raised.value < 1 ? "raising" : "up";
      } else if (phase === "breaking") {
        broken.value += delta / BREAK;

        if (broken.value >= 1) {
          phase = "down";
          object.visible = false;
        }
      }
    },
  };
};
