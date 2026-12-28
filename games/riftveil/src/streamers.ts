import * as T from "three";

const geometry = (count: number, segments: number) => {
  const points: number[] = [];
  const index: number[] = [];

  for (let band = 0; band < count; band += 1) {
    for (let j = 0; j <= segments; j += 1) {
      const n = points.length / 3;
      points.push(j / segments, -1, band, j / segments, 1, band);

      if (j > 0) {
        index.push(n - 2, n - 1, n, n, n - 1, n + 1);
      }
    }
  }

  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.setIndex(index);

  return g;
};

const vertexShader = `
uniform float age,extent;
uniform int mode,style;
varying vec3 ink;
void main(){
 float u=position.x, side=position.y, id=position.z;
 float seed=fract(0.618034*id+0.71);
 float phi=id*2.39996;
 float sweep=sin(3.14159*u);
 float spin=mod(id,2.)*2.-1.;
 vec3 p;
 if(mode==8){
   float t=fract(seed+age*.87);
   float turn=phi+u*2.+age*3.1;
   float radius=(1.17+.22*sin(phi+u*12.-age*8.))*(1.-u)+side*sweep*.48;
   p=vec3(radius*cos(turn),.19+u*(2.5+3.1*seed),radius*sin(turn));
   if(id>=12.){
     p=vec3(cos(phi)*(1.1+t*.79+side*sweep*.063),.42+4.*t+u*.48,sin(phi)*(1.1+t*.68+side*sweep*.083));
   }
 }else if(mode==1){
   float turn=phi+spin*(u*(3.+seed*3.)+age*2.2);
   float r=(.23+.44*sweep)*(.48+seed*.67)+.23*side*sweep;
   p=vec3(cos(turn)*r,sin(turn)*r+.39*side*sweep+.29*(seed-.5),-u*extent*(.67+.33*seed));
 }else if(mode==0){
     float wave=sin(3.14159*u);
     float taper=pow(1.-u,1.6);
     float angle=phi+age*4.+u*3.;
     float width=.045+.115*seed;
     float lengthScale=.55+.45*seed;
     float radial=.025+.18*wave;
     if(style==2){
       angle=phi-age*1.8;
       radial=.03+.38*abs(sin(6.28*u))*taper;
       width=.075;
     }else if(style==3){
       angle=phi;
       radial=.06+.32*max(0.,1.-abs(u-.21)*5.);
       width=.105;
     }else if(style==4){
       radial=.08+.18*sin(12.*u+age*9.+phi)*wave;
       lengthScale*=.6;
     }else if(style==5){
       angle=phi+u*6.+age*7.;
       radial=.12+.25*wave;
       lengthScale*=.48;
     }
     float band=radial+side*width*taper;
     p=vec3(cos(angle)*band,sin(angle)*band,-u*extent*lengthScale);
     if(style==1){
       float turn=(u-.5)*(id<1.?2.76:1.9-.16*id)+.17*sin(id*4.);
       float radius=2.13+side*wave*(id<1.?.48:.082)-id*(.12+.036*id);
       float offset=sin(turn)*radius;
       float tilt=.56*sin(age*6.)+.11*id;
       p.xy=vec2(cos(tilt),sin(tilt))*offset+vec2(-sin(tilt),cos(tilt))*(side*wave*(id<1.?.195:.047)+.05*id-.11);
       p.z=cos(turn)*radius-1.93-.06*id;
     }else if(style==2){
       p.xy*=1.5;
       p.z+=.58*(1.-u);
     }else if(style==4){
       p.y+=.23*u+.048*sin(21.*u+age*24.+phi);
     }
     if(id>=(style==1?3.:5.)){
       float f=fract(age*(1.62+seed)+seed*7.);
       float rise=.08+f*(style==1?1.6:.78);
       p.xy=vec2(cos(phi),sin(phi))*rise+vec2(-sin(phi),cos(phi))*.026*side*wave;
       p.z=-(f*.91+u*.09)*extent;
     }
 }else{
   float t=clamp((age-.13*seed)*1.15,0.,1.);
   float bloom=1.-pow(1.-t,4.);
   float phase=phi+spin*(t*1.7+u*1.3);
   float r=extent*bloom*(.07+.9*u)*(.65+.48*seed);
   float h=.18+(1.-t)*u*(.66+seed*2.5)+sweep*.73;
   if(mode==6){
     phase=phi+spin*(u*3.+t*4.);
     h=.36+.15*id+.56*sin(phase+phi);
     r=extent*bloom*(.37+.64*u);
   }else if(mode==7){
     phase=phi+spin*u*.4;
     r=extent*bloom*(.1+.83*u);
     h=.12+sweep*(1.-t)*(.46+seed*1.62);
   }else if(mode==3){
     phase=phi+u*4.2+t*5.;
     r=(.09+u*u*.96)*extent*(1.-t*.76);
     h=.16+u*u*4.6*(1.-t*.4);
   }else if(mode==4){
     r=extent*(.48+.49*bloom)*(.93+.06*seed);
     phase=phi+spin*(t+u*.58);
     h=.1+u*u*(1.-t)*(.6+1.9*seed);
   }else if(mode==5){
     phase=phi+spin*(u*3.4+t*4.);
     r=(.16+u*u*extent*.44)*(1.-t);
     h=u*11.;
   }
   r+=side*sweep*.37;
   p=vec3(cos(phase)*r,h+side*.31*sweep,sin(phase)*r);
 }
 ink=vec3(u,side,mode==0&&style==1?id:seed);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;

const fragmentShader = `
varying vec3 ink;
uniform vec3 tint;
uniform float opacity;
uniform float age;
uniform int mode,style;
void main(){
 float u=ink.x;
 float v=ink.y;
 float grain=sin(u*23.-age*13.+ink.z*51.)*.5+sin(u*52.+age*18.)*.18;
 float edge=abs(v-.36*grain);
 float core=exp(-edge*22.);
 float plume=exp(-edge*3.5);
 float thread=exp(-abs(v+.62-.17*grain)*50.);
 float power=(core+plume*.61+thread*.84)*(.46+.54*ink.z);
 power*=smoothstep(0.,.14,u)*(1.-smoothstep(.63,1.,u));
 if(mode>0)power*=.74*(1.-smoothstep(.24,1.,age));
 vec3 fire=mix(tint*tint,vec3(1.),min(1.,core+.38*thread));
 if(mode==8){
   power=(1.-smoothstep(.17,.98,edge))*(1.-smoothstep(.12,1.,u))*.78;
   fire=mix(vec3(.83,.008,.001),vec3(1.,.81,.09),core+.43*plume);
 }
 if(mode==0){
   float filament=1.-smoothstep(.03,.24,abs(v+.25*grain));
   float blade=(1.-smoothstep(.45,.97,abs(v)))*(.55+.45*filament);
   float fleck=step(.82,sin(78.*u+ink.z*68.+age*14.));
   power=(blade+.17*fleck)*(1.-smoothstep(style==1?.53:.18,1.,u));
   fire=mix(tint*tint,vec3(1.),filament*(.72+.27*(1.-u)));
   if(style==4)fire=mix(fire,vec3(1.,.52,.015),.36*(1.-u));
   if(style==1){
     if(ink.z<1.){
       blade=1.-smoothstep(.1,.97,abs(v-.12));
       blade+=.26*exp(-abs(v-.22)*8.);
     }
     float intensity=ink.z<1.?1.:ink.z<3.?.81-.18*ink.z:.8;
     power=blade*intensity*smoothstep(0.,.12,u)*(1.-smoothstep(.88,1.,u));
     fire=mix(vec3(.004,.75,.38),vec3(.91,1.,1.),smoothstep(.47,.88,blade));
   }
 }
 gl_FragColor=vec4(fire,opacity*power*smoothstep(.8,3.9,1./gl_FragCoord.w));
 #include <colorspace_fragment>
}`;

export const streamers = (
  parent: T.Object3D,
  color: number,
  mode: number,
  length: number,
  kind = "",
) => {
  const style = ["flare", "gale", "lance", "shard", "salvo", "spark"].indexOf(kind);
  const age = { value: 0 };
  const opacity = { value: 1 };
  const extent = { value: length };

  const material = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    depthWrite: false,
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: mode === 0 ? T.NormalBlending : T.AdditiveBlending,
    uniforms: {
      style: { value: style },
      tint: { value: new T.Color(color) },
      mode: { value: mode },
      age,
      extent,
      opacity,
    },
  });

  const count = mode === 1 ? 5 : 12;

  const strips = new T.Mesh(
    geometry(mode === 0 || mode === 8 ? 27 : count, style === 1 ? 96 : 48),
    material,
  );

  strips.frustumCulled = false;
  strips.renderOrder = 4;
  parent.add(strips);

  return { age, extent, opacity };
};
