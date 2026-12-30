import {
  CircleGeometry,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  Scene,
  WebGLRenderer,
} from "three";
import { CastArt } from "./cast-effects.ts";
import { InkBatch } from "./ink-effects.ts";
import { el, icon, kit } from "./kit.ts";
import { Actor, heroIds, heroes } from "./roster.ts";
import type { Hero } from "./roster.ts";
import { createHero } from "./models.ts";
import { spells } from "./spell-effects.ts";
import "./inspect.css";

const castRadius = (hero: Hero) => {
  if (hero === 0 || hero === 6) {
    return 2.65;
  }

  if (hero === 4) {
    return 2.3;
  }

  if (hero === 9) {
    return 1.31;
  }

  return Math.abs(spells[hero].ability) + 0.5;
};

const studio = (canvas: HTMLCanvasElement) => {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, canvas });
  const scene = new Scene();
  const lens = new OrthographicCamera(-1, 1, 1, -1, 0.1, 22);
  lens.position.set(0, 1.97, -8);
  lens.lookAt(0, 1, 0);

  const shadow = new Mesh(
    new CircleGeometry(0.52, 36),
    new MeshBasicMaterial({ color: 0x11_1c_36, transparent: true, opacity: 0.19 }),
  );

  shadow.rotation.x = -Math.PI / 2;
  const ink = new InkBatch(3600);
  const sparks = new InkBatch(72);
  const art = new CastArt(ink, true);
  scene.add(shadow, ink.mesh, sparks.mesh);
  const models = new Map<Hero, ReturnType<typeof createHero>>();
  let hero: Hero = 0;
  let figure: ReturnType<typeof createHero> | undefined;

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;

    if (!w || !h) {
      return;
    }

    const aspect = w / h;
    const crown = hero === 9;
    const half = Math.max(1.15, 1 / aspect);
    lens.top = half + (crown ? 0.36 : 0);
    lens.bottom = -half;
    lens.right = ((lens.top - lens.bottom) * aspect) / 2;
    lens.left = -lens.right;
    lens.updateProjectionMatrix();

    const width = Math.min(1, Math.min(lens.right * 0.9, 1.72) / castRadius(hero));
    ink.mesh.scale.set(width, crown ? 0.55 : 1, width);
    ink.mesh.position.y = crown ? 0.72 : 0;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(w, h, false);
  };

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  const show = (id: Hero) => {
    hero = id;
    figure?.root.removeFromParent();
    const model = models.get(id) ?? createHero(id, 0);
    models.set(id, model);
    figure = model;
    model.reset();
    art.reset();
    scene.add(model.root);
    resize();

    return model;
  };

  return {
    show,
    cast: (actor: Actor) => {
      art.reset();
      art.bind(actor.id, figure?.root.getObjectByName("LeftHandMiddle1"));
      art.emit(actor, "ability");
    },
    draw: (dt: number, reduced: boolean) => {
      ink.begin(lens.position, Math.PI, -0.12);
      sparks.begin(lens.position, Math.PI, -0.12);
      art.draw(dt, reduced, sparks);
      ink.finish();
      sparks.finish();
      renderer.render(scene, lens);
    },
  };
};

export const inspectHero = (
  roster: HTMLElement,
  pick: (id: Hero) => void,
  reduced: () => boolean,
) => {
  const toggle = el("inspect");
  const panel = document.createElement("section");
  panel.id = "studio";
  panel.hidden = true;
  panel.innerHTML = `<div class="turntable"><canvas aria-label="Drag to rotate hero"></canvas></div>
  <button id="prior-hero" aria-label="Previous hero">${icon("arrow")}</button>
  <div class="bio" aria-live="polite"><span id="role"></span><strong id="pilot"></strong><b id="health"></b></div>
  <div class="poses"><button type="button" id="run" aria-pressed="false">Run</button><button type="button" id="cast">Cast</button></div>
  <button id="next-hero" aria-label="Next hero">${icon("arrow")}</button>`;
  roster.append(panel);
  const canvas = panel.querySelector("canvas");

  if (!canvas) {
    throw new TypeError("Missing hero canvas");
  }

  let booth: ReturnType<typeof studio> | undefined;
  let model: ReturnType<typeof createHero> | undefined;
  let actor = new Actor(0, 0);
  let yaw = 0.58;
  let running = false;
  let then = 0;
  let frame = 0;
  let id: Hero = 0;

  const select = (hero: Hero) => {
    id = hero;

    if (panel.hidden === true) {
      return;
    }

    actor = new Actor(1, hero);
    actor.x = 0;
    actor.z = 0;
    yaw = 0.58;
    const stats = heroes[id];
    const info = kit(id);
    panel.style.setProperty("--tint", info.tint);
    el("role").textContent = info.role;
    el("pilot").textContent = stats.name;
    el("health").textContent = `+ ${stats.hp} HP`;
    model = booth?.show(hero);
  };

  const animate = (time: number) => {
    if (panel.hidden === true || !model || !booth) {
      return;
    }

    const dt = Math.min(0.05, (time - then) / 1000);
    then = time;
    actor.vz = running ? -7 : 0;
    actor.ability = Math.max(0, actor.ability - dt);
    model.root.rotation.y = yaw;
    model.update(dt, -actor.vz, false, 0, 0, actor, reduced());
    booth.draw(dt, reduced());
    frame = requestAnimationFrame(animate);
  };

  const setOpen = (open: boolean) => {
    cancelAnimationFrame(frame);
    panel.hidden = !open;
    roster.classList.toggle("inspecting", open);
    toggle.setAttribute("aria-pressed", String(open));
    toggle.title = open ? "Show portraits" : "Inspect hero in 3D";
    toggle.innerHTML = open ? icon("grid") : "3D";

    if (open) {
      booth ??= studio(canvas);
      then = performance.now();
      select(id);
      frame = requestAnimationFrame(animate);
    }
  };

  toggle.addEventListener("click", () => {
    setOpen(panel.hidden === true);
  });
  el("next-hero").addEventListener("click", () => {
    pick(heroIds[(id + 1) % heroIds.length] ?? 0);
  });
  el("prior-hero").addEventListener("click", () => {
    pick(heroIds.at(id - 1) ?? 0);
  });
  el("run").addEventListener("click", () => {
    running = !running;
    el("run").setAttribute("aria-pressed", String(running));
  });
  el("cast").addEventListener("click", () => {
    actor.ability = heroes[id].ability;
    actor.yaw = yaw;
    booth?.cast(actor);
  });
  let pointer = 0;
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointer = e.clientX;
  });
  canvas.addEventListener("pointermove", (e) => {
    if (canvas.hasPointerCapture(e.pointerId)) {
      yaw -= (e.clientX - pointer) * 0.016;
      pointer = e.clientX;
    }
  });

  return {
    select,
    close: () => {
      setOpen(false);
    },
    active: () => panel.hidden === false,
  };
};
