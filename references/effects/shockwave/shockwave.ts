import * as THREE from "three";
import { createLayers } from "../layers.ts";

export interface ShockwaveOptions {
  color?: THREE.ColorRepresentation;
  /** Match it to the ground. Default "#a3988a". */
  dust?: THREE.ColorRepresentation;
  /** 0 to 1: how strong the flash is. Pass 0 for players who ask for reduced motion or flashes. */
  flash?: number;
  /** How high the curtain of light stands, in metres. Default 0.55. */
  height?: number;
  /** Where the ring stops, in metres: draw it at the distance that really hurts. Default 3. */
  radius?: number;
}

const PUFFS = 40;

const front = /* glsl */ `
  float front(){return radius*(1.-pow(1.-sat(p/.42),3.2));}
  float fade(){return 1.-smoothstep(.26,.56,p);}
`;

/** A ring that races over the ground to an exact radius, with a curtain of light and dust behind it. */
export const createShockwave = (options: ShockwaveOptions = {}) => {
  const dust = new THREE.Color(options.dust ?? "#a3988a");

  const fx = createLayers({
    color: options.color ?? "#1f9dff",
    duration: 0.95,
    fields: {
      dustB: dust.b,
      dustG: dust.g,
      dustR: dust.r,
      height: options.height ?? 0.55,
      radius: options.radius ?? 3,
    },
    flash: options.flash,
  });

  fx.disk({
    during: [0, 0.56],
    fragment: `
      float far=r*radius*1.06;
      float torn=fbm(polar(angle)*5.+p*2.)-.5;
      float d=far-front()+.16*torn;
      float line=1.-smoothstep(.02,.07,abs(d));
      float wake=smoothstep(-1.15,0.,d)*step(d,0.);
      float streak=smoothstep(.45,.8,grain2(vec2(angle*22.,far*.7-p*5.)));
      col=mix(tint*1.1,vec3(1.5),line*(1.-smoothstep(.01,.035,abs(d+.02))));
      opacity=fade()*(line+wake*(.16+.5*streak));
    `,
    functions: front,
    vertex: `pos*=radius*1.06;pos.y=.03;`,
  });

  fx.strip({
    during: [0, 0.5],
    fragment: `
      float flame=fbm(vec2(st.x*42.,st.y*1.6-p*5.));
      float body=pow(1.-st.y,1.7)*smoothstep(.18,.62,flame+.35*(1.-st.y));
      col=mix(tint*1.1,vec3(1.4),pow(1.-st.y,9.));
      opacity=body*fade()*.95;
    `,
    functions: front,
    rows: 3,
    segments: 96,
    vertex: `
      float a=uv.x*tau;
      float tall=height*(.55+.75*grain2(vec2(cos(a),sin(a))*4.+3.))*pulse(0.,.09,.2,.5);
      pos=vec3(cos(a),0.,sin(a))*(front()+.18*uv.y);
      pos.y=.02+tall*uv.y;
    `,
  });

  fx.disk({
    during: [0, 0.2],
    fragment: `col=mix(tint,vec3(1.5),bell(r,.3));opacity=(1.-smoothstep(.02,.2,p))*bell(r,.45)*flashScale;`,
    vertex: `pos*=radius*.7;pos.y=.04;`,
  });

  fx.strip({
    blend: "glass",
    count: PUFFS,
    during: [0.04, 0.95],
    fragment: `
      vec2 q=st*2.-1.;
      float cloud=fbm(q*1.7+seed.xy*9.);
      float shape=1.-smoothstep(.42,.86,length(q)+.7*(cloud-.5));
      float age=sat((p-.04-.1*seed.z)/.75);
      col=vec3(dustR,dustG,dustB)*mix(.6,1.1,st.y+.3*(cloud-.5));
      opacity=shape*.5*smoothstep(0.,.14,age)*(1.-smoothstep(.3,1.,age));
    `,
    functions: front,
    segments: 1,
    vertex: `
      float age=sat((p-.04-.1*seed.z)/.75);
      float a=(id+seed.x)*tau/${PUFFS}.;
      float open=(.32+.26*seed.y)*(.5+.9*sqrt(age))*radius/3.;
      pos=vec3(cos(a),0.,sin(a))*radius*(.5+.46*(1.-pow(1.-age,3.4)));
      pos.y=open*.62+.24*age;
      pos+=vec3((uv*2.-1.)*open,0.)*facing;
    `,
  });

  return fx.effect;
};
