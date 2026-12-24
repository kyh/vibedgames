import * as THREE from "three";

export const uniforms = {
  climate: { value: new THREE.Vector4() },
  clock: { value: 0 },
  fade: { value: 0 },
  sight: { value: new THREE.Vector4() },
  flashDir: { value: new THREE.Vector3(-0.5, 0.16, -1).normalize() },
  inkScale: { value: 1 },
  screen: { value: new THREE.Vector2(1, 1) },
};

export const KIND = { flat: 1, glass: 3, glow: 4, metal: 0, puff: 2 } as const;

const haze = `
  uniform vec4 wx;
  vec3 hazeTo(vec3 c, float z, float cap) {
    float density = min(cap, 1. - exp(-max(z - 70., 0.) * .00084));
    vec3 day = mix(vec3(.42, .47, .66), vec3(.8, .85, .9), smoothstep(600., 1950., z));
    vec3 dusk = mix(vec3(.45, .25, .5), vec3(1., .42, .3), smoothstep(500., 1800., z));
    vec3 night = mix(vec3(.11, .19, .39), vec3(.2, .42, .57), smoothstep(280., 1650., z));
    vec3 storm = vec3(.3, .35, .36) + wx.w * vec3(.21, .28, .45);
    vec3 far = mix(day, dusk, wx.x);
    far = mix(far, night, wx.y);
    far = mix(far, storm, wx.z);
    return mix(c, far, density);
  }
  vec3 haze(vec3 c, float z) { return hazeTo(c, z, 1.); }
  float dots(float size) {
    vec2 cell = fract(mat2(.866, .5, -.5, .866) * gl_FragCoord.xy / size) - .5;
    return 1. - smoothstep(.15, .3, length(cell));
  }
`;

const sightChunk = `
  uniform float fade;
  uniform vec4 sight;
  void clearSight(vec3 rel) {
    float cut = (fade - length(rel)) / 5.;
    if (sight.w > .5) {
      float len = length(sight.xyz);
      float t = dot(rel, sight.xyz) / len;
      float reach = len - 1.5;
      if (t > 0. && t < reach) {
        float off = length(rel - sight.xyz * (t / len));
        float wide = .8 + 6.4 * t / len;
        cut = max(cut, min((wide - off) / 1.6, (reach - t) / 2.5));
      }
    }
    if (cut <= 0.) return;
    vec2 q = mod(floor(gl_FragCoord.xy), 4.);
    if (fract(q.x * .25 + q.y * .5625 + q.x * q.y * .0625) < cut) discard;
  }
`;

const celVertex = `
  attribute vec3 paint;
  attribute float kind;
  varying vec3 vPaint;
  varying vec3 vNormal;
  varying float vKind;
  varying float vDist;
  varying vec3 vEye;
  #include <common>
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.);
    vec4 view = viewMatrix * world;
    vPaint = paint;
    vKind = kind;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vEye = cameraPosition - world.xyz;
    vDist = length(view.xyz);
    gl_Position = projectionMatrix * view;
  }
`;

