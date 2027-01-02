import * as T from "three";
import { laneLength } from "./abilities.ts";
import { cover } from "./arena.ts";
import type { Spell } from "./heroes.ts";
import { inReach } from "./sim.ts";
import type { Fighter, Point } from "./state.ts";

const forms = { cone: 2, lane: 1, point: 0, self: 3 } as const;
const beyond = new T.Color(0xff_2a_16);

const pigment = (tint: T.Color, color: number, allowed: boolean) => {
  if (!allowed) {
    tint.copy(beyond);

    return;
  }

  tint.setHex(color);

  if (tint.b < 0.3) {
    tint.g = Math.max(tint.g, tint.r * 0.37);
    tint.b *= 0.5;
  }
};

const stones = cover.map(({ x, z, radius }) => new T.Vector3(x, z, radius * 1.45));
const calm = matchMedia("(prefers-reduced-motion: reduce)");

const vertexShader = `varying vec2 spot;
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  spot=p.xz;
  gl_Position=projectionMatrix*viewMatrix*p;
}`;

const fragmentShader = `
#ifdef BEHIND
uniform vec3 stones[BEHIND];
/* Only stone lets it through: a fighter in front of it stays clean. */
float covered(vec2 to){
  vec2 line=to-cameraPosition.xz;
  float most=0.;
  for(int i=0;i<BEHIND;i++){
    vec2 off=stones[i].xy-cameraPosition.xz;
    float gap=length(off-line*clamp(dot(off,line)/max(dot(line,line),.001),0.,1.));
    most=max(most,step(gap,stones[i].z));
  }
  return most;
}
#endif
varying vec2 spot;
uniform vec2 from,aim,way;
uniform vec3 tint,stop;
uniform float warm,ground,range,cut,radius,arc,denied,shown,clock;
uniform int form;
float pixel;
float hash(vec2 p){p=fract(p*vec2(.3183,.3678)+.1);p*=17.;return fract(p.x*p.y*(p.x+p.y));}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float line(float d,float w){return 1.-smoothstep(w-pixel*.6,w+pixel*.6,abs(d));}
float inner(float d){return 1.-smoothstep(-pixel*.6,pixel*.6,d);}
/* d: metres off the line, t: metres along it, dry: 0 for a loaded brush, 1 for one that runs out. */
float brush(float d,float t,float w,float dry){
  float wide=max(w*(.45+noise(vec2(t*.7,w*40.))),pixel*.8);
  float hair=noise(vec2(t*.9,d/wide*3.5+20.))*.75+noise(vec2(t*2.6,d/wide*7.+50.))*.35+.3*(1.-abs(d)/wide);
  float gaps=smoothstep(dry-.1,dry+.12,hair);
  return line(d,wide)*mix(gaps,1.,smoothstep(.06,.2,pixel));
}
void over(inout vec4 under,vec3 color,float a){
  float sum=a+under.a*(1.-a);
  under=vec4((color*a+under.rgb*under.a*(1.-a))/max(sum,.0001),sum);
}
void main(){
  pixel=max(length(fwidth(spot))*.7,.004);
  vec2 p=spot-from;
  float far=length(p),along=dot(p,way),across=dot(p,vec2(way.y,-way.x));
  float turn=atan(p.y,p.x);
  float d,t,dry=.62,flow,fade=1.,core=0.,spent=0.,start=1.;
  if(form==0||form==3){
    vec2 q=form==0?spot-aim:p;
    float r=length(q);
    /* One stroke of the brush round the circle, from a wet start to a dry end. */
    float u=fract(atan(dot(q,vec2(way.y,-way.x)),dot(q,way))*.159155+.36);
    d=r-radius;
    t=u*radius*6.283;
    dry=mix(.35,.98,u*u);
    flow=form==0?fract(r/radius*1.6+clock*.8):fract(r/max(radius,1.)*1.6-clock*.9);
    fade=smoothstep(form==0?.1:.25,1.,r/radius);
    if(form==0){
      vec2 s=vec2(dot(q,way),dot(q,vec2(way.y,-way.x)));
      vec2 x=denied>.5?vec2(s.x+s.y,s.x-s.y)*.7071:s;
      float arm=denied>.5?.62:.34;
      core=max(line(x.x,.055)*step(abs(x.y),arm),line(x.y,.055)*step(abs(x.x),arm));
    }
  }else if(form==1){
    /* The bristles part where the stroke ends. */
    float end=range-.42*noise(vec2(across*5.5,3.))*step(denied,.5);
    d=max(abs(across)-radius*smoothstep(-.6,1.2,along),along-end);
    t=along+(along>range-.3?across:0.)+(across>0.?40.:0.);
    dry=mix(.45,.85,clamp(along/range,0.,1.));
    start=smoothstep(.1,1.5,along);
    flow=fract((along+abs(across)*.8)/2.4-clock*1.5);
    fade=smoothstep(.2,2.,along);
    spent=step(cut,along)*step(cut,range-.05);
  }else{
    float a=abs(atan(across,along));
    d=max(far-range,(a-arc)*max(far,.6));
    t=far-range>(a-arc)*far?a*range*sign(across)+50.:far+sign(across)*20.;
    flow=fract(far/2.2-clock*1.5);
    fade=smoothstep(.4,2.2,far);
    start=smoothstep(.5,2.,far);
  }
  d+=(noise(spot*1.1)-.5)*.13;
  float bad=max(denied,spent);
  /* Pigment strong enough to survive warm light on pale stone. */
  vec3 hue=max(mix(vec3(dot(tint,vec3(.3,.6,.1))),tint,1.2),0.);
  hue=mix(hue,stop,spent);
  float body=inner(d)*start;
  /* A broken rim and a cross-hatch say "no" without the color. */
  float gap=mix(1.,step(.36,fract(t*.62)),bad);
  float thread=max(.05,pixel*.55);
  float hatch=max(line(fract((spot.x+spot.y)*.6)-.5,thread),line(fract((spot.x-spot.y)*.6)-.5,thread));
  float rough=.35+.65*smoothstep(.2,.75,noise(spot*2.3+7.)*.65+noise(spot*7.)*.35);
  float pool=smoothstep(-1.7,-.05,d);
  float stroke=smoothstep(.5,.62,flow)*(1.-smoothstep(.8,.97,flow))*step(.3,noise(vec2(t*.9,flow*9.))+.2);
  float ink=max(brush(d+.04,t,.25,dry*.5)*gap,line(d-.02,.05)*.6*gap)*start;
  float rim=brush(d+.1,t+9.,.11,dry)*gap*start;
  vec3 dark=mix(tint*.09,vec3(.055,.03,.045),.6);
  vec3 bright=mix(hue*1.25+.06,hue,bad);
  vec4 paint=vec4(0.);
  /* Warm pigment on sandstone is stone on stone: it gets a bed of ink, and light in the strokes. */
  float heat=max(warm,bad);
  over(paint,dark,body*heat*(.5+.15*pool));
  over(paint,mix(hue*.5,hue,rough),body*(.15+.15*rough+.36*pool*pool+.16*heat*rough)*mix(1.,1.3,bad)*(1.-.5*spent));
  over(paint,mix(hue*1.3+.12,vec3(1.25,1.,.62),warm*.6),body*stroke*fade*.62*(.4+.6*rough)*(1.-bad));
  over(paint,hue*1.15+.05,body*hatch*bad*.85);
  over(paint,dark,ink*.95);
  float wet=.35+1.1*noise(vec2(t*.8,4.));
  over(paint,bright,line(d+.11,max(.13*wet,pixel*1.3))*gap*heat);
  over(paint,mix(bright,vec3(1.3,1.05,.8),.75),line(d+.11,max(.035*wet,pixel*.5))*gap*heat*start*smoothstep(.5,.9,wet));
  over(paint,bright,(1.-heat*.6)*max(rim,line(d+.1,max(.1,pixel*1.1))*gap*denied));
  if(form<2){
    /* How far the spell reaches: a quiet dotted line until the aim is past it. */
    float dots=mix(step(.5,fract(turn*.159155*84.)),1.,denied);
    float limit=brush(far-range,turn*range,mix(.035,.06,denied),.2)*dots;
    over(paint,dark,line(far-range,mix(.07,.12,denied))*dots*mix(.3,.6,denied));
    over(paint,vec3(1.,.93,.8),limit*mix(.5,.95,denied));
  }
  if(form==1&&cut<range-.05){
    /* What stops the line. */
    float wall=step(abs(across),radius+.25);
    over(paint,dark,line(along-cut,.17)*wall);
    over(paint,stop,line(along-cut,.09)*wall);
  }
  #ifdef BEHIND
  vec4 edge=vec4(0.);
  over(edge,dark,line(d,max(.15,pixel*1.6))*start);
  over(edge,bright,line(d+.03,max(.075,pixel*.9))*gap*start);
  paint=vec4(edge.rgb,edge.a*.62*covered(spot));
  #endif
  float alpha=paint.a*shown*smoothstep(ground+.05,ground-.05,length(spot));
  if(alpha<.004)discard;
  gl_FragColor=vec4(paint.rgb,alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * The mark on the ground of a spell in hand: what it will strike, and how far it can reach. It is
 * painted: a wash of the spell's color that gathers at the rim, and a brush line over dark ink, so that
 * it holds on pale stone and in shadow. Behind stone only its outline shows, fainter. A spell that only
 * touches its owner gets a small circle.
 */
export const reticle = (scene: T.Scene, ground: T.IUniform<number>) => {
  const uniforms = {
    ground,
    warm: { value: 0 },
    form: { value: 0 },
    from: { value: new T.Vector2() },
    aim: { value: new T.Vector2() },
    way: { value: new T.Vector2(0, 1) },
    range: { value: 1 },
    cut: { value: 1 },
    radius: { value: 1 },
    arc: { value: 1 },
    tint: { value: new T.Color() },
    stop: { value: beyond },
    denied: { value: 0 },
    shown: { value: 0 },
    clock: { value: 0 },
  };

  const painted = (behind: boolean) =>
    new T.ShaderMaterial({
      uniforms: behind ? { ...uniforms, stones: { value: stones } } : uniforms,
      defines: behind ? { BEHIND: stones.length } : {},
      depthFunc: behind ? T.GreaterDepth : T.LessEqualDepth,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      vertexShader,
      fragmentShader,
    });

  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), painted(false));
  const outline = new T.Mesh(mesh.geometry, painted(true));
  mesh.position.y = 0.045;
  mesh.visible = false;
  mesh.add(outline);
  scene.add(mesh);

  for (const part of [mesh, outline]) {
    part.renderOrder = 6;
    part.frustumCulled = false;
  }

  return (a: Fighter, aim: Point, spell: Spell | undefined, dt: number) => {
    uniforms.shown.value = Math.max(0, Math.min(1, uniforms.shown.value + (spell ? dt : -dt) * 11));
    mesh.visible = uniforms.shown.value > 0;
    uniforms.from.value.set(a.x, a.z);
    mesh.position.x = a.x;
    mesh.position.z = a.z;

    if (!spell) {
      return;
    }

    const dx = aim.x - a.x;
    const dz = aim.z - a.z;
    const distance = Math.hypot(dx, dz) || 1;
    const allowed = inReach(spell, a, aim);
    uniforms.clock.value += calm.matches ? 0 : dt;
    uniforms.form.value = forms[spell.area];
    uniforms.aim.value.set(aim.x, aim.z);
    uniforms.way.value.set(dx / distance, dz / distance);
    uniforms.range.value = spell.range;
    uniforms.cut.value =
      spell.area === "lane"
        ? laneLength(a, dx / distance, dz / distance, spell.range, spell.radius * 0.6)
        : spell.range;
    uniforms.radius.value = spell.radius || 1.1;
    uniforms.arc.value = spell.arc;
    uniforms.denied.value = Number(!allowed);
    pigment(uniforms.tint.value, spell.color, allowed);
    uniforms.warm.value = Number(uniforms.tint.value.b < 0.3);

    mesh.scale.setScalar(2 * (Math.max(spell.range, distance) + spell.radius + 2));
  };
};
