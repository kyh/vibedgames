/**
 * Adapted from "rift-strike" in GameDev-AI (https://github.com/csdjk/GameDev-AI).
 * Copyright (c) 2026 csdjk. MIT licence; keep this notice with the file.
 */
import * as THREE from "three";
import { createLayers } from "../layers.ts";

const cut = `
 float tip(){return smoothstep(.213,.393,p);}
 float strike(){return bell(p-.404,.061);}
 float charge(){return pulse(.28,.48,1.58,2.15)*(1.+.23*strike()+.17*bell(p-.911,.07));}
 float brokenLine(float x,float scale,float key){
    float u=x*scale;
    return mix(hash(vec2(floor(u),key)),hash(vec2(floor(u)+1.,key)),fract(u))-.5;
 }
 vec2 axis(float x){
    float u=x*2.-1.;
    float span=min(2.026,1.166/max(.01,abs(sin(radians(angleDeg)))));
    return vec2(u*span,(.18+.084*u)*(1.-u*u)-.022);
 }
 vec2 lip(float x,float signY){
    float envelope=max(0.,4.*x*(1.-x));
    float local=smoothstep(.238+.168*x,.358+.168*x,p)*(1.-smoothstep(1.56+.37*envelope,1.99+.15*envelope,p));
    float tension=1.+.39*bell(p-.39-.164*x,.083)+.15*bell(p-.908,.095)+.046*sin(17.*x-p*6.);
    float breakage=.21*brokenLine(x,19.,6.+signY)+.12*brokenLine(x,46.,12.+signY)+.054*brokenLine(x,103.,9.);
    float width=opening*pow(envelope,.84)*(1.35-.65*(x-.42))*local*tension;
    return axis(x)+vec2(0.,signY*width*(1.+breakage)+.032*brokenLine(x,26.,23.)*local*envelope);
 }
 vec3 pose(vec2 xy,float z){return vec3(spin(radians(angleDeg))*xy,z);}
 vec3 edgeHue(float s){return s>0.?mix(tint*1.91,vec3(.11,.46,1.75),.53):tint*1.87+vec3(.49,.012,.21);}
`;

const sky = `
 varying vec2 localEye;
 float dustLayer(vec2 v,float scale,float key){
   vec2 q=v*scale;
   vec2 cell=floor(q);
   float k=hash(cell+key);
   vec2 delta=fract(q)-(.16+.68*vec2(hash(cell+3.57),hash(cell+18.29)));
   float size=mix(.042,.123,sq(k));
   return step(1.-.29*stars,k)*bell(length(delta),size)*(.66+.33*sin(43.*k+p*4.+key));
 }
`;

export interface LightningRiftOptions {
  /** Tilt of the cut, in degrees. Default 24. */
  angleDeg?: number;
  /** The main light colour. */
  color?: THREE.ColorRepresentation;
  /** 0 to 1: how strong the flashes are. Pass 0 for players who ask for reduced motion or flashes. */
  flash?: number;
  /** How far the bolts branch. Default 1. */
  fork?: number;
  /** How wide the rift opens. Default 0.23. */
  opening?: number;
  /** 0 to 1: how many stars show through. Default 0.7. */
  stars?: number;
}

