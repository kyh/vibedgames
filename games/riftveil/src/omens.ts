import * as T from "three";

const field = `
uniform vec3 tint;
uniform float remaining, clock, hostile;
varying vec2 offset;
const float tau=6.2831853;
float line(float d,float width){
  float aa=clamp(.5*fwidth(d),.001,.015);
  return 1.-smoothstep(width-aa,width+aa,abs(d));
}
void main(){
  float r=length(offset);
  float angle=atan(offset.y,offset.x);
  float pulse=1.-remaining;
  float phase=angle/tau+.074*clock+.065*pulse*pulse;
  vec2 q=vec2(fract(phase*12.)-.5,(r-.865)*4.);
  float diamond=abs(q.x)+abs(q.y);
  float inlay=line(diamond-.265,.027);
  float tip=line(diamond,.106);
  float dial=line(r-.94,.006)+.68*line(r-.772,.003);
  float sector=abs(fract(phase*12.)-.5);
  float tick=step(.34,sector)*line(r-.866,.007);
  float runes=clamp(inlay+tip+tick,0.,1.);
  float glint=.5+.5*sin(angle*3.-clock*5.);
  float warning=exp(-abs(r-remaining)*23.);
  float converge=(1.-smoothstep(.06,.27,remaining))*exp(-r*r*6.);
  float glow=.64*converge+warning*.65+exp(-abs(r-.94)*18.)*.31;
  float inside=smoothstep(.0,.27,r)*.11+.09+.15*pulse;
  float arcs=line(r-.69,.008)*smoothstep(.34,.39,abs(fract(4.*(angle/tau-.085*clock))-.5));
  float edge = smoothstep(.953,.966,r);
  float arrow = abs(fract(angle/tau*14.)-.5);
  float chevron = (1.-smoothstep(.24,.28,arrow))*line(r-.80-.39*arrow,.025);
  float glyph = mix(runes,chevron,hostile);
  float shine=max(arcs,max(glyph,dial))*(.76+.24*glint);
  vec3 ink=mix(tint*tint,tint,.38+.62*glow);
  ink=mix(ink,vec3(1.,.91,.7),min(1.,(.24+.55*glint)*shine+.53*converge));
  float a=(inside+glow*.66+shine*.69)*(1.-smoothstep(.985,1.,r));
  vec3 signal = mix(vec3(.09,.87,1.),vec3(1.,.085,.034),hostile);
  vec3 bright = mix(vec3(.62,.98,1.),vec3(1.,.78,.32),hostile);
  float rim = line(r-.979,.014);
  float detail = max(glyph, max(rim, line(r-remaining,.009)));
  ink = mix(ink,signal,hostile*(.18+.17*pulse));
  ink = mix(ink,vec3(.043,.009,.037),edge);
  ink = mix(ink,mix(signal,bright,max(glyph, .41*rim)),detail);
  gl_FragColor = vec4(ink, clamp(max(max(a,edge),detail),0.,1.));
  #include <colorspace_fragment>
}`;

const column = `
uniform float reach, remaining, clock;
varying vec3 trail;
void main() {
  float id=float(gl_InstanceID);
  float seed=fract(id*.75487);
  float theta=id*2.399963;
  float phase=fract(clock*(.77+.41*seed)+id*.38196);
  float u=uv.y;
  float side=uv.x*2.-1.;
  float t=phase-.23*u;
  float r=reach*(.93-.55*t*t);
  float h=(1.+seed*.83)*t;
#ifdef STORM
  r=reach*(.94-.88*t);
  h=.03+t*t*4.3;
  theta+=.15*sin(floor(18.*t)*23.+theta+floor(clock*8.));
#elif defined(VORTEX)
  r=reach*(.94-.76*t);
  h=t*t*1.85;
  theta+=3.4*t+clock;
#else
  h+=.61*seed*t;
  theta+=.22*t;
#endif
  vec4 p=modelViewMatrix*vec4(r*cos(theta),h,r*sin(theta),1.);
  p.x+=side*(.012+.021*seed)*(.4+.6*sin(3.14159*u));
  trail=vec3(side,u,smoothstep(.0,.22,t)*(1.-smoothstep(.64,1.,phase)));
  gl_Position=projectionMatrix*p;
}`;

export const omen = (
  group: T.Group,
  radius: number,
  color: number,
  meteor: boolean,
  pull: boolean,
) => {
  const clock = { value: 0 };
  const remaining = { value: 1 };
  const hostile = { value: 0 };

  const uniforms = {
    clock,
    remaining,
    hostile,
    tint: { value: new T.Color(color) },
    reach: { value: radius },
  };

  const disc = new T.Mesh(
    new T.CircleGeometry(radius, 88),
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 offset;
        void main(){
          offset=uv*2.-1.;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: field,
    }),
  );

  disc.rotation.x = -Math.PI / 2;
  group.add(disc);

  const plane = new T.PlaneGeometry(1, 1, 1, 14);
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute("position", plane.getAttribute("position"));
  geometry.setAttribute("uv", plane.getAttribute("uv"));
  geometry.setIndex(plane.index);
  geometry.instanceCount = 36;

  const mist = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      defines: { STORM: !meteor && !pull, VORTEX: pull },
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
      vertexShader: column,
      fragmentShader: `
      uniform vec3 tint;
      varying vec3 trail;
      void main(){
        float d=abs(trail.x);
        float alpha=trail.z*(1.-smoothstep(.0,1.,d))*(1.-trail.y);
        gl_FragColor=vec4(mix(tint,vec3(1.),.68*(1.-d)),alpha);
        #include <colorspace_fragment>
      }`,
    }),
  );

  mist.frustumCulled = false;
  mist.renderOrder = 2;
  group.add(mist);

  return (life: number, t: number, enemy: boolean) => {
    hostile.value = Number(enemy);
    disc.renderOrder = enemy ? 1 : 0;
    clock.value = t;
    remaining.value = life;
  };
};

export const singularity = (clock: { value: number }) =>
  new T.ShaderMaterial({
    uniforms: { clock },
    vertexShader: `
    varying vec3 n,eye;
    void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);
      eye=-p.xyz;
      n=normalMatrix*normal;
      gl_Position=projectionMatrix*p;
    }`,
    fragmentShader: `
    varying vec3 n,eye;
    uniform float clock;
    void main(){
      vec3 norm=normalize(n);
      vec3 v=normalize(eye);
      float facing=clamp(dot(norm,v),0.,1.);
      vec3 bend=refract(-v,norm,.61);
      float a=atan(bend.y,bend.x);
      float t=clock*3.;
      float r=1.-facing;
      float spiral=a*3.+r*17.-t;
      float tide=sin(spiral+sin(2.*a+t)*.71);
      float trail=pow(.5+.5*tide,7.)*pow(r,1.9);
      float edge=pow(r,6.);
      vec3 deep=vec3(.006,.001,.04)+vec3(.24,.04,.56)*(trail+.49*r*r);
      vec3 horizon=vec3(.66,.38,1.)*(edge*1.95+.61*exp(-abs(r-.63)*41.));
      gl_FragColor=vec4(deep+horizon,1.);
      #include <colorspace_fragment>
    }`,
  });
