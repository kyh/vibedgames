import * as T from "three";

const clouds = `
  vec2 uvSky = vMapUv;
  float u = 1.0 - abs(mod(uvSky.x,2.)-1.);
  float height = uvSky.y;
  float cloud = smoothstep(.54,.69,height);
  vec2 flow = vec2(sin(37.*height+nightTime*.09),cos(30.*u+nightTime*.072));
  uvSky += flow*cloud*vec2(.0005,.0016);
  vec3 sky = texture2D(map,uvSky).rgb;
  float light = dot(sky,vec3(.27,.61,.12));
  float bright = smoothstep(.06,.84,light);
  vec3 graded = mix(sky*vec3(.64,.72,1.12),sky*vec3(1.24,.88,.59),bright);
  graded += vec3(.004,.01,.041)*(1.-bright);
  vec2 delta = vec2((u-.564)*2.72,height-.694);
  float well = exp(-dot(delta,delta)*19.);
  float ray = (delta.x-.49*delta.y)/max(.08,.75-height);
  float beams = .52+.27*sin(ray*12.+flow.x*.15)+.14*sin(24.*ray+1.)+.07*sin(63.*ray);
  float shaft = smoothstep(.45,.61,height)*(1.-smoothstep(.645,.73,height));
  graded += vec3(1.,.56,.18)*well*(.092+shaft*beams*.18)*(.11+.89*smoothstep(.06,.39,light));
  float mist = 1.-smoothstep(.0,.078,abs(height-.465));
  graded = mix(graded,vec3(.15,.21,.39)+.29*graded,mist*.57);
  diffuseColor.rgb *= graded;
`;

export const horizon = (map: T.Texture, time: { value: number }) => {
  const sky = new T.MeshBasicMaterial({ map, side: T.BackSide, fog: false, dithering: true });
  sky.onBeforeCompile = (shader) => {
    shader.uniforms.nightTime = time;
    shader.fragmentShader = `uniform float nightTime;\n${shader.fragmentShader.replace("#include <map_fragment>", clouds)}`;
  };

  return sky;
};

const magma = `
  varying vec2 p;
  uniform float t, radius;
  float hash(vec2 p){
    vec3 p3 = fract(vec3(p.xyx)*.1031);
    p3 += dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  float n(vec2 q){
    vec2 a=floor(q),b=fract(q);
    b=b*b*(3.-2.*b);
    return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
  }
  void main(){
    float r=length(p);
    float edge=max(0.,r-radius);
    vec2 q=p*1.24;
    float swell=n(q*.53+vec2(t*.125,0.));
    vec2 flow=q+vec2(swell-.5,sin(3.*swell+t*.23)*.35);
    float f=n(flow+t*.087)+.25*n(flow*3.-t*.19);
    float seam=abs(f-.57);
    float aa=min(.12,.34*fwidth(f));
    float crack=1.-smoothstep(.0,.058+aa,seam);
    float heat=exp(-seam*7.);
    float thin=exp(-edge*3.4)*(.45+.55*swell);
    vec3 color=vec3(.029,.008,.029)+vec3(.125,.019,.012)*swell;
    color+=vec3(.96,.066,.005)*heat + vec3(1.11,.435,.040)*crack;
    color+=vec3(1.4,.34,.014)*thin;
    float distanceFade=smoothstep(1.,12.,edge);
    float farBank=smoothstep(13.,27.,1./gl_FragCoord.w);
    color=mix(color,vec3(.078,.081,.19),max(.53*farBank,distanceFade));
    gl_FragColor=vec4(color,1.-smoothstep(3.,19.,edge));
    #include <colorspace_fragment>
  }
`;

export const lavaField = (time: { value: number }, radius: { value: number }) =>
  new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { t: time, radius },
    vertexShader: `
    varying vec2 p;
    void main(){
      p=position.xy;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: magma,
  });

export const cinders = (time: { value: number }, radius: { value: number }) => {
  const geometry = new T.BufferGeometry();
  const points = new Float32Array(580 * 3);

  for (let j = 0; j < points.length; j += 1) {
    points[j] = Math.random();
  }

  geometry.setAttribute("position", new T.BufferAttribute(points, 3));
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), 34);

  const sparks = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms: { clock: time, radius },
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `
      uniform float clock,radius;
      varying vec4 light;
      void main(){
        vec3 seed=position;
        float ash=step(.43,seed.z);
        float u=fract(seed.y+clock*mix(.031,.19,ash)*(.7+.57*seed.x));
        float a=seed.x*6.283185;
        float h=u*mix(8.,3.8,ash);
        float r=mix(sqrt(seed.z*2.32)*radius,radius+.4+4.*seed.z,ash);
        vec3 p=vec3(r*cos(a)+sin(clock*.73+a*41.+u*5.)*.32+u*1.4,h,r*sin(a)+cos(4.*u+a*22.+clock*.58)*.49);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        float k=.5+.5*sin(clock*2.4+a*41.);
        float opacity=smoothstep(.0,.1,u)*(1.-smoothstep(.34,1.,u))*smoothstep(2.,5.,-eye.z);
        light=vec4(mix(vec3(.59,.86,1.),vec3(1.,.38,.064),ash),opacity*(.28+.7*k)*(.46+.54*ash));
        gl_PointSize=clamp((13.+k*27.)/max(1.,-eye.z),1.,7.);
        gl_Position=projectionMatrix*eye;
      }`,
      fragmentShader: `
      varying vec4 light;
      void main(){
        vec2 uv=gl_PointCoord-.5;
        float d=dot(uv,uv);
        gl_FragColor=vec4(light.rgb,light.a*(exp(-d*28.)+.68*exp(-d*151.)));
        #include <colorspace_fragment>
      }`,
    }),
  );

  return sparks;
};
