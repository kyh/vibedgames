/**
 * Adapted from "astral-seal" in GameDev-AI (https://github.com/csdjk/GameDev-AI).
 * Copyright (c) 2026 csdjk. MIT licence; keep this notice with the file.
 */
import type * as THREE from "three";
import { createLayers } from "../layers.ts";

const sky = /* glsl */ `
 const float hit=2.13;
 const vec3 azure=vec3(.057,.23,1.79);
 const vec3 pearl=vec3(1.65,1.43,1.13);
 vec3 gold(){return tint*1.41+vec3(.095,.021,.003);}
 float crown(){
    return .29*pulse(.54,1.16,1.41,1.918)+pulse(hit+.12,hit+.42,hit+.47,3.46);
 }
 float rise(){return smoothstep(.23,1.04,p);}
 float charge(){return smoothstep(1.34,1.96,p);}
 float plunge(){return sq(sat((p-1.977)/(hit-1.977)));}
 float age(){return max(0.,p-hit);}
 float flash(){return step(hit,p)*exp(-age()*7.7);}
 float crest(){return 2.48*(1.-sq(1.-sat(age()*1.52)));}
 float axisY(){return .17+(1.07+separation+.24*charge()+.052*sin(4.9*p))*rise()*(1.-plunge());}
 float turn(){return spinRate*(p+.98*smoothstep(1.48,2.,p)+.54*smoothstep(hit,2.7,p));}
 float openRing(float layer){
    return pulse(.052+.125*layer,.744+.106*layer,3.12-.093*layer,3.965-.05*layer);
 }
 float ringY(float layer){
    float h=openRing(layer);
    float recoil=max(0.,sin(18.*age()))*exp(-4.2*age());
    return .018+layer*h*(separation*(1.-.87*plunge()+.6*smoothstep(hit,2.65,p))+.104*recoil);
 }
 float scaleRing(float layer){
    return (1.81-layer*.295)*(.55+.45*openRing(layer))*(1.-.063*charge()+.081*smoothstep(hit,2.31,p)+.056*flash());
 }
 float angleRing(float layer){
    return (mod(layer,2.)*2.-1.)*turn()*(.29+.29*layer);
 }
 float fold(float a,float stepAngle){return mod(a+.5*stepAngle,stepAngle)-.5*stepAngle;}
 float lineDist(vec2 a,vec2 b,vec2 v){
    vec2 d=b-a;return length(v-a-sat(dot(v-a,d)/dot(d,d))*d);
 }
`;

const engraving = `${
  sky
  /* glsl */
}
 #ifndef IS_VERTEX
 // A small alphabet built from open arcs, forks and crossed stems.
 float glyph(vec2 v,float index,float aa){
   float n=mod(mod(index,36.),8.);
   if(n>3.5)v.y=-v.y;
   float d=abs(length(v-vec2(0.,.12))-.159);
   if(mod(n,4.)<.5){
     d=min(d,lineDist(vec2(-.2,-.11),vec2(.2,-.11),v));
   }else if(mod(n,4.)<1.5){
     d=abs(abs(v.x)+.75*abs(v.y)-.207);
   }else if(mod(n,4.)<2.5){
     d=min(lineDist(vec2(.21,.28),vec2(0.,.033),vec2(abs(v.x),v.y)),
       lineDist(vec2(.16,-.27),vec2(0.,-.085),vec2(abs(v.x),v.y)));
   }else{
     d=max(abs(length(v-vec2(0.,.16))-.21),v.y-.135);
     d=min(d,lineDist(vec2(-.142,-.17),vec2(.142,-.17),v));
   }
   d=min(d,lineDist(vec2(0.,-.337),vec2(0.,.313),v));
   return bell(d,.021+aa)*min(1.,.061/aa);
 }
 #endif
`;

export interface SummoningSealOptions {
  /** The main light colour. */
  color?: THREE.ColorRepresentation;
  /** Radius of the column of light. Default 0.18. */
  column?: number;
  /** 0 to 1: how strong the flashes are. Pass 0 for players who ask for reduced motion or flashes. */
  flash?: number;
  /** Points on the star, 5 to 10. Default 7. */
  points?: number;
  /** Gap between the stacked rings. Default 0.24. */
  separation?: number;
  /** How fast the rings turn. Default 0.45. */
  spinRate?: number;
}

