export type Pen = CanvasRenderingContext2D;

export const ink = "#10132a";
export const gold = "#ffc348";
export const cream = "#fff4db";
const paths = new Map<string, Path2D>();

const colorPath = (c: Pen, path: Path2D, fill: string, edge: number) => {
  if (edge > 0) {
    c.strokeStyle = ink;
    c.lineWidth = 2 * edge;
    c.stroke(path);
  }

  c.fillStyle = fill;
  c.fill(path);
};

export const paint = (c: Pen, fill: string, d: string, edge = 0) => {
  let path = paths.get(d);

  if (!path) {
    path = new Path2D(d);
    paths.set(d, path);
  }

  colorPath(c, path, fill, edge);
};

export const oval = (
  c: Pen,
  fill: string,
  x: number,
  y: number,
  rx: number,
  ry: number,
  edge = 0,
) => {
  const path = new Path2D();
  path.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  colorPath(c, path, fill, edge);
};
