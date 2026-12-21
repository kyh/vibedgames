import * as THREE from "three";

import { mod, smooth } from "../core/math.ts";
import { uniforms } from "./materials.ts";

const fragment = `
  varying vec3 ray;
  uniform float clock;
  uniform float sortie;
  uniform vec4 wx;
  uniform vec3 flashDir;
  float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .103, .0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float s = 0., a = .55;
    for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.07 + vec2(17.1, 3.7); a *= .5; }
    return s;
  }
  float stars(vec2 screen, float f) {
    vec2 p = screen * f, cell = floor(p);
    float chance = hash(cell);
    vec2 shift = .27 + .46 * vec2(hash(cell + 57.), hash(cell - 32.));
    float radius = distance(fract(p), shift);
    return smoothstep(.895, .999, chance) * (1. - smoothstep(.01, .096, radius)) * (.74 + .26 * cos(clock * 1.7 + chance * 979.));
  }
  vec2 cloudAt(float az, float alt) {
    float u = az * 2.4 - clock * .0024;
    float band = smoothstep(-.06, .05, alt) * (1. - smoothstep(.18, .46, alt));
    vec2 q = vec2(u * 1.3, alt * 7.5);
    float base = fbm(q * vec2(1., 1.6) + vec2(0., -1.2));
    float puffs = fbm(q * 2.3 + vec2(base * 1.7, 0.));
    float d = (base * .75 + puffs * .45) - .62 + band * .42 - smoothstep(.12, .4, alt) * .25;
    float mass = smoothstep(0., .14, d) * smoothstep(-.06, .02, alt);
    float lit = clamp(.35 + (fbm(q * 2.3 + vec2(base * 1.7 + .08, .12)) - puffs) * 5.5 + alt * 2.2, 0., 1.);
    return vec2(mass, lit);
  }
  void main() {
    vec3 n = normalize(ray);
    float az = atan(n.x, -n.z), alt = asin(n.y);
    vec3 sun = normalize(vec3(mix(.031, -.49, sortie), mix(.112, .239, sortie) - wx.x * mix(.049, .137, sortie) + wx.y * mix(.012, .047, sortie), -1.));
    float d = length(n - sun);
    float a = atan(n.y - sun.y, n.x - sun.x);
    float spread = .63 + .37 * smoothstep(-.4, .89, .69 * sin(a * 23. + .219) + .35 * sin(a * 41.));
    float elev = alt + .113 + (1. - sortie) * .204;
    vec3 col = mix(vec3(1., .546, .332), vec3(1., .81, .494), smoothstep(.025, .238, elev));
    col = mix(col, vec3(.193, .706, .861), smoothstep(.158, .451, elev));
    col = mix(col, vec3(.055, .278, .598), smoothstep(.297, .815, elev));
    col = mix(col, vec3(.04, .09, .256), smoothstep(.63, 1.31, elev));
    vec2 cloud = cloudAt(az, alt);
    vec3 sunset = mix(vec3(1., .406, .237), vec3(1., .706, .356), smoothstep(-.054, .072, alt));
    sunset = mix(sunset, vec3(.871, .284, .395), smoothstep(.058, .24, alt));
    sunset = mix(sunset, vec3(.356, .158, .494), smoothstep(.176, .55, alt));
    sunset = mix(sunset, vec3(.055, .069, .251), smoothstep(.427, 1.16, alt));
    col = mix(col, sunset, wx.x);
    vec3 midnight = mix(vec3(.183, .388, .562), vec3(.021, .102, .284), smoothstep(-.056, .356, alt));
    midnight = mix(midnight, vec3(.011, .017, .112), smoothstep(.246, .903, alt));
    float neb = .5 + .5 * sin(3. * az + alt * 4. + sin(az * 9.7 + alt * 5.));
    midnight += vec3(.101, .027, .148) * neb * smoothstep(.24, .69, alt);
    col = mix(col, midnight, wx.y);
    col = mix(col, vec3(.131, .164, .301) + vec3(.145, .188, .211) * (1. - smoothstep(0., .53, alt)), wx.z * .76);
    if (wx.y > .005 && alt > -.1) {
      float st = stars(vec2(az, alt), 37.) + .52 * stars(vec2(az, alt) + .73, 69.);
      col += vec3(.81, .978, 1.) * st * wx.y * (1. - wx.z) * smoothstep(-.02, .12, alt) * (1. - cloud.x);
    }
    float value = cloud.y;
    vec3 day = mix(vec3(.98, .69, .58), vec3(1., .96, .86), smoothstep(.35, .8, value));
    day = mix(vec3(.62, .55, .74), day, smoothstep(.12, .42, value));
    vec3 peach = mix(vec3(.235, .108, .338), vec3(.863, .235, .282), smoothstep(.211, .844, value));
    peach = mix(peach, vec3(1., .716, .323), smoothstep(.751, .998, value));
    vec3 bank = mix(day, peach, wx.x);
    vec3 moon = mix(vec3(.036, .061, .194), vec3(.194, .274, .538), smoothstep(.27, .911, value));
    moon = mix(moon, vec3(.356, .697, .82), smoothstep(.855, 1., value) * (.27 + .66 * exp(-1.8 * d)));
    bank = mix(bank, moon, wx.y);
    bank = mix(bank, mix(vec3(.114, .129, .235), vec3(.532, .583, .728), pow(value, 2.84)), wx.z * .938);
    float r = .055 + .018 * sortie;
    float halo = exp(-max(d - r, 0.) * 9.);
    vec3 glowC = mix(vec3(1., .665, .245), vec3(1., .415, .138), wx.x);
    vec3 sunlight = glowC * (.372 * halo + .116 * exp(-d * 3.) + .22 * spread * exp(-d * 2.67));
    float sunlit = (1. - wx.y) * (1. - wx.z);
    float disc = 1. - smoothstep(r - .001, r + .001, d);
    col = mix(col, vec3(1., .992, .811), disc * sunlit);
    if (wx.y > .001) {
      vec2 v = vec2((n.x - sun.x) * 1.076, n.y - sun.y) / r;
      float shadow = 1. - smoothstep(.739, .764, length(v - vec2(.303, .218)));
      float craters = .16 * (1. - smoothstep(.108, .129, length(v - vec2(-.56, .07)))) + .24 * (1. - smoothstep(.18, .202, length(v - vec2(-.172, -.56))));
      vec3 moonC = mix(vec3(.925, 1., 1.) - craters * vec3(.69, .37, .214), vec3(.128, .327, .571), shadow);
      col += vec3(.07, .418, .631) * (.56 * halo + .066 * spread) * (1. - wx.z * .74) * wx.y;
      col = mix(col, moonC, disc * wx.y * (1. - .94 * wx.z));
    }
    col = mix(col, bank, cloud.x * (1. - .85 * disc));
    col += sunlight * sunlit * (1. - .55 * cloud.x);
    vec3 edge = mix(vec3(.963, .616, .411), vec3(.999, .399, .267), wx.x);
    edge = mix(edge, vec3(.183, .394, .556), wx.y);
    edge = mix(edge, vec3(.313, .363, .499), wx.z);
    col = mix(col, edge, 1. - smoothstep(-.102, -.031, alt));
    float arc = max(0., dot(n, flashDir));
    col += wx.w * vec3(.417, .626, .89) * (.148 + .884 * pow(arc, 21.));
    gl_FragColor = vec4(col, 1.);
  }
`;

