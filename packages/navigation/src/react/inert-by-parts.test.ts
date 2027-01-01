import { afterAll, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { partsOf } from "./inert-by-parts";

beforeAll(() => GlobalRegistrator.register());
afterAll(() => GlobalRegistrator.unregister());

test("the parts of a page are small, and together all of it that is not inert by itself", () => {
  const page = document.createElement("div");
  const list = "<li><b></b></li>".repeat(30);
  page.innerHTML = `<header><i></i></header><main><ul>${list}</ul><p inert><i></i></p></main><svg>${"<path/>".repeat(20)}</svg>`;
  const groups = partsOf(page, 10);
  for (const group of groups) {
    expect(group.reduce((sum, el) => sum + el.querySelectorAll("*").length + 1, 0)).toBeLessThanOrEqual(10);
  }
  const parts = groups.flat();
  const leaves = [...page.querySelectorAll("b, header i, path")];
  for (const leaf of leaves) expect(parts.filter((part) => part.contains(leaf))).toHaveLength(1);
  expect(parts.some((part) => part.closest("[inert]"))).toBe(false);
});
