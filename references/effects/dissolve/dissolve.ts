import * as THREE from "three";

export interface DissolveOptions {
  /** The burning edge. */
  color?: THREE.ColorRepresentation;
  /** Width of the burning edge, 0 to 0.3. Default 0.09. */
  edge?: number;
  /** Holes across the body: 3 is large scraps, 12 is ash. Default 6. */
  grain?: number;
  /** Seconds from whole to gone. Default 1.1. */
  seconds?: number;
  /** 0 burns everywhere at once, 1 burns from the feet up. Default 0.55. */
  sweep?: number;
}

const NOISE = /* glsl */ `
varying vec4 dissolveAt;
uniform float dissolved,dissolveEdge,dissolveGrain,dissolveSweep;
uniform vec3 dissolveTint;
float dissolveHash(vec3 q){q=fract(q*.3183099+.1);q*=17.;return fract(q.x*q.y*q.z*(q.x+q.y+q.z));}
float dissolveNoise(vec3 q){
  vec3 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
  return mix(
    mix(mix(dissolveHash(i),dissolveHash(i+vec3(1,0,0)),f.x),mix(dissolveHash(i+vec3(0,1,0)),dissolveHash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(dissolveHash(i+vec3(0,0,1)),dissolveHash(i+vec3(1,0,1)),f.x),mix(dissolveHash(i+vec3(0,1,1)),dissolveHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float dissolveLeft(){
  vec3 q=dissolveAt.xyz*dissolveGrain;
  float n=.62*dissolveNoise(q)+.26*dissolveNoise(q*2.3+4.)+.12*dissolveNoise(q*5.1+9.);
  float when=mix(smoothstep(.18,.82,n),dissolveAt.w+.3*(n-.5),dissolveSweep);
  return when-mix(-.16,1.16,dissolved);
}
`;

const BURN = /* glsl */ `
  float dissolveOn=step(.0001,dissolved);
  float dissolveHot=(1.-smoothstep(0.,dissolveEdge,dissolveRest))*dissolveOn;
  float dissolveChar=(1.-smoothstep(dissolveEdge,dissolveEdge*2.6,dissolveRest))*(1.-dissolveHot)*dissolveOn;
  if(!gl_FrontFacing)outgoingLight=vec3(.012)+dissolveTint*.22*dissolveChar;
  outgoingLight*=mix(1.,.3,dissolveChar);
  outgoingLight=mix(outgoingLight,mix(dissolveTint*1.1,vec3(1.6,1.15,.6),pow(dissolveHot,5.)),dissolveHot);
  #include <opaque_fragment>
`;

const ATTRIBUTE = "dissolvePoint";

/** Another effect on the character, such as a shield, has shaders of its own and is left alone. */
const isEffect = (mesh: THREE.Mesh) =>
  [mesh.material].flat().some((material) => material instanceof THREE.ShaderMaterial);

const isMesh = (node: THREE.Object3D): node is THREE.Mesh => node instanceof THREE.Mesh;

const placeOf = (target: THREE.Object3D, meshes: readonly THREE.Mesh[]) => {
  target.updateWorldMatrix(true, true);
  const inverse = target.matrixWorld.clone().invert();
  const point = new THREE.Vector3();

  const clouds = meshes.map((mesh) => {
    if (mesh instanceof THREE.SkinnedMesh) {
      mesh.skeleton.update();
    }

    const into = inverse.clone().multiply(mesh.matrixWorld);
    const { count } = mesh.geometry.getAttribute("position");
    const points = new Float32Array(count * 4);

    for (let i = 0; i < count; i += 1) {
      mesh
        .getVertexPosition(i, point)
        .applyMatrix4(into)
        .toArray(points, i * 4);
    }

    return { count, mesh, points };
  });

  const box = new THREE.Box3();

  for (const { count, points } of clouds) {
    for (let i = 0; i < count; i += 1) {
      box.expandByPoint(point.fromArray(points, i * 4));
    }
  }

  const size = box.getSize(new THREE.Vector3());
  const widest = Math.max(size.x, size.y, size.z, 1e-6);

  for (const { count, points } of clouds) {
    for (let i = 0; i < count; i += 1) {
      point.fromArray(points, i * 4).sub(box.min);
      points[i * 4 + 3] = point.y / Math.max(size.y, 1e-6);
      point.divideScalar(widest).toArray(points, i * 4);
    }
  }

  return clouds;
};

