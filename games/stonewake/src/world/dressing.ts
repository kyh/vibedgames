import * as T from "three";
import { airCode, airUniforms, hazeDensity } from "./air.ts";
import type { Air } from "./air.ts";
import { enamel } from "./paving.ts";
import { randomFrom } from "./random.ts";

const { cos, sin, PI } = Math;
const quarter = PI / 2;
const haze = hazeDensity.toFixed(5);

const at = (r: number, angle: number, y: number) =>
  new T.Vector3(r * sin(angle), y, r * cos(angle));

interface Hanging {
  place: T.Vector3;
  turn: number;
  wide: number;
  long: number;
  color: number;
}

const hangings = () => {
  const list: Hanging[] = [];

  for (const i of [-3, -1, 1, 3]) {
    const angle = quarter / 2 + (i * 4.5) / 38;
    list.push({ place: at(37.1, angle, 10.9), turn: angle + PI, wide: 1.7, long: 5.2, color: 0 });
  }

  for (const side of [-1, 1]) {
    const angle = quarter * 1.5 + side * 0.166;
    list.push({
      place: at(34.1, angle, 9.6),
      turn: quarter * 1.5 + PI,
      wide: 2,
      long: 6,
      color: 1,
    });
  }

  for (const side of [-1, 1]) {
    const angle = quarter * 2.5 + side * 0.114;
    list.push({
      place: at(46.9, angle, -0.6),
      turn: quarter * 2.5 + PI,
      wide: 2.4,
      long: 3.4,
      color: 2,
    });
  }

  return list;
};

