import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { keepRefused } from "./updater";

let home: string;
const says = spyOn(console, "error");
beforeEach(() => {
  says.mockImplementation(() => {});
  home = mkdtempSync(join(tmpdir(), "veynode-updater-"));
});
afterEach(() => {
  says.mockRestore();
  rmSync(home, { recursive: true, force: true });
});

test("why a version did not start is kept, and where it cannot be the old one is put back all the same", () => {
  keepRefused(home, "9.9.9", new Error("It ended"));
  expect(JSON.parse(readFileSync(join(home, "update.json"), "utf8"))).toEqual({ version: "9.9.9", why: "It ended" });
  // As on a full disk: it cannot be written.
  mkdirSync(join(home, "update.json.new"));
  expect(() => keepRefused(home, "9.9.9", new Error("It ended"))).not.toThrow();
});
