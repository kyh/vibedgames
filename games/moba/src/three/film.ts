import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { WORLD } from "../data/map.ts";

/** Where a film camera looks, from how far and how low. Angles in radians. */
export interface Lens {
  x: number;
  y: number;
  /** Height of the point looked at, above the ground there. */
  h: number;
  away: number;
  /** How far the camera looks down: 0 is level with the horizon. */
  pitch: number;
  yaw: number;
  /** Vertical field of view, in degrees. */
  fov: number;
  roll?: number;
}

interface FilmStage {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  haze: (color: THREE.Color, near: number, far: number) => void;
}

const HAZE = new THREE.Color(0x93_c6_d2);
const HAZE_NEAR = 1000;
const HAZE_FAR = 5600;
const { width: W, height: H } = WORLD;

const skyMaterial = () =>
  new THREE.ShaderMaterial({
    depthWrite: false,
    fragmentShader: `
 uniform vec3 haze;
 varying vec3 dir;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
 }
 float bank(vec2 p){return noise(p)*.55+noise(p*2.1+7.)*.3+noise(p*4.3+3.)*.15;}
 void main(){
  vec3 d=normalize(dir);
  float up=max(d.y,0.);
  float side=atan(d.x,-d.z);
  vec3 col=mix(haze,vec3(.13,.44,.62),smoothstep(0.,.3,up));
  col=mix(col,vec3(.03,.17,.4),smoothstep(.22,.8,up));
  float sun=max(dot(d,normalize(vec3(-.5,.16,-1.))),0.);
  col+=vec3(1.,.55,.22)*(pow(sun,9.)*.2+pow(sun,60.)*.3);
  vec2 p=vec2(side*4.6,up*13.);
  float edge=smoothstep(.02,.07,up)*(1.-smoothstep(.2,.4,up));
  float puff=smoothstep(.48,.52,bank(p))*edge;
  float under=smoothstep(.47,.6,bank(p+vec2(.1,.3)));
  col=mix(col,mix(vec3(1.,.89,.72),vec3(.46,.62,.74),under),puff*.85);
  gl_FragColor=vec4(col,1.);
 }`,
    side: THREE.BackSide,
    uniforms: { haze: { value: HAZE } },
    vertexShader: `
 varying vec3 dir;
 void main(){
  dir=position;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
  });

const farIsles = () => {
  const isles = new THREE.Group();
  const rock = new THREE.DodecahedronGeometry(1);
  const spire = new THREE.ConeGeometry(1, 1, 7);
  const stone = new THREE.MeshLambertMaterial({ color: 0x5c_62_78, flatShading: true });
  const grass = new THREE.MeshLambertMaterial({ color: 0x74_9c_4e, flatShading: true });
  const pine = new THREE.MeshLambertMaterial({ color: 0x2b_6c_64, flatShading: true });
  let seed = 91;

  const rng = () => {
    seed = (seed * 16_807) % 2_147_483_647;

    return seed / 2_147_483_647;
  };

  const add = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    at: THREE.Vector3,
    size: THREE.Vector3,
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(at);
    mesh.scale.copy(size);
    mesh.rotation.y = rng() * 6;
    isles.add(mesh);
  };

  for (let i = 0; i < 26; i += 1) {
    const turn = (i / 26) * Math.PI * 2;
    const reach = 1 + rng() * 0.45;
    const x = W / 2 + Math.sin(turn) * (W * 0.82) * reach;
    const z = H / 2 - Math.cos(turn) * (H * 0.98) * reach;
    const s = 260 + rng() * 320;
    add(rock, stone, new THREE.Vector3(x, -70, z), new THREE.Vector3(s, s * 0.5, s * 0.8));
    add(
      rock,
      grass,
      new THREE.Vector3(x, s * 0.16, z),
      new THREE.Vector3(s * 0.88, s * 0.3, s * 0.7),
    );

    for (let k = 0; k < 8; k += 1) {
      const h = 120 + rng() * 190;
      const a = rng() * 6.28;
      const r = s * 0.6 * Math.sqrt(rng());
      add(
        spire,
        pine,
        new THREE.Vector3(x + Math.cos(a) * r, s * 0.34 + h * 0.4, z + Math.sin(a) * r * 0.8),
        new THREE.Vector3(h * 0.32, h, h * 0.32),
      );
    }
  }

  return isles;
};

const PICTURE_ASPECT = 16 / 9;

const optics = {
  tDiffuse: { value: null },
  tDepth: new THREE.Uniform<THREE.Texture | null>(null),
  lens: { value: new THREE.Vector2() },
  focus: { value: 1000 },
  blur: { value: 0.006 },
  aspect: { value: PICTURE_ASPECT },
};

const finish = new THREE.ShaderMaterial({
  fragmentShader: `
 uniform sampler2D tDiffuse;
 uniform sampler2D tDepth;
 uniform vec2 lens;
 uniform float focus;
 uniform float blur;
 uniform float aspect;
 varying vec2 vUv;
 float away(vec2 uv){
  float z=texture2D(tDepth,uv).r*2.-1.;
  return 2.*lens.x*lens.y/(lens.y+lens.x-z*(lens.y-lens.x));
 }
 float spread(float d){
  float far=smoothstep(focus*1.35,focus*3.4,d);
  float close=1.-smoothstep(focus*.34,focus*.68,d);
  return max(far*.75,close)*blur;
 }
 vec3 shoulder(vec3 c){
  float m=max(c.r,max(c.g,c.b));
  if(m<=.82)return c;
  float held=.82+.18*(1.-exp(-(m-.82)*1.3));
  return mix(c*held/m,vec3(held),smoothstep(2.4,7.,m)*.75);
 }
 void main(){
  float d=away(vUv);
  float r=spread(d);
  vec3 sum=texture2D(tDiffuse,vUv).rgb;
  float n=1.;
  if(blur>0.)for(int i=1;i<22;i++){
   float a=float(i)*2.39996;
   float q=sqrt(float(i)/22.);
   vec2 uv=vUv+vec2(cos(a)/aspect,sin(a))*q*blur;
   float w=smoothstep(q*blur-.0015,q*blur+.0005,max(r,min(spread(away(uv)),blur)));
   if(away(uv)>d+focus*.3)w=min(w,r/blur);
   sum+=texture2D(tDiffuse,uv).rgb*w;
   n+=w;
  }
  vec3 c=shoulder(sum/n);
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(l),c,1.14);
  c=mix(c,c*c*(3.-2.*c),.28);
  c=mix(c*vec3(.92,.97,1.1),c*vec3(1.04,1.,.95),smoothstep(.02,.5,l));
  vec2 v=(vUv-.5)*vec2(1.,.92);
  c*=1.-smoothstep(.16,.62,dot(v,v)*1.55)*.62;
  gl_FragColor=vec4(c,1.);
 }`,
  uniforms: optics,
  vertexShader: `
 varying vec2 vUv;
 void main(){
  vUv=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
});

