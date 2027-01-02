const types = ["flare", "gale", "lance", "shard", "salvo", "spark"];
export const boltStyles = types.map((name, index) => `const int ${name}=${index};`).join("\n");

const common = `
uniform float age;
uniform int style;
varying vec4 ink;
varying vec2 fromCenter;
${boltStyles}
`;

const vertexShader = `${common}
uniform float extent;
float flamePhase;

vec2 axis(float angle){
  return vec2(cos(angle),sin(angle));
}

vec4 spine(float u,float side){
  vec4 head=modelViewMatrix[3];
  vec3 travel=modelViewMatrix[2].xyz;
  vec2 along=travel.xy*head.z-head.xy*travel.z;
  float span=style==salvo?.72:style==spark?.78:1.;
  vec4 eye=head-modelViewMatrix[2]*(extent*u*span);
  vec2 across=vec2(-along.y,along.x)*inversesqrt(dot(along,along)+.01);
  float width=style==flare?.46:style==lance?.29:.35;
  float sweep=sin(3.14159*u);
  float curl=(style==salvo||style==flare)?.084*sin(13.*u-age*19.+flamePhase):0.;
  if(style==salvo) eye.xyz+=modelViewMatrix[1].xyz*(.22*u+.16*sweep);
  eye.xy+=across*(side*width*(1.-u)+curl*sweep);
  ink.w*=smoothstep(.025,.26,length(along)/max(.01,length(head.xyz)));
  return eye;
}

vec3 wake(float u,float side,float id,float seed){
  float taper=1.-u;
  float phase=id*2.39996;
  float twist=phase+age*5.-u*(3.+3.*seed);
  float wave=sin(u*15.-age*20.+phase);
  float r=.21+.30*sin(u*3.14)+.063*wave;
  float width=.056+.12*seed;
  float span=.54+.42*seed;
  if(style==lance){
    twist=id*1.5708-age*5.5+u*8.;
    r=.11+.44*sin(u*4.2);
    width=.044+.065*seed;
  }else if(style==shard){
    twist=phase+age*3.7;
    r=.15+.38*max(0.,1.-abs(u-.21)*4.5);
    width=.055+.071*seed;
  }else if(style==salvo){
    wave=sin(u*13.-age*17.+phase+flamePhase);
    twist=phase+.47*wave+flamePhase;
    r=.157+.087*wave;
    width=.14+.047*wave;
    span*=.73;
  }else if(style==spark){
    twist=id*1.5708+age*4.-u*1.3;
    r=.12+.38*sin(u*3.14);
    width=.066;
    span*=.71;
  }
  vec2 p=axis(twist)*r+axis(twist+.84)*side*width;
  if(style==salvo) p.y+=(.47+.73*seed)*u;
  return vec3(p*taper,-extent*u*span);
}

vec3 crest(float u,float side,float id){
  float turn=(u-.5)*(2.65-.23*id)+.19*sin(id*4.);
  float w=sin(u*3.14159)*side;
  float ripple=sin(9.*u+id*3.-age*10.);
  float r=2.08+w*.094-id*.16+.06*ripple;
  float tilt=.56*sin(age*6.)+.085*id;
  vec2 p=axis(tilt)*(r*sin(turn))+axis(tilt+1.57)*(w*.058+.083*id-.19+.15*ripple);
  return vec3(p,r*cos(turn)-1.93-.06*id);
}

vec3 orbit(float u,float side,float id){
  float phi=id*1.256637;
  float wave=sin(3.14159*u);
  float spin=mod(id,2.)*2.-1.;
  if(style==shard || style==lance){
    float size=1.-abs(2.*u-1.);
    float angle=phi+age*(style==shard?3.7:-5.5);
    float r=style==shard?.36:.29;
    float w=size*(style==shard?.089:.059);
    vec2 p=axis(angle)*(r+.08*sin(8.*age+phi)+.26*(u-.5))+w*side*axis(angle+1.1);
    return vec3(p,(.5-u)*(.47+.31*sin(phi))-.14-.23*sin(age*5.+phi));
  }
  if(style==salvo){
    float theta=phi+flamePhase+age*4.3+u;
    float curl=sin(11.*u-age*17.+theta);
    float r=.12+.14*wave+.048*curl;
    float rise=u*u*(.22+.19*sin(theta+age*8.));
    vec2 p=axis(theta)*r+.091*wave*side*axis(theta+1.22);
    p.y+=rise;
    return vec3(p,.18-u*(.86+.29*cos(theta)));
  }
  if(style==spark){
    vec2 ray=axis(phi+age*4.);
    float reach=.39+.063*sin(20.*age+phi);
    vec2 p=ray*(.14+reach*u)+vec2(-ray.y,ray.x)*(.076*side*(1.-u));
    return vec3(p,.061-.31*u*u);
  }
  float theta=phi+spin*(age*5.1-u*2.88);
  float r=.422+.038*sin(phi+age*7.);
  vec3 p=vec3(axis(theta)*(r+side*wave*.049),(.031*side+.088)*wave);
  float tilt=phi*3.+age*1.6;
  p.yz=mat2(axis(tilt),axis(tilt+1.5708))*p.yz;
  return p;
}

vec4 fleck(float u,float side,float id,float seed){
  float phase=.25*id+.141*float(style)+flamePhase*.159155;
  float f=fract(age*(3.9+mod(id,3.)*.79)+phase);
  float spread=style==gale?1.68:style==salvo?.46:.75;
  vec2 dir=axis(id*2.39996+flamePhase);
  float size=sin(f*3.14159)*smoothstep(0.,.65,extent);
  float run=(.74+.24*seed)*extent;
  vec2 p=dir*(.15+f*spread);
  vec2 drift=dir*spread;
  if(style==salvo){
    p.y+=f*f*.39;
    drift.y+=.78*f;
  }
  vec4 eye=modelViewMatrix*vec4(p,-f*run,1.);
  vec3 velocity=mat3(modelViewMatrix)*vec3(drift,-run);
  vec2 projected=velocity.xy*eye.z-eye.xy*velocity.z;
  vec2 ray=projected*inversesqrt(dot(projected,projected)+.001);
  float streak=.055+.19*seed*seed;
  float width=style==shard?.044:.018+.017*seed;
  eye.xy+=size*(ray*(2.*u-1.)*streak+vec2(-ray.y,ray.x)*side*width);
  ink.w=size*(1.-.43*f);
  return eye;
}

void main(){
  float u=position.x, side=position.y, id=position.z;
  flamePhase=style==salvo?9.*atan(modelMatrix[2].x,modelMatrix[2].z):0.;
  float seed=fract(.618034*id+.71);
  ink=vec4(position,1.);
  vec4 eye;
  fromCenter=vec2(0.);
  if(id<5. && style==gale){
    vec3 p=crest(u,side,id);
    ink.w=1.-.61*smoothstep(.69,2.06,length(p.xy));
    eye=modelViewMatrix*vec4(p,1.);
  }else if(id<5.){
    ink.w=smoothstep(0.,.46,extent);
    eye=id==0.?spine(u,side):modelViewMatrix*vec4(wake(u,side,id,seed),1.);
    vec3 head=modelViewMatrix[3].xyz;
    fromCenter=(eye.xy*head.z-head.xy*eye.z)/max(.01,-eye.z);
  }else if(id<10. && style!=gale){
    eye=modelViewMatrix*vec4(orbit(u,side,id-5.),1.);
  }else if(id==10.){
    eye=modelViewMatrix*vec4(0.,0.,0.,1.);
    vec2 size=vec2(.76,.105);
    float turn=.19;
    if(style==spark){size=vec2(.59);turn=age*3.;}
    if(style==gale){size=vec2(.52,.078);turn=.56*sin(age*6.);}
    if(style==shard){size=vec2(.092,.51);turn=age*1.5;}
    if(style==lance){size=vec2(.087,.41);turn=age*4.;}
    if(style==salvo) size=vec2(.35,.098);
    eye.xy+=mat2(axis(turn),axis(turn+1.5708))*(size*vec2(u*2.-1.,side));
  }else if(id==11.){
    eye=modelViewMatrix[3];
    float radius=style==salvo?.55:style==spark?.69:.87;
    eye.xy+=vec2(2.*u-1.,side)*radius;
  }else{
    eye=fleck(u,side,id,seed);
  }
  ink.w*=smoothstep(.89,2.84,-modelViewMatrix[3].z);
  gl_Position=projectionMatrix*eye;
}`;

