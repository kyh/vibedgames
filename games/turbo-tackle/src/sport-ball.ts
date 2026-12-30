import { Group, Mesh, ShaderMaterial, SphereGeometry } from "three";

export const courtBall = (basketball: boolean) => {
  const shell = new SphereGeometry(10, 40, 24);

  const skin = new ShaderMaterial({
    uniforms: { hoops: { value: basketball } },
    vertexShader: `
      varying vec3 seam;
      varying vec3 normalW;
      varying vec3 toEye;
      void main() {
        seam=normal;
        normalW=mat3(modelMatrix)*normal;
        vec4 world=modelMatrix*vec4(position,1.);
        toEye=cameraPosition-world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader: `
      uniform bool hoops;
      varying vec3 seam;
      varying vec3 normalW;
      varying vec3 toEye;
      void main() {
        vec3 p=normalize(seam);
        vec3 n=normalize(normalW);
        vec3 eye=normalize(toEye);
        vec3 sun=normalize(vec3(.68,1.,.34));
        vec3 color;
        if(hoops) {
          float groove=min(abs(p.z), min(abs(p.y), abs(abs(p.x)-.4-.23*p.z*p.z)));
          color=mix(vec3(.031,.008,.003), vec3(1.,.172,.009), smoothstep(.03,.052,groove));
        } else {
          vec3 d=abs(p);
          vec3 face=(d.x>d.y && d.x>d.z) ? p.yzx : d.y>d.z ? p.zxy : p;
          float stripe=(face.x+.18*face.y*face.y)/abs(face.z);
          color=abs(stripe)<.32? vec3(.99,.96,.82): stripe<0. ? vec3(.025,.18,.83): vec3(1.,.64,.015);
          float edge=min(abs(abs(stripe)-.32),abs(face.z)-max(abs(face.x),abs(face.y)));
          color*=mix(.32,1.,smoothstep(.002,.035,edge));
        }
        float brightness=floor(7.*clamp(.54+.54*dot(n,sun)+.16*n.y,0.,1.))/7.;
        float gloss=max(0.,dot(n, normalize(sun+eye)));
        gl_FragColor=vec4(color*mix(vec3(.29,.35,.55),vec3(1.3,1.25,1.1),brightness)+.44*smoothstep(.973,.991,gloss),1.);
        #include <colorspace_fragment>
      }`,
  });

  const root = new Group();
  root.add(new Mesh(shell, skin));

  return root;
};
