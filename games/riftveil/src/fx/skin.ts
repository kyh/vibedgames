import * as T from "three";
import { MATH } from "./glow.ts";
import { crackTexture, noiseTexture } from "./noise.ts";

/** How a body comes to its end, as the shader counts them. */
export const fates = { ember: 1, ice: 2, rift: 6, storm: 4, sun: 3, void: 5 };

const HEAD = `
uniform float now,tall;
uniform vec4 fate; // how, how far 0 to 1, which part, hidden
uniform vec3 wound,pull;
uniform vec4 cutA,cutB;
uniform vec3 slide;
`;

const VERTEX = `
${MATH}${HEAD}
uniform sampler2D skinNoise;
varying vec3 vPlace,vBind;
vec3 doomed(vec3 at){
  if(fate.x>5.5)return at+slide;
  if(fate.x>4.5&&fate.x<5.5){
    // Torn loose from the far end first and drawn into the hole.
    vec4 n=textureLod(skinNoise,at.xy*.5+at.z*.3+fate.y*.2,0.);
    float near_=1.-clamp(distance(at,pull)/2.6,0.,1.);
    float go=ramp(0.,1.,clamp(fate.y*1.9-.45*(1.-near_)-.35*n.r,0.,1.));
    vec3 way=pull-at;
    vec3 swirl=cross(normalize(way+1e-4),vec3(0.,1.,0.));
    return at+way*go*go*.92+swirl*sin(go*3.14159)*(.25+.3*n.g);
  }
  return at;
}
`;

const PLACE = `
#include <project_vertex>
{
  vec4 place_=modelMatrix*vec4(transformed,1.);
  vPlace=place_.xyz;
  vBind=position*tall;
  if(fate.x>4.5){
    mvPosition=viewMatrix*vec4(doomed(place_.xyz),1.);
    gl_Position=projectionMatrix*mvPosition;
  }
}
`;

const FRONT = `
varying vec3 vPlace,vBind;
uniform sampler2D skinNoise,skinCracks;
float front(){
  if(fate.w>.5)return -1.;
  float kind=fate.x,p=fate.y;
  if(kind<.5)return 9.;
  vec4 n=texture2D(skinNoise,vPlace.xy*.9+vPlace.z*.6);
  vec4 fine=texture2D(skinNoise,vPlace.zy*2.7+vPlace.x*1.3);
  if(kind<1.5)return distance(vPlace,wound)/1.75+(n.r-.5)*.55+(fine.g-.5)*.22+.12-p*1.45;
  if(kind<2.5)return 9.;
  if(kind<3.5)return .35+(n.g-.5)*.9+(fine.r-.5)*.5+.25*distance(vPlace,wound)+.25-max(p-.3,0.)*2.3;
  if(kind<4.5){
    vec4 cell=texture2D(skinCracks,vBind.xy*.55+vBind.z*.4);
    return 1.-clamp(vPlace.y/1.9,0.,1.)*.2+(cell.g-.5)*.9+(n.r-.5)*.3-max(p-.35,0.)*2.1;
  }
  if(kind<5.5)return distance(vPlace,pull)*-.12+.75+(n.g-.5)*.9+(fine.b-.5)*.35-p*1.02;
  float a=dot(vPlace,cutA.xyz)-cutA.w,b=dot(vPlace,cutB.xyz)-cutB.w;
  float part=fate.z<.5?-a:fate.z<1.5?min(a,-b):b;
  if(part<0.)return -1.;
  return min(part*3.,.6+(n.r-.5)*.5+(fine.b-.5)*.3-max(p-.42,0.)*2.2);
}
`;

const FRAGMENT = `
${MATH}${HEAD}${FRONT}
uniform vec4 states; // burning, chilled, shocked, frozen
uniform vec4 touched; // flash color, strength
uniform vec3 doom,skinSun;
vec3 skinGlow;
`;

