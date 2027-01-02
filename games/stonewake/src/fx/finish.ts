import * as T from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

const FILM = `
vec3 CustomToneMapping(vec3 color){
  color=max(color,vec3(0.));
  float value=dot(color,vec3(.26,.65,.09));
  // Cool in the shade, warm in the sun.
  color*=mix(vec3(.92,.96,1.12),vec3(1.05,1.,.915),smoothstep(.03,.5,value));
  color=max(mix(vec3(value),color,1.05)-.01,0.);
  // Straight up to the middle, then it rolls off to white instead of clipping.
  vec3 over=max(color-.58,vec3(0.));
  color=min(color,vec3(.58))+.42*(1.-exp(-over/.5));
  return mix(color,color*color*(3.-2.*color),.36);
}`;

T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace(
  "vec3 CustomToneMapping( vec3 color ) { return color; }",
  FILM,
);

const VERTEX = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;

const DOWN = `
varying vec2 vUv;
uniform sampler2D source;
uniform vec2 pixel;
uniform float first;
vec3 tap(vec2 d){
  vec3 c=min(texture2D(source,vUv+pixel*d).rgb,vec3(5.));
  if(first<.5)return c;
  float top=max(c.r,max(c.g,c.b));
  // Only what is brighter than sunlit stone spills.
  c*=smoothstep(.95,1.5,top)*max(top-.8,0.)/max(top,.001);
  return c/(1.+.25*top);
}
void main(){
  vec3 c=tap(vec2(0.))*.25;
  c+=(tap(vec2(-1.,-1.))+tap(vec2(1.,-1.))+tap(vec2(-1.,1.))+tap(vec2(1.,1.)))*.125;
  c+=(tap(vec2(-1.8,0.))+tap(vec2(1.8,0.))+tap(vec2(0.,1.8))+tap(vec2(0.,-1.8)))*.0625;
  gl_FragColor=vec4(c,1.);
}`;

const UP = `
varying vec2 vUv;
uniform sampler2D source,wider;
uniform vec2 pixel;
void main(){
  vec3 c=texture2D(wider,vUv).rgb*4.;
  for(int i=0;i<4;i++){
    vec2 d=i<2?vec2(i==0?1.:-1.,0.):vec2(0.,i==2?1.:-1.);
    c+=texture2D(wider,vUv+pixel*d).rgb*2.+texture2D(wider,vUv+pixel*(d+d.yx*vec2(1.,-1.))).rgb;
  }
  gl_FragColor=vec4(texture2D(source,vUv).rgb+c*.0625*.85,1.);
}`;

const WAVES = 3;

const LAST = `
#include <common>
#include <tonemapping_pars_fragment>
varying vec2 vUv;
uniform sampler2D source,bloom,depth;
uniform mat4 before;
uniform vec4 waves[WAVES]; // place, radius, strength
uniform vec4 lens; // place, radius, strength
uniform vec4 focus; // place, half height, distance
uniform vec3 punch; // place, strength
uniform vec2 range;
uniform float aspect,shutter,spill,hurt;
float away(float z){return range.x*range.y/(range.y-z*(range.y-range.x));}
vec2 motion(vec2 at,float z){
  if(shutter<=0.)return vec2(0.);
  vec4 was=before*vec4(vec3(at,z)*2.-1.,1.);
  return (at-(was.xy/was.w*.5+.5))*shutter;
}
// The eye rests on the middle and on the fighter the camera follows: both stay readable in any blur.
float loose(vec2 at,float z){
  vec2 off=(at-focus.xy)*vec2(aspect,1.)/max(focus.z,.01);
  float own=(1.-smoothstep(.7,1.25,length(off*vec2(1.5,1.))))*(1.-smoothstep(.9,1.8,abs(away(z)-focus.w)));
  return (1.-own)*smoothstep(.3,.88,length((at-.5)*vec2(aspect,1.)));
}
void main(){
  vec2 at=vUv;
  float fringe=0.;
  for(int i=0;i<WAVES;i++){
    vec4 wave=waves[i];
    if(wave.w<=0.)continue;
    vec2 off=(vUv-wave.xy)*vec2(aspect,1.);
    float far=length(off),band=(far-wave.z)/(.02+wave.z*.16);
    float bend=exp(-band*band)*wave.w;
    at-=off/max(far,1e-4)*vec2(1./aspect,1.)*bend*.028;
    fringe+=bend*.0016;
  }
  vec2 to=(vUv-lens.xy)*vec2(aspect,1.);
  float near_=max(length(to)/max(lens.z,1e-4),.35);
  float pull=lens.w*smoothstep(.7,1.3,near_)*(1.-smoothstep(1.1,2.3,near_))/near_;
  at-=(to+vec2(-to.y,to.x)*.4)*pull*vec2(1./aspect,1.);
  float z=texture2D(depth,at).r;
  vec2 go=motion(at,z);
  vec2 from_=(vUv-punch.xy);
  go+=from_*punch.z*smoothstep(.04,.3,length(from_*vec2(aspect,1.)));
  go*=loose(at,z);
  go*=min(1.,.04/max(length(go),1e-5));
  vec3 color;
  if(dot(go,go)>2e-6){
    float shift=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    color=vec3(0.);
    for(int i=0;i<9;i++)color+=min(texture2D(source,at+go*((float(i)+shift)/9.-.5)).rgb,vec3(4.));
    color/=9.;
  }else if(fringe>1e-4){
    vec2 apart=normalize(vUv-.5+1e-4)*fringe;
    color=vec3(texture2D(source,at+apart).r,texture2D(source,at).g,texture2D(source,at-apart).b);
  }else color=texture2D(source,at).rgb;
  color+=texture2D(bloom,at).rgb*spill;
  color=CustomToneMapping(color);
  vec2 edge=(vUv-.5)*2.;
  float corner=dot(edge,edge)*.5;
  color*=1.-.2*corner*corner;
  // Your own wounds darken and redden the edges, never the middle.
  float ring=smoothstep(.28,1.05,length(edge*vec2(.78,.86)));
  color=mix(color,color*vec3(.62,.13,.1)+vec3(.1,.004,.0)*ring,ring*hurt*.68);
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5)/255.;
}`;

