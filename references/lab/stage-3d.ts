import * as THREE from "three";
import { createDissolve } from "../effects/dissolve/dissolve.ts";
import { createGroundCrack } from "../effects/ground-crack/ground-crack.ts";
import { createHitBurst } from "../effects/hit-burst/hit-burst.ts";
import { createLightningRift } from "../effects/lightning-rift/lightning-rift.ts";
import { createMeteor } from "../effects/meteor/meteor.ts";
import { createPortal } from "../effects/portal/portal.ts";
import { createShield } from "../effects/shield/shield.ts";
import { createShockwave } from "../effects/shockwave/shockwave.ts";
import { createSummoningSeal } from "../effects/summoning-seal/summoning-seal.ts";
import { createWeaponTrail } from "../effects/weapon-trail/weapon-trail.ts";
import { warm } from "../effects/warm.ts";
import type { Stage } from "./main.ts";

interface Playground {
  camera: THREE.PerspectiveCamera;
  figure: THREE.Group;
  scene: THREE.Scene;
}

interface Demo {
  /** The part the frame sheet shows, and the two moments it shows in the other scenes, in seconds. */
  sheet?: Stage["sheet"];
  duration: number;
  /** Camera position, then what it looks at. */
  eye: readonly [number, number, number];
  look: readonly [number, number, number];
  setup: (playground: Playground) => (delta: number, time: number) => void;
}

interface Running {
  parent: HTMLElement;
  place: string;
  size: { height: number; width: number };
}

const crossed = (from: number, time: number, at: number) => from < at && time >= at;

const oneShot = (
  make: () => {
    object: THREE.Object3D;
    play: (options: { at: THREE.Vector3; direction?: THREE.Vector3 }) => void;
    update: (delta: number) => void;
  },
  at: THREE.Vector3,
  from = 0.1,
  direction?: THREE.Vector3,
) => {
  const setup: Demo["setup"] = ({ figure, scene }) => {
    const effect = make();
    scene.add(effect.object);
    figure.visible = false;

    return (delta, time) => {
      effect.update(delta);

      if (crossed(time - delta, time, from)) {
        effect.play(direction ? { at, direction } : { at });
      }
    };
  };

  return setup;
};

const origin = new THREE.Vector3();

