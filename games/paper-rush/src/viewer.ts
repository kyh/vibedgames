import { createAnimationLab, threeViews } from "@vibedgames/animation-lab";
import {
  CircleGeometry,
  Color,
  GridHelper,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  SkeletonHelper,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { heroClips } from "./hero-clips.ts";
import { kit } from "./kit.ts";
import { preloadHeroes } from "./models.ts";
import { heroes, heroIds } from "./roster.ts";
import "./style.css";

const canvas = document.querySelector("#world");

if (!(canvas instanceof HTMLCanvasElement)) {
  throw new TypeError("Missing hero stage");
}

document.querySelector("#lobby")?.remove();

await preloadHeroes();

const team = new URLSearchParams(location.search).get("team") === "red" ? 1 : 0;
const scene = new Scene();

scene.background = new Color(0xf6_f3_e8);

const grid = new GridHelper(6, 24, 0x9c_a8_bf, 0xdb_de_e1);

grid.visible = false;

const shadow = new Mesh(
  new CircleGeometry(0.57, 48).rotateX(-Math.PI / 2),
  new MeshBasicMaterial({ color: 0x14_17_33, transparent: true, depthWrite: false }),
);

shadow.position.y = 0.002;

scene.add(shadow, grid);

const renderer = new WebGLRenderer({ canvas, antialias: true });
const camera = new PerspectiveCamera(32, 1, 0.04, 40);
const orbit = new OrbitControls(camera, canvas);
const stage = threeViews(camera, orbit, { distance: 4.6, facing: Math.PI, target: [0, 1, 0] });

stage.views["Three-quarter"]();

let current: { group: Group; root: Group; lines: SkeletonHelper } | undefined;
let skeleton = false;
let draw: (() => void) | undefined;

const characters = heroIds.map((hero) => {
  const label = heroes[hero].name;
  const { root, clips } = heroClips(hero, team);
  const group = new Group();
  const lines = new SkeletonHelper(root);
  group.add(root, lines);
  const body = { group, root, lines };

  const show = () => {
    if (current !== body) {
      current?.group.removeFromParent();
      current = body;
      body.lines.visible = skeleton;
      scene.add(body.group);
    }
  };

  const actions = clips.map((clip) => ({
    ...clip,
    seek: (seconds: number) => {
      show();

      return clip.seek(seconds);
    },
  }));

  return { id: label.toLowerCase(), label, detail: kit(hero).role, clips: () => actions };
});

const lab = createAnimationLab({
  ...stage,
  characters,
  canvas,
  title: "Paper Rush",
  toggles: {
    Skeleton: {
      initial: false,
      overlay: true,
      get: () => skeleton,
      set: (on) => {
        skeleton = on;

        if (current) {
          current.lines.visible = on;
        }
      },
    },
    "Ground grid": {
      initial: false,
      overlay: true,
      get: () => grid.visible,
      set: (on) => {
        grid.visible = on;
      },
    },
  },
  controls: {
    Menu: () => {
      location.href = location.pathname;
    },
  },
  info: () => "Drag to orbit · wheel to zoom",
  afterRender: (next) => {
    draw = next;
  },
});

const resize = () => {
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 0.8 ? 44 : 32;
  camera.updateProjectionMatrix();
};

resize();

addEventListener("resize", resize);

let last = performance.now();

renderer.setAnimationLoop((now) => {
  lab.tick(Math.min(0.1, Math.max(0, now - last) / 1000));
  last = now;
  orbit.update();
  const lift = current?.root.position.y ?? 0;
  shadow.material.opacity = 0.17 / (1 + lift);
  const settle = stage.follow(lift);
  renderer.render(scene, camera);
  settle();
  const pending = draw;
  draw = undefined;
  pending?.();
});

addEventListener("pagehide", (event) => {
  if (!event.persisted) {
    renderer.setAnimationLoop(null);
    lab.dispose();
    orbit.dispose();
    renderer.dispose();
  }
});
