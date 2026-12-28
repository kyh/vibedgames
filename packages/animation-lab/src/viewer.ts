import { dock } from "./dock.ts";
import {
  add,
  button,
  icon,
  iconButton,
  picker,
  choiceList,
  group,
  scrub,
  toggle,
} from "./fields.ts";
import { traces } from "./traces.ts";
import type { Adapter, Controller } from "./controller.ts";
import type { captureTools } from "./capture.ts";
import { style } from "./style.ts";

type Lab = Controller & ReturnType<typeof captureTools>;

const save = (url: string, name: string) => {
  const link = document.createElement("a");
  link.download = name;
  link.href = url;
  link.click();
};

const tools = (parent: ParentNode, lab: Lab) => {
  const message = add(parent, "p");
  message.role = "status";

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
    button(modal, "Baseline / Current · Close ×", () => {
      modal.close();
    });
    add(modal, "img").src = before.image;
    add(modal, "img").src = after.image;
    modal.showModal();
  });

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

const transport = (parent: ParentNode, lab: Lab) => {
  const rows = add(parent, "footer");
  rows.ariaLabel = "Playback";
  const bar = add(rows, "div");
  bar.className = "bar";
  iconButton(bar, "Restart", "M3 4v6h6M3 10a9 9 0 1 1 1 7", () => {
    const s = lab.state();
    lab.select(s.character, s.clip);
  });

  const prev = iconButton(bar, "Previous frame", "M5 5v14M19 5 9 12l10 7Z", () => {
    lab.step(-1);
  });

  const play = iconButton(bar, "Play", "M6 4v16l13-8Z", () => {
    lab.play(true);
  });

  const pause = iconButton(bar, "Pause", "M6 5h4v14H6zM14 5h4v14h-4z", () => {
    lab.play(false);
  });

  const next = iconButton(bar, "Next frame", "M19 5v14M5 5l10 7-10 7Z", () => {
    lab.step(1);
  });

  const out = add(bar, "span");

  const time = scrub(rows, "Time (s)", 0, 0.001, (seconds) => {
    lab.seek(seconds);
  });

  const speed = scrub(rows, "Speed", 0.1, 0.05, lab.setSpeed);
  const loop = toggle(rows, "Loop", () => lab.state().loop, lab.setLoop);

  return () => {
    const s = lab.state();
    play.hidden = s.playing;
    pause.hidden = !s.playing;
    prev.disabled = s.duration === null;
    next.disabled = s.duration === null;
    rows.classList.toggle("live", s.duration === null);
    out.textContent =
      s.duration === null ? "Live" : `${s.time.toFixed(2)} / ${s.duration.toFixed(2)} s`;
    time(s.time, s.duration ?? 1);
    speed(s.speed, 2);
    loop(s.duration === null);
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
  const library = dock(root, adapter.title, "left");
  const panel = dock(root, "", "right");
  const { content } = panel;

  const characterField = choiceList(library.content, "Characters", (id) => {
    lab.select(id);
  });

  const actionField = choiceList(content, "Actions", (id) => {
    lab.select(lab.state().character, id);
  });

  const markers = add(content, "div");
  markers.className = "events";
  const info = add(content, "p");
  const sync = transport(root, lab);
  const scene = group(content, "Stage");
  const updates: (() => void)[] = [];
  const defaults = lab.state().parameters;

  for (const [name, param] of Object.entries(adapter.parameters ?? {})) {
    const update = scrub(scene, name, param.min, param.step, (n) => {
      lab.setParameters({ [name]: n });
    });

    updates.push(() => {
      update(param.value, param.max);
    });
  }

  const cameras = Object.keys(adapter.views ?? {}).map((id) => ({ id }));

  if (cameras.length) {
    const start = { id: "Choose view" };

    const setCamera = picker(scene, "Camera", (id) => {
      lab.view(id);
      setCamera(cameras, { id });
    });

    setCamera(cameras, start);
  }

  for (const [name, control] of Object.entries(adapter.toggles ?? {})) {
    const field = toggle(scene, name, control.get, control.set);
    updates.push(() => {
      field(control.disabled?.() ?? false);
    });
  }

  let trail: ReturnType<typeof traces> = null;

  const clearTrail = () => {
    trail?.remove();
    trail = null;
  };

  if (adapter.project) {
    const field = toggle(
      scene,
      "Trails",
      () => trail !== null,

      (enabled) => {
        if (enabled && !trail) {
          trail = traces(root, adapter, lab);
        }

        if (!enabled) {
          clearTrail();
        }
      },
    );

    updates.push(() => {
      field(lab.state().duration === null);
    });
  }

  for (const [key, fn] of Object.entries(adapter.controls ?? {})) {
    button(scene, key, fn);
  }

  const checks = group(content, "Diagnostics");

  button(checks, "Run checks", () => {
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

  const results = add(checks, "div");
  results.className = "results";
  const capture = group(library.content, "Capture & compare");
  const clipTools = tools(capture, lab);

  const reset = button(content, "Reset", () => {
    lab.setSpeed(1);
    lab.setLoop(true);

    lab.setParameters(defaults);
    clearTrail();

    for (const t of Object.values(adapter.toggles ?? {})) {
      t.set(t.initial);
    }

    lab.select(initial.id, initial.clips().find((a) => a.id === params.get("clip"))?.id);
  });

  reset.className = "reset";
  icon(reset, "M3 4v6h6M3 10a9 9 0 1 1 1 7");
  let last: ReturnType<Controller["current"]>["clip"] | undefined;

  const refresh = () => {
    sync();

    for (const update of updates) {
      update();
    }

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
    clearTrail();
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

    results.replaceChildren();
    panel.subtitle.textContent = `${character.label ?? character.id} · ${clip.label ?? clip.id}`;
    characterField(adapter.characters, character);
    actionField(
      clips.map((a) => ({ ...a, group: a.group ?? ("seek" in a ? "Animations" : "Scenarios") })),
      clip,
    );

    if (checks.parentElement) {
      checks.parentElement.hidden = !("seek" in clip);
    }
  };

  refresh();

  const handle = (e: KeyboardEvent) => {
    if (!root.querySelector(":popover-open,dialog[open]")) {
      keyboard(lab, adapter, e);
    }
  };

  window.addEventListener("keydown", handle);

  return {
    refresh,
    dispose() {
      window.removeEventListener("keydown", handle);
      library.dispose();
      panel.dispose();
      host.remove();
    },
  };
};