/** A cut in the air that opens onto a night sky, throws lightning, and snaps shut. */
export const createLightningRift = (options: LightningRiftOptions = {}) => {
  const fx = createLayers({
    color: options.color ?? "#a15aff",
    duration: 2.8,
    fields: {
      angleDeg: options.angleDeg ?? 24,
      fork: options.fork ?? 1,
      opening: options.opening ?? 0.23,
      stars: options.stars ?? 0.7,
    },
    flash: options.flash,
  });

  fx.strip({
    during: [0.21, 2.18],
    blend: "glass",
    fragment: `
 vec2 q=spin(-radians(angleDeg))*point3.xy;
 vec2 farSky=q+localEye*.63;
 vec2 gas=farSky*vec2(1.72,3.52)+vec2(-.18*p,.13*p);
 float wisps=fbm(gas+1.15*fbm(gas*1.6));
 float filaments=fbm(3.8*gas+wisps*3.);
 float mist=smoothstep(.28,.84,wisps+.39*(filaments-.5));
 float band=bell(farSky.y-.14-.16*sin(farSky.x*2.4)-.24*(filaments-.5),.195);
 col=vec3(.002,.001,.014)+mix(vec3(.018,.18,.98),tint*1.42,smoothstep(-1.,.66,q.x))*mist*(.17+.9*band);
 col+=vec3(.84,.009,.29)*sq(filaments)*band*mist;
 col+=vec3(.86,.85,1.55)*(dustLayer(farSky,17.,1.3)+.53*dustLayer(q+.32*localEye,38.,5.1));
 vec2 orb=q+.21*localEye-vec2(-.28,.157);
 float d=length(orb)-.172;
 // Stretch an outer arc of stars around the eclipse. The inner void stays
 // opaque and the bright arcs travel at a different speed from the cut.
 float orbit=atan(orb.y,orb.x+.0001);
 float spiral=sin(orb.y*18.+orbit*4.-p*4.2+.8*filaments);
 float fringe=bell(d-.034-.008*spiral,.006)*(.4+.6*sq(spiral));
 float light=.54+.44*dot(normalize(orb+.0001),vec2(-.75,.66));
 float corona=fbm(normalize(orb+.0001)*5.+p*.35);
 col+=tint*(.81+2.2*corona)*light*bell(d,.072);
 col=mix(vec3(.002,.0005,.012)+tint*.054*bell(d,.065),col,smoothstep(-.005,.005,d));
 col+=(tint*2.+vec3(1.27,.57,1.3)*light)*bell(d,.009)*(.2+1.35*light);
 vec2 flow=spin(.24)*orb;
 flow.y+=.013*sin(flow.x*12.+p*1.5)*smoothstep(.13,.34,abs(flow.x));
 float disc=length(flow*vec2(.61,3.8));
 float ray=bell(disc-.265,.046)*smoothstep(-.027,.016,-flow.y);
 col+=(tint*2.2+vec3(.32,.34,.9))*ray*(.32+.88*filaments);
 col+=vec3(.22,.53,1.14)*bell(disc-.326,.012)*smoothstep(.0,.012,d)*.57;
 col+=vec3(.84,.49,.97)*bell(d,.019)*bell(length(orb-vec2(-.124,.118)),.078);
 col+=vec3(.15,.51,1.27)*fringe*(.61+light);
 col+=vec3(.94,.297,.19)*bell(d-.012,.024)*pow(.5+.5*spiral,4.);
 vec2 warp=orb*(.038/max(.032,dot(orb,orb)));
 col+=vec3(.34,.52,1.4)*dustLayer(farSky-warp,31.,7.1)*smoothstep(.006,.107,d);
 col+=dustLayer(q+localEye*.09+vec2(.11*p,0.),11.,8.5)*vec3(.69,.43,1.41);
 col+=tint*(.26+.45*filaments)*pow(abs(2.*st.y-1.),7.);
 opacity=pulse(.235,.35,2.08,2.16);
 `,
    functions: cut + sky,
    segments: 212,
    vertex: `
 float x=uv.x*tip();
 vec2 v=mix(lip(x,-1.),lip(x,1.),uv.y);
 pos=pose(v,0.);
 localEye=spin(-radians(angleDeg))*(pos.xy-eye.xy)/max(1.2,abs(eye.z));
 `,
  });

  fx.strip({
    during: [0.21, 2.18],
    count: 2,
    fragment: `
 float wind=fbm(vec2(st.x*9.-p*3.,st.y*2.4+id));
 float veil=fbm(vec2(st.x*12.-p*4.,st.y*5.+wind*2.));
 col=edgeHue(id*2.-1.)*.88;
 opacity=charge()*sq(1.-st.y)*sin(3.14159*st.x)*(.13+.68*smoothstep(.46,.75,veil))*(.75+.34*strike());
 `,
    functions: cut,
    rows: 2,
    segments: 156,
    vertex: `
 float s=id*2.-1.;
 float x=uv.x*tip();
 vec2 v=lip(x,s);
 v.y+=s*uv.y*(.09+.51*sin(3.14159*x))*charge();
 pos=pose(v,-.019);
 `,
  });

  fx.strip({
    during: [0.21, 2.18],
    count: 2,
    fragment: `
 float energy=pulse(.22,.36,1.94,2.17);
 float k=fbm(vec2(42.*st.x-p*3.,id));
 float f=st.y-.5;
 float core=bell(f,.036+.056*k);
 float hot=bell(st.x-fract(.31+p*1.7),.125);
 col=edgeHue(2.*id-1.)*(.8+hot)+vec3(1.79,1.47,1.88)*core;
 opacity=energy*(core+bell(f,.28)*(.13+.26*k)+.28*bell(f-.17,.047)*smoothstep(.37,.64,k));
 `,
    functions: cut,
    segments: 212,
    vertex: `
 float s=id*2.-1.;
 float x=uv.x*tip();
 vec2 v=lip(x,s);
 float w=.145*pow(max(0.,sin(x*3.14159)),.46);
 v.y+=s*(uv.y-.5)*w;
 pos=pose(v,.004);
 `,
  });

  fx.strip({
    during: [0.21, 2.18],
    count: 9,
    fragment: `
 float scratch=grain2(vec2(st.x*24.-p*6.,id*3.+st.y));
 col=edgeHue(mod(id,2.)*2.-1.)+vec3(.41,.38,.74)*st.x;
 opacity=charge()*sin(3.14159*st.x)*(.21+.46*scratch)*bell(st.y-.47,.31);
 `,
    functions: cut,
    segments: 72,
    vertex: `
 float a=uv.x;
 float s=mod(id,2.)*2.-1.;
 float x=(seed.x*.55+a*(.18+.25*seed.z)+.033*(1.+sin(p*4.8+id*1.7)))*tip();
 float fade=sin(a*3.14159);
 float bow=sin(x*3.14159);
 vec2 v=axis(x);
 float offset=abs(lip(x,s).y-v.y);
 v.y+=s*(offset*(.93+.16*seed.z)+bow*fade*(.046+.27*seed.y)*charge()+.012*bow);
 v.y+=s*(uv.y-.5)*(.008+.019*sq(seed.y))*fade;
 pos=pose(v,.045+.15*bow*fade*seed.z);
 `,
  });

  fx.strip({
    during: [0.245, 2.18],
    count: 36,
    fragment: `
 float x=st.y-.5;
 float core=bell(x,.115);
 col=mix(tint*2.24,vec3(.23,.48,1.85),mod(floor(id/3.),2.)*.58)+vec3(1.81,1.55,2.)*core;
 opacity=discharge*(core+.35*bell(x,.36))*(1.-st.x*st.x);
 `,
    functions: `${cut}
 varying float discharge;
 float riftNoise(float u,float key){
   float rough=.33*brokenLine(u,5.,key)+.128*brokenLine(u,13.,key+4.)
              +.059*brokenLine(u,28.,key+9.)+.019*brokenLine(u,58.,key+6.);
   return rough*smoothstep(0.,.13,u);
 }
 `,
    segments: 64,
    vertex: `
 float key=floor(id/3.);
 float branch=mod(id,3.);
 float s=mod(key,2.)*2.-1.;
 float clock=p*5.1+key*.311;
 float epoch=floor(clock);
 float tick=fract(clock);
 float start=.08+.84*(floor(key*.5)+hash(vec2(key,17.)))/6.;
 float strength=hash(vec2(key,epoch+63.));
 float surge=bell(p-.937,.099)+.62*bell(p-.527,.08)+.6*bell(p-1.553,.106);
 float root=branch==0.?0.:(branch==1.?.3125:.609375);
 float u=uv.x;
 float along=mix(u,root,step(.5,branch));
 float lane=key*19.+epoch;
 vec2 dir=normalize(vec2(hash(vec2(key,5.))-.34+.35*(strength-.5),s*(.59+.24*hash(vec2(key,18.)))));
 float reach=fork*(.55+.62*hash(vec2(key,35.)))*(.73+.28*strength+.27*surge);
 float jitter=riftNoise(along,lane);
 vec2 offset=dir*along+vec2(-dir.y,dir.x)*jitter;
 vec2 lateral=vec2(-dir.y,dir.x);
 if(branch>0.){
   vec2 b=spin(branch==1.?.83:-.99)*dir;
   lateral=vec2(-b.y,b.x);
   offset+=(b*u+lateral*riftNoise(u,lane+73.))*(branch==1.?.47:.31);
 }
 float channel=pow(sin(3.14159*start),.67)*pulse(.248+.151*start,.376+.17*start,1.52,2.129);
 float extension=max(.83*surge,1.-pow(1.-sat(tick*5.7),3.));
 vec2 v=lip(start,s)+offset*reach*channel;
 float width=(branch==0.?.11:.056)*(1.-.74*u)*(.74+.49*strength+.31*surge);
 v+=lateral*width*(uv.y-.5);
 pos=pose(v,.022+(.11*hash(vec2(lane,key))-.04)*(along+step(.5,branch)*u*.23)*channel);
 discharge=channel*(.28+.89*strength)*(.39+.82*bell(tick-.18,.33)+.46*bell(tick-.724,.09)+.5*surge);
 discharge*=smoothstep(-1.24,-1.02,pos.y)*(1.-smoothstep(extension,extension+.13,along+step(.5,branch)*u*.35));
 `,
  });

  fx.layer({
    during: [0.245, 2.18],
    blend: "solid",
    count: 56,
    fragment: `
 vec3 n=normalize(cross(dFdx(point3),dFdy(point3)));
 float spec=sq(abs(dot(n,normalize(vec3(-.38,.83,.41)))));
 col=vec3(.009,.003,.031)+tint*(.019+.58*spec)+vec3(.31,.69,1.41)*pow(spec,6.);
 col+=tint*(strike()+.74*bell(p-.92,.105));
 `,
    functions: cut,
    geometry: new THREE.OctahedronGeometry(1),
    vertex: `
 float s=mod(id,2.)*2.-1.;
 float x=.092+.786*seed.x;
 float age=sat((p-.269-x*.165)*(.446+.284*seed.y));
 float push=1.-pow(1.-age,4.);
 float pull=smoothstep(1.39,2.12,p);
 float lift=push*(1.-pull);
 vec2 v=lip(mix(x,.44,pull*.68),s)+vec2(.47*lift,s*(.13+.74*seed.y)*lift);
 v.y+=.064*sin(id+p*3.)*lift;
 float size=(.017+.068*pow(seed.z,3.))*sin(pow(age,.72)*3.14159)*(1.-pull);
 pos*=vec3(1.58,.48,.36)*size;
 pos.yz=spin(id+age*6.)*pos.yz;
 pos.xz=spin(age*(6.+seed.x*3.)+id)*pos.xz;
 pos.xy=spin(-.67+1.45*seed.y+age*2.)*pos.xy;
 pos=pose(v+pos.xy,pos.z+(.12+.61*seed.z)*lift);
 `,
  });

  fx.flare({
    during: [0.245, 2.18],
    count: 216,
    fragment: `
 col=mix(tint*2.34,vec3(.48,.86,1.87),seed.y)+.61;
 opacity=(glint(spin(.3+id*.42)*q)+.22*bell(r,.39))*pulse(.28,.42,1.88,2.18)*(.61+.39*cos(p*8.+id));
 `,
    functions: cut,
    vertex: `
 float side=mod(id,2.)*2.-1.;
 float x=.04+.9*seed.x;
 float age=sat((p-.26-.16*x-.16*seed.z)*(.372+.32*seed.y));
 float burst=1.-pow(1.-age,3.);
 float pull=smoothstep(1.35+seed.z*.36,2.136,p);
 float k=burst*(1.-pull);
 vec2 offset=vec2((seed.y-.32)*1.4,side*(.1+.98*seed.z))*k;
 vec2 v=lip(mix(x,.44,pull*.78),side)+offset;
 v.y+=.14*k*sin(4.*p+id);
 pos=pose(v,.04+.82*seed.y*k);
 radius=vec2(.018+.097*pow(seed.y,10.))*step(seed.z,stars)*sin(sqrt(age)*3.14159);
 `,
  });

  fx.strip({
    count: 2,
    fragment: `
 float f=abs(st.y-.5);
 float intensity=id==0.?pulse(.211,.288,.394,.541):pulse(1.996,2.114,2.217,2.43)*.73;
 col=tint*2.91+vec3(1.7,1.6,2.)*bell(f,.142);
 opacity=intensity*(bell(f,.106)+.62*bell(f,.27))*(1.-smoothstep(.29,.5,f));
 `,
    functions: cut,
    rows: 2,
    segments: 120,
    vertex: `
 float x=uv.x;
 float head=id==0.?tip():1.-smoothstep(1.974,2.222,p);
 float k=id==0.?head:1.-head;
 x=id==0.?x*k:1.-x*k;
 float w=sin(uv.x*3.14159)*(.12+.49*sq(uv.x));
 vec2 v=axis(x);
 v.y+=w*(uv.y-.5)+.083*sin(3.14159*x)*(1.-k);
 pos=pose(v,.132);
 `,
  });
  fx.flare({
    count: 2,
    fragment: `
 float light=id<.5?pulse(.03,.188,.426,.622):pulse(2.008,2.119,2.219,2.46);
 col=tint*2.62+vec3(1.9,1.4,2.)*bell(r,.144);
 opacity=light*flashScale*(.41*bell(r,.34)+glint(spin(-radians(angleDeg))*q));
 `,
    functions: cut,
    vertex: `
 float x=id<.5?tip():1.-smoothstep(1.974,2.222,p);
 pos=pose(axis(x),.157);
 radius=vec2(id<.5?.55+.29*strike():.45);
 `,
  });

  fx.strip({
    during: [0.35, 1.31],
    count: 8,
    fragment: `
 float dust=fbm(vec2(st.x*8.-p*3.,id+st.y));
 float f=st.y-.58;
 col=edgeHue(mod(id,2.)*2.-1.)+vec3(.34,.48,1.12)*bell(f,.12);
 opacity=envelope*(.18*bell(f,.27)+.67*bell(f,.047))*smoothstep(.24,.62,dust);
 `,
    functions: `${cut}varying float envelope;`,
    segments: 96,
    vertex: `
 float s=mod(id,2.)*2.-1.;
 float delay=.351+.043*floor(mod(id,4.)*.5)+.495*step(4.,id);
 float age=sat((p-delay)*2.39);
 float u=uv.x;
 float x=.035+.85*u+.11*age;
 float bow=pow(max(0.,sin(3.14159*u)),.79);
 float expansion=(1.-sq(1.-age))*(.41+.29*seed.x);
 vec2 v=axis(x);
 v.y+=s*bow*(expansion+opening*.78+.058*sin(x*7.+age*3.+id));
 v.y+=s*bow*(uv.y-.5)*(.08+.12*age);
 pos=pose(v,.055+.23*age*bow);
 envelope=sin(3.14159*sqrt(age))*bow;
 `,
  });

  fx.strip({
    during: [0, 0.26],
    count: 35,
    fragment: `
 col=tint*2.1+vec3(.41,.44,.81);
 opacity=envelope*(1.-st.x)*smoothstep(-1.24,-1.07,point3.y);
 `,
    functions: `${cut}varying float envelope;`,
    segments: 5,
    vertex: `
 float age=sat((p-seed.x*.107)*6.7);
 float d=(1.-age)*(.24+.63*seed.z);
 vec2 v=axis(0.)+polar(id*2.4+age*.48)*(d+.11*uv.x);
 v+=polar(id*2.4+age*.48+1.57)*(.009+.014*seed.y)*(uv.y-.5)*(1.-uv.x);
 pos=pose(v,.078);
 envelope=sin(3.14159*age);
 `,
  });

  fx.strip({
    count: 104,
    fragment: `
 float t0=id>=68.?2.062:.305;
 float age=sat((p-t0-.133*seed.x)*(1.66+.87*seed.y));
 col=edgeHue(mod(id,2.)*2.-1.)+.77;
 opacity=(1.-st.x)*sin(3.14159*sqrt(age))*bell(st.y-.5,.39);
 `,
    functions: cut,
    segments: 8,
    vertex: `
 float closing=step(68.,id);
 float start=closing>.5?2.062:.305;
 float age=sat((p-start-.133*seed.x)*(1.66+.87*seed.y));
 float s=mod(id,2.)*2.-1.;
 float x=closing>.5?1.-seed.x:seed.x;
 vec2 dir=normalize(vec2(1.-2.*closing,(seed.y-.47)*2.63));
 float travel=(1.-sq(1.-age))*(.38+.93*seed.z);
 vec2 trail=dir*(travel-.242*uv.x*sin(3.14159*age));
 vec2 v=lip(x,s)+trail;
 v+=vec2(-dir.y,dir.x)*(.007+.022*sq(seed.z))*(uv.y-.5)*(1.-uv.x);
 pos=pose(v,.126+age*seed.y*.55);
 `,
  });

  return fx.effect;
};
