import { expect, test } from "bun:test";

import { variableIn } from "./env-file";

test("a value is found as a shell reads it, and of several the last one", () => {
  expect(variableIn("KEY=old\r\nexport KEY='a b#c'\r\nMY_KEY=2", "KEY")).toBe("a b#c");
  expect(variableIn(`KEY="it's"`, "KEY")).toBe("it's");
  expect(variableIn("KEY=plain # it", "KEY")).toBe("plain");
  expect(variableIn("MY_KEY=2", "KEY")).toBeUndefined();
});