const demos = {
  dissolve: {
    duration: 1.5,
    eye: [0, 1.35, 3.4],
    look: [0, 0.95, 0],
    sheet: { from: 0.14, peaks: [0.45, 0.65], until: 1.1 },
    setup: ({ figure }) => {
      const effect = createDissolve(figure);

      return (delta, time) => {
        if (crossed(time - delta, time, 0.1)) {
          effect.vanish();
        }

        effect.update(delta);
        figure.visible = effect.progress < 1;
      };
    },
  },
  "ground-crack": {
    duration: 3,
    eye: [0, 3.1, 4.6],
    look: [0, 0.2, 0],
    sheet: { from: 0.06, peaks: [0.35, 1.1], until: 2.7 },
    setup: oneShot(() => createGroundCrack(), origin, 0.06),
  },
  "hit-burst": {
    duration: 0.7,
    eye: [0, 1.4, 3.6],
    look: [0.35, 1.05, 0],
    sheet: { from: 0.04, peaks: [0.1, 0.2], until: 0.5 },
    setup: ({ figure, scene }) => {
      const effect = createHitBurst();
      scene.add(effect.object);
      figure.position.x = -0.35;

      return (delta, time) => {
        effect.update(delta);

        if (crossed(time - delta, time, 0.05)) {
          effect.play({
            at: new THREE.Vector3(0.05, 1.15, 0.45),
            direction: new THREE.Vector3(1, 0, 0),
          });
        }
      };
    },
  },
  "lightning-rift": {
    duration: 2.8,
    eye: [0.7, 1.8, 4.1],
    look: [0, 1.35, 0],
    sheet: { from: 0.18, peaks: [0.45, 0.95], until: 2.4 },
    setup: oneShot(() => createLightningRift(), new THREE.Vector3(0, 1.35, 0), 0.02),
  },
  meteor: {
    duration: 3.2,
    eye: [1.6, 3, 6.4],
    look: [-0.2, 1.1, 0],
    sheet: { from: 0.3, peaks: [0.9, 1.42], until: 2.8 },
    setup: oneShot(() => createMeteor(), origin, 0.02),
  },
  portal: {
    duration: 3.6,
    eye: [1.6, 1.7, 4.2],
    look: [0, 1.25, 0],
    sheet: { from: 0.15, peaks: [0.45, 1.6], until: 3.2 },
    setup: ({ figure, scene }) => {
      const effect = createPortal();
      effect.object.position.y = 1.3;
      scene.add(effect.object);
      figure.visible = false;

      return (delta, time) => {
        if (crossed(time - delta, time, 0.05)) {
          effect.open();
        }

        if (crossed(time - delta, time, 2.7)) {
          effect.close();
        }

        effect.update(delta);
      };
    },
  },
  shield: {
    duration: 3,
    eye: [0.6, 1.6, 4],
    look: [0, 1, 0],
    sheet: { from: 0.12, peaks: [0.88, 2.15], until: 2.45 },
    setup: ({ figure }) => {
      const effect = createShield();
      effect.object.position.y = 0.95;
      figure.add(effect.object);

      return (delta, time) => {
        const at = (moment: number) => crossed(time - delta, time, moment);

        if (at(0.05)) {
          effect.raise();
        }

        if (at(0.8)) {
          effect.hit(new THREE.Vector3(1.2, 1.5, 2));
        }

        if (at(1.25)) {
          effect.hit(new THREE.Vector3(-1.4, 0.9, 1.6));
        }

        if (at(1.85)) {
          effect.hit(new THREE.Vector3(0.2, 1.2, 2));
        }

        if (at(1.95)) {
          effect.break();
        }

        effect.update(delta);
      };
    },
  },
  shockwave: {
    duration: 1,
    eye: [0, 3, 5.6],
    look: [0, 0.2, 0],
    sheet: { from: 0.05, peaks: [0.17, 0.33], until: 0.75 },
    setup: oneShot(() => createShockwave(), origin, 0.04),
  },
  "summoning-seal": {
    duration: 4,
    eye: [0.3, 3.1, 4.7],
    look: [0, 0.8, 0],
    sheet: { from: 0.3, peaks: [1.3, 2.18], until: 3.5 },
    setup: oneShot(() => createSummoningSeal(), origin, 0.02),
  },
  "weapon-trail": {
    duration: 0.9,
    eye: [0, 1.7, 3.8],
    look: [0, 1.05, 0],
    sheet: { from: 0.24, peaks: [0.3, 0.37], until: 0.46 },
    setup: ({ figure, scene }) => {
      const effect = createWeaponTrail();
      scene.add(effect.object);
      const pivot = new THREE.Group();
      pivot.position.set(0, 1.15, 0.15);

      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.06, 0.025),
        new THREE.MeshStandardMaterial({ color: "#e8eef4", metalness: 0.7, roughness: 0.25 }),
      );

      blade.position.x = 0.85;
      blade.castShadow = true;
      pivot.add(blade);
      figure.add(pivot);
      const from = new THREE.Vector3();
      const to = new THREE.Vector3();

      return (delta, time) => {
        const u = Math.min(1, Math.max(0, (time - 0.24) / 0.2));
        const wind = Math.min(1, time / 0.2);
        const swing = 1 - (1 - u) ** 2.2;
        pivot.rotation.set(0.35, 0, 1.1 + 0.9 * wind - 3.5 * swing);
        pivot.updateWorldMatrix(true, true);

        if (u > 0 && u < 1) {
          effect.feed(
            pivot.localToWorld(from.set(0.4, 0, 0)),
            pivot.localToWorld(to.set(1.33, 0, 0)),
          );
        }

        effect.update(delta);
      };
    },
  },
} satisfies Record<string, Demo>;

export const demos3d = new Map<string, Demo>(Object.entries(demos));

