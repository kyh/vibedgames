import * as T from "three";
import { glow } from "../fx/glow.ts";
import { RANDOM } from "../fx/noise.ts";
import { strip } from "../fx/swarm.ts";
import type { Stage } from "../fx/types.ts";

const VERTEX = `
uniform vec3 spot,way;
uniform vec4 form; // half its length, half its width, share that is open, lean
varying vec2 vAt;
varying float vNear;
void main(){
  float v=position.x*2.-1.,run=form.x*form.z;
  vec3 side=vec3(-way.z,0.,way.x),long_=normalize(vec3(0.,1.,0.)+side*form.w);
  // Its middle flies ahead and both ends are dragged behind.
  vec3 at=spot+(long_*v-way*v*v*.42)*run;
  vec3 across=normalize(cross(long_-way*v*.84,cameraPosition-at)+1e-5);
  at+=across*position.y*form.y;
  vAt=vec2(v,position.y);
  vec4 view=viewMatrix*vec4(at,1.);
  vNear=ramp(.5,1.8,-view.z);
  gl_Position=projectionMatrix*view;
}`;

const FRAGMENT = `
${RANDOM}
uniform sampler2D noise;
uniform vec3 color;
uniform vec4 form;
uniform vec2 beat; // seed, seconds
varying vec2 vAt;
varying float vNear;
float zigzag(float at){float i=floor(at);return mix(rnd(i),rnd(i+1.),at-i);}
void main(){
  float v=vAt.x,x=vAt.y,seed=beat.x,tick=floor(beat.y*18.);
  float taper=raise(max(1.-abs(v),0.),.75);
  float seam=((zigzag(v*2.1+seed*61.)-.5)*.5+(zigzag(v*7.+seed*23.+tick*5.)-.5)*.16)*min(taper*1.8,1.);
  float half_=taper*(.3+.2*zigzag(v*4.3+seed*97.))*form.z;
  float gap=abs(x-seam)-half_;
  float hole=1.-ramp(-.05,.02,gap);
  float edge=exp(-abs(gap)*17.)*min(taper*3.,1.);
  float halo=exp(-max(gap,0.)*4.6)*taper*(1.-ramp(.6,1.,abs(x)));
  float hair=ramp(.52,.74,texture2D(noise,vec2(x*.09+seed-beat.y*.7,v*.55+seed)).a)*halo*(1.-hole);
  // A dark mantle keeps the lit edge readable on pale stone and sky.
  float cover=max(hole*.97,halo*.42)*vNear;
  vec3 deep=vec3(.004,.012,.02)+color*.12*raise(texture2D(noise,vec2(x*.1+seed,v*.4-beat.y*.5)).g,2.);
  vec3 light=deep*hole+mix(color,vec3(1.),.5*edge)*edge*1.65+color*(halo*.16+hair*.6);
  light*=vNear;
  if(cover+light.g<.006)discard;
  gl_FragColor=vec4(light,cover);
}`;

const make = (stage: Stage) => {
  const own = {
    beat: { value: new T.Vector2() },
    color: { value: new T.Color() },
    form: { value: new T.Vector4(0.74, 0.44, 0, 0) },
    spot: { value: new T.Vector3() },
    way: { value: new T.Vector3(0, 0, 1) },
  };

  const object = new T.Mesh(
    strip(20),
    glow({
      fragmentShader: FRAGMENT,
      uniforms: { noise: stage.uniforms.noise, ...own },
      vertexShader: VERTEX,
    }),
  );

  object.frustumCulled = false;
  object.renderOrder = 6;
  const shine = { color: own.color.value, distance: 5, intensity: 5, position: own.spot.value };
  let flying = false;

  return {
    object,
    end: () => {
      flying = false;
    },
    move: (at: T.Vector3, way: T.Vector3, age: number) => {
      own.spot.value.copy(at);
      own.way.value.copy(way);
      own.beat.value.y = age;
      own.form.value.z = Math.min(1, 0.5 + age * 8);
    },
    start: (color: T.ColorRepresentation, lean: number) => {
      flying = true;
      own.color.value.set(color);
      own.beat.value.set(Math.random(), 0);
      own.form.value.z = 0;
      own.form.value.w = lean;
    },
    update: (dt: number) => {
      if (flying) {
        stage.shine(shine);
      } else {
        own.form.value.z -= dt * 14;
      }

      return own.form.value.z > 0 || flying;
    },
  };
};

/** A rift that flies: one ragged tear about 1.4 metres long, black inside, lit along both lips. */
export const dart = (stage: Stage, color: T.ColorRepresentation, lean: number) => {
  const one = stage.take("cael-dart", make);
  one.start(color, lean);

  return one;
};
