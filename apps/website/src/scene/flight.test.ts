import { expect, test } from "bun:test";

import { EYE, fly, seen } from "./flight";
import type { Quad } from "./quad";

test("what faces the one who looks is as large as it is", () => {
  const view = { x: 700, y: 300, far: 1800 };
  const at = (scale: number) => seen({ x: 700, y: 300, scale, turn: [1, 0, 0, 0] }, 400, 800, view);
  expect(at(1).flat()).toEqual([500, -100, 900, -100, 900, 700, 500, 700]);
  expect(at(0.25)[2]!.map(Math.round)).toEqual([750, 400]);
});

/** Where a transform puts a point. */
const at = (transform: string, x: number, y: number) => {
  const m = transform.slice(9, -1).split(",").map(Number) as number[];
  const w = m[3]! * x + m[7]! * y + m[15]!;
  return [(m[0]! * x + m[4]! * y + m[12]!) / w, (m[1]! * x + m[5]! * y + m[13]!) / w];
};
const desk = { left: 280, top: 577, width: 880, height: 290 } as DOMRect;
const phone: Quad = [
  [0.64672, 0.38891],
  [0.71155, 0.40041],
  [0.70285, 0.83628],
  [0.63783, 0.82099],
].map(([x, y]) => [desk.left + x! * desk.width, desk.top + y! * desk.height]);
const own = { x: 8, y: 8, w: 204, h: 441 };
const home = { x: 1000, y: 1100 };

test("the phone leaves from its screen on the desk, and gets to its place", () => {
  globalThis.innerWidth = 1440;
  globalThis.innerHeight = 900;
  const corners: Quad = [
    [8, 8],
    [212, 8],
    [212, 449],
    [8, 449],
  ];
  const [first, last] = [fly("phone", own, home, phone, desk, 0.02), fly("phone", own, home, phone, desk, 1)];
  corners.forEach(([x, y], n) => {
    const from = at(first, x, y);
    expect(from[0]! + home.x).toBeCloseTo(phone[n]![0], 0);
    expect(from[1]! + home.y).toBeCloseTo(phone[n]![1], 0);
    const to = at(last, x, y);
    expect(to[0]!).toBeCloseTo(x, 0);
    expect(to[1]!).toBeCloseTo(y, 0);
  });
});

test("how it stands on the desk is how the picture shows it", () => {
  // Without the correction for the mouse: the corners by the pose alone, a hundredth of the phone at most beside the picture's.
  const eye = { x: desk.left + desk.width * EYE.x, y: desk.top + desk.height * EYE.y, far: (desk.width * 75) / 36 };
  const pose = {
    x: 873.5,
    y: 754,
    scale: 0.292,
    turn: [0.9897, -0.0341, 0.1363, 0.0289] as [number, number, number, number],
  };
  seen(pose, own.w, own.h, eye).forEach(([x, y], n) => {
    expect(Math.abs(x - phone[n]![0])).toBeLessThan(3);
    expect(Math.abs(y - phone[n]![1])).toBeLessThan(3);
  });
});
