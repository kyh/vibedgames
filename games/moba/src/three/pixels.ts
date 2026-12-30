import * as T from "three";

/** World units covered by one drawn pixel, so a hero keeps the size of its sheet. */
export const ART = 0.86;

const RAMPS = {
  ink: ["161c2e", "161c2e", "161c2e", "161c2e"],
  pale: ["d5b583", "efe1ab", "efe1ab", "ffffff"],
  skin: ["977b6b", "d5b583", "d5b583", "efe1ab"],
  hair: ["977b6b", "d5b583", "efe1ab", "ffffff"],
  white: ["ede6ac", "ffffff", "ffffff", "ffffff"],
  blueCloth: ["404e75", "3e8698", "5ab3ac", "5ab3ac"],
  redCloth: ["693d5b", "b65555", "c5836e", "c5836e"],
  blueDeep: ["404e75", "404e75", "3e8698", "3e8698"],
  redDeep: ["693d5b", "693d5b", "b65555", "b65555"],
  goblin: ["417168", "38b251", "95d562", "95d562"],
  moss: ["3a5251", "417168", "417168", "38b251"],
  stick: ["514744", "685757", "9e7466", "d5b583"],
  flame: ["d9945f", "ffed44", "ffed44", "fff7a8"],
  dynamite: ["ab6282", "f76666", "f76666", "ffcfb4"],
  yolk: ["d9945f", "f4e341", "f4e341", "ffffff"],
  bone: ["a88774", "c8a876", "efe1ab", "efe1ab"],
  socket: ["161c2e", "161c2e", "ff4242", "ff4242"],
  steel: ["688c8a", "9cbeaa", "b8d2c3", "d4edc2"],
  bark: ["494544", "7a6756", "9f976a", "c8a876"],
  fur: ["af8c58", "efe054", "efe054", "f7ee94"],
  belly: ["7a6756", "af8c58", "af8c58", "efe054"],
  mane: ["3b3434", "514744", "6d5e51", "7d6d5e"],
  spot: ["8c6f84", "b492a7", "b492a7", "b492a7"],
  hide: ["435060", "667279", "78a7ab", "b8d2c3"],
  hoof: ["2b2e40", "3e4151", "576064", "667279"],
  horn: ["92806f", "cfbb85", "e9e5b2", "ffffff"],
  gold: ["b48355", "dab570", "ffed44", "ffffff"],
  rock: ["506a69", "669d9d", "8cc3c4", "d0deb5"],
  blueWall: ["483f61", "435b7d", "448e9f", "5ab9bb"],
  redWall: ["543c56", "754867", "b65555", "c5836e"],
  blueCrown: ["448e9f", "5ab9bb", "8fe2b9", "c6f0db"],
  redCrown: ["b65555", "c5836e", "dab189", "efe1ab"],
  timber: ["5a4646", "866353", "b48355", "dab570"],
  plank: ["866353", "b48355", "dab570", "dab570"],
  blueMagic: ["3e8698", "4fd6e0", "a6fbf1", "ffffff"],
  redMagic: ["b65555", "ff6a45", "ffc07a", "ffffff"],
  amber: ["a35a2a", "dc8a2c", "ffc14e", "fff0a8"],
  storm: ["4b3a8c", "7a58cf", "a98bf0", "ece0ff"],
} as const;

export type Ramp = keyof typeof RAMPS;

export type TeamRamp = "Cloth" | "Deep" | "Wall" | "Crown" | "Magic";

const names = Object.keys(RAMPS);

export const isRamp = (value: unknown): value is Ramp => names.some((name) => name === value);

export const rampRow = (ramp: Ramp) => names.indexOf(ramp);

const paintRamps = () => {
  const rows = Object.values(RAMPS);
  const pixels = new Uint8Array(rows.length * 16);

  for (const [j, row] of rows.entries()) {
    for (const [i, hex] of row.entries()) {
      const parts = [hex.slice(0, 2), hex.slice(2, 4), hex.slice(4), "ff"];
      pixels.set(
        parts.map((part) => Number.parseInt(part, 16)),
        (j * 4 + i) * 4,
      );
    }
  }

  const texture = new T.DataTexture(pixels, 4, rows.length);
  texture.needsUpdate = true;

  return texture;
};

let ramps: T.DataTexture | null = null;

const sharedRamps = () => {
  ramps ??= paintRamps();

  return ramps;
};

/** Surface patterns drawn in whole pixels on top of a ramp. */
export const GRAIN = {
  none: 0,
  flat: 1,
  brush: 2,
  brick: 3,
  plank: 4,
  bright: 5,
  dark: 6,
  fire: 7,
};

export const JOINTS = 12;

const inkVertex = `
attribute vec4 data;
uniform mat4 joints[${JOINTS}];
varying vec3 facing;
varying vec2 grid;
flat varying vec3 look;
void main(){
 mat4 bone=joints[int(data.y+.5)];
 mat4 whole=modelMatrix*bone;
 vec4 world=whole*vec4(position,1.);
 facing=mat3(whole)*normal;
 grid=uv;
 look=data.xzw;
 gl_Position=projectionMatrix*viewMatrix*world;
}`;

