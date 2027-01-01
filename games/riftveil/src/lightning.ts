import * as T from "three";

const vertexShader = `
attribute vec3 tangent3;
attribute float width;
uniform float age;
varying vec2 band;
varying float flash;
void main(){
  vec4 eye=modelViewMatrix*vec4(position,1.);
  vec3 axis=mat3(modelViewMatrix)*tangent3;
  vec2 projected=axis.xy-eye.xy*axis.z/min(-.1,eye.z);
  vec2 normal=vec2(-projected.y,projected.x)/max(.001,length(projected));
  float echo=1.-smoothstep(.0,.13,abs(age-.32));
  flash=(1.-smoothstep(.06,.44,age))+.62*echo;
  float taper=1.-smoothstep(.23,.63,age);
  eye.xy+=normal*uv.x*width*(.27+.77*flash)*taper;
  band=uv;
  gl_Position=projectionMatrix*eye;
}`;

const fragmentShader = `
varying vec2 band;
varying float flash;
void main(){
  float d=abs(band.x);
  float aa=clamp(.5*fwidth(d),.012,.24);
  float core=1.-smoothstep(.19-aa,.19+aa,d);
  float body=1.-smoothstep(.41-aa,.41+aa,d);
  vec3 color=mix(vec3(.21,.023,.84),vec3(.73,.41,1.),body);
  color=mix(color,vec3(1.),core);
  float edge=body+.8*exp(-d*3.);
  gl_FragColor=vec4(color,min(1.,edge*flash)*smoothstep(.85,3.,1./gl_FragCoord.w));
  #include <colorspace_fragment>
}`;

const jitter = () => Math.random() - 0.5;

export const lightning = (group: T.Group, reach: number, age: { value: number }) => {
  const points: number[] = [];
  const widths: number[] = [];
  const tangents: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];

  const trace = (from: T.Vector3, to: T.Vector3, segments: number, width: number) => {
    const nodes = Array.from({ length: segments + 1 }, (_, i) => {
      const t = i / segments;
      const bend = i === 0 || i === segments ? 0 : 0.37 + width;
      const point = from.clone().lerp(to, t);

      point.x += jitter() * bend;
      point.z += jitter() * bend;
      point.y += jitter() * bend * 0.48;

      return point;
    });

    for (const [i, p] of nodes.entries()) {
      const n = points.length / 3;
      const axis = new T.Vector3().subVectors(nodes[i + 1] ?? p, nodes[i - 1] ?? p);
      const span = width * (1.32 - i / segments) * (1 + jitter() * 0.52);
      points.push(p.x, p.y, p.z, p.x, p.y, p.z);
      tangents.push(axis.x, axis.y, axis.z, axis.x, axis.y, axis.z);
      widths.push(span, span);
      uv.push(-1, i / segments, 1, i / segments);

      if (i > 0) {
        indices.push(n - 2, n - 1, n, n, n - 1, n + 1);
      }
    }

    return nodes;
  };

  const trunk = trace(new T.Vector3(), new T.Vector3(1.3, 17, -1), 36, 0.54);

  for (const [i, origin] of trunk.entries()) {
    if (i < 3 || i % 2 === 0) {
      continue;
    }

    const angle = i * 2.4;
    const radius = reach * (0.72 + jitter() * 0.5);

    const tip = new T.Vector3(
      Math.cos(angle) * radius,
      Math.max(0, origin.y - 4 - jitter() * 2),
      Math.sin(angle) * radius,
    );

    trace(origin, tip, 11, 0.135);
  }

  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute("tangent3", new T.Float32BufferAttribute(tangents, 3));
  geometry.setAttribute("width", new T.Float32BufferAttribute(widths, 1));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);

  const bolts = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { age },
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
    }),
  );

  bolts.renderOrder = 4;
  group.add(bolts);
};
