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

  if (key === "escape" && adapter.onEscape) {
    adapter.onEscape();
  } else if (match) {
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

export const cleanView = (params: URLSearchParams, automated: boolean) => {
  const ui = params.get("ui");

  return ui === "0" || (ui !== "1" && automated);
};

export const mount = (adapter: Adapter, lab: Lab) => {
  const params = new URLSearchParams(location.search);

  const initial =
    adapter.characters.find((c) => c.id === params.get("char")) ?? lab.current().character;

  lab.select(initial.id, initial.clips().find((a) => a.id === params.get("clip"))?.id);

  const prepareCapture = () => {
    for (const control of Object.values(adapter.toggles ?? {})) {
      if (control.overlay === true && control.get()) {
        control.set(false);
      }
    }

    adapter.hideOverlays?.();
  };

  if (cleanView(params, navigator.webdriver)) {
    prepareCapture();

    return null;
  }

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
    if (
      !lab.busy() &&
      !e.defaultPrevented &&
      !root.querySelector('[role="dialog"],[role="listbox"]')
    ) {
      keyboard(lab, adapter, e);
    }
  };

  window.addEventListener("keydown", handle);

  const dispose = () => {
    if (!disposed) {
      disposed = true;
      window.removeEventListener("keydown", handle);
      ui?.dispose();
      ui = undefined;
      host.remove();
    }
  };

  return {
    prepareCapture() {
      if (!disposed && params.get("ui") !== "1") {
        dispose();
        prepareCapture();
      }
    },
    refresh() {
      ui?.refresh();
    },
    dispose,
  };
};
