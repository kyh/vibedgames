import { traces } from "./traces.ts";
import type { Adapter, Controller } from "./controller.ts";
import type { captureTools } from "./capture.ts";
import { style } from "./style.ts";

type Lab = Controller & ReturnType<typeof captureTools>;

const add = <K extends keyof HTMLElementTagNameMap>(parent: ParentNode, tag: K, text = "") => {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.append(element);

  return element;
};

const button = (parent: ParentNode, text: string, click: () => void) => {
  const b = add(parent, "button", text);
  b.addEventListener("click", click);

  return b;
};

const save = (url: string, name: string) => {
  const link = document.createElement("a");
  link.download = name;
  link.href = url;
  link.click();
};

const tools = (parent: ParentNode, lab: Lab, adapter: Adapter) => {
  const message = add(parent, "p");

  const task = (label: string, run: () => Promise<void>) =>
    button(parent, label, () => {
      message.textContent = "Capturing…";

      const execute = async () => {
        try {
          await run();
          message.textContent = "Done";
        } catch (error) {
          message.textContent = String(error);
        }
      };

      void execute();
    });

  task("Screenshot", async () => {
    save(await lab.screenshot(), "pose.png");
  });
  task("Record 3 seconds", async () => {
    const blob = await lab.record();
    const url = URL.createObjectURL(blob);
    save(url, blob.type.includes("mp4") ? "clip.mp4" : "clip.webm");
    URL.revokeObjectURL(url);
  });

  const sheet = task("Contact sheet", async () => {
    save(await lab.captureContactSheet(), "poses.jpg");
  });

  const baseline = task("Save baseline", async () => {
    await lab.baseline();
  });

  const compare = task("Compare", async () => {
    const { before, after } = await lab.compare();

    if (!before.image.startsWith("data:image/jpeg")) {
      throw new Error("Invalid baseline");
    }

    const modal = add(parent, "dialog");
    modal.addEventListener("close", () => {
      modal.remove();
    });
    button(modal, "Baseline   /   Current                                      Close ×", () => {
      modal.close();
    });
    add(modal, "img").src = before.image;
    add(modal, "img").src = after.image;
    modal.showModal();
  });

  for (const [name, p] of Object.entries(adapter.parameters ?? {})) {
    const label = add(parent, "label", name);
    const input = add(label, "input");
    Object.assign(input, { type: "range", min: p.min, max: p.max, step: p.step, value: p.value });
    input.addEventListener("input", () => {
      lab.setParameters({ [name]: input.valueAsNumber });
    });
  }

  const onion = task("Onion skin", async () => {
    const url = await lab.onionSkin();
    const modal = add(parent, "dialog");
    modal.addEventListener("close", () => {
      modal.remove();
    });
    button(modal, "Previous / current / next · Close ×", () => {
      modal.close();
    });
    const img = add(modal, "img");
    img.style.width = "100%";
    img.src = url;
    modal.showModal();
  });

  return [sheet, baseline, compare, onion];
};

const transport = (root: ShadowRoot, lab: Lab) => {
  const bar = add(root, "footer");
  button(bar, "Restart", () => {
    const s = lab.state();
    lab.select(s.character, s.clip);
  });

  const prev = button(bar, "−1", () => {
    lab.step(-1);
  });

  const play = button(bar, "Pause", () => {
    lab.play(!lab.state().playing);
  });

  const next = button(bar, "+1", () => {
    lab.step(1);
  });

  const loop = button(bar, "Loop", () => {
    lab.setLoop(!lab.state().loop);
  });

  const speed = add(bar, "select");
  speed.ariaLabel = "Playback speed";

  for (const value of [0.1, 0.25, 0.5, 1, 1.5, 2]) {
    add(speed, "option", `${value}×`).value = String(value);
  }

  speed.addEventListener("change", () => {
    lab.setSpeed(Number(speed.value));
  });
  const slider = add(bar, "input");
  slider.type = "range";
  slider.step = "any";
  slider.ariaLabel = "Time in seconds";
  slider.addEventListener("input", () => {
    lab.seek(slider.valueAsNumber);
  });
  const out = add(bar, "output");

  return () => {
    const s = lab.state();
    play.textContent = s.playing ? "Pause" : "Play";
    loop.ariaPressed = String(s.loop);

    for (const el of [prev, next, loop, slider]) {
      el.disabled = s.duration === null;
    }

    speed.value = String(s.speed);
    slider.max = String(s.duration ?? 1);
    slider.value = String(s.time);
    out.textContent =
      s.duration === null ? "Live" : `${s.time.toFixed(2)} / ${s.duration.toFixed(2)} s`;
  };
};

