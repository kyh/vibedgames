import * as T from "three";
import { glow } from "../fx/glow.ts";
import { dust } from "../fx/index.ts";
import type { Stage } from "../fx/types.ts";
import { enso } from "./ren-brush.ts";
import { brush, ink, leafTone, leaves, paper } from "./ren-ink.ts";

const TALL = 4.8;
const WIDEST = 2.3;
const SEATS = 8;
const SPIN = 7.4;
const RISES = 0.42;
const FALLS = 0.95;

const girth = (y: number) => 0.4 + 0.1 * y + 0.016 * y * y;

const sway = (y: number, t: number, into: T.Vector3) =>
  into.set(0.085 * y * Math.sin(y * 0.8 - t * 2.3), y, 0.085 * y * Math.cos(y * 0.7 - t * 1.9));

const COLUMN = `
uniform float age,rise,left_;
vec2 sway(float y){return .085*y*vec2(sin(y*.8-age*2.3),cos(y*.7-age*1.9));}
float girth(float y){return .4+.1*y+.016*y*y;}`;

const VERTEX = `
varying vec3 vEye,vRay;
void main(){
  vEye=(inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz;
  vRay=position-vEye;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;

const FRAGMENT = `
uniform sampler2D noise;
uniform mat4 modelMatrix,projectionMatrix;
uniform vec3 dirt,ink,paper,jade,sunlight,sky,sun;
uniform vec4 seen_[SEATS];
varying vec3 vEye,vRay;
${COLUMN}
// Read round the axis, so every lump is drawn out into a climbing stroke.
vec3 wound(vec2 at,float y){
  float a=atan(at.y,at.x)*.159155,r=length(at);
  float h=a-age*${(SPIN / (Math.PI * 2)).toFixed(4)};
  float lump=textureLod(noise,vec2(h*2.+y*.42,y*.2-age*.22+r*.16),0.).g;
  float ridge=textureLod(noise,vec2(h*3.+y*.8,y*.34-age*.3+r*.1),0.).b;
  float band=textureLod(noise,vec2(h+y*.3,y*.13+r*.22),1.).r;
  return vec3(lump,ridge,band);
}
float funnel(vec3 p,out vec3 grain){
  grain=vec3(.5);
  float y=p.y;
  if(y<0.||y>TALL)return 0.;
  vec2 at=p.xz-sway(y);
  float r=length(at),wide=girth(y)*mix(.45,1.,rise),skirt=exp(-y*2.2);
  float limit=wide*1.5+skirt*1.5;
  if(r>limit)return 0.;
  grain=wound(at,y);
  float rough=grain.x*.6+grain.y*.55;
  float wall=1.-abs(r/wide-.84)/.58;
  float body=ramp(.05,.7,wall+(rough-.62)*2.1);
  float cloud=ramp(.1,.8,(1.-r/limit)+(rough-.6)*1.5)*skirt*.85;
  float grown=ramp(0.,.3,rise*1.3-y/TALL);
  float top=1.-ramp(TALL*.52,TALL*.97,y+(rough-.55)*2.8);
  float torn=(1.-left_)*1.5-.4;
  float hangs=ramp(torn-.2,torn+.15,y/TALL+(rough-.5)*.6);
  return max(body,cloud)*grown*top*hangs;
}
void main(){
  vec3 ray=normalize(vRay);
  vec3 a=(vec3(-WIDEST,0.,-WIDEST)-vEye)/ray,b=(vec3(WIDEST,TALL,WIDEST)-vEye)/ray;
  vec3 lo=min(a,b),hi=max(a,b);
  float from_=max(max(lo.x,lo.y),max(lo.z,0.)),until=min(hi.x,min(hi.y,hi.z));
  if(until<=from_)discard;
  float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float stride=min((until-from_)/float(STEPS),.17*30./float(STEPS));
  float t=from_+stride*jitter,seenAt=-1.,clear_=1.;
  vec3 light=vec3(0.),grain,skip;
  // Whatever of it stands between the eye and a fighter opens up, so that the fighter stays in sight.
  float veil=1.,behind=-1.;
  for(int i=0;i<SEATS;i++){
    vec3 to=seen_[i].xyz-vEye;
    float deep=dot(to,ray);
    vec3 miss=(to-ray*deep)*vec3(1.,.62,1.);
    float open_=mix(1.,ramp(.45,1.05,length(miss)),seen_[i].w);
    if(open_<1.&&deep>0.)veil=min(veil,open_),behind=max(behind,deep+.5);
  }
  for(int i=0;i<STEPS*2;i++){
    if(t>until)break;
    vec3 p=vEye+ray*t;
    float outside=length(p.xz-sway(p.y))-(girth(p.y)*1.5+exp(-p.y*2.2)*1.5);
    if(outside>stride){t+=max(stride,outside*.7);continue;}
    float d=funnel(p,grain)*(t<behind?mix(.07,1.,veil):1.);
    if(d>.005){
      float shade=exp(-funnel(p+sun*.3,skip)*2.1-funnel(p+sun*.85,skip)*1.5);
      float edge=clamp(length(p.xz-sway(p.y))/girth(p.y),0.,1.6),high=p.y/TALL;
      vec3 tone=mix(dirt,paper,.45+.5*ramp(.0,.5,high));
      // Ink wound into it in long wet bands, a thread of jade along their edge.
      float wet=ramp(.5,.63,grain.z+(grain.y-.4)*.22);
      tone=mix(tone,ink,wet*.88);
      tone=mix(tone,jade,ramp(.4,.5,grain.z)*(1.-wet)*.6);
      vec3 seen=tone*(sunlight*shade*1.15+sky*(.3+.4*edge*edge));
      seen+=mix(dirt,jade,.7)*raise(grain.y,3.)*shade*.5*(1.-wet);
      // Thunder caught in it lights it from within.
      float vein=ramp(.06,.0,abs(grain.x-.5+.12*sin(p.y*2.3-age*6.)));
      seen+=jade*vein*vein*(.35+.65*ramp(.2,.9,sin(age*17.+sin(age*7.)*3.)))*1.5;
      float block=1.-exp(-d*(5.+2.*wet)*stride);
      light+=clear_*block*seen;
      if(seenAt<0.&&clear_*(1.-block)<=.62)seenAt=t;
      clear_*=1.-block;
      if(clear_<.03)break;
    }
    t+=stride;
  }
  // Thin while it is close to the camera, whole from about seven metres on.
  float near_=mix(.16,1.,ramp(2.6,7.4,length(vEye.xz)));
  float alpha=(1.-clear_)*near_;
  if(alpha<.004)discard;
  light*=near_;
  if(seenAt<0.)seenAt=mix(from_,until,.5);
  vec4 spot=projectionMatrix*viewMatrix*modelMatrix*vec4(vEye+ray*seenAt,1.);
  gl_FragDepth=clamp(spot.z/spot.w*.5+.5,0.,1.);
  gl_FragColor=vec4(light,alpha);
}`;

const FLOOR_VERTEX = `
varying vec2 vAt;
void main(){vAt=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;

const FLOOR_FRAGMENT = `
uniform sampler2D noise;
uniform vec3 dirt,ink,sunlight,sky;
varying vec2 vAt;
${COLUMN}
void main(){
  float r=length(vAt),a=atan(vAt.y,vAt.x)*.159155;
  // Arms of dust and shade drawn in over the paving.
  float turn=a*2.-log(r+.12)*.62-age*1.1;
  float arms=textureLod(noise,vec2(turn,r*.16+age*.3),0.).b;
  float fine=textureLod(noise,vec2(a*6.-log(r+.12)*1.9-age*3.,r*.5+age*.6),0.).g;
  float amount=ramp(.3,.95,arms*.85+fine*.4)*(1.-ramp(1.,2.4,r+(fine-.5)*.7))*rise*left_;
  float shade=(1.-ramp(.1,1.9,r))*.55*rise*left_;
  float cover=clamp(amount*.6+shade,0.,.85);
  if(cover<.004)discard;
  gl_FragColor=vec4(dirt*(sunlight*.5+sky*.5)*amount*.62+ink*shade*.3,cover);
}`;

const box = new T.BoxGeometry(WIDEST * 2, TALL, WIDEST * 2).translate(0, TALL / 2, 0);
const plate = new T.CircleGeometry(2.5, 40).rotateX(-Math.PI / 2);

const rock = () => {
  const form = new T.IcosahedronGeometry(1, 1);
  const position = form.getAttribute("position");

  for (let i = 0; i < position.count; i += 1) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const out = 0.66 + 0.5 * Math.abs(Math.sin(x * 7.1 + y * 5.3 + z * 9.7));
    position.setXYZ(i, x * out, y * out * 0.66, z * out);
  }

  form.computeVertexNormals();

  return form;
};

