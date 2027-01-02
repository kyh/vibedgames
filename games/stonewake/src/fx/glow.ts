import * as T from "three";

export interface GlowOptions {
  defines?: Record<string, number | string>;
  fragmentShader: string;
  side?: T.Side;
  uniforms: Record<string, T.IUniform>;
  vertexShader: string;
}

/**
 * GLSL that every shader here starts with. The built-in `pow` is undefined below zero and
 * `smoothstep` when its edges meet or swap: some graphics cards then draw black squares.
 */
export const MATH = `
#ifndef EFFECT_MATH
#define EFFECT_MATH
float raise(float x,float y){return pow(abs(x),y);}
vec3 raise(vec3 x,vec3 y){return pow(abs(x),y);}
float ramp(float from,float to,float x){
  float gap=to-from;
  float t=clamp((x-from)/(abs(gap)<1e-6?1e-6:gap),0.,1.);
  return t*t*(3.-2.*t);
}
#endif
`;

const FRAGMENT_END = `
  {
    vec3 lit_=max(gl_FragColor.rgb,0.);
    float whole_=clamp(max(gl_FragColor.a,max(lit_.r,max(lit_.g,lit_.b))),1e-4,1.);
    gl_FragColor.rgb=lit_/whole_;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb*=whole_;
    #ifdef USE_FOG
      #ifdef FOG_EXP2
        float haze_=1.-exp(-fogDensity*fogDensity*vFog*vFog);
      #else
        float haze_=smoothstep(fogNear,fogFar,vFog);
      #endif
      gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor*gl_FragColor.a,haze_);
    #endif
  }
}`;

const ROUND = `
vec4 wrapped(sampler2D map,vec2 at){
  vec2 x=dFdx(at),y=dFdy(at);
  return textureGrad(map,at,x-floor(x+.5),y-floor(y+.5));
}
`;

const FRAGMENT_START = `
${MATH}${ROUND}
#include <common>
#include <logdepthbuf_pars_fragment>
varying float vFog;
#ifdef USE_FOG
uniform vec3 fogColor;
uniform float fogNear,fogFar,fogDensity;
#endif
`;

const VERTEX_END = `
  vFog=isOrthographic?(projectionMatrix[3][2]-gl_Position.z)/projectionMatrix[2][2]:gl_Position.w;
  #include <logdepthbuf_vertex>
}`;

const end = (shader: string, last: string) => `${shader.slice(0, shader.lastIndexOf("}"))}${last}`;

/**
 * The material under every effect. Light adds and smoke covers in the same draw (colour is
 * multiplied by alpha), which holds up in daylight where plain additive glow turns white. It
 * follows the game's own tone mapping, exposure and fog.
 */
export const glow = (options: GlowOptions) =>
  new T.ShaderMaterial({
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrc: T.OneFactor,
    blending: T.CustomBlending,
    defines: options.defines ?? {},
    depthWrite: false,
    fog: true,
    fragmentShader: `${FRAGMENT_START}${end(options.fragmentShader, `\n#include <logdepthbuf_fragment>\n${FRAGMENT_END}`)}`,
    side: options.side ?? T.DoubleSide,
    transparent: true,
    uniforms: {
      ...options.uniforms,
      fogColor: { value: new T.Color() },
      fogDensity: { value: 0 },
      fogFar: { value: 1 },
      fogNear: { value: 0 },
    },
    vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying float vFog;\n${MATH}${end(options.vertexShader, VERTEX_END)}`,
  });
