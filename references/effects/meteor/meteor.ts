/**
 * Adapted from "meteor-fall" in GameDev-AI (https://github.com/csdjk/GameDev-AI).
 * Copyright (c) 2026 csdjk. MIT licence; keep this notice with the file.
 */
import * as THREE from "three";
import { createLayers } from "../layers.ts";

const FACE_HEAT = 0.22;

const seeded = (seed: number) => {
  let state = seed;

  return () => {
    state = (Math.imul(1_664_525, state) + 1_013_904_223) % 2 ** 32;

    if (state < 0) {
      state += 2 ** 32;
    }

    return state / 2 ** 32;
  };
};

interface Plate {
  axis: THREE.Vector3;
  corners: THREE.Vector3[];
}

const splitSphere = (random: () => number) => {
  const sphere = new THREE.IcosahedronGeometry(1, 2);
  const source = sphere.getAttribute("position");
  const plates = new Map<string, Plate>();

  const plateAt = (index: number) => {
    const axis = new THREE.Vector3().fromBufferAttribute(source, index);

    const key = axis
      .toArray()
      .map((n) => Math.round(n * 1000))
      .join(",");

    const known = plates.get(key);

    if (known) {
      return known;
    }

    const nudge = new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5);
    const plate: Plate = { axis: axis.addScaledVector(nudge, 0.237).normalize(), corners: [] };
    plates.set(key, plate);

    return plate;
  };

  for (let i = 0; i < source.count; i += 3) {
    const triangle = [plateAt(i), plateAt(i + 1), plateAt(i + 2)];
    const corner = new THREE.Vector3();

    for (const { axis } of triangle) {
      corner.add(axis);
    }

    corner.setLength(0.97 + 0.08 * random());

    for (const { corners } of triangle) {
      corners.push(corner);
    }
  }

  sphere.dispose();

  return [...plates.values()];
};

const inOrder = ({ axis, corners }: Plate) => {
  const [first = axis] = corners;
  const x = new THREE.Vector3().crossVectors(axis, first).normalize();
  const y = new THREE.Vector3().crossVectors(axis, x);
  const angle = (v: THREE.Vector3) => Math.atan2(v.dot(y), v.dot(x));

  return corners.toSorted((a, b) => angle(a) - angle(b));
};

const chipped = (a: THREE.Vector3, b: THREE.Vector3) => {
  const mid = a.clone().lerp(b, 0.5);
  const chip = Math.sin(mid.x * 319 + mid.z * 486) * 0.19 * Math.sign(a.y - b.y);

  return mid.addScaledVector(new THREE.Vector3().crossVectors(mid, b.clone().sub(a)), chip);
};

