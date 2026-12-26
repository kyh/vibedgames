import * as T from "three";

const profile = [
  [0.185, 0.001, 0.001, -0.019],
  [0.163, 0.093, 0.1, -0.018],
  [0.117, 0.132, 0.133, -0.012],
  [0.052, 0.138, 0.144, -0.006],
  [0.012, 0.132, 0.139, -0.003],
  [-0.026, 0.125, 0.134, 0],
  [-0.053, 0.121, 0.122, 0.015],
  [-0.081, 0.108, 0.101, 0.036],
  [-0.109, 0.082, 0.076, 0.055],
  [-0.137, 0.043, 0.048, 0.078],
  [-0.151, 0.016, 0.026, 0.092],
  [-0.154, 0.001, 0.001, 0.097],
] as const;

const sculptFace = (oracle: boolean) => {
  const face = new T.PlaneGeometry(1, 1, 72, profile.length - 1);
  const points = face.getAttribute("position");

  for (const [i, [y, width, depth, center]] of profile.entries()) {
    for (let j = 0; j <= 72; j += 1) {
      const a = Math.PI * (j / 36 - 1);

      const x =
        width * Math.sin(a) * (oracle ? 0.96 : 1 + 0.105 * Math.exp(-(((y + 0.1) / 0.044) ** 2)));

      const c = Math.cos(a);

      const nose =
        0.021 * Math.exp(-((x / 0.016) ** 2) - ((y + 0.078) / 0.021) ** 2) * Math.max(0, c);

      const z = center + depth * c * (1 + 0.2 * (1 - c * c)) + nose;
      points.setXYZ(i * 73 + j, x, y, z);
    }
  }

  face.computeVertexNormals();

  return face;
};

const duelist = sculptFace(false);
const seer = sculptFace(true);

const ink = `
varying vec3 localPoint, direction;
uniform float blink, clock, winter;
float stroke(float value,float width){
 float aa=max(.0004,.55*fwidth(value));
 return 1.-smoothstep(width-aa,width+aa,abs(value));
}
void main(){
 vec2 p=vec2(abs(localPoint.x),localPoint.y);
 vec3 skin=mix(vec3(1.,.811,.716),vec3(1.,.851,.804),winter);
 vec3 col=skin*mix(vec3(.79,.66,.76),vec3(1.),smoothstep(-.084,-.074,localPoint.x));
 col*=1.-.16*smoothstep(-.01,.026,p.y);
 col+=vec3(.014,-.082,-.06)*exp(-dot((p-vec2(.076,-.065))*34.,(p-vec2(.076,-.065))*34.));
 vec3 lash=vec3(.095,.055,.13);
 if(localPoint.z>.085){
   float lip=p.y+.109-.001*cos(p.x*140.)-.0028*winter*sin(p.x*64.);
   col=mix(col,vec3(.46,.19,.23),stroke(lip,.00145)*(1.-smoothstep(.013,.022,p.x)));
   col=mix(col,vec3(.65,.37,.35),stroke(p.y+.085-.25*p.x,.0012)*stroke(p.x,.007));
   float x=(p.x-.056)/.036;
   float arc=max(0.,1.-x*x);
   float slope=mix(.0075,.002,winter)*x;
   float brow=p.y-.011-.008*arc-slope;
   col=mix(col,mix(vec3(.19,.13,.2),vec3(.32,.22,.35),winter),stroke(brow,.0035-.001*x)*stroke(x,1.06));
   float y=p.y+.032-slope;
   float upper=mix((.016+.006*winter)*pow(arc,.68),-.004*arc,blink);
   float lower=mix(-(.014+.005*winter)*pow(arc,.85),-.004*arc,blink);
   float opening=min(min(upper-y,y-lower),.036*(1.-abs(x)));
   vec3 eye=mix(vec3(1.,.99,.99),vec3(.68,.64,.79),smoothstep(.003,.012,y));
   vec2 v=vec2((p.x-.052)/(.0175+winter*.001),(p.y+.031)/.022);
   float r=length(v);
   vec3 iris=mix(vec3(.04,.85,.93),vec3(.37,.55,1.),winter);
   iris=mix(iris,vec3(.038,.046,.20),smoothstep(-.74,.45,v.y));
   iris+=vec3(.12,.27,.37)*stroke(r-.63,.085)*smoothstep(.12,.7,-v.y);
   iris+=vec3(.085,.13,.18)*pow(abs(sin(atan(v.y,v.x)*15.)),5.)*stroke(r-.69,.16);
   iris=mix(iris,lash,.92*smoothstep(.76,.98,r));
   iris=mix(iris,lash,stroke(length(v*vec2(1.5,1.)),.44));
   eye=mix(eye,iris,stroke(r,1.));
   vec2 shine=v-vec2(.37*sign(localPoint.x)+.18*direction.x,.27+.055*sin(clock*2.));
   eye=mix(eye,vec3(1.),max(stroke(length(shine),.21),stroke(length(v+vec2(.28,.52)),.09)));
   col=mix(col,eye,smoothstep(-.001,.001,opening));
   float wing=stroke(y-upper-.0025-.03*max(0.,x-1.),.003+.002*smoothstep(-.9,.4,x))*stroke(x-.065,1.06);
   float lid=stroke(y-lower,.0016)*stroke(x-.56,.45);
   float flick=stroke(y-.01-.026*(x-1.),.0021)*stroke(x-1.03,.135);
   col=mix(col,lash,max(flick,max(lid,wing)));
   float cheek=stroke(mod(p.x+p.y*.4,.007)-.0035,.0008)*stroke(p.x-.067,.014)*stroke(p.y+.061,.004);
   col=mix(col,vec3(.93,.46,.42),cheek*.5);
 }
 gl_FragColor=vec4(col,1.);
}`;

