import * as THREE from "three";

/** How a layer mixes with the scene: `glow` adds light and still reads in daylight, `glass` covers, `solid` writes depth. */
type Blend = "glow" | "glass" | "solid";

/** When and where an effect plays, and how it looks this time. */
export interface PlayOptions {
  /** In the space of whatever `object` was added to: the world, when that is the scene. */
  at: THREE.Vector3;
  /** Horizontal heading; its height is ignored. */
  direction?: THREE.Vector3;
  /** Which way is up from the ground there, so discs lie on a slope. Default straight up. */
  normal?: THREE.Vector3;
  size?: number;
  color?: THREE.ColorRepresentation;
}

interface Shading {
  vertex: string;
  fragment: string;
  /** GLSL both shaders can call. */
  functions?: string;
  blend?: Blend;
  /** Hides what is behind it from later layers; only `solid` does unless this says so. */
  depthWrite?: boolean;
  /** How many instances; the shader tells them apart by `id` and `seed`. */
  count?: number;
  /** The seconds of the timeline this layer draws in; outside them it costs nothing. */
  during?: readonly [number, number];
}

interface LayerOptions extends Shading {
  geometry: THREE.BufferGeometry;
}

interface StripOptions extends Shading {
  segments: number;
  rows?: number;
}

export interface LayersConfig<Field extends string> {
  /** Seconds from `play` to the last visible frame. */
  duration: number;
  /** Stay on the last frame until `stop` or the next `play`, for marks that last. */
  hold?: boolean | undefined;
  color: THREE.ColorRepresentation;
  /** Shader floats by name, with their starting values. */
  fields: Record<Field, number>;
  /** 0 to 1: how strong full-screen-ish flashes are. Pass 0 for players who ask for reduced motion or flashes. */
  flash?: number;
}

const COMMON = /* glsl */ `
uniform float p,flashScale;
uniform vec3 tint,eye;
varying vec2 st;
varying vec3 point3,seed;
flat varying float id;
const float tau=6.2831853;
float sq(float x){return x*x;}
float sat(float x){return clamp(x,0.,1.);}
float bell(float x,float w){return exp(-sq(x/w));}
float glint(vec2 v){
  vec2 d=abs(v);
  float rays=sat(1.-d.x-d.y-32.*d.x*d.y);
  return sq(rays)+.36*bell(length(v),.21);
}
float pulse(float a,float b,float c,float d){return smoothstep(a,b,p)*(1.-smoothstep(c,d,p));}
vec2 polar(float a){return vec2(cos(a),sin(a));}
mat2 spin(float a){vec2 v=polar(a);return mat2(v.x,v.y,-v.y,v.x);}
float hash(vec2 q){
  vec3 r=fract(q.xyx*vec3(.1031,.1030,.0973));
  r+=dot(r,r.yzx+33.33);return fract((r.x+r.y)*r.z);
}
float grain2(vec2 q){
  vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 q){
  mat2 m=mat2(1.66,1.24,-1.24,1.66);
  return .55*grain2(q)+.29*grain2(m*q+3.)+.16*grain2(m*m*q);
}
`;

/** Glow over a bright scene. A post-processing target is linear, where the same light looks weaker, so it covers more there. */
const GLOW_OUTPUT = /* glsl */ `
vec3 sent=gl_FragColor.rgb*opacity;
float brightest=max(sent.r,max(sent.g,sent.b));
bool unmapped=linearToOutputTexel(vec4(.5)).r<.51;
gl_FragColor=unmapped?vec4(sent,sat(sqrt(brightest)*.6)):vec4(sent,sat(brightest)*.85);
`;

const ignoreRays = () => {};

const UP = new THREE.Vector3(0, 1, 0);

const ORDER: Record<Blend, number> = { glass: 2, glow: 3, solid: 0 };

const GLOW: THREE.ShaderMaterialParameters = {
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrc: THREE.OneFactor,
  blending: THREE.CustomBlending,
};

const blending = (blend: Blend) => (blend === "glow" ? GLOW : { blending: THREE.NormalBlending });

const instanced = (geometry: THREE.BufferGeometry, count: number) => {
  if (count === 1) {
    return geometry;
  }

  const batch = new THREE.InstancedBufferGeometry();
  batch.setIndex(geometry.index);

  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    batch.setAttribute(name, attribute);
  }

  batch.instanceCount = count;

  return batch;
};

/**
 * A one-shot effect built from shader layers. Every vertex works out where it
 * is from the clock `p` and its instance's `seed`, so nothing is simulated on
 * the CPU, playing it allocates nothing, and any moment can be shown.
 *
 * Shaders are written in the effect's own space: metres, the ground at y = 0.
 */
