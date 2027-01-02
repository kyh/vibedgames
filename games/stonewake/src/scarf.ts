import * as T from "three";
import type { Mover } from "./motion/body.ts";

const segments = 8;

const cloth = `
uniform mat4 frame[${segments + 1}];
uniform float lengthM;
varying vec2 weave;
varying vec3 point;

void main(){
  float u=1.-uv.y;
  float s=uv.x*2.-1.;
  float row=u*${segments}.;
  int i=min(int(row),${segments - 1});
  float t=row-float(i);
  mat4 a=frame[i], b=frame[i+1];
  vec3 across=normalize(mix(a[0].xyz,b[0].xyz,t));
  vec3 path=-normalize(mix(a[2].xyz,b[2].xyz,t));
  vec3 fold=normalize(cross(across,path));
  float width=lengthM*.077*(.64+.54*sin(2.66*u+.15));
  float bend=t*(1.-t)*lengthM/${segments}.;
  point=mix(a[3].xyz,b[3].xyz,t*t*(3.-2.*t));
  point+=bend*(b[2].xyz*t-a[2].xyz*(1.-t));
  point+=path*lengthM*pow(u,6.)*(.042*s+.068*abs(s));
  point+=width*(across*s+fold*(.23*sin(4.7*s-3.8*u)+.12*s*s));
  weave=vec2(u,s);
  gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
}`;

const silk = `
uniform vec3 dye, hem;
varying vec3 point;
varying vec2 weave;
void main(){
  vec3 n=normalize(cross(dFdx(point),dFdy(point)));
  float light=dot(n,normalize(vec3(-.5,.84,.41)));
  float grazing=max(0.,1.-abs(dot(n,normalize(cameraPosition-point))));
  float u=weave.x, v=abs(weave.y);
  float width=max(.026,fwidth(v)*.65);
  float border=1.-smoothstep(.041,.041+width,abs(v-.82));
  float stripe=1.-smoothstep(.011,.011+fwidth(u),abs(u-.88+.028*v));
  float shade=.51+.32*light+.37*smoothstep(.09,.27,light);
  vec3 color=mix(dye,hem,.82*max(border,stripe))*shade;
  color+=hem*(.11+.35*pow(grazing,3.))*smoothstep(.24,.93,light);
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
}`;

const { clamp, damp } = T.MathUtils;

const section = (u: number, fire: boolean) => {
  const node = new T.Object3D();
  const angle = new T.Vector3();
  const rate = new T.Vector3();
  const offset = new T.Vector3();
  const frequency = ((fire ? 0.93 : 1) * 43) / (1 + 2.95 * u);
  const decay = 0.62 * frequency;
  const oscillation = Math.sqrt(frequency ** 2 - decay ** 2);

  return {
    node,
    u,
    drape: 1 - Math.exp(-6 * u),
    follow: (goal: T.Vector3, dt: number, first: boolean) => {
      if (first) {
        angle.copy(goal);
      }

      const fade = Math.exp(-dt * decay);
      const c = fade * Math.cos(dt * oscillation);
      const s = (fade * Math.sin(dt * oscillation)) / oscillation;
      offset.subVectors(angle, goal);
      angle
        .copy(goal)
        .addScaledVector(offset, c + decay * s)
        .addScaledVector(rate, s);
      rate.multiplyScalar(c - decay * s).addScaledVector(offset, -frequency * frequency * s);

      return angle;
    },
  };
};

