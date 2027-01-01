import * as T from "three";
import type { Fighter } from "./sim.ts";
import { at } from "./sim.ts";

const joints = [
  "LeftFoot",
  "RightFoot",
  "LeftLeg",
  "RightLeg",
  "LeftUpLeg",
  "RightUpLeg",
  "Spine",
  "Spine2",
  "LeftArm",
  "RightArm",
  "LeftForeArm",
  "RightForeArm",
];

const vertex = `
uniform vec4 effects;
uniform vec3 anchors[12];
uniform vec2 velocity;
uniform float fracture;
varying vec3 eyePoint;
varying vec4 paint;

void main(){
  int i=gl_InstanceID;
  float id=float(i);
  float seed=fract(id*.618034+.3);
  float size=fract(.754877*id+.73);
  float theta=id*2.399963+seed+effects.w*.43;
  vec2 dir=vec2(cos(theta),sin(theta));
  float t=effects.w;
  float u=uv.y, a=uv.x*6.283185;
  vec3 origin=anchors[i%12];
  vec3 pos=origin;
  vec4 eye;
#ifdef FIRE
  float cycle=fract(t*(1.45+size*.84)+seed);
  float sway=theta+3.4*u-7.*t;
  float pulse=sin(3.14159*cycle);
  float intensity=effects.x*(.47+.53*pulse);
  float lengthY=(.175+size*.45)*intensity;
  if(i%12<4 && effects.y>.1) lengthY*=.26;
  float width=(.042+.058*size)*pow(1.-u,.8)*(.67+.52*sin(3.6*u))*intensity;
  pos.xz+=dir*(.084+.074*seed)+vec2(cos(a),sin(a))*width;
  pos.y+=lengthY*u-.08;
  pos.xz+=u*vec2(.064*sin(sway),.05*cos(sway+u*2.))-.044*u*u*velocity;
  eye=viewMatrix*vec4(pos,1.);
  paint=vec4(uv,seed,intensity);
#elif defined(CINDERS)
  float cycle=fract(t*(.76+size*.68)+seed);
  float width=(.005+.011*size)*sin(cycle*3.14159)*effects.x;
  pos.y+=cycle*(.63+.81*size);
  pos.xz+=dir*(.14+.33*cycle)+.08*sin(9.*cycle+theta)-.095*cycle*velocity;
  eye=viewMatrix*vec4(pos,1.);
  float spin=theta+cycle*4.;
  eye.xy+=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*position.xy*width*vec2(1.,2.62);
  paint=vec4(uv,seed,effects.x);
#elif defined(ICE)
  float amount=clamp(effects.y+fracture,0.,1.);
  float split=fracture*fracture;
  float growth=smoothstep(.0,.53,amount);
  float h=growth*(.102+.216*size)*(i%12<6?1.:.36)*(1.-.47*effects.x);
  float width=(i%12<6?1.:.62)*growth*(.025+.041*seed)*(1.-smoothstep(.5,1.,u))*(.52+.48*step(.4,u));
  float spin=theta+split*6.;
  vec2 radial=vec2(cos(a+spin),sin(a+spin));
  pos.xz+=radial*width+dir*(.058+h*u*(.69+seed)+split*(.43+.45*seed));
  pos.y+=(u-.25)*h+split*(.41+.44*size-1.08*split);
  eye=viewMatrix*vec4(pos,1.);
  paint=vec4(uv,seed,growth*(1.-smoothstep(.39,1.,fracture)));
#else
  bool branch=i>=5;
  i=i%5;
  id=float(i);
  size=fract(.754877*id+.73);
  seed=fract(id*.618034+.3);
  float cycle=fract(4.*t+size);
  float shift=floor(4.*t+size);
  float v=u;
  if(branch)u=.4+.46*v;
  int j=(i*5+int(shift))%12;
  vec3 delta=anchors[(j+5)%12]-anchors[j];
  vec3 center=anchors[j]+u*delta;
  float phase=6.283185*(seed+t*.44)+u*3.97;
  float jitter=floor(u*25.+.5);
  float noise=sin(jitter*451.+id*81.+shift*341.+sin(11.*t))*.54;
  float r=(.16+.16*size+.12*noise)*(.58+.42*sin(3.14159*u));
  pos=center+vec3(cos(phase)*r,.107*noise,sin(phase)*r);
  if(branch)pos+=vec3(-sin(phase),.53,cos(phase))*v*(.29+noise*.19);
  eye=viewMatrix*vec4(pos,1.);
  float side=uv.x*2.-1.;
  vec2 axis=(mat3(viewMatrix)*(delta+3.97*r*vec3(-sin(phase),0.,cos(phase)))).xy;
  vec2 normal2=vec2(-axis.y,axis.x)/max(.001,length(axis));
  float taper=sin(3.14159*v)*smoothstep(.0,.21,cycle)*(1.-smoothstep(.34,.83,cycle));
  eye.xy+=normal2*(branch?.012:.025)*side*(.4+.7*taper);
  paint=vec4(uv,seed,effects.z*min(1.,taper*2.7));
#endif
  eyePoint=eye.xyz;
  gl_Position=projectionMatrix*eye;
}`;

