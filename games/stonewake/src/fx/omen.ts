import * as T from "three";
import { bladeSpot, reach, strikesIn } from "../abilities.ts";
import { heroes } from "../heroes.ts";
import type { Point, Zone } from "../state.ts";
import { glow } from "./glow.ts";
import { card } from "./swarm.ts";
import type { Stage } from "./types.ts";

const MARGIN = 1.3;

const VERTEX = `
attribute vec4 a0,a1,a2; // place way | radius length left strength | color, metres the front has run
varying vec2 vAt,vSpot;
varying vec4 vArea,vTone;
void main(){
  float half_=a1.y*.5;
  vAt=position.xy*vec2(a1.x+${MARGIN},(a1.y>0.?half_:a1.x)+${MARGIN});
  vec2 along=a0.zw,across=vec2(a0.w,-a0.z);
  vSpot=a0.xy+across*vAt.x+along*(vAt.y+half_);
  vArea=a1;
  vTone=a2;
  gl_Position=projectionMatrix*viewMatrix*vec4(vSpot.x,.04,vSpot.y,1.);
}`;

const FRAGMENT = `
uniform sampler2D noise;
uniform float ground;
varying vec2 vAt,vSpot;
varying vec4 vArea,vTone;
float stroke(float d,float w,float soft){return 1.-ramp(w-soft,w+soft,abs(d));}
void main(){
  float radius=vArea.x,half_=vArea.y*.5,left_=vArea.z,strong=vArea.w;
  float soft=max(length(fwidth(vSpot))*.6,.004);
  vec2 box=abs(vAt)-vec2(radius,half_);
  float d=half_>0.?length(max(box,0.))+min(max(box.x,box.y),0.):length(vAt)-radius;
  float press=.75+.5*texture2D(noise,vSpot*.11).r;
  float wide=mix(.022,.05,strong)*press;
  // Dark outside and light inside, so one of the two stands out on any floor.
  float ink=stroke(d-wide*.9,max(wide,soft),soft);
  float lit=stroke(d+wide*.7,max(wide*.62,soft*.8),soft);
  // A hair line closes in on the edge and meets it as the blow falls.
  float gap=left_*${(MARGIN - 0.3).toFixed(2)};
  float closing=stroke(d-gap,max(.016,soft*.7),soft)*ramp(.04,.16,gap);
  float shade=ramp(-.7,0.,d)*(1.-ramp(-soft,soft,d));
  // Where the front of a lane has passed, the danger has too.
  float run=vAt.y+half_,ahead=half_>0.?mix(.16,1.,ramp(vTone.w-.5,vTone.w+.3,run)):1.;
  float whole=ahead*ramp(ground+.05,ground-.1,length(vSpot))*mix(.45,1.,strong);
  float dark=max(max(ink*.92,closing*.7),shade*.3)*whole;
  float bright=max(lit,closing*.25)*whole;
  float alpha=max(dark,bright);
  if(alpha<.004)discard;
  vec3 light=vTone.rgb*mix(.9,1.5+.9*ramp(.35,0.,left_),strong);
  gl_FragColor=vec4(light*bright+vec3(.012,.008,.014)*dark*(1.-bright),alpha);
}`;

const CAPACITY = 64;
const BLADES = [0, 1, 2, 3, 4, 5];
const bladeFalls = (k: number) => 0.4 + 0.16 * k;

const secondsBetween = new Map([
  ["blizzard", 0.5],
  ["daybreak", 0.5],
  ["ravens", 0.22],
]);

const deepened = (color: number) => {
  const tone = new T.Color(color);
  const top = Math.max(tone.r, tone.g, tone.b);

  return tone.setRGB((tone.r / top) ** 1.7, (tone.g / top) ** 1.7, (tone.b / top) ** 1.7);
};

const tones = new Map(
  heroes.flatMap(({ spells }) => spells).map(({ color, kind }) => [kind, deepened(color)]),
);

const pale = new T.Color(1, 1, 1);

