/** Four corners, from the upper left one clockwise. */
export type Quad = [x: number, y: number][];
export type Rect = { x: number; y: number; w: number; h: number };

export const quadOf = ({ x, y, w, h }: Rect): Quad => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

/**
 * The transform that lays `from`, a part of a box, on the four corners `to`: as if the box stood there in the room.
 * All in px from the upper left corner of the box, which is where its `transform-origin` has to be.
 */
export function layOn({ x, y, w, h }: Rect, to: Quad): string {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = to as [Quad[0], Quad[0], Quad[0], Quad[0]];
  const [dx1, dy1, dx2, dy2] = [x1 - x2, y1 - y2, x3 - x2, y3 - y2];
  const [sx, sy] = [x0 - x1 + x2 - x3, y0 - y1 + y2 - y3];
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det / w;
  const i = (dx1 * sy - sx * dy1) / det / h;
  const [a, b] = [(x1 - x0) / w + g * x1, (x3 - x0) / h + i * x3];
  const [d, e] = [(y1 - y0) / w + g * y1, (y3 - y0) / h + i * y3];
  const k = 1 - g * x - i * y;
  const all = [a, d, 0, g, b, e, 0, i, 0, 0, k, 0, x0 - a * x - b * y, y0 - d * x - e * y, 0, k];
  return `matrix3d(${all.map((v) => +(v / k).toFixed(8)).join()})`;
}
