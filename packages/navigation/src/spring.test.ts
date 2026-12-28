import { expect, test } from "bun:test";
import { goesOn, placesFrom, springTo } from "./spring";

test("a page moves as one of iOS does", () => {
  const move = springTo(1, 0);
  // The left edge in Settings on iOS 27, on a screen 402 wide, at each sixtieth of a second.
  const seen = [402, 367, 306, 235, 187, 147, 114, 88, 67, 51, 38, 29, 22, 16, 12, 9, 6, 5, 3];
  for (const [i, x] of seen.entries()) expect(Math.abs(move.at((i * 1000) / 60).place * 402 - x)).toBeLessThan(8);
  expect(placesFrom(move, 0).at(-1)).toBe(0);
});

test("it goes on at the speed of the finger, and never past its place", () => {
  const flick = springTo(0.3, 1, 4);
  expect(flick.at(0).speed).toBeCloseTo(4);
  expect(flick.at(20).place).toBeGreaterThan(springTo(0.3, 1).at(20).place);
  for (const step of placesFrom(springTo(0.3, 1, 60), 0)) expect(step).toBeLessThanOrEqual(1);
  // Taken back towards where it came from, it turns round smoothly.
  expect(springTo(0.5, 0, 2).at(2).place).toBeGreaterThan(0.5);
  expect(placesFrom(springTo(0.5, 0.5), 0).at(-1)).toBe(0.5);
});

test("what the system takes over goes on where the page's own thread has brought it", () => {
  const move = springTo(0.4, 1, 2);
  const rest = placesFrom(move, 60);
  expect(rest[0]).toBe(move.at(60).place);
  expect(rest.at(-1)).toBe(1);
  // A move that is over by then has nothing left to hand over.
  expect(placesFrom(move, move.duration)).toEqual([1, 1]);
});

test("a flick goes back from anywhere, a slow finger only from past the middle", () => {
  expect(goesOn(0.06, 1.5)).toBe(true);
  expect(goesOn(0.1, 0.2)).toBe(false);
  expect(goesOn(0.6, 0)).toBe(true);
  expect(goesOn(0.7, -1.5)).toBe(false);
});