/** Stacked rings of light that draw themselves on the ground, charge, and slam down. */
export const createSummoningSeal = (options: SummoningSealOptions = {}) => {
  const fx = createLayers({
    color: options.color ?? "#ffa835",
    duration: 4,
    fields: {
      column: options.column ?? 0.18,
      points: options.points ?? 7,
      separation: options.separation ?? 0.24,
      spinRate: options.spinRate ?? 0.45,
    },
    flash: options.flash,
  });

  fx.disk({
    blend: "glass",
    fragment: `
    float a=angle-.19*turn()-2.*r;
    float cloud=fbm(polar(a)*(3.+r*2.)+.28*p);
    float n=grain2(q*5.+p*.38);
    vec3 ink=mix(vec3(.005,.004,.037),vec3(.018,.038,.158),cloud*n);
    col=ink+azure*(.024*bell(r-.8,.18)+.068*bell(r,.43));
    opacity=(1.-smoothstep(.82,.988,r))*.81*openRing(0.);
   `,
    functions: sky,
    vertex: `pos*=scaleRing(0.);pos.y=.009;`,
  });

  fx.disk({
    fragment: `
     float d=2.34*r-.966*scaleRing(0.);
     float sweep=bell(fold(angle+turn(),tau/3.),.31);
     col=mix(azure,gold(),.6+.4*sweep);
     opacity=openRing(0.)*(1.-smoothstep(.85,.998,r))*bell(d,.238)*(.086+.15*sweep+.34*flash());
   `,
    functions: sky,
    vertex: `pos*=2.34;pos.y=.012;`,
  });

  fx.disk({
    count: 3,
    fragment: `
    // Round the interpolated instance index before taking its parity.
    float a=angle+angleRing(floor(id+.5));
    float aa=clamp(fwidth(r)*.64,.001,.018);
    float w=tau/points;
    float s=fold(a,w);
    vec2 v=vec2(cos(s),abs(sin(s)))*r;
    float line=0.,trim=0.,halo=0.;
    float boundary=0.;
    vec3 hue=gold();
    if(id<.5){
      // Gilt calendar, paired perimeter rails and graduated teeth.
      float b=fold(a,tau/12.);
      float slot=a/tau*36.+.5;
      vec2 letter=vec2(fract(slot)-.5,(r-.844)*7.2);
      line=glyph(letter,floor(slot),aa*5.8);
      float ticks=abs(fold(a,tau/144.))*r;
      float major=step(abs(b),.012);
      trim=bell(ticks,.0027+aa)*smoothstep(.927-.027*major,.937-.027*major,r)*(1.-smoothstep(.956,.968,r));
      float rails=min(abs(r-.963),abs(r-.747));
      boundary=rails;
      line+=bell(rails,.003+aa)+.57*bell(abs(r-.977),.0016+aa)+.52*bell(r-.904,.0018+aa);
      halo=.24*bell(rails,.018)+.081*bell(r-.843,.067);
      trim+=bell(abs(r-.974)+abs(b)*.78-.029,.0028+aa);
    }else if(id<1.5){
      // Reflect a half-spoke to form an exact N-point rosette.
      vec2 apex=vec2(.941,0.);
      float star=lineDist(apex,.48*polar(w*.5),v);
      float web=lineDist(apex,.941*polar(w*2.),v);
      float rift=abs(length(v-vec2(.744,0.))-.061);
      line=bell(star,.005+aa)+.52*bell(web,.0025+aa);
      line+=.54*bell(r-.704,.002+aa)+bell(rift,.003+aa);
      trim=bell(abs(r-.929)+v.y*1.3-.059,.005+aa);
      trim+=bell(v.y,.003+aa)*smoothstep(.47,.58,r)*(1.-smoothstep(.92,.989,r));
      boundary=star;
      hue=mix(azure,pearl,.038);
      halo=.29*bell(star,.029)+.11*bell(r-.703,.017);
    }else{
      float arc=abs(length(v-.354*polar(w*.5))-.251);
      float dial=abs(r-.47);
      line=.8*bell(dial-.024,.0022+aa)+.56*bell(r-.291,.002+aa);
      line+=bell(arc,.003+aa)*smoothstep(.21,.32,r);
      trim=.67*bell(abs(r-.632)+v.y*1.22-.135,.003+aa);
      trim+=bell(v.y,.004+aa)*bell(r-.68,.065);
      boundary=arc;
      halo=.23*bell(arc,.024)+.16*bell(dial,.047);
    }
    float ignition=smoothstep(.0,.17,openRing(id)-.76*abs(fold(a+.37*id,tau))/3.142);
    float sweep=bell(fold(a-2.96*p+id,tau/3.),.29);
    float wave=bell(crest()-r*scaleRing(id),.205)*step(hit,p);
    col=mix(hue,pearl,sat(.39*sweep+.81*wave+.54*trim));
    col+=.19*line;
    float hot=bell(boundary,.011+aa)*wave;
    opacity=ignition*(line*.635+trim*.71+halo*.64+hot)*(.83+.35*sweep+.083*charge()+.94*wave-.31*bell(p-1.987,.11));
   `,
    functions: engraving,
    vertex: `pos*=scaleRing(id);pos.y=ringY(id);`,
  });

  fx.flare({
    count: 10,
    fragment: `col=gold()+.66;opacity=glint(q)+.21*bell(r,.41);`,
    functions: sky,
    vertex: `
    float a=tau*id/points-angleRing(1.);
    pos.xz=polar(a)*scaleRing(1.)*.94;
    pos.y=ringY(1.)+.008;
    float k=bell(crest()-length(pos.xz),.21);
    radius=vec2(.113,.153)*step(id+.5,points)*openRing(1.)*(.83+.3*sin(p*4.+id)+1.14*k);
   `,
  });

  fx.strip({
    count: 10,
    fragment: `
    float x=abs(st.x-.5),y=st.y;
    float k=grain2(vec2(st.x*31.+id,y*1.6-4.*p));
    float veil=pow(1.-y,2.)*smoothstep(.11,.81,k);
    float arch=abs(y-.63+1.27*x);
    float d=abs(.58*abs(y-.51)+x-.117);
    float mark=bell(d,.009)+.86*bell(x,.009)*bell(y-.54,.29);
    float pane=(.38*bell(arch,.013)+mark)*smoothstep(.3,.85,crown());
    col=mix(azure*.77,gold()+.3,sat(mark+.48*k));
    opacity=crown()*(veil*.63+pane*.85)*(1.-smoothstep(.32,.5,x));
   `,
    functions: sky,
    rows: 2,
    segments: 8,
    vertex: `
    float w=tau/points;
    float a=id*w-angleRing(1.)+(uv.x-.5)*w*.92;
    float height=crown()*(.94+.24*seed.y);
    pos.xz=polar(a)*(scaleRing(0.)*(.95+.11*uv.y*uv.y));
    pos.y=.022+height*uv.y;
    pos*=step(id+.5,points);
   `,
  });
  fx.flare({
    count: 10,
    fragment: `col=gold()+.37;opacity=glint(q)+.18*bell(r,.37);`,
    functions: sky,
    vertex: `
    pos.xz=polar(id*tau/points-angleRing(1.))*scaleRing(0.)*.957;
    pos.y=.022+crown()*(.94+.24*seed.y)*.52;
    radius=step(id+.5,points)*crown()*vec2(.169,.33);
   `,
  });

  const orrery = `${
    sky
    /* glsl */
  }
 float alive(){return pulse(.36,.88,1.964,2.135);}
 float folded(){return smoothstep(1.55,1.994,p);}
 float armRadius(){return (.579+column*.655)*(.51+.49*rise())*(1.-.836*folded());}
 vec3 orbit(float a,float side,float lane){
    float rad=armRadius()*(1.+lane);
    vec3 at=vec3(polar(a)*rad,0.);
    at.yz=spin(.49+side*1.83)*at.yz;
    at.xy=spin(.61-.99*side)*at.xy;
    at.xz=spin(.065+turn()*.86+.45*side)*at.xz;
    at.y+=axisY();
    return at;
 }
 float comet(float i){return i*2.39996+(2.*mod(i,2.)-1.)*(p*2.8+turn()*1.64+2.8*folded());}
 `;

  fx.strip({
    count: 2,
    fragment: `
    float a=st.x*tau;
    float u=st.y;
    float cut=abs(fold(a+.36*turn(),tau/16.));
    float jewel=bell(abs(u-.5)+cut*6.-.36,.081);
    float teeth=bell(fold(a+.36*turn(),tau/96.),.007);
    float rails=bell(abs(u-.5)-.399,.049);
    float segment=smoothstep(.04,.114,abs(fold(a-.6*turn(),tau/4.)));
    col=mix(gold(),azure+.37,id)+.42*jewel;
    opacity=alive()*(segment*(.71*rails+.44*teeth*bell(u-.35,.26)+.064)+.76*jewel);
   `,
    functions: orrery,
    rows: 4,
    segments: 192,
    vertex: `pos=orbit(uv.x*tau,id,(uv.y-.5)*.182);`,
  });
  fx.strip({
    count: 8,
    fragment: `
     col=mix(gold(),azure+.51,mod(floor(id+.5),2.));
     opacity=alive()*sq(st.x)*(.31+.76*bell(st.y-.5,.16));
   `,
    functions: orrery,
    rows: 2,
    segments: 52,
    vertex: `
     float side=mod(id,2.);
     float a=comet(id)+(1.-uv.x)*(2.03+seed.x)*(1.-side*2.);
     pos=orbit(a,side,(uv.y-.5)*.143*uv.x);
   `,
  });
  fx.flare({
    count: 8,
    fragment: `col=mix(gold(),azure,mod(floor(id+.5),2.))+.88;opacity=glint(q)+.29*bell(r,.3);`,
    functions: orrery,
    vertex: `
    pos=orbit(comet(id),mod(id,2.),0.);
    radius=vec2(.108+.19*sq(seed.y))*alive();
   `,
  });

  const paths = `${
    orrery
    /* glsl */
  }
 vec3 constellation(float group,float u){
    float a=group*tau*.25+.76*turn()+1.21*u;
    float r=(.89+column*.29+.078*sin(4.*a+turn()))*(1.-.86*folded());
    vec3 offset=vec3(polar(a)*r,.0);
    offset.yz=spin(-.09)*offset.yz;
    offset.xz=spin(.57*sin(p*2.51))*offset.xz;
    return offset+vec3(0.,axisY(),0.);
 }
 `;

  fx.strip({
    count: 4,
    fragment: `col=mix(gold(),azure+.38,step(1.5,id));opacity=.56*alive()*sin(3.14159*st.x);`,
    functions: paths,
    segments: 6,
    vertex: `
    pos=constellation(id,uv.x);
    pos.xy+=polar(id*tau*.25+.76*turn()+1.21*uv.x)*.013*(uv.y-.5);
   `,
  });
  fx.flare({
    count: 28,
    fragment: `col=mix(gold(),azure+.38,step(13.5,id))+.53;opacity=glint(q)+.2*bell(r,.34);`,
    functions: paths,
    vertex: `
    pos=constellation(floor(id/7.),mod(id,7.)/6.);
    radius=vec2(.036+.11*sq(seed.z))*alive();
   `,
  });

  fx.strip({
    blend: "solid",
    count: 32,
    fragment: `
     float panel=floor(id+.5);
     float shine=pow(.5+.5*cos(.3927*panel-3.*p),3.);
     float ridge=bell(min(st.x,1.-st.x),.049);
     vec3 facet=mix(vec3(.012,.018,.17),gold()*.77,mod(panel,2.));
     col=mix(facet,pearl,.24*shine+.35*ridge+.82*bell(st.y,.18));
   `,
    functions: orrery,
    segments: 1,
    vertex: `
    float a=mod(id,16.)*tau/16.;
    float b=a+tau/16.;
    float side=mod(id,2.);
    float len=mix(mix(.454,.29,mod(floor(id*.5),2.)),.129,side);
    float next=mix(mix(.454,.29,mod(floor((id+1.)*.5),2.)),.129,1.-side);
    vec2 edge=mix(len*polar(a),next*polar(b),uv.x);
    vec3 at=vec3(edge*uv.y,(1.-uv.y)*.145*(id<16.?1.:-1.));
    at.xy=spin((.26*sin(p*2.2)+.31*turn())*(1.-folded()))*at.xy;
    at.y*=1.135+.61*folded();
    at.x*=1.-.73*folded();
    at.xz=spin(.69*sin(turn()*2.45-.85))*at.xz;
    at.yz=spin(-.41)*at.yz;
    pos=at*pulse(.36,.88,2.088,hit)+vec3(0.,axisY(),0.);
   `,
  });
  fx.flare({
    fragment: `
     float chargeLight=bell(p-1.97,.077);
     col=mix(azure,pearl,bell(r,.248));
     opacity=alive()*( .066*bell(r,.57)+.54*bell(r,.054)+.48*glint(q*1.24)+.67*chargeLight*glint(spin(.785)*q));
   `,
    functions: orrery,
    vertex: `
     pos.y=axisY();pos+=vec3(0.,0.,.172)*facing;
     radius=vec2(.89+column)*(.71+.17*rise()+.636*bell(p-1.961,.061));
   `,
  });

  fx.strip({
    count: 52,
    fragment: `
    float u=fract(seed.x+p*(.41+.52*seed.z)+.38*charge());
    col=mix(gold(),azure+.24,step(.49,seed.x));
    opacity=alive()*st.x*sq(sin(u*3.14159))*(.58+.55*charge());
   `,
    functions: orrery,
    segments: 25,
    vertex: `
    float u=fract(seed.x+p*(.41+.52*seed.z)+.38*charge());
    float x=sat(u-.21*(1.-uv.x));
    float a=id*2.4+2.61*x+turn();
    float d=(.31+seed.y*1.1)*sq(1.-x)+column*.49;
    pos.xz=polar(a)*d;
    pos.y=.03+x*axisY();
    pos.xz+=polar(a+1.57)*(uv.y-.5)*.063*uv.x;
   `,
  });

  fx.strip({
    count: 2,
    fragment: `
    float u=st.y;
    float v=grain2(polar(st.x*tau)*12.+vec2(p*1.7,u*2.-p*3.));
    float body=(.008+.187*sq(v))*pulse(.39,1.,2.37,3.45)*rise()*smoothstep(.0,.07,u);
    float streak=pulse(1.986,2.123,2.152,2.469);
    float front=smoothstep(1.-plunge()-.061,1.-plunge()+.033,u);
    float cap=1.-smoothstep(.27+.22*v,.63+.37*v,u);
    col=mix(gold(),azure,id*.88)+streak*.13;
    opacity=cap*(body*(1.-u)+front*streak*(.126+.97*sq(v))*(.6-.36*id));
   `,
    functions: sky,
    rows: 10,
    segments: 64,
    vertex: `
    float a=uv.x*tau;
    float u=uv.y;
    float power=pulse(1.955,2.104,2.23,2.65);
    float rad=column*(.28+id*.81+.76*sq(1.-u)+.34*power)*(1.-.24*u);
    rad*=1.+.17*sin(5.*a+u*5.-p*7.)+.095*sin(7.*a-u*3.+p*4.);
    pos.xz=polar(a)*rad;
    pos.y=.025+u*(1.28+separation+.42*charge()+.83*flash());
   `,
  });

  fx.disk({
    fragment: `
     float d=r*3.4-crest()*1.33;
     float n=fbm(polar(angle)*5.+r*2.-age()*2.);
     float wave=d+.192*(n-.5);
     float ripples=bell(wave,.029)+.5*bell(wave+.094,.016)+.29*bell(wave+.18,.13);
     float rays=grain2(polar(angle)*43.+r);
     col=mix(gold(),azure+.39,r)+.47*rays;
     opacity=step(hit,p)*(1.-smoothstep(.7,.996,r))*(1.-smoothstep(.17,.79,age()))*(ripples*(.6+1.3*n)+bell(r,.55)*flash()*(.4+rays));
   `,
    functions: sky,
    vertex: `pos*=3.4;pos.y=.053;`,
  });

  const sparks = `${
    sky
    /* glsl */
  }
   float life(){return (age()-.076*seed.z)/(.43+.55*seed.x);}
   vec3 path(float u){
      float a=id*2.39996+.31*u;
      float d=.086+(.63+1.42*seed.y)*(1.-sq(1.-min(1.,u*.81)));
      float bounce=sat((u-1.)/.31);
      float arc=u<1.?u*(1.-u):.072*bounce*(1.-bounce);
      return vec3(cos(a)*d,.035+(.17+1.58*sq(seed.z))*4.*arc,sin(a)*d);
   }
   vec3 ember(){return mix(gold(),azure+.36,step(.67,seed.y));}
 `;

  fx.strip({
    count: 144,
    fragment: `
     col=ember();
     opacity=smoothstep(.0,.09,life())*(1.-smoothstep(.32,1.05,life()))*sq(st.x)*.91;
   `,
    functions: sparks,
    segments: 10,
    vertex: `
     float u=clamp(life(),.0,1.31);
     float x=max(0.,u-(.076+.116*seed.y)*(1.-uv.x));
     pos=path(x);
     vec3 along=path(x+.006)-pos;
     vec3 across=cross(along,normalize(eye-pos));
     pos+=across/max(.00001,length(across))*(.009+.029*seed.x)*uv.x*(uv.y-.5);
   `,
  });
  fx.flare({
    count: 144,
    fragment: `
     col=ember()+.48;
     opacity=smoothstep(.0,.064,life())*(1.-smoothstep(.93,1.31,life()))*(glint(q)+.41*bell(r,.3));
   `,
    functions: sparks,
    vertex: `
     float u=clamp(life(),.0,1.31);
     pos=path(u);
     radius=vec2(.034+.068*sq(seed.z))*(.84+.64*bell(u-1.,.045));
   `,
  });
  fx.flare({
    fragment: `
     // Fade the lower lobe before the billboard meets the stage.
     col=pearl+gold();
     opacity=flash()*flashScale*smoothstep(.01,.184,point3.y)*(glint(q)+.55*bell(r,.34));
    `,
    functions: sky,
    vertex: `pos.y=.184;radius=vec2(3.6,1.5)*(.72+.42*flash());`,
  });
  fx.flare({
    count: 148,
    fragment: `
    col=mix(gold(),azure+.49,step(.71,seed.x))+.36;
    opacity=pulse(.13,.55,3.15,3.98)*(glint(q)+.31*bell(r,.26));
   `,
    functions: sky,
    vertex: `
    float u=fract(seed.x+p*(.22+.24*seed.y));
    float a=id*2.4+turn()*1.61;
    pos.xz=polar(a)*(.31+1.42*seed.z);
    pos.y=.032+u*(.35+1.36*seed.y);
    radius=vec2(.026+.116*pow(seed.z,5.))*sin(u*3.14159);
   `,
  });

  fx.strip({
    count: 56,
    fragment: `
    col=mix(gold(),azure,step(.59,seed.y))+.31;
    opacity=smoothstep(.0,.067,st.y)*(1.-smoothstep(.34,.97,st.y))*st.x;
   `,
    functions: sky,
    segments: 5,
    vertex: `
    float u=sat((age()-.034*seed.y)/(.19+.23*seed.z));
    float d=(.74+seed.x*1.68)*(1.-sq(1.-u))*(.09+.91*uv.x);
    float a=id*2.4+.085*u;
    pos.xz=polar(a)*d;
    pos.y=.076+(.052+.64*sq(seed.z))*d+(.017+.061*seed.x)*(uv.y-.5)*sin(uv.x*3.14159)*(1.-u);
    st.y=u;
   `,
  });

  return fx.effect;
};
