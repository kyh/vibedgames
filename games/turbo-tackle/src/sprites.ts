import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  MathUtils,
  Mesh,
  Object3D,
  ShaderMaterial,
  Vector3,
} from "three";
import type { Car, Team } from "./sim.ts";

const ink = "#070d28";
const rubber = "#111834";
const steel = "#546596";
const silver = "#acc5e5";
const white = "#fffcf0";
const gold = "#ffbd29";

const paint: Record<Team, { dark: string; highlight: string; mid: string; top: string }> = [
  { dark: "#131886", highlight: "#58cfff", mid: "#153ccf", top: "#2167ff" },
  { dark: "#82123f", highlight: "#ffb34d", mid: "#d41a40", top: "#ff472c" },
];

const point = (x: number, y: number, z: number) => new Vector3(x, y, z);

const finish = { glass: 1, lamp: 2, leather: 3, paint: 0 };

const rallyMaterial = () =>
  new ShaderMaterial({
    fragmentShader: `
    uniform float brake;
    varying vec3 tint;
    varying vec3 N;
    varying vec3 toEye;
    varying float surface;
    varying float lensDistance;
    void main() {
      vec3 eye = normalize(toEye);
      vec3 n = normalize(N);
      if (dot(n,eye) < 0.) n = -n;
      vec3 sun = normalize(vec3(.68,1.,.34));
      float directional = dot(n,sun);
      float rim = pow(1.-clamp(dot(n,eye),0.,1.),3.);
      // A ball or rival can pass behind the driver, through the lens.
      // Screen-door transparency keeps the silhouette without hiding play.
      if (lensDistance < 61.) {
        vec2 cell = mod(floor(gl_FragCoord.xy), 4.);
        vec2 lo = mod(cell, 2.);
        vec2 hi = floor(cell * 0.5);
        float order = 8.*abs(lo.x-lo.y) + 4.*lo.y + 2.*abs(hi.x-hi.y) + hi.y;
        float cover = mix(.18,1.,smoothstep(25.,61.,lensDistance)) + .3*rim;
        if (order + .5 > 16.*cover*smoothstep(5.,17.,lensDistance)) discard;
      }
      float gloss = max(dot(n, normalize(sun + eye)),0.);
      float value = max(max(tint.r,tint.g),tint.b);
      vec3 result;
      if (surface > 2.5) {
        float light = floor(6. * clamp(.55 + .51 * directional + .16 * n.y, 0., 1.)) / 6.;
        vec3 fill = mix(vec3(.28,.36,.65),vec3(1.3,1.18,.99),light);
        result = tint * fill + rim * vec3(.045,.062,.11);
        result += .225 * smoothstep(.979,.985,gloss);
      } else if (surface > 1.5) {
        result = tint + brake * vec3(.82,.16,.022);
      } else if (surface > .5) {
        // Two hard-edged reflected bands travel with the driver's view.
        vec3 reflection = reflect(-eye,n);
        float side = dot(reflection,vec3(-.5,.13,.86));
        float streak = step(.18,side)-step(.31,side)+step(.36,side)-step(.395,side);
        result = tint + vec3(.038,.095,.24) * streak;
        result += vec3(.31,.105,.069) * smoothstep(.82,.98,dot(sun,reflection));
      } else {
        float direct = clamp(.28 + .85 * directional, 0., 1.);
        result = tint * mix(vec3(.67,.79,1.),vec3(1.28,1.11,1.),direct);
        result += (.27 * smoothstep(.966,.981,gloss) + .10 * rim) * min(1.,value*2.);
      }
      gl_FragColor = vec4(result,1.);
      #include <colorspace_fragment>
    }
  `,
    side: DoubleSide,
    uniforms: { brake: { value: 0 } },
    vertexColors: true,
    vertexShader: `
    attribute float coating;
    varying vec3 tint;
    varying vec3 N;
    varying vec3 toEye;
    varying float surface;
    varying float lensDistance;
    void main() {
      mat4 world = modelMatrix;
      #ifdef USE_INSTANCING
        world = world * instanceMatrix;
      #endif
      vec4 p = world * vec4(position, 1.);
      vec3 local = normal;
      if (coating == 3.) {
        // Retain the raised seams while rounding the leather toward a sphere.
        vec3 radial = normalize(position);
        local = normalize(mix(radial, dot(normal, radial) < 0. ? -normal : normal, .22));
      }
      N = mat3(world) * local;
      tint = color;
      surface = coating;
      toEye = cameraPosition - p.xyz;
      lensDistance = distance(cameraPosition, modelMatrix[3].xyz);
      gl_Position = projectionMatrix * viewMatrix * p;
    }
  `,
  });

