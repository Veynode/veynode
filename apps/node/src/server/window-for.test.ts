import { expect, test } from "bun:test";

import { type Hosting, windowFor } from "./window-for";

const ago = (ms: number) => Date.now() - ms;
const at = (data: Hosting) => ({ data });
const isA = (sessionId: string) => sessionId === "a";

test("the window has the page only while it shows its chat and nobody has used another device since", () => {
  const window = at({ hosts: "a", usedAt: ago(20_000) });
  expect(windowFor([window, at({ usedAt: ago(60_000) })], isA)).toBe(window);
  expect(windowFor([window, at({ usedAt: ago(1_000) })], isA)).toBeUndefined();
  expect(windowFor([at({ hosts: "b", usedAt: ago(1_000) })], isA)).toBeUndefined();
  expect(windowFor([at({ hosts: "a", usedAt: ago(10 * 60_000) })], isA)).toBeUndefined();
  expect(windowFor([at({ hosts: "a" })], isA)).toBeUndefined();
});

test("while the person is in one window, another that shows the chat has the page", () => {
  const window = at({ hosts: "a", usedAt: ago(10 * 60_000) });
  expect(windowFor([window, at({ hosts: "b", usedAt: ago(1_000) })], isA)).toBe(window);
});
