import { expect, test } from "bun:test";

import { partialJson } from "./partial-json";

test("each beginning of an object gives what is certain of it, and never a name or a value that is not in it", () => {
  const all = { title: 'A "b" \\ ü 😀\n', n: -12.5, on: true, none: null, list: [1, { x: "y" }, [], "z"], end: {} };
  const text = JSON.stringify(all, null, 1).replace("ü", String.raw`\u00fc`);
  /** Whether `some` could still become `whole`. */
  const goesOn = (some: unknown, whole: unknown): boolean => {
    if (typeof some === "string") return typeof whole === "string" && whole.startsWith(some);
    if (some === null || typeof some !== "object") return some === whole;
    if (whole === null || typeof whole !== "object") return false;
    return Object.entries(some).every(([name, one]) => goesOn(one, (whole as Record<string, unknown>)[name]));
  };
  for (let length = 1; length < text.length; length++) {
    const some = partialJson(text.slice(0, length));
    expect([length, some !== undefined && goesOn(some, all)]).toEqual([length, true]);
  }
  expect(partialJson(text)).toEqual(all);
});

test("a text is there as far as it is written, and a number only once it is over", () => {
  expect(partialJson('{"a": "one tw')).toEqual({ a: "one tw" });
  expect(partialJson(String.raw`{"a": "one\u00`)).toEqual({ a: "one" });
  expect(partialJson('{"a": 1, "b": 12')).toEqual({ a: 1 });
  expect(partialJson('{"a": 1, "b')).toEqual({ a: 1 });
  expect(partialJson("")).toBeUndefined();
  expect(partialJson("[1, 2")).toBeUndefined();
});
