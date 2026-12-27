import * as T from "three";

const profile = [
  [0.185, 0.001, 0.001, -0.019],
  [0.163, 0.093, 0.1, -0.018],
  [0.117, 0.132, 0.133, -0.012],
  [0.052, 0.138, 0.144, -0.006],
  [0.012, 0.132, 0.139, -0.003],
  [-0.026, 0.125, 0.134, 0],
  [-0.037, 0.124, 0.13, 0.002],
  [-0.045, 0.123, 0.127, 0.004],
  [-0.053, 0.121, 0.122, 0.01],
  [-0.059, 0.119, 0.118, 0.016],
  [-0.066, 0.116, 0.114, 0.021],
  [-0.076, 0.11, 0.106, 0.031],
  [-0.081, 0.106, 0.101, 0.036],
  [-0.086, 0.102, 0.096, 0.039],
  [-0.092, 0.097, 0.09, 0.043],
  [-0.099, 0.091, 0.084, 0.05],
  [-0.104, 0.088, 0.081, 0.053],
  [-0.109, 0.082, 0.076, 0.0555],
  [-0.114, 0.076, 0.074, 0.058],
  [-0.121, 0.067, 0.067, 0.061],
  [-0.129, 0.056, 0.058, 0.07],
  [-0.137, 0.043, 0.048, 0.079],
  [-0.145, 0.031, 0.038, 0.087],
  [-0.151, 0.016, 0.026, 0.092],
  [-0.153, 0.008, 0.022, 0.09],
  [-0.151, 0.001, 0.013, 0.076],
] as const;

const sculptFace = (taper: number, jaw: number, bridge: number) => {
  const face = new T.PlaneGeometry(1, 1, 96, profile.length - 1);
  const points = face.getAttribute("position");

  for (const [i, [y, width, depth, center]] of profile.entries()) {
    for (let j = 0; j <= 96; j += 1) {
      const a = Math.PI * (j / 48 - 1);

      const x = width * Math.sin(a) * (taper + jaw * Math.exp(-(((y + 0.1) / 0.044) ** 2)));

      const c = Math.cos(a);

      const nose =
        bridge * Math.exp(-((x / 0.015) ** 2) - ((y + 0.077) / 0.018) ** 2) * Math.max(0, c);

      const z = center + depth * c * (1 + 0.2 * (1 - c * c)) + nose;
      const chin = T.MathUtils.smoothstep(-y, 0.075, 0.15);
      const underside = chin * (0.029 - 0.016 * jaw) * T.MathUtils.smoothstep(0.116 - z, 0, 0.141);
      points.setXYZ(i * 97 + j, x, y + underside, z);
    }
  }

  face.computeVertexNormals();

  return face;
};

const duelist = sculptFace(1, 0.082, 0.018);
const seer = sculptFace(0.96, 0, 0.016);
const guardian = sculptFace(1.02, 0.164, 0.02);

