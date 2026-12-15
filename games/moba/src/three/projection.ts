export const DEPTH = 0.64;
export const LIFT = Math.sqrt(1 - DEPTH ** 2);

export interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
  zoom: number;
}

export const project = (frame: Frame, x: number, y: number, elevation: number) => ({
  x: frame.width / 2 + (x - frame.x) * frame.zoom,
  y: frame.height / 2 + ((y - frame.y) * DEPTH - elevation * LIFT) * frame.zoom,
});

export const unproject = (frame: Frame, x: number, y: number, elevation: number) => ({
  x: frame.x + (x - frame.width / 2) / frame.zoom,
  y: frame.y + ((y - frame.height / 2) / frame.zoom + elevation * LIFT) / DEPTH,
});
