import * as T from "three";
import { silhouetteLayer } from "./silhouette.ts";

const surface = `
vec3 ore = texture2D(map,vMapUv).rgb;
float brass = smoothstep(.016,.16,ore.r-ore.b);
float gem = smoothstep(.08,.42,ore.g-ore.r);
float variation = texture2D(map,vMapUv*4.).r;
float grain = texture2D(map,vMapUv*12.).r;
float luster = smoothstep(.025,.24,ore.b+variation*.42);
float occlusion = smoothstep(.002,.048,ore.g+.012*grain);
vec3 slate = ore*diffuse*mix(vec3(.54,.63,.86),vec3(1.03,1.12,1.23),luster);
vec3 alloy = mix(ore*vec3(.94,.77,.56),vec3(.81,.47,.154),.28);
diffuseColor.rgb = mix(slate,alloy*diffuse.r*2.2,brass) * (.7+.3*occlusion);
`;

const gloss = `
vec2 uvFloor=gl_FragCoord.xy/surfacePixels;
uvFloor.y=1.-uvFloor.y;
float grazing=1.-abs(dot(normal,geometryViewDir));
vec2 ripple=vec2((grain-.09)*.009,(variation-.09)*.038+(ore.b-ore.r)*.014);
vec2 sampleAt=uvFloor+ripple;
vec2 blur=vec2(.003,.012)*(1.23-.64*luster);
vec3 skyTint=mix(vec3(.072,.066,.125),vec3(.16,.17,.35),grazing);
vec3 reflection=skyTint;
if(mirrorWeight>0.){
reflection=texture2D(arenaLight,sampleAt).rgb*.32;
reflection+=.20*(texture2D(arenaLight,sampleAt+blur).rgb+texture2D(arenaLight,sampleAt-blur).rgb);
blur.x*=-.7;
blur.y*=2.;
reflection+=.14*(texture2D(arenaLight,sampleAt+blur).rgb+texture2D(arenaLight,sampleAt-blur).rgb);
reflection=mix(skyTint,reflection,mirrorWeight);
}
float spec=(.096+.27*grazing*grazing)*(.58+.65*luster)*(.62+.38*occlusion);
float edge = length(vMapUv-.5)*2.;
float halo=exp(-max(0.,1.-edge)*21.);
outgoingLight=outgoingLight*(1.-spec*.46)+reflection*spec*.84;
outgoingLight+=vec3(.26,.056,.004)*halo*(.46+.56*luster);
outgoingLight+=brass*vec3(.061,.03,.008)*occlusion+gem*vec3(.008,.15,.25);
vec3 excess=max(outgoingLight-.65,vec3(0.));
outgoingLight-=pow2(excess)/(.46+excess);
#include <opaque_fragment>
`;

export const polish = (
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  cam: T.PerspectiveCamera,
  floor: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>,
  lava: T.Object3D,
) => {
  const scale = matchMedia("(pointer: coarse)").matches ? 2 : 3;
  const target = new T.WebGLRenderTarget(160 * scale, 90 * scale);
  const mirror = new T.PerspectiveCamera();
  mirror.layers.enable(silhouetteLayer);
  const direction = new T.Vector3();
  const plane = new T.Plane();
  const up = new T.Vector3(0, 1, 0);
  const normal = new T.Vector4();
  const corner = new T.Vector4();
  const size = new T.Vector2();
  let ready = false;
  const weight = { value: 1 };
  floor.material.onBeforeCompile = (shader) => {
    shader.uniforms.mirrorWeight = weight;
    shader.uniforms.arenaLight = { value: target.texture };
    shader.uniforms.surfacePixels = { value: size };
    shader.fragmentShader = `uniform float mirrorWeight; uniform sampler2D arenaLight; uniform vec2 surfacePixels;\n${shader.fragmentShader.replace("#include <map_fragment>", surface).replace("#include <metalnessmap_fragment>", "float metalnessFactor = .09+.53*brass;").replace("#include <roughnessmap_fragment>", "float roughnessFactor = .52-.18*luster-.074*brass +.09*grain;").replace("#include <opaque_fragment>", gloss)}`;
  };

  return (live: boolean, dt: number) => {
    renderer.getDrawingBufferSize(size);
    weight.value = T.MathUtils.clamp(weight.value + (live ? 4 : -6) * dt, 0, 1);

    if (weight.value === 0) {
      return;
    }

    mirror.position.copy(cam.position);
    mirror.position.y *= -1;
    cam.getWorldDirection(direction);
    direction.y *= -1;
    mirror.lookAt(direction.add(mirror.position));
    mirror.updateMatrixWorld();
    const projection = mirror.projectionMatrix.copy(cam.projectionMatrix);
    plane.set(up, 0).applyMatrix4(mirror.matrixWorldInverse);
    normal.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    corner
      .set(Math.sign(normal.x), Math.sign(normal.y), 1, 1)
      .applyMatrix4(cam.projectionMatrixInverse);
    normal.multiplyScalar(2 / normal.dot(corner));
    const e = projection.elements;
    e[2] = normal.x;
    e[6] = normal.y;
    e[10] = normal.z + 1;
    e[14] = normal.w;
    mirror.projectionMatrixInverse.copy(projection).invert();
    const shadows = renderer.shadowMap.autoUpdate;
    const previous = renderer.getRenderTarget();
    floor.visible = false;
    lava.visible = false;
    renderer.shadowMap.autoUpdate = shadows && !ready;
    renderer.setRenderTarget(target);

    try {
      renderer.render(scene, mirror);
      ready = true;
    } finally {
      renderer.setRenderTarget(previous);
      renderer.shadowMap.autoUpdate = shadows;
      floor.visible = true;
      lava.visible = true;
    }
  };
};