const inkFragment = `
uniform sampler2D ramps;
uniform float seed;
uniform float fade;
uniform vec4 flash;
varying vec3 facing;
varying vec2 grid;
flat varying vec3 look;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.547);}
float bayer(vec2 p){
 ivec2 q=ivec2(p)&3;
 int n=q.x+q.y*4;
 float v[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
 return (v[n]+.5)/16.;
}
void main(){
 if(fade<1.&&bayer(gl_FragCoord.xy)>=fade)discard;
 int grain=int(look.z+.5);
 float lit=dot(normalize(facing),normalize(vec3(-.52,.68,.46)));
 float tone=lit<-.12?0.:lit<.72?1.:lit<.95?2.:3.;
 if(grain==1)tone=1.;
 if(grain==5)tone=2.;
 if(grain==6)tone=0.;
 if(grain==7){
  float rim=dot(normalize(facing),vec3(0.,.64,.768));
  tone=rim<.5?0.:rim<.9?1.:3.;
 }
 if(grain==2){
  vec2 cell=floor(grid*vec2(.62,.2));
  float n=hash(cell);
  float soft=lit+(n-.5)*.42;
  tone=soft<-.08?0.:soft<.7?1.:soft<1.02?2.:3.;
 }
 if(grain==3){
  float row=floor(grid.y/8.);
  vec2 cell=vec2(floor(grid.x/13.+mod(row,2.)*.5),row);
  vec2 local=vec2(fract(grid.x/13.+mod(row,2.)*.5)*13.,mod(grid.y,8.));
  float n=hash(cell);
  tone=clamp(tone+(n>.82?1.:n<.12?-1.:0.),0.,2.);
  if(local.y<1.2||local.x<1.2)tone=max(0.,tone-1.);
 }
 if(grain==4){
  float board=floor(grid.x/7.);
  float n=hash(vec2(board,3.));
  if(mod(grid.x,7.)<1.2)tone=0.;
  else if(hash(vec2(board,floor(grid.y/9.+n*7.)))>.84&&mod(grid.x,7.)>3.)tone=max(0.,tone-1.);
 }
 vec3 color=texture2D(ramps,vec2((tone+.5)*.25,(look.x+.5)/${names.length}.)).rgb;
 color=mix(color,flash.rgb,flash.a);
 float id=fade<1.?0.:look.y<.5?0.:mod(seed,15.)*16.+look.y+1.;
 gl_FragColor=vec4(color,id/255.);
}`;

export const createInk = (seed = 0) => {
  const uniforms = {
    fade: { value: 1 },
    flash: { value: new T.Vector4(1, 1, 1, 0) },
    joints: { value: Array.from({ length: JOINTS }, () => new T.Matrix4()) },
    ramps: { value: sharedRamps() },
    seed: { value: seed % 15 },
  };

  const material = new T.ShaderMaterial({
    fragmentShader: inkFragment,
    side: T.DoubleSide,
    uniforms,
    vertexShader: inkVertex,
  });

  return { material, uniforms };
};

/** Darkens the ground without touching the outline ids kept in alpha. */
export const createShade = (opacity: number) =>
  new T.MeshBasicMaterial({
    blendDst: T.OneMinusSrcAlphaFactor,
    blendDstAlpha: T.OneFactor,
    blendSrc: T.SrcAlphaFactor,
    blendSrcAlpha: T.ZeroFactor,
    blending: T.CustomBlending,
    color: new T.Color().setRGB(0.086, 0.11, 0.18, T.LinearSRGBColorSpace),
    depthWrite: false,
    opacity,
    transparent: true,
  });

const screenVertex = "varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}";

const outlineFragment = `
uniform sampler2D paint;
uniform sampler2D depth;
uniform float light;
uniform float reach;
const vec3 INK=vec3(.086,.11,.18);
float far(ivec2 p){return texelFetch(depth,p,0).r*reach;}
void main(){
 ivec2 p=ivec2(gl_FragCoord.xy);
 ivec2 last=textureSize(paint,0)-1;
 vec4 here=texelFetch(paint,p,0);
 float own=floor(here.a*255.+.5);
 float z=far(p);
 float ink=0.;
 float front=texelFetch(depth,p,0).r;
 ivec2 ring[12]=ivec2[12](ivec2(1,0),ivec2(-1,0),ivec2(0,1),ivec2(0,-1),ivec2(1,1),ivec2(-1,1),ivec2(1,-1),ivec2(-1,-1),ivec2(2,0),ivec2(-2,0),ivec2(0,2),ivec2(0,-2));
 for(int i=0;i<12;i++){
  ivec2 q=clamp(p+ring[i],ivec2(0),last);
  float id=floor(texelFetch(paint,q,0).a*255.+.5);
  if(id<.5)continue;
  float gap=z-far(q);
  bool kin=own>.5&&floor((id-1.)/16.)==floor((own-1.)/16.);
  if(kin){
   if(i<4&&id!=own&&(gap>1.2||(abs(gap)<=1.2&&id>own)))ink=1.;
   if(i<4&&gap>9.)ink=1.;
  }else if(gap>0.){
   ink=1.;
   front=min(front,texelFetch(depth,q,0).r);
  }
 }
 gl_FragColor=vec4(mix(here.rgb,INK,ink)*light,1.);
 gl_FragDepth=front;
}`;

