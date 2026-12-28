import * as T from "three";

const gloss = `
vec2 uvFloor=gl_FragCoord.xy/surfacePixels;
uvFloor.y=1.-uvFloor.y;
vec3 rock=texture2D(map,vMapUv).rgb;
float variation=texture2D(map,vMapUv*4.).r;
float grain=texture2D(map,vMapUv*12.).r;
float sheen=smoothstep(.005,.21,rock.b+variation*.45);
float grazing=1.-abs(dot(normal,normalize(vViewPosition)));
vec2 ripple=vec2((grain-.09)*.008,(variation-.09)*.033+(rock.b-rock.r)*.025);
vec2 sampleAt=uvFloor+ripple;
vec2 blur=vec2(.0025,.009)*(1.22-.71*sheen);
vec3 reflection=texture2D(arenaLight,sampleAt).rgb*.32;
reflection+=.20*(texture2D(arenaLight,sampleAt+blur).rgb+texture2D(arenaLight,sampleAt-blur).rgb);
blur.x*=-.7;
blur.y*=2.;
reflection+=.14*(texture2D(arenaLight,sampleAt+blur).rgb+texture2D(arenaLight,sampleAt-blur).rgb);
float spec=(.17+.29*grazing*grazing)*(.66+.62*sheen);
outgoingLight=outgoingLight*(1.-spec*.56)+reflection*spec;
#include <opaque_fragment>
`;

export const polish = (
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  cam: T.PerspectiveCamera,
  floor: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>,
  lava: T.Object3D,
) => {
  const target = new T.WebGLRenderTarget(...(matchMedia("(pointer: coarse)").matches ? [320, 180] as const : [480, 270] as const));
  const mirror = new T.PerspectiveCamera();
  const direction = new T.Vector3();
  const plane = new T.Plane();
  const up = new T.Vector3(0, 1, 0);
  const normal = new T.Vector4();
  const corner = new T.Vector4();
  const size = new T.Vector2();
  let ready = false;
  floor.material.onBeforeCompile = (shader) => {
    shader.uniforms.arenaLight = { value: target.texture };
    shader.uniforms.surfacePixels = { value: size };
    shader.fragmentShader = `uniform sampler2D arenaLight; uniform vec2 surfacePixels;\n${shader.fragmentShader.replace("#include <opaque_fragment>", gloss)}`;
  };

  return () => {
    renderer.getDrawingBufferSize(size);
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