const BODY = `
skinGlow=vec3(0.);
{
  float edge=front();
  if(edge<0.)discard;
  vec3 eye=normalize(vViewPosition);
  float rim=raise(1.-abs(dot(normal,eye)),2.2);
  float frozen=states.w,kind=fate.x,p=fate.y;
  if(dot(states,vec4(1.))+kind>.001){
    vec3 q=vBind;
    vec4 a=texture2D(skinNoise,q.xy*.55+q.z*.35),b=texture2D(skinNoise,q.zy*1.7+q.x*.9);
    vec4 split=texture2D(skinCracks,q.xy*.42+q.z*.37);
    float seam=ramp(.2,.02,split.b);
    // What lingers keeps to the shins, the shoulders and the outline: the costume stays in sight.
    float above=clamp(dot(normal,normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz)),0.,1.);
    float low=ramp(-.42,-.78,q.y+(a.g-.5)*.5);
    float high=ramp(.34,.5,q.y)*ramp(.72,.62,q.y)*ramp(.25,.7,above+(b.g-.5)*.5);
    float hem=clamp(max(low,high)+rim*.55,0.,1.);
    if(states.x>.001){
      // Charred where it burns, with the heat in the seams, and it licks upwards.
      float lick=texture2D(skinNoise,vec2(q.x*.7+q.z*.6,q.y*.55-now*.55)).g;
      float there=states.x*hem*ramp(.25,.62,lick*.7+a.r*.45);
      diffuseColor.rgb*=mix(1.,.35,there*.85);
      float flicker=.75+.25*sin(now*17.+q.y*9.+a.g*20.);
      skinGlow+=vec3(1.,.27,.05)*there*flicker*(seam*1.1+.4*lick*lick+.75*rim);
    }
    if(states.y>.001){
      // Rime on the shins and the shoulders, and a cold light along the edge of the cloth.
      float rime=clamp(max(low,high)*(.5+.8*b.g),0.,1.)*states.y;
      float lace=ramp(.5,.95,b.b+a.b*.3)*hem*states.y;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.82,.96),clamp(rime*.85+lace*.4,0.,.88));
      roughnessFactor=mix(roughnessFactor,.35,rime);
      skinGlow+=vec3(.3,.56,.82)*rim*.5*states.y;
    }
    if(states.z>.001){
      float beat=floor(now*13.);
      vec2 jump=vec2(fract(beat*.618),fract(beat*.382));
      float arc=texture2D(skinNoise,q.xy*.5+q.z*.4+jump).b;
      float line=ramp(.76,.97,arc);
      skinGlow+=(vec3(.62,.95,1.)*line*1.1+vec3(.1,.3,.42)*rim*.7)*states.z;
      diffuseColor.rgb*=1.-.1*states.z;
    }
    if(kind>1.5&&kind<2.5)frozen=max(frozen,ramp(0.,.45,p));
    if(frozen>.001){
      float grown=clamp(frozen*1.6-.6*a.g-.25*ramp(0.,1.8,q.y+1.),0.,1.)*step(.001,frozen);
      grown=mix(grown,1.,ramp(.8,1.,frozen));
      // The living show their colors through the ice.
      float through=kind>1.5?.22:.6;
      float deep=texture2D(skinNoise,q.xy*.8+eye.xy*.07).g;
      vec3 ice=mix(vec3(.1,.27,.44),vec3(.72,.89,1.),.16+.5*rim+.42*deep*deep);
      float crack=ramp(.09,.015,split.r)+.6*ramp(.07,.01,split.b)*(kind>1.5?ramp(.5,1.,p):.0);
      ice=mix(ice,vec3(.93,.98,1.),clamp(crack,0.,1.)*.75);
      diffuseColor.rgb=mix(diffuseColor.rgb,ice*(1.1-through*.5)+diffuseColor.rgb*through,grown*.94);
      roughnessFactor=mix(roughnessFactor,.12,grown);
      metalnessFactor=mix(metalnessFactor,0.,grown);
      vec3 lamp=normalize((viewMatrix*vec4(skinSun,0.)).xyz);
      float glint=raise(max(dot(reflect(-lamp,normal),eye),0.),18.);
      skinGlow+=(vec3(.34,.6,.86)*rim*.5+vec3(1.,.97,.9)*glint*.7)*grown;
      if(kind>1.5&&kind<2.5)skinGlow+=vec3(.7,.92,1.)*crack*ramp(.62,1.,p)*.8;
    }
    if(kind>.5&&kind<1.5){
      // Coal spreads ahead of the fire, and the fire is a thin bright line that eats it.
      float coal=ramp(.5,.1,edge);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.022,.018,.018)*(1.+b.g),coal*.96);
      roughnessFactor=mix(roughnessFactor,1.,coal);
      metalnessFactor*=1.-coal;
      float line=ramp(.085,0.,edge),ember=seam*ramp(.5,.15,edge)*ramp(.0,.12,edge);
      skinGlow+=vec3(1.,.3,.05)*(line*1.5+ember*1.1)+vec3(1.,.75,.35)*ramp(.03,0.,edge)*.9;
    }else if(kind>2.5&&kind<3.5){
      float shine=ramp(0.,.4,p);
      vec3 gold=mix(doom,vec3(1.,.86,.52),.25+.45*shine*rim);
      skinGlow+=gold*shine*(.3+.85*rim+.75*ramp(.35,.85,a.g))+vec3(1.,.95,.8)*ramp(.1,0.,edge)*1.1;
      diffuseColor.rgb*=1.-.8*shine;
    }else if(kind>3.5&&kind<4.5){
      float char_=ramp(0.,.3,p);
      diffuseColor.rgb*=mix(1.,.08,char_);
      float beat=floor(now*19.);
      float arc=texture2D(skinNoise,q.xy*.55+q.z*.4+vec2(fract(beat*.618),-now*.5)).b;
      float run=ramp(.55,.9,arc)*(1.-ramp(.75,1.,p));
      skinGlow+=mix(doom,vec3(1.),.45)*(run*1.2+ramp(.09,0.,edge)*1.3)+doom*rim*.35*(1.-p);
    }else if(kind>4.5&&kind<5.5){
      float dim=ramp(0.,.35,p);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02,.008,.035),dim*.94);
      metalnessFactor*=1.-dim;
      skinGlow+=doom*(ramp(.1,0.,edge)*1.15+rim*.4*dim);
    }else if(kind>5.5){
      float heat=1.-ramp(.55,1.,p);
      float line=ramp(.16,0.,edge);
      skinGlow+=mix(doom,vec3(1.),ramp(.05,0.,edge)*.7)*line*1.35*heat+doom*rim*.25;
      diffuseColor.rgb*=1.-.35*ramp(0.,.3,p);
      // Looking into the cut: nothing but light.
      if(!gl_FrontFacing){
        diffuseColor.rgb=doom*.25;
        skinGlow+=mix(doom,vec3(1.),.25)*(.55+.5*b.b)*heat;
      }
    }
  }
}
`;