const createModel = () => {
  const position: number[] = [];
  const colors: number[] = [];
  const coating: number[] = [];

  return {
    box(
      x: number,
      y: number,
      z: number,
      l: number,
      h: number,
      w: number,
      side: string,
      top = side,
      end = side,
      bottom = ink,
    ) {
      const corner = (i: number, j: number, k: number) =>
        point(x + (i * l) / 2, y + (j * h) / 2, z + (k * w) / 2);

      for (const s of [-1, 1]) {
        this.face(
          s > 0 ? top : bottom,
          corner(-1, s, -1),
          corner(1, s, -1),
          corner(1, s, 1),
          corner(-1, s, 1),
        );
        this.face(end, corner(s, -1, -1), corner(s, 1, -1), corner(s, 1, 1), corner(s, -1, 1));
        this.face(side, corner(-1, -1, s), corner(1, -1, s), corner(1, 1, s), corner(-1, 1, s));
      }
    },

    build() {
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
      geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
      geometry.setAttribute("coating", new Float32BufferAttribute(coating, 1));
      geometry.computeVertexNormals();

      return geometry;
    },

    face(paintColor: string | Color, a: Vector3, b: Vector3, c: Vector3, d?: Vector3) {
      const color = new Color(paintColor);

      for (const v of d ? [a, b, c, a, c, d] : [a, b, c]) {
        position.push(v.x, v.y, v.z);
        colors.push(color.r, color.g, color.b);
        coating.push(this.surface);
      }
    },

    surface: finish.paint,
  };
};

type Model = ReturnType<typeof createModel>;

const ring = (model: Model, x: number, y: number, z: number, axis: number) => {
  const rim = (i: number, r: number, offset: number) => {
    const u = r * Math.sin((i * Math.PI) / 8);
    const v = r * Math.cos((i * Math.PI) / 8);

    return axis ? point(x + u, y + v, z + offset * axis) : point(x - offset, y + v, z + u);
  };

  return (
    r1: number,
    d1: number,
    r2: number,
    d2: number,
    shade: string,
    lit = shade,
    spokes = false,
  ) => {
    for (let i = 0; i < 16; i += 1) {
      const bright = spokes ? i % 4 === 0 || i % 4 === 1 : i < 4 || i >= 12;
      model.face(
        bright ? lit : shade,
        rim(i, r1, d1),
        rim(i + 1, r1, d1),
        rim(i + 1, r2, d2),
        rim(i, r2, d2),
      );
    }
  };
};

const fender = (body: Model, team: Team, x: number, s: number) => {
  const { dark, mid, top, highlight } = paint[team];

  const arch = (i: number, r: number, z: number) =>
    point(x + r * Math.cos((i * Math.PI) / 8), 3.35 + r * Math.sin((i * Math.PI) / 8), s * z);

  for (let i = 0; i < 8; i += 1) {
    body.face(
      ink,
      arch(i, 3.35, 9.12),
      arch(i, 3.58, 9.62),
      arch(i + 1, 3.58, 9.62),
      arch(i + 1, 3.35, 9.12),
    );
    body.face(
      i < 2 || i >= 6 ? dark : mid,
      arch(i, 3.58, 9.62),
      arch(i, 4.02, 9.62),
      arch(i + 1, 4.02, 9.62),
      arch(i + 1, 3.58, 9.62),
    );
    body.face(
      i < 2 || i >= 6 ? mid : top,
      arch(i, 4.02, 9.62),
      arch(i, 4.02, 6.18),
      arch(i + 1, 4.02, 6.18),
      arch(i + 1, 4.02, 9.62),
    );
    body.face(
      i < 2 || i >= 6 ? dark : mid,
      arch(i, 4.02, 6.18),
      arch(i, 2.5, 6.18),
      arch(i + 1, 2.5, 6.18),
      arch(i + 1, 4.02, 6.18),
    );

    if (i >= 2 && i < 6) {
      body.face(
        highlight,
        arch(i, 4.04, 9.62),
        arch(i, 4.04, 9.1),
        arch(i + 1, 4.04, 9.1),
        arch(i + 1, 4.04, 9.62),
      );
    }
  }
};

