import * as T from "three";
import { glow } from "../fx/glow.ts";
import { solid } from "../fx/solid.ts";
import type { Body, Stage } from "../fx/types.ts";

const COUNT = 10;
const LARGE = 7;
const AROUND = 1.2;

const FALLS = 0.45;

const VERTEX = `
uniform vec3 middle;
uniform vec4 state; // seconds, grown, blow, turn of the blow
attribute vec4 shard; // turn, height, size, seed
varying vec3 vBit,vBend;
varying float vBlow,vEdge;
vec3 spun(vec3 p,vec3 axis,float by){return p*cos(by)+cross(axis,p)*sin(by)+axis*dot(axis,p)*(1.-cos(by));}
vec3 place(){
  float seed=shard.w,ring=step(.7,shard.z);
  float apart=max(state.y-1.,0.),grown=clamp(min(state.y,1.)*1.7-.7*seed,0.,1.);
  grown=grown*(1.+.35*sin(grown*3.14159));
  float turn=shard.x+state.x*mix(-2.1,1.7,ring);
  float off=atan(sin(turn-state.w),cos(turn-state.w));
  // A blow drives the near plates out and turns them flat against it.
  vBlow=state.z*exp(-off*off*2.2);
  float c=cos(turn),s=sin(turn);
  vec3 out_=vec3(c,0.,s),side=vec3(-s,0.,c);
  // What passes between the camera and the fighter makes itself small and keeps low.
  vec2 eye=normalize(cameraPosition.xz-middle.xz+1e-4);
  float before=ramp(.3,.9,dot(eye,out_.xz))*ring*(1.-min(apart*4.,1.));
  vec3 at=position*shard.z*vec3(.9+.3*fract(seed*7.3),.92+.25*fract(seed*3.7),1.);
  at.x+=at.y*(fract(seed*5.1)-.5)*.3;
  vBit=position+seed*5.;
  vEdge=uv.x;
  float sway=(1.-vBlow)*.3*sin(state.x*2.3+seed*20.);
  at=spun(at,vec3(1.,0.,0.),-.2-(1.-vBlow)*.12*sin(state.x*3.+seed*9.));
  at=spun(at,vec3(0.,1.,0.),sway);
  // At the end they are flung out, and fall as they shrink.
  at=spun(at,normalize(vec3(seed-.5,.3,fract(seed*9.)-.5)),apart*(4.+5.*seed));
  at*=grown*(1.-apart*apart)*(1.-.42*before);
  float r=mix(.35,ROUND,min(grown,1.))+.3*vBlow+apart*(1.1+1.3*seed);
  float high=shard.y*(1.-.36*before)+.05*sin(state.x*2.6+seed*12.)+apart*(.7*seed-1.1*apart);
  // Ground a little round, so that the sky slides over each plate.
  vBend=side*position.x*1.1+vec3(0.,position.y*.55,0.);
  return middle+out_*(r+at.z)+side*at.x+vec3(0.,at.y+high,0.);
}
`;

const HEAD = `
uniform sampler2D noise;
uniform vec3 sun,sunlight,color;
varying vec3 vBit,vBend;
varying float vBlow,vEdge;
`;