export const createLayers = <Field extends string>(config: LayersConfig<Field>) => {
  const object = new THREE.Group();
  object.visible = false;

  const tint = new THREE.Color(config.color);
  const eye = new THREE.Vector3();
  const heading = new THREE.Quaternion();
  const clock: THREE.IUniform<number> = { value: 0 };

  const uniforms: THREE.ShaderMaterial["uniforms"] = {
    eye: { value: eye },
    flashScale: { value: config.flash ?? 1 },
    p: clock,
    tint: { value: tint },
  };

  for (const [name, value] of Object.entries(config.fields)) {
    uniforms[name] = { value };
  }

  const fieldNames = Object.keys(config.fields);
  const header = `${COMMON}${fieldNames.map((name) => `uniform float ${name};`).join("\n")}\n`;
  const layers: { during: readonly [number, number]; mesh: THREE.Mesh }[] = [];

  const layer = ({
    blend = "glow",
    count = 1,
    depthWrite = blend === "solid",
    during = [0, config.duration],
    fragment,
    functions = "",
    geometry,
    vertex,
  }: LayerOptions) => {
    const material = new THREE.ShaderMaterial({
      ...blending(blend),
      depthWrite,
      forceSinglePass: true,
      fragmentShader: `#include <logdepthbuf_pars_fragment>
${header}${functions}
void main(){
  #include <logdepthbuf_fragment>
  vec3 col=vec3(1.);
  float opacity=1.;
  ${fragment}
  opacity=sat(opacity);
  gl_FragColor=vec4(max(col,vec3(0.)),opacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ${blend === "glow" ? GLOW_OUTPUT : ""}
}`,
      side: THREE.DoubleSide,
      transparent: blend !== "solid",
      uniforms,
      vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
${header}
#define IS_VERTEX
mat3 facing;
${functions}
void main(){
  facing=mat3(modelViewMatrix)/length(modelViewMatrix[0].xyz);
  id=float(gl_InstanceID);
  seed=vec3(hash(vec2(id,41.)),hash(vec2(id,28.)),hash(vec2(id,91.)));
  st=uv;
  vec3 pos=position;
  ${vertex}
  point3=pos;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
  #include <logdepthbuf_vertex>
}`,
    });

    const mesh = new THREE.Mesh(instanced(geometry, count), material);
    mesh.frustumCulled = false;
    mesh.raycast = ignoreRays;
    mesh.renderOrder = ORDER[blend];
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      object.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
    };

    object.add(mesh);
    layers.push({ during, mesh });

    return mesh;
  };

  const strip = ({ rows = 1, segments, ...shading }: StripOptions) =>
    layer({ ...shading, geometry: new THREE.PlaneGeometry(1, 1, segments, rows) });

  /** A disc lying on the ground: `q` runs -1 to 1 across it, `r` is the distance from its centre. */
  const disk = ({ fragment, vertex, ...shading }: Shading) =>
    strip({
      ...shading,
      fragment: `vec2 q=st*2.-1.;float r=length(q);if(r>1.)discard;float angle=atan(q.y,q.x);${fragment}`,
      segments: 1,
      vertex: `vec2 q=uv*2.-1.;pos=vec3(q.x,0.,q.y);${vertex}`,
    });

  /** A billboard: set `pos` to its centre and `radius` to its half size. */
  const flare = ({ fragment, vertex, ...shading }: Shading) =>
    strip({
      ...shading,
      fragment: `vec2 q=st*2.-1.;float r=length(q);if(r>1.)discard;${fragment}opacity*=1.-smoothstep(.5,1.,r);`,
      segments: 1,
      vertex: `vec2 q=uv*2.-1.;vec2 radius=vec2(1.);pos=vec3(0.);${vertex}pos+=vec3(q*radius,0.)*facing;`,
    });

  const show = (seconds: number) => {
    clock.value = seconds;

    for (const { during, mesh } of layers) {
      mesh.visible = seconds >= during[0] && seconds <= during[1];
    }
  };

  const stop = () => {
    object.visible = false;
  };

  const effect = {
    dispose: () => {
      object.removeFromParent();

      for (const { mesh } of layers) {
        mesh.geometry.dispose();

        for (const material of [mesh.material].flat()) {
          material.dispose();
        }
      }
    },

    object,

    /** Starts it from the first frame, wherever it was. */
    play: ({ at, color = config.color, direction, normal = UP, size = 1 }: PlayOptions) => {
      object.position.copy(at);
      heading.setFromAxisAngle(UP, direction ? Math.atan2(-direction.z, direction.x) : 0);
      object.quaternion.setFromUnitVectors(UP, normal).multiply(heading);
      object.scale.setScalar(size);
      object.updateMatrixWorld();
      tint.set(color);
      object.visible = true;
      show(0);
    },

    /** True from `play` until the last frame, or until `stop` for one that holds. */
    get playing() {
      return object.visible;
    },

    set: (field: Field, value: number) => {
      const uniform = uniforms[field];

      if (uniform) {
        uniform.value = value;
      }
    },

    stop,

    /** Advances it; `delta` is in seconds and takes the game's own slow motion and pause. */
    update: (delta: number) => {
      if (!object.visible) {
        return;
      }

      const next = clock.value + delta;

      if (next < config.duration) {
        show(next);
      } else if (config.hold === true) {
        show(config.duration);
      } else {
        stop();
      }
    },
  };

  return { disk, effect, flare, layer, strip };
};

interface Effect {
  dispose: () => void;
  object: THREE.Object3D;
  play: (options: PlayOptions) => void;
  readonly playing: boolean;
  update: (delta: number) => void;
}

/** Copies of one effect, so several can play at once. When all are busy the oldest starts again. */
export const createPool = <Made extends Effect>(make: () => Made, count: number) => {
  const members = Array.from({ length: count }, make);
  const object = new THREE.Group();
  object.add(...members.map((member) => member.object));
  let next = 0;

  return {
    dispose: () => {
      object.removeFromParent();

      for (const member of members) {
        member.dispose();
      }
    },
    members,
    object,
    play: (options: PlayOptions) => {
      members[next]?.play(options);
      next = (next + 1) % members.length;
    },
    update: (delta: number) => {
      for (const member of members) {
        member.update(delta);
      }
    },
  };
};