const fragment = `
varying vec3 eyePoint;
varying vec4 paint;
uniform vec4 effects;
void main(){
  float t=effects.w;
  float u=paint.y;
  float alpha=paint.w/(1.+.21*max(0.,dot(effects.xyz,vec3(1.))-1.));
  vec3 color;
#if defined(FIRE) || defined(ICE)
  vec3 n=normalize(cross(dFdx(eyePoint),dFdy(eyePoint)));
  float rim=1.-abs(dot(n,normalize(eyePoint)));
#endif
#ifdef FIRE
  float hot=1.-u+.14*sin(6.283185*paint.x*2.+paint.z*30.+9.*u-7.*t)-.42*rim;
  color=mix(vec3(.94,.018,.001),vec3(1.,.29,.007),smoothstep(.09,.3,hot));
  color=mix(color,vec3(1.,.94,.34),smoothstep(.54,.76,hot));
  alpha*=1.-smoothstep(.69,1.,u);
#elif defined(CINDERS)
  color=vec3(1.,.32+.49*paint.z,.04);
  alpha*=1.-smoothstep(.6,1.,length(paint.xy*2.-1.));
#elif defined(ICE)
  float facing=dot(n,normalize(vec3(-.46,.7,.52)));
  float glint=pow(max(0.,sin(8.*paint.z+u*3.+t*4.)),9.);
  float light=.47+.38*facing+.26*rim+.29*u+.25*glint;
  color=mix(vec3(.002,.066,.25),vec3(.11,.74,1.),smoothstep(.27,.75,light));
  color=mix(color,vec3(.91,1.,1.),smoothstep(.76,1.06,light));
  alpha*=.94;
#else
  float dist=abs(paint.x*2.-1.);
  color=mix(vec3(.32,.021,1.),vec3(1.,.83,1.),1.-smoothstep(.17,.42,dist));
  alpha*=1.-smoothstep(.41,1.,dist);
#endif
  gl_FragColor=vec4(color,alpha*smoothstep(.66,2.7,-eyePoint.z));
  #include <colorspace_fragment>
}`;

const surface = (width: number, height: number, count: number) => {
  const plane = new T.PlaneGeometry(2, 2, width, height);
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute("position", plane.getAttribute("position"));
  geometry.setAttribute("uv", plane.getAttribute("uv"));
  geometry.setIndex(plane.index);
  geometry.instanceCount = count;

  return geometry;
};

const flames = surface(7, 8, 26);
const embers = surface(1, 1, 40);
const crystals = surface(5, 2, 30);
const arcs = surface(1, 25, 10);

const spread = (value: number, remaining: number, dt: number) =>
  remaining > 0 ? Math.min(1, value + dt * 5.4, 0.2 + 5 * remaining) : 0;

export const afflictions = (scene: T.Scene) => {
  const anchors = joints.map(() => new T.Vector3());
  const effects = new T.Vector4(0, 0, 0, 0);
  const velocity = new T.Vector2();
  const fracture = { value: 0 };
  const group = new T.Group();
  group.visible = false;
  scene.add(group);

  const layer = (geometry: T.InstancedBufferGeometry, mode: string) => {
    const material = new T.ShaderMaterial({
      uniforms: {
        anchors: { value: anchors },
        effects: { value: effects },
        velocity: { value: velocity },
        fracture,
      },
      defines: { [mode]: 1 },
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      side: mode === "FIRE" ? T.FrontSide : T.DoubleSide,
      forceSinglePass: true,
    });

    const mesh = new T.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    group.add(mesh);

    return mesh;
  };

  const fire = layer(flames, "FIRE");
  const sparks = layer(embers, "CINDERS");
  const ice = layer(crystals, "ICE");
  const shock = layer(arcs, "SHOCK");
  let bones: T.Object3D[] = [];

  const clear = () => {
    effects.setScalar(0);
    fracture.value = 0;
    group.visible = false;
  };

  return {
    effects,
    clear,
    bind(root: T.Group) {
      clear();
      bones = joints.map((name) => root.getObjectByName(`mixamorig${name}`) ?? root);
    },
    draw(a: Fighter, dt: number, t: number, reduced: boolean) {
      effects.set(
        spread(effects.x, a.burn, dt),
        spread(effects.y, a.chill, dt),
        spread(effects.z, a.shock, dt),
        reduced ? t * 0.38 : t,
      );
      group.visible = effects.x + effects.y + effects.z > 0;

      if (!group.visible) {
        return;
      }

      velocity.set(a.dx, a.dz);
      fire.visible = effects.x > 0;
      sparks.visible = fire.visible && !reduced;
      ice.visible = effects.y > 0;
      shock.visible = effects.z > 0;
      fracture.value = reduced ? 0 : 1 - T.MathUtils.smoothstep(a.chill, 0, 0.32);

      for (const [i, bone] of bones.entries()) {
        bone.getWorldPosition(at(anchors, i));
      }
    },
  };
};