const leaf = () => {
  const form = new T.BufferGeometry();

  const rows = [
    [-0.5, 0],
    [-0.2, 0.2],
    [0.14, 0.24],
    [0.5, 0],
  ] as const;

  const points: number[] = [];

  for (const [i, [x, w]] of rows.entries()) {
    const next = rows[i + 1];

    if (next) {
      const [u, v] = next;
      const [low, high] = [x * x * 0.7, u * u * 0.7];
      points.push(
        x,
        low + 0.06,
        -w,
        u,
        high + 0.06,
        -v,
        x,
        low,
        0,
        u,
        high + 0.06,
        -v,
        u,
        high,
        0,
        x,
        low,
        0,
        x,
        low,
        0,
        u,
        high,
        0,
        x,
        low + 0.06,
        w,
        u,
        high,
        0,
        u,
        high + 0.06,
        v,
        x,
        low + 0.06,
        w,
      );
    }
  }

  form.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  form.computeVertexNormals();

  return form;
};

interface Carried {
  axis: T.Vector3;
  delay: number;
  high: number;
  out: number;
  size: number;
  spin: number;
  turn: number;
  pace: number;
}

const carry = (count: number, size: (share: number) => number, high: number) =>
  Array.from({ length: count }, (_, i) => ({
    axis: new T.Vector3().randomDirection(),
    delay: 0.05 + Math.random() * 0.8,
    high: 0.7 + Math.random() * high,
    out: 0.95 + Math.random() * 0.45,
    pace: 0.8 + Math.random() * 0.4,
    size: size(i / count),
    spin: 2 + Math.random() * 7,
    turn: Math.random() * Math.PI * 2,
  }));