const makeMarks = (stage: Stage) => {
  const data = new Float32Array(CAPACITY * 12);
  const buffer = new T.InstancedInterleavedBuffer(data, 12, 1).setUsage(T.DynamicDrawUsage);
  const geometry = new T.InstancedBufferGeometry();
  const form = card();
  geometry.setIndex(form.index);
  geometry.setAttribute("position", form.getAttribute("position"));

  for (const i of [0, 1, 2]) {
    geometry.setAttribute(`a${i}`, new T.InterleavedBufferAttribute(buffer, 4, i * 4));
  }

  geometry.instanceCount = 0;

  const object = new T.Mesh(
    geometry,
    glow({
      fragmentShader: FRAGMENT,
      uniforms: { ground: stage.ground, noise: stage.uniforms.noise },
      vertexShader: VERTEX,
    }),
  );

  object.frustumCulled = false;
  object.renderOrder = 6.5;
  object.visible = false;
  let used = 0;

  const show = () => {
    geometry.instanceCount = used;
    object.visible = used > 0;
    buffer.needsUpdate = used > 0;
  };

  return {
    object,
    clear: () => {
      used = 0;
      show();
    },
    draw: (
      { fx, fz, kind }: Zone,
      { left, length = 0, passed = 0, radius, strong, x, z }: Mark,
    ) => {
      if (used >= CAPACITY) {
        return;
      }

      const from = used * 12;
      const tone = tones.get(kind) ?? pale;
      data[from] = x;
      data[from + 1] = z;
      data[from + 2] = fx;
      data[from + 3] = fz;
      data[from + 4] = radius;
      data[from + 5] = length;
      data[from + 6] = Math.min(1, left);
      data[from + 7] = strong;
      data[from + 8] = tone.r;
      data[from + 9] = tone.g;
      data[from + 10] = tone.b;
      data[from + 11] = passed;
      used += 1;
    },
    rest: () => {
      used = 0;
    },
    show,
    update: () => {
      object.visible = used > 0;
    },
  };
};

interface Mark extends Point {
  radius: number;
  length?: number;
  passed?: number;
  left: number;
  strong: number;
}

/**
 * The true edge of every area that is about to strike: a thin line, dark outside and lit inside in the
 * spell's color, on which a hair line closes until the blow falls. Call `update` once a frame. `me` is
 * the seat this screen follows, whose own areas are drawn faintly.
 */
export const createOmens = (stage: Stage) => {
  const marks = stage.share("omens", makeMarks);

  const mark = (zone: Zone, strong: number) => {
    const { duration, kind, length, life, radius, x, z } = zone;
    const left = life / duration;

    if (kind === "sunlance") {
      return;
    }

    if (length > 0) {
      const passed = reach(zone);
      const storm = kind === "cyclone";
      marks.draw(zone, { left, length, passed, radius, strong: strong * (storm ? 0.5 : 1), x, z });

      if (storm) {
        const eye = { x: x + zone.fx * passed, z: z + zone.fz * passed };
        marks.draw(zone, { ...eye, left: 0, radius, strong });
      }
    } else if (kind === "bladefall") {
      for (const k of BLADES) {
        const wait = bladeFalls(k) - (duration - life);

        if (wait > 0) {
          const wide = k === 5 ? 2.1 : 1.6;
          marks.draw(zone, {
            ...bladeSpot(zone, k),
            left: wait / 0.5,
            radius: wide,
            strong: strong * T.MathUtils.clamp(1.6 - wait * 2.2, 0.15, 1),
          });
        }
      }
    } else {
      const every = secondsBetween.get(kind) ?? 0;
      const wait = strikesIn(zone, zone);

      if (wait !== undefined) {
        const wide = kind === "ravens" ? radius + 0.35 : radius;
        marks.draw(zone, { left: every > 0 ? wait / every : left, radius: wide, strong, x, z });
      }
    }
  };

  return {
    update: (zones: readonly Zone[], me: number, dt: number) => {
      marks.rest();

      for (const zone of zones) {
        const fresh = Math.min(1, (zone.duration - zone.life + dt) / 0.1);
        mark(zone, (zone.i === me ? 0.25 : 1) * fresh);
      }

      marks.show();
    },
    clear: marks.clear,
  };
};