const DONE = `
gl_FragColor.rgb+=skinGlow;
{
  // A flash keeps the shape of the body: brightest at its edge, never a flat cut-out.
  float rim_=1.-abs(dot(normal,normalize(vViewPosition)));
  float lit_=.5+.5*rim_+.35*dot(gl_FragColor.rgb,vec3(.33));
  gl_FragColor.rgb=mix(gl_FragColor.rgb,touched.rgb*lit_,touched.a);
}
#include <tonemapping_fragment>`;

const isLit = (material: T.Material): material is T.MeshStandardMaterial => "emissive" in material;

const uniformsFor = (tall: number, sun: T.IUniform<T.Vector3>, now: T.IUniform<number>) => ({
  cutA: { value: new T.Vector4(0, 0, 0, 0) },
  cutB: { value: new T.Vector4(0, 0, 0, 0) },
  doom: { value: new T.Color() },
  fate: { value: new T.Vector4(0, 0, 0, 0) },
  now,
  pull: { value: new T.Vector3() },
  skinCracks: { value: crackTexture() },
  skinNoise: { value: noiseTexture() },
  skinSun: sun,
  slide: { value: new T.Vector3() },
  states: { value: new T.Vector4(0, 0, 0, 0) },
  tall: { value: tall },
  touched: { value: new T.Vector4(1, 1, 1, 0) },
  wound: { value: new T.Vector3() },
});

type SkinUniforms = ReturnType<typeof uniformsFor>;

const placed = (shader: T.WebGLProgramParametersWithUniforms, uniforms: SkinUniforms) => {
  Object.assign(shader.uniforms, uniforms);

  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>\n${VERTEX}`)
    .replace("#include <project_vertex>", PLACE);
};

const painted = (material: T.MeshStandardMaterial, uniforms: SkinUniforms) => {
  const copy = material.clone();
  // oxlint-disable-next-line typescript/unbound-method -- called with the copy below
  const own = material.onBeforeCompile;
  const key = `${material.customProgramCacheKey()} skin`;

  copy.onBeforeCompile = (shader, renderer) => {
    own.call(copy, shader, renderer);
    placed(shader, uniforms);

    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT}`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${BODY}`)
      .replace("#include <tonemapping_fragment>", DONE);
  };

  copy.customProgramCacheKey = () => key;
  copy.side = T.DoubleSide;
  copy.shadowSide = T.BackSide;

  return copy;
};

const shade = (uniforms: SkinUniforms) => {
  const depth = new T.MeshDepthMaterial();

  depth.onBeforeCompile = (shader) => {
    placed(shader, uniforms);

    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${MATH}${HEAD}${FRONT}`)
      .replace("#include <map_fragment>", "if(front()<0.)discard;\n#include <map_fragment>");
  };

  depth.customProgramCacheKey = () => "skin shadow";

  return depth;
};