const celFragment = `
  uniform float inkScale;
  varying vec3 vPaint;
  varying vec3 vNormal;
  varying float vKind;
  varying float vDist;
  varying vec3 vEye;
  ${haze}
  ${sightChunk}
  void main() {
    clearSight(-vEye);
    vec3 n = normalize(vNormal + vec3(1e-6));
    vec3 sun = normalize(mix(vec3(-.56, .8, .52), vec3(-.64, .72, -.4), smoothstep(40., 140., vDist)));
    float v = dot(n, sun);
    vec3 base = vPaint;
    float tone = dots(4.4 * inkScale) * (1. - smoothstep(35., 430., vDist));
    vec3 shade = base * vec3(.46, .35, .5) + vec3(.045, .05, .13);
    vec3 warm = base * vec3(1.1, .97, .84) + vec3(.09, .055, .012);
    vec3 color = v < -.2 ? shade * (1. - .25 * tone) : v < .38 ? mix(shade, base, .6) : warm;
    vec3 eye = normalize(vEye);
    float facing = abs(dot(n, eye));
    if (vKind < .5) {
      float rim = 1. - facing;
      float key = smoothstep(.55, .97, dot(n, normalize(vec3(-.3, .8, -.66))));
      float gloss = dot(n, normalize(eye + vec3(-.4, .78, -.48)));
      float spec = (smoothstep(.946, .958, gloss) + .7 * smoothstep(.985, .993, gloss)) * (1. - smoothstep(55., 270., vDist));
      float steel = 1. - smoothstep(.09, .24, max(base.r, base.g) - base.b);
      float close = 1. - smoothstep(14., 75., vDist);
      float top = step(.78, n.y);
      color += vec3(.18, .22, .31) * steel * (.5 * top + .25) * close;
      color = mix(color, vec3(.093, .089, .19), .13 * smoothstep(.07, .85, -n.y));
      color += vec3(.53, .83, .98) * smoothstep(.85, .97, rim) * (.075 + .11 * steel);
      color += vec3(1., .83, .46) * (smoothstep(.53, .95, rim) * key * .72 + spec * (.09 + .17 * steel));
      color += vec3(.24, .55, .86) * .11 * steel * max(n.y, 0.);
      color = mix(color, vec3(1., .78, .43), smoothstep(.82, .985, rim) * (.54 + .32 * key) * close);
    } else if (vKind < 1.5) {
      color = base;
    } else if (vKind < 2.5) {
      vec3 warm = v < -.32 ? vec3(.43, .35, .52) - .045 * tone
        : v < -.09 ? vec3(.79, .47, .5)
        : v < .25 ? vec3(1., .65, .43)
        : v < .57 ? vec3(1., .87, .64) : vec3(1., .98, .87);
      vec3 cool = v < -.32 ? vec3(.5, .52, .7) - .045 * tone
        : v < -.09 ? vec3(.72, .74, .88)
        : v < .25 ? vec3(.9, .9, .96)
        : v < .57 ? vec3(.99, .98, .98) : vec3(1.);
      vec3 grey = v < -.32 ? vec3(.2, .23, .26) - .03 * tone
        : v < -.09 ? vec3(.3, .34, .36)
        : v < .25 ? vec3(.4, .44, .45)
        : v < .57 ? vec3(.5, .54, .55) : vec3(.6, .64, .64);
      color = mix(mix(cool, warm, wx.x), grey, wx.z);
      color = mix(color, vec3(1., .93, .7), smoothstep(.77, .99, 1. - facing) * .43);
    } else if (vKind < 3.5) {
      float shine = dot(n, normalize(vec3(-.27, .82, -.5)));
      color = v < -.13 ? base * .6 : v < .47 ? base : mix(base, vec3(.21, .69, .86), .55);
      if (shine > .89 || (n.y > .69 && n.y < .76)) color = vec3(.59, .94, 1.);
    } else {
      color = base + vec3(.03);
    }
    float z = vKind > 1.5 && vKind < 2.5 ? vDist * .32 : vKind > 3.5 ? vDist * .43 : vDist;
    if (vKind < 3.5) {
      float hero = 1. - smoothstep(30., 126., vDist);
      float q = max(0., dot(n, normalize(vec3(-.56, .51, -.67))));
      float glint = (.48 + .52 * q) * pow(1. - facing, 2.);
      color = mix(color, color * mix(vec3(.74, .58, .82), vec3(1.2, .88, .74), smoothstep(-.25, .45, v)) + vec3(.031, .008, .041) + vec3(.35, .17, .078) * (q * .38 + glint), wx.x);
      vec3 dark = color * mix(vec3(.29, .4, .64), vec3(.76, .8, .97), hero);
      dark += vec3(.089, .34, .56) * (q * .39 + glint * .93) + vec3(.013, .018, .062);
      float lamp = step(.85, base.r) * step(.52, base.g) * (1. - step(.405, base.b));
      dark = mix(dark, color * .85, lamp * .39);
      color = mix(color, dark, wx.y);
      color += wx.w * vec3(.27, .4, .53) * (.24 + .76 * max(n.y, 0.));
    }
    gl_FragColor = vec4(hazeTo(color, z, vKind < 1.5 ? .64 : 1.), 1.);
  }
`;

export const celMaterial = new THREE.ShaderMaterial({
  fragmentShader: celFragment,
  side: THREE.DoubleSide,
  uniforms: {
    fade: uniforms.fade,
    inkScale: uniforms.inkScale,
    sight: uniforms.sight,
    wx: uniforms.climate,
  },
  vertexShader: celVertex,
});

const inkVertex = `
  attribute vec3 rim;
  varying float vDist;
  varying vec3 vRel;
  uniform vec2 screen;
  uniform float inkScale;
  uniform float weight;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.);
    vDist = length(view.xyz);
    vRel = (modelMatrix * vec4(position, 1.)).xyz - cameraPosition;
    vec4 clip = projectionMatrix * view;
    vec3 dir3 = normalMatrix * rim;
    vec2 dir = dir3.xy - dir3.z * view.xy / min(-.1, view.z);
    vec2 n = dir / max(length(dir), .001);
    float width = weight * inkScale * clamp(1.11 - .13 * log2(1. + vDist * .026), .5, 1.);
    clip.xy += 2. * n * width * clip.w / screen;
    clip.z += .000016 * clip.w;
    gl_Position = clip;
  }
`;