const LEVELS = 5;

const quad = (fragmentShader: string, uniforms: Record<string, T.IUniform>, defines = {}) =>
  new FullScreenQuad(
    new T.ShaderMaterial({
      defines,
      depthTest: false,
      depthWrite: false,
      fragmentShader,
      toneMapped: false,
      uniforms,
      vertexShader: VERTEX,
    }),
  );

const canPaintLight = (renderer: T.WebGLRenderer) => {
  const gl = renderer.getContext();

  if (
    !(gl instanceof WebGL2RenderingContext) ||
    !renderer.extensions.has("EXT_color_buffer_float")
  ) {
    return false;
  }

  const samples: unknown = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);

  return samples instanceof Int32Array && samples.includes(4);
};

export interface FinishOptions {
  renderer: T.WebGLRenderer;
  scene: T.Scene;
  camera: T.PerspectiveCamera;
  /** Draws straight to the screen with the same tone curve: no glow, no blur, no bending. */
  low: boolean;
  /** Read every frame, so that the setting may change during a match. */
  reduced: () => boolean;
}

/**
 * The last step of the picture: glow from what is brighter than sunlit stone, a film curve with a
 * warm and cool grade, rings of bent air, motion blur from the camera alone, and the red edge of a
 * wound. Call `render` instead of `renderer.render`.
 */