const showFragment = `
uniform sampler2D paint;
uniform sampler2D depth;
uniform vec2 size;
uniform vec2 span;
uniform vec2 shift;
varying vec2 st;
void main(){
 vec2 at=size*.5+(st-.5)*span+shift;
 vec2 cell=floor(at-.5)+.5;
 vec2 blend=clamp((at-cell-.5)/max(fwidth(at),vec2(.0001))+.5,0.,1.);
 float z=texture2D(depth,at/size).r;
 if(z>=1.)discard;
 gl_FragColor=vec4(texture2D(paint,(cell+blend)/size).rgb,1.);
 gl_FragDepth=z;
}`;

export interface Shot {
  world: T.Scene;
  effects: T.Scene;
  camera: T.OrthographicCamera;
  /** World units in one drawn pixel. */
  art: number;
  light: number;
}

/** Draws the solid world on a coarse grid with ink outlines, then effects over it at full size. */
export const createPixelStage = (renderer: T.WebGLRenderer, sky?: number) => {
  const near = { magFilter: T.NearestFilter, minFilter: T.NearestFilter };
  const raw = new T.WebGLRenderTarget(4, 4, { ...near, generateMipmaps: false });
  raw.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
  const inked = new T.WebGLRenderTarget(4, 4);
  inked.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
  const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new T.PlaneGeometry(2, 2);

  const outline = {
    depth: { value: raw.depthTexture },
    light: { value: 1 },
    paint: { value: raw.texture },
    reach: { value: 1 },
  };

  const show = {
    depth: { value: inked.depthTexture },
    paint: { value: inked.texture },
    shift: { value: new T.Vector2() },
    size: { value: new T.Vector2() },
    span: { value: new T.Vector2() },
  };

  const pass = (fragmentShader: string, uniforms: Record<string, T.IUniform>) => {
    const scene = new T.Scene();

    const material = new T.ShaderMaterial({
      depthFunc: T.AlwaysDepth,
      fragmentShader,
      uniforms,
      vertexShader: screenVertex,
    });

    const mesh = new T.Mesh(quad, material);
    mesh.frustumCulled = false;
    scene.add(mesh);

    return { material, scene };
  };

  const inking = pass(outlineFragment, outline);
  const showing = pass(showFragment, show);
  const coarse = new T.OrthographicCamera();
  const right = new T.Vector3();
  const up = new T.Vector3();
  renderer.autoClear = false;
  renderer.setClearColor(0, 0);
  renderer.info.autoReset = false;

  const render = ({ world, effects, camera, art, light }: Shot) => {
    const wide = (camera.right - camera.left) / art;
    const tall = (camera.top - camera.bottom) / art;
    const w = Math.ceil(wide / 2) * 2 + 4;
    const h = Math.ceil(tall / 2) * 2 + 4;

    if (raw.width !== w || raw.height !== h) {
      raw.setSize(w, h);
      inked.setSize(w, h);
      show.size.value.set(w, h);
    }

    camera.updateMatrixWorld();
    camera.matrixWorld.extractBasis(right, up, new T.Vector3());
    const x = camera.position.dot(right) / art;
    const y = camera.position.dot(up) / art;
    const dx = x - Math.round(x);
    const dy = y - Math.round(y);
    coarse.copy(camera);
    coarse.position.addScaledVector(right, -dx * art).addScaledVector(up, -dy * art);
    coarse.right = (w * art) / 2;
    coarse.left = -coarse.right;
    coarse.top = (h * art) / 2;
    coarse.bottom = -coarse.top;
    coarse.updateProjectionMatrix();
    show.shift.value.set(dx, dy);
    show.span.value.set(wide, tall);
    outline.light.value = light;
    outline.reach.value = camera.far - camera.near;
    renderer.info.reset();
    renderer.setRenderTarget(raw);
    renderer.clear();
    renderer.render(world, coarse);
    renderer.setRenderTarget(inked);
    renderer.render(inking.scene, flat);
    renderer.setRenderTarget(null);
    renderer.setClearColor(sky ?? 0, sky === undefined ? 0 : 1);
    renderer.clear();
    renderer.setClearColor(0, 0);
    renderer.render(showing.scene, flat);
    renderer.render(effects, camera);
  };

  return {
    render,
    dispose() {
      for (const target of [raw, inked]) {
        target.depthTexture?.dispose();
        target.dispose();
      }

      quad.dispose();
      inking.material.dispose();
      showing.material.dispose();
    },
  };
};
