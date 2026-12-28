import { add, icon, iconButton } from "./fields.ts";

const sliders =
  "M3 6h4m4 0h10M3 12h10m4 0h4M3 18h6m4 0h8M7 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0M13 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0M9 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0";

type Edge = "left" | "right" | "bottom";

const stored = (key: string) => {
  try {
    const values = localStorage.getItem(key)?.split(",").map(Number);

    if (values?.length === 3 && values.every(Number.isFinite)) {
      return values;
    }
  } catch {
    return [];
  }

  return [];
};

const floating = (panel: HTMLElement, handle: HTMLElement, edge: Edge, title: string) => {
  const bottom = edge === "bottom";
  const key = `animation-lab:layout:${location.pathname}:${title}:${edge}`;
  const [initialX = 0, initialY = 0, initialWidth] = stored(key);
  let x = initialX;
  let y = initialY;
  let width = initialWidth;

  const save = () => {
    try {
      localStorage.setItem(key, [x, y, width ?? 0].join(","));
    } catch {
      handle.title = "Layout changes cannot be saved in this browser";
    }
  };

  const position = (dx: number, dy: number) => {
    x = dx;
    y = dy;
    panel.style.setProperty("--x", `${x}px`);
    panel.style.setProperty("--y", `${y}px`);
  };

  const pin = () => {
    position(0, 0);
    save();
  };

  position(x, y);

  const target = document.createElement("div");
  target.className = "target";
  target.ariaHidden = "true";
  let startX = 0;
  let startY = 0;
  let originX = 0;
  let originY = 0;

  handle.addEventListener("pointerdown", (event) => {
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      (!bottom && matchMedia("(max-width: 760px)").matches) ||
      (event.target instanceof Element && event.target.closest("button"))
    ) {
      return;
    }

    const bounds = panel.getBoundingClientRect();
    startX = event.clientX;
    startY = event.clientY;
    originX = bounds.left - panel.offsetLeft;
    originY = bounds.top - panel.offsetTop;
    handle.setPointerCapture(event.pointerId);
    handle.focus({ preventScroll: true });
  });

  handle.addEventListener("pointermove", (event) => {
    if (!handle.hasPointerCapture(event.pointerId)) {
      return;
    }

    const dx = event.clientX - startX;
    const dy = event.clientY - startY;

    if (!target.isConnected) {
      if (Math.hypot(dx, dy) < 4) {
        return;
      }

      target.style.left = `${panel.offsetLeft}px`;
      target.style.top = `${panel.offsetTop}px`;
      target.style.width = `${panel.offsetWidth}px`;
      target.style.height = `${panel.offsetHeight}px`;
      panel.before(target);
    }

    position(originX + dx, originY + dy);
    const bounds = panel.getBoundingClientRect();
    const snap = Math.hypot(bounds.left - panel.offsetLeft, bounds.top - panel.offsetTop) <= 28;
    panel.classList.toggle("snapping", snap);

    if (snap) {
      position(0, 0);
    }
  });

  handle.addEventListener("lostpointercapture", () => {
    if (target.isConnected) {
      target.remove();
      panel.classList.remove("snapping");
      const bounds = panel.getBoundingClientRect();

      if (x !== 0 || y !== 0) {
        position(
          Math.round(bounds.left - panel.offsetLeft),
          Math.round(bounds.top - panel.offsetTop),
        );
      }

      save();
    }
  });

  handle.addEventListener("dblclick", pin);
  handle.addEventListener("keydown", (event) => {
    if (event.key === "Home" && event.target === handle) {
      event.preventDefault();
      pin();
    }
  });

  handle.tabIndex = 0;
  handle.title = "Drag to move · Double-click or press Home to pin";

  const min = bottom ? 732 : 240;
  const max = bottom ? 1440 : 480;
  const resize = add(panel, "div");
  resize.tabIndex = 0;
  resize.className = "resize";
  resize.ariaLabel = `Resize ${panel.ariaLabel}`;
  resize.role = "separator";
  resize.ariaOrientation = "vertical";
  resize.ariaValueMin = String(min);
  resize.ariaValueMax = String(max);

  const setWidth = (w: number | undefined) => {
    width = w !== undefined && w > 0 ? Math.round(Math.min(max, Math.max(min, w))) : undefined;
    panel.style.setProperty("--width", width === undefined ? "" : `${width}px`);
    resize.ariaValueNow = String(panel.offsetWidth);
  };

  setWidth(width);
  let origin = 0;
  const direction = { left: 1, right: -1, bottom: 2 }[edge];
  resize.addEventListener("pointerdown", (event) => {
    origin = panel.offsetWidth - direction * event.clientX;
    resize.setPointerCapture(event.pointerId);
  });
  resize.addEventListener("pointermove", (event) => {
    if (resize.hasPointerCapture(event.pointerId)) {
      setWidth(origin + direction * event.clientX);
    }
  });
  resize.addEventListener("lostpointercapture", save);
  resize.addEventListener("dblclick", () => {
    setWidth(undefined);
    save();
  });
  resize.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.stopPropagation();
      event.preventDefault();
      setWidth(panel.offsetWidth + (event.key === "ArrowRight" ? direction : -direction) * 10);
      save();
    }
  });
};

export const playbackBar = (parent: ParentNode, title: string) => {
  const bar = add(parent, "footer");
  bar.ariaLabel = "Playback";
  const grip = add(bar, "div");
  grip.className = "grip";
  grip.ariaLabel = "Move playback bar";
  floating(bar, grip, "bottom", title);

  return bar;
};

export const dock = (root: ShadowRoot, title: string, side: "left" | "right") => {
  const left = side === "left";
  const name = left ? "Animation Lab" : "Inspector";
  const glyph = left ? "M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11" : sliders;
  const compact = matchMedia("(max-width: 760px)");
  const panel = add(root, "aside");
  panel.ariaLabel = name;
  panel.className = side;
  const header = add(panel, "header");
  floating(panel, header, side, title);
  icon(header, glyph);
  const heading = add(header, "div");
  add(heading, "strong", name);
  const subtitle = add(heading, "small", left ? title : "");

  const show = iconButton(root, `Open ${name}`, glyph, () => {
    display(true);
  });

  show.className = `show ${side}`;

  const hide = iconButton(
    header,
    `Hide ${name}`,
    "M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M15 4v16m-8-11 3 3-3 3",
    () => {
      display(false);
    },
  );

  const display = (visible: boolean) => {
    if (visible && compact.matches) {
      root.querySelector<HTMLButtonElement>("aside:not([hidden]) header button")?.click();
    }

    panel.hidden = !visible;
    show.hidden = visible;
    (visible ? hide : show).focus({ preventScroll: true });
  };

  const content = add(panel, "section");

  const fit = () => {
    panel.hidden = compact.matches;
    show.hidden = !panel.hidden;
  };

  fit();
  compact.addEventListener("change", fit);

  return {
    content,
    subtitle,
    dispose: () => {
      compact.removeEventListener("change", fit);
    },
  };
};
