import * as T from "three";
import { dust } from "./dust.ts";
import { glow } from "./glow.ts";
import { rubble } from "./rubble.ts";
import { swirl } from "./streaks.ts";
import type { Stage } from "./types.ts";

const VERTEX = `
uniform float now,radius,tall,foot,power,layer,pull,turn;
varying vec2 vAt;
varying float vFace,vNear,vHigh,vLit;
uniform vec3 sun;
void main(){
  float u=uv.x*6.28318,v=uv.y;
  // Narrow at the foot and open at the top; it bends as it goes, as a real one does.
  float open=mix(foot,1.,raise(v,1.4))*(1.+.12*sin(v*9.-now*5.+layer*2.))*(1.+layer*.22);
  float r=radius*open*mix(.3,1.,power);
  vec3 at=vec3(cos(u)*r,v*tall*mix(.4,1.,power),sin(u)*r);
  at.x+=sin(now*2.3+v*3.)*radius*.22*v;
  at.z+=cos(now*1.9+v*2.6)*radius*.22*v;
  vec4 view=modelViewMatrix*vec4(at,1.);
  vec3 out_=normalize(mat3(modelViewMatrix)*vec3(cos(u),0.,sin(u)));
  vFace=abs(dot(out_,normalize(view.xyz)));
  vLit=dot(vec3(cos(u),.2,sin(u)),sun)*.5+.5;
  vAt=vec2(uv.x,v);
  vHigh=v;
  vNear=ramp(.5,2.2,-view.z);
  gl_Position=projectionMatrix*view;
}`;

const FRAGMENT = `
uniform sampler2D noise;
uniform float now,power,layer,turn,hot;
uniform vec3 color,dirt,sunlight,sky;
varying vec2 vAt;
varying float vFace,vNear,vHigh,vLit;
void main(){
  float spin=-turn*now*(.85-.25*layer);
  vec2 q=vec2(vAt.x*2.+spin-vAt.y*.9*turn,vAt.y*.55+now*.12);
  float band=texture2D(noise,q*vec2(1.,.8)+layer*.37).b;
  float lump=texture2D(noise,q*vec2(1.,1.4)+.4).g;
  float hair=texture2D(noise,vec2(vAt.x*3.+spin*1.5-vAt.y*1.6*turn,vAt.y*2.2)).b;
  float torn=band*.5+lump*.65+hair*.2;
  float body=ramp(.3+.25*vHigh,.62+.25*vHigh,torn);
  float ends=ramp(0.,.06,vHigh)*(1.-ramp(.72,1.,vHigh+(lump-.5)*.35));
  float alpha=body*ends*power*vNear*(.55+.4*(1.-vFace))*(layer<.5?1.:.55);
  vec3 dust_=mix(dirt,color*.7,ramp(.1,.9,vHigh)*.35)*(sunlight*(.15+.75*vLit)*(.35+.8*lump)+sky*.45)*(.45+.75*ramp(.3,1.,torn));
  vec3 light=dust_*alpha+color*(raise(hair,3.)*.9+raise(1.-vFace,4.)*.12)*alpha*hot;
  if(alpha<.005)discard;
  gl_FragColor=vec4(light,alpha);
}`;

const edge = new T.Vector3();
const along = new T.Vector3();
const funnel = new T.CylinderGeometry(1, 1, 1, 36, 14, true);

export interface VortexOptions {
  color: T.ColorRepresentation;
  /** Radius at the top in metres. */
  radius: number;
  tall: number;
  /** Radius at the foot against the top. Default 0.28. */
  foot?: number;
  /** What it has picked up. Left out: the floor's stone. */
  dirt?: T.ColorRepresentation;
  /** How much its edges glow. Default 1. */
  hot?: number;
  /** Turns a second, negative for the other way. Default 1.6. */
  turn?: number;
}

const make = (stage: Stage) => {
  const own = {
    color: { value: new T.Color() },
    dirt: { value: new T.Color() },
    foot: { value: 0.28 },
    hot: { value: 1 },
    power: { value: 0 },
    radius: { value: 1 },
    tall: { value: 3 },
    turn: { value: 1.6 },
  };

  const object = new T.Group();

  for (const layer of [0, 1]) {
    const mesh = new T.Mesh(
      funnel,
      glow({
        fragmentShader: FRAGMENT,
        uniforms: { ...stage.uniforms, ...own, layer: { value: layer } },
        vertexShader: VERTEX,
      }),
    );

    mesh.frustumCulled = false;
    mesh.renderOrder = 5 + layer * 0.1;
    object.add(mesh);
  }

  let ending = false;
  let since = 0;
  let beat = 0;

  const shed = () => {
    const turns = Math.sign(own.turn.value);
    const angle = Math.random() * 6.28;
    const reach = own.radius.value * own.foot.value * 1.3;
    edge.set(Math.cos(angle) * reach, 0.15, Math.sin(angle) * reach).add(object.position);
    along.set(-Math.sin(angle) * turns, 0.35, Math.cos(angle) * turns).normalize();

    dust(stage, {
      at: edge,
      count: 1,
      density: 0.4,
      life: [0.5, 0.9],
      size: [0.3, 0.35 + own.radius.value * 0.3],
      speed: [2, 4],
      spread: 0.3,
      way: along,
    });

    const high = 0.1 + Math.random() * 0.75;
    edge.copy(object.position).setY(object.position.y + high * own.tall.value);

    swirl(stage, {
      at: edge,
      climb: own.tall.value * 0.14,
      color: own.color.value,
      count: 1,
      heat: 1.1,
      radius: own.radius.value * (own.foot.value + (1 - own.foot.value) * high ** 1.4) * 1.15,
      tall: 0.2,
      turn: turns,
      width: [0.02, 0.06],
    });

    beat += 1;

    if (beat % 3 === 0) {
      edge.copy(object.position);
      rubble(stage, {
        at: edge,
        count: 1,
        life: [0.6, 1.1],
        radius: reach,
        size: [0.02, 0.07],
        speed: [3, 7],
        spread: 0.6,
      });
    }
  };

  return {
    object,
    move: (at: T.Vector3) => {
      object.position.copy(at);
    },
    end: () => {
      ending = true;
    },
    start: (options: VortexOptions) => {
      own.color.value.set(options.color);
      own.foot.value = options.foot ?? 0.28;
      own.hot.value = options.hot ?? 1;
      own.power.value = 0;
      own.radius.value = options.radius;
      own.tall.value = options.tall;
      own.turn.value = options.turn ?? 1.6;
      ending = false;

      if (options.dirt === undefined) {
        own.dirt.value.copy(stage.floor.raw);
      } else {
        own.dirt.value.set(options.dirt);
      }
    },
    update: (dt: number) => {
      own.power.value = T.MathUtils.damp(own.power.value, ending ? 0 : 1, ending ? 5 : 9, dt);
      since += dt;

      if (!ending && since > (stage.low ? 0.09 : 0.045)) {
        since = 0;
        shed();
      }

      return !ending || own.power.value > 0.02;
    },
  };
};

/** A funnel of wind and dust that stands until `end`. Returns `move` and `end`. */
export const vortex = (stage: Stage, options: VortexOptions) => {
  const one = stage.take("vortex", make);
  one.start(options);

  return one;
};
