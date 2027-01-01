import { expect, test } from "bun:test";

import { markdownOf, markdownOfPage } from "./markdown";

const ORIGIN = "https://veynode.com";

test("keeps headings, links, lists and lines to paste, and leaves out what is only seen or pressed", () => {
  const html = `<main><svg><text>no</text></svg><h1>Run<!-- --> it</h1><p>See <a href="/install">how</a>, it&#x27;s
    <b>free</b>.</p><div aria-hidden="true">no</div><ol><li>One<ul><li>Inner</li></ul></li><li>Two
    <div class="cmd "><span>vn start</span><button data-copy="vn start">Copy</button></div></li></ol></main>`;
  expect(markdownOf(html, ORIGIN)).toBe(
    "# Run it\n\nSee [how](https://veynode.com/install), it's **free**.\n\n" +
      "1. One\n   - Inner\n2. Two\n   ```\n   vn start\n   ```\n",
  );
});

test("keeps the address of a card that is a link, and leaves out empty points", () => {
  const html = `<ul><li><svg></svg></li><li>One</li></ul><a href="/files"><h3>Files</h3><p>All of them.</p></a>`;
  expect(markdownOf(html, ORIGIN)).toBe("- One\n\n### [Files](https://veynode.com/files)\n\nAll of them.\n");
});

test("writes a table with its first row as the head, also when that begins with an empty cell", () => {
  const html = `<table><thead><tr><td style="a"></td><th>A|B</th></tr></thead><tbody><tr><th>Price</th><td><a
    href="https://x.test/">Free</a></td></tr></tbody></table>`;
  expect(markdownOf(html, ORIGIN)).toBe("|  | A\\|B |\n| --- | --- |\n| Price | [Free](https://x.test/) |\n");
});

test("says where a page is from and of when, and skips one without an address", () => {
  const main = "<main><details><summary>Why?</summary><p>So.</p></details></main>";
  const page = `<link rel="canonical" href="https://veynode.com/a"/><script>{"dateModified":"2027-01-02"}</script>${main}`;
  expect(markdownOfPage(page, ORIGIN)).toBe("Source: https://veynode.com/a\nUpdated: 2027-01-02\n\n### Why?\n\nSo.\n");
  expect(markdownOfPage(main, ORIGIN)).toBeUndefined();
});
