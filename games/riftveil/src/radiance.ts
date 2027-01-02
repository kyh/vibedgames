import * as T from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

const highlights = `
  vec3 sampleFire(vec2 d) {
    vec3 c = texture2D(source, vUv + pixel*d).rgb;
    float energy = max(c.r,max(c.g,c.b));
    return min(c,vec3(2.6))*smoothstep(.54,1.43,energy);
  }
  void main(){
    vec3 shine = sampleFire(vec2(-1.,-1.))+sampleFire(vec2(-1.,1.))
                +sampleFire(vec2(1.,-1.))+sampleFire(vec2(1.,1.));
    gl_FragColor=vec4(shine*.125,1.);
  }
`;

const soften = `
  void main(){
    vec2 across = pixel * 5.4;
    vec3 sum = texture2D(source,vUv).rgb * 4.;
    sum += texture2D(source,vUv+across).rgb;
    sum += texture2D(source,vUv-across).rgb;
    across.x = -across.x;
    sum += texture2D(source,vUv+across).rgb;
    sum += texture2D(source,vUv-across).rgb;
    gl_FragColor=vec4(sum*.125,1.);
  }
`;

const grade = `
  uniform sampler2D bloom;
  uniform float strength;
  void main(){
    vec3 c = texture2D(source,vUv).rgb;
    vec2 stepUV = pixel*9.;
    vec3 glow = texture2D(bloom,vUv+vec2(stepUV.x,0.)).rgb+
                texture2D(bloom,vUv-vec2(stepUV.x,0.)).rgb+
                texture2D(bloom,vUv+vec2(0.,stepUV.y)).rgb+
                texture2D(bloom,vUv-vec2(0.,stepUV.y)).rgb;
    c += strength * glow * (.14+.36*smoothstep(.006,.115,dot(c,vec3(.26,.65,.09))));
    float value=dot(c,vec3(.26,.65,.09));
    vec2 edge = (vUv-.5)*2.;
    float corner = dot(edge,edge);
    c *= 1.-.062*corner*corner;
    c *= mix(vec3(.93,.99,1.07),vec3(1.04,1.015,.987),smoothstep(.02,.64,value));
    vec3 excess=max(c-.64,vec3(0.));
    c -= excess*excess/(.42+excess);
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
    float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    gl_FragColor.rgb += (noise-.5)/255.;
  }
`;

const pass = (
  source: T.Texture,
  pixel: T.Vector2,
  fragment: string,
  uniforms: Record<string, T.IUniform> = {},
) =>
  new FullScreenQuad(
    new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { source: { value: source }, pixel: { value: pixel }, ...uniforms },
      vertexShader: `varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `varying vec2 vUv;uniform sampler2D source;uniform vec2 pixel;\n${fragment}`,
    }),
  );

const supportsHdr = (renderer: T.WebGLRenderer) => {
  const gl = renderer.getContext();

  if (
    !(gl instanceof WebGL2RenderingContext) ||
    !renderer.extensions.has("EXT_color_buffer_float")
  ) {
    return false;
  }

  const samples: unknown = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);

  return samples instanceof Int32Array && samples.includes(4);
};

/** Preserve bright spells in linear color until the final pass. Keep the studio and HUD independent. */
export const radiance = (
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  cam: T.Camera,
  mobile: boolean,
) => {
  const direct = () => {
    renderer.render(scene, cam);
  };

  if (mobile || !supportsHdr(renderer)) {
    return direct;
  }

  const size = new T.Vector2();
  const pixel = new T.Vector2();

  const light = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    samples: 4,
    resolveDepthBuffer: false,
  });

  const narrow = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const broad = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const strength = { value: 0.14 };
  const extract = pass(light.texture, pixel, highlights);
  const scatter = pass(narrow.texture, pixel, soften);
  const display = pass(light.texture, pixel, grade, { bloom: { value: broad.texture }, strength });

  return (reduced: boolean, overloaded: boolean) => {
    renderer.getDrawingBufferSize(size);
    const { x, y } = size;
    const samples = overloaded ? 0 : 4;

    if (light.samples !== samples) {
      light.dispose();
      light.samples = samples;
    }

    light.setSize(x, y);
    narrow.setSize(Math.ceil(x / 4), Math.ceil(y / 4));
    broad.setSize(Math.ceil(x / 8), Math.ceil(y / 8));
    pixel.set(1 / x, 1 / y);
    strength.value = reduced ? 0.044 : 0.145;
    const previous = renderer.getRenderTarget();

    try {
      renderer.setRenderTarget(light);
      direct();
      renderer.setRenderTarget(narrow);
      extract.render(renderer);
      renderer.setRenderTarget(broad);
      scatter.render(renderer);
    } finally {
      renderer.setRenderTarget(previous);
    }

    display.render(renderer);
  };
};
