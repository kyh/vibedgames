import * as THREE from "three";

import { RISE, lie } from "./lie.ts";
import { inkWidth } from "./paint.ts";

const PITCH = THREE.MathUtils.degToRad(50);

/** Renderer, camera and the light of day and night. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 4, 130);
  private readonly sun = new THREE.DirectionalLight("#ffffff", Math.PI);
  private readonly look = new THREE.Vector3(32, 0, 32);
  private readonly hit = new THREE.Vector3();
  private readonly ray = new THREE.Raycaster();
  private night = 0;
  private shake = 0;
  private width = 1;
  private height = 1;
  private zoom = 1;
  private far = 0;
  private away = true;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = new THREE.Color("#a9e2dc");
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 2;
    const cam = this.sun.shadow.camera;
    cam.left = -24;
    cam.right = 24;
    cam.top = 24;
    cam.bottom = -24;
    cam.near = 1;
    cam.far = 80;
    this.scene.add(this.sun, this.sun.target);
  }

  /** Where the camera looks on the ground. */
  get aim() {
    return this.look;
  }

  /** How much larger than on a desk small things must be drawn to be read here. */
  get small() {
    return Math.min(1.7, Math.max(1, 660 / this.height));
  }

  get nightfall() {
    return this.night;
  }

  /** How many pixels tall the picture is. */
  get pixels() {
    return this.height * this.renderer.getPixelRatio();
  }

  resize(width: number, height: number, ratio: number) {
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    const lines = Math.max(320, Math.min(540, height / 2));
    inkWidth.value = (this.camera.aspect < 1 ? 0.72 : 1) / lines;
    this.zoom = this.camera.aspect < 1 ? 1.22 : 1;
    this.camera.updateProjectionMatrix();
  }

  kick(amount: number) {
    this.shake = Math.min(0.7, Math.max(this.shake, amount));
  }

  setNight(night: boolean, dt: number) {
    this.night += ((night ? 1 : 0) - this.night) * Math.min(1, dt * 0.8);
  }

  /** Follow a spot on the ground. `fresh` cuts there, as does coming from any other view. */
  follow(x: number, y: number, distance: number, dt: number, fresh: boolean) {
    const snap = fresh || this.away;
    this.away = false;
    this.hit.set(x, lie(x, y), y);
    this.camera.clearViewOffset();
    this.look.lerp(this.hit, snap ? 1 : 1 - Math.exp(-dt * 9));
    this.far += (distance - this.far) * (snap ? 1 : 1 - Math.exp(-dt * 5));
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const wobble = this.shake * this.shake;
    const d = this.far * this.zoom;
    this.camera.position.set(
      this.look.x + (Math.random() - 0.5) * wobble,
      this.look.y + Math.sin(PITCH) * d + (Math.random() - 0.5) * wobble,
      this.look.z + Math.cos(PITCH) * d,
    );
    this.camera.lookAt(this.look);
    this.light(this.look.x, this.look.z);
  }

  /** How high the picture reaches along the screen's own up, less a `share` of it at the top. */
  brim(share: number) {
    const half = Math.tan((this.camera.fov * Math.PI) / 360) * this.far * this.zoom;

    return (
      this.look.y * Math.cos(PITCH) - this.look.z * Math.sin(PITCH) + half * (1 - 2 * share) * 0.92
    );
  }

  /** The title's slow turn round a spot. */
  orbit(x: number, y: number, angle: number) {
    this.away = true;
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

  /** A near look at a row to pick from, kept clear of the panel below it, or beside it on a low screen. */
  parade(x: number, y: number, tall: number, dt: number, snap: boolean) {
    this.away = true;
    const { height, width } = this;
    const { aspect } = this.camera;
    const upright = aspect < 1;
    this.hit.set(x, tall, y);
    this.look.lerp(this.hit, snap ? 1 : 1 - Math.exp(-dt * 7));
    const low = !upright && height <= 480;
    const across = tall > 1.5 ? 14.6 : 12;
    const span = (upright ? across : 13) / (aspect * (low ? 0.44 : 1));
    const d = Math.max(upright || low ? 0 : 13.5 + tall * 3, span * 1.72);
    this.camera.position.set(this.look.x, d * 0.34 + 0.6, this.look.z + d);
    this.camera.lookAt(this.look);
    const down = low ? 0.02 : 0.19;

    this.camera.setViewOffset(
      width,
      height,
      low ? width * 0.28 : 0,
      height * (upright ? 0.22 : down),
      width,
      height,
    );
    this.light(this.look.x, this.look.z);
  }

  /** A low, near look at a row of the cast. */
  bow(x: number, y: number, angle: number) {
    this.away = true;
    this.look.set(x, 0, y);
    this.camera.clearViewOffset();
    const { aspect } = this.camera;
    const d = 18 * Math.max(1, 0.95 / aspect);
    const up = aspect < 1 ? 0.85 : 0.5;
    this.camera.position.set(x + Math.sin(angle) * d, d * up, y + Math.cos(angle) * d);
    this.camera.lookAt(x, 2, y);
    this.light(x, y);
  }

  private light(x: number, z: number) {
    const sx = Math.round(x * 4) / 4;
    const sz = Math.round(z * 4) / 4;
    this.sun.position.set(sx - 14, 25, sz + 16);
    this.sun.target.position.set(sx, 0, sz);
  }

  /** Where a screen point touches the ground. */
  pick(x: number, y: number) {
    const ndc = new THREE.Vector2((x / this.width) * 2 - 1, 1 - (y / this.height) * 2);
    this.ray.setFromCamera(ndc, this.camera);
    const { direction, origin } = this.ray.ray;

    if (direction.y >= 0) {
      return null;
    }

    for (let high = RISE * 2; high > 0; high -= 0.05) {
      this.ray.ray.at((high - origin.y) / direction.y, this.hit);

      if (lie(this.hit.x, this.hit.z) >= high) {
        return { x: this.hit.x, y: this.hit.z };
      }
    }

    this.ray.ray.at(-origin.y / direction.y, this.hit);

    return { x: this.hit.x, y: this.hit.z };
  }

  /** Tells whether something `r` wide on the ground, or the shadow it throws, is in the picture. */
  frame() {
    this.camera.updateMatrixWorld();

    const view = new THREE.Matrix4().multiplyMatrices(
      this.camera.projectionMatrix,
      this.camera.matrixWorldInverse,
    );

    const cone = new THREE.Frustum().setFromProjectionMatrix(view);
    const ball = new THREE.Sphere();

    return (x: number, z: number, r: number) => {
      ball.center.set(x + 0.8, 1.2 + lie(x, z), z - 0.9);
      ball.radius = r + 1.6;

      return cone.intersectsSphere(ball);
    };
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