const PAINT = `
vec3 eye=normalize(vViewPosition);
vec3 facing=normalize(normal+(viewMatrix*vec4(vBend,0.)).xyz*.55);
vec3 to=inverseTransformDirection(reflect(-eye,facing),viewMatrix);
// Hung so that they catch the sky, not the floor the camera looks down on.
float turn=atan(to.z,to.x),high=to.y*.62+.5+vBend.y*.5;
// A true mirror of the place: deep sky, white clouds, the broken walls, and warm stone below.
float cloud_=texture2D(noise,vec2(turn*.3,high*.75+.1)).g*.65+texture2D(noise,vec2(turn*.8,high*1.9)).g*.35;
vec3 above=mix(vec3(.62,.78,.95),vec3(.05,.19,.5),ramp(.05,.8,high));
above=mix(above,vec3(1.18,1.14,1.08),ramp(.46,.6,cloud_)*.92);
float wall=.1+.07*step(.5,fract(turn*2.1))+.05*texture2D(noise,vec2(turn*.6,.3)).r;
above=mix(vec3(.17,.14,.16),above,ramp(wall-.012,wall+.012,high));
vec3 below=mix(vec3(.34,.29,.27),vec3(.1,.1,.12),ramp(0.,-.35,high));
vec3 seen=mix(below,above,ramp(-.012,.012,high));
seen+=sunlight*raise(max(dot(to,sun),0.),70.)*2.6;
float split=abs(texture2D(noise,vBit.xy*.21+.2).b-.5);
seen*=1.-.6*ramp(.012,.003,split);
// A dark frame, and inside it one bright ground edge.
float bevel=ramp(.895,.905,vEdge),rim=ramp(.955,.965,vEdge);
vec3 ground_=mix(vec3(.12,.2,.28),vec3(1.1,1.15,1.15),ramp(.35,.75,fract(turn*.9+high*.8)));
seen=mix(seen,ground_,bevel);
seen=mix(seen,vec3(.02,.035,.05),rim*.8);
diffuseColor.rgb=vec3(.02);
roughnessFactor=.3;
totalEmissiveRadiance+=seen+color*vBlow*(.5+1.1*bevel);
`;

const SHELL_VERTEX = `
uniform vec3 middle;
uniform vec4 state;
varying vec3 vWay,vEye;
void main(){
  float grown=min(state.y,1.),apart=max(state.y-1.,0.);
  vec3 size=vec3(1.68,1.34,1.68)*(.5+.5*grown+apart*.5);
  vec3 at=middle+vec3(0.,1.02,0.)+position*size;
  vWay=normalize(position/size);
  vEye=cameraPosition-at;
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
}`;

const SHELL_FRAGMENT = `
uniform sampler2D noise;
uniform vec3 color;
uniform vec4 state;
varying vec3 vWay,vEye;
void main(){
  vec3 way=normalize(vWay),eye=normalize(vEye);
  float face=clamp(dot(way,eye),0.,1.),rim=raise(1.-face,3.2);
  vec3 to=reflect(-eye,way);
  float gloss=ramp(.56,.72,texture2D(noise,vec2(atan(to.z,to.x)*.3,to.y*.5)).g)*step(.1,to.y);
  // The blow runs over it from where the bolt turned.
  vec3 from=normalize(vec3(cos(state.w),.05,sin(state.w)));
  float off=acos(clamp(dot(way,from),-1.,1.)),front=(1.-state.z)*1.9;
  float ring=exp(-abs(off-front)*11.)*state.z+exp(-off*4.5)*state.z*state.z*1.3;
  float shown=min(state.y*1.4,1.)*(1.-clamp((state.y-1.)*3.5,0.,1.));
  float cover=(rim*.3+gloss*.03)*shown;
  vec3 light=mix(color,vec3(1.),.4)*(rim*.62+gloss*(.05+.2*rim)+ring*1.2)*shown;
  if(cover+light.g<.004)discard;
  gl_FragColor=vec4(light,cover);
}`;

const OUTLINE = [
  [0.02, -0.64],
  [0.24, -0.34],
  [0.3, 0.18],
  [0.12, 0.62],
  [-0.1, 0.5],
  [-0.29, 0.22],
  [-0.22, -0.3],
] as const;

const INNER = 0.9;
const THICK = 0.035;