const wheels = (material: ShaderMaterial) => {
  const model = createModel();
  const tire = ring(model, 0, 0, 0, 1);
  tire(0, -1.75, 3.18, -1.75, ink);
  tire(3.18, -1.75, 3.35, -1.41, ink);
  tire(3.35, -1.41, 3.35, 1.33, rubber);
  tire(3.35, 1.33, 3.04, 1.7, "#252c49");
  tire(3.04, 1.7, 2.15, 1.7, ink);
  tire(2.15, 1.7, 1.79, 1.76, silver);
  tire(1.79, 1.76, 0.65, 1.76, "#212d52", white, true);
  tire(0.65, 1.76, 0.4, 1.83, steel);
  tire(0.4, 1.83, 0, 1.83, gold);

  for (let i = 0; i < 16; i += 1) {
    const angle = (i * Math.PI) / 8;
    const outward = (a: number, r: number, z: number) => point(Math.sin(a) * r, Math.cos(a) * r, z);
    model.face(
      ink,
      outward(angle, 3.37, -1.28),
      outward(angle + 0.15, 3.37, -1.28),
      outward(angle + 0.29, 3.37, 1.25),
      outward(angle + 0.14, 3.37, 1.25),
    );

    if (i < 2) {
      model.face(
        gold,
        outward(angle, 2.5, 1.71),
        outward(angle + 0.33, 2.5, 1.71),
        outward(angle + 0.33, 2.84, 1.71),
        outward(angle, 2.84, 1.71),
      );
    }
  }

  return new InstancedMesh(model.build(), material, 4);
};