const middle = new T.Vector3();
const spot = new T.Vector3();
const along = new T.Vector3();
const up = new T.Vector3(0, 1, 0);

const seated = (stage: Stage, seat: number) => {
  try {
    return stage.body(seat);
  } catch {
    return null;
  }
};

const make = (stage: Stage) => {
  const own = {
    age: { value: 0 },
    dirt: { value: stage.floor.raw.clone().multiplyScalar(1.15) },
    ink: { value: new T.Color("#0a423f") },
    jade: { value: new T.Color("#45d8b0") },
    left_: { value: 1 },
    paper: { value: new T.Color("#8fdcc4") },
    rise: { value: 0 },
    seen_: { value: Array.from({ length: SEATS }, () => new T.Vector4()) },
  };

  const uniforms = { ...stage.uniforms, ...own };

  const defines = {
    SEATS,
    STEPS: stage.low ? 14 : 26,
    TALL: TALL.toFixed(2),
    WIDEST: WIDEST.toFixed(2),
  };

  const object = new T.Group();

  const column = new T.Mesh(
    box,
    glow({ defines, fragmentShader: FRAGMENT, side: T.BackSide, uniforms, vertexShader: VERTEX }),
  );

  const floor = new T.Mesh(
    plate,
    glow({ fragmentShader: FLOOR_FRAGMENT, uniforms, vertexShader: FLOOR_VERTEX }),
  );

  column.renderOrder = 4.5;
  column.frustumCulled = false;
  floor.position.y = 0.03;
  floor.renderOrder = 1;

  const stones = carry(stage.low ? 12 : 30, (share) => 0.03 + (1 - share) ** 3 * 0.13, 1.9);
  const litter = carry(stage.low ? 12 : 34, () => 0.15 + Math.random() * 0.17, 3.6);

  const rocks = new T.InstancedMesh(
    rock(),
    new T.MeshStandardMaterial({ color: stage.floor.raw, flatShading: true, roughness: 0.95 }),
    stones.length,
  );

  const foliage = new T.InstancedMesh(
    leaf(),
    new T.MeshStandardMaterial({ roughness: 0.75, side: T.DoubleSide }),
    litter.length,
  );

  for (let i = 0; i < litter.length; i += 1) {
    foliage.setColorAt(i, leafTone(i));
  }

  for (const mesh of [rocks, foliage]) {
    mesh.castShadow = true;
    mesh.frustumCulled = false;
  }

  object.add(floor, column, rocks, foliage);
  const place = new T.Object3D();
  let over = -1;
  let beat = 0;

  const whirl = (mesh: T.InstancedMesh, all: readonly Carried[], weight: number) => {
    const clock = own.age.value;
    const drop = Math.max(0, over);

    for (const [i, one] of all.entries()) {
      const t = Math.max(0, clock - one.delay);
      const climb = 1 - Math.exp(-t * 2.6);
      const bob = 0.18 * Math.sin(t * 2.9 + one.turn) * climb;
      const y = Math.max(0.03, one.high * climb + bob - weight * drop * drop);
      const reach = girth(y) * one.out + 1.3 * Math.exp(-t * 4) + drop * 2.2;
      const turn = one.turn + t * SPIN * 0.72 * one.pace;
      sway(y, clock, middle);
      place.position.set(middle.x + Math.cos(turn) * reach, y, middle.z + Math.sin(turn) * reach);
      place.quaternion.setFromAxisAngle(one.axis, one.spin * t);
      const shrink = 1 - T.MathUtils.smoothstep(drop, 0.5, FALLS);
      place.scale.setScalar(t > 0 ? one.size * Math.min(1, t * 7) * shrink : 0);
      place.updateMatrix();
      mesh.setMatrixAt(i, place.matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
  };

  const look = () => {
    for (const [i, seat] of own.seen_.value.entries()) {
      const body = seated(stage, i);

      if (body?.alive !== true) {
        seat.w = 0;
        continue;
      }

      body.chest(spot).sub(object.position);
      seat.set(spot.x, spot.y - 0.3, spot.z, 1);
    }
  };

  const shed = () => {
    beat += 1;
    const angle = Math.random() * Math.PI * 2;
    spot.set(Math.cos(angle) * 0.9, 0.12, Math.sin(angle) * 0.9).add(object.position);
    along.set(-Math.sin(angle), 0.06, Math.cos(angle)).normalize();

    dust(stage, {
      at: spot,
      count: 1,
      density: 0.34,
      life: [0.4, 0.8],
      rise: 0,
      size: [0.28, 0.5],
      speed: [2, 3.6],
      spread: 0.3,
      way: along,
    });

    const high = 0.5 + Math.random() * 3.4;
    sway(high, own.age.value, spot).add(object.position);

    enso(stage, {
      at: spot,
      climb: 0.7,
      color: beat % 3 === 0 ? paper : ink,
      draw: 0.16,
      from: angle,
      life: 0.4,
      radius: girth(high) * 1.1,
      solid: 0.85,
      sweep: 3.6,
      width: 0.05 + Math.random() * 0.1,
    });

    if (beat % 4 === 1) {
      spot.copy(object.position).setY(0.05);

      enso(stage, {
        at: spot,
        draw: 0.3,
        flat: true,
        from: angle,
        life: 1.5,
        radius: 0.8 + Math.random() * 0.8,
        solid: 0.5,
        sweep: 3.6 + Math.random() * 2,
        width: 0.11 + Math.random() * 0.1,
      });
    }

    if (beat % 4 === 0) {
      leaves(stage, {
        at: spot,
        count: 1,
        life: [1.6, 2.8],
        speed: [3, 5],
        spread: 0.8,
        turn: 0.8,
        way: along,
      });
    }
  };

  let since = 0;

  return {
    object,
    move: (at: T.Vector3) => {
      object.position.copy(at);
    },
    end: () => {
      over = 0;
      spot.copy(object.position).setY(1.2);

      leaves(stage, {
        at: spot,
        count: 22,
        life: [1.8, 3.4],
        radius: 1,
        speed: [3, 7],
        spread: 1.4,
        turn: 0.9,
        way: up,
      });

      brush(stage, {
        at: spot,
        count: 14,
        flare: 2.2,
        length: [1.6, 3],
        life: [0.35, 0.6],
        radius: 0.9,
        way: up,
        width: [0.03, 0.11],
      });
    },
    start: () => {
      own.age.value = 0;
      own.left_.value = 1;
      own.rise.value = 0;
      over = -1;
    },
    update: (dt: number) => {
      own.age.value += dt;
      own.rise.value = Math.min(1, own.rise.value + dt / RISES);
      since += dt;

      if (over >= 0) {
        over += dt;
        own.left_.value = Math.max(0, 1 - over / FALLS);
      } else if (since > (stage.low ? 0.1 : 0.05)) {
        since = 0;
        shed();
      }

      look();
      whirl(rocks, stones, 6);
      whirl(foliage, litter, 1.6);

      return over < FALLS;
    },
  };
};

/** A funnel of dust with ink wound through it, that carries stones and leaves. Held: `move`, `end`. */
export const funnel = (stage: Stage) => {
  const one = stage.take("ren-funnel", make);
  one.start();

  return one;
};
