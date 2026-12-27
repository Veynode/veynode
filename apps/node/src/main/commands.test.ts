import { expect, test } from "bun:test";
import { resolve } from "node:path";

import { plainPath } from "../programs";
import { Usage } from "./arguments";
import { shownBy } from "./commands";

test("what the menus of Windows run leads to a chat, or to where one begins", () => {
  expect(shownBy(["chat", "c1"])).toMatchObject({ sessionId: "c1" });
  expect(shownBy(["new"])).toMatchObject({ sessionId: "", start: {} });
  // As the Explorer says it, with the dot behind.
  expect(shownBy(["folder", "/some/place/."]).start).toEqual({ cwd: plainPath(resolve("/some/place")) });
  expect(() => shownBy(["it"])).toThrow(Usage);
});
