export type Edge = "left" | "right" | "bottom";

/** Panel sizes in pixels: width for the side panels, height for the timeline. */
export const sizes = {
  left: { min: 200, initial: 260, max: 420 },
  right: { min: 240, initial: 300, max: 480 },
  bottom: { min: 110, initial: 250, max: 560 },
};

export const clampSize = (edge: Edge, size: number) =>
  Math.round(Math.min(sizes[edge].max, Math.max(sizes[edge].min, size)));

export const layoutStore = (
  path: string,
  title: string,
  storage: () => Pick<Storage, "getItem" | "setItem" | "removeItem">,
) => {
  const key = (name: Edge | "visibility") => `animation-lab:layout:${path}:${title}:${name}`;

  const read = (edge: Edge) => {
    try {
      const size = Number(storage().getItem(key(edge)) ?? Number.NaN);

      return Number.isFinite(size) ? clampSize(edge, size) : sizes[edge].initial;
    } catch {
      return sizes[edge].initial;
    }
  };

  const write = (edge: Edge, size: number) => {
    try {
      if (size === sizes[edge].initial) {
        storage().removeItem(key(edge));
      } else {
        storage().setItem(key(edge), String(size));
      }

      return true;
    } catch {
      return false;
    }
  };

  const visibility = () => {
    try {
      return new URLSearchParams(storage().getItem(key("visibility")) ?? "");
    } catch {
      return new URLSearchParams();
    }
  };

  const saveVisibility = (settings: URLSearchParams) => {
    try {
      if (settings.size) {
        storage().setItem(key("visibility"), settings.toString());
      } else {
        storage().removeItem(key("visibility"));
      }

      return true;
    } catch {
      return false;
    }
  };

  const reset = () =>
    [
      write("left", sizes.left.initial),
      write("right", sizes.right.initial),
      write("bottom", sizes.bottom.initial),
      saveVisibility(new URLSearchParams()),
    ].every(Boolean);

  return { read, write, visibility, saveVisibility, reset };
};

export const panelVisibility = (settings: URLSearchParams, compact: boolean) => ({
  left: compact ? settings.get("drawer") === "left" : !settings.has("left"),
  right: compact ? settings.get("drawer") === "right" : !settings.has("right"),
  bottom: !settings.has(compact ? "compact-bar" : "bottom"),
});

export const setPanel = (
  settings: URLSearchParams,
  compact: boolean,
  edge: Edge,
  open: boolean,
) => {
  const next = new URLSearchParams(settings);

  if (compact && edge !== "bottom") {
    if (open) {
      next.set("drawer", edge);
    } else {
      next.delete("drawer");
    }
  } else {
    const name = compact ? "compact-bar" : edge;

    if (open) {
      next.delete(name);
    } else {
      next.set(name, "hidden");
    }
  }

  return next;
};
