import * as T from "three";

const shards = 40;
const arcSteps = 24;

const vertexShader = `
uniform float age, twist, power, carry;
varying vec2 stroke;
varying float life, seed, kind;

float hash(float id) {
  return fract(sin(id * 7.138 + twist) * 4163.7);
}

void main() {
  float id = float(gl_InstanceID);
  stroke = position.xy;
  seed = hash(id);
  vec4 eye;
  float contact=smoothstep(6.,15.,-modelViewMatrix[3].z)*(1.-smoothstep(.09,.27,age));

  if (id < ${shards}.) {
    kind = 0.;
    bool chip = id >= 12.;
    float speed = hash(id + 51.);
    float angle = twist + id * 2.39996 + .36 * seed;
    vec3 dir = normalize(vec3(cos(angle), sin(angle) + .12, 2.2 * hash(id + 88.) - .5));
    life = min(1., age / ((chip ? .72 : .4) + .28 * seed));
    float travel = 1. - pow(1. - life, 3.);
    float reach = (chip ? 1.08 : .76) + .7 * speed;
    vec3 p = dir * (.16 + travel * reach) * power * (1.+.24*contact);
    p.z += power * travel * .26;
    p.y -= (chip ? .91 : .19) * life * life;
    eye = modelViewMatrix * vec4(p, 1.);

    vec3 tangent = mat3(modelViewMatrix) * dir;
    vec2 axis = tangent.xy - eye.xy * tangent.z / min(-.1, eye.z);
    float spin = atan(axis.y, axis.x + .00001);
    if (chip) spin += (seed - .5) * life * 13.;
    vec2 along = vec2(cos(spin), sin(spin));
    float width = chip ? .017 + .024 * speed : .046 + .052 * seed;
    float span = chip ? .045 + .085 * seed : (.22 + .19 * speed) * clamp(length(axis), .46, 1.);
    float taper = 1. - smoothstep(.13, 1., life);
    eye.xy += power * taper * (1.+.62*contact) * (along * stroke.x * span + vec2(-along.y, along.x) * stroke.y * width);
  } else if (id == ${shards}.) {
    kind = 1.;
    life = min(1., age * 2.95);
    eye = modelViewMatrix * vec4(0., 0., carry * life, 1.);
    eye.z += .34 + .18*contact;
    float turn = .25 + twist * .27;
    eye.xy += mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * stroke * power * (.48 + .61*contact - .21 * life);
  } else {
    kind = 2.;
    life = min(1., age * 1.67);
    float segment = id - ${shards + 1}.;
    float arc = floor(segment / ${arcSteps}.);
    float u = (mod(segment, ${arcSteps}.) + .5 + .5 * stroke.x) / ${arcSteps}.;
    float angle = twist + 2.0944 * arc + 1.76 * u + .59 * life;
    float width = (.077 - .015 * arc) * sin(3.14159 * u) * (1. - life);
    float r = .27 + 1.04 * (1. - pow(1. - life, 3.)) + width * stroke.y;
    eye = modelViewMatrix * vec4(r * cos(angle), r * sin(angle), .66 * life + .19 * u, 1.);
    seed = .8;
  }
  gl_Position = projectionMatrix * eye;
}`;

const fragmentShader = `
uniform vec3 ember;
varying vec2 stroke;
varying float life, seed, kind;
void main() {
  vec2 p = abs(stroke);
  float edge = p.y;
  if (kind < .5) {
    float peak = .66 * seed - .33;
    edge += abs(stroke.x - peak) / (1. - sign(stroke.x - peak) * peak);
  } else if (kind < 1.5) {
    edge += p.x + 8. * p.x * p.y;
  }
  float aa = clamp(fwidth(edge) * .55, .01, .48);
  float alpha = (1. - smoothstep(1. - aa, 1. + aa, edge)) * (1. - smoothstep(.45, 1., life));
  vec3 gold = mix(ember*ember, ember, .25+.75*seed);
  vec3 ink = vec3(.015, .004, .022);
  vec3 paint = mix(gold, ink, smoothstep(.78 - aa, .78 + aa, edge) * (1. - aa));
  float highlight = kind == 1. ? .71 : .4 + .14 * stroke.y;
  vec3 color = mix(paint, vec3(1., .98, .85), 1. - smoothstep(highlight - aa, highlight + aa, edge));
  gl_FragColor = vec4(color, alpha * smoothstep(.9, 2.8, 1. / gl_FragCoord.w));
  #include <colorspace_fragment>
}`;

export const hitBurst = (
  scene: T.Scene,
  point: { x: number; y: number; z: number },
  pushX: number,
  pushZ: number,
  color: number,
) => {
  const force = Math.hypot(pushX, pushZ);
  const weight = T.MathUtils.smoothstep(force, 7, 32);
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute(
    "position",
    new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  geometry.instanceCount = shards + 1 + (force >= 19 ? 3 * arcSteps : 0);
  const age = { value: 0 };

  const material = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      age,
      twist: { value: Math.random() * Math.PI * 2 },
      carry: { value: Math.min(1.1, force * 0.046) },
      power: { value: 0.91 + weight * 0.32 },
      ember: { value: new T.Color(color) },
    },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
  });

  const burst = new T.Mesh(geometry, material);
  burst.frustumCulled = false;
  burst.renderOrder = 6;
  const a = new T.Group();
  a.position.copy(point);
  a.rotation.y = Math.atan2(pushX, pushZ);
  a.add(burst);
  scene.add(a);

  return {
    a,
    d: 0.34 + weight * 0.09,
    fn: (progress: number) => {
      age.value = progress;
    },
  };
};
