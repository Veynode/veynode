import { expect, test } from "bun:test";
import { partOver, topNow } from "./part";

const box = (top: number, height: number) => ({ top, bottom: top + height });

test("the reader is at the innermost part over the start of the view, or at the first one after it", () => {
  // A paragraph, and a list with two points, of which the second has two paragraphs.
  const all = [box(0, 90), box(100, 50), box(160, 200), box(160, 40), box(300, 60)];
  expect(partOver(all, 120)).toEqual({ nth: 1, top: -20, height: 50 });
  expect(partOver(all, 170)).toEqual({ nth: 3, top: -10, height: 40 });
  expect(partOver(all, 95)).toEqual({ nth: 1, top: 5, height: 50 });
  // In that point, between its paragraphs.
  expect(partOver(all, 210)?.nth).toBe(2);
  expect(partOver(all, 400)).toBeUndefined();
});

test("as much of a part is above the view at another width, and what is in view keeps its distance", () => {
  expect(topNow({ nth: 1, top: -20, height: 50 }, 100)).toBe(-40);
  expect(topNow({ nth: 1, top: 5, height: 50 }, 100)).toBe(5);
});
