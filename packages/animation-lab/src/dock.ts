import { add, icon, iconButton } from "./fields.ts";

const sliders =
  "M3 6h4m4 0h10M3 12h10m4 0h4M3 18h6m4 0h8M7 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0M13 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0M9 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0";

const movable = (panel: HTMLElement, header: HTMLElement, compact: MediaQueryList) => {
  let x = 0;
  let y = 0;

  header.addEventListener("pointerdown", (event) => {
    if (
      compact.matches ||
      event.button !== 0 ||
      (event.target instanceof Element && event.target.closest("button"))
    ) {
      return;
    }

    const bounds = panel.getBoundingClientRect();
    x = event.clientX - bounds.left;
    y = event.clientY - bounds.top;
    header.setPointerCapture(event.pointerId);
    header.focus({ preventScroll: true });
  });

  header.addEventListener("pointermove", (event) => {
    if (header.hasPointerCapture(event.pointerId)) {
      panel.style.setProperty("--x", `${event.clientX - x - panel.offsetLeft}px`);
      panel.style.setProperty("--y", `${event.clientY - y - panel.offsetTop}px`);
    }
  });

  header.addEventListener("dblclick", () => {
    panel.style.removeProperty("--x");
    panel.style.removeProperty("--y");
  });

  header.tabIndex = -1;
  header.title = "Drag to move · Double-click to reset position";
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
  movable(panel, header, compact);
  icon(header, glyph);
  const heading = add(header, "div");
  add(heading, "strong", name);
  const subtitle = add(heading, "small", title);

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

  const resize = add(panel, "div");
  resize.tabIndex = 0;
  resize.className = "resize";
  resize.ariaLabel = `Resize ${name}`;
  resize.role = "separator";
  resize.ariaOrientation = "vertical";
  resize.ariaValueMin = "240";
  resize.ariaValueMax = "480";

  const setWidth = (w: number) => {
    const width = Math.round(Math.min(480, Math.max(240, w)));
    panel.style.width = `${width}px`;
    resize.ariaValueNow = String(width);
  };

  setWidth(300);
  let origin = 0;
  resize.addEventListener("pointerdown", (event) => {
    origin = panel.offsetWidth + (left ? -event.clientX : event.clientX);
    resize.setPointerCapture(event.pointerId);
  });
  resize.addEventListener("pointermove", (event) => {
    if (resize.hasPointerCapture(event.pointerId)) {
      setWidth(origin + (left ? event.clientX : -event.clientX));
    }
  });
  resize.addEventListener("dblclick", () => {
    setWidth(300);
  });
  resize.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.stopPropagation();
      event.preventDefault();
      setWidth(panel.offsetWidth + (event.key === (left ? "ArrowRight" : "ArrowLeft") ? 10 : -10));
    }
  });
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
