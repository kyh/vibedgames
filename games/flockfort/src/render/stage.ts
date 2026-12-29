import * as THREE from "three";

const PITCH = THREE.MathUtils.degToRad(55);

const DAYLIGHT = { ground: "#a8c97f", sky: "#fff6e2", sun: "#fff0cd" };
const NIGHTLIGHT = { ground: "#4f5f96", sky: "#9db4f0", sun: "#b9c8ff" };

/** Renderer, camera and the light of day and night. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 4, 130);
  private readonly sun = new THREE.DirectionalLight(DAYLIGHT.sun, 2.5);
  private readonly hemi = new THREE.HemisphereLight(DAYLIGHT.sky, DAYLIGHT.ground, 1.9);
  private readonly look = new THREE.Vector3(32, 0, 32);
  private readonly hit = new THREE.Vector3();
  private readonly ray = new THREE.Raycaster();
  private readonly floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly dusk = new THREE.Color();
  private night = 0;
  private shake = 0;
  private width = 1;
  private height = 1;
  private zoom = 1;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = new THREE.Color("#7fc383");
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 4;
    const cam = this.sun.shadow.camera;
    cam.left = -24;
    cam.right = 24;
    cam.top = 24;
    cam.bottom = -24;
    cam.near = 1;
    cam.far = 80;
    this.scene.add(this.sun, this.sun.target, this.hemi);
  }

  get nightfall() {
    return this.night;
  }

  resize(width: number, height: number, ratio: number) {
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.zoom = this.camera.aspect < 1 ? 1.22 : 1;
    this.camera.updateProjectionMatrix();
  }

  kick(amount: number) {
    this.shake = Math.min(0.7, Math.max(this.shake, amount));
  }

  setNight(night: boolean, dt: number) {
    this.night += ((night ? 1 : 0) - this.night) * Math.min(1, dt * 0.8);
    const k = this.night;
    this.sun.color.set(DAYLIGHT.sun).lerp(this.dusk.set(NIGHTLIGHT.sun), k);
    this.sun.intensity = 2.5 - k * 0.5;
    this.hemi.color.set(DAYLIGHT.sky).lerp(this.dusk.set(NIGHTLIGHT.sky), k);
    this.hemi.groundColor.set(DAYLIGHT.ground).lerp(this.dusk.set(NIGHTLIGHT.ground), k);
    this.hemi.intensity = 1.9 - k * 0.3;
  }

  /** Follow a spot on the ground. `snap` cuts there, for a new round or a teleport. */
  follow(x: number, y: number, distance: number, dt: number, snap: boolean) {
    this.hit.set(x, 0, y);
    this.camera.clearViewOffset();
    this.look.lerp(this.hit, snap ? 1 : Math.min(1, dt * 8));
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const wobble = this.shake * this.shake;
    const d = distance * this.zoom;
    this.camera.position.set(
      this.look.x + (Math.random() - 0.5) * wobble,
      Math.sin(PITCH) * d + (Math.random() - 0.5) * wobble,
      this.look.z + Math.cos(PITCH) * d,
    );
    this.camera.lookAt(this.look);
    this.light(this.look.x, this.look.z);
  }

  /** The title's slow turn round a spot. */
  orbit(x: number, y: number, angle: number) {
    this.look.set(x, 0, y);
    const { height, width } = this;
    const tall = this.camera.aspect < 1;
    const d = tall ? 52 : 28.5;
    this.camera.position.set(x + Math.sin(angle) * d, d * 0.62, y + Math.cos(angle) * d);
    this.camera.lookAt(x, 1.2, y);
    this.camera.setViewOffset(
      width,
      height,
      tall ? 0 : width * -0.205,
      tall ? height * 0.23 : 0,
      width,
      height,
    );
    this.light(x, y);
  }

  private light(x: number, z: number) {
    const sx = Math.round(x * 4) / 4;
    const sz = Math.round(z * 4) / 4;
    this.sun.position.set(sx - 14, 30, sz + 10);
    this.sun.target.position.set(sx, 0, sz);
  }

  /** Where a screen point touches the ground. */
  pick(x: number, y: number) {
    const ndc = new THREE.Vector2((x / this.width) * 2 - 1, 1 - (y / this.height) * 2);
    this.ray.setFromCamera(ndc, this.camera);
    const hit = this.ray.ray.intersectPlane(this.floor, this.hit);

    return hit ? { x: hit.x, y: hit.z } : null;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
