import { expect, test } from "bun:test";

import { broken } from "./check-css";

const inCode = (code: string) => broken("a.tsx", code).map(({ rule, line }) => `${rule} ${line}`);
const inCss = (code: string) => broken("a.css", code).map(({ rule, line }) => `${rule} ${line}`);
/** Of selectors, those that a browser would look for among everything. */
const broad = (...selectors: string[]) => selectors.filter((one) => inCss(`${one} { color: red }`).length > 0);

test("a transition of everything, said or left out", () => {
  expect(inCss("a {\n  transition: all 0.2s;\n}\nb { transition: color 1s, all 1s ease }")).toEqual([
    "transition-all 2",
    "transition-all 4",
  ]);
  expect(inCss("a { transition-property: opacity, all }")).toEqual(["transition-all 1"]);
  expect(inCss("a { transition: 0.2s cubic-bezier(0.1, 0, 1, 1) }")).toEqual(["transition-all 1"]);
  expect(
    inCss(`a { transition: opacity 0.2s, translate var(--dur) var(--ease) 1s; transition-duration: 1s; transition: none }
      b { transition: var(--moves); transition: inherit; --transition: all 1s; will-change: all }
      c::before { content: "; transition: all 1s;" } /* transition: all 1s */`),
  ).toEqual([]);
});

test("a transition of everything as a class and as a style", () => {
  expect(inCode('<a\n className="flex md:hover:transition-all" />')).toEqual(["transition-all 2"]);
  expect(inCode("cn('!transition-all', `a ${b} transition-[all]`)")).toEqual(Array(2).fill("transition-all 1"));
  expect(inCode('style={{ transition: "all 0.2s" }}; el.style.transitionProperty = "all"')).toEqual(
    Array(2).fill("transition-all 1"),
  );
  expect(inCode("el.style.cssText = `top:0;transition:all .2s;left:0`")).toEqual(["transition-all 1"]);
  expect(
    inCode(`// "transition-all"
      const a = "transition transition-colors transition-[all_small] my-transition-all transition-all-of-it"
      const b = { transition: "opacity 1s", transitionDuration: "1s", all: "all" }
      const c = "https://a.example", transition = { duration: 1 }`),
  ).toEqual([]);
});

test("what a :has() styles has a mark of its own, or is the element it is asked of", () => {
  const wide = [
    "html:has(.a) :is(iframe, webview)",
    ".a:has(.b) > *",
    ".a:has(.b) + div",
    ".a:not(:has(> p)) ~ section:first-child",
    '.a:has(.b) [data-slot="c"]',
    "[data-a]:has(.b) [data-part]",
    ".a:has(.b) > :not([data-c])",
    ".a:has(.b) :is(.c, p)",
    ".a:has(.b) .c > span::after",
  ];
  expect(broad(...wide)).toEqual(wide);
  expect(
    broad(
      ".a:has(.b)",
      "body:has(.a)",
      "div > :has(> .b)::after",
      ".a p:has(+ :is(ul, ol))",
      '[data-slot="a"]:has([data-slot="b"] > *)',
      ".a:has(.b) .c",
      ".a:has(.b) > [data-c]",
      '.a:has(.b) [data-slot="c"][data-open]',
      ".a:has(.b) :is(.c, [data-d] > .e)",
      ":where(label):where(:has([role]))",
      '.a:has([title="a > b, c"])',
      "*",
    ),
  ).toEqual([]);
});

test("nested rules are read with what stands around them, each at its own line", () => {
  expect(inCss(".a:has(.b) {\n  .c { top: 0 }\n  @media (width > 1px) {\n    p { top: 0 }\n  }\n}")).toEqual(["has 4"]);
  expect(inCss(".a {\n  &:has(.b) {\n    > div {\n      top: 0;\n      left: 0;\n    }\n  }\n}")).toEqual(["has 3"]);
  expect(inCss(".a:has(.b) { p { .c & { top: 0 } .d { top: 0 } } }")).toEqual(["has 1"]);
  expect(inCss(".a { p { top: 0 } &:has(.b) { top: 0 } > :has(.b) { top: 0 } .c:has(.b) & { p { } } }")).toEqual([]);
});

test("a :has() in a class styles the element that has the class, unless it goes on to others", () => {
  expect(inCode('"has-[.a]:*:p-0 group-has-[.a]/b:**:p-0 has-data-open:[&_svg]:size-4"')).toEqual(
    Array(3).fill("has 1"),
  );
  expect(
    inCode(
      '"has-[>svg]:p-0 group-has-[:focus]/a:ring-0 *:has-[>.a]:flex has-[>.a]:[&>[role=b]]:mt-px has-[.a]:[&:hover]:p-0 *:p-0"',
    ),
  ).toEqual([]);
  expect(inCode('map.has("a"); "has: all of it"')).toEqual([]);
});

test("what is styled by its place among others has a name or a mark", () => {
  const wide = [
    ".a > * + *",
    ".a > * ~ *::before",
    "h3 + *",
    ".a > :first-child + *",
    ":where(* + *)",
    '.a > * + [data-slot="b"][data-c]',
    ".a > :nth-child(2)",
    ".a > :is(.b, :nth-last-child(2n))",
    ".a > li:nth-child(2) > *",
    '[data-slot="a"]:nth-child(2) b',
  ];
  expect(broad(...wide)).toEqual(wide);
  expect(
    broad(
      ".a > :not(:first-child)",
      ".a > :where(:not(:first-child))",
      ".a > :last-child",
      "li + li",
      "svg + svg + svg",
      "h3 + :where(p, ul)",
      ".a + *",
      ".a > * + .b",
      '[data-slot="a"] + [data-slot="b"]',
      "[data-a] + *",
      "li:nth-child(2)",
      ".a > :is(b, u:nth-child(2))",
      '[data-slot="a"]:nth-child(2)::after',
      "li:nth-child(2) > .a",
      '.a:has(> [data-slot="b"]:nth-child(3))',
    ),
  ).toEqual([]);
  expect(inCss(".a {\n  > * + * {\n    top: 0;\n  }\n}")).toEqual(["place 2"]);
  expect(inCode('"[&>*+*]:mt-2 [&>:nth-child(2)]:p-0 *:nth-2:p-0"')).toEqual(Array(3).fill("place 1"));
  expect(inCode('"nth-2:p-0 [&>*:not(:first-child)]:mt-2 [&>li+li]:mt-2 w-[calc(100%+2px)] first:p-0"')).toEqual([]);
});