const keyboard = (lab: Lab, adapter: Adapter, event: KeyboardEvent) => {
  if (
    event.ctrlKey ||
    event.altKey ||
    event.metaKey ||
    event.composedPath()[0] instanceof HTMLInputElement
  ) {
    return;
  }

  const { character, clip, clips } = lab.current();
  const key = event.key.toLowerCase();
  const match = clips.find((a) => a.key?.toLowerCase() === key);

  if (match) {
    lab.select(character.id, match.id);
  } else if (key === "arrowleft" || key === "arrowright") {
    const chars = adapter.characters;

    const target =
      chars[
        (chars.indexOf(character) + chars.length + (key === "arrowleft" ? -1 : 1)) % chars.length
      ];

    if (target) {
      lab.select(target.id);
    }
  } else if (key === "arrowup" || key === "arrowdown") {
    const target =
      clips[(clips.indexOf(clip) + clips.length + (key === "arrowup" ? -1 : 1)) % clips.length];

    if (target) {
      lab.select(character.id, target.id);
    }
  } else {
    return;
  }

  event.preventDefault();
};

export const mount = (adapter: Adapter, lab: Lab) => {
  const params = new URLSearchParams(location.search);

  const initial =
    adapter.characters.find((c) => c.id === params.get("char")) ?? lab.current().character;

  lab.select(initial.id, initial.clips().find((a) => a.id === params.get("clip"))?.id);
  const host = add(document.body, "div");
  host.id = "animation-lab";
  const root = host.attachShadow({ mode: "open" });
  add(root, "style", style);
  const left = add(root, "aside");
  add(left, "h1", "Animation Lab");
  add(left, "strong", adapter.title);
  add(left, "h2", "Characters");
  const search = add(left, "input");
  search.type = "search";
  search.placeholder = "Filter roster";

  const roster = adapter.characters.map((c) =>
    button(left, c.label ?? c.id, () => {
      lab.select(c.id);
    }),
  );

  search.addEventListener("input", () => {
    for (const b of roster) {
      b.hidden = !b.textContent.toLowerCase().includes(search.value.toLowerCase());
    }
  });

  add(left, "h2", "Capture & compare");
  const clipTools = tools(left, lab, adapter);
  const right = add(root, "aside");
  const title = add(right, "strong");
  const actions = add(right, "div");
  actions.className = "actions";
  const info = add(right, "p");
  const controls = add(right, "div");
  controls.className = "controls";

  for (const [key, fn] of Object.entries({ ...adapter.controls, ...adapter.views })) {
    button(controls, key, fn);
  }

  let trail: ReturnType<typeof traces> = null;

  if (adapter.project) {
    button(controls, "Trails", () => {
      if (trail) {
        trail.remove();
        trail = null;
      } else {
        trail = traces(root, adapter, lab);
      }
    });
  }

  const markers = add(right, "div");

  const inspect = button(right, "Run checks", () => {
    results.replaceChildren();

    for (const f of lab.analyze()) {
      const text = [f.status, f.check, f.joint, f.measured?.toFixed(2)].join(" ");

      const b = button(results, text, () => {
        if (f.time !== undefined) {
          lab.seek(f.time);
        }
      });

      b.className = f.status;
      b.title = f.detail;

      if (f.status === "fail") {
        add(b, "small", f.detail);
      }
    }
  });

  const results = add(right, "div");
  inspect.after(results);

  const sync = transport(root, lab);
  let last: ReturnType<Controller["current"]>["clip"] | undefined;

  const refresh = () => {
    sync();
    trail?.render();
    const { clip, clips, character } = lab.current();
    const description = [clip.detail, adapter.info?.()].filter(Boolean).join("\n");

    if (info.textContent !== description) {
      info.textContent = description;
    }

    if (clip === last) {
      return;
    }

    last = clip;
    trail?.remove();
    trail = null;
    markers.replaceChildren();

    if ("seek" in clip) {
      for (const event of clip.events ?? []) {
        button(markers, event.label, () => {
          lab.seek(event.time);
        });
      }
    }

    for (const b of clipTools) {
      b.disabled = !("seek" in clip);
    }

    title.textContent = clip.label ?? clip.id;
    results.replaceChildren();
    actions.replaceChildren();

    for (const [i, b] of roster.entries()) {
      b.ariaPressed = String(adapter.characters[i] === character);
    }

    let previous = "";

    for (const action of clips) {
      const group = action.group ?? ("seek" in action ? "Animations" : "Scenarios");

      if (group !== previous) {
        add(actions, "h2", group);
      }

      previous = group;

      const b = button(
        actions,
        [action.key, action.label ?? action.id].filter(Boolean).join(" · "),
        () => {
          lab.select(character.id, action.id);
        },
      );

      b.ariaPressed = String(action === clip);
      b.title = action.detail ?? action.id;
    }

    actions.querySelector("[aria-pressed=true]")?.scrollIntoView({ block: "nearest" });
    inspect.hidden = !("seek" in clip);
  };

  refresh();

  const handle = (e: KeyboardEvent) => {
    keyboard(lab, adapter, e);
  };

  window.addEventListener("keydown", handle);

  return {
    refresh,
    dispose() {
      window.removeEventListener("keydown", handle);
      host.remove();
    },
  };
};