const withPoints = (from: THREE.BufferGeometry, points: Float32Array) => {
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(from.index);

  for (const [name, attribute] of Object.entries(from.attributes)) {
    geometry.setAttribute(name, attribute);
  }

  geometry.morphAttributes = from.morphAttributes;
  geometry.morphTargetsRelative = from.morphTargetsRelative;
  geometry.groups = from.groups;
  geometry.boundingBox = from.boundingBox;
  geometry.boundingSphere = from.boundingSphere;
  geometry.setAttribute(ATTRIBUTE, new THREE.BufferAttribute(points, 4));

  return geometry;
};

/**
 * Burns a model away, or back in, keeping its own materials, lights and
 * shadows. Works on any mesh with built-in three.js materials, skinned ones too.
 *
 * Make it when the character spawns, not when it dies, and keep one alive while
 * the game runs: three.js throws the shaders away with the last one.
 */
export const createDissolve = (target: THREE.Object3D, options: DissolveOptions = {}) => {
  const seconds = options.seconds ?? 1.1;
  const dissolved: THREE.IUniform<number> = { value: 0 };

  const shared = {
    dissolved,
    dissolveEdge: { value: options.edge ?? 0.09 },
    dissolveGrain: { value: options.grain ?? 6 },
    dissolveSweep: { value: options.sweep ?? 0.55 },
    dissolveTint: { value: new THREE.Color(options.color ?? "#ff5310") },
  };

  const made: THREE.Material[] = [];
  let heading = 0;

  const wear = <Kind extends THREE.Material>(material: Kind, lit: boolean) => {
    const own = material.clone();

    if (lit && own.side === THREE.FrontSide) {
      own.shadowSide ??= THREE.BackSide;
      own.side = THREE.DoubleSide;
    }

    own.onBeforeCompile = (shader, renderer) => {
      material.onBeforeCompile(shader, renderer);
      Object.assign(shader.uniforms, shared);
      shader.vertexShader =
        `attribute vec4 ${ATTRIBUTE};varying vec4 dissolveAt;\n${shader.vertexShader}`.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>\ndissolveAt=${ATTRIBUTE};`,
        );
      shader.fragmentShader = `${NOISE}${shader.fragmentShader}`
        .replace(
          "#include <clipping_planes_fragment>",
          "#include <clipping_planes_fragment>\nfloat dissolveRest=dissolveLeft();\nif(dissolveRest<0.)discard;",
        )
        .replace("#include <opaque_fragment>", lit ? BURN : "#include <opaque_fragment>");
    };

    own.customProgramCacheKey = () => `${material.customProgramCacheKey()}-dissolve`;
    made.push(own);

    return own;
  };

  const meshes: THREE.Mesh[] = [];

  target.traverse((node) => {
    if (isMesh(node) && !isEffect(node)) {
      meshes.push(node);
    }
  });

  const worn = placeOf(target, meshes).map(({ mesh, points }) => {
    const { customDepthMaterial: depth, customDistanceMaterial: distance } = mesh;
    const { geometry, material } = mesh;

    mesh.geometry = withPoints(geometry, points);
    mesh.material = Array.isArray(material)
      ? material.map((one) => wear(one, true))
      : wear(material, true);
    mesh.customDepthMaterial = wear(depth ?? new THREE.MeshDepthMaterial(), false);
    mesh.customDistanceMaterial = wear(distance ?? new THREE.MeshDistanceMaterial(), false);

    return { depth, distance, geometry, material, mesh };
  });

  return {
    /** Burns back in, from nothing to whole: a spawn. */
    appear: () => {
      dissolved.value = 1;
      heading = -1;
    },

    /** Puts the model's own geometry and materials back. */
    dispose: () => {
      for (const { depth, distance, geometry, material, mesh } of worn) {
        const borrowed = mesh.geometry;
        Object.assign(mesh, {
          customDepthMaterial: depth,
          customDistanceMaterial: distance,
          geometry,
          material,
        });

        // WARNING: disposing a geometry frees every buffer it lists, so hand back the model's own ones first.
        for (const name of Object.keys(geometry.attributes)) {
          borrowed.deleteAttribute(name);
        }

        borrowed.setIndex(null);
        borrowed.dispose();
      }

      for (const material of made) {
        material.dispose();
      }
    },

    /** 0 is whole, 1 is gone. Hide or remove the model at 1. */
    get progress() {
      return dissolved.value;
    },

    update: (delta: number) => {
      if (heading === 0) {
        return;
      }

      dissolved.value = Math.min(1, Math.max(0, dissolved.value + (heading * delta) / seconds));

      if (dissolved.value === 0 || dissolved.value === 1) {
        heading = 0;
      }
    },

    /** Burns away, from whole to nothing: a death. */
    vanish: () => {
      dissolved.value = 0;
      heading = 1;
    },
  };
};