/** Equal-length scarf sections follow the neck in world space, with a softer spring at the hem. */
export const scarf = (root: T.Group, name: "Cael" | "Varr") => {
  const neck = root.getObjectByName("mixamorigNeck");

  if (!neck) {
    throw new Error("Missing scarf anchor");
  }

  const fire = name === "Varr";
  const lengthM = fire ? 1 : 0.9;
  const chain = Array.from({ length: segments + 1 }, (_, i) => section(i / segments, fire));

  const frames = chain.map(({ node }) => {
    root.add(node);

    return node.matrixWorld;
  });

  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: cloth,
    fragmentShader: silk,
    uniforms: {
      frame: { value: frames },
      dye: { value: new T.Color(fire ? 0xe3_55_19 : 0x18_67_79) },
      hem: { value: new T.Color(fire ? 0xff_cf_73 : 0xab_ee_e8) },
      lengthM: { value: lengthM },
    },
  });

  const tail = new T.Mesh(new T.PlaneGeometry(0.05, 0.05, 9, 24), material);
  tail.frustumCulled = false;
  neck.add(tail);

  const direction = new T.Vector3();
  const target = new T.Vector3();
  const tangent = new T.Vector3();
  const prior = new T.Vector3();
  const point = new T.Vector3();
  let age = fire ? 1.4 : 0;
  let height = 0;
  let facing: number | undefined;
  let turn = 0;
  let sweep = 0;

  return (a: Mover, dt: number, speed: number, cast: number) => {
    neck.getWorldDirection(direction);
    const yaw = Math.atan2(direction.x, direction.z);
    const first = facing === undefined;
    const delta = yaw - (facing ?? yaw);
    const arc = Math.atan2(Math.sin(delta), Math.cos(delta));
    facing = (facing ?? yaw) + arc;
    const seconds = Math.max(dt, 0.001);
    const fall = first ? 0 : clamp((height - root.position.y) / (seconds * 8), -1, 1);
    height = root.position.y;
    turn = damp(turn, clamp(arc / (seconds * 12), -1, 1), 19, dt);

    const velocity = Math.max(0.1, Math.hypot(a.dx, a.dz));
    const side = (a.dx * direction.z - a.dz * direction.x) / velocity;
    const retreat = Math.max(0, -(a.dx * direction.x + a.dz * direction.z) / velocity);
    sweep = damp(sweep, speed * side, 25, dt);
    const dash = Number(a.dash > 0);
    const open = Math.min(1, speed + 0.65 * Math.abs(turn) + 0.62 * cast);

    const lift =
      1.42 * open - 1.29 + 0.31 * dash - 1.15 * retreat * speed + fall * (1.39 - 0.71 * open);

    age += dt * (4.6 + 7.2 * speed + 4 * dash + 1.9 * cast);

    neck.getWorldPosition(point).addScaledVector(direction, -0.066);
    point.y += 0.03;
    root.worldToLocal(point);
    const floor = 0.03 - root.position.y;

    for (const { node, u, drape, follow } of chain) {
      const wave = age - 6.4 * u;
      const ripple = (0.12 + 0.23 * open) * Math.sin(wave) + 0.09 * Math.sin(wave * 1.61);
      const curl = 0.24 * Math.sin(wave * 0.64) + 0.13 * Math.sin(wave * 1.08);
      const pitch = -direction.y * 0.18 + drape * lift + ripple * u;
      const trail = 0.94 * sweep - 0.32 - 0.31 * turn + curl * u;
      const twist = u * (0.28 + 0.54 * open + 0.68 * Math.sin(wave * 0.7) - 0.61 * turn);
      target.set(clamp(pitch, -1.49, 0.95), facing + trail * drape, twist);
      const angle = follow(target, dt, first);
      const lag = clamp(angle.y - facing, -0.33 - 1.63 * u, 0.33 + 1.63 * u);
      const rest = Math.asin(clamp(((floor - point.y) * segments) / lengthM, -1, 0.9));
      node.rotation.set(Math.max(angle.x, rest), yaw + lag - root.rotation.y, angle.z, "YXZ");
      tangent.set(0, 0, -1).applyQuaternion(node.quaternion);

      if (u > 0) {
        point.addScaledVector(prior.add(tangent).normalize(), lengthM / segments);
      }

      node.position.copy(point);
      prior.copy(tangent);
    }
  };
};
