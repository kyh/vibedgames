import type { MeshStandardMaterial } from "three";
import { Vector4 } from "three";

const surface = `
uniform vec4 ailments;
uniform vec3 palmLight,castLight;
varying vec3 bindPoint;

vec3 enchanted(vec3 paint, float rim, float key) {
  if(dot(ailments.xyz,vec3(1.))<=0.)return paint;
  float t=ailments.w;
  vec3 q=bindPoint;
  float y=q.y*.5+.5;
  vec3 p=q*12.+.61*sin(q.yzx*16.+cos(q.zxy*21.));
  float seam=sin(p.x*1.4+p.z)+cos(p.y*1.6-p.x*.4)+.6*sin(p.z*2.+p.y);
  float fissure=abs(seam);
  float aa=clamp(fwidth(seam)*.4,.02,.51);
  float edge=1.-smoothstep(.04,.14+aa,fissure);
  float grain=.52+.27*sin(p.y+p.x)+.21*cos(p.x*2.+p.z);
  float coverage=y+.14*(grain-.5);
  float rime=ailments.y*(1.-smoothstep(.1,.22,coverage-.56*ailments.y));
  vec3 frost=mix(vec3(.008,.091,.23),vec3(.36,.91,1.),clamp(.41*key+.46*grain+.48*rim,0.,1.));
  float glint=pow(max(0.,sin(p.x*.36+p.z*.5+p.y*.29+t*3.8)),12.);
  paint=mix(paint,paint*.29+frost*(.74+.57*glint)+vec3(.54,.82,1.)*edge,rime*.79);
  float burn=ailments.x*(1.-smoothstep(.08,.23,coverage-.65*ailments.x));
  burn*=1.-.68*rime;
  float flicker=.71+.29*sin(8.*t-22.*y+3.*grain);
  float heat=clamp((edge+.44*exp(-fissure*1.94)+.7*rim)*flicker,0.,1.);
  vec3 coal=paint*vec3(.74,.34,.33)+vec3(.13,.011,.002);
  paint=mix(paint,coal+vec3(1.,.115,.004)*heat+vec3(.58,.61,.059)*pow(heat,4.),burn);
  float arc=abs(sin(p.y*.68+p.x*.22+sin(5.*t)+.23*seam));
  paint+=vec3(.46,.13,1.)*ailments.z*(.062+.39*rim+.37*(1.-smoothstep(.01,.17+aa,arc)));
  return paint;
}
`;

const lighting = `
  #if NUM_DIR_LIGHTS > 0
    vec3 sunDir = directionalLights[0].direction;
  #else
    vec3 sunDir = mat3(viewMatrix)*normalize(vec3(5.,8.,-6.));
  #endif
  #if NUM_DIR_LIGHTS > 1
    vec3 rimDir = directionalLights[1].direction;
  #else
    vec3 rimDir = mat3(viewMatrix)*normalize(vec3(-5.,3.,4.));
  #endif

  float height = smoothstep(-1.,.74,bindPoint.y);
  float crown = smoothstep(.76,.94,bindPoint.y);
  float face = smoothstep(.61,.78,bindPoint.y)*(1.-crown);
  float up = dot(normal,viewMatrix[1].xyz);
  float key = dot(normal,sunDir);
  float back = smoothstep(-.18,.82,dot(normal,rimDir));
  float soft = clamp(fwidth(key)*.58,.045,.22);
  float lit = smoothstep(.12-soft,.12+soft,key);
  float bounce = smoothstep(.17,.93,-up);
  vec3 shadow = mix(vec3(.25,.29,.5),vec3(.38,.33,.43),bounce);
  shadow += vec3(.09,.14,.215)*back + vec3(.17,.115,.06)*face;
  vec3 shade = mix(shadow,vec3(1.29,1.13,.98),.72*lit+.28*smoothstep(-.37,.96,key));
  vec3 paint = mix(totalDiffuse,diffuseColor.rgb*shade,.57) + .26*totalSpecular;
  paint *= mix(.66,1.12,height);

  float facing = saturate(dot(geometryViewDir,normal));
  float aa = clamp(fwidth(facing)*.52,.014,.16);
  float rim = pow2(1.-facing);
  float ink = 1.-smoothstep(.11-aa,.11+aa,facing);
  float edge = mix(rim,1.-smoothstep(.12-aa,.44+aa,facing),.38);
  float shine = pow(saturate(dot(normal,normalize(sunDir+geometryViewDir))),24.);
  paint += vec3(1.,.86,.73)*shine*(.018+.11*diffuseColor.r+.05*crown);
  float dark = 1.-smoothstep(.018,.15,luminance(diffuseColor.rgb));
  paint += vec3(.009,.018,.036)*dark*back*(.35+.65*height);
  vec3 fringe = vec3(.21,.52,1.)*back + vec3(1.,.65,.33)*smoothstep(.02,.79,key);
  paint += fringe*edge*(.42+.54*height+.49*crown+.22*dark);

  vec3 toPalm=(viewMatrix*vec4(palmLight,1.)).xyz+vViewPosition;
  float reach=1./(1.+6.4*dot(toPalm,toPalm));
  float wrap=clamp(.33+.67*dot(normal,normalize(toPalm)),0.,1.);
  paint+=castLight*reach*(.16+.65*wrap+.4*rim);
  vec3 excess = max(paint-.76,vec3(0.));
  paint -= pow2(excess)/(.32+excess);
  float stack=max(0.,dot(ailments.xyz,vec3(1.))-1.);
  paint = mix(paint,enchanted(paint,rim,lit),1./(1.+.28*stack));
  outgoingLight = mix(paint+totalEmissiveRadiance,vec3(.005,.007,.023),ink*.9);
  #include <opaque_fragment>
`;

export const fighterPaint: MeshStandardMaterial["onBeforeCompile"] = (shader) => {
  shader.uniforms.ailments = { value: new Vector4(0, 0, 0, 0) };
  shader.vertexShader = `varying vec3 bindPoint;\n${shader.vertexShader.replace(
    "#include <begin_vertex>",
    "#include <begin_vertex>\n bindPoint = position;",
  )}`;
  shader.fragmentShader =
    surface + shader.fragmentShader.replace("#include <opaque_fragment>", lighting);
};
