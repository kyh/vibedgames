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
  const key = (edge: Edge) => `animation-lab:layout:${path}:${title}:${edge}`;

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

  const reset = () =>
    [write("left", home), write("right", home), write("bottom", home)].every(Boolean);

  return { read, write, reset };
};