const shell = (body: Model, team: Team) => {
  const { dark, highlight, mid, top } = paint[team];
  body.box(0, 2.25, 0, 28.8, 2.5, 12.25, ink, rubber, ink, rubber);
  body.box(0, 2.25, 0, 11.4, 2.5, 16.3, ink, rubber, ink, rubber);
  body.box(0, 1, 0, 12.7, 0.43, 6.35, ink);
  body.box(0, 0.69, 0, 17.6, 0.45, 1.28, steel, ink, ink, steel);

  for (const x of [-9.25, 9.25]) {
    body.box(x, 0.68, 0, 3.7, 0.86, 4.9, rubber, ink, steel, steel);
    body.box(x, 0.31, 0, 2.7, 0.28, 3.1, dark, ink, steel, dark);
  }

  for (const x of [-5.2, -2.6, 0, 2.6, 5.2]) {
    body.box(x, 0.64, 0, 0.9, 0.56, 6.4, steel, ink, ink, "#435485");
  }

  for (const side of [-1, 1]) {
    body.box(-4, 0.92, side * 4.6, 18, 0.68, 1.1, ink, ink, ink, "#34436c");
    body.box(-3, 0.71, side * 4.6, 19, 0.54, 0.53, steel, steel, steel, silver);
    body.box(-4.6, 0.71, side * 4.6, 4, 0.82, 1.44, rubber, steel, steel, steel);
    body.box(1.3, 0.67, side * 7.5, 8.4, 0.35, 0.62, mid, ink, ink, mid);
    body.box(side * 9.25, 0.94, 0, 1.45, 0.9, 14, ink, ink, ink, "#1f2b4c");
    body.box(0, 0.93, side * 7.52, 11, 0.35, 0.8, ink, ink, ink, dark);
  }

  body.box(0, 4.15, 0, 29.6, 3.3, 12.4, mid, top, dark);
  body.box(0, 4.15, 0, 10.9, 3.3, 17.5, mid, top, dark);

  for (const end of [-1, 1]) {
    body.box(end * 13.89, 4.15, 0, 1.82, 3.3, 17.5, mid, top, dark);
    body.box(end * 13.68, 2.09, 0, 2.05, 1.43, 16.85, ink, rubber);
  }

  body.box(0, 5.95, 0, 29, 0.55, 17.3, highlight, top, top);
  body.box(0, 6.26, 0, 26, 0.16, 15, top);
  body.box(-1.4, 10.32, 0, 8, 0.65, 10.7, mid, top, highlight);

  for (const s of [-1, 1]) {
    body.box(0, 6.29, 1.33 * s, 28.6, 0.3, 1.75, white);
    body.box(-1.4, 10.68, 1.33 * s, 8, 0.12, 1.75, white);
    body.box(-1.4, 10.67, 4.93 * s, 7.95, 0.08, 0.69, highlight);
    body.box(0, 2.52, 8.78 * s, 14, 0.55, 0.17, silver);
    body.box(0, 3.23, 8.78 * s, 12, 0.7, 0.16, dark);
    body.box(0, 4.82, 8.79 * s, 9, 0.76, 0.16, white);
    body.box(0, 4.82, 8.92 * s, 3.5, 1.95, 0.22, mid);
    body.box(0, 5.22, 9.05 * s, 1.9, 0.45, 0.12, white);
    const side = (x: number, y: number, z: number) => point(x, y, s * z);
    body.face(
      white,
      side(0.42 * s, 5.1, 9.12),
      side(0.95 * s, 5.1, 9.12),
      side(0.12 * s, 4, 9.12),
      side(-0.54 * s, 4, 9.12),
    );
    body.surface = finish.glass;
    body.face(
      rubber,
      side(-10, 6.34, 7.15),
      side(-5.4, 10.32, 5.35),
      side(2.6, 10.32, 5.35),
      side(8, 6.34, 7.15),
    );
    body.face(
      dark,
      side(-3, 6.34, 7.2),
      side(-3, 10.32, 5.4),
      side(-2, 10.32, 5.4),
      side(-2, 6.34, 7.2),
    );
    body.face("#334e82", side(1, 6.4, 7.2), side(-1, 10, 5.6), side(2, 10, 5.6), side(4, 6.4, 7.2));
    body.surface = finish.paint;
    body.box(4.8, 7.08, 8 * s, 1.6, 0.98, 2.1, mid, highlight, dark);
    fender(body, team, -9.25, s);
    fender(body, team, 9.25, s);
  }

  for (const end of [-1, 1]) {
    const pane = (t: number, z: number, offset = 0) => {
      const x = end > 0 ? 8 - t * 5.4 : -10 + t * 4.6;

      return point(x, 6.34 + 3.98 * t + offset, z * (7.15 - 1.8 * t));
    };

    body.surface = finish.glass;
    body.face(ink, pane(0, -1), pane(1, -1), pane(1, 1), pane(0, 1));
    body.face(
      "#162454",
      pane(0.15, -0.92, 0.04),
      pane(0.96, -0.92, 0.04),
      pane(0.96, 0.92, 0.04),
      pane(0.15, 0.92, 0.04),
    );
    body.face(
      "#274b88",
      pane(0.63, -0.92, 0.08),
      pane(0.96, -0.92, 0.08),
      pane(0.96, 0.92, 0.08),
      pane(0.63, 0.92, 0.08),
    );
    body.face(
      "#4e77a8",
      pane(0.33, -0.8, 0.1),
      pane(0.95, -0.36, 0.1),
      pane(0.95, -0.1, 0.1),
      pane(0.33, -0.54, 0.1),
    );
    body.surface = finish.paint;

    for (const s of [-1, 1]) {
      body.face(
        top,
        pane(0, s * 0.9, 0.15),
        pane(1, s * 0.9, 0.15),
        pane(1, s, 0.15),
        pane(0, s, 0.15),
      );
    }
  }
};

