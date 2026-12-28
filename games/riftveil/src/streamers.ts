import * as T from "three";

const geometry = (count: number) => {
  const points: number[] = [];
  const index: number[] = [];

  for (let band = 0; band < count; band += 1) {
    for (let j = 0; j <= 48; j += 1) {
      const n = points.length / 3;
      points.push(j / 48, -1, band, j / 48, 1, band);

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
 if(mode<2){
   float w=mode==0?.14:.23;
   float turn=phi+spin*(u*(3.+seed*3.)+age*(mode==0?6.:2.2));
   float spread=mode==0?.05+.46*sweep:.23+.44*sweep;
   float r=spread*(.48+seed*.67)+w*side*sweep;
   p=vec3(cos(turn)*r,sin(turn)*r,-u*extent*(.67+.33*seed));
   p.y+=mode==1?.39*side*sweep+.29*(seed-.5):.12*sweep*side;
   if(mode==0){
     float wave=sin(3.14159*u);
     float taper=pow(1.-u,1.6);
     float angle=phi+age*4.+u*3.;
     float width=.045+.115*seed;
     float lengthScale=.55+.45*seed;
     float radial=.025+.18*wave;
     if(style==1){
       angle=phi+age*2.+u*1.25;
       radial=(.27+.62*wave)*taper;
       width=.14;
     }else if(style==2){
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
       p.x=(mod(id,2.)*2.-1.)*(.06+wave*(.5+seed*.58)+side*width*taper);
       p.y=.36*sin(phi+age*3.)*wave+side*.08*taper;
       p.z*=.72;
     }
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
 ink=vec3(u,side,seed);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;

const fragmentShader = `
varying vec3 ink;
uniform vec3 tint;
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
 if(mode==0){
   float filament=1.-smoothstep(.03,.24,abs(v+.25*grain));
   float blade=(1.-smoothstep(.45,.97,abs(v)))*(.55+.45*filament);
   float fleck=step(.82,sin(78.*u+ink.z*68.+age*14.));
   power=(blade+.17*fleck)*(1.-smoothstep(.18,1.,u));
   fire=mix(tint*tint,vec3(1.),filament*(.2+.35*(1.-u)));
   if(style==4)fire=mix(fire,vec3(1.,.5,.015),.45*(1.-u));
 }
 gl_FragColor=vec4(fire,power*smoothstep(.8,3.9,1./gl_FragCoord.w));
 #include <colorspace_fragment>
}`;

export const streamers = (parent: T.Object3D, color: number, mode: number, length: number, kind = "" ) => {
  const style = ["flare", "gale", "lance", "shard", "salvo", "spark"].indexOf(kind);
  const age = { value: 0 };
  const extent = { value: length };

  const material = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    depthWrite: false,
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: mode === 0 ? T.NormalBlending : T.AdditiveBlending,
    uniforms: { style: { value: style }, tint: { value: new T.Color(color) }, mode: { value: mode }, age, extent },
  });

  const strips = new T.Mesh(geometry(mode < 2 ? 5 : 12), material);
  strips.frustumCulled = false;
  strips.renderOrder = 4;
  parent.add(strips);

  return { age, extent };
};
