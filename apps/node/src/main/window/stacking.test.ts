import { expect, test } from "bun:test";

import { seenAt } from "./stacking";

const window = (number: number, pid: number, x: number) => ({ number, pid, box: { x, y: 0, width: 100, height: 100 } });

test("a window of the app is found only where no other app's lies over it", () => {
  // Front first: a picture of ours in flight, another app's window, then two windows of ours.
  const list = [window(9, 1, 0), window(5, 2, 50), window(1, 1, 0), window(2, 1, 120)];
  const at = (x: number) => seenAt(list, { x, y: 10 }, 1, [1, 2]);
  expect([at(10), at(60), at(170), at(500)]).toEqual([1, undefined, 2, undefined]);
});
