import * as T from "three";

const geometry = new T.PlaneGeometry(3.7, 3.7);

/** The dark under a fighter and where each sole meets the floor. */
export const footShadow = (scene: T.Scene, arena: T.IUniform<number>) => {
  const left = new T.Vector3();
  const right = new T.Vector3();

  const material = new T.ShaderMaterial({
    uniforms: {
      left: { value: left },
      right: { value: right },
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
      gl_FragColor=vec4(vec3(.008,.005,.02),min(1.,opacity)*(1.-smoothstep(arena-.022,arena,length(point))));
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