const inkFragment = `
  varying float vDist;
  varying vec3 vRel;
  uniform vec3 inkColor;
  ${haze}
  ${sightChunk}
  void main() {
    clearSight(vRel);
    gl_FragColor = vec4(hazeTo(inkColor, vDist, .7), 1.);
  }
`;

const makeInk = (color: number, weight: number) =>
  new THREE.ShaderMaterial({
    fragmentShader: inkFragment,
    side: THREE.BackSide,
    uniforms: {
      fade: uniforms.fade,
      sight: uniforms.sight,
      inkColor: { value: new THREE.Color(color) },
      inkScale: uniforms.inkScale,
      screen: uniforms.screen,
      weight: { value: weight },
      wx: uniforms.climate,
    },
    vertexShader: inkVertex,
  });

export const ink = {
  airframe: makeInk(0x1a_14_29, 2.45),
  cloud: makeInk(0xd2_76_58, 1.2),
  fine: makeInk(0x30_20_31, 1.35),
  line: makeInk(0x19_17_2b, 2.15),
};

export type InkMaterial = THREE.ShaderMaterial;

export const hazeChunk = haze;

const glowCanvas = () => {
  const el = document.createElement("canvas");
  el.width = 128;
  el.height = 128;
  const g = el.getContext("2d");

  if (g) {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);

    for (const [p, a] of [
      [0, 1],
      [0.21, 0.8],
      [0.43, 0.28],
      [0.72, 0.077],
      [1, 0],
    ] as const) {
      grad.addColorStop(p, `rgba(255,255,255,${a})`);
    }

    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }

  return new THREE.CanvasTexture(el);
};

let glowTexture: THREE.CanvasTexture | null = null;

let puffTexture: THREE.Texture | null = null;

const puffCanvas = () => {
  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");

  if (g) {
    const lobes = [
      [64, 74, 36, 150],
      [42, 72, 22, 170],
      [86, 72, 21, 165],
      [55, 52, 25, 215],
      [78, 55, 20, 235],
      [64, 40, 16, 250],
    ] as const;

    g.filter = "blur(1px)";
    g.fillStyle = "rgb(34,30,44)";

    for (const [x, y, r] of lobes) {
      g.beginPath();
      g.arc(x, y, r + 4, 0, Math.PI * 2);
      g.fill();
    }

    for (const [x, y, r, v] of lobes) {
      const grad = g.createRadialGradient(x - r * 0.25, y - r * 0.4, r * 0.1, x, y, r);
      grad.addColorStop(0, `rgb(${v},${v},${v})`);
      grad.addColorStop(1, `rgb(${v - 70},${v - 70},${v - 70})`);
      g.fillStyle = grad;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  return tex;
};

/** A soft painted smoke puff, light on top: multiply by an instance colour. */
export const puffMap = () => {
  puffTexture ??= puffCanvas();

  return puffTexture;
};

export const glowMap = () => {
  glowTexture ??= glowCanvas();

  return glowTexture;
};

export const glow = (parent: THREE.Object3D, color: number, size: number, opacity = 0.75) => {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      blending: THREE.AdditiveBlending,
      color,
      depthWrite: false,
      map: glowMap(),
      opacity,
    }),
  );

  sprite.scale.setScalar(size);
  parent.add(sprite);

  return sprite;
};

/** A copy with its own fade radius, so one part can dissolve on its own when the camera is close. */
export const ownFade = (material: THREE.ShaderMaterial, fade: { value: number }) => {
  if (!("fade" in material.uniforms)) {
    return material;
  }

  const made = material.clone();
  made.uniforms = { ...material.uniforms, fade };

  return made;
};

const steadyCopies = new Map<THREE.ShaderMaterial, THREE.ShaderMaterial>();

/** The same look without the sight fade, for planes that must never dissolve. */
export const steady = (material: THREE.ShaderMaterial) => {
  if (!("sight" in material.uniforms)) {
    return material;
  }

  let copy = steadyCopies.get(material);

  if (!copy) {
    const made = material.clone();
    made.uniforms = {
      ...material.uniforms,
      fade: { value: 0 },
      sight: { value: new THREE.Vector4() },
    };
    steadyCopies.set(material, made);
    copy = made;
  }

  return copy;
};
