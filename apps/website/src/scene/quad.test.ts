import { expect, test } from "bun:test";

import { layOn, quadOf, type Quad } from "./quad";

const at = (transform: string, x: number, y: number) => {
  const m = transform.slice(9, -1).split(",").map(Number) as number[];
  const w = m[3]! * x + m[7]! * y + m[15]!;
  return [(m[0]! * x + m[4]! * y + m[12]!) / w, (m[1]! * x + m[5]! * y + m[13]!) / w];
};

test("a part of a box is laid on four corners", () => {
  const part = { x: 12, y: 30, w: 200, h: 400 };
  const to: Quad = [
    [300, 100],
    [420, 130],
    [400, 380],
    [290, 350],
  ];
  const transform = layOn(part, to);
  for (const [n, [x, y]] of quadOf(part).entries()) {
    const [X, Y] = at(transform, x, y);
    expect(X).toBeCloseTo(to[n]![0], 1);
    expect(Y).toBeCloseTo(to[n]![1], 1);
  }
});
