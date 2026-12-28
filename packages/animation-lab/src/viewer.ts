import type { Adapter, Controller } from "./controller.ts";
import type { captureTools } from "./capture.ts";

type Lab = Controller & ReturnType<typeof captureTools>;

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

  let ui: ReturnType<typeof import("./viewer-ui.tsx").renderViewer> | undefined;
  let disposed = false;
  const defaults = lab.state().parameters;

  const reset = () => {
    lab.setSpeed(1);
    lab.setLoop(true);

    lab.setParameters(defaults);

    for (const t of Object.values(adapter.toggles ?? {})) {
      t.set(t.initial);
    }

    lab.select(initial.id, initial.clips().find((a) => a.id === params.get("clip"))?.id);
  };

  const host = document.createElement("div");
  host.id = "animation-lab";
  const root = host.attachShadow({ mode: "open" });
  document.body.append(host);

  const load = async () => {
    const { renderViewer } = await import("./viewer-ui.tsx");

    if (!disposed) {
      ui = renderViewer(root, adapter, lab, reset);
    }
  };

  void load();

  const handle = (e: KeyboardEvent) => {
    if (!e.defaultPrevented && !root.querySelector('[role="dialog"],[role="listbox"]')) {
      keyboard(lab, adapter, e);
    }
  };

  window.addEventListener("keydown", handle);

  return {
    refresh() {
      ui?.refresh();
    },
    dispose() {
      disposed = true;
      window.removeEventListener("keydown", handle);
      ui?.dispose();
      host.remove();
    },
  };
};
