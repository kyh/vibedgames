import * as THREE from "three";
import { createLayers } from "../layers.ts";

export interface HitBurstOptions {
  color?: THREE.ColorRepresentation;
  /** 0 to 1: how strong the white flash is. Pass 0 for players who ask for reduced motion or flashes. */
  flash?: number;
  /** How far the sparks travel, in metres. Default 1.6. */
  reach?: number;
  /** 0 is a tight jet along the blow, 1 is every direction. Default 0.45. */
  spread?: number;
}

const SPARKS = 24;
const CHIPS = 9;

const flight = /* glsl */ `
  vec3 heading(){
    float around=seed.x*tau;
    float open=mix(.12,1.45,spread)*sqrt(seed.y);
    return vec3(cos(open),sin(open)*cos(around),sin(open)*sin(around));
  }
  float life(){return .2+.26*seed.z;}
  vec3 path(float age){
    float u=sat(age/life());
    float far=reach*(.45+.75*hash(vec2(id,7.)));
    return heading()*far*(1.-pow(1.-u,3.))-vec3(0.,2.6*age*age,0.);
  }
`;

/** Sparks thrown along the blow, a white star at the point of contact and a few chips that fall. */
export const createHitBurst = (options: HitBurstOptions = {}) => {
  const fx = createLayers({
    color: options.color ?? "#ff8a1c",
    duration: 0.62,
    fields: { reach: options.reach ?? 1.6, spread: options.spread ?? 0.45 },
    flash: options.flash,
  });

  fx.flare({
    during: [0, 0.1],
    functions: `float points(vec2 v){v=abs(v);return pow(v.x,.62)+pow(v.y,.62);}`,
    fragment: `
      float star=min(points(q),points(spin(.785)*q*1.55));
      col=mix(tint*1.15,vec3(1.7),step(star,.7));
      opacity=step(star,1.)*(1.-smoothstep(.055,.1,p))*2.*flashScale;
    `,
    vertex: `radius=vec2(.58)*(.72+.42*smoothstep(0.,.05,p));`,
  });

  fx.flare({
    during: [0, 0.2],
    fragment: `col=tint;opacity=.55*bell(r,.42)*(1.-smoothstep(.02,.2,p));`,
    vertex: `radius=vec2(1.15);`,
  });

  fx.strip({
    count: SPARKS,
    during: [0, 0.47],
    fragment: `
      float u=sat(p/life());
      float side=abs(st.y-.5)*2.;
      float heart=1.-smoothstep(.1,.5,side);
      col=mix(tint*1.1,vec3(1.6),heart*(1.-smoothstep(.1,.55,u)));
      opacity=1.5*smoothstep(0.,.55,st.x)*(1.-smoothstep(.75,1.,u))*pow(1.-side,1.2);
    `,
    functions: flight,
    segments: 8,
    vertex: `
      float u=sat(p/life());
      float tail=.085*(1.-u*.35);
      vec3 here=path(max(0.,p-tail*(1.-uv.x)));
      vec3 along=normalize(path(p+.004)-path(max(0.,p-.004))+1e-5);
      vec3 across=normalize(cross(along,eye-here)+1e-5);
      pos=here+across*(uv.y-.5)*(.06+.06*seed.y*seed.y)*uv.x*sqrt(1.-smoothstep(.72,1.,uv.x))*(1.-u*.7);
    `,
  });

  fx.layer({
    blend: "solid",
    count: CHIPS,
    fragment: `
      vec3 n=normalize(cross(dFdx(point3),dFdy(point3)));
      float lit=.35+.65*max(0.,dot(n,normalize(vec3(-.4,.85,.35))));
      col=mix(tint*.34,vec3(.2),.45)*lit+tint*1.8*exp(-p*13.);
    `,
    functions: flight,
    geometry: new THREE.TetrahedronGeometry(1),
    vertex: `
      vec3 way=heading();
      way.y=abs(way.y)+.35;
      float shrink=1.-smoothstep(.38,.6,p);
      pos.xy=spin(p*(9.+11.*seed.x))*pos.xy;
      pos.yz=spin(p*(7.+12.*seed.z))*pos.yz;
      pos=pos*(.028+.034*seed.y)*shrink+way*reach*(1.1+seed.x)*p-vec3(0.,5.4*p*p,0.);
    `,
  });

  return fx.effect;
};