const makeCrust = () => {
  const random = seeded(4711);
  const positions: number[] = [];
  const pivots: number[] = [];
  const heat: number[] = [];

  for (const plate of splitSphere(random)) {
    const { axis } = plate;
    const corners = inOrder(plate);
    const height = 0.996 + 0.18 * random();
    const gap = 0.005 + 0.063 * random();
    const mineral = random();
    const crown = axis.clone().multiplyScalar(height + 0.036);
    const base = axis.clone().multiplyScalar(0.71);

    const edge = corners
      .flatMap((corner, i) => [
        corner,
        chipped(corner, corners[(i + 1) % corners.length] ?? corner),
      ])
      .map((point) => ({
        face: point
          .clone()
          .lerp(axis, gap + 0.012 + 0.15 * random())
          .setLength(height + (0.5 - random()) * 0.095),
        rim: point.clone().lerp(axis, gap).setLength(0.952),
      }));

    const vertex = (point: THREE.Vector3, warmth: number) => {
      positions.push(point.x, point.y, point.z);
      pivots.push(axis.x, axis.y, axis.z);
      heat.push(warmth, mineral);
    };

    for (const [i, here] of edge.entries()) {
      const next = edge[(i + 1) % edge.length] ?? here;
      vertex(crown, 0);
      vertex(here.face, FACE_HEAT);
      vertex(next.face, FACE_HEAT);
      vertex(here.face, FACE_HEAT);
      vertex(here.rim, 1);
      vertex(next.rim, 1);
      vertex(here.face, FACE_HEAT);
      vertex(next.rim, 1);
      vertex(next.face, FACE_HEAT);
      vertex(base, 0.06);
      vertex(next.rim, 0.66);
      vertex(here.rim, 0.66);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("pivot", new THREE.Float32BufferAttribute(pivots, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(heat, 2));

  return geometry;
};

const impact = `
 float pitRadius(){return 1.66*mass+.2*shock;}
 float blastRadius(){return .92*shock+mass;}
`;

const terrain = `
 #ifdef IS_VERTEX
 vec3 groundProjection(vec3 v){
     if(v.y>=.028 || eye.y<=.03) return v;
   float surface=.005+.023*exp(4.*(v.y-.028));
   return v+(eye-v)*((surface-v.y)/(eye.y-v.y));
 }
 #endif

 // Spokes wander as they cross staggered rings of broken strata.
 vec3 fractures(vec2 q){
   float r=length(q);
   float a=atan(q.y,q.x+.00001)/tau;
   float drift=.56*grain2(q*3.7)+.21*grain2(q*10.)+.09*grain2(q*21.);
   float outer=smoothstep(.78,1.26,r);
   float spoke=15.*a+.86*drift+(.27-.19*outer)*sin(8.*r+2.1*drift);
   float sector=floor(spoke+.06);
   float block=mix(hash(vec2(mod(sector-1.,15.),18.)),hash(vec2(mod(sector,15.),18.)),
                   smoothstep(-.06,.06,spoke-sector));
   float ring=r*4.32+.44*drift+.64*block;
   return vec3(abs(fract(vec2(spoke,ring)+.5)-.5),block);
 }
 float excavation(vec2 q){
   float r=length(q);
   float relief=grain2(q*3.5)-.5;
   float rough=grain2(q*13.)-.5;
   float edge=r+(.14*relief+.051*rough)*smoothstep(.21,.9,r);
   vec3 cut=fractures(q);
   float t=p-1.002-.124*r;
   float open=smoothstep(.0,.124,t);
   float slump=smoothstep(.2,.59,t+.14*cut.z);
   float depth=pitDepth*(1.+.16*(1.-slump));
   float wall=smoothstep(.22,.984,edge);
   float basin=-depth*(1.-wall);
   float lip=bell(edge-1.01,.154)*(.024+.123*sq(cut.z)+.043*relief);
   float heave=1.+.94*bell(t-.143,.086);
   float blockMask=smoothstep(.26,.68,r)*(1.-smoothstep(1.,1.43,r));
   float ledge=.076*(cut.z-.48)+.061*rough+.05*relief;
   ledge+=.047*(.5-cut.y)*sin(43.*cut.z);
   float split=.041*bell(cut.x,.094)+.031*bell(cut.y,.105);
   return open*(basin+lip*heave+blockMask*(ledge-split));
 }
`;

const flight = `
 float sinceHit(){return max(p-.98,0.);}
 vec3 path(float u){
   return vec3(-2.05*u,mass*1.1+u*(4.92-2.36*u)+1.4*smoothstep(.66,1.,u),0.);
 }
 vec3 center(){return path(max(0.,1.-p/.98))-vec3(0.,mass*1.28*smoothstep(.98,1.105,p),0.);}
 vec3 roll(vec3 v){
   float clock=min(p,1.);
   v.xy=spin(-clock*2.8)*v.xy;
   v.yz=spin(clock*1.56)*v.yz;
   return v;
 }`;

export interface MeteorOptions {
  /** The main light colour. */
  color?: THREE.ColorRepresentation;
  /** How high rocks and dirt are thrown. Default 1. */
  ejecta?: number;
  /** 0 to 1: how strong the flashes are. Pass 0 for players who ask for reduced motion or flashes. */
  flash?: number;
  /** Radius of the rock, in metres. Default 0.46. */
  mass?: number;
  /** Depth of the crater. Default 0.46. */
  pitDepth?: number;
  /** How far the pressure front runs. Default 1.5. */
  shock?: number;
  /** Length of the fire behind it. Default 1.55. */
  tail?: number;
}

/** A meteor that marks its target, falls, and breaks open a glowing crater. */
export const createMeteor = (options: MeteorOptions = {}) => {
  const fx = createLayers({
    color: options.color ?? "#ff590e",
    duration: 3.2,
    fields: {
      ejecta: options.ejecta ?? 1,
      mass: options.mass ?? 0.46,
      pitDepth: options.pitDepth ?? 0.46,
      shock: options.shock ?? 1.5,
      tail: options.tail ?? 1.55,
    },
    flash: options.flash,
  });

  fx.layer({
    during: [0, 1.23],
    blend: "solid",
    fragment: `
 if(point3.y<.005)discard;
 col=tint*3.9+vec3(1.6,.76,.085);
 `,
    functions: flight,
    geometry: new THREE.IcosahedronGeometry(1, 5),
    vertex: `
 pos=pos*mass*.946+center()-vec3(0.,mass*smoothstep(1.05,1.23,p),0.);`,
  });

  fx.layer({
    during: [0, 3.16],
    blend: "solid",
    fragment: `
 if(point3.y<.003 || (rockY<0. && length(point3.xz)>1.05*pitRadius()))discard;
 vec3 n=normalize(cross(dFdx(point3),dFdy(point3)));
 vec2 coord=vec2(stone.x+.61*stone.z,stone.y-.54*stone.z);
 float rough=fbm(coord*14.)+.36*fbm(stone.zy*31.+stone.x*12.)+.19*grain2(stone.xz*76.+stone.y*43.);
 float vein=bell(rough-.834,.026)*smoothstep(.49,.72,grain2(coord*7.));
 float facing=dot(n,normalize(vec3(-.6,.83,.28)));
 float heat=exp(-sinceHit()*(2.64+1.72*(1.-st.y)));
 float rim=sq(1.-abs(dot(n,normalize(eye-point3))));
 float seam=smoothstep(.22,.95,st.x+(rough-.78)*.81+.096*st.y);
 float crust=smoothstep(.57,.97,rough);
 float edge=seam+vein*.77+(.11+.19*crust)*rim+.18*pow(max(0.,-n.y),3.);
 col=vec3(.077,.066,.082)*(.21+crust*.61)*(.48+.52*facing)
    +tint*heat*(.009+edge*(.46+1.23*st.y)+crust*.062)
    +vec3(1.,.48,.06)*pow(seam,4.)*heat*heat;
 float scaleEdge=bell(rough-.645,.039)*rim;
 float pulseHeat=.67+.33*sin(14.*p+coord.x*9.+rough*7.);
 col+=vec3(.29,.44,.77)*(.089*rim+.23*scaleEdge)*(1.-seam);
 col+=vec3(1.32,.29,.006)*vein*heat*pulseHeat;
 `,
    functions: `${flight + impact + terrain}
 #ifdef IS_VERTEX
 attribute vec3 pivot;
 #endif
 varying vec3 stone;
 varying float rockY;
 `,
    geometry: makeCrust(),
    vertex: `
 stone=position;
 vec3 axis=roll(pivot);
 vec3 hub=axis*.95;
 vec3 offset=roll(position)-hub;
 float age=max(0.,sinceHit()-.01-.02*st.y);
 vec2 dir=normalize(axis.xz+vec2(.24,.001));
 float scatter=hash(pivot.xy*43.+14.);
 float lift=(.18+1.32*sq(scatter))*ejecta;
 float gravity=13.;
 float speed=sqrt(2.*gravity*lift);
 float start=max(.065,mass*(.67+hub.y));
 float hit=(speed+sqrt(speed*speed+2.*gravity*(start-.06)))/gravity;
 float bounce=clamp(age-hit,0.,.23);
 float travel=min(age,hit)+bounce*.49;
 offset.xy=spin(travel*(st.y-.45)*18.)*offset.xy;
 offset.yz=spin(travel*(3.+6.*st.y))*offset.yz;
 pos=center()+mass*hub;
 float u=min(age/hit,1.);
 float slide=1.-sq(1.-bounce/.23);
 float travelXZ=1.-pow(1.-u,2.38)+.075*slide;
 pos.xz+=dir*blastRadius()*(.19+.63*hash(pivot.xz*39.))*travelXZ;
 float h=age<hit?start+age*(speed-.5*gravity*age):.06+7.*bounce*(.23-bounce);
 pos.y=mix(pos.y,h,smoothstep(0.,.066,age));
 // Small pieces spall early and cool faster than intact blocks.
 float intact=smoothstep(.38,.87,st.y);
 float slip=smoothstep(hit+.035,hit+.47,age)*(1.-smoothstep(.69,.99,length(pos.xz)/pitRadius()));
 pos.xz*=1.-.32*slip;
 offset.xy=spin(slip*3.8)*offset.xy;
 float bedY=age>hit-.17?pitRadius()*excavation(pos.xz/pitRadius()):0.;
 pos.y+=bedY*smoothstep(hit-.17,hit,age);
 pos+=mass*offset*mix(1.,.29+.76*intact,smoothstep(.012,.19,age));
 pos.y-=.045*(1.-intact)*smoothstep(hit,hit+.14,age);
 pos.y-=.42*smoothstep(2.41+.28*st.y,3.13,p);
 rockY=pos.y;
 if(age>0.) pos=groundProjection(pos);
 `,
  });

  const fireShell = `${flight}
 varying float limb;
 #ifdef IS_VERTEX
 float shellLight(vec3 v){
   vec3 origin=center();
   vec3 sight=normalize(eye-origin);
   float radius=length(cross(v-origin,sight))/mass;
   return mix(.08,1.,smoothstep(.82,1.19,radius));
 }
 #endif
 `;

  fx.strip({
    during: [0, 1.16],
    count: 16,
    fragment: `
 if(point3.y<.01)discard;
 float k=fbm(vec2(st.x*4.-p*6.,st.y*4.+id));
 float fire=1.-abs(2.*st.y-1.)+.97*(k-.53)-.68*st.x;
 col=tint*(1.7+.82*k)+vec3(1.,.48,.07)*smoothstep(.23,.86,fire)*(1.-st.x);
 opacity=limb*smoothstep(.02,.51,fire)*(1.-st.x)*pulse(0.,.3,.983,1.15)*sin(3.14159*st.y)*smoothstep(.0,.17,st.x);
 `,
    functions: fireShell,
    rows: 5,
    segments: 45,
    vertex: `
 float x=uv.x;
 float a=id*2.4+.41*sin(6.*x-p*9.+id);
 float span=tail*x*(.71+.72*seed.y);
 vec3 prior=path(max(0.,1.-p/.98)+span*.235);
 float width=(.67+.48*seed.z+(uv.y-.5)*.84)*(1.-pow(x,1.34));
 vec3 radial=vec3(cos(a),.5*cos(a),sin(a));
 pos=prior+radial*mass*width;
 pos.x+=.13*x*sin(12.*x-12.*p+id);
 pos.y-=smoothstep(.98,1.16,p)*(mass+span);
 limb=shellLight(pos);
 `,
  });
  fx.strip({
    during: [0, 1.16],
    count: 9,
    fragment: `
 float k=fbm(vec2(st.x*7.-p*5.,id+st.y*3.));
 col=tint*2.17+vec3(1.3,.7,.15)*sq(1.-st.x);
 opacity=limb*sin(st.y*3.14159)*smoothstep(.19,.62,k)*(1.-st.x*st.x)*pulse(0.,.39,.98,1.14);
 `,
    functions: fireShell,
    rows: 3,
    segments: 60,
    vertex: `
 float u=uv.x;
 float angle=u*2.23;
 float flow=sin(p*7.+u*9.+id);
 vec2 azimuth=polar(id*2.4+u*(.32*flow+.46*seed.z));
 vec3 normalBow=vec3(azimuth.x*sin(angle),-cos(angle),azimuth.y*sin(angle));
 normalBow.xy=spin(.4)*normalBow.xy;
 float r=mass*(1.17+seed.y*.24+(.34*(uv.y-.5)+.11*flow)*sin(3.14159*u));
 pos=center()+r*normalBow+vec3(spin(.4)*vec2(0.,u*u*tail*.65),0.);
 pos.y=max(.008,pos.y);
 limb=shellLight(pos);
 `,
  });

  fx.disk({
    blend: "glass",
    during: [0, 1.07],
    fragment: `
 col=vec3(.07,.02,.01);
 opacity=pulse(0.,.18,.98,1.07)*(.5*bell(r-.89,.03)+.2*smoothstep(.95,.5,r)*smoothstep(0.,.98,p));
 `,
    functions: impact,
    vertex: `pos*=blastRadius()/.89;pos.y=.012;`,
  });

  fx.disk({
    during: [0, 1.07],
    fragment: `
 float charge=smoothstep(.22,.98,p);
 float s=.89-.23*(1.-charge);
 float line=bell(r-.89,.008)+.34*bell(r-.89,.055);
 float mark=abs(fract(angle*6./tau+.5)-.5);
 float notch=bell(r-s+.34*mark,.009)*(1.-smoothstep(.0,.19,mark));
 col=tint*2.2+vec3(.72,.26,.02)*charge*notch;
 opacity=pulse(0.,.18,.98,1.07)*(.55+.45*charge)*(.41*line+.75*notch+.42*bell(r,.49)*charge+.16*bell(r-s,.03))*(1.-smoothstep(.9,1.,r));
 `,
    functions: impact,
    vertex: `pos*=blastRadius()/.89;pos.y=.016;`,
  });

  fx.layer({
    blend: "glass",
    depthWrite: true,
    during: [0.997, 3.17],
    fragment: `
 vec2 q=bed.xz;
 float r=length(q);
 vec3 n=normalize(cross(dFdx(bed),dFdy(bed)));
 float aperture=length(point3.xz)/pitRadius();
 if(bed.y<-.006 && (aperture>1.062 || point3.y<0.))discard;
 if(r>1.86)discard;
 vec3 cut=fractures(q);
 float grain=fbm(q*17.+bed.y*7.);
 float rough=fbm(vec2(q.x+.6*q.y,bed.y)*26.);
 float field=fbm(q*4.3);
 float rim=r+.26*(field-.5)+.11*(grain-.5);
 float depth=sat(-bed.y/pitDepth);
 float flank=smoothstep(.22,.52,r)*(1.-smoothstep(.98,1.22,r));
 float width=mix(.029,.012,smoothstep(.66,1.76,r));
 float split=bell(cut.x,width*(.69+.72*grain));
 float stepCrack=bell(cut.y,.022)*smoothstep(.37,.65,field)*(1.-smoothstep(.88,1.29,r));
 float a=atan(q.y,q.x+.00001)/tau;
 float fork=bell(fract(28.*a+.61*field+.5*grain+.85*r)-.5,.033);
 float fracture=max(split,max(stepCrack,.52*fork*smoothstep(.36,.68,grain)));
 float reach=1.12+.64*cut.z;
 float propagation=smoothstep(1.01,1.117,p-.112*r);
 float lengthMask=1.-smoothstep(reach-.16,reach+.13,rim);
 float breaks=fracture*lengthMask*propagation*(.38+.62*smoothstep(.26,.7,rough));
 float chipped=bell(cut.x,.12)*(1.-smoothstep(1.06,1.62,rim))*propagation;
 float cool=smoothstep(1.5,3.06,p);
 float warmth=(1.-.88*cool)*(.45+.62*field);
 float lava=fbm(q*6.6+field*.6+vec2(.21*p,0.))+.36*(grain-.5);
 float floorHeat=(1.-smoothstep(.21,.54,rim))*smoothstep(.22+.35*cool,.59+.17*cool,lava);
 float heat=warmth*(floorHeat+breaks*(.45+.55*grain)*smoothstep(.13,.57,r));
 float facing=sat(dot(n,normalize(vec3(-.47,.78,.43))));
 float shadow=(1.-.91*depth)*(.29+.71*facing)*(1.-.81*fracture);
 float edgeLight=flank*bell(cut.y-.086,.034)*sat(n.y)*grain;
 float bounce=flank*sat(dot(n.xz,-normalize(q+.00001)))*(.16+.84*depth);
 vec3 basalt=mix(vec3(.015,.012,.021),vec3(.14,.115,.118),grain*rough)+vec3(.13,.085,.06)*edgeLight;
 col=basalt*shadow+tint*warmth*(bounce*.26+.051*depth+breaks*.12)
     +tint*heat*2.07+vec3(1.4,.63,.11)*pow(heat,3.);
 // A fast incandescent lip crosses the excavated ground before it cools.
 float leading=bell(r-.16-3.18*max(.0,p-1.017),.046+.048*grain);
 col+=vec3(1.29,.53,.09)*leading*(.16+.84*rough)*propagation;
 col+=vec3(.20,.135,.103)*warmth*edgeLight*(.3+lava);
 float coverage=max(chipped,1.-smoothstep(1.04,1.37,rim));
 opacity=max(coverage,sqrt(breaks))*(1.-smoothstep(1.69,1.85,r))
          *smoothstep(.997,1.071,p-.087*r)*(1.-smoothstep(2.65,3.17,p));
 if(opacity<.008)discard;
 `,
    functions: `${impact + terrain}
 varying vec3 bed;
 `,
    geometry: new THREE.PlaneGeometry(2, 2, 110, 110),
    vertex: `
 vec2 q=position.xy*1.86;
 float radius=pitRadius();
 float dug=excavation(q);
 bed=vec3(q.x,length(q)>.9?max(dug,-.0055):dug,q.y);
 pos=groundProjection(bed*radius);
 `,
  });

  fx.disk({
    during: [1.014, 1.395],
    fragment: `
 float age=max(p-1.014,0.);
 float wave=.942*(1.-exp(-age*12.6));
 float k=fbm(q*6.-age);
 float d=r-wave+.048*(k-.5);
 float edge=bell(d,.009+.009*k)*(.19+.81*smoothstep(.26,.64,k));
 float curl=bell(d+.06,.061)*smoothstep(.27,.79,k);
 col=tint*(1.6+curl)+vec3(1.,.81,.48)*edge;
 opacity=(edge+.76*curl+.19*bell(d,.12))*pulse(1.014,1.054,1.119,1.395)*(1.-smoothstep(.96,1.,r));
 `,
    functions: impact,
    vertex: `pos*=blastRadius()*1.06;pos.y=.083;`,
  });

  fx.layer({
    during: [1.005, 1.227],
    fragment: `
 vec3 n=normalize(cross(dFdx(point3),dFdy(point3)));
 float rim=pow(1.-sat(abs(dot(n,normalize(eye-point3)))),2.);
 float speed=fbm(vec2(st.x*28.,st.y*3.+p*5.));
 float filaments=bell(st.y-.12-.21*speed,.036);
 col=vec3(1.3,.85,.5)+tint*.88;
 opacity=(.66*rim+filaments*.54)*smoothstep(.37,.77,speed)*pulse(1.005,1.044,1.087,1.227);
 `,
    functions: impact,
    geometry: new THREE.SphereGeometry(1, 56, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
    vertex: `
 float age=sat((p-1.005)*3.75);
 float radius=blastRadius()*(.18+.88*(1.-pow(1.-age,3.)))*(.95+.08*grain2(position.xz*6.));
 pos*=vec3(radius,.085+.66*sin(3.14159*sqrt(age)),radius);
 pos.y+=.026;
 `,
  });

  const billow = `
 varying float life;
 varying float turn;
 `;

  const density = `
 vec2 q=st*2.-1.;
 if(length(q)>1.||point3.y<.004)discard;
 vec2 uvp=spin(turn*(.31+.19*bell(length(q),.65)))*q;
 vec2 flow=uvp*1.84+vec2(id*4.18,-life*1.37);
 float warp=fbm(flow+.42);
 float folds=fbm(flow*1.83+.37*life+1.58*warp);
 float detail=grain2(flow*9.7+folds*3.);
 float cloud=.63*warp+.37*folds;
 float d=length(q)+.86*(.5-cloud)+.19*(.5-detail);
 float edge=(1.-smoothstep(.56,.89,d))*(1.-smoothstep(.86,1.,length(q)));
 float floorFade=smoothstep(.004,.115,point3.y);
 `;

  fx.strip({
    during: [1, 2.5],
    blend: "glass",
    count: 48,
    fragment: `${density}
 float fire=(1.-smoothstep(.03,.56,life))*sat(.65-.42*q.y+1.2*(cloud-.5));
 col=vec3(.082,.065,.077)*(.31+cloud+.32*q.y)+tint*sq(fire)*1.18+vec3(1.,.57,.21)*pow(fire,6.);
 opacity=edge*.69*(1.-smoothstep(.25,.87,life))*floorFade;
 `,
    functions: impact + billow,
    segments: 1,
    vertex: `
 life=sat((p-1.042-.065*seed.z)*(.81+.51*seed.y));
 float a=id*2.4;
 float push=1.-pow(1.-life,6.);
 float r=blastRadius()*(.23+.74*push)*(.84+.19*seed.z);
 float size=(.24+.29*seed.z)*sin(sqrt(life)*3.14159);
 turn=sign(sin(a))*life*3.85;
 pos=vec3(r*cos(a),.038+life*(.34+.52*seed.z),r*sin(a));
 pos+=vec3((uv*2.-1.)*size*vec2(1.25,.84),0.)*facing;
 `,
  });

  fx.strip({
    during: [1.02, 2.25],
    blend: "glass",
    count: 34,
    fragment: `${density}
 float fire=sat(1.02-.24*q.y-.62*d+.93*(folds-.49)+.29*(detail-.5)-.16*seed.z
               -1.04*smoothstep(.21,.86,life));
 float hot=smoothstep(.55,.96,fire);
 vec3 soot=vec3(.086,.068,.075)*(.04+cloud+.23*q.y);
 vec3 flame=tint*(.07+1.96*sq(fire))+vec3(1.5,.68,.113)*sq(hot);
 col=mix(soot,flame,smoothstep(.06,.47,fire));
 opacity=edge*floorFade*.94*(1.-smoothstep(.46,.92,life));
 `,
    functions: impact + billow,
    segments: 1,
    vertex: `
 // Off-axis lobes roll over the rim. Inner lobes fold back in as they rise.
 float a=2.4*id;
 float inner=smoothstep(.43,.89,seed.x);
 float start=1.015+.067*seed.z+.093*inner;
 life=sat((p-start)*(.94+.39*seed.y));
 float push=1.-pow(1.-life,5.);
 float rollAngle=life*4.62;
 float r=pitRadius()*((.18+.72*push)*(1.-.65*inner)+.13*sin(rollAngle));
 float rise=(.36+.71*seed.z+1.24*inner)*(.62+mass*.84);
 float h=.095+rise*(1.-pow(1.-life,3.26))+.19*sin(rollAngle);
 vec2 radial=polar(a+.21*life);
 pos=vec3(r*radial.x+.12*push,h,r*radial.y);
 float size=(.38+.34*seed.y+.21*inner)*(.67+mass*.79);
 size*=smoothstep(.0,.14,life)*(1.-.38*life);
 turn=(cos(a)<0.?-1.:1.)*(rollAngle+seed.y);
 pos+=vec3((2.*uv-1.)*size*vec2(1.17-.31*life,.91+.32*life),0.)*facing;
 `,
  });

  fx.flare({
    during: [0.98, 1.45],
    fragment: `
 float snap=pulse(.98,.999,1.032,1.113);
 float hot=pulse(1.023,1.084,1.17,1.45);
 col=vec3(1.51,1.24,.81)*snap+tint*1.97*hot;
 opacity=(glint(q)*snap+1.3*bell(r,.34)*snap+.73*bell(r,.39)*(snap+.58*hot))*flashScale*smoothstep(.01,.33,point3.y);
 `,
    vertex: `
 pos.y=.12+mass*.8;pos+=vec3(0.,0.,mass*2.2)*facing;
 radius=vec2(3.6,2.1)*(.59+mass);
 `,
  });
  fx.flare({
    during: [0, 1.58],
    fragment: `col=tint*1.17;opacity=.43*bell(r,.43)*pulse(0.,.34,1.09,1.58)*smoothstep(.0,.24,point3.y);`,
    functions: flight,
    vertex: `pos=center();pos.y=max(pos.y,.02);radius=vec2(mass*2.74+sinceHit()*.28);`,
  });
  fx.strip({
    during: [0, 1.32],
    count: 146,
    fragment: `col=tint*2.5+vec3(.8,.52,.08);opacity=bell(length(st*2.-1.),.56);`,
    functions: flight,
    segments: 1,
    vertex: `
 float age=fract(p*1.8+seed.z);
 float u=max(0.,1.-p/.98);
 vec2 radial=polar(id*2.4+.36*age);
 float spread=mass*(1.08+.26*seed.x+age*(.24+seed.y));
 vec3 offset=vec3(radial.x,.46*radial.x,radial.y);
 vec3 trail=path(u+tail*age*(.11+.19*seed.x))-path(u);
 pos=center()+trail+spread*offset;
 vec2 dir=(mat3(modelViewMatrix)*(trail+offset*age*mass)).xy;
 dir*=inversesqrt(max(dot(dir,dir),.0001));
 vec2 q=(uv*2.-1.)*vec2(.017,.026+.047*seed.y);
 q=mat2(dir.y,-dir.x,dir.x,dir.y)*q;
 pos+=vec3(q,0.)*facing*smoothstep(0.,.09,age)*(1.-age)*pulse(0.,.35,.99,1.32);`,
  });
  fx.layer({
    during: [1.03, 1.8],
    blend: "solid",
    count: 109,
    fragment: `
 vec3 n=normalize(cross(dFdx(point3),dFdy(point3)));
 float hot=sat(.23-.71*dot(n.xz,normalize(point3.xz))-.5*n.y);
 col=vec3(.043,.021,.026)+tint*sq(hot)*2.2*(1.-smoothstep(1.24,1.71,p));
 `,
    functions: impact,
    geometry: new THREE.IcosahedronGeometry(1),
    vertex: `
 float age=sat((p-1.03-seed.z*.067)/(.31+.39*seed.y));
 float radius=blastRadius()*(.24+.84*seed.z);
 float a=id*2.4;
 float size=(.014+.048*sq(seed.x))*smoothstep(0.,.067,age)*(1.-smoothstep(.76,1.,age));
 pos*=vec3(size,size*.63,size*1.22);
 pos.xy=spin(id+age*9.)*pos.xy;
 pos.xz=spin(a)*pos.xz+polar(a)*radius*(.22+.78*(1.-sq(1.-age)));
 pos.y+=.04+age*(1.-age)*(.54+2.31*seed.y)*ejecta;
 `,
  });

  fx.strip({
    during: [1, 2.5],
    count: 87,
    fragment: `col=tint*2.+vec3(1.4,.79,.24)*sq(st.x);
 opacity=st.x*(1.-smoothstep(.93,1.,st.x))*pulse(1.,1.1,1.48,1.96);`,
    segments: 10,
    vertex: `
 float u=sat((p-1.-seed.z*.09)*(.78+.84*seed.x));
 float age=u-(.07+.072*seed.y)*(1.-uv.x)*sin(3.14159*u);
 float a=id*2.4;
 vec2 travel=polar(a)*shock*(.47+seed.z);
 float lift=(1.7+6.*seed.y)*ejecta;
 pos=vec3(travel.x*age,.04+age*(1.-age)*lift,travel.y*age);
 vec3 velocity=vec3(travel.x,(1.-2.*age)*lift,travel.y);
 vec3 across=cross(velocity,eye-pos);
 across*=inversesqrt(max(dot(across,across),.0001));
 pos+=across*(uv.y-.5)*(.011+.012*seed.x)*uv.x;
 `,
  });
  fx.flare({
    during: [1, 2.5],
    count: 268,
    fragment: `col=tint*3.3+vec3(1.,.51,.1);opacity=bell(r,.58);`,
    vertex: `
 float a=id*2.4;
 float u=sat((p-1.-.17*seed.z)*(.78+seed.y*.89));
 float r=shock*(.14+seed.z*1.2)*(1.-pow(1.-u,3.4));
 pos=vec3(r*cos(a),.08+u*(1.-u)*(.64+7.7*seed.x)*ejecta,r*sin(a));
 radius=vec2(.01+.013*seed.y)*sin(3.14159*sqrt(u));
 `,
  });

  fx.layer({
    during: [0, 1.16],
    blend: "solid",
    count: 36,
    fragment: `
 vec3 n=normalize(cross(dFdx(point3),dFdy(point3)));
 col=vec3(.041,.018,.025)*(.25+fbm(point3.xy*46.))+tint*(.042+(1.1+fbm(point3.xy*27.))*sq(max(0.,-n.y)));
 `,
    functions: flight,
    geometry: new THREE.IcosahedronGeometry(1),
    vertex: `
 float u=fract(p*(1.4+seed.y)+seed.x);
 float a=id*2.4;
 vec3 prior=path(max(0.,1.-p/.98)+u*tail*.24);
 pos*=vec3(.049,.087,.056)*(.29+seed.z)*sin(sqrt(u)*3.14159)*pulse(.0,.27,.98,1.14);
 pos.xy=spin(u*8.+a)*pos.xy;
 pos+=prior+vec3(cos(a),.48*cos(a),sin(a))*mass*(1.+.9*u);
 `,
  });

  return fx.effect;
};
