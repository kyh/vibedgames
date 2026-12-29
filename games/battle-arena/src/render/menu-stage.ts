import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { CHAMPIONS, DEFAULT_CHAMP } from "../data/champions.ts";
import type { ModelLibrary } from "./models.ts";
import { FOREST_TIME } from "./forest/clay.ts";
import { buildGlade } from "./forest/glade.ts";
import { AnimatedCharacter } from "./animated-character.ts";
import { fovForAspect } from "./view.ts";
import { isMesh } from "./mesh.ts";

const ARC_R = 15;
const ARC_GAP = 2.35;
const CAM_Z = 11.5;
const STAGE_FOV = 45;
const HAZE = 0xbf_ea_a8;

/** From this size up the hero card stands beside the line-up, not above it. */
export const WIDE_LOBBY = "(min-width: 1100px) and (min-height: 621px)";

/** The hero card's right edge in the wide lobby, in px. */
export const HERO_CARD_EDGE = 352;

const WIDE_CAM_Z = 12.6;
const WIDE_LOOK_Y = 0.7;
const CAM_Y = 3.4;
const SELECTED_LINEUP_HALF_WIDTH = 7;
const LINEUP_MARGIN = 12;

interface Slot {
  id: string;
  char: AnimatedCharacter;
  group: THREE.Group;
  ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  baseYaw: number;
  baseZ: number;
}

