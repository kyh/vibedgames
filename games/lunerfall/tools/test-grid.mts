import { CELL, Grid } from "../src/sys/grid.ts";

/** One screen of floor, two solid ledges and three one-way platforms. */
export const testGrid = () => {
  const g = new Grid();
  g.fill(0, 0, 0, g.rows - 1, CELL.solid);
  g.fill(g.cols - 1, 0, g.cols - 1, g.rows - 1, CELL.solid);
  g.fill(0, g.rows - 2, g.cols - 1, g.rows - 1, CELL.solid);
  g.fill(6, 10, 10, 10, CELL.solid);
  g.fill(g.cols - 11, 10, g.cols - 7, 10, CELL.solid);
  g.fill(12, 6, 17, 6, CELL.oneWay);
  g.fill(3, 12, 7, 12, CELL.oneWay);
  g.fill(g.cols - 8, 12, g.cols - 4, 12, CELL.oneWay);

  return g;
};