const dress = (material: T.Material) => {
  const made = material.clone();
  // oxlint-disable-next-line typescript/unbound-method -- three leaves both out of a clone, and neither reads this
  const { customProgramCacheKey, onBeforeCompile } = material;
  made.onBeforeCompile = onBeforeCompile;
  made.customProgramCacheKey = customProgramCacheKey;

  return made;
};

const isMesh = (part: T.Object3D): part is T.Mesh => part instanceof T.Mesh;

const meshesIn = (model: T.Object3D) => {
  const found: T.Mesh[] = [];

  model.traverse((part) => {
    if (isMesh(part)) {
      found.push(part);
    }
  });

  return found;
};

const heightOf = (meshes: readonly T.Mesh[]) => {
  let tall = 0;

  for (const { geometry } of meshes) {
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    tall = Math.max(tall, box ? box.max.y - box.min.y : 0);
  }

  return tall || 1;
};

interface Part {
  mesh: T.Mesh;
  uniforms: SkinUniforms;
}

const createSkin = (
  model: T.Object3D,
  shared: { now: T.IUniform<number>; sun: T.IUniform<T.Vector3> },
) => {
  const meshes = meshesIn(model);
  const flesh = meshes.filter(({ material }) => [material].flat().some(isLit));
  const cloth = meshes.filter((mesh) => !flesh.includes(mesh));
  const uniforms = uniformsFor(1.9 / heightOf(flesh), shared.sun, shared.now);
  const depth = shade(uniforms);
  const pieces: Part[] = [];

  for (const mesh of flesh) {
    const wear = (material: T.Material) =>
      isLit(material) ? painted(material, uniforms) : material;

    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(wear) : wear(mesh.material);
    mesh.customDepthMaterial = depth;
  }

  return {
    uniforms,
    cloth,
    cut: pieces,
    pieces: () => {
      if (pieces.length === 0) {
        for (const index of [1, 2]) {
          const own: SkinUniforms = {
            ...uniforms,
            fate: { value: new T.Vector4(0, 0, index, 0) },
            slide: { value: new T.Vector3() },
          };

          for (const mesh of flesh) {
            const copy = mesh.clone();
            copy.material = Array.isArray(mesh.material)
              ? mesh.material.map(dress)
              : dress(mesh.material);

            for (const material of [copy.material].flat()) {
              // oxlint-disable-next-line typescript/unbound-method -- called with its material below
              const before = material.onBeforeCompile;

              material.onBeforeCompile = (shader, renderer) => {
                before.call(material, shader, renderer);
                shader.uniforms.fate = own.fate;
                shader.uniforms.slide = own.slide;
              };
            }

            copy.castShadow = false;
            copy.customDepthMaterial = undefined;
            copy.visible = false;
            mesh.parent?.add(copy);
            pieces.push({ mesh: copy, uniforms: own });
          }
        }
      }

      return pieces;
    },
    point: (out: T.Vector3) => {
      const [mesh] = flesh;

      if (!mesh) {
        return model.getWorldPosition(out);
      }

      const { count } = mesh.geometry.getAttribute("position");
      mesh.getVertexPosition(Math.floor(Math.random() * count), out);

      return out.applyMatrix4(mesh.matrixWorld);
    },
  };
};

export type Skin = ReturnType<typeof createSkin>;

const worn = new WeakMap<T.Object3D, Skin>();

/**
 * The skin of a fighter: it paints hits, lingering states and its end onto the model's own
 * materials, each fighter for itself. Made on first use, so ask once while the game loads.
 */
export const skinOf = (
  model: T.Object3D,
  shared: { uniforms: { now: T.IUniform<number>; sun: T.IUniform<T.Vector3> } },
) => {
  const found = worn.get(model);

  if (found) {
    return found;
  }

  const made = createSkin(model, shared.uniforms);
  worn.set(model, made);

  return made;
};