const trim = (body: Model, team: Team) => {
  const { dark, highlight, mid, top } = paint[team];
  body.box(-14.72, 4.72, 0, 0.6, 2.2, 16.7, ink);
  body.box(-13.2, 6.36, 0, 2.7, 0.25, 13.9, mid);
  body.box(-13.2, 6.49, 0, 2.72, 0.12, 4.42, silver);
  body.box(-13.2, 6.55, 0, 2.74, 0.14, 0.92, mid);
  body.box(-14.63, 6, 0, 0.22, 0.33, 16.73, highlight);
  body.box(-13, 8.44, 0, 2.5, 0.22, 17, ink);
  body.box(15.18, 3.2, 0, 0.28, 0.22, 7.35, steel);
  body.box(15.18, 3.83, 0, 0.28, 0.22, 7.35, steel);
  body.box(15.12, 4.78, 0, 0.28, 0.63, 1.45, gold);
  body.surface = finish.lamp;
  body.box(-15.04, 4.72, 0, 0.2, 0.37, 14.6, "#bd1b3e");
  body.box(-14.59, 8.73, 0, 0.11, 0.29, 4.27, "#86082e");
  body.surface = finish.paint;
  body.box(-15.15, 4.36, 0, 0.14, 1.34, 4.6, rubber);
  body.box(-15.27, 4.4, 0, 0.12, 0.68, 2.55, gold);
  body.box(-14.9, 3.32, 0, 0.6, 0.53, 16.1, mid, highlight);
  body.box(-14.72, 1.75, 0, 0.97, 1.35, 12.72, ink);
  body.box(14.85, 3.25, 0, 0.48, 2.56, 9, ink);
  body.box(14.96, 1.84, 0, 0.96, 0.57, 16.5, dark);
  body.box(-13, 8.88, 0, 3, 0.74, 18.6, dark, top, mid);
  body.box(-14.55, 9.12, 0, 0.18, 0.32, 18.3, highlight);

  for (const s of [-1, 1]) {
    body.box(-13, 7.53, s * 5.7, 1.45, 2.37, 0.78, ink);
    body.box(-13, 8.99, s * 9.12, 3.65, 1.6, 0.65, mid, highlight, dark);
    body.box(-13, 9.29, s * 1.33, 3, 0.12, 1.75, white);
    body.box(-14.63, 8.91, s * 1.33, 0.15, 0.66, 1.75, silver);
    body.box(-14.52, 8.87, s * 7.36, 0.18, 0.53, 1.75, white);
    body.box(-13.88, 2.73, s * 7.74, 2.18, 0.74, 2.25, dark, mid);
    body.box(14.78, 4.79, s * 6.38, 0.42, 1.6, 4.13, ink);
    body.box(15.06, 4.85, s * 6.16, 0.18, 0.97, 3.25, white);
    body.box(15.08, 4.85, s * 7.99, 0.2, 0.97, 0.51, gold);
    body.box(14.55, 5.89, s * 1.33, 0.86, 1.02, 1.75, silver, white);
    body.box(-14.82, 2.15, 6.55 * s, 0.44, 0.43, 1.54, "#f43c4c");

    for (const lane of [0.8, 1.8, 2.8]) {
      body.box(-14.95, 1.71, s * lane, 1.02, 1.18, 0.31, rubber, steel, "#304368");
    }

    for (const lane of [9.9, 11, 12.1]) {
      body.box(lane, 6.37, 4.71 * s, 0.66, 0.18, 2.15, mid, ink);
    }

    body.surface = finish.lamp;

    for (const lane of [4.13, 5.68, 7.23]) {
      body.box(-15.16, 4.72, lane * s, 0.29, 1.55, 1.36, "#f32d50");
      body.box(-15.35, 4.95, lane * s, 0.14, 0.69, 0.98, "#ffc099");
    }

    body.surface = finish.paint;
    const pipe = ring(body, -14.2, 2.5, s * 4.6, 0);
    pipe(1.49, 0, 1.32, 1.5, steel, silver);
    pipe(1.32, 1.5, 0.91, 1.5, silver, white);
    pipe(0.91, 1.5, 0, 1.5, ink);
  }
};

class RallyCar extends Group {
  private readonly material = rallyMaterial();
  private readonly tires = wheels(this.material);
  private readonly wheelPose = new Object3D();
  private spin = 0;
  private steer = 0;
  private speed = 0;
  private brake = 0;