export const expression = (head: T.Group, oracle: boolean) => {
  const blink = { value: 0 };
  const clock = { value: 0 };

  const material = new T.ShaderMaterial({
    uniforms: { blink, clock, winter: { value: Number(oracle) } },
    vertexShader: `varying vec3 localPoint,direction;
 void main(){
 localPoint=position;
 vec4 eye=modelViewMatrix*vec4(position,1.);
 direction=normalize(-eye.xyz)*mat3(modelViewMatrix);
 gl_Position=projectionMatrix*eye;
 }`,
    fragmentShader: ink,
  });

  head.add(new T.Mesh(oracle ? seer : duelist, material));
  const delay = Math.random() * 3;

  return (time: number) => {
    clock.value = time;
    const phase = (time + delay) % 3.87;
    blink.value = 1 - T.MathUtils.smoothstep(Math.abs(phase - 0.09), 0.012, 0.089);
  };
};

type Point = [number, number, number];

export const strand = (width: number, ...path: Point[]) => {
  const arc = new T.CatmullRomCurve3(path.map((point) => new T.Vector3(...point)));
  const g = new T.PlaneGeometry(1, 1, 6, 14);
  const p = g.getAttribute("position");
  const rgb = [];

  for (let j = 0; j < p.count; j += 1) {
    const t = 0.5 - p.getY(j);
    const v = p.getX(j) * 2;
    const center = arc.getPoint(t);
    const normal = new T.Vector3(center.x, center.y * 0.43, center.z).normalize();
    const cross = arc.getTangent(t).cross(normal).normalize();
    const size = width * (0.26 + 0.8 * Math.sin(t * 2.88)) * (1 - t ** 3);
    center.addScaledVector(cross, v * size).addScaledVector(normal, size * (1 - v * v) * 0.38);
    p.setXYZ(j, center.x, center.y, center.z);
    const brightness = 1 - 0.38 * v * v - 0.15 * t + 0.064 * Math.sin(v * 7);
    rgb.push(brightness, brightness, brightness);
  }

  g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  g.computeVertexNormals();

  return g;
};