export const createFinish = ({ camera, low, reduced, renderer, scene }: FinishOptions) => {
  renderer.toneMapping = T.CustomToneMapping;
  const direct = low || !canPaintLight(renderer);

  const waves = Array.from({ length: WAVES }, () => ({
    age: 9,
    at: new T.Vector3(),
    power: 0,
    screen: new T.Vector4(),
  }));

  const picture = new T.WebGLRenderTarget(1, 1, { samples: 4, type: T.HalfFloatType });
  picture.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType);

  const light = { depthBuffer: false, type: T.HalfFloatType };
  const downs = Array.from({ length: LEVELS }, () => new T.WebGLRenderTarget(1, 1, light));
  const ups = Array.from({ length: LEVELS - 1 }, () => new T.WebGLRenderTarget(1, 1, light));

  const down = {
    first: { value: 1 },
    pixel: { value: new T.Vector2() },
    source: { value: picture.texture },
  };

  const up = {
    pixel: { value: new T.Vector2() },
    source: { value: picture.texture },
    wider: { value: picture.texture },
  };

  const last = {
    aspect: { value: 1 },
    before: { value: new T.Matrix4() },
    bloom: { value: ups[0]?.texture },
    depth: { value: picture.depthTexture },
    focus: { value: new T.Vector4(0.5, 0.4, 0, 6) },
    hurt: { value: 0 },
    lens: { value: new T.Vector4(0.5, 0.5, 0, 0) },
    punch: { value: new T.Vector3(0.5, 0.5, 0) },
    range: { value: new T.Vector2() },
    shutter: { value: 0 },
    source: { value: picture.texture },
    spill: { value: 0 },
    waves: { value: waves.map(({ screen }) => screen) },
  };

  const shrink = quad(DOWN, down);
  const widen = quad(UP, up);
  const show = quad(LAST, last, { WAVES });
  const size = new T.Vector2();
  const seen = new T.Vector3();
  const rim = new T.Vector3();
  const mass = new T.Vector3();
  const followed = new T.Vector3();
  const view = new T.Matrix4();
  const earlier = new T.Matrix4();
  let following = false;
  let massRadius = 1;
  let massPower = 0;
  let next = 0;
  let hurt = 0;
  let cuts = true;

  const resize = (samples: number) => {
    renderer.getDrawingBufferSize(size);

    if (picture.samples !== samples) {
      picture.dispose();
      picture.samples = samples;
    }

    if (picture.width === size.x && picture.height === size.y) {
      return;
    }

    picture.setSize(size.x, size.y);

    for (const [i, target] of downs.entries()) {
      const share = 2 ** (i + 1);
      const [x, y] = [Math.ceil(size.x / share), Math.ceil(size.y / share)];
      target.setSize(x, y);
      ups[i]?.setSize(x, y);
    }
  };

  const bloom = () => {
    let source: T.WebGLRenderTarget = picture;

    for (const [i, target] of downs.entries()) {
      down.first.value = i === 0 ? 1 : 0;
      down.source.value = source.texture;
      down.pixel.value.set(1 / source.width, 1 / source.height);
      renderer.setRenderTarget(target);
      shrink.render(renderer);
      source = target;
    }

    for (let i = LEVELS - 2; i >= 0; i -= 1) {
      const [target, own] = [ups[i], downs[i]];

      if (target && own) {
        up.source.value = own.texture;
        up.wider.value = source.texture;
        up.pixel.value.set(1 / source.width, 1 / source.height);
        renderer.setRenderTarget(target);
        widen.render(renderer);
        source = target;
      }
    }
  };

  const bend = () => {
    last.aspect.value = size.x / Math.max(1, size.y);
    last.range.value.set(camera.near, camera.far);
    last.punch.value.z = 0;

    for (const wave of waves) {
      const life = wave.age / 0.4;
      seen.copy(wave.at).applyMatrix4(camera.matrixWorldInverse);
      const away = Math.max(-seen.z, 0.5);
      const shown = life < 1 && seen.z < 0;
      seen.applyMatrix4(camera.projectionMatrix);
      const reach = ((1 - (1 - life) ** 2.4) * (2 + 3.4 * wave.power)) / (away * 1.15);
      const strength = shown ? wave.power * (1 - life) ** 1.5 * Math.min(1, 7 / away) : 0;
      wave.screen.set(seen.x * 0.5 + 0.5, seen.y * 0.5 + 0.5, reach, strength);
      const blow = shown ? 0.16 * strength * Math.max(0, 1 - wave.age / 0.2) ** 1.5 : 0;

      if (blow > last.punch.value.z) {
        last.punch.value.set(wave.screen.x, wave.screen.y, blow);
      }
    }

    seen.copy(mass).project(camera);
    rim.setFromMatrixColumn(camera.matrixWorld, 1);
    rim.multiplyScalar(massRadius).add(mass).project(camera);
    const held = seen.z < 1 ? massPower * 0.3 : 0;
    last.lens.value.set(seen.x * 0.5 + 0.5, seen.y * 0.5 + 0.5, Math.abs(rim.y - seen.y) / 2, held);
    massPower = 0;
  };

  const blur = (dt: number, overloaded: boolean) => {
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

    if (cuts || reduced() || overloaded || dt <= 0) {
      last.shutter.value = 0;
    } else {
      last.shutter.value = Math.min(1.1, 0.014 / dt);
      last.before.value.copy(view).invert().premultiply(earlier);
    }

    earlier.copy(view);
    cuts = false;
    last.focus.value.z = 0;

    if (following) {
      const away = followed.distanceTo(camera.position);
      seen.copy(followed).project(camera);
      const tall = 1.25 / (away * Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * 2);
      last.focus.value.set(seen.x * 0.5 + 0.5, seen.y * 0.5 + 0.5, tall, away);
    }

    following = false;
  };

  return {
    target: direct ? null : picture,
    cut: () => {
      cuts = true;

      for (const wave of waves) {
        wave.age = 9;
      }
    },
    follow: (chest: T.Vector3) => {
      followed.copy(chest);
      following = true;
    },
    wound: (power: number) => {
      hurt = Math.min(1, Math.max(hurt, power));
    },
    lens: (at: T.Vector3, radius: number, power: number) => {
      if (power > massPower) {
        mass.copy(at);
        massRadius = radius;
        massPower = power;
      }
    },
    shock: (at: T.Vector3, power = 1) => {
      if (reduced()) {
        return;
      }

      const wave = waves[next];
      next = (next + 1) % WAVES;

      if (wave) {
        wave.at.copy(at);
        wave.age = 0;
        wave.power = Math.min(1.4, power);
      }
    },
    advance: (dt: number) => {
      hurt = T.MathUtils.damp(hurt, 0, 3.2, dt);

      for (const wave of waves) {
        wave.age += dt;
      }
    },
    render: (dt: number, overloaded = false) => {
      if (direct) {
        renderer.render(scene, camera);

        return;
      }

      resize(overloaded ? 0 : 4);
      const previous = renderer.getRenderTarget();
      last.hurt.value = hurt;
      last.spill.value = reduced() ? 0.3 : 0.62;

      try {
        renderer.setRenderTarget(picture);
        renderer.render(scene, camera);
        bloom();
      } finally {
        renderer.setRenderTarget(previous);
      }

      bend();
      blur(dt, overloaded);
      show.render(renderer);
    },
  };
};

export type Finish = ReturnType<typeof createFinish>;