export const createSky = () => {
  const sortie = { value: 0 };

  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(3900, 48, 32),
    new THREE.ShaderMaterial({
      depthWrite: false,
      fragmentShader: fragment,
      side: THREE.BackSide,
      uniforms: {
        clock: uniforms.clock,
        flashDir: uniforms.flashDir,
        sortie,
        wx: uniforms.climate,
      },
      vertexShader: `
        varying vec3 ray;
        void main() { ray = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    }),
  );

  mesh.renderOrder = -30;
  mesh.frustumCulled = false;

  return { mesh, sortie };
};

export const SKY_MODES = ["AUTO SKY", "SUNSET", "STORM", "NIGHT", "DAY"] as const;

export interface Weather {
  dusk: number;
  night: number;
  storm: number;
  flash: number;
  index: number;
}

/** Auto sky follows the raid: day into dusk, then a night storm over the airship, clearing at the core. */
export const weatherFor = (
  mode: number,
  live: boolean,
  stage: number,
  stageAge: number,
  clock: number,
  t: number,
  reduced: boolean,
) => {
  let dusk = 0;
  let night = 0;
  let storm = 0;

  if (mode === 0 && live) {
    const fade = smooth(0, 5, stageAge);

    if (stage === 0) {
      dusk = smooth(6, 38, clock) * 0.93;
    } else if (stage === 1) {
      dusk = Math.max(0.6, fade);
      night = 0.32 * smooth(6, 19, stageAge);
    } else if (stage === 2) {
      dusk = 1 - fade;
      night = 0.32 + 0.68 * fade;
      storm = smooth(0.45, 4.2, stageAge);
    } else {
      night = 1;
      storm = 1 - smooth(0.02, 5.5, stageAge);
    }
  } else if (mode === 1) {
    dusk = 1;
  } else if (mode === 2) {
    night = 1;
    storm = 1;
  } else if (mode === 3) {
    night = 1;
  }

  const index = Math.floor(t / 5.734);
  const phase = mod(t, 5.734);
  const flash = reduced ? 0 : storm * smooth(0.41, 0.54, phase) * (1 - smooth(0.57, 1.03, phase));

  return { dusk, flash, index, night, storm } satisfies Weather;
};