const fragmentShader = `${common}
uniform vec3 tint;
uniform float opacity;
void main(){
  float u=ink.x,v=ink.y,id=floor(ink.z+.5);
  float edge=abs(v);
  float alpha=ink.w;
  float light;
  vec3 pigment=tint*tint;
  if(id<5. && style!=gale){
    float radius=style==flare?.32:style==shard?.28:.21;
    alpha*=.12+.88*smoothstep(.78*radius,1.27*radius,length(fromCenter));
  }
  if(id==11.){
    float d=length(vec2(2.*u-1.,v));
    float glow=1.-smoothstep(.08,1.,d);
    alpha*=glow*glow*.48;
    edge=0.;
    light=.08*glow;
  }else if(id==0. && style!=gale){
    float wave=sin(u*32.-age*32.);
    float drift=style==salvo?.21:style==flare?.085:0.;
    edge=abs(v+drift*wave);
    float plume=1.-smoothstep(.04,1.,edge);
    float thread=1.-smoothstep(.035,.14+fwidth(edge),edge);
    light=(.64*thread+.41*plume*plume)*(1.-smoothstep(.04,.62,u));
    alpha*=(.67*plume+.26*thread)*(1.-smoothstep(.06,.96,u));
  }else if(id<5. || (id<10. && style!=gale)){
    bool tail=id<5. && style!=gale;
    bool facet=style==shard||style==lance;
    float grain=.17*sin(u*22.-age*17.+id)+.075*sin(u*43.-age*35.+id*7.);
    float bend=facet||style==spark?0.:grain;
    edge=abs(v+bend);
    float shine=abs(v-.24+bend*1.4);
    float blur=clamp(.46*fwidth(shine),.08,.5);
    light=1.-smoothstep(.21-blur,.21+blur,shine);
    if(facet && !tail){
      light=.69*step(.84,edge)+.08+.42*mod(id,2.);
      if(style==lance) light=step(.6,edge);
    }else{
      light+=.55*(1.-smoothstep(.09-blur,.09+blur,abs(v+.46-bend)));
    }
    if(tail){
      float fire=style==salvo?1.:0.;
      float curl=sin(u*27.-age*23.+id+grain*4.);
      light*=.69-.59*u+.17*curl;
      alpha*=1.-fire*smoothstep(.09,.87,u)*(.49+.46*curl);
      alpha*=(.76-.082*id)*(1.-smoothstep(.1,1.,u));
    }
    if(style==salvo && !tail){
      alpha*=(1.-smoothstep(.31,1.,u))*.87;
      light*=.45+.57*sin(u*7.-age*14.+id);
    }
    if(style==gale){
      alpha*=id<1.?.81:.45;
      alpha*=smoothstep(0.,.09,u)*(1.-smoothstep(.91,1.,u));
    }
  }else{
    float x=abs(2.*u-1.);
    edge+=x;
    if(id==10. && style==spark) edge+=x*abs(v)*14.;
    light=1.-smoothstep(.47,.87,edge);
    if(id==10.) alpha*=1.-smoothstep(.49,1.,edge);
    else light*=style==salvo?.32:.73;
  }
  float aa=clamp(fwidth(edge)*.55,.02,.47);
  alpha*=1.-smoothstep(.98-aa,.98+aa,edge);
  if(style==salvo){
    float heat=(1.-edge)*(1.-smoothstep(.09,.79,u));
    pigment=mix(vec3(.78,.012,.002),vec3(1.,.51,.024),heat);
  }
  if(style==spark) pigment=mix(pigment,tint,.7);
  vec3 dark=vec3(.008,.004,.028)+pigment*.115;
  if(style==salvo)dark=vec3(.31,.008,.001);
  vec3 body=mix(pigment,dark,smoothstep(.73-aa,.73+aa,edge));
  if(id==10.||id==11.) body=tint;
  if(id>=12. && style==salvo) body=vec3(1.,.29,.012);
  vec3 color=mix(body,vec3(1.),clamp(light,0.,1.));
  gl_FragColor=vec4(color,opacity*alpha*smoothstep(.8,3.9,1./gl_FragCoord.w));
  #include <colorspace_fragment>
}`;

export const bolt = (kind: string) => {
  const style = types.indexOf(kind);

  const steps = Array.from({ length: 24 }, (_, i) => {
    if (i < 5) {
      return kind === "gale" ? 64 : 40;
    }

    if (i >= 10 || kind === "gale") {
      return 1;
    }

    return kind === "lance" || kind === "shard" ? 2 : 24;
  });

  return { vertexShader, fragmentShader, steps, uniforms: { style: { value: style } } };
};