export class MenuStage {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  private readonly slots: Slot[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly picks: THREE.Object3D[] = [];
  private readonly pickIds = new Map<THREE.Object3D, string>();
  private selectedId = CHAMPIONS[0]?.id ?? DEFAULT_CHAMP;
  private hoverId: string | null = null;
  private t = 0;
  private readonly wide = window.matchMedia(WIDE_LOBBY);
  private readonly clearGlade: () => void;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly onSelect: (id: string) => void;

  constructor(renderer: THREE.WebGLRenderer, lib: ModelLibrary, onSelect: (id: string) => void) {
    this.renderer = renderer;
    this.onSelect = onSelect;
    this.scene.background = new THREE.Color(HAZE);
    this.scene.fog = new THREE.Fog(HAZE, 24, 60);

    const pmrem = new THREE.PMREMGenerator(renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.3;
    pmrem.dispose();

    this.scene.add(new THREE.HemisphereLight(0xcf_e8_ff, 0x86_90_50, 0.9));
    const key = new THREE.DirectionalLight(0xff_e8_b4, 3.6);
    key.position.set(-11, 13, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 5;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.05;
    const box = key.shadow.camera;
    box.left = -17;
    box.right = 17;
    box.top = 17;
    box.bottom = -17;
    box.far = 50;
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x9c_d8_ff, 0.7);
    rim.position.set(-6, 5, -8);
    this.scene.add(rim);
    this.clearGlade = buildGlade(this.scene, window.matchMedia("(pointer:coarse)").matches);

    const n = CHAMPIONS.length;
    const ringGeo = new THREE.RingGeometry(0.8, 1, 36);

    for (const [i, c] of CHAMPIONS.entries()) {
      const group = new THREE.Group();
      const th = (i - (n - 1) / 2) * (ARC_GAP / ARC_R);
      group.position.x = Math.sin(th) * ARC_R;
      group.position.z = (Math.cos(th) - 1) * ARC_R;
      const baseYaw = Math.atan2(-group.position.x, CAM_Z - group.position.z) * 0.55;
      group.rotation.y = baseYaw;

      const scale = c.scale ?? 1;
      const char = new AnimatedCharacter(lib, c.model, c.rig === "large" ? "Large/" : "");
      char.root.traverse((o) => {
        if (!isMesh(o)) {
          return;
        }

        o.material = Array.isArray(o.material)
          ? o.material.map((mm) => mm.clone())
          : o.material.clone();
        o.castShadow = true;
        o.receiveShadow = true;
      });
      char.root.scale.setScalar(scale);
      group.add(char.root);

      if (c.weaponR !== undefined && c.weaponR !== "") {
        char.attach(lib.instance(c.weaponR), "handslot.r");
      }

      if (c.weaponL !== undefined && c.weaponL !== "") {
        char.attach(lib.instance(c.weaponL), "handslot.l");
      }

      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: c.tint,
          opacity: 0,
          side: THREE.DoubleSide,
          transparent: true,
        }),
      );

      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.04;
      group.add(ring);

      const proxy = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 2.3 * scale, 1.5),
        new THREE.MeshBasicMaterial({ visible: false }),
      );

      proxy.position.y = 1.15 * scale;
      group.add(proxy);
      this.picks.push(proxy);
      this.pickIds.set(proxy, c.id);

      this.scene.add(group);
      char.play("Idle_B", { fade: 0 });
      char.update(i * 0.37);

      this.slots.push({
        baseYaw,
        baseZ: group.position.z,
        char,
        group,
        id: c.id,
        ring,
      });
    }

    this.camera = new THREE.PerspectiveCamera(STAGE_FOV, 1, 0.1, 100);
    this.resize();
  }

  /** Programmatic select (also called from raycast hits). */
  select(id: string) {
    this.selectedId = id;
    this.onSelect(id);
  }

  private pick(clientX: number, clientY: number) {
    const ndc = new THREE.Vector2(
      (clientX / window.innerWidth) * 2 - 1,
      -(clientY / window.innerHeight) * 2 + 1,
    );

    this.raycaster.setFromCamera(ndc, this.camera);
    const [hit] = this.raycaster.intersectObjects(this.picks, false);

    if (!hit) {
      return null;
    }

    return this.pickIds.get(hit.object) ?? null;
  }

  /** Returns true while the pointer is over a champion. */
  onPointerMove(clientX: number, clientY: number) {
    this.hoverId = this.pick(clientX, clientY);

    return this.hoverId !== null;
  }

  onClick(clientX: number, clientY: number) {
    const id = this.pick(clientX, clientY);

    if (id !== null) {
      this.select(id);
    }
  }

  private selectedX() {
    return this.slots.find((s) => s.id === this.selectedId)?.group.position.x ?? 0;
  }

  update(dt: number) {
    if (this.camera.aspect < 0.8) {
      this.camera.position.x += (this.selectedX() - this.camera.position.x) * Math.min(1, 7 * dt);
    }

    this.t += dt;
    FOREST_TIME.value += dt;

    for (const s of this.slots) {
      s.char.update(dt);
      const selected = s.id === this.selectedId;
      const hovered = s.id === this.hoverId;
      const targetZ = s.baseZ + (selected ? 1.2 : 0);
      let targetScale = 1;

      if (selected) {
        targetScale = 1.12;
      } else if (hovered) {
        targetScale = 1.05;
      }

      s.group.position.z += (targetZ - s.group.position.z) * Math.min(1, 8 * dt);
      const sc = s.group.scale.x + (targetScale - s.group.scale.x) * Math.min(1, 8 * dt);
      s.group.scale.setScalar(sc);
      s.group.rotation.y = s.baseYaw + (selected ? Math.sin(this.t * 0.6) * 0.25 : 0);
      const ringMat = s.ring.material;
      let targetOp = 0;

      if (selected) {
        targetOp = 0.85 + Math.sin(this.t * 4) * 0.15;
      } else if (hovered) {
        targetOp = 0.4;
      }

      ringMat.opacity += (targetOp - ringMat.opacity) * Math.min(1, 10 * dt);
      s.ring.rotation.z += (selected ? 1.4 : 0.3) * dt;
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  private distanceToFitBesideCard(w: number, h: number) {
    const focalPx = h / 2 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const halfPx = (w - HERO_CARD_EDGE) / 2 - LINEUP_MARGIN;
    const depth = (SELECTED_LINEUP_HALF_WIDTH * focalPx) / halfPx;

    return Math.sqrt(Math.max(0, depth ** 2 - (CAM_Y - WIDE_LOOK_Y) ** 2));
  }

  resize() {
    const { innerHeight: h, innerWidth: w } = window;
    this.camera.aspect = w / h;
    this.camera.fov = fovForAspect(STAGE_FOV, this.camera.aspect);
    const wide = this.wide.matches;
    const follows = this.camera.aspect < 0.8;
    const x = follows ? this.selectedX() : 0;
    let back = CAM_Z;

    if (wide) {
      back = follows ? WIDE_CAM_Z : Math.max(WIDE_CAM_Z, this.distanceToFitBesideCard(w, h));
    }

    this.camera.position.set(x, CAM_Y, back);
    this.camera.lookAt(x, wide ? WIDE_LOOK_Y : 1.05, 0);

    if (wide) {
      this.camera.setViewOffset(w, h, -HERO_CARD_EDGE / 2, 0, w, h);
    } else {
      this.camera.clearViewOffset();
    }

    this.camera.updateProjectionMatrix();
  }

  dispose() {
    this.clearGlade();

    for (const s of this.slots) {
      s.char.dispose();
    }

    this.scene.traverse((o) => {
      if (isMesh(o)) {
        o.geometry.dispose();
        const mat = o.material;

        if (Array.isArray(mat)) {
          for (const x of mat) {
            x.dispose();
          }
        } else {
          mat.dispose();
        }
      }
    });
  }
}
