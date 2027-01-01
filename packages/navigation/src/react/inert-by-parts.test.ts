import { afterAll, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { holdParts, inGroups, partsOf, releaseParts } from "./inert-by-parts";

beforeAll(() => GlobalRegistrator.register());
afterAll(() => GlobalRegistrator.unregister());

test("the parts of a page are small, and together all of it that is not inert by itself", () => {
  const page = document.createElement("div");
  const list = "<li><b></b></li>".repeat(30);
  page.innerHTML = `<header><i></i></header><main><ul>${list}</ul><p inert><i></i></p></main><svg>${"<path/>".repeat(20)}</svg>`;
  const parts = partsOf(page, 10);
  const groups = inGroups(parts, 10);
  for (const group of groups) {
    expect(group.reduce((sum, el) => sum + el.querySelectorAll("*").length + 1, 0)).toBeLessThanOrEqual(10);
  }
  expect(groups.flat()).toEqual(parts);
  const leaves = [...page.querySelectorAll("b, header i, path")];
  for (const leaf of leaves) expect(parts.filter((part) => part.contains(leaf))).toHaveLength(1);
  expect(parts.some((part) => part.closest("[inert]"))).toBe(false);
});

test("lets go of the part with the focus at once, then of what is on the screen, and leaves what is inert by itself", async () => {
  const page = document.createElement("div");
  const row = (id: string) => `<section id="${id}">${"<b></b>".repeat(100)}</section>`;
  page.innerHTML = `${row("far")}${row("seen")}${row("focused")}<p inert></p>`;
  const at = (id: string): HTMLElement => page.querySelector(`#${id}`)!;
  at("far").getBoundingClientRect = () => new DOMRect(0, -500, 10, 100);
  at("seen").getBoundingClientRect = () => new DOMRect(0, 100, 10, 100);
  const held = (): string[] => [...page.querySelectorAll("section[inert]")].map((el) => el.id);
  const frame = () => new Promise((done) => requestAnimationFrame(done));

  holdParts(page);
  expect(held()).toEqual([]); // it was never out of reach
  page.setAttribute("inert", "");
  holdParts(page);
  page.removeAttribute("inert");
  expect(held()).toEqual(["far", "seen", "focused"]);

  const stop = releaseParts(page, at("focused").firstElementChild!);
  expect(held()).toEqual(["far", "seen"]);
  await frame();
  expect(held()).toEqual(["far"]);
  stop();
  expect(held()).toEqual([]);
  expect(page.querySelector("p")!.hasAttribute("inert")).toBe(true);
});
