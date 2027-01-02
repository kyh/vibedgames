import * as T from "three";

const elevation = T.MathUtils.degToRad(33);
const azimuth = T.MathUtils.degToRad(18);

/** What every surface of the world shares: one sun, one sky, one haze. */
export const air = () => ({
  toSun: {
    value: new T.Vector3(
      Math.sin(azimuth) * Math.cos(elevation),
      Math.sin(elevation),
      Math.cos(azimuth) * Math.cos(elevation),
    ),
  },
  sunlight: { value: new T.Color(0xff_ca_8e) },
  zenith: { value: new T.Color(0x5b_78_b4) },
  haze: { value: new T.Color(0xb9_ac_bd) },
  glow: { value: new T.Color(0xff_d9_ab) },
  day: { value: 1 },
  clock: { value: 0 },
  ground: { value: 0 },
  focus: { value: new T.Vector3() },
});

export type Air = ReturnType<typeof air>;

export const airUniforms = `
uniform vec3 toSun,sunlight,zenith,haze,glow,focus;
uniform float day,clock,ground;
`;

/** `heaven` is the sky a surface mirrors, `veil` the haze in front of it. */
export const airCode = `
vec3 heaven(vec3 d,float blur){
  vec3 c=mix(haze*.9,zenith*.8,smoothstep(-.05,.65,d.y));
  float s=max(dot(d,toSun),0.);
  c+=glow*(pow(s,mix(90.,3.,blur))*mix(3.2,.4,blur)+.35*pow(s,4.));
  c=mix(c,vec3(.20,.12,.10),smoothstep(.02,-.3,d.y));
  return c*day;
}
vec3 veil(vec3 c,vec3 world,float density){
  vec3 way=world-cameraPosition;
  float far=length(way);
  float s=max(dot(way/max(far,.001),toSun),0.);
  float low=mix(1.25,.7,smoothstep(0.,14.,world.y));
  float f=1.-exp(-pow(far*density*low,1.5));
  return mix(c,mix(haze*.82,glow,.75*s*s*s)*day,f);
}
`;

export const hazeDensity = 0.0085;

/** Opens a hole in whatever stands between the camera and the fighter it follows. */
export const window = `
void clearView(vec3 world){
  vec3 line=focus-cameraPosition;
  float reach=dot(line,line);
  float t=clamp(dot(world-cameraPosition,line)/reach,0.,1.);
  float gap=length(world-cameraPosition-line*t);
  float hole=(1.-smoothstep(.55,1.15,gap/mix(.9,1.,t)))*(1.-smoothstep(.8,.93,t));
  hole=max(hole,1.-smoothstep(.5,1.5,distance(world,cameraPosition)));
  float grid=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  if(hole*.94>grid)discard;
}
`;
