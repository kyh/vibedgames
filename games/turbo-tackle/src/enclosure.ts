import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial } from "three";

import { CORNER, GOAL_HALF, HEIGHT, MID_Y, NET_X, WIDTH } from "./sport.ts";

type Point = [number, number, number];

export const enclosure = () => {
  const vertices: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  const goal: number[] = [];

  const panel = (
    a: Point,
    b: Point,
    c: Point,
    d: Point,
    left: number,
    width: number,
    bottom: number,
    height: number,
    team = 0,
  ) => {
    const i = vertices.length / 3;
    vertices.push(...a, ...b, ...c, ...d);
    uv.push(
      left,
      bottom,
      left + width,
      bottom,
      left + width,
      bottom + height,
      left,
      bottom + height,
    );
    goal.push(team, team, team, team);
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };

  const fence = (x: number, z: number, xx: number, zz: number, base: number, left: number) => {
    const span = Math.hypot(xx - x, zz - z);
    panel([x, base, z], [xx, base, zz], [xx, 116, zz], [x, 116, z], left, span, base, 116 - base);

    return left + span;
  };

  for (const sign of [-1, 1]) {
    const x = NET_X + sign * NET_X;
    const back = x + sign * 18;
    const near = MID_Y - GOAL_HALF;
    const far = MID_Y + GOAL_HALF;
    panel(
      [back, 0, near],
      [back, 0, far],
      [back, 44, far],
      [back, 44, near],
      0,
      2 * GOAL_HALF,
      0,
      44,
      sign,
    );
    panel(
      [x, 44, near],
      [x, 44, far],
      [back, 44, far],
      [back, 44, near],
      0,
      2 * GOAL_HALF,
      44,
      18,
      sign,
    );

    for (const z of [near, far]) {
      panel([x, 0, z], [back, 0, z], [back, 44, z], [x, 44, z], 0, 18, 0, 44, sign);
    }

    fence(x, CORNER, x, near, 24, CORNER);
    fence(x, near, x, far, 47, near);
    fence(x, far, x, HEIGHT - CORNER, 24, far);
    const edge = MID_Y + MID_Y * sign;
    fence(CORNER, edge, WIDTH - CORNER, edge, 24, CORNER);

    for (const side of [-1, 1]) {
      let previousX = x;
      const centerZ = MID_Y + side * (MID_Y - CORNER);
      let previousZ = centerZ;
      let offset = previousZ;

      for (let k = 1; k <= 16; k += 1) {
        const angle = (k * Math.PI) / 32;
        const xx = x - sign * CORNER * (1 - Math.cos(angle));
        const zz = centerZ + side * CORNER * Math.sin(angle);
        offset = fence(previousX, previousZ, xx, zz, 24, offset);
        previousX = xx;
        previousZ = zz;
      }
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geo.setAttribute("net", new Float32BufferAttribute(goal, 1));
  geo.setIndex(indices);

  const material = new ShaderMaterial({
    depthWrite: false,
    forceSinglePass: true,
    fragmentShader: `
      varying vec2 cell;
      varying float opacity;
      varying float side;
      void main(){
        bool goal = abs(side) > .5;
        vec2 repeatSize=vec2(1.,1.73205);
        vec2 a=abs(mod(cell,repeatSize)-.5*repeatSize);
        vec2 b=abs(mod(cell+.5*repeatSize,repeatSize)-.5*repeatSize);
        vec2 p=dot(a,a)<dot(b,b)?a:b;
        float dist=.5-max(p.x,dot(p,vec2(.5,.866025)));
        // Analytic coverage keeps wires from sparkling at shallow angles.
        float pixel=max(.001,length(fwidth(cell))*.58);
        float strength=goal ? .059 : .027;
        float edge=(1.-smoothstep(strength-.48*pixel,strength+.48*pixel,dist));
        float coverage=edge*min(1.,(goal?.205:.06)/pixel);
        // A shaded recess separates the bright strands from the seats.
        vec3 strand=side>0.?vec3(1.,.72,.21):vec3(.23,.77,1.);
        vec3 color=goal ? mix(vec3(.037,.043,.118),strand,coverage) : vec3(1.,.95,.83);
        float rim=1.-smoothstep(92.,116.,cell.y*17.);
        float alpha=goal? .52+.46*coverage:.58*coverage*rim;
        gl_FragColor=vec4(color,alpha*opacity);
      }`,
    side: DoubleSide,
    transparent: true,
    vertexShader: `
      attribute float net;
      varying vec2 cell;
      varying float opacity;
      varying float side;
      void main(){
        bool goal = abs(net) > .5;
        side = net;
        cell = uv / (goal ? 8.9 : 17.);
        vec2 center = clamp(position.xz,vec2(${CORNER}.),vec2(${WIDTH - CORNER}.,${HEIGHT - CORNER}.));
        vec2 normal = normalize(center-position.xz);
        float inside = ${CORNER}.+dot(cameraPosition.xz-center,normal);
        if(goal){
          // Keep the mouth open from behind at car height.
          float facing=(${NET_X}.-cameraPosition.x)*net+${NET_X}.;
          opacity= max(smoothstep(1.,19.,facing), .35*smoothstep(90.,125.,cameraPosition.y));
        }else{
          opacity = smoothstep(24.,80.,inside)*(1.-smoothstep(125.,350.,inside));
        }
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
  });

  return new Mesh(geo, material);
};