const plateForm = () => {
  const points: number[] = [];
  const edges: number[] = [];

  for (const flat of [-THICK, THICK]) {
    for (const [i, [x, y]] of OUTLINE.entries()) {
      const [u, v] = OUTLINE[(i + 1) % OUTLINE.length] ?? OUTLINE[0];
      const [a, b, c, d] = [x * INNER, y * INNER, u * INNER, v * INNER];
      points.push(0, 0, flat, a, b, flat, c, d, flat);
      edges.push(0, 0, INNER, 0, INNER, 0);
      points.push(a, b, flat, x, y, 0, u, v, 0, a, b, flat, u, v, 0, c, d, flat);
      edges.push(INNER, 0, 1, 0, 1, 0, INNER, 0, 1, 0, INNER, 0);
    }
  }

  const form = new T.InstancedBufferGeometry();
  form.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  form.setAttribute("uv", new T.Float32BufferAttribute(edges, 2));
  const seats: number[] = [];

  for (let i = 0; i < COUNT; i += 1) {
    const large = i < LARGE;
    const turn = large ? (i / LARGE) * 6.283 : ((i - LARGE) / (COUNT - LARGE)) * 6.283 + 0.4;
    const high = large ? 1.02 + 0.12 * Math.sin(i * 2.4) : 1.75 + 0.2 * Math.sin(i * 1.7);
    seats.push(turn, high, large ? 0.98 : 0.4, (i * 0.618) % 1);
  }

  form.setAttribute("shard", new T.InstancedBufferAttribute(new Float32Array(seats), 4));
  form.instanceCount = COUNT;

  return form;
};

export interface Guard {
  body: Body;
  seconds: number;
  color: T.ColorRepresentation;
  /** It comes apart: called once, as it ends. */
  over: (body: Body) => void;
}

const make = (stage: Stage) => {
  const { noise, sun, sunlight } = stage.uniforms;

  const own = {
    color: { value: new T.Color() },
    middle: { value: new T.Vector3() },
    state: { value: new T.Vector4() },
  };

  const { depth, material } = solid({
    head: HEAD,
    paint: PAINT,
    roughness: 0.2,
    uniforms: { noise, sun, sunlight, ...own },
    vertex: VERTEX.replace("ROUND", AROUND.toFixed(2)),
  });

  const plates = new T.Mesh(plateForm(), material);
  plates.customDepthMaterial = depth;
  plates.castShadow = true;
  plates.frustumCulled = false;

  const shell = new T.Mesh(
    new T.IcosahedronGeometry(1, stage.low ? 5 : 9),
    glow({
      fragmentShader: SHELL_FRAGMENT,
      side: T.FrontSide,
      uniforms: { noise, ...own },
      vertexShader: SHELL_VERTEX,
    }),
  );

  shell.frustumCulled = false;
  shell.renderOrder = 6;
  const object = new T.Group().add(plates, shell);
  let guard: Guard | undefined;
  let left = 0;
  let apart = 0;
  let whole = false;

  return {
    object,
    body: () => (whole ? guard?.body : undefined),
    blow: (turn: number) => {
      own.state.value.z = 1;
      own.state.value.w = turn;
      left = Math.max(left, 0.22);
    },
    start: (options: Guard) => {
      guard = options;
      left = options.seconds;
      apart = 0;
      whole = true;
      own.color.value.set(options.color);
      own.state.value.set(Math.random() * 6, 0, 0, 0);
    },
    update: (dt: number) => {
      if (!guard) {
        return false;
      }

      left -= dt;
      const { value } = own.state;
      const { body } = guard;
      value.x += dt;
      value.y = Math.min(1, value.y + dt * 6);
      value.z = Math.max(0, value.z - dt * 4.5);
      body.foot(own.middle.value);

      if (left > 0 && body.alive) {
        return true;
      }

      if (whole) {
        whole = false;
        guard.over(body);
      }

      apart += dt / FALLS;
      value.y = 1 + apart;

      if (apart < 1) {
        return true;
      }

      guard = undefined;

      return false;
    },
  };
};

const raised = new Map<number, ReturnType<typeof make>>();

/** Polished plates that turn about the fighter in a clear shell, for `seconds`. */
export const guard = (stage: Stage, options: Guard) => {
  const one = stage.take("cael-guard", make);
  one.start(options);
  raised.set(options.body.index, one);
};

/** A bolt is thrown back: the plates on that side meet it. False when no guard is up. */
export const parry = (body: Body, way: T.Vector3) => {
  const one = raised.get(body.index);

  if (one?.body() !== body) {
    return false;
  }

  one.blow(Math.atan2(way.z, way.x));

  return true;
};
