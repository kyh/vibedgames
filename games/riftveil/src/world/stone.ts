import * as T from "three";
import { airCode, airUniforms, hazeDensity, window } from "./air.ts";
import type { Air } from "./air.ts";

const replaced = (source: string, changes: Record<string, string>) => {
  let result = source;

  for (const [from, to] of Object.entries(changes)) {
    result = result.replace(from, to);
  }

  return result;
};

const varyings = `
varying vec3 vWorld;
varying vec2 vGrain,vShade;
varying vec3 vFinish;
`;

const surface = `
  diffuseColor.a=clearView(vWorld);
  vec4 near=texture2D(quarry,vGrain/3.);
  vec4 wide=texture2D(quarry,vGrain/13.+.3);
  vec2 slope=(near.xy-.5)*.42+(wide.xy-.5)*.12;
  float cavity=near.a;
  float tone=near.b*.55+wide.b*.45;
  #include <color_fragment>
  float metal=vFinish.x;
  if(vFinish.y>0.){
    float row=vGrain.y/vFinish.y;
    float course=floor(row);
    float shift=fract(sin(course*12.9898)*43758.5453);
    vec2 cell=vec2(vGrain.x/(vFinish.y*1.9)+shift,row);
    vec2 size=vec2(vFinish.y*1.9,vFinish.y);
    vec2 q=fract(cell);
    vec2 d=min(q,1.-q)*size;
    float edge=min(d.x,d.y)+(near.b-.5)*.03;
    float soft=.05+fwidth(edge);
    float gap=1.-smoothstep(.006,.02+soft*.5,edge);
    vec2 side=step(.5,q)*2.-1.;
    slope+=(d.x<d.y?vec2(-side.x,0.):vec2(0.,-side.y))*(1.-smoothstep(.0,.07,edge))*.7*(1.-smoothstep(.02,.1,fwidth(edge)));
    float stone=fract(sin(dot(floor(cell),vec2(41.3,289.1)))*13758.5453);
    diffuseColor.rgb*=mix(.84,1.13,stone);
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.08,.97,.9),step(.7,stone));
    cavity*=1.-.72*gap;
  }
  vec3 dirt=diffuseColor.rgb*vec3(.62,.56,.58);
  float age=vShade.x;
  float rain=smoothstep(.35,.75,wide.b+.35*(1.-age));
  diffuseColor.rgb=mix(diffuseColor.rgb,dirt,(1.-metal)*.4*rain);
  diffuseColor.rgb*=mix(1.,mix(.8,1.17,tone),1.-.6*metal)*mix(.5,1.,cavity);
  float verdigris=metal*smoothstep(.52,.8,tone+.3*(1.-age));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.27,.23),verdigris*.7);
  metal*=1.-verdigris*.8;
`;

const bend = `
vec3 tilt(vec3 n,vec3 view,vec2 uv,vec2 slope){
  vec3 sx=dFdx(view),sy=dFdy(view);
  vec2 ux=dFdx(uv),uy=dFdy(uv);
  vec3 r1=cross(sy,n),r2=cross(n,sx);
  float det=dot(sx,r1);
  vec2 h=vec2(dot(slope,ux),dot(slope,uy));
  return normalize(abs(det)*n-sign(det)*(h.x*r1+h.y*r2)+1e-9*n);
}
`;

const settle = `
  float shelter=mix(.16,1.,pow(vShade.x,1.25));
  reflectedLight.indirectDiffuse*=mix(vec3(shelter),vec3(1.),.0)+vec3(.05,.02,.015)*(1.-shelter);
  reflectedLight.indirectSpecular*=shelter;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS>0
    vec2 card=abs(vDirectionalShadowCoord[0].xy-.5);
    float past=smoothstep(.46,.5,max(card.x,card.y));
    reflectedLight.directDiffuse*=mix(1.,vShade.y,past);
    reflectedLight.directSpecular*=mix(1.,vShade.y,past);
  #endif
  vec3 worldNormal=inverseTransformDirection(normal,viewMatrix);
  float r=length(vWorld.xz);
  float bank=smoothstep(ground-.6,ground+1.6,r)*(1.-smoothstep(28.5,34.,r));
  float melt=bank*exp(-max(vWorld.y,0.)*.85)*(.35+.65*clamp(.6-worldNormal.y,0.,1.));
  reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.5,.34,.05)*melt*shelter;
  float ember=bank*(1.-smoothstep(-.1,.28,vWorld.y+(near.b-.5)*.3));
  totalEmissiveRadiance+=vec3(1.1,.2,.015)*ember*.8;
  totalEmissiveRadiance+=vec3(.30,.19,.74)*vFinish.z*(.34+.2*sin(clock*.9-vWorld.y*1.9))*step(.16,fract(vWorld.y*1.45))*mix(.35,1.7,smoothstep(.3,.75,near.b*.6+wide.b*.4));
`;

/** One material for every stone, all its brass and the light in the inlays. */
export const stoneMaterial = (light: Air, grain: T.Texture) => {
  const material = new T.MeshStandardMaterial({
    alphaToCoverage: true,
    vertexColors: true,
    roughness: 1,
    metalness: 1,
    fog: false,
  });

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, light, { quarry: { value: grain } });
    shader.vertexShader = replaced(shader.vertexShader, {
      "#include <common>": `#include <common>\nattribute vec2 grain,shade;\nattribute vec3 finish;${varyings}`,
      "#include <begin_vertex>":
        "#include <begin_vertex>\nvGrain=grain;vShade=shade;vFinish=finish;vWorld=(modelMatrix*vec4(position,1.)).xyz;",
    });
    shader.fragmentShader = replaced(shader.fragmentShader, {
      "#include <common>": `#include <common>${varyings}${airUniforms}uniform sampler2D quarry;`,
      "void main() {": `${airCode}${window}${bend}void main() {`,
      "#include <map_fragment>": "",
      "#include <color_fragment>": surface,
      "#include <roughnessmap_fragment>":
        "float roughnessFactor=mix(mix(.95,.72,tone),mix(.24,.5,tone)+.3*verdigris,vFinish.x);",
      "#include <metalnessmap_fragment>": "float metalnessFactor=metal;",
      "#include <normal_fragment_maps>":
        "normal=tilt(normal,-vViewPosition,vGrain,slope*mix(1.,.3,vFinish.x));",
      "#include <lights_fragment_maps>":
        "radiance+=heaven(inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix),material.roughness)*mix(.25,1.,metal);",
      "#include <aomap_fragment>": settle,
      "#include <opaque_fragment>": `outgoingLight=veil(outgoingLight,vWorld,${hazeDensity.toFixed(5)});\n#include <opaque_fragment>`,
    });
  };

  return material;
};
