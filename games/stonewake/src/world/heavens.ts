import * as T from "three";
import { airUniforms } from "./air.ts";
import type { Air } from "./air.ts";

/** The painted sky: every direction from 25 degrees under the horizon to 65 over it, drawn behind everything. */
export const heavens = (light: Air, map: T.Texture) => {
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = T.RepeatWrapping;
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;

  const mesh = new T.Mesh(
    new T.SphereGeometry(1, 48, 32),
    new T.ShaderMaterial({
      uniforms: { ...light, map: { value: map } },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 way;
      void main(){
        way=position;
        vec4 at=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=vec4(at.xy,at.w*.999999,at.w);
      }`,
      fragmentShader: `
      ${airUniforms}
      uniform sampler2D map;
      varying vec3 way;
      void main(){
        vec3 d=normalize(way);
        float high=degrees(asin(clamp(d.y,-1.,1.)));
        float u=atan(d.x,d.z)/6.2831853;
        vec2 uv=vec2(u,(high+25.)/90.);
        float body=smoothstep(.02,.16,uv.y)*(1.-smoothstep(.6,.85,uv.y));
        uv+=body*vec2(sin(uv.y*46.+clock*.05),cos(u*52.+clock*.04))*vec2(.00022,.0008);
        vec3 c=textureLod(map,vec2(uv.x,clamp(uv.y,.002,.998)),0.).rgb;
        c=mix(c,vec3(.075,.115,.30),smoothstep(.9,1.25,uv.y));
        float s=max(dot(d,toSun),0.);
        c+=glow*(.16*pow(s,9.)+.5*pow(s,160.)+6.*smoothstep(.99955,.99985,s));
        float shade=mix(.34,1.,day);
        c=mix(c*vec3(.62,.66,.95),c,day)*shade;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;
      }`,
    }),
  );

  mesh.frustumCulled = false;
  mesh.renderOrder = 1;

  return mesh;
};
