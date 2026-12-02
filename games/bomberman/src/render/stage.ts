import * as THREE from "three";

import { INK } from "./palette.ts";

/**
 * The image pipeline: a toon-lit scene, then an ink pass that draws lines
 * wherever depth or facing jumps, like a comic's inked panel. Layer 0 is
 * inked; layer 1 (effects, decals, words) draws over without lines.
 */

export const INKED = 0;
export const FLAT = 1;

let ramp: THREE.DataTexture | null = null;

const toonRamp = () => {
  if (!ramp) {
    const data = new Uint8Array([118, 118, 118, 255, 196, 196, 196, 255, 255, 255, 255, 255]);
    ramp = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
    ramp.minFilter = THREE.NearestFilter;
    ramp.magFilter = THREE.NearestFilter;
    ramp.needsUpdate = true;
  }

  return ramp;
};

export const toon = (params: THREE.MeshToonMaterialParameters = {}) =>
  new THREE.MeshToonMaterial({ gradientMap: toonRamp(), ...params });

const POST_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const POST_FRAG = `
precision highp float;
uniform sampler2D tColor;
uniform sampler2D tNormal;
uniform sampler2D tDepth;
uniform vec2 texel;
uniform float near;
uniform float far;
uniform float thickness;
uniform vec3 ink;
uniform float saturation;
uniform float vignette;
varying vec2 vUv;

float linearDepth(vec2 uv) {
  float z = texture2D(tDepth, uv).x;
  float ndc = z * 2.0 - 1.0;
  return (2.0 * near * far) / (far + near - ndc * (far - near));
}

vec3 normalAt(vec2 uv) {
  return texture2D(tNormal, uv).xyz * 2.0 - 1.0;
}

void main() {
  vec4 base = texture2D(tColor, vUv);
  float d = linearDepth(vUv);
  vec3 n = normalAt(vUv);
  float edge = 0.0;
  vec2 o = texel * thickness;
  vec2 offs[12];
  offs[0] = vec2(o.x, 0.0);
  offs[1] = vec2(-o.x, 0.0);
  offs[2] = vec2(0.0, o.y);
  offs[3] = vec2(0.0, -o.y);
  offs[4] = vec2(o.x, o.y) * 0.707;
  offs[5] = vec2(-o.x, o.y) * 0.707;
  offs[6] = vec2(o.x, -o.y) * 0.707;
  offs[7] = vec2(-o.x, -o.y) * 0.707;
  offs[8] = vec2(o.x, 0.0) * 0.5;
  offs[9] = vec2(-o.x, 0.0) * 0.5;
  offs[10] = vec2(0.0, o.y) * 0.5;
  offs[11] = vec2(0.0, -o.y) * 0.5;

  for (int i = 0; i < 12; i++) {
    vec2 uv = vUv + offs[i];
    float dn = linearDepth(uv);
    float dd = abs(dn - d) / max(d, 0.001);
    edge = max(edge, smoothstep(0.01, 0.025, dd));
    vec3 nn = normalAt(uv);
    edge = max(edge, smoothstep(0.5, 0.8, 1.0 - dot(n, nn)) * step(dn, d + 0.5));
  }

  vec3 col = base.rgb;
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l), col, saturation);
  vec2 v = vUv - 0.5;
  col *= 1.0 - dot(v, v) * vignette;
  col = mix(col, ink, edge * 0.95);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const makeTarget = (depth: boolean, samples: number) => {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    colorSpace: THREE.SRGBColorSpace,
    samples,
    type: THREE.UnsignedByteType,
  });

  if (depth) {
    target.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  }

  return target;
};

export class Stage {
  private readonly texel = new THREE.Vector2(1, 1);
  private readonly thickness = { value: 1.5 };
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly sun: THREE.DirectionalLight;
  private readonly colorTarget: THREE.WebGLRenderTarget;
  private readonly normalTarget: THREE.WebGLRenderTarget;
  private readonly normalMaterial = new THREE.MeshNormalMaterial();
  private readonly post: THREE.ShaderMaterial;
  private readonly postScene = new THREE.Scene();
  private readonly postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private width = 1;
  private height = 1;
  pixelRatio = 1;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setClearColor(new THREE.Color("#f4a3b3"));

    this.camera = new THREE.PerspectiveCamera(30, 1, 1, 160);
    this.camera.layers.enable(FLAT);
    this.scene.background = new THREE.Color("#f4a3b3");

    const hemi = new THREE.HemisphereLight("#fffaf2", "#c9b8d6", 1.55);
    this.scene.add(hemi);
    this.sun = new THREE.DirectionalLight("#fff4e0", 1.7);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.radius = 3;
    const cam = this.sun.shadow.camera;
    cam.left = -18;
    cam.right = 18;
    cam.top = 18;
    cam.bottom = -18;
    cam.near = 1;
    cam.far = 60;
    this.scene.add(this.sun, this.sun.target);
    this.sun.layers.enableAll();

    this.colorTarget = makeTarget(false, 4);
    this.normalTarget = makeTarget(true, 0);
    this.normalTarget.texture.colorSpace = THREE.NoColorSpace;

    this.post = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      fragmentShader: POST_FRAG,
      uniforms: {
        far: { value: this.camera.far },
        ink: { value: new THREE.Color(INK) },
        near: { value: this.camera.near },
        saturation: { value: 1.2 },
        tColor: { value: this.colorTarget.texture },
        tDepth: { value: this.normalTarget.depthTexture },
        tNormal: { value: this.normalTarget.texture },
        texel: { value: this.texel },
        thickness: this.thickness,
        vignette: { value: 0.1 },
      },
      vertexShader: POST_VERT,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post);
    quad.frustumCulled = false;
    this.postScene.add(quad);
  }

  resize(width: number, height: number, pixelRatio: number) {
    this.width = width;
    this.height = height;
    this.pixelRatio = pixelRatio;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    const w = Math.max(1, Math.round(width * pixelRatio));
    const h = Math.max(1, Math.round(height * pixelRatio));
    this.colorTarget.setSize(w, h);
    this.normalTarget.setSize(w, h);
    this.texel.set(1 / w, 1 / h);
    this.thickness.value = Math.max(1.25, (h / 1080) * 2.4);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  /** Points the sun's shadow box at where the camera looks. */
  aimSun(x: number, z: number, reach: number) {
    this.sun.position.set(x + 9, 22, z - 7);
    this.sun.target.position.set(x, 0, z);
    const cam = this.sun.shadow.camera;
    const r = Math.max(10, reach);

    if (cam.right !== r) {
      cam.left = -r;
      cam.right = r;
      cam.top = r;
      cam.bottom = -r;
      cam.updateProjectionMatrix();
    }
  }

  render() {
    const { renderer, scene, camera } = this;
    camera.layers.set(INKED);
    const bg = scene.background;
    scene.background = null;
    scene.overrideMaterial = this.normalMaterial;
    renderer.setRenderTarget(this.normalTarget);
    renderer.setClearColor(0x80_80_ff, 1);
    renderer.clear();
    renderer.render(scene, camera);
    scene.overrideMaterial = null;
    scene.background = bg;
    camera.layers.enable(FLAT);
    renderer.setRenderTarget(this.colorTarget);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.postScene, this.postCamera);
  }

  get size() {
    return { height: this.height, width: this.width };
  }
}