const figureModel = () => {
  const figure = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: "#4a6fa8", roughness: 0.85 });
  const skin = new THREE.MeshStandardMaterial({ color: "#d9a47c", roughness: 0.75 });
  const boots = new THREE.MeshStandardMaterial({ color: "#3a2d28", roughness: 0.9 });

  const part = (
    [radius, length]: readonly [number, number],
    material: THREE.Material,
    [x, y, z]: readonly [number, number, number],
  ) => {
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 8, 18), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    figure.add(mesh);
  };

  part([0.23, 0.42], cloth, [0, 1.08, 0]);
  part([0.16, 0.06], skin, [0, 1.66, 0]);

  for (const side of [-1, 1]) {
    part([0.075, 0.46], cloth, [side * 0.33, 1.08, 0]);
    part([0.095, 0.5], boots, [side * 0.12, 0.38, 0]);
  }

  return figure;
};

const checker = (a: string, b: string) => {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext("2d");

  if (context) {
    context.fillStyle = a;
    context.fillRect(0, 0, 256, 256);
    context.fillStyle = b;
    context.fillRect(0, 0, 128, 128);
    context.fillRect(128, 128, 128, 128);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(20, 20);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  return texture;
};

const PLACES = {
  busy: { far: "#7fa6b8", floor: ["#6f8f4a", "#83a357"], light: 2.6, sky: 1.5 },
  dark: { far: "#0b0e16", floor: ["#1d2230", "#232939"], light: 0.7, sky: 0.45 },
  day: { far: "#c8dcea", floor: ["#d8cfbd", "#cdc3af"], light: 2.8, sky: 1.7 },
} as const;

const clutter = (scene: THREE.Scene) => {
  const colors = ["#d95a4e", "#e8c24a", "#4aa3d9", "#7a5ad0", "#eeeeee", "#3f7d46"];

  for (let i = 0; i < 46; i += 1) {
    const angle = i * 2.39996;
    const far = 3.4 + (i % 9) * 0.75;
    const tall = 0.5 + ((i * 7) % 11) * 0.26;

    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, tall, 0.6),
      new THREE.MeshStandardMaterial({ color: colors[i % colors.length] ?? "#ffffff" }),
    );

    box.position.set(Math.cos(angle) * far, tall / 2, -Math.abs(Math.sin(angle) * far) - 0.8);
    box.rotation.y = angle;
    box.castShadow = true;
    box.receiveShadow = true;
    scene.add(box);
  }
};

const isPlace = (name: string): name is keyof typeof PLACES => name in PLACES;

export const run3d = async (demo: Demo, { parent, place, size }: Running) => {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(size.width, size.height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  parent.append(renderer.domElement);

  const look = PLACES[isPlace(place) ? place : "day"];
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(look.far);
  scene.fog = new THREE.Fog(look.far, 9, 26);
  scene.add(new THREE.HemisphereLight("#dfeaff", "#8a7f70", look.sky));
  const sun = new THREE.DirectionalLight("#fff3df", look.light);
  sun.position.set(-3, 6, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  scene.add(sun);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshStandardMaterial({
      map: checker(look.floor[0], look.floor[1]),
      roughness: 0.95,
    }),
  );

  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  if (place === "busy") {
    clutter(scene);
  }

  const camera = new THREE.PerspectiveCamera(42, size.width / size.height, 0.1, 100);
  camera.position.set(...demo.eye);
  camera.lookAt(...demo.look);

  const figure = figureModel();
  scene.add(figure);
  const advance = demo.setup({ camera, figure, scene });
  let time = 0;
  let calls = 0;
  renderer.render(scene, camera);
  const still = renderer.info.render.calls;
  await warm(scene, { camera, renderer, scene });

  const stage: Stage = {
    calls: () => calls,
    canvas: renderer.domElement,
    duration: demo.duration,
    sheet: demo.sheet,
    step: (seconds) => {
      time += seconds;

      if (time > demo.duration + 0.6) {
        time = seconds;
      }

      advance(seconds, time);
      renderer.render(scene, camera);
      calls = renderer.info.render.calls - still;
    },
  };

  return stage;
};