/** Heavy cloth in the colors of the courts, pinned along its top edge. */
export const banners = (light: Air) => {
  const list = hangings();
  const cloth = new T.PlaneGeometry(1, 1, 8, 14).translate(0, -0.5, 0);
  const dye = new T.InstancedBufferAttribute(new Float32Array(list.length * 4), 4);

  const mesh = new T.InstancedMesh(
    cloth,
    new T.ShaderMaterial({
      uniforms: { ...light },
      side: T.DoubleSide,
      vertexShader: `
      attribute vec4 dye;
      uniform float clock;
      varying vec3 at,color;
      varying vec2 weave;
      void main(){
        float free=-position.y;
        float beat=clock*1.5+dye.w*9.;
        vec3 q=position;
        float sway=(sin(beat+q.x*3.+free*4.)*.10+sin(beat*.53+free*2.)*.16)*free*free;
        q.z+=sway+cos(q.x*9.+dye.w*5.)*.035*(.3+free);
        q.y+=.03*sin(q.x*3.1416+1.5708)*-1.;
        vec4 world=modelMatrix*instanceMatrix*vec4(q,1.);
        at=world.xyz;
        color=dye.rgb;
        weave=vec2(uv.x,1.-uv.y);
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
      fragmentShader: `
      ${airUniforms}${airCode}
      varying vec3 at,color;
      varying vec2 weave;
      void main(){
        vec2 p=vec2(abs(weave.x-.5)*2.,weave.y);
        float tail=.86+.14*p.x+.02*sin(weave.x*40.);
        if(p.y>tail)discard;
        vec3 normal=normalize(cross(dFdx(at),dFdy(at)));
        vec3 look=normalize(cameraPosition-at);
        if(dot(normal,look)<0.)normal=-normal;
        float aa=fwidth(p.x)+fwidth(p.y);
        float hem=smoothstep(.80-aa,.80+aa,p.x)*(1.-smoothstep(.90-aa,.90+aa,p.x));
        vec2 e=vec2(p.x*.5,(p.y-.38)*1.9);
        float ring=1.-smoothstep(.02,.02+aa,abs(length(e)-.27));
        float mark=1.-smoothstep(0.,aa*1.5,e.x*1.5+abs(e.y)-.19);
        float bar=1.-smoothstep(.006,.006+aa,abs(p.y-.72));
        float gold=clamp(hem+ring+mark+bar,0.,1.);
        vec3 albedo=mix(color*mix(1.25,.72,p.y),vec3(.62,.42,.18),gold*.9);
        float lit=max(dot(normal,toSun),0.);
        float through=max(dot(-normal,toSun),0.);
        vec3 c=albedo*(sunlight*(1.7*lit+1.1*through)+zenith*(.75+.25*normal.y))*day;
        gl_FragColor=vec4(veil(c,at,${haze}),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
    list.length,
  );

  const color = new T.Color();
  const matrix = new T.Matrix4();

  for (const [i, { place, turn, wide, long, color: tint }] of list.entries()) {
    color.setHex(enamel[tint] ?? enamel[0]);
    dye.setXYZW(i, color.r, color.g, color.b, (i * 0.618) % 1);
    mesh.setMatrixAt(
      i,
      matrix.compose(
        place,
        new T.Quaternion().setFromEuler(new T.Euler(0, turn, 0)),
        new T.Vector3(wide, long, wide),
      ),
    );
  }

  cloth.setAttribute("dye", dye);
  mesh.frustumCulled = false;

  return mesh;
};

/** Fires in the bowls: each a pair of crossed sheets that always face the eye. */
export const fires = (light: Air) => {
  const spots = [at(18.2, (68 * PI) / 180 + quarter, 4.5)];

  for (let q = 0; q < 4; q += 1) {
    for (const side of [-1, 1]) {
      spots.push(at(27.5, q * quarter + side * 0.235, 3.4));
    }
  }

  const sheet = new T.PlaneGeometry(1.7, 2.5).translate(0, 1, 0);

  const mesh = new T.InstancedMesh(
    sheet,
    new T.ShaderMaterial({
      uniforms: { ...light },
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader: `
      varying vec2 p;
      varying float seed;
      void main(){
        vec3 root=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
        vec3 side=normalize(vec3(cameraPosition.z-root.z,0.,root.x-cameraPosition.x));
        p=vec2(position.x/.85,(position.y+.25)/2.5);
        seed=fract(root.x*.37+root.z*.71);
        gl_Position=projectionMatrix*viewMatrix*vec4(root+side*position.x+vec3(0.,position.y,0.),1.);
      }`,
      fragmentShader: `
      uniform float clock,day;
      varying vec2 p;
      varying float seed;
      float hash(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 q){
        vec2 i=floor(q),f=fract(q);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        float t=clock*1.9+seed*40.;
        vec2 q=p;
        q.x+=(noise(vec2(q.y*2.6-t*1.1,seed*9.))-.5)*.75*q.y;
        float lick=noise(vec2(q.x*3.2+seed*20.,q.y*2.5-t*1.7))*.65+noise(vec2(q.x*7.,q.y*5.-t*2.9))*.35;
        float shape=1.-length(vec2(q.x*1.25,(q.y-.30)*mix(1.9,1.06,step(.3,q.y))));
        float body=shape+(lick-.55)*1.05*smoothstep(.05,.9,q.y+.2);
        float a=smoothstep(.10,.30,body);
        vec3 c=mix(vec3(.95,.13,.01),vec3(1.5,.55,.08),smoothstep(.22,.5,body));
        c=mix(c,vec3(1.9,1.25,.55),smoothstep(.5,.85,body));
        gl_FragColor=vec4(c*a,a*.75);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
    spots.length,
  );

  for (const [i, spot] of spots.entries()) {
    mesh.setMatrixAt(i, new T.Matrix4().setPosition(spot));
  }

  mesh.frustumCulled = false;

  return mesh;
};

/** Stone the rift keeps in the air, turning slowly where no fighter can reach. */
export const drift = (light: Air, rock: T.Material, seed = 11) => {
  const random = randomFrom(seed);
  const geometry = new T.IcosahedronGeometry(1, 1);
  const position = geometry.getAttribute("position");
  const point = new T.Vector3();

  for (let i = 0; i < position.count; i += 1) {
    point.fromBufferAttribute(position, i);
    const cut = Math.max(Math.abs(point.x) * 1.2, Math.abs(point.y), Math.abs(point.z) * 1.05);
    point.multiplyScalar((0.72 / cut) * (1 + 0.14 * sin(point.x * 5 + point.z * 7 + point.y * 9)));
    position.setXYZ(i, point.x, point.y, point.z);
  }

  geometry.computeVertexNormals();
  const { count } = position;

  const fill = (values: number[]) =>
    new T.Float32BufferAttribute(Array.from({ length: count }, () => values).flat(), values.length);

  geometry.setAttribute("color", fill([0.17, 0.145, 0.17]));
  geometry.setAttribute("finish", fill([0, 0, 0]));
  geometry.setAttribute("shade", fill([0.85, 1]));
  geometry.setAttribute(
    "grain",
    new T.Float32BufferAttribute(
      Array.from({ length: count }, (_, i) => [
        position.getX(i) * 2 + position.getY(i),
        position.getZ(i) * 2 + position.getY(i),
      ]).flat(),
      2,
    ),
  );

  const poses = Array.from({ length: 46 }, (_, i) => {
    const near = i < 18;
    const angle = near ? quarter * 3.5 + (random() - 0.5) * 1.2 : random() * 2 * PI;
    const r = near ? 31 + random() * 16 : 42 + random() * 34;
    const size = 0.22 + random() ** 3 * (near ? 1.7 : 3);

    return {
      at: at(r, angle, near ? 2.5 + random() * 17 : -8 + random() * 24),
      turn: new T.Euler(random() * 6, random() * 6, random() * 6),
      size: new T.Vector3(size, size * (0.7 + random() * 0.7), size * (0.8 + random() * 0.5)),
      phase: random() * 6,
    };
  });

  const mesh = new T.InstancedMesh(geometry, rock, poses.length);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled = false;
  const matrix = new T.Matrix4();
  const rotation = new T.Quaternion();
  const spot = new T.Vector3();

  const pose = () => {
    const t = light.clock.value;

    for (const [i, p] of poses.entries()) {
      spot.copy(p.at);
      spot.y += sin(t * 0.35 + p.phase) * 0.5;
      const { x, y, z } = p.turn;
      p.turn.set(x, y + t * 0.03, z + t * 0.012);
      rotation.setFromEuler(p.turn);
      p.turn.set(x, y, z);
      mesh.setMatrixAt(i, matrix.compose(spot, rotation, p.size));
    }

    mesh.instanceMatrix.needsUpdate = true;
  };

  pose();

  return { mesh, pose };
};

/** Dust in the sun near the eye, and embers off the lake. */
export const motes = (light: Air, count: number) => {
  const random = randomFrom(5);
  const seeds = new Float32Array(Array.from({ length: count * 4 }, random));
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute("seed", new T.BufferAttribute(seeds, 4));

  const points = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms: { ...light },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      attribute vec4 seed;
      uniform float clock,ground,day;
      uniform vec3 toSun,glow;
      varying vec4 tint;
      void main(){
        float ember=step(.72,seed.w);
        vec3 box=vec3(26.,8.,26.);
        vec3 wind=vec3(.5,.10,.22)*clock;
        vec3 dust=mod(seed.xyz*box+wind*(.5+seed.w)-cameraPosition,box)-box*.5+cameraPosition;
        dust.y=mod(seed.y*box.y+wind.y*(.4+seed.w),box.y);
        dust.x+=sin(clock*.5+seed.z*30.)*.4;
        float u=fract(seed.y+clock*(.05+.08*seed.x));
        float a=seed.x*6.283185+u*.3;
        float r=ground+.5+seed.z*(27.-ground);
        vec3 fly=vec3(r*sin(a)+sin(clock+a*40.)*.5*u,u*u*7.,r*cos(a)+u*2.);
        vec3 at=mix(dust,fly,ember);
        vec4 eye=viewMatrix*vec4(at,1.);
        float into=pow(max(dot(normalize(at-cameraPosition),toSun),0.),4.);
        float fade=smoothstep(1.,3.,-eye.z)*(1.-smoothstep(9.,13.,-eye.z));
        vec4 d=vec4(glow*(.25+1.6*into)*day,fade*.55);
        vec4 e=vec4(1.6,.42,.05,smoothstep(0.,.08,u)*(1.-u)*(.5+.5*sin(clock*5.+a*70.)));
        tint=mix(d,e,ember);
        gl_PointSize=clamp(mix(9.,26.,ember)*(.5+seed.x)/max(1.,-eye.z),1.,6.);
        gl_Position=projectionMatrix*eye;
      }`,
      fragmentShader: `
      varying vec4 tint;
      void main(){
        vec2 q=gl_PointCoord-.5;
        gl_FragColor=vec4(tint.rgb,tint.a*exp(-dot(q,q)*14.)*(1.-smoothstep(.2,.25,dot(q,q))));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );

  points.frustumCulled = false;

  return points;
};

/** The tear itself, hung in the broken ring. */
export const tear = (light: Air, grain: T.Texture) => {
  const mesh = new T.Mesh(
    new T.CircleGeometry(7.6, 48),
    new T.ShaderMaterial({
      uniforms: { ...light, quarry: { value: grain } },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `
      varying vec2 p;
      varying vec3 at;
      void main(){
        p=position.xy/7.6;
        at=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
      }`,
      fragmentShader: `
      ${airUniforms}${airCode}
      uniform sampler2D quarry;
      varying vec2 p;
      varying vec3 at;
      void main(){
        float r=length(p);
        float a=atan(p.y,p.x);
        float pull=1.6/(r+.35);
        mat2 turn=mat2(cos(pull),sin(pull),-sin(pull),cos(pull));
        vec2 q=turn*p;
        float n=texture2D(quarry,q*.22+clock*.006).b*.6+texture2D(quarry,q*.6-clock*.011).b*.4;
        float arms=smoothstep(.44,.72,n);
        float core=exp(-r*r*7.);
        float edge=1.-smoothstep(.72,1.,r+(n-.5)*.35);
        vec3 c=mix(vec3(.035,.018,.10),vec3(.34,.22,.78),arms);
        c+=vec3(.95,.80,1.25)*core*(.55+.5*n);
        gl_FragColor=vec4(veil(c,at,${haze}),edge*(.42+.5*arms+core));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );

  const angle = quarter * 3.5;
  mesh.position.copy(at(42, angle, 11));
  mesh.rotation.set(0, angle + 0.12, 0);

  return mesh;
};
