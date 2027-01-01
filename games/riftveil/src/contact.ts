import * as T from "three";

const geometry = new T.PlaneGeometry(3.7, 3.7);

export const footShadow = (scene: T.Scene, effects: T.Vector4, arena: { value: number }) => {
  const left = new T.Vector3();
  const right = new T.Vector3();

  const material = new T.ShaderMaterial({
    uniforms: {
      left: { value: left },
      right: { value: right },
      effects: { value: effects },
      arena,
    },
    depthWrite: false,
    transparent: true,
    vertexShader: `
    varying vec2 point,offset;
    void main(){
      vec4 p=modelMatrix*vec4(position,1.);
      point=p.xz;
      offset=position.xy;
      gl_Position=projectionMatrix*viewMatrix*p;
    }`,
    fragmentShader: `
    varying vec2 point,offset;
    uniform vec3 left,right;
    uniform vec4 effects;
    uniform float arena;
    float contact(vec3 foot){
      float height=max(0.,foot.y-.055);
      vec2 q=point-foot.xz;
      return exp(-dot(q,q)/(.029+height*.11)-height*5.);
    }
    void main(){
      float r2=dot(offset,offset);
      float shadow=.52*exp(-r2*4.4)+.27*exp(-r2*1.4);
      float ao=1.-(1.-contact(left))*(1.-contact(right));
      float opacity=max(shadow,.92*ao);
      vec3 glow=vec3(1.,.089,.005)*effects.x*(.89+.11*sin(14.*effects.w));
      glow+=vec3(.033,.68,1.)*effects.y+vec3(.37,.056,1.)*effects.z;
      float count=max(1.,dot(effects.xyz,vec3(1.)));
      glow/=count;
      float strength=.41*exp(-r2*2.2)*(1.-.94*ao);
      vec3 color=vec3(.008,.005,.025)+glow*strength;
      float light=dot(glow,vec3(.62))*exp(-r2*.89);
      gl_FragColor=vec4(color,min(1.,opacity+light*.31)*(1.-smoothstep(arena-.022,arena,length(point))));
      #include <colorspace_fragment>
    }`,
  });

  const patch = new T.Mesh(geometry, material);
  patch.rotation.x = -Math.PI / 2;
  patch.visible = false;
  patch.renderOrder = -1;
  scene.add(patch);
  let l: T.Object3D | undefined;
  let r: T.Object3D | undefined;

  return {
    patch,
    left,
    right,
    bind(root: T.Group) {
      l = root.getObjectByName("mixamorigLeftToeBase");
      r = root.getObjectByName("mixamorigRightToeBase");
    },
    place(x: number, z: number) {
      patch.position.set(x, 0.018, z);
      l?.getWorldPosition(left);
      r?.getWorldPosition(right);
    },
  };
};
