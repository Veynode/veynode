import { expect, test } from "bun:test";

import { broken } from "./check-pages";

const inCode = (code: string) => broken("a.tsx", code).map(({ rule, line }) => `${rule} ${line}`);
const inCss = (code: string) => broken("a.css", code).map(({ rule, line }) => `${rule} ${line}`);

test("what is fixed, as a class and as a style", () => {
  expect(inCode('<div\n className="flex md:fixed top-0" />')).toEqual(["fixed 2"]);
  expect(inCode('style={{ position: "fixed" }}')).toEqual(["fixed 1"]);
  expect(inCode("el.style.cssText = `${font};position:fixed;top:0`")).toEqual(["fixed 1"]);
  expect(inCss("a {\n  position: fixed;\n}")).toEqual(["fixed 2"]);
  expect(inCode('const { fixed } = item; const a = "fixed-width table-fixed"')).toEqual([]);
});

test("the window's height and safe area, but not where the stack's own comes first", () => {
  expect(inCode('"h-screen", "min-h-dvh", "h-[calc(100dvh-2rem)]", "max-h-[50dvh]"').sort()).toEqual(
    Array(3).fill("height 1"),
  );
  expect(inCss("a { padding: env(safe-area-inset-top, 0px) 0 }")).toEqual(["safe-area 1"]);
  expect(
    inCss("a { height: var(--stack-window, 100svh); top: var(--stack-safe-top, env(safe-area-inset-top)) }"),
  ).toEqual([]);
});

test("comments do not count, and an address is none", () => {
  expect(inCode('/* position: fixed\n 100vh */ // "fixed"\n"fixed"')).toEqual(["fixed 3"]);
  expect(inCode('"https://a.example", "fixed"')).toEqual(["fixed 1"]);
});

test("what is in the middle of a page, but not a row that only takes the rest", () => {
  expect(inCode('"grid flex-1 place-items-center", "flex flex-1 flex-col justify-center"')).toEqual(
    Array(2).fill("middle 1"),
  );
  expect(inCode('"flex flex-1 flex-col", "flex flex-middle justify-center", "flex-1 group-x:justify-center"')).toEqual(
    [],
  );
});