const ink = `
varying vec3 localPoint, direction;
uniform float blink, clock, winter, forge;
varying vec3 faceNormal;
float stroke(float value,float width){
 float aa=max(.0004,.55*fwidth(value));
 return 1.-smoothstep(width-aa,width+aa,abs(value));
}
void main(){
 vec2 p=vec2(abs(localPoint.x),localPoint.y);
 vec3 skin=mix(vec3(1.,.811,.716),vec3(1.,.851,.804),winter);
 skin=mix(skin,vec3(.827,.526,.394),forge);
 vec3 n=normalize(faceNormal);
 float turn=localPoint.z*7.+localPoint.x*2.-.31;
 vec3 col=skin*mix(vec3(.82,.65,.72),vec3(1.),smoothstep(-.24,-.04,turn));
 float bridge=abs(localPoint.x+.003-.34*(p.y+.078))-.003+.38*(p.y+.078);
 col*=1.-vec3(.06,.15,.16)*(1.-smoothstep(.0,.003,bridge))*stroke(p.y+.078,.007);
 if(forge>.5){
   float scar=localPoint.x-.069+.30*(p.y+.032);
   col=mix(col,vec3(.54,.23,.18),stroke(scar,.0019)*stroke(p.y+.038,.072));
   col=mix(col,vec3(1.,.72,.55),stroke(scar-.003,.001)*stroke(p.y+.038,.067));
 }
 float bangs=.04-.011*cos(72.*localPoint.x+forge*1.3)-.009*cos(107.*p.x);
 col*=1.-vec3(.075,.16,.15)*smoothstep(bangs-.006,bangs,p.y);
 col*=1.-.085*smoothstep(-.01,.026,p.y);
 col+=vec3(.014,-.082,-.06)*exp(-dot((p-vec2(.076,-.065))*34.,(p-vec2(.076,-.065))*34.));
 vec3 lash=vec3(.095,.055,.13);
 if(localPoint.z>.085){
   float side=smoothstep(.78,.99,abs(normalize(direction).x));
   float lip=p.y+.109-.002*forge*sin(55.*localPoint.x)-.001*cos(p.x*140.)-.0028*winter*sin(p.x*64.)+.004*side*smoothstep(.025,.059,p.x);
   col=mix(col,vec3(.33,.132,.17),stroke(lip,.00135+.00024*side)*(1.-smoothstep(.019+.029*side,.032+.007*forge+.025*side,p.x)));
   col=mix(col,vec3(.65,.37,.35),stroke(p.y+.085-.31*p.x,.00085)*stroke(p.x,.005));
   col+=vec3(.035,.056,.05)*stroke(p.y+.115,.0016)*stroke(p.x,.008);
   col*=1.-vec3(.08,.15,.13)*stroke(p.y+.12-p.x*.24,.00085)*(1.-smoothstep(.0,.01,p.x));
   float x=(p.x-.056)/.036;
   float arc=max(0.,1.-x*x);
   float slope=(mix(.0065,.002,winter)+.003*forge)*x;
   float brow=p.y-.011-.008*arc-slope;
   col=mix(col,mix(vec3(.19,.13,.2),vec3(.32,.22,.35),winter),stroke(brow,.003+.003*forge-.0015*x)*stroke(x,1.06));
   float y=p.y+.032-slope;
   float upper=mix((.016+.005*winter-.003*forge)*pow(arc,.68),-.004*arc,blink);
   float lower=mix(-(.014+.004*winter-.002*forge)*pow(arc,.85),-.004*arc,blink);
   float crease=stroke(y-upper-.010,.00075)*stroke(x-.18,.65);
   col=mix(col,vec3(.47,.23,.24),.68*crease);
   float opening=min(min(upper-y,y-lower),.036*(1.-abs(x)));
   vec3 eye=mix(vec3(1.,.99,.99),vec3(.68,.64,.79),smoothstep(.003,.012,y));
   vec2 v=vec2((p.x-.052)/(.0175+winter*.001),(p.y+.031)/.022);
   float r=length(v);
   vec3 iris=mix(vec3(.04,.85,.93),vec3(.37,.55,1.),winter);
   iris=mix(iris,vec3(1.,.54,.068),forge);
   iris=mix(iris,vec3(.038,.046,.20),smoothstep(-.74,.45,v.y));
   iris+=vec3(.12,.27,.37)*stroke(r-.63,.085)*smoothstep(.12,.7,-v.y);
   iris+=vec3(.085,.13,.18)*pow(abs(sin(atan(v.y,v.x)*15.)),5.)*stroke(r-.69,.16);
   iris=mix(iris,lash,.92*smoothstep(.76,.98,r));
   iris=mix(iris,lash,stroke(length(v*vec2(1.5,1.)),.44));
   eye=mix(eye,iris,stroke(r,1.));
   vec2 shine=v-vec2(.37*sign(localPoint.x)+.18*direction.x,.27+.055*sin(clock*2.));
   eye=mix(eye,vec3(1.),max(stroke(length(shine),.21),stroke(length(v+vec2(.28,.405)),.116)));
   col=mix(col,eye,smoothstep(-.001,.001,opening));
   float wing=stroke(y-upper-.0018-.048*max(0.,x-1.),.0017+.0016*smoothstep(-.9,.4,x)-.018*max(0.,x-.99))*stroke(x-.065,1.06);
   float lid=stroke(y-lower,.001)*stroke(x-.56,.45);
   float flick=stroke(y-.008-.037*(x-1.),max(0.,.00145-.011*(x-1.)))*stroke(x-1.025,.098);
   float fine=stroke(y-lower+.003+.024*(x-.81),.00062)*stroke(x-.82,.062);
   col=mix(col,lash,fine*(1.-blink));
   col=mix(col,lash,max(flick,max(lid,wing)));
   float cheek=stroke(mod(p.x+p.y*.4,.007)-.0035,.0008)*stroke(p.x-.067,.014)*stroke(p.y+.061,.004);
   col=mix(col,vec3(.93,.46,.42),cheek*.22);
 }
 float edge=abs(dot(n,normalize(direction)));
 col=mix(vec3(.155,.076,.134),col,smoothstep(.11,.265,edge));
 gl_FragColor=vec4(col,1.);
}`;

export const expression = (head: T.Group, oracle: boolean, knight: boolean) => {
  const blink = { value: 0 };
  const clock = { value: 0 };

  const material = new T.ShaderMaterial({
    uniforms: { blink, clock, forge: { value: Number(knight) }, winter: { value: Number(oracle) } },
    vertexShader: `varying vec3 localPoint,direction,faceNormal;
 void main(){
 faceNormal=normal;
 localPoint=position;
 vec4 eye=modelViewMatrix*vec4(position,1.);
 direction=normalize(isOrthographic ? vec3(0.,0.,1.) : -eye.xyz)*mat3(modelViewMatrix);
 gl_Position=projectionMatrix*eye;
 }`,
    fragmentShader: ink,
  });

  const likeness = oracle ? seer : duelist;
  head.add(new T.Mesh(knight ? guardian : likeness, material));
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
  const g = new T.PlaneGeometry(1, 1, 12, 22);
  const p = g.getAttribute("position");
  const rgb = [];

  for (let j = 0; j < p.count; j += 1) {
    const t = 0.5 - p.getY(j);
    const v = p.getX(j) * 2;
    const center = arc.getPoint(t);
    const normal = new T.Vector3(center.x, center.y * 0.43, center.z).normalize();
    const cross = arc.getTangent(t).cross(normal).normalize();
    const size = width * (0.025 + 1.02 * Math.sin(t * 2.88)) * (1 - t ** 3);
    center.addScaledVector(cross, v * size).addScaledVector(normal, size * (1 - v * v) * 0.26);
    p.setXYZ(j, center.x, center.y, center.z);

    const brightness =
      1 - 0.15 * v * v - 0.15 * t - 0.77 * Math.abs(v) ** 12 + 0.064 * Math.sin(v * 7);

    rgb.push(brightness, brightness, brightness);
  }

  g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  g.computeVertexNormals();

  return g;
};
