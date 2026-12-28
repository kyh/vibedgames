import * as T from "three";

const ridge = () => {
  const vertices: number[] = [];
  const triangles: number[] = [];

  for (let shard = 0; shard < 52; shard += 1) {
    for (let j = 0; j < 5; j += 1) {
      const n = vertices.length / 3;
      vertices.push(
        j,
        0,
        shard,
        j + 8,
        0,
        shard,
        j,
        0.62,
        shard,
        j + 8,
        0.62,
        shard,
        j + 0.5,
        1,
        shard,
      );
      triangles.push(n, n + 1, n + 2, n + 1, n + 3, n + 2, n + 2, n + 3, n + 4);
    }
  }

  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geo.setIndex(triangles);

  return geo;
};

const vertexShader = `
uniform float age,reach;
varying vec3 facet;
varying vec3 eye;
float seed(float n){return fract(sin(n*47.13)*476.18);}
void main(){
 float id=position.z;
 float u=step(7.,position.x);
 float h=position.y;
 float phase=seed(id+4.);
 float theta=id*2.39996;
 float size=seed(id+18.);
 float rise=smoothstep(.04+phase*.14,.34+phase*.13,age);
 float life=rise*(1.-smoothstep(.58+size*.15,1.,age));
 float r=reach*(.57+.34*phase)*smoothstep(.0,.35,age);
 float angle=(mod(position.x,8.)+u)*1.256637+theta;
 float width=(.11+size*.24)*life*(h>.98?0.:.64+h*.61);
 float height=(.69+2.36*size)*h*life;
 vec2 radial=vec2(cos(theta),sin(theta));
 vec2 base=radial*(r+height*(.12+.41*phase));
 base+=vec2(-radial.y,radial.x)*height*(seed(id+8.)-.5)*.64;
 vec2 point=base+width*vec2(cos(angle),sin(angle));
 vec4 mv=modelViewMatrix*vec4(point.x,height,point.y,1.);
 eye=-mv.xyz;
 facet=vec3(h>.98?.5:u,h,phase);
 gl_Position=projectionMatrix*mv;
}`;

const fragmentShader = `
varying vec3 facet;
varying vec3 eye;
uniform float age;
void main(){
 vec3 normal=normalize(cross(dFdx(eye),dFdy(eye)));
 float rim=pow(1.-abs(dot(normal,normalize(eye))),2.);
 float light=.5+.5*dot(normal,normalize(vec3(.56,.72,.39)));
 float bevel=abs(facet.x-.5)+max(0.,facet.y-.62)/.76;
 float edge=smoothstep(.435,.5,bevel);
 float vein=abs(fract(facet.y*4.1+facet.x*.32+facet.z*2.)-.5);
 float glint=exp(-42.*vein)*.26+exp(-28.*abs(facet.y-age*2.+.13));
 float lit=clamp(.15+light*.6+.17*facet.y+glint,0.,1.);
 vec3 hue=mix(vec3(.008,.033,.17),vec3(.055,.75,1.),lit*lit);
 hue=mix(hue,vec3(.91,1.,1.),clamp(edge*.83+rim*.4+glint*.5,0.,1.));
 float alpha=(.56+.24*rim+.26*edge)*smoothstep(0.,.26,facet.y);
 alpha*=smoothstep(.05,.26,age)*(1.-smoothstep(.59,.98,age))*smoothstep(1.7,4.8,eye.z);
 gl_FragColor=vec4(hue,alpha);
 #include <colorspace_fragment>
}`;

export const iceRidge = (parent: T.Group, age: { value: number }, reach: number) => {
  const mesh = new T.Mesh(
    ridge(),
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      depthWrite: false,
      side: T.DoubleSide,
      transparent: true,
      forceSinglePass: true,
      uniforms: { age, reach: { value: reach } },
    }),
  );

  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  parent.add(mesh);
};