  constructor(team: Team) {
    super();
    const body = createModel();
    shell(body, team);
    trim(body, team);
    this.add(new Mesh(body.build(), this.material), this.tires);
    this.placeTires();
  }

  private placeTires() {
    for (let i = 0; i < 4; i += 1) {
      const side = i % 2 ? 1 : -1;
      const front = i >= 2;
      this.wheelPose.position.set(front ? 9.25 : -9.25, 3.35, side * 7.75);
      const angle = (front ? -this.steer : 0) + (side < 0 ? Math.PI : 0);
      this.wheelPose.rotation.set(0, angle, this.spin * side, "YXZ");
      this.wheelPose.updateMatrix();
      this.tires.setMatrixAt(i, this.wheelPose.matrix);
    }

    this.tires.instanceMatrix.needsUpdate = true;
  }

  update(car: Car, dt: number, reduced: boolean) {
    const forward = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
    const drift = car.vx * Math.sin(car.angle) - car.vy * Math.cos(car.angle);
    const steer = car.steering || MathUtils.clamp(drift / 52, -1, 1);
    this.steer = dt ? MathUtils.damp(this.steer, steer * 0.27, 17, dt) : 0;
    this.spin = !dt || reduced ? 0 : (this.spin - (forward * dt) / 3.35) % (2 * Math.PI);
    this.placeTires();
    const slowing = !car.z && (forward < -5 || this.speed - forward > dt * 105);
    this.brake = dt ? MathUtils.damp(this.brake, slowing ? 1 : 0, 23, dt) : 0;
    this.speed = forward;
    const lamp = this.material.uniforms.brake;

    if (lamp) {
      lamp.value = this.brake;
    }
  }
}

export const createCar = (team: Team) => new RallyCar(team);

const panel = (model: Model, outline: Vector3[], black: boolean) => {
  const center = point(0, 0, 0);

  for (const v of outline) {
    center.add(v);
  }

  center.setLength(10);
  const shade = new Color(black ? "#22304d" : "#ffffff");
  const edge = new Color(black ? "#0b1129" : "#93aad6");
  const bevel = shade.clone().multiplyScalar(1.24);
  const inset = (v: Vector3, t: number) => v.clone().lerp(center, t).setLength(9.89);
  let a = outline.at(-1);

  if (!a) {
    return;
  }

  for (const b of outline) {
    const a1 = inset(a, 0.055);
    const b1 = inset(b, 0.055);
    const a2 = inset(a, 0.135);
    const b2 = inset(b, 0.135);
    model.face(ink, a, b, b1, a1);
    model.face(black ? bevel : edge, a1, b1, b2, a2);
    model.face(shade, a2, b2, center);
    a = b;
  }
};

const cut = (a: Vector3, b: Vector3) =>
  a
    .clone()
    .lerp(b, 1 / 3)
    .setLength(9.76);

export const createBall = () => {
  const ball = createModel();
  ball.surface = finish.leather;
  const phi = (1 + Math.sqrt(5)) / 2;
  const vertices: Vector3[] = [];

  for (const u of [-1, 1]) {
    for (const v of [-phi, phi]) {
      vertices.push(point(0, u, v), point(v, 0, u), point(u, v, 0));
    }
  }

  for (const a of vertices) {
    const neighbors = vertices.filter((v) => v !== a && v.distanceToSquared(a) < 4.1);
    const axis = point(0, 1, 0).cross(a).normalize();
    const tangent = a.clone().normalize().cross(axis);
    const angle = (v: Vector3) => Math.atan2(v.dot(tangent), v.dot(axis));
    neighbors.sort((u, v) => angle(u) - angle(v));
    panel(
      ball,
      neighbors.map((v) => cut(a, v)),
      true,
    );

    for (const [index, b] of neighbors.entries()) {
      const c = neighbors.at(index - 1);

      if (
        c &&
        vertices.indexOf(a) < vertices.indexOf(b) &&
        vertices.indexOf(a) < vertices.indexOf(c)
      ) {
        panel(ball, [cut(a, b), cut(b, a), cut(b, c), cut(c, b), cut(c, a), cut(a, c)], false);
      }
    }
  }

  const root = new Group();
  root.add(new Mesh(ball.build(), rallyMaterial()));

  return root;
};