/** A film camera for the battlefield: a low perspective lens with a sky, haze, far islands, bloom and depth of field. */
export const createFilm = ({ scene, renderer, haze }: FilmStage) => {
  const camera = new THREE.PerspectiveCamera(32, 16 / 9, 40, 16_000);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(13_000, 32, 24), skyMaterial());
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky, farIsles());
  scene.fog = new THREE.Fog(HAZE, HAZE_NEAR, HAZE_FAR);
  haze(HAZE, HAZE_NEAR, HAZE_FAR);

  const target = new THREE.WebGLRenderTarget(16, 9, {
    depthTexture: new THREE.DepthTexture(16, 9, THREE.FloatType),
    samples: 4,
    type: THREE.HalfFloatType,
  });

  const world = new RenderPass(scene, camera);
  const bloom = new UnrealBloomPass(new THREE.Vector2(16, 9), 0.3, 0.5, 1);
  const last = new ShaderPass(finish);
  const composer = new EffectComposer(renderer, target);

  for (const pass of [world, bloom, last, new OutputPass()]) {
    composer.addPass(pass);
  }

  let fit = "";

  return {
    render(lens: Lens, ground: number, shake: THREE.Vector3Like, width: number, height: number) {
      const size = renderer.getSize(new THREE.Vector2());

      if (size.x !== width || size.y !== height || fit !== `${width}x${height}`) {
        composer.setPixelRatio(renderer.getPixelRatio());
        composer.setSize(width, height);
        fit = `${width}x${height}`;
      }

      const flat = Math.cos(lens.pitch) * lens.away;
      const eye = ground + lens.h;
      camera.position.set(
        lens.x + Math.sin(lens.yaw) * flat + shake.x,
        eye + Math.sin(lens.pitch) * lens.away + shake.y,
        lens.y + Math.cos(lens.yaw) * flat,
      );
      camera.lookAt(lens.x, eye, lens.y);
      camera.rotateZ((lens.roll ?? 0) + shake.z);
      const tall = Math.max(1, (height * PICTURE_ASPECT) / width);
      const half = THREE.MathUtils.degToRad(lens.fov / 2);
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(half) * tall));
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      sky.position.copy(camera.position);
      optics.tDepth.value = composer.readBuffer.depthTexture;
      optics.lens.value.set(camera.near, camera.far);
      optics.focus.value = lens.away;
      optics.aspect.value = camera.aspect;
      composer.render();
    },
  };
};

export type Film = ReturnType<typeof createFilm>;
