export type Edge = "left" | "right" | "bottom";

export interface Position {
  x: number;
  y: number;
  width?: number;
}

export const home: Position = { x: 0, y: 0 };

export const layoutStore = (
  path: string,
  title: string,
  storage: () => Pick<Storage, "getItem" | "setItem" | "removeItem">,
) => {
  const key = (edge: Edge | "visibility") => `animation-lab:layout:${path}:${title}:${edge}`;

  const read = (edge: Edge) => {
    try {
      const values = storage().getItem(key(edge))?.split(",").map(Number);

      if (values?.length === 3 && values.every(Number.isFinite)) {
        const [x = 0, y = 0, width = 0] = values;

        return width > 0 ? { x, y, width } : { x, y };
      }
    } catch {
      return home;
    }

    return home;
  };

  const write = (edge: Edge, { x, y, width }: Position) => {
    try {
      if (x === 0 && y === 0 && width === undefined) {
        storage().removeItem(key(edge));
      } else {
        storage().setItem(key(edge), [x, y, width ?? 0].join(","));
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
      write("left", home),
      write("right", home),
      write("bottom", home),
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
