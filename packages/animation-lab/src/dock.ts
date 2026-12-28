import { add, icon, iconButton } from "./fields.ts";

const sliders =
  "M3 6h4m4 0h10M3 12h10m4 0h4M3 18h6m4 0h8M7 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0M13 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0M9 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0";

export const dock = (root: ShadowRoot, title: string) => {
  const panel = add(root, "aside");
  panel.ariaLabel = "Animation Lab";
  const header = add(panel, "header");
  icon(header, sliders);
  const heading = add(header, "div");
  add(heading, "strong", "Animation Lab");
  add(heading, "small", title);

  const show = iconButton(root, "Open Animation Lab", sliders, () => {
    display(true);
  });

  show.className = "show";

  const hide = iconButton(
    header,
    "Hide Animation Lab",
    "M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M15 4v16m-8-11 3 3-3 3",
    () => {
      display(false);
    },
  );

  const display = (visible: boolean) => {
    panel.hidden = !visible;
    show.hidden = visible;
    (visible ? hide : show).focus({ preventScroll: true });
  };

  const resize = add(panel, "div");
  resize.tabIndex = 0;
  resize.className = "resize";
  resize.ariaLabel = "Resize Animation Lab";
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
  resize.addEventListener("pointerdown", (event) => {
    resize.setPointerCapture(event.pointerId);
  });
  resize.addEventListener("pointermove", (event) => {
    if (resize.hasPointerCapture(event.pointerId)) {
      setWidth(innerWidth - event.clientX);
    }
  });
  resize.addEventListener("dblclick", () => {
    setWidth(300);
  });
  resize.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.stopPropagation();
      event.preventDefault();
      setWidth(panel.offsetWidth + (event.key === "ArrowLeft" ? 10 : -10));
    }
  });
  const content = add(panel, "section");
  const compact = matchMedia("(max-width: 760px)");

  const fit = () => {
    panel.hidden = compact.matches;
    show.hidden = !panel.hidden;
  };

  fit();
  compact.addEventListener("change", fit);

  return {
    content,
    dispose: () => {
      compact.removeEventListener("change", fit);
    },
  };
};
